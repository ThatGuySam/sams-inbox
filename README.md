# Sam’s Inbox

[Download the standalone sample](https://github.com/ThatGuySam/sams-inbox/raw/refs/heads/main/demo/index.html) and open it in your browser. [Pencil menu](demo/tools.png) · [Navigation](demo/drawer.png)

Explore a day of fictional email. Expand the pencil, swipe a row or press Ctrl / Cmd K. Group cleanup previews the affected mail and protects pins.

To build from source, run `bun install --frozen-lockfile`, then `node pack.mjs index.html` with Node 20+ and Bun on PATH. The packer bundles [Vaul](https://github.com/emilkowalski/vaul) and React into the single offline file. Open index.html in your browser. Changes to sample messages stay on this device. Drafts are local and unsent.

Pull down on a sheet or tap × to close it. Scroll long lists to the top before pulling. Reopen the same draft, reply or reminder to pick up unfinished text. These edits last until you save, discard, reload, reset the preview or switch mailboxes. Only Save draft puts a message in Drafts.

The envelope reveal plays once per tab. Tap or type to skip it. Choose Reduced under Preferences or use your device’s reduced motion setting to turn animations off.

Preferences accepts JSON snapshots created with [the optional importer](import.mjs). Only use your own trusted installation. See [provider tests](import.test.mjs) for mocked examples. Imported mail leaves the view when you reload. Keep all exports private.

Use `node --test import.test.mjs` for provider checks. For UI checks, install Chromium and run `node browser.cjs index.html` and `node sheets.test.cjs index.html`. Set CHROMIUM_PATH if your browser is outside /usr/bin/chromium.

Original code is available under the [MIT license](https://opensource.org/license/mit). [Lucide](assets/lucide.txt) and [Unsplash photos](assets/credits.txt) retain their respective licenses. This is an independent experiment.

## Provider selection

The optional local importer accepts INBOX_PROVIDER set to mailflare or stalwart. Configure the selected provider in the process environment through your own secret manager.

| Provider | HTTPS origin | Bearer credential |
| --- | --- | --- |
| Mailflare | MAILFLARE_BASE_URL | MAILFLARE_API_KEY |
| Stalwart | STALWART_BASE_URL | STALWART_TOKEN |

Redirect output from `node import.mjs` into a protected JSON file outside this checkout. Only the browser needs the snapshot. Keep the key on the trusted machine. The client expects a JMAP session at /jmap/session and refuses redirects and cross-origin endpoints. The provider might grant broader permissions than the importer uses. Neither integration has been tested on a live account.

## Verification and next steps

As of December 15, 2026, the [standalone demo](demo/index.html) includes the [motion and sheet changes](https://github.com/ThatGuySam/sams-inbox/commit/32456e948a85b3bfbf38e3200fe818edadd43257). The [Chromium interaction checks](browser.cjs), [phone gesture checks](sheets.test.cjs) and all seven [mock provider tests](import.test.mjs) passed on that build.

Start with the draft exercise below on an iPhone with the keyboard open. Try each hand and check that pulling down on the title dismisses the sheet while selecting text leaves it open. If a gesture fails, see [sheet handling](sheets.jsx). For draft recovery and the opening animation, see [the app](app.js) and [motion styles](style.css).

1. Compare the hosted copy with the [standalone demo](demo/index.html). Check that the pencil opens the tools and the navigation drawer shows the colored categories.
2. Try [swipes](motion.js) in Safari on an iPhone. Check both directions on messages and bundles, then scroll vertically and try an edge swipe. Watch for accidental zoom or browser navigation.
3. Test each importer with a disposable mailbox. Compare read flags before and after importing and keep the exported mail outside the repository.

### Motion and sheets review · December 13, 2026

| [Previous draft](demo/draft-before.png) | [Draft sheet](demo/draft-sheet.png) |
| --- | --- |
| <img src="demo/draft-before.png" width="240" alt="Centered draft dialog with a gap below Save draft"> | <img src="demo/draft-sheet.png" width="240" alt="Bottom sheet with a grip, round close button and Save draft near the lower edge"> |
| The close button sat near the top third of the phone. Closing lost the current text. | The title and surrounding surface accept a downward pull. The 44 px close button stays above the scrolling fields. |

To reproduce on the sample, open Draft email from the pencil menu (or press C), type a note, pull down and reopen Draft email. The text should return. Use Discard and reopen to check that it clears. In Preferences, a short pull on Density should settle without switching the setting. A longer pull closes the sheet. In Commands, scroll up through the list before trying to dismiss.

The touch suite uses Chromium at 360 × 640 and 430 × 932. It starts pulls near the left edge of the title and near the right edge of a setting. These coordinates test gesture handling. Physical thumb comfort, hand coverage, VoiceOver and the iOS keyboard still need device checks.
