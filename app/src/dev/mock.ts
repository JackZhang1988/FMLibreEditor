// Stand-ins for the Rust commands so the UI can be developed in a plain browser
// (`npm run dev`) without the game or Tauri. Every player here is made up.

import { dateFromNumber, numberFromDate, plusYears, shownValue, storedValue, youthStaffJob } from "../editing";
import { GOALKEEPING, MENTAL, PHYSICAL, TECHNICAL } from "../playerAttributes";
import { fold } from "../format";
import {
  bestEleven,
  scoutingOpportunities,
  scoutingOverview,
  scoutingSimilar,
  scoutingSuggest,
  youthIntakes,
} from "./mockScouting";
import type {
  ApplyReport,
  ArrayRef,
  AttributeBound,
  ClubMoney,
  FeePlan,
  Nation,
  BridgeInfo,
  CaptainRole,
  City,
  ClubTeam,
  EarlierAbility,
  EditEntity,
  NationDetails,
  NationSettings,
  NationalProfile,
  NationalSide,
  NationalStatus,
  NationalTeamSummary,
  ScoutRequest,
  SimilarRequest,
  SquadPlayer,
  TeamAction,
  MatchDay,
  NextMatch,
  TeamFreeze,
  TeamReport,
  Template,
  TemplatePlan,
  FreezeKind,
  ClubDetails,
  ClubFilter,
  CompetitionPrizes,
  CompetitionRules,
  CompetitionRulesRead,
  CompetitionRulesSet,
  SubstitutionOption,
  SubstitutesRead,
  HeldRule,
  RuleInput,
  SquadRule,
  League,
  LeaguePrizes,
  ClubSponsorships,
  ClubSaleShares,
  SaleShare,
  Sponsorship,
  LeaguePrizesSet,
  PrizeInput,
  ClubPage,
  ClubStaffRow,
  ClubSummary,
  CheckKey,
  ConnectionInfo,
  Detection,
  Failure,
  FmDate,
  GameInfo,
  Health,
  Ban,
  Injury,
  LoanDetails,
  Tie,
  Clause,
  TieKind,
  PlayerDetails,
  PlayerFilter,
  PlayerOrder,
  PlayerPage,
  PlayerProgress,
  PlayerSummary,
  NameKind,
  PersonNames,
  Refrozen,
  ReloadInfo,
  CareerCleared,
  CareerInfo,
  CareerOpened,
  Kept,
  KeptLists,
  StaffDetails,
  StaffFilter,
  StaffOrder,
  StaffPage,
  StaffSummary,
  EditField,
  Entity,
  ExportReport,
  FieldEdit,
  FieldValues,
  LoggedChange as ListedChange,
  MarkInfo,
  BatchUndo,
  MassFilters,
  MassOperation,
  MassOperationKind,
  MassPreview,
  MassReport,
  RecipeInfo,
  RecipePreview,
  ArrangedPreview,
  LoanPreview,
  LoanRequest,
  ClubName,
  MovePreview,
  OpportunityRequest,
  MoveTerms,
  PlannedChange,
  RoomMaker,
  StadiumName,
  SkippedField,
  Line,
  Phase,
  RoleFit,
} from "../types";

/** A change as the mock keeps it: whether it can be written again is worked out when the log is listed (see `listed`). */
type LoggedChange = Omit<ListedChange, "redoable">;

const GAME_DATE: FmDate = { year: 2026, month: 7, day: 18 };

/** The age on `today` of someone born on `born`. */
const ageOn = (born: FmDate, today: FmDate) =>
  today.year - born.year - (today.month * 100 + today.day < born.month * 100 + born.day ? 1 : 0);

const game: GameInfo = {
  pid: 4242,
  exePath: "D:\\Games\\Football Manager 27\\Content\\fm.exe",
  storefront: "gamePass",
  edition: 27,
  packageFullName: "SportsInteractive.FootballManager27_0.9.2409.0_x64__5w3tn6tb6stnm",
  packageVersion: "0.9.2409.0",
  steamBuild: null,
};

const FIRST = ["Arda", "Mateo", "Lukas", "Kerem", "Jonas", "Rafael", "Emre", "Noah", "Tiago", "Søren", "Ilkay", "Bruno"];
/** The first names of the fixture women; the other names are shared. */
const FIRST_WOMEN = ["Aitana", "Elif", "Lena", "Ebru", "Sofia", "Marta", "Ingrid", "Chloé", "Zehra", "Pernille"];
const LAST = ["Yılmaz", "Fernández", "Hoffmann", "Aydın", "Lindqvist", "Moreau", "Çelik", "Kowalski", "Silva", "Novák"];
const NATIONS = ["Türkiye", "Spain", "Germany", "Brazil", "Denmark", "France", "Poland", "Portugal", "Czechia"];
/** Every fixture nation: those of the players, and two that work permits are about. */
const ALL_NATIONS = [...NATIONS, "England", "Scotland"];
const CLUBS = ["Northbridge FC", "Atlético Riverside", "Sporting Harbour", "FC Lindenau", "Kuzey Spor", "Old Mill United"];

/** Where the game would keep each fixture nation: what a nation field holds. */
const nationAddress = (nation: string) => 0x7f00_0000 + ALL_NATIONS.indexOf(nation) * 0x400;

/** The fixture nation a nation field's value stands for. */
const nationAt = (address: number) => ALL_NATIONS.find((nation) => nationAddress(nation) === address);

/** A few cities of each fixture nation, which fixture people were born in. */
const CITIES: Record<string, string[]> = {
  Türkiye: ["İstanbul", "Ankara", "İzmir", "Bursa", "Trabzon", "Antalya", "Kayseri"],
  Spain: ["Madrid", "Barcelona", "Sevilla", "Valencia", "Bilbao"],
  Germany: ["Berlin", "Hamburg", "München", "Köln", "Dortmund"],
  Brazil: ["São Paulo", "Rio de Janeiro", "Belo Horizonte", "Porto Alegre"],
  Denmark: ["København", "Aarhus", "Odense"],
  France: ["Paris", "Marseille", "Lyon", "Lille", "Bordeaux"],
  Poland: ["Warszawa", "Kraków", "Gdańsk"],
  Portugal: ["Lisboa", "Porto", "Braga"],
  Czechia: ["Praha", "Brno", "Ostrava"],
  England: ["London", "Manchester", "Liverpool", "Birmingham"],
  Scotland: ["Glasgow", "Edinburgh", "Aberdeen"],
};

/** Every fixture city, as `birth_cities` lists them: by name. */
const BIRTH_CITIES: City[] = ALL_NATIONS.flatMap((nation, n) =>
  (CITIES[nation] ?? []).map((name, i) => ({
    address: 0x6e00_0000 + n * 0x1000 + i * 0x58,
    uid: 500_000 + n * 100 + i,
    name,
    nationUid: 1000 + n,
  })),
).sort((a, b) => a.name.localeCompare(b.name));

/** The city a fixture player was born in: one of his nation's, steady for his UID, or one he was set to. */
function cityOf(player: { uid: number; nation: string | null }): City | null {
  const written = writtenCity(player.uid);
  if (written !== undefined) {
    return BIRTH_CITIES.find((city) => city.address === written) ?? null;
  }
  const n = player.nation === null ? -1 : ALL_NATIONS.indexOf(player.nation);
  const own = BIRTH_CITIES.filter((city) => city.nationUid === 1000 + n);
  return own.length > 0 ? own[player.uid % own.length] : null;
}

/**
 * A fixture person's nation and club with their UIDs, as the real rows have them: the men's club of that name (see
 * `clubs` below), or for a woman the women's club.
 */
function withUids(nation: string, club: string | null, woman = false) {
  const at = club === null ? -1 : CLUBS.indexOf(club);
  return {
    nation,
    nationUid: 1000 + NATIONS.indexOf(nation),
    club,
    clubUid: club === null ? null : woman ? 2_000_100_000 + at : 500 + at * 7,
  };
}

/** Small deterministic generator so the fixtures look the same on every reload. */
function random(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2147483648;
    return state / 2147483648;
  };
}

/** The 15 positions, in the order the game stores their ratings. */
const POSITIONS = ["gk", "sw", "dl", "dc", "dr", "dm", "ml", "mc", "mr", "aml", "amc", "amr", "st", "wbl", "wbr"];

/** From this rating FM counts a position as one a player can play: the list's positions and its filter use it. */
const PLAYABLE_RATING = 15;

/** Every eleventh fixture player is a goalkeeper. */
const isKeeper = (uid: number) => uid % 11 === 0;

/**
 * The squad status of a fixture contract: `drawn` (1 to 5), but the first-choice goalkeeper (15) for a few keepers,
 * surplus to requirements (22) or a fringe player (7) for a few others.
 */
const squadStatusOf = (uid: number, drawn: number) =>
  isKeeper(uid) && uid % 2 === 0 ? 15 : uid % 19 === 0 ? 22 : uid % 23 === 0 ? 7 : drawn;

/** How well a fixture player plays each position (1–20): one natural position, a few that come close, the rest low. */
function positionRatings(next: () => number, keeper: boolean): Record<string, number> {
  const natural = keeper ? "gk" : POSITIONS[1 + Math.floor(next() * (POSITIONS.length - 1))];
  return Object.fromEntries(
    POSITIONS.map((key) => [key, key === natural ? 20 : keeper || key === "gk" ? 1 : Math.round(1 + next() ** 2 * 16)]),
  );
}

/** The positions rated PLAYABLE_RATING or more, best first (equals in the order of POSITIONS), as the real list has them. */
function playablePositions(ratings: Record<string, number>): string[] {
  return POSITIONS.filter((key) => ratings[key] >= PLAYABLE_RATING).sort((a, b) => ratings[b] - ratings[a]);
}

/** When a fixture contract ends: mostly on 30 June, some at the turn of the year, a few this year (after the game date). */
function contractEnd(next: () => number): FmDate {
  const roll = next();
  if (roll < 0.12) {
    return { year: GAME_DATE.year, month: 12, day: 31 };
  }
  const year = GAME_DATE.year + 1 + Math.floor(next() * 5);
  return roll < 0.8 ? { year, month: 6, day: 30 } : { year, month: 12, day: 31 };
}

/**
 * The fixture players, and how well each plays every position (by UID): the list and the profile both read the ratings.
 * The men come first; the women after them, who play for the women's clubs or none, are in `women` too.
 */
const { players, ratings, women } = (() => {
  const next = random(27);
  const pick = <T,>(items: T[]) => items[Math.floor(next() * items.length)];
  const ratings: Record<number, Record<string, number>> = {};
  const players = Array.from({ length: 400 }, (_, i): PlayerSummary => {
    const uid = 1_000_000 + i * 37;
    const ca = Math.round(40 + next() * 150);
    const name = `${pick(FIRST)} ${pick(LAST)}`;
    const born: FmDate = { year: 1988 + Math.floor(next() * 20), month: 1 + Math.floor(next() * 12), day: 1 + Math.floor(next() * 28) };
    const fullName = next() < 0.3 ? `${name} ${pick(LAST)}` : null;
    const nation = pick(NATIONS);
    const club = next() < 0.9 ? pick(CLUBS) : null;
    const potentialAbility = Math.min(200, ca + Math.round(next() * 40));
    const notForSale = club !== null && i % 40 === 0;
    // Positions and contract are drawn from a generator of their own, so the other fields of each player come out as before.
    const own = random(uid ^ 0x5a5a5a);
    ratings[uid] = positionRatings(own, isKeeper(uid));
    return {
      uid,
      name,
      fullName,
      dateOfBirth: born,
      age: ageOn(born, GAME_DATE),
      ...withUids(nation, club),
      positions: playablePositions(ratings[uid]),
      contractExpires: club === null ? null : contractEnd(own),
      currentAbility: ca,
      potentialAbility,
      value: notForSale ? null : club === null ? 0 : ca ** 3 * 9,
      notForSale,
    };
  });
  // The women are drawn from a generator of their own, so the men come out as before.
  const nextWoman = random(1971);
  const pickWoman = <T,>(items: T[]) => items[Math.floor(nextWoman() * items.length)];
  const womenPlayers = Array.from({ length: 120 }, (_, i): PlayerSummary => {
    const uid = 3_000_000 + i * 41;
    const ca = Math.round(40 + nextWoman() * 140);
    const born: FmDate = {
      year: 1990 + Math.floor(nextWoman() * 18),
      month: 1 + Math.floor(nextWoman() * 12),
      day: 1 + Math.floor(nextWoman() * 28),
    };
    const club = nextWoman() < 0.85 ? pickWoman(CLUBS) : null;
    const own = random(uid ^ 0x5a5a5a);
    ratings[uid] = positionRatings(own, isKeeper(uid));
    return {
      uid,
      name: `${pickWoman(FIRST_WOMEN)} ${pickWoman(LAST)}`,
      fullName: null,
      dateOfBirth: born,
      age: ageOn(born, GAME_DATE),
      ...withUids(pickWoman(NATIONS), club, true),
      positions: playablePositions(ratings[uid]),
      contractExpires: club === null ? null : contractEnd(own),
      currentAbility: ca,
      potentialAbility: Math.min(200, ca + Math.round(nextWoman() * 40)),
      value: club === null ? 0 : ca ** 3,
      notForSale: false,
    };
  });
  const women = new Set(womenPlayers.map((p) => p.uid));
  // Youngsters of the first men's club, 15 to 17, as the game would have made them at its youth intakes; drawn from a
  // generator of their own, so the others come out as before.
  const nextYouth = random(2011);
  const pickYouth = <T,>(items: T[]) => items[Math.floor(nextYouth() * items.length)];
  const academy = Array.from({ length: 14 }, (_, i): PlayerSummary => {
    const uid = 2_002_068_000 + i * 3;
    const ca = Math.round(35 + nextYouth() * 60);
    const born: FmDate = {
      year: 2009 + Math.floor(nextYouth() * 3),
      month: 1 + Math.floor(nextYouth() * 12),
      day: 1 + Math.floor(nextYouth() * 28),
    };
    const own = random(uid ^ 0x5a5a5a);
    ratings[uid] = positionRatings(own, isKeeper(uid));
    return {
      uid,
      name: `${pickYouth(FIRST)} ${pickYouth(LAST)}`,
      fullName: null,
      dateOfBirth: born,
      age: ageOn(born, GAME_DATE),
      ...withUids(nextYouth() < 0.8 ? NATIONS[0] : pickYouth(NATIONS), CLUBS[0]),
      positions: playablePositions(ratings[uid]),
      contractExpires: { year: 2029, month: 6, day: 30 },
      currentAbility: ca,
      potentialAbility: Math.min(200, ca + 25 + Math.round(nextYouth() * 85)),
      value: null,
      notForSale: false,
    };
  });
  return { players: [...players, ...womenPlayers, ...academy], ratings, women };
})();

const ATTRIBUTES = [
  "corners", "crossing", "dribbling", "finishing", "first_touch", "free_kicks", "heading", "long_shots",
  "long_throws", "marking", "passing", "penalty_taking", "tackling", "technique", "aggression", "anticipation",
  "bravery", "composure", "concentration", "decisions", "determination", "flair", "leadership", "off_the_ball",
  "positioning", "teamwork", "vision", "work_rate", "acceleration", "agility", "balance", "jumping_reach",
  "natural_fitness", "pace", "stamina", "strength", "aerial_reach", "command_of_area", "communication",
  "eccentricity", "handling", "kicking", "one_on_ones", "punching", "reflexes", "rushing_out", "throwing",
  "consistency", "dirtiness", "important_matches", "injury_proneness", "versatility", "left_foot", "right_foot",
];
const GK_ONLY = new Set([
  "aerial_reach", "command_of_area", "communication", "eccentricity", "handling", "kicking", "one_on_ones",
  "punching", "reflexes", "rushing_out", "throwing",
]);
const PERSONALITY = [
  "adaptability", "ambition", "loyalty", "pressure", "professionalism", "sportsmanship", "temperament", "controversy",
];

/**
 * A handful of roles for `role_fit`, two a phase for each line, with the attributes the core gives them: key, phase,
 * line, key attributes, others.
 */
const FIT_ROLES: [string, Phase, Line, string[], string[]][] = [
  ["gk", "inPossession", "goalkeeper", ["handling", "reflexes", "positioning", "one_on_ones"], ["communication", "passing"]],
  ["bgk", "inPossession", "goalkeeper", ["passing", "kicking", "first_touch", "composure"], ["vision", "decisions"]],
  ["cb", "inPossession", "centreBack", ["marking", "tackling", "heading", "positioning"], ["concentration", "pace"]],
  ["bcb", "inPossession", "centreBack", ["passing", "composure", "marking", "tackling"], ["vision", "technique"]],
  ["fb", "inPossession", "fullBack", ["tackling", "marking", "positioning", "crossing"], ["pace", "stamina"]],
  ["ifb", "inPossession", "fullBack", ["passing", "tackling", "positioning", "decisions"], ["composure", "teamwork"]],
  ["wb", "inPossession", "wingBack", ["crossing", "stamina", "work_rate", "pace"], ["dribbling", "tackling"]],
  ["dm", "inPossession", "defensiveMidfield", ["tackling", "positioning", "anticipation", "passing"], ["teamwork", "stamina"]],
  ["ap", "inPossession", "centralMidfield", ["passing", "vision", "first_touch", "technique"], ["decisions", "composure"]],
  ["chm", "inPossession", "centralMidfield", ["passing", "decisions", "teamwork", "work_rate"], ["stamina", "tackling"]],
  ["am", "inPossession", "attackingMidfield", ["passing", "vision", "technique", "off_the_ball"], ["long_shots", "flair"]],
  ["w", "inPossession", "wide", ["crossing", "dribbling", "pace", "acceleration"], ["technique", "stamina"]],
  ["if", "inPossession", "wide", ["dribbling", "finishing", "acceleration", "off_the_ball"], ["first_touch", "composure"]],
  ["p", "inPossession", "striker", ["finishing", "off_the_ball", "composure", "anticipation"], ["acceleration", "first_touch"]],
  ["dlf", "inPossession", "striker", ["first_touch", "passing", "strength", "decisions"], ["vision", "teamwork"]],
  ["sk", "outOfPossession", "goalkeeper", ["rushing_out", "one_on_ones", "reflexes", "command_of_area"], ["acceleration"]],
  ["cb", "outOfPossession", "centreBack", ["marking", "tackling", "positioning", "heading"], ["strength", "bravery"]],
  ["scb", "outOfPossession", "centreBack", ["tackling", "aggression", "bravery", "jumping_reach"], ["strength"]],
  ["fb", "outOfPossession", "fullBack", ["tackling", "marking", "positioning", "concentration"], ["pace", "teamwork"]],
  ["pfb", "outOfPossession", "fullBack", ["tackling", "work_rate", "acceleration", "aggression"], ["stamina"]],
  ["wb", "outOfPossession", "wingBack", ["tackling", "stamina", "work_rate", "pace"], ["positioning"]],
  ["dm", "outOfPossession", "defensiveMidfield", ["tackling", "positioning", "concentration", "anticipation"], ["strength"]],
  ["cm", "outOfPossession", "centralMidfield", ["tackling", "work_rate", "teamwork", "positioning"], ["stamina"]],
  ["pcm", "outOfPossession", "centralMidfield", ["work_rate", "stamina", "aggression", "acceleration"], ["teamwork"]],
  ["oam", "outOfPossession", "attackingMidfield", ["work_rate", "teamwork", "anticipation", "decisions"], ["stamina"]],
  ["w", "outOfPossession", "wide", ["work_rate", "stamina", "teamwork", "tackling"], ["pace"]],
  ["tw", "outOfPossession", "wide", ["work_rate", "tackling", "marking", "positioning"], ["stamina"]],
  ["cfd", "outOfPossession", "striker", ["work_rate", "aggression", "stamina", "acceleration"], ["teamwork"]],
  ["tcf", "outOfPossession", "striker", ["anticipation", "off_the_ball", "teamwork", "decisions"], ["stamina"]],
];

/** The positions of a line, on either side, as the core has them. */
const FIT_POSITIONS: Record<Line, string[]> = {
  goalkeeper: ["gk"],
  centreBack: ["dc"],
  fullBack: ["dr", "dl", "wbr", "wbl"],
  wingBack: ["wbr", "wbl", "dr", "dl"],
  defensiveMidfield: ["dm", "mc"],
  centralMidfield: ["mc", "dm"],
  attackingMidfield: ["amc", "mc"],
  wide: ["amr", "aml", "mr", "ml"],
  striker: ["st"],
};

/** What `role_fit` gives for a fixture player's profile, worked out as the core does. */
function roleFit(player: PlayerDetails): RoleFit[] {
  const ratings = player.positionRatings;
  const bestAt = (line: Line) => Math.max(0, ...FIT_POSITIONS[line].map((key) => ratings[key] ?? 0));
  const keeper = (ratings.gk ?? 0) >= 10 && Object.values(ratings).every((rating) => rating <= (ratings.gk ?? 0));
  const factor = (rating: number) =>
    rating >= 18 ? 1 : rating >= 15 ? 0.97 : rating >= 13 ? 0.88 : rating >= 10 ? 0.75 : 0;
  const tenth = (value: number) => Math.round(value * 10) / 10;
  return FIT_ROLES.filter(([, , line]) => (line === "goalkeeper") === keeper && bestAt(line) >= 10).map(
    ([key, phase, line, keys, others]) => {
      const attributes = [
        ...keys.map((attribute) => ({ key: attribute, value: player.attributes[attribute]?.value ?? 1, weight: 3 })),
        ...others.map((attribute) => ({ key: attribute, value: player.attributes[attribute]?.value ?? 1, weight: 1 })),
      ];
      const total = attributes.reduce((sum, { weight }) => sum + weight, 0);
      const rating = attributes.reduce((sum, { value, weight }) => sum + value * weight, 0) / total;
      return { key, phase, line, rating: tenth(rating), fit: tenth(rating * factor(bestAt(line))), attributes };
    },
  );
}

/** The teammate a made-up reason to be unhappy is about: the first other player of his club, so groups form. */
function teammateOf(player: PlayerSummary): { uid: number; name: string } | null {
  const mate = players.find((p) => p.clubUid !== null && p.clubUid === player.clubUid && p.uid !== player.uid);
  return mate ? { uid: mate.uid, name: mate.name } : null;
}

/** Made-up but self-consistent profile for a fixture player. */
function details(player: PlayerSummary): PlayerDetails {
  const next = random(player.uid);
  const keeper = isKeeper(player.uid);
  const level = generatedAbility.get(player.uid)! / 2; // raw attribute centre, 0–100
  const attributes = Object.fromEntries(
    ATTRIBUTES.map((key) => {
      const centre = GK_ONLY.has(key) !== keeper ? 12 : level;
      const raw = Math.max(1, Math.min(100, Math.round(centre + (next() - 0.5) * 40)));
      return [key, { raw, value: Math.max(1, Math.min(20, Math.floor((raw + 2) / 5))) }];
    }),
  );
  const personality = Object.fromEntries(PERSONALITY.map((key) => [key, Math.round(1 + next() * 19)]));
  return withWritten("player", {
    ...player,
    heightCm: Math.round(168 + next() * 26),
    askingPrice: next() < 0.2 ? Math.round(next() * 40) * 1_000_000 : null,
    reputation: { home: Math.round(next() * 10000), current: Math.round(next() * 10000), world: Math.round(next() * 10000) },
    international: { caps: Math.round(next() * 90), goals: Math.round(next() * 30), u21Caps: Math.round(next() * 20), u21Goals: Math.round(next() * 8) },
    // The ratings behind the positions of the list row: the profile and the row agree.
    positionRatings: { ...ratings[player.uid] },
    personality,
    attributes,
    contract: player.club
      ? {
          wage: Math.round(generatedAbility.get(player.uid)! * 900 + next() * 20000),
          signed: { year: 2024, month: 7, day: 1 },
          expires: player.contractExpires,
          joined: { year: 2022, month: 8, day: 15 },
          squadStatus: squadStatusOf(player.uid, 1 + Math.floor(next() * 5)),
          contractType: player.uid % 13 === 0 ? 3 : player.uid % 17 === 0 ? 0 : 1,
          squadNumber: 1 + Math.floor(next() * 40),
          transferListed: next() < 0.1,
          loanListed: false,
          loyaltyBonus: Math.round(next() * 30000),
          happiness: Math.round(-20 + next() * 100),
          playingTimeHappiness: Math.round(next() * 40),
          clauses: clausesOf(player.uid, [
            { index: 0, kind: 32, amount: Math.round(10000 + next() * 60000), condition: null },
            { index: 1, kind: 33, amount: Math.round(5000 + next() * 40000), condition: null },
            { index: 2, kind: 38, amount: Math.round(2000 + next() * 15000), condition: null },
            ...(next() < 0.5 ? [{ index: 3, kind: 0, amount: Math.round(50 + next() * 500) * 1_000_000, condition: null }] : []),
            ...(next() < 0.5 ? [{ index: 4, kind: 22, amount: null, condition: 1 }] : []),
            // A few kinds more, as the game holds them: a release clause that expires 791 days after the contract's
            // start, a sell-on clause on the profit over an amount, a new wage after a number of league games.
            ...(player.uid % 4 === 0 ? [{ index: 5, kind: 17, amount: 30_000_000, condition: 791 }] : []),
            ...(player.uid % 6 === 0 ? [{ index: 6, kind: 9, amount: 2_147_579, condition: 7 }] : []),
            ...(player.uid % 10 === 0 ? [{ index: 7, kind: 13, amount: 118_462, condition: 30 }] : []),
          ]),
          // A few players have reasons to be unhappy: one over, and one or two that last, the first of them held about
          // a teammate.
          concerns:
            next() < 0.3
              ? [
                  {
                    started: { year: 2026, month: 7, day: 2 },
                    ended: { year: 2026, month: 7, day: 9 },
                    motive: 1202,
                    kind: 1,
                    wording: 0,
                    flags: 0,
                    about: null,
                  },
                  {
                    started: { year: 2026, month: 7, day: 12 },
                    ended: null,
                    motive: 926,
                    kind: 1,
                    wording: 0,
                    flags: 0,
                    about: teammateOf(player),
                  },
                  // Left out of a competition squad, and wanting more playing time, which the game words by the entry.
                  ...(next() < 0.5
                    ? [
                        { started: { year: 2026, month: 7, day: 15 }, ended: null, motive: 596, kind: 2, wording: 0, flags: 0, about: null },
                        { started: { year: 2026, month: 7, day: 16 }, ended: null, motive: 650, kind: 1, wording: 1, flags: 0, about: null },
                      ]
                    : []),
                ]
              : [],
          // A player moved to another club signed today, without a squad number, off the transfer list.
          ...(movedPlayers.has(player.uid) && {
            signed: GAME_DATE,
            joined: GAME_DATE,
            squadNumber: null,
            transferListed: false,
          }),
        }
      : null,
    // As stored: energy and match sharpness 0–10000 (sharpness mostly 35% or more), and jadedness
    // from -500, fully rested, to a little above 0 early in a season.
    condition: Math.round(7000 + next() * 3000),
    matchSharpness: Math.round(3500 + next() * 6500),
    jadedness: Math.round(-500 + next() * 600),
    traits: [7, 10, 19, 20, 35, 43, 51].filter(() => next() < 0.4),
    injuries: injuriesOf(player.uid),
    bans: bansOf(player.uid),
    ties: tiesOf(player),
    tieRoom: tieRoomOf(player),
    tiesGrow: true,
    clauseRoom: player.club ? clauseRoomOf(player.uid) : 0,
    retirementKnown: true,
    // Every third player is one the game made.
    madeByGame: player.uid % 3 === 0,
    retires: retiresOf(player.uid),
    loan: loanOf(player),
    lastClub: null,
    saleShares: mockSaleShares().filter((share) => share.playerUid === player.uid),
    // Drawn last, so that the values above come out as before.
    morale: Math.round(7 + next() * 10),
  });
}

/**
 * Where a fixture player is on loan: every thirteenth player with a club plays there on loan from the next fixture
 * club, from the end of June to the end of the season, number 1 + his UID modulo 40 there.
 */
function loanOf(player: PlayerSummary): LoanDetails | null {
  if (player.club === null || player.clubUid === null || player.uid % 13 !== 6 || movedPlayers.has(player.uid)) {
    return null;
  }
  const at = (CLUBS.indexOf(player.club) + 1) % CLUBS.length;
  const parentUid = player.clubUid >= 2_000_100_000 ? 2_000_100_000 + at : 500 + at * 7;
  return {
    clubUid: player.clubUid,
    club: player.club,
    parentUid,
    parent: CLUBS[at],
    from: { year: 2026, month: 6, day: 29 },
    until: { year: 2027, month: 6, day: 30 },
    squadNumber: 1 + (player.uid % 40),
    wage: 2_000 + (player.uid % 50) * 900,
    ends: "later",
    recalled: false,
    terms: loanTermsOf(player.uid),
  };
}

/**
 * Terms for a fixture loan, as the Steam save shows them: about one loan in three cannot be recalled in the game, and
 * those mostly cannot be terminated either and carry an option to buy and monthly fees (Anton Kade's: flags 0x1002).
 */
function loanTermsOf(uid: number): LoanDetails["terms"] {
  const strict = uid % 3 === 0;
  const flags = strict ? 0x1002 : 0x106;
  return {
    canBeRecalled: (flags & 0x4) !== 0,
    canBeTerminated: (flags & 0x1000) === 0,
    cupMatches: (flags & 0x2) !== 0,
    againstOwnClub: (flags & 0x1) !== 0,
    optionFee: strict ? 5_000_000 + (uid % 20) * 1_000_000 : null,
    monthlyFee: strict ? 150_000 : null,
    unusedFee: strict ? 200_000 : null,
    flags,
  };
}

/** Where the end `until` of a fixture loan stands against the game's date, as the real details say. */
function loanEnd(until: FmDate | null): LoanDetails["ends"] {
  if (until === null) {
    return "unknown";
  }
  const [end, today] = [numberFromDate(until), numberFromDate(GAME_DATE)];
  return end > today ? "later" : end === today ? "today" : "passed";
}

/** The fixture players healed through the editor, by UID, while the healing is not undone. */
const healedPlayers = new Set<number>();

/** `date` moved on by `days`. */
function addDays(date: FmDate, days: number): FmDate {
  const moved = new Date(Date.UTC(date.year, date.month - 1, date.day + days));
  return { year: moved.getUTCFullYear(), month: moved.getUTCMonth() + 1, day: moved.getUTCDate() };
}

/** The current injuries of a fixture player: every seventh one is injured, some of them twice over, until healed. */
function injuriesOf(uid: number): Injury[] {
  if (uid % 7 !== 3 || healedPlayers.has(uid)) {
    return [];
  }
  const injury = (name: string, daysAgo: number, soonest: number, latest: number): Injury => {
    const started = addDays(GAME_DATE, -daysAgo);
    return { name, started, backSoonest: addDays(started, soonest), backLatest: addDays(started, latest) };
  };
  const injuries = [injury("Hamstring strain", 4, 21, 35)];
  if (uid % 2 === 0) {
    injuries.push(injury("Twisted ankle", 1, 7, 12));
  }
  return injuries;
}

// Ties: secondary nationalities and homegrown status --------------------------------------------------------------

/** The homegrown rules the real `change_tie` and `add_tie` write. */
const HOMEGROWN_RULES = [1, 2, 5, 10];

/** The ties of the fixture players changed through the editor, by UID; the others have the ones `fixtureTies` gives. */
const tiesSet = new Map<number, Tie[]>();

/** What each change to a player's ties (by the id of its logged change) found, for its undo. */
const tieUndo = new Map<number, Tie[]>();

/**
 * A fixture player's ties as the game would hold them: every fifth player has a secondary nationality, and each was
 * trained in his nation and at his club under the 15–21 rule.
 */
function fixtureTies(player: PlayerSummary): Tie[] {
  const ties: Tie[] = [];
  if (player.uid % 5 === 0) {
    const other = NATIONS[(NATIONS.indexOf(player.nation ?? NATIONS[0]) + 1) % NATIONS.length];
    ties.push({ index: 0, tie: "nationality", targetUid: 1000 + NATIONS.indexOf(other), name: other, rule: null, days: null });
  }
  if (player.nation) {
    ties.push({ index: 0, tie: "trainedInNation", targetUid: player.nationUid ?? 0, name: player.nation, rule: 1, days: null });
  }
  if (player.club && player.clubUid !== null) {
    ties.push({ index: 0, tie: "trainedAtClub", targetUid: player.clubUid, name: player.club, rule: 1, days: null });
  }
  // One in seven needs no work permit in England, as players of the EU who were there before Brexit.
  if (player.uid % 7 === 1) {
    const england = ALL_NATIONS.indexOf("England");
    ties.push({ index: 0, tie: "workPermit", targetUid: 1000 + england, name: "England", rule: null, days: 515 });
  }
  // A list holds other relations too: the ties are spread through it.
  return ties.map((tie, i) => ({ ...tie, index: i * 2 + 1 }));
}

const tiesOf = (player: PlayerSummary) => tiesSet.get(player.uid) ?? fixtureTies(player);

/** Room for one or two more ties in every third list, less what was added to it. */
const tieRoomOf = (player: PlayerSummary) =>
  Math.max(0, (player.uid % 3) - (tiesOf(player).length - fixtureTies(player).length));

/** The fixture club with the UID `uid`, or the real commands' failure. */
function mockClub(uid: number): ClubSummary {
  const club = clubs.find((c) => c.uid === uid);
  if (!club) {
    throw notFound("club", uid);
  }
  return club;
}

