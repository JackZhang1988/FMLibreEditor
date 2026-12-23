// Shapes returned by the Rust commands in src-tauri/src/lib.rs.

export type Storefront = "gamePass" | "steam" | "epic" | "unknown";

export interface GameInfo {
  pid: number;
  exePath: string;
  storefront: Storefront;
  edition: number | null;
  packageFullName: string | null;
  /** Package version of a Game Pass install, e.g. "0.9.2355.0". */
  packageVersion: string | null;
  /** Steam's build id of a Steam install, e.g. "26227640". */
  steamBuild: string | null;
}

/**
 * How a Rust command fails: a code such as "edit.outOfRange", the values its message names, and the message in
 * English. `describeError` (format.ts) words it in the language of the window.
 */
export interface Failure {
  code: string;
  params: Record<string, string>;
  message: string;
}

export interface DetectedGame {
  pid: number;
  info: GameInfo | null;
  pluginLoaded: boolean;
  error: Failure | null;
}

export interface Detection {
  elevated: boolean;
  games: DetectedGame[];
  /** macOS: whether the game loads the bridge, without which the app cannot reach it; null elsewhere. */
  bridge: BridgeInfo | null;
}

/** How far the bridge is set up on macOS: the library FM27 loads so that the app can reach its memory. */
export interface BridgeInfo {
  /** Whether starting the game from Steam loads the bridge. */
  ready: boolean;
  installed: boolean;
  /** The launch option that loads the bridge, to set in Steam by hand. */
  launchOption: string;
  steamRunning: boolean;
  /** FM27's launch options in each Steam account on this Mac. */
  accounts: { id: string; launchOptions: string | null; loadsBridge: boolean }[];
}

export interface ArrayRef {
  pairRva: number;
  count: number;
  /** Share of the sampled elements that decoded as the expected entity: by a name, or in the profile's place by their other fields. */
  confidence: number;
  /** Share of the sampled elements with a name that reads as one. */
  named: number;
  /** Whether the build profile gave the place; otherwise a scan found it. */
  fromProfile: boolean;
}

export interface EntityArrays {
  players: ArrayRef | null;
  staff: ArrayRef | null;
  clubs: ArrayRef | null;
  fromProfile: boolean;
}

export interface ConnectionInfo {
  game: GameInfo;
  profile: string | null;
  arrays: EntityArrays;
  players: number;
  staff: number;
  clubs: number;
  /** Current in-game date, when it could be read. */
  gameDate: FmDate | null;
  loadMs: number;
  /**
   * Whether edits can be written: the system let the app open the game for writing (`writable`), and the game is a
   * build the editor knows or editing it was allowed (`allow_editing`).
   */
  editable: boolean;
  /** Whether the system let the app open the game for writing; without it nothing can be edited. */
  writable: boolean;
  /** Whether the editor has a profile for this build of the game: one it was checked with. */
  knownBuild: boolean;
  /** Whether the editor can tell whose profile is open in the game: Current profile is offered only then. */
  readsCurrentPerson: boolean;
  /** Whether the game's layout tells women from men, players and staff alike: the lists offer that filter only then. */
  genderKnown: boolean;
  /**
   * Whether the game's layout places its mark of the players it made: the player list offers the newgens' filter only
   * then.
   */
  madeByGameKnown: boolean;
  /**
   * Whether a human manager runs a club: only then does the player list leave the players of the user's clubs out,
   * and the filter bar says so.
   */
  ownsClubs: boolean;
  /**
   * Whether a transfer can be arranged for the game to make the next day (`arrange_transfer`): the game's layout places
   * its transfers, and the editor can take memory of the game's own (Windows).
   */
  arrangesTransfers: boolean;
  /** Whether a loan can be arranged the same way (`arrange_loan`): the layout places the game's loan offers too. */
  arrangesLoans: boolean;
  /** Whether an arranged transfer can include a share of the next sale. */
  arrangesSellOn: boolean;
  arrangesProfitShare: boolean;
  /** What the checks the editor makes before it writes found on this game. */
  health: Health;
  /** Only from `connect`: what it froze again of what was frozen in this save before, when there was any. */
  refrozen?: Refrozen;
}

export interface ReloadInfo {
  players: number;
  staff: number;
  clubs: number;
  gameDate: FmDate | null;
  /** The checks, run again with the game as it is now. */
  health: Health;
  /**
   * Only when the game has loaded another save since: what was frozen in that one before and is frozen again, when
   * there was any. What was frozen in the save before is not held in this one.
   */
  refrozen?: Refrozen;
}

/**
 * How an export writes the players, staff or clubs (`ExportFormat` in export.rs): CSV with commas or with semicolons (what
 * Excel takes where decimals are written with a comma), or JSON.
 */
export type ExportFormat = "csv" | "csvSemicolon" | "json";

/** What can be exported: the player, staff and club lists. */
export type ExportEntity = Entity;

/** Which changes the Changes view lists: all of them, those of this connection, or the earlier ones from the history. */
export type SessionChoice = "all" | "this" | "earlier";

/** What an export wrote, and where: the file, its name and its folder. */
export interface ExportReport {
  path: string;
  file: string;
  folder: string;
  /** The players, staff, clubs or changes written. */
  count: number;
  /** Players, staff or clubs whose objects changed while they were read: left out. */
  skipped: number;
}

/**
 * One change of the Changes view as its export to CSV sends it (`ChangeRow` in export.rs): what the log holds of it,
 * and the texts only this window has, since they depend on its language, its currency and its time zone.
 */
export interface ChangeExportRow {
  /** When it was written: the local time with its offset from UTC, ISO 8601 ("2026-11-13T16:06:09+03:00"). */
  time: string;
  name: string;
  uid: number;
  entity: EditEntity;
  /** The field's key. */
  field: string;
  /** The field's name in the language of the window. */
  fieldLabel: string;
  /** The values as stored. */
  old: number;
  new: number;
  /** The same values as the Changes view shows them. */
  oldShown: string;
  newShown: string;
  /** What the view says under them, apart by " | ": the other player of a swap, a fee. */
  notes: string;
  batch: number | null;
  /** When it was undone, written as `time` is. */
  undoneAt: string | null;
  earlier: boolean;
  inGame?: boolean;
}

/**
 * What connecting froze again of what the app remembers as frozen in this save: the players' attributes, their energy
 * and match sharpness (`fitness`), the attributes of staff, and the clubs' money, by name, the stadiums given the names
 * the editor gave them again, by those names, and how many it left for later, still remembered (FMLibreEditor cannot
 * write to this version of the game yet, or a check did not pass).
 */
export interface Refrozen {
  players: string[];
  staff: string[];
  clubs: string[];
  fitness: string[];
  positions: string[];
  stadiums: string[];
  /** The players whose boost for the match holds again, the game being on its day (see `boost_team`). */
  boosted: string[];
  /** The players whose attributes went back as they were, the day of their boost being over. */
  putBack: string[];
  /** The players whose development is paced again (see `set_development_speed`). */
  development: string[];
  waiting: number;
}

/** What the app knows about the career the game has loaded (see `career`). */
export interface CareerInfo {
  /** The name the user gave it, else its save file's; null where neither is known. */
  name: string | null;
  /** Whether that name is the user's own. */
  named: boolean;
  /** Whether it is a save to try things in. */
  test: boolean;
  /** Whether the save's file is known, which tells the career from a copy of it. */
  fileKnown: boolean;
  /** Whether what was frozen and sped up in it waits for the user's word (see `turn_on_career`). */
  heldBack: boolean;
  /** How many freezes and how many development speeds it has: those that are on, or those that wait. */
  frozen: number;
  development: number;
  /** For a save the app has not seen: the careers it may be, last seen first (see `continue_career`). */
  earlier: EarlierCareer[];
}

/** Players, staff and clubs by UID, each kind in a list of its own (see `KeptLists`). */
export interface Kept {
  players: number[];
  staff: number[];
  clubs: number[];
}

/**
 * The career's favourites, in the order they were marked, and the profiles it opened last, newest first (see
 * `kept_lists`). Both are empty for a save with no human manager.
 */
export interface KeptLists {
  favourites: Kept;
  recent: Kept;
}

/** A career the app knows, which a save it has not seen may be (see `CareerInfo.earlier`). */
export interface EarlierCareer {
  key: string;
  name: string | null;
  test: boolean;
  frozen: number;
  development: number;
  /** How many changes its history lists. */
  changes: number;
}

/** From `continue_career` and `turn_on_career`: the career now, and what was frozen again in it. */
export interface CareerOpened {
  career: CareerInfo | null;
  refrozen?: Refrozen;
}

/** From `unfreeze_all` and `normal_development`: how many were cleared, and the career now. */
export interface CareerCleared {
  cleared: number;
  career: CareerInfo | null;
}


/** How the players of a nation develop (see `nation_development`): how many the lists hold, and how many of them have
 * each development pace the app gives, by pace in hundredths of a point a month; those at the game's own pace are
 * left out. */
export interface NationDevelopment {
  players: number;
  speeds: Record<string, number>;
}

/** What freezing a player holds: his attributes, his energy and match sharpness ("fitness"), or his position ratings. */
export type FreezeKind = "attributes" | "fitness" | "positions";

/** From `freeze_team`: what freezing or unfreezing a team came to. */
/** Whether a team plays a match on the game's day, and the next day it plays one (see `matchDay`). */
export interface MatchDay {
  today: boolean;
  /** The first day after the game's day that it plays a match on; null when the game has arranged it none. */
  next: FmDate | null;
}

/** A team's next match, on the game's day or after it, and whom against (see `nextMatch`). */
export interface NextMatch {
  day: FmDate;
  /** Whether the team plays it at home. */
  home: boolean;
  /** Null where the other team is neither a club's the lists have nor a nation's. */
  opponent: Opponent | null;
}

/** The other team of a match: a club's (`club`), by the club's UID and name, or a nation's, by its national team's. */
export interface Opponent {
  uid: number;
  name: string;
  club: boolean;
}

export interface TeamFreeze {
  /** How many of its players were frozen, or unfrozen, now: not those that already were. */
  changed: number;
  /** Its players who could not be frozen, and why (`field` is the `FreezeKind`). */
  failed: { uid: number; name: string; field: string; error: Failure }[];
}

/**
 * What a check the editor makes before it writes looks at (`Check` in health.rs). One that does not pass leaves
 * what it covers read-only; without the in-game date, no ages are shown.
 */
export type CheckKey =
  | "gameDate"
  | "players"
  | "positions"
  | "attributes"
  | "personality"
  | "liveValues"
  | "contracts"
  | "teams"
  | "staff"
  | "clubs"
  | "cohesion"
  | "tactics";

