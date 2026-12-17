// The Changes view: everything written to the career the game has loaded, newest first: this connection's changes and
// the earlier ones the app keeps in its history. A change that can be taken back has an Undo, one that cannot (an
// earlier move, say) stays as history. A mass edit is one row, with an Undo of the whole mass edit and a toggle that
// opens its changes. One mass edit can log thousands of changes, so the list, and the changes of a mass edit that is
// open, are shown a page at a time. The history can grow long, so the list has a search and filters, and what they
// leave can be exported to a CSV file; a mass edit with a change they leave is listed, opened on those. A change can
// have a note of the user's, several can be picked and undone together or saved as a template (see `RecipeMenu`), an
// undone one can be written again (Redo), and marks the user puts in the history sit among the changes, each with an
// Undo of what was written since.

import { Fragment, type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { call } from "./api";
import { changeWords, exportRow, lasting } from "./changeText";
import {
  type ChangeFilter,
  isFiltering,
  isNotInGame,
  isSearching,
  NO_CHANGE_FILTER,
  passingChanges,
  readChangeFilter,
  searchTexts,
  SESSION_CHOICES,
} from "./changeFilter";
import {
  addMark,
  changeLog,
  changeMarks,
  clearHistory,
  isStoredFiner,
  noteChange,
  redoChange,
  removeMark,
  saveTemplate,
  undoBatch,
  undoChange,
  undoChanges,
  undoSinceMark,
} from "./editing";
import { CSV_FORMATS, ExportToggle, type ExportJob } from "./ExportDialog";
import { fieldTable } from "./fieldTables";
import { describeError, formatDateTime, formatTime } from "./format";
import { InfoTip } from "./InfoTip";
import {
  appText,
  changesText as text,
  exportText,
  fieldLabel,
  massEditText,
  profileText,
  recipeText,
  valueChange,
} from "./labels";
import { undoFailureLines } from "./massDraft";
import { restored, useSnapshot } from "./restore";
import type { BatchUndo, EditEntity, EditField, ExportReport, LoggedChange, MarkInfo } from "./types";

/**
 * The change log of the career the game has loaded: this connection's changes and the earlier ones from the app's
 * history. `reload` reads it again; when several reads overlap, the answer to the last one asked is the one kept.
 */
export function useChangeLog() {
  const [log, setLog] = useState<LoggedChange[]>([]);
  const [error, setError] = useState<string | null>(null);
  const asked = useRef(0);

  const reload = useCallback(async () => {
    const mine = ++asked.current;
    try {
      const entries = await changeLog();
      if (mine === asked.current) {
        setLog(entries);
        setError(null);
      }
    } catch (e) {
      if (mine === asked.current) {
        setError(describeError(e));
      }
    }
  }, []);

  return { log, error, reload };
}

/**
 * What the search box and the filters of the Changes view hold. They are kept while another view is shown, as a list's
 * search is, and when the log is read again; a switch of the language brings them back too.
 */
export function useChangeFilter() {
  const [filter, setFilter] = useState<ChangeFilter>(() => restored("changeFilter", readChangeFilter));
  useSnapshot("changeFilter", () => filter);
  return [filter, setFilter] as const;
}

/**
 * The editable fields of players, staff and clubs by `entity:key`, to turn stored values into shown ones and to
 * know what kind of value they are (a date, an amount of money); null until read.
 */
export function useFieldIndex(): { fields: ReadonlyMap<string, EditField> | null; error: string | null } {
  const [fields, setFields] = useState<ReadonlyMap<string, EditField> | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([fieldTable("player"), fieldTable("staff"), fieldTable("club"), fieldTable("nationalTeam")]).then(
      (tables) => {
        if (!cancelled) {
          setFields(new Map(tables.flat().map((field) => [`${field.entity}:${field.key}`, field] as const)));
        }
      },
      (e) => {
        if (!cancelled) {
          setError(describeError(e));
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, []);

  return { fields, error };
}

/** Rows shown at once: of the list, and of the changes of a mass edit that is open. */
const PAGE_SIZE = 100;

/** The columns of the table, for a cell that spans them all. */
const COLUMNS = 8;

/** The most a note on a change, and a mark's name, hold. */
const NOTE_LENGTH = 80;
const MARK_LENGTH = 60;
/** The most a template's name holds. */
const TEMPLATE_LENGTH = 50;

/** What the name of a change has a mini profile for (see `MiniProfiles`): a player, a member of staff or a club. */
const MINI_ENTITIES: ReadonlySet<EditEntity> = new Set<EditEntity>(["player", "staff", "club"]);

/**
 * How many rows the mass edits of a page that open by themselves (see `autoOpened`) may put under their rows at the
 * most: a page may hold a hundred mass edits of a hundred changes each.
 */
const AUTO_OPEN_ROWS = 400;

/** How many pages `total` rows take. */
const pageCount = (total: number) => Math.ceil(total / PAGE_SIZE);

/** `page` (from 0), kept within the pages `total` rows take: the list may have become shorter than it was. */
const withinPages = (page: number, total: number) => Math.min(page, Math.max(0, pageCount(total) - 1));

/** The rows of `page` (from 0). */
function pageOf<T>(rows: readonly T[], page: number): T[] {
  return rows.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);
}

/**
 * What the log says about one mass edit. The counts and the fields are those of the whole mass edit, which is what
 * Undo mass edit takes back, whatever the filter leaves of it.
 */
interface Batch {
  id: number;
  /** What it changed: a mass edit is made in one list. */
  entity: EditEntity;
  /** Its changes, newest first, as the log has them. */
  changes: LoggedChange[];
  /** The changes the search and the filters leave, in the same order: those shown when it is opened. */
  matching: LoggedChange[];
  /** How many of them are not undone. */
  remaining: number;
  /** How many of those not undone Undo can take back (an earlier move, say, it cannot). */
  undoable: number;
  /** How many of those not undone are earlier ones the game did not hold when the data was last read. */
  notInGame: number;
  /** The names of the fields it changed, each once, in the order they were written. */
  fields: string[];
}

/** A row of the list: a change that was made on its own, a whole mass edit, or a mark the user put in the history. */
type Entry =
  | { kind: "change"; change: LoggedChange }
  | { kind: "batch"; batch: Batch }
  | { kind: "mark"; mark: MarkInfo };

/** When the change or the mass edit of `entry` was written: a mass edit is as old as its newest change. */
const writtenAt = (entry: Entry): number =>
  entry.kind === "change" ? entry.change.at : entry.kind === "batch" ? entry.batch.changes[0].at : entry.mark.at;

/**
 * `entries` (newest first) with `marks` (newest first) among them, each where it was put: after the changes written
 * since, before those written earlier.
 */
function withMarks(entries: readonly Entry[], marks: readonly MarkInfo[]): Entry[] {
  const rows: Entry[] = [];
  let next = 0;
  for (const entry of entries) {
    while (next < marks.length && marks[next].at > writtenAt(entry)) {
      rows.push({ kind: "mark", mark: marks[next++] });
    }
    rows.push(entry);
  }
  for (; next < marks.length; next++) {
    rows.push({ kind: "mark", mark: marks[next] });
  }
  return rows;
}

/** Whether `change` can be picked to be undone with others: one made on its own, not undone, that Undo takes back. */
const isPickable = (change: LoggedChange): boolean =>
  change.batch === null && change.undoneAt === null && change.undoable;

/** No change picked. */
const NO_PICKS: ReadonlySet<number> = new Set();

/**
 * The mass edits among `entries`, the rows of the page on show, that are open until the user opens or closes them:
 * while a search or a filter is on, every one whose changes it leaves, as long as the rows of those open stay within
 * `AUTO_OPEN_ROWS`. A name finds a few changes in a mass edit, which then are right under its row; a filter that leaves
 * most of the changes of many big mass edits would put thousands of rows on the page, so those stay closed, one click
 * from open.
 */
function autoOpened(entries: readonly Entry[], filtering: boolean): ReadonlySet<number> {
  const open = new Set<number>();
  if (!filtering) {
    return open;
  }
  let room = AUTO_OPEN_ROWS;
  for (const entry of entries) {
    if (entry.kind === "batch") {
      const rows = Math.min(entry.batch.matching.length, PAGE_SIZE);
      if (rows <= room) {
        open.add(entry.batch.id);
        room -= rows;
      }
    }
  }
  return open;
}

/**
 * The rows of the list for `log` (newest change first, as the log is): the changes made on their own, and each mass
 * edit once, where its newest change is. `passes` says for each change of the log whether the search and the filters
 * leave it, or is null when they leave out none: a change that does not pass is not listed, and a mass edit none of
 * whose changes pass is not listed, while one with a change that passes is listed where its newest such change is.
 */
function entriesOf(log: readonly LoggedChange[], passes: readonly boolean[] | null): Entry[] {
  const entries: Entry[] = [];
  const batches = new Map<number, Batch>();
  log.forEach((change, at) => {
    const passed = passes === null || passes[at];
    if (change.batch === null) {
      if (passed) {
        entries.push({ kind: "change", change });
      }
      return;
    }
    let batch = batches.get(change.batch);
    if (batch === undefined) {
      batch = {
        id: change.batch,
        entity: change.entity,
        changes: [],
        matching: [],
        remaining: 0,
        undoable: 0,
        notInGame: 0,
        fields: [],
      };
      batches.set(change.batch, batch);
    }
    batch.changes.push(change);
    if (passed) {
      batch.matching.push(change);
      if (batch.matching.length === 1) {
        entries.push({ kind: "batch", batch });
      }
    }
    if (change.undoneAt === null) {
      batch.remaining++;
      if (change.undoable) {
        batch.undoable++;
      }
      if (change.earlier && change.inGame === false) {
        batch.notInGame++;
      }
    }
  });
  for (const batch of batches.values()) {
    batch.fields = fieldNames(batch);
  }
  return entries;
}

/** The names of the fields `batch` changed, each once, the oldest change first: the order the mass edit had them in. */
function fieldNames(batch: Batch): string[] {
  const names = new Set<string>();
  for (let at = batch.changes.length - 1; at >= 0; at--) {
    names.add(fieldLabel(batch.entity, batch.changes[at].field));
  }
  return [...names];
}

/** What undoing a whole mass edit came to: how many changes were taken back and what could not be, or why it failed. */
type BatchOutcome = { error: string } | { undone: number; problems: string[] };

interface ChangesViewProps {
  log: LoggedChange[];
  /** Why the log could not be read. */
  error: string | null;
  /** Reads the log again. */
  reload: () => void;
  /** Called after a change was undone: the game's data and the log are not what they were. */
  onUndone: () => void;
  /** What the search box and the filters hold, and what to call when they change (see `useChangeFilter`). */
  filter: ChangeFilter;
  onFilter: (filter: ChangeFilter) => void;
}

/**
 * How the user left the changes of a mass edit: opened or closed, and the page of them that is on show, from 0. A mass
 * edit that was neither opened nor closed is closed, unless a search or a filter is on: then it is open if it fits (see
 * `autoOpened`).
 */
interface BatchView {
  open: boolean;
  page: number;
}

/** The table of the career's changes, earlier ones included. It reads the log again whenever it is shown. */
export function ChangesView({ log, error, reload, onUndone, filter, onFilter }: ChangesViewProps) {
  const { fields, error: fieldsError } = useFieldIndex();
  const [undoing, setUndoing] = useState(false);
  // Whether the question before clearing the history is up, and whether the clearing is under way.
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);
  // Why clearing the history failed.
  const [clearError, setClearError] = useState<string | null>(null);
  const keepButton = useRef<HTMLButtonElement>(null);
  const searchBox = useRef<HTMLInputElement>(null);
  // Why an undo failed, by change id.
  const [failures, setFailures] = useState<Record<number, string>>({});
  // What undoing a whole mass edit did, by batch: it is shown on the row of the mass edit.
  const [outcomes, setOutcomes] = useState<Record<number, BatchOutcome>>({});
  // The page of the list that is on show, from 0.
  const [page, setPage] = useState(0);
  // How the mass edits were opened or closed, by batch.
  const [views, setViews] = useState<Partial<Record<number, BatchView>>>({});
  const tableWrap = useRef<HTMLDivElement>(null);
  // The changes picked to be undone together, for the log they were picked in: reading the log again drops them.
  const [picks, setPicks] = useState<{ log: LoggedChange[]; ids: ReadonlySet<number> }>({ log, ids: NO_PICKS });
  const picked = picks.log === log ? picks.ids : NO_PICKS;
  const pickedIds = useMemo(() => [...picked], [picked]);
  const setPicked = (ids: ReadonlySet<number>) => setPicks({ log, ids });
  // What undoing the picked changes did, shown in the toolbar until changes are picked again.
  const [pickedOutcome, setPickedOutcome] = useState<BatchOutcome | null>(null);
  // The marks in the history, newest first, read with the log; why they could not be read or changed.
  const [marks, setMarks] = useState<MarkInfo[]>([]);
  const [markError, setMarkError] = useState<string | null>(null);
  // What undoing since a mark did, by mark: it is shown on the mark's row.
  const [markOutcomes, setMarkOutcomes] = useState<Record<number, BatchOutcome>>({});
  // The form for a new mark: whether it is open, and the name typed in it.
  const [marking, setMarking] = useState(false);
  const [markName, setMarkName] = useState("");
  const markButton = useRef<HTMLButtonElement>(null);

  const filtering = isFiltering(filter);
  const searching = isSearching(filter);
  // What a search looks through is worked out once for a log, not for each key typed.
  const texts = useMemo(() => (searching ? searchTexts(log) : null), [log, searching]);
  // Which changes of the log the search and the filters leave; null when they leave all.
  const passes = useMemo(() => passingChanges(log, texts, filter), [log, texts, filter]);
  const matching = useMemo(() => (passes === null ? log : log.filter((_, at) => passes[at])), [log, passes]);
  const entries = useMemo(() => entriesOf(log, passes), [log, passes]);
  // The rows of the list: the marks sit among the changes, but not while a search or a filter is on.
  const rows = useMemo(() => (filtering ? entries : withMarks(entries, marks)), [entries, marks, filtering]);
  const shownPage = withinPages(page, rows.length);
  const shownRows = pageOf(rows, shownPage);
  const autoOpen = useMemo(() => autoOpened(pageOf(rows, shownPage), filtering), [rows, shownPage, filtering]);
  // The changes on show that can be picked, for the check box in the head.
  const pickableOnShow = shownRows.flatMap((entry) =>
    entry.kind === "change" && isPickable(entry.change) ? [entry.change.id] : [],
  );
  const allPicked = pickableOnShow.length > 0 && pickableOnShow.every((id) => picked.has(id));
  const somePicked = pickableOnShow.some((id) => picked.has(id));
  const undone = useMemo(() => matching.filter((change) => change.undoneAt !== null).length, [matching]);
  // The earlier changes of the whole log, whatever the filter leaves, for the note on what the history holds: how
  // many, and how many of those the game did not hold when the data was last read and that are still to be undone.
  const { earlierCount, missingCount } = useMemo(() => {
    const earlier = log.filter((change) => change.earlier);
    return { earlierCount: earlier.length, missingCount: earlier.filter(isNotInGame).length };
  }, [log]);

  useEffect(() => {
    reload();
  }, [reload]);

  // The marks are read whenever the log is, which is when the view opens and after every change.
  useEffect(() => {
    let cancelled = false;
    changeMarks().then(
      (read) => {
        if (!cancelled) {
          setMarks(read);
          setMarkError(null);
        }
      },
      (e) => {
        if (!cancelled) {
          setMarkError(describeError(e));
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [log]);

  /** Forgets why the last try at `id` failed. */
  const forgetFailure = (id: number) =>
    setFailures((old) => {
      const rest = { ...old };
      delete rest[id];
      return rest;
    });

  /** What an undo of several changes came to, worded as a mass edit's; the log is read again after it. */
  const undoneMany = (done: BatchUndo): BatchOutcome => {
    const outcome = { undone: done.undone, problems: undoFailureLines(done.failed, log) };
    if (done.undone > 0) {
      onUndone();
    } else {
      reload();
    }
    return outcome;
  };

  const undoPicked = async () => {
    const ids = [...picked];
    setUndoing(true);
    setPickedOutcome(null);
    try {
      const done = await undoChanges(ids);
      setPicked(NO_PICKS);
      setPickedOutcome(undoneMany(done));
    } catch (e) {
      setPickedOutcome({ error: describeError(e) });
      reload();
    } finally {
      setUndoing(false);
    }
  };

  /** Picks `id`, or takes it out of the picked changes. */
  const togglePick = (id: number, on: boolean) => {
    const next = new Set(picked);
    if (on) {
      next.add(id);
    } else {
      next.delete(id);
    }
    setPicked(next);
    setPickedOutcome(null);
  };

  /** The check box in the head: picks every change on show that can be, or, when all are picked, none of them. */
  const pickAllOnShow = () => {
    const next = new Set(picked);
    for (const id of pickableOnShow) {
      if (allPicked) {
        next.delete(id);
      } else {
        next.add(id);
      }
    }
    setPicked(next);
    setPickedOutcome(null);
  };

  const redo = async (change: LoggedChange) => {
    setUndoing(true);
    forgetFailure(change.id);
    try {
      await redoChange(change.id);
      onUndone();
    } catch (e) {
      setFailures((old) => ({ ...old, [change.id]: describeError(e) }));
      reload();
    } finally {
      setUndoing(false);
    }
  };

  /** Keeps `note` as the user's note about `change`; an empty one takes the note away. */
  const saveNote = async (change: LoggedChange, note: string) => {
    if (note === (change.note ?? "")) {
      return;
    }
    forgetFailure(change.id);
    try {
      await noteChange(change.id, note);
      reload();
    } catch (e) {
      setFailures((old) => ({ ...old, [change.id]: describeError(e) }));
    }
  };

  const putMark = async () => {
    const name = markName.trim();
    if (name === "") {
      return;
    }
    try {
      setMarks(await addMark(name));
      setMarkError(null);
      setMarking(false);
      setMarkName("");
      markButton.current?.focus();
    } catch (e) {
      setMarkError(describeError(e));
    }
  };

  const closeMarkForm = () => {
    setMarking(false);
    setMarkName("");
  };

  const dropMark = async (mark: MarkInfo) => {
    try {
      setMarks(await removeMark(mark.id));
      setMarkError(null);
    } catch (e) {
      setMarkError(describeError(e));
    }
  };

  const undoSince = async (mark: MarkInfo) => {
    setUndoing(true);
    setMarkOutcomes((old) => {
      const rest = { ...old };
      delete rest[mark.id];
      return rest;
    });
    try {
      const done = await undoSinceMark(mark.id);
      setMarkOutcomes((old) => ({ ...old, [mark.id]: undoneMany(done) }));
    } catch (e) {
      setMarkOutcomes((old) => ({ ...old, [mark.id]: { error: describeError(e) } }));
      reload();
    } finally {
      setUndoing(false);
    }
  };

  const undo = async (change: LoggedChange) => {
    setUndoing(true);
    forgetFailure(change.id);
    try {
      await undoChange(change.id);
      onUndone();
    } catch (e) {
      setFailures((old) => ({ ...old, [change.id]: describeError(e) }));
      // The log may be out of date, e.g. when the change was undone already.
      reload();
    } finally {
      setUndoing(false);
    }
  };

  const undoWholeBatch = async (batch: number) => {
    setUndoing(true);
    setOutcomes((old) => {
      const rest = { ...old };
      delete rest[batch];
      return rest;
    });
    try {
      const done = await undoBatch(batch);
      const problems = undoFailureLines(done.failed, log);
      setOutcomes((old) => ({ ...old, [batch]: { undone: done.undone, problems } }));
      if (done.undone > 0) {
        onUndone();
      } else {
        // The log may be out of date, e.g. when the changes were undone one by one already.
        reload();
      }
    } catch (e) {
      setOutcomes((old) => ({ ...old, [batch]: { error: describeError(e) } }));
      reload();
    } finally {
      setUndoing(false);
    }
  };

  // Keep has the focus when the question appears, so that the safe answer is the one at hand.
  useEffect(() => {
    if (confirming) {
      keepButton.current?.focus();
    }
  }, [confirming]);

  const clearAll = async () => {
    setClearing(true);
    setClearError(null);
    try {
      await clearHistory();
      setFailures({});
      setOutcomes({});
      setMarkOutcomes({});
      setPickedOutcome(null);
      setViews({});
      setPage(0);
      reload();
    } catch (e) {
      setClearError(describeError(e));
    } finally {
      setConfirming(false);
      setClearing(false);
    }
  };

  const showPage = (next: number) => {
    setPage(next);
    // A page starts at its top.
    tableWrap.current?.scrollTo({ top: 0 });
  };

  /** A change of the search or the filters: the list starts again at its first page, its mass edits as the filter has them. */
  const changeFilter = (next: ChangeFilter) => {
    onFilter(next);
    setPage(0);
    setViews({});
    tableWrap.current?.scrollTo({ top: 0 });
  };

  /** Whether the changes of the mass edit are shown under its row. */
  const isOpen = (batch: number) => views[batch]?.open ?? autoOpen.has(batch);

  /** Opens the mass edit at the first page of its changes, or closes it. */
  const toggle = (batch: number) =>
    setViews((old) => ({ ...old, [batch]: { open: !(old[batch]?.open ?? autoOpen.has(batch)), page: 0 } }));

  const showBatchPage = (batch: number, next: number) =>
    setViews((old) => ({ ...old, [batch]: { open: old[batch]?.open ?? autoOpen.has(batch), page: next } }));

  // Stored values are turned into shown ones with the field tables, so the rows wait for them.
  const ready = fields !== null || fieldsError !== null;
  const problem = clearError ?? error ?? fieldsError ?? markError;

  /** What the Export button writes: the changes the search and the filters leave, as the list was when it was pressed. */
  const exportJob = (): ExportJob => {
    const rows = matching.map((change) => exportRow(change, fields?.get(`${change.entity}:${change.field}`)));
    return {
      title: exportText.changes.title,
      scope: exportText.changes.scope(rows.length, filtering),
      total: rows.length,
      formats: CSV_FORMATS,
      hint: (format) => (format === "json" ? "" : exportText.formatHints[format]),
      contents: exportText.changes.contents,
      write: (format) => call<ExportReport>("export_changes", { rows, format }),
      done: (report) => exportText.changes.done(report.count, report.file),
    };
  };

  const changeRow = (change: LoggedChange, inBatch: boolean) => (
    <ChangeRow
      key={change.id}
      change={change}
      field={fields?.get(`${change.entity}:${change.field}`)}
      failure={failures[change.id]}
      undoing={undoing}
      onUndo={undo}
      onRedo={redo}
      onNote={saveNote}
      picked={picked.has(change.id)}
      onPick={togglePick}
      inBatch={inBatch}
    />
  );

  return (
    <div className="workspace">
      <section className="players changes">
        <div className="toolbar">
          <h2 className="view-title">{text.title}</h2>
          {/* How the log works, for whoever asks: not lines that are always there. */}
          <InfoTip label={appText.moreInfo} note={`${text.hint} ${text.continueHint}`} />
          {/* The count follows the search and the filters; read out when it changes. */}
          <span className="count" role="status">
            {filtering && log.length > 0
              ? text.filteredCount(matching.length, log.length, undone)
              : text.count(log.length, undone)}
          </span>
          {picked.size > 0 ? (
            <>
              <span className="count">{text.picked(picked.size)}</span>
              <button type="button" className="primary" disabled={undoing} onClick={() => void undoPicked()}>
                {text.undoPicked}
              </button>
              {/* The picked changes stay picked: Clear stands between the button and what saving came to. */}
              <TemplateSave ids={pickedIds} disabled={undoing}>
                <button type="button" disabled={undoing} onClick={() => setPicked(NO_PICKS)}>
                  {text.clearPicked}
                </button>
              </TemplateSave>
            </>
          ) : (
            pickedOutcome !== null && <BatchOutcomeNote outcome={pickedOutcome} />
          )}
          {confirming ? (
            <>
              <span className="clear-question">{text.confirmClear}</span>
              <button
                type="button"
                ref={keepButton}
                disabled={clearing}
                onClick={() => setConfirming(false)}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setConfirming(false);
                  }
                }}
              >
                {text.keepHistory}
              </button>
              <button
                type="button"
                className="danger"
                disabled={clearing}
                onClick={() => void clearAll()}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    setConfirming(false);
                  }
                }}
              >
                {text.clearConfirm}
              </button>
            </>
          ) : (
            <>
              {marking ? (
                <form
                  className="saved-form mark-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    void putMark();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") {
                      e.stopPropagation();
                      closeMarkForm();
                      markButton.current?.focus();
                    }
                  }}
                >
                  <input
                    autoFocus
                    value={markName}
                    maxLength={MARK_LENGTH}
                    placeholder={text.markPlaceholder}
                    aria-label={text.markPlaceholder}
                    spellCheck={false}
                    onChange={(e) => setMarkName(e.currentTarget.value)}
                  />
                  <button type="submit" disabled={markName.trim() === ""}>
                    {text.addMark}
                  </button>
                </form>
              ) : (
                <button type="button" ref={markButton} className="mark-button" onClick={() => setMarking(true)}>
                  {text.mark}
                </button>
              )}
              <ExportToggle
                title={exportText.changes.buttonTitle}
                disabled={!ready || log.length === 0}
                job={exportJob}
              />
              <button
                type="button"
                className="clear-history"
                data-tip={text.clearHistoryTitle}
                disabled={log.length === 0 || undoing || clearing}
                onClick={() => setConfirming(true)}
              >
                {text.clearHistory}
              </button>
            </>
          )}
        </div>
        {earlierCount > 0 && <p className="view-note">{text.earlierNote(earlierCount, missingCount)}</p>}

        <div className="toolbar changes-filters">
          <label className="search">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="m13 13 4.5 4.5" />
            </svg>
            <input
              ref={searchBox}
              value={filter.query}
              onChange={(e) => changeFilter({ ...filter, query: e.currentTarget.value })}
              placeholder={text.searchPlaceholder}
              aria-label={text.searchPlaceholder}
              spellCheck={false}
            />
          </label>
          <div className="change-session" role="group" aria-label={text.sessionGroup}>
            {SESSION_CHOICES.map((choice) => (
              <button
                key={choice}
                type="button"
                aria-pressed={filter.session === choice}
                onClick={() => changeFilter({ ...filter, session: choice })}
              >
                {text.sessions[choice]}
              </button>
            ))}
          </div>
          <label className="filter-field" data-tip={text.notUndoneTitle}>
            <input
              type="checkbox"
              checked={filter.notUndone}
              onChange={(e) => changeFilter({ ...filter, notUndone: e.currentTarget.checked })}
            />
            <span>{text.notUndone}</span>
          </label>
          <label className="filter-field" data-tip={text.notInGameFilterTitle}>
            <input
              type="checkbox"
              checked={filter.notInGame}
              onChange={(e) => changeFilter({ ...filter, notInGame: e.currentTarget.checked })}
            />
            <span>{text.notInGame}</span>
          </label>
          {filtering && (
            <button
              type="button"
              className="filter-clear"
              onClick={() => {
                changeFilter(NO_CHANGE_FILTER);
                // This button goes away with the filter: keep keyboard focus on the search box.
                searchBox.current?.focus();
              }}
            >
              {text.clearFilter}
            </button>
          )}
        </div>
        {problem && (
          <div className="banner" role="alert">
            {problem}
          </div>
        )}

        <div className="table-wrap" ref={tableWrap}>
          <table className="grid changes-grid">
            <thead>
              <tr>
                <th className="col-pick">
                  <input
                    type="checkbox"
                    ref={(box) => {
                      if (box) {
                        box.indeterminate = somePicked && !allPicked;
                      }
                    }}
                    checked={allPicked}
                    disabled={pickableOnShow.length === 0 || undoing}
                    aria-label={text.pickAll}
                    onChange={pickAllOnShow}
                  />
                </th>
                <th className="col-time">{text.columns.time}</th>
                <th className="col-person">{text.columns.name}</th>
                <th className="col-field">{text.columns.field}</th>
                <th className="col-before">{text.columns.before}</th>
                <th className="col-after">{text.columns.after}</th>
                <th className="col-lasts">{text.columns.lasts}</th>
                <th className="col-status">{text.columns.status}</th>
              </tr>
            </thead>
            <tbody>
              {ready &&
                shownRows.map((entry) => {
                  if (entry.kind === "change") {
                    return changeRow(entry.change, false);
                  }
                  if (entry.kind === "mark") {
                    return (
                      <MarkRow
                        key={`mark-${entry.mark.id}`}
                        mark={entry.mark}
                        undoing={undoing}
                        outcome={markOutcomes[entry.mark.id]}
                        onUndo={(mark) => void undoSince(mark)}
                        onRemove={(mark) => void dropMark(mark)}
                      />
                    );
                  }
                  const { batch } = entry;
                  const opened = isOpen(batch.id);
                  const batchPage = withinPages(views[batch.id]?.page ?? 0, batch.matching.length);
                  return (
                    <Fragment key={`batch-${batch.id}`}>
                      <BatchRow
                        batch={batch}
                        open={opened}
                        filtering={filtering}
                        undoing={undoing}
                        template={opened && holdsValues(batch, fields)}
                        outcome={outcomes[batch.id]}
                        onToggle={toggle}
                        onUndo={undoWholeBatch}
                      />
                      {opened && (
                        <>
                          {pageCount(batch.matching.length) > 1 && (
                            <tr className="batch-pager">
                              <td colSpan={COLUMNS}>
                                <Pager
                                  label={text.batchPages}
                                  page={batchPage}
                                  total={batch.matching.length}
                                  onPage={(next) => showBatchPage(batch.id, next)}
                                />
                              </td>
                            </tr>
                          )}
                          {pageOf(batch.matching, batchPage).map((change) => changeRow(change, true))}
                        </>
                      )}
                    </Fragment>
                  );
                })}
            </tbody>
          </table>
          {ready && log.length === 0 && <p className="empty">{text.empty}</p>}
          {ready && log.length > 0 && entries.length === 0 && <p className="empty">{text.noMatches}</p>}
        </div>
        {ready && pageCount(rows.length) > 1 && (
          <div className="pager-bar">
            <Pager label={text.pages} page={shownPage} total={rows.length} onPage={showPage} />
          </div>
        )}
      </section>
    </div>
  );
}

