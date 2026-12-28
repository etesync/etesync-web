// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import { toast } from "sonner";

export default function register() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) {
    return;
  }

  // The old worker serves the page and the new one only takes over afterwards, so without reloading, a normal refresh
  // after a deploy shows the previous version. Once the user has started using the page, ask instead of losing edits.
  let interacted = false;
  for (const event of ["pointerdown", "keydown"]) {
    window.addEventListener(event, () => (interacted = true), { once: true, capture: true });
  }

  let hadController = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!hadController) {
      hadController = true;
      return;
    }
    if (!interacted) {
      window.location.reload();
      return;
    }
    toast.info("A new version of EteSync is available.", {
      duration: Number.POSITIVE_INFINITY,
      action: { label: "Reload", onClick: () => window.location.reload() },
    });
  });

  window.addEventListener("load", () => {
    navigator.serviceWorker.register(`${import.meta.env.BASE_URL}service-worker.js`).catch((error) => {
      console.error("Error during service worker registration:", error);
    });
  });
}
