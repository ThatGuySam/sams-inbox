// SPDX-License-Identifier: MIT
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = InboxSheets,
  bar = $("header"),
  toast = $("aside");
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
const icon = (n) => `<svg aria-hidden="true"><use href="#i${n}"/></svg>`;
const btn = (a, i, t, c = "") =>
  `<button class="${c}" title="${esc(t)}" aria-label="${esc(t)}" data-a="${a}">${icon(i)}</button>`;
const folders = {
  Inbox: "Inbox",
  Pinned: "Pin",
  Snoozed: "Clock",
  Done: "CircleCheck",
  Drafts: "FilePenLine",
  Reminders: "Bell",
};
const bundles = {
  Action: ["Flag", "#e45738"],
  Events: ["CalendarDays", "#8147bf"],
  Ops: ["Boxes", "#218468"],
  Reading: ["BookOpen", "#147bad"],
  Offers: ["Tag", "#008b91"],
};
const day = (offset, h = 9, m = 0) => {
  const t = new Date();
  t.setDate(t.getDate() + offset);
  t.setHours(h, m, 0, 0);
  return +t;
};
const fmt = (t, opts) => new Date(t).toLocaleString("en-US", opts);
const time = (t) => fmt(t, { hour: "numeric", minute: "2-digit" });
const date = (t) => fmt(t, { month: "short", day: "numeric" });
const groups = (t) => (t >= day(0, 0) ? "Today" : t >= day(-1, 0) ? "Yesterday" : date(t));
const examples = [
  [
    "Maya Chen",
    "TulsaCal design review",
    "I moved the date picker up and made the weekend view a little easier to scan. Could you try the new layout on your phone before we ship?\n\nThe only open question is whether the week should start on Sunday.",
    "Action",
    0,
    1,
    0,
    11,
    42,
  ],
  [
    "Build Night",
    "Tulsa Makers Night",
    "Bring something you’re building. We’ll have short demos, dinner, and time to work together. Doors open at 5:45 at the Arts District studio.",
    "Events",
    null,
    0,
    0,
    11,
    5,
  ],
  [
    "Tech Circle",
    "Lightning talks",
    "We saved you a spot on the speaker list. Can you make it next Thursday?",
    "Events",
  ],
  [
    "Design Club",
    "Coffee and critique",
    "Meet us at the café with your latest prototype. We’ll spend ten minutes on each project.",
    "Events",
  ],
  [
    "Elliot Brooks",
    "A weekend in the mountains",
    "Finally got the film back from our trip. I think the lake shot is my favorite.\n\nI’ll bring the prints next time we get coffee.",
    "",
    1,
    0,
    0,
    10,
    21,
  ],
  [
    "GitHub",
    "Release checks passed",
    "All checks passed on the latest build. The preview is ready for review.",
    "Ops",
  ],
  [
    "Cloudflare",
    "Weekly traffic report",
    "Most visits came from the US this week. Cache hits rose by eight percent.",
    "Ops",
  ],
  ["Vercel", "Preview is ready", "The preview deployment completed in 42 seconds.", "Ops"],
  ["Linear", "A new issue for you", "Review the filter controls on narrow screens.", "Ops"],
  ["Stripe", "Your weekly summary", "Your latest weekly report is ready to review.", "Ops"],
  [
    "The Browser",
    "A collection of small websites",
    "This week we look at what makes a personal site feel like a place.",
    "Reading",
  ],
  [
    "Dense Discovery",
    "Tools for thinking",
    "A new batch of independent projects, essays, and tiny tools.",
    "Reading",
  ],
  [
    "Sidebar",
    "Five links on product design",
    "Today’s collection explores interfaces that get out of your way.",
    "Reading",
  ],
  [
    "Noah Parker",
    "Does It ARM updates",
    "The latest compatibility reports are in. Want to go through the new submissions together?",
    "Action",
    3,
    0,
    -1,
    17,
    8,
  ],
  [
    "Studio Supply",
    "Print sale",
    "New type samples and prints are available this week.",
    "Offers",
    null,
    0,
    -1,
  ],
  [
    "Field Notes",
    "Winter edition",
    "The new notebooks are here in three winter colors.",
    "Offers",
    null,
    0,
    -1,
  ],
  [
    "Design Books",
    "Independent publishing",
    "Our year-end book selection is ready to browse.",
    "Offers",
    null,
    0,
    -1,
  ],
  [
    "Nora Hall",
    "Press Toward homepage",
    "Love the new skyline. Let’s keep the opening animation short on mobile.",
    "",
    null,
    0,
    -1,
  ],
  [
    "Makers Weekly",
    "What we learned this year",
    "Notes from a year of small experiments.",
    "Reading",
    null,
    0,
    -2,
  ],
  [
    "Caleb Reed",
    "Coffee next week?",
    "I’ll be in town on Tuesday morning if you’re free.",
    "",
    null,
    0,
    -2,
  ],
];
const seed = examples.map(([from, subject, body, label, pic, pin, d = 0, h = 9, m = 0], id) => ({
  id,
  from,
  subject,
  body,
  label,
  pic,
  pin,
  t: day(d, h, m),
  unread: id < 2 || id === 5 || id === 10 || id === 13,
  photos: id === 4,
  event: id === 1,
}));
function convert(arr) {
  if (!Array.isArray(arr) || !arr.length || arr.length > 100) throw Error();
  return arr.map((r, i) => {
    if (
      typeof r.body !== "string" ||
      typeof r.subject !== "string" ||
      !Number.isFinite(Date.parse(r.date))
    )
      throw Error();
    return {
      id: 100 + i,
      from: String(r.from || r.email || "Unknown"),
      subject: r.subject,
      body: r.body.slice(0, 10000),
      t: Date.parse(r.date),
      unread: !!r.unread,
      label: "",
      source: "JMAP snapshot",
    };
  });
}
const base = seed;
const key = "sams-inbox-v1";
let mail = structuredClone(base),
  folder = "Inbox",
  expanded = null,
  openId = null,
  undoStack = [],
  focusId = null,
  temp = false,
  settings = { compact: false, mode: "Sam’s" },
  timer;