interface PagerProps {
  /** What the buttons page through, for assistive technology. */
  label: string;
  /** The page that is on show, from 0, and how many rows there are in all. */
  page: number;
  total: number;
  onPage: (page: number) => void;
}

/** Previous and Next with the rows on show between them ("101–200 of 450"); nothing while the rows fit one page. */
function Pager({ label, page, total, onPage }: PagerProps) {
  const box = useRef<HTMLDivElement>(null);
  const pages = pageCount(total);

  // A disabled button cannot keep focus: when the button that was pressed has reached the first or the last page, focus
  // goes to the other one.
  useEffect(() => {
    const active = document.activeElement;
    if (box.current?.contains(active) && active instanceof HTMLElement && active.matches(":disabled")) {
      box.current.querySelector<HTMLElement>("button:not(:disabled)")?.focus();
    }
  }, [page]);

  if (pages <= 1) {
    return null;
  }
  const first = page * PAGE_SIZE + 1;
  const last = Math.min(total, first + PAGE_SIZE - 1);

  return (
    <div ref={box} className="pager" role="group" aria-label={label}>
      <button type="button" disabled={page === 0} onClick={() => onPage(page - 1)}>
        {text.previous}
      </button>
      {/* A live region, so that the new range is read out when a page changes. */}
      <span className="pager-range" role="status">
        {text.range(first, last, total)}
      </span>
      <button type="button" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>
        {text.next}
      </button>
    </div>
  );
}

