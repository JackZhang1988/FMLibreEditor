// Editing: the Rust commands that change the game, and how stored values are shown.

import { call } from "./api";
import { converts, toPounds, toShown } from "./currency";
import type {
  ApplyReport,
  ArrangedPreview,
  LoanPreview,
  LoanRequest,
  BatchUndo,
  CaptainRole,
  Scouted,
  ScoutingOverview,
  ScoutRequest,
  ClubName,
  ClubStaffRow,
  ClubSummary,
  KeptLists,
  PlayerSummary,
  StaffSummary,
  ClubTeam,
  CompetitionRulesRead,
  CompetitionRulesSet,
  SubstitutesRead,
  EditField,
  EditEntity,
  Entity,
  FieldEdit,
  FieldValues,
  FmDate,
  FreezeKind,
  InjuryKind,
  LoggedChange,
  MarkInfo,
  MassFilters,
  MassOperation,
  MassPreview,
  MassReport,
  MatchDay,
  NextMatch,
  RecipeInfo,
  RecipePreview,
  MovePreview,
  MoveTerms,
  NameKind,
  Nation,
  NationDevelopment,
  NationalProfile,
  NationalStatus,
  NationalTeamAction,
  PersonNames,
  RoomMaker,
  RuleInput,
  StadiumName,
  TeamAction,
  TeamFreeze,
  TeamReport,
  Template,
  TemplatePlan,
  TieKind,
} from "./types";

/** The career's favourites and the profiles it opened last; empty lists for a save with no human manager. */
export const keptLists = () => call<KeptLists>("kept_lists");

/** Makes a player, member of staff or club a favourite of the career (`on`), or takes it out; the lists now. */
export const setFavourite = (kind: Entity, uid: number, on: boolean) =>
  call<KeptLists>("set_favourite", { kind, uid, on });

/** Notes a profile as the one of its kind opened last; the lists now. */
export const noteOpenedProfile = (kind: Entity, uid: number) => call<KeptLists>("note_opened", { kind, uid });

/** The list rows of the players, staff or clubs with these UIDs, in that order; any the game no longer has left out. */
export const playersByUid = (uids: number[]) => call<PlayerSummary[]>("players_by_uid", { uids });
export const staffByUid = (uids: number[]) => call<StaffSummary[]>("staff_by_uid", { uids });
export const clubsByUid = (uids: number[]) => call<ClubSummary[]>("clubs_by_uid", { uids });

/** The fields of players or of staff the editor can change, in display order. */
export const editFields = (entity: EditEntity) => call<EditField[]>("edit_fields", { entity });

/**
 * The squad rules of every competition that has some, this season's and next season's, or why this version of the game
 * shows none. The first time, and with `again`, the editor reads them from the game, which takes a few seconds; after
 * that it gives them as read then, with the changes it made since.
 */
export const competitionRules = (again: boolean) => call<CompetitionRulesRead>("competition_rules", { again });

/** The substitution rules of started competitions, read together after the squad rules. */
export const competitionSubstitutes = (again: boolean) =>
  call<SubstitutesRead>("competition_substitutes", { again });

export const setCompetitionSubstitutes = (uid: number, rule: number) =>
  call<LoggedChange | null>("set_competition_substitutes", { uid, rule });

/**
 * Sets squad rules of the competition `competition`, each as its list showed it, and logs each rule changed (in one
 * batch when there are more), which Undo in Changes puts back.
 */
export const setCompetitionRules = (competition: number, changes: RuleInput[]) =>
  call<CompetitionRulesSet>("set_competition_rules", { competition, changes });

/**
 * Brings the player `uid` back from his loan: it now ends on the game's date, its last day, and he is back at his club
 * the next day. Logged like a change of `loan.expires`, which Undo in Changes puts back; null when
 * the loan ends then already.
 */
export const recallLoan = (uid: number) => call<LoggedChange | null>("recall_loan", { uid });

/** Freezes the money of the club `club`, or unfreezes it; the clubs whose money is frozen now. */
export const freezeMoney = (club: number, frozen: boolean) => call<number[]>("freeze_money", { club, frozen });

/** The clubs whose money is frozen: while the app is connected, their balance does not go down. */
export const frozenClubs = () => call<number[]>("frozen_clubs");

/** Freezes the attributes of the player `uid`, or unfreezes them; the players whose attributes are frozen now. */
export const freezeAttributes = (uid: number, frozen: boolean) => call<number[]>("freeze_attributes", { uid, frozen });

