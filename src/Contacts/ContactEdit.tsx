// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { CameraIcon, CircleAlertIcon, PlusIcon, Trash2Icon, XIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import ConfirmationDialog from "../widgets/ConfirmationDialog";
import { Avatar } from "../widgets/Avatar";
import { store } from "../store";
import { appendError } from "../store/actions";

import type { CachedCollection } from "../Pim/helpers";

import * as uuid from "uuid";
import ICAL from "ical.js";
import moment from "moment";

import { ContactType } from "../pim-types";

import GroupsInput from "./GroupsInput";
import UnsavedChangesGuard from "./UnsavedChangesGuard";
import PhotoCropDialog from "./PhotoCropDialog";
import { photoUrl, setPhoto } from "./photo";
import { anniversaryProps, type ContactDate, isValidDate, parseContactDate, setContactDate } from "./dates";
import { CollectionSelect, errorMessage, FormActions, FormSection } from "./form";

const telTypes = ["Home", "Work", "Cell", "Other"];
const emailTypes = telTypes;
const addressTypes = ["Home", "Work", "Other"];
const imppTypes = ["Jabber", "Hangouts", "Other"];
const urlTypes = ["Home", "Work", "Other"];

interface ValueType {
  type: string;
  value: string;
}

function newValue(type = "home"): ValueType {
  return { type, value: "" };
}

type MultiField = "phone" | "email" | "address" | "url" | "impp";

interface MultiFieldConfig {
  title: string;
  label: string;
  noun: string;
  types: string[];
  defaultType: string;
  inputType?: string;
  multiline?: boolean;
}

const multiFields: Record<MultiField, MultiFieldConfig> = {
  phone: {
    title: "Phone numbers",
    label: "Phone",
    noun: "phone number",
    types: telTypes,
    defaultType: "home",
    inputType: "tel",
  },
  email: {
    title: "Emails",
    label: "Email",
    noun: "email address",
    types: emailTypes,
    defaultType: "home",
    inputType: "email",
  },
  address: {
    title: "Addresses",
    label: "Address",
    noun: "address",
    types: addressTypes,
    defaultType: "home",
    multiline: true,
  },
  url: { title: "Websites", label: "Website", noun: "website", types: urlTypes, defaultType: "home", inputType: "url" },
  impp: { title: "Instant messaging", label: "IMPP", noun: "IMPP address", types: imppTypes, defaultType: "jabber" },
};

const multiFieldProps: Record<MultiField, string> = {
  phone: "tel",
  email: "email",
  address: "adr",
  url: "url",
  impp: "impp",
};

type OptionalField =
  "namePrefix" | "middleName" | "nameSuffix" | "birthday" | "anniversary" | "org" | "title" | "note" | "groups";

const optionalFields: OptionalField[] = [
  "namePrefix",
  "middleName",
  "nameSuffix",
  "birthday",
  "anniversary",
  "org",
  "title",
  "note",
  "groups",
];

const addFieldMenu: { label: string; field: MultiField | OptionalField }[] = [
  { label: "Phone", field: "phone" },
  { label: "Email", field: "email" },
  { label: "Address", field: "address" },
  { label: "Website", field: "url" },
  { label: "Instant messaging", field: "impp" },
  { label: "Birthday", field: "birthday" },
  { label: "Anniversary", field: "anniversary" },
  { label: "Organization", field: "org" },
  { label: "Title", field: "title" },
  { label: "Note", field: "note" },
  { label: "Groups", field: "groups" },
  { label: "Prefix", field: "namePrefix" },
  { label: "Middle name", field: "middleName" },
  { label: "Suffix", field: "nameSuffix" },
];

const fieldIds: Record<OptionalField, string> = {
  namePrefix: "contact-prefix",
  middleName: "contact-middle-name",
  nameSuffix: "contact-suffix",
  birthday: "contact-birthday",
  anniversary: "contact-anniversary",
  org: "contact-org",
  title: "contact-title",
  note: "contact-note",
  groups: "contact-groups",
};

function capitalize(x: string) {
  return x.charAt(0).toUpperCase() + x.slice(1);
}

