// Editing a value in its cell, in the Players and Staff lists: a double click on a cell of a column that shows a field
// of the editor's field table (or F2 on a focused row) turns it into the input that field has in a profile. A value
// kept is not written: it waits in its cell, marked as a profile marks a changed input, and the bar over the table
// counts what waits. Apply there writes it player by player through `apply_edits`, with the checks a profile's edits
// go through, and logs each change as one that can be undone.

import {
  cloneElement,
  isValidElement,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  type RefObject,
} from "react";
import type { ListColumn } from "./columns";
import { EditInput, ReportText } from "./EditControls";
import { inputState, judge, summarize, valueText, type Pending, type Typed } from "./editDraft";
import { applyEdits, isStoredFiner, readValues, shownValue } from "./editing";
import { fieldTable } from "./fieldTables";
import { describeError } from "./format";
import { changesText, editText, fieldLabel, listRowsText, valueChange } from "./labels";
import type { EditField, FieldValues } from "./types";
import { EditorContext, guardList, SessionContext, type EditSession, type Report } from "./useProfileEditing";

/** The values waiting for one person: the game's when the first of his cells was opened, and the text kept. */
interface Waiting {
  name: string;
  start: FieldValues;
  typed: Typed;
}

/** The cell whose input is open: whose, at which place in the list, of which column and field, and what it holds. */
interface OpenCell {
  uid: number;
  name: string;
  index: number;
  column: string;
  key: string;
  start: FieldValues;
  /** What was typed; undefined while the input shows the value waiting, or else the game's. */
  text: string | undefined;
}

/** A change that waits, and whose it is. */
export interface WaitingChange extends Pending {
  uid: number;
  name: string;
}

const NO_FIELDS: readonly EditField[] = [];
const NO_WAITING: ReadonlyMap<number, Waiting> = new Map();

/** What a list gives the editing in its cells. */
interface CellSetup<Row> {
  /** Whose values the list shows; null for a list whose cells are not edited. */
  entity: "player" | "staff" | null;
  /** The columns shown, in order. */
  shown: readonly ListColumn<Row>[] | undefined;
  /** A row's name, for the list of changes and the report. */
  name: (row: Row) => string;
  /** Whether the list is on show: only then is the field table read, and is the app asked before values are lost. */
  active: boolean;
  /** Changes when the game data is read again. */
  version: number;
  /** The list's table, where the open input is found to be focused. */
  table: RefObject<HTMLTableElement | null>;
  /** Moves the focus back to the row at this place, once an input is closed with a key. */
  focusRow: (index: number) => void;
}

export interface CellEditing<Row> {
  /** Whether the cells of `column` can turn into inputs: it shows a field of the field table that has an input. */
  editable: (column: ListColumn<Row>) => boolean;
  /**
   * Opens the input of `column`'s cell in `row`, at `index` in the list; without a column, the first of the row that
   * can be edited. While the game cannot be written to, the bar says why instead.
   */
  begin: (row: Row, index: number, column?: ListColumn<Row>) => void;
  /** The cell of `column` in `row`: the input while it is open, the value waiting while one does, else `cell`. */
  draw: (row: Row, column: ListColumn<Row>, cell: ReactNode) => ReactNode;
  /** What waits, person by person, each in the order of the field table. */
  changes: WaitingChange[];
  reviewing: boolean;
  /** Whether the bar asks before the values waiting are thrown away. */
  confirming: boolean;
  applying: boolean;
  report: Report | null;
  apply: () => void;
  discard: () => void;
  keepEditing: () => void;
  confirmDiscard: () => void;
  toggleReview: () => void;
  dismissReport: () => void;
}

