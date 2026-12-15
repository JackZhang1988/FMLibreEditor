import {
  Fragment,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from "react";
import { call } from "./api";
import { useAppearance } from "./appearance";
import { CellEditBar, useCellEditing } from "./CellEditing";
import { ColumnWidths, HeadRow, NO_EXTRA, type ExtraValues, type HeadRowProps } from "./columns";
import { describeError } from "./format";
import { isFavourite, setFavourites, useKept } from "./kept";
import { comparisonText, listRowsText } from "./labels";
import { isRecord, restored, useSnapshot } from "./restore";
import { RowMenu, type RowMenuItem } from "./RowMenu";
import { SkeletonRows } from "./Skeleton";
import { MAX_COMPARED, type Comparison } from "./useComparison";
import { askProfileToLeave, EditorContext, profileOnTop } from "./useProfileEditing";

/** How many rows the list asks for at a time: a page, which the rows scrolled to load whole. */
const PAGE_ROWS = 100;

/**
 * How long the list waits after the last scroll event before it asks for the pages scrolled to, in milliseconds, so
 * that a fast scroll asks once.
 */
const SCROLL_PAUSE = 30;

/** Rows drawn above and below the ones in view, so that a short scroll shows rows at once. */
const ROWS_AROUND = 8;

/** The height of a row and of the head row until they are measured, in pixels (see `--list-row-height`). */
const ROW_HEIGHT = 34;
const HEAD_HEIGHT = 34;

/**
 * How long the list waits after a key in the search box or a change of a filter before it asks, in milliseconds, so
 * that a burst of keys makes one request. Short: a search answers in a few hundredths of a second, off the window's
 * thread, and the wait is most of what typing feels like.
 */
const TYPING_PAUSE = 40;

/** The most rows one Shift+click picks: a longer stretch is cut there, and the line beside the search box says so. */
const MOST_STRETCH = 2000;

/** The most rows the search commands give from an offset at a time (`MOST_PAGE_ROWS` in lib.rs). */
const MOST_ASKED = 500;

/** No row picked. */
const NO_PICKS: ReadonlyMap<number, string> = new Map();

/**
 * How long after the keys opened a row's menu the web view's own menu event, which some keys bring after them, is let
 * go, in milliseconds.
 */
const KEY_MENU_PAUSE = 500;

/** The rows and columns of the table's skeleton until the list's first rows come: enough to fill a tall window. */
const SKELETON_ROWS = 24;
const SKELETON_COLUMNS = 6;

/** The search text and the UID of the selected row that a list saved; what is missing or wrong is the list's start. */
function readList(value: unknown): { query: string; selected: number | null } {
  const given = isRecord(value) ? value : {};
  return {
    query: typeof given.query === "string" ? given.query : "",
    selected: typeof given.selected === "number" && Number.isInteger(given.selected) ? given.selected : null,
  };
}

interface Page<Row> {
  total: number;
  rows: Row[];
  /** The values of the added columns asked for, one line per row (see `PlayerPage.extra`). */
  extra?: (number | null)[][];
}

/** The rows of one search that the list has loaded, by page (see `PAGE_ROWS`), and what they were asked for. */
interface Loaded<Row> {
  /** Which search they are of: a page that comes for an earlier one is dropped. */
  search: number;
  /** The search text and arguments they were asked for, and the arguments without the added columns asked for. */
  query: string;
  argsKey: string;
  baseKey: string;
  /** How many rows the search and the filters select. */
  total: number;
  /** The pages loaded, by their number: page `n` holds the rows from `n * PAGE_ROWS` on. */
  pages: ReadonlyMap<number, readonly Row[]>;
}

/** What a list tells the actions in its toolbar about itself. */
export interface ListState {
  /** The text in the search box. */
  query: string;
  /**
   * How many rows the search and the filters select: the total of the rows on show. Null until the list has them,
   * and while it is asking again after the search or the filters changed.
   */
  total: number | null;
  /** How many of them the list can show: all of them, as it loads the rows it is scrolled to. */
  shown: number;
  /** The UIDs of the rows picked, in the order they were picked; none where rows cannot be picked. */
  picked: readonly number[];
  /** The UIDs of the rows in view now, loaded ones only. */
  inView: readonly number[];
  /** The Mass edit a row's menu asked for, for the rows it was opened for; null until one asks. */
  massAsk: MassAsk | null;
}

/** A row's menu asks for a Mass edit of these rows. Each ask is an object of its own: the same rows can ask twice. */
export interface MassAsk {
  uids: readonly number[];
}

/**
 * What a list where several rows can be picked at once needs for the menu of a row: the Players and Staff lists. They
 * are picked with Ctrl+click (Command on macOS), Shift+click and Space, and kept by UID.
 */
export interface RowMenuSetup<Row> {
  entity: "player" | "staff";
  /** A row's name, for Copy name and the comparison. */
  name: (row: Row) => string;
  /** The players' comparison, which the menu adds to and takes from. */
  comparison?: Comparison;
}

/** A row's menu while it is open: where, on which row, and the rows it is for (that row, or all those picked). */
interface OpenMenu<Row> {
  x: number;
  y: number;
  index: number;
  row: Row;
  rows: { uid: number; name: string }[];
}

/**
 * What something outside a list asks of it (the command palette, see `App`): to show the profile of `row`, which
 * need not be among the rows on show, or to search for `query`. Each request is an object of its own, so the same
 * one can be asked twice.
 */
export interface ListRequest<Row> {
  row?: Row;
  query?: string;
}

/** The columns of a list drawn from its columns as data (see columns.tsx), and how it is sorted. */
export type ListColumns<Row> = HeadRowProps<Row>;

interface ListBrowserProps<Row extends { uid: number }> {
  /**
   * What the list is called in the snapshot of the window that is kept when the language is switched (see
   * `restore.ts`), which gives it back its search text and its selected row: no other list has the same name.
   */
  name: string;
  /**
   * The Rust command that searches, e.g. "search_players". It takes `{ query, limit, offset, ...requestArgs }` and
   * returns a page: the rows from `offset` on, and how many there are in all.
   */
  command: string;
  /**
   * Arguments for the command besides `query`, `limit` and `offset`, e.g. `{ filter, order }`. They are compared by
   * value, so the list is asked again when they change however often the object is built anew.
   */
  requestArgs?: Record<string, unknown>;
  /** What the command palette asks of the list; null when it asks nothing. */
  request?: ListRequest<Row> | null;
  /** Changes when the game data is read again, so the list and the open profile are too. */
  version: number;
  /**
   * Every list stays mounted while another one is shown, so it keeps its query, rows and selection.
   * Only the active one is visible, takes focus when it becomes active, and shows its profile.
   */
  active: boolean;
  placeholder: string;
  /** The line beside the search box, from how many rows the search and the filters select. */
  summary: (total: number) => string;
  /** The message under an empty table. */
  empty: (query: string) => string;
  /** Over the toolbar: the switch between this list and another one the same tab shows (see `TeamsSwitch`). */
  scope?: ReactNode;
  /** The filters of the list, between the search box and the table. */
  filterBar?: ReactNode;
  /** Buttons at the end of the toolbar, e.g. Mass edit; they get the search text and the total. */
  toolbarActions?: (list: ListState) => ReactNode;
  /** Under the table, e.g. the tray of the players picked for a comparison; it takes no room while it is empty. */
  footer?: ReactNode;
  /** An extra class of the table, for column rules of that list. */
  tableClass?: string;
  /**
   * The columns as data, which the user arranges: the head and the rows are drawn from them, and the search is asked
   * for the values of the added columns shown. The lists without them give `header` and `cells` instead.
   */
  columns?: ListColumns<Row>;
  /** The header cells. */
  header?: ReactNode;
  /**
   * The cells of one row, from the row alone: the rows are drawn again only when the list has other rows, is scrolled
   * or another one is selected, not whenever the list is. They must keep to one line (see `.list-grid`).
   */
  cells?: (row: Row) => ReactNode;
  /** The profile panel of the selected row. */
  profile: (row: Row, panel: { version: number; onClose: () => void }) => ReactNode;
  /** Where rows can be picked several at a time and have a menu (see `RowMenuSetup`); elsewhere a click only opens. */
  rowMenu?: RowMenuSetup<Row>;
}

/** The row at `index` of what is loaded; undefined while its page is not. */
function rowAt<Row>(loaded: Loaded<Row> | null, index: number): Row | undefined {
  return loaded?.pages.get(Math.floor(index / PAGE_ROWS))?.[index % PAGE_ROWS];
}

/**
 * A searchable table with the profile of the selected row beside it. It holds the rows it has loaded by their place in
 * the list and draws only those in view, with a few around them; the rows above and below them are made up for by the
 * padding of the block around the table, and the pages of the rows scrolled to are loaded as the scroll stops.
 */
export function ListBrowser<Row extends { uid: number }>(props: ListBrowserProps<Row>) {
  const { command, requestArgs, version, active, placeholder, summary, empty, filterBar, toolbarActions } = props;
  const { name, request, scope, footer, tableClass, header, cells, columns, profile, rowMenu } = props;
  // What the list held before the language was switched, if it was: the search text, and the UID of the row to select
  // as soon as the rows are there again.
  const [start] = useState(() => restored(name, readList));
  const [query, setQuery] = useState(start.query);
  const wanted = useRef(start.selected);
  // A new table density changes the height of a row, which is measured again on the render it brings (below); new
  // limits of the bands colour the ratings anew.
  const { density, limits: bandLimits } = useAppearance();
  const [loaded, setLoaded] = useState<Loaded<Row> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Row | null>(null);
  useSnapshot(name, () => ({ query, selected: selected?.uid ?? null }));
  const searchInput = useRef<HTMLInputElement>(null);
  const tableWrap = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const selectedRow = useRef<HTMLTableRowElement>(null);

  // Where the scrolling box is and how tall it is, and the measured heights of a row and of the head row: what decides
  // which rows are drawn. Mirrored in refs, with the rows loaded, for the request that loads the rows in view again.
  const [view, setView] = useState({ top: 0, height: 0 });
  const [heights, setHeights] = useState({ row: ROW_HEIGHT, head: HEAD_HEIGHT, columns: SKELETON_COLUMNS });
  const latestView = useRef(view);
  const latestHeights = useRef(heights);
  const loadedNow = useRef(loaded);
  useLayoutEffect(() => {
    latestView.current = view;
    latestHeights.current = heights;
    loadedNow.current = loaded;
  });
  // The number of the latest search, and the pages being asked for, by search and page.
  const searches = useRef(0);
  const asking = useRef(new Set<string>());
  // The row to focus once it is drawn, after a key moved the focus to it.
  const focusWanted = useRef<number | null>(null);

  // The rows picked, by UID with their names, in the order they were picked; whether the last Shift+click was cut
  // short (see `MOST_STRETCH`); and the row clicked or picked last, where a Shift+click's stretch starts.
  const [picked, setPicked] = useState<ReadonlyMap<number, string>>(NO_PICKS);
  const [cut, setCut] = useState(false);
  const pickedFrom = useRef<{ index: number; uid: number } | null>(null);
  const pickedNow = useRef(picked);
  // A row's menu while it is open, when the keys opened one last, and the Mass edit one asked for.
  const [menu, setMenu] = useState<OpenMenu<Row> | null>(null);
  const keyMenuAt = useRef(0);
  const [massAsk, setMassAsk] = useState<MassAsk | null>(null);
  // What a row's menu offers depends on the favourites, the comparison and whether the game can be written to.
  const kept = useKept();
  const { editable, readOnlyNote } = useContext(EditorContext);
  // What a click on a row does, as the list is now: the rows drawn call it.
  const rowClick = useRef<(event: ReactMouseEvent, row: Row, index: number) => void>(() => {});
  useLayoutEffect(() => {
    pickedNow.current = picked;
  });

  // The arguments as JSON, which is how they reach the command: the effect below depends on their value. With them,
  // the ids of the added columns shown, whose values the search answers with: a change of them alone asks for the rows
  // in view again and keeps the place.
  const baseKey = JSON.stringify(requestArgs ?? {});
  const layout = columns?.layout;
  const extraIds = useMemo(
    () => (layout?.shown ?? []).filter((column) => column.extra).map((column) => column.id),
    [layout?.shown],
  );
  const argsKey = extraIds.length === 0 ? baseKey : JSON.stringify({ ...requestArgs, columns: extraIds });
  // The values of the added columns of each row loaded, by the row.
  const extras = useRef(new WeakMap<Row, ExtraValues>());
  /** Keeps the values of the added columns `asked` that `page` came with, row by row. */
  const remember = useCallback((page: Page<Row>, asked: unknown) => {
    if (!page.extra || !Array.isArray(asked)) {
      return;
    }
    page.rows.forEach((row, at) => {
      const line = page.extra?.[at] ?? [];
      extras.current.set(row, Object.fromEntries(asked.map((id: string, index) => [id, line[index] ?? null])));
    });
  }, []);

  const closeProfile = useCallback(() => {
    // The panel unmounts with the focused control inside it; keep keyboard focus in the table.
    if (document.activeElement?.closest(".profile")) {
      selectedRow.current?.focus();
    }
    setSelected(null);
  }, []);

  // The scrolling box's place and height, as it scrolls and as the window or the panels beside it change its size.
  const readView = useCallback(() => {
    const wrap = tableWrap.current;
    if (wrap) {
      setView((now) =>
        now.top === wrap.scrollTop && now.height === wrap.clientHeight
          ? now
          : { top: wrap.scrollTop, height: wrap.clientHeight },
      );
    }
  }, []);
  useLayoutEffect(() => {
    const wrap = tableWrap.current;
    if (!wrap) {
      return;
    }
    readView();
    const observer = new ResizeObserver(readView);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, [readView]);

  // The rows drawn: those in view under the head row, with `ROWS_AROUND` above and below.
  const total = loaded?.total ?? 0;
  const firstInView = Math.floor(view.top / heights.row);
  const inView = Math.ceil(Math.max(0, view.height - heights.head) / heights.row) + 1;
  const first = Math.min(total, Math.max(0, firstInView - ROWS_AROUND));
  const last = Math.min(total, firstInView + inView + ROWS_AROUND);

  // A row's height is set by the CSS (`--list-row-height`), and the head's by its text: measured once there are rows,
  // as the borders of a table add to what the CSS says. The number of columns is for the rows not loaded yet.
  useLayoutEffect(() => {
    const row = table.current?.tBodies[0]?.rows[0];
    const head = table.current?.tHead;
    // A hidden list has nothing to measure: it keeps what it measured while it was shown.
    if (!row || !head || row.getBoundingClientRect().height === 0) {
      return;
    }
    const measured = {
      row: row.getBoundingClientRect().height,
      head: head.getBoundingClientRect().height || HEAD_HEIGHT,
      columns: head.rows[0]?.cells.length || SKELETON_COLUMNS,
    };
    setHeights((now) =>
      Math.abs(now.row - measured.row) < 0.5 &&
      Math.abs(now.head - measured.head) < 0.5 &&
      now.columns === measured.columns
        ? now
        : measured,
    );
  });

  // The rows, kept while the list has the same ones drawn and the same one selected: they are otherwise drawn again
  // whenever its tab is shown or hidden, or a filter box opens. `cells` is the one of the last draw.
  const selectedUid = selected?.uid;
  const latestCells = useRef(cells);
  const shownColumns = layout?.shown;
  useLayoutEffect(() => {
    latestCells.current = cells;
  });
  // The values edited in their cells, where rows have a menu (the Players and Staff lists): see `useCellEditing`.
  const cellEdits = useCellEditing({
    entity: rowMenu?.entity ?? null,
    shown: shownColumns,
    name: (row: Row) => rowMenu?.name(row) ?? "",
    active,
    version,
    table,
    focusRow: (index: number) => focusRowNow.current(index),
  });
  const drawCell = cellEdits.draw;
  const body = useMemo(() => {
    // Another row replaces the profile, and with it the edits pending in it: the profile asks first. The values
    // waiting in the list's cells stay.
    const pick = (row: Row) =>
      row.uid === selectedUid ? setSelected(row) : askProfileToLeave(() => setSelected(row));
    const drawn: ReactNode[] = [];
    for (let index = first; index < last; index++) {
      const row = rowAt(loaded, index);
      // The stripes go by the row's place in the list, so that they stay put as the rows drawn change.
      const stripe = index % 2 === 1 ? "even" : "";
      if (row === undefined) {
        drawn.push(
          <tr key={`at-${index}`} data-index={index} className={`unloaded ${stripe}`.trim()} tabIndex={-1}>
            <td colSpan={heights.columns} />
          </tr>,
        );
        continue;
      }
      const isSelected = row.uid === selectedUid;
      // A row picked has a quieter mark than the one whose profile is open (see `.picked`).
      const isPicked = picked.has(row.uid);
      drawn.push(
        <tr
          key={row.uid}
          ref={isSelected ? selectedRow : undefined}
          data-index={index}
          className={[stripe, isSelected && "selected", isPicked && "picked"].filter(Boolean).join(" ") || undefined}
          aria-current={isSelected ? "true" : undefined}
          tabIndex={0}
          onClick={(event) => rowClick.current(event, row, index)}
        >
          {shownColumns ? (
            <>
              {shownColumns.map((column) => (
                <Fragment key={column.id}>
                  {drawCell(row, column, column.cell(row, extras.current.get(row) ?? NO_EXTRA))}
                </Fragment>
              ))}
              <td className="col-menu" />
            </>
          ) : (
            latestCells.current?.(row)
          )}
        </tr>,
      );
    }
    return { drawn, pick };
    // The density and the bands' limits are not read here, but the rows drawn depend on them.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, selectedUid, picked, first, last, heights.columns, shownColumns, drawCell, density, bandLimits]);

  // A new search, filter or sort asks for its first page and starts at the top; the data read again asks for the
  // pages in view again and keeps the place. The rows on show stay until the new ones come.
  useEffect(() => {
    let cancelled = false;
    const args: Record<string, unknown> = JSON.parse(argsKey);
    // Typing in the search box or a filter waits a moment (see `TYPING_PAUSE`). A list nobody has touched yet loads
    // at once.
    const untouched = query === "" && argsKey === "{}";
    const timer = setTimeout(
      async () => {
        const search = ++searches.current;
        const shown = loadedNow.current;
        const again = shown !== null && shown.query === query && shown.baseKey === baseKey;
        // The pages of the rows in view, when the same list is read again; else the first.
        let wantedPages = [0];
        if (again) {
          const { top, height } = latestView.current;
          const { row, head } = latestHeights.current;
          const from = Math.max(0, Math.floor(top / row) - ROWS_AROUND);
          const to = Math.floor(top / row) + Math.ceil(Math.max(0, height - head) / row) + ROWS_AROUND;
          wantedPages = [];
          for (let page = Math.floor(from / PAGE_ROWS); page <= Math.floor(to / PAGE_ROWS); page++) {
            wantedPages.push(page);
          }
        }
        try {
          const answers = await Promise.all(
            wantedPages.map((page) =>
              call<Page<Row>>(command, { ...args, query, limit: PAGE_ROWS, offset: page * PAGE_ROWS }),
            ),
          );
          if (cancelled) {
            return;
          }
          const pages = new Map<number, readonly Row[]>();
          wantedPages.forEach((page, at) => {
            pages.set(page, answers[at].rows);
            remember(answers[at], args.columns);
          });
          setLoaded({ search, query, argsKey, baseKey, total: answers[answers.length - 1].total, pages });
          setError(null);
          if (!again) {
            tableWrap.current?.scrollTo({ top: 0 });
            setView((now) => (now.top === 0 ? now : { ...now, top: 0 }));
          }
          // The first rows decide: the row that was selected before the language was switched is selected again if
          // they have it, and not later, when the user has moved on.
          const uid = wanted.current;
          if (uid !== null) {
            wanted.current = null;
            const row = answers[0].rows.find((candidate) => candidate.uid === uid);
            if (row !== undefined) {
              setSelected(row);
            }
          }
        } catch (e) {
          if (!cancelled) {
            setError(describeError(e));
          }
        }
      },
      untouched ? 0 : TYPING_PAUSE,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [command, query, argsKey, baseKey, version, remember]);
  // The pages of the rows drawn that are not loaded yet are asked for once the scroll has stopped for a moment.
  useEffect(() => {
    if (loaded === null || first >= last) {
      return;
    }
    const missing: number[] = [];
    for (let page = Math.floor(first / PAGE_ROWS); page <= Math.floor((last - 1) / PAGE_ROWS); page++) {
      if (!loaded.pages.has(page) && !asking.current.has(`${loaded.search}:${page}`)) {
        missing.push(page);
      }
    }
    if (missing.length === 0) {
      return;
    }
    const { search, query: asked, argsKey: askedArgs } = loaded;
    const args: Record<string, unknown> = JSON.parse(askedArgs);
    const timer = setTimeout(() => {
      for (const page of missing) {
        const key = `${search}:${page}`;
        asking.current.add(key);
        call<Page<Row>>(command, { ...args, query: asked, limit: PAGE_ROWS, offset: page * PAGE_ROWS })
          .then(
            (answer) => {
              remember(answer, args.columns);
              setLoaded((now) =>
                now === null || now.search !== search
                  ? now
                  : { ...now, total: answer.total, pages: new Map(now.pages).set(page, answer.rows) },
              );
            },
            (e) => setError(describeError(e)),
          )
          .finally(() => asking.current.delete(key));
      }
    }, SCROLL_PAUSE);
    return () => clearTimeout(timer);
  }, [command, loaded, first, last, remember]);

  // A row a key moved the focus to is focused once it is drawn, and again once its page is loaded, which draws the
  // row anew; not when the focus has gone somewhere else meanwhile.
  useLayoutEffect(() => {
    const index = focusWanted.current;
    const focused = document.activeElement;
    if (index === null || (focused !== document.body && !table.current?.contains(focused))) {
      focusWanted.current = null;
      return;
    }
    const row = table.current?.querySelector<HTMLTableRowElement>(`tbody tr[data-index="${index}"]`);
    if (row) {
      focusWanted.current = row.classList.contains("unloaded") ? index : null;
      row.focus({ preventScroll: true });
    }
  });

  /** Moves the focus to the row at `index`, scrolling it into view under the head row. */
  const focusRow = (index: number) => {
    const wrap = tableWrap.current;
    if (!wrap || total === 0) {
      return;
    }
    const target = Math.min(total - 1, Math.max(0, index));
    const { row, head } = heights;
    const top = target * row;
    if (top < wrap.scrollTop) {
      wrap.scrollTop = top;
    } else if (head + top + row > wrap.scrollTop + wrap.clientHeight) {
      wrap.scrollTop = head + top + row - wrap.clientHeight;
    }
    // A row drawn already takes the focus now; one that is not, once the scroll has drawn it.
    const drawn = table.current?.querySelector<HTMLTableRowElement>(`tbody tr[data-index="${target}"]`);
    focusWanted.current = drawn && !drawn.classList.contains("unloaded") ? null : target;
    drawn?.focus({ preventScroll: true });
    readView();
  };
  const focusRowNow = useRef(focusRow);
  useLayoutEffect(() => {
    focusRowNow.current = focusRow;
  });

  // Picking rows ------------------------------------------------------------------------------------------------------

  const clearPicked = () => {
    setPicked(NO_PICKS);
    setCut(false);
  };

  /** Adds `row` to the rows picked, or takes it out; it is where the next Shift+click's stretch starts. */
  const togglePicked = (row: Row, index: number) => {
    const rowName = rowMenu?.name(row) ?? "";
    setPicked((old) => {
      const next = new Map(old);
      if (!next.delete(row.uid)) {
        next.set(row.uid, rowName);
      }
      return next;
    });
    pickedFrom.current = { index, uid: row.uid };
  };

  /**
   * Picks every row from the one clicked or picked last to the one at `to`, `MOST_STRETCH` at most from the first. The
   * rows between that are not loaded are asked for, as the list asks for its pages.
   */
  const pickStretch = async (to: number) => {
    const shown = loadedNow.current;
    if (shown === null || rowMenu === undefined) {
      return;
    }
    const anchor = pickedFrom.current;
    const from = anchor !== null && rowAt(shown, anchor.index)?.uid === anchor.uid ? anchor.index : to;
    const longer = Math.abs(to - from) + 1 > MOST_STRETCH;
    const low = to >= from ? from : longer ? from - MOST_STRETCH + 1 : to;
    const high = to >= from ? (longer ? from + MOST_STRETCH - 1 : to) : from;
    let rows: (Row | undefined)[] = [];
    for (let index = low; index <= high; index++) {
      rows.push(rowAt(shown, index));
    }
    if (rows.includes(undefined)) {
      const args: Record<string, unknown> = JSON.parse(shown.baseKey);
      const asks: Promise<Page<Row>>[] = [];
      for (let offset = low; offset <= high; offset += MOST_ASKED) {
        const limit = Math.min(MOST_ASKED, high - offset + 1);
        asks.push(call<Page<Row>>(command, { ...args, query: shown.query, limit, offset }));
      }
      try {
        rows = (await Promise.all(asks)).flatMap((page) => page.rows);
      } catch (e) {
        setError(describeError(e));
        return;
      }
      // The list has other rows now: the stretch is of rows no longer on show.
      if (loadedNow.current?.search !== shown.search) {
        return;
      }
    }
    const rowName = rowMenu.name;
    setPicked((old) => {
      const next = new Map(old);
      for (const row of rows) {
        if (row !== undefined && !next.has(row.uid)) {
          next.set(row.uid, rowName(row));
        }
      }
      return next;
    });
    setCut(longer);
  };

  // A click opens the row's profile and leaves the rows picked as they are; with Ctrl (Command) it picks the row or
  // lets go of it, with Shift it picks the stretch to it.
  useLayoutEffect(() => {
    rowClick.current = (event, row, index) => {
      if (rowMenu !== undefined && (event.ctrlKey || event.metaKey)) {
        togglePicked(row, index);
      } else if (rowMenu !== undefined && event.shiftKey) {
        void pickStretch(index);
      } else {
        pickedFrom.current = { index, uid: row.uid };
        body.pick(row);
      }
    };
  });

  // The data read again: the rows picked stay while every one of them is still there, and are let go of otherwise.
  const seenVersion = useRef(version);
  useEffect(() => {
    if (seenVersion.current === version) {
      return;
    }
    seenVersion.current = version;
    const uids = [...pickedNow.current.keys()];
    if (uids.length === 0) {
      return;
    }
    let cancelled = false;
    call<Page<Row>>(command, { query: "", filter: { uids }, limit: 1 }).then(
      (page) => {
        if (!cancelled && page.total < uids.length) {
          setPicked(NO_PICKS);
          setCut(false);
        }
      },
      () => {
        // Without an answer they stay: a mass edit plans only for those the search still selects.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [command, version]);

  /** Opens the menu of `row` at `x`, `y`: for all the rows picked when it is one of several, else for it alone. */
  const openMenu = (row: Row, index: number, x: number, y: number) => {
    if (rowMenu === undefined) {
      return;
    }
    const many = picked.size > 1 && picked.has(row.uid);
    const rows = many
      ? [...picked].map(([uid, rowName]) => ({ uid, name: rowName }))
      : [{ uid: row.uid, name: rowMenu.name(row) }];
    setMenu({ x, y, index, row, rows });
  };

  const closeMenu = (refocus: boolean) => {
    const index = menu?.index;
    setMenu(null);
    if (refocus && index !== undefined) {
      focusRow(index);
    }
  };

  // The right mouse button on a row opens its menu, never the web view's own.
  const onRowMenu = (e: ReactMouseEvent<HTMLTableSectionElement>) => {
    if (rowMenu === undefined) {
      return;
    }
    e.preventDefault();
    if (performance.now() - keyMenuAt.current < KEY_MENU_PAUSE) {
      return;
    }
    const tr = (e.target as HTMLElement).closest<HTMLTableRowElement>("tr[data-index]");
    const index = Number(tr?.dataset.index);
    const row = tr ? rowAt(loaded, index) : undefined;
    if (row !== undefined) {
      openMenu(row, index, e.clientX, e.clientY);
    }
  };

  // The keys of a focused row: Enter opens it; the arrows, Home, End and the page keys move the focus. Where rows are
  // picked, Space picks the row or lets go of it, the Menu key and Shift+F10 open its menu, F2 opens the input of its
  // first cell that can be edited, and Escape lets go of the rows picked while no profile is being edited.
  const onRowKey = (e: KeyboardEvent<HTMLTableSectionElement>) => {
    const tr = (e.target as HTMLElement).closest<HTMLTableRowElement>("tr[data-index]");
    if (!tr) {
      return;
    }
    const index = Number(tr.dataset.index);
    if (rowMenu !== undefined && e.target === tr) {
      const row = rowAt(loaded, index);
      if (e.key === " ") {
        e.preventDefault();
        if (row !== undefined) {
          togglePicked(row, index);
        }
        return;
      }
      if (e.key === "F2" && !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey) {
        e.preventDefault();
        if (row !== undefined) {
          cellEdits.begin(row, index);
        }
        return;
      }
      if (e.key === "ContextMenu" || (e.key === "F10" && e.shiftKey)) {
        e.preventDefault();
        if (row !== undefined) {
          keyMenuAt.current = performance.now();
          const box = tr.getBoundingClientRect();
          openMenu(row, index, box.left + 16, box.bottom);
        }
        return;
      }
      if (e.key === "Escape" && picked.size > 0 && !profileOnTop()?.editing) {
        // The profile beside the list stays: Escape lets go of the rows picked first.
        e.preventDefault();
        e.stopPropagation();
        clearPicked();
        return;
      }
    }
    const screenful = Math.max(1, Math.floor((view.height - heights.head) / heights.row));
    const moves: Record<string, number> = {
      ArrowDown: index + 1,
      ArrowUp: index - 1,
      Home: 0,
      End: total - 1,
      PageDown: index + screenful,
      PageUp: index - screenful,
    };
    if (e.key === "Enter") {
      const row = rowAt(loaded, index);
      if (row !== undefined) {
        body.pick(row);
      }
    } else if (e.key in moves && e.target === tr) {
      e.preventDefault();
      focusRow(moves[e.key]);
    }
  };

  /** The row and the column of the cell an event of the rows is on, when that cell can be edited and is not open. */
  const cellAt = (e: ReactMouseEvent) => {
    const td = (e.target as HTMLElement).closest<HTMLTableCellElement>("td");
    const tr = td?.closest<HTMLTableRowElement>("tr[data-index]");
    const column = td ? shownColumns?.[td.cellIndex] : undefined;
    const index = Number(tr?.dataset.index);
    const row = tr ? rowAt(loaded, index) : undefined;
    if (!td || td.classList.contains("cell-edit") || column === undefined || row === undefined) {
      return null;
    }
    return cellEdits.editable(column) ? { row, index, column } : null;
  };

  // A double click on a cell of a column that shows an editable field opens its input.
  const onCellDoubleClick = (e: ReactMouseEvent) => {
    const cell = cellAt(e);
    if (cell !== null) {
      cellEdits.begin(cell.row, cell.index, cell.column);
    }
  };

  useEffect(() => {
    if (active) {
      searchInput.current?.focus();
    }
  }, [active]);

  // The command palette picked someone, or asked for a search: the profile opens whatever the rows on show are, as
  // the palette searches everyone and the list may be filtered. Whoever asks has let the open profile's edits go.
  useEffect(() => {
    if (!request) {
      return;
    }
    if (request.query !== undefined) {
      setQuery(request.query);
      searchInput.current?.focus();
    }
    if (request.row !== undefined) {
      wanted.current = null;
      setSelected(request.row);
    }
  }, [request]);

  const settled = loaded !== null && loaded.query === query && loaded.argsKey === argsKey;

  // The rows in view, under the head row, as a Mass edit may be for them: those loaded.
  const inViewUids = useMemo(() => {
    const uids: number[] = [];
    const end = Math.min(total, Math.ceil((view.top + Math.max(0, view.height - heights.head)) / heights.row));
    for (let index = Math.floor(view.top / heights.row); index < end; index++) {
      const row = rowAt(loaded, index);
      if (row !== undefined) {
        uids.push(row.uid);
      }
    }
    return uids;
  }, [loaded, total, view, heights]);
  const pickedUids = useMemo(() => [...picked.keys()], [picked]);

  /** The items of the open menu, for the rows it is for. Nothing in it writes to the game at once. */
  const menuItems = (open: OpenMenu<Row>, setup: RowMenuSetup<Row>): RowMenuItem[] => {
    const text = listRowsText;
    const uids = open.rows.map((one) => one.uid);
    const items: RowMenuItem[] = [];
    if (open.rows.length === 1) {
      items.push({ id: "open", label: text.open, run: () => body.pick(open.row) });
    }
    const { comparison, entity } = setup;
    if (comparison !== undefined) {
      const out = open.rows.filter((one) => !comparison.has(one.uid));
      const room = MAX_COMPARED - comparison.players.length;
      items.push(
        out.length === 0
          ? { id: "compare", label: comparisonText.remove, run: () => uids.forEach((uid) => comparison.remove(uid)) }
          : {
              id: "compare",
              label: comparisonText.add,
              waiting: room <= 0,
              title: room < out.length ? comparisonText.full(MAX_COMPARED) : undefined,
              run: () => out.slice(0, room).forEach((one) => comparison.toggle(one)),
            },
      );
    }
    const favourites = uids.every((uid) => isFavourite(kept, entity, uid));
    items.push({
      id: "favourite",
      label: favourites ? text.unfavourite : text.favourite,
      run: () => {
        setFavourites(entity, uids, !favourites).catch(() => {
          // A save with no human manager has no career to keep favourites for.
        });
      },
    });
    const copy = (lines: string[]) => {
      navigator.clipboard?.writeText(lines.join("\n")).catch(() => {
        // The clipboard refused: nothing is copied.
      });
    };
    items.push({ id: "uid", label: text.copyUid, rule: true, run: () => copy(uids.map(String)) });
    items.push({ id: "name", label: text.copyName, run: () => copy(open.rows.map((one) => one.name)) });
    items.push({
      id: "mass",
      label: text.massEdit,
      rule: true,
      dialog: true,
      waiting: !editable,
      title: editable ? undefined : readOnlyNote,
      run: () => setMassAsk({ uids }),
    });
    return items;
  };

  // A hidden list has no profile open: its window-wide Escape handler must not fire.
  const showProfile = active && selected !== null;
  const className = ["workspace", showProfile && "with-profile", !active && "inactive"].filter(Boolean).join(" ");
  const arranged = layout?.arranged ?? false;
  const gridClass = ["grid list-grid", tableClass, arranged && "arranged"].filter(Boolean).join(" ");

  return (
    <div className={className}>
      <section className="players">
        {scope}
        <div className="toolbar">
          <label className="search">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="m13 13 4.5 4.5" />
            </svg>
            <input
              ref={searchInput}
              value={query}
              onChange={(e) => setQuery(e.currentTarget.value)}
              placeholder={placeholder}
              spellCheck={false}
            />
          </label>
          <span className="count">{loaded ? summary(loaded.total) : ""}</span>
          {picked.size > 0 && (
            <span className="count list-picked" role="status">
              {listRowsText.picked(picked.size)}
              {cut && ` · ${listRowsText.cut(MOST_STRETCH)}`}
              <button type="button" className="list-picked-clear" onClick={clearPicked}>
                {listRowsText.clear}
              </button>
            </span>
          )}
          {toolbarActions?.({
            query,
            total: settled ? loaded.total : null,
            shown: loaded?.total ?? 0,
            picked: pickedUids,
            inView: inViewUids,
            massAsk,
          })}
        </div>
        {filterBar}
        {rowMenu !== undefined && <CellEditBar cells={cellEdits} />}
        {error && <div className="banner">{error}</div>}

        <div className="table-wrap" ref={tableWrap} onScroll={readView}>
          {/* The padding stands for the rows above and below the ones drawn, so the scroll bar is the whole list's. */}
          <div
            className="list-rows"
            style={{ paddingTop: first * heights.row, paddingBottom: (total - last) * heights.row }}
          >
            <table ref={table} className={gridClass} style={arranged ? { width: layout?.tableWidth } : undefined}>
              {layout?.arranged && <ColumnWidths layout={layout} />}
              <thead>
                {columns ? (
                  <HeadRow {...columns} />
                ) : (
                  <tr>{header}</tr>
                )}
              </thead>
              <tbody
                onKeyDown={onRowKey}
                onContextMenu={onRowMenu}
                onDoubleClick={onCellDoubleClick}
                // A Shift+click picks a stretch of rows, not the text between; a double click on a cell that can be
                // edited opens its input, and selects no text.
                onMouseDown={(e) => {
                  if (rowMenu !== undefined && (e.shiftKey || (e.detail > 1 && cellAt(e) !== null))) {
                    e.preventDefault();
                  }
                }}
              >
                {body.drawn}
              </tbody>
            </table>
          </div>
          {/* Only before the first rows: a new search keeps the rows on show until its own come. */}
          {loaded === null && error === null && <SkeletonRows rows={SKELETON_ROWS} columns={SKELETON_COLUMNS} />}
          {loaded && loaded.total === 0 && <p className="empty">{empty(query)}</p>}
        </div>
        {footer}
      </section>
      {active && menu !== null && rowMenu !== undefined && (
        <RowMenu
          x={menu.x}
          y={menu.y}
          label={listRowsText.menu}
          items={menuItems(menu, rowMenu)}
          onClose={closeMenu}
        />
      )}

      {showProfile && (
        <Fragment key={selected.uid}>{profile(selected, { version, onClose: closeProfile })}</Fragment>
      )}
    </div>
  );
}
