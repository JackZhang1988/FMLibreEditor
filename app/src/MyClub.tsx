// "My club": the page the app opens on once it is connected. It is about the club the user manages in the save: the
// club and its money at the head, then its squad as the Squad tab of a club's profile has it (the teams, the actions on
// a whole team, the boxes that freeze it, the table), with cards between the two that say who in the shown team needs a
// look: the injured, the banned, those with low morale, the tired, those teammates are unhappy about, and those whose
// contracts are about to end; then who rose and fell in the last month, the first team's weakest lines and what the
// editor last wrote for the team. A manager with no club picks a club to follow instead, which the app remembers.

import { useEffect, useId, useState } from "react";
import { call } from "./api";
import { updateClubAccent } from "./appearance";
import { ClubSearch } from "./ClubSearch";
import { ClubStaffTab } from "./ClubStaffTab";
import { clubsByUid, nextMatch } from "./editing";
import { describeError, formatDate, formatMoney } from "./format";
import { clubProfileText, fieldLabel, homeText as text, profileText, scoutingText, squadText } from "./labels";
import { percentText } from "./MedicalGroup";
import { ClubLogo, PICTURE_SIZE } from "./Picture";
import { useEarlierAbilities } from "./PlayerProgress";
import { signed } from "./progress";
import { ReputationMeter, useProfileDetails } from "./ProfileParts";
import { depthLineName } from "./ScoutParts";
import { SkeletonBlocks, SkeletonHead } from "./Skeleton";
import { SquadTab, type ListedPlayers } from "./SquadTab";
import type {
  ClubDetails,
  ClubPage,
  ClubSummary,
  ClubTeam,
  EarlierAbility,
  FmDate,
  LoggedChange,
  NextMatch,
  SquadPlayer,
  StaffPage,
  StaffSummary,
  WeakLine,
} from "./types";

/** Where the club picked to follow is kept: its UID. */
const FOLLOW_KEY = "fmlibre.homeClub";

/** How many members of staff are asked for to find the user's managers: the search lists them first. */
const MANAGERS_ASKED = 20;

/** Morale below this, of 20, is low: 10 is what the game calls content. */
const LOW_MORALE = 10;

/** Energy below this is tired, as stored: 80%. */
const TIRED = 8000;

/** A contract that ends within this many months of the game's date is about to end. */
const CONTRACT_MONTHS = 6;

/** How many players a card names before it says how many more there are. */
const NAMES_SHOWN = 4;

/** How many cards stand in the page's skeleton while the clubs are read: all of them, with the game's date. */
const CARD_COUNT = 9;

/** How many days back the development card compares with: about a month. */
const DEVELOPMENT_DAYS = 31;

/** How many of those who rose, and of those who fell, the development card names while both kinds have as many. */
const RISERS_SHOWN = 2;

/** The UID of the club picked to follow; null when none is, or the storage cannot be read. */
function followedUid(): number | null {
  try {
    const saved = Number(window.localStorage.getItem(FOLLOW_KEY));
    return Number.isInteger(saved) && saved > 0 ? saved : null;
  } catch {
    return null;
  }
}

/** Remembers the club picked to follow; where it cannot be saved, it is followed until the app closes. */
function rememberFollowed(uid: number): void {
  try {
    window.localStorage.setItem(FOLLOW_KEY, String(uid));
  } catch {
    // Nothing to do: the page follows the club all the same.
  }
}

/** A club the page can be about: one the user manages, with the manager, or one picked to follow. */
interface Subject {
  uid: number;
  name: string;
  manager: StaffSummary | null;
}

/** Whose clubs the save has: the user's managers that have a club, and the club picked to follow, if it is there. */
type Found = { subjects: Subject[]; error?: undefined } | { subjects?: undefined; error: string };

/**
 * The clubs the page can be about, read again whenever `version` changes: the user's managers may have changed clubs.
 * The club picked to follow counts only while no manager has a club.
 */
