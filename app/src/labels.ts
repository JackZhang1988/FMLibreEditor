// Text of the player, staff and club profiles and lists, as the components import it. The wording is in i18n/en.ts,
// i18n/tr.ts and i18n/es.ts (one shape, one file per language); this file hands out the language chosen at startup (see
// i18n/index.ts) under the names the components use. Keys of the game data map to the names FM uses; every other
// string of the panels is in `profileText` (those only the club panel has, in `clubProfileText`), and those of the
// player, staff and club lists in `playerListText`, `staffListText` and `clubListText`. Editing has `editText` (and
// `fieldLabel` for the names of the fields), the Changes view `changesText`, mass editing `massEditText`, comparing
// players `comparisonText`, moving a player to another club (or swapping him with one) `moveText`, releasing him
// `releaseText`, changing his names `renameText`, his nationalities and homegrown status `tieText`, a club's squad `squadText`, the sidebar and the connect panel `appText`, the status of the
// graphics packs `graphicsText`, new versions of the app `updateText`, and what one brings `whatsNewText`.
// A new language only has to provide a dictionary of the same shape (and be added to i18n/index.ts, with a flag in
// SettingsMenu.tsx).

import { formatNumber } from "./format";
import { intlLocale, strings } from "./i18n";
import type { Strings } from "./i18n/en";
import { ruleFieldLabel } from "./squadRules";
import type { CaptainRole, City, EditEntity, Nation, SubstitutionRule } from "./types";
import { wagePeriod } from "./wagePeriod";

export const ATTRIBUTE_LABELS = strings.attributes;

export type AttributeKey = keyof Strings["attributes"];

export const STAFF_ATTRIBUTE_LABELS = strings.staffAttributes;

export type StaffAttributeKey = keyof Strings["staffAttributes"];

export const PERSONALITY_LABELS = strings.personality;

export type PersonalityKey = keyof Strings["personality"];

/** The names of the personality types (see `personality.ts`). */
export const PERSONALITY_TYPE_LABELS = strings.personalityTypes;

export const POSITION_LABELS = strings.positions;

export type PositionKey = keyof Strings["positions"];

/** The abbreviation of a position by its key ("st" is "ST"); a key the table lacks is shown upper-cased. */
export function positionLabel(key: string): string {
  return labelIn(POSITION_LABELS, key) ?? key.toUpperCase();
}

export const CLUB_FACILITY_LABELS = strings.clubFacilities;

export const SUPPORTER_TRAIT_LABELS = strings.supporterTraits;

/** The kinds of supporters, in the order of the supporter-mix bar. */
export const SUPPORTER_MIX_LABELS = strings.supporterMix;

export type SupporterMixKey = keyof Strings["supporterMix"];

/** FM's job codes as stored in contracts, with their names. */
const JOB_LABELS: Partial<Record<number, string>> = strings.jobs;

export const profileText = strings.profile;

/** "Wage per week", "Wage per month" or "Wage per year", in the chosen wage period. */
export const wageLabel: string = strings.profile.wage[wagePeriod];

/** "£100,000 a week", "£433,333 a month" or "£5,200,000 a year", in the chosen wage period. */
export const wageWithPeriod = (amount: string): string => strings.profile.clauseWage[wagePeriod](amount);

/** "per week", "per month" or "per year", under a club's wage budget. */
export const wagePerPeriod: string = strings.clubProfile.perPeriod[wagePeriod];

/** "/wk", "/mo" or "/yr", after compact and scouting wage figures. */
export const wagePerPeriodShort: string = strings.scouting.perPeriod[wagePeriod];

/**
 * The name of a job code from a contract. An odd code above 1 is the player-coach variant of the
 * code below it. A person without a contract (`null`) has no job; codes the table does not know
 * are shown as they are.
 */
export function jobLabel(code: number | null): string {
  if (code === null) {
    return profileText.none;
  }
  const label = JOB_LABELS[code];
  if (label !== undefined) {
    return label;
  }
  const coach = code > 1 && code % 2 === 1 ? JOB_LABELS[code - 1] : undefined;
  return coach !== undefined ? profileText.playerCoach(coach) : profileText.unknownJob(code);
}