/** What one check found: how many of the players, staff or clubs it looked at fit. */
export interface CheckResult {
  check: CheckKey;
  passed: boolean;
  fit: number;
  sampled: number;
}

/** What the checks found on the running game, every check in a fixed order. */
export interface Health {
  results: CheckResult[];
}

export interface ClubSummary {
  uid: number;
  /** Full name, e.g. "Tottenham Hotspur". */
  name: string;
  shortName: string | null;
  /** A women's club. */
  women: boolean;
  /** 0–10000. */
  reputation: number | null;
  founded: number | null;
  /** The nation the club is from, as its profile in the game names it (Wales for Cardiff City), and its UID. */
  nation: string | null;
  nationUid: number | null;
  /** The league its first team plays in this season, its UID and the nation whose league it is; none outside them. */
  league: string | null;
  leagueUid: number | null;
  leagueNation: string | null;
  /** Its two colours, each 0xRRGGBB (see clubColours.ts); null where the game's layout does not place them. */
  colours: { foreground: number; background: number } | null;
}

/** A nation's men's or women's national team, as the National teams list shows it (see `search_national_teams`). */
export interface NationalTeamSummary {
  /** The UID of its container: the nation's for a men's team, a number of its own for a women's. */
  uid: number;
  /** The nation's name, in the game's language, and its three-letter code. */
  name: string;
  code: string | null;
  nationUid: number;
  /** A women's team. */
  women: boolean;
  /** 0–10000, from the senior team; null for the one team the game gives none. */
  reputation: number | null;
  /** How many players the senior team lists. */
  players: number;
  /** Its two colours, kept as a club's are; null where the game's layout does not place them. */
  colours: { foreground: number; background: number } | null;
}

/**
 * One of the teams of a nation's men's or women's national team: its senior team or one of its youth teams (see
 * `national_squad`).
 */
export interface NationalSide {
  /** Where it is in the game's list of the nation's teams; 0 is the senior team. */
  index: number;
  /**
   * The game's code for the kind of team, the same as a club team's: 0 the senior team, 10 the under-21s (see
   * `nationalTeamLabel`). No two teams of a nation share one.
   */
  kind: number;
  /** The oldest its players may be; null for a team without a limit. */
  ageLimit: number | null;
  /** 0–10000. */
  reputation: number;
  /** How many players it lists. */
  players: number;
}

/**
 * A nation's settings, as the pre-game editor shows them (see `national_squad`): the codes the game keeps for the game
 * importance and the state of development, and the numbers of the federation and the attendance.
 */
export interface NationSettings {
  /** 1 Very important, 2 Important, 3 Fairly unimportant, 4 Unimportant; 0 Not set. */
  gameImportance: number | null;
  /** 0–20. */
  faFinancialPower: number | null;
  /** 0–20. */
  faPatience: number | null;
  /** 0–250,000, with the least and most it may be. */
  attendance: number | null;
  minAttendance: number | null;
  maxAttendance: number | null;
  /** 0–20, of the nation, shared by its men's and women's teams. */
  economicFactor: number | null;
  /** 1 Developed state, 2 Developing state, 3 Lower developed state; 0 Not set. Of the nation, shared by its teams. */
  stateOfDevelopment: number | null;
}

/**
 * A national team as its profile shows it (see `national_squad`): its list row, its teams, and the one asked for with
 * its players (`squad.kind`).
 */
export interface NationalProfile {
  team: NationalTeamSummary;
  teams: NationalSide[];
  squad: ClubTeam;
  /** What the profile shows of the nation and its federation; null where this version of the game has it unplaced. */
  nation: NationDetails | null;
  /** The youth rating of the national team's football, 0–200; null where this version of the game has it unplaced. */
  youthRating: number | null;
  /** The settings of the nation's men's or women's team; null where this version of the game has them unplaced. */
  settings: NationSettings | null;
}

/**
 * What a national team's profile shows of its nation and federation, as the game's nation page and staff list show it
 * (see docs/recon/fm27-national-teams.md). The staff are the federation's for the men's or the women's teams.
 */
export interface NationDetails {
  /** The year the federation was founded; null where the game has none. */
  founded: number | null;
  /** The continent's name, in the game's language. */
  continent: string | null;
  /** Grouped by team, in the order the teams are listed. */
  staff: FederationMember[];
  /**
   * Its world ranking: its place in the game's latest monthly ranking and the points it has now (its matches since may
   * have moved them); null where the build's layout does not place it or the game has none for it.
   */
  ranking: { rank: number; points: number } | null;
}

/** A member of a federation's staff: his job in the national team, and the kind of the team (see `NationalSide`). */
export interface FederationMember {
  member: StaffSummary;
  /** An FM job code, as `StaffSummary.job`; not the job at his club, which `member` has. */
  job: number | null;
  teamKind: number | null;
}

/**
 * Whether this build of the game has national teams the editor can show: when it has not, `reason` says "build" (nobody
 * has found where this build keeps them) or "unreadable" (the profile places them, but what is there does not read as
 * the game's).
 */
export interface NationalStatus {
  available: boolean;
  reason?: "build" | "unreadable";
  teams: number;
}

/** A league the clubs play in, for the club list's filter (see `club_leagues`). */
export interface League {
  uid: number;
  /** In the game's language. */
  name: string;
  /** The nation whose league it is. */
  nation: string | null;
  /** How many of the clubs play in it. */
  clubs: number;
  /** The highest reputation among them, 0–10000. */
  reputation: number;
}

/** Why a club's finances show no prize money on this version of the game (`league_prizes`). */
export type PrizeUnavailable = "build" | "unreadable";

/** One sponsorship deal a club holds (`club_sponsorships`), amounts in pounds. */
export interface Sponsorship {
  /** The game's number for the kind of deal. */
  kind: number;
  /** As the game's Sponsorship screen names the kind, in English; none where no name is known. */
  name: string | null;
  start: FmDate | null;
  end: FmDate | null;
  /** Whole years the deal runs. */
  years: number | null;
  total: number;
  perSeason: number;
  /** The percentage the amount falls by on relegation (or, where `rises`, rises by on promotion): 0 for none. */
  percent: number;
  rises: boolean;
  reputation: number;
  /** Whether it ended before the game's date; none where the date is not known. */
  ended: boolean | null;
}

/** A club's sponsorship deals, or why this version of the game shows none (`club_sponsorships`). */
export interface ClubSponsorships {
  /** "build": nobody has checked the deals on this build yet; "unreadable": it was checked, but what the editor found does not read as the game's. */
  unavailable: PrizeUnavailable | null;
  deals: Sponsorship[];
}

/**
 * One of the game's substitution rules (docs/recon/fm27-league-rules.md, "Substitutes on the bench"): how many
 * substitutes a team may name, how many may come on, in how many stoppages where the rule limits them, and how many
 * more in extra time where it allows some.
 */
export interface SubstitutionRule {
  named: number;
  used: number;
  windows: number | null;
  extraTime: number | null;
}

/** A substitution rule with its number in the game's table (0 to 91). */
export interface SubstitutionOption extends SubstitutionRule {
  number: number;
}

/**
 * The substitution rule of each competition being played, as its league stages' settings hold it
 * (`competition_substitutes`), and the rules the editor offers, sorted by how many are named, then used. `unavailable`
 * says why none was read: "layout" (the build's layout does not place them), "build" or "unreadable" (as for prize
 * money). A competition's own `unavailable`: "mixed" (its stages hold different rules), "unreadable" (a number past the
 * game's table), "noSettings" (no league stage of it has started).
 */
export interface SubstitutesRead {
  unavailable: "layout" | "build" | "unreadable" | null;
  competitions: Record<
    number,
    { rule: SubstitutionOption | null; unavailable: "mixed" | "unreadable" | "noSettings" | null }
  >;
  options: SubstitutionOption[];
}

/** What the league of a club pays, or why this version of the game shows none (`league_prizes`). */
export interface LeaguePrizes {
  unavailable: PrizeUnavailable | null;
  /** None where the club plays in no league, or its league pays nothing. */
  league: CompetitionPrizes | null;
}

/** An amount of prize money to set, in pounds (`set_league_prizes`). */
export type PrizeInput =
  | { kind: "place"; place: number; pounds: number }
  | { kind: "win" | "draw" | "loss"; pounds: number };

/** The changes `set_league_prizes` logged, and what the league pays now. */
export interface LeaguePrizesSet {
  changes: LoggedChange[];
  league: CompetitionPrizes | null;
}

/** A competition that pays prize money, and what its stages pay. */
export interface CompetitionPrizes {
  uid: number;
  /** In the game's language. */
  name: string;
  shortName: string | null;
  /** The nation whose competition it is; none for a continent's. */
  nationUid: number | null;
  nation: string | null;
  /** A stage being played before one that has not started yet, then the longest list first. */
  stages: StagePrizes[];
}

/** What one or more settings of a competition's stages pay, alike in every amount, in pounds. */
export interface StagePrizes {
  /** Whether the stage has not started yet. */
  future: boolean;
  /** How many settings pay these amounts: one per group of a group stage. A change is written to each of them. */
  count: number;
  /** By final position, the first place first; empty where the stage pays only per match. */
  byPosition: number[];
  win: number;
  draw: number;
  loss: number;
}

/** Why the Competitions tab shows no squad rules on this version of the game (`competition_rules`). */
export type RuleUnavailable = "build" | "unreadable";

/** Which season's list a squad rule is in. */
export type RuleSeason = "current" | "next";

/** One rule a competition's squads are registered and picked under, as a season's list holds it. */
export interface SquadRule {
  /** The game's number for the kind of rule, and its name for it (`all_foreign_players_in_squad`) where it has one. */
  kind: number;
  name: string | null;
  /** Which way the value limits: -1 at most, 1 at least. */
  compare: number;
  value: number;
  /** The key of the rule's condition, four characters (`tfrd`, `1yol`); null for a rule with none. */
  condition: string | null;
  /** For a rule about the teams of a division (`tfrd`): the UID of that division's competition. */
  conditionCompetition: number | null;
  /**
   * The rule in the nation's rules a save keeps, which the game makes the list from when it loads one; null where they
   * hold no such rule, which the editor then leaves alone.
   */
  source: { value: number; fromYear: number | null; toYear: number | null } | null;
  /**
   * Whether the game keeps the rule in no record at all: its competition is no nation's (UEFA's Champions League), and
   * the game makes its rules itself whenever it loads a save. The editor changes such a rule in the running game and
   * holds it (see `HeldRule`).
   */
  unsaved: boolean;
}

