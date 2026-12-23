// "My club": the page the app opens on once it is connected. It is about the club the user manages in the save: the
// club and its money at the head, then its squad as the Squad tab of a club's profile has it (the teams, the actions on
// a whole team, the boxes that freeze it, the table), with cards between the two that say who in the shown team needs a
// look: the injured, the banned, those with low morale, the tired, and those whose contracts are about to end; then who
// rose and fell in the last month. The cards are all of one size, and the user picks which of them are shown and in
// what order (see `homeCards.ts`). Export, beside the team's actions, writes the players of the shown team or of all
// the teams to a file (see `ExportDialog.tsx`). A manager with no club picks a club to follow instead, which the app
// remembers.

import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { call } from "./api";
import { updateClubAccent } from "./appearance";
import { ClubSearch } from "./ClubSearch";
import { ClubStaffTab } from "./ClubStaffTab";
import { clubsByUid, nextMatch } from "./editing";
import { SquadExport } from "./ExportDialog";
import { describeError, formatDate, formatMoney, formatNumber, formatWage } from "./format";
import { shownHomeCards, useHomeCards, type HomeCard } from "./homeCards";
import { HomeCardsDialog, homeCardTitle } from "./HomeCardsDialog";
import { clubProfileText, homeText as text, profileText, squadText, wagePerPeriod } from "./labels";
import { percentText } from "./MedicalGroup";
import { ClubLogo, PICTURE_SIZE } from "./Picture";
import { useEarlierAbilities } from "./PlayerProgress";
import { signed } from "./progress";
import { ReputationMeter, useProfileDetails } from "./ProfileParts";
import { SkeletonBlocks, SkeletonHead } from "./Skeleton";
import { SquadTab, type ListedPlayers } from "./SquadTab";
import type {
  ClubDetails,
  ClubPage,
  ClubSummary,
  ClubTeam,
  EarlierAbility,
  FmDate,
  NextMatch,
  SquadPlayer,
  StaffPage,
  StaffSummary,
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

/** Match sharpness below this is low, as stored: 70%. */
const LOW_SHARPNESS = 7000;

/** Cohesion with the club, and knowledge of the team's tactic, below this is low: both go up to 100. */
const LOW_COHESION = 50;
const LOW_TACTICS = 50;

/** A potential ability this far above the current one, or further, is room to grow. */
const GROWTH_ROOM = 20;

/** How many players a card names before it says how many more there are. */
const NAMES_SHOWN = 4;

/** The least width of a card, and the gap between two, in pixels: six fit the 924px of a 960px window (see App.css). */
const CARD_MIN_WIDTH = 136;
const CARD_GAP = 10;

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
}

