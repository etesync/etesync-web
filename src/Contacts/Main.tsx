// SPDX-FileCopyrightText: © 2020 EteSync Authors
// SPDX-License-Identifier: AGPL-3.0-only

import * as React from "react";
import { Switch, Route, useHistory } from "react-router";

import * as Etebase from "etebase";

import {
  DownloadIcon,
  EllipsisVerticalIcon,
  FolderInputIcon,
  HistoryIcon,
  PencilIcon,
  Trash2Icon,
  UploadIcon,
  UserRoundIcon,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { ContactType } from "../pim-types";
import { useCredentials } from "../credentials";
import { useItems, useCollections, getCollectionManager } from "../etebase-helpers";
import { asyncDispatch } from "../store";
import { itemBatch } from "../store/actions";
import { toast } from "sonner";
import { routeResolver } from "../App";
import SearchableAddressBook from "./SearchableAddressBook";
import Sidebar from "./Sidebar";
import Contact from "./Contact";
import LoadingIndicator from "../widgets/LoadingIndicator";
import Container from "../widgets/Container";
import ConfirmationDialog from "../widgets/ConfirmationDialog";
import ContactEdit from "./ContactEdit";
import GroupEdit from "./GroupEdit";
import ContactPanel, { EmptyPanel } from "./Panel";
import { downloadVcf } from "./export";
import MoveDialog from "./MoveDialog";
import ImportDialog from "../Collections/ImportDialog";
import { upcomingDates } from "./birthdays";
import PageNotFound, { PageNotFoundRoute } from "../PageNotFound";
import { cn } from "@/lib/utils";

import {
  type CachedCollection,
  getItemNavigationUid,
  getDecryptCollectionsFunction,
  getDecryptItemsFunction,
  PimFab,
  itemSave,
  itemDelete,
} from "../Pim/helpers";
import ItemChangeHistory from "../Pim/ItemChangeHistory";

const colType = "etebase.vcard";

const decryptCollections = getDecryptCollectionsFunction(colType);
const decryptItems = getDecryptItemsFunction(colType, ContactType.parse);

function plural(count: number, noun: string) {
  return `${count} ${noun}${count === 1 ? "" : "s"}`;
}

type Entries = Map<string, Map<string, ContactType>>;

function ViewActions(props: {
  item: ContactType;
  readOnly: boolean;
  onExport: () => void;
  onMove?: () => void;
  onEdit: () => void;
  onHistory: () => void;
  onDelete: () => void;
}) {
  const noun = props.item.group ? "group" : "contact";
  return (
    <>
      <Button size="sm" disabled={props.readOnly} onClick={props.onEdit}>
        <PencilIcon />
        Edit
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label="Change History"
        title="Change History"
        onClick={props.onHistory}
      >
        <HistoryIcon />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="More actions" title="More actions">
            <EllipsisVerticalIcon />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!props.item.group && (
            <DropdownMenuItem onSelect={props.onExport}>
              <DownloadIcon />
              Export as vCard
            </DropdownMenuItem>
          )}
          {!props.item.group && (
            <DropdownMenuItem disabled={props.readOnly || !props.onMove} onSelect={props.onMove}>
              <FolderInputIcon />
              Move to another address book
            </DropdownMenuItem>
          )}
          <DropdownMenuItem variant="destructive" disabled={props.readOnly} onSelect={props.onDelete}>
            <Trash2Icon />
            Delete {noun}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

export default function ContactsMain() {
  const [entries, setEntries] = React.useState<Entries>();
  const [cachedCollections, setCachedCollections] = React.useState<CachedCollection[]>();
  const [searchQuery, setSearchQuery] = React.useState("");
  const [filterByGroup, setFilterByGroup] = React.useState<string>();
  const [deleting, setDeleting] = React.useState<ContactType>();
  const [checked, setChecked] = React.useState<Set<string>>(() => new Set());
  const [deletingChecked, setDeletingChecked] = React.useState(false);
  const [moving, setMoving] = React.useState<ContactType>();
  const [showBirthdays, setShowBirthdays] = React.useState(false);
  const [importInto, setImportInto] = React.useState<CachedCollection>();
  const history = useHistory();
  const etebase = useCredentials()!;
  const collections = useCollections(etebase, colType);
  const items = useItems(etebase, colType);

  const entriesRef = React.useRef(entries);
  entriesRef.current = entries;
  const waiters = React.useRef(new Set<() => boolean>());

  React.useEffect(() => {
    if (!collections || !items) {
      return;
    }
    (async () => {
      const colEntries = await decryptCollections(collections);
      const entries = await decryptItems(items);

      setCachedCollections(colEntries);
      setEntries(entries);
    })();
  }, [items, collections]);

  React.useEffect(() => {
    for (const waiter of Array.from(waiters.current)) {
      if (waiter()) {
        waiters.current.delete(waiter);
      }
    }
  }, [entries]);

  const flatEntries = React.useMemo(() => {
    const ret: ContactType[] = [];
    for (const col of entries?.values() ?? []) {
      for (const item of col.values()) {
        ret.push(item);
      }
    }
    return ret;
  }, [entries]);

  const allGroups = React.useMemo(() => flatEntries.filter((x) => x.group), [flatEntries]);
  const today = new Date().toDateString();
  const upcoming = React.useMemo(() => upcomingDates(flatEntries, new Date()), [flatEntries, today]);

  React.useEffect(() => {
    if (!entries || checked.size === 0) {
      return;
    }
    const existing = new Set(
      Array.from(checked).filter((id) => {
        const [colUid, itemUid] = id.split("|");
        return entries.get(colUid)?.has(itemUid);
      })
    );
    if (existing.size !== checked.size) {
      setChecked(existing);
    }
  }, [entries]);

  if (!entries || !cachedCollections) {
    return <LoadingIndicator className="mx-auto mt-10" />;
  }

  const listRoute = routeResolver.getRoute("pim.contacts");

  /** Resolves with the decrypted entry once a saved change shows up, so the panel can show it right away. */
  function waitForEntry(find: (entries: Entries) => ContactType | undefined, timeout = 15000) {
    return new Promise<ContactType | undefined>((resolve) => {
      const check = () => {
        const found = entriesRef.current && find(entriesRef.current);
        if (found) {
          resolve(found);
        }
        return !!found;
      };
      if (check()) {
        return;
      }
      waiters.current.add(check);
      setTimeout(() => {
        waiters.current.delete(check);
        resolve(undefined);
      }, timeout);
    });
  }

  async function onItemSave(
    item: ContactType,
    collectionUid: string,
    originalItem?: ContactType
  ): Promise<ContactType | undefined> {
    const collection = collections!.find((x) => x.uid === collectionUid)!;
    const previous = originalItem?.itemUid ? entries!.get(collectionUid)?.get(originalItem.itemUid) : undefined;
    await itemSave(etebase, collection, items!, item, collectionUid, originalItem);
    return waitForEntry((current) => {
      const col = current.get(collectionUid);
      if (originalItem?.itemUid) {
        const updated = col?.get(originalItem.itemUid);
        return updated !== previous ? updated : undefined;
      }
      return Array.from(col?.values() ?? []).find((x) => x.uid === item.uid);
    });
  }

  async function onItemDelete(item: ContactType, collectionUid: string) {
    const collection = collections!.find((x) => x.uid === collectionUid)!;
    await itemDelete(etebase, collection, items!, item, collectionUid);

    history.replace(listRoute);
  }

  function isReadOnly(colUid: string) {
    return collections!.find((x) => x.uid === colUid)?.accessLevel === Etebase.CollectionAccessLevel.ReadOnly;
  }

  function checkedContacts() {
    return Array.from(checked)
      .map((id) => {
        const [colUid, itemUid] = id.split("|");
        return entries!.get(colUid)?.get(itemUid);
      })
      .filter((x): x is ContactType => !!x);
  }

  async function deleteChecked() {
    const contacts = checkedContacts();
    const writable = contacts.filter((x) => !isReadOnly(x.collectionUid!));
    const byCollection = new Map<string, ContactType[]>();
    for (const contact of writable) {
      byCollection.set(contact.collectionUid!, [...(byCollection.get(contact.collectionUid!) ?? []), contact]);
    }
    let deleted = 0;
    try {
      for (const [colUid, list] of byCollection) {
        const collection = collections!.find((x) => x.uid === colUid)!;
        const itemMgr = getCollectionManager(etebase).getItemManager(collection);
        const eteItems = list.map((contact) => {
          const eteItem = items!.get(colUid)!.get(contact.itemUid!)!;
          const meta = eteItem.getMeta();
          meta.mtime = Date.now();
          eteItem.setMeta(meta);
          eteItem.delete(true);
          return eteItem;
        });
        await asyncDispatch(itemBatch(collection, itemMgr, eteItems));
        deleted += list.length;
      }
    } catch (e) {
      toast.error(`Could not delete the contacts: ${e instanceof Error ? e.message : e}`);
    }
    setChecked(new Set());
    const skipped = contacts.length - writable.length;
    if (deleted > 0) {
      toast.success(`Deleted ${plural(deleted, "contact")}`);
    }
    if (skipped > 0) {
      toast.warning(`${plural(skipped, "contact")} in read-only address books weren't deleted`);
    }
    const open = history.location.pathname.split("/")[3];
    if (open && writable.some((x) => getItemNavigationUid(x) === decodeURIComponent(open))) {
      history.replace(listRoute);
    }
  }

  async function addCheckedToGroup(group: ContactType) {
    const contacts = checkedContacts();
    const inCollection = contacts.filter((x) => x.collectionUid === group.collectionUid);
    const added = inCollection.filter((x) => !group.members.includes(x.uid));
    if (added.length > 0) {
      const updated = group.clone();
      for (const contact of added) {
        updated.comp.addPropertyWithValue("member", `urn:uuid:${contact.uid}`);
      }
      try {
        await onItemSave(updated, group.collectionUid!, group);
      } catch (e) {
        toast.error(`Could not update group "${group.fn}": ${e instanceof Error ? e.message : e}`);
        return;
      }
    }
    const messages = [`Added ${plural(added.length, "contact")} to ${group.fn}.`];
    const already = inCollection.length - added.length;
    if (already > 0) {
      messages.push(`${plural(already, "contact")} already in it.`);
    }
    const other = contacts.length - inCollection.length;
    if (other > 0) {
      messages.push(`${plural(other, "contact")} in other address books can't join it.`);
    }
    (other > 0 ? toast.warning : toast.success)(messages.join(" "));
    setChecked(new Set());
  }

  const groupOptions = allGroups
    .map((group) => ({
      group,
      label: cachedCollections.length > 1 ? `${group.fn} (${collectionName(group.collectionUid!)})` : group.fn,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));

  function moveTargets(item: ContactType) {
    return cachedCollections!
      .filter((x) => x.collection.uid !== item.collectionUid && !isReadOnly(x.collection.uid))
      .map((x) => ({ uid: x.collection.uid, name: x.metadata.name ?? "" }));
  }

  function groupsOf(item: ContactType) {
    return allGroups.filter((g) => g.collectionUid === item.collectionUid && g.members.includes(item.uid));
  }

  /**
   * Groups are per address book, so memberships in the old one's groups are dropped. The copy is created before the
   * original is deleted, so a failure never loses the contact.
   */
  async function moveContact(item: ContactType, targetUid: string) {
    const sourceUid = item.collectionUid!;
    const source = collections!.find((x) => x.uid === sourceUid)!;
    const groups = groupsOf(item);
    const moved = await onItemSave(item.clone(), targetUid);
    await itemDelete(etebase, source, items!, item, sourceUid);

    const failed: string[] = [];
    for (const group of groups) {
      const updated = group.clone();
      const members = updated.members.filter((uid) => uid !== item.uid);
      updated.comp.removeAllProperties("member");
      for (const member of members) {
        updated.comp.addPropertyWithValue("member", `urn:uuid:${member}`);
      }
      try {
        await onItemSave(updated, sourceUid, group);
      } catch {
        failed.push(group.fn);
      }
    }

    setMoving(undefined);
    const removed = groups.map((g) => g.fn).filter((x) => !failed.includes(x));
    const messages = [`Moved ${item.fn || "the contact"} to ${collectionName(targetUid)}.`];
    if (removed.length > 0) {
      messages.push(
        `Removed from ${plural(removed.length, "group")} in ${collectionName(sourceUid)}: ${removed.join(", ")}.`
      );
    }
    if (failed.length > 0) {
      messages.push(`Could not update ${failed.join(", ")}.`);
    }
    (failed.length > 0 ? toast.warning : toast.success)(messages.join(" "), { duration: 8000 });
    history.replace(moved?.itemUid ? itemRoute(moved) : listRoute);
  }

  function itemRoute(item: ContactType, edit = false) {
    const name = edit ? `pim.contacts._id.edit.${item.group ? "group" : "contact"}` : "pim.contacts._id";
    return routeResolver.getRoute(name, { itemUid: getItemNavigationUid(item) });
  }

  function showItem(item: ContactType) {
    history.push(itemRoute(item));
  }

  function onSaved(saved: ContactType | undefined) {
    history.replace(saved?.itemUid ? itemRoute(saved) : listRoute);
  }

  function closePanel() {
    history.push(listRoute);
  }

  function collectionName(colUid: string) {
    return cachedCollections!.find((x) => x.collection.uid === colUid)?.metadata.name;
  }

  function renderNewPanel(group: boolean) {
    const Edit = group ? GroupEdit : ContactEdit;
    return (
      <ContactPanel label={group ? "New group" : "New contact"} onClose={() => history.replace(listRoute)}>
        <Edit
          collections={cachedCollections!}
          onSave={onItemSave}
          onDelete={onItemDelete}
          onClose={() => history.replace(listRoute)}
          onSaved={onSaved}
          allGroups={allGroups}
        />
      </ContactPanel>
    );
  }

  function renderItemPanel(navigationUid: string, edit: boolean) {
    const [colUid, itemUid] = navigationUid.split("|");
    const item = entries!.get(colUid)?.get(itemUid);
    if (!item) {
      return (
        <ContactPanel label="Contact details" onClose={closePanel}>
          <PageNotFound />
        </ContactPanel>
      );
    }

    const collection = collections!.find((x) => x.uid === colUid)!;
    const readOnly = collection.accessLevel === Etebase.CollectionAccessLevel.ReadOnly;
    const noun = item.group ? "group" : "contact";

    if (edit && !readOnly) {
      const Edit = item.group ? GroupEdit : ContactEdit;
      const view = () => history.replace(itemRoute(item));
      return (
        <ContactPanel label={`Edit ${noun}`} title={collectionName(colUid)} onClose={view}>
          <Edit
            key={itemUid}
            initialCollection={item.collectionUid}
            item={item}
            collections={cachedCollections!}
            onSave={onItemSave}
            onDelete={onItemDelete}
            onClose={view}
            onSaved={onSaved}
            allGroups={allGroups}
          />
        </ContactPanel>
      );
    }

    return (
      <ContactPanel
        label={item.group ? "Group details" : "Contact details"}
        title={collectionName(colUid)}
        onClose={closePanel}
        actions={
          <ViewActions
            item={item}
            readOnly={readOnly}
            onEdit={() => history.push(itemRoute(item, true))}
            onHistory={() => history.push(routeResolver.getRoute("pim.contacts._id.log", { itemUid: navigationUid }))}
            onDelete={() => setDeleting(item)}
            onExport={() => downloadVcf([item], item.fn)}
            onMove={moveTargets(item).length > 0 ? () => setMoving(item) : undefined}
          />
        }
      >
        <Contact
          item={item}
          groups={
            item.group
              ? undefined
              : allGroups.filter((g) => g.collectionUid === item.collectionUid && g.members.includes(item.uid))
          }
          members={
            item.group
              ? flatEntries.filter(
                  (c) => !c.group && c.collectionUid === item.collectionUid && item.members.includes(c.uid)
                )
              : undefined
          }
          onMemberClick={showItem}
        />
      </ContactPanel>
    );
  }

  const newContact = () => history.push(routeResolver.getRoute("pim.contacts.new.contact"));
  const newGroup = () => history.push(routeResolver.getRoute("pim.contacts.new.group"));
  const contactCount = flatEntries.length - allGroups.length;

  return (
    <>
      <Switch>
        <Route
          path={routeResolver.getRoute("pim.contacts._id.log")}
          render={({ match }) => {
            // We have this path outside because we don't want the item existing check
            const [colUid, itemUid] = match.params.itemUid!.split("|");
            const cachedCollection = cachedCollections!.find((x) => x.collection.uid === colUid);
            return (
              <div className="min-w-0 flex-1 overflow-y-auto">
                <Container>
                  {cachedCollection ? (
                    <ItemChangeHistory collection={cachedCollection} itemUid={itemUid} />
                  ) : (
                    <PageNotFound />
                  )}
                </Container>
              </div>
            );
          }}
        />
        <Route
          path={[
            routeResolver.getRoute("pim.contacts.new.contact"),
            routeResolver.getRoute("pim.contacts.new.group"),
            routeResolver.getRoute("pim.contacts._id.edit.contact"),
            routeResolver.getRoute("pim.contacts._id.edit.group"),
            routeResolver.getRoute("pim.contacts._id"),
            listRoute,
          ]}
          exact
          render={({ match }) => {
            let panel: React.ReactNode = null;
            let selected: string | undefined;
            if (match.path === routeResolver.getRoute("pim.contacts.new.contact")) {
              panel = renderNewPanel(false);
            } else if (match.path === routeResolver.getRoute("pim.contacts.new.group")) {
              panel = renderNewPanel(true);
            } else if (match.path !== listRoute) {
              selected = (match.params as { itemUid: string }).itemUid;
              panel = renderItemPanel(selected, match.path !== routeResolver.getRoute("pim.contacts._id"));
            }

            return (
              <div className="flex min-h-0 min-w-0 flex-1">
                <aside className="hidden w-60 shrink-0 overflow-y-auto border-r bg-background lg:block">
                  <Sidebar
                    groups={allGroups}
                    contactCount={contactCount}
                    filterByGroup={filterByGroup}
                    setFilterByGroup={setFilterByGroup}
                    newGroup={newGroup}
                    editGroup={showItem}
                    showBirthdays={showBirthdays}
                    setShowBirthdays={setShowBirthdays}
                    birthdayCount={upcoming.length}
                  />
                </aside>
                <div
                  className={cn(
                    "min-h-0 min-w-0 flex-1 flex-col bg-background md:flex md:w-80 md:flex-none md:border-r lg:w-96",
                    panel ? "hidden" : "flex"
                  )}
                >
                  <SearchableAddressBook
                    entries={flatEntries}
                    selected={selected}
                    searchQuery={searchQuery}
                    setSearchQuery={setSearchQuery}
                    filterByGroup={filterByGroup}
                    setFilterByGroup={setFilterByGroup}
                    onItemClick={showItem}
                    onNewContactClick={newContact}
                    onNewGroupClick={newGroup}
                    checked={checked}
                    setChecked={setChecked}
                    groupOptions={groupOptions}
                    onAddCheckedToGroup={addCheckedToGroup}
                    showBirthdays={showBirthdays}
                    setShowBirthdays={setShowBirthdays}
                    upcoming={upcoming}
                    onDeleteChecked={() => setDeletingChecked(true)}
                    onExportChecked={() => {
                      const contacts = checkedContacts();
                      downloadVcf(contacts, contacts.length === 1 ? contacts[0].fn : "Contacts");
                    }}
                    menu={
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="shrink-0"
                            aria-label="Address book options"
                            title="Address book options"
                          >
                            <EllipsisVerticalIcon />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="min-w-56">
                          <DropdownMenuLabel>Export as vCard</DropdownMenuLabel>
                          {cachedCollections.map((col) => {
                            const colEntries = Array.from(entries.get(col.collection.uid)?.values() ?? []);
                            return (
                              <DropdownMenuItem
                                key={col.collection.uid}
                                disabled={colEntries.length === 0}
                                onSelect={() => downloadVcf(colEntries, col.metadata.name ?? "Contacts")}
                              >
                                <DownloadIcon />
                                <span className="flex-1">Export {col.metadata.name}</span>
                                <span className="text-xs text-muted-foreground tabular-nums">
                                  {colEntries.filter((x) => !x.group).length}
                                </span>
                              </DropdownMenuItem>
                            );
                          })}
                          {cachedCollections.some((col) => !isReadOnly(col.collection.uid)) && (
                            <>
                              <DropdownMenuSeparator />
                              <DropdownMenuLabel>Import from vCard</DropdownMenuLabel>
                              {cachedCollections
                                .filter((col) => !isReadOnly(col.collection.uid))
                                .map((col) => (
                                  <DropdownMenuItem key={col.collection.uid} onSelect={() => setImportInto(col)}>
                                    <UploadIcon />
                                    <span className="flex-1">Import into {col.metadata.name}</span>
                                  </DropdownMenuItem>
                                ))}
                            </>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    }
                  />
                </div>
                {panel ?? (
                  <div className="hidden min-w-0 flex-1 md:flex">
                    <EmptyPanel
                      icon={<UserRoundIcon />}
                      title={contactCount === 0 ? "No contacts yet" : "No contact selected"}
                      description={
                        contactCount === 0
                          ? "Create a contact to get started."
                          : "Choose a contact from the list to see its details."
                      }
                    />
                  </div>
                )}
                {!panel && (
                  <div className="md:hidden">
                    <PimFab label="New contact" onClick={newContact} />
                  </div>
                )}
              </div>
            );
          }}
        />
        <PageNotFoundRoute />
      </Switch>

      <ConfirmationDialog
        title="Delete Confirmation"
        labelOk="Delete"
        destructive
        open={!!deleting}
        onOk={async () => {
          const item = deleting!;
          setDeleting(undefined);
          await onItemDelete(item, item.collectionUid!);
        }}
        onCancel={() => setDeleting(undefined)}
      >
        Are you sure you would like to delete this {deleting?.group ? "group" : "contact"}?
      </ConfirmationDialog>

      <MoveDialog
        contact={moving}
        targets={moving ? moveTargets(moving) : []}
        groups={moving ? groupsOf(moving) : []}
        onCancel={() => setMoving(undefined)}
        onMove={moveContact}
      />

      <ConfirmationDialog
        title={`Delete ${plural(checked.size, "contact")}?`}
        labelOk="Delete"
        destructive
        open={deletingChecked}
        onOk={async () => {
          setDeletingChecked(false);
          await deleteChecked();
        }}
        onCancel={() => setDeletingChecked(false)}
      >
        The selected contacts will be deleted from your address books. This can't be undone.
      </ConfirmationDialog>

      {importInto && <ImportDialog collection={importInto} open onClose={() => setImportInto(undefined)} />}
    </>
  );
}
