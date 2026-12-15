// The Keyboard shortcuts dialog, opened from the settings menu: one row for each action that has a shortcut, with its
// keys in a button. Pressed, the button waits for the new keys: the next press of the main modifier with a letter or a
// digit, read as the app's shortcuts are read (see `matches`). Escape ends the wait and changes nothing. The keys are
// kept in this window's storage (see shortcuts.ts); nothing is written to the game.

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Keys } from "./CommandPalette";
import { appText, careerText, openProfilesText, paletteText } from "./labels";
import {
  anyChanged,
  defaultShortcut,
  isChanged,
  pressedShortcut,
  resetShortcuts,
  setShortcut,
  SHORTCUT_IDS,
  shortcutOf,
  shortcutText,
  useShortcutsVersion,
  type ShortcutId,
} from "./shortcuts";
import { useModal } from "./useModal";

const text = paletteText.shortcuts;

interface ShortcutsDialogProps {
  /** The names of the tabs, in their order: the first seven have shortcuts of their own. */
  views: readonly string[];
  onClose: () => void;
}

export function ShortcutsDialog({ views, onClose }: ShortcutsDialogProps) {
  const base = useId();
  const dialog = useRef<HTMLDivElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  // The row that waits for its new keys.
  const [waiting, setWaiting] = useState<ShortcutId | null>(null);
  // Why the last keys pressed were refused.
  const [refusal, setRefusal] = useState<string | null>(null);
  useShortcutsVersion();

  // While a row waits, Escape is the row's: the dialog stays.
  useModal(dialog, waiting === null, onClose);

  useEffect(() => {
    first.current?.focus();
  }, []);

  /** The name of an action, as the command palette has it. */
  const nameOf = (id: ShortcutId): string => {
    switch (id) {
      case "palette":
        return paletteText.title;
      case "find":
        return paletteText.searchList;
      case "reload":
        return appText.reload;
      case "edit":
        return paletteText.editProfile;
      case "apply":
        return paletteText.applyChanges;
      case "undo":
        return paletteText.undoLast;
      case "redo":
        return paletteText.redo;
      case "reopen":
        return openProfilesText.reopen;
      default: {
        const label = views[Number(id.slice("view".length)) - 1];
        return label === undefined ? id : paletteText.goTo(label);
      }
    }
  };

  // While a row waits, the keys are its own: they reach neither the dialog's buttons nor the app's shortcuts, which
  // listen after this (the window's capture phase comes first). Tab still moves on, which ends the wait.
  useEffect(() => {
    if (waiting === null) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.key === "Tab") {
        return;
      }
      if (event.key === "Escape") {
        event.stopPropagation();
        event.preventDefault();
        setWaiting(null);
        return;
      }
      if (event.key === "Control" || event.key === "Meta" || event.key === "Shift" || event.key === "Alt") {
        return;
      }
      event.stopPropagation();
      event.preventDefault();
      const shortcut = pressedShortcut(event);
      if (shortcut === null) {
        return;
      }
      const refused = setShortcut(waiting, shortcut);
      if (refused === null) {
        setRefusal(null);
      } else if (refused.reason === "taken") {
        setRefusal(text.taken(shortcutText(shortcut), nameOf(refused.by)));
      } else {
        setRefusal(text.reserved(shortcutText(shortcut)));
      }
      setWaiting(null);
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  });

  // A row's default may have been given to another action meanwhile: then the row stays as it is, and says so.
  const reset = (id: ShortcutId) => {
    const refused = setShortcut(id, null);
    if (refused?.reason === "taken") {
      setRefusal(text.taken(shortcutText(defaultShortcut(id)), nameOf(refused.by)));
    } else {
      setRefusal(null);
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
        className="modal move-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${base}-title`}
        tabIndex={-1}
      >
        <header className="modal-head">
          <h2 id={`${base}-title`}>{text.title}</h2>
        </header>

        <div className="modal-body">
          <table className="grid mass-grid shortcuts-grid">
            <thead>
              <tr>
                <th>{text.action}</th>
                <th>{text.keys}</th>
              </tr>
            </thead>
            <tbody>
              {SHORTCUT_IDS.map((id, index) => {
                const name = nameOf(id);
                const wait = waiting === id;
                return (
                  <tr key={id}>
                    <td>{name}</td>
                    <td>
                      <span className="shortcuts-keys">
                        <button
                          ref={index === 0 ? first : undefined}
                          type="button"
                          className="shortcuts-button"
                          aria-label={`${name}: ${wait ? text.press : shortcutText(shortcutOf(id))}`}
                          aria-pressed={wait}
                          data-takes-escape={wait || undefined}
                          onClick={() => {
                            setRefusal(null);
                            setWaiting(wait ? null : id);
                          }}
                          onBlur={() => {
                            if (wait) {
                              setWaiting(null);
                            }
                          }}
                        >
                          {wait ? text.press : <Keys shortcut={shortcutOf(id)} />}
                        </button>
                        {isChanged(id) && (
                          <button type="button" className="shortcuts-reset" onClick={() => reset(id)}>
                            {text.reset}
                          </button>
                        )}
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Why the keys were refused: outside the scrolling body, so that it is always in view. */}
        <p className="shortcuts-refusal" role="alert" hidden={refusal === null}>
          {refusal}
        </p>

        <footer className="modal-foot">
          <button
            type="button"
            disabled={!anyChanged()}
            onClick={() => {
              resetShortcuts();
              setRefusal(null);
            }}
          >
            {text.resetAll}
          </button>
          <span className="move-foot-note" />
          <button type="button" onClick={onClose}>
            {careerText.close}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