/** The players whose attributes are frozen: while the app is connected, they do not get worse. */
export const frozenPlayers = () => call<number[]>("frozen_players");

/**
 * The development pace of each of the players `uids` that the app paces, by UID, in hundredths of a point of current
 * ability a month; the others develop at the game's pace.
 */
export const developmentSpeeds = (uids: number[]) => call<Record<string, number>>("development_speeds", { uids });

/**
 * Gives the players `uids` the development pace `speed`, in hundredths of a point a month (0: the game's own pace):
 * while the app is connected, each has at least as much current ability as a line rising by it says, up to his
 * potential; what the game gives counts towards it. How many have it now.
 */
export const setDevelopmentSpeed = (uids: number[], speed: number) =>
  call<number>("set_development_speed", { uids, speed });

/** Paces the player `uid` so that he has `ability` current ability on the day `by`; the pace it set. */
export const setDevelopmentTarget = (uid: number, ability: number, by: FmDate) =>
  call<number>("set_development_target", { uid, ability, by });

/** How the players of the nation `nation` (its UID) develop, the women's or the men's. */
export const nationDevelopment = (nation: number, women: boolean) =>
  call<NationDevelopment>("nation_development", { nation, women });

/** Gives every player of the nation `nation`, the women's or the men's, the development pace `speed` (see above). */
export const setNationDevelopmentSpeed = (nation: number, women: boolean, speed: number) =>
  call<number>("set_nation_development_speed", { nation, women, speed });

/** Freezes the attributes of the member of staff `id`, or unfreezes them; the staff whose attributes are frozen now. */
export const freezeStaffAttributes = (id: number, frozen: boolean) =>
  call<number[]>("freeze_staff_attributes", { id, frozen });

/** The members of staff whose attributes are frozen: while the app is connected, they do not get worse. */
export const frozenStaff = () => call<number[]>("frozen_staff");

/**
 * Freezes the energy and match sharpness of the player `uid`, or unfreezes them; the players whose energy and match
 * sharpness are frozen now.
 */
export const freezeFitness = (uid: number, frozen: boolean) => call<number[]>("freeze_fitness", { uid, frozen });

/** The players whose energy and match sharpness are frozen: while the app is connected, they do not go down. */
export const frozenFitness = () => call<number[]>("frozen_fitness");

/**
 * Freezes the position ratings of the player `uid`, or unfreezes them; the players whose positions are frozen now.
 */
export const freezePositions = (uid: number, frozen: boolean) =>
  call<number[]>("freeze_positions", { uid, frozen });

/** The players whose position ratings are frozen: while the app is connected, they stay as they are. */
export const frozenPositions = () => call<number[]>("frozen_positions");

/**
 * Freezes what `kind` names for every player of the team `team` of the club `club`, those out on loan too, or
 * unfreezes it. Refused at once while those fields may not be written; a player who cannot be frozen is in `failed`.
 */
export const freezeTeam = (club: number, team: number, kind: FreezeKind, frozen: boolean) =>
  call<TeamFreeze>("freeze_team", { club, team, kind, frozen });

/**
 * Gives every attribute of every player of the team its best until the game's day is over, when the app puts each back
 * as it was; with `on` false, puts back those of its boosted players now.
 */
export const boostTeam = (club: number, team: number, on: boolean) =>
  call<TeamFreeze>("boost_team", { club, team, on });

/**
 * Whether the team plays a match on the game's day, which a boost waits for, and the next day it plays one. The first
 * question on a day of the game reads all of the game's memory once, a second or two.
 */
export const matchDay = (club: number, team: number) => call<MatchDay>("match_day", { club, team });

/**
 * The team's next match, on the game's day or after it, and its opponent; null when the game has arranged it none.
 * Read as `matchDay` is.
 */
export const nextMatch = (club: number, team: number) => call<NextMatch | null>("next_match", { club, team });

/**
 * Sets every attribute of the player `uid` to its best: 20, and 1 for injury proneness and dirtiness. The changes are
 * logged as one batch, undone with `undoBatch`; `applied` counts them.
 */
export const maxAttributes = (uid: number) => call<MassReport>("max_attributes", { uid });

/**
 * Sets every attribute of the member of staff `id` to its best: 20. The changes are logged as one batch, undone with
 * `undoBatch`; `applied` counts them.
 */