try {
  const saved = JSON.parse(localStorage.getItem(key));
  if (saved && !temp) {
    mail = saved.mail;
    settings = saved.settings;
  }
} catch {}
function save() {
  if (!temp)
    try {
      localStorage.setItem(key, JSON.stringify({ mail, settings }));
    } catch {}
}
function motionAllowed() {
  return settings.mode !== "Reduced" && !matchMedia("(prefers-reduced-motion: reduce)").matches;
}
function settle(element, offset) {
  if (!element || !motionAllowed()) return;
  element.animate(
    [
      { opacity: 0, translate: offset },
      { opacity: 1, translate: "0 0" },
    ],
    { duration: 185, easing: "cubic-bezier(.23,1,.32,1)" },
  );
}
function note(msg, undo = false) {
  clearTimeout(timer);
  toast.innerHTML = esc(msg) + (undo ? '<button data-a="undo">Undo</button>' : "");
  toast.hidden = false;
  settle(toast, "0 7px");
  timer = setTimeout(() => (toast.hidden = true), 6000);
}
toast.hidden = true;
function change(msg, fn) {
  undoStack.push({ mail: structuredClone(mail), folder, expanded, openId });
  if (undoStack.length > 25) undoStack.shift();
  fn();
  save();
  draw();
  note(msg, true);
}
function undo() {
  const prev = undoStack.pop();
  if (!prev) return note("Nothing to undo");
  ({ mail, folder, expanded, openId } = prev);
  save();
  draw();
  note("Undone");
}
bar.innerHTML =
  btn("menu", "Menu", "Navigation") +
  "<h1>Inbox</h1><label>" +
  icon("Search") +
  '<input aria-label="Search mail" placeholder="Search" type="search"><kbd>/</kbd></label>' +
  btn("find", "Search", "Search mail", "mobile") +
  btn("pins", "Pin", "Show pinned", "toggle") +
  btn("commands", "Keyboard", "Commands (⌘ K)", "desktop") +
  '<button data-a="settings" aria-label="Inbox settings" title="Inbox settings" class="user">SC</button>';
