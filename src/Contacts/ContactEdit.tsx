// SPDX-FileCopyrightText: © 2017 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { CircleAlertIcon, PlusIcon, XIcon } from "lucide-react";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";

import ConfirmationDialog from "../widgets/ConfirmationDialog";
import { store } from "../store";
import { appendError } from "../store/actions";

import type { CachedCollection } from "../Pim/helpers";

import * as uuid from "uuid";
import ICAL from "ical.js";

import { ContactType } from "../pim-types";

import type { History } from "history";

import GroupsInput from "./GroupsInput";
import { CollectionSelect, errorMessage, FormActions, FormSection } from "./form";

const telTypes = ["Home", "Work", "Cell", "Other"];
const emailTypes = telTypes;
const addressTypes = ["Home", "Work", "Other"];
const imppTypes = ["Jabber", "Hangouts", "Other"];

interface ValueType {
  type: string;
  value: string;
}

function newValue(type = "home"): ValueType {
  return { type, value: "" };
}

type MultiField = "phone" | "email" | "address" | "impp";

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
  impp: { title: "Instant messaging", label: "IMPP", noun: "IMPP address", types: imppTypes, defaultType: "jabber" },
  address: {
    title: "Addresses",
    label: "Address",
    noun: "address",
    types: addressTypes,
    defaultType: "home",
    multiline: true,
  },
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

interface PropsType {
  collections: CachedCollection[];
  initialCollection?: string;
  item?: ContactType;
  onSave: (contact: ContactType, collectionUid: string, originalContact?: ContactType) => Promise<void>;
  onDelete: (contact: ContactType, collectionUid: string) => void;
  onCancel: () => void;
  history: History<any>;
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
  const val = comp.getFirstPropertyValue(propName) as string | null;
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
  comp.updatePropertyWithValue("prodid", "-//iCal.js EteSync Web");
  comp.updatePropertyWithValue("version", "4.0");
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
  const [multi, setMulti] = React.useState<Record<MultiField, ValueType[]>>(() =>
    item
      ? {
          phone: propToValueTypes(item.comp, "tel"),
          email: propToValueTypes(item.comp, "email"),
          address: propToValueTypes(item.comp, "adr"),
          impp: propToValueTypes(item.comp, "impp"),
        }
      : { phone: [newValue()], email: [newValue()], address: [newValue()], impp: [newValue("jabber")] }
  );
  const [org, setOrg] = React.useState(() => (item ? propToString(item.comp, "org") : ""));
  const [title, setTitle] = React.useState(() => (item ? propToString(item.comp, "title") : ""));
  const [note, setNote] = React.useState(() => (item ? propToString(item.comp, "note") : ""));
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
  const [showDeleteDialog, setShowDeleteDialog] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string>();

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

    let fn = [namePrefix, firstName, middleName, lastName].filter((x) => x !== "").join(" ");

    if (fn === "") {
      fn = nameSuffix;
    } else if (nameSuffix !== "") {
      fn = `${fn}, ${nameSuffix}`;
    }

    comp.updatePropertyWithValue("fn", fn);
    comp.updatePropertyWithValue("n", [lastName, firstName, middleName, namePrefix, nameSuffix]);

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

    setProperties("tel", multi.phone);
    setProperties("email", multi.email);
    setProperties("adr", multi.address);
    setProperties(
      "impp",
      multi.impp.map((x) => ({ type: x.type, value: x.value === "" ? "" : `${x.type}:${x.value}` }))
    );

    function setProperty(propName: string, value: string) {
      comp.removeAllProperties(propName);
      if (value !== "") {
        comp.updatePropertyWithValue(propName, value);
      }
    }

    setProperty("org", org);
    setProperty("title", title);
    setProperty("note", note);

    setSaving(true);
    setError(undefined);
    try {
      await props.onSave(contact, collectionUid, item);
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

    props.history.goBack();
  }

  return (
    <>
      <h2 className="text-2xl font-semibold">{item ? "Edit Contact" : "New Contact"}</h2>
      <form className="flex flex-col gap-5" onSubmit={onSubmit}>
        <CollectionSelect
          id="contact-collection"
          collections={collections}
          value={collectionUid}
          disabled={item !== undefined}
          onChange={onCollectionChange}
        />

        <FormSection title="Name">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField
              id="contact-prefix"
              label="Prefix"
              value={name.namePrefix}
              onChange={setNamePart("namePrefix")}
            />
            <TextField
              id="contact-first-name"
              label="First name"
              value={name.firstName}
              onChange={setNamePart("firstName")}
            />
            <TextField
              id="contact-middle-name"
              label="Middle name"
              value={name.middleName}
              onChange={setNamePart("middleName")}
            />
            <TextField
              id="contact-last-name"
              label="Last name"
              value={name.lastName}
              onChange={setNamePart("lastName")}
            />
            <TextField
              id="contact-suffix"
              label="Suffix"
              value={name.nameSuffix}
              onChange={setNamePart("nameSuffix")}
            />
          </div>
        </FormSection>

        {(Object.keys(multiFields) as MultiField[]).map((field) => {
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
                  onClick={() => updateMulti(field, (values) => [...values, newValue(config.defaultType)])}
                >
                  <PlusIcon />
                  Add
                </Button>
              }
            >
              {multi[field].length === 0 ? (
                <p className="text-sm text-muted-foreground">None</p>
              ) : (
                multi[field].map((value, idx) => (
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
                ))
              )}
            </FormSection>
          );
        })}

        <FormSection title="Work">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <TextField id="contact-org" label="Organization" value={org} onChange={setOrg} />
            <TextField id="contact-title" label="Title" value={title} onChange={setTitle} />
          </div>
        </FormSection>

        <FormSection title="More">
          <TextField id="contact-note" label="Note" value={note} onChange={setNote} multiline />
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
        </FormSection>

        {error && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        <FormActions
          onCancel={props.onCancel}
          onDelete={item ? () => setShowDeleteDialog(true) : undefined}
          saving={saving}
        />
      </form>

      <ConfirmationDialog
        title="Delete Confirmation"
        labelOk="Delete"
        destructive
        open={showDeleteDialog}
        onOk={() => props.onDelete(item!, props.initialCollection!)}
        onCancel={() => setShowDeleteDialog(false)}
      >
        Are you sure you would like to delete this contact?
      </ConfirmationDialog>
    </>
  );
}