export const maxStaffAttributes = (id: number) => call<MassReport>("max_staff_attributes", { id });

/** The nations of the people in the lists, by name: what a nation field can be set to. */
export const listNations = () => call<Nation[]>("list_nations");

/** Every editable field of one player or member of staff, as stored, read from the game now. */
export const readValues = (entity: EditEntity, uid: number) => call<FieldValues>("read_values", { entity, uid });

/** Writes `edits` (values as stored). Each one is checked and written on its own; refused ones change nothing. */
export const applyEdits = (entity: EditEntity, uid: number, edits: FieldEdit[]) =>
  call<ApplyReport>("apply_edits", { entity, uid, edits });

/**
 * Makes the contract of the player or member of staff `uid` run `years` longer (1 to 50): the day it ends moves on by
 * as many years, 29 February to 28 February in a year without one. Logged like an edit of `contract.expires`, which
 * Undo in Changes takes back; refused for a contract with no end.
 */
export const extendContract = (entity: Entity, uid: number, years: number) =>
  call<LoggedChange>("extend_contract", { entity, uid, years });

/** Every change written to the career the game has loaded, this connection's and the earlier ones, newest first. */
export const changeLog = () => call<LoggedChange[]>("change_log");

/** Writes back the old value of a logged change; fails if the game has changed the value since. */
export const undoChange = (id: number) => call<LoggedChange>("undo_change", { id });

/**
 * Forgets the history of the career the game has loaded, this connection's changes with it: the list is empty
 * afterwards, while every change stays in the game.
 */
export const clearHistory = () => call<void>("clear_history");

/** The whole percentage the game shows (0–100) for a stored one (0–10000), for a profile that has no field table. */
export const wholePercent = (stored: number): number => Math.floor((stored + 50) / 100);

/**
 * The value the game shows for a stored one: attributes are stored 0–100 and shown 1–20, percentages are stored
 * 0–10000 and shown 0–100, and money is stored in pounds and shown in the chosen currency (see `currency.ts`). A
 * blank, such as an asking price that is not set, is shown as it is stored.
 */
export function shownValue(field: EditField, stored: number): number {
  if (field.kind === "i32") {
    return stored === field.blank ? stored : toShown(stored);
  }
  switch (field.scale) {
    case "attribute":
      return Math.min(20, Math.max(1, Math.floor((stored + 2) / 5)));
    case "percent":
      return wholePercent(stored);
    default:
      return stored;
  }
}

/**
 * Whether `field` is stored otherwise than it is shown, as attributes, percentages and money in another currency than
 * pounds are: what is shown is rounded or converted, so a list of changes has the values as stored in a hover text.
 * False for a field the table lacks.
 */
export const isStoredFiner = (field: EditField | undefined): boolean =>
  field !== undefined && (field.scale !== "plain" || (field.kind === "i32" && converts));

/**
 * The stored value to write for a value typed as shown: the middle of the stored values the game shows as it; for
 * money, the nearest whole pound.
 */
export function storedValue(field: EditField, shown: number): number {
  if (field.kind === "i32") {
    return shown === field.blank ? shown : toPounds(shown);
  }
  switch (field.scale) {
    case "attribute":
      return shown * 5;
    case "percent":
      return shown * 100;
    default:
      return shown;
  }
}

/** The values an input for `field` takes, as shown. */
export function shownRange(field: EditField): { min: number; max: number } {
  return { min: shownValue(field, field.min), max: shownValue(field, field.max) };
}

/**
 * The edit to send when the input of `field` holds `shown`, given the stored value it started from: null when
 * the game would show the same value as before, so an attribute's stored value is not rounded for nothing.
 */
export function editFor(field: EditField, stored: number, shown: number): FieldEdit | null {
  return shownValue(field, stored) === shown ? null : { field: field.key, value: storedValue(field, shown) };
}

/** The date a stored date value (a number like 20290630) stands for; null for 0 or anything that is not a date. */
export function dateFromNumber(value: number): FmDate | null {
  const year = Math.floor(value / 10_000);
  const month = Math.floor(value / 100) % 100;
  const day = value % 100;
  const days = new Date(Date.UTC(year, month, 0)).getUTCDate(); // days in that month
  return value > 0 && month >= 1 && month <= 12 && day >= 1 && day <= days ? { year, month, day } : null;
}

/** The stored value of a date: a number like 20290630. */
export const numberFromDate = (date: FmDate): number => date.year * 10_000 + date.month * 100 + date.day;