/**
 * A squad rule the editor holds: of a competition whose rules the game keeps in no record. The editor gave it `value`
 * and writes that again whenever it reads the game anew; `original` is the game's own count.
 */
export interface HeldRule {
  /** The competition of the lowest UID among those played under the same lists: the rule is theirs all. */
  competition: number;
  season: RuleSeason;
  kind: number;
  compare: number;
  condition: string | null;
  conditionCompetition: number | null;
  value: number;
  original: number;
}

/** The squad rules of a competition, this season and the next (`competition_rules`). */
export interface CompetitionRules {
  uid: number;
  /** In the game's language. */
  name: string;
  shortName: string | null;
  /** The nation whose competition it is; none for a continent's. */
  nationUid: number | null;
  nation: string | null;
  /** The level of the division in its nation, 0 for the top one; null for a competition that says none. */
  level: number | null;
  /** The year this season began in, as the nation's rules count seasons; null where the in-game date is not known. */
  season: number | null;
  /** The day of the year the nation's seasons turn on; null for a competition of no nation, or where none is given. */
  seasonTurn: { month: number; day: number } | null;
  current: SquadRule[];
  /** Null where the game holds no rules for the next season. */
  next: SquadRule[] | null;
  /** The other competitions played under the same lists, by UID: a change of a rule is theirs too. */
  sharedWith: number[];
  /** Whether the game keeps its rules in no record (see `SquadRule.unsaved`). */
  unsaved: boolean;
  /**
   * The days its squads are registered by this season, where the game keeps such days for it (UEFA's): how many, and
   * the most players a squad may register by each (null where they differ). A change of the squad's size is theirs too.
   */
  registration: { days: number; most: number | null } | null;
}

/** The competitions' squad rules, or why this version of the game shows none (`competition_rules`). */
export interface CompetitionRulesRead {
  unavailable: RuleUnavailable | null;
  /** Every competition the game is playing: about a quarter have no squad rule this season or the next. */
  competitions: CompetitionRules[];
  /** The rules the editor holds in this save. */
  held: HeldRule[];
}

/** A squad rule to set (`set_competition_rules`): the rule at a place of a season's list, as it was shown, to a count. */
export interface RuleInput {
  season: RuleSeason;
  /** The rule's place in the season's list, from 0. */
  rule: number;
  /** What the list showed there: the kind of rule, and its count. */
  kind: number;
  from: number;
  value: number;
}

/** The changes `set_competition_rules` logged, and the competitions' rules now. */
export interface CompetitionRulesSet {
  changes: LoggedChange[];
  competitions: CompetitionRules[];
  held: HeldRule[];
}

export interface ClubPage {
  total: number;
  rows: ClubSummary[];
}

export interface Finances {
  /** Pounds. */
  balance: number;
  /** Pounds. */
  transferBudget: number;
  /** Pounds per week. */
  wageBudget: number;
  /** Pounds per week. */
  totalWageBudget: number;
  /** Average match ticket, pounds. */
  ticketPrice: number;
}

export interface ClubDetails extends ClubSummary {
  seasonTickets: number | null;
  socialMedia: number | null;
  /** hardcore, core, family, fair_weather, corporate, casual → percent; empty when unknown. */
  supporterMix: Record<string, number>;
  /** loyalty, passion, patience, affluence, temperament, expectations → 1–20; empty when unknown. */
  supporterTraits: Record<string, number>;
  /** training, youth_facilities, youth_coaching, youth_recruitment and (with finances) corporate → 1–20. */
  facilities: Record<string, number>;
  /** Only clubs in the leagues being played have finances. */
  finances: Finances | null;
  /** The stadium the senior team plays at; null when it could not be read. */
  stadium: Stadium | null;
  /** How many come to its matches, and the least and most the game lets come; null where the editor does not read them. */
  attendance: Attendance | null;
  /** Its rivals, the strongest rivalry first; empty where it has none or the editor does not read them. */
  rivals: Rival[];
  /**
   * What it took in and paid out, item by item, for this month, last month, this season and last season; empty for a
   * club without the full finance record, or where the editor does not read them.
   */
  financePeriods: FinancePeriod[];
}

/** How many come to a club's matches, and the least and most the game lets come (fields attendance, min_attendance, max_attendance). */
export interface Attendance {
  average: number;
  minimum: number;
  maximum: number;
}

/**
 * One of a club's rivals and the strength of the rivalry, 1 to 100. The game's Club Info page shows those of
 * `SHOWN_RIVALRY` and up: from `FIERCE_RIVALRY` up under Rivalries ("Fierce"), the rest under Other Rivals.
 */
export interface Rival {
  uid: number;
  name: string | null;
  strength: number;
}

/** The least strength the game shows a rivalry for, and the least it calls fierce. */
export const SHOWN_RIVALRY = 50;
export const FIERCE_RIVALRY = 85;

/** The periods of a club's income and expenditure, in their order. */
export type FinancePeriodKey = "thisMonth" | "lastMonth" | "thisSeason" | "lastSeason";

/**
 * What a club took in and paid out over one period, in pounds: the items the game names, in the order of its Income and
 * Expenditure pages, and `unnamed` for what it keeps where no row is known yet; together they make the page's total.
 */
export interface FinancePeriod {
  period: FinancePeriodKey;
  income: FinanceItem[];
  expenditure: FinanceItem[];
}

/** One item of a period: its key (`gate_receipts`, `player_wages`, ... or `unnamed`) and the pounds. */
export interface FinanceItem {
  key: string;
  amount: number;
}

/** A stadium's name and capacities, as stored. */
export interface Stadium {
  name: string | null;
  capacity: number;
  seating: number;
  /** The capacity in use when the game limits it; 0 when it does not. */
  used: number;
  /** The most it can be expanded to. */
  expansion: number;
}

/**
 * A stadium's name as `stadium_name` reads it, with the names it can take: `minBytes` to `maxBytes` bytes of UTF-8.
 * Any name up to 80 bytes, written over the old one when it fits its block or given a string of its own; where the
 * editor could not take memory in the game, only one that keeps the size of the old one's block, and only for a name
 * the stadium alone holds (`holders` 1).
 */
export interface StadiumName {
  name: string;
  holders: number;
  renamable: boolean;
  minBytes: number;
  maxBytes: number;
}

/**
 * Which of a person's names (`NameKind` in `names.rs`): his first, last or common name, each an entry of one of the
 * game's tables of names, or his full name, a text of his own.
 */
export type NameKind = "first" | "last" | "common" | "full";

/**
 * A player's names as `player_names` reads them. A common or full name is null when he has none; first and last names
 * are always there. `room` is how many more new first, last and common names the game's tables take before the game
 * makes room itself (it does when it names new players and staff, and a save loaded again has some): a new name of a
 * kind with no room is refused (`names.noRoom`). It is null where the editor cannot change names in this game. A
 * name takes at most `longest` bytes of UTF-8.
 */
export interface PersonNames {
  first: string | null;
  last: string | null;
  common: string | null;
  full: string | null;
  room: [number, number, number] | null;
  longest: number;
}

/** A manager, coach, scout, director or other non-playing person. */
export interface StaffSummary {
  uid: number;
  name: string;
  fullName: string | null;
  dateOfBirth: FmDate | null;
  age: number | null;
  nation: string | null;
  /** The nation's UID, for its flag (see pictures.ts). */
  nationUid: number | null;
  /** The employer. */
  club: string | null;
  /** The employer's UID, for its logo (see pictures.ts). */
  clubUid: number | null;
  /** FM job code from the contract; see `jobLabel` in labels.ts. */
  job: number | null;
  currentAbility: number;
  potentialAbility: number;
  /** The manager the user controls in this save. */
  isHuman: boolean;
}

export interface StaffPage {
  total: number;
  rows: StaffSummary[];
  /** The values of the added columns asked for (see `ExtraValues`). */
  extra?: (number | null)[][];
}

export interface StaffTeam {
  index: number;
  kind: number;
  ageLimit: number | null;
}

export interface StaffContract {
  /** Pounds per week. */
  wage: number;
  signed: FmDate | null;
  expires: FmDate | null;
  joined: FmDate | null;
  job: number;
  team: StaffTeam | null;
}

export interface StaffDetails extends StaffSummary {
  reputation: Reputation;
  /** Same keys as a player's personality. */
  personality: Record<string, number>;
  /**
   * attacking, defending, fitness, goalkeeping, possession, set_pieces, tactical, technical,
   * working_with_youngsters, authority, determination, motivating, people_management,
   * data_analysis, judging_ability, judging_potential, judging_staff, negotiating,
   * tactical_knowledge, physiotherapy, sports_science → raw and shown value (1–20).
   */
  attributes: Record<string, Attribute>;
  contract: StaffContract | null;
  clubTeams: StaffTeam[];
  /**
   * Whether the game's No Sacking keeps the board from ever sacking him (the editable field "unsackable"): only for the
   * human manager, on a build whose layout places it; null for anyone else.
   */
  unsackable: boolean | null;
  /** Whether the editor can read the retirements the game has planned in this version of the game. */
  retirementKnown: boolean;
  /** The date the game plans him to retire on; null when it has planned none (or `retirementKnown` is false). */
  retires: FmDate | null;
}

export interface FmDate {
  year: number;
  month: number;
  day: number;
}

/**
 * How a player's abilities, value and attributes went, from the records the app keeps of a career: one every week or
 * so of the game's time it read the game.
 */
export interface PlayerProgress {
  /**
   * The dates of the records since the first that holds him, the oldest first, and the game's date as the last: what
   * he is now. Only that one while there is no record of him before today; none where the game's date is not known.
   */
  dates: FmDate[];
  /**
   * For each field that has a value ("current_ability", "potential_ability", "value" in pounds, the attributes by
   * key, 1–20, and "development_given", all the current ability the app had given him under a pace), its value on
   * each of the dates; null before the first record that holds one.
   */
  series: Record<string, (number | null)[]>;
  /** Whether the app keeps records of this career. */
  recording: boolean;
}

/** A player's current ability at the record he is compared with, and the date of that record. */
export interface EarlierAbility {
  uid: number;
  date: FmDate;
  currentAbility: number;
}

export interface PlayerSummary {
  uid: number;
  name: string;
  fullName: string | null;
  dateOfBirth: FmDate | null;
  /** Age on the in-game date. */
  age: number | null;
  nation: string | null;
  /** The nation's UID, for its flag (see pictures.ts). */
  nationUid: number | null;
  club: string | null;
  /** The club's UID, for its logo (see pictures.ts). */
  clubUid: number | null;
  /** Position keys rated 15 or more, best first. */
  positions: string[];
  contractExpires: FmDate | null;
  currentAbility: number;
  potentialAbility: number;
  /** Known transfer value in pounds. */
  value: number | null;
  notForSale: boolean;
}