/** The name of the nation or club with the UID `target`, as a tie of `kind` points at one or the other. */
const targetName = (kind: TieKind, target: number) =>
  kind === "trainedAtClub" ? mockClub(target).name : mockNation(target);

/** The fixture nation with the UID `uid`, or the real commands' failure. */
function mockNation(uid: number): string {
  const name = ALL_NATIONS[uid - 1000];
  if (name === undefined) {
    throw failure("app.notFound", `No nation with UID ${uid}`, { uid });
  }
  return name;
}

/** Logs a change to a player's ties as the real commands do, keeping his ties as they were for undoing it. */
function logTie(player: PlayerSummary, before: Tie | null, after: Tie | null, ties: Tie[]): LoggedChange {
  const id = changes.length + 1;
  tieUndo.set(id, tiesOf(player));
  tiesSet.set(player.uid, ties);
  const kind = (before ?? after)!.tie;
  const end = (tie: Tie | null) => tie && { name: tie.name ?? String(tie.targetUid), rule: tie.rule };
  const logged: LoggedChange = {
    id,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid: player.uid,
    field: `tie.${kind}`,
    old: before?.targetUid ?? 0,
    new: after?.targetUid ?? 0,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    tie: { from: end(before), to: end(after) },
  };
  changes.push(logged);
  return { ...logged };
}

/** The fixture player `uid`, and his tie at `index`, or the real commands' failures. */
function tieAt(uid: number, index: number): [PlayerSummary, Tie] {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  const tie = tiesOf(player).find((t) => t.index === index);
  if (!tie) {
    throw failure("relation.missing", `the player has no nationality or homegrown tie number ${index}`, { index });
  }
  return [player, tie];
}

/** `change_tie`: points a fixture player's tie at another nation or club, or gives a training another rule. */
function changeTie(uid: number, index: number, nation?: number, club?: number, rule?: number): LoggedChange {
  const [player, tie] = tieAt(uid, index);
  if (rule !== undefined && (tie.rule === null || !HOMEGROWN_RULES.includes(rule))) {
    throw failure("relation.rule", `homegrown rule ${rule} is not one the editor writes`, { rule });
  }
  const target = nation ?? club;
  if (target !== undefined && (club !== undefined) !== (tie.tie === "trainedAtClub")) {
    throw failure("relation.target", "that is not a nation or club of the game, of the kind this tie takes");
  }
  const after: Tie = {
    ...tie,
    ...(target !== undefined && { targetUid: target, name: targetName(tie.tie, target) }),
    ...(rule !== undefined && { rule }),
  };
  const ties = tiesOf(player);
  if (ties.some((t) => t.tie === after.tie && t.targetUid === after.targetUid && t.rule === after.rule)) {
    throw failure("relation.same", "the player has that already");
  }
  return logTie(player, tie, after, ties.map((t) => (t.index === index ? after : t)));
}

/** `remove_tie`: takes a fixture player's tie out of his list. */
function removeTie(uid: number, index: number): LoggedChange {
  const [player, tie] = tieAt(uid, index);
  return logTie(player, tie, null, tiesOf(player).filter((t) => t.index !== index));
}

/**
 * A new tie of `kind` to `target` for a fixture player at `index`, checked as the real commands check it: a training
 * takes a rule the editor writes, and he may not have it already.
 */
function newTie(player: PlayerSummary, index: number, kind: TieKind, target: number, rule?: number): Tie {
  const training = kind === "trainedInNation" || kind === "trainedAtClub";
  if (training !== (rule !== undefined) || (rule !== undefined && !HOMEGROWN_RULES.includes(rule))) {
    throw failure("relation.rule", `homegrown rule ${rule ?? 0} is not one the editor writes`, { rule: rule ?? 0 });
  }
  const days = kind === "workPermit" ? 515 : null;
  const tie: Tie = { index, tie: kind, targetUid: target, name: targetName(kind, target), rule: rule ?? null, days };
  if (tiesOf(player).some((t) => t.tie === kind && t.targetUid === target && t.rule === tie.rule)) {
    throw failure("relation.same", "the player has that already");
  }
  return tie;
}

/** `add_tie`: gives a fixture player a nationality, or a nation or club he was trained in. */
function addTie(uid: number, kind: TieKind, target: number, rule?: number): LoggedChange {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  const ties = tiesOf(player);
  // As on Windows: a list without room is grown.
  const after = newTie(player, Math.max(0, ...ties.map((t) => t.index)) + 1, kind, target, rule);
  return logTie(player, null, after, [...ties, after]);
}

/** The fixture players whose bans were lifted through the editor, by UID, while the lifting is not undone. */
const liftedPlayers = new Set<number>();

/**
 * Cohesion with the club as Max cohesion set it, by UID. The rest have the made-up one `cohesionOf` gives, and one player
 * in seven none, as a player who has only just joined has no entry for his club yet.
 */
const cohesionSet = new Map<number, number>();

function cohesionOf(uid: number): number | null {
  if (cohesionSet.has(uid)) {
    return cohesionSet.get(uid)!;
  }
  return uid % 7 === 0 ? null : 1 + ((uid * 37) % 99);
}

/**
 * How well a player knows the team's tactic as the team's actions left it, by UID. The rest have the made-up one
 * `tacticsOf` gives; one player in nine does not train, as when injured, and Max tactics fills only his record: half his
 * circles.
 */
const tacticsSet = new Map<number, number>();

function tacticsOf(uid: number): number {
  return tacticsSet.get(uid) ?? 30 + ((uid * 53) % 66);
}

function trainsOf(uid: number): boolean {
  return uid % 9 !== 4;
}

/** The current bans of a fixture player: every eleventh one is banned, for one to three matches, until lifted. */
function bansOf(uid: number): Ban[] {
  if (uid % 11 !== 5 || liftedPlayers.has(uid)) {
    return [];
  }
  return [{ started: addDays(GAME_DATE, -3), matches: 1 + (uid % 3) }];
}

/** The fixture players' contract clauses as changed through the editor, by UID, and as they were before each change. */
const clausesSet = new Map<number, Clause[]>();
const clauseUndo = new Map<number, Clause[]>();
/** How many clauses each fixture contract's list holds: every third one has room for one more. */
const clauseCapacity = new Map<number, number>();

/** The clauses of a fixture contract: as changed through the editor, or as `generated`, numbered in order. */
function clausesOf(uid: number, generated: Clause[]): Clause[] {
  const listed = generated.map((clause, index) => ({ ...clause, index }));
  if (!clauseCapacity.has(uid)) {
    clauseCapacity.set(uid, listed.length + (uid % 3 === 0 ? 1 : 0));
  }
  return clausesSet.get(uid) ?? listed;
}

/** How many more clauses the fixture contract of `uid` has room for. */
function clauseRoomOf(uid: number): number {
  const capacity = clauseCapacity.get(uid) ?? 0;
  const listed = clausesSet.get(uid)?.length ?? capacity - (uid % 3 === 0 ? 1 : 0);
  return capacity - listed;
}

/** The fixture player `uid` and his contract's clauses, or the real commands' failures. */
function clausesAt(uid: number): [PlayerSummary, Clause[]] {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  const clauses = details(player).contract?.clauses;
  if (!clauses) {
    throw failure("clause.noContract", "the player has no contract");
  }
  return [player, clauses];
}

/** Logs a change to a fixture contract's clauses, which then are `clauses`. */
function logClause(player: PlayerSummary, before: Clause | null, after: Clause | null, clauses: Clause[]): LoggedChange {
  const id = changes.length + 1;
  clauseUndo.set(id, clausesAt(player.uid)[1]);
  clausesSet.set(player.uid, clauses.map((clause, index) => ({ ...clause, index })));
  const logged: LoggedChange = {
    id,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid: player.uid,
    field: "clause",
    old: before?.amount ?? 0,
    new: after?.amount ?? 0,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    clause: { from: before, to: after },
  };
  changes.push(logged);
  return { ...logged };
}

// Stadium names ---------------------------------------------------------------------------------------------------

/** The stadiums renamed through the editor, by club UID, while the rename is not undone. */
const stadiumNames = new Map<number, string>();

/** The name of a fixture club's stadium, as renamed. */
function stadiumNameOf(club: ClubSummary): string {
  return stadiumNames.get(club.uid) ?? `${club.shortName} Park`;
}

/** Bytes of UTF-8, as the real app counts a name. */
const utf8Bytes = (text: string) => new TextEncoder().encode(text).length;

/**
 * `stadium_name`: as the real command on Windows, any name up to 80 bytes; one club in eleven has a name other things
 * share, which the real command renames all the same, by giving the stadium a string of its own.
 */
function stadiumNameRoom(uid: number): StadiumName {
  const club = clubs.find((c) => c.uid === uid);
  if (!club) {
    throw notFound("club", uid);
  }
  return { name: stadiumNameOf(club), holders: uid % 11 === 3 ? 3 : 1, renamable: true, minBytes: 1, maxBytes: 80 };
}

/** `rename_stadium`: checked as the real command, and logged with the names; its undo puts the old one back. */
function renameStadium(uid: number, name: string): LoggedChange {
  const room = stadiumNameRoom(uid);
  // eslint-disable-next-line no-control-regex
  if (name === "" || name.trim() !== name || /[\u0000-\u001f\u007f]/.test(name)) {
    throw failure("stadium.badName", "a stadium's name cannot be empty, start or end with a space, or hold control characters");
  }
  const bytes = utf8Bytes(name);
  if (bytes < room.minBytes || bytes > room.maxBytes) {
    throw failure("stadium.nameLength", "a new name for this stadium must take 1 to 80 bytes", {
      min: String(room.minBytes),
      max: String(room.maxBytes),
      bytes: String(bytes),
    });
  }
  const club = clubs.find((c) => c.uid === uid)!;
  stadiumNames.set(uid, name);
  const logged: LoggedChange = {
    id: changes.length + 1,
    at: Date.now(),
    name: club.name,
    entity: "club",
    uid,
    field: "stadium.name",
    old: utf8Bytes(room.name),
    new: bytes,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    stadium: { from: room.name, to: name },
  };
  changes.push(logged);
  return { ...logged };
}

// Players' and staff's names --------------------------------------------------------------------------------------

/** The names of a person the editor renamed, by UID, without the room and length the tables have. */
type NameSets = Map<number, Omit<PersonNames, "room" | "longest">>;

/** The names of the fixture players the editor renamed, by UID; the others' are read from their rows. */
const playerNameSets: NameSets = new Map();

/** The names of the fixture staff the editor renamed, by UID; the others' are read from their rows. */
const staffNameSets: NameSets = new Map();

/**
 * How many more new first, last and common names the fixture's tables take: 32 of each after a load in the game, but
 * only two common names here, so that the dialog's "no room" state can be seen.
 */
const nameRoom: [number, number, number] = [32, 32, 2];

const NAME_KINDS: NameKind[] = ["first", "last", "common", "full"];

/** The row of a fixture player or member of staff, as far as his names go. */
type NamedRow = { uid: number; name: string; fullName: string | null };

/** The names of a fixture player or member of staff: as renamed, or the first word of his row's name, the rest, and his full name. */
function namesOf(row: NamedRow, sets: NameSets): PersonNames {
  const [first, ...rest] = row.name.split(" ");
  const names = sets.get(row.uid) ?? { first, last: rest.join(" ") || first, common: null, full: row.fullName };
  return { ...names, room: [...nameRoom], longest: 80 };
}

/** Gives the row `names`, and the name the game shows: the common name, or first and last. */
function setNames(row: NamedRow, names: PersonNames, sets: NameSets) {
  sets.set(row.uid, { first: names.first, last: names.last, common: names.common, full: names.full });
  row.name = names.common ?? `${names.first} ${names.last}`;
  row.fullName = names.full;
}

/** `player_names`: the names of a fixture player, and the room the tables have. */
function playerNamesOf(uid: number): PersonNames {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  return namesOf(player, playerNameSets);
}

/** `staff_names`: the names of a fixture member of staff, and the room the tables have. */
function staffNamesOf(uid: number): PersonNames {
  const member = staff.find((s) => s.uid === uid);
  if (!member) {
    throw notFound("staff", uid);
  }
  return namesOf(member, staffNameSets);
}

/** `rename_player` and `rename_staff` as the real commands check them; a new name takes room in its table. */
function renamePerson(
  entity: "player" | "staff",
  row: NamedRow,
  sets: NameSets,
  kind: NameKind,
  name: string | null,
): LoggedChange {
  const names = namesOf(row, sets);
  const optional = kind === "common" || kind === "full";
  const bad =
    name === null
      ? !optional
      : // eslint-disable-next-line no-control-regex
        name === "" || name.trim() !== name || /[\u0000-\u001f\u007f]/.test(name) || utf8Bytes(name) > names.longest;
  if (bad) {
    throw failure(
      "names.bad",
      "a first or last name cannot be empty, and no name can start or end with a space, hold control characters or take more than 80 bytes",
      { max: names.longest },
    );
  }
  const from = names[kind];
  if (from === name) {
    throw failure("names.same", "that is the name already");
  }
  const table = NAME_KINDS.indexOf(kind);
  if (name !== null && table < 3) {
    if (nameRoom[table] === 0) {
      throw failure(
        "names.noRoom",
        `the game has no room for another new ${kind} name until it makes room itself, as it does when new players and staff come in: save the game, load the save again, and try again`,
        { table: kind },
      );
    }
    nameRoom[table] -= 1;
  }
  setNames(row, { ...names, [kind]: name }, sets);
  const logged: LoggedChange = {
    id: changes.length + 1,
    at: Date.now(),
    name: row.name,
    entity,
    uid: row.uid,
    field: `name.${kind}`,
    old: from === null ? 0 : utf8Bytes(from),
    new: name === null ? 0 : utf8Bytes(name),
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    personName: { from, to: name },
  };
  changes.push(logged);
  return { ...logged };
}

/** `rename_player`: the names of a fixture player. */
function renamePlayer(uid: number, kind: NameKind, name: string | null): LoggedChange {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  return renamePerson("player", player, playerNameSets, kind, name);
}

/** `rename_staff`: the names of a fixture member of staff, checked as the real command checks them. */
function renameStaff(uid: number, kind: NameKind, name: string | null): LoggedChange {
  const member = staff.find((s) => s.uid === uid);
  if (!member) {
    throw notFound("staff", uid);
  }
  return renamePerson("staff", member, staffNameSets, kind, name);
}

/** Undoes a change of a fixture player's or member of staff's name: he has the old one again (the new entry keeps its room, as in the game). */
function undoName(entry: LoggedChange) {
  if (!entry.personName) {
    return;
  }
  const kind = entry.field.slice("name.".length) as NameKind;
  if (entry.entity === "staff") {
    const member = staff.find((s) => s.uid === entry.uid);
    if (member) {
      setNames(member, { ...namesOf(member, staffNameSets), [kind]: entry.personName.from }, staffNameSets);
    }
    return;
  }
  const player = players.find((p) => p.uid === entry.uid);
  if (player) {
    setNames(player, { ...namesOf(player, playerNameSets), [kind]: entry.personName.from }, playerNameSets);
  }
}

/** `change_clause`: a new amount or condition for one of a fixture contract's clauses. */
function changeClause(uid: number, index: number, amount?: number, condition?: number): LoggedChange {
  const [player, clauses] = clausesAt(uid);
  const clause = clauses[index];
  if (!clause) {
    throw failure("clause.missing", `the contract has no clause number ${index}`, { index });
  }
  if ((amount !== undefined && clause.amount === null) || (condition !== undefined && clause.condition === null)) {
    const field = amount !== undefined && clause.amount === null ? "clause.amount" : "clause.condition";
    throw failure("clause.notInClause", "this clause has nothing of that kind to change", { field });
  }
  const after: Clause = { ...clause, ...(amount !== undefined && { amount }), ...(condition !== undefined && { condition }) };
  if (after.amount === clause.amount && after.condition === clause.condition) {
    throw failure("clause.same", "the contract has that already");
  }
  return logClause(player, clause, after, clauses.map((c) => (c.index === index ? after : c)));
}

/** `remove_clause`: takes one of a fixture contract's clauses out. */
function removeClause(uid: number, index: number): LoggedChange {
  const [player, clauses] = clausesAt(uid);
  const clause = clauses[index];
  if (!clause) {
    throw failure("clause.missing", `the contract has no clause number ${index}`, { index });
  }
  return logClause(player, clause, null, clauses.filter((c) => c.index !== index));
}

/** `add_release_clause`: gives a fixture contract without one a release clause, where its list has room. */
function addReleaseClause(uid: number, amount: number): LoggedChange {
  const [player, clauses] = clausesAt(uid);
  if (clauses.some((c) => c.kind === 0)) {
    throw failure("clause.same", "the contract has that already");
  }
  if (clauseRoomOf(uid) === 0) {
    throw failure("clause.noRoom", "the contract's list of clauses has no room for another, and the editor cannot make it bigger");
  }
  const after: Clause = { index: clauses.length, kind: 0, amount, condition: null };
  return logClause(player, null, after, [...clauses, after]);
}

/** The fixture players kept from retiring through the editor, by UID, while it is not undone. */
const keptPlayers = new Set<number>();
/** The fixture staff the editor kept from retiring. */
const keptStaff = new Set<number>();

/** The day the game plans a fixture member of staff to retire on: one in seven of them, at the end of next season. */
function staffRetiresOf(uid: number): FmDate | null {
  if (uid % 7 !== 3 || keptStaff.has(uid)) {
    return null;
  }
  return { year: GAME_DATE.year + 1, month: 6, day: 30 };
}

/** `keep_working`: the fixture member of staff's retirement is taken out of the plans, logged as a change of his `retirement`. */
function keepWorking(uid: number): LoggedChange {
  const member = staff.find((s) => s.uid === uid);
  if (!member) {
    throw notFound("staff", uid);
  }
  const retires = staffRetiresOf(uid);
  if (retires === null) {
    throw failure("retirement.none", "the game has not planned the retirement");
  }
  keptStaff.add(uid);
  const logged: LoggedChange = {
    id: changes.length + 1,
    at: Date.now(),
    name: member.name,
    entity: "staff",
    uid,
    field: "retirement",
    old: retires.year * 10000 + retires.month * 100 + retires.day,
    new: 0,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
  };
  changes.push(logged);
  return { ...logged };
}

/** The retirement the game plans for a fixture player: every seventh one retires on 30 June next year, until kept. */
function retiresOf(uid: number): FmDate | null {
  if (uid % 7 !== 3 || keptPlayers.has(uid)) {
    return null;
  }
  return { year: GAME_DATE.year + 1, month: 6, day: 30 };
}

/** `keep_playing`: the fixture player's retirement is taken out of the plans, logged as a change of his `retirement`. */
function keepPlaying(uid: number, batch: number | null = null): LoggedChange {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  const retires = retiresOf(uid);
  if (retires === null) {
    throw failure("retirement.none", "the game has not planned the player's retirement, and he already means to play on");
  }
  keptPlayers.add(uid);
  const logged: LoggedChange = {
    id: changes.length + 1,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid,
    field: "retirement",
    old: retires.year * 10000 + retires.month * 100 + retires.day,
    new: 0,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch,
  };
  changes.push(logged);
  return { ...logged };
}

/** Job codes as stored in contracts (see labels.ts). */
const JOBS = [16, 20, 2, 2, 2, 34, 26, 14, 14, 44, 12, 60, 64, 88, 10, 38, 46, 62];
const STAFF_ATTRIBUTES = [
  "attacking", "defending", "fitness", "goalkeeping", "possession", "set_pieces", "tactical", "technical",
  "determination", "motivating", "people_management", "data_analysis", "judging_ability", "judging_potential",
  "judging_staff", "negotiating", "tactical_knowledge", "physiotherapy", "sports_science",
];
const STAFF_RATINGS = ["working_with_youngsters", "authority"];

/** Every sixth member of the fixture staff is a woman, who works for a women's club if she has a job. */
const isStaffWoman = (index: number) => index % 6 === 3;

const staff: StaffSummary[] = (() => {
  const next = random(1984);
  const pick = <T,>(items: T[]) => items[Math.floor(next() * items.length)];
  return Array.from({ length: 120 }, (_, i) => {
    const born: FmDate = { year: 1955 + Math.floor(next() * 40), month: 1 + Math.floor(next() * 12), day: 1 + Math.floor(next() * 28) };
    const ca = Math.round(40 + next() * 140);
    const employed = i === 0 || next() < 0.85;
    // A woman's first name takes the place of the one drawn, so the other fields come out as before.
    const first = pick(FIRST);
    return {
      uid: 2_000_000 + i * 53,
      name: `${isStaffWoman(i) ? FIRST_WOMEN[i % FIRST_WOMEN.length] : first} ${pick(LAST)}`,
      fullName: null,
      dateOfBirth: born,
      age: ageOn(born, GAME_DATE),
      ...withUids(pick(NATIONS), employed ? pick(CLUBS) : null, isStaffWoman(i)),
      job: i === 0 ? 16 : employed ? pick(JOBS) : null,
      currentAbility: ca,
      potentialAbility: Math.min(200, ca + Math.round(next() * 30)),
      isHuman: i === 0,
    };
  });
})();

/** Whether the fixture player or member of staff is a woman, as the real rows know it from the game's gender flags. */
const womenStaff = new Set(staff.filter((_, i) => isStaffWoman(i)).map((s) => s.uid));
const isWoman = (uid: number) => women.has(uid) || womenStaff.has(uid);

/**
 * Whether the game made the fixture player (a newgen), as the real rows know it from the game's mark: the game numbers
 * the people it makes after its database's own, so here the youngsters of its youth intakes.
 */
const madeByGame = (uid: number) => uid >= 2_002_000_000;

/**
 * The board of each fixture men's club, whom a release leaves at the club as the real commands do: a chairperson, and
 * at the first club an owner too. After the others, so that the generated staff come out as before.
 */
staff.push(
  ...CLUBS.map((club, i): StaffSummary => {
    const born: FmDate = { year: 1956 + i * 3, month: 1 + i, day: 9 + i };
    return {
      uid: 2_100_000 + i,
      name: `${FIRST[(i + 4) % FIRST.length]} ${LAST[(i + 7) % LAST.length]}`,
      fullName: null,
      dateOfBirth: born,
      age: ageOn(born, GAME_DATE),
      ...withUids(NATIONS[i % NATIONS.length], club),
      job: 4,
      currentAbility: 60 + i * 7,
      potentialAbility: 70 + i * 7,
      isHuman: false,
    };
  }),
  {
    uid: 2_100_100,
    name: "Bruno Novák",
    fullName: null,
    dateOfBirth: { year: 1961, month: 6, day: 2 },
    age: ageOn({ year: 1961, month: 6, day: 2 }, GAME_DATE),
    ...withUids("Czechia", CLUBS[0]),
    job: 66,
    currentAbility: 90,
    potentialAbility: 95,
    isHuman: false,
  },
);

/** The clubs the fixture's human managers run: the player list leaves their players out by default, as the real one. */
const humanClubs = new Set(
  staff.flatMap((member) => (member.isHuman && member.clubUid !== null ? [member.clubUid] : [])),
);

/** Made-up but self-consistent profile for a fixture member of staff. */
function staffDetails(member: StaffSummary): StaffDetails {
  const next = random(member.uid);
  const level = generatedAbility.get(member.uid)! / 2;
  const attributes = Object.fromEntries([
    ...STAFF_ATTRIBUTES.map((key) => {
      const raw = Math.max(1, Math.min(100, Math.round(level + (next() - 0.5) * 50)));
      return [key, { raw, value: Math.max(1, Math.min(20, Math.floor((raw + 2) / 5))) }];
    }),
    ...STAFF_RATINGS.map((key) => {
      const value = Math.round(1 + next() * 19);
      return [key, { raw: value, value }];
    }),
  ]);
  const personality = Object.fromEntries(PERSONALITY.map((key) => [key, Math.round(1 + next() * 19)]));
  const clubTeams = member.clubUid === null ? [] : fixtureTeams(member.clubUid).map(
    ({ kind, ageLimit }, index) => ({ index, kind, ageLimit }),
  );
  return withWritten("staff", {
    ...member,
    clubTeams,
    reputation: { home: Math.round(next() * 10000), current: Math.round(next() * 10000), world: Math.round(next() * 10000) },
    personality,
    attributes,
    contract:
      member.job === null
        ? null
        : {
            wage: Math.round(generatedAbility.get(member.uid)! * 400 + next() * 20000),
            signed: { year: 2026, month: 6, day: 29 },
            expires: { year: 2027 + Math.floor(next() * 4), month: 6, day: 30 },
            joined: { year: 2021 + Math.floor(next() * 5), month: 7, day: 1 },
            job: member.job,
            team: clubTeams[staffTeamIndex.get(member.uid) ?? 0] ?? null,
          },
    // Only the human manager has the game's No Sacking; the fixture's starts without it.
    unsackable: member.isHuman ? false : null,
    retirementKnown: true,
    retires: staffRetiresOf(member.uid),
  });
}

/** Each fixture person's current ability as generated: their made-up profile is built around it, edited or not. */
const generatedAbility = new Map<number, number>([...players, ...staff].map((p) => [p.uid, p.currentAbility]));

// Editing ---------------------------------------------------------------------------------------------------------

/** The staff attributes in the order the real field table has them (coaching, mental, knowledge, medical). */
const STAFF_ATTRIBUTE_ORDER = [
  "attacking", "defending", "fitness", "goalkeeping", "possession", "set_pieces", "tactical", "technical",
  "working_with_youngsters", "authority", "determination", "motivating", "people_management", "data_analysis",
  "judging_ability", "judging_potential", "judging_staff", "negotiating", "tactical_knowledge", "physiotherapy",
  "sports_science",
];

/** The international fields' keys and the profile's names for them. */
const INTERNATIONAL = { caps: "caps", goals: "goals", u21_caps: "u21Caps", u21_goals: "u21Goals" } as const;

/** The editable fields, as the real `edit_fields` lists them. */
function fieldTable(entity: EditEntity): EditField[] {
  const field = (
    key: string,
    kind: EditField["kind"],
    min: number,
    max: number,
    scale: EditField["scale"] = "plain",
  ): EditField => ({ key, entity, kind, scale, min, max, blank: null, choices: null, mass: true });
  // A player's squad number (255: none), squad status and listing are changed one player at a time.
  const playerContract: EditField[] = [
    { ...field("contract.squad_number", "u8", 1, 99), blank: 255, mass: false },
    { ...field("contract.squad_status", "u8", 1, 40), choices: [1, 2, 3, 4, 5], mass: false },
    { ...field("contract.transfer_listed", "flag", 0, 1), mass: false },
    { ...field("contract.loan_listed", "flag", 0, 1), mass: false },
    field("contract.loyalty_bonus", "i32", 0, 10_000_000),
    field("contract.happiness", "i8", -100, 100),
    field("contract.playing_time_happiness", "i8", -100, 100),
    field("contract.unhappiness", "u32", 0, 0),
    ...Array.from({ length: 64 }, (_, bit) => field(`trait.${bit}`, "flag", 0, 1)),
  ];
  const common = [
    field("current_ability", "u16", 1, 200),
    field("potential_ability", "i16", 1, 200),
  ];
  const reputation = ["home", "current", "world"].map((key) => field(`reputation.${key}`, "u16", 0, 10_000));
  const personality = PERSONALITY.map((key) => field(`personality.${key}`, "u8", 1, 20));
  const contract = [field("contract.wage", "i32", 0, 10_000_000), field("contract.expires", "date", 20000101, 21001231)];
  if (entity === "nationalTeam") {
    // As the real table: the senior team's, then each other kind of team's (kind 3 too, which the fixture has not).
    const kinds = [3, 9, 33, 10, 18, 11, 12];
    const settings: EditField[] = [
      { ...field("game_importance", "u8", 1, 4), choices: [1, 2, 3, 4] },
      field("fa_financial_power", "u8", 0, 20),
      field("fa_patience", "u8", 0, 20),
      field("attendance", "u32", 0, 250_000),
      field("min_attendance", "u32", 0, 250_000),
      field("max_attendance", "u32", 0, 250_000),
      field("economic_factor", "u8", 0, 20),
      { ...field("state_of_development", "u8", 1, 3), choices: [1, 2, 3] },
    ];
    return [
      ...["reputation", ...kinds.map((kind) => `team.${kind}.reputation`)].map((key) => field(key, "u16", 0, 10_000)),
      field("youth_rating", "u16", 0, 200),
      ...settings,
    ].map((spec) => ({ ...spec, mass: false }));
  }
  if (entity === "club") {
    return [
      field("reputation", "u16", 0, 10_000),
      ...CLUB_FACILITIES.map((key) => field(`facilities.${key}`, "u8", 1, 20)),
      field("finance.balance", "i32", -2_000_000_000, 2_000_000_000),
      field("finance.transfer_budget", "i32", 0, 2_000_000_000),
      field("finance.wage_budget", "i32", 0, 100_000_000),
      field("finance.total_wage_budget", "i32", 0, 100_000_000),
      ...["capacity", "seating", "used", "expansion"].map((key) => field(`stadium.${key}`, "u32", 0, 250_000)),
      ...["attendance", "min_attendance", "max_attendance"].map((key) => field(key, "u32", 0, 1_000_000)),
    ];
  }
  if (entity === "player") {
    return [
      ...common,
      field("height", "u16", 140, 220),
      { ...field("nation", "pointer", 0x1_0000, 0x7fff_ffff_ffff), mass: false },
      field("date_of_birth", "date", 19400101, numberFromDate(GAME_DATE)),
      { ...field("city_of_birth", "pointer", 0x1_0000, 0x7fff_ffff_ffff), mass: false },
      { ...field("asking_price", "i32", 0, 2_000_000_000), blank: -1 },
      ...reputation,
      field("international.caps", "u16", 0, 1000),
      field("international.goals", "u16", 0, 1000),
      field("international.u21_caps", "u8", 0, 255),
      field("international.u21_goals", "u8", 0, 255),
      field("condition", "u16", 0, 10_000, "percent"),
      field("match_sharpness", "u16", 3_500, 10_000, "percent"),
      field("jadedness", "i16", -500, 1000),
      field("morale", "u8", 1, 20),
      ...ATTRIBUTES.map((key) => field(`attribute.${key}`, "u8", 1, 100, "attribute")),
      // The game no longer plays a sweeper, so the real table leaves it out.
      ...POSITIONS.filter((key) => key !== "sw").map((key) => field(`position.${key}`, "u8", 1, 20)),
      ...personality,
      ...contract,
      ...playerContract,
      // One player at a time, and only to a day after the game's date.
      { ...field("loan.expires", "date", 20000101, 21001231), mass: false },
      // Pounds; -1 is none, which a recall writes.
      { ...field("loan.option_fee", "i32", 0, 2_000_000_000), mass: false, blank: -1 },
    ];
  }
  return [
    ...common,
    ...reputation,
    { ...field("nation", "pointer", 0x1_0000, 0x7fff_ffff_ffff), mass: false },
    field("date_of_birth", "date", 19400101, numberFromDate(GAME_DATE)),
    ...STAFF_ATTRIBUTE_ORDER.map((key) =>
      STAFF_RATINGS.includes(key)
        ? field(`attribute.${key}`, "u8", 1, 20)
        : field(`attribute.${key}`, "u8", 0, 100, "attribute"),
    ),
    ...personality,
    ...contract,
    // The human manager's No Sacking: a flag only he has, one manager at a time.
    { ...field("unsackable", "flag", 0, 1), mass: false },
  ];
}

/** The club facilities the editor changes, in the order of the real field table. */
const CLUB_FACILITIES = ["training", "youth_facilities", "youth_coaching", "youth_recruitment", "corporate"];

/** The finance fields' keys and the profile's names for them. */
const FINANCE = {
  balance: "balance",
  transfer_budget: "transferBudget",
  wage_budget: "wageBudget",
  total_wage_budget: "totalWageBudget",
} as const;

/**
 * Values written through the editor that the generated profiles would not show, by `entity:uid` and field key.
 * Ability and position ratings go straight into the list rows instead, which the profiles are built from.
 */
const written = new Map<string, FieldValues>();

/** The city of birth a fixture player was set to, if he was. */
const writtenCity = (uid: number): number | undefined => written.get(`player:${uid}`)?.city_of_birth;

/**
 * Every change written in this browser session, oldest first, after the earlier ones the real app would list from its
 * history file (see `earlier`): the preview shows each kind of row they make.
 */