function useSubjects(version: number, followed: number | null): Found | null {
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => {
    let cancelled = false;
    const look = async (): Promise<Subject[]> => {
      // Without an order the search lists the managers the user controls first.
      const staff = await call<StaffPage>("search_staff", { query: "", limit: MANAGERS_ASKED });
      const own = staff.rows.flatMap((member) =>
        member.isHuman && member.clubUid !== null && member.club !== null
          ? [{ uid: member.clubUid, name: member.club, manager: member }]
          : [],
      );
      if (own.length > 0 || followed === null) {
        return own;
      }
      const clubs = await call<ClubPage>("search_clubs", { query: String(followed), limit: 5 });
      const club = clubs.rows.find((row) => row.uid === followed);
      return club ? [{ uid: club.uid, name: club.name, manager: null }] : [];
    };
    look().then(
      (subjects) => {
        if (!cancelled) {
          setFound({ subjects });
        }
      },
      (e) => {
        if (!cancelled) {
          setFound({ error: describeError(e) });
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [version, followed]);

  return found;
}

interface MyClubProps {
  /** Changes when the game data is read again, so the page is too. */
  version: number;
  /** The game's date, for the contracts that are about to end; null when it could not be read. */
  gameDate: FmDate | null;
  /** Opens a club in the Clubs tab. */
  onOpenClub: (club: ClubSummary) => void;
  /** Called when the save has no club for the page: the app then opens on the players instead. */
  onEmpty: () => void;
  /** The change log, for the card of the latest changes (see `useChangeLog`). */
  log: readonly LoggedChange[];
  /** Shows the Changes tab. */
  onShowChanges: () => void;
}

export function MyClub({ version, gameDate, onOpenClub, onEmpty, log, onShowChanges }: MyClubProps) {
  const [followed, setFollowed] = useState(followedUid);
  const found = useSubjects(version, followed);
  // Which of the user's clubs is shown, in a save with several managers; and whether the search for a club is open.
  const [chosen, setChosen] = useState(0);
  const [picking, setPicking] = useState(false);
  const subjects = found?.subjects;
  const subject = subjects?.[chosen] ?? subjects?.[0];
  const empty = subjects !== undefined && subjects.length === 0;

  useEffect(() => {
    if (empty) {
      onEmpty();
    }
    // Only when the save turns out to have no club: the caller's function is a new one on every render.
  }, [empty]);

  const follow = (club: ClubSummary) => {
    rememberFollowed(club.uid);
    setFollowed(club.uid);
    setPicking(false);
    // Its logo gives the accent, where the Appearance dialog asks for it.
    updateClubAccent(true);
  };

  return (
    <div className="workspace">
      <section className="home" aria-label={text.nav} aria-busy={found === null || undefined}>
        {found === null && (
          <>
            <SkeletonHead />
            <SkeletonBlocks count={CARD_COUNT} />
            <p className="profile-status sr-only" role="status">
              {text.loading}
            </p>
          </>
        )}
        {found?.error !== undefined && (
          <div className="banner" role="alert">
            {text.failed(found.error)}
          </div>
        )}

        {(empty || picking) && (
          <div className="home-pick card">
            {empty && (
              <>
                <h2>{text.noClubTitle}</h2>
                <p className="muted">{text.noClubText}</p>
              </>
            )}
            <ClubSearch label={text.searchLabel} onPick={follow} onCancel={() => setPicking(false)} />
          </div>
        )}

        {subject && !picking && (
          <>
            <ClubHead
              key={subject.uid}
              subject={subject}
              subjects={subjects ?? []}
              version={version}
              gameDate={gameDate}
              onSubject={(uid) => setChosen(Math.max(0, (subjects ?? []).findIndex((other) => other.uid === uid)))}
              onOpenClub={onOpenClub}
              onPick={() => setPicking(true)}
            />
            <SquadTab
              key={`squad-${subject.uid}`}
              clubUid={subject.uid}
              clubName={subject.name}
              version={version}
              label={text.squad}
              extraView={{
                label: clubProfileText.tabs.staff,
                content: <MyClubStaff clubUid={subject.uid} version={version} />,
              }}
              overview={(team, { open, listed, onList }) => (
                <Attention
                  team={team}
                  clubUid={subject.uid}
                  version={version}
                  gameDate={gameDate}
                  log={log}
                  onOpen={open}
                  onOpenClub={onOpenClub}
                  onShowChanges={onShowChanges}
                  listed={listed}
                  onList={onList}
                />
              )}
            />
          </>
        )}
      </section>
    </div>
  );
}

function MyClubStaff({ clubUid, version }: { clubUid: number; version: number }) {
  const loaded = useProfileDetails<ClubDetails>("club_details", clubUid, version);
  if (loaded === null) {
    return (
      <div role="region" aria-label={clubProfileText.tabs.staff} aria-busy="true">
        <SkeletonBlocks count={1} />
      </div>
    );
  }
  if (loaded.error !== undefined) {
    return (
      <div className="banner" role="alert">
        {text.failed(loaded.error)}
      </div>
    );
  }
  return <ClubStaffTab club={loaded.details} version={version} />;
}

interface ClubHeadProps {
  subject: Subject;
  /** All the clubs the page can be about: more than one in a save with several managers of the user's. */
  subjects: readonly Subject[];
  version: number;
  /** The game's date: the next match is asked for again when it changes. */
  gameDate: FmDate | null;
  onSubject: (uid: number) => void;
  onOpenClub: (club: ClubSummary) => void;
  /** Opens the search for a club to follow. */
  onPick: () => void;
}

/** The senior team: the first of the club's teams. */
const SENIOR_TEAM = 0;

/**
 * The next match of the club's senior team, asked again whenever the version or the game's day changes; null while it
 * is asked, when there is none, or when the game's matches cannot be read: the head then says nothing of it.
 */
function useNextMatch(clubUid: number, version: number, gameDate: FmDate | null): NextMatch | null {
  const [found, setFound] = useState<{ club: number; match: NextMatch | null }>({ club: clubUid, match: null });
  const day = gameDate ? dayNumber(gameDate) : null;

  useEffect(() => {
    let cancelled = false;
    nextMatch(clubUid, SENIOR_TEAM).then(
      (match) => !cancelled && setFound({ club: clubUid, match }),
      () => !cancelled && setFound({ club: clubUid, match: null }),
    );
    return () => {
      cancelled = true;
    };
  }, [clubUid, version, day]);

  return found.club === clubUid ? found.match : null;
}

/**
 * The head of the page: the club's logo and name, who manages it and its next match, its reputation and its money,
 * and the button that opens it in the Clubs tab. The name is there at once; the rest once the club has been read.
 */
function ClubHead({ subject, subjects, version, gameDate, onSubject, onOpenClub, onPick }: ClubHeadProps) {
  const loaded = useProfileDetails<ClubDetails>("club_details", subject.uid, version);
  const details = loaded?.details;
  const finances = details?.finances ?? null;
  const next = useNextMatch(subject.uid, version, gameDate);
  // The opponent's club is opened by its row, asked for when its name is pressed.
  const openOpponent = (uid: number) =>
    clubsByUid([uid]).then(
      ([club]) => club && onOpenClub(club),
      () => undefined,
    );

  return (
    <header className="home-head">
      <ClubLogo uid={subject.uid} name={subject.name} size={PICTURE_SIZE.clubLogo} />
      <div className="home-id">
        <h2>
          {details?.name ?? subject.name}
          {details?.women && <span className="tag women">{clubProfileText.womensClub}</span>}
        </h2>
        <p>{subject.manager ? text.manager(subject.manager.name) : text.following}</p>
        {next && (
          <p className="home-next">
            {text.nextMatch(formatDate(next.day))}
            {next.opponent && " · "}
            {next.opponent?.club ? (
              <button
                type="button"
                className="name-link"
                title={text.opponentTitle}
                data-mini={`club:${next.opponent.uid}`}
                onClick={() => next.opponent && void openOpponent(next.opponent.uid)}
              >
                {next.opponent.name}
              </button>
            ) : (
              next.opponent?.name
            )}{" "}
            <abbr title={next.home ? text.atHomeTitle : text.awayTitle}>
              ({next.home ? text.atHome : text.away})
            </abbr>
          </p>
        )}
        {subjects.length > 1 && (
          <div className="squad-teams" role="group" aria-label={text.clubsLabel}>
            {subjects.map((other) => (
              <button
                key={other.uid}
                type="button"
                aria-pressed={other.uid === subject.uid}
                onClick={() => onSubject(other.uid)}
              >
                {other.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {details && (
        <dl className="home-facts">
          <div>
            <dt>{clubProfileText.reputationTitle}</dt>
            <dd>
              <ReputationMeter value={details.reputation} />
            </dd>
          </div>
          {finances && (
            <>
              <div>
                <dt>{clubProfileText.balance}</dt>
                <dd className={finances.balance < 0 ? "negative" : undefined}>{formatMoney(finances.balance)}</dd>
              </div>
              <div>
                <dt>{clubProfileText.transferBudget}</dt>
                {/* FM stores -1 when the board has not set a transfer budget, and less for a club that spent more than
                    its board gave. */}
                {finances.transferBudget === -1 ? (
                  <dd>{profileText.notSet}</dd>
                ) : (
                  <dd className={finances.transferBudget < 0 ? "negative" : undefined}>
                    {formatMoney(finances.transferBudget)}
                  </dd>
                )}
              </div>
              <div>
                <dt>{clubProfileText.totalWageBudget}</dt>
                <dd>
                  {formatMoney(finances.totalWageBudget)}
                  <span className="home-unit">{clubProfileText.perWeek}</span>
                </dd>
              </div>
            </>
          )}
        </dl>
      )}
      {loaded?.error !== undefined && <p className="home-error error">{loaded.error}</p>}

      <div className="home-buttons">
        <button type="button" disabled={!details} data-tip={text.openProfileTitle} onClick={() => details && onOpenClub(details)}>
          {text.openProfile}
        </button>
        {subject.manager === null && (
          <button type="button" onClick={onPick}>
            {text.chooseAnother}
          </button>
        )}
      </div>
    </header>
  );
}

/** A date as one number that sorts by time, e.g. 20260718. */
const dayNumber = (date: FmDate) => date.year * 10000 + date.month * 100 + date.day;

/** The date `months` months after `date`, as one number (see `dayNumber`). */
function monthsAfter(date: FmDate, months: number): number {
  const month = date.month - 1 + months;
  return dayNumber({ year: date.year + Math.floor(month / 12), month: (month % 12) + 1, day: date.day });
}

/** One card about players: what it is about, the players it counts, and what it says beside each. */
interface Card {
  key: string;
  title: string;
  /** Hover text of the title: what the card counts. */
  hint: string;
  /** The players it counts, which its title lists in the table; in the order it names them, unless `named` says. */
  players: SquadPlayer[];
  value: (player: SquadPlayer) => string | null;
  /** Whether what it counts is something to keep an eye on rather than something wrong. */
  mild?: boolean;
  /** The players it names, where they are not the first of `players`: those who rose and fell the most. */
  named?: SquadPlayer[];
}

/**
 * The cards about the shown team's players. The one about contracts needs the game's date, and is left out without
 * it. The last says who rose and who fell since `month`, what each was about a month ago where the records say.
 */
function cardsOf(team: ClubTeam, gameDate: FmDate | null, month: ReadonlyMap<number, EarlierAbility>): Card[] {
  const players = team.players;
  const pick = (wanted: (player: SquadPlayer) => boolean, order: (a: SquadPlayer, b: SquadPlayer) => number) =>
    players.filter(wanted).sort(order);
  const several = (count: number) => (count > 1 ? `×${count}` : null);
  const cards: Card[] = [
    {
      key: "injured",
      title: squadText.injured,
      hint: text.cards.injuredHint,
      players: pick(
        (player) => player.injuries > 0,
        (a, b) => b.currentAbility - a.currentAbility,
      ),
      value: (player) => several(player.injuries),
    },
    {
      key: "banned",
      title: squadText.banned,
      hint: text.cards.bannedHint,
      players: pick(
        (player) => player.bans > 0,
        (a, b) => b.currentAbility - a.currentAbility,
      ),
      value: (player) => several(player.bans),
    },
    {
      key: "morale",
      title: text.cards.lowMorale,
      hint: text.cards.lowMoraleHint(profileText.morale(LOW_MORALE)),
      players: pick(
        (player) => player.morale < LOW_MORALE,
        (a, b) => a.morale - b.morale,
      ),
      value: (player) => profileText.morale(player.morale),
    },
    {
      key: "tired",
      title: text.cards.tired,
      hint: text.cards.tiredHint(percentText(TIRED)),
      players: pick(
        (player) => player.condition < TIRED,
        (a, b) => a.condition - b.condition,
      ),
      value: (player) => percentText(player.condition),
    },
    {
      key: "unrest",
      title: squadText.unrest,
      hint: text.cards.unrestHint,
      players: pick(
        (player) => player.concernedTeammates > 0,
        (a, b) => b.concernedTeammates - a.concernedTeammates,
      ),
      value: (player) => several(player.concernedTeammates),
    },
  ];
  if (gameDate !== null) {
    const limit = monthsAfter(gameDate, CONTRACT_MONTHS);
    const ends = (player: SquadPlayer) => (player.contractExpires ? dayNumber(player.contractExpires) : Infinity);
    cards.push({
      key: "contracts",
      title: text.cards.contracts,
      hint: text.cards.contractsHint(CONTRACT_MONTHS),
      // A player here on loan has his contract with another club.
      players: pick(
        (player) => player.loan !== "in" && ends(player) <= limit,
        (a, b) => ends(a) - ends(b),
      ),
      value: (player) => formatDate(player.contractExpires),
      mild: true,
    });
  }
  // How far each moved since about a month ago; nothing for one the records do not hold then.
  const gain = (player: SquadPlayer) =>
    player.currentAbility - (month.get(player.uid)?.currentAbility ?? player.currentAbility);
  const rose = pick(
    (player) => gain(player) > 0,
    (a, b) => gain(b) - gain(a),
  );
  const fell = pick(
    (player) => gain(player) < 0,
    (a, b) => gain(a) - gain(b),
  );
  // Two of each, the most first; where one kind has fewer, the other fills the lines.
  const risers = Math.min(rose.length, Math.max(RISERS_SHOWN, NAMES_SHOWN - fell.length));
  cards.push({
    key: "development",
    title: text.cards.development,
    hint: text.cards.developmentHint,
    players: [...rose, ...fell],
    named: [...rose.slice(0, risers), ...fell.slice(0, NAMES_SHOWN - risers)],
    value: (player) => signed(gain(player)),
    mild: true,
  });
  return cards;
}

/**
 * The weakest lines of the club's first team (see `club_weakest`), asked again whenever the version changes; null
 * while they are asked, when `ask` is false (another team is shown), or when they cannot be read: the card is then
 * left out.
 */
function useWeakest(clubUid: number, version: number, ask: boolean): WeakLine[] | null {
  const [found, setFound] = useState<{ club: number; lines: WeakLine[] | null }>({ club: clubUid, lines: null });

  useEffect(() => {
    if (!ask) {
      return;
    }
    let cancelled = false;
    call<WeakLine[]>("club_weakest", { club: clubUid }).then(
      (lines) => !cancelled && setFound({ club: clubUid, lines }),
      () => !cancelled && setFound({ club: clubUid, lines: null }),
    );
    return () => {
      cancelled = true;
    };
  }, [clubUid, version, ask]);

  return ask && found.club === clubUid ? found.lines : null;
}

/**
 * The changes of the log to a player of `team` or to its club that are not undone, the newest first, as many as a card
 * names; and how many of them there are, earlier sessions' too.
 */
function latestOf(log: readonly LoggedChange[], team: ClubTeam): { shown: LoggedChange[]; count: number } {
  const uids = new Set(team.players.map((player) => player.uid));
  const ours = (change: LoggedChange) =>
    (change.entity === "player" && uids.has(change.uid)) || (change.entity === "club" && change.uid === team.clubUid);
  const about = log
    .filter((change) => change.undoneAt === null && ours(change))
    .sort((a, b) => b.at - a.at || b.id - a.id);
  return { shown: about.slice(0, NAMES_SHOWN), count: about.length };
}

/** A name in a card, and what pressing it opens; `from` takes focus back once a dialog it opens is closed. */
interface CardName {
  text: string;
  /** What the mini profile shows on hover, as `data-mini` has it. */
  mini?: string;
  title?: string;
  /** Whether it opens a dialog over the page, rather than another tab. */
  dialog?: boolean;
  open?: (from: HTMLElement) => void;
}

/** One line of a card: a quiet word before the name, the name, and what the card says beside it. */
interface CardLine {
  key: string;
  /** The line of the squad a weakest position is. */
  before?: string;
  /** Null for a line that names nobody. */
  name: CardName | null;
  value: string | null;
  /** Whether the value is a field's name, which may be long: it then gives way, as the name does. */
  long?: boolean;
}

/** A card as it is drawn: its head, its lines, and what its title does. */
interface CardFace {
  key: string;
  title: string;
  hint: string;
  count: number;
  mild?: boolean;
  lines: CardLine[];
  /** How many it counts beyond those it names: "and N more" does what the title does. */
  more: number;
  /** What pressing the title does, and whether it is pressed where it toggles; null where the title is not a button. */
  press: { onPress: () => void; pressed?: boolean } | null;
}

interface AttentionProps {
  team: ClubTeam;
  /** The club the page is about: the weakest positions are those of its first team. */
  clubUid: number;
  version: number;
  gameDate: FmDate | null;
  /** The change log, for the latest changes. */
  log: readonly LoggedChange[];
  /** Opens a player's profile over the page; `from` takes focus back once it is closed. */
  onOpen: (player: SquadPlayer, from: HTMLElement) => void;
  onOpenClub: (club: ClubSummary) => void;
  onShowChanges: () => void;
  /** The players the squad's table lists alone, from a card; null while it lists everyone. */
  listed: ListedPlayers | null;
  /** Lists only these players in the table, or everyone again (null). */
  onList: (list: ListedPlayers | null) => void;
}

/** What a card lists in the table: its title and its players. */
const listOf = (card: Card): ListedPlayers => ({ title: card.title, uids: card.players.map((player) => player.uid) });

/**
 * The cards between the team's summary and its actions: for each thing that needs a look, how many of the shown team's
 * players it is about and who they are, the worst first; then who rose and fell in the last month, the first team's
 * weakest lines, and what the editor last wrote for the team. A name opens the player's profile over the page; the
 * title of a card with players, or its "and N more", lists them alone in the table, and pressed again lists everyone;
 * the title of the latest changes shows the Changes tab. A card with nobody shows its head only.
 */
function Attention(props: AttentionProps) {
  const { team, clubUid, version, gameDate, log, onOpen, onOpenClub, onShowChanges, listed, onList } = props;
  const base = useId();
  const month = useEarlierAbilities(
    team.players.map((player) => player.uid),
    version,
    DEVELOPMENT_DAYS,
  );
  const first = team.clubUid === clubUid && team.index === SENIOR_TEAM;
  const weakest = useWeakest(clubUid, version, first);
  const cards = cardsOf(team, gameDate, month);
  // The card whose players the table lists, as read now: once it has nobody left it lists everyone again, and while
  // it has players the table lists those it has now.
  const listedCard = listed ? cards.find((card) => card.title === listed.title) : undefined;
  const listedNow = listedCard?.players.map((player) => player.uid).join(",") ?? "";
  useEffect(() => {
    if (listed === null) {
      return;
    }
    if (!listedCard || listedCard.players.length === 0) {
      onList(null);
    } else if (listedNow !== listed.uids.join(",")) {
      onList(listOf(listedCard));
    }
    // Only when what the card holds changes: the card and the callback are new on every render.
  }, [listed, listedNow]);
  const toggle = (card: Card) => onList(listed?.title === card.title ? null : listOf(card));

  const playerName = (player: SquadPlayer): CardName => ({
    text: player.name,
    mini: `player:${player.uid}`,
    title: squadText.openProfile,
    dialog: true,
    open: (from) => onOpen(player, from),
  });
  // A club is opened in the Clubs tab by its row, asked for when its name is pressed.
  const clubName = (uid: number, name: string): CardName => ({
    text: name,
    mini: `club:${uid}`,
    title: text.opponentTitle,
    open: () =>
      void clubsByUid([uid]).then(
        ([club]) => club && onOpenClub(club),
        () => undefined,
      ),
  });

  const faces: CardFace[] = cards.map((card) => {
    const named = (card.named ?? card.players).slice(0, NAMES_SHOWN);
    return {
      key: card.key,
      title: card.title,
      hint: card.hint,
      count: card.players.length,
      mild: card.mild,
      lines: named.map((player) => ({ key: String(player.uid), name: playerName(player), value: card.value(player) })),
      more: card.players.length - named.length,
      press: card.players.length === 0 ? null : { onPress: () => toggle(card), pressed: listed?.title === card.title },
    };
  });
  if (first && weakest !== null) {
    faces.push({
      key: "weakest",
      title: text.cards.weakest,
      hint: text.cards.weakestHint,
      count: weakest.length,
      mild: true,
      lines: weakest.map((line) => {
        const best = line.best;
        const player = best && team.players.find((member) => member.uid === best.uid);
        return {
          key: line.key,
          before: depthLineName(line.key),
          name: best === null ? null : player ? playerName(player) : { text: best.name },
          value: line.missing ? scoutingText.status.missing : best ? String(best.currentAbility) : null,
        };
      }),
      more: 0,
      press: null,
    });
  }
  const latest = latestOf(log, team);
  faces.push({
    key: "latest",
    title: text.cards.latest,
    hint: text.cards.latestHint,
    count: latest.count,
    mild: true,
    lines: latest.shown.map((change) => {
      const player = change.entity === "player" ? team.players.find((member) => member.uid === change.uid) : undefined;
      return {
        key: `${change.id}:${change.at}`,
        name: player ? playerName(player) : clubName(change.uid, change.name),
        value: fieldLabel(change.entity, change.field),
        long: true,
      };
    }),
    more: 0,
    press: { onPress: onShowChanges },
  });

  return (
    <div className="home-cards" role="group" aria-label={text.cards.label}>
      {faces.map((face) => (
        <CardView key={face.key} id={`${base}-${face.key}`} face={face} />
      ))}
    </div>
  );
}

/** One card: its title, its count and its lines. */
function CardView({ id, face }: { id: string; face: CardFace }) {
  const { count, press } = face;
  const tone = count === 0 ? "calm" : face.mild ? "mild" : "alert";
  return (
    <section className={`home-card ${tone}`} data-card={face.key} aria-labelledby={id}>
      <div className="home-card-head">
        <h3 id={id} data-tip={face.hint}>
          {press ? (
            <button type="button" aria-pressed={press.pressed} onClick={press.onPress}>
              {face.title}
            </button>
          ) : (
            face.title
          )}
        </h3>
        <span className="home-card-count figure">{count}</span>
      </div>
      {face.lines.length > 0 && (
        <ul>
          {face.lines.map((line) => (
            <li key={line.key}>
              {line.before !== undefined && <span className="home-card-line">{line.before}</span>}
              {line.name && <NameLink name={line.name} />}
              {line.value !== null && (
                <span
                  className={line.long ? "home-card-value long" : "home-card-value"}
                  title={line.long ? line.value : undefined}
                >
                  {line.value}
                </span>
              )}
            </li>
          ))}
          {face.more > 0 && press && (
            <li className="home-card-more">
              <button type="button" className="name-link" onClick={press.onPress}>
                {text.cards.more(face.more)}
              </button>
            </li>
          )}
        </ul>
      )}
    </section>
  );
}

/** A name in a card: a link to what it names, or plain text where nothing opens it. */
function NameLink({ name }: { name: CardName }) {
  const open = name.open;
  if (!open) {
    return <span>{name.text}</span>;
  }
  return (
    <button
      type="button"
      className="name-link"
      aria-haspopup={name.dialog ? "dialog" : undefined}
      title={name.title}
      data-mini={name.mini}
      onClick={(event) => open(event.currentTarget)}
    >
      {name.text}
    </button>
  );
}