/**
 * Whether the changes of `batch` can make a template: values of fields of players, of staff or of clubs, none of them
 * another of the game's objects. A transfer or a rename is none; the app has the last word (see `save_template`).
 */
function holdsValues(batch: Batch, fields: ReadonlyMap<string, EditField> | null): boolean {
  if (fields === null || !["player", "staff", "club"].includes(batch.entity)) {
    return false;
  }
  return batch.changes.every((change) => {
    const field = fields.get(`${change.entity}:${change.field}`);
    return change.entity === batch.entity && field !== undefined && field.kind !== "pointer";
  });
}

interface TemplateSaveProps {
  /** The changes whose values the template gets. */
  ids: readonly number[];
  disabled: boolean;
  /** What stands between the button and what saving came to. */
  children?: ReactNode;
}

/**
 * Save as template: the button, the box for the template's name once it is pressed, and what saving came to, said
 * until the changes it is made of are others. For the picked changes and for a mass edit that is open; the templates
 * are used in the profiles (see `RecipeMenu`).
 */
function TemplateSave({ ids, disabled, children }: TemplateSaveProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  // What the last save came to, and the changes it was about.
  const [outcome, setOutcome] = useState<{ of: string; saved?: string; error?: string } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const of = ids.join(" ");
  const said = outcome !== null && outcome.of === of ? outcome : null;

  const close = () => {
    setOpen(false);
    setName("");
    requestAnimationFrame(() => button.current?.focus());
  };

  const save = async () => {
    const wanted = name.trim();
    if (wanted === "") {
      return;
    }
    try {
      await saveTemplate(wanted, [...ids]);
      setOutcome({ of, saved: wanted });
      close();
    } catch (e) {
      setOutcome({ of, error: describeError(e) });
    }
  };

  return (
    <>
      {open ? (
        <form
          className="saved-form template-form"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              close();
            }
          }}
        >
          <input
            autoFocus
            value={name}
            maxLength={TEMPLATE_LENGTH}
            placeholder={text.templatePlaceholder}
            aria-label={text.templatePlaceholder}
            spellCheck={false}
            onChange={(e) => setName(e.currentTarget.value)}
          />
          <button type="submit" disabled={name.trim() === ""}>
            {text.saveTemplateButton}
          </button>
        </form>
      ) : (
        <button
          type="button"
          ref={button}
          className="template-button"
          disabled={disabled}
          data-tip={text.saveTemplateTitle(recipeText.button)}
          onClick={() => {
            setOpen(true);
            setOutcome(null);
          }}
        >
          {text.saveTemplate}
        </button>
      )}
      {children}
      {said !== null &&
        (said.error !== undefined ? (
          <span className="row-error" role="alert">
            {said.error}
          </span>
        ) : (
          <span className="template-saved" role="status">
            {text.templateSaved(said.saved ?? "")}
          </span>
        ))}
    </>
  );
}

