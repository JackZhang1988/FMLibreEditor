// The Career dialog, opened from the settings menu: the name of the career the game has loaded, whether it is a save to
// try things in, and how many freezes and development speeds it holds, each with the button that clears them all. The
// name and the test mark are the app's own: nothing of them is written to the game.

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { call } from "./api";
import { describeError } from "./format";
import { careerText as text } from "./labels";
import type { CareerCleared, CareerInfo } from "./types";
import { useModal } from "./useModal";

/** Longest name the dialog takes. */
const NAME_LENGTH = 60;

interface CareerDialogProps {
  career: CareerInfo;
  /** Called with the career as the Rust side answered after a change. */
  onCareer: (career: CareerInfo | null) => void;
  /** Called once freezes or speeds were cleared: the game is held differently, so the lists read it again. */
  onChanged: () => void;
  onClose: () => void;
}

export function CareerDialog({ career, onCareer, onChanged, onClose }: CareerDialogProps) {
  const base = useId();
  const id = (part: string) => `${base}-${part}`;
  const dialog = useRef<HTMLDivElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const alive = useRef(true);

  const [name, setName] = useState(career.name ?? "");
  const [running, setRunning] = useState(false);
  // What the last clear did, in the dialog's words.
  const [done, setDone] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  useModal(dialog, !running, onClose);

  useEffect(() => {
    alive.current = true;
    nameInput.current?.focus();
    return () => {
      alive.current = false;
    };
  }, []);

  /** Runs `task` with the buttons waiting; a failure is shown at the foot of the dialog. */
  const run = async (task: () => Promise<void>) => {
    setRunning(true);
    setFailure(null);
    try {
      await task();
    } catch (e) {
      if (alive.current) {
        setFailure(describeError(e));
      }
    } finally {
      if (alive.current) {
        setRunning(false);
      }
    }
  };

  const setCareer = (args: { name?: string; test?: boolean }) =>
    run(async () => {
      const next = await call<CareerInfo | null>("set_career", args);
      onCareer(next);
      if (alive.current && args.name !== undefined) {
        setName(next?.name ?? "");
      }
    });

  const save = (event: FormEvent) => {
    event.preventDefault();
    if (!running) {
      void setCareer({ name: name.trim() });
    }
  };

  const clear = (command: "unfreeze_all" | "normal_development", said: (count: number) => string) =>
    run(async () => {
      const answer = await call<CareerCleared>(command);
      onCareer(answer.career);
      onChanged();
      if (alive.current) {
        setDone(said(answer.cleared));
      }
    });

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
        aria-labelledby={id("title")}
        aria-busy={running || undefined}
        tabIndex={-1}
      >
        <header className="modal-head">
          <h2 id={id("title")}>{text.title}</h2>
        </header>

        <div className="modal-body">
          <form className="name-form" onSubmit={save}>
            <div className="name-field">
              <label htmlFor={id("name")}>{text.name}</label>
              <span className="update-actions">
                <input
                  ref={nameInput}
                  id={id("name")}
                  type="text"
                  className="name-input career-name"
                  value={name}
                  maxLength={NAME_LENGTH}
                  readOnly={running}
                  spellCheck={false}
                  autoComplete="off"
                  aria-describedby={career.fileKnown ? undefined : id("no-file")}
                  onChange={(event) => setName(event.target.value)}
                />
                <button type="submit" disabled={running}>
                  {text.save}
                </button>
              </span>
              {!career.fileKnown && (
                <p id={id("no-file")} className="name-hint">
                  {text.noFile}
                </p>
              )}
            </div>
          </form>

          <div className="name-field">
            <label className="freeze-toggle">
              <input
                type="checkbox"
                checked={career.test}
                disabled={running}
                aria-describedby={id("test-note")}
                onChange={(event) => void setCareer({ test: event.currentTarget.checked })}
              />
              {text.testSave}
            </label>
            <p id={id("test-note")} className="name-hint">
              {text.testNote}
            </p>
          </div>

          <p className="career-count">
            <span>{text.frozen(career.frozen)}</span>
            <button
              type="button"
              disabled={running || career.frozen === 0}
              onClick={() => void clear("unfreeze_all", text.unfrozen)}
            >
              {text.unfreezeAll}
            </button>
          </p>
          <p className="career-count">
            <span>{text.development(career.development)}</span>
            <button
              type="button"
              disabled={running || career.development === 0}
              onClick={() => void clear("normal_development", text.normalAgain)}
            >
              {text.allToNormal}
            </button>
          </p>

          <p className="move-plan ok" role="status" hidden={done === null}>
            {done}
          </p>
        </div>

        {failure !== null && (
          <div className="banner move-error" role="alert">
            {failure}
          </div>
        )}

        <footer className="modal-foot">
          <span className="move-foot-note" />
          <button type="button" disabled={running} onClick={onClose}>
            {text.close}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