/**
 * The same day `years` later (earlier, for a negative count), as the editor moves a contract's end: 29 February is
 * 28 February in a year without one.
 */
export function plusYears(date: FmDate, years: number): FmDate {
  const year = date.year + years;
  const days = new Date(Date.UTC(year, date.month, 0)).getUTCDate(); // days in that month
  return { year, month: date.month, day: Math.min(date.day, days) };
}

/** A stored date value as a date input holds it (`YYYY-MM-DD`); "" for 0 or anything that is not a date. */
export function isoFromNumber(value: number): string {
  const date = dateFromNumber(value);
  const pad = (n: number, width = 2) => String(n).padStart(width, "0");
  return date ? `${pad(date.year, 4)}-${pad(date.month)}-${pad(date.day)}` : "";
}

/** The stored date value of a date input's `YYYY-MM-DD`; null until it holds a whole, real date. */
export function numberFromIso(text: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text.trim());
  if (!match) {
    return null;
  }
  const value = Number(match[1]) * 10_000 + Number(match[2]) * 100 + Number(match[3]);
  return dateFromNumber(value) ? value : null;
}

/**
 * Works out a mass edit: `operations` on every player, member of staff or club that `query` and the entity's
 * filter in `filters` select, from the values the game holds now; with `uids`, only those of them with these UIDs (the
 * rows picked or in view in the list). Nothing is written until `applyMassEdit`.
 */
export const planMassEdit = (
  entity: Entity,
  query: string,
  filters: MassFilters,
  operations: MassOperation[],
  uids?: readonly number[],
) => call<MassPreview>("plan_mass_edit", { entity, query, filters, operations, uids });

/** Writes the mass edit previewed as `id`, exactly as shown; each change only if the value is still the one previewed. */
export const applyMassEdit = (id: number) => call<MassReport>("apply_mass_edit", { id });

/** The recipes there are, in the order to offer them. They never change while the app runs, so they are asked once. */
let recipeList: Promise<RecipeInfo[]> | null = null;
export function recipes(): Promise<RecipeInfo[]> {
  if (recipeList === null) {
    const asked = call<RecipeInfo[]>("recipes");
    recipeList = asked;
    // A failed call is not kept: the next one asks again.
    asked.catch(() => {
      if (recipeList === asked) {
        recipeList = null;
      }
    });
  }
  return recipeList;
}

/**
 * Works out the recipe `recipe` for the player or club `uid` from the values the game holds now. Nothing is written
 * until `applyRecipe`; a recipe that is not for him (a wonderkid older than 21) is refused, and the error says why.
 */
export const planRecipe = (recipe: string, uid: number) => call<RecipePreview>("plan_recipe", { recipe, uid });

/** Writes the recipe previewed as `id`, exactly as shown, as one batch that `undoBatch` takes back. */
export const applyRecipe = (id: number) => call<MassReport>("apply_recipe", { id });

/** Undoes every change of a mass edit that is not undone yet. */
export const undoBatch = (batch: number) => call<BatchUndo>("undo_batch", { batch });

/** Gives the logged change `id` the user's note about it; an empty note takes it away. */
export const noteChange = (id: number, note: string) => call<LoggedChange>("note_change", { id, note });

/** Undoes the logged changes `ids` that are not undone yet, as one undo of a mass edit does. */
export const undoChanges = (ids: number[]) => call<BatchUndo>("undo_changes", { ids });

/** Writes the value of the undone change `id` again, logged as a new change. */
export const redoChange = (id: number) => call<LoggedChange>("redo_change", { id });

/** The marks the user put in the history of the career the game has loaded, newest first. */
export const changeMarks = () => call<MarkInfo[]>("change_marks");

/** Puts a mark named `name` in the history now; the marks after it, newest first. */
export const addMark = (name: string) => call<MarkInfo[]>("add_mark", { name });

/** Takes the mark `id` away; the marks left, newest first. */
export const removeMark = (id: number) => call<MarkInfo[]>("remove_mark", { id });

/** Undoes what the editor wrote since the mark `id` and can still be undone. */
export const undoSinceMark = (id: number) => call<BatchUndo>("undo_since_mark", { id });

/** The templates the user made, of one kind of thing when `entity` is given. */
export const templates = (entity?: "player" | "staff" | "club") =>
  call<Template[]>("templates", entity === undefined ? {} : { entity });

