// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import type ICAL from "ical.js";
import moment from "moment";
import {
  CakeIcon,
  CheckIcon,
  CopyIcon,
  HeartIcon,
  InfoIcon,
  MailIcon,
  MapPinIcon,
  MessageCircleIcon,
  PhoneIcon,
  StickyNoteIcon,
  TagIcon,
  UsersIcon,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { Avatar } from "../widgets/Avatar";

import type { ContactType } from "../pim-types";

import { photoUrl } from "./photo";
import { contactDates, customDateLabelProps, formatContactDate } from "./dates";

function CopyButton(props: { text: string }) {
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!copied) {
      return undefined;
    }
    const id = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(id);
  }, [copied]);

  return (
    <Button
      variant="ghost"
      size="icon-sm"
      className="text-muted-foreground"
      aria-label={copied ? "Copied" : "Copy"}
      title={copied ? "Copied" : "Copy"}
      onClick={() => {
        navigator.clipboard?.writeText(props.text).then(
          () => setCopied(true),
          () => undefined
        );
      }}
    >
      {copied ? <CheckIcon /> : <CopyIcon />}
    </Button>
  );
}

interface RowType {
  primary: string;
  secondary?: string;
  href?: string;
  copy?: boolean;
  multiline?: boolean;
}

function Section(props: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="flex gap-4 py-4">
      <span className="mt-0.5 flex size-5 shrink-0 text-muted-foreground [&_svg]:size-5" aria-hidden>
        {props.icon}
      </span>
      <div className="min-w-0 flex-1">
        <h3 className="mb-1 text-xs font-medium tracking-wide text-muted-foreground uppercase">{props.title}</h3>
        {props.children}
      </div>
    </section>
  );
}

