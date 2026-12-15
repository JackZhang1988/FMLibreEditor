// Giving a player an injury: the small dialog the "Give an injury…" button of the Medical group of his profile opens.
// It offers the kinds the game has (the game's own names, sorted), the days he is out, which start as those the game's
// own injuries of the kind keep a player out, and the day he would be back. The injury is logged like any change, and
// an undo from the Changes view takes it back.

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { call } from "./api";
import { giveInjury } from "./editing";
import { describeError, formatDate } from "./format";
import { profileText } from "./labels";
import type { ConnectionInfo, FmDate, InjuryKind } from "./types";
import { useModal } from "./useModal";

/** The days an injury the editor gives keeps him out at the latest, as `give_injury` takes them. */
const FEWEST_DAYS = 1;
const MOST_DAYS = 365;

interface InjuryDialogProps {
  uid: number;
  name: string;
  /** The kinds `injury_kinds` gave: never empty, as the button is only there when it gave some. */
  kinds: InjuryKind[];
  /** Called once the injury is written: the game has changed, so the profile reads it again. */
  onGiven: () => void;
  onClose: () => void;
}

/** `date` moved on by `days`. */
function addDays(date: FmDate, days: number): FmDate {
  const moved = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() };
}

/** The days typed, when they are a whole number the command takes; null otherwise. */
function daysOf(typed: string): number | null {
  const days = Number(typed.trim());
  return typed.trim() !== "" && Number.isInteger(days) && days >= FEWEST_DAYS && days <= MOST_DAYS ? days : null;
}

export function InjuryDialog({ uid, name, kinds, onGiven, onClose }: InjuryDialogProps) {
  const text = profileText.injuryDialog;
  const base = useId();
  const id = (part: string) => `${base}-${part}`;
  const dialog = useRef<HTMLDivElement>(null);
  const kindSelect = useRef<HTMLSelectElement>(null);
  const alive = useRef(true);
  const running = useRef(false);
  const [kind, setKind] = useState(kinds[0]);
  const [typed, setTyped] = useState(String(kinds[0].days));
  const [today, setToday] = useState<FmDate | null>(null);
  const [giving, setGiving] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);

  useModal(dialog, !giving, onClose);

  useEffect(() => {
    alive.current = true;
    kindSelect.current?.focus();
    // The game's day, which the injury starts on: read now, as the game may have moved on since the lists were read.
    call<ConnectionInfo | null>("current_connection")
      .then((info) => alive.current && setToday(info?.gameDate ?? null))
      .catch(() => undefined);
    return () => {
      alive.current = false;
    };
  }, []);

  const days = daysOf(typed);

  const give = async () => {
    if (running.current || days === null) {
      return;
    }
    running.current = true;
    setGiving(true);
    setFailure(null);
    try {
      await giveInjury(uid, kind.index, days);
      onGiven();
      onClose();
    } catch (e) {
      if (alive.current) {
        setFailure(describeError(e));
      }
    } finally {
      running.current = false;
      if (alive.current) {
        setGiving(false);
      }
    }
  };

  return createPortal(
    // A click beside the dialog does nothing, and keeps focus where it is.
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
        }
      }}
    >
      <div
        ref={dialog}
        className="modal move-dialog injury-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id("title")}
        aria-describedby={id("player")}
        aria-busy={giving || undefined}
        tabIndex={-1}
      >
        <header className="modal-head">
          <h2 id={id("title")}>{text.title}</h2>
          <p id={id("player")} className="move-player">
            {name}
          </p>
        </header>

        <form
          className="modal-body"
          onSubmit={(event) => {
            event.preventDefault();
            void give();
          }}
        >
          <div className="move-terms">
            <div className="move-term injury-kind">
              <label htmlFor={id("kind")}>{text.kind}</label>
              <select
                ref={kindSelect}
                id={id("kind")}
                className="move-input"
                value={kind.index}
                disabled={giving}
                onChange={(event) => {
                  const picked = kinds.find((each) => each.index === Number(event.currentTarget.value));
                  if (picked) {
                    setKind(picked);
                    setTyped(String(picked.days));
                  }
                }}
              >
                {kinds.map((each) => (
                  <option key={each.index} value={each.index}>
                    {each.name ?? profileText.unknownInjury}
                  </option>
                ))}
              </select>
            </div>
            <div className="move-term">
              <label htmlFor={id("days")}>{text.days}</label>
              <input
                id={id("days")}
                type="number"
                className={days === null ? "move-input invalid" : "move-input"}
                min={FEWEST_DAYS}
                max={MOST_DAYS}
                step={1}
                value={typed}
                readOnly={giving}
                aria-invalid={days === null || undefined}
                aria-describedby={id("back")}
                onChange={(event) => setTyped(event.currentTarget.value)}
              />
            </div>
          </div>
          <p id={id("back")} className={days === null ? "move-note invalid" : "move-note"}>
            {days === null
              ? `${FEWEST_DAYS}–${MOST_DAYS}`
              : today !== null
                ? text.back(formatDate(addDays(today, days)))
                : ""}
          </p>
        </form>

        {failure !== null && (
          <div className="banner move-error" role="alert">
            {failure}
          </div>
        )}

        <footer className="modal-foot">
          <button type="button" className="primary" disabled={giving || days === null} onClick={() => void give()}>
            {giving ? text.giving : text.give}
          </button>
          <button type="button" disabled={giving} onClick={onClose}>
            {text.cancel}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