/** The names of the nations a nation field can be set to, by address, once they have been read (see `fieldTable`). */
const NATION_NAMES = new Map<number, string>();

/** Keeps the names of `nations`, for the nation field's select and for the change log. */
export function nameNations(nations: readonly Nation[]): void {
  for (const nation of nations) {
    NATION_NAMES.set(nation.address, nation.name);
  }
}

/** The names of the cities a city of birth was set to or from, by address, once they have been read (see `nameCities`). */
const CITY_NAMES = new Map<number, string>();

/** Keeps the names of `cities`, for the change log of the city of birth. */
export function nameCities(cities: readonly City[]): void {
  for (const city of cities) {
    CITY_NAMES.set(city.address, city.name);
  }
}

/**
 * How the codes of a field that holds codes from a list (see `EditField.choices`), or points at one of the game's
 * objects, are named, by the field's key.
 */
const CHOICE_NAMES = new Map<string, (code: number) => string>([
  ["contract.squad_status", profileText.squadStatusName],
  ["game_importance", (code) => strings.national.settings.gameImportance[code] ?? formatNumber(code)],
  ["state_of_development", (code) => strings.national.settings.stateOfDevelopment[code] ?? formatNumber(code)],
  ["nation", (address) => NATION_NAMES.get(address) ?? editText.unknownNation],
  ["city_of_birth", (address) => CITY_NAMES.get(address) ?? editText.unknownCity],
]);

/**
 * The name of `code`, a value of the field `key` that holds codes from a list; a field whose codes have no names
 * shows them as numbers. A code the game holds that the field does not offer is named the same way.
 */
export function choiceLabel(key: string, code: number): string {
  return CHOICE_NAMES.get(key)?.(code) ?? formatNumber(code);
}

/**
 * The jobs the staff list can be filtered by, one entry each, in the order of their names (as the language
 * sorts them). The odd codes (player-coaches) are left out: a filter on a coaching job finds them too. So is
 * "Player" (code 1), which is no job of a member of staff and, with the next code added, would match the coaches.
 */
export const JOB_FILTER_OPTIONS: readonly { code: number; label: string }[] = Object.keys(JOB_LABELS)
  .map(Number)
  .filter((code) => code > 1)
  .map((code) => ({ code, label: jobLabel(code) }))
  .sort((a, b) => a.label.localeCompare(b.label, intlLocale));

/** The player list: search, filter bar and columns. */
export const playerListText = strings.playerList;

/** The staff list. */
export const staffListText = strings.staffList;

/** The rows picked in the player and staff lists, and the menu of a row (see `ListBrowser`, `RowMenu`). */
export const listRowsText = strings.listRows;

/** The club profile: what the player and staff panels do not have. */
export const clubProfileText = strings.clubProfile;

/** A club's staff: the tab of its profile, and Release all staff with its dialog. */
export const clubStaffText = strings.clubStaff;

/** The club list, with the sidebar entry and the status-line count that go with it. */
export const clubListText = strings.clubList;

/** A club's league prize money, in its finances: what the league pays this season, and changing it. */
export const leaguePrizesText = strings.leaguePrizes;
/** A club's sponsorship deals, in its finances: each deal by its kind, what it pays and its term. */
export const sponsorshipsText = strings.sponsorships;
/** The Clubs tab's national teams: the list, the profile of a national team and why there may be none. */
export const nationalText = strings.national;
/** The Competitions tab: the competitions the game plays, and the squad rules of the one picked, season by season. */
export const competitionsText = strings.competitions;

export function substitutionRuleText(rule: SubstitutionRule): string {
  const { named, used, windows, extraTime } = rule;
  return competitionsText.substitutesCounts(formatNumber(named), formatNumber(used))
    + (windows === null ? "" : competitionsText.substitutesWindows(formatNumber(windows)))
    + (extraTime === null ? "" : competitionsText.substitutesExtraTime(formatNumber(extraTime)));
}

/**
 * The app around the lists: the sidebar (and the note at its foot, which depends on the connection, see
 * `ConnectionInfo.editable`), the status line and the connect panel.
 */
export const appText = strings.app;

