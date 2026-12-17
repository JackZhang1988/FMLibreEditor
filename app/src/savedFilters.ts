// The filters the user saved under a name, in the player list and in the staff list: what is kept, how it is read back,
// and the hook the filter bars use. Each list keeps its own. They are kept in `localStorage`, which anyone can edit and
// which can be unavailable (a private window, blocked site data): every access is guarded, and every entry is checked
// field by field, with a default for what is wrong. A list may also have ready-made filters, which the app comes with.

import { useState } from "react";
import { PLAYER_ATTRIBUTES, STAFF_ATTRIBUTES } from "./AttributeFilters";
import { isNumberText, readPersonFields, textOr, type PersonFilterFields } from "./FilterBar";
import { intlLocale } from "./i18n";
import { playerListText } from "./labels";
import { NO_PLAYER_FILTERS, POSITION_ORDER, type PlayerFilterFields } from "./PlayerFilters";
import { isRecord } from "./restore";
import type { ColumnOrder } from "./SortHeader";
import { NO_STAFF_FILTERS, readStaffFields, type StaffFilterFields } from "./StaffFilters";
import type { PlayerColumnSort, PlayerOrder, PlayerSort, StaffColumnSort, StaffOrder, StaffSort } from "./types";
import { convertWageAmount, isWagePeriod, wagePeriod, type WagePeriod } from "./wagePeriod";

/** The most filters a list keeps, and the longest name one has. */
export const MAX_SAVED = 20;
export const MAX_NAME_LENGTH = 50;

/** A filter the user saved: what the filter bar held and how the list was sorted, under a name of the user's own. */
export interface SavedFilter<Fields, Order> {
  /** As the user typed it. */
  name: string;
  fields: Fields;
  /** The sort a column header was clicked for; null for the order the list starts in. */
  order: Order | null;
}

/**
 * A filter the app comes with, which the select offers before the saved ones. It is applied as they are, and is
 * neither deleted nor replaced: what the bar holds once it is applied can be changed, and saved under a name.
 */
export interface ReadyFilter<Fields, Order> {
  /** What the app knows it by, e.g. `wonderkids`; never shown. */
  key: string;
  /** Its name in the select. */
  name: string;
  fields: Fields;
  order: Order | null;
}

/** What one list's saved filters are: where they are kept, and how what is kept there is read back. */
export interface SavedFilterKind<Fields, Order> {
  /** Where they are kept: a JSON array of `SavedFilter`. */
  storageKey: string;
  /** The bar with no filter in it, whose fields a saved filter is compared by. */
  none: Fields;
  /** The list's ready-made filters, in the order the select offers them. */
  ready: readonly ReadyFilter<Fields, Order>[];
  readFields: (value: unknown) => Fields;
  /** Turns `fields` into what is stored; omitted when `fields` are stored as they are. */
  writeFields?: (fields: Fields) => unknown;
  readOrder: (value: unknown) => Order | null;
}

/** Every sort of each list; the types make the build fail when a sort is added without being listed here. */
const PLAYER_SORTS: Record<PlayerSort, true> = {
  currentAbility: true,
  potentialAbility: true,
  age: true,
  name: true,
  nation: true,
  club: true,
  contractExpires: true,
  value: true,
};
const STAFF_SORTS: Record<StaffSort, true> = {
  currentAbility: true,
  potentialAbility: true,
  age: true,
  name: true,
  nation: true,
  club: true,
};

const POSITION_KEYS: ReadonlySet<string> = new Set(POSITION_ORDER);

/** The ids of the columns each list can add that sort it (see columns.tsx): a saved sort may be by one of them. */
const attributeIds = (groups: readonly { keys: readonly string[] }[]) =>
  groups.flatMap(({ keys }) => keys.map((key) => `attribute.${key}` as const));
