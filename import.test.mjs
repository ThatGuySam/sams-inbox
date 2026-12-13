// SPDX-License-Identifier: MIT
// Offline test: node --test import.test.mjs
// Uses a mock fetch; no network, no real credentials.
import assert from "node:assert/strict";
import { test } from "node:test";
import { importInbox } from "./import.mjs";

const SECRET = "TEST_ONLY_FAKE_SECRET_424242";
const env = {
  MAILFLARE_BASE_URL: "https://mail.example.test/some/path",
  MAILFLARE_API_KEY: SECRET,
  MAILFLARE_LIMIT: "5",
};

const EMAILS = [
  {
    id: "m1",
    from: [{ name: "Ada Lovelace", email: "ada@example.test" }],
    subject: "Hello",
    receivedAt: "2026-12-01T10:00:00.000Z",
    keywords: {},
    preview: "Hi there",
    textBody: [{ partId: "1", type: "text/plain" }],
    bodyValues: { 1: { value: "Hi there,\r\n\r\nplain text.\r\n" } },
  },
  {
    id: "m2",
    from: [{ name: null, email: "bot@example.test" }],
    subject: null,
    receivedAt: "2026-12-02T10:00:00.000Z",
    keywords: { $seen: true },
    preview: "",
    textBody: [{ partId: "2", type: "text/html" }],
    bodyValues: {
      2: { value: "<style>p{}</style><p>Tom &amp; Jerry</p><script>alert(1)</script><b>bold</b>" },
    },
  },
];

function mockFetch(calls, overrides = {}) {
  return async (url, init) => {
    calls.push({ url, init });
    const json = (value, status = 200) => ({
      status,
      headers: new Headers(),
      text: async () => JSON.stringify(value),
    });
    if (overrides.status) return json({ error: "Unauthorized" }, overrides.status);
    if (url === "https://mail.example.test/jmap/session")
      return json({ primaryAccounts: { "urn:ietf:params:jmap:mail": "acct1" } });
    assert.equal(url, "https://mail.example.test/jmap/api");
    const [[method, args, callId]] = JSON.parse(init.body).methodCalls;
    assert.equal(args.accountId, "acct1");
    if (method === "Mailbox/get")
      return json({
        methodResponses: [
          [
            method,
            {
              list: [
                { id: "mb1~inbox", role: "inbox" },
                { id: "mb1~sent", role: "sent" },
              ],
            },
            callId,
          ],
        ],
      });
    if (method === "Email/query") {
      assert.deepEqual(args.filter, { inMailbox: "mb1~inbox" });
      assert.equal(args.limit, 5);
      return json({ methodResponses: [[method, { ids: ["m2", "m1"] }, callId]] });
    }
    if (method === "Email/get")
      return json({ methodResponses: [[method, { list: EMAILS }, callId]] });
    throw new Error(`unexpected method ${method}`);
  };
}

test("returns Inbox records in the demo shape, newest first", async () => {
  const calls = [];
  const records = await importInbox({ env, fetch: mockFetch(calls) });
  assert.deepEqual(records, [
    {
      id: "m2",
      from: "bot@example.test",
      email: "bot@example.test",
      subject: "",
      body: "Tom & Jerry\nbold",
      date: "2026-12-02T10:00:00.000Z",
      unread: false,
    },
    {
      id: "m1",
      from: "Ada Lovelace",
      email: "ada@example.test",
      subject: "Hello",
      body: "Hi there,\n\nplain text.",
      date: "2026-12-01T10:00:00.000Z",
      unread: true,
    },
  ]);
  assert.ok(!JSON.stringify(records).includes(SECRET));
});