const dial = $("#fab");
dial.innerHTML =
  btn("new", "Pencil", "Compose or remind") +
  `<div id="tools" inert>
<button data-a="compose"><span>Draft email</span>${icon("Mail")}</button>
<button data-a="reminder"><span>Reminder</span>${icon("Bell")}</button>
<button data-a="go:Drafts"><span>Drafts</span>${icon("FilePenLine")}</button>
</div>`;
const trigger = dial.firstElementChild;
trigger.setAttribute("aria-controls", "tools");
trigger.insertAdjacentHTML("beforeend", icon("X"));
function toggleTools(show) {
  dial.classList.toggle("show", show);
  trigger.setAttribute("aria-expanded", String(show));
  trigger.setAttribute("aria-label", show ? "Close tools" : "Compose or remind");
  $("#tools").inert = !show;
  if (!show && dial.contains(document.activeElement)) trigger.focus({ preventScroll: true });
}
toggleTools(false);
document.addEventListener("pointerdown", (event) => {
  if (!dial.contains(event.target)) toggleTools(false);
});
dial.addEventListener("focusout", (event) => {
  if (event.relatedTarget && !dial.contains(event.relatedTarget)) toggleTools(false);
});

const query = $("header input");
function visible(m, f) {
  if (f === "Drafts") return m.draft;
  if (m.draft) return false;
  if (f === "Done") return m.done;
  if (m.done) return false;
  if (f === "Snoozed") return m.until > Date.now();
  if (m.until > Date.now()) return false;
  return f === "Inbox" || (f === "Pinned" ? m.pin : f === "Reminders" ? m.reminder : m.label === f);
}
function matches(m) {
  const q = query.value.trim().toLowerCase();
  if (!q) return visible(m, folder);
  return q
    .split(/\s+/)
    .every((word) =>
      word === "is:unread"
        ? m.unread
        : word === "is:pinned"
          ? m.pin
          : word.startsWith("from:")
            ? m.from.toLowerCase().includes(word.slice(5))
            : word.startsWith("label:")
              ? m.label.toLowerCase() === word.slice(6)
              : [m.from, m.subject, m.body, m.label, m.source]
                  .join(" ")
                  .toLowerCase()
                  .includes(word),
    );
}
function avatar(m) {
  if (m.pic != null) return `<img class="avatar" alt="" src="${images[m.pic]}">`;
  if (m.reminder) return icon("Bell");
  return `<span class="avatar" style="background:hsl(${(m.id * 43) % 360} 44% 51%)">${esc(m.from[0])}</span>`;
}
function preview(m) {
  if (m.event)
    return `<span class="ticket"><span class="calendar"><small>${fmt(day(1), { month: "short" })}</small>${new Date(day(1)).getDate()}</span><span><strong>Tulsa Makers Night</strong><small>Tomorrow, 6 – 8 PM · Arts District</small></span></span>`;
  if (m.photos)
    return `<span class="photos">${[4, 5, 6].map((i) => `<img src="${images[i]}" alt="Mountain landscape">`).join("")}</span>`;
  return "";
}
let sets = [];
function row(items, bundle = false) {
  const m = items[0],
    id = m.id,
    name = m.label,
    n = items.filter((x) => x.unread).length,
    active = !bundle && openId === id,
    key = bundle ? groups(m.t) + name : String(id);
  const action = bundle ? "bundle" : m.draft ? "edit" : "open";
  const idx = sets.push(items) - 1;
  const sender = bundle
    ? `<span style="color:${bundles[name][1]}">${icon(bundles[name][0])}<b>${name}</b><small>${items.length}</small></span>`
    : `<span>${avatar(m)}<span>${esc(m.from)}</span></span>`;
  const details = bundle
    ? items.map((x) => `<span class="${x.unread ? "bold" : ""}">${esc(x.from)}</span>`).join(", ")
    : `<span class="subject">${esc(m.subject || "(no subject)")}</span><span class="snippet"><span class="dash"> — </span>${esc(m.body)}</span>`;
  const opened = bundle && expanded === key;
  const actions = bundle
    ? btn("defer", "Clock", "Snooze " + name) +
      btn("sweep", "CheckCheck", "Clear unpinned in " + name)
    : m.draft
      ? btn("delete", "Trash2", "Delete draft")
      : btn("pin", "Pin", m.pin ? "Unpin" : "Pin", m.pin ? "pinned" : "") +
        btn("later", "Clock", m.until ? "Return to inbox" : "Snooze") +
        btn("done", m.done ? "Undo2" : "Check", m.done ? "Move to Inbox" : "Done");
  return `<article data-key="${key}" data-id="${id}" data-set="${idx}" class="${active || opened ? "active" : ""} ${bundle ? "bundle" : ""} ${n && !bundle ? "unread" : ""}" ${!m.draft ? 'data-mail="' + (bundle ? "group-" + idx : id) + '"' : ""}>
 <div class="line"><div role="button" tabindex="0" data-a="${action}" aria-expanded="${!!(opened || active)}" class="hit">${sender}<div class="detail"><div class="text">${details}</div>${active || opened ? "" : preview(items.find((x) => x.event) || m)}${m.until ? `<small class="wake">Until ${date(m.until)}, ${time(m.until)}</small>` : ""}</div></div>
 <div class="meta">${bundle ? icon(opened ? "ChevronDown" : "ChevronRight") : m.pin ? icon("Pin") : groups(m.t) === "Today" ? time(m.t) : date(m.t)}</div>
 <div class="actions">${actions}</div></div>
 ${active ? `<section><small>${esc(m.source || (m.reminder ? "Personal reminder" : "Sample message"))} · ${date(m.t)}, ${time(m.t)}</small><h2>${esc(m.subject)}</h2><p>${esc(m.body)}</p>${preview(m)}<footer>${m.photos ? btn("gallery", "Image", "View photos") : ""}${m.event ? '<button data-a="remind">Remind me before</button>' : ""}${!m.reminder ? '<button data-a="reply">' + icon("Reply") + " Reply</button>" : ""}<button data-a="label">${icon("Tag")}${m.label || "Bundle"}</button></footer></section>` : ""}
 </article>${opened ? '<div class="nested">' + items.map((x) => row([x])).join("") + "</div>" : ""}`;
}
function draw(animate = true) {
  document.body.classList.toggle("reduced", settings.mode === "Reduced");
  document.body.classList.toggle("compact", settings.compact);
  $("h1").textContent = query.value ? "Search" : folder;
  $(".toggle").setAttribute("aria-pressed", folder === "Pinned");
  const rows = mail
    .filter(matches)
    .sort((a, b) => (folder === "Snoozed" ? a.until - b.until : b.t - a.t));
  const byDay = new Map();
  for (const m of rows) {
    const dateKey = groups(m.t);
    if (!byDay.has(dateKey)) byDay.set(dateKey, new Map());
    const group = byDay.get(dateKey);
    const id =
      !query.value && folder === "Inbox" && m.label && m.label !== "Action" && !m.pin
        ? m.label
        : m.id;
    if (!group.has(id)) group.set(id, []);
    group.get(id).push(m);
  }
  const paint = () => {
    sets = [];
    main.innerHTML =
      [...byDay]
        .map(([dayName, map]) => {
          const lists = [...map.values()],
            i = sets.push(lists.flat()) - 1;
          return `<div class="day" data-set="${i}" data-key="day${dayName}"><h3>${dayName}</h3>${!query.value && folder === "Inbox" ? btn("sweep", "CheckCheck", "Clear unpinned · " + dayName) : ""}</div><div class="sheet">${lists.map((x) => row(x, x.length > 1)).join("")}</div>`;
        })
        .join("") ||
      `<div class="empty">${icon(query.value ? "Search" : "CircleCheck")}<h2>${query.value ? "No matches" : "Nothing here"}</h2><button data-a="go:Inbox">Back to Inbox</button></div>`;
  };
  if (animate && settings.mode === "Sam’s") InboxMotion.update(main, paint);
  else paint();
}
function go(f) {
  query.value = "";
  bar.classList.remove("searching");
  const changed = folder !== f;
  folder = f;
  openId = expanded = focusId = null;
  draw(false);
  if (changed) settle($("h1"), "0 4px");
  scrollTo(0, 0);
}
query.addEventListener("input", () => {
  focusId = openId = expanded = null;
  draw(false);
});
const option = (a, i, title, k = "") =>
  `<button class="option" data-a="${esc(a)}">${icon(i)}${esc(title)}${k !== "" ? `<kbd>${esc(k)}</kbd>` : ""}</button>`;