/** Makes a template named `name` of the values of the logged changes `ids`; the templates after it. */
export const saveTemplate = (name: string, ids: number[]) => call<Template[]>("save_template", { name, ids });

/** Deletes the template `name`; the templates left. */
export const deleteTemplate = (name: string) => call<Template[]>("delete_template", { name });

/** What writing the template `name` to `uid` would do, from the values the game holds now. Nothing is written. */
export const planTemplate = (name: string, uid: number) => call<TemplatePlan>("plan_template", { name, uid });

/** Writes the template `name` to `uid`, each value as a change of its own. */
export const applyTemplate = (name: string, uid: number) => call<ApplyReport>("apply_template", { name, uid });

/**
 * Checks that the player `uid` can move to the club `club` on `terms`, and names both clubs. Nothing is written;
 * when he cannot move, the error says why (a loan, a club a human manager runs, a squad list with no room, ...).
 * With `release`, that player of the club (one of `roomMakers`) is released to make room for him.
 */
export const planClubMove = (uid: number, club: number, terms: MoveTerms, fee?: number, release?: number) =>
  call<MovePreview>("plan_club_move", { uid, club, terms, fee, release });

/**
 * The players of the club's senior team that a move to it can release to make room in its full squad list, the one
 * to suggest first: neither injured nor a captain, then the weakest.
 */
export const roomMakers = (club: number) => call<RoomMaker[]>("room_makers", { club });

/**
 * Checks that the loan of the player `uid` can be made permanent on `terms`, the club he is on loan to paying his own
 * one `fee` pounds if given, and names the clubs (`from` his own, `to` the one he stays at). Nothing is written.
 */
export const planLoanPermanent = (uid: number, terms: MoveTerms, fee?: number) =>
  call<MovePreview>("plan_loan_permanent", { uid, terms, fee });

/**
 * Makes the loan of the player `uid` permanent: he stays where he plays, now under contract with the club he was on
 * loan to, and leaves his own. Logged as a move between the two clubs, which one undo takes back.
 */
export const makeLoanPermanent = (uid: number, terms: MoveTerms, fee?: number) =>
  call<LoggedChange>("make_loan_permanent", { uid, terms, fee });

/**
 * Checks that the player `uid` can be released from his club, and names it. Nothing is written; when he cannot be
 * released, the error says why (a loan, a club a human manager runs, ...).
 */
export const planRelease = (uid: number) => call<ClubName>("plan_release", { uid });

/**
 * Releases the player from his club, which leaves him a free agent: logged as a change of his `club` to 0, and undone
 * like a move.
 */
export const releasePlayer = (uid: number) => call<LoggedChange>("release_player", { uid });

/**
 * Points the player's tie `index` at another nation or club (by UID), and gives a training another homegrown rule;
 * what is left out stays. Logged and undone like any change.
 */
export const changeTie = (uid: number, index: number, change: { nation?: number; club?: number; rule?: number }) =>
  call<LoggedChange>("change_tie", { uid, index, ...change });

/**
 * Gives the clause `index` of the player's contract another amount (pounds) or condition; what is left out stays, and
 * only what the clause has can be changed. Logged and undone like any change.
 */
export const changeClause = (uid: number, index: number, change: { amount?: number; condition?: number }) =>
  call<LoggedChange>("change_clause", { uid, index, ...change });

/** Takes the clause `index` out of the player's contract. Logged and undone like any change. */
export const removeClause = (uid: number, index: number) => call<LoggedChange>("remove_clause", { uid, index });

/**
 * Gives the player's contract, which has none, a release clause of `amount` pounds, where its list has room (see
 * `PlayerDetails.clauseRoom`). Logged and undone like any change.
 */
export const addReleaseClause = (uid: number, amount: number) =>
  call<LoggedChange>("add_release_clause", { uid, amount });

/** Takes the player's tie `index` out of his list. Logged and undone like any change. */
export const removeTie = (uid: number, index: number) => call<LoggedChange>("remove_tie", { uid, index });

/**
 * Gives the player a tie to the nation or club with the UID `target`, under the homegrown rule `rule` for a training:
 * where his list has no room, the app grows it (see `PlayerDetails.tiesGrow`). Logged and undone like any change.
 */
export const addTie = (uid: number, tie: TieKind, target: number, rule?: number) =>
  call<LoggedChange>("add_tie", { uid, tie, target, rule });

