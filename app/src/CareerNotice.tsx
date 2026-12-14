// The notice under the masthead when the app cannot be sure which career the game has loaded. Either it cannot tell
// the save's file, so what was frozen and sped up in it last time waits until the user turns it on, or the file is new
// to it, so the save may be one of the careers it knows under another file: a copy, or one saved under a new name. The
// app asks rather than guesses, as holding another career's freezes would change players the user never touched.

import { useState } from "react";
import { call } from "./api";
import { describeError } from "./format";
import { careerText as text } from "./labels";
import type { CareerInfo, CareerOpened, EarlierCareer } from "./types";

/** Most earlier careers the notice offers to continue; they come last seen first. */
const EARLIER_SHOWN = 3;

interface CareerNoticeProps {
  career: CareerInfo;
  /** Bumped when the app connects or reads the game again: a notice put aside shows again then. */
  version: number;
  /** Called once a career is turned on or continued, with what the Rust side answered. */
  onOpened: (opened: CareerOpened) => void;
}

/** The notice, when there is anything to ask; nothing otherwise, or once put aside for this reading of the game. */
export function CareerNotice({ career, version, onOpened }: CareerNoticeProps) {
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const held = career.heldBack;
  const earlier = held ? [] : career.earlier.slice(0, EARLIER_SHOWN);
  if (dismissed === version || (!held && earlier.length === 0)) {
    return null;
  }

  const open = async (command: string, args?: Record<string, unknown>) => {
    setRunning(true);
    setError(null);
    try {
      onOpened(await call<CareerOpened>(command, args));
    } catch (e) {
      setError(describeError(e));
    } finally {
      setRunning(false);
    }
  };

  const dismiss = () => {
    setError(null);
    setDismissed(version);
  };

  const label = (earlierCareer: EarlierCareer) =>
    earlierCareer.name === null ? text.continueEarlier : text.continueNamed(earlierCareer.name);

  return (
    <div className="save-changed-notice career-notice" role="status">
      <div className="compatibility-text">
        <strong>{held ? text.heldBack : text.unseen}</strong>
        {error && <span className="update-error">{error}</span>}
        <p>{held ? text.heldLast(career.frozen, career.development) : text.continueHint}</p>
      </div>
      <span className="update-actions">
        {held ? (
          <>
            <button type="button" className="primary" disabled={running} onClick={() => void open("turn_on_career")}>
              {text.turnOn}
            </button>
            <button type="button" disabled={running} onClick={dismiss}>
              {text.notNow}
            </button>
          </>
        ) : (
          <>
            {earlier.map((earlierCareer) => (
              <button
                key={earlierCareer.key}
                type="button"
                disabled={running}
                data-tip={
                  text.brings(earlierCareer.frozen, earlierCareer.development, earlierCareer.changes) || undefined
                }
                onClick={() => void open("continue_career", { from: earlierCareer.key })}
              >
                {label(earlierCareer)}
                {earlierCareer.test && <> <span className="tag">{text.test}</span></>}
              </button>
            ))}
            <button type="button" disabled={running} onClick={dismiss}>
              {text.newSave}
            </button>
          </>
        )}
      </span>
    </div>
  );
}
