// The columns of the player and staff lists as data, and the layout the user makes of them: which columns are shown,
// in what order and how wide, kept per list in localStorage. `ListBrowser` draws a list's head and rows from them: a
// head cell is dragged left or right to move its column (Alt+Left and Alt+Right on a focused head do the same), its
// right edge is dragged to resize it, and the columns menu at the end of the head row hides and adds columns.
//
// A click on a head sorts the list by that column; Shift+click adds it as the next sort key (three at most). What the
// columns menu sets, the columns with their widths and the sort keys, is a layout: its Layout select offers the list's
// own, the ready-made ones and those the user saved under a name (kept per list in localStorage, as the saved filters).
//
// Until the user changes anything a list shows its own columns as it always has, and App.css hides the less important
// ones as its box gets narrower; once the user has, it shows exactly the user's columns at the user's widths and
// scrolls sideways when they do not fit. The name is always first and stays in view while the table scrolls sideways.

import {
  Fragment,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Ability } from "./Ability";
import { PLAYER_ATTRIBUTES, STAFF_ATTRIBUTES } from "./AttributeFilters";
import { formatDate, formatMoney, formatWage } from "./format";
import { strings } from "./i18n";
import { fieldLabel, jobLabel, playerListText, positionLabel, profileText, staffListText, wageLabel } from "./labels";
import { ClubLogo, NationFlag, PICTURE_SIZE, WithPicture } from "./Picture";
import { GOALKEEPING } from "./playerAttributes";
import { POSITION_ORDER } from "./PlayerFilters";
import { LOWER_IS_BETTER, tierClass } from "./ProfileParts";
import { isRecord } from "./restore";
import { cleanName, MAX_NAME_LENGTH, MAX_SAVED, sameName } from "./savedFilters";
import { employerOf, HumanBadge } from "./StaffProfile";
import type { FmDate, PlayerSummary, StaffSummary } from "./types";

const text = strings.tableColumns;
const savedText = playerListText.filters.saved;

/** The values of the added columns of one row, by column id (see `PlayerPage.extra`). */
export type ExtraValues = Readonly<Record<string, number | null>>;

/** What a row has before the values of its added columns come. */
export const NO_EXTRA: ExtraValues = {};

/** One column of a list. */
export interface ListColumn<Row> {
  /** What the layout keeps it by; for an attribute or a position rating, the key `edit_fields` gives it. */
  id: string;
  /** The head's words, and its hover text. */
  label: string;
  title: string;
  /** Its name in the columns menu and in the line beside the search box, and the heading of its group in the menu. */
  name: string;
  group: string;
  /** How wide it is in a list the user has arranged, until the user makes it wider or narrower, in pixels. */
  width: number;
  /** Whether it holds numbers: they are right-aligned, and the head's arrow goes before its words. */
  numeric: boolean;
  /** What the list is sorted by when its head is clicked; none for a column that cannot sort it. */
  sort?: string;
  /** Whether its values come from the search's `extra`, which is asked for them only while the column is shown. */
  extra: boolean;
  /**
   * The key of the field of the editor's field table (`edit_fields`) it shows, whose input a double click on its cell
   * opens (see `useCellEditing`): its id for an attribute or a position rating; none for a column of no such field.
   */
  field?: string;
  /** The class of its head and cells, by which App.css hides it in a narrow box: "col-ca". */
  className: string;
  /** A row's cell: a `<td>` with the column's class, on one line (see `.list-grid`). */
  cell: (row: Row, extra: ExtraValues) => ReactNode;
}

/** The id of the name column, which every list has first and the user cannot hide or move. */
const NAME = "name";

/** The narrowest a column can be made, in pixels. */
export const MIN_WIDTH = 48;

/** What the head's last cell, the one with the columns menu, keeps at least in a list the user has arranged. */
const MENU_WIDTH = 40;

/** The layout the user made of a list: the ids of the columns shown, in order, and the widths the user gave. */
interface Arranged {
  columns: readonly string[];
  widths: Readonly<Record<string, number>>;
}

/** One key a list is sorted by: the `sort` of a column, lowest first or highest first. */
export interface SortKey {
  by: string;
  ascending: boolean;
}

/** The most keys a list is sorted by at once. */
export const MAX_SORT_KEYS = 3;

/**
 * The sort keys after a click on the head that sorts by `by`, from `keys`, those the heads show. A plain click sorts by
 * that column alone, the other way round when it was the first key; with Shift (`add`) a column that is a key already
 * is turned round, and another one is added as the next key, in place of the last when there are `MAX_SORT_KEYS`. A
 * column new to the keys starts lowest first when `firstAscending`.
 */
export function nextSortKeys<Key extends SortKey>(
  keys: readonly Key[],
  by: Key["by"],
  add: boolean,
  firstAscending: boolean,
): Key[] {
  const at = keys.findIndex((key) => key.by === by);
  if (!add) {
    return [{ ...keys[0], by, ascending: at === 0 ? !keys[0].ascending : firstAscending }];
  }
  if (at >= 0) {
    return keys.map((key, index) => (index === at ? { ...key, ascending: !key.ascending } : key));
  }
  return [...keys.slice(0, MAX_SORT_KEYS - 1), { ...keys[0], by, ascending: firstAscending }];
}

/**
 * The sort keys in a stored value, as `read` reads each (null for one it cannot); a second key by the same column and
 * the keys after the first `MAX_SORT_KEYS` are left out. Also what brings a list's keys back after the language was
 * switched (see `restore.ts`).
 */
export function readSortKeys<Key extends SortKey>(value: unknown, read: (value: unknown) => Key | null): Key[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const keys: Key[] = [];
  for (const entry of value) {
    const key = read(entry);
    if (key !== null && !keys.some((other) => other.by === key.by) && keys.length < MAX_SORT_KEYS) {
      keys.push(key);
    }
  }
  return keys;
}

/** Whether two lists of sort keys are the same, key by key. */
function sameKeys(a: readonly SortKey[], b: readonly SortKey[]): boolean {
  return a.length === b.length && a.every((key, at) => key.by === b[at].by && key.ascending === b[at].ascending);
}

/** The layout in a stored value, of the columns in `known`; null when it is not one. */
function arrangedOf(saved: unknown, known: ReadonlySet<string>): Arranged | null {
  if (!isRecord(saved) || !Array.isArray(saved.columns)) {
    return null;
  }
  const kept = saved.columns.filter((id): id is string => typeof id === "string" && known.has(id) && id !== NAME);
  const widths: Record<string, number> = {};
  if (isRecord(saved.widths)) {
    for (const [id, width] of Object.entries(saved.widths)) {
      if (known.has(id) && typeof width === "number" && Number.isFinite(width) && width >= MIN_WIDTH) {
        widths[id] = Math.round(width);
      }
    }
  }
  return { columns: [NAME, ...new Set(kept)], widths };
}