export interface PlayerPage {
  total: number;
  rows: PlayerSummary[];
  /**
   * For each row, the values of the added columns the search was asked for in `columns`, one per id in that order: a
   * number, or null where the game has none. Missing when none were asked for.
   */
  extra?: (number | null)[][];
}

/** A nation the nation field of a player or member of staff can be set to. */
export interface Nation {
  /** Where the game keeps it: the value of a nation field. */
  address: number;
  uid: number | null;
  name: string;
}

/** A bound on one attribute as FM shows it (1–20); either end may be left open. */
export interface AttributeBound {
  /** An attribute key of the list's entity: "finishing" for players, "tactical" for staff. */
  key: string;
  min?: number;
  max?: number;
}

/** The filters `search_players` and `search_staff` both take; omitted fields match everyone. */
export interface PersonFilter {
  /** true: women only; false: men only. Whom the game's layout cannot tell apart matches neither. */
  women?: boolean;
  minAge?: number;
  maxAge?: number;
  /** Inclusive bounds on current ability (1–200). */
  minCurrentAbility?: number;
  maxCurrentAbility?: number;
  /** Inclusive bounds on potential ability (1–200). */
  minPotentialAbility?: number;
  maxPotentialAbility?: number;
  /** Part of the nation's name; accents and case ignored. */
  nation?: string;
  /** Part of the club's name (the employer's, for staff); accents and case ignored. */
  club?: string;
  /** Only contracts ending on or before this date. */
  contractExpiresBy?: FmDate;
  /** Bounds on attributes, every one of which must hold. */
  attributes?: AttributeBound[];
  /** Only the people with these UIDs, e.g. the user's favourites; an empty list matches no one. */
  uids?: number[];
}

/** Filters for `search_players`; omitted fields match everyone. */
export interface PlayerFilter extends PersonFilter {
  /** A position key (gk, sw, dl, dc, dr, dm, ml, mc, mr, aml, amc, amr, st, wbl, wbr); rated 15+ there. */
  position?: string;
  /** Also matches part of a secondary nationality's name; with no `nation` it changes nothing. */
  nationSecondary?: boolean;
  /** Inclusive bounds on known transfer values, in pounds. */
  minValue?: number;
  maxValue?: number;
  /** Inclusive bounds on his height in centimetres; a player whose height is not known matches none. */
  minHeight?: number;
  maxHeight?: number;
  /** Inclusive bounds on his wage in pounds a week; a player without a contract matches none. */
  minWage?: number;
  maxWage?: number;
  /** Part of the name of a nation he was trained in, and of a club he was trained at (his homegrown status). */
  homegrownNation?: string;
  homegrownClub?: string;
  /** His stronger foot, as his two foot ratings tell it. */
  strongFoot?: "left" | "right";
  /** `true` keeps only players injured now, `false` only those who are not. */
  injured?: boolean;
  /** The same for bans. */
  banned?: boolean;
  /** Bits of traits he must have at least one of. */
  traits?: number[];
  /** Only players of the club with this UID, e.g. those a player can swap with. */
  clubUid?: number;
  /** Leaves out the players of the clubs the user's human managers run. */
  excludeOwnClub?: boolean;
  /** Only players without a club. */
  freeAgents?: boolean;
  /** Only players their club has put on the transfer list, and on the loan list. */
  transferListed?: boolean;
  loanListed?: boolean;
  /**
   * `true` for the players the game made (newgens) only, `false` for those of its database only; where the layout does
   * not place the game's mark, no one either way.
   */
  madeByGame?: boolean;
}

export type PlayerSort =
  | "currentAbility"
  | "potentialAbility"
  | "age"
  | "name"
  | "nation"
  | "club"
  | "contractExpires"
  | "value";

/**
 * A column the player list can add that it can be sorted by (see columns.tsx): its id, which for an attribute or a
 * position rating is the key `edit_fields` gives it.
 */
export type PlayerColumnSort =
  | "fullName"
  | "height"
  | "wage"
  | "transferListed"
  | "loanListed"
  | `attribute.${string}`
  | `position.${string}`;

/** Sort order for `search_players`; without one, results are by current ability, highest first. */
export interface PlayerOrder {
  by: PlayerSort | PlayerColumnSort;
  ascending: boolean;
}

/** Filters for `search_staff`; omitted fields match everyone. */
export interface StaffFilter extends PersonFilter {
  /** Job code (see `jobLabel`); its player-coach variant matches too. */
  job?: number;
  /** Only the staff of the club with this UID, as its Staff tab lists them (`club_staff`). */
  clubUid?: number;
  /** Only staff without a contract. */
  unemployed?: boolean;
}

export type StaffSort = "currentAbility" | "potentialAbility" | "age" | "name" | "nation" | "club";

/** A column the staff list can add that it can be sorted by (see columns.tsx), as for `PlayerColumnSort`. */
export type StaffColumnSort = "fullName" | "contractExpires" | `attribute.${string}`;

/** Sort order for `search_staff`; without one, the human manager comes first, then the highest current ability. */
export interface StaffOrder {
  by: StaffSort | StaffColumnSort;
  ascending: boolean;
}

/** Filters for `search_clubs`. */
export interface ClubFilter {
  /** true: women's clubs only; false: men's clubs only. */
  women?: boolean;
  /** Part of the name of the nation the club is from, accents and case ignored. */
  nation?: string;
  /** The UID of the league the club's first team plays in this season. */
  leagueUid?: number;
  /** Bounds on the reputation, 0–10000. */
  minReputation?: number;
  maxReputation?: number;
}

/** An attribute as stored (`raw`, 0–100) and as FM shows it (`value`, 1–20). */
export interface Attribute {
  raw: number;
  value: number;
}

export interface Reputation {
  home: number;
  current: number;
  world: number;
}

export interface International {
  caps: number;
  goals: number;
  u21Caps: number;
  u21Goals: number;
}

export interface Contract {
  /** Pounds per week. */
  wage: number;
  signed: FmDate | null;
  expires: FmDate | null;
  joined: FmDate | null;
  squadStatus: number;
  /**
   * The kind of contract (0 part-time, 1 full-time, 2 amateur, 3 youth, 4 non-contract, 10 and 11 the MLS's); null where
   * the game's layout does not know where it is.
   */
  contractType: number | null;
  squadNumber: number | null;
  transferListed: boolean;
  loanListed: boolean;
  /** Pounds per week. */
  loyaltyBonus: number;
  /** How happy he is, and how happy with his playing time, as FMRTE shows them (-100..100). */
  happiness: number;
  playingTimeHappiness: number;
  /** His clauses and bonuses, in the contract's order. */
  clauses: Clause[];
  /** His reasons to be unhappy, over ones too (`ended` set), in the order the game keeps them. */
  concerns: Concern[];
}

/** One of a player's reasons to be unhappy. */
export interface Concern {
  started: FmDate | null;
  /** When it was over; null while it lasts. */
  ended: FmDate | null;
  /** The game's code for what it is about; `concernMotive` words it with the game's sentence for it. */
  motive: number;
  /** 1 concerned, 2 internal. */
  kind: number;
  /**
   * The value the game picks the sentence of some motives by, and the entry's flags (see `reasons.ts`); null where
   * the layout does not place them.
   */
  wording: number | null;
  flags: number | null;
  /**
   * The teammate it is about, for a reason held about one: null for any other reason, and for a teammate the lists do
   * not know.
   */
  about: { uid: number; name: string } | null;
}

/** One of a contract's clauses or bonuses: a release clause, an appearance fee, a yearly wage rise... */
export interface Clause {
  /** Its place in the contract's list. */
  index: number;
  /** The game's code for what it is; `clauseText` names the known ones. */
  kind: number;
  /** Pounds; null for a clause without an amount. */
  amount: number | null;
  /** Goals, assists, matches, years or a percentage, by kind; null for most. */
  condition: number | null;
}

/** A row of the list and more. */
export interface PlayerDetails extends PlayerSummary {
  heightCm: number;
  /** Pounds; null when the club has not set one. */
  askingPrice: number | null;
  reputation: Reputation;
  international: International;
  /** gk, sw, dl, dc, dr, dm, ml, mc, mr, aml, amc, amr, st, wbl, wbr → 1–20 */
  positionRatings: Record<string, number>;
  /** adaptability, ambition, loyalty, pressure, professionalism, sportsmanship, temperament, controversy → 1–20 */
  personality: Record<string, number>;
  /** Whether the game made him (a newgen); null where the editor cannot tell. */
  madeByGame: boolean | null;
  /** Attribute key (e.g. "first_touch") → raw and shown value. */
  attributes: Record<string, Attribute>;
  contract: Contract | null;
  /** Energy ("condition") and match sharpness, 0–10000 for 0–100%: what the game changes every day. */
  condition: number;
  matchSharpness: number;
  /** How worn out he is by playing, as stored: -500 when fully rested, higher the more he needs a rest. */
  jadedness: number;
  /** His traits (preferred moves), by their bit: `trait.n` edits bit n; `traitName` names them. */
  traits: number[];
  /**
   * 1–20: his morale, which the game shows as his overall happiness ("Memnun" at 10, "Biraz Mutlu" at 11, "Aşırı
   * Mutlu" at 15 and 20 in the Turkish game) and FM Live Editor as morale ("Okay" at 10, "Very Good" at 15).
   */
  morale: number;
  /** His current injuries; empty when he has none. */
  injuries: Injury[];
  /** His current bans; empty when he has none. */
  bans: Ban[];
  /** His secondary nationalities, and the nations and clubs he was trained in (his homegrown status). */
  ties: Tie[];
  /** How many more ties his list has room for: the game sizes it to what it holds, and the editor allocates nothing. */
  tieRoom: number;
  /** Whether a tie can be added though his list has no room: the editor grows it. */
  tiesGrow: boolean;
  /** Whether the editor can read the retirements the game has planned in this version of the game. */
  retirementKnown: boolean;
  /** The date the game plans him to retire on; null when it has planned none (or `retirementKnown` is false). */
  retires: FmDate | null;
  /**
   * How many more clauses the list of his contract has room for: the game sizes it to what it holds, and the editor
   * allocates nothing, so a release clause can be added to few contracts.
   */
  clauseRoom: number;
  /** Where he is on loan, from his loan contract; null when he is not on loan (or the editor cannot tell). */
  loan: LoanDetails | null;
  /** The club he left when he last moved, and the day; null where the editor does not read it. */
  lastClub: { uid: number; name: string | null; left: FmDate | null } | null;
  /**
   * The shares of his next sale that clubs are owed, the sell-on clauses of the game's Finances > Clauses page; null
   * where the editor cannot read them on this version of the game.
   */
  saleShares: SaleShare[] | null;
}