/** The graphics packs the pictures come from: their status at the foot of the sidebar. */
export const graphicsText = strings.graphics;

/** New versions: the notice under the masthead and Check for updates at the foot of the window. */
export const updateText = strings.update;

/** The note that asks for a star on GitHub, once, in the top right corner (see `StarRequest.tsx`). */
export const starText = strings.star;

/** A version of the game the editor was not checked with, or whose data did not check out: the notice about it. */
export const compatibilityText = strings.compatibility;

/** What each of the checks the editor makes before it writes is about, as the notice and the errors name them. */
export const CHECK_NAMES = strings.checks;

/** Copy diagnostics: the report for a bug report, at the foot of the window and in the notice under the masthead. */
export const diagnosticsText = strings.diagnostics;

/** Editing a person or a club: the Edit button, the inputs, and the footer under the profile. */
export const editText = strings.edit;

/** The Changes view: what was written to the game this session. */
export const changesText = strings.changes;

/** Mass editing: the button in the toolbar of a list and the dialog it opens. */
export const massEditText = strings.massEdit;

/** Exporting players to a file: the button and the dialog. */
export const exportText = strings.export;

/** Comparing players: the button in a profile, the tray under the player list and the dialog. */
export const comparisonText = strings.comparison;

/** Moving a player to another club, or swapping him with one: the button in his profile and the dialog it opens. */
export const moveText = strings.move;

/**
 * Releasing a player or a member of staff from their club: the button beside Transfer in the profile and the dialog it
 * opens.
 */
export const releaseText = strings.release;

/** Changing a player's names: the button beside Release in his profile and the dialog it opens. */
export const renameText = strings.rename;

/** Recalling a player from his loan: the dialog the Recall button in his profile opens. */
export const recallText = strings.recall;

/** Making a player's loan permanent: the dialog the Make permanent button in his profile opens. */
export const permanentText = strings.permanent;

/** A player's secondary nationalities and homegrown status: the group in his profile and its dialog. */
export const tieText = strings.ties;

/** A contract's bonuses and clauses: the button under them in the profile and its dialog. */
export const clauseText = strings.clauses;

/**
 * The name of one of a nation's teams by the game's code for its kind ("Under 21"), as the game's national team screens
 * name it; a kind the editor has no name for is named by its code ("Type 33").
 */
export function nationalTeamLabel(kind: number): string {
  return nationalText.teamKinds[kind] ?? nationalText.teamType(kind);
}

/** A club's squad: the tab of its profile with its teams' players, the actions on a team and the captains. */
export const squadText = strings.squad;

/** Batch traits dialog: the dialog that adds or removes preferred moves for a squad. */
export const batchTraitsText = strings.batchTraits;

/** The kind of team the game calls a B team (see `ClubTeam.kind`). */
const B_TEAM_KIND = 3;

/** What names a team: its place in the club's list, and where it is known the kind and age limit the game gives it. */
export interface TeamId {
  index: number;
  kind?: number;
  ageLimit?: number | null;
  /** For a linked team (see `ClubTeam`), the name of the club it belongs to. */
  linkedClub?: string | null;
}

/**
 * The name of a club's team as its squad screen shows it: the first team, a team by its age limit ("U21"), a B team,
 * and any other by its place in the club's list ("Team 3"). Where only the place is known, as in the Changes view, a
 * team other than the first is named by it alone. A linked team goes by its club's name ("FC Nürnberg II"), with the
 * team's own after it where it is not that club's first.
 */
export function teamLabel({ index, kind, ageLimit, linkedClub }: TeamId): string {
  if (linkedClub) {
    return index === 0 ? linkedClub : `${linkedClub} · ${teamLabel({ index, kind, ageLimit })}`;
  }
  if (index === 0) {
    return squadText.teams.first;
  }
  if (ageLimit !== undefined && ageLimit !== null) {
    return squadText.teams.age(ageLimit);
  }
  return kind === B_TEAM_KIND ? squadText.teams.b : squadText.teams.other(index + 1);
}

/**
 * What a captaincy that swapped the two captains says about the other player: `from` held `role`, which the new holder
 * has taken, and now holds the role the new holder left. When nobody held `role` (`from` is null) that one is empty now.
 */
