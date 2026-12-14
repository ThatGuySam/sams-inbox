// SPDX-License-Identifier: MIT
const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const { pathToFileURL } = require("node:url");

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
  });
  try {
    for (const [width, height] of [
      [360, 640],
      [430, 932],
    ]) {
      const page = await browser.newPage({
        viewport: { width, height },
        hasTouch: true,
        isMobile: true,
      });
      page.setDefaultTimeout(2500);
      page.on("pageerror", (error) => {
        throw error;
      });
      await page.goto(pathToFileURL(process.argv[2]).href);
      const panel = page.locator(".panel[data-state=open]");
      const client = await page.context().newCDPSession(page);
      async function pull(x, y, distance) {
        const send = (type, offset) =>
          client.send("Input.dispatchTouchEvent", {
            type,
            touchPoints: offset == null ? [] : [{ x, y: y + offset }],
          });
        await send("touchStart", 0);
        for (let i = 1; i <= 8; i++) {
          await send("touchMove", (distance * i) / 8);
          await page.waitForTimeout(16);
        }
        await send("touchEnd");
        await page.waitForTimeout(350);
      }
      const key = (k) => page.keyboard.press(k);
      const firstRow = page.locator(".hit").first();
      const initialY = (await firstRow.boundingBox()).y;
      await key("c");
      assert.equal(await page.locator("#arrival").count(), 0);
      await panel.locator("textarea").fill("Keep this note");
      await page.waitForTimeout(560);
      assert.equal((await firstRow.boundingBox()).y, initialY);
      const close = panel.getByRole("button", { name: "Close", exact: true });
      assert.equal((await close.boundingBox()).width, 44);
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      if (process.env.PREVIEW_DIR)
        await page.screenshot({ path: process.env.PREVIEW_DIR + "/draft-" + width + ".png" });
      await pull(52, (await panel.boundingBox()).y + 46, 170);
      assert.equal(await panel.count(), 0, "header pull");
      await key("c");
      assert.equal(await panel.locator("textarea").inputValue(), "Keep this note");
      await close.tap();
      await page.waitForTimeout(300);
      await key("c");
      await panel.getByText("Discard").tap();
      await page.waitForTimeout(300);
      await key("c");
      assert.equal(await panel.locator("textarea").inputValue(), "");
      await key("Escape");
      await page.waitForTimeout(300);
      await page.locator("header [data-a=settings]").tap();
      await page.waitForTimeout(560);
      const density = panel.locator("[data-a=compact]");
      const row = await density.boundingBox();
      await pull(65, row.y + 18, 20);
      assert.equal(await panel.count(), 1, "short pull returns");
      assert.match(await density.textContent(), /Roomy/);
      await pull(width - 65, row.y + 18, 120);
      assert.equal(await panel.count(), 0, "pull from option");
      await page.locator("header [data-a=settings]").tap();
      assert.match(await density.textContent(), /Roomy/);
      await key("Escape");
      await page.waitForTimeout(300);
      await key("Control+k");
      await page.waitForTimeout(550);
      if (width === 360) {
        await pull(80, height - 110, -180);
        assert(await panel.locator(".contents").evaluate((el) => el.scrollTop > 0), "scroll list");
      }
      await key("Escape");
      await page.reload();
      assert.equal(await page.locator("#arrival").count(), 0, "no replay on reload");
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.reload();
      await key("m");
      assert.equal(await page.locator("#arrival").count(), 0);
      assert.equal(await page.evaluate(() => document.getAnimations().length), 0);
      await page.close();
      console.log("Sheet checks passed", width, height);
    }
  } finally {
    await browser.close();
  }
})();