/** A share of a player's next sale that a club is owed: the game pays it to the club when he is next sold. */
export interface SaleShare {
  playerUid: number;
  /** The club owed. */
  clubUid: number;
  club: string | null;
  /** The share, in percent. */
  percentage: number;
  /** For a share of the profit, the fee it is measured from, in pounds; null for a share of the whole fee. */
  over: number | null;
}

/** A share of a player's next sale, with the player, as a club's finances list it (`club_sale_shares`). */
export interface ClubSaleShare {
  player: PlayerSummary;
  share: SaleShare;
}

/** The sell-on clauses that concern a club (`club_sale_shares`): empty where the editor cannot read them. */
export interface ClubSaleShares {
  /** The shares the club is owed, of players it sold. */
  owed: ClubSaleShare[];
  /** The shares its players carry, owed to other clubs. */
  carried: ClubSaleShare[];
}

/**
 * A player's loan, as his loan contract says: the club he is on loan to, the club he belongs to, and the days it runs
 * from and to. `loan.expires` edits the day it ends; `recall_loan` makes it end on the game's date.
 */
export interface LoanDetails {
  /** The club he is on loan to. */
  clubUid: number | null;
  club: string | null;
  /** The club his own contract is with. */
  parentUid: number | null;
  parent: string | null;
  from: FmDate | null;
  /** The day the loan ends: the game brings him back then. */
  until: FmDate | null;
  /** His squad number at the club he is on loan to. */
  squadNumber: number | null;
  /** Pounds per week, as the loan contract holds it. */
  wage: number;
  /**
   * Where its end stands against the game's date: `today` is its last day, after which the game brings him back (one
   * day on); `passed` means the game has not done so when that day was over.
   */
  ends: LoanEnd;
  /** Whether the editor brought its end forward this session (Recall from loan, not undone). */
  recalled: boolean;
  /** What the clubs agreed, as the game's Loan Club tab shows it; null where the editor cannot read it. */
  terms: LoanTerms | null;
}

/** The terms of a loan, as the game's Loan Club tab shows them. */
export interface LoanTerms {
  /** His own club may recall him in the game ("Can be recalled"); the editor's recall works either way. */
  canBeRecalled: boolean;
  /** The loan may be ended early: false where the game says "Loan cannot be terminated". */
  canBeTerminated: boolean;
  /** He may play in cup matches, and against his own club. */
  cupMatches: boolean;
  againstOwnClub: boolean;
  /** Pounds: the fee for which the club he is on loan to may sign him for good; null for none. */
  optionFee: number | null;
  /** Pounds a month that club pays his own while he plays, and while he is not used; null for none. */
  monthlyFee: number | null;
  unusedFee: number | null;
  /** The flags as the game keeps them. */
  flags: number;
}

/** Where a loan's end stands against the game's date. */
export type LoanEnd = "later" | "today" | "passed" | "unknown";

/** What ties a player to a nation or club: a secondary nationality, or a nation or club he was trained in. */
/** "workPermit" is a nation he needs no work permit in (England, Scotland), for the days it has left. */
export type TieKind = "nationality" | "trainedInNation" | "trainedAtClub" | "workPermit";

/** One of a player's ties. */
export interface Tie {
  /** Where it is in his list: what changing or removing it names. */
  index: number;
  tie: TieKind;
  /** The UID of the nation or club, for its flag or logo. */
  targetUid: number;
  name: string | null;
  /** For a training, the homegrown rule it meets, by the game's code (see `homegrownRules`). */
  rule: number | null;
  /** For a nation he needs no work permit in, the days that has left. */
  days: number | null;
}

/** One current injury of a player. */
export interface Injury {
  /** The game's name for it, in the game's language; null when it could not be read. */
  name: string | null;
  started: FmDate | null;
  /** When he is expected back, at the soonest and at the latest. */
  backSoonest: FmDate | null;
  backLatest: FmDate | null;
}

/** One current ban of a player. */
export interface Ban {
  started: FmDate | null;
  /** How many matches he still has to miss. */
  matches: number;
}

/** What an edit is for. */
export type Entity = "player" | "staff" | "club";

/**
 * What a change can be made to: the lists' entities, a nation's national team (its senior team's reputation) and a
 * competition (its squad rules, which the Competitions tab changes; it has no fields of its own).
 */
export type EditEntity = Entity | "nationalTeam" | "competition";

/** A value of a player, member of staff or club that the editor can change, from `edit_fields`. */
export interface EditField {
  /**
   * People: "current_ability", "potential_ability", "height", "reputation.home", "international.caps",
   * "attribute.finishing", "position.st", "personality.ambition", "contract.wage", "contract.expires".
   * Players only: "contract.squad_number", "contract.squad_status", "contract.transfer_listed",
   * "contract.loan_listed".
   * Clubs: "reputation", "facilities.training", "facilities.youth_facilities", "facilities.youth_coaching",
   * "facilities.youth_recruitment", "facilities.corporate", "finance.balance", "finance.transfer_budget",
   * "finance.wage_budget", "finance.total_wage_budget".
   */
  key: string;
  entity: EditEntity;
  /**
   * "date": values are numbers like 20290630 (see `dateFromNumber` in editing.ts); "i32": money in pounds; "u32": a
   * count, such as a stadium's capacity; "flag": 0 or 1, a yes-or-no such as being on the transfer list; "pointer":
   * the address of another of the game's objects, such as a person's nation, picked from the ones the game has (see
   * `Nation`).
   */
  kind: "u8" | "i8" | "u16" | "i16" | "i32" | "u32" | "date" | "flag" | "pointer";
  /**
   * "attribute": stored 0–100, shown 1–20 (see `shownValue` in editing.ts); "percent": stored 0–10000, shown as a
   * percentage 0–100; "plain": shown as stored.
   */
  scale: "plain" | "attribute" | "percent";
  /** Smallest stored value the editor writes. */
  min: number;
  /** Largest stored value the editor writes. */
  max: number;
  /** A stored value meaning "none" that the field may also be set to, such as 255 for no squad number. */
  blank: number | null;
  /**
   * The only values the field takes, in the order to offer them, when it holds a code from a list (a squad status,
   * named by `squadStatusName`); null for any value of its range.
   */
  choices: number[] | null;
  /** Whether a mass edit may change the field; some are changed one person at a time. */
  mass: boolean;
}

/**
 * Field key → value as stored, from `read_values`. Only fields that can be edited now are there: no contract
 * fields without a contract, no contract end the game has not set, no finances for a club without full finances.
 */
export type FieldValues = Record<string, number>;

/** One value to write, as stored. */
export interface FieldEdit {
  field: string;
  value: number;
}

/**
 * A change written to the game, from `apply_edits` and `change_log`: by this connection, or earlier, listed from the
 * history the app keeps of each career.
 */
export interface LoggedChange {
  id: number;
  /** When it was written, in milliseconds since 1970. */
  at: number;
  /** The person's name when it was written. */
  name: string;
  entity: EditEntity;
  uid: number;
  /** The field's key. */
  field: string;
  /** The value before, as stored. */
  old: number;
  /** The value written, as stored. */
  new: number;
  /** When it was undone, if it was. */
  undoneAt: number | null;
  /** The mass edit it was part of (see `undo_batch`); null for an edit made in a profile. */
  batch: number | null;
  /**
   * Whether it was written before this connection: by this app before it was closed or connected again, or by another
   * copy of it. Such changes are listed from the history the app keeps of each career (a file per career in its data
   * folder), so that they are listed again after a restart.
   */
  earlier: boolean;
  /**
   * Whether Undo can take it back: always, for a change of this connection. An earlier change is written back as a new
   * edit would be, with every check, so only one that changed a value the editor would write back now: a move, healing,
   * a tie, a clause, a name and the like needed the game's memory as it was when they were made, and stay in the list as
   * history.
   */
  undoable: boolean;
  /** What the user wrote about the change (see `note_change`). */
  note?: string;
  /** Whether it is undone and can be written again as it was (see `redo_change`). */
  redoable: boolean;
  /**
   * For an earlier change that is not undone: whether the game held the value it wrote when the data was last read
   * (connecting, or Reload data). False when the game was not saved after the change, or has changed the value since.
   * Absent where the app does not look: healing, bans, cohesion, tactics, retirement, ties, clauses and captaincies.
   */
  inGame?: boolean;
  /**
   * For a change of a nation or a city of birth, which is logged with the objects' addresses as its values: their
   * names, which outlive the addresses; null where no name was found.
   */
  objects?: { from: string | null; to: string | null };
  /**
   * For an amount of prize money a club's league pays, logged as a change of the club's `prize.place.N`, `prize.win`,
   * `prize.draw` or `prize.loss` in pounds: the league, and how many of its settings were changed alike.
   */
  prize?: { league: string; leagueUid: number; settings: number };
  /** The rules before and after a competition's substitution change, as the log describes them. */
  substitutes?: { from: SubstitutionRule | null; to: SubstitutionRule | null };
  /**
   * For a squad rule of a competition, logged as a change of the competition's `rule.current.N` or `rule.next.N` (N the
   * game's name for the kind of rule, or `kindK` by its number) from one count of players to the other: the rule.
   */
  rule?: {
    /** Whether the editor holds the rule from then on: no record keeps it (see `HeldRule`). */
    held: boolean;
    season: RuleSeason;
    /** The year that season began in; null where the in-game date was not known. */
    year: number | null;
    kind: number;
    kindName: string | null;
    compare: number;
    condition: string | null;
    /** For a rule about the teams of a division: that division's name, where it was known. */
    conditionCompetition: string | null;
    nation: string | null;
    /** How many other competitions are played under the same lists. */
    shared: number;
  };
  // Healing (`heal_player`) is logged as a change of the player's field "injuries" from how many he had to 0, and
  // lifting his bans (`lift_bans`) as a change of his field "bans", and keeping him from retiring (`keep_playing`) as
  // a change of his field "retirement" from the date he was to retire on (a number like 20270630; 0 for none) to 0.
  /**
   * Set for a move to another club, which is logged as a change of the player's field `club` whose old and new
   * values are the clubs' UIDs: the clubs' names. A release (`release_player`) is logged the same way, with 0 for
   * its new value.
   */
  moved?: {
    /** Absent for a free agent signed, who had no club. */
    from?: string;
    /** Absent for a release, after which the player has no club. */
    to?: string;
    /** For a swap of two players, logged as one change, the player who went the other way. */
    with?: string;
    /**
     * For a move that released a player of the new club to make room, logged as one change and undone as one: the
     * player released.
     */
    released?: string;
    /** The fee the buying club paid the selling one, in pounds, if any. */
    fee?: number;
    /**
     * For a transfer arranged for the game to make (`arrange_transfer`): the day of the move, as a number like
     * 20261019. The game moves him and pays the fee on that day; until then he is at his club.
     */
    arranged?: number;
    /** For a loan arranged for the game to make (`arrange_loan`): its last day, as a number like 20280629. */
    loanUntil?: number;
    sellOn?: number;
    profitShare?: number;
  };
  /**
   * Set for a change to a player's ties, which is logged as a change of his field `tie.nationality`,
   * `tie.trainedInNation`, `tie.trainedAtClub` or `tie.workPermit` from one nation's or club's UID to the other's (0 for none): the
   * names and homegrown rules on either side.
   */
  tie?: {
    from: { name: string; rule: number | null } | null;
    to: { name: string; rule: number | null } | null;
  };
  /**
   * Set for a change to a player's contract clauses (`change_clause`, `remove_clause`, `add_release_clause`), which is
   * logged as a change of his field `clause` from one amount to the other (0 for none): the clause before and after,
   * null before for one added and after for one taken out.
   */
  clause?: {
    from: Clause | null;
    to: Clause | null;
  };
  /**
   * Set for a stadium renamed (`rename_stadium`), logged as a change of the club's field `stadium.name` from one length
   * in bytes to the other: the names.
   */
  stadium?: {
    from: string;
    to: string;
  };
  /**
   * Set for a player given another name (`rename_player`), logged as a change of his field `name.first`, `name.last`,
   * `name.common` or `name.full` from one length in bytes to the other (0 for none): the names, null for a common or
   * full name he did not have, or no longer has.
   */
  personName?: {
    from: string | null;
    to: string | null;
  };
  /**
   * Set for a recall from loan (`recall_loan`, logged as a change of `loan.expires`) that took the loan's option to buy
   * away too, so that the game would not sell him to the club he was on loan at: the option, in pounds. Undo writes it
   * back with the loan's end.
   */
  recall?: {
    optionFee: number;
  };
  /**
   * Set for a captaincy (`set_captain`), which is logged as a change of the club's field `captain` or
   * `vice_captain` whose old and new values are the players' UIDs (0 for nobody); `name` is the club's.
   */
  captaincy?: {
    /** Where the team is in the club's list of teams (see `ClubTeam.index`). */
    team: number;
    /** The team's kind and age limit, to name it by like a `ClubTeam`. */
    kind: number;
    ageLimit: number | null;
    /** Who held the role (null for nobody), and who took it. */
    from: string | null;
    to: string;
    /** Whether the player who took the role held the other one, which `from` now holds. */
    swapped: boolean;
  };
}

