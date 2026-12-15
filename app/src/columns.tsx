// The columns of the player and staff lists as data, and the layout the user makes of them: which columns are shown,
// in what order and how wide, kept per list in localStorage. `ListBrowser` draws a list's head and rows from them: a
// head cell is dragged left or right to move its column (Alt+Left and Alt+Right on a focused head do the same), its
// right edge is dragged to resize it, and the columns menu at the end of the head row hides and adds columns.
//
// Until the user changes anything a list shows its own columns as it always has, and App.css hides the less important
// ones as its box gets narrower; once the user has, it shows exactly the user's columns at the user's widths and
// scrolls sideways when they do not fit. The name is always first and stays in view while the table scrolls sideways.

import {
  Fragment,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Ability } from "./Ability";
import { PLAYER_ATTRIBUTES, STAFF_ATTRIBUTES } from "./AttributeFilters";
import { formatDate, formatMoney } from "./format";
import { strings } from "./i18n";
import { fieldLabel, jobLabel, playerListText, positionLabel, profileText, staffListText } from "./labels";
import { ClubLogo, NationFlag, PICTURE_SIZE, WithPicture } from "./Picture";
import { POSITION_ORDER } from "./PlayerFilters";
import { LOWER_IS_BETTER, tierClass } from "./ProfileParts";
import { isRecord } from "./restore";
import { employerOf, HumanBadge } from "./StaffProfile";
import type { FmDate, PlayerSummary, StaffSummary } from "./types";

const text = strings.tableColumns;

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

/** The layout kept under `key`, of the columns in `known`; null when none is kept or it cannot be read. */
function readArranged(key: string, known: ReadonlySet<string>): Arranged | null {
  try {
    const saved: unknown = JSON.parse(window.localStorage.getItem(key) ?? "null");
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
}

/**
 * The layout of the list whose layout is kept under `storageKey`: its columns `all`, of which `defaults` are shown
 * until the user changes anything.
 */
export function useTableLayout<Row>(
  storageKey: string,
  all: readonly ListColumn<Row>[],
  defaults: readonly string[],
): TableLayout<Row> {
  const byId = useMemo(() => new Map(all.map((column) => [column.id, column])), [all]);
  const [arranged, setArranged] = useState(() => readArranged(storageKey, new Set(byId.keys())));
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

  const ids = arranged?.columns ?? defaults;
  const shown = useMemo(
    () => ids.map((id) => byId.get(id)).filter((column): column is ListColumn<Row> => column !== undefined),
    [ids, byId],
  );
  const widthOf = (column: ListColumn<Row>) => arranged?.widths[column.id] ?? column.width;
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

interface HeadRowProps<Row> {
  layout: TableLayout<Row>;
  /** How the list is sorted now, and what sorts it by a column's `sort`. */
  order: { by: string; ascending: boolean };
  onSort: (by: string) => void;
}

/**
 * The head row of a list drawn from its columns: a head that sorts the list is a button, as `SortHeader` draws it. A
 * head is dragged left or right to move its column, a thin line showing where it goes, and its right edge to resize it;
 * the last cell holds the columns menu.
 */
export function HeadRow<Row>({ layout, order, onSort }: HeadRowProps<Row>) {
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
  return (
    <tr ref={row}>
      {shown.map((column, at) => {
        const sortedBy = column.sort !== undefined && order.by === column.sort;
        const direction = !sortedBy ? undefined : order.ascending ? "ascending" : "descending";
        const mark = drop === at ? "drop-before" : drop === shown.length && at === shown.length - 1 ? "drop-after" : "";
        const sort = column.sort;
        return (
          <th
            key={column.id}
            data-column={column.id}
            className={[column.numeric && "num", column.className, mark].filter(Boolean).join(" ")}
            aria-sort={direction}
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
              <button type="button" className="sort" title={column.title} onClick={() => onSort(sort)}>
                {column.label}
                <svg className="sort-arrow" viewBox="0 0 10 10" aria-hidden="true">
                  <path d="M5 8.5v-7M2 4.5l3-3 3 3" />
                </svg>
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
        <ColumnMenu layout={layout} />
      </th>
    </tr>
  );
}

/** The room the menu keeps between itself and its button, and between itself and the edge of the window. */
const GAP = 4;

/**
 * The columns button and, once it is pressed, its menu, drawn over the window as `TeamActionMenu` draws its own: a
 * check box for every column the list can have, under the headings of their groups, and Reset columns at its end. It
 * stays open while columns are shown and hidden, and is as tall as the window allows, scrolling the rest.
 */
function ColumnMenu<Row>({ layout }: { layout: TableLayout<Row> }) {
  const [anchor, setAnchor] = useState<{ right: number; top: number; bottom: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = anchor !== null;
  const shownIds = new Set(layout.shown.map((column) => column.id));

  const close = (refocus: boolean) => {
    setAnchor(null);
    if (refocus) {
      button.current?.focus();
    }
  };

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
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role^="menuitem"]'));
    const at = items.findIndex((item) => item === document.activeElement);
    const moves: Record<string, number> = {
      ArrowDown: (at + 1) % items.length,
      ArrowUp: (at - 1 + items.length) % items.length,
      Home: 0,
      End: items.length - 1,
    };
    if (event.key in moves) {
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
      className: "col-extra",
      cell: (_, extra) => extraCell(extra.height, profileText.height),
    },
    players.sortBy,
  ),
  sorted<PlayerSummary>(
    {
      id: "wage",
      label: players.filters.wage,
      name: profileText.wage,
      group: general,
      width: 96,
      numeric: true,
      extra: true,
      sort: "wage",
      className: "col-extra",
      cell: (_, extra) => extraCell(extra.wage, (wage) => formatMoney(wage)),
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