interface BatchRowProps {
  batch: Batch;
  /** Whether its changes are shown under it. */
  open: boolean;
  /** Whether Save as template is offered: it is open, and its changes are values a template can hold. */
  template: boolean;
  /** Whether a search or a filter is on: the row then says how many of its changes they leave. */
  filtering: boolean;
  /** Whether any undo is under way: one at a time. */
  undoing: boolean;
  /** What undoing the whole mass edit did. */
  outcome: BatchOutcome | undefined;
  onToggle: (batch: number) => void;
  onUndo: (batch: number) => void;
}

/** A mass edit as one row: what it changed, how much of it is still in place, its Undo and the toggle for its changes. */
function BatchRow({ batch, open, template, filtering, undoing, outcome, onToggle, onUndo }: BatchRowProps) {
  const ids = useMemo(() => batch.changes.map((change) => change.id), [batch.changes]);
  // The newest change gives the time: the mass edit is as old as its last write.
  const newest = batch.changes[0];
  // A mass edit made before this connection is dated as an old one is: it may be days old.
  const earlier = batch.changes.every((change) => change.earlier);

  return (
    <tr className={batch.remaining === 0 ? "batch-row undone" : "batch-row"}>
      {/* A mass edit is undone as a whole, with its own button: it is not picked. */}
      <td className="col-pick" />
      <td className="date" title={formatDateTime(newest.at)}>
        {earlier ? formatDateTime(newest.at) : formatTime(newest.at)}
      </td>
      <td className="col-person col-batch" colSpan={2}>
        <div className="name">
          {batch.fields.join(", ")}
          <span className="tag kind">{text.kinds[batch.entity]}</span>
          <span className="tag batch">{text.batch}</span>
          {earlier && (
            <span className="tag earlier" data-tip={text.earlierTitle}>
              {text.earlierTag}
            </span>
          )}
        </div>
        <div className="sub">{text.batchCount(batch.changes.length, batch.remaining)}</div>
        {filtering && (
          <div className="sub batch-matching">{text.batchMatching(batch.matching.length, batch.changes.length)}</div>
        )}
        {batch.notInGame > 0 && <div className="sub in-game missing">{text.batchNotInGame(batch.notInGame)}</div>}
        {template && (
          <div className="batch-template">
            <TemplateSave ids={ids} disabled={undoing} />
          </div>
        )}
      </td>
      {/* Its values are those of its changes, shown when it is opened. */}
      <td />
      <td />
      <td />
      <td className="col-status">
        <div className="row-actions">
          {batch.undoable > 0 && (
            <button
              type="button"
              className="batch-undo"
              disabled={undoing}
              data-tip={text.undoBatchTitle(batch.undoable)}
              onClick={() => onUndo(batch.id)}
            >
              {text.undoBatch}
            </button>
          )}
          <button type="button" className="batch-toggle" aria-expanded={open} onClick={() => onToggle(batch.id)}>
            {open ? text.hideChanges : text.showChanges}
          </button>
        </div>
        {outcome !== undefined && <BatchOutcomeNote outcome={outcome} />}
      </td>
    </tr>
  );
}