/** The editing in the cells of a list (see the top of this file). */
export function useCellEditing<Row extends { uid: number }>(setup: CellSetup<Row>): CellEditing<Row> {
  const { entity, shown, name, active, version, table, focusRow } = setup;
  const { editable: writable, readOnlyNote, onEdited } = useContext(EditorContext);
  const [fieldList, setFieldList] = useState<readonly EditField[]>(NO_FIELDS);
  const [waiting, setWaiting] = useState<ReadonlyMap<number, Waiting>>(NO_WAITING);
  const [open, setOpen] = useState<OpenCell | null>(null);
  const [reviewing, setReviewing] = useState(false);
  // Set while the bar asks whether to throw the values waiting away; `then` is what that was for.
  const [confirm, setConfirm] = useState<{ then?: () => void } | null>(null);
  const [applying, setApplying] = useState(false);
  const [report, setReport] = useState<Report | null>(null);
  // The open cell and the values waiting as last changed, for the keys and the focus that follow before a draw.
  const openNow = useRef(open);
  const waitingNow = useRef(waiting);
  // The number of the latest read of a person's values: a read that comes after another was asked is dropped.
  const reads = useRef(0);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // The field table, read again with the data: a new connection may be to another version of the game.
  useEffect(() => {
    if (entity === null || !active) {
      return;
    }
    let cancelled = false;
    fieldTable(entity).then(
      (table) => {
        if (!cancelled) {
          setFieldList(table);
        }
      },
      () => {
        // Without the table no cell turns into an input.
      },
    );
    return () => {
      cancelled = true;
    };
  }, [entity, active, version]);
  const fields = useMemo(() => new Map(fieldList.map((field) => [field.key, field] as const)), [fieldList]);

  const changeOpen = (next: OpenCell | null) => {
    openNow.current = next;
    setOpen(next);
  };
  const changeWaiting = (next: ReadonlyMap<number, Waiting>) => {
    waitingNow.current = next;
    setWaiting(next);
  };

  /** The field `column` shows, when an input exists for it: a nation or a city is picked in the profile only. */
  const fieldOf = (column: ListColumn<Row>): EditField | undefined => {
    const field = column.field === undefined ? undefined : fields.get(column.field);
    return field?.kind === "pointer" ? undefined : field;
  };
  const editable = (column: ListColumn<Row>) => entity !== null && fieldOf(column) !== undefined;

  /**
   * Keeps what `cell` holds as the value waiting for its field; false, and nothing kept, when the field does not take
   * it. A value the game has already takes the one waiting away.
   */
  const keep = (cell: OpenCell): boolean => {
    const field = fields.get(cell.key);
    const stored = cell.start[cell.key];
    if (field === undefined || stored === undefined) {
      return true;
    }
    const verdict = judge(field, stored, cell.text);
    if (verdict.status === "invalid") {
      return false;
    }
    if (cell.text === undefined) {
      return true;
    }
    const next = new Map(waitingNow.current);
    const was = next.get(cell.uid) ?? { name: cell.name, start: cell.start, typed: {} };
    const typed = { ...was.typed };
    if (verdict.status === "changed") {
      typed[cell.key] = cell.text;
    } else {
      delete typed[cell.key];
    }
    if (Object.keys(typed).length === 0) {
      next.delete(cell.uid);
    } else {
      next.set(cell.uid, { ...was, typed });
    }
    changeWaiting(next);
    return true;
  };

  /** The columns of the row whose values are `start` that can be edited for him, in the order shown. */
  const editableFor = (start: FieldValues) =>
    (shown ?? []).filter((column) => editable(column) && start[column.field ?? ""] !== undefined);

  /** Opens the input of `column` for the person whose values are `start`, with the value waiting, if one does. */
  const openAt = (at: Omit<OpenCell, "column" | "key" | "text">, column: ListColumn<Row>) => {
    const key = column.field ?? "";
    changeOpen({ ...at, column: column.id, key, text: waitingNow.current.get(at.uid)?.typed[key] });
  };

  const begin = async (row: Row, index: number, column?: ListColumn<Row>) => {
    if (entity === null || applying || (column !== undefined && !editable(column))) {
      return;
    }
    if (!writable) {
      setReport({ applied: 0, problems: [readOnlyNote] });
      return;
    }
    const before = openNow.current;
    if (before !== null) {
      // The input open before keeps what it holds, if its field takes it.
      keep(before);
      changeOpen(null);
    }
    const ask = ++reads.current;
    let start = waitingNow.current.get(row.uid)?.start ?? (before?.uid === row.uid ? before.start : undefined);
    if (start === undefined) {
      try {
        start = await readValues(entity, row.uid);
      } catch (e) {
        if (alive.current && ask === reads.current) {
          setReport({ applied: 0, problems: [editText.startFailed(describeError(e))] });
        }
        return;
      }
      if (!alive.current || ask !== reads.current) {
        return;
      }
    }
    const fit = editableFor(start);
    // A field the game does not let the editor change for him now (no contract, say) has no input.
    const target = column === undefined ? fit[0] : fit.find((other) => other.id === column.id);
    if (target !== undefined) {
      openAt({ uid: row.uid, name: name(row), index, start }, target);
    }
  };

  /** Closes the input of `cell` without keeping what it holds; with `refocus`, its row takes the focus. */
  const close = (cell: OpenCell, refocus: boolean) => {
    changeOpen(null);
    if (refocus) {
      focusRow(cell.index);
    }
  };

  // What the keys and the focus do in the open input, as the list is now: the cells drawn call them.
  const handlers = {
    type: (text: string) => {
      const now = openNow.current;
      if (now !== null) {
        changeOpen({ ...now, text });
      }
    },
    // Enter keeps the value, Tab keeps it and opens the next cell of the row that can be edited (Shift+Tab the one
    // before), Escape puts the value back. A value the field does not take keeps the input open, marked.
    key: (event: KeyboardEvent) => {
      const now = openNow.current;
      if (now === null || event.nativeEvent.isComposing) {
        return;
      }
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        close(now, true);
      } else if (event.key === "Enter") {
        event.preventDefault();
        event.stopPropagation();
        if (keep(now)) {
          close(now, true);
        }
      } else if (event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        if (!keep(now)) {
          return;
        }
        const fit = editableFor(now.start);
        const next = fit[fit.findIndex((column) => column.id === now.column) + (event.shiftKey ? -1 : 1)];
        if (next === undefined) {
          close(now, true);
        } else {
          openAt(now, next);
        }
      }
    },
    // Focus that leaves the cell for elsewhere in the window keeps the value, or puts it back when the field does
    // not take it; the window losing focus leaves the input as it is.
    blur: (event: FocusEvent, uid: number, column: string) => {
      const now = openNow.current;
      if (
        now === null ||
        now.uid !== uid ||
        now.column !== column ||
        !document.hasFocus() ||
        (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget))
      ) {
        return;
      }
      keep(now);
      changeOpen(null);
    },
  };
  const latest = useRef(handlers);
  useLayoutEffect(() => {
    latest.current = handlers;
  });

  // The open input takes the focus, with its value selected, when it opens.
  const openKey = open === null ? null : `${open.uid}:${open.column}`;
  useLayoutEffect(() => {
    if (openKey === null) {
      return;
    }
    const control = table.current?.querySelector<HTMLElement>("td.cell-edit :is(input, select)");
    control?.focus();
    if (control instanceof HTMLInputElement && (control.type === "text" || control.type === "number")) {
      control.select();
    }
  }, [openKey, table]);

  // The input of the open cell, as `EditInput` draws a profile's.
  const openField = open === null ? undefined : fields.get(open.key);
  const session = useMemo<EditSession | null>(() => {
    if (open === null || openField === undefined || entity === null) {
      return null;
    }
    const stored = open.start[open.key];
    return {
      entity,
      busy: applying,
      has: (key) => key === open.key,
      input: (key) =>
        key === open.key && stored !== undefined ? inputState(openField, stored, open.text, undefined) : null,
      type: (_, text) => latest.current.type(text),
    };
  }, [open, openField, entity, applying]);

  const draw = useMemo(
    () => (row: Row, column: ListColumn<Row>, cell: ReactNode): ReactNode => {
      const key = column.field;
      if (key === undefined || entity === null || !isValidElement<{ className?: string }>(cell)) {
        return cell;
      }
      const className = cell.props.className ?? "";
      if (open !== null && session !== null && open.uid === row.uid && open.column === column.id) {
        const { uid } = row;
        const id = column.id;
        return (
          <td
            className={`${className} cell-edit`}
            data-takes-escape
            onKeyDown={(event) => latest.current.key(event)}
            onBlur={(event) => latest.current.blur(event, uid, id)}
            // A click in the input is not one on the row, which would open its profile.
            onClick={(event) => event.stopPropagation()}
          >
            <SessionContext.Provider value={session}>
              <EditInput field={key} inFact />
            </SessionContext.Provider>
          </td>
        );
      }
      const waits = waiting.get(row.uid);
      const text = waits?.typed[key];
      const field = fields.get(key);
      const stored = waits?.start[key];
      if (text === undefined || field === undefined || stored === undefined) {
        return cell;
      }
      const verdict = judge(field, stored, text);
      if (verdict.status !== "changed") {
        return cell;
      }
      // The new value, as the column would show it once written; the hover text has the one the game has.
      const marked = {
        className: `${className} cell-pending`,
        title: editText.was(valueText(field, shownValue(field, stored))),
      };
      const td = cell as ReactElement<{ className?: string; title?: string }>;
      return cloneElement(td, marked, valueText(field, verdict.shown));
    },
    [entity, open, session, waiting, fields],
  );

  const changes = useMemo(
    () =>
      [...waiting].flatMap(([uid, waits]) =>
        summarize(fieldList, waits.start, waits.typed).changes.map((change) => ({ ...change, uid, name: waits.name })),
      ),
    [waiting, fieldList],
  );

  // While values wait, another tab, another search and the like ask first (see `askToLeave`).
  const guarded = active && (changes.length > 0 || applying);
  useEffect(() => {
    if (!guarded) {
      return;
    }
    return guardList((proceed) => {
      if (!applying) {
        setConfirm({ then: proceed });
      }
    });
  }, [guarded, applying]);

  const discard = () => {
    changeOpen(null);
    changeWaiting(NO_WAITING);
    setReviewing(false);
    setConfirm(null);
    setReport(null);
  };

  const apply = async () => {
    if (entity === null || applying) {
      return;
    }
    const now = openNow.current;
    if (now !== null) {
      keep(now);
      changeOpen(null);
    }
    const all = [...waitingNow.current];
    if (all.length === 0) {
      return;
    }
    setApplying(true);
    setReport(null);
    setConfirm(null);
    setReviewing(false);
    let applied = 0;
    const problems: string[] = [];
    // What the game refused, or what could not be sent, waits on.
    const left = new Map<number, Waiting>();
    for (const [uid, waits] of all) {
      const edits = summarize(fieldList, waits.start, waits.typed).changes.map((change) => change.edit);
      if (edits.length === 0) {
        continue;
      }
      try {
        const result = await applyEdits(entity, uid, edits);
        applied += result.applied.length;
        const refused = new Set(result.failed.map((failed) => failed.field));
        for (const failed of result.failed) {
          const line = editText.refused(fieldLabel(entity, failed.field), describeError(failed.error));
          problems.push(listRowsText.cellProblem(waits.name, line));
        }
        const typed = Object.fromEntries(Object.entries(waits.typed).filter(([key]) => refused.has(key)));
        if (Object.keys(typed).length > 0) {
          left.set(uid, { ...waits, typed });
        }
      } catch (e) {
        problems.push(listRowsText.cellProblem(waits.name, describeError(e)));
        left.set(uid, waits);
      }
    }
    // The game has changed: the lists, the open profile and the change log read it again.
    if (applied > 0) {
      onEdited();
    }
    if (!alive.current) {
      return;
    }
    changeWaiting(left);
    setReport({ applied, problems });
    setApplying(false);
  };

  return {
    editable,
    begin: (row, index, column) => void begin(row, index, column),
    draw,
    changes,
    reviewing: reviewing && changes.length > 0,
    confirming: confirm !== null,
    applying,
    report,
    apply: () => void apply(),
    discard,
    keepEditing: () => setConfirm(null),
    confirmDiscard: () => {
      const then = confirm?.then;
      discard();
      then?.();
    },
    toggleReview: () => setReviewing((was) => !was),
    dismissReport: () => setReport(null),
  };
}

