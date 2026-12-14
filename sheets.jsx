// SPDX-License-Identifier: MIT
import React from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { Drawer } from "vaul";

const root = createRoot(document.getElementById("panels"));
let current,
  returnTo,
  dragged = false,
  session = 0;
function render(open) {
  const { title, html, navigation } = current;
  flushSync(() =>
    root.render(
      <Drawer.Root
        key={session}
        open={open}
        direction={navigation ? "left" : "bottom"}
        onDrag={() => {
          dragged = true;
        }}
        scrollLockTimeout={100}
        closeThreshold={0.28}
        onOpenChange={(next) => {
          if (!next) sheets.close();
        }}
      >
        <Drawer.Portal>
          <Drawer.Overlay className="scrim" />
          <Drawer.Content
            className={navigation ? "panel drawer" : "panel tray"}
            aria-describedby={undefined}
            onCloseAutoFocus={(event) => event.preventDefault()}
            onPointerDownCapture={() => {
              dragged = false;
            }}
            onClickCapture={(event) => {
              if (dragged && event.detail) {
                event.preventDefault();
                event.stopPropagation();
              }
            }}
          >
            <div className="title">
              <Drawer.Title>{title}</Drawer.Title>
              <button aria-label="Close" data-a="close">
                <svg aria-hidden="true">
                  <use href="#iX" />
                </svg>
              </button>
            </div>
            <div
              className="contents"
              onScroll={({ currentTarget }) =>
                currentTarget.classList.toggle("scrolled", currentTarget.scrollTop > 0)
              }
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>,
    ),
  );
}

// Only the escaped templates from app.js enter the sheet. Keep the existing
// synchronous command handlers and let Vaul own the portal, focus trap and drag.
const sheets = (window.InboxSheets = {
  get open() {
    return !!document.querySelector('.panel[data-state="open"]');
  },
  show(title, html, navigation) {
    if (!this.open) {
      session++;
      returnTo = document.activeElement;
    }
    current = { title, html, navigation };
    render(true);
    const panel = document.querySelector(".panel");
    panel.querySelector(".contents").scrollTop = 0;
    panel
      .querySelectorAll("input,textarea")
      .forEach((field) => field.setAttribute("data-vaul-no-drag", ""));
    panel.querySelector("button").focus({ preventScroll: true });
    return panel;
  },
  close() {
    if (!this.open) return;
    render(false);
    returnTo?.focus({ preventScroll: true });
  },
});
