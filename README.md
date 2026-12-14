# Sam’s Inbox

[Download the standalone sample](https://github.com/ThatGuySam/sams-inbox/raw/refs/heads/main/demo/index.html) and open it in your browser. [Pencil menu](demo/tools.png) · [Navigation](demo/drawer.png)

Explore a day of fictional email. Expand the pencil, swipe a row or press Ctrl / Cmd K. Group cleanup previews the affected mail and protects pins.

Run `node pack.mjs index.html` with Node 20+ and open index.html. Changes to sample messages stay on this device. Drafts are local and unsent.

Preferences accepts JSON snapshots created with [the optional importer](import.mjs). Only use your own trusted installation. See [provider tests](import.test.mjs) for mocked examples. Imported mail leaves the view when you reload. Keep all exports private.

Use `node --test import.test.mjs` for provider checks. For UI checks, provide Playwright and Chromium, then run `node browser.cjs index.html`.

Original code is available under the [MIT license](https://opensource.org/license/mit). [Lucide](assets/lucide.txt) and [Unsplash photos](assets/credits.txt) retain their respective licenses. This is an independent experiment.

## Provider selection

The optional local importer accepts INBOX_PROVIDER set to mailflare or stalwart. Configure the selected provider in the process environment through your own secret manager.

| Provider | HTTPS origin | Bearer credential |
| --- | --- | --- |
| Mailflare | MAILFLARE_BASE_URL | MAILFLARE_API_KEY |
| Stalwart | STALWART_BASE_URL | STALWART_TOKEN |

Redirect output from `node import.mjs` into a protected JSON file outside this checkout. Only the browser needs the snapshot. Keep the key on the trusted machine. The client expects a JMAP session at /jmap/session and refuses redirects and cross-origin endpoints. The provider might grant broader permissions than the importer uses. Neither integration has been tested on a live account.

## Verification and next steps

On December 13, 2026, [revision 4c38837](https://github.com/ThatGuySam/sams-inbox/commit/4c38837046a3eccebabd8885a7de466529008563) passed the [Chromium interaction checks](browser.cjs) at desktop and phone widths and all seven [mock provider tests](import.test.mjs).

1. Compare the hosted copy with the [standalone demo](demo/index.html). Check that the pencil opens the tools and the navigation drawer shows the colored categories.
2. Try [swipes](motion.js) in Safari on an iPhone. Check both directions on messages and bundles, then scroll vertically and try an edge swipe. Watch for accidental zoom or browser navigation.
3. Test each importer with a disposable mailbox. Compare read flags before and after importing and keep the exported mail outside the repository.