/** The layout kept under `key`, of the columns in `known`; null when none is kept or it cannot be read. */
function readArranged(key: string, known: ReadonlySet<string>): Arranged | null {
  try {
    return arrangedOf(JSON.parse(window.localStorage.getItem(key) ?? "null"), known);
  } catch {
    return null;
  }
}

/** Keeps `arranged` under `key`, or forgets the layout for null. */
function saveArranged(key: string, arranged: Arranged | null): void {
  try {
    if (arranged === null) {
      window.localStorage.removeItem(key);
    } else {
      window.localStorage.setItem(key, JSON.stringify(arranged));
    }
  } catch {
    // Not kept: the list has the layout until the app is closed.
  }
}

/** A layout the app comes with: the columns it shows after the name, and the sort keys; never deleted or replaced. */
export interface ReadyLayout {
  /** What the app knows it by, e.g. `wonderkids`; never shown. */
  key: string;
  /** Its name in the Layout select. */
  name: string;
  columns: readonly string[];
  orders: readonly SortKey[];
}

/** A layout the Layout select offers: the list's own, a ready-made one, or one the user saved under `name`. */
export interface LayoutChoice {
  /** Its value in the select: the list's own, a ready-made one's by its key and a saved one's by its name, apart. */
  value: string;
  name: string;
  /** The columns shown, the name first, and the widths the user gave them. */
  columns: readonly string[];
  widths: Readonly<Record<string, number>>;
  /** The sort keys; none for the order the list starts in. */
  orders: readonly SortKey[];
}

/** The value of the list's own layout in the Layout select. */
const OWN_LAYOUT = "own";

/** Where a list keeps the layouts the user saves, and the ones it comes with. */
export interface LayoutKind {
  /** Where they are kept: a JSON array of saved layouts, `fmlibre.layouts.players`. */
  storageKey: string;
  ready: readonly ReadyLayout[];
}

/**
 * The layouts saved under `key`, of the columns in `known` and sorted by the sorts in `sorts`. An entry without a name
 * is left out, and so is a second one with a name that is taken; so are the entries after the first `MAX_SAVED`.
 */
function readLayouts(key: string, known: ReadonlySet<string>, sorts: ReadonlySet<string>): LayoutChoice[] {
  const readKey = (value: unknown): SortKey | null =>
    isRecord(value) && typeof value.by === "string" && sorts.has(value.by) && typeof value.ascending === "boolean"
      ? { by: value.by, ascending: value.ascending }
      : null;
  try {
    const stored: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
    if (!Array.isArray(stored)) {
      return [];
    }
    const layouts: LayoutChoice[] = [];
    for (const entry of stored) {
      if (layouts.length >= MAX_SAVED) {
        break;
      }
      const arranged = arrangedOf(entry, known);
      if (!isRecord(entry) || typeof entry.name !== "string" || arranged === null) {
        continue;
      }
      const name = cleanName(entry.name);
      if (name === "" || layouts.some((other) => sameName(other.name, name))) {
        continue;
      }
      layouts.push({ value: `saved:${name}`, name, ...arranged, orders: readSortKeys(entry.orders, readKey) });
    }
    return layouts;
  } catch {
    return [];
  }
}

/** Keeps the saved `layouts` under `key`. */
function saveLayouts(key: string, layouts: readonly LayoutChoice[]): void {
  try {
    const kept = layouts.map(({ name, columns, widths, orders }) => ({ name, columns, widths, orders }));
    window.localStorage.setItem(key, JSON.stringify(kept));
  } catch {
    // Without storage the layouts last until the window is closed.
  }
}

/** A list's columns as the user has them, and the ways to change them. */
export interface TableLayout<Row> {
  /** Every column the list can have, in the order the columns menu offers them. */
  all: readonly ListColumn<Row>[];
  /** The columns shown, in order. */
  shown: readonly ListColumn<Row>[];
  /** Whether the user has changed the layout: the list then shows exactly these columns at these widths. */
  arranged: boolean;
  /** How wide `column` is in a list the user has arranged. */
  widthOf: (column: ListColumn<Row>) => number;
  /** How wide the table is then: every column's width, and the menu's cell. */
  tableWidth: number;
  /** Puts the column `id` before the one at `to` among those shown (after the last for their count); never first. */
  move: (id: string, to: number) => void;
  /** Gives the column `id` a width, or its own width back for undefined; kept unless `keep` is false (a drag). */
  setWidth: (id: string, width: number | undefined, keep?: boolean) => void;
  /** Keeps the layout as it is now, after a drag. */
  keep: () => void;
  /** Shows the column `id` at the end, or hides it; never the name. */
  toggle: (id: string) => void;
  /** Forgets the user's layout: the list's own columns again, at their own widths. */
  reset: () => void;
  /** The layouts the Layout select offers: the list's own, the ready-made ones, and those the user saved. */
  own: LayoutChoice;
  ready: readonly LayoutChoice[];
  saved: readonly LayoutChoice[];
  /** Whether the columns shown and their widths are as `choice` has them. */
  showing: (choice: LayoutChoice) => boolean;
  /** Shows the columns of `choice` at its widths; the list's own as they are until the user changes anything. */
  use: (choice: LayoutChoice) => void;
  /** Whether a saved layout has this name (case aside). */
  hasLayout: (name: string) => boolean;
  /**
   * Keeps the columns shown, their widths and the sort keys `orders` under `name`, in place of the layout that has the
   * name already; the saved layout, or null, and nothing kept, when the name is new and `MAX_SAVED` are kept.
   */
  saveLayout: (name: string, orders: readonly SortKey[]) => LayoutChoice | null;
  removeLayout: (name: string) => void;
}

/**
 * The layout of the list whose layout is kept under `storageKey`: its columns `all`, of which `defaults` are shown
 * until the user changes anything, and the layouts of `kind` it can be given whole.
 */
