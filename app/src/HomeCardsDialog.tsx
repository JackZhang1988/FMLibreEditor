// The Choose cards dialog, opened by the button after the cards of the My club page: every card the page can show, in
// the order the page has them, each with a check box, checked for one that is shown, and two arrows that move it one
// place up or down. A change applies at once and is kept (see `homeCards.ts`); Reset gives the app's own choice back.

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { moveHomeCard, resetHomeCards, setHomeCardShown, useHomeCards, type HomeCard } from "./homeCards";
import { homeText, squadText } from "./labels";
import { useModal } from "./useModal";

/** Each card by its name: the title it has on the page. Injured, Banned, Unrest and the loans take the squad's tags. */
export function homeCardTitle(key: HomeCard): string {
  const text = homeText.cards;
  switch (key) {
    case "injured":
      return squadText.injured;
    case "banned":
      return squadText.banned;
    case "morale":
      return text.lowMorale;
    case "tired":
      return text.tired;
    case "contracts":
      return text.contracts;
    case "development":
      return text.development;
    case "sharpness":
      return text.lowSharpness;
    case "cohesion":
      return text.lowCohesion;
    case "tactics":
      return text.lowTactics;
    case "unrest":
      return squadText.unrest;
    case "growth":
      return text.growth;
    case "loanedOut":
      return squadText.onLoan;
    case "loanedIn":
      return squadText.loanee;
  }
}

export function HomeCardsDialog({ onClose }: { onClose: () => void }) {
  const base = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const { order, hidden } = useHomeCards();
  const words = homeText.cards;
  // The arrow that was pressed, to give focus back to once the card has moved: its line is drawn at its new place.
  const moved = useRef<{ key: HomeCard; by: -1 | 1 } | null>(null);

  useModal(dialog, true, onClose);

  useEffect(() => {
    list.current?.querySelector("input")?.focus();
  }, []);

  // A card that reached an end has its arrow that way dimmed, which cannot hold focus: the other arrow takes it.
  useEffect(() => {
    const last = moved.current;
    moved.current = null;
    if (last === null) {
      return;
    }
    const line = list.current?.querySelector(`li[data-card="${last.key}"]`);
    const arrows = Array.from(line?.querySelectorAll<HTMLButtonElement>("button") ?? []);
    const same = arrows[last.by === -1 ? 0 : 1];
    (same?.disabled ? arrows.find((arrow) => !arrow.disabled) : same)?.focus();
  }, [order]);

  const move = (key: HomeCard, by: -1 | 1) => {
    moved.current = { key, by };
    moveHomeCard(key, by);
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
        className="modal move-dialog home-cards-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${base}-title`}
        aria-describedby={`${base}-note`}
        tabIndex={-1}
      >
        <header className="modal-head">
          <h2 id={`${base}-title`}>{words.choose}</h2>
        </header>

        <div className="modal-body">
          <p id={`${base}-note`} className="name-hint">
            {words.chooseNote}
          </p>
          <ul ref={list} className="home-cards-list" aria-labelledby={`${base}-title`}>
            {order.map((key, at) => {
              const name = homeCardTitle(key);
              return (
                <li key={key} data-card={key}>
                  <label className="freeze-toggle">
                    <input
                      type="checkbox"
                      value={key}
                      checked={!hidden.includes(key)}
                      onChange={(event) => setHomeCardShown(key, event.currentTarget.checked)}
                    />
                    <span>{name}</span>
                  </label>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={words.moveUp(name)}
                    disabled={at === 0}
                    onClick={() => move(key, -1)}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <path d="m5 12.5 5-5 5 5" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    className="icon-button"
                    aria-label={words.moveDown(name)}
                    disabled={at === order.length - 1}
                    onClick={() => move(key, 1)}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <path d="m5 7.5 5 5 5-5" />
                    </svg>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>

        <footer className="modal-foot">
          <span className="move-foot-note" />
          <button type="button" className="home-cards-reset" onClick={resetHomeCards}>
            {squadText.buttonsDialog.reset}
          </button>
          <button type="button" onClick={onClose}>
            {squadText.buttonsDialog.close}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