/** A mark the user put in a career's history, to undo back to (see `add_mark`). */
export interface MarkInfo {
  id: number;
  /** When it was put, in milliseconds since 1970. */
  at: number;
  name: string;
  /** How many changes written since it can still be undone. */
  changes: number;
}

/**
 * One of a club's teams as its squad screen shows it, from `club_squads`; the senior team comes first. After the club's
 * own teams come its linked teams: a B team the game keeps as a club of its own (1. FC Nürnberg II).
 */
export interface ClubTeam {
  /**
   * The club the team belongs to, which with `index` is what a write to the team names: the club whose squad this is,
   * or for a linked team the club the game keeps it as.
   */
  clubUid: number;
  /** For a linked team, the short name of the club it belongs to; null for the club's own teams. */
  linkedClub: string | null;
  /** Where it is in the list of teams of the club it belongs to; 0 is the senior team. */
  index: number;
  /**
   * The game's code for the kind of team. Seen on the test save: 0 the first team, 3 a B team (Juventus Next Gen),
   * 10 under-21s, 18 under-20s, 12 under-18s. Name a team by its `ageLimit` where it has one.
   */
  kind: number;
  /** The oldest its players may be, e.g. 21; null for a team without a limit. */
  ageLimit: number | null;
  /** UIDs of the captain and the vice-captain; null when the team has none. */
  captain: number | null;
  viceCaptain: number | null;
  /** Whether a manager of the user's runs the club: Destroy's question then says it is the user's own. */
  humanClub: boolean;
  players: SquadPlayer[];
}

/** A player in a team's list: his list row and the live values a squad screen shows. */
export interface SquadPlayer extends PlayerSummary {
  /** Whether he plays for this team; one under contract with it may play for another team of the club, or on loan. */
  playsHere: boolean;
  /** "in": here on loan from another club; "out": on loan to another club; null when he is not on loan. */
  loan: "in" | "out" | null;
  /** As stored, like `PlayerDetails`: energy and match sharpness 0–10000, jadedness from -500, morale 1–20. */
  condition: number;
  matchSharpness: number;
  jadedness: number;
  morale: number;
  /**
   * His cohesion with the club, 1–100; null where this version of the game has not been checked for it, or he has no
   * entry for the club: the game gives one when it signs a player, and some moved by an editor have none.
   */
  cohesion: number | null;
  /**
   * How well he knows the tactic the team plays, 0–100: the mean over its areas of what his record and his history of
   * training say, as the Tactical Effectiveness screen's circles look. Null where this version of the game has not been
   * checked for it, no human manager picks the team's tactic, or he has no record yet.
   */
  tactics: number | null;
  /** Whether the game keeps a history of training for him: not for one who does not train, as when injured. */
  trains: boolean;
  /**
   * How many of the club's other players hold a reason to be unhappy about him that is not over: once he has none of
   * his own, the game ends theirs.
   */
  concernedTeammates: number;
  /** How many current injuries he has. */
  injuries: number;
  /** How many current bans he has. */
  bans: number;
  /** Whether his attributes are frozen, his energy and match sharpness, or his positions (see `freeze_team`). */
  attributesFrozen: boolean;
  fitnessFrozen: boolean;
  positionsFrozen: boolean;
  /** Whether his attributes are at their best until the game's day is over (see `boost_team`). */
  boosted: boolean;
  /**
   * His development pace in hundredths of a point of current ability a month, when the app paces him (see
   * `set_development_speed`); null at the game's own pace.
   */
  developmentSpeed: number | null;
}

/** A team's two captaincies. */
export type CaptainRole = "captain" | "viceCaptain";

/**
 * What a team-wide action does to every player of the team, those out on loan too: "heal" heals every injury,
 * "liftBans" lifts every ban, "inspire" sets morale to 20, "refresh" sets energy and match sharpness to 100%,
 * "maxCohesion" sets cohesion with the club to 100 for those who have one, "maxTactics" has the players know the
 * tactic the team plays at its best, and "atItsBest" does Heal all, Inspire all, Refresh all, Max cohesion and Max
 * tactics in that order, as one batch. "destroy" does the other way, as one batch too and never making a value better:
 * "demoralize" (morale 1, happiness and happiness with playing time -100), "exhaust" (energy 0%, match sharpness 35%,
 * jadedness 1000), "minCohesion" (cohesion 1) and "minTactics" (the tactic known at its least, where a human picks it).
 */
export type TeamAction =
  | "heal"
  | "liftBans"
  | "inspire"
  | "refresh"
  | "maxAttributes"
  | "maxCohesion"
  | "maxTactics"
  | "atItsBest"
  | "demoralize"
  | "exhaust"
  | "minCohesion"
  | "minTactics"
  | "destroy";

/**
 * The actions a national team's squad has: Heal all, Lift bans, Inspire all, Refresh all, Max attributes, and Team at
 * its best, which for it is Heal all, Inspire all and Refresh all (cohesion and tactics are a club's).
 */
export type NationalTeamAction = Extract<
  TeamAction,
  "heal" | "liftBans" | "inspire" | "refresh" | "maxAttributes" | "atItsBest"
>;

/** The columns that sort a squad table. */
export type SquadSort =
  | "name"
  | "position"
  | "age"
  | "currentAbility"
  | "potentialAbility"
  | "condition"
  | "matchSharpness"
  | "jadedness"
  | "morale"
  | "cohesion"
  | "tactics";

/** The contract a move to another club gives the player, as stored; what is left out stays as it is. */
export interface MoveTerms {
  /** Pounds per week. */
  wage?: number;
  /** A date as a number like 20290630; it must come after the game's date. */
  expires?: number;
}

/**
 * From `room_makers`: a player of a club's senior team that a move to the club can release to make room in its full
 * squad list, with what makes him a worse choice.
 */
export interface RoomMaker extends PlayerSummary {
  injured: boolean;
  /** He captains one of the club's teams, or is its vice-captain. */
  captain: boolean;
}

/**
 * A member of staff of a club, as its Staff tab lists them (`club_staff`): why Release all staff leaves them at the
 * club (the human manager, the board, a player-coach, ...), none for one it releases.
 */
export interface ClubStaffRow extends StaffSummary {
  stays: Failure | null;
}

/** From `plan_club_move`: the move can be made, between these clubs. */
/** A club by its UID and name, as a plan names it. */
export interface ClubName {
  uid: number;
  name: string;
}

export interface MovePreview {
  /** Absent for a free agent, who has no club. */
  from?: ClubName;
  to: ClubName;
  /** What the fee does to the two clubs' money, when one is to be paid. */
  fee?: FeePlan;
  /** For a free agent, the contract the editor makes for him. */
  contract?: NewContract;
  /** For a member of staff who has no club, the contract the editor makes for him. */
  staffContract?: NewStaffContract;
}

/** A transfer the game is to make the next day, as the plan has it (`plan_arranged_transfer`). */
export interface ArrangedPreview {
  sellOn?: number;
  profitShare?: number;
  from: ClubName;
  to: ClubName;
  /** Pounds; the game pays it on the day. */
  fee: number;
  /** The day the game makes the move, as a number like 20261019. */
  moveDay: number;
  /** The contract he is to have. */
  contract: NewContract;
}

/** A loan's terms, as the dialog sends them (`plan_arranged_loan`, `arrange_loan`). */
export interface LoanRequest {
  /** The loan's last day, as a number like 20280629: he is back at his club the next day. */
  until: number;
  /** The part of his wage the club he joins pays, in percent (0 to 100). */
  wageShare: number;
  /** Pounds a month the club he joins pays his own club. */
  monthlyFee: number;
  /** Pounds for which the club he joins signs him for good when the loan ends; null for none. */
  optionFee: number | null;
}

