// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import type { ContactType } from "../pim-types";
import { downloadText, exportFilename, vcardContent } from "../Pim/export";

export function vcfContent(contacts: ContactType[]) {
  return vcardContent(contacts.map((contact) => contact.toIcal()));
}

export function vcfFilename(name: string) {
  return exportFilename(name, "vcf", "contacts");
}

/** Downloads the contacts as a single .vcf file. */
export function downloadVcf(contacts: ContactType[], name: string) {
  downloadText(vcfContent(contacts), vcfFilename(name), "text/vcard");
}