export function useTableLayout<Row>(
  storageKey: string,
  all: readonly ListColumn<Row>[],
  defaults: readonly string[],
  kind: LayoutKind,
): TableLayout<Row> {
  const byId = useMemo(() => new Map(all.map((column) => [column.id, column])), [all]);
  const [arranged, setArranged] = useState(() => readArranged(storageKey, new Set(byId.keys())));
  const [saved, setSaved] = useState(() =>
    readLayouts(
      kind.storageKey,
      new Set(byId.keys()),
      new Set(all.flatMap((column) => (column.sort === undefined ? [] : [column.sort]))),
    ),
  );
  // The layout as last changed, for a change made before the window has drawn the one before it.
  const latest = useRef(arranged);
  const change = (next: Arranged | null, keep = true) => {
    latest.current = next;
    setArranged(next);
    if (keep) {
      saveArranged(storageKey, next);
    }
  };
  const now = (): Arranged => latest.current ?? { columns: defaults, widths: {} };
  const changeSaved = (next: LayoutChoice[]) => {
    setSaved(next);
    saveLayouts(kind.storageKey, next);
  };

  const own: LayoutChoice = useMemo(
    () => ({ value: OWN_LAYOUT, name: text.layoutDefault, columns: defaults, widths: {}, orders: [] }),
    [defaults],
  );
  const ready = useMemo(
    () =>
      kind.ready.map(
        (layout): LayoutChoice => ({
          value: `ready:${layout.key}`,
          name: layout.name,
          columns: [NAME, ...layout.columns.filter((id) => id !== NAME && byId.has(id))],
          widths: {},
          orders: layout.orders,
        }),
      ),
    [kind.ready, byId],
  );

  const ids = arranged?.columns ?? defaults;
  const shown = useMemo(
    () => ids.map((id) => byId.get(id)).filter((column): column is ListColumn<Row> => column !== undefined),
    [ids, byId],
  );
  const widths = arranged?.widths ?? {};
  const widthOf = (column: ListColumn<Row>) => widths[column.id] ?? column.width;
  return {
    all,
    shown,
    arranged: arranged !== null,
    widthOf,
    tableWidth: shown.reduce((sum, column) => sum + widthOf(column), MENU_WIDTH),
    move: (id, to) => {
      const { columns, widths } = now();
      const from = columns.indexOf(id);
      if (from <= 0) {
        return;
      }
      const moved = columns.filter((other) => other !== id);
      const at = Math.min(moved.length, Math.max(1, to > from ? to - 1 : to));
      moved.splice(at, 0, id);
      if (moved.some((other, index) => other !== columns[index])) {
        change({ columns: moved, widths });
      }
    },
    setWidth: (id, width, keep = true) => {
      const { columns, widths } = now();
      if (width === undefined && widths[id] === undefined) {
        return;
      }
      const next = { ...widths };
      if (width === undefined) {
        delete next[id];
      } else {
        next[id] = Math.max(MIN_WIDTH, Math.round(width));
      }
      change({ columns, widths: next }, keep);
    },
    keep: () => saveArranged(storageKey, latest.current),
    toggle: (id) => {
      const { columns, widths } = now();
      if (id === NAME || !byId.has(id)) {
        return;
      }
      change({ columns: columns.includes(id) ? columns.filter((other) => other !== id) : [...columns, id], widths });
    },
    reset: () => change(null),
    own,
    ready,
    saved,
    showing: (choice) => {
      const shownIds = shown.map((column) => column.id);
      const widthIds = Object.keys(widths);
      return (
        shownIds.length === choice.columns.length &&
        shownIds.every((id, at) => id === choice.columns[at]) &&
        widthIds.length === Object.keys(choice.widths).length &&
        widthIds.every((id) => widths[id] === choice.widths[id])
      );
    },
    use: (choice) =>
      change(choice.value === OWN_LAYOUT ? null : { columns: [...choice.columns], widths: { ...choice.widths } }),
    hasLayout: (name) => saved.some((layout) => sameName(layout.name, name)),
    saveLayout: (name, orders) => {
      const kept = cleanName(name);
      const index = saved.findIndex((layout) => sameName(layout.name, kept));
      if (kept === "" || (index < 0 && saved.length >= MAX_SAVED)) {
        return null;
      }
      const layout: LayoutChoice = {
        value: `saved:${kept}`,
        name: kept,
        columns: shown.map((column) => column.id),
        widths: { ...widths },
        orders: orders.map((key) => ({ by: key.by, ascending: key.ascending })),
      };
      changeSaved(index < 0 ? [...saved, layout] : saved.map((old, at) => (at === index ? layout : old)));
      return layout;
    },
    removeLayout: (name) => changeSaved(saved.filter((layout) => !sameName(layout.name, name))),
  };
}

/** The widths of the columns of a list the user has arranged (`table-layout: fixed`); the menu's cell has the rest. */
export function ColumnWidths<Row>({ layout }: { layout: TableLayout<Row> }) {
  return (
    <colgroup>
      {layout.shown.map((column) => (
        <col key={column.id} style={{ width: layout.widthOf(column) }} />
      ))}
      <col />
    </colgroup>
  );
}

/** The columns of a list drawn from its columns as data, and how it is sorted. */
export interface HeadRowProps<Row> {
  layout: TableLayout<Row>;
  /** The sort keys asked for, by a column's `sort`; none for the order the list starts in, `defaultOrder`. */
  orders: readonly SortKey[];
  defaultOrder: SortKey;
  /** A click on the head that sorts by `by`; `add` with Shift, to add it as the next key (see `nextSortKeys`). */
  onSort: (by: string, add: boolean) => void;
  /** Gives the list the sort keys of a layout; none for the order it starts in. */
  onOrders: (orders: readonly SortKey[]) => void;
}

/**
 * The head row of a list drawn from its columns: a head that sorts the list is a button, as `SortHeader` draws it. A
 * head is dragged left or right to move its column, a thin line showing where it goes, and its right edge to resize it;
 * the last cell holds the columns menu.
 */
