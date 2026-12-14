// SPDX-License-Identifier: MIT
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  });
  try {
    const p = await b.newPage({ viewport: { width: 1376, height: 960 }, hasTouch: true });
    p.setDefaultTimeout(3000);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (r.url().startsWith("http")) errors.push("External request");
    });
    await p.goto(pathToFileURL(process.argv[2]).href);
    const click = (a) =>
      p
        .locator('[data-a="' + a + '"]')
        .first()
        .click();
    const key = (k) => p.keyboard.press(k);
    const num = () => p.locator("article").count();
    const start = await num();
    assert(start >= 8);
    await click("bundle");
    await p.locator(".nested .hit").first().click();
    await click("remind");
    await click("undo");
    await p.reload();
    await click("pins");
    assert.equal(await num(), 1);
    await click("pins");
    await click("sweep");
    await click("confirm");
    assert.equal(await p.locator(".pinned").count(), 1);
    await click("undo");
    await key("/");
    await p.fill("header input", "from:elliot");
    assert.equal(await num(), 1);
    await key("Escape");
    await click("commands");
    await key("Escape");
    await key("j");
    await key("Enter");
    await key("e");
    assert.equal(await num(), start - 1);
    await key("z");
    await p.evaluate(() => {
      document.querySelector("aside").hidden = true;
    });
    await click("new");
    await click("compose");
    await p.fill('[aria-label="Subject"]', "Testing");
    await p.click(".primary");
    await key("Control+k");
    assert(await p.locator(".panel[data-state=open] input").isVisible());
    await key("Escape");
    await click("menu");
    await p.locator('.panel[data-state=open] [data-a="go:Drafts"]').click();
    assert.equal(await num(), 1);
    await p.reload();
    await p.mouse.move(0, 0);
    await p.evaluate(() => {
      window.framesList = [];
      let last;
      function frame(t) {
        if (last) window.framesList.push(t - last);
        last = t;
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    });
    for (let i = 0; i < 8; i++) {
      await p.evaluate(() => document.querySelector(".bundle .hit").click());
      await p.waitForTimeout(250);
    }
    console.log(
      "rAF",
      await p.evaluate(() => {
        const a = window.framesList.sort((a, b) => a - b);
        return {
          n: a.length,
          p50: a[Math.floor(a.length * 0.5)],
          p95: a[Math.floor(a.length * 0.95)],
          over25: a.filter((v) => v > 25).length,
        };
      }),
    );
    await p.setViewportSize({ width: 390, height: 844 });
    await p.reload();
    assert(await p.evaluate(() => document.documentElement.scrollWidth === 390));
    const c = await p.context().newCDPSession(p);
    const touch = async (type, x) => {
      await c.send("Input.dispatchTouchEvent", { type, touchPoints: x ? [{ x, y: 130 }] : [] });
    };
    await touch("touchStart", 65);
    for (let x = 85; x < 320; x += 30) {
      await touch("touchMove", x);
      await p.waitForTimeout(18);
    }
    await touch("touchEnd");
    await p.waitForTimeout(550);
    assert.equal(await num(), start - 1);
    await click("undo");
    await p.waitForTimeout(400);
    const address = p.url();
    const pinchScale = await p.evaluate(() => visualViewport.scale);
    const drag = async (selector, from, to) => {
      const box = await p.locator(selector).first().boundingBox();
      const y = Math.round(box.y + 22);
      const send = (type, x) =>
        c.send("Input.dispatchTouchEvent", { type, touchPoints: x == null ? [] : [{ x, y }] });
      await send("touchStart", from);
      for (let i = 1; i <= 8; i++)
        await send("touchMove", Math.round(from + ((to - from) * i) / 8));
      await send("touchEnd");
      await p.waitForTimeout(430);
    };
    await drag(".hit", 8, 265);
    assert.equal(await num(), start);
    await drag(".bundle .hit", 62, 290);
    assert(await p.locator('.panel[data-state=open] [data-a="confirm"]').isVisible());
    await key("Escape");
    await drag(".bundle .hit", 300, 60);
    await p.locator(".panel[data-state=open] .option").first().click();
    assert.equal(await num(), start - 1);
    await click("undo");
    await p.waitForTimeout(380);
    await drag(".hit", 300, 60);
    assert(await p.locator(".panel[data-state=open]").isVisible());
    await key("Escape");
    assert.equal(p.url(), address);
    assert.equal(await p.evaluate(() => visualViewport.scale), pinchScale);
    await p.evaluate(() => {
      document.querySelector("aside").hidden = true;
    });
    await click("new");
    await p.waitForTimeout(375);
    assert.equal(await p.locator("#tools button:visible").count(), 3);
    if (process.env.PREVIEW_DIR)
      await p.screenshot({ path: process.env.PREVIEW_DIR + "/tools.png" });
    await key("Escape");
    await click("menu");
    await p.waitForTimeout(300);
    if (process.env.PREVIEW_DIR)
      await p.screenshot({ path: process.env.PREVIEW_DIR + "/drawer.png" });
    await key("Escape");
    await p.mouse.move(70, 130);
    await p.mouse.down();
    await p.mouse.move(320, 130, { steps: 12 });
    await p.mouse.up();
    await p.waitForTimeout(450);
    assert.equal(await num(), start - 1);
    await click("undo");
    await p.emulateMedia({ reducedMotion: "reduce" });
    await click("open");
    await p.locator('.active [data-a="later"]').click();
    await p.locator(".panel[data-state=open] .option").first().click();
    assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
    await p.setInputFiles("#import", {
      name: "test.json",
      mimeType: "application/json",
      buffer: Buffer.from(
        JSON.stringify([
          {
            from: "A",
            subject: "<img src=x>",
            body: "</script><script>alert(1)</script>",
            date: new Date(),
          },
        ]),
      ),
    });
    assert.equal(await num(), 1);
    assert.equal(await p.locator("article img").count(), 0);
    assert.deepEqual(errors, []);
    console.log("PASS");
  } finally {
    await b.close();
  }
})();