/** The homegrown rules `changeTie` and `addTie` write, by the game's code. */
export const homegrownRules = () => call<number[]>("homegrown_rules");

/**
 * Checks that the member of staff can move to the club, as `job` (a contract code) if given, else in his own job, and
 * names the clubs; the error says why he cannot. One who has no club is signed, as `job`, on a contract the app makes
 * on `terms`, which the answer says (`MovePreview.staffContract`).
 */
export const planStaffMove = (uid: number, club: number, job?: number, terms?: MoveTerms) =>
  call<MovePreview>("plan_staff_move", { uid, club, job, terms });

/**
 * Moves the member of staff to the club, as `job` if given (else in the departments he works in), or signs one who has
 * no club as `job` on `terms`; logged and undone like any change.
 */
export const moveStaff = (uid: number, club: number, job?: number, terms?: MoveTerms) =>
  call<LoggedChange>("move_staff", { uid, club, job, terms });

/** Gives the member of staff another job at his club (a contract code); logged and undone like any change. */
export const changeStaffJob = (uid: number, job: number, team?: number) =>
  call<LoggedChange>("change_staff_job", { uid, job, team });

/** Jobs the game uses at youth and reserve teams (see youth_staff_job in staff_move.rs). */
export const youthStaffJob = (job: number) => [16, 2, 20, 34, 26, 12, 48, 60, 46].includes(job);

/**
 * Checks that the member of staff `uid` can be released from his club, and names it. Nothing is written; when he
 * cannot be released, the error says why (the human manager, the board, a player-coach, ...).
 */
export const planStaffRelease = (uid: number) => call<ClubName>("plan_staff_release", { uid });

/**
 * Releases the member of staff from his club at once: no club and no contract, as the game's own staff without a club.
 * Logged as a change of his `club` to 0, which one undo takes back.
 */
export const releaseStaff = (uid: number) => call<LoggedChange>("release_staff", { uid });

/** The staff of the club `club`, each with why Release all staff would leave them there (none for one it releases). */
export const clubStaff = (club: number) => call<ClubStaffRow[]>("club_staff", { club });

/**
 * Releases every member of staff of the club that can be released (not the human manager or the board), logged as one
 * batch, undone with `undoBatch`; `applied` counts them, `failed` the releases the game refused.
 */
export const releaseClubStaff = (club: number) => call<MassReport>("release_club_staff", { club });

/**
 * The staff of the club `club` as moving all of them to the club `to` would leave them, each with why they would stay
 * (none for one who moves): you, the board, a director of football or a manager whose place at `to` is taken, ...
 * Nothing is written; refused as a whole for the same club, or a men's and a women's club.
 */
export const planClubStaffMove = (club: number, to: number) =>
  call<ClubStaffRow[]>("plan_club_staff_move", { club, to });

/**
 * Moves every member of staff of the club that can be moved to the club `to`, each in their own job and on their
 * contract, logged as one batch, undone with `undoBatch`; `applied` counts them, `failed` the moves the game refused.
 */
export const moveClubStaff = (club: number, to: number) => call<MassReport>("move_club_staff", { club, to });

/** The jobs `changeStaffJob` gives, and a move or signing of staff can, by contract code. */
export const staffJobs = () => call<number[]>("staff_jobs");

/** `staffJobs`, asked once: they do not change during a connection. A failure is asked again the next time. */
let offeredJobs: Promise<number[]> | null = null;
export const offeredStaffJobs = (): Promise<number[]> =>
  (offeredJobs ??= staffJobs().catch((e: unknown) => {
    offeredJobs = null;
    throw e;
  }));

/**
 * Moves the player to the senior team of the club on `terms`; the move is logged and undone like any change. With
 * `release`, that player of the club is released in the same move, to make room: one change, undone as one.
 */
export const movePlayer = (uid: number, club: number, terms: MoveTerms, fee?: number, release?: number) =>
  call<LoggedChange>("move_player", { uid, club, terms, fee, release });

/**
 * Checks that the transfer of the player `uid` to the club `club` can be arranged for the game to make the next day, for
 * `fee` pounds, on `terms`, and says what it would be. Nothing is written; when it cannot, the error says why. The
 * first time it looks for the game's transfers, which takes a few seconds.
 */
export const planArrangedTransfer = (uid: number, club: number, terms: MoveTerms, fee?: number, sellOn?: number, profitShare?: number) =>
  call<ArrangedPreview>("plan_arranged_transfer", { uid, club, terms, fee, sellOn, profitShare });