test("is read-only, authenticated, and never follows redirects", async () => {
  const calls = [];
  await importInbox({ env, fetch: mockFetch(calls) });
  assert.equal(calls.length, 4);
  const methods = [];
  for (const { url, init } of calls) {
    assert.ok(url.startsWith("https://mail.example.test/jmap/"));
    assert.equal(init.redirect, "error");
    assert.equal(init.headers.Authorization, `Bearer ${SECRET}`);
    assert.ok(!url.includes(SECRET));
    if (init.body) {
      assert.ok(!init.body.includes(SECRET));
      methods.push(...JSON.parse(init.body).methodCalls.map((entry) => entry[0]));
    }
  }
  assert.deepEqual(methods, ["Mailbox/get", "Email/query", "Email/get"]);
  assert.ok(
    methods.every(
      (method) => !/\/(set|import|copy)$/.test(method) && !method.startsWith("EmailSubmission"),
    ),
  );
});

test("rejects non-HTTPS and credential-bearing base URLs before any request", async () => {
  const calls = [];
  await assert.rejects(
    importInbox({
      env: { ...env, MAILFLARE_BASE_URL: "http://mail.example.test" },
      fetch: mockFetch(calls),
    }),
    /https/,
  );
  await assert.rejects(
    importInbox({
      env: { ...env, MAILFLARE_BASE_URL: "https://u:p@mail.example.test" },
      fetch: mockFetch(calls),
    }),
    /credentials/,
  );
  await assert.rejects(
    importInbox({ env: { MAILFLARE_BASE_URL: env.MAILFLARE_BASE_URL }, fetch: mockFetch(calls) }),
    /MAILFLARE_API_KEY/,
  );
  assert.equal(calls.length, 0);
});

test("caps the requested volume", async () => {
  const calls = [];
  await importInbox({
    env: { ...env, MAILFLARE_LIMIT: "100000" },
    fetch: async (url, init) => {
      if (init.body) {
        const [[method, args]] = JSON.parse(init.body).methodCalls;
        if (method === "Email/query") calls.push(args.limit);
      }
      return mockFetch([])(
        url,
        init.body ? { ...init, body: init.body.replace('"limit":50', '"limit":5') } : init,
      );
    },
  });
  assert.deepEqual(calls, [50]);
});

test("errors never contain the secret", async () => {
  const failing = async () => {
    throw new Error(`connect failed with Bearer ${SECRET}`);
  };
  await assert.rejects(
    importInbox({ env, fetch: failing }),
    (error) => !error.message.includes(SECRET) && error.message.includes("[redacted]"),
  );
  await assert.rejects(
    importInbox({ env, fetch: mockFetch([], { status: 401 }) }),
    (error) => /HTTP 401/.test(error.message) && !error.message.includes(SECRET),
  );
});
test("Stalwart uses the session endpoint and advertised API", async () => {
  const calls = [];
  const mail = mockFetch(calls);
  const result = await importInbox({
    env: {
      INBOX_LIMIT: "5",
      INBOX_PROVIDER: "stalwart",
      STALWART_BASE_URL: "https://mail.example.test",
      STALWART_TOKEN: SECRET,
    },
    fetch: async (url, init) => {
      assert.equal(init.headers.Authorization, "Bearer " + SECRET);
      if (init.method === "GET") {
        assert.equal(url, "https://mail.example.test/jmap/session");
        return Response.json({
          primaryAccounts: { "urn:ietf:params:jmap:mail": "acct1" },
          apiUrl: "https://mail.example.test/jmap/",
        });
      }
      assert.equal(url, "https://mail.example.test/jmap/");
      return mail("https://mail.example.test/jmap/api", init);
    },
  });
  assert.equal(result.length, 2);
});
test("Stalwart ignores off-origin API instructions", async () => {
  await assert.rejects(
    importInbox({
      env: {
        INBOX_LIMIT: "5",
        INBOX_PROVIDER: "stalwart",
        STALWART_BASE_URL: "https://mail.example.test",
        STALWART_TOKEN: SECRET,
      },
      fetch: async () => Response.json({ apiUrl: "https://other.example.test/jmap" }),
    }),
    /same-origin/,
  );
});
