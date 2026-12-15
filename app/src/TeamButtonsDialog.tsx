// The Choose buttons dialog, opened from the end of a squad's More actions menu: every action on a team with a check
// box, checked for one that stands in the row as a button, the others staying in the menu. A change applies at once, to
// every squad the app shows, and is kept (see `teamButtons.ts`); Reset gives the app's own choice back.

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { squadText as text } from "./labels";
import { resetTeamButtons, setTeamButton, TEAM_BUTTONS, useTeamButtons, type TeamButton } from "./teamButtons";
import { useModal } from "./useModal";

/** Each action by its name, without the counts its button may add. */
function buttonName(key: TeamButton): string {
  switch (key) {
    case "atItsBest":
      return text.atItsBest;
    case "heal":
      return text.healAll(0);
    case "liftBans":
      return text.liftAll(0);
    case "inspire":
      return text.inspireAll;
    case "refresh":
      return text.refreshAll;
    case "maxAttributes":
      return text.maxAll;
    case "maxCohesion":
      return text.maxCohesion;
    case "maxTactics":
      return text.maxTactics;
    case "setTactics":
      return text.customTactics;
    case "batchTraits":
      return text.batchTraits;
    case "destroy":
      return text.destroy;
  }
}

export function TeamButtonsDialog({ onClose }: { onClose: () => void }) {
  const base = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLInputElement>(null);
  const chosen = useTeamButtons();
  const words = text.buttonsDialog;

  useModal(dialog, true, onClose);

  useEffect(() => {
    first.current?.focus();
  }, []);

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
        className="modal move-dialog team-buttons-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${base}-title`}
        aria-describedby={`${base}-note`}
        tabIndex={-1}
      >
        <header className="modal-head">
          <h2 id={`${base}-title`}>{words.title}</h2>
        </header>

        <div className="modal-body">
          <p id={`${base}-note`} className="name-hint">
            {words.note}
          </p>
          <div className="team-buttons-list" role="group" aria-labelledby={`${base}-title`}>
            {TEAM_BUTTONS.map((key, at) => (
              <label key={key} className="freeze-toggle">
                <input
                  ref={at === 0 ? first : undefined}
                  type="checkbox"
                  value={key}
                  checked={chosen.includes(key)}
                  onChange={(event) => setTeamButton(key, event.currentTarget.checked)}
                />
                <span>{buttonName(key)}</span>
              </label>
            ))}
          </div>
        </div>

        <footer className="modal-foot">
          <span className="move-foot-note" />
          <button type="button" className="team-buttons-reset" onClick={resetTeamButtons}>
            {words.reset}
          </button>
          <button type="button" onClick={onClose}>
            {words.close}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