interface ChangeRowProps {
  change: LoggedChange;
  /**
   * The field's entry in the field table, for the conversion of its values and to tell a date or an amount of
   * money from a plain number; none when the table lacks it.
   */
  field: EditField | undefined;
  /** Why the last try to undo it failed. */
  failure: string | undefined;
  /** Whether any undo is under way: one at a time. */
  undoing: boolean;
  onUndo: (change: LoggedChange) => void;
  /** Writes the value of the change again, once it is undone. */
  onRedo: (change: LoggedChange) => void;
  /** Keeps the user's note about the change (empty: none). */
  onNote?: (change: LoggedChange, note: string) => Promise<void>;
  /** Whether it is picked to be undone with others, and what picks it or takes it out. */
  picked?: boolean;
  onPick?: (id: number, on: boolean) => void;
  /** Whether it is shown under the row of the mass edit it is part of. */
  inBatch: boolean;
  /**
   * Whether it is listed in the History tab of the profile it is about (see `ProfileHistory`): the row has no check box
   * and no name, which the profile says, and so no note.
   */
  inProfile?: boolean;
}

/** A change as the Changes view lists it, and a profile's History tab too (see `ProfileHistory`). */
export function ChangeRow(props: ChangeRowProps) {
  const { change, field, failure, undoing, onUndo, onRedo, onNote, picked = false, onPick, inBatch, inProfile } = props;
  const label = fieldLabel(change.entity, change.field);
  // An attribute or a percentage is stored on a finer scale than it is shown: its hover text has the values as stored.
  const storedNote = isStoredFiner(field) ? text.stored(valueChange(change.old, change.new)) : undefined;
  const className = [change.undoneAt !== null && "undone", inBatch && "in-batch"].filter(Boolean).join(" ");
  // What the row says of the change: its values as shown, and the notes under them (see `changeWords`).
  const words = changeWords(change, field);
  const lasts = lasting(change);

  return (
    <tr className={className || undefined}>
      {!inProfile && (
        <td className="col-pick">
          {!inBatch && isPickable(change) && onPick && (
            <input
              type="checkbox"
              checked={picked}
              disabled={undoing}
              aria-label={text.pickChange}
              onChange={(e) => onPick(change.id, e.currentTarget.checked)}
            />
          )}
        </td>
      )}
      <td className="date" title={formatDateTime(change.at)}>
        {change.earlier ? formatDateTime(change.at) : formatTime(change.at)}
      </td>
      {!inProfile && (
        <td className="col-person">
          <div className="name">
            {MINI_ENTITIES.has(change.entity) ? (
              <span data-mini={`${change.entity}:${change.uid}`}>{change.name}</span>
            ) : (
              change.name
            )}
            <span className="tag kind">{text.kinds[change.entity]}</span>
            {change.earlier && (
              <span className="tag earlier" data-tip={text.earlierTitle}>
                {text.earlierTag}
              </span>
            )}
          </div>
          {onNote && (
            <ChangeNote change={change} onSave={onNote}>
              {change.entity === "staff" ? profileText.id : profileText.uid} {change.uid}
            </ChangeNote>
          )}
        </td>
      )}
      <td className="col-field">
        {label}
        {/* The name's cell, which says it, is not there in a profile: the field's says it instead. */}
        {inProfile && change.earlier && (
          <span className="tag earlier" data-tip={text.earlierTitle}>
            {text.earlierTag}
          </span>
        )}
        {inProfile && change.note && <div className="sub change-note">{change.note}</div>}
      </td>
      <td className="change-value" title={storedNote}>
        {words.from}
      </td>
      <td className="change-value" title={storedNote}>
        {words.to}
        {[...(words.summary === null ? [] : [words.summary]), ...words.notes].map((note) => (
          <div key={note} className="sub">
            {note}
          </div>
        ))}
      </td>
      <td className="col-lasts">
        <span data-tip={text.lastingTitle[lasts]}>{text.lasting[lasts]}</span>
      </td>
      <td className="col-status">
        <div className="row-actions">
          {change.undoneAt === null ? (
            change.undoable ? (
              <button type="button" disabled={undoing} data-tip={text.undoTitle(label)} onClick={() => onUndo(change)}>
                {text.undo}
              </button>
            ) : (
              <span className="history-only" data-tip={text.historyOnlyTitle}>
                {text.historyOnly}
              </span>
            )
          ) : (
            <>
              {/* An earlier change may have been undone days ago. */}
              <span>{text.undone(change.earlier ? formatDateTime(change.undoneAt) : formatTime(change.undoneAt))}</span>
              {change.redoable && (
                <button type="button" disabled={undoing} data-tip={text.redoTitle} onClick={() => onRedo(change)}>
                  {text.redo}
                </button>
              )}
            </>
          )}
        </div>
        {change.undoneAt === null && change.earlier && change.inGame !== undefined && (
          <div
            className={change.inGame ? "in-game" : "in-game missing"}
            data-tip={change.inGame ? text.inGameTitle : text.notInGameTitle}
          >
            {change.inGame ? text.inGame : text.notInGame}
          </div>
        )}
        {failure !== undefined && (
          <span className="row-error" role="alert">
            {failure}
          </span>
        )}
      </td>
    </tr>
  );
}