const PLAYER_COLUMN_SORTS: ReadonlySet<string> = new Set([
  "fullName",
  "height",
  "wage",
  "transferListed",
  "loanListed",
  ...attributeIds(PLAYER_ATTRIBUTES.groups),
  ...POSITION_ORDER.map((key) => `position.${key}` as const),
] satisfies PlayerColumnSort[]);
const STAFF_COLUMN_SORTS: ReadonlySet<string> = new Set([
  "fullName",
  "contractExpires",
  ...attributeIds(STAFF_ATTRIBUTES.groups),
] satisfies StaffColumnSort[]);

/** Trait bits as a stored value holds them: whole numbers 0–63 the game names a trait for, each at most once. */
function readTraitBits(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const bits = value.filter(
    (bit): bit is number =>
      typeof bit === "number" && Number.isInteger(bit) && bit >= 0 && bit <= 63 && bit !== 61 && bit !== 62,
  );
  return [...new Set(bits)];
}

/** A stored injury or ban choice: anyone, only those who are, or only those who are not. */
function healthState(value: unknown): "only" | "excluded" | "" {
  return value === "only" || value === "excluded" ? value : "";
}

/** Converts a stored wage filter text from the period it was saved in to the active wage period. */
function convertWageText(text: string, from: WagePeriod): string {
  if (text === "" || from === wagePeriod) {
    return text;
  }
  const amount = Number(text.trim());
  return Number.isFinite(amount) && amount >= 0 ? String(convertWageAmount(amount, from)) : text;
}

/**
 * The fields of the player filter bar from a stored value; a field that is missing or is not what the bar holds is
 * empty. Wage bounds saved under another wage period (or before wage periods existed, taken as weekly) are converted to
 * the active period. It also brings the bar back after the language, currency or wage period was switched (see
 * `restore.ts`).
 */
export function readFields(value: unknown): PlayerFilterFields {
  const given = isRecord(value) ? value : {};
  const none = NO_PLAYER_FILTERS;
  const savedPeriod: WagePeriod = isWagePeriod(given.wagePeriod) ? given.wagePeriod : "weekly";
  return {
    ...readPersonFields(given, PLAYER_ATTRIBUTES),
    position: textOr(given.position, none.position, (text) => text === "" || POSITION_KEYS.has(text)),
    minValue: textOr(given.minValue, none.minValue, isNumberText),
    maxValue: textOr(given.maxValue, none.maxValue, isNumberText),
    minHeight: textOr(given.minHeight, none.minHeight, isNumberText),
    maxHeight: textOr(given.maxHeight, none.maxHeight, isNumberText),
    minWage: convertWageText(textOr(given.minWage, none.minWage, isNumberText), savedPeriod),
    maxWage: convertWageText(textOr(given.maxWage, none.maxWage, isNumberText), savedPeriod),
    homegrownNation: textOr(given.homegrownNation, none.homegrownNation),
    homegrownClub: textOr(given.homegrownClub, none.homegrownClub),
    hideOwnClub: typeof given.hideOwnClub === "boolean" ? given.hideOwnClub : none.hideOwnClub,
    strongFoot: given.strongFoot === "left" || given.strongFoot === "right" ? given.strongFoot : none.strongFoot,
    injured: healthState(given.injured),
    banned: healthState(given.banned),
    traits: readTraitBits(given.traits),
    freeAgents: typeof given.freeAgents === "boolean" ? given.freeAgents : none.freeAgents,
    transferListed: typeof given.transferListed === "boolean" ? given.transferListed : none.transferListed,
    loanListed: typeof given.loanListed === "boolean" ? given.loanListed : none.loanListed,
    newgens: given.newgens === "only" || given.newgens === "excluded" ? given.newgens : none.newgens,
    nationSecondary: typeof given.nationSecondary === "boolean" ? given.nationSecondary : none.nationSecondary,
  };
}

/**
 * The sort from a stored value, if it is one of `sorts` or by one of the added columns `columnSorts`; the list's own
 * order when it is missing or is not a sort.
 */