/**
 * The bar between a list's filters and its table, in the look of a profile's edit bar: what the last Apply said, and
 * while values wait how many, the list of them, Discard and Apply; or the question asked before they are thrown away.
 * It takes no room while it is empty; its report is in a live region that is always there.
 */
export function CellEditBar<Row>({ cells }: { cells: CellEditing<Row> }) {
  const { changes, reviewing, confirming, applying, report } = cells;
  const reviewId = useId();
  const keepButton = useRef<HTMLButtonElement>(null);
  const count = changes.length;

  // The question takes the place of the buttons: focus goes to its safe answer.
  useEffect(() => {
    if (confirming) {
      keepButton.current?.focus();
    }
  }, [confirming]);

  return (
    <div className="edit-bar cell-bar">
      <div className="edit-report" role="status" aria-live="polite">
        {report && <ReportText report={report} />}
      </div>
      {report && (
        <button
          type="button"
          className="icon-button edit-dismiss"
          aria-label={editText.dismiss}
          title={editText.dismiss}
          onClick={cells.dismissReport}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m5 5 10 10M15 5 5 15" />
          </svg>
        </button>
      )}
      {reviewing && (
        <ul id={reviewId} className="edit-review" aria-label={editText.reviewList}>
          {changes.map(({ uid, name, field, was, now, wasStored, edit }) => (
            <li
              key={`${uid}:${field.key}`}
              title={isStoredFiner(field) ? changesText.stored(valueChange(wasStored, edit.value)) : undefined}
            >
              <span>
                {name} · {fieldLabel(field.entity, field.key)}
              </span>{" "}
              <span className="edit-delta">{valueChange(valueText(field, was), valueText(field, now))}</span>
            </li>
          ))}
        </ul>
      )}
      {(count > 0 || applying) && (
        <div className="edit-footer" role="group" aria-label={listRowsText.cellChanges}>
          {confirming ? (
            <>
              <span className="edit-count">{editText.confirmDiscard(count)}</span>
              <button type="button" ref={keepButton} onClick={cells.keepEditing}>
                {editText.keepEditing}
              </button>
              <button type="button" className="danger" onClick={cells.confirmDiscard}>
                {editText.discard}
              </button>
            </>
          ) : (
            <>
              <span className={count > 0 ? "edit-count pending" : "edit-count"}>{editText.changes(count)}</span>
              <button
                type="button"
                aria-expanded={reviewing}
                aria-controls={reviewId}
                disabled={count === 0}
                onClick={cells.toggleReview}
              >
                {editText.review}
              </button>
              <button type="button" disabled={count === 0 || applying} onClick={cells.discard}>
                {editText.discard}
              </button>
              <button type="button" className="primary" disabled={count === 0 || applying} onClick={cells.apply}>
                {applying ? editText.applying : editText.apply}
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