function panel(title, body, cls = "") {
  const surface = modal.show(title, body, cls === "drawer");
  if (cls === "drawer") {
    for (const el of surface.querySelectorAll(".option")) {
      const f = el.dataset.a.slice(3);
      el.style.setProperty(
        "--accent",
        bundles[f]?.[1] ||
          {
            Inbox: "#3174df",
            Pinned: "#1b88cf",
            Snoozed: "#b96214",
            Done: "#13926d",
            Drafts: "#a855aa",
            Reminders: "#e04c55",
          }[f] ||
          "#617187",
      );
      if (f === folder) el.setAttribute("aria-current", "page");
    }
  }
}
// Keep interrupted edits in this tab only, including replies to imported mail.
const edits = new Map();
function compose(m, reply = false, reminder = false) {
  panel(
    reminder ? "New reminder" : reply ? "Reply" : "New draft",
    `<form>${reminder ? "" : `<input aria-label="To" placeholder="To" value="${esc(m?.from)}">`}<input aria-label="Subject" placeholder="${reminder ? "Remind me to…" : "Subject"}" value="${esc((reply ? "Re: " : "") + (m?.subject || ""))}"><textarea aria-label="Message" placeholder="Write a note…">${esc(reply ? "" : m?.body)}</textarea><small>Local only · Sending is off</small><div class="form-actions"><button type="button" data-a="discard" hidden>Discard</button><button class="primary">${reminder ? "Add reminder" : "Save draft"}</button></div></form>`,
  );
  const form = $(".panel form");
  const editKey = JSON.stringify([m?.id, reply, reminder]);
  const fields = [...form.querySelectorAll("input, textarea")];
  const discard = form.querySelector("[data-a=discard]");
  const saved = edits.get(editKey);
  if (saved) fields.forEach((field, i) => (field.value = saved[i]));
  discard.hidden = !saved;
  form.addEventListener("input", () => {
    edits.set(
      editKey,
      fields.map((field) => field.value),
    );
    discard.hidden = false;
  });
  discard.onclick = () => edits.delete(editKey);
  form.elements[0].focus();
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const subject = $("[aria-label=Subject]").value.trim(),
      body = $("textarea").value;
    if (!subject && !body.trim()) {
      const input = $("[aria-label=Subject]");
      input.placeholder = "Add a subject or a note";
      input.focus();
      return;
    }
    const item = {
      id: Date.now(),
      from: reminder ? "Reminder" : $("[aria-label=To]").value || "Draft",
      subject,
      body,
      t: Date.now(),
      draft: !reminder,
      reminder,
      pin: reminder,
      label: "",
    };
    edits.delete(editKey);
    modal.close();
    change(reminder ? "Reminder added" : "Saved in Drafts", () => {
      if (m && !reply) Object.assign(m, item);
      else mail.unshift(item);
      if (reminder) go("Inbox");
    });
  });
}
function run(a, id = focusId, set) {
  const m = mail.find((x) => x.id === id),
    [cmd, arg] = a.split(":");
  if (cmd === "new") return toggleTools(!dial.classList.contains("show"));
  toggleTools(false);
  if (
    modal.open &&
    !["motion", "compact", "settings", "commands", "compose", "reminder", "later"].includes(cmd)
  )
    modal.close();
  if (cmd === "close" || cmd === "discard") return;
  if (cmd === "go") return go(arg);
  if (cmd === "menu" && bar.classList.contains("searching")) return go(folder);
  if (cmd === "menu")
    return panel(
      "Sam’s Inbox",
      Object.entries({
        ...folders,
        ...Object.fromEntries(Object.entries(bundles).map(([n, [i]]) => [n, i])),
      })
        .map(([f, i]) => option("go:" + f, i, f, mail.filter((x) => visible(x, f)).length))
        .join("") +
        option("settings", "Settings", "Preferences") +
        option("commands", "Keyboard", "Commands", "⌘ K"),
      "drawer",
    );
  if (cmd === "pins") return go(folder === "Pinned" ? "Inbox" : "Pinned");
  if (cmd === "find") {
    if (innerWidth <= 760) bar.classList.add("searching");
    query.focus();
    return;
  }
  if (cmd === "undo") return undo();
  if (cmd === "settings" || cmd === "compact" || cmd === "motion") {
    if (cmd === "compact") settings.compact = !settings.compact;
    if (cmd === "motion") settings.mode = settings.mode === "Sam’s" ? "Reduced" : "Sam’s";
    save();
    draw(false);
    return panel(
      "Preferences",
      `<p>${temp ? "Imported messages · Session only" : "Sam’s Inbox · Sample mail"}<br>Changes stay in this browser.</p>` +
        option("compact", "SlidersHorizontal", "Density", settings.compact ? "Compact" : "Roomy") +
        option("motion", "Sun", "Motion", settings.mode) +
        option("import", "Inbox", "Open Mailflare or Stalwart JSON") +
        option("reset", "RotateCcw", "Reset preview"),
    );
  }
  if (cmd === "reset") {
    temp = false;
    mail = structuredClone(base);
    edits.clear();
    undoStack = [];
    save();
    go("Inbox");
    return note("Preview restored");
  }
  if (cmd === "import") return $("#import").click();
  if (cmd === "compose" || cmd === "reminder") return compose(null, false, cmd === "reminder");
  if (cmd === "commands") {
    const all = [
      ["find", "Search", "Search all mail", "/"],
      ["compose", "Pencil", "New draft", "C"],
      ["reminder", "Bell", "Add reminder", "M"],
      ["pins", "Pin", "Toggle pinned"],
      ["undo", "Undo2", "Undo", "Z"],
      ["go:Done", "Check", "Done mail"],
      ["go:Snoozed", "Clock", "Snoozed"],
      ["settings", "Settings", "Preferences"],
    ];
    if (m && !m.draft)
      all.unshift(
        ["pin", "Pin", "Toggle pin", "P"],
        ["done", "Check", "Done / restore", "E"],
        ["later", "Clock", "Snooze", "S"],
      );
    panel(
      "Commands",
      '<input placeholder="Filter commands" aria-label="Filter commands">' +
        all.map((x) => option(...x)).join("") +
        "<p>J / K to move · Enter to open · Esc to close<br>Search with from:, label:, is:unread, is:pinned</p>",
    );
    const input = $(".panel input");
    input.focus();
    input.addEventListener("input", () => {
      document.querySelectorAll(".panel .option").forEach((el) => {
        el.hidden = !el.textContent.toLowerCase().includes(input.value.toLowerCase());
      });
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") $(".panel .option:not([hidden])")?.click();
    });
    return;
  }
  if (cmd === "defer") {
    pending = set;
    panel(
      "Snooze " + set.length + " messages?",
      option("batch:" + (Date.now() + 3600000), "Clock", "In an hour") +
        option("batch:" + day(1), "Sun", "Tomorrow", "9 AM"),
    );
    return;
  }
  if (cmd === "sweep") {
    pending = set;
    const list = set.filter((x) => !x.pin);
    if (!list.length) return note("Pinned messages stay put");
    return panel(
      "Mark " + list.length + " done?",
      `<p>Pinned messages stay in your inbox.</p><div class="review">${list.map((x) => `<div>${esc(x.from)} · ${esc(x.subject)}</div>`).join("")}</div><button class="primary" data-a="confirm">Mark done</button>`,
    );
  }
  if (cmd === "batch")
    return change("Bundle snoozed", () => {
      for (const item of pending) item.until = Number(arg);
      expanded = openId = null;
    });
  if (cmd === "confirm")
    return change("Marked done", () => {
      for (const x of pending) if (!x.pin) x.done = true;
      expanded = openId = null;
    });
  if (!m) return;
  if (m.draft && ["pin", "done", "later"].includes(cmd)) return;
  focusId = id;
  if (cmd === "bundle") {
    const key = groups(m.t) + m.label;
    expanded = expanded === key ? null : key;
    openId = null;
    focusId = null;
    draw();
    return;
  }
  if (cmd === "open") {
    openId = openId === id ? null : id;
    m.unread = false;
    save();
    draw();
    if (openId) settle($(".active section"), "0 -6px");
    return;
  }
  if (cmd === "pin")
    return change(m.pin ? "Unpinned" : "Pinned", () => {
      m.pin = !m.pin;
    });
  if (cmd === "delete") return change("Draft removed", () => (mail = mail.filter((x) => x !== m)));
  if (cmd === "done")
    return change(m.done ? "Back in Inbox" : "Marked done", () => {
      m.done = !m.done;
      m.until = 0;
      openId = null;
    });
  if (cmd === "later" && m.until) {
    modal.close();
    return change("Back in Inbox", () => (m.until = 0));
  }
  if (cmd === "later")
    return panel(
      "Snooze until",
      option("delay:" + (Date.now() + 3600000), "Clock", "In an hour") +
        option("delay:" + day(1), "Sun", "Tomorrow", "9 AM") +
        option("delay:" + day(7), "CalendarDays", "Next week", date(day(7))),
    );
  if (cmd === "delay" || cmd === "remind")
    return change("Snoozed", () => {
      m.done = false;
      m.until = cmd === "remind" ? day(1, 17, 30) : Number(arg);
      openId = null;
    });
  if (cmd === "reply" || cmd === "edit") return compose(m, cmd === "reply");
  if (cmd === "label")
    return panel(
      "Move to",
      Object.entries(bundles)
        .map(([k, [i]]) => option("move:" + k, i, k))
        .join("") + option("move:", "Inbox", "Unbundled"),
    );
  if (cmd === "move")
    return change("Moved to " + (arg || "Inbox"), () => {
      m.label = arg;
      openId = null;
    });
  if (cmd === "gallery")
    return panel(
      "Mountain trip",
      images
        .slice(4)
        .map((src) => `<img class="large" src="${src}" alt="Mountain landscape">`)
        .join(""),
    );
}
let pending = [];
const hits = () => [...main.querySelectorAll(".hit")];
function focusRow(i) {
  const hit = hits()[Math.min(Math.max(i, 0), hits().length - 1)];
  if (!hit) return $("header button").focus();
  hit.focus({ preventScroll: true });
  hit.scrollIntoView({ block: "nearest" });
}
main.addEventListener("focusin", (e) => {
  const row = e.target.closest("article");
  if (row) focusId = row.classList.contains("bundle") ? null : +row.dataset.id;
});
document.addEventListener("click", (e) => {
  if (e.target.closest('.panel[data-state="closed"]')) return;
  const b = e.target.closest("[data-a]");
  if (!b) return;
  const r = b.closest("[data-set]"),
    s = sets[r?.dataset.set],
    a = b.dataset.a;

  const i = hits().indexOf(r?.querySelector(".hit"));
  run(a, r?.dataset.id != null ? +r.dataset.id : focusId, s);
  if (i >= 0 && !modal.open && e.detail === 0) focusRow(i);
});
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented) return;
  const k = e.key.toLowerCase();
  if ((e.metaKey || e.ctrlKey) && k === "k" && !$(".panel[data-state=open] form")) {
    e.preventDefault();
    return modal.open ? modal.close() : run("commands");
  }
  if (modal.open || e.metaKey || e.ctrlKey || e.altKey) return;
  if (k === "escape" && dial.classList.contains("show")) return toggleTools(false);
  if (k === "escape") {
    query.blur();
    if (query.value || bar.classList.contains("searching")) go(folder);
    else {
      expanded = openId = null;
      draw();
    }
    return;
  }
  if (e.target === query) return;
  const i = hits().indexOf(document.activeElement);
  if (i >= 0 && ["enter", " "].includes(k)) {
    e.preventDefault();
    return document.activeElement.click();
  }
  if (k === "j" || k === "k") {
    e.preventDefault();
    return focusRow(i + (k === "j" ? 1 : -1));
  }
  const a = {
    "/": "find",
    e: "done",
    p: "pin",
    s: "later",
    c: "compose",
    m: "reminder",
    z: "undo",
    "?": "commands",
  }[k];
  if (a) {
    e.preventDefault();
    run(a);
    if (i >= 0 && !modal.open && a !== "find") focusRow(i);
  }
});
$("#import").addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;
  try {
    if (file.size > 2000000) throw Error();
    mail = convert(JSON.parse(await file.text()));
    temp = true;
    edits.clear();
    undoStack = [];
    go("Inbox");
    note("Session only · Reload to leave");
  } catch {
    note("Choose a JMAP inbox export with 1–100 messages");
  }
  e.target.value = "";
});
function wake() {
  const due = mail.filter((m) => m.until && m.until <= Date.now());
  if (due.length) {
    for (const m of due) {
      m.until = 0;
      m.t = Date.now();
    }
    save();
    draw();
    note("Back in Inbox");
  }
}
function arrival() {
  if (!motionAllowed()) return;
  try {
    if (sessionStorage.getItem("inbox-arrived")) return;
    sessionStorage.setItem("inbox-arrived", "1");
  } catch {}
  const cover = document.createElement("div");
  cover.id = "arrival";
  cover.setAttribute("aria-hidden", "true");
  cover.innerHTML = `<svg class="cover"><mask id="window">
    <rect width="100%" height="100%" fill="white"/>
    <circle cx="50%" cy="50%" fill="black"/>
  </mask><rect width="100%" height="100%" fill="#3979ee" mask="url(#window)"/></svg>${icon("Mail")}`;
  document.body.append(cover);
  const skip = () => {
    cover.remove();
    document.removeEventListener("pointerdown", skip);
    document.removeEventListener("keydown", skip);
  };
  document.addEventListener("pointerdown", skip);
  document.addEventListener("keydown", skip);
  setTimeout(skip, 520);
}
wake();
arrival();
setInterval(wake, 30000);
draw(false);
InboxMotion.swipe(main, (id, a) => {
  if (!id.startsWith("group-")) return run(a, +id);
  const group = sets[Number(id.slice(6))];
  if (a === "done") return run("sweep", null, group);
  run("defer", null, group);
});