function readSort<Sort extends string>(
  value: unknown,
  sorts: Record<string, true>,
  columnSorts: ReadonlySet<string>,
): ColumnOrder<Sort> | null {
  if (
    isRecord(value) &&
    typeof value.by === "string" &&
    (Object.prototype.hasOwnProperty.call(sorts, value.by) || columnSorts.has(value.by)) &&
    typeof value.ascending === "boolean"
  ) {
    return { by: value.by as Sort, ascending: value.ascending };
  }
  return null;
}

/** The sort of the player list from a stored value. It also brings the sort back after the language was switched. */
export const readOrder = (value: unknown): PlayerOrder | null => readSort(value, PLAYER_SORTS, PLAYER_COLUMN_SORTS);

/** The sort of the staff list, likewise. */
export const readStaffOrder = (value: unknown): StaffOrder | null =>
  readSort(value, STAFF_SORTS, STAFF_COLUMN_SORTS);

/**
 * The wonderkids' filter: the oldest they are (as for the recipe that makes one, in recipes.rs) and the least potential
 * ability they have. Both are the bar's own inputs once it is applied, so they can be changed there.
 */
const WONDERKID_AGE = 21;
const WONDERKID_POTENTIAL = 150;

/**
 * The ready-made filters that keep a list to the career's favourites, and to those whose profiles were opened last:
 * every other field empty, in the list's own order.
 */
function keptFilters<Fields extends PersonFilterFields, Order>(none: Fields): ReadyFilter<Fields, Order>[] {
  const text = playerListText.filters;
  return [
    { key: "favourites", name: text.favourites, fields: { ...none, only: "favourites" }, order: null },
    { key: "recent", name: text.recent, fields: { ...none, only: "recent" }, order: null },
  ];
}

/** The ready-made filters of the player list: the young players with the highest potential first. */
const PLAYER_READY: readonly ReadyFilter<PlayerFilterFields, PlayerOrder>[] = [
  {
    key: "wonderkids",
    name: playerListText.filters.ready.wonderkids,
    fields: { ...NO_PLAYER_FILTERS, maxAge: String(WONDERKID_AGE), minPotentialAbility: String(WONDERKID_POTENTIAL) },
    order: { by: "potentialAbility", ascending: false },
  },
  ...keptFilters<PlayerFilterFields, PlayerOrder>(NO_PLAYER_FILTERS),
];

export const PLAYER_FILTERS: SavedFilterKind<PlayerFilterFields, PlayerOrder> = {
  storageKey: "fmlibre.savedPlayerFilters",
  none: NO_PLAYER_FILTERS,
  ready: PLAYER_READY,
  readFields,
  writeFields: (fields) => ({ ...fields, wagePeriod }),
  readOrder,
};

export const STAFF_FILTERS: SavedFilterKind<StaffFilterFields, StaffOrder> = {
  storageKey: "fmlibre.savedStaffFilters",
  none: NO_STAFF_FILTERS,
  ready: keptFilters<StaffFilterFields, StaffOrder>(NO_STAFF_FILTERS),
  readFields: readStaffFields,
  readOrder: readStaffOrder,
};

/** A name as it is kept: without the spaces around it, and no longer than a name may be. */
export function cleanName(name: string): string {
  return name.trim().slice(0, MAX_NAME_LENGTH).trim();
}

/** Whether two names are the same one: names differing in case only are. */
export const sameName = (a: string, b: string) => a.toLocaleLowerCase(intlLocale) === b.toLocaleLowerCase(intlLocale);

/**
 * The saved filters of a list in a stored value. An entry without a name is left out, and so is a second one with a
 * name that is taken; so are the entries after the first `MAX_SAVED`. What is wrong in the rest of an entry is
 * replaced by the defaults, field by field.
 */
export function readSaved<Fields, Order>(
  kind: SavedFilterKind<Fields, Order>,
  value: unknown,
): SavedFilter<Fields, Order>[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const saved: SavedFilter<Fields, Order>[] = [];
  for (const entry of value) {
    if (saved.length >= MAX_SAVED) {
      break;
    }
    if (!isRecord(entry) || typeof entry.name !== "string") {
      continue;
    }
    const name = cleanName(entry.name);
    if (name === "" || saved.some((other) => sameName(other.name, name))) {
      continue;
    }
    saved.push({ name, fields: kind.readFields(entry.fields), order: kind.readOrder(entry.order) });
  }
  return saved;
}

