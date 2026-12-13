#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Read-only Mailflare Inbox importer (JMAP, RFC 8620/8621). No dependencies.
// Prints a JSON array of recent Inbox mail to stdout. See README.md.
import { pathToFileURL } from "node:url";

const USING = ["urn:ietf:params:jmap:core", "urn:ietf:params:jmap:mail"];
const MAIL_CAPABILITY = "urn:ietf:params:jmap:mail";
// The only JMAP methods this adapter may ever send. Nothing here mutates.
const READ_ONLY_METHODS = new Set(["Mailbox/get", "Email/query", "Email/get"]);
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const MAX_BODY_CHARS = 4000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;
const TIMEOUT_MS = 15000;

function readConfig(env) {
  const provider = env.INBOX_PROVIDER || "mailflare";
  if (!["mailflare", "stalwart"].includes(provider)) throw Error("Choose mailflare or stalwart");
  const stalwart = provider === "stalwart";
  const rawUrl = ((stalwart ? env.STALWART_BASE_URL : env.MAILFLARE_BASE_URL) ?? "").trim();
  const apiKey = ((stalwart ? env.STALWART_TOKEN : env.MAILFLARE_API_KEY) ?? "").trim();
  if (stalwart && (!rawUrl || !apiKey)) throw Error("Set STALWART_BASE_URL and STALWART_TOKEN");
  if (!rawUrl) throw new Error("MAILFLARE_BASE_URL is not set");
  if (!apiKey) throw new Error("MAILFLARE_API_KEY is not set");
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error("MAILFLARE_BASE_URL is not a valid URL");
  }
  if (url.protocol !== "https:") throw new Error("MAILFLARE_BASE_URL must use https://");
  if (url.username || url.password)
    throw new Error("MAILFLARE_BASE_URL must not contain credentials");
  const parsed = Number.parseInt(env.INBOX_LIMIT ?? env.MAILFLARE_LIMIT ?? "", 10);
  const limit = Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, MAX_LIMIT) : DEFAULT_LIMIT;
  return { origin: url.origin, apiKey, limit, stalwart, api: "/jmap/api" };
}

/** One bounded HTTPS request to the configured origin. Never follows redirects. */
async function request(config, fetchImpl, path, init) {
  const response = await fetchImpl(`${config.origin}${path}`, {
    ...init,
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      Accept: "application/json",
      Authorization: `Bearer ${config.apiKey}`,
      ...init.headers,
    },
  });
  if (response.status < 200 || response.status > 299)
    throw new Error(`JMAP server answered HTTP ${response.status} for ${path}`);
  const declared = Number(response.headers?.get?.("content-length") ?? 0);
  if (declared > MAX_RESPONSE_BYTES) throw new Error(`Response for ${path} is too large`);
  const text = await response.text();
  if (text.length > MAX_RESPONSE_BYTES) throw new Error(`Response for ${path} is too large`);
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`Response for ${path} is not JSON`);
  }
}

/** Runs one read-only JMAP method and returns its arguments. */
async function call(config, fetchImpl, method, args) {
  if (!READ_ONLY_METHODS.has(method))
    throw new Error(`Refusing non-read-only JMAP method ${method}`);
  const body = await request(config, fetchImpl, config.api, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ using: USING, methodCalls: [[method, args, "c0"]] }),
  });
  const first = body?.methodResponses?.[0];
  if (!Array.isArray(first)) throw new Error(`Malformed JMAP response for ${method}`);
  if (first[0] === "error")
    throw new Error(`JMAP ${method} failed: ${String(first[1]?.type ?? "unknown")}`);
  if (first[0] !== method)
    throw new Error(`Unexpected JMAP response ${String(first[0])} for ${method}`);
  return first[1] ?? {};
}

const ENTITIES = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Plain text only: used when Mailflare has no text/plain part and returns the HTML part instead. */
function htmlToText(html) {
  return html
    .replace(/<(script|style|head)\b[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<br\s*\/?>|<\/(p|div|tr|li|h[1-6])\s*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+);/gi, (match, code) => {
      const lower = code.toLowerCase();
      if (lower.startsWith("#x")) return safeCodePoint(Number.parseInt(lower.slice(2), 16), match);
      if (lower.startsWith("#")) return safeCodePoint(Number.parseInt(lower.slice(1), 10), match);
      return ENTITIES[lower] ?? match;
    });
}

