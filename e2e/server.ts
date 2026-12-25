import * as Etebase from "etebase";

export const serverUrl = `http://${process.env.ETEBASE_TEST_HOST ?? "127.0.0.1:3735"}/`;
export const PASSWORD = "SomePassword123!";

export const COL_TYPES = {
  contacts: "etebase.vcard",
  calendar: "etebase.vevent",
  tasks: "etebase.vtodo",
} as const;

export const DEFAULT_COLLECTIONS = {
  contacts: "My Contacts",
  calendar: "My Calendar",
  tasks: "My Tasks",
} as const;

export interface TestAccount {
  username: string;
  password: string;
  etebase: Etebase.Account;
}

// The SQLite test server intermittently fails writes with "database is locked" or a 500.
async function withRetry<T>(fn: () => Promise<T>, attempts = 5): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      const transient = /database is locked|500|Internal Server Error/i.test(String(e));
      if (!transient || i >= attempts) {
        throw e;
      }
      await new Promise((resolve) => setTimeout(resolve, 200 * i));
    }
  }
}

let counter = 0;
export function randomUsername(prefix = "e2e") {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${process.pid}_${counter}_${Math.random().toString(36).slice(2, 6)}`;
}

export async function createAccount(opts: { withDefaultCollections?: boolean; prefix?: string } = {}) {
  await Etebase.ready;
  const username = randomUsername(opts.prefix);
  const etebase = await withRetry(() =>
    Etebase.Account.signup({ username, email: `${username}@localhost` }, PASSWORD, serverUrl)
  );
  const account: TestAccount = { username, password: PASSWORD, etebase };
  if (opts.withDefaultCollections ?? true) {
    for (const key of Object.keys(COL_TYPES) as (keyof typeof COL_TYPES)[]) {
      await createCollection(account, COL_TYPES[key], DEFAULT_COLLECTIONS[key]);
    }
  }
  return account;
}

export async function createCollection(account: TestAccount, type: string, name: string, color?: string) {
  const colMgr = account.etebase.getCollectionManager();
  const col = await colMgr.create(type, { name, mtime: Date.now(), color }, "");
  await withRetry(() => colMgr.upload(col));
  return col;
}

export async function listCollections(account: TestAccount, type?: string) {
  const colMgr = account.etebase.getCollectionManager();
  const types = type ? [type] : Object.values(COL_TYPES);
  const ret: Etebase.Collection[] = [];
  let stoken: string | null | undefined;
  for (;;) {
    const res = await colMgr.list(types, { stoken });
    ret.push(...res.data.filter((c) => !c.isDeleted));
    stoken = res.stoken;
    if (res.done) {
      break;
    }
  }
  return ret;
}

export async function findCollection(account: TestAccount, name: string) {
  const col = (await listCollections(account)).find((c) => c.getMeta().name === name);
  if (!col) {
    throw new Error(`Collection ${name} not found`);
  }
  return col;
}

export async function addItem(account: TestAccount, collectionName: string, uid: string, content: string) {
  const col = await findCollection(account, collectionName);
  const itemMgr = account.etebase.getCollectionManager().getItemManager(col);
  const item = await itemMgr.create({ name: uid, mtime: Date.now() }, content);
  await withRetry(() => itemMgr.batch([item]));
  return item;
}

/** Returns the decrypted content of all non-deleted items in a collection. */
export async function listItemContents(account: TestAccount, collectionName: string) {
  const col = await findCollection(account, collectionName);
  const itemMgr = account.etebase.getCollectionManager().getItemManager(col);
  const ret: string[] = [];
  let stoken: string | null | undefined;
  for (;;) {
    const res = await itemMgr.list({ stoken });
    for (const item of res.data) {
      if (!item.isDeleted) {
        ret.push(await item.getContent(Etebase.OutputFormat.String));
      }
    }
    stoken = res.stoken;
    if (res.done) {
      break;
    }
  }
  return ret;
}

export function vcard(opts: { uid: string; fn: string; email?: string; tel?: string; org?: string; note?: string }) {
  const lines = ["BEGIN:VCARD", "VERSION:4.0", `UID:${opts.uid}`, `FN:${opts.fn}`];
  if (opts.email) {
    lines.push(`EMAIL;TYPE=home:${opts.email}`);
  }
  if (opts.tel) {
    lines.push(`TEL;TYPE=cell:${opts.tel}`);
  }
  if (opts.org) {
    lines.push(`ORG:${opts.org}`);
  }
  if (opts.note) {
    lines.push(`NOTE:${opts.note}`);
  }
  lines.push("END:VCARD");
  return lines.join("\r\n");
}

function icalDate(d: Date, allDay = false) {
  const iso = d
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");
  return allDay ? iso.slice(0, 8) : iso;
}

export function vevent(opts: {
  uid: string;
  summary: string;
  start: Date;
  end: Date;
  allDay?: boolean;
  location?: string;
  description?: string;
  rrule?: string;
}) {
  const dt = (name: string, d: Date) =>
    opts.allDay ? `${name};VALUE=DATE:${icalDate(d, true)}` : `${name}:${icalDate(d)}`;
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//etesync-web e2e//EN",
    "BEGIN:VEVENT",
    `UID:${opts.uid}`,
    `DTSTAMP:${icalDate(new Date())}`,
    `SUMMARY:${opts.summary}`,
    dt("DTSTART", opts.start),
    dt("DTEND", opts.end),
  ];
  if (opts.location) {
    lines.push(`LOCATION:${opts.location}`);
  }
  if (opts.description) {
    lines.push(`DESCRIPTION:${opts.description}`);
  }
  if (opts.rrule) {
    lines.push(`RRULE:${opts.rrule}`);
  }
  lines.push("END:VEVENT", "END:VCALENDAR");
  return lines.join("\r\n");
}

export function vtodo(opts: {
  uid: string;
  summary: string;
  due?: Date;
  status?: "NEEDS-ACTION" | "COMPLETED" | "IN-PROCESS" | "CANCELLED";
  priority?: number;
  categories?: string[];
  description?: string;
  relatedTo?: string;
}) {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//etesync-web e2e//EN",
    "BEGIN:VTODO",
    `UID:${opts.uid}`,
    `DTSTAMP:${icalDate(new Date())}`,
    `SUMMARY:${opts.summary}`,
  ];
  if (opts.due) {
    lines.push(`DUE:${icalDate(opts.due)}`);
  }
  if (opts.status) {
    lines.push(`STATUS:${opts.status}`);
  }
  if (opts.priority !== undefined) {
    lines.push(`PRIORITY:${opts.priority}`);
  }
  if (opts.categories?.length) {
    lines.push(`CATEGORIES:${opts.categories.join(",")}`);
  }
  if (opts.description) {
    lines.push(`DESCRIPTION:${opts.description}`);
  }
  if (opts.relatedTo) {
    lines.push(`RELATED-TO:${opts.relatedTo}`);
  }
  lines.push("END:VTODO", "END:VCALENDAR");
  return lines.join("\r\n");
}
