// The Appearance dialog, opened from the settings menu: the interface scale, the table density, the limits and colours
// of the four bands a 1–20 value is coloured by, and whether the accent colour comes from the logo of the user's club.
// Everything applies at once and is kept (see appearance.ts), so the dialog has nothing to save, only Close.

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  DEFAULT_LIMITS,
  DENSITIES,
  LIMIT_RANGE,
  SCALES,
  resetBands,
  setAppearance,
  useAppearance,
  validLimits,
  type Density,
} from "./appearance";
import { intlLocale } from "./i18n";
import { appearanceText as text } from "./labels";
import { useModal } from "./useModal";

/** "125 %" as the language writes a share. */
const percent = new Intl.NumberFormat(intlLocale, { style: "percent" });

const DENSITY_NAMES: Record<Density, string> = {
  compact: text.compact,
  normal: text.normal,
  comfortable: text.comfortable,
};

/** The colour of a band as the window shows it now, as `#rrggbb` for a colour input: its own, or the theme's. */
function bandColour(band: number): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(`--tier-${band + 1}`).trim();
  return /^#[0-9a-f]{6}$/i.test(value) ? value : "#808080";
}

interface AppearanceDialogProps {
  onClose: () => void;
}

export function AppearanceDialog({ onClose }: AppearanceDialogProps) {
  const base = useId();
  const id = (part: string) => `${base}-${part}`;
  const dialog = useRef<HTMLDivElement>(null);
  const scaleSelect = useRef<HTMLSelectElement>(null);
  const looks = useAppearance();
  const { limits } = looks;

  // The limits as typed: one that would not fit between its neighbours stays here, unapplied, until it is left.
  const [drafts, setDrafts] = useState<string[]>(() => limits.map(String));
  useEffect(() => setDrafts(limits.map(String)), [limits]);

  useModal(dialog, true, onClose);

  useEffect(() => {
    scaleSelect.current?.focus();
  }, []);

  const typeLimit = (band: number, typed: string) => {
    setDrafts((now) => now.map((draft, at) => (at === band ? typed : draft)));
    const next = limits.map((limit, at) => (at === band ? Number(typed) : limit));
    if (typed.trim() !== "" && validLimits(next)) {
      setAppearance({ limits: next as [number, number, number] });
    }
  };

  const setColour = (band: number, colour: string) =>
    setAppearance({
      bandColours: looks.bandColours.map((old, at) => (at === band ? colour : old)) as [
        string | null,
        string | null,
        string | null,
        string | null,
      ],
    });

  const asDefault =
    limits.every((limit, at) => limit === DEFAULT_LIMITS[at]) && looks.bandColours.every((colour) => colour === null);
  // The values of each band, for the names of its colour: 1–5, 6–10, 11–15, 16–20 by default.
  const ranges = [0, 1, 2, 3].map((band) => ({
    from: band === 0 ? 1 : limits[band - 1] + 1,
    to: band === 3 ? 20 : limits[band],
  }));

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
        className="modal appearance-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id("title")}
        tabIndex={-1}
      >
        <header className="modal-head">
          <h2 id={id("title")}>{text.title}</h2>
        </header>

        <div className="modal-body">
          <div className="name-field">
            <label htmlFor={id("scale")}>{text.scale}</label>
            <select
              ref={scaleSelect}
              id={id("scale")}
              value={looks.scale}
              onChange={(event) => setAppearance({ scale: Number(event.currentTarget.value) })}
            >
              {SCALES.map((scale) => (
                <option key={scale} value={scale}>
                  {percent.format(scale)}
                </option>
              ))}
            </select>
          </div>

          <div className="name-field">
            <label htmlFor={id("density")}>{text.density}</label>
            <select
              id={id("density")}
              value={looks.density}
              onChange={(event) => setAppearance({ density: event.currentTarget.value as Density })}
            >
              {DENSITIES.map((density) => (
                <option key={density} value={density}>
                  {DENSITY_NAMES[density]}
                </option>
              ))}
            </select>
          </div>

          <div className="name-field" role="group" aria-labelledby={id("bands")}>
            <span id={id("bands")} className="appearance-label">
              {text.bands}
            </span>
            <div className="appearance-bands">
              {ranges.map(({ from, to }, band) => (
                <span key={band} className="appearance-band">
                  <input
                    type="color"
                    value={bandColour(band)}
                    aria-label={text.bandColour(from, to)}
                    title={text.bandColour(from, to)}
                    onChange={(event) => setColour(band, event.currentTarget.value)}
                  />
                  {band < 3 && (
                    <input
                      type="number"
                      className="appearance-limit"
                      min={LIMIT_RANGE.min}
                      max={LIMIT_RANGE.max}
                      step={1}
                      value={drafts[band] ?? ""}
                      aria-label={text.limit(band + 1)}
                      title={text.limit(band + 1)}
                      onChange={(event) => typeLimit(band, event.currentTarget.value)}
                      onBlur={() => setDrafts(limits.map(String))}
                    />
                  )}
                </span>
              ))}
              <button type="button" className="appearance-reset" disabled={asDefault} onClick={resetBands}>
                {text.reset}
              </button>
            </div>
          </div>

          <div className="name-field">
            <label className="freeze-toggle">
              <input
                type="checkbox"
                checked={looks.clubAccent}
                aria-describedby={id("accent-note")}
                onChange={(event) => setAppearance({ clubAccent: event.currentTarget.checked })}
              />
              {text.clubAccent}
            </label>
            <p id={id("accent-note")} className="name-hint">
              {text.clubAccentNote}
            </p>
          </div>

          <div className="name-field">
            <label className="freeze-toggle">
              <input
                type="checkbox"
                checked={looks.clubTheme}
                aria-describedby={id("theme-note")}
                onChange={(event) => setAppearance({ clubTheme: event.currentTarget.checked })}
              />
              {text.clubTheme}
            </label>
            <p id={id("theme-note")} className="name-hint">
              {text.clubThemeNote}
            </p>
          </div>
        </div>

        <footer className="modal-foot">
          <span className="move-foot-note" />
          <button type="button" onClick={onClose}>
            {text.close}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}
