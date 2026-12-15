// The Medical group of a player's profile: his energy, match sharpness and morale, the box that freezes his energy and
// sharpness, his current injuries, the button that heals them and the one that gives him another; then his bans, and
// the button that lifts them.

import { useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { EditableValue } from "./EditControls";
import { freezeFitness, frozenFitness, healPlayer, injuryKinds, liftBans, wholePercent } from "./editing";
import { describeError, formatDate, formatDateRange, formatNumber, formatPercent } from "./format";
import { InfoTip } from "./InfoTip";
import { InjuryDialog } from "./InjuryDialog";
import { appText, fieldLabel, profileText } from "./labels";
import { Fact } from "./ProfileParts";
import type { Ban, Injury, InjuryKind, PlayerDetails } from "./types";
import { EditorContext, useEditSession } from "./useProfileEditing";

/** A stored percentage (0–10000) as the profile shows it: "87%". The squad table of a club shows them the same way. */
export const percentText = (stored: number) => formatPercent(wholePercent(stored));

/**
 * Energy and match sharpness as whole percentages, morale out of 20, which are inputs while the player
 * is edited, and under them his injuries and his bans.
 */
export function MedicalGroup({ details }: { details: PlayerDetails }) {
  const injured = details.injuries.length > 0;
  const banned = details.bans.length > 0;
  const noInjuries = useRef<HTMLParagraphElement>(null);
  const noBans = useRef<HTMLParagraphElement>(null);
  const wasInjured = useRef(injured);
  const wasBanned = useRef(banned);
  // The kinds of injury the editor can give; none until the app has said, and none where it gives none.
  const [kinds, setKinds] = useState<InjuryKind[]>([]);

  useEffect(() => {
    let current = true;
    injuryKinds()
      .then((found) => current && setKinds(found))
      .catch(() => current && setKinds([]));
    return () => {
      current = false;
    };
  }, [details.uid]);

  const give = kinds.length > 0 && <GiveInjury uid={details.uid} name={details.name} kinds={kinds} />;

  // A heal takes the Heal button, which had focus, away with the list it healed: focus goes to the line that takes
  // their place, so that someone using the keyboard stays in the group. Lifting bans does the same with Lift.
  useEffect(() => {
    if (wasInjured.current && !injured && document.activeElement === document.body) {
      noInjuries.current?.focus();
    }
    wasInjured.current = injured;
  }, [injured]);

  useEffect(() => {
    if (wasBanned.current && !banned && document.activeElement === document.body) {
      noBans.current?.focus();
    }
    wasBanned.current = banned;
  }, [banned]);

  return (
    <section className="profile-group">
      <h3>{profileText.medical}</h3>
      <dl className="stats medical-values">
        <Fact label={fieldLabel("player", "condition")}>
          <EditableValue field="condition">{percentText(details.condition)}</EditableValue>
        </Fact>
        <Fact label={fieldLabel("player", "match_sharpness")}>
          <EditableValue field="match_sharpness">{percentText(details.matchSharpness)}</EditableValue>
        </Fact>
        <Fact label={fieldLabel("player", "jadedness")} title={profileText.jadednessTitle}>
          <EditableValue field="jadedness">{formatNumber(details.jadedness)}</EditableValue>
        </Fact>
        <Fact label={fieldLabel("player", "morale")} title={profileText.moraleTitle}>
          <EditableValue field="morale">{profileText.morale(details.morale)}</EditableValue>
        </Fact>
      </dl>
      <FitnessFreeze details={details} />
      {injured ? (
        <InjuryList uid={details.uid} injuries={details.injuries} give={give} />
      ) : (
        <div className="injuries-none-line">
          <p ref={noInjuries} tabIndex={-1} className="injuries-none">
            {profileText.noInjuries}
          </p>
          {give}
        </div>
      )}
      {banned ? (
        <BanList uid={details.uid} bans={details.bans} />
      ) : (
        <p ref={noBans} tabIndex={-1} className="injuries-none">
          {profileText.noBans}
        </p>
      )}
    </section>
  );
}

/**
 * The box that freezes a player's energy and match sharpness, with what freezing does while it is on. It waits while
 * the game cannot be written to, and says why. Not there while the player is edited: the inputs hold them then.
 */
function FitnessFreeze({ details }: { details: PlayerDetails }) {
  const uid = details.uid;
  const { editable, readOnlyNote, onEdited } = useContext(EditorContext);
  const editing = useEditSession() !== null;
  // Whether they are frozen; null until the app has said.
  const [frozen, setFrozen] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Asked again whenever the profile is read again: the squad tab of his club may have frozen him meanwhile.
  useEffect(() => {
    let current = true;
    frozenFitness()
      .then((players) => current && setFrozen(players.includes(uid)))
      .catch(() => current && setFrozen(false));
    return () => {
      current = false;
    };
  }, [uid, details]);

  if (editing || frozen === null) {
    return null;
  }

  const freeze = async (on: boolean) => {
    setError(null);
    try {
      setFrozen((await freezeFitness(uid, on)).includes(uid));
      // Nothing in the game has changed, but the squad tab of his club says who is frozen: it reads again.
      onEdited();
    } catch (e) {
      setError(describeError(e));
    }
  };

  return (
    <div className="fitness-freeze">
      <div className="freeze-line">
        <label className="freeze-toggle" data-tip={editable ? profileText.freezeFitnessNote : readOnlyNote}>
          <input
            type="checkbox"
            checked={frozen}
            disabled={!editable}
            onChange={(e) => void freeze(e.currentTarget.checked)}
          />
          <span>{profileText.freezeFitness}</span>
        </label>
        <InfoTip label={appText.freezeInfo.label} note={appText.freezeInfo.note} />
      </div>
      {frozen && <p className="note">{profileText.freezeFitnessNote}</p>}
      {error && (
        <p className="note error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * The bans a player has, each with how many matches he still misses and when it began, and the Lift button for all of
 * them. Like healing, lifting asks no question: it is logged like any change, and undone from the Changes view.
 */
function BanList({ uid, bans }: { uid: number; bans: Ban[] }) {
  const { editable, readOnlyNote, onEdited } = useContext(EditorContext);
  const [lifting, setLifting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // After lifting the button stays busy until the profile has read the game again, which gives a new list.
  useEffect(() => {
    setLifting(false);
  }, [bans]);

  const lift = async () => {
    // While lifting is under way the button is only dimmed (aria-disabled), not disabled: a disabled button loses focus.
    if (lifting) {
      return;
    }
    setLifting(true);
    setError(null);
    try {
      await liftBans(uid);
      // The game has changed: the lists, the profile and the change log read it again.
      onEdited();
    } catch (e) {
      if (alive.current) {
        setError(describeError(e));
        setLifting(false);
      }
    }
  };

  return (
    <div className="injuries">
      <div className="injuries-head">
        <h4>{fieldLabel("player", "bans")}</h4>
        <button
          type="button"
          className="heal-toggle"
          disabled={!editable}
          aria-disabled={lifting || undefined}
          aria-busy={lifting || undefined}
          data-tip={editable ? profileText.liftBansTitle : readOnlyNote}
          onClick={() => void lift()}
        >
          {profileText.liftBans}
        </button>
      </div>
      {error !== null && (
        <p className="heal-error" role="alert">
          {error}
        </p>
      )}
      <ul className="injury-list">
        {bans.map((ban, index) => (
          <li key={index}>
            <span className="injury-name">{profileText.banMatches(ban.matches)}</span>
            {ban.started && <span className="injury-dates">{profileText.banStarted(formatDate(ban.started))}</span>}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The button that gives the player an injury, and the small dialog it opens (see `InjuryDialog`): only there while
 * the app offers kinds to give. Like healing, it is logged like any change, and undone from the Changes view.
 */
function GiveInjury({ uid, name, kinds }: { uid: number; name: string; kinds: InjuryKind[] }) {
  const { editable, readOnlyNote, onEdited } = useContext(EditorContext);
  const [open, setOpen] = useState(false);
  const button = useRef<HTMLButtonElement>(null);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="heal-toggle"
        disabled={!editable}
        data-tip={editable ? profileText.giveInjuryTitle : readOnlyNote}
        onClick={() => setOpen(true)}
      >
        {profileText.giveInjury}
      </button>
      {open && (
        <InjuryDialog
          uid={uid}
          name={name}
          kinds={kinds}
          onGiven={onEdited}
          onClose={() => {
            setOpen(false);
            button.current?.focus();
          }}
        />
      )}
    </>
  );
}

/** When an injury began and when he is expected back, as one line; nothing for an injury the game gave no dates for. */
function injuryDates({ started, backSoonest, backLatest }: Injury): string {
  return [
    started && profileText.injuryStarted(formatDate(started)),
    (backSoonest || backLatest) && profileText.injuryBack(formatDateRange(backSoonest, backLatest)),
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The injuries a player has, each with its name and dates, and the Heal button for all of them. Healing asks no
 * question: it is logged like any change, and undone from the Changes view. Only there while he has an injury, so the
 * state of a heal goes with the list that was healed.
 */
function InjuryList({ uid, injuries, give }: { uid: number; injuries: Injury[]; give: ReactNode }) {
  const { editable, readOnlyNote, onEdited } = useContext(EditorContext);
  const [healing, setHealing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // After a heal the button stays busy until the profile has read the game again, which gives a new list: pressed in
  // between, it would only heal what is healed already.
  useEffect(() => {
    setHealing(false);
  }, [injuries]);

  const heal = async () => {
    // While a heal is under way the button is only dimmed (aria-disabled), not disabled: a disabled button loses focus.
    if (healing) {
      return;
    }
    setHealing(true);
    setError(null);
    try {
      await healPlayer(uid);
      // The game has changed: the lists, the profile and the change log read it again.
      onEdited();
    } catch (e) {
      if (alive.current) {
        setError(describeError(e));
        setHealing(false);
      }
    }
  };

  return (
    <div className="injuries">
      <div className="injuries-head">
        <h4>{fieldLabel("player", "injuries")}</h4>
        <span className="injuries-actions">
          <button
            type="button"
            className="heal-toggle"
            disabled={!editable}
            aria-disabled={healing || undefined}
            aria-busy={healing || undefined}
            data-tip={editable ? profileText.healTitle : readOnlyNote}
            onClick={() => void heal()}
          >
            {profileText.heal}
          </button>
          {give}
        </span>
      </div>
      {error !== null && (
        <p className="heal-error" role="alert">
          {error}
        </p>
      )}
      <ul className="injury-list">
        {injuries.map((injury, index) => {
          const dates = injuryDates(injury);
          return (
            <li key={index}>
              <span className="injury-name">{injury.name ?? profileText.unknownInjury}</span>
              {dates && <span className="injury-dates">{dates}</span>}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