/**
 * Arranges the transfer for the game to make the next day: on that day the game moves him, writes the move into his
 * history (the season's row with his old club kept, the fee with the new one) and pays the fee. Logged as a change of
 * his club with `moved.arranged`; one undo takes it back until the day.
 */
export const arrangeTransfer = (uid: number, club: number, terms: MoveTerms, fee?: number, sellOn?: number, profitShare?: number) =>
  call<LoggedChange>("arrange_transfer", { uid, club, terms, fee, sellOn, profitShare });

/**
 * The last day of a loan of the player `uid` agreed now until the end of the season, as a number like 20280629: 29
 * June at least a month away, no later than his contract runs; null without an in-game date.
 */
export const seasonLoanEnd = (uid: number) => call<number | null>("season_loan_end", { uid });

/**
 * Checks that the loan of the player `uid` to the club `club` can be arranged for the game to make the next day, on
 * the terms `loan`, and says what it would be. Nothing is written; when it cannot, the error says why.
 */
export const planArrangedLoan = (uid: number, club: number, loan: LoanRequest) =>
  call<LoanPreview>("plan_arranged_loan", { uid, club, loan });

/**
 * Arranges the loan for the game to make the next day: on that day the game sends him to the club, on loan from his
 * own, as it makes its own loans, and his history shows it. Logged as a change of his club with `moved.arranged` and
 * `moved.loanUntil`; one undo takes it back until the day.
 */
export const arrangeLoan = (uid: number, club: number, loan: LoanRequest) =>
  call<LoggedChange>("arrange_loan", { uid, club, loan });

/**
 * Checks that the players `uid` and `other` can swap clubs, each joining the other's senior team on his own contract,
 * and names the clubs (`from` is the club of `uid`). Nothing is written; when they cannot, the error says why.
 */
export const planClubSwap = (uid: number, other: number) => call<MovePreview>("plan_club_swap", { uid, other });

/** Swaps the clubs of two players; logged as one change of the first player's club, undone as one. */
export const swapPlayers = (uid: number, other: number) => call<LoggedChange>("swap_players", { uid, other });

/**
 * Heals every current injury of the player, as the game does when he gets over them. Logged as one change of his
 * field `injuries` from how many he had to 0, and undone as one; fails when he has none.
 */
export const healPlayer = (uid: number) => call<LoggedChange>("heal_player", { uid });

/**
 * The kinds of injury the editor can give, sorted by the game's names, each with the days the game's own injuries of
 * that kind keep a player out; empty where the build gives none, or nobody in the game was injured to model them on.
 */
export const injuryKinds = () => call<InjuryKind[]>("injury_kinds");

/**
 * Gives the player an injury of the kind `kind` (its `index`) that keeps him out `days` (1–365) at the latest, from
 * the game's day. Logged as one change of his field `injuries` to one more, and undone as one.
 */
export const giveInjury = (uid: number, kind: number, days: number) =>
  call<LoggedChange>("give_injury", { uid, kind, days });

/**
 * Lifts every current ban of the player, as the game does once he has served them; his other absences stay. Logged
 * as one change of his field `bans` from how many he had to 0, and undone as one; fails when he has none.
 */
export const liftBans = (uid: number) => call<LoggedChange>("lift_bans", { uid });

/**
 * Keeps the player from retiring: the retirement the game has planned for him is taken out of its plans, and he gets
 * the trait "Will play football as long as possible" in place of "Will retire at top". Logged as one change of his
 * field `retirement` to 0, and undone as one; fails with "retirement.none" when there is nothing to change.
 */
export const keepPlaying = (uid: number) => call<LoggedChange>("keep_playing", { uid });

/**
 * Keeps the member of staff from retiring: the retirement the game has planned for him is taken out of its plans (the
 * game may plan one again later). Logged as one change of his field `retirement` to 0, and undone as one; fails with
 * "retirement.none" when there is nothing to change.
 */
export const keepWorking = (uid: number) => call<LoggedChange>("keep_working", { uid });

/** The teams of a club, the senior team first, with their players and the live values a squad screen shows. */
export const clubSquads = (uid: number) => call<ClubTeam[]>("club_squads", { uid });

/** Whether this build of the game has national teams to show, and if not, why. */
export const nationalStatus = () => call<NationalStatus>("national_status");