export function HeadRow<Row>({ layout, orders, defaultOrder, onSort, onOrders }: HeadRowProps<Row>) {
  const row = useRef<HTMLTableRowElement>(null);
  // The head being dragged to move its column, from where; whether it has moved far enough to be a drag.
  const drag = useRef<{ id: string; x: number; moved: boolean } | null>(null);
  // The edge being dragged, and the column's width when the drag began.
  const resize = useRef<{ id: string; x: number; width: number } | null>(null);
  // A drag ends with a click on the head it began on, which must not sort the list.
  const dragged = useRef(false);
  // Where the column dragged goes: before the shown column at this place, or after the last.
  const [drop, setDrop] = useState<number | null>(null);
  // The head to focus again once its column has moved with the keys.
  const refocus = useRef<string | null>(null);

  useLayoutEffect(() => {
    const id = refocus.current;
    if (id === null) {
      return;
    }
    refocus.current = null;
    const head = row.current?.querySelector<HTMLElement>(`th[data-column="${CSS.escape(id)}"]`);
    (head?.querySelector<HTMLElement>("button.sort") ?? head)?.focus();
  });

  /** The place among the shown columns before which a head let go at `x` puts its column; never before the name. */
  const placeAt = (x: number) => {
    const heads = [...(row.current?.querySelectorAll<HTMLElement>("th[data-column]") ?? [])];
    const at = heads.findIndex((head) => {
      const box = head.getBoundingClientRect();
      return box.width > 0 && x < box.left + box.width / 2;
    });
    return Math.max(1, at < 0 ? heads.length : at);
  };

  const startDrag = (event: PointerEvent<HTMLElement>, id: string) => {
    if (event.button !== 0 || id === NAME || (event.target as HTMLElement).closest(".col-resize")) {
      return;
    }
    drag.current = { id, x: event.clientX, moved: false };
  };

  const moveDrag = (event: PointerEvent<HTMLElement>) => {
    const now = drag.current;
    if (now === null || (!now.moved && Math.abs(event.clientX - now.x) < 5)) {
      return;
    }
    if (!now.moved) {
      now.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setDrop(placeAt(event.clientX));
  };

  const endDrag = (event: PointerEvent<HTMLElement>) => {
    const now = drag.current;
    drag.current = null;
    setDrop(null);
    if (now?.moved) {
      dragged.current = true;
      setTimeout(() => (dragged.current = false));
      if (event.type === "pointerup") {
        layout.move(now.id, placeAt(event.clientX));
      }
    }
  };

  const onHeadKey = (event: KeyboardEvent<HTMLElement>, id: string, at: number) => {
    if (!event.altKey || id === NAME || (event.key !== "ArrowLeft" && event.key !== "ArrowRight")) {
      return;
    }
    event.preventDefault();
    refocus.current = id;
    layout.move(id, event.key === "ArrowLeft" ? at - 1 : at + 2);
  };

  const startResize = (event: PointerEvent<HTMLElement>, id: string) => {
    if (event.button !== 0) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    const width = handle.parentElement?.getBoundingClientRect().width ?? MIN_WIDTH;
    resize.current = { id, x: event.clientX, width };
  };

  const moveResize = (event: PointerEvent<HTMLElement>) => {
    const now = resize.current;
    if (now !== null && event.clientX !== now.x) {
      layout.setWidth(now.id, now.width + event.clientX - now.x, false);
    }
  };

  const endResize = () => {
    if (resize.current !== null) {
      resize.current = null;
      layout.keep();
    }
  };

  const { shown } = layout;
  const keys = orders.length > 0 ? orders : [defaultOrder];
  return (
    <tr ref={row}>
      {shown.map((column, at) => {
        // Which sort key the column is, from 0; its direction; and its place as the heads show it while there are more.
        const place = column.sort === undefined ? -1 : keys.findIndex((key) => key.by === column.sort);
        const direction = place < 0 ? undefined : keys[place].ascending ? "ascending" : "descending";
        const rank = keys.length > 1 && place >= 0 ? place + 1 : undefined;
        const mark = drop === at ? "drop-before" : drop === shown.length && at === shown.length - 1 ? "drop-after" : "";
        const sort = column.sort;
        return (
          <th
            key={column.id}
            data-column={column.id}
            className={[column.numeric && "num", column.className, mark].filter(Boolean).join(" ")}
            aria-sort={place === 0 ? direction : undefined}
            data-sort={direction}
            tabIndex={sort === undefined ? 0 : undefined}
            onPointerDown={(event) => startDrag(event, column.id)}
            onPointerMove={moveDrag}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onClickCapture={(event) => {
              if (dragged.current) {
                event.preventDefault();
                event.stopPropagation();
              }
            }}
            onKeyDown={(event) => onHeadKey(event, column.id, at)}
          >
            {sort === undefined ? (
              <span title={column.title}>{column.label}</span>
            ) : (
              <button
                type="button"
                className="sort"
                title={rank !== undefined && rank > 1 ? `${column.title}\n${text.sortKey(rank)}` : column.title}
                // Shift+click must not select the words of the heads between.
                onMouseDown={(event) => event.shiftKey && event.preventDefault()}
                onClick={(event) => onSort(sort, event.shiftKey)}
              >
                {column.label}
                <svg className="sort-arrow" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M5 8.5v-7M2 4.5l3-3 3 3" />
                </svg>
                {rank !== undefined && (
                  <span className="sort-rank" aria-hidden="true">
                    {rank}
                  </span>
                )}
              </button>
            )}
            <span
              className="col-resize"
              role="separator"
              aria-orientation="vertical"
              aria-label={text.resize(column.name)}
              onPointerDown={(event) => startResize(event, column.id)}
              onPointerMove={moveResize}
              onPointerUp={endResize}
              onPointerCancel={endResize}
              onDoubleClick={() => layout.setWidth(column.id, undefined)}
            />
          </th>
        );
      })}
      <th className="col-menu">
        <ColumnMenu layout={layout} orders={orders} defaultOrder={defaultOrder} onOrders={onOrders} />
      </th>
    </tr>
  );
}

/** The room the menu keeps between itself and its button, and between itself and the edge of the window. */
const GAP = 4;

/** The value the Layout select shows while the table is unlike every layout it offers. */
const CUSTOM_LAYOUT = "custom";

/**
 * What the name form of Save layout as… asks, with the name as typed so far, as for a saved filter (see
 * `SavedFilterControls`). "name": for a name. "replace": whether the saved layout that has this name is to be replaced.
 * "full": for another name, as this one is new and no more layouts can be saved.
 */
interface NameForm {
  name: string;
  stage: "name" | "replace" | "full";
}

interface ColumnMenuProps<Row> {
  layout: TableLayout<Row>;
  orders: readonly SortKey[];
  defaultOrder: SortKey;
  onOrders: (orders: readonly SortKey[]) => void;
}

/**
 * The columns button and, once it is pressed, its menu, drawn over the window as `TeamActionMenu` draws its own: the
 * Layout select at its top, a check box for every column the list can have under the headings of their groups, then
 * Save layout as…, Delete layout for a saved layout that is chosen, and Reset columns. It stays open while columns are
 * shown and hidden and layouts chosen, and is as tall as the window allows, scrolling the rest.
 */
function ColumnMenu<Row>({ layout, orders, defaultOrder, onOrders }: ColumnMenuProps<Row>) {
  const [anchor, setAnchor] = useState<{ right: number; top: number; bottom: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = anchor !== null;
  const shownIds = new Set(layout.shown.map((column) => column.id));
  // The layout chosen or saved last: the select shows it while the table is as it has it, even when another one the
  // select offers is the same.
  const [chosen, setChosen] = useState<string | null>(null);
  const [asked, setAsked] = useState<NameForm | null>(null);
  const questionId = useId();
  const select = useRef<HTMLSelectElement>(null);
  const saveItem = useRef<HTMLButtonElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef(false);

  // The layout the table is in, if it is in one: its columns, their widths and its sort keys.
  const keys = orders.length > 0 ? orders : [defaultOrder];
  const choices = [layout.own, ...layout.ready, ...layout.saved];
  const isCurrent = (choice: LayoutChoice) =>
    layout.showing(choice) && sameKeys(choice.orders.length > 0 ? choice.orders : [defaultOrder], keys);
  const current = choices.find((choice) => choice.value === chosen && isCurrent(choice)) ?? choices.find(isCurrent);
  const currentSaved = layout.saved.find((choice) => choice === current);
  const typing = asked !== null && asked.stage !== "replace";
  const replacing = asked?.stage === "replace";

  const close = (refocus: boolean) => {
    setAnchor(null);
    if (refocus) {
      button.current?.focus();
    }
  };

  // The name form goes with the menu.
  useEffect(() => {
    if (!open) {
      setAsked(null);
    }
  }, [open]);

  // The name input takes focus when the form opens or comes back from the question, with its text selected; the
  // question puts focus on its safe answer; once the form is gone, focus goes back to Save layout as….
  useEffect(() => {
    if (typing) {
      nameInput.current?.focus();
      nameInput.current?.select();
    }
  }, [typing]);
  useEffect(() => {
    if (replacing) {
      cancelButton.current?.focus();
    }
  }, [replacing]);
  useEffect(() => {
    if (wasAsking.current && asked === null) {
      saveItem.current?.focus();
    }
    wasAsking.current = asked !== null;
  }, [asked]);

  // Under its button, its right edge at the button's, or above it where the window has no room below; then its first
  // item takes focus.
  useLayoutEffect(() => {
    const list = menu.current;
    if (anchor === null || list === null) {
      return;
    }
    const below = window.innerHeight - anchor.bottom - 2 * GAP;
    const above = anchor.top - 2 * GAP;
    const tall = list.getBoundingClientRect().height;
    const under = tall <= below || below >= above;
    const height = Math.min(tall, under ? below : above);
    list.style.maxHeight = `${height}px`;
    list.style.top = `${under ? anchor.bottom + GAP : Math.max(GAP, anchor.top - GAP - height)}px`;
    list.style.left = `${Math.max(GAP, anchor.right - list.getBoundingClientRect().width)}px`;
    list.querySelector<HTMLElement>('[role^="menuitem"]')?.focus();
  }, [anchor]);

  // A press elsewhere closes it, and so do a scroll outside it and a resize: the button moves with the page.
  useEffect(() => {
    if (!open) {
      return;
    }
    const outside = (event: Event) => {
      const target = event.target;
      return !(target instanceof Node && (menu.current?.contains(target) || button.current?.contains(target)));
    };
    const pressed = (event: Event) => {
      if (outside(event)) {
        setAnchor(null);
      }
    };
    const scrolled = (event: Event) => {
      if (outside(event)) {
        setAnchor(null);
      }
    };
    const hide = () => setAnchor(null);
    document.addEventListener("pointerdown", pressed, true);
    window.addEventListener("scroll", scrolled, true);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("pointerdown", pressed, true);
      window.removeEventListener("scroll", scrolled, true);
      window.removeEventListener("resize", hide);
    };
  }, [open]);

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    // The name form keeps its keys: they type and move between its fields, and its Escape is its own (see `formKey`).
    if ((event.target as HTMLElement).closest(".saved-form, .saved-ask")) {
      return;
    }
    // The Layout select is a stop of the arrows too: they move on from it rather than change it (Alt+Down opens it).
    const items = Array.from(
      event.currentTarget.querySelectorAll<HTMLElement>('.column-layout select, [role^="menuitem"]'),
    );
    const at = items.findIndex((item) => item === document.activeElement);
    const moves: Record<string, number> = {
      ArrowDown: (at + 1) % items.length,
      ArrowUp: (at - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    if (event.key in moves && !event.altKey) {
      event.preventDefault();
      items[moves[event.key]]?.focus();
    } else if (event.key === "Escape") {
      // A profile behind closes on Escape too: this one is the menu's.
      event.stopPropagation();
      event.preventDefault();
      close(true);
    } else if (event.key === "Tab") {
      close(true);
    }
  };

  /** Gives the table the layout of the select's entry `value`: its columns at its widths, and its sort keys. */
  const apply = (value: string) => {
    const choice = choices.find((other) => other.value === value);
    if (choice) {
      setChosen(value);
      layout.use(choice);
      onOrders(choice.orders);
    }
  };

  /** Keeps the layout the table is in under `name`; a new name when no more can be kept is told so. */
  const keep = (name: string) => {
    const saved = layout.saveLayout(name, orders);
    if (saved) {
      setChosen(saved.value);
      setAsked(null);
    } else {
      setAsked({ name, stage: "full" });
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const name = cleanName(asked?.name ?? "");
    if (name === "") {
      return;
    }
    if (layout.hasLayout(name)) {
      setAsked({ name, stage: "replace" });
    } else {
      keep(name);
    }
  };

  const formKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.nativeEvent.isComposing) {
      return;
    }
    // Escape closes the form, or goes back from the question to the name, and leaves the menu open.
    event.stopPropagation();
    event.preventDefault();
    setAsked(asked?.stage === "replace" ? { name: asked.name, stage: "name" } : null);
  };

  const saveForm =
    asked === null ? (
      <button
        ref={saveItem}
        type="button"
        role="menuitem"
        tabIndex={-1}
        onClick={() => setAsked({ name: currentSaved?.name ?? "", stage: "name" })}
      >
        {text.saveLayout}
      </button>
    ) : asked.stage === "replace" ? (
      <div className="saved-ask" role="group" aria-labelledby={questionId} onKeyDown={formKey}>
        <span id={questionId}>{text.replaceLayout(asked.name)}</span>
        <button ref={cancelButton} type="button" onClick={() => setAsked({ name: asked.name, stage: "name" })}>
          {savedText.cancel}
        </button>
        <button type="button" className="danger" onClick={() => keep(asked.name)}>
          {savedText.replace}
        </button>
      </div>
    ) : (
      <form className="saved-form" onSubmit={submit} onKeyDown={formKey}>
        <input
          ref={nameInput}
          type="text"
          autoComplete="off"
          spellCheck={false}
          maxLength={MAX_NAME_LENGTH}
          placeholder={text.layoutPlaceholder}
          aria-label={text.layoutName}
          value={asked.name}
          onChange={(e) => setAsked({ name: e.currentTarget.value, stage: "name" })}
        />
        <button type="submit" disabled={cleanName(asked.name) === ""}>
          {savedText.ok}
        </button>
        <button type="button" onClick={() => setAsked(null)}>
          {savedText.cancel}
        </button>
        {asked.stage === "full" && (
          <span className="saved-note" role="alert">
            {text.layoutsFull(MAX_SAVED)}
          </span>
        )}
      </form>
    );

  const options = (group: readonly LayoutChoice[]) =>
    group.map((choice) => (
      <option key={choice.value} value={choice.value}>
        {choice.name}
      </option>
    ));

  return (
    <>
      <button
        ref={button}
        type="button"
        className="icon-button column-menu-button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={text.menu}
        data-tip={text.menu}
        onClick={() => {
          const box = button.current?.getBoundingClientRect();
          setAnchor(open || !box ? null : { right: box.right, top: box.top, bottom: box.bottom });
        }}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <rect x="3.5" y="4" width="13" height="12" rx="1.5" />
          <path d="M7.8 4v12M12.2 4v12" />
        </svg>
      </button>
      {anchor !== null &&
        createPortal(
          <div
            ref={menu}
            className="squad-menu column-menu"
            role="menu"
            data-takes-escape
            aria-label={text.menu}
            style={{ top: anchor.bottom + GAP, left: anchor.right }}
            onKeyDown={keyDown}
          >
            <label className="column-layout">
              {text.layout}
              <select
                ref={select}
                className="saved-select"
                value={current?.value ?? CUSTOM_LAYOUT}
                onChange={(e) => apply(e.currentTarget.value)}
              >
                <option value={layout.own.value}>{layout.own.name}</option>
                {layout.ready.length > 0 && <optgroup label={savedText.readyGroup}>{options(layout.ready)}</optgroup>}
                {layout.saved.length > 0 && <optgroup label={savedText.savedGroup}>{options(layout.saved)}</optgroup>}
                {current === undefined && (
                  <option value={CUSTOM_LAYOUT} disabled>
                    {text.layoutCustom}
                  </option>
                )}
              </select>
            </label>
            {layout.all.map((column, at) => (
              <Fragment key={column.id}>
                {column.group !== layout.all[at - 1]?.group && (
                  <div className="squad-menu-section" role="presentation">
                    {column.group}
                  </div>
                )}
                <button
                  type="button"
                  role="menuitemcheckbox"
                  tabIndex={-1}
                  aria-checked={shownIds.has(column.id)}
                  aria-disabled={column.id === NAME || undefined}
                  onClick={() => layout.toggle(column.id)}
                >
                  <input type="checkbox" tabIndex={-1} aria-hidden="true" checked={shownIds.has(column.id)} readOnly />
                  {column.name}
                </button>
              </Fragment>
            ))}
            <div className="squad-menu-rule" role="separator" />
            {saveForm}
            {currentSaved && asked === null && (
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                title={currentSaved.name}
                onClick={() => {
                  // Focus stays in the menu, on the select, which then shows what the table is in.
                  select.current?.focus();
                  layout.removeLayout(currentSaved.name);
                  setChosen(null);
                }}
              >
                {text.deleteLayout}
              </button>
            )}
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className="column-menu-reset"
              onClick={() => {
                layout.reset();
                close(true);
              }}
            >
              {text.reset}
            </button>
          </div>,
          document.body,
        )}
    </>
  );
}

// The columns of the two lists.

const players = playerListText;
const staffText = staffListText;
const none = profileText.none;

/** How many positions a row shows before the ellipsis; its hover text has all of them. */
const POSITIONS_SHOWN = 3;

/** A rating (1–20) as the profile shows it: the number in its band's colour; a dash where the game has none. */
function ratingCell(value: number | null | undefined, lowerIsBetter = false) {
  return (
    <td className="num col-extra">
      {value === null || value === undefined ? (
        <span className="muted">{none}</span>
      ) : (
        <span className={`value ${tierClass(value, lowerIsBetter)}`}>{value}</span>
      )}
    </td>
  );
}

/** A number of `extra` as `show` writes it; a dash where the game has none. */
function extraCell(value: number | null | undefined, show: (value: number) => ReactNode, className = "num col-extra") {
  return (
    <td className={className}>
      {value === null || value === undefined ? <span className="muted">{none}</span> : show(value)}
    </td>
  );
}

/** A date as the number the Rust side makes of it (20270630), as a date. */
function dateOf(number: number): FmDate {
  return { year: Math.floor(number / 10_000), month: Math.floor(number / 100) % 100, day: number % 100 };
}

/** A full name, where the game stores one. */
function fullNameCell(fullName: string | null) {
  return (
    <td className="col-full-name" title={fullName ?? undefined}>
      {fullName ?? <span className="muted">{none}</span>}
    </td>
  );
}

/** The name, on one line: its hover text has the full name too. */
function nameTitle(name: string, fullName: string | null): string {
  return fullName && fullName !== name ? `${name}\n${fullName}` : name;
}

/** The positions a player can play, best first: three at most, then an ellipsis; the hover text has all of them. */
function PositionsCell({ positions }: { positions: readonly string[] }) {
  if (positions.length === 0) {
    return <td className="col-positions muted">{none}</td>;
  }
  const labels = positions.map(positionLabel);
  return (
    <td className="col-positions" title={labels.join(" ")}>
      {labels.slice(0, POSITIONS_SHOWN).join(" ")}
      {labels.length > POSITIONS_SHOWN && " …"}
    </td>
  );
}

/** What a column is made from: what `column` has no default for, and any of the rest. */
type ColumnGiven<Row> = Partial<ListColumn<Row>> & Pick<ListColumn<Row>, "id" | "label" | "group" | "width" | "cell">;

/** A column of a list with the defaults of most: no added values, words rather than numbers. */
function column<Row>(given: ColumnGiven<Row>): ListColumn<Row> {
  return {
    title: given.label,
    name: given.label,
    numeric: false,
    extra: false,
    className: `col-${given.id}`,
    ...given,
  };
}

/** A column a list can sort by: its head's hover text says so. */
function sorted<Row>(given: ColumnGiven<Row> & { sort: string }, sortBy: (name: string) => string): ListColumn<Row> {
  const made = column<Row>(given);
  return { ...made, title: given.title ?? sortBy(made.name) };
}

/** An attribute or a position rating, as an added column with the values of `extra`. */
function ratingColumn<Row>(id: string, label: string, name: string, group: string, sortBy: (name: string) => string) {
  const key = id.slice(id.indexOf(".") + 1);
  return sorted<Row>(
    {
      id,
      label,
      name,
      group,
      width: id.startsWith("position.") ? 56 : 72,
      numeric: true,
      extra: true,
      sort: id,
      field: id,
      className: "col-extra",
      cell: (_, extra) => ratingCell(extra[id], LOWER_IS_BETTER.has(key)),
    },
    sortBy,
  );
}

const general = text.general;

/** Every column the player list can have, as the columns menu offers them. */
export const PLAYER_COLUMNS: readonly ListColumn<PlayerSummary>[] = [
  sorted<PlayerSummary>(
    {
      id: "name",
      label: players.columns.name,
      title: players.sortBy(players.sortNames.name),
      group: general,
      width: 220,
      sort: "name",
      // A row is one line: the hover text has what a long name is cut to, and the full name.
      cell: (p) => (
        <td className="col-name" title={nameTitle(p.name, p.fullName)}>
          <div className="name">{p.name}</div>
        </td>
      ),
    },
    players.sortBy,
  ),
  sorted<PlayerSummary>(
    {
      id: "age",
      label: players.columns.age,
      title: players.sortBy(players.sortNames.age),
      group: general,
      width: 56,
      numeric: true,
      sort: "age",
      cell: (p) => <td className="num col-age">{p.age ?? none}</td>,
    },
    players.sortBy,
  ),
  column<PlayerSummary>({
    id: "positions",
    label: players.columns.positions,
    group: general,
    width: 110,
    cell: (p) => <PositionsCell positions={p.positions} />,
  }),
  sorted<PlayerSummary>(
    {
      id: "nation",
      label: players.columns.nation,
      title: players.sortBy(players.sortNames.nation),
      group: general,
      width: 150,
      sort: "nation",
      cell: (p) => (
        <td className="col-nation" title={p.nation ?? undefined}>
          <WithPicture picture={<NationFlag uid={p.nationUid} />}>{p.nation ?? none}</WithPicture>
        </td>
      ),
    },
    players.sortBy,
  ),
  sorted<PlayerSummary>(
    {
      id: "club",
      label: players.columns.club,
      title: players.sortBy(players.sortNames.club),
      group: general,
      width: 170,
      sort: "club",
      cell: (p) => (
        <td className="col-club" title={p.club ?? undefined}>
          <WithPicture picture={<ClubLogo uid={p.clubUid} name={p.club} size={PICTURE_SIZE.rowLogo} open />}>
            {p.club ?? <span className="muted">{profileText.freeAgent}</span>}
          </WithPicture>
        </td>
      ),
    },
    players.sortBy,
  ),
  sorted<PlayerSummary>(
    {
      id: "contractExpires",
      label: players.columns.contractExpires,
      title: players.sortBy(players.sortNames.contractExpires),
      group: general,
      width: 104,
      sort: "contractExpires",
      field: "contract.expires",
      className: "col-contract",
      cell: (p) => <td className="date col-contract">{formatDate(p.contractExpires) || none}</td>,
    },
    players.sortBy,
  ),
  column<PlayerSummary>({
    id: "born",
    label: players.columns.born,
    group: general,
    width: 104,
    cell: (p) => <td className="date col-born">{formatDate(p.dateOfBirth)}</td>,
  }),
  sorted<PlayerSummary>(
    {
      id: "currentAbility",
      label: players.columns.currentAbility,
      name: profileText.currentAbility,
      title: players.sortBy(players.sortNames.currentAbility),
      group: general,
      width: 64,
      numeric: true,
      sort: "currentAbility",
      field: "current_ability",
      className: "col-ca",
      cell: (p) => (
        <td className="num col-ca">
          <Ability value={p.currentAbility} />
        </td>
      ),
    },
    players.sortBy,
  ),
  sorted<PlayerSummary>(
    {
      id: "potentialAbility",
      label: players.columns.potentialAbility,
      name: profileText.potentialAbility,
      title: players.sortBy(players.sortNames.potentialAbility),
      group: general,
      width: 64,
      numeric: true,
      sort: "potentialAbility",
      field: "potential_ability",
      className: "col-pa",
      cell: (p) => (
        <td className="num col-pa">
          <Ability value={p.potentialAbility} />
        </td>
      ),
    },
    players.sortBy,
  ),
  sorted<PlayerSummary>(
    {
      id: "value",
      label: players.columns.value,
      title: players.sortBy(players.sortNames.value),
      group: general,
      width: 96,
      numeric: true,
      sort: "value",
      cell: (p) => (
        <td className="num col-value">
          {p.notForSale ? players.notForSale : p.value === null ? null : formatMoney(p.value)}
        </td>
      ),
    },
    players.sortBy,
  ),
  column<PlayerSummary>({
    id: "uid",
    label: players.columns.uid,
    group: general,
    width: 104,
    numeric: true,
    cell: (p) => <td className="num uid col-uid">{p.uid}</td>,
  }),
  sorted<PlayerSummary>(
    {
      id: "fullName",
      label: fieldLabel("player", "name.full"),
      group: general,
      width: 200,
      sort: "fullName",
      className: "col-full-name",
      cell: (p) => fullNameCell(p.fullName),
    },
    players.sortBy,
  ),
  sorted<PlayerSummary>(
    {
      id: "height",
      label: players.filters.height,
      group: general,
      width: 72,
      numeric: true,
      extra: true,
      sort: "height",
      field: "height",
      className: "col-extra",
      cell: (_, extra) => extraCell(extra.height, profileText.height),
    },
    players.sortBy,
  ),
  sorted<PlayerSummary>(
    {
      id: "wage",
      label: players.filters.wage,
      name: wageLabel,
      group: general,
      // Room for a year's wage in won, the longest there is.
      width: 136,
      numeric: true,
      extra: true,
      sort: "wage",
      field: "contract.wage",
      className: "col-extra",
      cell: (_, extra) => extraCell(extra.wage, (wage) => formatWage(wage)),
    },
    players.sortBy,
  ),
  ...(["transferListed", "loanListed"] as const).map((id) =>
    sorted<PlayerSummary>(
      {
        id,
        label: profileText[id],
        group: general,
        width: 72,
        extra: true,
        sort: id,
        field: id === "transferListed" ? "contract.transfer_listed" : "contract.loan_listed",
        className: "col-extra",
        cell: (_, extra) => extraCell(extra[id], (listed) => (listed ? "✓" : ""), "col-extra"),
      },
      players.sortBy,
    ),
  ),
  ...PLAYER_ATTRIBUTES.groups.flatMap(({ label, keys }) =>
    keys.map((key) => {
      const name = fieldLabel("player", `attribute.${key}`);
      return ratingColumn<PlayerSummary>(`attribute.${key}`, name, name, label, players.sortBy);
    }),
  ),
  ...POSITION_ORDER.map((key) =>
    ratingColumn<PlayerSummary>(
      `position.${key}`,
      positionLabel(key),
      fieldLabel("player", `position.${key}`),
      profileText.positionRatings,
      players.sortBy,
    ),
  ),
];

/** The player list's own columns, shown until the user changes the layout. */
export const PLAYER_DEFAULT_COLUMNS: readonly string[] = [
  "name",
  "age",
  "positions",
  "nation",
  "club",
  "contractExpires",
  "born",
  "currentAbility",
  "potentialAbility",
  "value",
  "uid",
];

/** The keys of the attributes `keys` as columns. */
const attributeColumns = (keys: readonly string[]) => keys.map((key) => `attribute.${key}`);

/** A sort key of a ready-made layout: the highest first, unless `ascending`. */
const by = (sort: string, ascending = false): SortKey => ({ by: sort, ascending });

/**
 * The ready-made layouts of the player list, which the Layout select offers after its own. Each only sets the columns
 * and the sort keys: it filters nothing, which the filter bar beside it does.
 */
export const PLAYER_LAYOUTS: readonly ReadyLayout[] = [
  {
    key: "wonderkids",
    name: text.ready.wonderkids,
    columns: [
      "age",
      "positions",
      "club",
      "currentAbility",
      "potentialAbility",
      "value",
      "contractExpires",
      ...attributeColumns(["determination", "natural_fitness"]),
    ],
    orders: [by("potentialAbility"), by("age", true)],
  },
  {
    key: "contracts",
    name: text.ready.contracts,
    columns: ["age", "club", "contractExpires", "wage", "value", "transferListed", "loanListed"],
    orders: [by("contractExpires", true)],
  },
  {
    key: "hidden",
    name: text.ready.hidden,
    columns: [
      "age",
      "currentAbility",
      "potentialAbility",
      ...attributeColumns(["consistency", "important_matches", "injury_proneness", "versatility", "dirtiness"]),
    ],
    orders: [by("currentAbility")],
  },
  {
    key: "transfers",
    name: text.ready.transfers,
    columns: ["age", "positions", "club", "value", "wage", "contractExpires", "transferListed", "loanListed"],
    orders: [by("value")],
  },
  {
    key: "goalkeepers",
    name: text.ready.goalkeepers,
    columns: ["age", "club", "currentAbility", "potentialAbility", ...attributeColumns(GOALKEEPING)],
    orders: [by("currentAbility")],
  },
  {
    key: "physical",
    name: text.ready.physical,
    columns: [
      "age",
      "positions",
      "currentAbility",
      ...attributeColumns([
        "acceleration",
        "pace",
        "agility",
        "balance",
        "jumping_reach",
        "stamina",
        "strength",
        "natural_fitness",
        "work_rate",
      ]),
    ],
    orders: [by("attribute.pace"), by("attribute.acceleration")],
  },
];

/** Every column the staff list can have, as the columns menu offers them. */
export const STAFF_COLUMNS: readonly ListColumn<StaffSummary>[] = [
  sorted<StaffSummary>(
    {
      id: "name",
      label: staffText.columns.name,
      title: staffText.sortBy(staffText.sortNames.name),
      group: general,
      width: 220,
      sort: "name",
      // A row is one line: the hover text has the full name.
      cell: (s) => (
        <td className="col-name" title={nameTitle(s.name, s.fullName)}>
          <div className="name">
            {s.name}
            {s.isHuman && <HumanBadge />}
          </div>
        </td>
      ),
    },
    staffText.sortBy,
  ),
  sorted<StaffSummary>(
    {
      id: "age",
      label: staffText.columns.age,
      title: staffText.sortBy(staffText.sortNames.age),
      group: general,
      width: 56,
      numeric: true,
      sort: "age",
      cell: (s) => <td className="num col-age">{s.age ?? none}</td>,
    },
    staffText.sortBy,
  ),
  column<StaffSummary>({
    id: "job",
    label: staffText.columns.job,
    group: general,
    width: 170,
    // A long job is cut short with an ellipsis (see App.css); the hover text has all of it.
    cell: (s) => (
      <td className="col-job" title={s.job === null ? undefined : jobLabel(s.job)}>
        {jobLabel(s.job)}
      </td>
    ),
  }),
  sorted<StaffSummary>(
    {
      id: "club",
      label: staffText.columns.club,
      title: staffText.sortBy(staffText.sortNames.club),
      group: general,
      width: 170,
      sort: "club",
      cell: (s) => (
        <td className="col-club" title={s.club ?? undefined}>
          <WithPicture picture={<ClubLogo uid={s.clubUid} name={s.club} size={PICTURE_SIZE.rowLogo} open />}>
            {employerOf(s) ?? <span className="muted">{none}</span>}
          </WithPicture>
        </td>
      ),
    },
    staffText.sortBy,
  ),
  sorted<StaffSummary>(
    {
      id: "nation",
      label: staffText.columns.nation,
      title: staffText.sortBy(staffText.sortNames.nation),
      group: general,
      width: 150,
      sort: "nation",
      cell: (s) => (
        <td className="col-nation">
          <WithPicture picture={<NationFlag uid={s.nationUid} />}>{s.nation ?? none}</WithPicture>
        </td>
      ),
    },
    staffText.sortBy,
  ),
  column<StaffSummary>({
    id: "born",
    label: staffText.columns.born,
    group: general,
    width: 104,
    cell: (s) => <td className="date col-born">{formatDate(s.dateOfBirth)}</td>,
  }),
  sorted<StaffSummary>(
    {
      id: "currentAbility",
      label: staffText.columns.currentAbility,
      name: profileText.currentAbility,
      title: staffText.sortBy(staffText.sortNames.currentAbility),
      group: general,
      width: 64,
      numeric: true,
      sort: "currentAbility",
      field: "current_ability",
      className: "col-ca",
      cell: (s) => (
        <td className="num col-ca">
          <Ability value={s.currentAbility} />
        </td>
      ),
    },
    staffText.sortBy,
  ),
  sorted<StaffSummary>(
    {
      id: "potentialAbility",
      label: staffText.columns.potentialAbility,
      name: profileText.potentialAbility,
      title: staffText.sortBy(staffText.sortNames.potentialAbility),
      group: general,
      width: 64,
      numeric: true,
      sort: "potentialAbility",
      field: "potential_ability",
      className: "col-pa",
      cell: (s) => (
        <td className="num col-pa">
          <Ability value={s.potentialAbility} />
        </td>
      ),
    },
    staffText.sortBy,
  ),
  column<StaffSummary>({
    id: "uid",
    label: staffText.columns.id,
    group: general,
    width: 104,
    numeric: true,
    cell: (s) => <td className="num uid col-uid">{s.uid}</td>,
  }),
  sorted<StaffSummary>(
    {
      id: "fullName",
      label: fieldLabel("staff", "name.full"),
      group: general,
      width: 200,
      sort: "fullName",
      className: "col-full-name",
      cell: (s) => fullNameCell(s.fullName),
    },
    staffText.sortBy,
  ),
  sorted<StaffSummary>(
    {
      id: "contractExpires",
      label: players.columns.contractExpires,
      title: staffText.sortBy(players.sortNames.contractExpires),
      group: general,
      width: 104,
      extra: true,
      sort: "contractExpires",
      field: "contract.expires",
      className: "col-contract",
      cell: (_, extra) => extraCell(extra.contractExpires, (date) => formatDate(dateOf(date)), "date col-contract"),
    },
    staffText.sortBy,
  ),
  ...STAFF_ATTRIBUTES.groups.flatMap(({ label, keys }) =>
    keys.map((key) => {
      const name = fieldLabel("staff", `attribute.${key}`);
      return ratingColumn<StaffSummary>(`attribute.${key}`, name, name, label, staffText.sortBy);
    }),
  ),
];

/** The staff list's own columns, shown until the user changes the layout. */
export const STAFF_DEFAULT_COLUMNS: readonly string[] = [
  "name",
  "age",
  "job",
  "club",
  "nation",
  "born",
  "currentAbility",
  "potentialAbility",
  "uid",
];

/** The name of the column of `columns` that sorts a list by `by`, as the line beside the search box says it. */
export function sortName<Row>(columns: readonly ListColumn<Row>[], by: string): string {
  return columns.find((candidate) => candidate.sort === by)?.name ?? by;
}
