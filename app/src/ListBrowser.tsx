import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { call } from "./api";
import { describeError } from "./format";
import { isRecord, restored, useSnapshot } from "./restore";
import { SkeletonRows } from "./Skeleton";
import { askToLeave } from "./useProfileEditing";

/** Rows shown at once; the best come first. */
const ROW_LIMIT = 200;

/**
 * How long the list waits after a key in the search box or a change of a filter before it asks, in milliseconds, so
 * that a burst of keys makes one request. Short: a search answers in a few hundredths of a second, off the window's
 * thread, and the wait is most of what typing feels like.
 */
const TYPING_PAUSE = 40;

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
  /** How many of them the list has rows for: the best ones (see `summary`). */
  shown: number;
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

interface ListBrowserProps<Row extends { uid: number }> {
  /**
   * What the list is called in the snapshot of the window that is kept when the language is switched (see
   * `restore.ts`), which gives it back its search text and its selected row: no other list has the same name.
   */
  name: string;
  /**
   * The Rust command that searches, e.g. "search_players". It takes `{ query, limit, ...requestArgs }` and
   * returns a page.
   */
  command: string;
  /**
   * Arguments for the command besides `query` and `limit`, e.g. `{ filter, order }`. They are compared by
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
  /** The line beside the search box. */
  summary: (total: number, shown: number) => string;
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
  /** The header cells. */
  header: ReactNode;
  /**
   * The cells of one row, from the row alone: the rows are drawn again only when the list has other rows or another
   * one is selected, not whenever the list is.
   */
  cells: (row: Row) => ReactNode;
  /** The profile panel of the selected row. */
  profile: (row: Row, panel: { version: number; onClose: () => void }) => ReactNode;
}

/** A searchable table with the profile of the selected row beside it. */
export function ListBrowser<Row extends { uid: number }>(props: ListBrowserProps<Row>) {
  const { command, requestArgs, version, active, placeholder, summary, empty, filterBar, toolbarActions } = props;
  const { name, request, scope, footer, tableClass, header, cells, profile } = props;
  // What the list held before the language was switched, if it was: the search text, and the UID of the row to select
  // as soon as the rows are there again.
  const [start] = useState(() => restored(name, readList));
  const [query, setQuery] = useState(start.query);
  const wanted = useRef(start.selected);
  const [page, setPage] = useState<Page<Row> | null>(null);
  // The search text and arguments the rows on show were asked for: their total is the list's only while those are
  // the ones in the search box and the filters now.
  const [shownFor, setShownFor] = useState<{ query: string; argsKey: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Row | null>(null);
  useSnapshot(name, () => ({ query, selected: selected?.uid ?? null }));
  const searchInput = useRef<HTMLInputElement>(null);
  const tableWrap = useRef<HTMLDivElement>(null);
  const selectedRow = useRef<HTMLTableRowElement>(null);

  // The arguments as JSON, which is how they reach the command: the effect below depends on their value.
  const argsKey = JSON.stringify(requestArgs ?? {});
  // The arguments of the rows on show, so a new sort or filter can start at the top.
  const shownArgs = useRef(argsKey);

  const closeProfile = useCallback(() => {
    // The panel unmounts with the focused control inside it; keep keyboard focus in the table.
    if (document.activeElement?.closest(".profile")) {
      selectedRow.current?.focus();
    }
    setSelected(null);
  }, []);

  // The rows, kept while the list has the same ones and the same one selected: a list of 200 rows is otherwise drawn
  // again whenever its tab is shown or hidden, or a filter box opens. `cells` is the one of the last draw.
  const selectedUid = selected?.uid;
  const latestCells = useRef(cells);
  useLayoutEffect(() => {
    latestCells.current = cells;
  });
  const body = useMemo(() => {
    // Another row replaces the profile, and with it the edits pending in it: the profile asks first.
    const pick = (row: Row) => (row.uid === selectedUid ? setSelected(row) : askToLeave(() => setSelected(row)));
    return page?.rows.map((row) => {
      const isSelected = row.uid === selectedUid;
      return (
        <tr
          key={row.uid}
          ref={isSelected ? selectedRow : undefined}
          className={isSelected ? "selected" : undefined}
          aria-current={isSelected ? "true" : undefined}
          tabIndex={0}
          onClick={() => pick(row)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              pick(row);
            }
          }}
        >
          {latestCells.current(row)}
        </tr>
      );
    });
  }, [page, selectedUid]);

  useEffect(() => {
    let cancelled = false;
    const args: Record<string, unknown> = JSON.parse(argsKey);
    // Typing in the search box or a filter waits a moment (see `TYPING_PAUSE`). A list nobody has touched yet loads
    // at once.
    const untouched = query === "" && argsKey === "{}";
    const timer = setTimeout(
      async () => {
        try {
          const result = await call<Page<Row>>(command, { ...args, query, limit: ROW_LIMIT });
          if (!cancelled) {
            setPage(result);
            setShownFor({ query, argsKey });
            setError(null);
            if (shownArgs.current !== argsKey) {
              // A new sort or filter starts at the top; reading the same list again keeps its place.
              shownArgs.current = argsKey;
              tableWrap.current?.scrollTo({ top: 0 });
            }
            // The first rows decide: the row that was selected before the language was switched is selected again if
            // they have it, and not later, when the user has moved on.
            const uid = wanted.current;
            if (uid !== null) {
              wanted.current = null;
              const row = result.rows.find((candidate) => candidate.uid === uid);
              if (row !== undefined) {
                setSelected(row);
              }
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
  }, [command, query, argsKey, version]);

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

  const settled = page !== null && shownFor !== null && shownFor.query === query && shownFor.argsKey === argsKey;

  // A hidden list has no profile open: its window-wide Escape handler must not fire.
  const showProfile = active && selected !== null;
  const className = ["workspace", showProfile && "with-profile", !active && "inactive"].filter(Boolean).join(" ");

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
          <span className="count">{page ? summary(page.total, page.rows.length) : ""}</span>
          {toolbarActions?.({ query, total: settled ? page.total : null, shown: page?.rows.length ?? 0 })}
        </div>
        {filterBar}
        {error && <div className="banner">{error}</div>}

        <div className="table-wrap" ref={tableWrap}>
          <table className={tableClass ? `grid ${tableClass}` : "grid"}>
            <thead>
              <tr>{header}</tr>
            </thead>
            <tbody>{body}</tbody>
          </table>
          {/* Only before the first rows: a new search keeps the rows on show until its own come. */}
          {page === null && error === null && <SkeletonRows rows={SKELETON_ROWS} columns={SKELETON_COLUMNS} />}
          {page && page.rows.length === 0 && <p className="empty">{empty(query)}</p>}
        </div>
        {footer}
      </section>

      {showProfile && (
        <Fragment key={selected.uid}>{profile(selected, { version, onClose: closeProfile })}</Fragment>
      )}
    </div>
  );
}