export function swapNote(role: CaptainRole, from: string | null): string {
  if (role === "captain") {
    return from === null ? squadText.noViceCaptain : squadText.nowViceCaptain(from);
  }
  return from === null ? squadText.noCaptain : squadText.nowCaptain(from);
}

const asText = (value: number | string) => (typeof value === "number" ? formatNumber(value) : value);

/**
 * "17 → 20": a value before and after a change, as shown. A number gets the reader's thousands separators; text,
 * such as a date or an amount of money already written out (see `valueText` in editDraft.ts), is used as it is.
 */
export const valueChange = (from: number | string, to: number | string) => `${asText(from)} → ${asText(to)}`;

/** The text of `table` for `key`; nothing for a key the table lacks, however it is spelled (e.g. "constructor"). */
function labelIn(table: object, key: string): string | undefined {
  return Object.prototype.hasOwnProperty.call(table, key) ? (table as Record<string, string>)[key] : undefined;
}

/** The names of the fields that are not attributes, personality or positions, by key. */
const FIELD_LABELS: Readonly<Record<string, string>> = strings.fields;

/**
 * The name of an editable field, from the key `edit_fields` gives it ("current_ability", "attribute.finishing",
 * "position.st", "contract.wage", "finance.balance", …). A key it does not know is returned as it is.
 */
export function fieldLabel(entity: EditEntity, key: string): string {
  if (key === "contract.wage") {
    return wageLabel;
  }
  const fixed = labelIn(FIELD_LABELS, key);
  if (fixed !== undefined) {
    return fixed;
  }
  const [group, name = ""] = key.split(".");
  switch (group) {
    case "attribute":
      return labelIn(entity === "staff" ? STAFF_ATTRIBUTE_LABELS : ATTRIBUTE_LABELS, name) ?? key;
    case "personality":
      return labelIn(PERSONALITY_LABELS, name) ?? key;
    case "trait":
      return profileText.traitName(Number(name));
    case "position": {
      const position = labelIn(POSITION_LABELS, name);
      return position === undefined ? key : editText.positionRating(position);
    }
    case "prize": {
      // A final position's amount: `prize.place.3`; the amounts per match have labels of their own.
      const place = Number(key.split(".")[2]);
      return name === "place" && Number.isInteger(place) ? strings.leaguePrizes.placeField(place) : key;
    }
    case "substitutes":
      return competitionsText.substitutes;
    case "rule":
      // A competition's squad rule: `rule.current.all_foreign_players_in_squad`.
      return entity === "competition" ? ruleFieldLabel(key) : key;
    case "team": {
      // A national team's other teams: "team.10.reputation" is the reputation of its under-21s.
      const kind = Number(name);
      return entity === "nationalTeam" && Number.isInteger(kind) && key.endsWith(".reputation")
        ? nationalText.teamReputation(nationalTeamLabel(kind))
        : key;
    }
    default:
      return key;
  }
}

export const scoutingText = strings.scouting;

/** "My club", the page the app opens on (see `MyClub`). */
export const homeText = strings.home;

/** Recipes: ready-made sets of changes to one player or one club (see `RecipeMenu`). */
export const recipeText = strings.recipes;

/** A player's development: the Development tab of his profile, the note under his abilities, a squad's changes. */
export const progressText = strings.progress;

/** Development speed: the select in the Development tab, a squad and a national team (see `DevelopmentSpeed`). */
export const developmentText = strings.development;

/** The command palette and the keyboard shortcuts (see `CommandPalette` and `shortcuts.ts`). */
export const paletteText = strings.palette;

/** What a version brings, told once after an update (see `WhatsNewDialog`). */
export const whatsNewText = strings.whatsNew;

/** The career the game has loaded: the notice about its save file, the Career dialog and the frozen notice's buttons. */
export const careerText = strings.career;

/** The Appearance dialog: the interface scale, the table density, the attribute colours and the club's accent. */
export const appearanceText = strings.appearance;

/** The tabs of the profiles, the full-window button, the Overview's digest and the History tab (see `ProfileTabs`). */
export const profileTabsText = strings.profileTabs;
export const openProfilesText = strings.openProfiles;
