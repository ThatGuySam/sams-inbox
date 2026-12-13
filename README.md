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