const changes: LoggedChange[] = (() => {
  const day = 86_400_000;
  const club = (index: number) => ({ name: CLUBS[index], uid: 500 + index * 7 });
  const [first, second, third, fourth, fifth, sixth, seventh] = players;
  const earlier = (rest: Omit<LoggedChange, "id" | "earlier" | "batch" | "undoneAt">): Omit<LoggedChange, "id"> => ({
    ...rest,
    earlier: true,
    batch: null,
    undoneAt: null,
  });
  // A mass edit of the players' morale, made on its own number so that the mass edits of this session cannot clash.
  const morale = (player: PlayerSummary, inGame: boolean) =>
    earlier({
      at: Date.now() - 4 * day,
      name: player.name,
      entity: "player",
      uid: player.uid,
      field: "morale",
      old: 12,
      new: 20,
      undoable: true,
      inGame,
    });
  const entries: Omit<LoggedChange, "id">[] = [
    earlier({
      at: Date.now() - 6 * day,
      name: first.name,
      entity: "player",
      uid: first.uid,
      field: "attribute.finishing",
      old: 70,
      new: 85,
      undoable: true,
      inGame: true,
    }),
    earlier({
      at: Date.now() - 5 * day,
      name: CLUBS[0],
      entity: "club",
      uid: club(0).uid,
      field: "finance.transfer_budget",
      old: 5_000_000,
      new: 25_000_000,
      undoable: true,
      inGame: false,
    }),
    earlier({
      at: Date.now() - 4.5 * day,
      name: second.name,
      entity: "player",
      uid: second.uid,
      field: "club",
      old: club(1).uid,
      new: club(2).uid,
      moved: { from: club(1).name, to: club(2).name },
      undoable: false,
      inGame: true,
    }),
    earlier({
      at: Date.now() - 4.2 * day,
      name: third.name,
      entity: "player",
      uid: third.uid,
      field: "nation",
      old: 0,
      new: 0,
      objects: { from: "England", to: "Türkiye" },
      undoable: false,
      inGame: true,
    }),
    { ...morale(fourth, true), batch: 9001 },
    { ...morale(fifth, false), batch: 9001 },
    { ...morale(sixth, true), batch: 9001 },
    {
      // This one was taken back, from this app, a day after it was written.
      ...earlier({
        at: Date.now() - 3 * day,
        name: seventh.name,
        entity: "player",
        uid: seventh.uid,
        field: "attribute.passing",
        old: 60,
        new: 90,
        undoable: true,
      }),
      undoneAt: Date.now() - 2 * day,
    },
    // What the search looks through beside a person's name: the names of a rename, of a stadium, the clubs of a staff
    // move, and the players of a captaincy.
    earlier({
      at: Date.now() - 2.8 * day,
      name: players[7].name,
      entity: "player",
      uid: players[7].uid,
      field: "name.last",
      old: 4,
      new: 9,
      personName: { from: "Kaya", to: "Yıldırım" },
      undoable: false,
    }),
    earlier({
      at: Date.now() - 2.6 * day,
      name: CLUBS[3],
      entity: "club",
      uid: club(3).uid,
      field: "stadium.name",
      old: 13,
      new: 14,
      stadium: { from: "Lindenau Park", to: "Lindenau Arena" },
      undoable: false,
    }),
    earlier({
      at: Date.now() - 2.4 * day,
      name: staff[1].name,
      entity: "staff",
      uid: staff[1].uid,
      field: "club",
      old: club(2).uid,
      new: club(0).uid,
      moved: { from: club(2).name, to: club(0).name },
      undoable: false,
      inGame: true,
    }),
    earlier({
      at: Date.now() - 2.2 * day,
      name: CLUBS[1],
      entity: "club",
      uid: club(1).uid,
      field: "vice_captain",
      old: players[3].uid,
      new: players[8].uid,
      captaincy: { team: 0, kind: 0, ageLimit: null, from: players[3].name, to: players[8].name, swapped: false },
      undoable: false,
    }),
  ];
  // `?longlog` puts a long history before those: twenty thousand changes, half of them in a hundred mass edits of a
  // hundred changes each, none in reach of an Undo, to see the paging and the search work through a log that long.
  if (new URLSearchParams(window.location.search).has("longlog")) {
    const fieldsOf = [
      { field: "attribute.finishing", old: 55, new: 80 },
      { field: "attribute.passing", old: 60, new: 75 },
      { field: "morale", old: 10, new: 20 },
      { field: "contract.wage", old: 40_000, new: 90_000 },
    ];
    const long: Omit<LoggedChange, "id">[] = [];
    // Oldest first, as the log is kept.
    for (let i = 19_999; i >= 0; i--) {
      const player = players[i % players.length];
      long.push({
        at: Date.now() - 10 * day - i * 60_000,
        name: player.name,
        entity: "player",
        uid: player.uid,
        ...fieldsOf[i % fieldsOf.length],
        undoneAt: i % 7 === 0 ? Date.now() - 9 * day : null,
        batch: i % 2 === 0 ? 9100 + Math.floor(i / 200) : null,
        earlier: true,
        undoable: false,
        ...(i % 7 === 0 || i % 5 === 0 ? {} : { inGame: i % 3 !== 0 }),
      });
    }
    entries.unshift(...long);
  }
  return entries.map((entry, index): LoggedChange => ({ ...entry, id: index + 1 }));
})();

/**
 * Whether `change` is of a plain field: a value written back as it was, with nothing the game's memory had to hold (a
 * move, a tie, a clause, a name and the like).
 */
const isPlainChange = (change: LoggedChange): boolean =>
  change.batch === null &&
  !change.moved &&
  !change.tie &&
  !change.clause &&
  !change.stadium &&
  !change.personName &&
  !change.objects &&
  !change.captaincy &&
  !change.prize &&
  !change.rule &&
  !change.substitutes &&
  !change.recall &&
  !["injuries", "bans", "retirement", "cohesion", "tactics"].includes(change.field);

/** `change` as `change_log` lists it: an undone change of a plain field can be written again. */
const listed = (change: LoggedChange): ListedChange => ({
  ...change,
  redoable: change.undoneAt !== null && isPlainChange(change) && !redone.has(change.id),
});

/** The undone changes whose value was written again: they are not written again twice. */
const redone = new Set<number>();

/** The marks put in the history, oldest first: one between the earlier changes, so that the row can be seen. */
let nextMarkId = 2;
const marks: { id: number; at: number; name: string }[] = [
  { id: 1, at: Date.now() - 3.5 * 86_400_000, name: "Before the derby" },
];

/** The templates the user made, oldest first: one of a player's three attributes to begin with. */
const templateList: Template[] = [
  {
    name: "Winger",
    entity: "player",
    values: [
      { field: "attribute.crossing", value: 80 },
      { field: "attribute.dribbling", value: 85 },
      { field: "attribute.pace", value: 80 },
    ],
  },
];

/** The most templates there may be, as the real command keeps. */
const TEMPLATE_LIMIT = 50;

/** `save_template`: the values of the changes `ids`, the newest value of a field kept, under `name`, which it replaces. */
function saveTemplate(name: string, ids: readonly number[]): Template[] {
  const trimmed = name.trim().slice(0, 50);
  if (trimmed === "") {
    throw failure("template.name", "A template needs a name.");
  }
  // A change of a mass edit holds a value as one made on its own does.
  const picked = changes.filter(
    (c) => ids.includes(c.id) && isPlainChange({ ...c, batch: null }) && c.entity !== "competition",
  );
  if (picked.length === 0) {
    throw failure("template.empty", "None of the changes is a value of a field.");
  }
  const entity = picked[0].entity;
  if (picked.some((c) => c.entity !== entity) || !["player", "staff", "club"].includes(entity)) {
    throw failure("template.mixed", "The changes are not all values of fields of one kind of thing.");
  }
  const at = templateList.findIndex((t) => t.name === trimmed);
  if (at < 0 && templateList.length >= TEMPLATE_LIMIT) {
    throw failure("template.full", `There are ${TEMPLATE_LIMIT} templates already.`, { limit: TEMPLATE_LIMIT });
  }
  const values = new Map<string, number>();
  for (const change of picked) {
    values.set(change.field, change.new);
  }
  const template: Template = { name: trimmed, entity, values: [...values].map(([field, value]) => ({ field, value })) };
  if (at < 0) {
    templateList.push(template);
  } else {
    templateList[at] = template;
  }
  return [...templateList];
}

function findTemplate(name: string): Template {
  const template = templateList.find((t) => t.name === name);
  if (!template) {
    throw failure("app.notFound", `No template ${name}`, { name });
  }
  return template;
}

/** `plan_template`: what each value of the template is now for `uid`, and what it would get; nothing is written. */
function planTemplate(name: string, uid: number): TemplatePlan {
  const template = findTemplate(name);
  const now = currentValues(template.entity, uid);
  const table = fieldTable(template.entity);
  return {
    name,
    rows: template.values.map(({ field, value }) => {
      const old: number | undefined = now[field];
      const known = table.find((f) => f.key === field);
      if (!known) {
        return { field, old: null, new: value, error: failure("edit.unknownField", `No field ${field}`, { field }) };
      }
      if (old === undefined) {
        return { field, old: null, new: value, error: failure("edit.noRecord", `No record for ${field}`, { field }) };
      }
      return { field, old, new: value };
    }),
  };
}

/** `apply_template`: the values the plan would write, each as a change of its own. */
function applyTemplate(name: string, uid: number): ApplyReport {
  const template = findTemplate(name);
  const edits = planTemplate(name, uid)
    .rows.filter((row) => !row.error && row.old !== row.new)
    .map((row) => ({ field: row.field, value: row.new }));
  return applyEdits(template.entity, uid, edits);
}

/** The marks as `change_marks` lists them, newest first, with how many changes since each can still be undone. */
const listedMarks = (): MarkInfo[] =>
  [...marks].reverse().map((mark) => ({
    ...mark,
    changes: changes.filter((c) => c.at > mark.at && c.undoneAt === null && c.undoable).length,
  }));

/** Undoes the changes `ids` that are not undone, newest first, as `undo_changes` does. */
function undoChangeIds(ids: readonly number[]): BatchUndo {
  const report: BatchUndo = { undone: 0, failed: [] };
  const wanted = new Set(ids);
  for (const entry of [...changes].reverse()) {
    if (!wanted.has(entry.id) || entry.undoneAt !== null) {
      continue;
    }
    try {
      undoChange(entry.id);
      report.undone++;
    } catch (e) {
      report.failed.push({ id: entry.id, error: e as Failure });
    }
  }
  return report;
}

/** Writes the value of the undone change `id` again, as a new change on top of the log. */
function redoChange(id: number): ListedChange {
  const entry = changes.find((c) => c.id === id);
  if (!entry) {
    throw failure("app.noChange", `No change ${id}`, { id });
  }
  if (entry.undoneAt === null || !isPlainChange(entry) || redone.has(id)) {
    throw failure("app.notRedoable", "This change cannot be written again.");
  }
  writeValue(entry.entity, entry.uid, entry.field, entry.new);
  const { note: _note, inGame: _inGame, ...rest } = entry;
  const logged: LoggedChange = {
    ...rest,
    id: changes.length + 1,
    at: Date.now(),
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
  };
  changes.push(logged);
  redone.add(id);
  return listed(logged);
}

/** A generated profile with the values written through the editor on top. */
function withWritten<D extends PlayerDetails | StaffDetails>(entity: Entity, d: D): D {
  for (const [key, value] of Object.entries(written.get(`${entity}:${d.uid}`) ?? {})) {
    const [group, name = ""] = key.split(".");
    switch (group) {
      case "attribute":
        d.attributes[name] = STAFF_RATINGS.includes(name)
          ? { raw: value, value }
          : { raw: value, value: Math.max(1, Math.min(20, Math.floor((value + 2) / 5))) };
        break;
      case "personality":
        d.personality[name] = value;
        break;
      case "reputation":
        d.reputation[name as "home" | "current" | "world"] = value;
        break;
      case "height":
        (d as PlayerDetails).heightCm = value;
        break;
      case "asking_price":
        (d as PlayerDetails).askingPrice = value === -1 ? null : value;
        break;
      case "condition":
        (d as PlayerDetails).condition = value;
        break;
      case "match_sharpness":
        (d as PlayerDetails).matchSharpness = value;
        break;
      case "jadedness":
        (d as PlayerDetails).jadedness = value;
        break;
      case "morale":
        (d as PlayerDetails).morale = value;
        break;
      case "unsackable":
        if ((d as StaffDetails).unsackable !== null) {
          (d as StaffDetails).unsackable = value === 1;
        }
        break;
      case "trait": {
        const traits = new Set((d as PlayerDetails).traits);
        if (value === 1) traits.add(Number(name));
        else traits.delete(Number(name));
        (d as PlayerDetails).traits = [...traits].sort((a, b) => a - b);
        break;
      }
      case "international":
        (d as PlayerDetails).international[INTERNATIONAL[name as keyof typeof INTERNATIONAL]] = value;
        break;
      case "loan": {
        const loan = (d as PlayerDetails).loan;
        if (name === "option_fee" && loan?.terms) {
          loan.terms.optionFee = value < 0 ? null : value;
        }
        if (name === "expires" && loan) {
          loan.until = dateFromNumber(value);
          loan.ends = loanEnd(loan.until);
          // As the real app tells: the end this session's recall wrote, not undone.
          loan.recalled = changes.some(
            (c) => c.uid === d.uid && c.field === "loan.expires" && c.undoneAt === null && c.new === value,
          );
        }
        break;
      }
      case "contract":
        if (d.contract && name === "wage") {
          d.contract.wage = value;
        } else if (d.contract && name === "expires") {
          d.contract.expires = dateFromNumber(value);
        } else if (entity === "player" && (d as PlayerDetails).contract) {
          // What only a player's contract has.
          const contract = (d as PlayerDetails).contract!;
          if (name === "squad_number") {
            contract.squadNumber = value === 255 ? null : value;
          } else if (name === "squad_status") {
            contract.squadStatus = value;
          } else if (name === "transfer_listed") {
            contract.transferListed = value === 1;
          } else if (name === "loan_listed") {
            contract.loanListed = value === 1;
          } else if (name === "loyalty_bonus") {
            contract.loyaltyBonus = value;
          } else if (name === "happiness") {
            contract.happiness = value;
          } else if (name === "playing_time_happiness") {
            contract.playingTimeHappiness = value;
          } else if (name === "unhappiness") {
            // Only ever set to none; an undo puts the count back, which the made-up list cannot follow.
            contract.concerns = value === 0 ? [] : contract.concerns;
          }
        }
        break;
    }
  }
  return d;
}

/** A generated club profile with the values written through the editor on top. */
/** A club's attendance fields and where its profile shows them. */
const ATTENDANCE = { attendance: "average", min_attendance: "minimum", max_attendance: "maximum" } as const;

function withWrittenClub(d: ClubDetails): ClubDetails {
  for (const [key, value] of Object.entries(written.get(`club:${d.uid}`) ?? {})) {
    const [group, name = ""] = key.split(".");
    if (group === "facilities") {
      d.facilities[name] = value;
    } else if (group === "finance" && d.finances) {
      d.finances[FINANCE[name as keyof typeof FINANCE]] = value;
    } else if (group === "stadium" && d.stadium) {
      d.stadium[name as "capacity" | "seating" | "used" | "expansion"] = value;
    } else if (d.attendance && key in ATTENDANCE) {
      d.attendance[ATTENDANCE[key as keyof typeof ATTENDANCE]] = value;
    }
  }
  return d;
}

/** A failure the way the real commands report one (see `Failure`): its code, the values it names, and the English. */
function failure(code: string, message: string, params: Record<string, string | number> = {}): Failure {
  return { code, message, params: Object.fromEntries(Object.entries(params).map(([key, value]) => [key, String(value)])) };
}

/** The real commands' failure for a player, member of staff or club the lists do not have. */
const notFound = (entity: Entity, uid: number) => failure("app.notFound", `No ${entity} with id ${uid}`, { entity, uid });

/** The profile of the person or club, or an error like the real commands give. */
function profileOf(entity: Entity, uid: number): PlayerDetails | StaffDetails | ClubDetails {
  const found =
    entity === "player"
      ? players.find((p) => p.uid === uid)
      : entity === "staff"
        ? staff.find((s) => s.uid === uid)
        : clubs.find((c) => c.uid === uid);
  if (!found) {
    throw notFound(entity, uid);
  }
  return entity === "player"
    ? details(found as PlayerSummary)
    : entity === "staff"
      ? staffDetails(found as StaffSummary)
      : clubDetails(found as ClubSummary);
}

/**
 * The stored value of every field that can be edited now, as `read_values` returns it: like the real command it
 * leaves out contract fields without a contract, a contract end that is not set, and a club's missing finances.
 */
function currentValues(entity: EditEntity, uid: number): FieldValues {
  if (entity === "nationalTeam") {
    const team = nationals.find((n) => n.uid === uid);
    if (!team || team.reputation === null) {
      return {};
    }
    const youth = Object.fromEntries(NATIONAL_YOUTH.map(({ kind }) => [`team.${kind}.reputation`, youthReputation(team, kind)]));
    const rating = youthRating(team);
    const settings = Object.fromEntries(NATION_SETTINGS.map(([field]) => [field, nationSetting(team, field)]));
    return {
      reputation: team.reputation,
      ...youth,
      youth_rating: rating,
      ...settings,
    };
  }
  if (entity === "competition") {
    // A competition has no fields: its squad rules are changed in the Competitions tab.
    return {};
  }
  const d = profileOf(entity, uid);
  const person = d as PlayerDetails & StaffDetails;
  const club = d as ClubDetails;
  const value = (key: string): number | null | undefined => {
    const [group, name = ""] = key.split(".");
    switch (group) {
      case "current_ability":
        return person.currentAbility;
      case "potential_ability":
        return person.potentialAbility;
      case "height":
        return person.heightCm;
      case "date_of_birth":
        return person.dateOfBirth && numberFromDate(person.dateOfBirth);
      case "nation":
        return person.nation === null ? undefined : nationAddress(person.nation);
      case "city_of_birth":
        return cityOf({ uid, nation: person.nation })?.address;
      case "asking_price":
        return (person as PlayerDetails).askingPrice ?? -1;
      case "condition":
        return person.condition;
      case "match_sharpness":
        return person.matchSharpness;
      case "jadedness":
        return (person as PlayerDetails).jadedness;
      case "morale":
        return person.morale;
      case "attendance":
      case "min_attendance":
      case "max_attendance":
        return club.attendance?.[ATTENDANCE[group as keyof typeof ATTENDANCE]];
      case "unsackable":
        // Like the real command: no record, and no value, for anyone but the human manager.
        return (person as StaffDetails).unsackable === null ? undefined : Number((person as StaffDetails).unsackable);
      case "trait":
        return Number((person as PlayerDetails).traits.includes(Number(name)));
      case "reputation":
        return entity === "club" ? club.reputation : person.reputation[name as "home" | "current" | "world"];
      case "international":
        return person.international[INTERNATIONAL[name as keyof typeof INTERNATIONAL]];
      case "attribute":
        return person.attributes[name].raw;
      case "position":
        return person.positionRatings[name];
      case "personality":
        return person.personality[name];
      case "contract": {
        const contract = (person as PlayerDetails).contract;
        switch (name) {
          case "wage":
            return person.contract?.wage;
          case "expires":
            return person.contract?.expires && numberFromDate(person.contract.expires);
          // Only a player's contract has these; the real table offers them for players only.
          case "squad_number":
            return contract && (contract.squadNumber ?? 255);
          case "squad_status":
            return contract?.squadStatus;
          case "transfer_listed":
            return contract && Number(contract.transferListed);
          case "loan_listed":
            return contract && Number(contract.loanListed);
          case "loyalty_bonus":
            return contract?.loyaltyBonus;
          case "happiness":
            return contract?.happiness;
          case "playing_time_happiness":
            return contract?.playingTimeHappiness;
          case "unhappiness":
            return contract && contract.concerns.length > 0 ? contract.concerns.length : undefined;
        }
        return undefined;
      }
      case "loan": {
        const loan = (person as PlayerDetails).loan;
        if (name === "option_fee") {
          return loan?.terms ? (loan.terms.optionFee ?? -1) : undefined;
        }
        return name === "expires" ? loan?.until && numberFromDate(loan.until!) : undefined;
      }
      case "facilities":
        return club.facilities[name];
      case "finance":
        return club.finances?.[FINANCE[name as keyof typeof FINANCE]];
      case "stadium":
        return club.stadium?.[name as "capacity" | "seating" | "used" | "expansion"];
    }
    throw new Error(`No fixture value for ${key}`);
  };
  return Object.fromEntries(
    fieldTable(entity).flatMap((f) => {
      const v = value(f.key);
      return v === null || v === undefined ? [] : [[f.key, v]];
    }),
  );
}

/** Stores `value` as the game would: what the list rows show in them, the rest on top of the profiles. */
function writeValue(entity: EditEntity, uid: number, key: string, value: number): void {
  if (entity === "nationalTeam") {
    const team = nationals.find((n) => n.uid === uid);
    if (team && key === "reputation") {
      team.reputation = value;
    } else if (team && /^team\.\d+\.reputation$/.test(key)) {
      youthReputations.set(`${team.uid}.${key.split(".")[1]}`, value);
    } else if (team && key === "youth_rating") {
      youthRatings.set(team.uid, value);
    } else if (team && NATION_SETTINGS.some(([field]) => field === key)) {
      const field = key as NationSettingField;
      const uid = NATION_SETTINGS_SHARED.has(field) ? team.nationUid : team.uid;
      nationSettingsWritten.set(`${uid}:${field}`, value);
    }
    return;
  }
  const [group, name = ""] = key.split(".");
  if (entity === "club") {
    const club = clubs.find((c) => c.uid === uid);
    if (club && key === "reputation") {
      club.reputation = value;
      return;
    }
  } else {
    const row = entity === "player" ? players.find((p) => p.uid === uid) : staff.find((s) => s.uid === uid);
    if (row && group === "current_ability") {
      row.currentAbility = value;
      return;
    }
    if (row && group === "potential_ability") {
      row.potentialAbility = value;
      return;
    }
    if (entity === "player" && group === "position") {
      ratings[uid][name] = value;
      (row as PlayerSummary).positions = playablePositions(ratings[uid]);
      return;
    }
    const nation = key === "nation" ? nationAt(value) : undefined;
    if (row && nation !== undefined) {
      // The list row has the nation, and the profile is built from the row.
      Object.assign(row, { nation, nationUid: 1000 + NATIONS.indexOf(nation) });
      return;
    }
    if (row && key === "date_of_birth") {
      // The list row has the birth date and the age, and the profile is built from the row.
      row.dateOfBirth = dateFromNumber(value);
      row.age = row.dateOfBirth && ageOn(row.dateOfBirth, GAME_DATE);
      return;
    }
    if (entity === "player" && key === "contract.expires") {
      // The list row has the contract end, and the profile builds its contract from the row.
      (row as PlayerSummary).contractExpires = dateFromNumber(value);
      return;
    }
  }
  const slot = `${entity}:${uid}`;
  written.set(slot, { ...written.get(slot), [key]: value });
}

/** `apply_edits`: every edit is checked and written on its own, like the real command, with the same messages. */
function applyEdits(entity: EditEntity, uid: number, edits: FieldEdit[]): ApplyReport {
  if (entity === "competition") {
    throw failure("app.notFound", `No competition with id ${uid}`, { entity, uid });
  }
  const name =
    entity === "nationalTeam"
      ? (nationals.find((n) => n.uid === uid) ?? (() => { throw failure("app.notFound", `No national team ${uid}`, { entity, uid }); })()).name
      : profileOf(entity, uid).name;
  const report: ApplyReport = { applied: [], failed: [] };
  for (const edit of edits) {
    const field = fieldTable(entity).find((f) => f.key === edit.field);
    if (!field) {
      const message = `${entity} has no editable field ${edit.field}`;
      report.failed.push({ ...edit, error: failure("edit.unknownField", message, { entity, field: edit.field }) });
      continue;
    }
    // Like the real command, a field also takes its blank (a squad number of 255 is none).
    const takes = edit.value === field.blank || (edit.value >= field.min && edit.value <= field.max);
    if (!Number.isInteger(edit.value) || !takes) {
      const message = `${edit.value} is not a valid ${field.key}; it takes ${field.min} to ${field.max}`;
      const params = { field: field.key, value: edit.value, min: field.min, max: field.max };
      report.failed.push({ ...edit, error: failure("edit.outOfRange", message, params) });
      continue;
    }
    if (field.kind === "date" && dateFromNumber(edit.value) === null) {
      const message = `${edit.value} is not a date for ${field.key}`;
      report.failed.push({ ...edit, error: failure("edit.notADate", message, { field: field.key, value: edit.value }) });
      continue;
    }
    // Like the real command, a loan ends on a day the game is yet to finish: today or later.
    const today = numberFromDate(GAME_DATE);
    if (field.key === "loan.expires" && edit.value < today) {
      const message = `${edit.value} is not a valid ${field.key}; it takes ${today} to ${field.max}`;
      const params = { field: field.key, value: edit.value, min: today, max: field.max };
      report.failed.push({ ...edit, error: failure("edit.outOfRange", message, params) });
      continue;
    }
    const old: number | undefined = currentValues(entity, uid)[field.key];
    if (old === undefined) {
      // No contract, no contract end, or a club without full finances.
      const message = `${field.key} cannot be changed here: its record is missing or does not check out`;
      report.failed.push({ ...edit, error: failure("edit.noRecord", message, { field: field.key }) });
      continue;
    }
    if (old === edit.value) {
      continue;
    }
    writeValue(entity, uid, field.key, edit.value);
    const logged: LoggedChange = {
      id: changes.length + 1,
      at: Date.now(),
      name,
      entity,
      uid,
      field: field.key,
      old,
      new: edit.value,
      undoneAt: null,
      earlier: false,
      undoable: true,
      batch: null,
    };
    changes.push(logged);
    report.applied.push(listed(logged));
  }
  return report;
}

/**
 * `recall_loan`: the loan now ends on the game's date, its last day, written and logged like an edit of
 * `loan.expires`; null when it ends then already.
 */
function recallLoan(uid: number): LoggedChange | null {
  const option = currentValues("player", uid)["loan.option_fee"];
  const report = applyEdits("player", uid, [{ field: "loan.expires", value: numberFromDate(GAME_DATE) }]);
  if (report.failed.length > 0) {
    throw report.failed[0].error;
  }
  const logged = report.applied[0] ?? null;
  // As the real command: the loan's option to buy goes too, noted on the recall, whose undo writes it back.
  if (logged && option !== undefined && option >= 0) {
    writeValue("player", uid, "loan.option_fee", -1);
    const entry = changes.find((c) => c.id === logged.id)!;
    entry.recall = { optionFee: option };
    return { ...entry };
  }
  return logged;
}

/**
 * `extend_contract`: the contract runs `years` longer, the day it ends moved on by as many years, written and logged
 * like an edit of `contract.expires`, with the real command's checks and messages.
 */
function extendContract(entity: Entity, uid: number, years: number): LoggedChange {
  const key = "contract.expires";
  if (!Number.isInteger(years) || years < 1 || years > MOST_YEARS) {
    const message = `${years} is not a valid ${key}; it takes 1 to ${MOST_YEARS}`;
    throw failure("edit.outOfRange", message, { field: key, value: years, min: 1, max: MOST_YEARS });
  }
  const old = currentValues(entity, uid)[key];
  if (old === undefined) {
    throw failure("edit.noRecord", `${key} cannot be changed here: its record is missing or does not check out`, {
      field: key,
    });
  }
  const ends = dateFromNumber(old);
  if (ends === null) {
    throw failure("edit.unset", `${key} is not set in the game, so it is left alone`, { field: key });
  }
  const report = applyEdits(entity, uid, [{ field: key, value: numberFromDate(plusYears(ends, years)) }]);
  if (report.failed.length > 0) {
    throw report.failed[0].error;
  }
  return report.applied[0];
}

/** `undo_change`: writes the old value back unless the value has changed since. */
// Staff: moves and jobs ---------------------------------------------------------------------------------------------

/** The jobs the real `change_staff_job` gives, by contract code: the last two a director of football's and a manager's. */
const STAFF_JOBS = [2, 20, 22, 26, 34, 60, 62, 64, 12, 38, 40, 46, 48, 50, 14, 44, 58, 86, 88, 10, 16];

/** The job code of a director of football, whom a club has one of at most. */
const DIRECTOR_OF_FOOTBALL = 10;

/** The job code of a manager, whom a club's senior team has one of at most. */
const MANAGER = 16;

const staffTeamIndex = new Map<number, number>();

/** The staff row and contract team before a change, by change id. */
const staffUndo = new Map<number, Pick<StaffSummary, "club" | "clubUid" | "job"> & { team: number }>();

function rememberStaff(member: StaffSummary) {
  staffUndo.set(changes.length + 1, {
    club: member.club, clubUid: member.clubUid, job: member.job, team: staffTeamIndex.get(member.uid) ?? 0,
  });
}

/** The member of staff `uid`, checked as the real commands check him before a move, a new job or a signing. */
function movableStaff(uid: number, signing = false): StaffSummary {
  const member = staff.find((s) => s.uid === uid);
  if (!member) {
    throw notFound("staff", uid);
  }
  if (member.isHuman) {
    throw failure("staff.you", "this is you, the human manager");
  }
  if (member.clubUid === null && !signing) {
    throw failure("staff.unemployed", "the member of staff has no club");
  }
  return member;
}

/** A plan from one club to another: every one but a signing. */
type ClubToClub = MovePreview & { from: ClubName };

/** A job the real commands give: refused otherwise, with their message. */
function givenJob(code: number | null): number {
  if (code === null || !STAFF_JOBS.includes(code)) {
    throw failure("staff.job", `job ${code} is not one the editor gives or takes away`, { job: code ?? 0 });
  }
  return code;
}

/**
 * Refuses a director of football or a manager for a club that has one, other than `member`, as the real commands do:
 * never the human manager's place.
 */
function checkDirector(clubUid: number, job: number, member: StaffSummary, team = 0) {
  const director = staff.find((s) => s.clubUid === clubUid && s.job === DIRECTOR_OF_FOOTBALL && s.uid !== member.uid);
  if (job === DIRECTOR_OF_FOOTBALL && director) {
    const message = `the club has a director of football already (the member of staff with id ${director.uid})`;
    throw failure("staff.directorTaken", message, { uid: director.uid, name: director.name });
  }
  const manager = staff.find(
    (s) => s.clubUid === clubUid && s.job === MANAGER && s.uid !== member.uid && (staffTeamIndex.get(s.uid) ?? 0) === team,
  );
  if (job === MANAGER && manager?.isHuman) {
    throw failure("staff.yourClub", "you manage this club; give this member of staff another job there");
  }
  if (job === MANAGER && manager) {
    const message = `the team has a manager already (the member of staff with id ${manager.uid})`;
    throw failure("staff.managerTaken", message, { uid: manager.uid, name: manager.name });
  }
}

/**
 * `plan_staff_move`: the checks of the real command that the fixtures can have, with its messages. One with no club is
 * signed as `job`, on a contract made on `terms`.
 */
function planStaffMove(uid: number, clubUid: number, job?: number, terms: MoveTerms = {}): MovePreview {
  const member = movableStaff(uid, true);
  const to = clubs.find((c) => c.uid === clubUid);
  if (!to) {
    throw notFound("club", clubUid);
  }
  if (member.clubUid === null) {
    if (job === undefined) {
      throw failure("staff.noJob", "choose the job the member of staff takes at the club");
    }
    if (to.women !== isWoman(member.uid)) {
      throw failure("move.menAndWomen", "one club is a men's club and the other a women's club");
    }
    checkDirector(clubUid, givenJob(job), member);
    const staffContract = { wage: terms.wage ?? 2_500, expires: terms.expires ?? 20290630 };
    return { to: { uid: to.uid, name: to.name }, staffContract };
  }
  if (member.clubUid === clubUid) {
    throw failure("move.sameClub", "the player is at this club already");
  }
  const from = clubs.find((c) => c.uid === member.clubUid)!;
  if (to.women !== from.women) {
    throw failure("move.menAndWomen", "one club is a men's club and the other a women's club");
  }
  if (job !== undefined) {
    givenJob(member.job);
    givenJob(job);
  }
  checkDirector(clubUid, job ?? member.job ?? 0, member);
  return { from: { uid: from.uid, name: from.name }, to: { uid: to.uid, name: to.name } };
}

/** Logs a member of staff's move or new job, as the real commands do, keeping his row as it was for undoing it. */
function logStaff(member: StaffSummary, field: string, old: number, value: number, moved?: LoggedChange["moved"]) {
  const id = changes.length + 1;
  const logged: LoggedChange = {
    id,
    at: Date.now(),
    name: member.name,
    entity: "staff",
    uid: member.uid,
    field,
    old,
    new: value,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    ...(moved && { moved }),
  };
  changes.push(logged);
  return { ...logged };
}

function moveStaff(uid: number, clubUid: number, job?: number, terms: MoveTerms = {}): LoggedChange {
  const preview = planStaffMove(uid, clubUid, job, terms);
  const member = staff.find((s) => s.uid === uid)!;
  rememberStaff(member);
  staffTeamIndex.delete(uid);
  member.club = preview.to.name;
  member.clubUid = preview.to.uid;
  member.job = job ?? member.job;
  const moved = { ...(preview.from && { from: preview.from.name }), to: preview.to.name };
  return logStaff(member, "club", preview.from?.uid ?? 0, preview.to.uid, moved);
}

function changeStaffJob(uid: number, job: number, team?: number): LoggedChange {
  const member = movableStaff(uid);
  givenJob(member.job);
  givenJob(job);
  const currentTeam = staffTeamIndex.get(uid) ?? 0;
  if (team !== undefined) {
    if (member.job === DIRECTOR_OF_FOOTBALL) {
      throw failure("staff.role", "the game holds this member of staff in a role the editor does not change");
    }
    if (!fixtureTeams(member.clubUid!)[team]) {
      throw failure("staff.team", "choose one of this club's own teams");
    }
    if (team !== 0 && !youthStaffJob(job)) {
      throw failure("staff.teamJob", "this job is only available at the senior team");
    }
  }
  const target = team ?? (job === MANAGER && member.job !== job ? 0 : currentTeam);
  checkDirector(member.clubUid!, job, member, target);
  rememberStaff(member);
  staffTeamIndex.set(uid, target);
  const old = member.job!;
  member.job = job;
  return logStaff(member, "contract.job", old, job);
}