/** Whether two field values are the same: arrays (traits, attribute rows) and their rows by content, not reference. */
function sameValue(a: unknown, b: unknown): boolean {
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, i) => sameValue(item, b[i]))
    );
  }
  if (isRecord(a) && isRecord(b)) {
    const keys = Object.keys(a);
    return keys.length === Object.keys(b).length && keys.every((key) => sameValue(a[key], b[key]));
  }
  return a === b;
}

/** Whether the filter bar and the sort are as `saved` (or a ready-made filter) has them. */
export function isInEffect<Fields extends object, Order extends ColumnOrder<string>>(
  kind: SavedFilterKind<Fields, Order>,
  saved: Pick<SavedFilter<Fields, Order>, "fields" | "order">,
  fields: Fields,
  order: Order | null,
): boolean {
  const keys = Object.keys(kind.none) as (keyof Fields)[];
  const sameOrder =
    saved.order === null || order === null
      ? saved.order === order
      : saved.order.by === order.by && saved.order.ascending === order.ascending;
  return sameOrder && keys.every((key) => sameValue(saved.fields[key], fields[key]));
}

/** The filters kept from earlier; none when nothing is kept or it cannot be read. */
function readStored<Fields, Order>(kind: SavedFilterKind<Fields, Order>): SavedFilter<Fields, Order>[] {
  try {
    const stored = window.localStorage.getItem(kind.storageKey);
    return stored === null ? [] : readSaved(kind, JSON.parse(stored));
  } catch {
    return [];
  }
}

function writeStored<Fields, Order>(
  kind: SavedFilterKind<Fields, Order>,
  saved: readonly SavedFilter<Fields, Order>[],
): void {
  try {
    const serialized = kind.writeFields
      ? saved.map((entry) => ({ ...entry, fields: kind.writeFields!(entry.fields) }))
      : saved;
    window.localStorage.setItem(kind.storageKey, JSON.stringify(serialized));
  } catch {
    // Without storage the filters last until the window is closed.
  }
}

/** The saved filters of a list, and what can be done to them. */
export interface SavedFilterList<Fields, Order> {
  /** In the order they were saved. */
  saved: readonly SavedFilter<Fields, Order>[];
  /** Whether a saved filter has this name (as `save` and `remove` take it: case aside). */
  has: (name: string) => boolean;
  /**
   * Keeps the filter under `name`, in place of the one that has the name already. False, and nothing kept, when the
   * name is a new one and `MAX_SAVED` filters are kept.
   */
  save: (name: string, fields: Fields, order: Order | null) => boolean;
  remove: (name: string) => void;
}

/**
 * The saved filters of the list `kind` is for: read once, when its filter bar is first shown, and written back at every
 * change.
 */
export function useSavedFilters<Fields extends object, Order extends object>(
  kind: SavedFilterKind<Fields, Order>,
): SavedFilterList<Fields, Order> {
  const [saved, setSaved] = useState<readonly SavedFilter<Fields, Order>[]>(() => readStored(kind));

  const change = (next: readonly SavedFilter<Fields, Order>[]) => {
    setSaved(next);
    writeStored(kind, next);
  };

  return {
    saved,
    has: (name) => saved.some((entry) => sameName(entry.name, name)),
    save: (name, fields, order) => {
      const kept = cleanName(name);
      const index = saved.findIndex((entry) => sameName(entry.name, kept));
      if (kept === "" || (index < 0 && saved.length >= MAX_SAVED)) {
        return false;
      }
      const entry: SavedFilter<Fields, Order> = { name: kept, fields: { ...fields }, order: order && { ...order } };
      change(index < 0 ? [...saved, entry] : saved.map((old, at) => (at === index ? entry : old)));
      return true;
    },
    remove: (name) => change(saved.filter((entry) => !sameName(entry.name, name))),
  };
}