function safeCodePoint(value, fallback) {
  return Number.isInteger(value) && value > 0 && value <= 0x10ffff
    ? String.fromCodePoint(value)
    : fallback;
}

function tidy(text) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_BODY_CHARS);
}

function toRecord(email) {
  const sender = email.from?.[0] ?? {};
  const part = email.textBody?.[0];
  const raw = (part?.partId && email.bodyValues?.[part.partId]?.value) || email.preview || "";
  const body = tidy(part?.type === "text/html" ? htmlToText(String(raw)) : String(raw));
  const date = new Date(email.receivedAt);
  const address = String(sender.email ?? "");
  return {
    id: String(email.id),
    from: String(sender.name || address),
    email: address,
    subject: String(email.subject ?? ""),
    body,
    date: Number.isNaN(date.getTime()) ? new Date(0).toISOString() : date.toISOString(),
    unread: !email.keywords?.$seen,
  };
}

/** Fetches recent Inbox mail. Read-only: three JMAP reads, no state changes, no read flags. */
export async function importInbox({ env = process.env, fetch: fetchImpl = globalThis.fetch } = {}) {
  const config = readConfig(env);
  try {
    const session = await request(config, fetchImpl, "/jmap/session", {
      method: "GET",
      headers: {},
    });
    if (config.stalwart) {
      if (typeof session?.apiUrl !== "string") throw Error("Missing JMAP API URL");
      const api = new URL(session.apiUrl, config.origin);
      if (api.origin !== config.origin || api.username || api.password || api.hash || api.search)
        throw Error("Expected a same-origin JMAP API URL");
      config.api = api.pathname;
    }
    const accountId =
      session?.primaryAccounts?.[MAIL_CAPABILITY] ?? Object.keys(session?.accounts ?? {})[0];
    if (typeof accountId !== "string" || !accountId)
      throw new Error("JMAP session has no mail account");

    const mailboxes = await call(config, fetchImpl, "Mailbox/get", {
      accountId,
      ids: null,
      properties: ["id", "role"],
    });
    const inboxIds = (mailboxes.list ?? [])
      .filter((box) => box?.role === "inbox")
      .map((box) => String(box.id));
    if (inboxIds.length === 0) return [];
    const filter =
      inboxIds.length === 1
        ? { inMailbox: inboxIds[0] }
        : { operator: "OR", conditions: inboxIds.map((id) => ({ inMailbox: id })) };

    const query = await call(config, fetchImpl, "Email/query", {
      accountId,
      filter,
      sort: [{ property: "receivedAt", isAscending: false }],
      position: 0,
      limit: config.limit,
    });
    const ids = (query.ids ?? []).slice(0, config.limit).map(String);
    if (ids.length === 0) return [];

    const emails = await call(config, fetchImpl, "Email/get", {
      accountId,
      ids,
      properties: [
        "id",
        "from",
        "subject",
        "receivedAt",
        "keywords",
        "preview",
        "textBody",
        "bodyValues",
      ],
      bodyProperties: ["partId", "type"],
      fetchTextBodyValues: true,
      maxBodyValueBytes: MAX_BODY_CHARS * 4,
    });
    const byId = new Map((emails.list ?? []).map((email) => [String(email.id), email]));
    return ids.filter((id) => byId.has(id)).map((id) => toRecord(byId.get(id)));
  } catch (error) {
    // Never let the key reach logs, even if a runtime error message echoes request details.
    const message = String(error?.message ?? error)
      .split(config.apiKey)
      .join("[redacted]");
    throw new Error(message, { cause: error });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  importInbox().then(
    (records) => process.stdout.write(`${JSON.stringify(records, null, 2)}\n`),
    (error) => {
      process.stderr.write(`import failed: ${error.message}\n`);
      process.exitCode = 1;
    },
  );
}