export function MyClub({ version, gameDate, onOpenClub, onEmpty }: MyClubProps) {
  const [followed, setFollowed] = useState(followedUid);
  const found = useSubjects(version, followed);
  // Which of the user's clubs is shown, in a save with several managers; and whether the search for a club is open.
  const [chosen, setChosen] = useState(0);
  const [picking, setPicking] = useState(false);
  const subjects = found?.subjects;
  const subject = subjects?.[chosen] ?? subjects?.[0];
  const empty = subjects !== undefined && subjects.length === 0;
  // As many blocks stand in the page's skeleton as the page shows cards.
  const cardCount = shownHomeCards(useHomeCards()).length;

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
            <SkeletonBlocks count={cardCount} />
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
              tools={(teams, team) => <SquadExport teams={teams} team={team} />}
              extraView={{
                label: clubProfileText.tabs.staff,
                content: <MyClubStaff clubUid={subject.uid} version={version} />,
              }}
              overview={(team, { open, listed, onList }) => (
                <Attention
                  team={team}
                  version={version}
                  gameDate={gameDate}
                  onOpen={open}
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
                  {formatWage(finances.totalWageBudget)}
                  <span className="home-unit">{wagePerPeriod}</span>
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
  key: HomeCard;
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
 * The cards about the shown team's players that `shown` names, in its order. The one about contracts needs the game's
 * date, and is left out without it. The one about development says who rose and who fell since `month`, what each was
 * about a month ago where the records say.
 */
function cardsOf(
  team: ClubTeam,
  gameDate: FmDate | null,
  month: ReadonlyMap<number, EarlierAbility>,
  shown: readonly HomeCard[],
): Card[] {
  const players = team.players;
  const pick = (wanted: (player: SquadPlayer) => boolean, order: (a: SquadPlayer, b: SquadPlayer) => number) =>
    players.filter(wanted).sort(order);
  const several = (count: number) => (count > 1 ? `×${count}` : null);
  const best = (a: SquadPlayer, b: SquadPlayer) => b.currentAbility - a.currentAbility;
  // Those whose value the game has and is below `limit`, the lowest first.
  const low = (value: (player: SquadPlayer) => number | null, limit: number) =>
    pick(
      (player) => (value(player) ?? limit) < limit,
      (a, b) => (value(a) ?? 0) - (value(b) ?? 0),
    );

  const card = (key: HomeCard): Omit<Card, "key" | "title"> | null => {
    switch (key) {
      case "injured":
        return {
          hint: text.cards.injuredHint,
          players: pick((player) => player.injuries > 0, best),
          value: (player) => several(player.injuries),
        };
      case "banned":
        return {
          hint: text.cards.bannedHint,
          players: pick((player) => player.bans > 0, best),
          value: (player) => several(player.bans),
        };
      case "morale":
        return {
          hint: text.cards.lowMoraleHint(profileText.morale(LOW_MORALE)),
          players: low((player) => player.morale, LOW_MORALE),
          value: (player) => profileText.morale(player.morale),
        };
      case "tired":
        return {
          hint: text.cards.tiredHint(percentText(TIRED)),
          players: low((player) => player.condition, TIRED),
          value: (player) => percentText(player.condition),
        };
      case "contracts": {
        if (gameDate === null) {
          return null;
        }
        const limit = monthsAfter(gameDate, CONTRACT_MONTHS);
        const ends = (player: SquadPlayer) => (player.contractExpires ? dayNumber(player.contractExpires) : Infinity);
        return {
          hint: text.cards.contractsHint(CONTRACT_MONTHS),
          // A player here on loan has his contract with another club.
          players: pick(
            (player) => player.loan !== "in" && ends(player) <= limit,
            (a, b) => ends(a) - ends(b),
          ),
          value: (player) => formatDate(player.contractExpires),
          mild: true,
        };
      }
      case "development": {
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
        return {
          hint: text.cards.developmentHint,
          players: [...rose, ...fell],
          named: [...rose.slice(0, risers), ...fell.slice(0, NAMES_SHOWN - risers)],
          value: (player) => signed(gain(player)),
          mild: true,
        };
      }
      case "sharpness":
        return {
          hint: text.cards.lowSharpnessHint(percentText(LOW_SHARPNESS)),
          players: low((player) => player.matchSharpness, LOW_SHARPNESS),
          value: (player) => percentText(player.matchSharpness),
        };
      case "cohesion":
        return {
          hint: text.cards.lowCohesionHint(formatNumber(LOW_COHESION)),
          players: low((player) => player.cohesion, LOW_COHESION),
          value: (player) => (player.cohesion === null ? null : formatNumber(player.cohesion)),
        };
      case "tactics":
        return {
          hint: text.cards.lowTacticsHint(formatNumber(LOW_TACTICS)),
          players: low((player) => player.tactics, LOW_TACTICS),
          value: (player) => (player.tactics === null ? null : formatNumber(player.tactics)),
        };
      case "unrest":
        return {
          hint: text.cards.unrestHint,
          players: pick(
            (player) => player.concernedTeammates > 0,
            (a, b) => b.concernedTeammates - a.concernedTeammates,
          ),
          value: (player) => several(player.concernedTeammates),
        };
      case "growth": {
        const room = (player: SquadPlayer) => player.potentialAbility - player.currentAbility;
        return {
          hint: text.cards.growthHint(GROWTH_ROOM),
          players: pick(
            (player) => room(player) >= GROWTH_ROOM,
            (a, b) => room(b) - room(a),
          ),
          value: (player) => signed(room(player)),
          mild: true,
        };
      }
      case "loanedOut":
        return {
          hint: squadText.onLoanTitle,
          players: pick((player) => player.loan === "out", best),
          value: () => null,
          mild: true,
        };
      case "loanedIn":
        return {
          hint: squadText.loaneeTitle,
          players: pick((player) => player.loan === "in", best),
          value: () => null,
          mild: true,
        };
    }
  };
  return shown.flatMap((key) => {
    const made = card(key);
    return made ? [{ key, title: homeCardTitle(key), ...made }] : [];
  });
}

interface AttentionProps {
  team: ClubTeam;
  version: number;
  gameDate: FmDate | null;
  /** Opens a player's profile over the page; `from` takes focus back once it is closed. */
  onOpen: (player: SquadPlayer, from: HTMLElement) => void;
  /** The players the squad's table lists alone, from a card; null while it lists everyone. */
  listed: ListedPlayers | null;
  /** Lists only these players in the table, or everyone again (null). */
  onList: (list: ListedPlayers | null) => void;
}

/**
 * How many of `count` cards stand in a row of `box`: all of them where they fit, and otherwise as many as leave the
 * rows as even as they can be (twelve where nine fit are two rows of six, not nine and three). Null until the box is
 * measured, and where it cannot be: the style sheet's own rows then stand.
 */
function useCardsPerRow(box: RefObject<HTMLElement | null>, count: number): number | null {
  const [width, setWidth] = useState<number | null>(null);
  useLayoutEffect(() => {
    const element = box.current;
    if (!element) {
      return;
    }
    const measure = () => setWidth(element.clientWidth || null);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [box]);

  if (width === null || count === 0) {
    return null;
  }
  const fit = Math.max(1, Math.floor((width + CARD_GAP) / (CARD_MIN_WIDTH + CARD_GAP)));
  return Math.ceil(count / Math.ceil(count / fit));
}

/** What a card lists in the table: its title and its players. */
const listOf = (card: Card): ListedPlayers => ({ title: card.title, uids: card.players.map((player) => player.uid) });

/**
 * The cards between the team's summary and its actions: for each thing that needs a look, how many of the shown team's
 * players it is about and who they are, the worst first; then who rose and fell in the last month. A name opens the
 * player's profile over the page; the title of a card with players, or its "and N more", lists them alone in the
 * table, and pressed again lists everyone. The cards are all as wide and as tall as each other, one with nobody too,
 * which says so. The button after them opens the dialog that picks which cards are shown, and in what order.
 */
function Attention({ team, version, gameDate, onOpen, listed, onList }: AttentionProps) {
  const base = useId();
  const shown = shownHomeCards(useHomeCards());
  const [choosing, setChoosing] = useState(false);
  const chooser = useRef<HTMLButtonElement>(null);
  const row = useRef<HTMLDivElement>(null);
  // Once the dialog is gone its button has focus again: while it is up, it keeps focus inside itself.
  const wasChoosing = useRef(false);
  useEffect(() => {
    if (wasChoosing.current && !choosing) {
      chooser.current?.focus();
    }
    wasChoosing.current = choosing;
  }, [choosing]);
  // The records are asked for only while the card that shows them is on the page.
  const month = useEarlierAbilities(
    shown.includes("development") ? team.players.map((player) => player.uid) : [],
    version,
    DEVELOPMENT_DAYS,
  );
  const cards = cardsOf(team, gameDate, month, shown);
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
  const perRow = useCardsPerRow(row, cards.length);

  return (
    <div className="home-overview">
      <div
        ref={row}
        className="home-cards"
        role="group"
        aria-label={text.cards.label}
        style={perRow === null ? undefined : { gridTemplateColumns: `repeat(${perRow}, minmax(0, 1fr))` }}
      >
        {cards.map((card) => {
          const count = card.players.length;
          const named = (card.named ?? card.players).slice(0, NAMES_SHOWN);
          const more = count - named.length;
          const tone = count === 0 ? "calm" : card.mild ? "mild" : "alert";
          return (
            <section
              key={card.key}
              className={`home-card ${tone}`}
              data-card={card.key}
              aria-labelledby={`${base}-${card.key}`}
            >
              <div className="home-card-head">
                <h3 id={`${base}-${card.key}`} data-tip={card.hint}>
                  {count === 0 ? (
                    card.title
                  ) : (
                    <button type="button" aria-pressed={listed?.title === card.title} onClick={() => toggle(card)}>
                      {card.title}
                    </button>
                  )}
                </h3>
                <span className="home-card-count figure">{count}</span>
              </div>
              {count === 0 ? (
                <p className="home-card-none">{text.cards.none}</p>
              ) : (
                <ul>
                  {named.map((player) => {
                    const value = card.value(player);
                    return (
                      <li key={player.uid}>
                        <button
                          type="button"
                          className="name-link"
                          aria-haspopup="dialog"
                          title={squadText.openProfile}
                          data-mini={`player:${player.uid}`}
                          onClick={(event) => onOpen(player, event.currentTarget)}
                        >
                          {player.name}
                        </button>
                        {value !== null && <span className="home-card-value">{value}</span>}
                      </li>
                    );
                  })}
                  {more > 0 && (
                    <li className="home-card-more">
                      <button type="button" className="name-link" onClick={() => toggle(card)}>
                        {text.cards.more(more)}
                      </button>
                    </li>
                  )}
                </ul>
              )}
            </section>
          );
        })}
      </div>
      <button
        ref={chooser}
        type="button"
        className="home-cards-choose"
        aria-haspopup="dialog"
        aria-label={text.cards.choose}
        data-tip={text.cards.choose}
        onClick={() => setChoosing(true)}
      >
        <svg viewBox="0 0 20 20" aria-hidden="true">
          <path d="M3 5.5h7m4 0h3M3 10h2m4 0h8M3 14.5h8m4 0h2" />
          <circle cx="12" cy="5.5" r="2" />
          <circle cx="7" cy="10" r="2" />
          <circle cx="13" cy="14.5" r="2" />
        </svg>
      </button>
      {choosing && <HomeCardsDialog onClose={() => setChoosing(false)} />}
    </div>
  );
}