/** A loan the game is to make the next day, as the plan has it (`plan_arranged_loan`). */
export interface LoanPreview {
  from: ClubName;
  to: ClubName;
  /** The day the game makes the loan, and its last day, as numbers like 20261019. */
  moveDay: number;
  until: number;
  /** Pounds a week of his wage the club he joins pays, and the part of his wage that is, in percent. */
  wage: number;
  wageShare: number;
  /** Pounds a month the club he joins pays his own. */
  monthlyFee: number;
  /** Pounds for which the club he joins signs him when the loan ends; absent for none. */
  optionFee?: number;
  /** His squad status at the club he joins. */
  squadStatus: number;
  /**
   * The club he left this season, when the loan would take him to a third: in a transfer window the game calls such a
   * loan off (a player plays for at most two clubs a season). Absent otherwise.
   */
  movedFrom?: { uid: number; name: string; left: number };
}

/** The contract the editor makes for a member of staff who has no club, as the plan has it. */
export interface NewStaffContract {
  /** Pounds per week. */
  wage: number;
  /** The end date, as a number like 20290630. */
  expires: number;
}

/** The contract the editor makes for a free agent it signs, as the plan has it. */
export interface NewContract {
  /** Pounds per week. */
  wage: number;
  /** The end date, as a number like 20290630. */
  expires: number;
  /** The squad status's code. */
  squadStatus: number;
}

/** An amount of money before and after a fee is paid, in pounds. */
export interface Amounts {
  before: number;
  after: number;
}

/** What a fee does to one club's money. */
export interface ClubMoney {
  club: number;
  balance: Amounts;
  /** The buying club's transfer budget, which the fee comes out of too, down to nothing; null when none is set. */
  transferBudget: Amounts | null;
}

/**
 * What paying a transfer fee does: the buying club pays it out of its balance and transfer budget, and the selling
 * club's balance takes it. A club the game keeps no full finances for is null: its money stays as it is.
 */
export interface FeePlan {
  fee: number;
  buyer: ClubMoney | null;
  seller: ClubMoney | null;
}

/** An edit `apply_edits` refused; it changed nothing. */
export interface FailedEdit {
  field: string;
  value: number;
  /** Why, e.g. that 250 is not a current ability, which takes 1 to 200. */
  error: Failure;
}

export interface ApplyReport {
  applied: LoggedChange[];
  failed: FailedEdit[];
}

/** What a mass edit does to a field. Values are as stored, like every edit's. */
export type MassOperationKind =
  | { op: "set"; value: number }
  /** May be negative; the result stays within the field's range. */
  | { op: "add"; amount: number }
  /** Multiplies by percent / 100, rounded; the result stays within the field's range. */
  | { op: "scale"; percent: number }
  /**
   * Moves a date by whole years (back, for a negative count), keeping its day: 29 February is 28 February in a year
   * without one. Only for dates; a date it would take out of the field's range is left as it is.
   */
  | { op: "addYears"; years: number };

/** One field of a mass edit and what to do with it. Dates can only be set or moved by years. */
export interface MassOperation {
  field: string;
  operation: MassOperationKind;
}

/** The filter of the list a mass edit applies to; only the one for its entity is used. */
export interface MassFilters {
  playerFilter?: PlayerFilter;
  staffFilter?: StaffFilter;
  clubFilter?: ClubFilter;
}

/** A change a mass edit would write: as stored. */
export interface PlannedChange {
  uid: number;
  name: string;
  field: string;
  old: number;
  new: number;
}

/** A value a mass edit leaves alone, and why (no contract, not set, not plausible, ...). */
export interface SkippedField {
  uid: number;
  name: string;
  field: string;
  /** Why, in English; `code` and `params` say it in the window's language, as a `Failure` would. */
  reason: string;
  code: string;
  params: Record<string, string>;
}

/** From `plan_mass_edit`: what applying would change. Nothing is written yet. */
export interface MassPreview {
  /** Pass to `apply_mass_edit` to write exactly these changes. */
  id: number;
  /** How many players, staff or clubs the search and filter selected. */
  targets: number;
  /** How many of them already have the values the edit would give them. */
  unchanged: number;
  /** How many values would change, in all. */
  changes: number;
  /** The first 500 changes. */
  rows: PlannedChange[];
  /** How many values are left alone, in all. */
  skippedCount: number;
  /** The first 500 of them. */
  skipped: SkippedField[];
}

/** From `apply_mass_edit`. */
export interface MassReport {
  /** The batch the changes are logged under; `undo_batch` undoes them together. */
  batch: number;
  applied: number;
  /** Changes not written, e.g. because the game changed the value after the preview. */
  failed: { uid: number; name: string; field: string; error: Failure }[];
}

/** A recipe there is, from `recipes`: a named set of edits to one player or one club (see `RecipeMenu`). */
export interface RecipeInfo {
  /** What its name and its note are filed under: "wonderkid", "richClub". */
  key: string;
  entity: "player" | "club";
  /** The oldest player it is for; null when age does not matter to it. */
  oldest: number | null;
}

/**
 * A template the user made from changes picked in the Changes view, from `templates`: values of fields of one kind of
 * thing, as stored, to write to another player, member of staff or club (see `RecipeMenu`).
 */
export interface Template {
  name: string;
  entity: EditEntity;
  values: { field: string; value: number }[];
}

/** One value of a template's plan: what the field holds now (null when it cannot be read) and what it would get. */
export interface TemplateRow {
  field: string;
  old: number | null;
  new: number;
  /** Why it would not be written; it is then left alone. */
  error?: Failure;
}

/** From `plan_template`: what writing a template to one player, member of staff or club would do. Nothing is written yet. */
export interface TemplatePlan {
  name: string;
  rows: TemplateRow[];
}

/** A value a recipe leaves as it is because it is as good already, or better; as stored. */
export interface KeptValue {
  field: string;
  value: number;
}

/** A step on the game's own lists that a recipe leaves out, and why, as a `Failure` says it. */
export interface LeftOutStep {
  step: "heal" | "keepPlaying";
  reason: string;
  code: string;
  params: Record<string, string>;
}

/** From `plan_recipe`: what applying the recipe would do to one player or club. Nothing is written yet. */
export interface RecipePreview {
  /** Pass to `apply_recipe` to write exactly these changes. */
  id: number;
  recipe: string;
  entity: "player" | "club";
  uid: number;
  name: string;
  /** How many changes Apply logs: one for each value, and one for each step on the game's lists. */
  changes: number;
  /** The values that change. */
  rows: PlannedChange[];
  /** The values that stay, as good already as the recipe would make them. */
  kept: KeptValue[];
  /** The values left alone, and why. */
  skipped: SkippedField[];
  /** How many injuries it heals; null where it heals none. */
  heals: number | null;
  /** Where it keeps him from retiring: the day the game had planned, null where it had planned none. */
  keepsPlaying: { retires: FmDate | null } | null;
  /** The steps on the game's lists with nothing to do, or that cannot run. */
  left: LeftOutStep[];
}

/** From `team_action`: a mass report, and the steps of Team at its best it left out (none for any other action). */
export interface TeamReport extends MassReport {
  skipped: { action: TeamAction; reason: Failure }[];
}

/** From `undo_batch`. */
export interface BatchUndo {
  undone: number;
  /** Changes the game has changed since, left as they are. */
  failed: { id: number; error: Failure }[];
}

/** How many pictures of each kind the graphics packs hold. */
export interface GraphicsCounts {
  clubLogos: number;
  faces: number;
  flags: number;
  competitionLogos: number;
}

/** From `graphics_info`: the user's graphics packs, read once in the background when the app starts. */
export interface GraphicsInfo {
  /** The folder they are read from, e.g. Documents\Sports Interactive\Football Manager 27\graphics. */
  root: string | null;
  /** False while the packs are still being read. */
  ready: boolean;
  counts: GraphicsCounts;
  /**
   * How many pictures the game itself has, which are shown where the packs have none: null before the app has
   * connected to the game, or where its pictures cannot be read.
   */
  game: GraphicsCounts | null;
}

/** When the team has the ball, or when it has not. */
export type Phase = "inPossession" | "outOfPossession";

/** The line of the formation a role plays in. */
export type Line =
  | "goalkeeper"
  | "centreBack"
  | "fullBack"
  | "wingBack"
  | "defensiveMidfield"
  | "centralMidfield"
  | "attackingMidfield"
  | "wide"
  | "striker";

/** A role of the tactics screen whose mask the editor knows. */
export interface Role {
  /** The game's abbreviation in lower case, e.g. "ifb"; the same key in both phases names the same kind of role. */
  key: string;
  phase: Phase;
  line: Line;
  /** The attributes it leans on most (weighed three times), and those that help. */
  keyAttributes: string[];
  otherAttributes: string[];
}

/** One attribute a role leans on, with a player's value of it (see `RoleFit`). */
export interface RoleAttribute {
  /** An attribute key, e.g. "tackling". */
  key: string;
  /** His value, 1–20. */
  value: number;
  /** 3 for a key attribute of the role, 1 for one that helps. */
  weight: number;
}

/** What `role_fit` returns for each role of a line the player can play, in the order of the roles. */
export interface RoleFit {
  key: string;
  phase: Phase;
  line: Line;
  /** His attributes for the role, 1–20 to one decimal: the weighted mean of `attributes`. */
  rating: number;
  /** The rating less what he lacks at the line's positions, to one decimal. */
  fit: number;
  /** The role's key attributes, then the others. */
  attributes: RoleAttribute[];
}

/** A position a recommendation can be asked for, and the lines whose roles are played there, its own first. */
export interface ScoutPosition {
  /** A position key, e.g. "dr" (see positionLabel). */
  key: string;
  lines: Line[];
}

export type DepthStatus = "missing" | "thin" | "fine" | "crowded";

export interface DepthPlayer {
  player: PlayerSummary;
  /** His best rating (1–20) among the line's positions. */
  rating: number;
  /** Here on loan from another club. */
  onLoan: boolean;
}

/** One line of the senior squad. */
export interface DepthLine {
  /** "gk", "dc", "rightBack", "leftBack", "dm", "mc", "rightWing", "leftWing", "amc" or "st". */
  key: string;
  /** Its positions (position keys), the one to ask recommendations for first. */
  positions: string[];
  /** How many players a squad usually carries there. */
  target: number;
  /** The players whose best position is here, best first. */
  players: DepthPlayer[];
  /** Players who play here well (rated 15 or more) but best elsewhere. */
  cover: DepthPlayer[];
  status: DepthStatus;
  /** Its best player is well below the squad's level. */
  weak: boolean;
  /** All its players are 31 or older. */
  ageing: boolean;
}