/**
 * The national team `uid` as its profile shows it, read now: its list row, its teams, and its team of kind `kind` with
 * the players (its senior team when `kind` is null, or when it has no team of that kind).
 */
export const nationalProfile = (uid: number, kind: number | null) =>
  call<NationalProfile>("national_squad", { uid, kind });

/**
 * Makes the player `uid` the captain or vice-captain of the club's team `team` (see `ClubTeam.index`); he must play
 * for that team. When he held the other role, the two captains swap. Logged with `captaincy` and undone as one change.
 * Fails with "captain.notInTeam" or "captain.unchanged".
 */
export const setCaptain = (club: number, team: number, role: CaptainRole, uid: number) =>
  call<LoggedChange>("set_captain", { club, team, role, uid });

/**
 * Does `action` to every player of the club's team `team`, those out on loan too. The changes are logged as one
 * batch, undone with `undoBatch`; `applied` counts the changes (an injured player healed counts once).
 */
export const teamAction = (club: number, team: number, action: TeamAction) =>
  call<TeamReport>("team_action", { club, team, action });

/** Sets the tactical familiarity of the club's team `team` to a custom percentage (`percent`, 10–100; 0 is Min tactics). */
export const setTeamTactics = (club: number, team: number, percent: number) =>
  call<TeamReport>("set_team_tactics", { club, team, percent });

/**
 * Does `action` to every player the team of kind `kind` (the senior team for null) of the national team `uid` lists, as
 * `teamAction` does for a club's team; Team at its best names the steps it left out.
 */
export const nationalTeamAction = (uid: number, action: NationalTeamAction, kind: number | null) =>
  call<TeamReport>("national_team_action", { uid, action, kind });

/**
 * Freezes what `freeze` names for every player the team of kind `kind` (the senior team for null) of the national team
 * `uid` lists, or unfreezes it, as `freezeTeam` does for a club's team.
 */
export const freezeNationalTeam = (uid: number, kind: number | null, freeze: FreezeKind, frozen: boolean) =>
  call<TeamFreeze>("freeze_national_team", { uid, kind, freeze, frozen });

/**
 * Adds or removes traits for every player of the club's team `team`.
 * `addTraits` are trait bits (0..63) to set to 1.
 * `removeTraits` are trait bits (0..63) to set to 0.
 * The changes are logged as one batch, undone with `undoBatch`.
 */
export const batchTraitsTeam = (
  club: number,
  team: number,
  addTraits: number[],
  removeTraits: number[],
) => call<MassReport>("batch_traits_team", { club, team, addTraits, removeTraits });

/** The human manager's club, its money, its squad line by line and the players to let go; fast. */
export const scoutingOverview = () => call<ScoutingOverview>("scouting_overview");

/** Players a scout would recommend for the position `request` describes, for the human manager's club. */
export const scoutingSuggest = (request: ScoutRequest) => call<Scouted>("scouting_suggest", { request });

/**
 * The name of the stadium the club plays at, with the names it can take in place (see `StadiumName`). Only reads the
 * game.
 */
export const stadiumName = (club: number) => call<StadiumName>("stadium_name", { club });

/**
 * Renames the stadium the club plays at, in the block the game gave its name: `name` must take as many bytes as
 * `stadiumName` allows. Logged and undone like any change.
 */
export const renameStadium = (club: number, name: string) => call<LoggedChange>("rename_stadium", { club, name });

/** The player's names as the game keeps them, with how many new names its tables take (see `PersonNames`). Only reads the game. */
export const playerNames = (uid: number) => call<PersonNames>("player_names", { uid });

/**
 * Gives the player `name` as his first, last, common or full name; with `name` null, takes his common or full name away.
 * Logged and undone like any change, one change per name; the game keeps people's names in its saves, so the name stays
 * once the game is saved.
 */
export const renamePlayer = (uid: number, kind: NameKind, name: string | null) =>
  call<LoggedChange>("rename_player", { uid, kind, name });

/** A member of staff's names as the game keeps them, with how many new names its tables take. Only reads the game. */
export const staffNames = (uid: number) => call<PersonNames>("staff_names", { uid });

/**
 * Gives the member of staff `name` as his first, last, common or full name; with `name` null, takes his common or full
 * name away. Logged and undone like any change, one change per name.
 */
export const renameStaff = (uid: number, kind: NameKind, name: string | null) =>
  call<LoggedChange>("rename_staff", { uid, kind, name });
