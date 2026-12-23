// The Squad tab of a club's profile: the players of each of its teams with the values a squad screen shows, the actions
// on a whole team (Team at its best, Destroy after a question, and the single actions in a menu: heal everyone, lift
// every ban, give everyone the best morale, rest everyone and more; the user picks which of them are buttons), the
// boxes that freeze the whole team, and the captains. What it writes is logged like any change, and undone from the
// Changes view, or at once from the line under the buttons. A player's name opens his profile over the squad, which
// stays as it was behind it.

import { useContext, useEffect, useMemo, useRef, useState, type ReactNode, type Ref, type RefObject } from "react";
import { Ability } from "./Ability";
import { BatchTraitsDialog } from "./BatchTraitsDialog";
import { CaptainMenu } from "./CaptainMenu";
import { DestroyDialog } from "./DestroyDialog";
import { DevelopmentSpeedSelect, paceAmount, paceTag } from "./DevelopmentSpeed";
import {
  batchTraitsTeam,
  boostTeam,
  changeLog,
  clubSquads,
  freezeTeam,
  matchDay,
  setCaptain,
  setDevelopmentSpeed,
  teamAction,
  undoBatch,
  undoChange,
} from "./editing";
import { describeError, formatDate, formatNumber } from "./format";
import { TacticsDialog } from "./TacticsDialog";
import { intlLocale } from "./i18n";
import { InfoTip } from "./InfoTip";
import {
  appText,
  developmentText,
  fieldLabel,
  homeText,
  massEditText,
  positionLabel,
  profileText,
  squadText as text,
  swapNote,
  teamLabel,
} from "./labels";
import { undoFailureLines } from "./massDraft";
import { percentText } from "./MedicalGroup";
import { PlayerDialog } from "./PlayerProfile";
import { AbilityChange, useEarlierAbilities } from "./PlayerProgress";
import type { Loaded, PanelIds } from "./ProfileParts";
import { SkeletonRows } from "./Skeleton";
import { SortHeader } from "./SortHeader";
import { TeamActionMenu, type MenuAction } from "./TeamActionMenu";
import { TeamButtonsDialog } from "./TeamButtonsDialog";
import { useTeamButtons, type TeamButton } from "./teamButtons";
import type {
  BatchUndo,
  CaptainRole,
  ClubTeam,
  EarlierAbility,
  FreezeKind,
  LoggedChange,
  MassReport,
  MatchDay,
  SquadPlayer,
  SquadSort,
  TeamAction,
} from "./types";
import { EditorContext, ProfileSlotContext } from "./useProfileEditing";

/**
 * The club's teams with their players, read again whenever `version` changes: the game data was read or written. Like
 * `useProfileDetails`, but through the squad command, with a failure worded in the language of the window.
 */