export type DepartureAction = "sell" | "loan" | "release";

/**
 * Why a player could go: `surplus` (value: the players of his line), `belowLevel` (his ability), `ageing` (his age),
 * `expiring` (days left), `highWage` (pounds a week), `unhappy` (his reasons to be), `lowMorale` (1–20), `blocked`
 * (his potential ability), `unwanted` (squad status surplus to requirements), `listed`.
 */
export interface DepartureReason {
  code: string;
  value: number | null;
}

export interface Departure {
  player: PlayerSummary;
  action: DepartureAction;
  reasons: DepartureReason[];
  /** The more reasons and the stronger, the higher. */
  priority: number;
  /** Pounds; a week for the wage. The value is null where the game keeps none or he is not for sale. */
  value: number | null;
  notForSale: boolean;
  wage: number | null;
  /** His line (a DepthLine key) and where he stands in it, 1 being its best. */
  line: string;
  rank: number;
}

export interface SquadReport {
  lines: DepthLine[];
  departures: Departure[];
  /** The average current ability of the squad's best eleven. */
  level: number;
  size: number;
  averageAge: number | null;
}

/** What `scouting_overview` returns. */
export interface ScoutingOverview {
  club: ClubSummary;
  /** Pounds; a week for the wages. The wage budget is the most the club's wages may come to. */
  transferBudget: number | null;
  wageBudget: number | null;
  /** What the club can still add to its wage bill a week: the wage budget the game has left. */
  wageRoom: number | null;
  report: SquadReport;
  positions: ScoutPosition[];
  roles: Role[];
}

/** What a recommendation is for: better than the best at the position now, depth, a prospect, or anyone. */
export type Purpose = "firstTeam" | "rotation" | "future" | "any";

export type ScoutOrder = "score" | "fit" | "probability" | "fee";

/** What `scouting_suggest` looks for; omitted fields are open. */
export interface ScoutRequest {
  /** A position key from `ScoutingOverview.positions`. */
  position: string;
  /** Role keys; null or omitted for the role of the position that suits each player best. */
  inPossession?: string | null;
  outOfPossession?: string | null;
  purpose?: Purpose;
  minAge?: number | null;
  maxAge?: number | null;
  /** Pounds. */
  maxFee?: number | null;
  /** 0–100. */
  minProbability?: number | null;
  noFreeAgents?: boolean;
  order?: ScoutOrder;
  limit?: number;
}

/**
 * Why a move looks more or less likely: `listed`, `freeAgent`, `expiring` (value: days left), `releaseClause` (pounds),
 * `fringe` / `keyPlayer` / `unwanted` (value: squad status code), `overBudget` / `stretch` (pounds over), `wageHigh`
 * (pounds a week over), `biggerClub` / `smallerClub` (his club's reputation), `reputationGap` (his reputation),
 * `ambitious` (ambition), `notForSale`.
 */
export interface Reason {
  code: string;
  /** Its effect on the probability, in points. */
  points: number;
  value: number | null;
}

/** How a player measures up to a position and its roles. */
export interface Fitting {
  player: PlayerSummary;
  /** 0–100. */
  fit: number;
  /** His attributes for each role, 1–20, and the roles measured: those asked for, or the best of the position's. */
  inPossession: number | null;
  outOfPossession: number | null;
  inPossessionRole: string | null;
  outOfPossessionRole: string | null;
  /** His rating (1–20) in the position. */
  positionRating: number;
}

export interface Suggestion extends Fitting {
  /** How likely he is to join the club, 0–100: an estimate. 50 and above counts as likely. */
  probability: number;
  reasons: Reason[];
  /** Pounds; a week for the wage. */
  fee: number | null;
  wage: number | null;
  value: number | null;
  /** Fit and probability together, as the purpose weighs them: the default order. */
  score: number;
  /** The club his contract is with, when it is not the one he plays for (he is on loan, or in its second team). */
  ownerClub: string | null;
  ownerClubUid: number | null;
  /**
   * How much the total fit of the club's best XI for its tactic would rise with him, to one decimal (0 when he would
   * not make it), and the index of the place he would take; left out where the tactic could not be read.
   */
  gain?: number;
  gainSlot?: number;
}

/** A place of a tactic, goalkeeper first, as the core reads it. */
export interface TacticSlot {
  index: number;
  /** Its roles' keys, where the editor knows their masks, and the masks as stored, in hex. */
  inPossession: string | null;
  outOfPossession: string | null;
  inPossessionMask: string;
  outOfPossessionMask: string;
  line: Line | null;
  side: "right" | "left" | null;
  /** Its position with the ball and without it (position keys); null where not known. */
  position: string | null;
  positionWithout: string | null;
  player: number | null;
}

/** A player picked for a place of the best XI, with his fit there (1–20, one decimal) and in each phase. */
export interface ElevenPick {
  uid: number;
  name: string;
  fit: number;
  fitIn: number | null;
  fitOut: number | null;
}

/** What `best_eleven` returns: the places of the first team's tactic with their first and second choices. */
export interface BestEleven {
  club: ClubSummary;
  places: { place: TacticSlot; first: ElevenPick | null; second: ElevenPick | null }[];
  /** The sum of the first choices' fits. */
  total: number;
  /** The players left out as injured or banned. */
  leftOut: { uid: number; name: string; injured: boolean; banned: boolean }[];
}

/** What `scouting_suggest` returns. */
export interface Scouted {
  suggestions: Suggestion[];
  /** The club's own players for the position, best first (at most five). */
  squad: Fitting[];
  transferBudget: number | null;
  /** Pounds a week the club can still add to its wage bill. */
  wageRoom: number | null;
  /** Players looked at, those who can play the position, and those of them who meet the purpose. */
  examined: number;
  candidates: number;
  eligible: number;
}

/** A list of opportunities: what the market makes easier to sign than a player's ability says. */
export type OpportunityKind =
  | "bosman"
  | "releaseClause"
  | "unhappy"
  | "inTheRed"
  | "listed"
  | "loanListed"
  | "wonderkid";

/** What `scouting_opportunities` looks for; omitted fields are open. */
export interface OpportunityRequest {
  /** The list whose players to return; every list is counted. */
  kind: OpportunityKind;
  /** A position key from `ScoutingOverview.positions`; null for any, each player measured where he plays best. */
  position?: string | null;
  minAge?: number | null;
  maxAge?: number | null;
  /** Pounds. */
  maxFee?: number | null;
  /** Only players who fit their position better than the club's best player there (not for wonderkids). */
  betterOnly?: boolean;
  limit?: number;
}

/**
 * What makes a player an opportunity: `freeAgent`, `expiring` (value: days left), `releaseClause` (value: the fee it
 * lets a club pay; against: his value, null when he is not for sale), `unhappy` (value: his reasons), `inTheRed`
 * (value: his club's balance), `listed`, `loanListed`, `wonderkid` (value: his potential ability). Amounts in pounds.
 */
export interface Why {
  code: string;
  value: number | null;
  against: number | null;
}

export interface Opportunity extends Suggestion {
  /** The position he was measured for: the one asked for, or the one he plays best. */
  position: string;
  why: Why;
  /** He fits his position better than the club's best player there. */
  better: boolean;
}

/** How many players a list holds with the filters: at most 300, `more` when it holds more. */
export interface KindCount {
  kind: OpportunityKind;
  count: number;
  more: boolean;
}

/** The club's best player at a position. */
export interface Starter extends Fitting {
  position: string;
}

/** What `scouting_opportunities` returns. */
export interface Opportunities {
  kind: OpportunityKind;
  items: Opportunity[];
  counts: KindCount[];
  starters: Starter[];
  /** The average ability of the club's best eleven, and the abilities looked at around it. */
  level: number;
  lowest: number;
  highest: number;
  /** Players looked at, and those near the club's level sorted into the lists. */
  examined: number;
  pool: number;
  transferBudget: number | null;
  wageRoom: number | null;
}

/** What `scouting_similar` looks for. */
export interface SimilarRequest {
  /** The player they should be like. */
  uid: number;
  /** A position key; null for the one he plays best. */
  position?: string | null;
  /** Only players worth less than him, or younger. */
  cheaper?: boolean;
  younger?: boolean;
  /** Pounds. */
  maxFee?: number | null;
  limit?: number;
}

export interface SimilarPlayer extends Suggestion {
  /** 0–100: how alike their attributes are where the position needs them. */
  similarity: number;
  /** He fits the position better than the club's best player there. */
  better: boolean;
}

/** What `scouting_similar` returns. */
export interface Similar {
  /** The player they are like, measured for the position; null when he does not play it. */
  reference: Fitting | null;
  player: PlayerSummary;
  /** His transfer value in pounds; null where the game keeps none or he is not for sale. */
  value: number | null;
  notForSale: boolean;
  /** The position compared at, and the ones he plays well, best first. */
  position: string;
  positions: string[];
  items: SimilarPlayer[];
  /** The club's best player at the position. */
  starter: Fitting | null;
  examined: number;
  candidates: number;
}

/** A city, as a player's city of birth points at it (`birth_cities`). */
export interface City {
  /** Where the game keeps it: the value of the city of birth field. */
  address: number;
  uid: number | null;
  name: string;
  /** The nation it is in. */
  nationUid: number | null;
}

/** The team of the club that lists a player (named by `teamLabel`). */
export interface IntakeTeam {
  index: number;
  kind: number;
  ageLimit: number | null;
}

/** A player of a club's youth intake. */
export interface IntakePlayer {
  player: PlayerSummary;
  city: City | null;
  /** The day he joined the club: his intake's day. */
  joined: FmDate | null;
  /** How old he was then. */
  joinedAge: number | null;
  /** The kind of his contract (3: a youth contract); null where the game version does not place it. */
  contractType: number | null;
  team: IntakeTeam | null;
  /** The club he is on loan at. */
  onLoanAt: string | null;
  onLoanAtUid: number | null;
}

/** The players of a club who joined it on one day: one of its youth intakes, best potential first. */
export interface Intake {
  joined: FmDate | null;
  players: IntakePlayer[];
}

/** What `youth_intakes` returns: a club's youth intakes, the newest first. */
export interface YouthIntakes {
  clubUid: number;
  club: string;
  /**
   * Whether the editor knows the game's mark of the players it made in this game version; when not, the club's players
   * who joined it young and were trained nowhere else are listed, the database's own among them.
   */
  marked: boolean;
  intakes: Intake[];
}