function Rows(props: { rows: RowType[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {props.rows.map((row, idx) => (
        <li key={idx} className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            {row.href ? (
              <a href={row.href} className="break-words text-link hover:underline">
                {row.primary}
              </a>
            ) : (
              <span className={row.multiline ? "break-words whitespace-pre-wrap" : "break-words"}>{row.primary}</span>
            )}
            {row.secondary && <span className="ml-2 text-sm text-muted-foreground">{row.secondary}</span>}
          </div>
          {row.copy && <CopyButton text={row.primary} />}
        </li>
      ))}
    </ul>
  );
}

function valueToString(value: unknown): string {
  if (Array.isArray(value)) {
    return value
      .flat()
      .map((x) => valueToString(x))
      .filter((x) => x !== "")
      .join(", ");
  }
  if (value === null || value === undefined) {
    return "";
  }
  return value.toString();
}

function capitalize(x: string) {
  return x.charAt(0).toUpperCase() + x.slice(1).toLowerCase();
}

function typeLabel(prop: ICAL.Property) {
  const type = prop.getParameter("type") as string | string[] | undefined;
  const types = (Array.isArray(type) ? type : type ? [type] : []).filter((x) => x.toLowerCase() !== "pref");
  return types.map(capitalize).join(", ") || undefined;
}

const handledProps = [
  "tel",
  "email",
  "impp",
  "adr",
  "bday",
  "anniversary",
  "x-anniversary",
  "x-abdate",
  "org",
  "title",
  "note",
  "rev",
  "prodid",
  "uid",
  "fn",
  "n",
  "version",
  "photo",
  "kind",
  "member",
];

interface PropsType {
  item: ContactType;
  groups?: ContactType[];
  members?: ContactType[];
  onMemberClick?: (member: ContactType) => void;
}

export default function Contact(props: PropsType) {
  const { item: contact, groups, members, onMemberClick } = props;
  const comp = contact.comp;
  const name = contact.fn;

  const revProp = comp.getFirstProperty("rev");
  const lastModified = revProp
    ? `Modified ${moment((revProp.getFirstValue() as ICAL.Time).toJSDate()).format("LLLL")}`
    : undefined;

  function rows(propName: string, toRow: (value: any, prop: ICAL.Property) => RowType): RowType[] {
    return comp
      .getAllProperties(propName)
      .flatMap((prop) => prop.getValues().map((value) => toRow(value, prop)))
      .filter((row) => row.primary !== "");
  }

  const phones = rows("tel", (value, prop) => {
    const primary = valueToString(value);
    return { primary, secondary: typeLabel(prop), href: `tel:${primary.replace(/^tel:/, "")}`, copy: true };
  });
  const emails = rows("email", (value, prop) => {
    const primary = valueToString(value);
    return { primary, secondary: typeLabel(prop), href: `mailto:${primary}`, copy: true };
  });
  const impps = rows("impp", (value) => {
    const raw = valueToString(value);
    const sep = raw.indexOf(":");
    return {
      primary: raw.substring(sep + 1),
      secondary: sep > 0 ? capitalize(raw.substring(0, sep)) : undefined,
      href: raw,
      copy: true,
    };
  });
  const addresses = rows("adr", (value, prop) => ({
    primary: valueToString(value),
    secondary: typeLabel(prop),
    copy: true,
    multiline: true,
  }));
  const dates: RowType[] = contactDates(comp).map((x) => ({
    primary: x.date ? formatContactDate(x.date) : x.raw,
    secondary: x.label,
  }));
  const dateLabels = customDateLabelProps(comp);
  const others = comp
    .getAllProperties()
    .filter((prop) => !handledProps.includes(prop.name) && !dateLabels.includes(prop))
    .flatMap((prop) => prop.getValues().map((value) => ({ primary: valueToString(value), secondary: prop.name })))
    .filter((row) => row.primary !== "");
  const note = comp.getFirstPropertyValue("note") as string | null;

  const photo = photoUrl(contact);
  const subtitle = [comp.getFirstPropertyValue("title"), valueToString(comp.getFirstPropertyValue("org"))]
    .filter((x) => x)
    .join(" · ");
  const empty =
    [phones, emails, impps, addresses, dates, others].every((x) => x.length === 0) &&
    !note &&
    !groups?.length &&
    !members;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 p-4 sm:p-6">
      <header className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
        {contact.group ? (
          <span className="flex size-24 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground [&_svg]:size-10">
            <UsersIcon />
          </span>
        ) : (
          <Avatar key={photo} name={name} seed={contact.uid} src={photo} size="xl" />
        )}
        <div className="min-w-0">
          <h2 className="text-2xl font-semibold break-words">{name}</h2>
          {subtitle && <p className="mt-1 text-muted-foreground">{subtitle}</p>}
          {contact.group && <p className="mt-1 text-muted-foreground">Group</p>}
        </div>
      </header>
      {empty && <p className="text-sm text-muted-foreground">No details yet.</p>}
      <div className={empty ? "hidden" : "divide-y rounded-xl border px-4"}>
        {phones.length > 0 && (
          <Section title="Phone" icon={<PhoneIcon />}>
            <Rows rows={phones} />
          </Section>
        )}
        {emails.length > 0 && (
          <Section title="Email" icon={<MailIcon />}>
            <Rows rows={emails} />
          </Section>
        )}
        {impps.length > 0 && (
          <Section title="Instant messaging" icon={<MessageCircleIcon />}>
            <Rows rows={impps} />
          </Section>
        )}
        {addresses.length > 0 && (
          <Section title="Address" icon={<MapPinIcon />}>
            <Rows rows={addresses} />
          </Section>
        )}
        {dates.length > 0 && (
          <Section title="Dates" icon={dates[0].secondary === "Birthday" ? <CakeIcon /> : <HeartIcon />}>
            <Rows rows={dates} />
          </Section>
        )}
        {groups && groups.length > 0 && (
          <Section title="Groups" icon={<TagIcon />}>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {groups.map((group) => (
                <Badge key={group.uid} variant="secondary">
                  {group.fn}
                </Badge>
              ))}
            </div>
          </Section>
        )}
        {members && (
          <Section title="Members" icon={<UsersIcon />}>
            {members.length > 0 ? (
              <ul className="flex flex-col gap-2 pt-1">
                {members.map((member) => (
                  <li key={member.uid}>
                    <button
                      type="button"
                      className="-mx-2 flex w-full items-center gap-2 rounded-md px-2 py-1 text-left outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/50"
                      onClick={() => onMemberClick?.(member)}
                    >
                      <Avatar name={member.fn} seed={member.uid} src={photoUrl(member)} size="sm" />
                      <span className="truncate">{member.fn}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-muted-foreground">No contacts in this group yet.</p>
            )}
          </Section>
        )}
        {note && (
          <Section title="Note" icon={<StickyNoteIcon />}>
            <p className="break-words whitespace-pre-wrap">{note}</p>
          </Section>
        )}
        {others.length > 0 && (
          <Section title="Other" icon={<InfoIcon />}>
            <Rows rows={others} />
          </Section>
        )}
      </div>
      {lastModified && <p className="text-xs text-muted-foreground">{lastModified}</p>}
    </div>
  );
}