function useSquads(club: number, version: number): Loaded<ClubTeam[]> | null {
  const [loaded, setLoaded] = useState<Loaded<ClubTeam[]> | null>(null);

  useEffect(() => {
    let cancelled = false;
    clubSquads(club).then(
      (details) => {
        if (!cancelled) {
          setLoaded({ details });
        }
      },
      (e) => {
        if (!cancelled) {
          setLoaded({ error: describeError(e) });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [club, version]);

  return loaded;
}

/** How the table is sorted. */
interface SquadOrder {
  by: SquadSort;
  ascending: boolean;
}

/** What the table is in until a column header is clicked: the best players first. */
const DEFAULT_ORDER: SquadOrder = { by: "currentAbility", ascending: false };

/** The rows and columns of the table's skeleton while the squad is read: a first team's worth, the main columns. */
const SKELETON_ROWS = 18;
const SKELETON_COLUMNS = 8;

/** The columns whose first click sorts from A to Z or from the goalkeepers; the numbers start with the highest. */
const FIRST_ASCENDING: ReadonlySet<SquadSort> = new Set<SquadSort>(["name", "position"]);

/** Goalkeepers first, then the defence, the midfield and the attack: the order a squad list reads in. */
const POSITION_ORDER: readonly string[] = [
  "gk", "sw", "dl", "dc", "dr", "wbl", "wbr", "dm", "ml", "mc", "mr", "aml", "amc", "amr", "st",
];

const collator = new Intl.Collator(intlLocale);

/** What the player is sorted by in the column `by`; null for what the game does not give: no age, no position. */
function sortValue(player: SquadPlayer, by: SquadSort): string | number | null {
  switch (by) {
    case "name":
      return player.name;
    case "position": {
      const at = POSITION_ORDER.indexOf(player.positions[0]);
      return at < 0 ? null : at;
    }
    case "age":
      return player.age;
    case "currentAbility":
      return player.currentAbility;
    case "potentialAbility":
      return player.potentialAbility;
    case "condition":
      return player.condition;
    case "matchSharpness":
      return player.matchSharpness;
    case "jadedness":
      return player.jadedness;
    case "morale":
      return player.morale;
    case "cohesion":
      return player.cohesion;
    case "tactics":
      return player.tactics;
  }
}

/** The players in the order `order` asks for; equals keep the best players first, then the names in order. */
function sorted(players: readonly SquadPlayer[], { by, ascending }: SquadOrder): SquadPlayer[] {
  return [...players].sort((a, b) => {
    const x = sortValue(a, by);
    const y = sortValue(b, by);
    if (x === null || y === null) {
      // What is not known goes last, whichever way the table is sorted.
      if (x !== y) {
        return x === null ? 1 : -1;
      }
    } else if (x !== y) {
      const order = typeof x === "string" ? collator.compare(x, String(y)) : x - Number(y);
      return ascending ? order : -order;
    }
    return b.currentAbility - a.currentAbility || collator.compare(a.name, b.name);
  });
}

/** What Team at its best and Destroy do, in order, as the app's `AT_ITS_BEST` and `DESTROY`. */
const STEPS: Partial<Record<TeamAction, readonly TeamAction[]>> = {
  atItsBest: ["heal", "inspire", "refresh", "maxCohesion", "maxTactics"],
  destroy: ["demoralize", "exhaust", "minCohesion", "minTactics"],
};

/** Whether the two are the same team: `index` alone is its place among its own club's teams (see `ClubTeam`). */
const sameTeam = (a: ClubTeam, b: ClubTeam) => a.clubUid === b.clubUid && a.index === b.index;

/** The role the player holds in the team, if any. */
function roleOf(team: ClubTeam, uid: number): CaptainRole | null {
  return team.captain === uid ? "captain" : team.viceCaptain === uid ? "viceCaptain" : null;
}

/** The field of the club that names each role (see `fieldLabel`). */
const ROLE_FIELD: Record<CaptainRole, string> = { captain: "captain", viceCaptain: "vice_captain" };

/** Takes back what a result says was written. */
export type Undo = () => Promise<BatchUndo>;

/**
 * What an action, a captaincy or an undo came to, for the line under the buttons. It is shown under the team it was
 * made to only.
 */
export interface Result {
  /** The team's place among the teams the squad shows. */
  team: number;
  message: string;
  /** Whether the message is why it did not happen. */
  failed: boolean;
  /** Under the message: what the game refused, as lines of text. */
  problems: string[];
  /** Null for what there is nothing to take back, or what was taken back already. */
  undo: Undo | null;
  /** Whether it says that the team is boosted: it goes once nobody in the team is, as the game's day is over. */
  boost?: boolean;
}

/** Most refusals the line under the buttons lists. */
const PROBLEMS_SHOWN = 5;

/** The changes of a team action the game refused: whose and why; the first few, then how many more. */
export function refusalLines(failed: MassReport["failed"]): string[] {
  const lines = failed.slice(0, PROBLEMS_SHOWN).map(({ name, error }) => text.refused(name, describeError(error)));
  return failed.length > PROBLEMS_SHOWN ? [...lines, massEditText.more(failed.length - PROBLEMS_SHOWN)] : lines;
}

/** What freezing or unfreezing `kind` for a whole team came to, by how many players it froze or unfroze now. */
export function freezeMessage(kind: FreezeKind, on: boolean): (count: number) => string {
  switch (kind) {
    case "attributes":
      return on ? text.frozeAttributes : text.unfrozeAttributes;
    case "fitness":
      return on ? text.frozeFitness : text.unfrozeFitness;
    case "positions":
      return on ? text.frozePositions : text.unfrozePositions;
  }
}

/** What a captaincy came to: who took the role and, when the two captains swapped, what became of the other. */
function captainMessage(role: CaptainRole, player: string, captaincy: LoggedChange["captaincy"]): string {
  const taken = (role === "captain" ? text.nowCaptain : text.nowViceCaptain)(captaincy?.to ?? player);
  return captaincy?.swapped ? `${taken} · ${swapNote(role, captaincy.from)}` : taken;
}

interface SquadTabProps {
  clubUid: number;
  /** The club's name, which Destroy's question names. */
  clubName: string;
  /** Changes when the game data is read again, so the squad is too. */
  version: number;
  /** The tab it is the panel of, in a club's profile. Without one it is a part of a page, named by `label`. */
  panel?: PanelIds;
  label?: string;
  /** Shown between the team's summary and its actions: what stands out in the shown team (see `MyClub`). */
  overview?: (team: ClubTeam, tools: OverviewTools) => ReactNode;
  /** Shown at the end of the row of the team's actions: what reads the squad's teams, the shown one among them. */
  tools?: (teams: readonly ClubTeam[], team: ClubTeam) => ReactNode;
  /** An additional club-wide view beside the teams, as on My club. */
  extraView?: { label: string; content: ReactNode };
}

/** Players the table lists alone, picked over it (see `MyClub`): by what picked them, a card's title, and UIDs. */
export interface ListedPlayers {
  title: string;
  uids: readonly number[];
}

/** What the overview over the table can do with the squad. */
export interface OverviewTools {
  /** Opens a player's profile over the squad, as his name in the table does; `from` takes focus back once closed. */
  open: (player: SquadPlayer, from: HTMLElement) => void;
  /** The players the table lists alone; null while it lists everyone. */
  listed: ListedPlayers | null;
  /** Lists only these players in the table, or everyone again (null). */
  onList: (list: ListedPlayers | null) => void;
}

/** The squad of the club `clubUid`: a switch between its teams, the team's summary and actions, and its table. */
export function SquadTab({ clubUid, clubName, version, panel, label, overview, tools, extraView }: SquadTabProps) {
  const { editable, onEdited } = useContext(EditorContext);
  const loaded = useSquads(clubUid, version);
  // The team Destroy's question is up for.
  const [destroying, setDestroying] = useState<ClubTeam | null>(null);
  const wasDestroying = useRef(false);
  // The actions' buttons in the row, and the More actions button, whose menu holds the others: a dialog an action
  // opened gives focus back to its button, or to More actions where the action is in the menu.
  const actionButtons = useRef(new Map<TeamButton, HTMLButtonElement>());
  const moreButton = useRef<HTMLButtonElement>(null);
  const focusBack = (action: TeamButton) => (actionButtons.current.get(action) ?? moreButton.current)?.focus();
  // Whether the Batch traits dialog is up.
  const [batchTraitsOpen, setBatchTraitsOpen] = useState(false);
  const wasBatchTraitsOpen = useRef(false);
  // The team the Set tactics dialog is up for.
  const [tacticsTeam, setTacticsTeam] = useState<ClubTeam | null>(null);
  const wasTactics = useRef(false);
  // The team that is shown, by its place among those the squad shows: the club's own, then its linked teams.
  const [teamSlot, setTeamSlot] = useState(0);
  const [extraSelected, setExtraSelected] = useState(false);
  const showingExtra = extraView !== undefined && extraSelected;
  const [order, setOrder] = useState(DEFAULT_ORDER);
  // The players the table lists alone, picked over it, with the team they were picked in.
  const [listing, setListing] = useState<{ team: string; list: ListedPlayers } | null>(null);
  // Whether a write is under way, or done and waiting for the squad to be read again.
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const alive = useRef(true);
  const resultBox = useRef<HTMLDivElement>(null);
  // Set while a write may take the button that has focus out of play.
  const refocus = useRef(false);
  // The player whose profile is up over the squad, and the name that opened it.
  const [shown, setShown] = useState<SquadPlayer | null>(null);
  const opener = useRef<HTMLElement | null>(null);
  const wasShown = useRef(false);

  const teams = loaded?.details;
  // A team that is no longer there (the game changed) gives way to the first one.
  const team = teams?.[teamSlot] ?? teams?.[0];
  const slot = teams && team ? teams.indexOf(team) : 0;
  const teamKey = team ? `${team.clubUid}:${team.index}` : "";
  // Another team ends what was listed.
  const listed = listing !== null && listing.team === teamKey ? listing.list : null;
  const players = useMemo(() => {
    const all = team ? sorted(team.players, order) : [];
    return listed ? all.filter((player) => listed.uids.includes(player.uid)) : all;
  }, [team, order, listed]);
  // What each of them was at the record the app compares with, where it keeps records of the career.
  const earlier = useEarlierAbilities(team?.players.map((player) => player.uid) ?? [], version);
  const shownResult =
    result !== null && team && result.team === slot && !(result.boost && !team.players.some((p) => p.boosted))
      ? result
      : null;

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // A write stays busy until the squad has been read again, which gives new rows: pressed in between, the buttons would
  // work from numbers that are out of date.
  useEffect(() => {
    setBusy(false);
  }, [loaded]);

  // Once his profile is closed, focus goes back to the name that opened it, if the squad still has him. Doing it
  // earlier, with the dialog still up, would only make the dialog take focus back.
  useEffect(() => {
    if (wasShown.current && shown === null && opener.current?.isConnected) {
      opener.current.focus();
    }
    wasShown.current = shown !== null;
  }, [shown]);

  // So does Destroy's question, to its button, whichever the answer.
  useEffect(() => {
    if (wasDestroying.current && destroying === null) {
      focusBack("destroy");
    }
    wasDestroying.current = destroying !== null;
  }, [destroying]);

  // And so does the Batch traits dialog, to its button or More actions, whether it applied or was closed.
  useEffect(() => {
    if (wasBatchTraitsOpen.current && !batchTraitsOpen) {
      focusBack("batchTraits");
    }
    wasBatchTraitsOpen.current = batchTraitsOpen;
  }, [batchTraitsOpen]);

  // And the Set tactics dialog too.
  useEffect(() => {
    if (wasTactics.current && tacticsTeam === null) {
      focusBack("setTactics");
    }
    wasTactics.current = tacticsTeam !== null;
  }, [tacticsTeam]);

  // A write can take the button that had focus out of play: Heal all once nobody is injured, Undo once it is done.
  // Focus then goes to the line under the buttons, so that someone using the keyboard stays in the tab.
  useEffect(() => {
    if (busy || !refocus.current) {
      return;
    }
    refocus.current = false;
    const focused = document.activeElement;
    if (!(focused instanceof HTMLElement) || focused === document.body || focused.matches(":disabled")) {
      resultBox.current?.focus();
    }
  });

  /** Writes for the team `forTeam`: busy until the squad is read again, with the result shown under its buttons. */
  const write = async (forTeam: number, task: () => Promise<Result>) => {
    if (busy) {
      return;
    }
    setBusy(true);
    refocus.current = true;
    try {
      const done = await task();
      if (alive.current) {
        setResult(done);
      }
      // The game has changed: the lists, the profile and the change log read it again, and so does the squad.
      onEdited();
    } catch (e) {
      if (alive.current) {
        setResult({ team: forTeam, message: describeError(e), failed: true, problems: [], undo: null });
        setBusy(false);
      }
    }
  };

  // Each writes to the shown team, as a team of the club it belongs to: a linked team's is not the club of the squad.
  const act = (target: ClubTeam, action: TeamAction) =>
    write(slot, async () => {
      const report = await teamAction(target.clubUid, target.index, action);
      // Whether the step `step` ran: the action itself, or a step of Team at its best or Destroy that was not skipped.
      const ran = (step: TeamAction) =>
        action === step ||
        (STEPS[action]?.includes(step) === true && !report.skipped.some((skipped) => skipped.action === step));
      // Cohesion leaves out the players who have no entry for the club yet, and tactics the history of those who do
      // not train; each says how many.
      const without =
        ran("maxCohesion") || ran("minCohesion")
          ? target.players.filter((player) => player.cohesion === null).length
          : 0;
      const untrained =
        ran("maxTactics") || ran("minTactics")
          ? target.players.filter((player) => player.playsHere && player.tactics !== null && !player.trains).length
          : 0;
      const skipped = report.skipped.map((step) => text.atItsBestSkipped(stepName(step.action), describeError(step.reason)));
      const notes = [
        text.written(report.applied),
        without > 0 ? text.cohesionWithout(without) : null,
        untrained > 0 ? text.tacticsUntrained(untrained) : null,
      ];
      return {
        team: slot,
        message: notes.filter((note) => note !== null).join(" · "),
        failed: false,
        problems: [...skipped, ...refusalLines(report.failed)],
        // An action that wrote nothing has nothing to take back.
        undo: report.applied > 0 ? () => undoBatch(report.batch) : null,
      };
    });

  const batchTraits = (target: ClubTeam, addTraits: number[], removeTraits: number[]) =>
    write(slot, async () => {
      const report = await batchTraitsTeam(target.clubUid, target.index, addTraits, removeTraits);
      return {
        team: slot,
        message: text.written(report.applied),
        failed: false,
        problems: refusalLines(report.failed),
        undo: report.applied > 0 ? () => undoBatch(report.batch) : null,
      };
    });

  // Freezing writes nothing to the game itself, but the squad is read again all the same, for its rows to say so.
  const freeze = (target: ClubTeam, kind: FreezeKind, on: boolean) =>
    write(slot, async () => {
      const done = await freezeTeam(target.clubUid, target.index, kind, on);
      return {
        team: slot,
        message: freezeMessage(kind, on)(done.changed),
        failed: false,
        problems: refusalLines(done.failed),
        undo: null,
      };
    });

  // A boost writes the best values at once; the app puts back what was there once the game's day is over, or now.
  const boost = (target: ClubTeam, on: boolean) =>
    write(slot, async () => {
      const done = await boostTeam(target.clubUid, target.index, on);
      return {
        team: slot,
        message: (on ? text.boostDone : text.boostPutBack)(done.changed),
        failed: false,
        problems: refusalLines(done.failed),
        undo: null,
        boost: on,
      };
    });

  // A development pace writes nothing now either: the squad is read again for its rows to say so.
  const develop = (target: ClubTeam, pace: number) =>
    write(slot, async () => {
      const count = await setDevelopmentSpeed(target.players.map((player) => player.uid), pace);
      return {
        team: slot,
        message: pace === 0 ? developmentText.normalAgain(count) : developmentText.set(count, paceAmount(pace)),
        failed: false,
        problems: [],
        undo: null,
      };
    });

  const undo = (forTeam: number, take: Undo) =>
    write(forTeam, async () => {
      const done = await take();
      // The log names the players behind the changes that could not be taken back.
      const log = done.failed.length > 0 ? await changeLog().catch(() => []) : [];
      return {
        team: forTeam,
        message: massEditText.undone(done.undone),
        failed: false,
        problems: undoFailureLines(done.failed, log),
        undo: null,
      };
    });

  const makeCaptain = (target: ClubTeam, role: CaptainRole, player: SquadPlayer) =>
    write(slot, async () => {
      const change = await setCaptain(target.clubUid, target.index, role, player.uid);
      return {
        team: slot,
        message: captainMessage(role, player.name, change.captaincy),
        failed: false,
        problems: [],
        undo: async () => {
          await undoChange(change.id);
          return { undone: 1, failed: [] };
        },
      };
    });

  const sortBy = (by: SquadSort) =>
    setOrder({ by, ascending: order.by === by ? !order.ascending : FIRST_ASCENDING.has(by) });
  const sortHeader = (by: SquadSort, className?: string) => (
    <SortHeader
      by={by}
      order={order}
      onSort={sortBy}
      label={text.columns[by]}
      title={text.sortBy(text.sortNames[by])}
      className={className}
    />
  );

  return (
    <div
      className="squad-tab"
      role={panel ? "tabpanel" : "region"}
      id={panel?.id}
      aria-labelledby={panel?.labelledBy}
      aria-label={panel ? undefined : label}
      aria-busy={loaded === null || undefined}
    >
      {loaded === null && (
        <>
          <SkeletonRows rows={SKELETON_ROWS} columns={SKELETON_COLUMNS} />
          <p className="profile-status sr-only" role="status">
            {text.loading}
          </p>
        </>
      )}
      {loaded?.error !== undefined && (
        <div className="banner" role="alert">
          {loaded.error}
        </div>
      )}
      {teams && (team || extraView) && (
        <div className="squad-summary">
          <div className="squad-teams" role="group" aria-label={text.teamsLabel}>
            {teams.map((candidate, index) => (
              <button
                key={`${candidate.clubUid}:${candidate.index}`}
                type="button"
                aria-pressed={!showingExtra && team !== undefined && sameTeam(candidate, team)}
                onClick={() => {
                  setExtraSelected(false);
                  setTeamSlot(index);
                  setListing(null);
                }}
              >
                {teamLabel(candidate)}
              </button>
            ))}
            {extraView && (
              <button type="button" aria-pressed={showingExtra} onClick={() => setExtraSelected(true)}>
                {extraView.label}
              </button>
            )}
          </div>
          {team && !showingExtra && <TeamSummary team={team} />}
        </div>
      )}
      {showingExtra && extraView.content}
      {!showingExtra && teams?.length === 0 && <p className="empty">{text.noTeams}</p>}

      {teams && team && !showingExtra && (
        <>
          {overview?.(team, {
            open: (player, from) => {
              opener.current = from;
              setShown(player);
            },
            listed,
            onList: (list) => setListing(list && { team: teamKey, list }),
          })}

          <div className="squad-actions">
            <TeamActions
              team={team}
              editable={editable}
              busy={busy}
              onAction={(action) => void act(team, action)}
              onTactics={() => setTacticsTeam(team)}
              onDestroy={() => setDestroying(team)}
              buttonsRef={actionButtons}
              onBatchTraits={() => setBatchTraitsOpen(true)}
              moreRef={moreButton}
            />
            {/* What the actions cover, for whoever asks: not a line that is always there. */}
            <InfoTip label={appText.moreInfo} note={text.hint} />
            {tools?.(teams, team)}
          </div>

          <div className="squad-actions">
            <TeamFreezes
              team={team}
              editable={editable}
              busy={busy}
              onFreeze={(kind, on) => void freeze(team, kind, on)}
              onBoost={(on) => void boost(team, on)}
              onDevelopment={(speed) => void develop(team, speed)}
              version={version}
            />
          </div>

          <ResultLine
            ref={resultBox}
            result={shownResult}
            busy={busy}
            onUndo={(take) => void undo(slot, take)}
          />

          {overview && (
            <div className="squad-listed" aria-live="polite">
              {listed && (
                <>
                  <p>{homeText.cards.listed(listed.title, players.length)}</p>
                  <button type="button" onClick={() => setListing(null)}>
                    {homeText.cards.showAll}
                  </button>
                </>
              )}
            </div>
          )}

          <div className="squad-table-wrap">
            <table className="grid squad-grid" aria-label={text.tableLabel(teamLabel(team))}>
              <thead>
                <tr>
                  {sortHeader("name", "col-name")}
                  {sortHeader("position")}
                  {sortHeader("age", "num")}
                  {sortHeader("currentAbility", "num")}
                  {sortHeader("potentialAbility", "num")}
                  {sortHeader("condition", "num")}
                  {sortHeader("matchSharpness", "num")}
                  {sortHeader("jadedness", "num")}
                  {sortHeader("morale", "num")}
                  {sortHeader("cohesion", "num")}
                  {sortHeader("tactics", "num")}
                  <th className="col-actions">
                    <span className="sr-only">{text.columns.actions}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {players.map((player) => (
                  <SquadRow
                    key={player.uid}
                    player={player}
                    role={roleOf(team, player.uid)}
                    editable={editable}
                    busy={busy}
                    onCaptain={(role) => void makeCaptain(team, role, player)}
                    onOpen={(from) => {
                      opener.current = from;
                      setShown(player);
                    }}
                    earlier={earlier.get(player.uid)}
                  />
                ))}
              </tbody>
            </table>
            {players.length === 0 && <p className="empty">{text.empty}</p>}
          </div>
        </>
      )}

      {shown && <PlayerDialog player={shown} version={version} onClose={() => setShown(null)} />}
      {tacticsTeam && (
        <TacticsDialog
          clubUid={clubUid}
          clubName={clubName}
          team={tacticsTeam}
          onApplied={(report) => {
            const untrained = tacticsTeam.players.filter(
              (player) => player.playsHere && player.tactics !== null && !player.trains,
            ).length;
            const notes = [
              text.written(report.applied),
              untrained > 0 ? text.tacticsUntrained(untrained) : null,
            ];
            setResult({
              team: slot,
              message: notes.filter((n) => n !== null).join(" · "),
              failed: false,
              problems: refusalLines(report.failed),
              undo: report.applied > 0 ? () => undoBatch(report.batch) : null,
            });
            onEdited();
          }}
          onClose={() => setTacticsTeam(null)}
        />
      )}
      {destroying && (
        <DestroyDialog
          club={clubName}
          team={destroying}
          onConfirm={() => {
            setDestroying(null);
            void act(destroying, "destroy");
          }}
          onClose={() => setDestroying(null)}
        />
      )}

      {batchTraitsOpen && team && (
        <BatchTraitsDialog
          team={team}
          busy={busy}
          onApply={async (addTraits, removeTraits) => {
            await batchTraits(team, addTraits, removeTraits);
            setBatchTraitsOpen(false);
          }}
          onClose={() => setBatchTraitsOpen(false)}
        />
      )}
    </div>
  );
}

interface TeamSummaryProps {
  team: ClubTeam;
}

/**
 * How many players the shown team lists, their average age, the average
 * energy and morale of those who play for it, and who its captains are.
 */
function TeamSummary({ team }: TeamSummaryProps) {
  const ages = team.players.flatMap((player) => (player.age === null ? [] : [player.age]));
  const average = ages.length > 0 ? ages.reduce((sum, age) => sum + age, 0) / ages.length : null;
  // Energy and morale are those of the players who play for the team.
  const here = team.players.filter((player) => player.playsHere);
  const mean = (value: (player: SquadPlayer) => number) =>
    here.reduce((sum, player) => sum + value(player), 0) / here.length;
  const oneDecimal = { minimumFractionDigits: 1, maximumFractionDigits: 1 };
  const summary = [
    text.players(team.players.length),
    average !== null && text.averageAge(formatNumber(average, oneDecimal)),
    here.length > 0 && text.averageEnergy(percentText(mean((player) => player.condition))),
    here.length > 0 && text.averageMorale(formatNumber(mean((player) => player.morale), oneDecimal)),
  ]
    .filter(Boolean)
    .join(" · ");
  // A captain the team's list does not have (the game may name one who has left) is told by his UID.
  const nameOf = (uid: number | null) =>
    uid === null
      ? profileText.none
      : (team.players.find((player) => player.uid === uid)?.name ?? `${profileText.uid} ${uid}`);

  return (
    <>
      <p className="squad-count">{summary}</p>
      <p className="squad-captains">{text.captains(nameOf(team.captain), nameOf(team.viceCaptain))}</p>
    </>
  );
}

/** The name of a step of Team at its best or Destroy, for one it left out: its button's, or Destroy's for it. */
export function stepName(action: TeamAction): string {
  switch (action) {
    case "heal":
      return text.healAll(0);
    case "inspire":
      return text.inspireAll;
    case "refresh":
      return text.refreshAll;
    case "maxCohesion":
      return text.maxCohesion;
    case "maxTactics":
      return text.maxTactics;
    case "demoralize":
    case "exhaust":
    case "minCohesion":
    case "minTactics":
      return text.destroySteps[action];
    default:
      return action;
  }
}

interface TeamActionsProps {
  team: ClubTeam;
  /** Whether the game can be written to. */
  editable: boolean;
  /** Whether a write is under way. */
  busy: boolean;
  onAction: (action: TeamAction) => void;
  /** Opens the Set tactics dialog for the shown team. */
  onTactics: () => void;
  /** Destroy asks first: this opens its question. */
  onDestroy: () => void;
  /** The actions' buttons in the row, by action: the one that opened a dialog takes focus back once it is closed. */
  buttonsRef: RefObject<Map<TeamButton, HTMLButtonElement>>;
  /** Opens the batch traits dialog for the shown team. */
  onBatchTraits: () => void;
  /**
   * The More actions button, which takes focus back once a dialog one of its items opened is closed: Set tactics, Batch
   * traits or Destroy's question where they are not buttons, and Choose buttons.
   */
  moreRef: RefObject<HTMLButtonElement | null>;
}

/**
 * Team at its best (Heal all, Inspire all, Refresh all, Max cohesion and Max tactics in one go), the More actions menu
 * with each action on its own (those five, Lift bans and Max attributes), then Set tactics and Batch traits, which open
 * their dialogs, and Destroy in red, for the shown team: three buttons by the app's own choice, which fit one line in
 * every language. The user picks which actions are buttons with Choose buttons at the end of the menu (see
 * `teamButtons.ts`): those stand in the row in the dialog's order, Destroy after More actions as ever, and the row
 * wraps when they are more than a line holds; the menu keeps the others. Heal all and Lift bans say how many players
 * are injured or banned and wait until somebody is, Max cohesion until somebody's cohesion can be read and Max tactics
 * and Set tactics until somebody's familiarity with the tactic can; every one waits while the game cannot be written
 * to, and says why, as a button or as an item of the menu.
 */
function TeamActions({
  team,
  editable,
  busy,
  onAction,
  onTactics,
  onDestroy,
  buttonsRef,
  onBatchTraits,
  moreRef,
}: TeamActionsProps) {
  const { readOnlyNote } = useContext(EditorContext);
  const chosen = useTeamButtons();
  // Whether the Choose buttons dialog is up; once it closes, focus goes back to More actions, which opened it.
  const [choosing, setChoosing] = useState(false);
  const wasChoosing = useRef(false);
  useEffect(() => {
    if (wasChoosing.current && !choosing) {
      moreRef.current?.focus();
    }
    wasChoosing.current = choosing;
  }, [choosing, moreRef]);
  const injured = team.players.filter((player) => player.injuries > 0).length;
  const banned = team.players.filter((player) => player.bans > 0).length;
  // Those whose cohesion with the club the editor can read, and so set.
  const cohesive = team.players.filter((player) => player.cohesion !== null).length;
  // Those who play here and whose familiarity with the team's tactic the editor can read, and so set.
  const tactical = team.players.filter((player) => player.playsHere && player.tactics !== null).length;
  const empty = team.players.length === 0;
  // What a button's hover text says: why it waits, or else what it does.
  const hover = (does: string, waiting: string | null) => (!editable ? readOnlyNote : (waiting ?? does));
  const single = (action: TeamButton, label: string, does: string, waiting: string | null): MenuAction<TeamButton> => ({
    action,
    label,
    title: hover(does, waiting),
    waiting: !editable || waiting !== null,
  });
  // Every action, in the order of `TEAM_BUTTONS`.
  const actions: MenuAction<TeamButton>[] = [
    single("atItsBest", text.atItsBest, text.atItsBestTitle, empty ? text.empty : null),
    single("heal", text.healAll(injured), text.healAllTitle, injured === 0 ? text.healNone : null),
    single("liftBans", text.liftAll(banned), text.liftAllTitle, banned === 0 ? text.liftNone : null),
    single("inspire", text.inspireAll, text.inspireAllTitle, empty ? text.empty : null),
    single("refresh", text.refreshAll, text.refreshAllTitle, empty ? text.empty : null),
    single("maxAttributes", text.maxAll, text.maxAllTitle, empty ? text.empty : null),
    single("maxCohesion", text.maxCohesion, text.maxCohesionTitle, cohesive === 0 ? text.cohesionNone : null),
    single("maxTactics", text.maxTactics, text.maxTacticsTitle, tactical === 0 ? text.tacticsNone : null),
    {
      ...single("setTactics", text.customTactics, text.customTacticsTitle, tactical === 0 ? text.tacticsNone : null),
      dialog: true,
    },
    { ...single("batchTraits", text.batchTraits, text.batchTraitsTitle, empty ? text.empty : null), dialog: true },
    // Destroy asks first, as a button and as an item of the menu.
    { ...single("destroy", text.destroy, text.destroyTitle, empty ? text.empty : null), dialog: true },
  ];
  const buttons = actions.filter((item) => chosen.includes(item.action));
  const destroy = buttons.find((item) => item.action === "destroy");
  const menu: MenuAction<TeamButton | "chooseButtons">[] = [
    // Destroy is the menu's last action, in red and under a rule of its own.
    ...actions
      .filter((item) => !chosen.includes(item.action))
      .map((item) => (item.action === "destroy" ? { ...item, danger: true, rule: true } : item)),
    {
      action: "chooseButtons",
      label: text.chooseButtons,
      title: text.chooseButtonsTitle,
      waiting: false,
      dialog: true,
      rule: true,
    },
  ];
  const pick = (action: TeamButton | "chooseButtons") => {
    switch (action) {
      case "setTactics":
        onTactics();
        break;
      case "batchTraits":
        onBatchTraits();
        break;
      case "destroy":
        onDestroy();
        break;
      case "chooseButtons":
        setChoosing(true);
        break;
      default:
        onAction(action);
    }
  };
  // A button is kept by its action, for focus to come back to it once the dialog it opened is closed (see `SquadTab`).
  const button = (item: MenuAction<TeamButton>) => (
    <ActionButton
      key={item.action}
      ref={(node: HTMLButtonElement | null) => {
        if (node) {
          buttonsRef.current.set(item.action, node);
        } else {
          buttonsRef.current.delete(item.action);
        }
      }}
      className={item.action === "destroy" ? "destroy" : undefined}
      dialog={item.dialog}
      label={item.label}
      title={item.title}
      waiting={item.waiting}
      busy={busy}
      onPress={() => pick(item.action)}
    />
  );

  return (
    <div className="squad-buttons" role="group" aria-label={text.actionsLabel}>
      {buttons.filter((item) => item !== destroy).map(button)}
      <TeamActionMenu actions={menu} editable={editable} busy={busy} onPick={pick} buttonRef={moreRef} />
      {destroy && button(destroy)}
      {choosing && <TeamButtonsDialog onClose={() => setChoosing(false)} />}
    </div>
  );
}

interface TeamFreezesProps {
  team: ClubTeam;
  /** Whether the game can be written to. */
  editable: boolean;
  /** Whether a write is under way. */
  busy: boolean;
  onFreeze: (kind: FreezeKind, on: boolean) => void;
  /** Boosts the team for the match of the day, or puts its boosted players back now; none for no box that boosts. */
  onBoost?: (on: boolean) => void;
  /** Gives every player of the team a development pace, 0 for the game's own; none for no pace to pick. */
  onDevelopment?: (pace: number) => void;
  /** Read again when it changes: after a write, or once the game was read again. */
  version: number;
}

/** Whether the shown team plays a match on the game's day: unknown while asked, or why it cannot be told. */
type MatchState = { asked: false } | { asked: true; day: MatchDay } | { asked: true; error: string };

/**
 * Whether the team plays a match on the game's day, which its boost waits for: asked again whenever the team, the
 * version or the window's focus changes, as the game may have moved on a day while the window was behind it. A club
 * left in a list's tab that is not on show asks nothing: it asks once it is shown again, if any of those changed.
 */
function useMatchDay(clubUid: number, index: number, version: number, ask: boolean): MatchState {
  // With the team it is about: another team's answer tells nothing of this one.
  const team = `${clubUid}:${index}`;
  const [state, setState] = useState<{ team: string; match: MatchState }>({ team, match: { asked: false } });
  const [focus, setFocus] = useState(0);
  const front = useContext(ProfileSlotContext)?.front ?? true;
  const frontNow = useRef(front);
  // What the last question was asked for: the team, the version and the focus.
  const askedFor = useRef<string | null>(null);

  useEffect(() => {
    frontNow.current = front;
  }, [front]);

  useEffect(() => {
    const focused = () => frontNow.current && setFocus((count) => count + 1);
    window.addEventListener("focus", focused);
    return () => window.removeEventListener("focus", focused);
  }, []);

  useEffect(() => {
    const key = `${clubUid}:${index}:${version}:${focus}`;
    if (!ask || !front || askedFor.current === key) {
      return;
    }
    askedFor.current = key;
    let cancelled = false;
    let answered = false;
    const asked = `${clubUid}:${index}`;
    matchDay(clubUid, index)
      .then(
        (day) => !cancelled && setState({ team: asked, match: { asked: true, day } }),
        (e: unknown) => !cancelled && setState({ team: asked, match: { asked: true, error: describeError(e) } }),
      )
      .finally(() => {
        answered = true;
      });
    return () => {
      cancelled = true;
      // A question cut short is asked again.
      if (!answered && askedFor.current === key) {
        askedFor.current = null;
      }
    };
  }, [clubUid, index, version, focus, ask, front]);

  return state.team === team ? state.match : { asked: false };
}

/**
 * The boxes that freeze the attributes, the energy and match sharpness, and the positions of every player in the shown
 * team, and after them the one that boosts it for the match of the day. A box is ticked when all of them are frozen,
 * or boosted, and half ticked, with how many are, when some are; ticking it then covers the others too. They wait while
 * the game cannot be written to, and say why; the one that boosts also waits for a day the team plays a match, and says
 * when it plays next, while none of its players is boosted. An (i) after it says that a boost lasts one match day.
 * Last, the development speed of its players (see `DevelopmentSpeed`): theirs when they share one, Mixed when not.
 * A national team's squad has the three boxes that freeze alone (no `onBoost`, no `onDevelopment`).
 */
export function TeamFreezes({ team, editable, busy, onFreeze, onBoost, onDevelopment, version }: TeamFreezesProps) {
  const { readOnlyNote } = useContext(EditorContext);
  const total = team.players.length;
  const boosted = team.players.filter((player) => player.boosted).length;
  // A boost is given only on a day the team plays a match; one that holds can always be put back.
  const match = useMatchDay(team.clubUid, team.index, version, onBoost !== undefined && editable && total > 0);
  const matchToday = match.asked && "day" in match && match.day.today;
  const boostTitle =
    boosted > 0 || matchToday
      ? text.boostTitle
      : !match.asked
        ? text.boostLooking
        : "error" in match
          ? match.error
          : text.boostNoMatch(match.day.next ? formatDate(match.day.next) : null);
  const boxes: { kind: FreezeKind; label: string; title: string; frozen: number }[] = [
    {
      kind: "attributes",
      label: text.freezeAttributes,
      title: text.freezeAttributesTitle,
      frozen: team.players.filter((player) => player.attributesFrozen).length,
    },
    {
      kind: "fitness",
      label: text.freezeFitness,
      title: text.freezeFitnessTitle,
      frozen: team.players.filter((player) => player.fitnessFrozen).length,
    },
    {
      kind: "positions",
      label: text.freezePositions,
      title: text.freezePositionsTitle,
      frozen: team.players.filter((player) => player.positionsFrozen).length,
    },
  ];

  return (
    <div className="squad-freezes" role="group" aria-label={text.freezeLabel}>
      {boxes.map(({ kind, label, title, frozen }) => (
        <FreezeBox
          key={kind}
          label={label}
          title={!editable ? readOnlyNote : total === 0 ? text.empty : title}
          frozen={frozen}
          total={total}
          waiting={!editable || total === 0}
          busy={busy}
          onChange={(on) => onFreeze(kind, on)}
        />
      ))}
      {/* What freezing covers, then how it works. */}
      <InfoTip label={appText.freezeInfo.label} note={`${text.freezeHint} ${appText.freezeInfo.note}`} />
      {onBoost && (
        <>
          <FreezeBox
            label={text.boost}
            title={!editable ? readOnlyNote : total === 0 ? text.empty : boostTitle}
            frozen={boosted}
            total={total}
            waiting={!editable || total === 0 || (boosted === 0 && !matchToday)}
            busy={busy}
            onChange={onBoost}
          />
          <InfoTip label={appText.boostInfo.label} note={appText.boostInfo.note} />
        </>
      )}
      {onDevelopment && (
        <DevelopmentSpeedSelect
          value={teamSpeed(team)}
          title={!editable ? readOnlyNote : total === 0 ? text.empty : developmentText.title}
          waiting={!editable || total === 0}
          busy={busy}
          onChange={onDevelopment}
        />
      )}
    </div>
  );
}

/** The development pace the players of `team` share, 0 for the game's own; null while theirs differ. */
function teamSpeed(team: ClubTeam): number | null {
  const paces = new Set(team.players.map((player) => player.developmentSpeed ?? 0));
  return paces.size === 1 ? [...paces][0] : paces.size === 0 ? 0 : null;
}

interface FreezeBoxProps {
  label: string;
  /** Hover text. */
  title: string;
  /** How many of the team's `total` players are frozen this way. */
  frozen: number;
  total: number;
  /** Whether it can do nothing now: the box is disabled. */
  waiting: boolean;
  /** Whether a write is under way: the box is only dimmed (aria-disabled), so that it keeps focus. */
  busy: boolean;
  onChange: (on: boolean) => void;
}

/** One of the boxes that freeze the whole team: ticked, half ticked with a count, or empty. */
function FreezeBox({ label, title, frozen, total, waiting, busy, onChange }: FreezeBoxProps) {
  const box = useRef<HTMLInputElement>(null);
  const some = frozen > 0 && frozen < total;

  // A box is half ticked only through the DOM.
  useEffect(() => {
    if (box.current) {
      box.current.indeterminate = some;
    }
  }, [some]);

  return (
    <label className="freeze-toggle" data-tip={title}>
      <input
        ref={box}
        type="checkbox"
        checked={total > 0 && frozen === total}
        disabled={waiting}
        aria-disabled={busy || undefined}
        onChange={(e) => !busy && onChange(e.currentTarget.checked)}
      />
      <span>{label}</span>
      {some && <span className="freeze-count">{text.frozenCount(frozen, total)}</span>}
    </label>
  );
}

interface ActionButtonProps {
  label: string;
  /** Hover text. */
  title: string;
  /** Whether there is nothing it can do now: the button is disabled. */
  waiting: boolean;
  /** Whether a write is under way. */
  busy: boolean;
  onPress: () => void;
  /** Another class for the button besides `squad-action`, such as Destroy's `destroy`. */
  className?: string;
  /** Whether it opens a dialog that asks first. */
  dialog?: boolean;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * One of the actions on the team. While a write is under way it is only dimmed (aria-disabled): a disabled button loses
 * focus.
 */
export function ActionButton({ label, title, waiting, busy, onPress, className, dialog, ref }: ActionButtonProps) {
  return (
    <button
      ref={ref}
      type="button"
      className={className ? `squad-action ${className}` : "squad-action"}
      aria-haspopup={dialog ? "dialog" : undefined}
      disabled={waiting}
      aria-disabled={busy || undefined}
      aria-busy={busy || undefined}
      data-tip={title}
      onClick={() => !busy && onPress()}
    >
      {label}
    </button>
  );
}

interface ResultLineProps {
  /** What the last write came to, for the team that is shown; none when there is nothing to say. */
  result: Result | null;
  busy: boolean;
  onUndo: (take: Undo) => void;
  /** The line takes focus when the button that had it is gone (see `SquadTab`). */
  ref: Ref<HTMLDivElement>;
}

/**
 * What the last write came to, with the button that takes it back and what the game refused. A live region that is
 * always there, so that it is read out when it fills; it takes no room while it is empty.
 */
export function ResultLine({ result, busy, onUndo, ref }: ResultLineProps) {
  return (
    <div ref={ref} className="squad-result" role="status" tabIndex={-1}>
      {result && (
        <>
          <div className="squad-result-line">
            <p className={result.failed ? "error" : undefined}>{result.message}</p>
            {result.undo && (
              <button
                type="button"
                className="squad-action"
                aria-disabled={busy || undefined}
                data-tip={text.undoTitle}
                onClick={() => result.undo && onUndo(result.undo)}
              >
                {text.undo}
              </button>
            )}
          </div>
          {result.problems.length > 0 && (
            <ul className="edit-problems">
              {result.problems.map((problem, index) => (
                <li key={index}>{problem}</li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

interface SquadRowProps {
  player: SquadPlayer;
  /** The role he holds in the shown team. */
  role: CaptainRole | null;
  editable: boolean;
  busy: boolean;
  onCaptain: (role: CaptainRole) => void;
  /** Opens his profile over the squad; `from` is the name, which takes focus back once it is closed. */
  onOpen: (from: HTMLButtonElement) => void;
  /** What his current ability was at the record he is compared with, where the app has one (see `AbilityChange`). */
  earlier: EarlierAbility | undefined;
}

/**
 * One player: his name, which opens his profile over the squad, with his tags and badge by it, his values, and the menu
 * that makes him captain.
 */
function SquadRow({ player, role, editable, busy, onCaptain, onOpen, earlier }: SquadRowProps) {
  const positions = player.positions.map(positionLabel);
  const fullName = player.fullName !== null && player.fullName !== player.name ? player.fullName : null;
  return (
    // A player who does not play for the team is told apart by his tag, and dimmed.
    <tr className={player.playsHere ? undefined : "away"}>
      <td className="col-name" title={fullName === null ? player.name : `${player.name}\n${fullName}`}>
        <div className="squad-name">
          <button
            type="button"
            className="name name-link"
            aria-haspopup="dialog"
            title={text.openProfile}
            data-mini={`player:${player.uid}`}
            onClick={(event) => onOpen(event.currentTarget)}
          >
            {player.name}
          </button>
          {role !== null && (
            <abbr className={`role-badge ${role}`} title={fieldLabel("club", ROLE_FIELD[role])}>
              {role === "captain" ? text.captainShort : text.viceCaptainShort}
            </abbr>
          )}
          <Tags player={player} />
        </div>
      </td>
      {/* The main position; the hover text has the others he can play. */}
      <td title={positions.join(" ") || undefined}>
        {positions[0] ?? <span className="muted">{profileText.none}</span>}
      </td>
      <td className="num">{player.age ?? profileText.none}</td>
      <td className="num">
        <AbilityChange now={player.currentAbility} earlier={earlier} />
        <Ability value={player.currentAbility} />
      </td>
      <td className="num">
        <Ability value={player.potentialAbility} />
      </td>
      <td className="num">{percentText(player.condition)}</td>
      <td className="num">{percentText(player.matchSharpness)}</td>
      <td className="num">{formatNumber(player.jadedness)}</td>
      <td className="num">{profileText.morale(player.morale)}</td>
      <td className="num">{player.cohesion ?? <span className="muted">{profileText.none}</span>}</td>
      <td className="num">{player.tactics ?? <span className="muted">{profileText.none}</span>}</td>
      <td className="col-actions">
        {player.playsHere && (
          <CaptainMenu name={player.name} holds={role} editable={editable} busy={busy} onPick={onCaptain} />
        )}
      </td>
    </tr>
  );
}

/**
 * What is out of the ordinary about a player: his injuries, bans, teammates unhappy about him, a loan, playing for
 * another team of the club, being frozen or boosted, or a development speed.
 */
function Tags({ player }: { player: SquadPlayer }) {
  return (
    <>
      {player.injuries > 0 && (
        <span className="tag injured" title={text.injuredTitle(player.injuries)}>
          {text.injured}
        </span>
      )}
      {player.bans > 0 && (
        <span className="tag injured" title={text.bannedTitle(player.bans)}>
          {text.banned}
        </span>
      )}
      {player.concernedTeammates > 0 && (
        <span className="tag injured" data-tip={text.unrestTitle(player.concernedTeammates)}>
          {text.unrest}
        </span>
      )}
      {player.loan === "out" ? (
        <span className="tag loan" title={text.onLoanTitle}>
          {text.onLoan}
        </span>
      ) : player.loan === "in" ? (
        <span className="tag loan" title={text.loaneeTitle}>
          {text.loanee}
        </span>
      ) : (
        !player.playsHere && (
          <span className="tag" title={text.elsewhereTitle}>
            {text.elsewhere}
          </span>
        )
      )}
      {(player.attributesFrozen || player.fitnessFrozen || player.positionsFrozen) && (
        <span
          className="tag frozen"
          title={text.frozenTitle(player.attributesFrozen, player.fitnessFrozen, player.positionsFrozen)}
        >
          {text.frozen}
        </span>
      )}
      {player.boosted && (
        <span className="tag boosted" title={text.boostedTagTitle}>
          {text.boostedTag}
        </span>
      )}
      {player.developmentSpeed !== null && (
        <span className="tag frozen" title={developmentText.tagTitle(paceAmount(player.developmentSpeed))}>
          {paceTag(player.developmentSpeed)}
        </span>
      )}
    </>
  );
}
