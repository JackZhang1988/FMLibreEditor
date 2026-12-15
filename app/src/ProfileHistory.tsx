// The History tab of a player's, a member of staff's or a club's profile: what the editor wrote for that one, newest
// first, each change as the Changes view lists it, with its Undo (or Redo, or what became of it). No search, filters,
// marks or picking here: those are the Changes view's.

import { useContext, useEffect, useState } from "react";
import { ChangeRow, useFieldIndex } from "./ChangesView";
import { changeLog, redoChange, undoChange } from "./editing";
import { describeError } from "./format";
import { changesText, profileTabsText } from "./labels";
import type { EditEntity, LoggedChange } from "./types";
import { EditorContext } from "./useProfileEditing";

interface ProfileHistoryProps {
  entity: EditEntity;
  uid: number;
  /** Changes when the game data is read again, after an edit too: the log is read again. */
  version: number;
}

/**
 * The changes of the change log whose player, member of staff or club `uid` is, in the log's order (newest first).
 * Mounted only once its tab has been opened, so that a profile does not read the log for nothing.
 */
export function ProfileHistory({ entity, uid, version }: ProfileHistoryProps) {
  const { onEdited } = useContext(EditorContext);
  const { fields, error: fieldsError } = useFieldIndex();
  const [log, setLog] = useState<LoggedChange[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Why the last try to undo or redo a change failed, by change id; whether one is under way.
  const [failures, setFailures] = useState<Record<number, string>>({});
  const [undoing, setUndoing] = useState(false);
  // Counts the times the log was asked for again by itself, after an undo that failed.
  const [again, setAgain] = useState(0);

  useEffect(() => {
    let cancelled = false;
    changeLog().then(
      (entries) => {
        if (!cancelled) {
          setLog(entries.filter((change) => change.entity === entity && change.uid === uid));
          setError(null);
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
  }, [entity, uid, version, again]);

  /** Undoes or redoes `change`; the profile, the lists and this log read the game again after it. */
  const run = async (change: LoggedChange, write: (id: number) => Promise<unknown>) => {
    setUndoing(true);
    setFailures((old) => {
      const rest = { ...old };
      delete rest[change.id];
      return rest;
    });
    try {
      await write(change.id);
      onEdited();
    } catch (e) {
      setFailures((old) => ({ ...old, [change.id]: describeError(e) }));
      // The log may be out of date, e.g. when the change was undone already in the Changes view.
      setAgain((count) => count + 1);
    } finally {
      setUndoing(false);
    }
  };

  // Stored values are turned into shown ones with the field tables, so the rows wait for them.
  const ready = log !== null && (fields !== null || fieldsError !== null);
  const problem = error ?? fieldsError;

  return (
    <div className="profile-history">
      {problem && (
        <div className="banner" role="alert">
          {problem}
        </div>
      )}
      {ready && log.length === 0 && <p className="note">{profileTabsText.noHistory}</p>}
      {ready && log.length > 0 && (
        <table className="grid changes-grid">
          <thead>
            <tr>
              <th className="col-time">{changesText.columns.time}</th>
              <th className="col-field">{changesText.columns.field}</th>
              <th className="col-before">{changesText.columns.before}</th>
              <th className="col-after">{changesText.columns.after}</th>
              <th className="col-lasts">{changesText.columns.lasts}</th>
              <th className="col-status">{changesText.columns.status}</th>
            </tr>
          </thead>
          <tbody>
            {log.map((change) => (
              <ChangeRow
                key={change.id}
                change={change}
                field={fields?.get(`${change.entity}:${change.field}`)}
                failure={failures[change.id]}
                undoing={undoing}
                onUndo={(picked) => void run(picked, undoChange)}
                onRedo={(picked) => void run(picked, redoChange)}
                inBatch={false}
                inProfile
              />
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