/** What undoing a whole mass edit did: how many changes were taken back and which could not be, or why it failed. */
function BatchOutcomeNote({ outcome }: { outcome: BatchOutcome }) {
  if ("error" in outcome) {
    return (
      <span className="row-error" role="alert">
        {outcome.error}
      </span>
    );
  }
  return (
    <div className="row-note" role="status">
      <p>{massEditText.undone(outcome.undone)}</p>
      {outcome.problems.length > 0 && (
        <ul className="edit-problems">
          {outcome.problems.map((problem, index) => (
            <li key={index}>{problem}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

interface ChangeNoteProps {
  change: LoggedChange;
  onSave: (change: LoggedChange, note: string) => Promise<void>;
  /** The line the pencil sits at the end of: the UID. */
  children: ReactNode;
}

/**
 * The UID line under a change's name with a pencil at its end, and the user's note under it. The pencil turns the note
 * into a box: Enter or leaving the box keeps what it holds, Escape gives up.
 */
function ChangeNote({ change, onSave, children }: ChangeNoteProps) {
  // What the box holds while it is open; null while it is shut.
  const [draft, setDraft] = useState<string | null>(null);
  const pencil = useRef<HTMLButtonElement>(null);
  // Set once Enter, Escape or leaving the box has dealt with it, so that the blur of a box going away does nothing.
  const settled = useRef(false);
  const label = change.note ? text.editNote : text.addNote;

  const open = () => {
    settled.current = false;
    setDraft(change.note ?? "");
  };

  const close = (keep: boolean) => {
    if (settled.current || draft === null) {
      return;
    }
    settled.current = true;
    const note = draft.trim();
    setDraft(null);
    if (keep) {
      void onSave(change, note);
    }
  };

  return (
    <>
      <div className="sub uid">
        {children}
        {draft === null && (
          <button
            type="button"
            ref={pencil}
            className="icon-button note-edit"
            aria-label={label}
            data-tip={label}
            onClick={open}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M4 16l1-4 8-8 3 3-8 8-4 1zM11 6l3 3" />
            </svg>
          </button>
        )}
      </div>
      {draft !== null ? (
        <input
          className="change-note-input"
          autoFocus
          value={draft}
          maxLength={NOTE_LENGTH}
          aria-label={label}
          onChange={(e) => setDraft(e.currentTarget.value)}
          onBlur={() => close(true)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              close(true);
              requestAnimationFrame(() => pencil.current?.focus());
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              close(false);
              requestAnimationFrame(() => pencil.current?.focus());
            }
          }}
        />
      ) : (
        change.note && <div className="sub change-note">{change.note}</div>
      )}
    </>
  );
}

interface MarkRowProps {
  mark: MarkInfo;
  /** Whether any undo is under way: one at a time. */
  undoing: boolean;
  /** What undoing since the mark did. */
  outcome: BatchOutcome | undefined;
  onUndo: (mark: MarkInfo) => void;
  onRemove: (mark: MarkInfo) => void;
}

/** A mark in the history, across the table where it was put: its name, its time, and Undo since with what it takes. */
function MarkRow({ mark, undoing, outcome, onUndo, onRemove }: MarkRowProps) {
  return (
    <tr className="mark-row">
      <td colSpan={COLUMNS}>
        <div className="mark-line">
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="M5 17V3M5 4h9l-2 3.5 2 3.5H5" />
          </svg>
          <span className="mark-name">{mark.name}</span>
          <span className="date">{formatDateTime(mark.at)}</span>
          <span className="mark-since">{text.markSince(mark.changes)}</span>
          <button
            type="button"
            disabled={undoing || mark.changes === 0}
            data-tip={text.undoSinceTitle}
            onClick={() => onUndo(mark)}
          >
            {text.undoSince}
          </button>
          <button
            type="button"
            className="icon-button"
            aria-label={text.removeMark}
            data-tip={text.removeMark}
            disabled={undoing}
            onClick={() => onRemove(mark)}
          >
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="m6 6 8 8M14 6l-8 8" />
            </svg>
          </button>
        </div>
        {outcome !== undefined && <BatchOutcomeNote outcome={outcome} />}
      </td>
    </tr>
  );
}
