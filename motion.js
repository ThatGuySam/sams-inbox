// SPDX-License-Identifier: MIT
/* motion.js: FLIP list updates and swipe actions for the inbox UI. No dependencies.
 *
 *   InboxMotion.update(container, mutate)  animate [data-key] rows across a synchronous re-render
 *   InboxMotion.swipe(container, action)   touch swipe on [data-mail] rows; returns detach()
 */
(() => {
  const EASE = "cubic-bezier(.23, 1, .32, 1)";
  const MOVE_MS = 240;
  const ENTER_MS = 180;
  const SLOP = 10; // px of travel before a touch is read as a swipe or a scroll
  const EDGE = 20; // px at the screen edges left to the browser's back/forward gesture
  const SKIP =
    'button, input, textarea, select, label, [role="button"]:not(.hit), [contenteditable]';
  const ACTIONS = {
    done: {
      label: "Done",
      color: "#0b8043",
      icon: '<path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/>',
    },
    later: {
      label: "Later",
      color: "#b45309",
      icon: '<path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20zm0 18a8 8 0 1 1 0-16 8 8 0 0 1 0 16zm.5-13H11v6l5.2 3.2.8-1.3-4.5-2.7z"/>',
    },
  };

  const canAnimate = typeof Element !== "undefined" && "animate" in Element.prototype;
  const reduced = window.matchMedia ? window.matchMedia("(prefers-reduced-motion: reduce)") : null;
  const still = () =>
    !canAnimate || document.body.classList.contains("reduced") || !!(reduced && reduced.matches);
  const running = new WeakMap(); // element -> the animation this file started on it
  const tx = (x) => `translate3d(${x}px, 0, 0)`;

  function fx(el, frames, ms, easing) {
    if (still()) return null;
    try {
      const a = el.animate(frames, { duration: ms, easing: easing || EASE });
      running.set(el, a);
      return a;
    } catch {
      return null;
    }
  }

  /* ---------- update: FLIP across an innerHTML re-render ---------- */

  // Visible rows by unique key. Duplicate or empty keys are ignored.
  // With settle, our own in-flight animations are cancelled first so rects are true layout.
  function snapshot(container, settle) {
    const seen = new Map();
    for (const el of container.querySelectorAll("[data-key]")) {
      const key = el.dataset.key;
      if (!key) continue;
      seen.set(key, seen.has(key) ? null : el);
      if (settle && running.has(el)) running.get(el).cancel();
    }
    const out = new Map();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    seen.forEach((el, key) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height || r.bottom <= 0 || r.top >= vh || r.right <= 0 || r.left >= vw)
        return;
      out.set(key, { el, r, o: getComputedStyle(el).opacity });
    });
    return out;
  }

  function update(container, mutate) {
    if (!container || still()) return mutate();

    // Rects include any in-flight transform, so an interrupted move continues from where it is.
    const before = snapshot(container, false);
    const result = mutate();
    if (!before.size) return result; // first render: nothing to move, and no mass fade-in

    const after = snapshot(container, true);
    const maxX = window.innerWidth;
    const maxY = window.innerHeight * 0.75;

    after.forEach((now, key) => {
      const was = before.get(key);
      if (!was) {
        fx(now.el, { opacity: 0, transform: "translateY(6px)", offset: 0 }, ENTER_MS, "ease-out");
        return;
      }
      const dx = was.r.left - now.r.left;
      const dy = was.r.top - now.r.top;
      if (Math.abs(dx) > maxX || Math.abs(dy) > maxY) return; // too far to read as motion
      const from = { offset: 0 };
      if (Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5)
        from.transform = `translate(${dx}px, ${dy}px)`;
      if (was.o !== now.o) from.opacity = was.o;
      if (from.transform || "opacity" in from) fx(now.el, from, MOVE_MS);
    });
    return result;
  }

  /* ---------- swipe: right = done, left = later ---------- */

  function swipe(container, action) {
    if (!container || !window.PointerEvent) return function detach() {};

    const live = new Set(); // gestures that still own transient styles or an underlay
    let g = null; // gesture under the finger
    let flush = null; // finishes the pending release animation immediately
    let quietUntil = 0; // clicks are swallowed until this time
    let dead = false;

    // Horizontal pans inside the list belong to us; vertical scroll and pinch stay native.
    const prevTouchAction = container.style.touchAction;
    container.style.touchAction = "pan-y pinch-zoom";

    function makeUnderlay(row, r) {
      const c = container.getBoundingClientRect();
      const clipToList = c.width > 0 && c.height > 0;
      const left = clipToList ? Math.max(r.left, c.left) : r.left;
      const top = clipToList ? Math.max(r.top, c.top) : r.top;
      const right = clipToList ? Math.min(r.right, c.right) : r.right;
      const bottom = clipToList ? Math.min(r.bottom, c.bottom) : r.bottom;
      const el = document.createElement("div");
      el.className = "inbox-swipe-underlay";
      el.setAttribute("aria-hidden", "true");
      el.style.cssText =
        "position:fixed;z-index:999;pointer-events:none;box-sizing:border-box;overflow:hidden;" +
        "display:flex;align-items:center;gap:12px;padding:0 20px;white-space:nowrap;" +
        "font:600 14px/1 system-ui,sans-serif;letter-spacing:.02em;transition:color .15s;" +
        `left:${left}px;top:${top}px;width:${Math.max(0, right - left)}px;height:${Math.max(0, bottom - top)}px;` +
        `border-radius:${getComputedStyle(row).borderRadius}`;
      el.innerHTML =
        '<svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" style="flex:none;transition:transform .15s"></svg><span></span>';
      document.body.appendChild(el);
      return el;
    }

    function dress(cur, kind) {
      const a = ACTIONS[kind];
      const u = cur.under;
      cur.kind = kind;
      u.dataset.action = kind;
      u.style.background = a.color;
      u.style.flexDirection = kind === "done" ? "row" : "row-reverse"; // icon hugs the outer edge
      u.firstChild.innerHTML = a.icon;
      u.lastChild.textContent =
        kind === "done" && cur.row.classList.contains("bundle") ? "Review" : a.label;
    }

    // The underlay sits over the row's slot and is clipped to the strip the row has vacated.
    function clip(cur, x) {
      const hide = Math.max(0, cur.uw - Math.abs(x));
      return x >= 0 ? `inset(0 ${hide}px 0 0)` : `inset(0 0 0 ${hide}px)`;
    }

    function lock(cur, dx) {
      const row = cur.row;
      const s = row.style;
      if (running.has(row)) running.get(row).cancel();
      const r = row.getBoundingClientRect();
      cur.locked = true;
      cur.off = Math.sign(dx) * SLOP; // start from zero so the row does not jump by the slop distance
      cur.w = r.width;
      cur.need = Math.min(120, r.width * 0.35);
      cur.saved = { transform: s.transform, transition: s.transition, willChange: s.willChange };
      s.transition = "none";
      s.willChange = "transform";
      cur.under = makeUnderlay(row, r);
      cur.uw = parseFloat(cur.under.style.width) || r.width;
      live.add(cur);
    }

    function place(cur, x) {
      x = Math.max(-cur.w, Math.min(cur.w, x));
      cur.dx = x;
      cur.row.style.transform = tx(x);
      const kind = x >= 0 ? "done" : "later";
      if (kind !== cur.kind) dress(cur, kind);
      cur.under.style.clipPath = clip(cur, x);
      const armed = Math.abs(x) >= cur.need;
      if (armed !== cur.armed) {
        cur.armed = armed;
        cur.under.dataset.armed = String(armed);
        cur.under.style.color = armed ? "#fff" : "rgba(255,255,255,.65)";
        cur.under.firstChild.style.transform = armed ? "scale(1.2)" : "";
      }
    }

    // Release animation to x, then run then(). A new touch or detach finishes it at once.
    function slide(cur, to, then) {
      if (flush) flush();
      const from = cur.dx;
      const ms = still() ? 0 : Math.max(120, Math.min(260, Math.abs(to - from) * 0.5));
      const anims = ms
        ? [
            fx(cur.row, { transform: [tx(from), tx(to)] }, ms),
            fx(cur.under, { clipPath: [clip(cur, from), clip(cur, to)] }, ms),
          ]
        : [];
      cur.dx = to;
      cur.row.style.transform = tx(to);
      cur.under.style.clipPath = clip(cur, to);
      if (!ms) return then();
      const fin = () => {
        clearTimeout(timer);
        if (flush === fin) flush = null;
        for (const a of anims) a?.cancel(); // inline styles already hold the end state
        then();
      };
      const timer = setTimeout(fin, ms);
      flush = fin;
    }

    // Remove every transient style and the underlay. Safe to call twice.
    function end(cur, hard) {
      if (!live.delete(cur)) return;
      const row = cur.row;
      const under = cur.under;
      Object.assign(row.style, cur.saved);
      // A committed row that the app kept in place slides home instead of snapping.
      if (!hard && cur.dx && row.isConnected)
        fx(row, { transform: tx(cur.dx), offset: 0 }, MOVE_MS);
      const fade = !hard && cur.dx ? fx(under, { opacity: [1, 0] }, 150, "linear") : null;
      if (fade) {
        fade.addEventListener("finish", () => under.remove());
        fade.addEventListener("cancel", () => under.remove());
      } else under.remove();
    }

    function settle(cur) {
      slide(cur, 0, () => end(cur));
    }

    function commit(cur) {
      const kind = cur.dx > 0 ? "done" : "later";
      slide(cur, kind === "done" ? cur.w : -cur.w, () => {
        if (dead || !cur.row.isConnected) return end(cur, true);
        const done = () => end(cur);
        let r;
        try {
          r = action(cur.id, kind);
        } catch (err) {
          done();
          throw err;
        }
        // An async action keeps the row away and the label up until it settles.
        if (r && typeof r.then === "function") r.then(done, done);
        else done();
      });
    }

    function down(e) {
      if (!e.isPrimary) {
        if (g?.locked) settle(g);
        g = null;
        return;
      }
      if (e.button !== 0) return;
      if (g) {
        end(g, true); // a new primary touch means the last one was lost
        g = null;
      }
      if (flush) flush();
      const t = e.target;
      const row = t && t.closest ? t.closest("[data-mail]") : null;
      if (!row || !container.contains(row) || t.closest("section")) return;
      const ctl = t.closest(SKIP);
      if (ctl && ctl !== row && row.contains(ctl)) return;
      if (e.pointerType !== "mouse" && (e.clientX < EDGE || e.clientX > window.innerWidth - EDGE))
        return;
      for (const cur of live) if (cur.row === row) return; // still finishing its action
      g = {
        row,
        id: row.dataset.mail,
        pid: e.pointerId,
        x0: e.clientX,
        y0: e.clientY,
        x: e.clientX,
        t: e.timeStamp,
        v: 0,
        dx: 0,
        locked: false,
      };
    }

    function move(e) {
      if (!g || e.pointerId !== g.pid) return;
      const cur = g;
      if (!cur.row.isConnected) {
        g = null;
        return end(cur, true); // re-rendered under the finger
      }
      const dx = e.clientX - cur.x0;
      const dy = e.clientY - cur.y0;
      if (!cur.locked) {
        if (Math.abs(dy) > SLOP && Math.abs(dy) >= Math.abs(dx)) {
          g = null; // vertical: leave it to native scroll
          return;
        }
        if (Math.abs(dx) < SLOP || Math.abs(dx) < Math.abs(dy) * 1.5) return;
        cur.row.setPointerCapture?.(e.pointerId);
        lock(cur, dx);
      }
      const dt = e.timeStamp - cur.t;
      if (dt > 0) cur.v = 0.7 * ((e.clientX - cur.x) / dt) + 0.3 * cur.v;
      cur.x = e.clientX;
      cur.t = e.timeStamp;
      place(cur, dx - cur.off);
    }

    function up(e) {
      if (!g || e.pointerId !== g.pid) return;
      const cur = g;
      g = null;
      if (!cur.locked) return;
      quietUntil = Date.now() + 350;
      if (!cur.row.isConnected) return end(cur, true);
      if (e.type === "pointercancel") return settle(cur);
      const v = e.timeStamp - cur.t > 100 ? 0 : cur.v; // a pause before lifting is not a fling
      const toward = v * cur.dx > 0;
      const fling = toward && Math.abs(v) > 0.5 && Math.abs(cur.dx) > 24;
      const flickBack = !toward && Math.abs(v) > 0.3;
      if (!flickBack && (fling || Math.abs(cur.dx) >= cur.need)) commit(cur);
      else settle(cur);
    }

    function click(e) {
      if (Date.now() < quietUntil) {
        e.preventDefault();
        e.stopPropagation();
      }
    }

    // Move and release are heard on window so a row replaced mid-gesture cannot strand the underlay.
    container.addEventListener("pointerdown", down);
    container.addEventListener("click", click, true);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);

    return function detach() {
      if (dead) return;
      dead = true;
      container.removeEventListener("pointerdown", down);
      container.removeEventListener("click", click, true);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
      g = null;
      if (flush) flush(); // dead: a pending commit will not call action
      for (const cur of Array.from(live)) end(cur, true);
      container.style.touchAction = prevTouchAction;
    };
  }

  window.InboxMotion = { update, swipe };
})();