// Staff: releases ---------------------------------------------------------------------------------------------------

/**
 * `plan_staff_release`: the checks of the real command that the fixtures can have, with its messages (the board's job
 * is not one the editor gives); names the club.
 */
function planStaffRelease(uid: number): ClubName {
  const member = movableStaff(uid);
  if (!STAFF_JOBS.includes(member.job ?? 0)) {
    const job = member.job ?? 0;
    throw failure("staff.job", `the editor does not yet move staff whose job is ${job}, or give that job`, { job });
  }
  const from = clubs.find((c) => c.uid === member.clubUid)!;
  return { uid: from.uid, name: from.name };
}

/**
 * `release_staff`: the fixture member of staff leaves the club with no contract, logged as a change of his `club` to 0,
 * in the batch `batch` when the whole staff is released.
 */
function releaseStaff(uid: number, batch: number | null = null): LoggedChange {
  const from = planStaffRelease(uid);
  const member = staff.find((s) => s.uid === uid)!;
  rememberStaff(member);
  staffTeamIndex.delete(uid);
  Object.assign(member, { club: null, clubUid: null, job: null });
  const logged = logStaff(member, "club", from.uid, 0, { from: from.name });
  changes[changes.length - 1].batch = batch;
  return { ...logged, batch };
}

/** `club_staff`: the fixture club's staff, you first and then the best, each with why Release all staff leaves them. */
function clubStaffRows(clubUid: number): ClubStaffRow[] {
  if (!clubs.some((c) => c.uid === clubUid)) {
    throw notFound("club", clubUid);
  }
  return staff
    .filter((s) => s.clubUid === clubUid)
    .sort((a, b) => Number(b.isHuman) - Number(a.isHuman) || b.currentAbility - a.currentAbility)
    .map((member) => {
      try {
        planStaffRelease(member.uid);
        return { ...member, stays: null };
      } catch (e) {
        // `planStaffRelease` fails the way the real command does, with a failure.
        return { ...member, stays: e as Failure };
      }
    });
}

/** `release_club_staff`: every fixture member of staff of the club that can be released, released as one batch. */
function releaseClubStaff(clubUid: number): MassReport {
  const batch = nextMassId++;
  const report: MassReport = { batch, applied: 0, failed: [] };
  for (const row of clubStaffRows(clubUid).filter((row) => row.stays === null)) {
    releaseStaff(row.uid, batch);
    report.applied++;
  }
  return report;
}

/**
 * `plan_club_staff_move`: the fixture club's staff as moving all of them to the club `toUid` would leave them, the
 * manager first, each with why they stay: as for a release, a place at `toUid` taken, or taken by one of them before.
 */
function planClubStaffMove(clubUid: number, toUid: number): ClubStaffRow[] {
  const from = clubs.find((c) => c.uid === clubUid);
  const to = clubs.find((c) => c.uid === toUid);
  if (!from || !to) {
    throw notFound("club", from ? toUid : clubUid);
  }
  if (clubUid === toUid) {
    throw failure("move.sameClub", "the player is at this club already");
  }
  if (from.women !== to.women) {
    throw failure("move.menAndWomen", "one club is a men's club and the other a women's club");
  }
  const members = staff
    .filter((s) => s.clubUid === clubUid)
    .sort((a, b) => Number(b.job === MANAGER) - Number(a.job === MANAGER));
  // Who takes the new club's place for a manager or a director of football, by job.
  const taken = new Map<number, StaffSummary>();
  return members.map((member) => {
    try {
      planStaffRelease(member.uid);
      planStaffMove(member.uid, toUid);
      const job = member.job ?? 0;
      const first = taken.get(job);
      if (first) {
        const [code, what] =
          job === MANAGER ? ["staff.managerTaken", "a manager"] : ["staff.directorTaken", "a director of football"];
        const message = `the club has ${what} already (the member of staff with id ${first.uid})`;
        throw failure(code, message, { uid: first.uid, name: first.name });
      }
      if (job === MANAGER || job === DIRECTOR_OF_FOOTBALL) {
        taken.set(job, member);
      }
      return { ...member, stays: null };
    } catch (e) {
      // The checks fail the way the real commands do, with a failure.
      return { ...member, stays: e as Failure };
    }
  });
}

/** `move_club_staff`: every fixture member of staff of the club that the plan moves, moved as one batch. */
function moveClubStaff(clubUid: number, toUid: number): MassReport {
  const batch = nextMassId++;
  const report: MassReport = { batch, applied: 0, failed: [] };
  for (const row of planClubStaffMove(clubUid, toUid).filter((row) => row.stays === null)) {
    moveStaff(row.uid, toUid);
    changes[changes.length - 1].batch = batch;
    report.applied++;
  }
  return report;
}

