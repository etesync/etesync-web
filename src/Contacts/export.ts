// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type { ContactType } from "../pim-types";

export function vcfContent(contacts: ContactType[]) {
  return contacts.map((contact) => `${contact.toIcal().replace(/\r?\n/g, "\r\n").trimEnd()}\r\n`).join("");
}

export function vcfFilename(name: string) {
  const safe = name
    .replace(/[\\/:*?"<>|\p{Cc}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
  return `${safe || "contacts"}.vcf`;
}

/** Downloads the contacts as a single .vcf file. */
export function downloadVcf(contacts: ContactType[], name: string) {
  const blob = new Blob([vcfContent(contacts)], { type: "text/vcard;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = vcfFilename(name);
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
