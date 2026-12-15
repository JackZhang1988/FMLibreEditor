// Development speed: the select of the pace a player gains current ability at, at least, for a player (his
// Development tab), a team (its squad tab) or the players of a nation (its national team's profile), and the (i) that
// says how it works. A pace is in hundredths of a point a month, 0 the game's own. Nothing is written at once: while
// the app is connected, a player who has less than his line says is lifted to it, up to his potential, and what the
// game gives counts towards it (see `set_development_speed`, and development.rs in the app). In the Development tab, a
// target sets the pace that takes him to a current ability by a date (see `set_development_target`).

import { useContext, useEffect, useState } from "react";
import {
  dateFromNumber,
  developmentSpeeds,
  isoFromNumber,
  numberFromIso,
  setDevelopmentSpeed,
  setDevelopmentTarget,
} from "./editing";
import { describeError, formatNumber } from "./format";
import { InfoTip } from "./InfoTip";
import { developmentText as text } from "./labels";
import type { FmDate } from "./types";
import { EditorContext } from "./useProfileEditing";

/** The paces offered, the game's own first, as the app takes them: +1, +2, +3 and +5 a month. */
export const DEVELOPMENT_PACES = [0, 100, 200, 300, 500] as const;

/** A pace as a number of points a month, written out in the language's numbers: "2", "1.5". */
export const paceAmount = (pace: number) => formatNumber(pace / 100, { maximumFractionDigits: 2 });

/** A pace as the select names it: "Normal", or "+2 a month". */
export const paceLabel = (pace: number) => (pace === 0 ? text.normal : text.perMonth(paceAmount(pace)));

/** A pace as the tag after a player's name in a squad reads: "+2". */
export const paceTag = (pace: number) => `+${paceAmount(pace)}`;

interface DevelopmentSpeedSelectProps {
  /** The pace shown: 0 for the game's own; null while those it covers have different paces. */
  value: number | null;
  /** The words before it, where they are not "Development speed". */
  label?: string;
  /** Hover text. */
  title: string;
  /** Whether it can do nothing now, as while the game cannot be written to: it is disabled. */
  waiting: boolean;
  /** Whether a change is under way: it is only dimmed (aria-disabled), so that it keeps focus. */
  busy: boolean;
  onChange: (pace: number) => void;
}

/**
 * The words, the select of the paces and the (i). A pace that is none of those offered (one a target set, or one an
 * older version's speed became) is listed as a choice of its own. The note of the (i) opens under the nearest
 * positioned element around it, as wide as it, as the freezing boxes' does.
 */
export function DevelopmentSpeedSelect({
  value,
  label = text.label,
  title,
  waiting,
  busy,
  onChange,
}: DevelopmentSpeedSelectProps) {
  const offered: readonly number[] = DEVELOPMENT_PACES;
  const paces = value === null || offered.includes(value) ? offered : [...offered, value].sort((a, b) => a - b);
  return (
    <>
      <label className="development-speed" data-tip={title}>
        <span>{label}</span>
        <select
          value={value ?? ""}
          disabled={waiting}
          aria-disabled={busy || undefined}
          onChange={(e) => {
            const picked = e.currentTarget.value;
            if (!busy && picked !== "") {
              onChange(Number(picked));
            }
          }}
        >
          {value === null && (
            <option value="" disabled>
              {text.mixed}
            </option>
          )}
          {paces.map((pace) => (
            <option key={pace} value={pace}>
              {paceLabel(pace)}
            </option>
          ))}
        </select>
      </label>
      <InfoTip label={text.info.label} note={text.info.note} />
    </>
  );
}

interface PlayerDevelopmentSpeedProps {
  uid: number;
  /** Changes whenever his profile is read again. */
  reread: unknown;
  /** The game's date, and his potential, for the target; null while they are not known. */
  today: FmDate | null;
  potential: number | null;
}

/**
 * The pace of one player, at the head of his Development tab: asked for whenever his profile is read again, as his
 * team's squad tab may have changed it, and set at once when another is picked. After it, a target: a current ability
 * and a date, from which the app works out the pace that gets him there.
 */
export function PlayerDevelopmentSpeed({ uid, reread, today, potential }: PlayerDevelopmentSpeedProps) {
  const { editable, readOnlyNote, onEdited } = useContext(EditorContext);
  // Null until the app has said.
  const [pace, setPace] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ability, setAbility] = useState("");
  const [by, setBy] = useState("");

  useEffect(() => {
    let current = true;
    developmentSpeeds([uid])
      .then((paces) => current && setPace(paces[uid] ?? 0))
      .catch(() => current && setPace(0));
    return () => {
      current = false;
    };
  }, [uid, reread]);

  const run = async (work: () => Promise<number>) => {
    setBusy(true);
    setError(null);
    try {
      setPace(await work());
      // Nothing in the game has changed, but the squad tab of his club tags him: it reads again.
      onEdited();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };

  const change = (next: number) =>
    run(async () => {
      await setDevelopmentSpeed([uid], next);
      return next;
    });

  const target = Number(ability);
  const date = numberFromIso(by);
  const day = date === null ? null : dateFromNumber(date);
  const ready = ability !== "" && Number.isInteger(target) && target > 0 && day !== null;
  const most = potential !== null && potential > 0 ? Math.min(potential, 200) : 200;
  // The day after the game's: the first a target can be set for.
  const earliest = today === null ? undefined : nextDay(today);

  return (
    <div className="development-line">
      <span className="development-pick">
        <DevelopmentSpeedSelect
          value={pace ?? 0}
          title={editable ? text.title : readOnlyNote}
          waiting={!editable || pace === null}
          busy={busy}
          onChange={(next) => void change(next)}
        />
      </span>
      <form
        className="development-target"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready && !busy && day !== null) {
            void run(() => setDevelopmentTarget(uid, target, day));
          }
        }}
      >
        <span>{text.target.label}</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={most}
          value={ability}
          aria-label={text.target.ability}
          disabled={!editable}
          onChange={(e) => setAbility(e.currentTarget.value)}
        />
        <input
          type="date"
          min={earliest}
          value={by}
          aria-label={text.target.date}
          disabled={!editable}
          onChange={(e) => setBy(e.currentTarget.value)}
        />
        <button type="submit" disabled={!editable || !ready} aria-disabled={busy || undefined} title={text.target.title}>
          {text.target.set}
        </button>
      </form>
      {error && (
        <p className="note error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** The day after `date`, as a date input holds it. */
function nextDay(date: FmDate): string {
  const next = new Date(Date.UTC(date.year, date.month - 1, date.day + 1));
  return isoFromNumber(next.getUTCFullYear() * 10_000 + (next.getUTCMonth() + 1) * 100 + next.getUTCDate());
}