function undoChange(id: number): LoggedChange {
  const entry = changes.find((c) => c.id === id);
  if (!entry) {
    throw failure("app.noChange", `No change ${id}`, { id });
  }
  if (entry.undoneAt !== null) {
    throw failure("app.alreadyUndone", "This change has already been undone.");
  }
  if (!entry.undoable) {
    throw failure(
      "app.historyOnly",
      "This change was made before the app last connected, and undoing it needed the game's memory as it was then: change it back by hand.",
    );
  }
  if (entry.earlier) {
    // An earlier change is written back as a new edit would be, but the mock has no memory of the game as it was: it
    // puts the old value back without looking at what the game holds.
    writeValue(entry.entity, entry.uid, entry.field, entry.old);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.field === "substitutes") {
    const current = mockSubsRules.get(entry.uid);
    if (current !== entry.new) {
      throw failure("app.dataChanged", "This data has changed in the game; reload and try again.");
    }
    mockSubsRules.set(entry.uid, entry.old);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  const prizeStage = prizeUndo.get(entry.id);
  if (prizeStage) {
    // The real Undo writes the stage's settings back as they were, for every club in the league.
    const place = Number(entry.field.split(".")[2]);
    if (Number.isInteger(place)) {
      prizeStage.byPosition[place - 1] = entry.old;
    } else {
      prizeStage[entry.field.slice("prize.".length) as "win" | "draw" | "loss"] = entry.old;
    }
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  const ruleBack = ruleUndo.get(entry.id);
  if (ruleBack) {
    // The real Undo writes the count back to the season's list and to the nation's rules.
    ruleBack();
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  const staffRow = entry.entity === "staff" ? staffUndo.get(entry.id) : undefined;
  if (staffRow) {
    const { team, ...row } = staffRow;
    Object.assign(staff.find((s) => s.uid === entry.uid)!, row);
    staffTeamIndex.set(entry.uid, team);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.moved) {
    undoMove(entry);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.field === "injuries") {
    unhealed(entry.uid);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.field === "bans") {
    liftedPlayers.delete(entry.uid);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.field === "cohesion") {
    cohesionSet.set(entry.uid, entry.old);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.field === "tactics") {
    tacticsSet.set(entry.uid, entry.old);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.field === "retirement") {
    (entry.entity === "staff" ? keptStaff : keptPlayers).delete(entry.uid);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.clause) {
    clausesSet.set(entry.uid, clauseUndo.get(entry.id)!);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.stadium) {
    stadiumNames.set(entry.uid, entry.stadium.from);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.personName) {
    undoName(entry);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.tie) {
    tiesSet.set(entry.uid, tieUndo.get(entry.id)!);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  if (entry.captaincy) {
    undoCaptain(entry);
    entry.undoneAt = Date.now();
    return { ...entry };
  }
  const found = currentValues(entry.entity, entry.uid)[entry.field];
  if (found !== entry.new) {
    const message = `${entry.field} is now ${found}, not ${entry.new}; the game has changed it since`;
    throw failure("edit.conflict", message, { field: entry.field, expected: entry.new, found: found ?? 0 });
  }
  writeValue(entry.entity, entry.uid, entry.field, entry.old);
  // A recall that took the loan's option to buy away writes it back too, as the real undo does.
  if (entry.recall) {
    writeValue(entry.entity, entry.uid, "loan.option_fee", entry.recall.optionFee);
  }
  entry.undoneAt = Date.now();
  return { ...entry };
}

// Moves to other clubs ----------------------------------------------------------------------------------------------

/** The players moved to another club, with how many of their moves are not undone. */
const movedPlayers = new Map<number, number>();

/** What a list row says about the player's club and contract end. */
type ClubRow = Pick<PlayerSummary, "club" | "clubUid" | "contractExpires">;

/**
 * What each move (by the id of its logged change) found in the list row and on top of the profile, for its undo; a
 * swap also keeps the row of the player who went the other way, and a move that made room the row of the player it
 * released.
 */
const moveUndo = new Map<
  number,
  {
    row: ClubRow;
    written?: FieldValues;
    other?: { uid: number; row: ClubRow };
    released?: { uid: number; row: ClubRow };
    paid?: [number, string, number][];
  }
>();

/** The most a transfer fee can be, as in the real commands. */
const MAX_FEE = 2_000_000_000;

/**
 * What paying `fee` does to the money of the clubs `to` (which pays it out of its balance and transfer budget) and
 * `from` (whose balance takes it), as the real command works it out; a club without finances is left alone.
 */
function feePlan(from: number, to: number, fee: number): FeePlan {
  if (!Number.isInteger(fee) || fee < 0 || fee > MAX_FEE) {
    throw failure("edit.outOfRange", `${fee} is not a valid fee; it takes 0 to ${MAX_FEE}`, {
      field: "fee",
      value: fee,
      min: 0,
      max: MAX_FEE,
    });
  }
  const money = (club: number, buying: boolean): ClubMoney | null => {
    const now = currentValues("club", club);
    const balance = now["finance.balance"];
    if (balance === undefined) {
      return null;
    }
    const budget = now["finance.transfer_budget"];
    return {
      club,
      balance: { before: balance, after: buying ? balance - fee : balance + fee },
      transferBudget:
        buying && budget !== undefined && budget >= 0 ? { before: budget, after: Math.max(0, budget - fee) } : null,
    };
  };
  return { fee, buyer: money(to, true), seller: money(from, false) };
}

/** The men's fixture club whose squad list is full, so that the move dialog's offer to make room can be seen. */
const FULL_CLUB = 500 + (CLUBS.length - 1) * 7;

/**
 * `room_makers`: the senior players of the fixture club that are not out on loan, in the real command's order: those
 * neither injured nor a captain first, the weakest first among each.
 */
function roomMakers(clubUid: number): RoomMaker[] {
  const teams = ownSquads(clubUid);
  const captains = new Set(teams.flatMap((team) => [team.captain, team.viceCaptain]));
  const makers = teams[0].players
    .filter((member) => member.loan === null)
    .map((member): RoomMaker => {
      const row = players.find((p) => p.uid === member.uid)!;
      return { ...row, injured: member.injuries > 0, captain: captains.has(member.uid) };
    });
  const worse = (maker: RoomMaker) => (maker.injured || maker.captain ? 1 : 0);
  return makers.sort((a, b) => worse(a) - worse(b) || a.currentAbility - b.currentAbility);
}

/**
 * Refuses moving any of the players `uids` while a transfer arranged for him waits for its day, as the app does: the
 * game makes it from the club he is at.
 */
function refuseWhileArranged(...uids: (number | undefined)[]) {
  const waiting = changes.some(
    (change) =>
      change.entity === "player" &&
      uids.includes(change.uid) &&
      change.moved?.arranged !== undefined &&
      change.undoneAt === null &&
      numberFromDate(GAME_DATE) < change.moved.arranged,
  );
  if (waiting) {
    throw failure("arrange.underWay", "the player already has a move agreed, or an offer not yet answered");
  }
}

/**
 * `plan_club_move`: the checks of the real command that the fixtures can have, with its messages. With `release`,
 * that player of the club makes room: he must be one `room_makers` lists.
 */
function planMove(uid: number, clubUid: number, terms: MoveTerms, fee?: number, release?: number): MovePreview {
  const player = players.find((p) => p.uid === uid);
  const to = clubs.find((c) => c.uid === clubUid);
  if (!player) {
    throw notFound("player", uid);
  }
  refuseWhileArranged(uid, release);
  if (!to) {
    throw notFound("club", clubUid);
  }
  const outOfRange = (field: string, value: number, min: number, max: number) =>
    failure("move.outOfRange", `${value} is not a valid ${field}; it takes ${min} to ${max}`, { field, value, min, max });
  if (terms.wage !== undefined && (!Number.isInteger(terms.wage) || terms.wage < 0 || terms.wage > 10_000_000)) {
    throw outOfRange("contract.wage", terms.wage, 0, 10_000_000);
  }
  const tomorrow = numberFromDate(GAME_DATE) + 1;
  if (terms.expires !== undefined && (dateFromNumber(terms.expires) === null || terms.expires < tomorrow || terms.expires > 21001231)) {
    throw outOfRange("contract.expires", terms.expires, tomorrow, 21001231);
  }
  if (player.clubUid === null) {
    // A free agent is signed under a contract made for him, as the real command does: the wage given or one like the
    // club's, and the end date given or 30 June at the end of next season.
    if (to.women !== isWoman(uid)) {
      throw failure("move.menAndWomen", "one club is a men's club and the other a women's club");
    }
    const seasonEnds = GAME_DATE.month <= 6 ? GAME_DATE.year : GAME_DATE.year + 1;
    return {
      to: { uid: to.uid, name: to.name },
      contract: {
        wage: terms.wage ?? 25_000,
        expires: terms.expires ?? (seasonEnds + 1) * 10_000 + 630,
        squadStatus: player.positions.includes("gk") ? 20 : 4,
      },
    };
  }
  if (player.clubUid === clubUid) {
    throw failure("move.sameClub", "the player is at this club already");
  }
  if (to.women !== clubs.find((c) => c.uid === player.clubUid)?.women) {
    throw failure("move.menAndWomen", "one club is a men's club and the other a women's club");
  }
  if (release !== undefined) {
    if (!players.some((p) => p.uid === release)) {
      throw notFound("player", release);
    }
    if (!roomMakers(clubUid).some((maker) => maker.uid === release)) {
      throw failure("move.notListed", "the squad lists do not hold the player where they should");
    }
  } else if (clubUid === FULL_CLUB) {
    const message = "the club's squad list has no room for another player (36 now), and the editor cannot make it bigger";
    throw failure("move.noRoom", message, { players: 36 });
  }
  const from = clubs.find((c) => c.uid === player.clubUid)!;
  return {
    from: { uid: from.uid, name: from.name },
    to: { uid: to.uid, name: to.name },
    ...(fee !== undefined && fee > 0 && { fee: feePlan(from.uid, to.uid, fee) }),
  };
}

/**
 * `move_player`: moves the fixture player and logs it as a change of his `club`; with `release`, that player of the
 * club becomes a free agent in the same change.
 */
/**
 * Pays the fee of `preview`, as the real commands pay one: each amount by what it changes, so that undoing takes back
 * just that. What was paid, for the undo.
 */
function payFee(preview: MovePreview): [number, string, number][] {
  const paid: [number, string, number][] = [];
  for (const money of [preview.fee?.buyer, preview.fee?.seller]) {
    if (money) {
      paid.push([money.club, "finance.balance", money.balance.after - money.balance.before]);
      writeValue("club", money.club, "finance.balance", money.balance.after);
      if (money.transferBudget) {
        paid.push([money.club, "finance.transfer_budget", money.transferBudget.after - money.transferBudget.before]);
        writeValue("club", money.club, "finance.transfer_budget", money.transferBudget.after);
      }
    }
  }
  return paid;
}

/**
 * `plan_loan_permanent`: a fixture player on loan can stay at the club he is on loan to, on the terms, that club paying
 * his own one the fee; the same checks of the terms as a move.
 */
function planLoanPermanent(uid: number, terms: MoveTerms, fee?: number): ClubToClub {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  const loan = loanOf(player);
  const from = loan && clubs.find((c) => c.uid === loan.parentUid);
  const to = loan && clubs.find((c) => c.uid === loan.clubUid);
  if (!from || !to) {
    throw failure("move.notOnLoan", "the player is not on loan");
  }
  const outOfRange = (field: string, value: number, min: number, max: number) =>
    failure("move.outOfRange", `${value} is not a valid ${field}; it takes ${min} to ${max}`, { field, value, min, max });
  if (terms.wage !== undefined && (!Number.isInteger(terms.wage) || terms.wage < 0 || terms.wage > 10_000_000)) {
    throw outOfRange("contract.wage", terms.wage, 0, 10_000_000);
  }
  const tomorrow = numberFromDate(addDays(GAME_DATE, 1));
  if (terms.expires !== undefined && (dateFromNumber(terms.expires) === null || terms.expires < tomorrow || terms.expires > 21001231)) {
    throw outOfRange("contract.expires", terms.expires, tomorrow, 21001231);
  }
  return {
    from: { uid: from.uid, name: from.name },
    to: { uid: to.uid, name: to.name },
    ...(fee !== undefined && fee > 0 && { fee: feePlan(from.uid, to.uid, fee) }),
  };
}

/**
 * `make_loan_permanent`: the fixture player stays where he plays, his loan gone (as for a moved player, `loanOf` has
 * none for him), logged as a move between the two clubs that `undoMove` takes back.
 */
function makeLoanPermanent(uid: number, terms: MoveTerms, fee?: number): LoggedChange {
  const preview = planLoanPermanent(uid, terms, fee);
  const player = players.find((p) => p.uid === uid)!;
  const id = changes.length + 1;
  const paid = payFee(preview);
  moveUndo.set(id, {
    row: { club: player.club, clubUid: player.clubUid, contractExpires: player.contractExpires },
    written: written.get(`player:${uid}`),
    paid,
  });
  if (terms.expires !== undefined) {
    player.contractExpires = dateFromNumber(terms.expires);
  }
  if (terms.wage !== undefined) {
    writeValue("player", uid, "contract.wage", terms.wage);
  }
  movedPlayers.set(uid, (movedPlayers.get(uid) ?? 0) + 1);
  const logged: LoggedChange = {
    id,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid,
    field: "club",
    old: preview.from.uid,
    new: preview.to.uid,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    moved: { from: preview.from.name, to: preview.to.name, ...(preview.fee && { fee: preview.fee.fee }) },
  };
  changes.push(logged);
  return { ...logged };
}

function movePlayer(uid: number, clubUid: number, terms: MoveTerms, fee?: number, release?: number): LoggedChange {
  const preview = planMove(uid, clubUid, terms, fee, release);
  const player = players.find((p) => p.uid === uid)!;
  const leaver = players.find((p) => p.uid === release);
  const id = changes.length + 1;
  const paid = payFee(preview);
  const rowOf = (p: PlayerSummary) => ({ club: p.club, clubUid: p.clubUid, contractExpires: p.contractExpires });
  moveUndo.set(id, {
    row: rowOf(player),
    written: written.get(`player:${uid}`),
    ...(leaver && { released: { uid: leaver.uid, row: rowOf(leaver) } }),
    paid,
  });
  player.club = preview.to.name;
  player.clubUid = preview.to.uid;
  // A free agent's new contract ends on the day it says, given or not.
  const expires = terms.expires ?? preview.contract?.expires;
  if (expires !== undefined) {
    player.contractExpires = dateFromNumber(expires);
  }
  if (terms.wage !== undefined) {
    writeValue("player", uid, "contract.wage", terms.wage);
  }
  if (leaver) {
    Object.assign(leaver, { club: null, clubUid: null, contractExpires: null });
  }
  movedPlayers.set(uid, (movedPlayers.get(uid) ?? 0) + 1);
  const logged: LoggedChange = {
    id,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid,
    field: "club",
    old: preview.from?.uid ?? 0,
    new: preview.to.uid,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    moved: {
      ...(preview.from && { from: preview.from.name }),
      to: preview.to.name,
      ...(leaver && { released: leaver.name }),
      ...(preview.fee && { fee: preview.fee.fee }),
    },
  };
  changes.push(logged);
  return { ...logged };
}

/**
 * `plan_arranged_transfer`: the checks of a move that the fixtures can have (the terms, the clubs' kinds), and what the
 * game would make on its next day: the contract is the terms given, or the player's own.
 */
function planArranged(
  uid: number,
  clubUid: number,
  terms: MoveTerms,
  fee?: number,
  sellOn?: number,
  profitShare?: number,
): ArrangedPreview {
  if (sellOn !== undefined && profitShare !== undefined) {
    throw failure("move.bothShares", "The game pays one share of the next sale: give a share of the fee or of the profit, not both.");
  }
  if (sellOn !== undefined && (!Number.isInteger(sellOn) || sellOn < 1 || sellOn > 50)) {
    throw failure("move.sellOn", "Enter a percentage from 1 to 50.");
  }
  if (profitShare !== undefined && (!Number.isInteger(profitShare) || profitShare < 1 || profitShare > 50)) {
    throw failure("move.profitShare", "Enter a profit share from 1% to 50%.");
  }
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  if (player.clubUid === null) {
    throw failure("move.freeAgent", "the player is a free agent, with no club to leave or swap");
  }
  const moved = planMove(uid, clubUid, terms, fee);
  // His own contract, copied: the terms given change it.
  const own = currentValues("player", uid);
  const seasonEnds = GAME_DATE.month <= 6 ? GAME_DATE.year : GAME_DATE.year + 1;
  return {
    from: moved.from!,
    to: moved.to,
    fee: fee ?? 0,
    sellOn,
    profitShare,
    moveDay: numberFromDate(addDays(GAME_DATE, 1)),
    contract: {
      wage: terms.wage ?? own["contract.wage"] ?? 0,
      expires: terms.expires ?? own["contract.expires"] ?? (seasonEnds + 1) * 10_000 + 630,
      squadStatus: own["contract.squad_status"] ?? 4,
    },
  };
}

/**
 * `arrange_transfer`: logs the transfer as a change of the player's `club`, as a move is logged, but leaves him where
 * he is: the game moves him on its next day.
 */
function arrangePlayer(
  uid: number,
  clubUid: number,
  terms: MoveTerms,
  fee?: number,
  sellOn?: number,
  profitShare?: number,
): LoggedChange {
  const preview = planArranged(uid, clubUid, terms, fee, sellOn, profitShare);
  const player = players.find((p) => p.uid === uid)!;
  const id = changes.length + 1;
  moveUndo.set(id, {
    row: { club: player.club, clubUid: player.clubUid, contractExpires: player.contractExpires },
    written: written.get(`player:${uid}`),
    paid: [],
  });
  const logged: LoggedChange = {
    id,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid,
    field: "club",
    old: preview.from.uid,
    new: preview.to.uid,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    moved: {
      from: preview.from.name,
      to: preview.to.name,
      ...(preview.fee > 0 && { fee: preview.fee }),
      arranged: preview.moveDay,
      sellOn: preview.sellOn,
      profitShare: preview.profitShare,
    },
  };
  changes.push(logged);
  return { ...logged };
}

/**
 * `season_loan_end`: 29 June at least 30 days after the game's date, no later than his contract runs, as the app works
 * it out.
 */
function seasonLoanEnd(uid: number): number | null {
  const own = currentValues("player", uid);
  const soonest = numberFromDate(addDays(GAME_DATE, 30));
  let end = GAME_DATE.year * 10_000 + 629;
  if (end < soonest) {
    end = (GAME_DATE.year + 1) * 10_000 + 629;
  }
  const contractEnds = own["contract.expires"];
  return contractEnds !== undefined && contractEnds > numberFromDate(GAME_DATE) ? Math.min(end, contractEnds) : end;
}

/**
 * `plan_arranged_loan`: the checks of a move that the fixtures can have, and the loan's own: a share of the wage of
 * 100% at most, fees of nothing or more, and a last day after the day he joins and no later than his contract runs.
 */
function planLoan(uid: number, clubUid: number, loan: LoanRequest): LoanPreview {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  if (player.clubUid === null) {
    throw failure("move.freeAgent", "the player is a free agent, with no club to leave or swap");
  }
  const moved = planMove(uid, clubUid, {});
  if (!(loan.wageShare >= 0 && loan.wageShare <= 100)) {
    throw failure("move.outOfRange", "the share of the wage must be between 0 and 100", {
      field: "wageShare",
      value: String(loan.wageShare),
      min: "0",
      max: "100",
    });
  }
  // As the real check: a monthly fee from nothing, an option to buy from £1.
  for (const [field, fee, min] of [
    ["monthlyFee", loan.monthlyFee, 0],
    ["optionFee", loan.optionFee, 1],
  ] as const) {
    if (fee !== null && !(fee >= min && fee <= 2_000_000_000)) {
      throw failure("move.outOfRange", `${field} must be between ${min} and 2000000000`, {
        field,
        value: String(fee),
        min: String(min),
        max: "2000000000",
      });
    }
  }
  const own = currentValues("player", uid);
  const moveDay = numberFromDate(addDays(GAME_DATE, 1));
  const earliest = numberFromDate(addDays(GAME_DATE, 2));
  const latest = own["contract.expires"] ?? 0;
  if (loan.until < earliest || loan.until > latest) {
    throw failure(
      "loan.end",
      `the loan must end between ${earliest} and ${latest}: after the day he joins, and no later than his contract does`,
      { earliest: String(earliest), latest: String(latest) },
    );
  }
  const wage = Math.floor(((own["contract.wage"] ?? 0) * loan.wageShare) / 100);
  return {
    from: moved.from!,
    to: moved.to,
    moveDay,
    until: loan.until,
    wage,
    wageShare: loan.wageShare,
    monthlyFee: loan.monthlyFee,
    ...(loan.optionFee !== null && { optionFee: loan.optionFee }),
    squadStatus: own["contract.squad_status"] ?? 4,
    // One fixture player in five moved this season, from the first club of the list that is not the one he joins.
    ...(uid % 5 === 1 && {
      movedFrom: (() => {
        const from = clubs.find((c) => c.uid !== clubUid && !c.women)!;
        return { uid: from.uid, name: from.name, left: GAME_DATE.year * 10000 + 101 };
      })(),
    }),
  };
}

/** `arrange_loan`: logs the loan as a change of the player's `club`, as an arranged transfer is, and leaves him where he is. */
function arrangeLoan(uid: number, clubUid: number, loan: LoanRequest): LoggedChange {
  const preview = planLoan(uid, clubUid, loan);
  const player = players.find((p) => p.uid === uid)!;
  const id = changes.length + 1;
  moveUndo.set(id, {
    row: { club: player.club, clubUid: player.clubUid, contractExpires: player.contractExpires },
    written: written.get(`player:${uid}`),
    paid: [],
  });
  const logged: LoggedChange = {
    id,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid,
    field: "club",
    old: preview.from.uid,
    new: preview.to.uid,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    moved: { from: preview.from.name, to: preview.to.name, arranged: preview.moveDay, loanUntil: preview.until },
  };
  changes.push(logged);
  return { ...logged };
}

/** `plan_release`: the checks of the real command that the fixtures can have, with its messages; names his club. */
function planRelease(uid: number): ClubName {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  if (player.clubUid === null) {
    throw failure("move.freeAgent", "the player is a free agent, with no club to leave or swap");
  }
  refuseWhileArranged(uid);
  const from = clubs.find((c) => c.uid === player.clubUid)!;
  return { uid: from.uid, name: from.name };
}

/** `release_player`: the fixture player leaves his club as a free agent, logged as a change of his `club` to 0. */
function releasePlayer(uid: number): LoggedChange {
  const from = planRelease(uid);
  const player = players.find((p) => p.uid === uid)!;
  const id = changes.length + 1;
  moveUndo.set(id, {
    row: { club: player.club, clubUid: player.clubUid, contractExpires: player.contractExpires },
    written: written.get(`player:${uid}`),
  });
  Object.assign(player, { club: null, clubUid: null, contractExpires: null });
  const logged: LoggedChange = {
    id,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid,
    field: "club",
    old: from.uid,
    new: 0,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    moved: { from: from.name },
  };
  changes.push(logged);
  return { ...logged };
}

/** `plan_club_swap`: the checks of the real command that the fixtures can have, with its messages. */
function planSwap(uid: number, otherUid: number): ClubToClub {
  const player = players.find((p) => p.uid === uid);
  const other = players.find((p) => p.uid === otherUid);
  if (!player) {
    throw notFound("player", uid);
  }
  if (!other) {
    throw notFound("player", otherUid);
  }
  for (const p of [player, other]) {
    if (p.clubUid === null) {
      throw failure("move.freeAgent", "the player is a free agent, with no club to leave or swap");
    }
  }
  if (player.clubUid === other.clubUid) {
    throw failure("move.sameClub", "the player is at this club already");
  }
  refuseWhileArranged(uid, otherUid);
  const from = clubs.find((c) => c.uid === player.clubUid)!;
  const to = clubs.find((c) => c.uid === other.clubUid)!;
  return { from: { uid: from.uid, name: from.name }, to: { uid: to.uid, name: to.name } };
}

/** `swap_players`: the two fixture players change clubs, logged as one change of the first one's club. */
function swapPlayers(uid: number, otherUid: number): LoggedChange {
  const preview = planSwap(uid, otherUid);
  const player = players.find((p) => p.uid === uid)!;
  const other = players.find((p) => p.uid === otherUid)!;
  const id = changes.length + 1;
  const rowOf = (p: PlayerSummary) => ({ club: p.club, clubUid: p.clubUid, contractExpires: p.contractExpires });
  moveUndo.set(id, { row: rowOf(player), written: written.get(`player:${uid}`), other: { uid: otherUid, row: rowOf(other) } });
  Object.assign(player, { club: preview.to.name, clubUid: preview.to.uid });
  Object.assign(other, { club: preview.from.name, clubUid: preview.from.uid });
  for (const moved of [uid, otherUid]) {
    movedPlayers.set(moved, (movedPlayers.get(moved) ?? 0) + 1);
  }
  const logged: LoggedChange = {
    id,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid,
    field: "club",
    old: preview.from.uid,
    new: preview.to.uid,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    moved: { from: preview.from.name, to: preview.to.name, with: other.name },
  };
  changes.push(logged);
  return { ...logged };
}

/** One fewer move of the player `uid` stands. */
function unmoved(uid: number): void {
  const live = (movedPlayers.get(uid) ?? 1) - 1;
  if (live > 0) {
    movedPlayers.set(uid, live);
  } else {
    movedPlayers.delete(uid);
  }
}

/**
 * Puts back what the move (or swap, or release) logged as `entry` changed, unless a player has moved again since. A
 * release logged 0 as his new club: he has none. A move that made room brings the player it released back too.
 */
function undoMove(entry: LoggedChange): void {
  const player = players.find((p) => p.uid === entry.uid);
  const before = moveUndo.get(entry.id);
  const other = before?.other && players.find((p) => p.uid === before.other!.uid);
  const leaver = before?.released && players.find((p) => p.uid === before.released!.uid);
  if (
    !player ||
    !before ||
    (player.clubUid ?? 0) !== entry.new ||
    (before.other && other?.clubUid !== entry.old) ||
    (before.released && (!leaver || leaver.clubUid !== null))
  ) {
    throw failure("move.changed", "the game has changed the player's club since; reload and try again");
  }
  if (before.other && other) {
    Object.assign(other, before.other.row);
    unmoved(other.uid);
  }
  if (before.released && leaver) {
    Object.assign(leaver, before.released.row);
  }
  // The fee goes back by what it changed.
  for (const [club, key, change] of before.paid ?? []) {
    writeValue("club", club, key, currentValues("club", club)[key]! - change);
  }
  Object.assign(player, before.row);
  if (before.written) {
    written.set(`player:${entry.uid}`, before.written);
  } else {
    written.delete(`player:${entry.uid}`);
  }
  unmoved(entry.uid);
}

// Healing -----------------------------------------------------------------------------------------------------------

/**
 * `heal_player`: the fixture player gets over his injuries, logged as a change of his `injuries` to none; `batch`
 * groups the healings of a team-wide action.
 */
function healPlayer(uid: number, batch: number | null = null): LoggedChange {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  const injuries = injuriesOf(uid).length;
  if (injuries === 0) {
    throw failure("heal.notInjured", "the player has no injury to heal");
  }
  healedPlayers.add(uid);
  const logged: LoggedChange = {
    id: changes.length + 1,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid,
    field: "injuries",
    old: injuries,
    new: 0,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch,
  };
  changes.push(logged);
  return { ...logged };
}

/** Lists the injuries of the player `uid` again. */
function unhealed(uid: number): void {
  healedPlayers.delete(uid);
}

/** `lift_bans`: the fixture player's bans are lifted, logged as a change of his `bans` to none. */
function liftBans(uid: number, batch: number | null = null): LoggedChange {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  const bans = bansOf(uid).length;
  if (bans === 0) {
    throw failure("ban.notBanned", "the player has no ban to lift");
  }
  liftedPlayers.add(uid);
  const logged: LoggedChange = {
    id: changes.length + 1,
    at: Date.now(),
    name: player.name,
    entity: "player",
    uid,
    field: "bans",
    old: bans,
    new: 0,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch,
  };
  changes.push(logged);
  return { ...logged };
}

// Squads and captains -----------------------------------------------------------------------------------------------

/** The captains changed through the editor, by `club:team`. */
const captainsSet = new Map<string, { captain: number | null; viceCaptain: number | null }>();

/** What each captaincy (by the id of its logged change) found and left, for its undo. */
const captainUndo = new Map<number, { key: string; before: CaptainPair; after: CaptainPair }>();

type CaptainPair = { captain: number | null; viceCaptain: number | null };

/**
 * The teams of a fixture club, as UIDs: the senior team holds the players over 21 and the best youngsters, the
 * under-21s and under-18s the other youngsters. The weakest senior player is out on loan.
 */
function fixtureTeams(clubUid: number): { kind: number; ageLimit: number | null; uids: number[]; out: number | null }[] {
  const own = players.filter((p) => p.clubUid === clubUid).sort((a, b) => b.currentAbility - a.currentAbility);
  const young = (p: PlayerSummary, limit: number) => p.age !== null && p.age <= limit;
  const senior = own.filter((p, i) => !young(p, 21) || i < 4);
  const rest = own.filter((p) => !senior.includes(p));
  const teams = [
    { kind: 0, ageLimit: null, uids: senior.map((p) => p.uid), out: senior[senior.length - 1]?.uid ?? null },
    { kind: 10, ageLimit: 21, uids: rest.filter((p) => !young(p, 18)).map((p) => p.uid), out: null },
    { kind: 12, ageLimit: 18, uids: rest.filter((p) => young(p, 18)).map((p) => p.uid), out: null },
  ];
  return own.length === 0 ? teams.slice(0, 1) : teams;
}

/** The captains of a fixture team: the senior team's two best players until the editor changes them. */
function captainsOf(clubUid: number, index: number, uids: number[]): CaptainPair {
  const set = captainsSet.get(`${clubUid}:${index}`);
  if (set) {
    return set;
  }
  return index === 0 ? { captain: uids[0] ?? null, viceCaptain: uids[1] ?? null } : { captain: null, viceCaptain: null };
}

/**
 * The fixture clubs that run a team of another club, as a club in the game runs its B team, which is a club of its own:
 * Northbridge FC lists the senior team of Kuzey Spor as a linked team.
 */
const LINKED_CLUBS: Record<number, number> = { 500: 500 + 4 * 7 };

/**
 * `club_squads`: the fixture club's teams with their players' list rows and live values, then the senior team of the
 * club it links to, named by that club and read and written as that club's.
 */
function clubSquads(clubUid: number): ClubTeam[] {
  const own = ownSquads(clubUid);
  const linked = clubs.find((c) => c.uid === LINKED_CLUBS[clubUid]);
  if (!linked) {
    return own;
  }
  const [team] = ownSquads(linked.uid);
  // A linked team is the user's own when its parent club is.
  return [...own, { ...team, linkedClub: linked.shortName ?? linked.name, humanClub: team.humanClub || own[0].humanClub }];
}

/** The fixture club's own teams with their players' list rows and live values. */
function ownSquads(clubUid: number): ClubTeam[] {
  if (!clubs.some((c) => c.uid === clubUid)) {
    throw notFound("club", clubUid);
  }
  // Whom the club's players hold a lasting reason to be unhappy about, each of them once.
  const concerned = new Map<number, number>();
  for (const uid of new Set(fixtureTeams(clubUid).flatMap((team) => team.uids))) {
    const concerns = details(players.find((p) => p.uid === uid)!).contract?.concerns ?? [];
    const about = new Set(concerns.filter((c) => c.ended === null && c.about !== null).map((c) => c.about!.uid));
    for (const mate of about) {
      concerned.set(mate, (concerned.get(mate) ?? 0) + 1);
    }
  }
  const humanClub = staff.some((member) => member.isHuman && member.clubUid === clubUid);
  return fixtureTeams(clubUid).map((team, index) => ({
    clubUid,
    linkedClub: null,
    index,
    kind: team.kind,
    ageLimit: team.ageLimit,
    ...captainsOf(clubUid, index, team.uids),
    humanClub,
    players: team.uids.map((uid): SquadPlayer => {
      const row = players.find((p) => p.uid === uid)!;
      const d = details(row);
      return {
        ...row,
        playsHere: uid !== team.out,
        loan: uid === team.out ? "out" : null,
        condition: d.condition,
        matchSharpness: d.matchSharpness,
        jadedness: d.jadedness,
        morale: d.morale,
        cohesion: cohesionOf(uid),
        // The B team and the under-19s play a tactic of their own that the human manager picks too.
        tactics: tacticsOf(uid),
        trains: trainsOf(uid),
        concernedTeammates: concerned.get(uid) ?? 0,
        injuries: d.injuries.length,
        bans: d.bans.length,
        attributesFrozen: frozenAttributes.has(uid),
        fitnessFrozen: frozenFitness.has(uid),
        positionsFrozen: frozenPositions.has(uid),
        boosted: boostedPlayers.has(uid),
        developmentSpeed: developmentSpeeds.get(uid) ?? null,
      };
    }),
  }));
}

/**
 * `freeze_team`: what `kind` names frozen, or unfrozen, for every player of the fixture team. Under `?failedchecks`
 * the attributes do not check out, so freezing them is refused at once, as the real command refuses it.
 */
function freezeTeam(clubUid: number, index: number, kind: FreezeKind, frozen: boolean): TeamFreeze {
  const team = fixtureTeam(clubUid, index);
  if (frozen && kind === "attributes" && failedChecks) {
    throw failure(
      "guard.failed",
      "attribute.corners is left unchanged: attributes did not check out in this version of the game",
      { field: "attribute.corners", check: "attributes" },
    );
  }
  return freezePlayers(team.players, kind, frozen);
}

/** What `kind` names frozen, or unfrozen, for every one of `players`: what `freeze_team` and its national one share. */
function freezePlayers(players: readonly SquadPlayer[], kind: FreezeKind, frozen: boolean): TeamFreeze {
  const held = kind === "attributes" ? frozenAttributes : kind === "fitness" ? frozenFitness : frozenPositions;
  let changed = 0;
  for (const player of players) {
    if (held.has(player.uid) !== frozen) {
      if (frozen) {
        held.add(player.uid);
      } else {
        held.delete(player.uid);
      }
      changed += 1;
    }
  }
  return { changed, failed: [] };
}

/** How many days `mockNextDay()` has moved the game on from the fixture's date. */
let daysOn = 0;

/** The days after the fixture's date that the team at `index` plays on: the first team on it and three days on. */
const matchDaysOf = (index: number) => (index === 0 ? [0, 3] : [7]);

/**
 * `match_day`: whether the team at `index` of the fixture club plays on the game's day (see `matchDaysOf`), and its
 * next match day after it. Without the game's date (`?nodate`, `?failedchecks`) it is refused, as the real command
 * refuses it.
 */
function matchDay(clubUid: number, index: number): MatchDay {
  fixtureTeam(clubUid, index);
  if (gameDate === null || failedChecks) {
    throw failure("boost.noDate", "the editor cannot read the game's date, so it cannot tell the day is over");
  }
  const days = matchDaysOf(index);
  const next = days.find((day) => day > daysOn);
  const dayAfter = (count: number) => {
    const date = new Date(Date.UTC(gameDate.year, gameDate.month - 1, gameDate.day + count));
    return { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() };
  };
  return { today: days.includes(daysOn), next: next === undefined ? null : dayAfter(next) };
}

/** How many days after the fixture's date the first team's next match is played: away at FC Lindenau. */
const NEXT_MATCH_DAYS = 9;

/**
 * `next_match`: the first team of the fixture club plays FC Lindenau away nine days after the fixture's date (another
 * club when it is FC Lindenau itself); its other teams have no match. Refused without the game's date, as `match_day`.
 */
function nextMatch(clubUid: number, index: number): NextMatch | null {
  fixtureTeam(clubUid, index);
  if (gameDate === null || failedChecks) {
    throw failure("boost.noDate", "the editor cannot read the game's date, so it cannot tell the day is over");
  }
  const other =
    clubs.find((c) => c.name === "FC Lindenau" && c.uid !== clubUid) ?? clubs.find((c) => c.uid !== clubUid);
  if (index !== 0 || NEXT_MATCH_DAYS < daysOn || !other) {
    return null;
  }
  const date = new Date(Date.UTC(gameDate.year, gameDate.month - 1, gameDate.day + NEXT_MATCH_DAYS));
  return {
    day: { year: date.getUTCFullYear(), month: date.getUTCMonth() + 1, day: date.getUTCDate() },
    home: false,
    opponent: { uid: other.uid, name: other.name, club: true },
  };
}

/**
 * `boost_team`: every player of the fixture team boosted, or put back. Under `?failedchecks` the attributes do not
 * check out, so it is refused at once, as the real command refuses it; so it is without the game's date, and to boost,
 * on a day the team plays no match.
 */
function boostTeam(clubUid: number, index: number, on: boolean): TeamFreeze {
  const team = fixtureTeam(clubUid, index);
  if (failedChecks) {
    throw failure(
      "guard.failed",
      "attribute.corners is left unchanged: attributes did not check out in this version of the game",
      { field: "attribute.corners", check: "attributes" },
    );
  }
  const day = on ? matchDay(clubUid, index) : null;
  if (day && !day.today) {
    const next: Record<string, number> = day.next ? { next: numberFromDate(day.next) } : {};
    throw failure("boost.noMatch", "this team plays no match today, and a boost lasts a match day", next);
  }
  let changed = 0;
  for (const player of team.players) {
    if (boostedPlayers.has(player.uid) !== on) {
      if (on) {
        boostedPlayers.add(player.uid);
      } else {
        boostedPlayers.delete(player.uid);
      }
      changed += 1;
    }
  }
  return { changed, failed: [] };
}

/** The team at `index` of the fixture club, or the real command's failure. */
function fixtureTeam(clubUid: number, index: number): ClubTeam {
  const team = ownSquads(clubUid).find((t) => t.index === index);
  if (!team) {
    throw failure("squad.noTeam", `the club has no team number ${index} that checks out`, { index });
  }
  return team;
}

/** `set_captain`: the checks of the real command, a swap when he held the other role, and the log entry. */
function setCaptain(clubUid: number, index: number, role: CaptainRole, uid: number): LoggedChange {
  const team = fixtureTeam(clubUid, index);
  if (!team.players.some((p) => p.uid === uid && p.playsHere)) {
    throw failure("captain.notInTeam", "the player does not play for this team");
  }
  const [key, otherKey] = role === "captain" ? (["captain", "viceCaptain"] as const) : (["viceCaptain", "captain"] as const);
  const old = team[key];
  if (old === uid) {
    throw failure("captain.unchanged", "The player holds that role already.");
  }
  const swapped = team[otherKey] === uid;
  const before: CaptainPair = { captain: team.captain, viceCaptain: team.viceCaptain };
  const after: CaptainPair = { ...before, [key]: uid, ...(swapped && { [otherKey]: old }) };
  const keyOf = `${clubUid}:${index}`;
  captainsSet.set(keyOf, after);
  const nameOf = (u: number) => players.find((p) => p.uid === u)?.name ?? String(u);
  const logged: LoggedChange = {
    id: changes.length + 1,
    at: Date.now(),
    name: clubs.find((c) => c.uid === clubUid)!.name,
    entity: "club",
    uid: clubUid,
    field: role === "captain" ? "captain" : "vice_captain",
    old: old ?? 0,
    new: uid,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    captaincy: {
      team: index,
      kind: team.kind,
      ageLimit: team.ageLimit,
      from: old === null ? null : nameOf(old),
      to: nameOf(uid),
      swapped,
    },
  };
  captainUndo.set(logged.id, { key: keyOf, before, after });
  changes.push(logged);
  return { ...logged };
}

/** Gives back the captaincies the change `entry` took, unless they have changed again since. */
function undoCaptain(entry: LoggedChange): void {
  const undo = captainUndo.get(entry.id);
  const [clubUid, index] = undo ? undo.key.split(":").map(Number) : [0, 0];
  const now = undo && captainsOf(clubUid, index, []);
  if (!undo || now?.captain !== undo.after.captain || now?.viceCaptain !== undo.after.viceCaptain) {
    throw failure("move.changed", "the game has changed the memory at 0x0 since; reload and try again", { address: "0x0" });
  }
  captainsSet.set(undo.key, undo.before);
}

/** What Team at its best and Destroy do, in order. */
const TEAM_STEPS: Partial<Record<TeamAction, readonly TeamAction[]>> = {
  atItsBest: ["heal", "inspire", "refresh", "maxCohesion", "maxTactics"],
  destroy: ["demoralize", "exhaust", "minCohesion", "minTactics"],
};

/** `team_action`: the action on every player of the fixture team, logged as one batch like a mass edit. */
function teamAction(clubUid: number, index: number, action: TeamAction): TeamReport {
  const team = fixtureTeam(clubUid, index);
  const players = team.players;
  const steps = TEAM_STEPS[action];
  // As the real command finds it: only a team whose tactic a human picks has one the editor reads.
  const noTactics = () => failure("team.noTactics", "the editor cannot read how well the team knows its tactic");
  if (!steps) {
    if (action === "minTactics" && !team.humanClub) {
      return { batch: nextMassId++, applied: 0, failed: [], skipped: [] };
    }
    return { ...actOnPlayers(players, action), skipped: [] };
  }
  // Team at its best and Destroy: each step under one batch, the steps that cannot run left out and named.
  const batch = nextMassId++;
  const report: TeamReport = { batch, applied: 0, failed: [], skipped: [] };
  for (const step of steps) {
    if (step === "heal" && !players.some((player) => player.injuries > 0)) {
      report.skipped.push({ action: step, reason: failure("team.nobodyInjured", "nobody in the team is injured") });
      continue;
    }
    if (step === "minTactics" && !team.humanClub) {
      report.skipped.push({ action: step, reason: noTactics() });
      continue;
    }
    const done = actOnPlayers(players, step, batch);
    report.applied += done.applied;
    report.failed.push(...done.failed);
  }
  return report;
}

/** Team at its best for a national team, as the app's `NATIONAL_AT_ITS_BEST`: cohesion and tactics are a club's. */
const NATIONAL_AT_ITS_BEST: readonly TeamAction[] = ["heal", "inspire", "refresh"];

/** The kind of national team a command asks for, or null for none: its senior team. */
const optionalKind = (kind: unknown) => (kind === undefined || kind === null ? null : Number(kind));

/** The actions `national_team_action` takes; it refuses the others. */
const NATIONAL_ACTIONS: readonly TeamAction[] = [
  "heal",
  "liftBans",
  "inspire",
  "refresh",
  "maxAttributes",
  "atItsBest",
];

/**
 * `national_team_action`: the action for the players the team of kind `kind` (the senior team for none) lists; Team at
 * its best is Heal all, Inspire all and Refresh all under one batch, a step that cannot run left out and named.
 */
function nationalTeamAction(uid: number, action: TeamAction, kind: number | null): TeamReport {
  if (!NATIONAL_ACTIONS.includes(action)) {
    throw failure("national.action", "A national team has no such action.");
  }
  const players = nationalProfile(uid, kind ?? 0).squad.players;
  if (action !== "atItsBest") {
    return { ...actOnPlayers(players, action), skipped: [] };
  }
  const batch = nextMassId++;
  const report: TeamReport = { batch, applied: 0, failed: [], skipped: [] };
  for (const step of NATIONAL_AT_ITS_BEST) {
    if (step === "heal" && !players.some((player) => player.injuries > 0)) {
      report.skipped.push({ action: step, reason: failure("team.nobodyInjured", "nobody in the team is injured") });
      continue;
    }
    const done = actOnPlayers(players, step, batch);
    report.applied += done.applied;
    report.failed.push(...done.failed);
  }
  return report;
}

/** `freeze_national_team`: what `freeze` names frozen, or unfrozen, for every player the team of kind `kind` lists. */
function freezeNationalTeam(uid: number, kind: number | null, freeze: FreezeKind, frozen: boolean): TeamFreeze {
  return freezePlayers(nationalProfile(uid, kind ?? 0).squad.players, freeze, frozen);
}

/** `batch_traits_team`: adds or removes preferred moves for players in a fixture team. */
function batchTraitsTeam(
  clubUid: number,
  index: number,
  addTraits: number[],
  removeTraits: number[],
): MassReport {
  const team = fixtureTeam(clubUid, index);
  const batch = nextMassId++;
  const report: MassReport = { batch, applied: 0, failed: [] };
  const values: [string, number][] = [
    ...addTraits.map((bit): [string, number] => [`trait.${bit}`, 1]),
    ...removeTraits.map((bit): [string, number] => [`trait.${bit}`, 0]),
  ];
  for (const player of team.players) {
    setValues(player, values, report);
  }
  return report;
}

/** The action on every one of `players`, logged as one batch like a mass edit. */
function actOnPlayers(players: readonly SquadPlayer[], action: TeamAction, batch = nextMassId++): MassReport {
  const team = { players };
  const report: MassReport = { batch, applied: 0, failed: [] };
  if (action === "heal") {
    for (const player of team.players.filter((p) => p.injuries > 0)) {
      healPlayer(player.uid, batch);
      report.applied++;
    }
    return report;
  }
  if (action === "liftBans") {
    for (const player of team.players.filter((p) => p.bans > 0)) {
      liftBans(player.uid, batch);
      report.applied++;
    }
    return report;
  }
  if (action === "maxCohesion" || action === "minCohesion") {
    // Those with an entry for the club, and not there already: Destroy's 1 makes nobody's better.
    const value = action === "maxCohesion" ? 100 : 1;
    for (const player of team.players) {
      const old = cohesionOf(player.uid);
      if (old === null || (value === 100 ? old >= value : old <= value)) {
        continue;
      }
      cohesionSet.set(player.uid, value);
      changes.push({
        id: changes.length + 1,
        at: Date.now(),
        name: player.name,
        entity: "player",
        uid: player.uid,
        field: "cohesion",
        old,
        new: value,
        undoneAt: null,
        earlier: false,
        undoable: true,
        batch,
      });
      report.applied++;
    }
    return report;
  }
  if (action === "minTactics") {
    // Every player who plays here: 10 for each option of his record and nothing for his shapes or his training reads 4.
    for (const player of team.players.filter((p) => p.playsHere)) {
      const old = tacticsOf(player.uid);
      if (old <= 4) {
        continue;
      }
      tacticsSet.set(player.uid, 4);
      changes.push({
        id: changes.length + 1,
        at: Date.now(),
        name: player.name,
        entity: "player",
        uid: player.uid,
        field: "tactics",
        old,
        new: 4,
        undoneAt: null,
        earlier: false,
        undoable: true,
        batch,
      });
      report.applied++;
    }
    return report;
  }
  if (action === "demoralize" || action === "exhaust") {
    // Each value at Destroy's, where it is better than that now: a lower one (or a higher jadedness) stays.
    const worst: [string, number, "atMost" | "atLeast"][] =
      action === "demoralize"
        ? [
            ["morale", 1, "atMost"],
            ["contract.happiness", -100, "atMost"],
            ["contract.playing_time_happiness", -100, "atMost"],
          ]
        : [
            ["condition", 0, "atMost"],
            ["match_sharpness", 3_500, "atMost"],
            ["jadedness", 1_000, "atLeast"],
          ];
    for (const player of team.players) {
      const now = currentValues("player", player.uid);
      const values = worst
        .filter(([field, value, way]) => {
          const old = now[field];
          return old !== undefined && (way === "atMost" ? old > value : old < value);
        })
        .map(([field, value]): [string, number] => [field, value]);
      setValues(player, values, report);
    }
    return report;
  }
  if (action === "maxTactics") {
    // Every player who plays here and does not know it at its best; one who does not train gets his record only.
    for (const player of team.players.filter((p) => p.playsHere)) {
      const old = tacticsOf(player.uid);
      const best = trainsOf(player.uid) ? 100 : Math.max(old, 50);
      if (old === best) {
        continue;
      }
      tacticsSet.set(player.uid, best);
      changes.push({
        id: changes.length + 1,
        at: Date.now(),
        name: player.name,
        entity: "player",
        uid: player.uid,
        field: "tactics",
        old,
        new: best,
        undoneAt: null,
        earlier: false,
        undoable: true,
        batch,
      });
      report.applied++;
    }
    return report;
  }
  const values: [string, number][] =
    action === "inspire"
      ? [["morale", 20]]
      : action === "refresh"
        ? [["condition", 10_000], ["match_sharpness", 10_000], ["jadedness", -500]]
        : ATTRIBUTES.map(bestAttribute);
  for (const player of team.players) {
    setValues(player, values, report);
  }
  return report;
}

/** `set_team_tactics`: sets tactical familiarity to `percent` for the team. A player who does not train keeps half of
 * it, as his record goes to the percentage and his history stays as it is (see `familiarity.rs`). */
function setTeamTacticsMock(clubUid: number, teamIndex: number, percent: number): TeamReport {
  const [team] = clubSquads(clubUid).filter((t) => t.index === teamIndex);
  if (!team) {
    return { batch: nextMassId++, applied: 0, failed: [], skipped: [] };
  }
  const batch = nextMassId++;
  const report: TeamReport = { batch, applied: 0, failed: [], skipped: [] };
  // The least the screen shows for an option is 10; 0 is Min tactics, which reads 4.
  const target = Math.min(100, Math.max(10, Math.round(percent)));
  for (const player of team.players.filter((p) => p.playsHere)) {
    const old = tacticsOf(player.uid);
    const shown = percent === 0 ? 4 : trainsOf(player.uid) ? target : Math.floor(target / 2);
    if (old === shown) {
      continue;
    }
    tacticsSet.set(player.uid, shown);
    changes.push({
      id: changes.length + 1,
      at: Date.now(),
      name: player.name,
      entity: "player",
      uid: player.uid,
      field: "tactics",
      old,
      new: shown,
      undoneAt: null,
      earlier: false,
      undoable: true,
      batch,
    });
    report.applied += 1;
  }
  return report;
}

/** An attribute at its best, as Max attributes writes it: 20, stored as 100, and 1 (stored as 5) where lower is better. */
const bestAttribute = (key: string): [string, number] => [
  `attribute.${key}`,
  key === "injury_proneness" || key === "dirtiness" ? 5 : 100,
];

/** A staff attribute at its best as Max attributes writes it: 20 for the two stored as shown, else 20 stored as 100. */
const bestStaffAttribute = (key: string): [string, number] => [
  `attribute.${key}`,
  STAFF_RATINGS.includes(key) ? 20 : 100,
];

/** Writes `values` (field, value as stored) to the person, each logged in the batch of `report`, which counts them. */
function setValues(
  player: { uid: number; name: string },
  values: [string, number][],
  report: MassReport,
  entity: Entity = "player",
): void {
  const now = currentValues(entity, player.uid);
  for (const [field, value] of values) {
    if (now[field] === value) {
      continue;
    }
    writeValue(entity, player.uid, field, value);
    const logged: LoggedChange = {
      id: changes.length + 1,
      at: Date.now(),
      name: player.name,
      entity,
      uid: player.uid,
      field,
      old: now[field],
      new: value,
      undoneAt: null,
      earlier: false,
      undoable: true,
      batch: report.batch,
    };
    changes.push(logged);
    report.applied++;
  }
}

// Mass edits --------------------------------------------------------------------------------------------------------

/** Most targets one mass edit may change, and most rows a preview lists, as with the real commands. */
const MASS_LIMIT = 10_000;
const PREVIEW_ROWS = 500;

/** Whether `name` (with the other names it is found by) and `uid` match `query`, as the real search does. */
function matchesQuery(query: string, uid: number, names: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return String(uid) === query.trim() || words.every((w) => fold(names).includes(w));
}

/** The players, staff or clubs a search and the entity's filter select, as the real `plan_mass_edit` does. */
function selectTargets(entity: Entity, query: string, filters: MassFilters): { uid: number; name: string }[] {
  if (entity === "player") {
    const filter = filters.playerFilter ?? {};
    return players.filter((p) => matchesQuery(query, p.uid, `${p.name} ${p.fullName ?? ""}`) && matchesPlayerFilter(p, filter));
  }
  if (entity === "staff") {
    const filter = filters.staffFilter ?? {};
    return staff.filter((s) => matchesQuery(query, s.uid, `${s.name} ${s.fullName ?? ""}`) && matchesStaffFilter(s, filter));
  }
  const filter = filters.clubFilter ?? {};
  return clubs.filter((c) => matchesQuery(query, c.uid, `${c.name} ${c.shortName ?? ""}`) && clubMatches(c, filter));
}

/** The mass edit last previewed, until it is applied or replaced. */
let pendingMass: { id: number; entity: Entity; planned: PlannedChange[] } | null = null;
let nextMassId = 1;

/** The most years an Add years moves a date, either way, and the most a contract is extended by: `MOST_YEARS`. */
const MOST_YEARS = 50;

/**
 * What an operation turns `old` into, as the real one does: added and scaled values stay within the field's range; a
 * date moved by years may leave it, which the plan checks, and a value that is no date stays as it is.
 */
function operate(field: EditField, operation: MassOperationKind, old: number): number {
  const clamp = (value: number) => Math.min(field.max, Math.max(field.min, value));
  switch (operation.op) {
    case "set":
      return operation.value;
    case "add":
      return clamp(old + operation.amount);
    case "scale":
      return clamp(Math.round((old * operation.percent) / 100));
    case "addYears": {
      const date = dateFromNumber(old);
      return date === null ? old : numberFromDate(plusYears(date, operation.years));
    }
  }
}

/**
 * `plan_mass_edit`, with the real command's checks and messages; with `uids`, only for those of them the search and the
 * filter still select.
 */
function planMass(
  entity: Entity,
  query: string,
  filters: MassFilters,
  operations: MassOperation[],
  uids?: number[],
): MassPreview {
  if (operations.length === 0) {
    throw failure("mass.noOperations", "Choose at least one field to change.");
  }
  const selected = selectTargets(entity, query, filters);
  const only = uids === undefined ? null : new Set(uids);
  const targets = only === null ? selected : selected.filter((target) => only.has(target.uid));
  if (targets.length > MASS_LIMIT) {
    const message = `${targets.length} match. Narrow the search or the filters to ${MASS_LIMIT} or fewer for a mass edit.`;
    throw failure("mass.tooMany", message, { count: targets.length, limit: MASS_LIMIT });
  }
  const table = fieldTable(entity);
  const ops = operations.map(({ field: key, operation }) => {
    const field = table.find((f) => f.key === key);
    if (!field) {
      throw failure("edit.unknownField", `${entity} has no editable field ${key}`, { entity, field: key });
    }
    if (operation.op === "set" && (operation.value < field.min || operation.value > field.max)) {
      const message = `${operation.value} is not a valid ${key}; it takes ${field.min} to ${field.max}`;
      throw failure("edit.outOfRange", message, { field: key, value: operation.value, min: field.min, max: field.max });
    }
    if ((operation.op === "add" || operation.op === "scale") && field.kind === "date") {
      const reason = "a date can only be set or moved by years";
      throw failure("edit.unsupported", `${key}: ${reason}`, { field: key, reason });
    }
    if (operation.op === "addYears" && field.kind !== "date") {
      const reason = "only a date can be moved by years";
      throw failure("edit.unsupported", `${key}: ${reason}`, { field: key, reason });
    }
    if (operation.op === "addYears" && Math.abs(operation.years) > MOST_YEARS) {
      const message = `${operation.years} is not a valid ${key}; it takes ${-MOST_YEARS} to ${MOST_YEARS}`;
      const params = { field: key, value: operation.years, min: -MOST_YEARS, max: MOST_YEARS };
      throw failure("edit.outOfRange", message, params);
    }
    return { field, operation };
  });
  const planned: PlannedChange[] = [];
  const skipped: SkippedField[] = [];
  let unchanged = 0;
  for (const { uid, name } of targets) {
    const values = currentValues(entity, uid);
    let changed = false;
    for (const { field, operation } of ops) {
      const old: number | undefined = values[field.key];
      if (old === undefined) {
        const reason = `${field.key} cannot be changed here: its record is missing or does not check out`;
        skipped.push({ uid, name, field: field.key, reason, code: "edit.noRecord", params: { field: field.key } });
        continue;
      }
      const value = operate(field, operation, old);
      // A date moved by years can leave the days the field takes, such as a contract's end past 2100.
      if (value !== old && (value < field.min || value > field.max)) {
        const reason = `${value} is not a valid ${field.key}; it takes ${field.min} to ${field.max}`;
        const params = { field: field.key, value: String(value), min: String(field.min), max: String(field.max) };
        skipped.push({ uid, name, field: field.key, reason, code: "edit.outOfRange", params });
        continue;
      }
      if (value !== old) {
        changed = true;
        planned.push({ uid, name, field: field.key, old, new: value });
      }
    }
    unchanged += changed ? 0 : 1;
  }
  const id = nextMassId++;
  pendingMass = { id, entity, planned };
  return {
    id,
    targets: targets.length,
    unchanged,
    changes: planned.length,
    rows: planned.slice(0, PREVIEW_ROWS),
    skippedCount: skipped.length,
    skipped: skipped.slice(0, PREVIEW_ROWS),
  };
}

/** `apply_mass_edit`: the previewed changes, each only while the value is still the one previewed. */
function applyMass(id: number): MassReport {
  if (!pendingMass || pendingMass.id !== id) {
    throw failure("mass.outOfDate", "This preview is out of date. Preview the mass edit again.");
  }
  const { entity, planned } = pendingMass;
  pendingMass = null;
  const batch = nextMassId++;
  const report: MassReport = { batch, applied: 0, failed: [] };
  for (const change of planned) {
    const found = currentValues(entity, change.uid)[change.field];
    if (found !== change.old) {
      const message = `${change.field} is now ${found}, not ${change.old}; the game has changed it since`;
      const params = { field: change.field, expected: change.old, found: found ?? 0 };
      report.failed.push({ ...change, error: failure("edit.conflict", message, params) });
      continue;
    }
    writeValue(entity, change.uid, change.field, change.new);
    changes.push({
      ...change,
      id: changes.length + 1,
      at: Date.now(),
      entity,
      undoneAt: null,
      earlier: false,
      undoable: true,
      batch,
    });
    report.applied++;
  }
  return report;
}

/** `undo_batch`: every change of the batch not undone yet, newest first. */
function undoMassBatch(batch: number): BatchUndo {
  const report: BatchUndo = { undone: 0, failed: [] };
  for (const entry of [...changes].reverse()) {
    if (entry.batch !== batch || entry.undoneAt !== null) {
      continue;
    }
    try {
      undoChange(entry.id);
      report.undone++;
    } catch (e) {
      // `undoChange` fails the way the real command does, with a failure.
      report.failed.push({ id: entry.id, error: e as Failure });
    }
  }
  return report;
}

// Recipes ------------------------------------------------------------------------------------------------------------

/** One field step of a fixture recipe: the field, a floor or a ceiling or a date that many years ahead, as shown. */
type RecipeStep = [field: string, how: "atLeast" | "atMost" | "yearsAhead", shown: number];

/** A value by age: the one beside the first age the player is not older than, and the last one's past the list. */
const byAge = (age: number, table: [number, number][]) =>
  (table.find(([oldest]) => age <= oldest) ?? table[table.length - 1])[1];

/**
 * The fixture recipes: the keys, ages and steps of the real ones (`RECIPES` in recipes.rs), with their values as the
 * game shows them.
 */
const RECIPES: (RecipeInfo & {
  heals?: true;
  keepsPlaying?: true;
  steps: (age: number, goalkeeper: boolean) => RecipeStep[];
})[] = [
  {
    key: "wonderkid",
    entity: "player",
    oldest: 21,
    steps: (age, goalkeeper) => {
      const least = byAge(age, [[15, 10], [16, 11], [18, 12], [20, 13], [21, 14]]);
      const ability = byAge(age, [[15, 110], [16, 120], [17, 130], [18, 140], [19, 150], [20, 155], [21, 160]]);
      const groups = [...(goalkeeper ? GOALKEEPING : TECHNICAL), ...MENTAL, ...PHYSICAL];
      return [
        ["potential_ability", "atLeast", 180],
        ["current_ability", "atLeast", ability],
        ...groups
          .filter((key) => key !== "determination")
          .map((key): RecipeStep => [`attribute.${key}`, "atLeast", least]),
        ["attribute.determination", "atLeast", 16],
        ["attribute.consistency", "atLeast", 15],
        ["attribute.important_matches", "atLeast", 15],
        ["attribute.injury_proneness", "atMost", 6],
        ["personality.ambition", "atLeast", 16],
        ["personality.professionalism", "atLeast", 17],
        ["personality.pressure", "atLeast", 15],
      ];
    },
  },
  {
    key: "injuryProof",
    entity: "player",
    oldest: null,
    heals: true,
    steps: () => [
      ["attribute.injury_proneness", "atMost", 1],
      ["attribute.natural_fitness", "atLeast", 20],
      ["attribute.stamina", "atLeast", 15],
    ],
  },
  {
    key: "longCareer",
    entity: "player",
    oldest: null,
    keepsPlaying: true,
    steps: () => [
      ["contract.expires", "yearsAhead", 3],
      ["attribute.natural_fitness", "atLeast", 20],
      ["personality.professionalism", "atLeast", 18],
    ],
  },
  {
    key: "richClub",
    entity: "club",
    oldest: null,
    steps: () => [
      ["finance.balance", "atLeast", 500_000_000],
      ["finance.transfer_budget", "atLeast", 200_000_000],
      ["finance.total_wage_budget", "atLeast", 6_000_000],
    ],
  },
  {
    key: "topFacilities",
    entity: "club",
    oldest: null,
    steps: () =>
      ["training", "youth_facilities", "youth_coaching", "youth_recruitment", "corporate"].map(
        (key): RecipeStep => [`facilities.${key}`, "atLeast", 20],
      ),
  },
];

/** The recipe last previewed, until it is applied or replaced. */
let pendingRecipe: RecipePreview | null = null;

/** `plan_recipe`, with the real command's refusals: nothing is written. */
function planRecipe(key: string, uid: number): RecipePreview {
  const recipe = RECIPES.find((r) => r.key === key);
  if (!recipe) {
    throw failure("recipe.unknown", `there is no recipe ${key}`, { recipe: key });
  }
  const { entity, oldest } = recipe;
  const player = entity === "player" ? players.find((p) => p.uid === uid) : undefined;
  const subject = player ?? (entity === "club" ? clubs.find((c) => c.uid === uid) : undefined);
  if (!subject) {
    throw notFound(entity, uid);
  }
  const age = player?.age ?? null;
  if (oldest !== null && age === null) {
    throw failure("recipe.ageUnknown", "the player's age is not known, and this recipe goes by it", { recipe: key });
  }
  if (oldest !== null && age !== null && age > oldest) {
    const message = `the player is ${age}: this recipe is for players of ${oldest} or younger`;
    throw failure("recipe.tooOld", message, { recipe: key, age, oldest });
  }
  const table = fieldTable(entity);
  const values = currentValues(entity, uid);
  const preview: RecipePreview = {
    id: nextMassId++,
    recipe: key,
    entity,
    uid,
    name: subject.name,
    changes: 0,
    rows: [],
    kept: [],
    skipped: [],
    heals: null,
    keepsPlaying: null,
    left: [],
  };
  for (const [fieldKey, how, shown] of recipe.steps(age ?? 0, (ratings[uid]?.gk ?? 0) >= 15)) {
    const field = table.find((f) => f.key === fieldKey);
    const old: number | undefined = values[fieldKey];
    if (!field || old === undefined) {
      const reason = `${fieldKey} cannot be changed here: its record is missing or does not check out`;
      preview.skipped.push({ uid, name: subject.name, field: fieldKey, reason, code: "edit.noRecord", params: { field: fieldKey } });
      continue;
    }
    let value: number;
    if (how === "yearsAhead") {
      // By whole years, keeping its day, until it is that many years after the game's date at least.
      const until = numberFromDate(plusYears(GAME_DATE, shown));
      let date = dateFromNumber(old)!;
      while (numberFromDate(date) < until) {
        date = plusYears(date, 1);
      }
      value = numberFromDate(date);
    } else {
      const stored = storedValue(field, shown);
      value = how === "atLeast" ? Math.max(old, stored) : Math.min(old, stored);
    }
    // A value the game already shows as asked stays: an attribute stored as 98 is a 20.
    if (value === old || (field.scale !== "plain" && shownValue(field, old) === shownValue(field, value))) {
      preview.kept.push({ field: fieldKey, value: old });
    } else {
      preview.rows.push({ uid, name: subject.name, field: fieldKey, old, new: value });
    }
  }
  if (recipe.heals) {
    const injuries = injuriesOf(uid).length;
    if (injuries > 0) {
      preview.heals = injuries;
    } else {
      const reason = "the player has no injury to heal";
      preview.left.push({ step: "heal", reason, code: "heal.notInjured", params: {} });
    }
  }
  if (recipe.keepsPlaying) {
    const retires = retiresOf(uid);
    if (retires !== null) {
      preview.keepsPlaying = { retires };
    } else {
      const reason = "the game has not planned the player's retirement, and he already means to play on";
      preview.left.push({ step: "keepPlaying", reason, code: "retirement.none", params: {} });
    }
  }
  preview.changes = preview.rows.length + Number(preview.heals !== null) + Number(preview.keepsPlaying !== null);
  pendingRecipe = preview;
  return preview;
}

/** `apply_recipe`: what the preview showed, logged as one batch. */
function applyRecipe(id: number): MassReport {
  if (!pendingRecipe || pendingRecipe.id !== id) {
    throw failure("recipe.outOfDate", "This preview is out of date. Open the recipe again.");
  }
  const preview = pendingRecipe;
  pendingRecipe = null;
  const report: MassReport = { batch: nextMassId++, applied: 0, failed: [] };
  if (preview.heals !== null) {
    healPlayer(preview.uid, report.batch);
    report.applied++;
  }
  if (preview.keepsPlaying !== null) {
    keepPlaying(preview.uid, report.batch);
    report.applied++;
  }
  const values = preview.rows.map((row): [string, number] => [row.field, row.new]);
  setValues({ uid: preview.uid, name: preview.name }, values, report, preview.entity);
  return report;
}

/** The nation each fixture club is from, in the order of `CLUBS`: two of them play in England. */
const CLUB_NATIONS = ["England", "Spain", "Portugal", "Germany", "Türkiye", "England"];

/** The league a fixture club's first team plays in: the men's clubs of England in two divisions, every other in one. */
function fixtureLeague(i: number, women: boolean): Pick<ClubSummary, "league" | "leagueUid" | "leagueNation"> {
  const nation = CLUB_NATIONS[i];
  if (women) {
    return { league: `${nation} Women's League`, leagueUid: 9000 + ALL_NATIONS.indexOf(nation), leagueNation: nation };
  }
  if (nation === "England") {
    return i === 0
      ? { league: "Premier Division", leagueUid: 11, leagueNation: nation }
      : { league: "First Division", leagueUid: 12, leagueNation: nation };
  }
  return { league: `${nation} Top Division`, leagueUid: 100 + ALL_NATIONS.indexOf(nation), leagueNation: nation };
}

/**
 * The colours of the fixture clubs, in the order of `CLUBS`, as the game keeps a club's: the colour of its name and the
 * colour under it. The last has black on white, which a light page barely shows. Add `?nocolours` to the address of
 * the dev page to see the app as on a game whose layout places no colours.
 */
const CLUB_COLOURS: readonly ClubSummary["colours"][] = new URLSearchParams(window.location.search).has("nocolours")
  ? []
  : [
      { foreground: 0xfafafa, background: 0x17285c },
      { foreground: 0xfafafa, background: 0xd42424 },
      { foreground: 0xfafafa, background: 0x09633d },
      { foreground: 0x1e2021, background: 0xffd900 },
      { foreground: 0xffd642, background: 0x972626 },
      { foreground: 0x1e2021, background: 0xfafafa },
    ];

const clubs: ClubSummary[] = CLUBS.flatMap((name, i) => {
  const nation = { nation: CLUB_NATIONS[i], nationUid: 1000 + ALL_NATIONS.indexOf(CLUB_NATIONS[i]) };
  const colours = CLUB_COLOURS[i] ?? null;
  return [
    { uid: 500 + i * 7, name, shortName: name.split(" ")[0], women: false, reputation: 8200 - i * 900, founded: 1880 + i * 11, ...nation, ...fixtureLeague(i, false), colours },
    { uid: 2_000_100_000 + i, name, shortName: name.split(" ")[0], women: true, reputation: 6100 - i * 700, founded: 1985 + i * 4, ...nation, ...fixtureLeague(i, true), colours },
  ];
});

/**
 * The national teams of the fixture nations, men's and women's. Add `?nationals=off` (or `?nationals=unreadable`) to the
 * address of the dev page to see the tab as it is on a build of the game that has no place for them.
 */
const nationals: NationalTeamSummary[] = ALL_NATIONS.flatMap((name, i) => {
  const nationUid = 1000 + i;
  const code = name.slice(0, 3).toUpperCase();
  // A nation's colours, kept as a club's are: the fixture nations take the fixture clubs' in turn.
  const colours = CLUB_COLOURS[i % 6] ?? null;
  return [
    { uid: nationUid, name, code, nationUid, women: false, reputation: 9200 - i * 650, players: 23, colours },
    { uid: 2_000_200_000 + i, name, code, nationUid, women: true, reputation: 7400 - i * 500, players: 23, colours },
  ];
});

/**
 * The youth teams of every fixture national team, in the game's order: kind, age limit (none for some, as in the game)
 * and share of the senior team's reputation. Their reputations, once read or written, are kept by team UID and kind.
 */
const NATIONAL_YOUTH: readonly { kind: number; ageLimit: number | null; share: number }[] = [
  { kind: 9, ageLimit: 23, share: 0.8 },
  { kind: 33, ageLimit: null, share: 0.75 },
  { kind: 10, ageLimit: 21, share: 0.7 },
  { kind: 18, ageLimit: 20, share: 0.6 },
  { kind: 11, ageLimit: 19, share: 0.5 },
  { kind: 12, ageLimit: null, share: 0.4 },
];
const youthReputations = new Map<string, number>();

/** The reputation of the youth team of kind `kind` of the national team `team`. */
function youthReputation(team: NationalTeamSummary, kind: number): number {
  const key = `${team.uid}.${kind}`;
  const share = NATIONAL_YOUTH.find((youth) => youth.kind === kind)?.share ?? 0.5;
  return youthReputations.get(key) ?? Math.round((team.reputation ?? 0) * share);
}

const youthRatings = new Map<number, number>();

/** The youth rating of the national team `team`, from 0 to 200: made up from its reputation until written. */
function youthRating(team: NationalTeamSummary): number {
  return youthRatings.get(team.uid) ?? Math.round(((team.reputation ?? 0) / 10_000) * 170);
}

/** The settings of a nation's national team, by the keys the editor uses for them and those of its profile. */
const NATION_SETTINGS = [
  ["game_importance", "gameImportance"],
  ["fa_financial_power", "faFinancialPower"],
  ["fa_patience", "faPatience"],
  ["attendance", "attendance"],
  ["min_attendance", "minAttendance"],
  ["max_attendance", "maxAttendance"],
  ["economic_factor", "economicFactor"],
  ["state_of_development", "stateOfDevelopment"],
] as const;

type NationSettingField = (typeof NATION_SETTINGS)[number][0];

/** The settings of a nation, which its men's and women's teams share rather than keep in a container. */
const NATION_SETTINGS_SHARED: ReadonlySet<NationSettingField> = new Set(["economic_factor", "state_of_development"]);

const nationSettingsWritten = new Map<string, number>();

/** The value of `field` of the national team `team`: made up from its UID, or its nation's, until written. */
function nationSetting(team: NationalTeamSummary, field: NationSettingField): number {
  const uid = NATION_SETTINGS_SHARED.has(field) ? team.nationUid : team.uid;
  const written = nationSettingsWritten.get(`${uid}:${field}`);
  if (written !== undefined) {
    return written;
  }
  switch (field) {
    case "game_importance":
      return 1 + (uid % 4);
    case "fa_financial_power":
      return 6 + (uid % 15);
    case "fa_patience":
      return (uid * 3) % 21;
    case "attendance":
      return 10_000 + (uid % 40) * 1_000;
    case "min_attendance":
      return Math.round((10_000 + (uid % 40) * 1_000) * 0.6);
    case "max_attendance":
      return Math.round((10_000 + (uid % 40) * 1_000) * 1.25);
    case "economic_factor":
      return 8 + (uid % 13);
    case "state_of_development":
      return 1 + (uid % 3);
  }
}

/** The settings of the nation of the national team `team`, men's or women's. */
function nationSettings(team: NationalTeamSummary): NationSettings {
  return {
    gameImportance: nationSetting(team, "game_importance"),
    faFinancialPower: nationSetting(team, "fa_financial_power"),
    faPatience: nationSetting(team, "fa_patience"),
    attendance: nationSetting(team, "attendance"),
    minAttendance: nationSetting(team, "min_attendance"),
    maxAttendance: nationSetting(team, "max_attendance"),
    economicFactor: nationSetting(team, "economic_factor"),
    stateOfDevelopment: nationSetting(team, "state_of_development"),
  };
}

/** What the tab says of the fixture: it has national teams, unless the address of the page says it has not. */
function mockNationalStatus(): NationalStatus {
  const asked = new URLSearchParams(window.location.search).get("nationals");
  if (asked === "off" || asked === "unreadable") {
    return { available: false, reason: asked === "off" ? "build" : "unreadable", teams: 0 };
  }
  return { available: true, teams: nationals.length };
}

/**
 * What the profile shows of a fixture nation and its federation: made-up numbers, and members of the fixture's staff
 * with no club as its departments. A nation with an odd UID has no year of foundation, as some of the game's have none.
 */
function mockNationDetails(team: NationalTeamSummary): NationDetails {
  const free = staff.filter((member) => member.clubUid === null);
  // A manager, a goalkeeping coach, a physio and a scout at the senior team, a manager at the under-21s.
  const jobs: [number, number][] = [
    [16, 0],
    [34, 0],
    [12, 0],
    [14, 0],
    [16, 10],
  ];
  const offset = team.women ? jobs.length : 0;
  return {
    founded: team.nationUid % 2 === 1 ? null : 1880 + (team.nationUid % 90),
    continent: "Europe",
    ranking:
      team.nationUid % 2 === 1 ? null : { rank: 1 + (team.nationUid % 40), points: 2025 - (team.nationUid % 40) * 9.5 },
    staff: jobs.flatMap(([job, teamKind], at) => {
      const member = free[offset + at];
      return member ? [{ member, job, teamKind }] : [];
    }),
  };
}

/**
 * A national team with its teams, and the players of the one of kind `kind` (the senior team by default): the fixture's
 * players of its nation, those under the age limit for a youth team, as the game lists a squad.
 */
function nationalProfile(uid: number, kind: number | null): NationalProfile {
  const team = nationals.find((n) => n.uid === uid);
  if (!team) {
    throw failure("app.notFound", `No national team with id ${uid}`, { entity: "nationalTeam", uid });
  }
  const youth = NATIONAL_YOUTH.find((candidate) => candidate.kind === kind);
  const ageLimit = youth?.ageLimit ?? null;
  const ofNation = players.filter((p) => p.nationUid === team.nationUid && (isWoman(p.uid) ?? false) === team.women);
  // A youth team lists the young players of the nation; one without an age limit lists none in the fixture.
  const squadOf = (side: { ageLimit: number | null } | undefined) =>
    side === undefined ? ofNation : side.ageLimit === null ? [] : ofNation.filter((p) => (p.age ?? 99) <= side.ageLimit!);
  const listed = squadOf(youth);
  const squad: SquadPlayer[] = listed.map((row) => {
    const d = details(row);
    return {
      ...row,
      playsHere: true,
      loan: null,
      condition: d.condition,
      matchSharpness: d.matchSharpness,
      jadedness: d.jadedness,
      morale: d.morale,
      cohesion: null,
      tactics: null,
      trains: false,
      concernedTeammates: 0,
      injuries: d.injuries.length,
      bans: d.bans.length,
      attributesFrozen: frozenAttributes.has(row.uid),
      fitnessFrozen: frozenFitness.has(row.uid),
      positionsFrozen: frozenPositions.has(row.uid),
      boosted: boostedPlayers.has(row.uid),
      developmentSpeed: developmentSpeeds.get(row.uid) ?? null,
    };
  });
  const teams: NationalSide[] = [
    { index: 0, kind: 0, ageLimit: null, reputation: team.reputation ?? 0, players: ofNation.length },
    ...NATIONAL_YOUTH.map((side, i) => ({
      index: i + 1,
      kind: side.kind,
      ageLimit: side.ageLimit,
      reputation: youthReputation(team, side.kind),
      players: squadOf(side).length,
    })),
  ];
  const shown = teams.find((side) => side.kind === (youth?.kind ?? 0))!;
  return {
    team: { ...team, players: ofNation.length },
    youthRating: youthRating(team),
    settings: nationSettings(team),
    teams,
    squad: {
      clubUid: team.uid,
      linkedClub: null,
      index: shown.index,
      kind: shown.kind,
      ageLimit,
      captain: shown.kind === 0 ? (squad[0]?.uid ?? null) : null,
      viceCaptain: shown.kind === 0 ? (squad[1]?.uid ?? null) : null,
      humanClub: false,
      players: squad,
    },
    nation: mockNationDetails(team),
  };
}

/** Whether `club` keeps to `filter`, as the real `ClubFilter::matches` has it; `leagues` leaves the league out. */
function clubMatches(club: ClubSummary, filter: ClubFilter, leagues = false): boolean {
  const nation = filter.nation?.trim();
  return (
    (filter.women === undefined || club.women === filter.women) &&
    (!nation || (club.nation !== null && fold(club.nation).includes(fold(nation)))) &&
    (leagues || filter.leagueUid === undefined || club.leagueUid === filter.leagueUid) &&
    (filter.minReputation === undefined || (club.reputation !== null && club.reputation >= filter.minReputation)) &&
    (filter.maxReputation === undefined || (club.reputation !== null && club.reputation <= filter.maxReputation))
  );
}

/**
 * What the fixture leagues pay, by UID, as the editor changed them: the amounts read from FM27 for #123, a list by
 * position as long as the league has clubs (the Premier League's, cut short or carried on), and for one league a stage
 * that pays per match only, in several groups alike.
 */
const leaguePrizeSets = new Map<number, CompetitionPrizes>();

/** The stage of a league prize change, by the change's id, which its Undo writes the old amount back into. */
const prizeUndo = new Map<number, CompetitionPrizes["stages"][number]>();

const PREMIER_LIST = [
  53_100_000, 50_400_000, 47_700_000, 45_000_000, 42_400_000, 39_800_000, 37_100_000, 34_500_000, 31_900_000, 29_100_000,
  26_500_000, 23_800_000, 21_200_000, 18_600_000, 15_900_000, 13_300_000, 10_700_000, 7_900_000, 5_300_000, 2_600_000,
];

function mockLeague(club: ClubSummary): CompetitionPrizes | null {
  const uid = club.leagueUid;
  if (uid === null) {
    return null;
  }
  const kept = leaguePrizeSets.get(uid);
  if (kept) {
    return kept;
  }
  const places = clubs.filter((c) => c.leagueUid === uid).length;
  const stage = (byPosition: number[], win = 0, draw = 0, loss = 0, count = 1, future = false) => ({
    future,
    count,
    byPosition,
    win,
    draw,
    loss,
  });
  const league: CompetitionPrizes = {
    uid,
    name: club.league ?? "",
    shortName: null,
    nationUid: null,
    nation: club.leagueNation,
    stages:
      uid === 12
        ? // The second division: per match only, in two groups alike, and a play-off not started yet.
          [stage([], 114_699, 57_964, 1_229, 2), stage([2_147_580, 2_147_580, 2_147_580], 0, 0, 0, 1, true)]
        : [stage(Array.from({ length: Math.max(places, 2) }, (_, at) => PREMIER_LIST[Math.min(at, 19)] - at * 1000))],
  };
  leaguePrizeSets.set(uid, league);
  return league;
}

/** The shares of next sales the fixture players carry, made the first time they are asked for (see `mockSaleShares`). */
let saleShares: SaleShare[] | null = null;

/**
 * The shares of next sales the fixture players carry (#334): every seventh player with a club owes one to the next
 * fixture club after his, a share of his whole next fee or, every other time, of the profit over the fee he was bought
 * for. So each men's club is owed some and its players carry some.
 */
function mockSaleShares(): SaleShare[] {
  saleShares ??= players
    .filter((player, at) => player.clubUid !== null && at % 7 === 1)
    .flatMap((player, at) => {
      const index = clubs.findIndex((club) => club.uid === player.clubUid);
      const owed = clubs[(index + 2) % clubs.length];
      return owed.uid === player.clubUid
        ? []
        : [
            {
              playerUid: player.uid,
              clubUid: owed.uid,
              club: owed.name,
              percentage: [20, 5, 30, 50, 15, 10, 40, 25][at % 8],
              over: at % 2 === 0 ? null : 1_000_000 * (3 + (at % 9)) + 207_536,
            },
          ];
    });
  return saleShares;
}

/** `club_sale_shares`: the shares a fixture club is owed, and those its players carry, by the players' names. */
function mockClubSaleShares(club: number): ClubSaleShares {
  const row = (share: SaleShare) => {
    const player = players.find((p) => p.uid === share.playerUid);
    return player ? [{ player, share }] : [];
  };
  const byName = (a: { player: PlayerSummary }, b: { player: PlayerSummary }) => a.player.name.localeCompare(b.player.name);
  const all = mockSaleShares();
  return {
    owed: all.filter((share) => share.clubUid === club).flatMap(row).sort(byName),
    carried: all
      .filter((share) => share.clubUid !== club && players.find((p) => p.uid === share.playerUid)?.clubUid === club)
      .flatMap(row)
      .sort(byName),
  };
}

/** `club_sponsorships`: made-up deals, as the game's Sponsorship screen names them; the first club's list is empty. */
function mockSponsorships(uid: number): ClubSponsorships {
  if (clubs[0]?.uid === uid) {
    return { unavailable: null, deals: [] };
  }
  const deal = (
    kind: number,
    name: string | null,
    start: [number, number, number],
    end: [number, number, number],
    perSeason: number,
    years: number,
    percent = 0,
  ): Sponsorship => ({
    kind,
    name,
    start: { year: start[0], month: start[1], day: start[2] },
    end: { year: end[0], month: end[1], day: end[2] },
    years,
    total: perSeason * years,
    perSeason,
    percent,
    rises: kind === 22,
    reputation: 6000,
    ended: end[0] <= 2026,
  });
  return {
    unavailable: null,
    deals: [
      deal(22, "Kit Manufacturer", [2021, 7, 1], [2027, 6, 30], 143_171, 6, 15),
      deal(17, null, [2025, 7, 2], [2028, 6, 30], 0, 3),
      deal(1, "Main Kit", [2026, 6, 1], [2027, 6, 30], 257_709, 1),
      deal(11, "Back of Shirt", [2026, 7, 1], [2027, 6, 30], 42_951, 1, 35),
      deal(12, "Shorts", [2025, 7, 1], [2026, 6, 30], 73_017, 1),
    ],
  };
}

/** `league_prizes`: what the league of the club `uid` pays. */
function mockLeaguePrizes(uid: number): LeaguePrizes {
  const club = clubs.find((c) => c.uid === uid);
  return { unavailable: null, league: club ? mockLeague(club) : null };
}

/** `set_league_prizes`: sets `amounts` in the stage `index` of the club's league, logging each amount changed. */
function setLeaguePrizes(uid: number, index: number, amounts: PrizeInput[]): LeaguePrizesSet {
  const club = clubs.find((c) => c.uid === uid)!;
  const league = mockLeague(club)!;
  const stage = league.stages[index];
  const logged: ListedChange[] = [];
  const batch = amounts.length > 1 ? 900 + changes.length : null;
  for (const amount of amounts) {
    const field = amount.kind === "place" ? `prize.place.${amount.place}` : `prize.${amount.kind}`;
    const old = amount.kind === "place" ? stage.byPosition[amount.place - 1] : stage[amount.kind];
    if (amount.kind === "place") {
      stage.byPosition[amount.place - 1] = amount.pounds;
    } else {
      stage[amount.kind] = amount.pounds;
    }
    const change: LoggedChange = {
      id: changes.length + 1,
      at: Date.now(),
      name: club.name,
      entity: "club",
      uid,
      field,
      old,
      new: amount.pounds,
      undoneAt: null,
      earlier: false,
      undoable: true,
      batch,
      prize: { league: league.name, leagueUid: league.uid, settings: stage.count },
    };
    changes.push(change);
    prizeUndo.set(change.id, stage);
    logged.push(listed(change));
  }
  return { changes: logged, league: structuredClone(league) };
}

/** A squad rule of the fixtures: of the kind the game numbers `kind` and calls `name`, at most (-1) or at least (1) `value`. */
function squadRule(kind: number, name: string, compare: -1 | 1, value: number, more: Partial<SquadRule> = {}): SquadRule {
  return {
    kind,
    name,
    compare,
    value,
    condition: null,
    conditionCompetition: null,
    source: { value, fromYear: null, toYear: null },
    unsaved: false,
    ...more,
  };
}

/** A competition of the fixtures, with the same rules next season unless `next` gives others (null for no list). */
function ruledCompetition(
  uid: number,
  name: string,
  nation: [number, string] | null,
  level: number | null,
  current: SquadRule[],
  next: SquadRule[] | null | undefined = undefined,
  sharedWith: number[] = [],
): CompetitionRules {
  return {
    uid,
    name,
    shortName: null,
    nationUid: nation?.[0] ?? null,
    nation: nation?.[1] ?? null,
    level,
    season: 2026,
    // Türkiye's seasons turn on 20 June, England's on 25 June.
    seasonTurn: nation === null ? null : { month: 6, day: nation === ENGLAND ? 25 : 20 },
    current,
    next: next === undefined ? structuredClone(current) : next,
    sharedWith,
    // A competition of no nation whose rules no record keeps is one whose every rule says so.
    unsaved: current.length > 0 && current.every((rule) => rule.unsaved),
    registration: current.some((rule) => rule.unsaved) ? { days: 6, most: 25 } : null,
  };
}

const TURKIYE: [number, string] = [799, "Türkiye"];
const ENGLAND: [number, string] = [765, "England"];

/** The 2. Lig's rules, which its two groups are played under too: the squad's size is not in the nation's rules as such. */
const secondLeagueRules = () => [
  squadRule(21, "all_foreign_players_in_squad", -1, 6),
  squadRule(87, "goalkeepers_in_squad", -1, 3),
  squadRule(9, "max_squad_size", -1, 30, { source: null }),
];

/**
 * The competitions the mock is playing (`competition_rules`), with their squad rules as the editor changed them: the
 * Süper Lig's as FM27 lists them, a division whose groups share its lists, a cup whose rules are for the teams of a
 * division, a league with a wage among its rules, a continent's competition with no list for next season, and a cup the
 * game gives no squad rule, as about a quarter of the competitions it plays (#274).
 */
const ruledCompetitions: CompetitionRules[] = [
  ruledCompetition(130286, "Trendyol Süper Lig", TURKIYE, 0, [
    squadRule(21, "all_foreign_players_in_squad", -1, 14),
    squadRule(368, "foreign_over_24_players_in_squad", -1, 10, {
      condition: "1yol",
      source: { value: 10, fromYear: 2026, toYear: 2027 },
    }),
    squadRule(209, "under_23_national_players_in_squad", 1, 4, {
      condition: "Tk24",
      source: { value: 4, fromYear: 2026, toYear: null },
    }),
    squadRule(87, "goalkeepers_in_squad", -1, 3),
    squadRule(230, "domestic_goalkeepers_in_squad", 1, 2),
    squadRule(9, "max_squad_size", -1, 28),
  ]),
  ruledCompetition(463479, "Trendyol 1. Lig", TURKIYE, 1, [
    squadRule(21, "all_foreign_players_in_squad", -1, 8),
    squadRule(4, "all_foreign_players_in_match_squad", -1, 6),
    squadRule(87, "goalkeepers_in_squad", -1, 3),
    squadRule(9, "max_squad_size", -1, 28),
  ]),
  ruledCompetition(463481, "Nesine 2. Lig", TURKIYE, 2, secondLeagueRules(), undefined, [463485, 463486]),
  ruledCompetition(463485, "Nesine 2. Lig Beyaz Grup", TURKIYE, 2, secondLeagueRules(), undefined, [463481, 463486]),
  ruledCompetition(463486, "Nesine 2. Lig Kırmızı Grup", TURKIYE, 2, secondLeagueRules(), undefined, [463481, 463485]),
  ruledCompetition(130284, "Ziraat Türkiye Kupası", TURKIYE, 0, [
    squadRule(4, "all_foreign_players_in_match_squad", -1, 9, { condition: "tfrd", conditionCompetition: 130286 }),
    squadRule(4, "all_foreign_players_in_match_squad", -1, 6, { condition: "tfrd", conditionCompetition: 463479 }),
    squadRule(2, "all_foreign_players_in_11", -1, 5, { condition: "dtcm" }),
  ]),
  ruledCompetition(11, "Premier League", ENGLAND, 0, [
    squadRule(9, "max_squad_size", -1, 25),
    squadRule(41, "homegrown_players_15_21_from_nation", 1, 8),
    squadRule(310, "over_21_players_with_over_40_first_team_apps_in_match_squad", -1, 5),
    squadRule(502, "weekly_wage_for_youth_contract", -1, 71_940_388),
    squadRule(77, "keepers_on_bench", 1, 1),
  ]),
  ruledCompetition(1301426, "Emirates FA Cup", ENGLAND, 0, [], []),
  ruledCompetition(
    1301394,
    "UEFA Champions League",
    null,
    0,
    // As in the game: no record keeps UEFA's rules, the game makes them itself, and the editor holds a change of them.
    [
      squadRule(87, "goalkeepers_in_squad", 1, 2, { source: null, unsaved: true }),
      squadRule(38, "homegrown_players_15_21_from_club", 1, 4, { source: null, unsaved: true }),
      squadRule(39, "homegrown_players_15_21_from_nation", 1, 8, { source: null, unsaved: true }),
      squadRule(9, "max_squad_size", -1, 25, { source: null, unsaved: true }),
    ],
    [],
  ),
  ruledCompetition(2000321669, "FIFA Intercontinental Cup", null, 0, [squadRule(165, "min_squad_size", 1, 23)], null),
];

/** What puts a squad rule's count back, by the id of the change that set it. */
const ruleUndo = new Map<number, () => void>();

/** The rules the mock's editor holds: of the competitions whose rules no record keeps. */
let heldRules: HeldRule[] = [];

/** Holds `value` for the rule `rule` of `competition`, which held `before`; back at the game's own count, lets go. */
function holdRule(competition: CompetitionRules, season: RuleInput["season"], rule: SquadRule, value: number, before: number) {
  const holder = Math.min(competition.uid, ...competition.sharedWith);
  const same = (h: HeldRule) =>
    h.competition === holder && h.season === season && h.kind === rule.kind && h.compare === rule.compare &&
    h.condition === rule.condition && h.conditionCompetition === rule.conditionCompetition;
  const original = heldRules.find(same)?.original ?? before;
  heldRules = heldRules.filter((h) => !same(h));
  if (value !== original) {
    heldRules.push({
      competition: holder,
      season,
      kind: rule.kind,
      compare: rule.compare,
      condition: rule.condition,
      conditionCompetition: rule.conditionCompetition,
      value,
      original,
    });
  }
}

const mockSubsOptions: SubstitutionOption[] = [
  { number: 36, named: 12, used: 8, windows: null, extraTime: null },
  { number: 55, named: 9, used: 6, windows: null, extraTime: 3 },
  { number: 58, named: 9, used: 5, windows: 3, extraTime: null },
  { number: 61, named: 12, used: 5, windows: 3, extraTime: null },
  { number: 73, named: 15, used: 5, windows: 3, extraTime: null },
].sort((a, b) => a.named - b.named || a.used - b.used || (a.windows ?? 0) - (b.windows ?? 0));

const mockSubsRules = new Map([[11, 58], [130286, 73], [463479, 61]]);
const mockSubsRule = (number: number) => mockSubsOptions.find((option) => option.number === number);

function mockCompetitionSubstitutes(): SubstitutesRead {
  const competitions = Object.fromEntries([...mockSubsRules].map(([uid, number]) => [
    uid, { rule: mockSubsRule(number) ?? null, unavailable: null },
  ]));
  return { unavailable: null, competitions, options: mockSubsOptions };
}

function setMockCompetitionSubstitutes(uid: number, number: number): LoggedChange | null {
  const to = mockSubsRule(number);
  if (!to) {
    throw failure("subs.notOffered", "This substitution rule cannot be selected.");
  }
  const old = mockSubsRules.get(uid);
  const competition = ruledCompetitions.find((c) => c.uid === uid);
  if (old === undefined || !competition) {
    throw failure("subs.noSettings", "This competition has no started stage with substitution settings.");
  }
  if (old === number) {
    return null;
  }
  const change: LoggedChange = {
    id: changes.length + 1,
    at: Date.now(),
    name: competition.name,
    entity: "competition",
    uid,
    field: "substitutes",
    old,
    new: number,
    undoneAt: null,
    earlier: false,
    undoable: true,
    batch: null,
    substitutes: { from: mockSubsRule(old) ?? null, to },
  };
  mockSubsRules.set(uid, number);
  changes.push(change);
  return change;
}

/** `competition_rules`: the fixtures' squad rules, after the time a read of the game's memory takes. */
async function mockCompetitionRules(again: boolean): Promise<CompetitionRulesRead> {
  await new Promise((resolve) => setTimeout(resolve, again ? 600 : 300));
  return { unavailable: null, competitions: structuredClone(ruledCompetitions), held: structuredClone(heldRules) };
}

/** `set_competition_rules`: sets rules of a competition, and of those played under the same lists, logging each. */
function setCompetitionRules(uid: number, inputs: RuleInput[]): CompetitionRulesSet {
  const competition = ruledCompetitions.find((c) => c.uid === uid);
  if (!competition) {
    throw failure("rule.notRead", "The competition's squad rules have not been read: read them again.");
  }
  const sharing = ruledCompetitions.filter((c) => c.uid === uid || competition.sharedWith.includes(c.uid));
  const logged: ListedChange[] = [];
  const batch = inputs.length > 1 ? 900 + changes.length : null;
  for (const input of inputs) {
    const listOf = (c: CompetitionRules) => (input.season === "current" ? c.current : c.next);
    const rule = listOf(competition)?.[input.rule];
    if (!rule || rule.kind !== input.kind || rule.value !== input.from) {
      throw failure("app.dataChanged", "This data has changed in the game; reload and try again.");
    }
    if (rule.source === null && !rule.unsaved) {
      throw failure("rule.noSource", "The nation's rules as a save keeps them hold no such rule.", { kind: rule.kind });
    }
    const held = rule.unsaved;
    if (held) {
      holdRule(competition, input.season, rule, input.value, input.from);
    }
    const set = (value: number) =>
      sharing.forEach((c) => {
        const shared = listOf(c)?.[input.rule];
        if (shared) {
          shared.value = value;
          shared.source = shared.source && { ...shared.source, value };
        }
      });
    set(input.value);
    const division = rule.conditionCompetition;
    const change: LoggedChange = {
      id: changes.length + 1,
      at: Date.now(),
      name: competition.name,
      entity: "competition",
      uid,
      field: `rule.${input.season}.${rule.name ?? `kind${rule.kind}`}`,
      old: input.from,
      new: input.value,
      undoneAt: null,
      earlier: false,
      undoable: true,
      batch,
      rule: {
        held,
        season: input.season,
        year: competition.season === null ? null : competition.season + (input.season === "next" ? 1 : 0),
        kind: rule.kind,
        kindName: rule.name,
        compare: rule.compare,
        condition: rule.condition,
        conditionCompetition: ruledCompetitions.find((c) => c.uid === division)?.name ?? null,
        nation: competition.nation,
        shared: competition.sharedWith.length,
      },
    };
    changes.push(change);
    ruleUndo.set(change.id, () => {
      set(input.from);
      if (held) {
        holdRule(competition, input.season, rule, input.from, input.value);
      }
    });
    logged.push(listed(change));
  }
  return { changes: logged, competitions: structuredClone(ruledCompetitions), held: structuredClone(heldRules) };
}

/** `club_leagues`: the leagues the clubs `filter` selects play in, by nation, a nation's best known first. */
function mockLeagues(filter: ClubFilter): League[] {
  const byUid = new Map<number, League>();
  for (const club of clubs.filter((c) => clubMatches(c, filter, true))) {
    if (club.leagueUid === null || club.league === null) {
      continue;
    }
    const league = byUid.get(club.leagueUid) ?? { uid: club.leagueUid, name: club.league, nation: club.leagueNation, clubs: 0, reputation: 0 };
    league.clubs++;
    league.reputation = Math.max(league.reputation, club.reputation ?? 0);
    byUid.set(club.leagueUid, league);
  }
  return [...byUid.values()].sort(
    (a, b) => (a.nation ?? "\uffff").localeCompare(b.nation ?? "\uffff") || b.reputation - a.reputation || a.name.localeCompare(b.name),
  );
}

/**
 * The fixture clubs whose transfer budget is no amount the board gave: FM stores -1 where the board has set none, and
 * less for a club that spent more than its board gave (Sampdoria's was -£124,633 on a Game Pass save).
 */
const TRANSFER_BUDGETS: Record<number, number> = { 528: -1, 535: -1_250_000 };

/** Made-up but self-consistent profile for a fixture club; women's clubs have no finances. */
function clubDetails(club: ClubSummary): ClubDetails {
  const next = random(club.uid);
  const rating = () => Math.round(5 + next() * 15);
  const mix = [10, 35, 15, 20, 6, 14];
  return withWrittenClub({
    ...club,
    seasonTickets: Math.round(5000 + next() * 45000),
    socialMedia: Math.round(next() * 9_000_000),
    supporterMix: Object.fromEntries(["hardcore", "core", "family", "fair_weather", "corporate", "casual"].map((k, n) => [k, mix[n]])),
    supporterTraits: Object.fromEntries(
      ["loyalty", "passion", "patience", "affluence", "temperament", "expectations"].map((k) => [k, rating()]),
    ),
    facilities: Object.fromEntries(
      ["training", "youth_facilities", "youth_coaching", "youth_recruitment", ...(club.women ? [] : ["corporate"])].map((k) => [k, rating()]),
    ),
    finances: club.women
      ? null
      : {
          balance: Math.round((next() - 0.2) * 200_000_000),
          transferBudget: TRANSFER_BUDGETS[club.uid] ?? Math.round(next() * 60_000_000),
          wageBudget: Math.round(1_000_000 + next() * 3_000_000),
          totalWageBudget: Math.round(1_200_000 + next() * 3_200_000),
          ticketPrice: Math.round(20 + next() * 60),
        },
    stadium: stadiumOf(club, next),
    attendance: club.women ? null : attendanceOf(next),
    rivals: rivalsOf(club),
    financePeriods: club.women ? [] : financePeriodsOf(next),
  });
}

/** A made-up attendance, with the least and most the game lets come. */
function attendanceOf(next: () => number): ClubDetails["attendance"] {
  const average = Math.round(5000 + next() * 50000);
  return { average, minimum: Math.round(average * 0.6), maximum: Math.round(average * 1.5) };
}

/** Made-up rivals for `club`: the fixture clubs of its nation and gender, one in each band the game shows. */
function rivalsOf(club: ClubSummary): ClubDetails["rivals"] {
  const strengths = [100, 85, 60, 45, 15];
  return clubs
    .filter((other) => other.uid !== club.uid && other.women === club.women && other.nation === club.nation)
    .slice(0, strengths.length)
    .map((other, n) => ({ uid: other.uid, name: other.name, strength: strengths[n] }));
}

/** The items of the mock finance periods, as the real command names them. */
const MOCK_INCOME = ["gate_receipts", "season_tickets", "tv_revenue", "merchandising", "players_sold", "prize_money", "interest", "sponsorship", "match_day_income", "corporate_facilities", "grants", "solidarity_payments", "loan_income", "other_income"];
const MOCK_EXPENDITURE = ["player_wages", "staff_wages", "bonuses", "loyalty_bonuses", "transfer_expenditure", "tax", "ground_maintenance", "match_day_expenses", "director_emoluments", "non_football_costs", "agent_fees", "youth_setup", "scouting_costs", "travel_costs", "insurance", "loan_fees", "other_expenditure"];

/** Made-up income and expenditure for the four periods: a season about ten months, some items left at 0. */
function financePeriodsOf(next: () => number): ClubDetails["financePeriods"] {
  const periods = [
    ["thisMonth", 0.3],
    ["lastMonth", 1],
    ["thisSeason", 2],
    ["lastSeason", 10],
  ] as const;
  return periods.map(([period, months]) => {
    const items = (keys: string[]) =>
      keys.map((key) => ({ key, amount: next() < 0.25 ? 0 : Math.round(next() * 4_000_000 * months) }));
    return { period, income: items(MOCK_INCOME), expenditure: items(MOCK_EXPENDITURE) };
  });
}

/** A made-up stadium for `club`: all seated, as in the top leagues, with room to grow. */
function stadiumOf(club: ClubSummary, next: () => number): ClubDetails["stadium"] {
  const capacity = Math.round(8000 + next() * 60000);
  return { name: stadiumNameOf(club), capacity, seating: capacity, used: 0, expansion: Math.round(capacity * 1.25) };
}

/** A date as a number that orders like the date. */
const dayNumber = (date: FmDate) => (date.year * 100 + date.month) * 100 + date.day;

/** Whether `text` contains `needle`, ignoring accents and case; an empty needle matches anything. */
function contains(text: string | null, needle: string | undefined): boolean {
  const wanted = fold(needle?.trim() ?? "");
  return wanted === "" || (text !== null && fold(text).includes(wanted));
}

/**
 * Whether an attribute as FM shows it keeps to `bound`; as in the real filter, one the person does not have keeps to
 * none.
 */
function holds(bound: AttributeBound, value: number | undefined): boolean {
  return (
    value !== undefined &&
    value > 0 &&
    (bound.min === undefined || value >= bound.min) &&
    (bound.max === undefined || value <= bound.max)
  );
}

/** The player filter of the real command: fields that are not set match everyone. */
function matchesPlayerFilter(p: PlayerSummary, f: PlayerFilter): boolean {
  // The listings, the attributes and the values a filter asks for are in the profile, made only when one asks for them.
  const needsDetails =
    f.transferListed ||
    f.loanListed ||
    (f.attributes?.length ?? 0) > 0 ||
    f.minHeight !== undefined ||
    f.maxHeight !== undefined ||
    f.minWage !== undefined ||
    f.maxWage !== undefined ||
    f.injured !== undefined ||
    f.banned !== undefined ||
    (f.traits?.length ?? 0) > 0 ||
    f.strongFoot !== undefined ||
    f.homegrownNation !== undefined ||
    f.homegrownClub !== undefined;
  const d = needsDetails ? details(p) : null;
  const height = d?.heightCm;
  const wage = d?.contract?.wage ?? null;
  const trained = (kind: TieKind) => (d?.ties ?? []).filter((tie) => tie.tie === kind);
  const leftFoot = d?.attributes.left_foot?.value ?? 0;
  const rightFoot = d?.attributes.right_foot?.value ?? 0;
  return (
    (f.uids === undefined || f.uids.includes(p.uid)) &&
    (f.position === undefined || p.positions.includes(f.position)) &&
    (f.minAge === undefined || (p.age !== null && p.age >= f.minAge)) &&
    (f.maxAge === undefined || (p.age !== null && p.age <= f.maxAge)) &&
    (f.minCurrentAbility === undefined || p.currentAbility >= f.minCurrentAbility) &&
    (f.maxCurrentAbility === undefined || p.currentAbility <= f.maxCurrentAbility) &&
    (f.minPotentialAbility === undefined || p.potentialAbility >= f.minPotentialAbility) &&
    (f.maxPotentialAbility === undefined || p.potentialAbility <= f.maxPotentialAbility) &&
    (f.minValue === undefined || (p.value !== null && p.value >= f.minValue)) &&
    (f.maxValue === undefined || (p.value !== null && p.value <= f.maxValue)) &&
    (f.minHeight === undefined || (height !== undefined && height >= f.minHeight)) &&
    (f.maxHeight === undefined || (height !== undefined && height <= f.maxHeight)) &&
    (f.minWage === undefined || (wage !== null && wage >= f.minWage)) &&
    (f.maxWage === undefined || (wage !== null && wage <= f.maxWage)) &&
    (contains(p.nation, f.nation) ||
      (f.nationSecondary === true &&
        details(p).ties.some((tie) => tie.tie === "nationality" && contains(tie.name, f.nation)))) &&
    contains(p.club, f.club) &&
    (f.clubUid === undefined || p.clubUid === f.clubUid) &&
    (f.excludeOwnClub !== true || p.clubUid === null || !humanClubs.has(p.clubUid)) &&
    (!f.freeAgents || p.club === null) &&
    (f.contractExpiresBy === undefined ||
      (p.contractExpires !== null && dayNumber(p.contractExpires) <= dayNumber(f.contractExpiresBy))) &&
    (!f.transferListed || d?.contract?.transferListed === true) &&
    (!f.loanListed || d?.contract?.loanListed === true) &&
    (f.homegrownNation === undefined || trained("trainedInNation").some((tie) => contains(tie.name, f.homegrownNation))) &&
    (f.homegrownClub === undefined || trained("trainedAtClub").some((tie) => contains(tie.name, f.homegrownClub))) &&
    (f.strongFoot === undefined ||
      (f.strongFoot === "left" ? leftFoot > rightFoot : f.strongFoot === "right" && rightFoot > leftFoot)) &&
    (f.injured === undefined || ((d?.injuries.length ?? 0) > 0) === f.injured) &&
    (f.banned === undefined || ((d?.bans.length ?? 0) > 0) === f.banned) &&
    (f.traits === undefined || f.traits.length === 0 || f.traits.some((bit) => (d?.traits ?? []).includes(bit))) &&
    (f.women === undefined || isWoman(p.uid) === f.women) &&
    (f.madeByGame === undefined || madeByGame(p.uid) === f.madeByGame) &&
    (f.attributes ?? []).every((bound) => holds(bound, d?.attributes[bound.key]?.value))
  );
}

/**
 * The rows of a search's page from `offset` on, as the real commands answer: at most `limit` of them, and at most 500
 * when an offset is asked for.
 */
function pageOf<Row>(hits: Row[], offset: number, limit: number, args: Record<string, unknown> | undefined): Row[] {
  return hits.slice(offset, offset + (args?.offset === undefined ? limit : Math.min(limit, 500)));
}

/** The search's own order, as the real index has it: best current ability first, then by name without accents or case. */
function bySearchRank(a: PlayerSummary, b: PlayerSummary): number {
  const x = fold(a.name);
  const y = fold(b.name);
  return b.currentAbility - a.currentAbility || (x < y ? -1 : x > y ? 1 : 0);
}

/**
 * The value the real search gives a player for the added column `id` (see columns.rs): a rating, his height, wage or
 * listings, from his profile; null where there is none, and for the full name, a text the row has.
 */
function playerColumnValue(p: PlayerSummary, id: string): number | null {
  const d = details(p);
  switch (id) {
    case "height":
      return d.heightCm > 0 ? d.heightCm : null;
    case "wage":
      return d.contract?.wage ?? null;
    case "transferListed":
      return d.contract ? Number(d.contract.transferListed) : null;
    case "loanListed":
      return d.contract ? Number(d.contract.loanListed) : null;
  }
  const [group, key = ""] = id.split(".");
  const rating = group === "attribute" ? d.attributes[key]?.value : group === "position" ? d.positionRatings[key] : 0;
  return rating ? rating : null;
}

/** The same for a member of staff: an attribute, or the end of the contract as the number 20270630. */
function staffColumnValue(s: StaffSummary, id: string): number | null {
  const d = staffDetails(s);
  if (id === "contractExpires") {
    const end = d.contract?.expires;
    return end ? end.year * 10_000 + end.month * 100 + end.day : null;
  }
  const key = id.startsWith("attribute.") ? id.slice("attribute.".length) : "";
  return STAFF_ATTRIBUTES.includes(key) ? (d.attributes[key]?.value ?? null) : null;
}

/** Each row's values of the added columns `ids` the search was asked for, as `extra`; none when it asked for none. */
function extraOf<Row>(rows: Row[], ids: unknown, value: (row: Row, id: string) => number | null) {
  if (!Array.isArray(ids) || ids.length === 0) {
    return {};
  }
  return { extra: rows.map((row) => ids.map((id) => value(row, String(id)))) };
}

/**
 * The sort of the real command: unknown values (no age, no club, no contract) go last either way and text
 * compares without accents or case. Like the real one it is stable, so equals keep the search's order.
 */
function playerComparator({ by, ascending }: PlayerOrder): (a: PlayerSummary, b: PlayerSummary) => number {
  // An added column's value is read from the profile, once a player.
  const added = new Map<number, number | null>();
  const value = (p: PlayerSummary): string | number | null => {
    switch (by) {
      case "currentAbility":
        return p.currentAbility;
      case "potentialAbility":
        return p.potentialAbility;
      case "age":
        return p.age;
      case "name":
        return fold(p.name);
      case "nation":
        return p.nation && fold(p.nation);
      case "club":
        return p.club && fold(p.club);
      case "contractExpires":
        return p.contractExpires && dayNumber(p.contractExpires);
      case "value":
        return p.value;
      case "fullName":
        return p.fullName && fold(p.fullName);
      default:
        if (!added.has(p.uid)) {
          added.set(p.uid, playerColumnValue(p, by));
        }
        return added.get(p.uid) ?? null;
    }
  };
  return (a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) {
      return x === y ? 0 : x === null ? 1 : -1;
    }
    return x === y ? 0 : (x < y ? -1 : 1) * (ascending ? 1 : -1);
  };
}

/** The keys a search is asked to sort by, as the real command takes them: `orders`, or the one `order`. */
function sortKeys<Order>(args: Record<string, unknown> | undefined): Order[] {
  if (Array.isArray(args?.orders) && args.orders.length > 0) {
    return args.orders as Order[];
  }
  return args?.order ? [args.order as Order] : [];
}

/** Compares by the first of `comparators`, then by the next where it ties, and so on, as the real sort's keys do. */
function byKeys<Row>(comparators: ((a: Row, b: Row) => number)[]): (a: Row, b: Row) => number {
  return (a, b) => {
    for (const compare of comparators) {
      const decided = compare(a, b);
      if (decided !== 0) {
        return decided;
      }
    }
    return 0;
  };
}

/** The sort of the real staff command, like `playerComparator`: unknowns last, text without accents or case. */
function staffComparator({ by, ascending }: StaffOrder): (a: StaffSummary, b: StaffSummary) => number {
  const added = new Map<number, number | null>();
  const value = (s: StaffSummary): string | number | null => {
    switch (by) {
      case "currentAbility":
        return s.currentAbility;
      case "potentialAbility":
        return s.potentialAbility;
      case "age":
        return s.age;
      case "name":
        return fold(s.name);
      case "nation":
        return s.nation && fold(s.nation);
      case "club":
        return s.club && fold(s.club);
      case "fullName":
        return s.fullName && fold(s.fullName);
      default:
        if (!added.has(s.uid)) {
          added.set(s.uid, staffColumnValue(s, by));
        }
        return added.get(s.uid) ?? null;
    }
  };
  return (a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null || y === null) {
      return x === y ? 0 : x === null ? 1 : -1;
    }
    return x === y ? 0 : (x < y ? -1 : 1) * (ascending ? 1 : -1);
  };
}

/** The staff filter of the real command: a player-coach has the code of the coaching job plus one, and matches it too. */
function matchesStaffFilter(s: StaffSummary, f: StaffFilter): boolean {
  // The contract and the attributes are in the profile, made only when a filter asks for them.
  const d = f.contractExpiresBy !== undefined || (f.attributes?.length ?? 0) > 0 ? staffDetails(s) : null;
  const expires = d?.contract?.expires ?? null;
  return (
    (f.uids === undefined || f.uids.includes(s.uid)) &&
    (f.job === undefined || (s.job !== null && (s.job === f.job || s.job === f.job + 1))) &&
    (f.minAge === undefined || (s.age !== null && s.age >= f.minAge)) &&
    (f.maxAge === undefined || (s.age !== null && s.age <= f.maxAge)) &&
    (f.minCurrentAbility === undefined || s.currentAbility >= f.minCurrentAbility) &&
    (f.maxCurrentAbility === undefined || s.currentAbility <= f.maxCurrentAbility) &&
    (f.minPotentialAbility === undefined || s.potentialAbility >= f.minPotentialAbility) &&
    (f.maxPotentialAbility === undefined || s.potentialAbility <= f.maxPotentialAbility) &&
    contains(s.nation, f.nation) &&
    contains(s.club, f.club) &&
    (f.clubUid === undefined || s.clubUid === f.clubUid) &&
    (!f.unemployed || s.job === null) &&
    (f.contractExpiresBy === undefined || (expires !== null && dayNumber(expires) <= dayNumber(f.contractExpiresBy))) &&
    (f.women === undefined || isWoman(s.uid) === f.women) &&
    (f.attributes ?? []).every((bound) => holds(bound, d?.attributes[bound.key]?.value))
  );
}

/** The clubs whose money is frozen in this page; the fixtures have no game days for it to hold through. */
const frozenMoney = new Set<number>();

/** The players whose attributes are frozen in this page, likewise. */
const frozenAttributes = new Set<number>();

/** The members of staff whose attributes are frozen in this page, likewise. */
const frozenStaff = new Set<number>();

/** The players whose energy and match sharpness are frozen in this page, likewise. */
const frozenFitness = new Set<number>();

/** The players whose positions are frozen in this page, likewise. */
const frozenPositions = new Set<number>();

/** The players boosted for the match of the day in this page, likewise. */
const boostedPlayers = new Set<number>();

/**
 * The development pace of each player the page paces, by UID, in hundredths of a point of current ability a month;
 * the fixtures have no game days for a line to rise over.
 */
const developmentSpeeds = new Map<number, number>();

/** The fastest pace there is, as in development.rs: +20 a month. */
const MOST_PACE = 2000;

/**
 * `set_development_speed`: each of `uids` (those the fixtures have) at the pace `speed`, 0 taking it away. Under
 * `?failedchecks` the abilities do not check out, so it is refused, as the real command refuses it.
 */
function setDevelopmentSpeeds(uids: number[], speed: number): number {
  if (speed !== 0 && !(Number.isInteger(speed) && speed >= 1 && speed <= MOST_PACE)) {
    throw failure("development.speed", `No development pace ${speed}.`, { speed });
  }
  if (speed !== 0 && failedChecks) {
    throw failure(
      "guard.failed",
      "current_ability is left unchanged: players did not check out in this version of the game",
      { field: "current_ability", check: "players" },
    );
  }
  const known = uids.filter((uid) => players.some((player) => player.uid === uid));
  for (const uid of known) {
    if (speed === 0) {
      developmentSpeeds.delete(uid);
    } else {
      developmentSpeeds.set(uid, speed);
    }
  }
  return known.length;
}

/**
 * `set_development_target`: the pace that takes the player `uid` from what he has to `ability` by `by`, worked out as
 * development.rs does (30.44 days a month, rounded up), and set; refused as the real command refuses it.
 */
function setDevelopmentTarget(uid: number, ability: number, by: FmDate): number {
  const player = players.find((p) => p.uid === uid);
  if (!player) {
    throw notFound("player", uid);
  }
  if (gameDate === null) {
    throw failure("app.noGameDate", "The game's date cannot be read.");
  }
  const day = (date: FmDate) => Math.round(Date.UTC(date.year, date.month - 1, date.day) / 86_400_000);
  const days = day(by) - day(gameDate);
  if (days <= 0) {
    throw failure("development.targetDate", "The date is not after the game's date.");
  }
  const now = details(player);
  if (ability <= now.currentAbility) {
    throw failure("development.targetLow", "He has that much current ability already.", {
      ability: now.currentAbility,
    });
  }
  if (ability > Math.min(now.potentialAbility, 200)) {
    throw failure("development.targetHigh", "That is above his potential.", { potential: now.potentialAbility });
  }
  const pace = Math.max(1, Math.ceil(((ability - now.currentAbility) * 3044) / days));
  if (pace > MOST_PACE) {
    throw failure("development.targetFast", "That needs more than 20 a month.", { pace });
  }
  setDevelopmentSpeeds([uid], pace);
  return pace;
}

/** The fixture players of the nation `nation`, the women or the men. */
const nationPlayers = (nation: number, inWomen: boolean) =>
  players.filter((player) => player.nationUid === nation && (isWoman(player.uid) ?? false) === inWomen).map((player) => player.uid);

/** The players whose boost went back since the window last asked (see `boosts_over`). */
let boostsOverNames: string[] = [];

/**
 * In the browser console, `mockNextDay()` stands in for the game moving on from the match day: every boost goes back,
 * as the app puts them back, and the window hears of it the next time it asks.
 */
(window as unknown as { mockNextDay?: () => void }).mockNextDay = () => {
  boostsOverNames = [...boostsOverNames, ...players.filter((p) => boostedPlayers.has(p.uid)).map((p) => p.name)];
  boostedPlayers.clear();
  daysOn += 1;
};

/** The fixture connection, once `connect` has been called in this page. */
let mockConnection: ConnectionInfo | null = null;

/**
 * `?unknownbuild` in the address previews a version of the game the editor has no profile for: read-only until Edit
 * anyway. `?failedchecks` previews checks that did not pass: the attributes, the contracts and the in-game date.
 */
const unknownBuild = new URLSearchParams(window.location.search).has("unknownbuild");
const failedChecks = new URLSearchParams(window.location.search).has("failedchecks");
/** `?refrozen` previews connecting to a save in which players and a club were frozen the last time. */
const refrozen = new URLSearchParams(window.location.search).has("refrozen");
/** `?noplayers` previews connecting while the game shows its main menu: the player list is not found. */
const noPlayers = new URLSearchParams(window.location.search).has("noplayers");
/**
 * `?savechanged` previews the game having loaded a save since the data was read: `save_changed` says so until the data
 * is read again.
 */
let saveChanged = new URLSearchParams(window.location.search).has("savechanged");

/**
 * The career the game has loaded, made when it is first asked for. `?career=new` previews a save file the app has not
 * seen, with two careers it may be; `?career=held` one whose file the app cannot tell, with what was frozen waiting.
 */
const careerAsked = new URLSearchParams(window.location.search).get("career");
let mockCareer: CareerInfo | null = null;

function careerNow(): CareerInfo {
  if (mockCareer === null) {
    const held =
      frozenAttributes.size + frozenStaff.size + frozenFitness.size + frozenPositions.size + frozenMoney.size;
    mockCareer = {
      name: "Lindenau - season 3",
      named: false,
      test: false,
      fileKnown: true,
      heldBack: false,
      frozen: held || 3,
      development: 2,
      earlier: [],
    };
    if (careerAsked === "new") {
      mockCareer.earlier = [
        { key: "mock:1", name: "Lindenau", test: false, frozen: 12, development: 71, changes: 340 },
        { key: "mock:1@a", name: "Lindenau test", test: true, frozen: 0, development: 5, changes: 12 },
      ];
    } else if (careerAsked === "held") {
      mockCareer = { ...mockCareer, fileKnown: false, heldBack: true, frozen: 12, development: 71 };
    }
  }
  return mockCareer;
}

/**
 * The career's favourites and the profiles it opened last, as `kept_lists` gives them: two favourite players and one
 * club opened to start with, then what this page marks and opens.
 */
const mockKept: KeptLists = {
  favourites: { players: players.slice(0, 2).map((p) => p.uid), staff: [], clubs: [] },
  recent: { players: [], staff: [], clubs: clubs.slice(0, 1).map((c) => c.uid) },
};

/** The most favourites, and the most profiles opened, the career keeps of a kind, as careers.rs keeps them. */
const MOST_FAVOURITES = 200;
const MOST_RECENT = 20;

/** The list of a kind in `kept`: `set_favourite` and `note_opened` take players, staff and clubs only. */
function keptList(kept: Kept, kind: unknown): number[] {
  if (kind === "player" || kind === "staff" || kind === "club") {
    return kind === "player" ? kept.players : kind === "staff" ? kept.staff : kept.clubs;
  }
  throw failure("app.internal", `A ${String(kind)} cannot be a favourite or opened as a profile.`);
}

/** The lists now, copied, so that what the window keeps is not changed under it. */
function keptNow(): KeptLists {
  const copy = (kept: Kept): Kept => ({ players: [...kept.players], staff: [...kept.staff], clubs: [...kept.clubs] });
  return { favourites: copy(mockKept.favourites), recent: copy(mockKept.recent) };
}

/** What `continue_career` and `turn_on_career` freeze again in the fixtures. */
const CAREER_REFROZEN: Refrozen = {
  players: ["A. Demir", "B. Kaya"],
  staff: [],
  clubs: [],
  fitness: [],
  positions: [],
  stadiums: [],
  boosted: [],
  putBack: [],
  development: ["C. Öz"],
  waiting: 0,
};
const CHECKS: CheckKey[] = [
  "gameDate",
  "players",
  "positions",
  "attributes",
  "personality",
  "liveValues",
  "contracts",
  "teams",
  "staff",
  "clubs",
  "cohesion",
];
const FAILING: CheckKey[] = ["gameDate", "attributes", "contracts"];

/**
 * What the checks find in the fixtures: every one passes, but for the failing ones of `?failedchecks`, and the in-game
 * date under `?nodate`, as a date that cannot be read never passes.
 */
function mockHealth(): Health {
  return {
    results: CHECKS.map((check) => {
      const passed = !(failedChecks && FAILING.includes(check)) && !(check === "gameDate" && gameDate === null);
      return { check, passed, fit: passed ? 2000 : 640, sampled: 2000 };
    }),
  };
}

/** The report Copy diagnostics copies, worded as the Rust side words it (`diagnostics_report`), for the fixtures. */
function mockReport(connection: ConnectionInfo): string {
  const share = (value: number) => `${Math.round(value * 100)}`.padStart(3);
  const array = (label: string, found: ArrayRef | null) =>
    found
      ? `  ${label.padEnd(8)} game_plugin.dll+0x${found.pairRva.toString(16)}  ${String(found.count).padStart(7)} ` +
        `elements  ${share(found.confidence)}% of samples decoded, ${share(found.named)}% by a name`
      : `  ${label.padEnd(8)} not found`;
  const allowed = connection.knownBuild
    ? ""
    : `; editing this build ${connection.editable ? "was allowed" : "is not allowed yet"} (Edit anyway)`;
  const { arrays, health } = connection;
  return [
    "FMLibreEditor (browser preview, sample data)",
    `Game: FM27 Game Pass ${game.packageVersion}`,
    "game_plugin.dll build: size of image 0x175da000, link timestamp 0x6ae563a1",
    `Build profile: ${connection.profile ?? "none for this build"}`,
    connection.knownBuild
      ? "Object layout: as the build profile says"
      : "Object layout: as FM27 0.9.2524.0 (Game Pass) lays it out, the newest build of this kind, club_finance.corporate 0x8ad, tactics.current 0x1030, tactics.tactics 0x1018",
    `Writing: the system lets the app write to the game${allowed}`,
    `In-game date: ${connection.gameDate ? "2026-09-09 (game_plugin.dll+0x56257c8, from the build profile)" : "none"}`,
    "Retirement manager: game_plugin.dll+0x5675060 (from the build profile)",
    "Tactics manager: game_plugin.dll+0x5675130 (from the build profile)",
    "Training manager: game_plugin.dll+0x56716f0 (from the build profile)",
    arrays.fromProfile ? "Entity arrays (from the build profile, checked):" : "Entity arrays:",
    array("players", arrays.players),
    array("staff", arrays.staff),
    array("clubs", arrays.clubs),
    "Checks:",
    ...health.results.map(
      (result) =>
        `  ${result.passed ? "pass" : "FAIL"}  ${result.check.padEnd(12)} ${String(result.fit).padStart(5)} of ` +
        `${String(result.sampled).padStart(5)} fit`,
    ),
    "",
  ].join("\n");
}

/**
 * `?macos` in the address previews the connect panel on macOS: the bridge is not set up, Steam is running, and the game
 * was started without the bridge. The first set-up meets a running Steam, as the real one would; the next one works.
 */
const macPreview = new URLSearchParams(window.location.search).has("macos");
/** `?nodate` previews a version of the game whose in-game date the editor cannot read. */
const gameDate = new URLSearchParams(window.location.search).has("nodate") ? null : GAME_DATE;
const notSetUp = (): BridgeInfo => ({
  ready: false,
  installed: false,
  launchOption:
    'DYLD_INSERT_LIBRARIES="/Users/me/Library/Application Support/FMLibreEditor/libfmlibre_bridge.dylib" %command%',
  steamRunning: true,
  accounts: [{ id: "123456789", launchOptions: null, loadsBridge: false }],
});
let mockBridge = notSetUp();

/**
 * The records the app keeps of the career: `?norecords` for a career whose first record is today's, and
 * `?recordsoff` for one it keeps none of. Otherwise fourteen, four weeks apart, the last a week ago; of every fifth
 * player only the last three, as of one who joined the game lately.
 */
const recordsAsked = new URLSearchParams(window.location.search);
const RECORDS = recordsAsked.has("recordsoff") ? "off" : recordsAsked.has("norecords") ? "none" : "kept";

/**
 * How a fixture player developed: the young rose, the old fell, the rest hardly moved, and a few attributes went with
 * them. The last point is what he is now, so the profile and the records agree.
 */
function playerProgress(player: PlayerSummary): PlayerProgress {
  if (gameDate === null) {
    return { dates: [], series: {}, recording: false };
  }
  const now = details(player);
  const next = random(player.uid + 77);
  const count = RECORDS !== "kept" ? 0 : player.uid % 5 === 0 ? 3 : 14;
  const dates = Array.from({ length: count }, (_, at) => addDays(GAME_DATE, -7 - 28 * (count - 1 - at)));
  dates.push(GAME_DATE);
  const age = player.age ?? 26;
  const perRecord = age < 24 ? 1.5 : age > 31 ? -1.1 : 0.15;
  // Walked back from what he is now: the value on each date, the last being today's.
  const back = (today: number, step: number, least: number, most: number) =>
    dates.map((_, at) => Math.max(least, Math.min(most, Math.round(today - step * (count - at)))));
  const ability = back(now.currentAbility, perRecord, 1, 200);
  const series: PlayerProgress["series"] = {
    current_ability: ability,
    potential_ability: dates.map(() => now.potentialAbility),
    // The value follows the ability, steeply.
    value: ability.map((value) => Math.round((value / 100) ** 5 * 900_000)),
  };
  // A paced player: the app gave most of what he gained, as it did in the game.
  if (developmentSpeeds.has(player.uid)) {
    series.development_given = ability.map((value) => Math.max(0, Math.round((value - ability[0]) * 0.8)));
  }
  for (const key of ATTRIBUTES) {
    const today = now.attributes[key]?.value;
    if (today === undefined) {
      continue;
    }
    // One attribute in four moved, by one or two, at one of the records.
    const moved = next() < 0.25 && count > 0;
    const [by, at] = [1 + Math.floor(next() * 2), Math.floor(next() * count)];
    const before = Math.max(1, Math.min(20, today - Math.sign(perRecord) * by));
    series[key] = dates.map((_, index) => (moved && index <= at ? before : today));
  }
  return { dates, series, recording: RECORDS !== "off" };
}

/**
 * What the current ability of each of the players `uids` was at the oldest record of the last year; with `days`, at the
 * newest record at least that many days back and at most twice as many.
 */
function squadProgress(uids: number[], days?: number): EarlierAbility[] {
  const day = (date: FmDate) => Date.UTC(date.year, date.month - 1, date.day) / 86_400_000;
  const today = day(GAME_DATE);
  return uids.flatMap((uid) => {
    const player = players.find((p) => p.uid === uid);
    const progress = player && playerProgress(player);
    if (!progress || progress.dates.length < 2) {
      return [];
    }
    // The last date is the game's own: what he is now.
    const records = progress.dates.slice(0, -1);
    const within = records.map((date) => day(date) <= today - (days ?? 0) && day(date) >= today - 2 * (days ?? 0));
    const at =
      days === undefined ? progress.dates.findIndex((date) => day(date) >= today - 365) : within.lastIndexOf(true);
    if (at < 0) {
      return [];
    }
    const currentAbility = progress.series.current_ability[at];
    return currentAbility === null ? [] : [{ uid, date: progress.dates[at], currentAbility }];
  });
}

/** How long every command takes, in milliseconds; `?slow=2000` previews what shows while something is read. */
const COMMAND_MS = Math.max(0, Number(new URLSearchParams(window.location.search).get("slow")) || 150);

export async function mockInvoke<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  await new Promise((resolve) => setTimeout(resolve, COMMAND_MS));
  switch (command) {
    case "detect_game": {
      const noBridge: Failure = {
        code: "memory.noBridge",
        params: { pid: String(game.pid) },
        message: `macOS does not let FMLibreEditor into the game (pid ${game.pid}): it was started without the bridge`,
      };
      const reachable = !macPreview || mockBridge.ready;
      const detection: Detection = {
        elevated: false,
        games: [
          reachable
            ? { pid: game.pid, info: game, pluginLoaded: true, error: null }
            : { pid: game.pid, info: null, pluginLoaded: false, error: noBridge },
        ],
        bridge: macPreview ? mockBridge : null,
      };
      return detection as T;
    }
    case "set_up_bridge": {
      const wasRunning = mockBridge.steamRunning;
      mockBridge = { ...mockBridge, installed: true, steamRunning: false };
      if (wasRunning) {
        const failure: Failure = { code: "setup.steamRunning", params: {}, message: "Steam is running" };
        throw failure;
      }
      const launchOptions = mockBridge.launchOption;
      mockBridge = { ...mockBridge, ready: true, accounts: [{ id: "123456789", launchOptions, loadsBridge: true }] };
      return mockBridge as T;
    }
    case "remove_bridge":
      mockBridge = { ...notSetUp(), steamRunning: false };
      return mockBridge as T;
    case "bridge_status":
      return (macPreview ? mockBridge : null) as T;
    case "connect": {
      if (noPlayers) {
        throw failure(
          "session.playersNotFound",
          "could not find the player list; load a save (not just the main menu) and try again",
        );
      }
      const info: ConnectionInfo = {
        game,
        profile: unknownBuild ? null : "FM27 0.9.2409.0 (Game Pass)",
        arrays: {
          players: { pairRva: 0x5681dc0, count: players.length, confidence: 1, named: 1, fromProfile: !unknownBuild },
          staff: { pairRva: 0x5681e08, count: 120, confidence: 1, named: 1, fromProfile: !unknownBuild },
          clubs: { pairRva: 0x5681f78, count: CLUBS.length, confidence: 1, named: 1, fromProfile: !unknownBuild },
          fromProfile: !unknownBuild,
        },
        players: players.length,
        staff: staff.length,
        clubs: clubs.length,
        gameDate: failedChecks ? null : gameDate,
        loadMs: 480,
        editable: !unknownBuild,
        writable: true,
        knownBuild: !unknownBuild,
        readsCurrentPerson: true,
        // The fixtures know who is a woman, and whom the game made, as a layout that places those flags does.
        genderKnown: true,
        madeByGameKnown: true,
        ownsClubs: true,
        arrangesTransfers: true,
        arrangesLoans: true,
        arrangesSellOn: true,
        arrangesProfitShare: true,
        health: mockHealth(),
      };
      mockConnection = info;
      if (!refrozen) {
        return info as T;
      }
      // What a restart of the app finds frozen in this save: the attributes of the first two players, the energy and
      // sharpness of the first seven, and the first club, whose stadium was renamed too, with one more that waits.
      for (const player of players.slice(0, 2)) {
        frozenAttributes.add(player.uid);
      }
      for (const player of players.slice(0, 7)) {
        frozenFitness.add(player.uid);
      }
      frozenMoney.add(clubs[0].uid);
      for (const member of staff.slice(0, 2)) {
        frozenStaff.add(member.uid);
      }
      stadiumNames.set(clubs[0].uid, `${clubs[0].shortName} Arena`);
      // The game on the day of a boost: the third player's holds again; two others had theirs put back.
      boostedPlayers.add(players[2].uid);
      // Two players gaining at least 2 current ability a month, and one at a pace a target set.
      for (const player of players.slice(5, 7)) {
        developmentSpeeds.set(player.uid, 200);
      }
      developmentSpeeds.set(players[7].uid, 251);
      const again: Refrozen = {
        players: players.slice(0, 2).map((p) => p.name),
        staff: staff.slice(0, 2).map((s) => s.name),
        clubs: [clubs[0].name],
        fitness: players.slice(0, 7).map((p) => p.name),
        positions: [],
        stadiums: [stadiumNameOf(clubs[0])],
        boosted: [players[2].name],
        putBack: players.slice(3, 5).map((p) => p.name),
        development: players.slice(5, 7).map((p) => p.name),
        waiting: 1,
      };
      return { ...info, refrozen: again } as T;
    }
    case "club_colours":
      return clubs.flatMap((club) =>
        club.colours ? [club.uid, club.colours.foreground, club.colours.background] : [],
      ) as T;
    case "club_accent":
      // The fixture club's colour is green, as if read from its logo; there is no logo to read here.
      return [31, 122, 70] as T;
    case "graphics_info":
      // A plain browser has no graphics packs, nor the game's pictures: every picture falls back.
      return {
        root: null,
        ready: true,
        counts: { clubLogos: 0, faces: 0, flags: 0, competitionLogos: 0 },
        game: null,
      } as T;
    case "allow_editing": {
      if (!mockConnection) {
        throw failure("app.notConnected", "Not connected to the game");
      }
      mockConnection = { ...mockConnection, editable: mockConnection.writable };
      return mockConnection as T;
    }
    case "diagnostics":
      if (!mockConnection) {
        throw failure("app.notConnected", "Not connected to the game");
      }
      return mockReport(mockConnection) as T;
    case "current_connection":
      // Like the real command after a window reload; here a reload starts the fixtures afresh, so it is null then.
      return (mockConnection && { ...mockConnection, loadMs: 0 }) as T;
    case "save_changed":
      return (mockConnection !== null && saveChanged) as T;
    case "career":
      return (mockConnection === null ? null : careerNow()) as T;
    case "continue_career":
    case "turn_on_career": {
      mockCareer = { ...careerNow(), earlier: [], heldBack: false };
      const opened: CareerOpened = { career: mockCareer, refrozen: CAREER_REFROZEN };
      return opened as T;
    }
    case "set_career": {
      const now = careerNow();
      const next = { ...now };
      if (typeof args?.name === "string") {
        const name = args.name.trim();
        next.name = name === "" ? "Lindenau - season 3" : name;
        next.named = name !== "";
      }
      if (typeof args?.test === "boolean") {
        next.test = args.test;
      }
      mockCareer = next;
      return mockCareer as T;
    }
    case "kept_lists":
      return keptNow() as T;
    case "set_favourite": {
      const list = keptList(mockKept.favourites, args?.kind);
      const uid = Number(args?.uid);
      const at = list.indexOf(uid);
      if (args?.on !== true && at >= 0) {
        list.splice(at, 1);
      } else if (args?.on === true && at < 0) {
        list.push(uid);
        list.splice(0, Math.max(0, list.length - MOST_FAVOURITES));
      }
      return keptNow() as T;
    }
    case "note_opened": {
      const list = keptList(mockKept.recent, args?.kind);
      const uid = Number(args?.uid);
      const at = list.indexOf(uid);
      if (at >= 0) {
        list.splice(at, 1);
      }
      list.unshift(uid);
      list.splice(MOST_RECENT);
      return keptNow() as T;
    }
    case "current_person":
      return { kind: "player", row: players[0] } as T;
    case "players_by_uid": {
      const uids = (args?.uids ?? []) as number[];
      return uids.flatMap((uid) => players.filter((p) => p.uid === uid)) as T;
    }
    case "staff_by_uid": {
      const uids = (args?.uids ?? []) as number[];
      return uids.flatMap((uid) => staff.filter((s) => s.uid === uid)) as T;
    }
    case "clubs_by_uid": {
      const uids = (args?.uids ?? []) as number[];
      return uids.flatMap((uid) => clubs.filter((c) => c.uid === uid)) as T;
    }
    case "unfreeze_all": {
      const now = careerNow();
      for (const held of [frozenAttributes, frozenStaff, frozenFitness, frozenPositions, frozenMoney]) {
        held.clear();
      }
      mockCareer = { ...now, frozen: 0 };
      const cleared: CareerCleared = { cleared: now.frozen, career: mockCareer };
      return cleared as T;
    }
    case "normal_development": {
      const now = careerNow();
      developmentSpeeds.clear();
      mockCareer = { ...now, development: 0 };
      const cleared: CareerCleared = { cleared: now.development, career: mockCareer };
      return cleared as T;
    }
    case "reload": {
      saveChanged = false;
      const reloaded: ReloadInfo = {
        players: players.length,
        staff: staff.length,
        clubs: clubs.length,
        gameDate: failedChecks ? null : gameDate,
        health: mockHealth(),
      };
      return reloaded as T;
    }
    case "search_players": {
      const query = String(args?.query ?? "");
      const limit = Number(args?.limit ?? 200);
      const offset = Number(args?.offset ?? 0);
      const filter = (args?.filter ?? {}) as PlayerFilter;
      // Without an order the best current ability comes first, as with the real command.
      const keys = sortKeys<PlayerOrder>(args);
      const orders: PlayerOrder[] = keys.length > 0 ? keys : [{ by: "currentAbility", ascending: false }];
      const words = fold(query).split(/\s+/).filter(Boolean);
      const hits = players
        .filter((p) => String(p.uid) === query.trim() || words.every((w) => fold(`${p.name} ${p.fullName ?? ""}`).includes(w)))
        .filter((p) => matchesPlayerFilter(p, filter))
        .sort(bySearchRank)
        .sort(byKeys(orders.map(playerComparator)));
      const rows = pageOf(hits, offset, limit, args);
      const page: PlayerPage = { total: hits.length, rows, ...extraOf(rows, args?.columns, playerColumnValue) };
      return page as T;
    }
    case "search_clubs": {
      const query = String(args?.query ?? "");
      const limit = Number(args?.limit ?? 200);
      const offset = Number(args?.offset ?? 0);
      const filter = (args?.filter ?? {}) as ClubFilter;
      const kindOf = clubs.find((c) => c.uid === args?.kindOf);
      // A free agent's kind is his own, and so is that of a member of staff with no club.
      const kindOfPlayer = typeof args?.kindOfPlayer === "number" ? isWoman(args.kindOfPlayer) : undefined;
      const kindOfStaff = typeof args?.kindOfStaff === "number" ? isWoman(args.kindOfStaff) : undefined;
      const women = kindOf ? kindOf.women : (kindOfPlayer ?? kindOfStaff ?? filter.women);
      const words = fold(query).split(/\s+/).filter(Boolean);
      const hits = clubs
        .filter((c) => String(c.uid) === query.trim() || words.every((w) => fold(`${c.name} ${c.shortName ?? ""}`).includes(w)))
        .filter((c) => clubMatches(c, { ...filter, women }))
        .sort((a, b) => (b.reputation ?? -1) - (a.reputation ?? -1) || a.name.localeCompare(b.name));
      const page: ClubPage = { total: hits.length, rows: pageOf(hits, offset, limit, args) };
      return page as T;
    }
    case "national_status":
      return mockNationalStatus() as T;
    case "search_national_teams": {
      const query = String(args?.query ?? "");
      const limit = Number(args?.limit ?? 200);
      const offset = Number(args?.offset ?? 0);
      const words = fold(query).split(/\s+/).filter(Boolean);
      const hits = nationals
        .filter((n) => String(n.uid) === query.trim() || words.every((w) => fold(`${n.name} ${n.code ?? ""}`).includes(w)))
        .filter((n) => args?.women === undefined || args?.women === null || n.women === args.women)
        .sort((a, b) => (b.reputation ?? -1) - (a.reputation ?? -1) || a.name.localeCompare(b.name));
      return { total: hits.length, rows: pageOf(hits, offset, limit, args) } as T;
    }
    case "national_squad":
      return nationalProfile(Number(args?.uid), args?.kind === undefined || args?.kind === null ? null : Number(args.kind)) as T;
    case "club_leagues":
      return mockLeagues((args?.filter ?? {}) as ClubFilter) as T;
    case "club_sponsorships":
      return mockSponsorships(Number(args?.club)) as T;
    case "club_sale_shares":
      return mockClubSaleShares(Number(args?.club)) as T;
    case "league_prizes":
      return mockLeaguePrizes(Number(args?.club)) as T;
    case "set_league_prizes":
      return setLeaguePrizes(Number(args?.club), Number(args?.stage), (args?.amounts ?? []) as PrizeInput[]) as T;
    case "competition_substitutes":
      return mockCompetitionSubstitutes() as T;
    case "set_competition_substitutes":
      return setMockCompetitionSubstitutes(Number(args?.uid), Number(args?.rule)) as T;
    case "competition_rules":
      return (await mockCompetitionRules(Boolean(args?.again))) as T;
    case "set_competition_rules":
      return setCompetitionRules(Number(args?.competition), (args?.changes ?? []) as RuleInput[]) as T;
    case "club_details": {
      const uid = Number(args?.uid);
      const club = clubs.find((c) => c.uid === uid);
      if (!club) {
        throw notFound("club", uid);
      }
      return clubDetails(club) as T;
    }
    case "search_staff": {
      const query = String(args?.query ?? "");
      const limit = Number(args?.limit ?? 200);
      const offset = Number(args?.offset ?? 0);
      const filter = (args?.filter ?? {}) as StaffFilter;
      // Without an order the human manager comes first, then the best current ability, as with the real command.
      const orders = sortKeys<StaffOrder>(args);
      const words = fold(query).split(/\s+/).filter(Boolean);
      const hits = staff
        .filter((s) => String(s.uid) === query.trim() || words.every((w) => fold(`${s.name} ${s.fullName ?? ""}`).includes(w)))
        .filter((s) => matchesStaffFilter(s, filter))
        .sort((a, b) => Number(b.isHuman) - Number(a.isHuman) || b.currentAbility - a.currentAbility || a.name.localeCompare(b.name));
      if (orders.length > 0) {
        hits.sort(byKeys(orders.map(staffComparator)));
      }
      const rows = pageOf(hits, offset, limit, args);
      const page: StaffPage = { total: hits.length, rows, ...extraOf(rows, args?.columns, staffColumnValue) };
      return page as T;
    }
    case "staff_details": {
      const uid = Number(args?.uid);
      const member = staff.find((s) => s.uid === uid);
      if (!member) {
        throw notFound("staff", uid);
      }
      return staffDetails(member) as T;
    }
    case "player_details": {
      const uid = Number(args?.uid);
      const player = players.find((p) => p.uid === uid);
      if (!player) {
        throw notFound("player", uid);
      }
      return details(player) as T;
    }
    case "role_fit": {
      const uid = Number(args?.uid);
      const player = players.find((p) => p.uid === uid);
      if (!player) {
        throw notFound("player", uid);
      }
      return roleFit(details(player)) as T;
    }
    case "player_progress": {
      const uid = Number(args?.uid);
      const player = players.find((p) => p.uid === uid);
      if (!player) {
        throw notFound("player", uid);
      }
      return playerProgress(player) as T;
    }
    case "squad_progress":
      return squadProgress((args?.uids as number[] | undefined) ?? [], args?.days as number | undefined) as T;
    case "edit_fields":
      return fieldTable(args?.entity as EditEntity) as T;
    case "freeze_money": {
      const club = Number(args?.club);
      if (args?.frozen) {
        frozenMoney.add(club);
      } else {
        frozenMoney.delete(club);
      }
      return [...frozenMoney] as T;
    }
    case "frozen_clubs":
      return [...frozenMoney] as T;
    case "freeze_attributes": {
      const uid = Number(args?.uid);
      if (args?.frozen) {
        frozenAttributes.add(uid);
      } else {
        frozenAttributes.delete(uid);
      }
      return [...frozenAttributes] as T;
    }
    case "frozen_players":
      return [...frozenAttributes] as T;
    case "freeze_staff_attributes": {
      const id = Number(args?.id);
      if (args?.frozen) {
        frozenStaff.add(id);
      } else {
        frozenStaff.delete(id);
      }
      return [...frozenStaff] as T;
    }
    case "frozen_staff":
      return [...frozenStaff] as T;
    case "freeze_fitness": {
      const uid = Number(args?.uid);
      if (args?.frozen) {
        frozenFitness.add(uid);
      } else {
        frozenFitness.delete(uid);
      }
      return [...frozenFitness] as T;
    }
    case "frozen_fitness":
      return [...frozenFitness] as T;
    case "freeze_positions": {
      const uid = Number(args?.uid);
      if (args?.frozen) {
        frozenPositions.add(uid);
      } else {
        frozenPositions.delete(uid);
      }
      return [...frozenPositions] as T;
    }
    case "frozen_positions":
      return [...frozenPositions] as T;
    case "freeze_team":
      return freezeTeam(Number(args?.club), Number(args?.team), args?.kind as FreezeKind, Boolean(args?.frozen)) as T;
    case "boost_team":
      return boostTeam(Number(args?.club), Number(args?.team), Boolean(args?.on)) as T;
    case "match_day":
      return matchDay(Number(args?.club), Number(args?.team)) as T;
    case "next_match":
      return nextMatch(Number(args?.club), Number(args?.team)) as T;
    case "development_speeds": {
      const uids = (args?.uids as number[] | undefined) ?? [];
      return Object.fromEntries(
        uids.filter((uid) => developmentSpeeds.has(uid)).map((uid) => [uid, developmentSpeeds.get(uid)]),
      ) as T;
    }
    case "set_development_speed":
      return setDevelopmentSpeeds((args?.uids as number[] | undefined) ?? [], Number(args?.speed)) as T;
    case "set_development_target":
      return setDevelopmentTarget(Number(args?.uid), Number(args?.ability), args?.by as FmDate) as T;
    case "nation_development": {
      const uids = nationPlayers(Number(args?.nation), Boolean(args?.women));
      const speeds: Record<string, number> = {};
      for (const uid of uids) {
        const speed = developmentSpeeds.get(uid);
        if (speed !== undefined) {
          speeds[speed] = (speeds[speed] ?? 0) + 1;
        }
      }
      return { players: uids.length, speeds } as T;
    }
    case "set_nation_development_speed":
      return setDevelopmentSpeeds(nationPlayers(Number(args?.nation), Boolean(args?.women)), Number(args?.speed)) as T;
    case "boosts_over": {
      const over = boostsOverNames;
      boostsOverNames = [];
      return over as T;
    }
    case "export_players":
    case "export_staff":
    case "export_clubs": {
      // Nothing is written in a browser: the report names the file a real export would have.
      const query = String(args?.query ?? "");
      const filter = args?.filter ?? {};
      const selected =
        command === "export_clubs"
          ? selectTargets("club", query, { clubFilter: filter as ClubFilter })
          : command === "export_staff"
            ? selectTargets("staff", query, { staffFilter: filter as StaffFilter })
            : selectTargets("player", query, { playerFilter: filter as PlayerFilter });
      const what = command === "export_clubs" ? "clubs" : command === "export_staff" ? "staff" : "players";
      const folder = "C:\\Users\\you\\Documents\\FMLibreEditor\\Exports";
      const two = (n: number) => String(n).padStart(2, "0");
      const stem = gameDate ? `${what}-${gameDate.year}-${two(gameDate.month)}-${two(gameDate.day)}` : what;
      const file = `${stem}.${args?.format === "json" ? "json" : "csv"}`;
      const report: ExportReport = { path: `${folder}\\${file}`, file, folder, count: selected.length, skipped: 0 };
      return report as T;
    }
    case "export_changes": {
      // Nothing is written in a browser: the report names the file a real export would have, and the rows the window
      // sent are kept in `window.lastChangesExport` for a look.
      const rows = (args?.rows ?? []) as unknown[];
      (window as unknown as { lastChangesExport?: unknown }).lastChangesExport = { rows, format: args?.format };
      const folder = "C:\\Users\\you\\Documents\\FMLibreEditor\\Exports";
      const two = (n: number) => String(n).padStart(2, "0");
      const stem = gameDate ? `changes-${gameDate.year}-${two(gameDate.month)}-${two(gameDate.day)}` : "changes";
      const file = `${stem}.csv`;
      const report: ExportReport = { path: `${folder}\\${file}`, file, folder, count: rows.length, skipped: 0 };
      return report as T;
    }
    case "open_export":
    case "show_export":
      return null as T;
    case "max_attributes": {
      const uid = Number(args?.uid);
      const player = players.find((p) => p.uid === uid);
      if (!player) {
        throw notFound("player", uid);
      }
      const report: MassReport = { batch: nextMassId++, applied: 0, failed: [] };
      setValues(player, ATTRIBUTES.map(bestAttribute), report);
      return report as T;
    }
    case "max_staff_attributes": {
      const id = Number(args?.id);
      const member = staff.find((s) => s.uid === id);
      if (!member) {
        throw notFound("staff", id);
      }
      const report: MassReport = { batch: nextMassId++, applied: 0, failed: [] };
      setValues(member, STAFF_ATTRIBUTE_ORDER.map(bestStaffAttribute), report, "staff");
      return report as T;
    }
    case "list_nations": {
      const nations: Nation[] = ALL_NATIONS.map((name) => ({ address: nationAddress(name), uid: 1000 + ALL_NATIONS.indexOf(name), name }));
      return nations.sort((a, b) => a.name.localeCompare(b.name)) as T;
    }
    case "read_values":
      return currentValues(args?.entity as EditEntity, Number(args?.uid)) as T;
    case "apply_edits":
      return applyEdits(args?.entity as EditEntity, Number(args?.uid), (args?.edits ?? []) as FieldEdit[]) as T;
    case "recall_loan":
      return recallLoan(Number(args?.uid)) as T;
    case "extend_contract":
      return extendContract(args?.entity as Entity, Number(args?.uid), Number(args?.years)) as T;
    case "change_log":
      return changes.map(listed).reverse() as T;
    case "note_change": {
      const entry = changes.find((c) => c.id === Number(args?.id));
      if (!entry) {
        throw failure("app.noChange", `No change ${String(args?.id)}`, { id: Number(args?.id) });
      }
      const note = String(args?.note ?? "").trim().slice(0, 80);
      if (note === "") {
        delete entry.note;
      } else {
        entry.note = note;
      }
      return listed(entry) as T;
    }
    case "undo_changes":
      return undoChangeIds(((args?.ids ?? []) as number[]).map(Number)) as T;
    case "redo_change":
      return redoChange(Number(args?.id)) as T;
    case "change_marks":
      return listedMarks() as T;
    case "add_mark":
      marks.push({ id: nextMarkId++, at: Date.now(), name: String(args?.name ?? "").trim().slice(0, 60) });
      return listedMarks() as T;
    case "remove_mark": {
      const at = marks.findIndex((mark) => mark.id === Number(args?.id));
      if (at >= 0) {
        marks.splice(at, 1);
      }
      return listedMarks() as T;
    }
    case "templates": {
      const entity = args?.entity as string | undefined;
      return templateList.filter((t) => entity === undefined || t.entity === entity) as T;
    }
    case "save_template":
      return saveTemplate(String(args?.name ?? ""), ((args?.ids ?? []) as number[]).map(Number)) as T;
    case "delete_template": {
      const at = templateList.findIndex((t) => t.name === String(args?.name ?? ""));
      if (at >= 0) {
        templateList.splice(at, 1);
      }
      return [...templateList] as T;
    }
    case "plan_template":
      return planTemplate(String(args?.name ?? ""), Number(args?.uid)) as T;
    case "apply_template":
      return applyTemplate(String(args?.name ?? ""), Number(args?.uid)) as T;
    case "undo_since_mark": {
      const mark = marks.find((m) => m.id === Number(args?.id));
      if (!mark) {
        throw failure("app.noMark", `No mark ${String(args?.id)}`, { id: Number(args?.id) });
      }
      return undoChangeIds(changes.filter((c) => c.at > mark.at && c.undoable).map((c) => c.id)) as T;
    }
    case "undo_change":
      return undoChange(Number(args?.id)) as T;
    case "clear_history":
      changes.length = 0;
      marks.length = 0;
      redone.clear();
      // The undo notes of the changes are keyed by their ids, which start from 1 again.
      for (const notes of [staffUndo, tieUndo, clauseUndo, captainUndo]) {
        notes.clear();
      }
      return undefined as T;
    case "plan_mass_edit":
      return planMass(
        args?.entity as Entity,
        String(args?.query ?? ""),
        (args?.filters ?? {}) as MassFilters,
        (args?.operations ?? []) as MassOperation[],
        args?.uids as number[] | undefined,
      ) as T;
    case "apply_mass_edit":
      return applyMass(Number(args?.id)) as T;
    case "recipes":
      return RECIPES.map(({ key, entity, oldest }) => ({ key, entity, oldest })) as T;
    case "plan_recipe":
      return planRecipe(String(args?.recipe ?? ""), Number(args?.uid)) as T;
    case "apply_recipe":
      return applyRecipe(Number(args?.id)) as T;
    case "undo_batch":
      return undoMassBatch(Number(args?.batch)) as T;
    case "plan_club_move": {
      const terms = (args?.terms ?? {}) as MoveTerms;
      return planMove(Number(args?.uid), Number(args?.club), terms, args?.fee as number, args?.release as number) as T;
    }
    case "plan_arranged_transfer": {
      const terms = (args?.terms ?? {}) as MoveTerms;
      return planArranged(
        Number(args?.uid),
        Number(args?.club),
        terms,
        args?.fee as number,
        args?.sellOn as number,
        args?.profitShare as number,
      ) as T;
    }
    case "arrange_transfer": {
      const terms = (args?.terms ?? {}) as MoveTerms;
      return arrangePlayer(
        Number(args?.uid),
        Number(args?.club),
        terms,
        args?.fee as number,
        args?.sellOn as number,
        args?.profitShare as number,
      ) as T;
    }
    case "season_loan_end":
      return seasonLoanEnd(Number(args?.uid)) as T;
    case "plan_arranged_loan":
      return planLoan(Number(args?.uid), Number(args?.club), args?.loan as LoanRequest) as T;
    case "arrange_loan":
      return arrangeLoan(Number(args?.uid), Number(args?.club), args?.loan as LoanRequest) as T;
    case "move_player": {
      const terms = (args?.terms ?? {}) as MoveTerms;
      return movePlayer(Number(args?.uid), Number(args?.club), terms, args?.fee as number, args?.release as number) as T;
    }
    case "plan_loan_permanent":
      return planLoanPermanent(Number(args?.uid), (args?.terms ?? {}) as MoveTerms, args?.fee as number) as T;
    case "make_loan_permanent":
      return makeLoanPermanent(Number(args?.uid), (args?.terms ?? {}) as MoveTerms, args?.fee as number) as T;
    case "room_makers":
      return roomMakers(Number(args?.club)) as T;
    case "staff_jobs":
      return [...STAFF_JOBS] as T;
    case "plan_staff_move":
      return planStaffMove(
        Number(args?.uid),
        Number(args?.club),
        args?.job as number | undefined,
        (args?.terms ?? {}) as MoveTerms,
      ) as T;
    case "move_staff":
      return moveStaff(
        Number(args?.uid),
        Number(args?.club),
        args?.job as number | undefined,
        (args?.terms ?? {}) as MoveTerms,
      ) as T;
    case "change_staff_job":
      return changeStaffJob(Number(args?.uid), Number(args?.job), args?.team == null ? undefined : Number(args.team)) as T;
    case "plan_staff_release":
      return planStaffRelease(Number(args?.uid)) as T;
    case "release_staff":
      return releaseStaff(Number(args?.uid)) as T;
    case "club_staff":
      return clubStaffRows(Number(args?.club)) as T;
    case "release_club_staff":
      return releaseClubStaff(Number(args?.club)) as T;
    case "plan_club_staff_move":
      return planClubStaffMove(Number(args?.club), Number(args?.to)) as T;
    case "move_club_staff":
      return moveClubStaff(Number(args?.club), Number(args?.to)) as T;
    case "plan_club_swap":
      return planSwap(Number(args?.uid), Number(args?.other)) as T;
    case "plan_release":
      return planRelease(Number(args?.uid)) as T;
    case "release_player":
      return releasePlayer(Number(args?.uid)) as T;
    case "heal_player":
      return healPlayer(Number(args?.uid)) as T;
    case "lift_bans":
      return liftBans(Number(args?.uid)) as T;
    case "stadium_name":
      return stadiumNameRoom(Number(args?.club)) as T;
    case "rename_stadium":
      return renameStadium(Number(args?.club), String(args?.name ?? "")) as T;
    case "player_names":
      return playerNamesOf(Number(args?.uid)) as T;
    case "rename_player":
      return renamePlayer(
        Number(args?.uid),
        args?.kind as NameKind,
        args?.name === null || args?.name === undefined ? null : String(args.name),
      ) as T;
    case "staff_names":
      return staffNamesOf(Number(args?.uid)) as T;
    case "rename_staff":
      return renameStaff(
        Number(args?.uid),
        args?.kind as NameKind,
        args?.name === null || args?.name === undefined ? null : String(args.name),
      ) as T;
    case "change_clause":
      return changeClause(
        Number(args?.uid),
        Number(args?.index),
        args?.amount as number | undefined,
        args?.condition as number | undefined,
      ) as T;
    case "remove_clause":
      return removeClause(Number(args?.uid), Number(args?.index)) as T;
    case "add_release_clause":
      return addReleaseClause(Number(args?.uid), Number(args?.amount)) as T;
    case "keep_playing":
      return keepPlaying(Number(args?.uid)) as T;
    case "keep_working":
      return keepWorking(Number(args?.uid)) as T;
    case "change_tie":
      return changeTie(
        Number(args?.uid),
        Number(args?.index),
        args?.nation as number | undefined,
        args?.club as number | undefined,
        args?.rule as number | undefined,
      ) as T;
    case "remove_tie":
      return removeTie(Number(args?.uid), Number(args?.index)) as T;
    case "add_tie":
      return addTie(Number(args?.uid), args?.tie as TieKind, Number(args?.target), args?.rule as number | undefined) as T;
    case "homegrown_rules":
      return [...HOMEGROWN_RULES] as T;
    case "scouting_overview":
      return scoutingOverview({ players, clubs, ratings, women }) as T;
    case "scouting_suggest":
      return scoutingSuggest({ players, clubs, ratings, women }, (args?.request ?? {}) as ScoutRequest) as T;
    case "best_eleven":
      return bestEleven({ players, clubs, ratings, women }, args?.withUnavailable === true) as T;
    case "scouting_opportunities":
      return scoutingOpportunities({ players, clubs, ratings, women }, (args?.request ?? {}) as OpportunityRequest) as T;
    case "scouting_similar":
      return scoutingSimilar({ players, clubs, ratings, women }, (args?.request ?? {}) as SimilarRequest) as T;
    case "youth_intakes":
      return youthIntakes({ players, clubs, ratings, women }, (args?.club as number | null) ?? null, cityOf) as T;
    case "birth_cities":
      return BIRTH_CITIES as T;
    case "save_scout_report": {
      // Nothing is written in a browser: the report names the file a real save would have.
      const player = players.find((p) => p.uid === Number(args?.uid));
      const name = (player?.name ?? "player")
        .toLowerCase()
        .split(/[^\p{L}\p{N}]+/u)
        .filter(Boolean)
        .join("-");
      const folder = "C:\\Users\\you\\Documents\\FMLibreEditor\\Exports";
      const two = (n: number) => String(n).padStart(2, "0");
      const date = gameDate ? `-${gameDate.year}-${two(gameDate.month)}-${two(gameDate.day)}` : "";
      const file = `scout-report-${name}${date}.${args?.format === "pdf" ? "pdf" : "png"}`;
      const report: ExportReport = { path: `${folder}\\${file}`, file, folder, count: 1, skipped: 0 };
      return report as T;
    }
    case "club_squads":
      return clubSquads(Number(args?.uid)) as T;
    case "set_captain":
      return setCaptain(Number(args?.club), Number(args?.team), args?.role as CaptainRole, Number(args?.uid)) as T;
    case "team_action":
      return teamAction(Number(args?.club), Number(args?.team), args?.action as TeamAction) as T;
    case "batch_traits_team":
      return batchTraitsTeam(
        Number(args?.club),
        Number(args?.team),
        (args?.addTraits as number[]) ?? [],
        (args?.removeTraits as number[]) ?? [],
      ) as T;
    case "set_team_tactics":
      return setTeamTacticsMock(Number(args?.club), Number(args?.team), Number(args?.percent)) as T;
    case "national_team_action":
      return nationalTeamAction(Number(args?.uid), args?.action as TeamAction, optionalKind(args?.kind)) as T;
    case "freeze_national_team":
      return freezeNationalTeam(
        Number(args?.uid),
        optionalKind(args?.kind),
        args?.freeze as FreezeKind,
        Boolean(args?.frozen),
      ) as T;
    case "swap_players":
      return swapPlayers(Number(args?.uid), Number(args?.other)) as T;
    default:
      throw new Error(`No fixture for command "${command}"`);
  }
}