function ValueRow(props: {
  id: string;
  config: MultiFieldConfig;
  value: ValueType;
  onChange: (value: ValueType) => void;
  onRemove: () => void;
}) {
  const { id, config, value, onChange, onRemove } = props;
  const typeOptions = config.types.map((x) => x.toLowerCase());
  if (value.type && !typeOptions.includes(value.type)) {
    typeOptions.push(value.type);
  }

  const inputProps = {
    id,
    "aria-label": config.label,
    placeholder: config.label,
    value: value.value,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
      onChange({ ...value, value: e.target.value }),
  };

  return (
    <div className="flex items-start gap-2">
      <div className="min-w-0 flex-1">
        {config.multiline ? (
          <Textarea rows={2} className="min-h-9" {...inputProps} />
        ) : (
          <Input type={config.inputType ?? "text"} {...inputProps} />
        )}
      </div>
      <Select value={value.type} onValueChange={(type) => onChange({ ...value, type })}>
        <SelectTrigger className="w-28 shrink-0 sm:w-32" aria-label={`${capitalize(config.noun)} type`}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {typeOptions.map((x) => (
            <SelectItem key={x} value={x}>
              {capitalize(x)}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="shrink-0 text-muted-foreground"
        aria-label={`Remove ${config.noun}`}
        title={`Remove ${config.noun}`}
        onClick={onRemove}
      >
        <XIcon />
      </Button>
    </div>
  );
}

function TextField(props: {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  className?: string;
}) {
  const { id, label, value, onChange, multiline, className } = props;
  return (
    <div className={className}>
      <Label htmlFor={id} className="mb-2">
        {label}
      </Label>
      {multiline ? (
        <Textarea id={id} rows={3} value={value} onChange={(e) => onChange(e.target.value)} />
      ) : (
        <Input id={id} value={value} onChange={(e) => onChange(e.target.value)} />
      )}
    </div>
  );
}

interface DateState {
  month: string;
  day: string;
  year: string;
  /** The stored value when the form couldn't parse it, kept unless the field is edited. */
  unparsed?: string;
  changed: boolean;
}

function initialDate(item: ContactType | undefined, propNames: string[]): DateState {
  const state: DateState = { month: "", day: "", year: "", changed: false };
  const prop = propNames.map((name) => item?.comp.getFirstProperty(name)).find((x) => x);
  if (!prop) {
    return state;
  }
  const date = parseContactDate(prop);
  if (!date) {
    return { ...state, unparsed: String(prop.toJSON()[3] ?? "") };
  }
  return { ...state, month: String(date.month), day: String(date.day), year: date.year?.toString() ?? "" };
}

/** Returns null for an empty field and undefined for an invalid one. */
function dateFromState(state: DateState): ContactDate | null | undefined {
  const day = state.day.trim();
  const year = state.year.trim();
  if (state.month === "" && day === "" && year === "") {
    return null;
  }
  if (!/^\d{1,2}$/.test(day) || (year !== "" && !/^\d{4}$/.test(year))) {
    return undefined;
  }
  const date: ContactDate = { month: Number(state.month), day: Number(day) };
  if (year !== "") {
    date.year = Number(year);
  }
  return isValidDate(date) ? date : undefined;
}

function DateField(props: { id: string; label: string; value: DateState; onChange: (value: DateState) => void }) {
  const { id, label, value } = props;
  const lower = label.toLowerCase();
  const months = React.useMemo(() => {
    const format = new Intl.DateTimeFormat(moment.locale(), { month: "long" });
    return Array.from({ length: 12 }, (_x, i) => format.format(new Date(2000, i, 1)));
  }, []);
  const empty = value.month === "" && value.day === "" && value.year === "" && value.unparsed === undefined;

  function update(part: Partial<DateState>) {
    props.onChange({ ...value, ...part, unparsed: undefined, changed: true });
  }

  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm leading-none font-medium">{label}</legend>
      <div className="flex items-start gap-2">
        <Select value={value.month} onValueChange={(month) => update({ month })}>
          <SelectTrigger id={id} className="min-w-0 flex-1" aria-label={`${label} month`}>
            <SelectValue placeholder="Month" />
          </SelectTrigger>
          <SelectContent>
            {months.map((name, idx) => (
              <SelectItem key={name} value={String(idx + 1)}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          className="w-16 shrink-0"
          inputMode="numeric"
          aria-label={`${label} day`}
          placeholder="Day"
          value={value.day}
          onChange={(e) => update({ day: e.target.value })}
        />
        <Input
          className="w-20 shrink-0"
          inputMode="numeric"
          aria-label={`${label} year`}
          placeholder="Year"
          title="Optional"
          value={value.year}
          onChange={(e) => update({ year: e.target.value })}
        />
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="shrink-0 text-muted-foreground"
          aria-label={`Remove ${lower}`}
          title={`Remove ${lower}`}
          disabled={empty}
          onClick={() => update({ month: "", day: "", year: "" })}
        >
          <XIcon />
        </Button>
      </div>
      {value.unparsed !== undefined && (
        <p className="mt-1 text-sm text-muted-foreground">Currently stored as “{value.unparsed}”.</p>
      )}
    </fieldset>
  );
}

interface PropsType {
  collections: CachedCollection[];
  initialCollection?: string;
  item?: ContactType;
  onSave: (
    contact: ContactType,
    collectionUid: string,
    originalContact?: ContactType
  ) => Promise<ContactType | undefined>;
  onDelete: (contact: ContactType, collectionUid: string) => void;
  onClose: () => void;
  onSaved: (saved: ContactType | undefined) => void;
  allGroups: ContactType[];
}

interface NameState {
  namePrefix: string;
  firstName: string;
  middleName: string;
  lastName: string;
  nameSuffix: string;
}

function initialName(item?: ContactType): NameState {
  const name: NameState = { namePrefix: "", firstName: "", middleName: "", lastName: "", nameSuffix: "" };
  if (!item) {
    return name;
  }
  if (item.n) {
    name.lastName = item.n[0] ?? "";
    name.firstName = item.n[1] ?? "";
    name.middleName = item.n[2] ?? "";
    name.namePrefix = item.n[3] ?? "";
    name.nameSuffix = item.n[4] ?? "";
    return name;
  }

  let parts = item.fn.trim().split(",");
  if (parts.length > 2 && parts[0] !== "" && parts[parts.length - 1] !== "") {
    name.nameSuffix = parts.pop() || "";
  }
  parts = parts.join(",").split(" ");
  if (parts.length === 1) {
    name.firstName = parts[0];
  } else if (parts.length === 2) {
    name.firstName = parts[0];
    name.lastName = parts[1];
  } else if (parts.length > 2) {
    name.firstName = parts.slice(0, parts.length - 2).join(" ");
    name.middleName = parts[parts.length - 2];
    name.lastName = parts[parts.length - 1];
  }
  return name;
}

function displayName(name: NameState) {
  const nameSuffix = name.nameSuffix.trim();
  const fn = [name.namePrefix, name.firstName, name.middleName, name.lastName]
    .map((x) => x.trim())
    .filter((x) => x !== "")
    .join(" ");
  if (fn === "") {
    return nameSuffix;
  }
  return nameSuffix !== "" ? `${fn}, ${nameSuffix}` : fn;
}

function typeToString(type: unknown) {
  if (Array.isArray(type)) {
    return type.join(",").toLowerCase();
  }
  return typeof type === "string" ? type.toLowerCase() : "";
}

function propToValueTypes(comp: ICAL.Component, propName: string): ValueType[] {
  return comp.getAllProperties(propName).map((prop) => {
    const type = typeToString(prop.toJSON()[1].type) || "home";
    let value = (prop.getFirstValue() as string) ?? "";
    if (propName === "impp" && value.startsWith(`${type}:`)) {
      value = value.substring(type.length + 1);
    }
    return { type, value };
  });
}

function propToString(comp: ICAL.Component, propName: string) {
  const val = comp.getFirstPropertyValue(propName) as string | string[] | null;
  if (Array.isArray(val)) {
    return val.filter((x) => x).join("; ");
  }
  return val ? val : "";
}

function collectionGroups(allGroups: ContactType[], collectionUid: string) {
  const groups: Record<string, ContactType> = {};
  for (const group of allGroups) {
    if (collectionUid === group.collectionUid) {
      groups[group.fn] = group;
    }
  }
  return groups;
}

function addMetadata(item: ContactType, uid: string, isGroup: boolean) {
  const comp = item.comp;
  // ical.js reads and writes vCard 4 syntax only when VERSION:4.0 is the first property, as RFC 6350 requires, and
  // vCard 3 syntax otherwise. Keep the version the existing values were parsed as so they're written back validly.
  const isNew = comp.getAllProperties().length === 0;
  const version = isNew || comp.getFirstPropertyValue("version") === "4.0" ? "4.0" : "3.0";
  const props = comp.getAllProperties().filter((prop) => prop.name !== "version");
  comp.removeAllProperties();
  comp.addPropertyWithValue("version", version);
  for (const prop of props) {
    comp.addProperty(prop);
  }
  comp.updatePropertyWithValue("prodid", "-//iCal.js EteSync Web");
  comp.updatePropertyWithValue("uid", uid);
  comp.updatePropertyWithValue("rev", ICAL.Time.now());
  if (isGroup) {
    comp.updatePropertyWithValue("kind", "group");
  }
}

export default function ContactEdit(props: PropsType) {
  const { item, collections, allGroups } = props;

  const [uid] = React.useState(() => item?.uid ?? uuid.v4());
  const [name, setName] = React.useState(() => initialName(item));
  const [initialMulti] = React.useState<Record<MultiField, ValueType[]>>(() => {
    const ret = {} as Record<MultiField, ValueType[]>;
    for (const field of Object.keys(multiFields) as MultiField[]) {
      ret[field] = item ? propToValueTypes(item.comp, multiFieldProps[field]) : [];
    }
    if (!item) {
      ret.phone = [newValue()];
      ret.email = [newValue()];
    }
    return ret;
  });
  const [multi, setMulti] = React.useState(initialMulti);
  const [originalName] = React.useState(name);
  const [focusTarget, setFocusTarget] = React.useState<string>();
  const [org, setOrg] = React.useState(() => (item ? propToString(item.comp, "org") : ""));
  const [title, setTitle] = React.useState(() => (item ? propToString(item.comp, "title") : ""));
  const [note, setNote] = React.useState(() => (item ? propToString(item.comp, "note") : ""));
  const [birthday, setBirthday] = React.useState(() => initialDate(item, ["bday"]));
  const [anniversary, setAnniversary] = React.useState(() => initialDate(item, anniversaryProps));
  const [collectionUid, setCollectionUid] = React.useState(
    () => props.initialCollection ?? collections[0]?.collection.uid ?? ""
  );
  const [groupsOfCollection, setGroupsOfCollection] = React.useState(() => collectionGroups(allGroups, collectionUid));
  const [originalGroups] = React.useState(() =>
    Object.values(groupsOfCollection)
      .filter((group) => group.members.includes(uid))
      .map((group) => group.fn)
  );
  const [selectedGroups, setSelectedGroups] = React.useState<string[]>(originalGroups);
  // Fields that had a value stay in the form when it's cleared, so it doesn't vanish while being edited.
  const [added, setAdded] = React.useState<Set<OptionalField>>(() => new Set(optionalFields.filter(hasValue)));
  const [showDeleteDialog, setShowDeleteDialog] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();
  const [photo, setPhotoState] = React.useState<{ url?: string; changed: boolean }>(() => ({
    url: item && photoUrl(item),
    changed: false,
  }));
  const [cropFile, setCropFile] = React.useState<File>();
  const fileInput = React.useRef<HTMLInputElement>(null);
  const leaving = React.useRef(false);

  const snapshot = JSON.stringify([
    name,
    multi,
    org,
    title,
    note,
    [birthday.month, birthday.day, birthday.year, birthday.unparsed],
    [anniversary.month, anniversary.day, anniversary.year, anniversary.unparsed],
    collectionUid,
    selectedGroups,
    photo.url,
  ]);
  const [baseline] = React.useState(snapshot);
  const dirty = snapshot !== baseline;

  React.useEffect(() => {
    if (!focusTarget) {
      return undefined;
    }
    // After the menu that added the field has closed and stopped managing focus.
    const id = setTimeout(() => {
      document.getElementById(focusTarget)?.focus();
      setFocusTarget(undefined);
    }, 0);
    return () => clearTimeout(id);
  }, [focusTarget]);

  function hasValue(field: OptionalField) {
    switch (field) {
      case "namePrefix":
      case "middleName":
      case "nameSuffix":
        return name[field] !== "";
      case "birthday":
      case "anniversary": {
        const date = field === "birthday" ? birthday : anniversary;
        return date.month !== "" || date.day !== "" || date.year !== "" || date.unparsed !== undefined;
      }
      case "org":
        return org !== "";
      case "title":
        return title !== "";
      case "note":
        return note !== "";
      case "groups":
        return selectedGroups.length > 0;
    }
  }

  function shown(field: MultiField | OptionalField) {
    if (field in multiFields) {
      return multi[field as MultiField].length > 0;
    }
    return added.has(field as OptionalField) || hasValue(field as OptionalField);
  }

  function addField(field: MultiField | OptionalField) {
    if (field in multiFields) {
      const multiField = field as MultiField;
      setFocusTarget(`contact-${multiField}-${multi[multiField].length}`);
      updateMulti(multiField, (values) => [...values, newValue(multiFields[multiField].defaultType)]);
    } else {
      setAdded((prev) => new Set(prev).add(field as OptionalField));
      setFocusTarget(fieldIds[field as OptionalField]);
    }
  }

  function setNamePart(part: keyof NameState) {
    return (value: string) => setName((prev) => ({ ...prev, [part]: value }));
  }

  function updateMulti(field: MultiField, update: (values: ValueType[]) => ValueType[]) {
    setMulti((prev) => ({ ...prev, [field]: update(prev[field]) }));
  }

  function onCollectionChange(value: string) {
    setCollectionUid(value);
    setGroupsOfCollection(collectionGroups(allGroups, value));
    setSelectedGroups([]);
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) {
      return;
    }

    const dates: [string, DateState, string[]][] = [
      ["Birthday", birthday, ["bday"]],
      ["Anniversary", anniversary, anniversaryProps],
    ];
    for (const [label, state] of dates) {
      if (state.changed && dateFromState(state) === undefined) {
        setError(`${label} is not a valid date. Choose a month and day, and optionally a four-digit year.`);
        return;
      }
    }

    const contact = item ? item.clone() : new ContactType(new ICAL.Component(["vcard", [], []]));

    const comp = contact.comp;
    addMetadata(contact, uid, false);

    const groupSaves: { group: ContactType; original?: ContactType }[] = [];
    for (const group of selectedGroups) {
      if (!groupsOfCollection[group]) {
        const newGroup = new ContactType(new ICAL.Component(["vcard", [], []]));
        addMetadata(newGroup, uuid.v4(), true);
        newGroup.comp.updatePropertyWithValue("fn", group.trim());
        newGroup.comp.updatePropertyWithValue("member", `urn:uuid:${uid}`);
        groupSaves.push({ group: newGroup });
      } else if (!originalGroups.includes(group)) {
        const oldGroup = groupsOfCollection[group];
        const updatedGroup = oldGroup.clone();
        updatedGroup.comp.addPropertyWithValue("member", `urn:uuid:${uid}`);
        groupSaves.push({ group: updatedGroup, original: oldGroup });
      }
    }

    for (const removed of originalGroups.filter((x) => !selectedGroups.includes(x))) {
      const deletedGroup = groupsOfCollection[removed];
      const updatedGroup = deletedGroup.clone();
      const members = updatedGroup.members.filter((member) => member !== uid);
      updatedGroup.comp.removeAllProperties("member");
      for (const member of members) {
        updatedGroup.comp.addPropertyWithValue("member", `urn:uuid:${member}`);
      }
      groupSaves.push({ group: updatedGroup, original: deletedGroup });
    }

    const lastName = name.lastName.trim();
    const firstName = name.firstName.trim();
    const middleName = name.middleName.trim();
    const namePrefix = name.namePrefix.trim();
    const nameSuffix = name.nameSuffix.trim();

    if (!item || JSON.stringify(name) !== JSON.stringify(originalName)) {
      comp.updatePropertyWithValue("fn", displayName(name));
      comp.updatePropertyWithValue("n", [lastName, firstName, middleName, namePrefix, nameSuffix]);
    }

    function setProperties(propName: string, source: ValueType[]) {
      comp.removeAllProperties(propName);
      for (const x of source) {
        if (x.value === "") {
          continue;
        }

        const prop = new ICAL.Property(propName, comp);
        prop.setParameter("type", x.type.includes(",") ? x.type.split(",") : x.type);
        prop.setValue(x.value);
        comp.addProperty(prop);
      }
    }

    // Only rewrite what was edited, so values this form doesn't fully understand (e.g. Apple's grouped labels or
    // structured organizations) survive unrelated edits.
    for (const field of Object.keys(multiFields) as MultiField[]) {
      if (JSON.stringify(multi[field]) === JSON.stringify(initialMulti[field])) {
        continue;
      }
      const values =
        field === "impp"
          ? multi.impp.map((x) => ({ type: x.type, value: x.value === "" ? "" : `${x.type}:${x.value}` }))
          : multi[field];
      setProperties(multiFieldProps[field], values);
    }

    function setProperty(propName: string, value: string) {
      if (item && value === propToString(item.comp, propName)) {
        return;
      }
      comp.removeAllProperties(propName);
      if (value !== "") {
        comp.updatePropertyWithValue(propName, value);
      }
    }

    setProperty("org", org);
    setProperty("title", title);
    setProperty("note", note);

    if (photo.changed) {
      setPhoto(comp, photo.url);
    }

    for (const [, state, propNames] of dates) {
      if (state.changed) {
        setContactDate(comp, propNames, dateFromState(state) ?? undefined);
      }
    }

    setSaving(true);
    setError(undefined);
    let saved: ContactType | undefined;
    try {
      saved = await props.onSave(contact, collectionUid, item);
    } catch (err) {
      setError(`Could not save the contact: ${errorMessage(err)}`);
      setSaving(false);
      return;
    }

    // The contact is saved at this point, so a failed group update is reported but doesn't keep the form open:
    // saving a new contact again would create a duplicate.
    const groupErrors: Error[] = [];
    for (const { group, original } of groupSaves) {
      try {
        await props.onSave(group, collectionUid, original);
      } catch (err) {
        groupErrors.push(new Error(`Could not update group "${group.fn}": ${errorMessage(err)}`));
      }
    }
    if (groupErrors.length > 0) {
      store.dispatch(appendError(groupErrors));
    }

    leaving.current = true;
    props.onSaved(saved);
  }

  return (
    <>
      <UnsavedChangesGuard
        shouldBlock={() => !leaving.current && dirty}
        message="You have changes to this contact that haven't been saved."
      />
      <form className="flex min-h-full flex-col" onSubmit={onSubmit}>
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-5 p-4 sm:p-6">
          <div className="flex flex-col items-center gap-4 sm:flex-row">
            <Avatar key={photo.url} name={displayName(name) || undefined} seed={uid} src={photo.url} size="xl" />
            <div className="flex flex-col items-center gap-2 sm:items-start">
              <h2 className="text-2xl font-semibold">{item ? "Edit Contact" : "New Contact"}</h2>
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()}>
                  <CameraIcon />
                  {photo.url ? "Change photo" : "Add photo"}
                </Button>
                {photo.url && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setPhotoState({ url: undefined, changed: true })}
                  >
                    <Trash2Icon />
                    Remove photo
                  </Button>
                )}
              </div>
              <input
                ref={fileInput}
                type="file"
                accept="image/*"
                aria-label="Photo file"
                className="hidden"
                onChange={(e) => {
                  setCropFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </div>
          </div>
          <CollectionSelect
            id="contact-collection"
            collections={collections}
            value={collectionUid}
            disabled={item !== undefined}
            onChange={onCollectionChange}
          />

          <FormSection title="Name">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {shown("namePrefix") && (
                <TextField
                  id="contact-prefix"
                  label="Prefix"
                  value={name.namePrefix}
                  onChange={setNamePart("namePrefix")}
                />
              )}
              <TextField
                id="contact-first-name"
                label="First name"
                value={name.firstName}
                onChange={setNamePart("firstName")}
              />
              {shown("middleName") && (
                <TextField
                  id="contact-middle-name"
                  label="Middle name"
                  value={name.middleName}
                  onChange={setNamePart("middleName")}
                />
              )}
              <TextField
                id="contact-last-name"
                label="Last name"
                value={name.lastName}
                onChange={setNamePart("lastName")}
              />
              {shown("nameSuffix") && (
                <TextField
                  id="contact-suffix"
                  label="Suffix"
                  value={name.nameSuffix}
                  onChange={setNamePart("nameSuffix")}
                />
              )}
            </div>
          </FormSection>

          {(Object.keys(multiFields) as MultiField[])
            .filter((field) => shown(field))
            .map((field) => {
              const config = multiFields[field];
              return (
                <FormSection
                  key={field}
                  title={config.title}
                  action={
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Add ${config.noun}`}
                      title={`Add ${config.noun}`}
                      onClick={() => addField(field)}
                    >
                      <PlusIcon />
                      Add
                    </Button>
                  }
                >
                  {multi[field].map((value, idx) => (
                    <ValueRow
                      key={idx}
                      id={`contact-${field}-${idx}`}
                      config={config}
                      value={value}
                      onChange={(newVal) =>
                        updateMulti(field, (values) => values.map((x, i) => (i === idx ? newVal : x)))
                      }
                      onRemove={() => updateMulti(field, (values) => values.filter((_x, i) => i !== idx))}
                    />
                  ))}
                </FormSection>
              );
            })}

          {(shown("birthday") || shown("anniversary")) && (
            <FormSection title="Dates">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {shown("birthday") && (
                  <DateField id="contact-birthday" label="Birthday" value={birthday} onChange={setBirthday} />
                )}
                {shown("anniversary") && (
                  <DateField
                    id="contact-anniversary"
                    label="Anniversary"
                    value={anniversary}
                    onChange={setAnniversary}
                  />
                )}
              </div>
            </FormSection>
          )}

          {(shown("org") || shown("title")) && (
            <FormSection title="Work">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {shown("org") && <TextField id="contact-org" label="Organization" value={org} onChange={setOrg} />}
                {shown("title") && <TextField id="contact-title" label="Title" value={title} onChange={setTitle} />}
              </div>
            </FormSection>
          )}

          {(shown("note") || shown("groups")) && (
            <FormSection title="More">
              {shown("note") && <TextField id="contact-note" label="Note" value={note} onChange={setNote} multiline />}
              {shown("groups") && (
                <div>
                  <Label htmlFor="contact-groups" className="mb-2">
                    Groups
                  </Label>
                  <GroupsInput
                    id="contact-groups"
                    value={selectedGroups}
                    options={Object.keys(groupsOfCollection)}
                    onChange={setSelectedGroups}
                  />
                </div>
              )}
            </FormSection>
          )}

          <div className="border-t pt-5">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline">
                  <PlusIcon />
                  Add field
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="start"
                className="max-h-80 min-w-48 overflow-y-auto"
                onCloseAutoFocus={(e) => e.preventDefault()}
              >
                {addFieldMenu
                  .filter(({ field }) => field in multiFields || !shown(field))
                  .map(({ label, field }) => (
                    <DropdownMenuItem key={field} onSelect={() => addField(field)}>
                      {label}
                    </DropdownMenuItem>
                  ))}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>

          {error && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
        </div>
        <FormActions
          onCancel={props.onClose}
          onDelete={item ? () => setShowDeleteDialog(true) : undefined}
          saving={saving}
          dirty={dirty}
        />
      </form>

      <PhotoCropDialog
        file={cropFile}
        onCancel={() => setCropFile(undefined)}
        onApply={(url) => {
          setCropFile(undefined);
          setPhotoState({ url, changed: true });
        }}
      />

      <ConfirmationDialog
        title="Delete Confirmation"
        labelOk="Delete"
        destructive
        open={showDeleteDialog}
        onOk={() => {
          leaving.current = true;
          setShowDeleteDialog(false);
          props.onDelete(item!, props.initialCollection!);
        }}
        onCancel={() => setShowDeleteDialog(false)}
      >
        Are you sure you would like to delete this contact?
      </ConfirmationDialog>
    </>
  );
}
