// SPDX-FileCopyrightText: © 2026 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import ICAL from "ical.js";

import type { ContactType } from "../pim-types";

import { isVCard3 } from "./dates";

// ical.js escapes commas in vCard 4 URI values, which turns "data:image/jpeg;base64,..." photos into
// "data:image/jpeg;base64\,..." that other clients can't read. RFC 6350 only escapes text values. Reading still
// unescapes, so photos saved that way are repaired on the next save.
const uriType = ICAL.design.vcard.value.uri;
ICAL.design.vcard.value.uri = { ...uriType, toICAL: (value: string) => value };

function firstParam(prop: ICAL.Property, name: string) {
  const value = prop.getParameter(name) as string | string[] | undefined;
  return (Array.isArray(value) ? value[0] : value)?.trim();
}

function computePhotoUrl(comp: ICAL.Component): string | undefined {
  const prop = comp.getFirstProperty("photo");
  if (!prop) {
    return undefined;
  }
  const value = String(prop.getFirstValue() ?? "").trim();
  if (!value) {
    return undefined;
  }

  const encoding = firstParam(prop, "encoding")?.toLowerCase();
  if (prop.type === "binary" || encoding === "b" || encoding === "base64") {
    const type = firstParam(prop, "type")?.toLowerCase() || "jpeg";
    const mime = type.includes("/") ? type : `image/${type}`;
    return `data:${mime};base64,${value.replace(/\s/g, "")}`;
  }
  if (/^data:image\//i.test(value) || /^https?:\/\//i.test(value)) {
    return value;
  }
  return undefined;
}

const cache = new WeakMap<ContactType, string | undefined>();

/** A URL for the contact's PHOTO that an <img> can show, if it has one. */
export function photoUrl(contact: ContactType) {
  if (!cache.has(contact)) {
    cache.set(contact, computePhotoUrl(contact.comp));
  }
  return cache.get(contact);
}

/** Replaces the photo with a JPEG data URL, or removes it, in the form the contact's vCard version expects. */
export function setPhoto(comp: ICAL.Component, jpegDataUrl: string | undefined) {
  comp.removeAllProperties("photo");
  if (!jpegDataUrl) {
    return;
  }
  if (isVCard3(comp)) {
    const base64 = jpegDataUrl.substring(jpegDataUrl.indexOf(",") + 1);
    comp.addProperty(new ICAL.Property(["photo", { encoding: "b", type: "JPEG" }, "binary", base64]));
  } else {
    comp.addProperty(new ICAL.Property(["photo", {}, "uri", jpegDataUrl]));
  }
}
