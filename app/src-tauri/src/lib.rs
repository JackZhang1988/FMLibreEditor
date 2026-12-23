mod boost;
mod bridge;
mod careers;
#[cfg(target_os = "macos")]
mod current_person;
mod development;
mod self_update;

use std::cell::OnceCell;
use std::collections::{BTreeMap, BTreeSet, HashMap, HashSet};
use std::fs::{File, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};

use fmlibre_core::TransferShares;
use fmlibre_core::{
    Arranged, ArrangedPlan, ArraySource, Buyer, COHESION_RANGE, CaptainRole, CaptainSet, Change, ChangeRow, Check,
    Clause, ClauseSet, ClubDetails, ClubFilter, ClubIndex, ClubMove, ClubSummary, Coded, CohesionSet,
    CompetitionPrizes, CompetitionRules, DEVELOPMENT_GIVEN, DIRECTOR_OF_FOOTBALL, Earlier, EditError, Entity,
    EntityArrays, ExportFormat, ExportHeader, Exported, FeePlan, Field, FixtureError, Fixtures, FmDate, GAME_EXE,
    GAME_PLUGIN, GameInfo, GamePictures, GraphicsCounts, GraphicsIndex, HOMEGROWN_RULES, Healed, Health, Kind,
    LOAN_EXPIRES, LOAN_OPTION_FEE, Lifted, Listed, Loan, LoanDeal, Lock, MANAGER, MoveError, MovePlan, MoveTerms,
    NameChange, NameKind, Nation, NationalIndex, NationalSide, NationalTeamSummary, NationalUnavailable, NewContract,
    NewStaffContract, Operation, Paid, People, PersonNames, Picture, Planned, PlayerDetails, PlayerIndex,
    PlayerListFilter, PlayerOrder, PlayerSummary, PrizeAmount, PrizeChange, PrizeError, PrizeMoney, PrizeReadError,
    PrizeUnavailable, Progress, RECIPES, ROLES, Recipe, RecipeError, RecipePlan, RelationSet, RetirementSet, Role,
    RuleChange, RuleError, RuleReadError, RuleUnavailable, SCOUT_POSITIONS, SENIOR_KIND, SaveFile, ScoutError,
    ScoutPosition, ScoutRequest, Scouted, SearchIndex, Season, Session, SessionError, Skipped, Sponsorship,
    SponsorshipReadError, SponsorshipUnavailable, SquadMember, SquadReport, SquadRule, StadiumName, StadiumRename,
    StaffChange, StaffDetails, StaffFilter, StaffIndex, StaffOrder, StaffPlan, StaffSummary, Subject, TacticsSet,
    Target, Tie, TieTarget, Timeline, competition_prizes, diagnostics_report, fill_tie_names, find_game, logo_accent,
    nations, secondary_nation_names, sort_players_by, sort_staff_by, timeline_values, trained_names,
};
use fmlibre_core::{ColumnValue, player_extra, staff_extra};
use fmlibre_core::{
    CompetitionSubstitutes, SUBSTITUTION_RULES, SubstitutionChange, SubstitutionError, SubstitutionRule, offered,
    substitution_rule,
};
use fmlibre_core::{NextSaleError, SaleShare};
use fmlibre_mem::{Process, find_processes, is_current_process_elevated, is_user_pointer, list_modules};
use serde::{Deserialize, Serialize};
use tauri::{Manager, State};

use crate::boost::{Boost, Seen, Settle};
use crate::careers::{Career, Careers};
use crate::development::{Pace, day_number};

/// The environment variable that names the graphics folder to read packs from, instead of
/// `Documents\Sports Interactive\Football Manager 27\graphics` on Windows and
/// `~/Library/Application Support/Sports Interactive/Football Manager 27/graphics` on macOS.
const GRAPHICS_FOLDER: &str = "FMLIBRE_GRAPHICS";

/// The environment variable that names the folder the app keeps its own files in, instead of its data folder
/// (`%APPDATA%\io.github.tozmoz.fmlibreeditor` on Windows): what was frozen in each save, and the history of the
/// changes written to each career, and the records of how its players develop.
const DATA_FOLDER: &str = "FMLIBRE_DATA";

/// The environment variable that has the app not look for the file the save is in, for rehearsing a game whose memory
/// does not tell it: what was frozen then waits for the user's word (see `Connection::open_career`).
const NO_SAVE_FILE: &str = "FMLIBRE_NO_SAVE_FILE";

/// The file in that folder that remembers what was frozen in each save (see `Remembered`).
const FROZEN_FILE: &str = "frozen.json";

/// The folder in that folder that keeps the history of the changes written to each career (see `History`).
const HISTORY_FOLDER: &str = "history";

/// The folder in that folder that keeps the records of how each career's players develop (see `Records`).
const TIMELINE_FOLDER: &str = "timeline";

/// The file in the app's data folder that keeps the templates (see `Templates`).
const TEMPLATES_FILE: &str = "templates.json";

/// The most templates kept, the most values one holds, and the longest name one is given, in characters.
const MOST_TEMPLATES: usize = 50;
const MOST_TEMPLATE_VALUES: usize = 200;
const LONGEST_TEMPLATE_NAME: usize = 50;

/// A template: values of fields, kept from changes the user made, to write to another player, member of staff or
/// club. It holds the values as the game stores them, by the fields' keys, so it is for any career. A step towards
/// the edit packages of the roadmap, which write a career's changes to the same people in another save: both are a
/// list of values shown before they are written.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Template {
    name: String,
    entity: Entity,
    values: Vec<FieldEdit>,
}

/// The templates, as `templates.json` keeps them, in the order they were saved.
#[derive(Debug, Default, Serialize, Deserialize)]
struct Templates {
    #[serde(default)]
    templates: Vec<Template>,
}

impl Templates {
    /// What the file at `path` holds: nothing when there is none, or it cannot be read.
    fn read(path: Option<&Path>) -> Self {
        let read = path.and_then(|path| std::fs::read(path).ok());
        read.and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default()
    }

    /// Writes it whole to `path`, through a file beside it.
    fn write(&self, path: Option<&Path>) -> Result<(), Failure> {
        let path = path.ok_or_else(|| Failure::new("template.files", "The app has no data folder."))?;
        let failed = |err: std::io::Error| Failure::new("template.files", err.to_string());
        if let Some(folder) = path.parent() {
            std::fs::create_dir_all(folder).map_err(failed)?;
        }
        let part = path.with_extension("json.part");
        let bytes = serde_json::to_vec_pretty(self).map_err(|err| Failure::new("template.files", err.to_string()))?;
        std::fs::write(&part, bytes).map_err(failed)?;
        std::fs::rename(&part, path).map_err(failed)
    }

    /// Keeps `template`, in place of the one that has its name already (case aside). Refused once `MOST_TEMPLATES`
    /// are kept and the name is a new one.
    fn keep(&mut self, template: Template) -> Result<(), Failure> {
        let same = |kept: &Template| kept.name.to_lowercase() == template.name.to_lowercase();
        match self.templates.iter().position(same) {
            Some(place) => self.templates[place] = template,
            None if self.templates.len() >= MOST_TEMPLATES => {
                return Err(Failure::new("template.full", "No more templates can be kept: delete one first."));
            }
            None => self.templates.push(template),
        }
        Ok(())
    }
}

/// What a template would write to someone, value by value, before it is written.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TemplatePlan {
    name: String,
    rows: Vec<TemplateRow>,
}

/// One value of a template for the one it is planned for: what the game holds now and what the template holds.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TemplateRow {
    field: String,
    /// What the game holds now; none where the field cannot be read for this one.
    old: Option<i64>,
    new: i64,
    /// Why the value will not be written, when it will not: the field is not this one's, or may not be written.
    #[serde(skip_serializing_if = "Option::is_none")]
    error: Option<Failure>,
}

/// The longest note a change is given, in characters.
const LONGEST_NOTE: usize = 80;

/// How far back a player is compared with what he is now, in days of the game's time: a year.
const PROGRESS_DAYS: i64 = 365;

/// The environment variable that names the folder exports are written to, instead of `FMLibreEditor\Exports` in the
/// documents folder.
const EXPORTS_FOLDER: &str = "FMLIBRE_EXPORTS";

/// The connected game, the people read from it and the changes written this session.
struct Connection {
    /// Shared with what reads the game beside the connection (see `AppState::read_beside`).
    session: Arc<Session>,
    #[cfg(target_os = "macos")]
    report_tabs: current_person::ReportTabs,
    players: PlayerIndex,
    /// Whether the players' secondary nationalities and trainings have been read into their summaries (see
    /// `read_relations`), and whether their injuries and bans have (see `read_medical`).
    relations_read: bool,
    medical_read: bool,
    staff: StaffIndex,
    clubs: ClubIndex,
    /// The nations' men's and women's national teams, or why there are none to show on this build of the game.
    nationals: Result<NationalIndex, NationalUnavailable>,
    /// The clubs human managers run: a player who leaves one leaves its team selections too.
    human_clubs: Vec<u32>,
    /// The changes written to the career the game has loaded: this connection's, after the earlier ones its history
    /// lists.
    log: Vec<LoggedChange>,
    /// Where the log is kept for the next connection to this career.
    history: History,
    /// How the career's players developed, as recorded every week of the game's time the app was connected.
    records: Records,
    /// The mass edit last previewed, until it is applied or replaced.
    mass: Option<PendingMass>,
    /// The recipe that was worked out and shown last, waiting to be applied as it was shown.
    recipe: Option<PendingRecipe>,
    /// The next id for a mass-edit preview or batch.
    next_id: u32,
    frozen: Frozen,
    /// The key of the career the game has loaded (see `careers::key_of`): what is frozen in it, its history and its
    /// records are kept by it. None when the lists name no human manager.
    save: Option<String>,
    /// The file the game has its save in, which tells a career from a copy of it; none where the game's memory does
    /// not tell it (see `Session::save_file`).
    file: Option<SaveFile>,
    /// What the app keeps about the career: its name, and whether it is a save to try things in.
    career: Career,
    /// Whether what was frozen and sped up in the career waits for the user's word before it is on again: the save's
    /// file is not known, so the app cannot tell the career from a copy of it (see `open_career`).
    held_back: bool,
    /// What the hold last found of the game's clubs, for the stadiums renamed in the editor.
    clubs_seen: ClubsSeen,
    /// Whom the game's ids of people name among `players`, read when a profile first needs it (see `people`).
    people: OnceCell<People>,
    /// Every league's settings and what they pay, read the first time a club's finances show its league's prize
    /// money (see `league_prizes`), and kept up to date as the editor changes them.
    prizes: Option<Vec<PrizeMoney>>,
    substitutes: Option<BTreeMap<u32, CompetitionSubstitutes>>,
    /// The squad rules of every competition the game is playing, read the first time the Competitions tab shows them
    /// (see `competition_rules`), and kept up to date as the editor changes them.
    rules: Option<Vec<CompetitionRules>>,
    /// The players whose boost the hold put back since the window last asked (see `boosts_over`), by name.
    boosts_over: Vec<String>,
    /// The game's matches, read the first time a team's match day is asked for on a day of the game (see `match_day`),
    /// with that day: none where they cannot be read. Read again on another day, as the game arranges matches as it
    /// goes on.
    fixtures: Option<(FmDate, Option<Fixtures>)>,
    /// How many changes this connection has written to the game or undone: an order a list's search kept before may be
    /// wrong once this has moved on. The data read again makes a new connection, which keeps no orders.
    writes: u64,
    /// The order of each list's last search, by its command (see `KeptOrder`).
    orders: BTreeMap<&'static str, KeptOrder>,
    /// How long reading the game took when the app connected or read it again, in milliseconds.
    load_ms: u128,
}

/// How often the balances of frozen clubs, the attributes, energy and sharpness of frozen players, the attributes of
/// frozen members of staff and the names of renamed stadiums are looked at.
const FREEZE_EVERY: Duration = Duration::from_secs(2);

/// How long after the game's clubs moved (a save loaded) the hold looks often whether the game has the save the lists
/// were read from, while it may still be loading it, how often, and how often after that.
const SAVE_SETTLES: Duration = Duration::from_secs(180);
const SAVE_RECHECK: Duration = Duration::from_secs(5);
const SAVE_RECHECK_LATER: Duration = Duration::from_secs(60);

/// How often the app looks whether a record of the players is due while it stays connected (see
/// `Connection::record_as_game_moves_on`): a week of the game's time can pass in less than a minute.
const RECORD_CHECK_EVERY: Duration = Duration::from_secs(30);

/// What the hold last found of the game's clubs (see `Connection::hold_stadiums`): a save loaded again, this one or
/// another, gives them a new array, of new objects.
struct ClubsSeen {
    /// Where the array of clubs began.
    begin: u64,
    /// How many saves the game had loaded (see `Session::loads`); none while that cannot be read.
    loads: Option<u64>,
    /// Whether a club whose stadium was renamed was missing, or not where the lists found it.
    lost: bool,
    /// Whether the game had given a stadium renamed in the editor another name.
    off: bool,
    /// Since when the game had what it has: when one of these last came about.
    since: Instant,
    /// Whether the game has the save the lists were read from; none until it is known.
    same_save: Option<bool>,
    /// When that was last worked out.
    checked: Option<Instant>,
}

impl ClubsSeen {
    fn unknown(begin: u64, loads: Option<u64>) -> Self {
        Self { begin, loads, lost: false, off: false, since: Instant::now(), same_save: None, checked: None }
    }
}

/// The attributes of a player that are at their best at 1, not at 20.
const LOWER_IS_BETTER: [&str; 2] = ["attribute.injury_proneness", "attribute.dirtiness"];

/// Whether the attribute `key` is at its best at 1, not at 20.
fn lower_is_better(key: &str) -> bool {
    LOWER_IS_BETTER.contains(&key)
}

/// The best value of the attribute `field`, as stored: 20, or 1 where lower is better.
fn best_value(field: &Field) -> i64 {
    field.scale.stored(if lower_is_better(&field.key) { 1 } else { 20 })
}

/// The fields of a player that freezing his fitness holds: his energy and his match sharpness.
const FITNESS: [&str; 2] = ["condition", "match_sharpness"];

/// The fields of a player that pacing his development reads: his current ability, which it writes, and his potential,
/// which it stops at (see `Connection::hold_development`).
const ABILITY: &str = "current_ability";
const POTENTIAL: &str = "potential_ability";

/// What the app keeps from getting worse while it is connected (see `Connection::hold_frozen`).
#[derive(Default)]
struct Frozen {
    /// The clubs whose money is frozen, with the least their balance may be: what it was when it was frozen, or more
    /// once the club earned more.
    money: BTreeMap<u32, i64>,
    /// The players whose attributes are frozen, with the worst each attribute may be, as stored: what it was when it
    /// was frozen, or better once he improved. Worse is lower, or higher where lower is better.
    attributes: BTreeMap<u32, BTreeMap<String, i64>>,
    /// The members of staff whose attributes are frozen, with the worst each attribute may be, as stored: what it was
    /// when it was frozen, or better once it improved. None of them is better lower.
    staff: BTreeMap<u32, BTreeMap<String, i64>>,
    /// The players whose energy and match sharpness are frozen, with the least each may be, as stored: what it was
    /// when it was frozen, or more once he was fitter. A player frozen at full energy stays at it.
    fitness: BTreeMap<u32, BTreeMap<String, i64>>,
    /// The players whose positions are frozen at their exact ratings: neither lower nor higher.
    positions: BTreeMap<u32, BTreeMap<String, i64>>,
    /// The stadiums renamed in the editor, by the UID of a club that plays there: the game gives a stadium its own
    /// name back whenever it loads the save, as it keeps no stadium names in it, and the app gives it the new one again.
    stadiums: BTreeMap<u32, HeldName>,
    /// The squad rules the editor holds: of competitions whose rules the game keeps in no record and makes again
    /// itself whenever it loads a save (UEFA's), which the app then gives the count the editor gave them again.
    rules: Vec<HeldRule>,
    /// The players whose attributes were given their best for a day of the game, a match day, by UID: those it holds
    /// now, and the last of each that is over (see `Boost`).
    boosts: BTreeMap<u32, Boost>,
    /// Whether the boosts changed since the file last remembered them, outside what remembers them at once: the user
    /// wrote a boosted attribute himself (see `let_go`).
    boosts_changed: bool,
    /// Whether the boosts wait to be settled, as the lists were read while nothing could be written (see
    /// `Connection::settle_boosts`): the hold settles them first, once it can, and holds or puts back nothing before.
    boosts_unsettled: bool,
    /// The players whose development the editor paces, by UID (see `Connection::hold_development`).
    development: BTreeMap<u32, Pace>,
    /// The game's day (see `day_number`) the hold last looked at them on: it looks again once the game is on another
    /// day. None to look at its next turn, as after a pace was set.
    development_read: Option<i64>,
}

/// Which squad rule: of which competition (the one of the lowest UID among those played under the same lists, as the
/// rule is theirs all), in which season's list, and what it limits.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RuleKey {
    competition: u32,
    season: Season,
    kind: u16,
    compare: i8,
    condition: Option<String>,
    condition_competition: Option<u32>,
}

impl RuleKey {
    /// The rule `rule` of `season`'s list of `rules`.
    fn of(rules: &CompetitionRules, season: Season, rule: &SquadRule) -> Self {
        let competition = rules.shared_with.iter().copied().fold(rules.competition.uid, u32::min);
        Self {
            competition,
            season,
            kind: rule.kind,
            compare: rule.compare,
            condition: rule.condition.clone(),
            condition_competition: rule.condition_competition,
        }
    }

    /// Whether `rule` limits what this one does.
    fn names(&self, rule: &SquadRule) -> bool {
        (self.kind, self.compare) == (rule.kind, rule.compare)
            && self.condition == rule.condition
            && self.condition_competition == rule.condition_competition
    }
}

/// A squad rule's count as the editor gave it, and the game's own, which an undo back to it lets go of.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct HeldRule {
    #[serde(flatten)]
    rule: RuleKey,
    value: i32,
    original: i32,
}

/// A stadium's name as the editor gave it, and the game's own, which an undo back to it lets go of.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct HeldName {
    name: String,
    original: String,
}

impl HeldName {
    /// What is held once the editor has given a stadium `name`, by a rename or an undo, after `held` was: `before` is
    /// the name it had, which is the game's own when nothing was held. Nothing, once it has the game's own name back.
    fn after(held: Option<&HeldName>, name: &str, before: &str) -> Option<HeldName> {
        let original = held.map_or(before, |held| held.original.as_str());
        (name != original).then(|| HeldName { name: name.to_owned(), original: original.to_owned() })
    }
}

impl Frozen {
    /// Whether the hold has nothing to do: a boost that is over is only kept.
    fn is_empty(&self) -> bool {
        self.money.is_empty()
            && self.attributes.is_empty()
            && self.staff.is_empty()
            && self.fitness.is_empty()
            && self.positions.is_empty()
            && self.stadiums.is_empty()
            && self.rules.is_empty()
            && !self.boosts.values().any(|boost| boost.active)
            && !self.boosts_changed
            && self.development.is_empty()
    }

    /// Starts the line of each paced player again from the ability he has when the hold next looks at him: after a save
    /// was loaded, which may be of an earlier day than what the hold last looked at.
    fn restart_development(&mut self) {
        for pace in self.development.values_mut() {
            pace.restart();
        }
        self.development_read = None;
    }

    /// All the current ability the editor has given the player `uid` under his pace, for the records; none for a
    /// player without one, whose records keep what they last held.
    fn given(&self, uid: u32) -> Option<i32> {
        self.development.get(&uid).map(|pace| i32::try_from(pace.given).unwrap_or(i32::MAX))
    }

    /// Whether the player `uid`'s boost holds now.
    fn boosted(&self, uid: u32) -> bool {
        self.boosts.get(&uid).is_some_and(|boost| boost.active)
    }

    /// The user wrote `value` himself, by an edit or an undo, to the attribute `change` names, whose best is `best`: a
    /// boost that holds lets go of it, as it is his, or takes it back once an undo writes its best again (see
    /// `Boost::written`).
    fn let_go(&mut self, change: &Change, value: i64, best: i64) {
        if let Some(boost) = self.boosts.get_mut(&change.uid).filter(|boost| boost.active)
            && boost.written(&change.field, value, best)
        {
            self.boosts_changed = true;
        }
    }

    /// The players frozen in the way `kind` names, with what they are held at.
    fn of(&mut self, kind: FreezeKind) -> &mut BTreeMap<u32, BTreeMap<String, i64>> {
        match kind {
            FreezeKind::Attributes => &mut self.attributes,
            FreezeKind::Fitness => &mut self.fitness,
            FreezeKind::Positions => &mut self.positions,
        }
    }

    /// A value the editor just wrote to a frozen field becomes what it is held at, so it is not taken back as if the
    /// game had changed it.
    fn note(&mut self, change: &Change, value: i64) {
        // An ability the user wrote starts the player's line again from it.
        if change.entity == Entity::Player
            && change.field == ABILITY
            && let Some(pace) = self.development.get_mut(&change.uid)
        {
            pace.written(value);
        }
        let held = match change.entity {
            Entity::Club if change.field == "finance.balance" => self.money.get_mut(&change.uid),
            Entity::Player if change.field.starts_with("position.") => {
                self.positions.get_mut(&change.uid).and_then(|held| held.get_mut(&change.field))
            }
            Entity::Player if change.field.starts_with("attribute.") => {
                self.attributes.get_mut(&change.uid).and_then(|held| held.get_mut(&change.field))
            }
            Entity::Player => self.fitness.get_mut(&change.uid).and_then(|held| held.get_mut(&change.field)),
            Entity::Staff => self.staff.get_mut(&change.uid).and_then(|held| held.get_mut(&change.field)),
            _ => None,
        };
        if let Some(held) = held {
            *held = value;
        }
    }
}

/// What was frozen in each save, kept in a file so that it is frozen again when the app connects to that save another
/// time: after the app, the game or the computer was restarted.
#[derive(Default, Serialize, Deserialize)]
struct Remembered {
    /// By save (see `save_of`).
    saves: BTreeMap<String, RememberedSave>,
}

#[derive(Default, Serialize, Deserialize)]
struct RememberedSave {
    /// The players whose attributes are frozen.
    players: BTreeSet<u32>,
    /// The members of staff whose attributes are frozen; not in the files of versions before it.
    #[serde(default)]
    staff: BTreeSet<u32>,
    /// The clubs whose money is frozen.
    clubs: BTreeSet<u32>,
    /// The players whose energy and match sharpness are frozen; not in the files of versions before it.
    #[serde(default)]
    fitness: BTreeSet<u32>,
    /// The players whose position ratings are frozen; not in the files of versions before it.
    #[serde(default)]
    positions: BTreeSet<u32>,
    /// The stadiums renamed in the editor, by the UID of a club that plays there; not in the files of versions before
    /// it.
    #[serde(default)]
    stadiums: BTreeMap<u32, HeldName>,
    /// The squad rules the editor holds (see `Frozen::rules`); not in the files of versions before it.
    #[serde(default)]
    rules: Vec<HeldRule>,
    /// The players boosted for a day of the game (see `Frozen::boosts`); not in the files of versions before it.
    #[serde(default)]
    boosts: BTreeMap<u32, Boost>,
    /// The players whose development the editor sped up, with their speeds, as versions before paces kept them: read,
    /// and made paces when the save is next connected to (see `Connection::restore_frozen`).
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    development: BTreeMap<u32, u8>,
    /// The players whose development the editor paces, with their paces and lines (see `Frozen::development`); not in
    /// the files of versions before it.
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    paces: BTreeMap<u32, Pace>,
}

impl RememberedSave {
    /// How many freezes it holds (of players' attributes, energy and positions, of staff's attributes, of clubs'
    /// money), and how many development paces, old speeds among them.
    fn counts(&self) -> (usize, usize) {
        let frozen =
            self.players.len() + self.staff.len() + self.clubs.len() + self.fitness.len() + self.positions.len();
        let old = self.development.keys().filter(|uid| !self.paces.contains_key(uid)).count();
        (frozen, self.paces.len() + old)
    }

    fn is_empty(&self) -> bool {
        self.players.is_empty()
            && self.staff.is_empty()
            && self.clubs.is_empty()
            && self.fitness.is_empty()
            && self.positions.is_empty()
            && self.stadiums.is_empty()
            && self.rules.is_empty()
            && self.boosts.is_empty()
            && self.development.is_empty()
            && self.paces.is_empty()
    }

    /// The players frozen in the way `kind` names.
    fn of(&mut self, kind: FreezeKind) -> &mut BTreeSet<u32> {
        match kind {
            FreezeKind::Attributes => &mut self.players,
            FreezeKind::Fitness => &mut self.fitness,
            FreezeKind::Positions => &mut self.positions,
        }
    }
}

impl Remembered {
    /// What the file at `path` holds: nothing when there is none, or it cannot be read.
    fn read(path: &Path) -> Self {
        std::fs::read(path).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default()
    }

    /// Writes it whole to `path`, through a file beside it, so that a write cut short never leaves half a file.
    fn write(&self, path: &Path) -> std::io::Result<()> {
        if let Some(folder) = path.parent() {
            std::fs::create_dir_all(folder)?;
        }
        let part = path.with_extension("json.part");
        std::fs::write(&part, serde_json::to_vec_pretty(self)?)?;
        std::fs::rename(&part, path)
    }
}

/// The changes written to one career, in a file of its own, so that the change log lists them again after the app, the
/// game or the computer was restarted. A career is told by its human managers, as for what is frozen (see `save_of`):
/// its saves share one history, and the app cannot know whether the game was saved after a change.
///
/// Each change and each undo is a line added to the end of the file as it is made (see `HistoryLine`): the file is never
/// written whole, so a crash costs at most the line being written, and two copies of the app can add to it at once. It
/// stays open while connected: opening it for each line took 0.2 ms here, as the antivirus looks at a file whenever it
/// is closed, which the 10,000 changes of a mass edit would feel; a line added to an open file took 3 µs.
struct History {
    /// The file; none without a data folder or a known career.
    path: Option<PathBuf>,
    /// Open to add lines to, once the first is added.
    file: Option<File>,
    /// What tells the changes of this connection from the others in the file, as each connection numbers its own from
    /// 1: those of another copy of the app, or of this one before a restart.
    session: String,
    /// The marks the user put in the history, oldest first.
    marks: Vec<Mark>,
}

impl History {
    /// The history of the career `save` in `folder`, and the changes it lists in the order they were written, numbered
    /// from 1 (see `read_history`). Nothing without a folder or a career.
    fn open(folder: Option<&Path>, save: Option<&str>) -> (Self, Vec<LoggedChange>) {
        let path = folder.zip(save).map(|(folder, save)| folder.join(history_file_name(save)));
        let (log, marks) = path.as_deref().map(read_history).unwrap_or_default();
        let session = format!("{}-{}", now_ms(), std::process::id());
        (Self { path, file: None, session, marks }, log)
    }

    /// Adds `line` to the end of the file. A file that cannot be written only means that the history lacks the line.
    fn add(&mut self, line: &HistoryLine) {
        let Some(path) = &self.path else {
            return;
        };
        if self.file.is_none() {
            if let Some(folder) = path.parent() {
                let _ = std::fs::create_dir_all(folder);
            }
            self.file = OpenOptions::new().create(true).append(true).open(path).ok();
        }
        let (Some(file), Ok(mut text)) = (self.file.as_mut(), serde_json::to_string(line)) else {
            return;
        };
        text.push('\n');
        // The whole line in one write, which the system adds to the end of the file at once: the lines of two copies of
        // the app do not mix.
        let _ = file.write_all(text.as_bytes());
    }

    /// Empties the file. It is not removed: another copy of the app may have it open, and goes on adding to it.
    fn clear(&mut self) -> std::io::Result<()> {
        self.file = None;
        let Some(path) = &self.path else {
            return Ok(());
        };
        match OpenOptions::new().write(true).truncate(true).open(path) {
            Err(err) if err.kind() != std::io::ErrorKind::NotFound => Err(err),
            _ => Ok(()),
        }
    }

    /// What the file calls the change `logged`: an earlier one by the name it was written under, one of this connection
    /// by its id.
    fn key(&self, logged: &LoggedChange) -> StoredKey {
        logged.stored.clone().unwrap_or_else(|| StoredKey { session: self.session.clone(), id: logged.id })
    }
}

/// The name of the history file of the career `save` (see `save_of`), such as `Steam-12345.jsonl`: a character a file
/// name may not hold becomes a `-`.
fn history_file_name(save: &str) -> String {
    let name: String = save.chars().map(|c| if c.is_ascii_alphanumeric() || c == '+' { c } else { '-' }).collect();
    format!("{name}.jsonl")
}

/// The changes the history file at `path` lists, oldest first, numbered from 1; undone where a later line says so. A
/// line that cannot be read (cut short by a crash, or of a later version) is passed over, and so is a change listed
/// twice. The mass edits are numbered afresh, as each connection numbers its own from 1.
fn read_history(path: &Path) -> (Vec<LoggedChange>, Vec<Mark>) {
    let Ok(bytes) = std::fs::read(path) else {
        return (Vec::new(), Vec::new());
    };
    let mut marks: Vec<Mark> = Vec::new();
    let mut log: Vec<LoggedChange> = Vec::new();
    let mut places: HashMap<StoredKey, usize> = HashMap::new();
    let mut batches: HashMap<(String, u32), u32> = HashMap::new();
    for line in bytes.split(|&byte| byte == b'\n') {
        match serde_json::from_slice::<HistoryLine>(line) {
            Ok(HistoryLine::Change(stored)) => {
                let key = StoredKey { session: stored.session.clone(), id: stored.id };
                if places.contains_key(&key) {
                    continue;
                }
                let next = batches.len() as u32 + 1;
                let batch = stored.batch.map(|batch| *batches.entry((stored.session.clone(), batch)).or_insert(next));
                places.insert(key, log.len());
                log.push(stored.into_logged(log.len() + 1, batch));
            }
            Ok(HistoryLine::Undone { session, id, at }) => {
                if let Some(&place) = places.get(&StoredKey { session, id }) {
                    log[place].undone_at.get_or_insert(at);
                }
            }
            Ok(HistoryLine::Note { session, id, note }) => {
                if let Some(&place) = places.get(&StoredKey { session, id }) {
                    log[place].note = note;
                }
            }
            Ok(HistoryLine::Mark { session, id, at, name }) => {
                let key = StoredKey { session, id };
                if !marks.iter().any(|mark| mark.key == key) {
                    marks.push(Mark { id: 0, at, name, key });
                }
            }
            Ok(HistoryLine::Unmark { session, id }) => {
                let key = StoredKey { session, id };
                marks.retain(|mark| mark.key != key);
            }
            Err(_) => {}
        }
    }
    marks.sort_by_key(|mark| mark.at);
    for (place, mark) in marks.iter_mut().enumerate() {
        mark.id = place + 1;
    }
    (log, marks)
}

/// A mark the user put in a career's history: a name at a moment, which the changes written since can be undone
/// back to (see `Connection::undo_since`). It marks the editor's own changes only: what the game did since is the
/// game's, and stays.
#[derive(Debug, Clone)]
struct Mark {
    /// What the window calls it: its place among the marks when they were read, then counted on.
    id: usize,
    /// When it was put, in milliseconds since 1970.
    at: u64,
    name: String,
    /// What the history file calls it.
    key: StoredKey,
}

/// A mark as the window shows it.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MarkInfo {
    id: usize,
    at: u64,
    name: String,
    /// How many changes written since it can still be undone.
    changes: usize,
}

/// The longest name a mark is given, in characters.
const LONGEST_MARK: usize = 60;

/// A line of a history file (see `History`): one JSON object, which says what it is in `line`.
#[derive(Serialize, Deserialize)]
#[serde(tag = "line", rename_all = "camelCase")]
enum HistoryLine {
    /// A change written to the game.
    Change(Box<StoredChange>),
    /// The change the file calls `session` and `id` (see `StoredKey`), undone at `at`.
    Undone { session: String, id: usize, at: u64 },
    /// What the user wrote about that change, the last such line for it: none takes the note away.
    Note { session: String, id: usize, note: Option<String> },
    /// A mark the user put in the history at `at`, under a name: the connection `session` numbered it `id`.
    Mark { session: String, id: usize, at: u64, name: String },
    /// That mark, taken away again.
    Unmark { session: String, id: usize },
}

/// What a history file calls a change: the connection that wrote it (see `History::session`) and its id there.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
struct StoredKey {
    session: String,
    id: usize,
}

/// A change as a history file keeps it: what the change log shows of it, and what an undo can do once the game's
/// memory is no longer what it was.
#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StoredChange {
    session: String,
    id: usize,
    at: u64,
    name: String,
    change: Change,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    batch: Option<u32>,
    /// Whether undoing it was writing values back and no more: a change of a value, or a recall from loan. A move,
    /// healing, a tie, a clause, a name, ... changed the game's lists and records, at addresses that are gone once the
    /// game has loaded a save.
    #[serde(default)]
    plain: bool,
    /// For a recall from loan that took the loan's option to buy away: that change, which an undo writes back too.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    option: Option<Change>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    moved: Option<MovedClubs>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    captaincy: Option<Captaincy>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    tie: Option<TieChange>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    clause: Option<ClauseChange>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    recall: Option<RecallNote>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    stadium: Option<StadiumNames>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    person_name: Option<PersonNameChange>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    objects: Option<ObjectNames>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    prize: Option<PrizeNote>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    rule: Option<RuleNote>,
}

impl StoredChange {
    /// `logged`, a change of the connection called `session`, as its history keeps it.
    fn of(logged: &LoggedChange, session: &str) -> Self {
        let (plain, option) = match &logged.undo {
            None => (true, None),
            Some(Undo::Recall(option)) => (true, Some(option.clone())),
            Some(_) => (false, None),
        };
        Self {
            session: session.to_owned(),
            id: logged.id,
            at: logged.at,
            name: logged.name.clone(),
            change: logged.change.clone(),
            batch: logged.batch,
            plain,
            option,
            moved: logged.moved.clone(),
            captaincy: logged.captaincy.clone(),
            tie: logged.tie.clone(),
            clause: logged.clause.clone(),
            recall: logged.recall.clone(),
            stadium: logged.stadium.clone(),
            person_name: logged.person_name.clone(),
            objects: logged.objects.clone(),
            prize: logged.prize.clone(),
            rule: logged.rule.clone(),
        }
    }

    /// The change as the log lists it: numbered `id`, in its mass edit `batch` as the log numbers them, written before
    /// this connection. Undo may take it back only if it was plain, as `Connection::check_earlier` works out further.
    fn into_logged(self, id: usize, batch: Option<u32>) -> LoggedChange {
        let substitutes = SubstitutionNote::of(&self.change);
        LoggedChange {
            id,
            at: self.at,
            name: self.name,
            change: self.change,
            undone_at: None,
            batch,
            earlier: true,
            undoable: self.plain,
            in_game: None,
            moved: self.moved,
            captaincy: self.captaincy,
            tie: self.tie,
            clause: self.clause,
            recall: self.recall,
            stadium: self.stadium,
            person_name: self.person_name,
            objects: self.objects,
            prize: self.prize,
            rule: self.rule,
            substitutes,
            note: None,
            redoable: false,
            stored: Some(StoredKey { session: self.session, id: self.id }),
            undo: self.option.map(Undo::Recall),
        }
    }
}

/// `logged`, a change of the connection called `session` (see `History::session`), as its history lists it to a later
/// connection (see `StoredChange::into_logged`), with its id, its mass edit and whether it was undone: an earlier
/// change, which Undo takes back only where `Connection::check_earlier` lets it.
fn as_earlier(logged: &LoggedChange, session: &str) -> LoggedChange {
    let earlier = StoredChange::of(logged, session).into_logged(logged.id, logged.batch);
    LoggedChange { undone_at: logged.undone_at, ..earlier }
}

/// Takes the changes of the connection called `session` in `log` for earlier ones (see `as_earlier`); those listed from
/// the history already stay as they are.
fn take_as_earlier(log: &mut [LoggedChange], session: &str) {
    for logged in log.iter_mut().filter(|logged| !logged.earlier) {
        *logged = as_earlier(logged, session);
    }
}

/// The records of how the players of one career develop (see `fmlibre_core::Timeline`), in a file of its own, named
/// as the career's history is. A record is added to its end when one is due, as the lists are read and as the game
/// moves on while the app stays connected (see `Connection::record_as_game_moves_on`). The file is written whole only
/// once enough of it is thinned away (see `Timeline::rewrite_due`).
struct Records {
    /// The file; none without a data folder or a known career, and then nothing is recorded.
    path: Option<PathBuf>,
    timeline: Timeline,
}

impl Records {
    /// The records of the career `save` in `folder`, thinned (see `Timeline::thin`). A file with enough lines thinned
    /// away is written anew from what was kept; else a record cut short at its end, by a crash say, is cut off, so that
    /// the next one follows the last whole one.
    fn open(folder: Option<&Path>, save: Option<&str>) -> Self {
        let path = folder.zip(save).map(|(folder, save)| folder.join(timeline_file_name(save)));
        let Some(bytes) = path.as_deref().and_then(|path| std::fs::read(path).ok()) else {
            return Self { path, timeline: Timeline::new() };
        };
        let (timeline, taken) = Timeline::read(&bytes);
        let rewritten = timeline.rewrite_due() && path.as_deref().is_some_and(|path| rewrite_records(path, &timeline));
        if !rewritten
            && taken < bytes.len()
            && let Some(file) = path.as_deref().and_then(|path| OpenOptions::new().write(true).open(path).ok())
        {
            let _ = file.set_len(taken as u64);
        }
        Self { path, timeline }
    }

    /// Takes the record of `date`, the game's date, when one is due (see `Timeline::record`), from `players` as the
    /// lists have them (their UIDs and `timeline_values`), and adds it to the file. A file that cannot be written only
    /// means that it lacks the record. A record that makes another a year old has the records thinned in memory, and
    /// in the file the next time it is read.
    fn take(&mut self, date: FmDate, players: impl IntoIterator<Item = (u32, Vec<Option<i32>>)>) {
        let Some(path) = &self.path else {
            return;
        };
        let Some(record) = self.timeline.record(date, now_ms(), players) else {
            return;
        };
        if let Some(folder) = path.parent() {
            let _ = std::fs::create_dir_all(folder);
        }
        // The whole record in one write, added to the end of the file.
        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
            let _ = file.write_all(&record);
        }
        if self.timeline.thinning_due() {
            self.timeline.thin();
        }
    }
}

/// Writes the file of a career's records at `path` anew from `timeline` (see `Timeline::to_bytes`): beside it first,
/// then in its place, so that a crash leaves either the old file or the new one whole. Whether it did.
fn rewrite_records(path: &Path, timeline: &Timeline) -> bool {
    let Some(bytes) = timeline.to_bytes() else {
        return false;
    };
    let beside = path.with_extension("gz.new");
    let written = std::fs::write(&beside, bytes).and_then(|()| std::fs::rename(&beside, path));
    if written.is_err() {
        let _ = std::fs::remove_file(&beside);
    }
    written.is_ok()
}

/// The name of the file of the records of the career `save`, such as `Steam-12345.jsonl.gz`: the name of its history
/// (see `history_file_name`), and what the file is, lines of JSON, each compressed on its own.
fn timeline_file_name(save: &str) -> String {
    format!("{}.gz", history_file_name(save))
}

/// What a reload keeps of the connection before while the game has the same career: its change log, its history and
/// the records of its players. With what tells whether the game has loaded a save since the lists were read, once the
/// log's own changes are to be taken for earlier ones (see `Connection::forget_places`): whether the game said so (see
/// `Session::save_changed`), and where the lists found the people, clubs and national teams of those changes.
struct Kept {
    save: Option<String>,
    log: Vec<LoggedChange>,
    history: History,
    records: Records,
    loaded: bool,
    places: HashSet<(Entity, u32, u64)>,
}

/// Where the app keeps the history of each career's changes (see `History`) and the records of how its players
/// develop (see `Records`); none when it has no data folder.
#[derive(Clone)]
struct DataFolders {
    history: Option<PathBuf>,
    timeline: Option<PathBuf>,
    /// The file that keeps the careers' names (see `careers.rs`).
    careers: Option<PathBuf>,
    /// The file that keeps the templates (see `Templates`).
    templates: Option<PathBuf>,
}

/// Where the app remembers what was frozen in each save; none when it has no data folder.
struct FrozenFile(Option<PathBuf>);

/// The folder exports are written to; none when there is no documents folder.
struct ExportsFolder(Option<PathBuf>);

/// What an export wrote, and where.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ExportReport {
    /// The file, and its name and folder apart.
    path: PathBuf,
    file: String,
    folder: PathBuf,
    /// The players, staff or clubs written.
    count: usize,
    /// Players, staff or clubs whose objects changed while they were read: left out.
    skipped: usize,
}

/// What connecting froze again of what was frozen in the save before (see `Connection::restore_frozen`).
#[derive(Clone, Default, Serialize)]
#[serde(rename_all = "camelCase")]
struct Refrozen {
    /// The players whose attributes are frozen again, by name.
    players: Vec<String>,
    /// The members of staff whose attributes are frozen again, by name.
    staff: Vec<String>,
    /// The clubs whose money is frozen again, by name.
    clubs: Vec<String>,
    /// The players whose energy and match sharpness are frozen again, by name.
    fitness: Vec<String>,
    /// The players whose positions are frozen again, by name.
    positions: Vec<String>,
    /// The stadiums given the names the editor gave them again, by their new names.
    stadiums: Vec<String>,
    /// The players whose boost holds again, as the game is on its day (see `Connection::settle_boosts`), by name.
    boosted: Vec<String>,
    /// The players whose attributes were put back as they were before their boost, its day being over, by name.
    put_back: Vec<String>,
    /// The players whose development the editor paces again, by name.
    development: Vec<String>,
    /// How many are left for later, still remembered: the editor has no profile for this version of the game, or a
    /// check did not pass.
    waiting: usize,
}

impl Refrozen {
    fn is_empty(&self) -> bool {
        self.players.is_empty()
            && self.staff.is_empty()
            && self.clubs.is_empty()
            && self.fitness.is_empty()
            && self.positions.is_empty()
            && self.stadiums.is_empty()
            && self.boosted.is_empty()
            && self.put_back.is_empty()
            && self.development.is_empty()
            && self.waiting == 0
    }
}

/// Where the game's array of clubs begins now; none when it cannot be read.
fn clubs_begin(session: &Session) -> Option<u64> {
    let array = session.arrays.clubs.as_ref()?;
    array.locate(&session.process, &session.plugin).ok().map(|(begin, _)| begin)
}

/// What tells one save from another: the storefront, and the managers that human players control in it, whom each
/// new save makes afresh. None when the lists name no human manager.
fn save_of(session: &Session, humans: &[u32]) -> Option<String> {
    if humans.is_empty() {
        return None;
    }
    let managers: Vec<String> = humans.iter().map(u32::to_string).collect();
    Some(format!("{:?}:{}", session.game.storefront, managers.join("+")))
}

/// Keeps the fields `fields` of each person in `held` (players, or members of staff: `target_of` finds where one is)
/// from getting worse than they are held at (see `Connection::hold_frozen`): worse is lower, or higher where lower is
/// better.
fn hold_people(
    session: &Session,
    target_of: impl Fn(u32) -> Option<Target>,
    held: &mut BTreeMap<u32, BTreeMap<String, i64>>,
    fields: &[Field],
) {
    for (&uid, limits) in held.iter_mut() {
        let Some(target) = target_of(uid) else {
            continue;
        };
        let Ok(values) = session.read_fields(&target, fields) else {
            continue;
        };
        for (field, now) in fields.iter().zip(values) {
            let (Some(now), Some(limit)) = (now, limits.get_mut(&field.key)) else {
                continue;
            };
            let worse = if LOWER_IS_BETTER.contains(&field.key.as_str()) { now > *limit } else { now < *limit };
            if worse {
                // Only while the game still holds what was read: a day it is working out is left to it.
                let _ = session.write_field_if(&target, field, now, *limit);
            } else {
                *limit = now;
            }
        }
    }
}

/// Keeps the position ratings of each player in `held` exactly at what they are held at:
/// if the game's simulation engine tries to raise or lower them, what the user set is put back.
fn hold_positions(
    session: &Session,
    target_of: impl Fn(u32) -> Option<Target>,
    held: &mut BTreeMap<u32, BTreeMap<String, i64>>,
    fields: &[Field],
) {
    for (&uid, targets) in held.iter_mut() {
        let Some(target) = target_of(uid) else {
            continue;
        };
        let Ok(values) = session.read_fields(&target, fields) else {
            continue;
        };
        for (field, now) in fields.iter().zip(values) {
            let (Some(now), Some(target_val)) = (now, targets.get_mut(&field.key)) else {
                continue;
            };
            if now != *target_val {
                let _ = session.write_field_if(&target, field, now, *target_val);
            }
        }
    }
}

/// A mass edit that was worked out and shown, waiting to be applied as it was shown.
struct PendingMass {
    id: u32,
    entity: Entity,
    planned: Vec<Planned>,
}

/// A recipe that was worked out and shown, waiting to be applied as it was shown.
struct PendingRecipe {
    id: u32,
    plan: RecipePlan,
}

/// Whether a change of this tie can change the secondary nationalities or trainings the player filters match on.
fn tie_changes_relations(tie: Tie) -> bool {
    matches!(tie, Tie::Nationality | Tie::TrainedInNation | Tie::TrainedAtClub)
}

impl Connection {
    /// Reads every list. The change log is the one `kept` by a reload while the game has the same career, its own
    /// changes taken for earlier ones if the game has loaded a save meanwhile (see `forget_places`), or else the one
    /// the history of the career in `folder` lists (see `History`), checked against the game (see `check_earlier`). A
    /// mass edit previewed before is dropped, since its people may have moved. Nothing is frozen yet, and no record of
    /// the players taken: the caller takes one (see `take_record`) once the boosts are settled.
    fn load(session: Arc<Session>, folders: &DataFolders, kept: Option<Kept>) -> Result<Self, Failure> {
        // The game may have loaded a save or moved on since the checks last ran; the date the lists' ages are worked
        // out from is one of them.
        session.recheck();
        #[cfg(target_os = "macos")]
        let mut report_tabs = current_person::ReportTabs::default();
        // The file the save is in is looked for while the lists are read, and the lists are read at the same time as
        // one another: each takes a while, and none needs another to be read first.
        let (file, players, staff, clubs, nationals) = std::thread::scope(|scope| {
            #[cfg(target_os = "macos")]
            if session.fingerprint == current_person::BUILD {
                scope.spawn(|| report_tabs = current_person::ReportTabs::locate(&session.process));
            }
            // A list that panics while being read panics here, as it did when the lists were read one after another.
            fn joined<T>(handle: std::thread::ScopedJoinHandle<'_, T>) -> T {
                handle.join().unwrap_or_else(|panic| std::panic::resume_unwind(panic))
            }
            let file = scope.spawn(|| std::env::var_os(NO_SAVE_FILE).is_none().then(|| session.save_file()).flatten());
            let staff = scope.spawn(|| session.staff());
            let clubs = scope.spawn(|| session.clubs().map(ClubIndex::new));
            let nationals = scope.spawn(|| session.national_teams().map(NationalIndex::new));
            let players = session.players().map(PlayerIndex::new);
            (file.join().ok().flatten(), players, joined(staff), joined(clubs), joined(nationals))
        });
        let (players, staff, clubs) = (players?, staff?, clubs?);
        let human_clubs = staff.iter().filter(|member| member.is_human).filter_map(|member| member.club_uid).collect();
        let mut humans: Vec<u32> = staff.iter().filter(|member| member.is_human).map(|member| member.uid).collect();
        humans.sort_unstable();
        // The career: its human managers, and the file its save is in where that is known.
        let save = save_of(&session, &humans).map(|managers| careers::key_of(&managers, file.as_ref()));
        let staff = StaffIndex::new(staff);
        let (history, log, records, reread) = match kept {
            Some(kept) if kept.save == save => (kept.history, kept.log, kept.records, Some((kept.loaded, kept.places))),
            _ => {
                let (history, log) = History::open(folders.history.as_deref(), save.as_deref());
                (history, log, Records::open(folders.timeline.as_deref(), save.as_deref()), None)
            }
        };
        let next_id = log.iter().filter_map(|logged| logged.batch).max().unwrap_or(0) + 1;
        let frozen = Frozen::default();
        // The clubs were just read, from this save.
        let begin = clubs_begin(&session).unwrap_or(0);
        let clubs_seen = ClubsSeen {
            same_save: Some(true),
            checked: Some(Instant::now()),
            ..ClubsSeen::unknown(begin, session.loads())
        };
        let people = OnceCell::new();
        let mut connection = Self {
            session,
            #[cfg(target_os = "macos")]
            report_tabs,
            players,
            relations_read: false,
            medical_read: false,
            staff,
            clubs,
            nationals,
            human_clubs,
            log,
            history,
            records,
            mass: None,
            recipe: None,
            next_id,
            frozen,
            save,
            file,
            career: Career::default(),
            held_back: false,
            clubs_seen,
            people,
            prizes: None,
            substitutes: None,
            rules: None,
            boosts_over: Vec::new(),
            fixtures: None,
            writes: 0,
            orders: BTreeMap::new(),
            load_ms: 0,
        };
        // The game has loaded a save since the log's own changes were written: it says so, or, where it cannot, the
        // objects they were written to are no longer where they were.
        if let Some((loaded, places)) = reread
            && (loaded || connection.moved(&places))
        {
            connection.forget_places();
        }
        connection.check_earlier();
        Ok(connection)
    }

    /// Where the lists found the person, club or national team of each change of this connection that is not undone.
    fn places(&self) -> HashSet<(Entity, u32, u64)> {
        let own = self.log.iter().filter(|logged| !logged.earlier && logged.undone_at.is_none());
        own.filter_map(|logged| {
            let (entity, uid) = (logged.change.entity, logged.change.uid);
            self.target(entity, uid).ok().map(|(target, _)| (entity, uid, target.address))
        })
        .collect()
    }

    /// Whether one of `places` (see `places`) is not where the lists found it now: the game has made its objects anew,
    /// as it does when it loads a save, or let go of one.
    fn moved(&self, places: &HashSet<(Entity, u32, u64)>) -> bool {
        places.iter().any(|&(entity, uid, address)| {
            self.target(entity, uid).ok().is_none_or(|(target, _)| target.address != address)
        })
    }

    /// Takes the changes of this connection for earlier ones (see `as_earlier`) once the game has loaded a save since
    /// they were written, as a restart would: what undoing a move, healing, a tie, a clause, ... writes to, the game's
    /// lists and records as they were then, is gone, and a value goes back only as a new edit would write it, with
    /// every check, while the game holds the value written (see `undo_earlier`).
    fn forget_places(&mut self) {
        take_as_earlier(&mut self.log, &self.history.session);
    }

    /// Whether the players as the lists have them are recorded: the app has a file for the career, the game's date is
    /// known, and the checks of the players' own values and of their attributes pass. On a build whose layout does
    /// not check out nothing is recorded, as nothing is written there.
    fn records_players(&self) -> bool {
        let health = self.session.health();
        self.records.path.is_some()
            && self.session.game_date().is_some()
            && health.passed(Check::Players)
            && health.passed(Check::Attributes)
    }

    /// Takes the record of the players for the game's date, when one is due (see `Records::take`). Not while a boost
    /// holds: the record would take its values for the players' own.
    fn take_record(&mut self) {
        if self.frozen.boosts.values().any(|boost| boost.active) {
            return;
        }
        if let Some(date) = self.session.game_date().filter(|_| self.records_players()) {
            let frozen = &self.frozen;
            let values =
                self.players.iter().map(|player| (player.uid, timeline_values(player, frozen.given(player.uid))));
            self.records.take(date, values);
        }
    }

    /// For each change listed from before this connection: whether Undo may take it back, and, unless it is undone,
    /// whether the game holds what it wrote (see `in_game`). An earlier change is undone as a new edit back to its old
    /// value would be (see `undo_earlier`), so only one whose undo was writing values back (see `StoredChange::plain`),
    /// of a field that is not a pointer (the objects it pointed at are gone once the game has loaded a save), to a value
    /// the editor writes.
    fn check_earlier(&mut self) {
        if !self.log.iter().any(|logged| logged.earlier) {
            return;
        }
        let fields: HashMap<(Entity, String), Field> =
            [Entity::Player, Entity::Staff, Entity::Club, Entity::NationalTeam]
                .into_iter()
                .flat_map(|entity| self.session.fields(entity))
                .map(|field| ((field.entity, field.key.clone()), field))
                .collect();
        let writes_back = |change: &Change| {
            let field = fields.get(&(change.entity, change.field.clone()));
            field.is_some_and(|field| field.kind != Kind::Pointer && field.takes(change.old))
        };
        let mut nations = None;
        let checked: Vec<(usize, bool, Option<bool>)> = self
            .log
            .iter()
            .enumerate()
            .filter(|(_, logged)| logged.earlier)
            .map(|(at, logged)| {
                let option = match &logged.undo {
                    Some(Undo::Recall(option)) => Some(option),
                    _ => None,
                };
                let undoable = logged.undoable && writes_back(&logged.change) && option.is_none_or(writes_back);
                let in_game = logged.undone_at.is_none().then(|| self.in_game(logged, &fields, &mut nations)).flatten();
                (at, undoable, in_game)
            })
            .collect();
        for (at, undoable, in_game) in checked {
            self.log[at].undoable = undoable;
            self.log[at].in_game = in_game;
        }
    }

    /// Whether the game holds what the earlier change `logged` wrote: a value as read now (a nation or a city of birth
    /// by its name), a club or a job as the lists just read have it, a stadium's or a player's name as read now. None
    /// where that is not looked at: healing and lifting bans (the game brings new ones), cohesion, tactics, retirement,
    /// ties, clauses and captaincies. `fields` are the fields by entity and key; `nations` keeps the nations of the
    /// lists once they are worked out.
    fn in_game(
        &self,
        logged: &LoggedChange,
        fields: &HashMap<(Entity, String), Field>,
        nations: &mut Option<Vec<Nation>>,
    ) -> Option<bool> {
        let change = &logged.change;
        let uid = change.uid;
        match (change.entity, change.field.as_str()) {
            (Entity::Player, "club") => self.players.get(uid).map(|p| i64::from(p.club_uid.unwrap_or(0)) == change.new),
            (Entity::Staff, "club") => self.staff.get(uid).map(|s| i64::from(s.club_uid.unwrap_or(0)) == change.new),
            (Entity::Staff, "contract.job") => self.staff.get(uid).map(|s| s.job.map(i64::from) == Some(change.new)),
            (Entity::Club, "stadium.name") => {
                let to = &logged.stadium.as_ref()?.to;
                let now = self.session.stadium_name(self.clubs.get(uid)?).ok()?;
                Some(now.name == *to)
            }
            (Entity::Player, key) if key.starts_with("name.") => {
                let to = &logged.person_name.as_ref()?.to;
                let now = self.session.player_names(self.players.get(uid)?).ok()?;
                Some(Self::name_of_kind(key, &now)? == to)
            }
            (Entity::Staff, key) if key.starts_with("name.") => {
                let to = &logged.person_name.as_ref()?.to;
                let now = self.session.staff_names(self.staff.get(uid)?).ok()?;
                Some(Self::name_of_kind(key, &now)? == to)
            }
            (entity, key) => {
                let field = fields.get(&(entity, key.to_owned()))?;
                let (target, _) = self.target(entity, uid).ok()?;
                let now = self.session.read_field(&target, field).ok()?;
                if field.kind != Kind::Pointer {
                    return Some(now == change.new);
                }
                let to = logged.objects.as_ref()?.to.as_ref()?;
                Some(self.object_name(key, now, nations).as_ref() == Some(to))
            }
        }
    }

    /// The name of the kind `key` names (`name.first`, `name.last`, `name.common` or `name.full`), as `names` has it;
    /// none where `key` names another field.
    fn name_of_kind<'a>(key: &str, names: &'a PersonNames) -> Option<&'a Option<String>> {
        match key {
            "name.first" => Some(&names.first),
            "name.last" => Some(&names.last),
            "name.common" => Some(&names.common),
            "name.full" => Some(&names.full),
            _ => None,
        }
    }

    /// The name of the nation or the city (as the field `key` says) at `address`, as the game has it now; `nations`
    /// keeps the nations of the lists once they are worked out.
    fn object_name(&self, key: &str, address: i64, nations: &mut Option<Vec<Nation>>) -> Option<String> {
        match key {
            "nation" => nations
                .get_or_insert_with(|| self.nations())
                .iter()
                .find(|nation| nation.address == address as u64)
                .map(|nation| nation.name.clone()),
            "city_of_birth" => self.session.city_at(address as u64).map(|city| city.name),
            _ => None,
        }
    }

    /// For a change of a field that points at one of the game's objects, the names of the objects it pointed at and
    /// points at: they outlive the addresses the change is logged with.
    fn objects_of(&self, change: &Change) -> Option<ObjectNames> {
        // The fields of kind `Kind::Pointer`: a person's nation and a player's city of birth. By key, as this is asked
        // for every change of a mass edit, and none of these is ever part of one.
        if !matches!(change.field.as_str(), "nation" | "city_of_birth") {
            return None;
        }
        let mut nations = None;
        Some(ObjectNames {
            from: self.object_name(&change.field, change.old, &mut nations),
            to: self.object_name(&change.field, change.new, &mut nations),
        })
    }

    /// Whom the game's ids of people name: read once for these lists, a read for each player, and kept until they
    /// are read again.
    fn people(&self) -> &People {
        self.people.get_or_init(|| self.session.people(&self.players))
    }

    /// Opens the career the lists were read from, as the app connects to it or finds it loaded: notes it among the
    /// careers, and freezes and speeds up again what was in it before (see `restore_frozen`). Where the save's file is
    /// not known the app cannot tell the career from a copy of it, so that waits for the user's word (see `turn_on`),
    /// and stays remembered meanwhile.
    fn open_career(&mut self, path: Option<&Path>, folders: &DataFolders) -> Refrozen {
        if let (Some(key), Some(careers)) = (&self.save, &folders.careers) {
            let mut known = Careers::read(careers);
            self.career = known.seen(key, self.file.as_ref(), now_ms());
            let _ = known.write(careers);
        }
        self.held_back = self.file.is_none() && self.remembered(path).is_some_and(|entry| !entry.is_empty());
        if self.held_back { Refrozen::default() } else { self.restore_frozen(path) }
    }

    /// Turns on what waited for the user's word (see `open_career`).
    fn turn_on(&mut self, path: Option<&Path>) -> Refrozen {
        self.held_back = false;
        self.restore_frozen(path)
    }

    /// What the file at `path` remembers as frozen, sped up and held in this career.
    fn remembered(&self, path: Option<&Path>) -> Option<RememberedSave> {
        Remembered::read(path?).saves.remove(self.save.as_ref()?)
    }

    /// Whether the app has kept nothing for this career yet: nothing frozen or held, and no change written.
    fn new_to_the_app(&self, path: Option<&Path>) -> bool {
        self.log.is_empty() && self.frozen.is_empty() && self.remembered(path).is_none_or(|entry| entry.is_empty())
    }

    /// What the window shows about the career (see `CareerInfo`).
    fn career_info(&self, path: Option<&Path>, folders: &DataFolders) -> Option<CareerInfo> {
        let key = self.save.as_ref()?;
        let remembered = path.map(Remembered::read).unwrap_or_default();
        let (frozen, development) = if self.held_back {
            remembered.saves.get(key).map_or((0, 0), RememberedSave::counts)
        } else {
            let frozen = &self.frozen;
            let held = [&frozen.attributes, &frozen.fitness, &frozen.positions, &frozen.staff];
            (held.iter().map(|held| held.len()).sum::<usize>() + frozen.money.len(), frozen.development.len())
        };
        // A save the app has not seen may be a career it knows under another file's name, or from before files were
        // told apart: the careers of the same managers the app kept something for.
        let mut earlier = Vec::new();
        if careers::has_file(key) && self.new_to_the_app(path) {
            let known = folders.careers.as_deref().map(Careers::read).unwrap_or_default();
            let managers = careers::managers_of(key);
            let mut keys: Vec<&str> = known.others_of(key).into_iter().map(|(other, _)| other.as_str()).collect();
            if !keys.contains(&managers) {
                keys.push(managers);
            }
            for other in keys {
                let (frozen, development) = remembered.saves.get(other).map_or((0, 0), RememberedSave::counts);
                let held = remembered.saves.get(other).is_some_and(|entry| !entry.is_empty());
                let history = folders.history.as_ref().map(|folder| folder.join(history_file_name(other)));
                let changes = history.as_deref().map_or(0, |path| read_history(path).0.len());
                if held || changes > 0 {
                    let career = known.careers.get(other).cloned().unwrap_or_default();
                    earlier.push(EarlierCareer {
                        key: other.to_owned(),
                        name: career.shown_name().map(str::to_owned),
                        test: career.test,
                        frozen,
                        development,
                        changes,
                    });
                }
            }
            earlier.truncate(EARLIER_SHOWN);
        }
        Some(CareerInfo {
            name: self.career.shown_name().map(str::to_owned),
            named: self.career.name.is_some(),
            test: self.career.test,
            file_known: self.file.is_some(),
            held_back: self.held_back,
            frozen,
            development,
            earlier,
        })
    }

    /// Continues the career `from` in this save: what the app kept for it (what was frozen, sped up and held in it, its
    /// history and its records, its name) is this career's from now on, and is turned on as a connection turns it on.
    /// For a save the app has not seen that is a career it knows: one saved under another name, or one from before save
    /// files were told apart. Refused once something was written or frozen in this career, and for a career of other
    /// managers.
    fn continue_career(&mut self, from: &str, path: Option<&Path>, folders: &DataFolders) -> Result<Refrozen, Failure> {
        let key = self.save.clone().ok_or_else(|| Failure::new("career.none", "This save has no human manager."))?;
        if from == key || careers::managers_of(from) != careers::managers_of(&key) {
            return Err(Failure::new("career.other", "That is not another career of this save's managers."));
        }
        if !self.new_to_the_app(path) {
            return Err(Failure::new("career.started", "Something was already written or frozen in this career."));
        }
        let moved = |err: std::io::Error| Failure::new("career.files", err.to_string());
        if let Some(path) = path {
            let mut remembered = Remembered::read(path);
            if let Some(entry) = remembered.saves.remove(from) {
                remembered.saves.insert(key.clone(), entry);
                remembered.write(path).map_err(moved)?;
            }
        }
        let history = folders.history.as_ref().map(|folder| (folder, history_file_name(from), history_file_name(&key)));
        let records =
            folders.timeline.as_ref().map(|folder| (folder, timeline_file_name(from), timeline_file_name(&key)));
        for (folder, old, new) in [history, records].into_iter().flatten() {
            let old = folder.join(old);
            if old.exists() {
                std::fs::rename(&old, folder.join(new)).map_err(moved)?;
            }
        }
        if let Some(careers) = &folders.careers {
            let mut known = Careers::read(careers);
            let old = known.careers.remove(from).unwrap_or_default();
            let career = known.careers.entry(key.clone()).or_default();
            career.name = old.name;
            career.test = old.test;
            career.favourites = old.favourites;
            career.recent = old.recent;
            self.career = known.seen(&key, self.file.as_ref(), now_ms());
            known.write(careers).map_err(moved)?;
        }
        let (history, log) = History::open(folders.history.as_deref(), Some(&key));
        self.history = history;
        self.log = log;
        self.records = Records::open(folders.timeline.as_deref(), Some(&key));
        self.next_id = self.log.iter().filter_map(|logged| logged.batch).max().unwrap_or(0) + 1;
        self.check_earlier();
        let refrozen = self.restore_frozen(path);
        self.take_record();
        Ok(refrozen)
    }

    /// Changes what the app keeps about this career (its name, whether it is a save to try things in) with `change`.
    fn change_career(&mut self, folders: &DataFolders, change: impl FnOnce(&mut Career)) -> Result<(), Failure> {
        let (Some(key), Some(careers)) = (&self.save, &folders.careers) else {
            return Err(Failure::new("career.none", "This save has no human manager."));
        };
        let mut known = Careers::read(careers);
        let career = known.careers.entry(key.clone()).or_default();
        change(career);
        self.career = career.clone();
        known.write(careers).map_err(|err| Failure::new("career.files", err.to_string()))
    }

    /// Unfreezes everything frozen in this career: the attributes, energy and positions of its players, the attributes
    /// of its staff and the money of its clubs, also what waits for the user's word. The names given to stadiums, the
    /// squad rules held and the boosts of a match day stay. How many freezes went.
    fn unfreeze_all(&mut self, path: Option<&Path>) -> usize {
        let waiting = self.remembered(path).map_or(0, |entry| entry.counts().0);
        let frozen = &mut self.frozen;
        let held = [&mut frozen.attributes, &mut frozen.fitness, &mut frozen.positions, &mut frozen.staff];
        let on: usize = held.into_iter().map(|held| std::mem::take(held).len()).sum::<usize>()
            + std::mem::take(&mut frozen.money).len();
        self.remember(path, |save| {
            save.players.clear();
            save.staff.clear();
            save.clubs.clear();
            save.fitness.clear();
            save.positions.clear();
        });
        self.settle_held_back(path);
        on.max(waiting)
    }

    /// Gives every player of this career the game's own pace of development again, also those whose pace waits for
    /// the user's word. How many had a pace.
    fn normal_development(&mut self, path: Option<&Path>) -> usize {
        let waiting = self.remembered(path).map_or(0, |entry| entry.counts().1);
        let on = std::mem::take(&mut self.frozen.development).len();
        self.remember(path, |save| {
            save.development.clear();
            save.paces.clear();
        });
        self.settle_held_back(path);
        on.max(waiting)
    }

    /// Nothing waits for the user's word once nothing is remembered.
    fn settle_held_back(&mut self, path: Option<&Path>) {
        if self.held_back && self.remembered(path).is_none_or(|entry| entry.is_empty()) {
            self.held_back = false;
        }
    }

    /// Freezes again what was frozen in this save before, as the file at `path` remembers it: the attributes, energy,
    /// match sharpness and positions of its players and the money of its clubs, each held from what it is now. Only on
    /// a build the editor has a profile for and only where its checks let it write: on any other, after an update of
    /// the game say, nothing is frozen, and the file keeps them for later. What is no longer in the lists (a player who
    /// retired) is forgotten.
    fn restore_frozen(&mut self, path: Option<&Path>) -> Refrozen {
        let mut refrozen = Refrozen::default();
        let (Some(path), Some(save)) = (path, self.save.clone()) else {
            return refrozen;
        };
        let mut remembered = Remembered::read(path);
        let Some(entry) = remembered.saves.get_mut(&save) else {
            return refrozen;
        };
        let count = entry.players.len()
            + entry.staff.len()
            + entry.clubs.len()
            + entry.fitness.len()
            + entry.positions.len()
            + entry.stadiums.len()
            + entry.paces.len();
        // The speeds of versions before paces become the paces they about gave, unless a player has one already.
        let converted = !entry.development.is_empty();
        for (uid, speed) in std::mem::take(&mut entry.development) {
            if let Some(per_month) = development::pace_of_speed(speed) {
                entry.paces.entry(uid).or_insert_with(|| Pace::new(per_month));
            }
        }
        entry.players.retain(|&uid| self.players.get(uid).is_some());
        entry.staff.retain(|&uid| self.staff.get(uid).is_some());
        entry.clubs.retain(|&uid| self.clubs.get(uid).is_some());
        entry.fitness.retain(|&uid| self.players.get(uid).is_some());
        entry.positions.retain(|&uid| self.players.get(uid).is_some());
        entry.stadiums.retain(|&uid, _| self.clubs.get(uid).is_some());
        entry.paces.retain(|&uid, pace| self.players.get(uid).is_some() && development::offered(pace.per_month));
        let (players, staff) = (entry.players.clone(), entry.staff.clone());
        let (clubs, fitness, positions) = (entry.clubs.clone(), entry.fitness.clone(), entry.positions.clone());
        let stadiums = entry.stadiums.clone();
        let rules = entry.rules.clone();
        let paces = entry.paces.clone();
        self.frozen.boosts = entry.boosts.clone();
        let kept = players.len() + staff.len() + clubs.len() + fitness.len() + positions.len() + stadiums.len();
        if converted || kept + paces.len() < count {
            remembered.saves.retain(|_, save| !save.is_empty());
            let _ = remembered.write(path);
        }
        let safe = self.session.known_build() && self.session.process.can_write();
        for uid in players {
            match safe.then(|| self.freeze_player(uid)) {
                Some(Ok(())) => refrozen.players.push(self.player_name(uid)),
                _ => refrozen.waiting += 1,
            }
        }
        for uid in staff {
            match safe.then(|| self.freeze_member(uid)) {
                Some(Ok(())) => refrozen.staff.push(self.staff_name(uid)),
                _ => refrozen.waiting += 1,
            }
        }
        for uid in fitness {
            match safe.then(|| self.freeze_fitness(uid)) {
                Some(Ok(())) => refrozen.fitness.push(self.player_name(uid)),
                _ => refrozen.waiting += 1,
            }
        }
        for uid in clubs {
            match safe.then(|| self.freeze_club(uid)) {
                Some(Ok(())) => refrozen.clubs.push(self.club_name(uid)),
                _ => refrozen.waiting += 1,
            }
        }
        for uid in positions {
            match safe.then(|| self.freeze_positions(uid)) {
                Some(Ok(())) => refrozen.positions.push(self.player_name(uid)),
                _ => refrozen.waiting += 1,
            }
        }
        for (uid, held) in stadiums {
            if safe && self.give_stadium_name(uid, &held.name) {
                refrozen.stadiums.push(held.name.clone());
                self.frozen.stadiums.insert(uid, held);
            } else {
                refrozen.waiting += 1;
            }
        }
        // The squad rules held in this save are held again, and written again where the game has its own counts back.
        if safe {
            self.frozen.rules = rules;
            self.give_held_rules();
        } else {
            refrozen.waiting += rules.len();
        }
        // The players whose development was paced are paced again, each line going on from where it was: a line that
        // was started counts the days the game played while the editor was not connected, and lifts him to it at once.
        let ability_writable = safe && self.ability_field().is_ok();
        for (uid, pace) in paces {
            if ability_writable {
                self.frozen.development.insert(uid, pace);
                refrozen.development.push(self.player_name(uid));
            } else {
                refrozen.waiting += 1;
            }
        }
        self.frozen.development_read = None;
        self.settle_boosts(Some(path), &mut refrozen, true);
        refrozen
    }

    /// Gives each of the players `uids` the development pace `per_month`, in hundredths of a point of current ability a
    /// month: while the app is connected, he has at least as much as a line rising by it from what he has now says, up
    /// to his potential, and the game spreads what he is given over his attributes at his next step of development (see
    /// `development.rs`). A pace of 0 takes it away: he develops at the game's own pace again. Refused while abilities
    /// may not be written. The file at `path` remembers it for this save, and the app paces them again when it connects
    /// to the save another time. Returns how many of them have that pace now: those no longer in the lists are left out.
    fn speed_up(&mut self, path: Option<&Path>, uids: Vec<u32>, per_month: u16) -> Result<usize, Failure> {
        if per_month != 0 {
            if !development::offered(per_month) {
                let failure = Failure::new("development.speed", format!("No development pace {per_month}."));
                return Err(failure.with("speed", per_month));
            }
            self.ability_field()?;
        }
        let uids: Vec<u32> = uids.into_iter().filter(|&uid| self.players.get(uid).is_some()).collect();
        let latest = |uid: u32| self.records.timeline.latest(uid, DEVELOPMENT_GIVEN).map_or(0, i64::from);
        let mut paces = BTreeMap::new();
        for &uid in &uids {
            if per_month == 0 {
                self.frozen.development.remove(&uid);
                continue;
            }
            // A player paced already keeps what he was given, and his line starts again from what he has. One paced
            // before and let go of goes on from what the records say he was given, so that the game's share stays true.
            let pace =
                self.frozen.development.entry(uid).or_insert_with(|| Pace { given: latest(uid), ..Pace::new(1) });
            pace.per_month = per_month;
            pace.restart();
            paces.insert(uid, *pace);
        }
        // The hold looks at them at once, which starts their lines from what they have now.
        self.frozen.development_read = None;
        self.remember(path, |save| {
            for &uid in &uids {
                save.development.remove(&uid);
                match paces.get(&uid) {
                    Some(pace) => save.paces.insert(uid, *pace),
                    None => save.paces.remove(&uid),
                };
            }
        });
        Ok(uids.len())
    }

    /// Paces the player `uid` so that he has `ability` on the day `by`: from what he has now, at the pace that gets him
    /// there (see `development::pace_to`). Refused when `by` is not after the game's date, when `ability` is not above
    /// what he has or is above his potential, and when it needs a pace faster than the fastest. Returns the pace set.
    fn pace_to_target(&mut self, path: Option<&Path>, uid: u32, ability: i64, by: FmDate) -> Result<u16, Failure> {
        let field = self.ability_field()?;
        let today = self.session.game_date().ok_or_else(no_game_date)?;
        let days = day_number(by) - day_number(today);
        if days <= 0 {
            return Err(Failure::new("development.targetDate", "The date is not after the game's date."));
        }
        let target =
            self.players.get(uid).map(|player| player.target()).ok_or_else(|| not_found(Entity::Player, uid))?;
        let potential = self.session.field(Entity::Player, POTENTIAL)?;
        let values = self.session.read_fields(&target, &[field, potential])?;
        let (Some(now), Some(most)) = (values[0], values[1]) else {
            return Err(Failure::new("development.targetLow", "His current ability cannot be read."));
        };
        if ability <= now {
            let failure = Failure::new("development.targetLow", "He has that much current ability already.");
            return Err(failure.with("ability", now));
        }
        if ability > most.min(200) {
            let failure = Failure::new("development.targetHigh", "That is above his potential.");
            return Err(failure.with("potential", most));
        }
        let pace = development::pace_to(now, ability, days);
        let per_month = u16::try_from(pace).ok().filter(|&pace| development::offered(pace)).ok_or_else(|| {
            Failure::new("development.targetFast", "That needs more than 20 a month.").with("pace", pace)
        })?;
        self.speed_up(path, vec![uid], per_month)?;
        Ok(per_month)
    }

    /// The field of a player's current ability, which speeding up his development writes; refused, with why, while it
    /// may not be written.
    fn ability_field(&self) -> Result<Field, Failure> {
        let field = self.session.field(Entity::Player, ABILITY)?;
        if let Some(lock) = self.session.field_lock(&field) {
            return Err(EditError::Locked { field: field.key.clone(), lock }.into());
        }
        Ok(field)
    }

    /// Settles the boosts of this save once the lists were read, on connecting or a reload: the game may have loaded
    /// another save of the career since, of the boost's day or of another (see `boost::settle`). Adds to `refrozen` the
    /// players whose boost holds again and those whose attributes went back, and counts as waiting the boosts that hold
    /// while nothing can be written: a version of the game the editor has no profile for, or a check that did not pass.
    /// With `told` false, a boost that held before and holds still is not named: a reload of the same career went on
    /// holding it. A player no longer in the lists is let go of. The file at `path` remembers what changed.
    fn settle_boosts(&mut self, path: Option<&Path>, refrozen: &mut Refrozen, told: bool) {
        if self.frozen.boosts.is_empty() {
            return;
        }
        let before = self.frozen.boosts.clone();
        let players = &self.players;
        self.frozen.boosts.retain(|&uid, _| players.get(uid).is_some());
        let fields = self.attribute_fields(Entity::Player);
        let writable = self.session.known_build()
            && self.session.process.can_write()
            && fields.first().is_some_and(|field| self.session.field_lock(field).is_none());
        let today = self.session.game_date().map(FmDate::to_number).filter(|_| writable);
        if let Some(today) = today {
            for (uid, boost) in self.frozen.boosts.clone() {
                let Some(seen) = self.boost_seen(uid, &boost, &fields) else {
                    continue;
                };
                match boost::settle(&boost, today, seen) {
                    Settle::Hold => {
                        self.set_boost(uid, true);
                        if told || !boost.active {
                            refrozen.boosted.push(self.player_name(uid));
                        }
                    }
                    Settle::PutBack => match self.put_back(uid, &boost, &fields) {
                        Ok(written) => {
                            self.set_boost(uid, false);
                            if written > 0 {
                                refrozen.put_back.push(self.player_name(uid));
                            }
                        }
                        // Tried again by the hold once its day is over, or at the next reload.
                        Err(_) => refrozen.waiting += usize::from(boost.active),
                    },
                    Settle::End => self.set_boost(uid, false),
                    Settle::Keep => {}
                }
            }
        } else {
            refrozen.waiting += self.frozen.boosts.values().filter(|boost| boost.active).count();
        }
        self.frozen.boosts_unsettled = today.is_none();
        if self.frozen.boosts != before {
            self.remember_boosts(path);
        }
    }

    /// Paces the development of the players the editor was given a pace for (see `development.rs`): once the game is on
    /// another day, and at once after a pace was set, each one's current ability is read, and one who has less than his
    /// line says is given what he lacks, up to his potential; the game spreads it over his attributes at his next step
    /// of development. A player whose line waits to start has it start from what he has. Not while the game may have
    /// loaded another save since the lists were read: reading them again starts each line from what he has then. A
    /// write the game got in the way of is tried again the next day. The file at `path` remembers the lines as they are
    /// after the look, once for all of them.
    fn hold_development(&mut self, path: Option<&Path>) {
        if self.frozen.development.is_empty() || self.session.save_changed() {
            return;
        }
        let Some(today) = self.session.game_date().map(day_number) else {
            return;
        };
        if self.frozen.development_read == Some(today) {
            return;
        }
        let (Ok(ability), Ok(potential)) =
            (self.session.field(Entity::Player, ABILITY), self.session.field(Entity::Player, POTENTIAL))
        else {
            return;
        };
        let fields = [ability.clone(), potential];
        let before = self.frozen.development.clone();
        let mut raised = Vec::new();
        for (&uid, pace) in &mut self.frozen.development {
            let Some(target) = self.players.get(uid).map(|player| player.target()) else {
                continue;
            };
            let Ok(values) = self.session.read_fields(&target, &fields) else {
                continue;
            };
            let (Some(now), Some(most)) = (values[0], values[1]) else {
                continue;
            };
            if let Some(to) = pace.look(today, now, most)
                && self.session.write_field_if(&target, &ability, now, to).is_ok()
            {
                pace.gave(now, to);
                raised.push((uid, to));
            }
        }
        // The lists show the ability given, as the profile reads it.
        for (uid, to) in raised {
            self.players.update(uid, |player| player.note_change(ABILITY, to));
        }
        self.frozen.development_read = Some(today);
        if self.frozen.development != before {
            self.remember_paces(path);
        }
    }

    /// Has the file at `path` remember the paces of this save as they are, their lines and what they gave.
    fn remember_paces(&self, path: Option<&Path>) {
        let paces = self.frozen.development.clone();
        self.remember(path, |save| {
            for (uid, pace) in paces {
                save.development.remove(&uid);
                save.paces.insert(uid, pace);
            }
        });
    }

    /// Holds the attributes of each player boosted today at their best, and puts back those of each player whose day
    /// is over: the game has moved on from the match day (see `boost::tick`). Not while the game may have loaded
    /// another save since the lists were read: reading them again settles the boosts (see `settle_boosts`). The names
    /// of those put back wait for the window to ask (see `boosts_over`), and the file at `path` remembers what changed.
    /// Boosts read while nothing could be written are settled first, as reading them would have (see `settle_boosts`):
    /// once the editor may write, as after Edit anyway.
    fn hold_boosts(&mut self, path: Option<&Path>) {
        if self.frozen.boosts_unsettled && !self.session.save_changed() {
            let mut settled = Refrozen::default();
            self.settle_boosts(path, &mut settled, false);
            self.boosts_over.extend(settled.put_back);
            if self.frozen.boosts_unsettled {
                return;
            }
        }
        let mut changed = std::mem::take(&mut self.frozen.boosts_changed);
        let held: Vec<(u32, Boost)> =
            self.frozen.boosts.iter().filter(|(_, boost)| boost.active).map(|(&uid, b)| (uid, b.clone())).collect();
        let today = self.session.game_date().map(FmDate::to_number);
        if let Some(today) = today.filter(|_| !held.is_empty() && !self.session.save_changed()) {
            let fields = self.attribute_fields(Entity::Player);
            for (uid, boost) in held {
                match boost::tick(&boost, today) {
                    Settle::Hold => self.hold_at_best(uid, &boost, &fields),
                    Settle::PutBack => {
                        if let Ok(written) = self.put_back(uid, &boost, &fields) {
                            self.set_boost(uid, false);
                            changed = true;
                            if written > 0 {
                                let name = self.player_name(uid);
                                self.boosts_over.push(name);
                            }
                        }
                    }
                    Settle::End | Settle::Keep => {}
                }
            }
        }
        if changed {
            self.remember_boosts(path);
        }
    }

    /// Keeps each attribute of the player `uid` that `boost` holds at its best: what the game took is put back, while
    /// it still holds what was read. Not logged, as a freeze's writes are not.
    fn hold_at_best(&self, uid: u32, boost: &Boost, fields: &[Field]) {
        let Some(target) = self.players.get(uid).map(|player| player.target()) else {
            return;
        };
        let Ok(values) = self.session.read_fields(&target, fields) else {
            return;
        };
        for (field, now) in fields.iter().zip(values) {
            let best = best_value(field);
            if let Some(now) = now
                && now != best
                && boost.originals.contains_key(&field.key)
            {
                let _ = self.session.write_field_if(&target, field, now, best);
            }
        }
    }

    /// Gives every attribute of the player `uid` its best until the game's day `day` is over, having noted what each
    /// was (see `Boost`). All or nothing: when the game refuses a write, what was written goes back. The writes are not
    /// logged, as the boost goes back by itself; the lists show them.
    fn boost_player(&mut self, uid: u32, day: i64, fields: &[Field]) -> Result<(), Failure> {
        let target = self.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?.target();
        let values = self.session.read_fields(&target, fields)?;
        let originals = fields.iter().zip(&values).filter_map(|(field, value)| Some((field.key.clone(), (*value)?)));
        let boost = Boost { day, originals: originals.collect(), released: BTreeMap::new(), active: true };
        let mut refused = None;
        for (field, now) in fields.iter().zip(values) {
            let best = best_value(field);
            let Some(now) = now.filter(|&now| now != best) else {
                continue;
            };
            match self.session.write_field_if(&target, field, now, best) {
                Ok(change) => self.note_value(&change, best),
                Err(err) => {
                    refused = Some(err);
                    break;
                }
            }
        }
        if let Some(err) = refused {
            let _ = self.put_back(uid, &boost, fields);
            return Err(err.into());
        }
        self.frozen.boosts.insert(uid, boost);
        Ok(())
    }

    /// Puts back each attribute of the player `uid` as it was before `boost`, where the game holds it better than that:
    /// one the game made worse meanwhile is left as it is. Written only while the game still holds what was read, and
    /// not logged. How many were written; none for a player no longer in the lists. A refused write is said once the
    /// others are written.
    fn put_back(&mut self, uid: u32, boost: &Boost, fields: &[Field]) -> Result<usize, Failure> {
        let Some(target) = self.players.get(uid).map(|player| player.target()) else {
            return Ok(0);
        };
        let values = self.session.read_fields(&target, fields)?;
        let mut written = 0;
        let mut refused = None;
        for (field, now) in fields.iter().zip(values) {
            let (Some(now), Some(&before)) = (now, boost.originals.get(&field.key)) else {
                continue;
            };
            if !boost::better(lower_is_better(&field.key), now, before) {
                continue;
            }
            match self.session.write_field_if(&target, field, now, before) {
                Ok(change) => {
                    self.note_value(&change, before);
                    written += 1;
                }
                Err(err) => {
                    refused.get_or_insert(err);
                }
            }
        }
        refused.map_or(Ok(written), |err| Err(err.into()))
    }

    /// How much of `boost` the game holds now (see `Seen`); none when the player `uid` cannot be read.
    fn boost_seen(&self, uid: u32, boost: &Boost, fields: &[Field]) -> Option<Seen> {
        let target = self.players.get(uid)?.target();
        let values = self.session.read_fields(&target, fields).ok()?;
        Some(Seen::of(
            fields
                .iter()
                .zip(values)
                .filter_map(|(field, now)| Some((*boost.originals.get(&field.key)?, now?, best_value(field)))),
        ))
    }

    /// Has the boost of the player `uid` hold, or end.
    fn set_boost(&mut self, uid: u32, active: bool) {
        if let Some(boost) = self.frozen.boosts.get_mut(&uid) {
            boost.active = active;
        }
    }

    /// Has the file at `path` remember the boosts of this save as they are.
    fn remember_boosts(&self, path: Option<&Path>) {
        let boosts = self.frozen.boosts.clone();
        self.remember(path, |save| save.boosts = boosts);
    }

    /// Boosts the players `uids` for the game's day, or with `on` false puts back those whose boost holds now, and has
    /// the file at `path` remember it. One boosted already keeps his boost, and what it noted. Refused at once while
    /// the attributes may not be written, or, to boost, the game's date cannot be read; a player who cannot be boosted
    /// or put back otherwise is said, and the others are all the same.
    fn boost_players(&mut self, path: Option<&Path>, uids: &[u32], on: bool) -> Result<TeamFreeze, Failure> {
        let fields = self.attribute_fields(Entity::Player);
        if let Some(field) = fields.first()
            && let Some(lock) = self.session.field_lock(field)
        {
            return Err(EditError::Locked { field: field.key.clone(), lock }.into());
        }
        let today = self.session.game_date().map(FmDate::to_number);
        if on && today.is_none() {
            return Err(no_game_date());
        }
        let mut changed = 0;
        let mut failed = Vec::new();
        for &uid in uids {
            if self.frozen.boosted(uid) == on {
                continue;
            }
            let done = match (on, today, self.frozen.boosts.get(&uid).cloned()) {
                (true, Some(today), _) => self.boost_player(uid, today, &fields),
                (false, _, Some(boost)) => self.put_back(uid, &boost, &fields).map(|_| self.set_boost(uid, false)),
                _ => continue,
            };
            match done {
                Ok(()) => changed += 1,
                Err(error) => {
                    failed.push(MassFailure { uid, name: self.player_name(uid), field: "boost".to_owned(), error })
                }
            }
        }
        self.remember_boosts(path);
        Ok(TeamFreeze { changed, failed })
    }

    /// The game's day, when its matches are not read for it yet (see `match_day`); none when they are, or when the
    /// game's date cannot be read.
    fn fixtures_due(&self) -> Option<FmDate> {
        let today = self.session.game_date()?;
        self.fixtures.as_ref().is_none_or(|(day, _)| *day != today).then_some(today)
    }

    /// Whether the team `team` of the club `club` plays a match on the game's day, and its next match day after it,
    /// from the game's matches: read the first time a day of the game asks, which takes a second or two. Refused when
    /// the game's date or its matches cannot be read.
    fn match_day(&mut self, club: u32, team: usize) -> Result<MatchDay, Failure> {
        let summary = self.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        let address = self.session.team_object(summary, team)?;
        let (today, fixtures) = self.todays_fixtures()?;
        Ok(MatchDay { today: fixtures.plays_on(address, today), next: fixtures.next_after(address, today) })
    }

    /// The next match of the team `team` of the club `club`, on the game's day or after it, with its opponent (see
    /// `match_day`); none when the game has arranged it none. Refused when the game's date or its matches cannot be
    /// read.
    fn next_match(&mut self, club: u32, team: usize) -> Result<Option<NextMatch>, Failure> {
        let summary = self.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        let address = self.session.team_object(summary, team)?;
        let (today, fixtures) = self.todays_fixtures()?;
        let Some(&found) = fixtures.next_match(address, today) else {
            return Ok(None);
        };
        let home = found.home == address;
        let other = if home { found.away } else { found.home };
        Ok(Some(NextMatch { day: found.day, home, opponent: self.opponent(other) }))
    }

    /// Whose team the team at `team` is: a club the lists have, by its object and its UID, or a nation's (its national
    /// team, found among the few hundred the lists keep). None when it is neither or does not read.
    fn opponent(&self, team: u64) -> Option<Opponent> {
        let (process, layout) = (&self.session.process, &self.session.layout);
        let owner = process.read_u64(team + layout.team.club).ok().filter(|&owner| is_user_pointer(owner))?;
        let club = process.read_u32(owner + layout.club.uid).ok().and_then(|uid| self.clubs.get(uid));
        if let Some(club) = club.filter(|club| club.address == owner) {
            return Some(Opponent { uid: club.uid, name: club.name.clone(), club: true });
        }
        // A national team points at its nation's container, as the lists keep it.
        let nation = self.nationals.as_ref().ok()?.iter().find(|nation| nation.address == owner)?;
        Some(Opponent { uid: nation.uid, name: nation.name.clone(), club: false })
    }

    /// The game's day and its matches, read now the first time a day of the game asks, which takes a second or two.
    /// Refused when the game's date or its matches cannot be read.
    fn todays_fixtures(&mut self) -> Result<(FmDate, &Fixtures), Failure> {
        let today = self.session.game_date().ok_or_else(no_game_date)?;
        if self.fixtures.as_ref().is_none_or(|(day, _)| *day != today) {
            let read = match self.session.fixtures() {
                Ok(fixtures) => Some(fixtures),
                Err(FixtureError::Memory(err)) => return Err(err.into()),
                Err(FixtureError::Unknown | FixtureError::Unread) => None,
            };
            self.fixtures = Some((today, read));
        }
        let Some((_, Some(fixtures))) = &self.fixtures else {
            return Err(Failure::new(
                "boost.noFixtures",
                "the editor cannot read the game's matches, so it cannot tell a match day",
            ));
        };
        Ok((today, fixtures))
    }

    /// Gives each squad rule the editor holds its count again where the game has made the rule's list anew with its
    /// own, as it does whenever it loads a save: for the competitions whose rules it keeps in no record. The
    /// competitions' rules are read first, one pass over the game's memory, so only when a rule is held. Not logged:
    /// the change that chose the count was. A rule that holds neither the game's own count nor the editor's is left
    /// alone: something else changed it. How many were written.
    fn give_held_rules(&mut self) -> usize {
        if self.frozen.rules.is_empty() || self.session.structure_lock().is_some() {
            return 0;
        }
        let Ok(found) = self.session.checked_squad_rules() else {
            return 0;
        };
        self.rules = Some(found);
        let mut given = 0;
        for held in self.frozen.rules.clone() {
            let Some(read) = self.rules_of(held.rule.competition).cloned() else {
                continue;
            };
            let list = read.rules(held.rule.season).unwrap_or_default();
            let Some(at) = list.iter().position(|rule| held.rule.names(rule)) else {
                continue;
            };
            if !list[at].unsaved || list[at].value != held.original {
                continue;
            }
            let written = (self.session.plan_rule_change(&read, &[(held.rule.season, at, held.value)]))
                .and_then(|plan| self.session.apply_rule_change(&plan));
            if let (Ok(done), Some(found)) = (written, &mut self.rules) {
                done.note(found, false);
                given += 1;
            }
        }
        given
    }

    /// Holds and remembers `value`, the count the editor just gave the rule `rule`, by a change or an undo: the game
    /// had `before` there. A rule given back the game's own count is let go of; an undo (`only_held`) of a rule that
    /// is not held holds nothing.
    fn hold_rule(&mut self, path: Option<&Path>, rule: RuleKey, value: i32, before: i32, only_held: bool) {
        let at = self.frozen.rules.iter().position(|held| held.rule == rule);
        if at.is_none() && only_held {
            return;
        }
        let original = at.map_or(before, |at| self.frozen.rules.remove(at).original);
        if value != original {
            self.frozen.rules.push(HeldRule { rule, value, original });
        }
        let rules = self.frozen.rules.clone();
        self.remember(path, |save| save.rules = rules);
    }

    /// Gives the stadium of the club `uid` the name `name`, unless it has it already: whether it has it now. Not
    /// logged: the rename that chose the name was.
    fn give_stadium_name(&self, uid: u32, name: &str) -> bool {
        let Some(club) = self.clubs.get(uid) else {
            return false;
        };
        match self.session.stadium_name(club) {
            Ok(now) if now.name == name => true,
            Ok(_) => self
                .session
                .plan_stadium_rename(club, name)
                .and_then(|plan| self.session.apply_stadium_rename(&plan))
                .is_ok(),
            Err(_) => false,
        }
    }

    /// Gives each stadium renamed in the editor its name again where the game has given it back its own, as it does
    /// whenever it loads the save. Before that, the game is checked to have this save: a save loaded (this one again or
    /// another) raises the game's count of saves loaded, may move the clubs' array or objects, and gives the stadiums
    /// the names in the game's database. Once it is this one, clubs that moved are read again; while it is another, or
    /// none, nothing is written, and it is looked at again every little while.
    fn hold_stadiums(&mut self) {
        if self.frozen.stadiums.is_empty() {
            return;
        }
        let Some(begin) = clubs_begin(&self.session) else {
            return;
        };
        let loads = self.session.loads();
        let lost = self.clubs_lost();
        // Names are read only from clubs where the lists found them.
        let off = !lost && self.stadium_names_off();
        let seen = &self.clubs_seen;
        let loaded = matches!((seen.loads, loads), (Some(then), Some(now)) if now != then);
        if begin != seen.begin || loaded || (lost && !seen.lost) || (off && !seen.off) {
            self.clubs_seen = ClubsSeen { lost, off, ..ClubsSeen::unknown(begin, loads) };
        }
        self.clubs_seen.off = off;
        self.clubs_seen.loads = loads.or(self.clubs_seen.loads);
        let seen = &self.clubs_seen;
        let every = if seen.since.elapsed() < SAVE_SETTLES { SAVE_RECHECK } else { SAVE_RECHECK_LATER };
        if (seen.same_save != Some(true) || lost) && seen.checked.is_none_or(|at| at.elapsed() >= every) {
            if seen.same_save != Some(true) {
                self.clubs_seen.same_save = Some(self.same_save());
            }
            if self.clubs_seen.same_save == Some(true)
                && lost
                && let Ok(clubs) = self.session.clubs()
            {
                self.clubs = ClubIndex::new(clubs);
            }
            self.clubs_seen.lost = self.clubs_lost();
            self.clubs_seen.checked = Some(Instant::now());
        }
        if self.clubs_seen.same_save == Some(true) {
            // Checked here to be a save of this career, its clubs read again where they moved: the names are given
            // even after the game has loaded it again, when nothing else is written until the lists are read again.
            let _vouched = self.session.vouch_for_save();
            self.give_stadium_names();
        }
    }

    /// Gives every stadium renamed in the editor the name it was given, where it has another (see
    /// `give_stadium_name`). For the save the lists were read from only.
    fn give_stadium_names(&self) {
        for (&uid, held) in &self.frozen.stadiums {
            self.give_stadium_name(uid, &held.name);
        }
    }

    /// Whether the game has given a stadium renamed in the editor a name other than the one the editor gave it.
    fn stadium_names_off(&self) -> bool {
        self.frozen.stadiums.iter().any(|(&uid, held)| {
            let now = self.clubs.get(uid).and_then(|club| self.session.stadium_name(club).ok());
            now.is_some_and(|now| now.name != held.name)
        })
    }

    /// Whether a club whose stadium was renamed is missing from the lists, or its object is no longer where they found
    /// it.
    fn clubs_lost(&self) -> bool {
        self.frozen.stadiums.keys().any(|&uid| {
            self.clubs.get(uid).is_none_or(|club| {
                self.session.process.read_u32(club.address + self.session.layout.club.uid).ok() != Some(uid)
            })
        })
    }

    /// Whether the game has the save the lists were read from: the same human managers. Only they are read (see
    /// `Session::human_uids`): this is asked while the app stays connected, where [`Session::staff`] would read
    /// every member whole for the managers alone.
    fn same_save(&self) -> bool {
        let Ok(mut humans) = self.session.human_uids() else {
            return false;
        };
        humans.sort_unstable();
        let managers = save_of(&self.session, &humans);
        managers.is_some() && managers.as_deref() == self.save.as_deref().map(careers::managers_of)
    }

    /// Takes the record of the players that falls due as the game moves on while the app stays connected (see
    /// `Timeline::due_later`), from the players read again for it, and gives the lists their abilities, values and
    /// attributes as read then, which a profile's development ends with. Not while a boost holds, as `take_record`
    /// leaves it out; nor while the game may have loaded a save since the lists were read, nor where its human managers
    /// are not this career's: reading the lists again takes the record then.
    ///
    /// The players are read beside the connection (see `AppState::read_beside`), as reading every one of them takes a
    /// while: `record_due` says for which date a record is due, and `take_record_of` takes it from the players read.
    fn record_due(&self) -> Option<FmDate> {
        if self.frozen.boosts.values().any(|boost| boost.active) {
            return None;
        }
        let date = self.session.game_date().filter(|_| self.records_players())?;
        let due = self.records.timeline.due_later(date) && !self.session.save_changed() && self.same_save();
        due.then_some(date)
    }

    /// Takes the record of `date` from `players`, read for it just now, unless a boost has come to hold meanwhile.
    fn take_record_of(&mut self, date: FmDate, players: &[PlayerSummary]) {
        if self.frozen.boosts.values().any(|boost| boost.active) {
            return;
        }
        let frozen = &self.frozen;
        self.records
            .take(date, players.iter().map(|player| (player.uid, timeline_values(player, frozen.given(player.uid)))));
        for now in players {
            self.players.update(now.uid, |listed| listed.take_values(now));
        }
    }

    /// Holds and remembers `name`, the name the editor just gave the stadium of the club `uid`, by a rename or an undo
    /// (see `HeldName::after`); a stadium given back the game's own name is let go of.
    fn hold_stadium_name(&mut self, path: Option<&Path>, uid: u32, name: &str, before: &str) {
        match HeldName::after(self.frozen.stadiums.get(&uid), name, before) {
            Some(held) => {
                self.frozen.stadiums.insert(uid, held.clone());
                self.remember(path, |save| {
                    save.stadiums.insert(uid, held);
                });
            }
            None => {
                self.frozen.stadiums.remove(&uid);
                self.remember(path, |save| {
                    save.stadiums.remove(&uid);
                });
            }
        }
    }

    /// Gives the stadium the name it had before `renamed`: by putting back what it wrote, or, once the game has given
    /// the stadium its own name again and the app this one after it (the save loaded meanwhile), by renaming it back.
    fn undo_stadium(&self, renamed: &StadiumRename) -> Result<(), Failure> {
        let Err(err) = self.session.undo_stadium_rename(renamed) else {
            return Ok(());
        };
        let Some(club) = self.clubs.get(renamed.club) else {
            return Err(err.into());
        };
        match self.session.stadium_name(club) {
            Ok(now) if now.name == renamed.to => {}
            _ => return Err(err.into()),
        }
        let plan = self.session.plan_stadium_rename(club, &renamed.from)?;
        self.session.apply_stadium_rename(&plan)?;
        Ok(())
    }

    /// Changes, with `change`, what the file at `path` remembers as frozen in this save. Without a file or a known
    /// save nothing is remembered, and a file that cannot be written only means that this is not.
    fn remember(&self, path: Option<&Path>, change: impl FnOnce(&mut RememberedSave)) {
        let (Some(path), Some(save)) = (path, &self.save) else {
            return;
        };
        let mut remembered = Remembered::read(path);
        change(remembered.saves.entry(save.clone()).or_default());
        remembered.saves.retain(|_, save| !save.is_empty());
        let _ = remembered.write(path);
    }

    /// Freezes the attributes of the player `uid` at what they are now (see `hold_frozen`). Refused while the
    /// attributes may not be written.
    fn freeze_player(&mut self, uid: u32) -> Result<(), Failure> {
        let held = self.held_values(Entity::Player, uid, &self.attribute_fields(Entity::Player))?;
        self.frozen.attributes.insert(uid, held);
        Ok(())
    }

    /// Freezes the attributes of the member of staff `uid` at what they are now (see `hold_frozen`). Refused while the
    /// attributes may not be written.
    fn freeze_member(&mut self, uid: u32) -> Result<(), Failure> {
        let held = self.held_values(Entity::Staff, uid, &self.attribute_fields(Entity::Staff))?;
        self.frozen.staff.insert(uid, held);
        Ok(())
    }

    /// Freezes the energy and match sharpness of the player `uid` at what they are now (see `hold_frozen`). Refused
    /// while they may not be written.
    fn freeze_fitness(&mut self, uid: u32) -> Result<(), Failure> {
        let held = self.held_values(Entity::Player, uid, &self.fitness_fields()?)?;
        self.frozen.fitness.insert(uid, held);
        Ok(())
    }

    /// Freezes the position ratings of the player `uid` at what they are now. Refused while they may not be written.
    fn freeze_positions(&mut self, uid: u32) -> Result<(), Failure> {
        let held = self.held_values(Entity::Player, uid, &self.position_fields())?;
        self.frozen.positions.insert(uid, held);
        Ok(())
    }

    /// Freezes what `kind` names for each of the players `uids`, or unfreezes it, and has the file at `path` remember
    /// it for this save. Those frozen already keep what they are held at. Refused at once while those fields may not
    /// be written; a player who cannot be frozen otherwise is said, and the others are frozen all the same.
    fn set_frozen(
        &mut self,
        path: Option<&Path>,
        kind: FreezeKind,
        uids: &[u32],
        frozen: bool,
    ) -> Result<TeamFreeze, Failure> {
        let fields = match kind {
            FreezeKind::Attributes => self.attribute_fields(Entity::Player),
            FreezeKind::Fitness => self.fitness_fields()?,
            FreezeKind::Positions => self.position_fields(),
        };
        // The fields share one check, which is the same for every player.
        if frozen
            && let Some(field) = fields.first()
            && let Some(lock) = self.session.field_lock(field)
        {
            return Err(EditError::Locked { field: field.key.clone(), lock }.into());
        }
        let mut changed = Vec::new();
        let mut failed = Vec::new();
        for &uid in uids {
            if self.frozen.of(kind).contains_key(&uid) == frozen {
                continue;
            }
            if !frozen {
                self.frozen.of(kind).remove(&uid);
                changed.push(uid);
                continue;
            }
            match self.held_values(Entity::Player, uid, &fields) {
                Ok(held) => {
                    self.frozen.of(kind).insert(uid, held);
                    changed.push(uid);
                }
                Err(error) => {
                    failed.push(MassFailure { uid, name: self.player_name(uid), field: kind.key().to_owned(), error })
                }
            }
        }
        self.remember(path, |save| {
            let remembered = save.of(kind);
            for uid in &changed {
                if frozen {
                    remembered.insert(*uid);
                } else {
                    remembered.remove(uid);
                }
            }
        });
        Ok(TeamFreeze { changed: changed.len(), failed })
    }

    /// What the fields `fields` of the player or member of staff `uid` (as `entity` says) hold now, by key: what
    /// freezing them holds them at. Refused while they may not be written; they share one check, so what holds for the
    /// first holds for all.
    fn held_values(&self, entity: Entity, uid: u32, fields: &[Field]) -> Result<BTreeMap<String, i64>, Failure> {
        let (target, _) = self.target(entity, uid)?;
        if let Some(field) = fields.first()
            && let Some(lock) = self.session.field_lock(field)
        {
            return Err(EditError::Locked { field: field.key.clone(), lock }.into());
        }
        let values = self.session.read_fields(&target, fields)?;
        Ok(fields.iter().zip(values).filter_map(|(field, value)| Some((field.key.clone(), value?))).collect())
    }

    /// Freezes the money of the club `uid` at its balance now (see `hold_money`). Refused while the balance may not be
    /// written.
    fn freeze_club(&mut self, uid: u32) -> Result<(), Failure> {
        let target = self.clubs.get(uid).ok_or_else(|| not_found(Entity::Club, uid))?.target();
        let field = self.session.field(Entity::Club, "finance.balance")?;
        if let Some(lock) = self.session.field_lock(&field) {
            return Err(EditError::Locked { field: field.key.clone(), lock }.into());
        }
        let balance = self.session.read_field(&target, &field)?;
        self.frozen.money.insert(uid, balance);
        Ok(())
    }

    /// What the window shows about the connection, with how long reading the game took.
    fn info(&self) -> ConnectionInfo {
        ConnectionInfo {
            game: self.session.game.clone(),
            profile: self.session.profile.as_ref().map(|p| p.name.clone()),
            arrays: self.session.arrays.clone(),
            players: self.players.len(),
            staff: self.staff.len(),
            clubs: self.clubs.len(),
            game_date: self.session.game_date(),
            load_ms: self.load_ms,
            editable: self.session.process.can_write() && self.session.writes_allowed(),
            writable: self.session.process.can_write(),
            known_build: self.session.known_build(),
            #[cfg(target_os = "macos")]
            reads_current_person: self.session.fingerprint == current_person::BUILD,
            gender_known: self.session.layout.player.gender.is_some() && self.session.layout.staff.gender.is_some(),
            made_by_game_known: self.session.layout.player.made_by_game.is_some(),
            owns_clubs: !self.human_clubs.is_empty(),
            arranges_transfers: self.session.arranges_transfers(),
            arranges_loans: self.session.arranges_loans(),
            arranges_sell_on: self.session.arranges_sell_on(),
            arranges_profit_share: self.session.arranges_profit_share(),
            health: Health::clone(&self.session.health()),
            refrozen: None,
        }
    }

    fn fresh_id(&mut self) -> u32 {
        self.next_id += 1;
        self.next_id - 1
    }

    /// Reads every player's secondary nationalities and the nations and clubs he was trained in into his summary, once,
    /// for the filters that ask for them (`PlayerFilter::asks_relations`); a player whose ties cannot be read keeps
    /// none, so no filter over him is widened. Ties changed since are taken by reading them again
    /// (`forget_relations`).
    fn read_relations(&mut self) {
        if self.relations_read {
            return;
        }
        let session = &self.session;
        fill_tie_names(&mut self.players, |player| {
            let relations = session.relations(player).unwrap_or_default();
            let secondary = secondary_nation_names(relations.iter().cloned());
            let (nations, clubs) = trained_names(relations);
            (secondary, nations, clubs)
        });
        self.relations_read = true;
    }

    /// Forgets the names read into the summaries, after a tie was changed or undone, so the next filter that asks for
    /// them reads them again.
    fn forget_relations(&mut self) {
        if !self.relations_read {
            return;
        }
        self.relations_read = false;
        let uids: Vec<u32> = self.players.iter().map(|player| player.uid).collect();
        for uid in uids {
            self.players.update(uid, |player| {
                player.secondary_nations.clear();
                player.trained_nations.clear();
                player.trained_clubs.clear();
            });
        }
    }

    /// Reads every player's current injuries and bans into his summary, once, for the filters that ask for them
    /// (`PlayerFilter::asks_medical`); a player whose absences cannot be read counts as neither. Absences changed since
    /// are taken by reading them again (`forget_medical`).
    fn read_medical(&mut self) {
        if self.medical_read {
            return;
        }
        let session = &self.session;
        let flags: Vec<(u32, bool, bool)> = self
            .players
            .iter()
            .map(|player| {
                let (injured, banned) = session.medical_flags(player);
                (player.uid, injured, banned)
            })
            .collect();
        for (uid, injured, banned) in flags {
            self.players.update(uid, |player| {
                player.injured = injured;
                player.banned = banned;
            });
        }
        self.medical_read = true;
    }

    /// Forgets the injuries and bans read into the summaries, after healing, lifting or undoing either, so the next
    /// filter that asks for them reads them again.
    fn forget_medical(&mut self) {
        if !self.medical_read {
            return;
        }
        self.medical_read = false;
        let uids: Vec<u32> = self.players.iter().map(|player| player.uid).collect();
        for uid in uids {
            self.players.update(uid, |player| {
                player.injured = false;
                player.banned = false;
            });
        }
    }

    /// Resolves `filter` before it matches any player: fills the own-club exclusion from the clubs the user's human
    /// managers run, and reads the lazy summaries the filter asks for. The one place the ritual lives, so a new
    /// search or export cannot forget half of it.
    fn prepare_player_filter(&mut self, filter: &mut PlayerListFilter) {
        let needs = filter.prepare(&self.human_clubs);
        if needs.relations {
            self.read_relations();
        }
        if needs.medical {
            self.read_medical();
        }
    }

    /// Keeps `kept`, the order the last search of the list behind `command` put its rows in, for its next pages (see
    /// `page`), which took it from `orders`.
    fn keep_order(&mut self, command: &'static str, kept: Option<KeptOrder>) {
        if let Some(kept) = kept {
            self.orders.insert(command, kept);
        }
    }

    /// The players, staff or clubs a search and its filter select, as edit targets with names.
    fn select(&mut self, entity: Entity, query: &str, filters: Filters) -> Vec<(Target, String)> {
        match entity {
            Entity::Player => {
                let mut filter = filters.player_filter.unwrap_or_default();
                self.prepare_player_filter(&mut filter);
                let hits = self.players.search(query).into_iter().filter(|p| filter.matches(p));
                hits.map(|p| (p.target(), p.name.clone())).collect()
            }
            Entity::Staff => {
                let filter = filters.staff_filter.unwrap_or_default();
                let hits = self.staff.search(query).into_iter().filter(|s| filter.matches(s));
                hits.map(|s| (s.target(), s.name.clone())).collect()
            }
            Entity::Club => {
                let filter = filters.club_filter.unwrap_or_default();
                let hits = self.clubs.search(query).into_iter().filter(|c| filter.matches(c));
                hits.map(|c| (c.target(), c.name.clone())).collect()
            }
            // National teams have no mass edit: the reputation of one team at a time. Nor have competitions: their
            // squad rules are changed one competition at a time (see `set_competition_rules`).
            Entity::NationalTeam | Entity::Competition => Vec::new(),
        }
    }

    /// The id of the next change logged: one more than the last one's, as the log is in the order of its ids.
    fn next_log_id(&self) -> usize {
        self.log.last().map_or(1, |logged| logged.id + 1)
    }

    /// A log entry for `change` of the one called `name`, written now by this connection, with nothing more to say about
    /// it than its values; `batch` groups the changes of one mass edit.
    fn entry(&self, change: Change, name: String, batch: Option<u32>) -> LoggedChange {
        LoggedChange {
            id: self.next_log_id(),
            at: now_ms(),
            name,
            change,
            undone_at: None,
            batch,
            earlier: false,
            undoable: true,
            in_game: None,
            moved: None,
            captaincy: None,
            tie: None,
            clause: None,
            recall: None,
            stadium: None,
            person_name: None,
            objects: None,
            prize: None,
            rule: None,
            substitutes: None,
            note: None,
            redoable: false,
            stored: None,
            undo: None,
        }
    }

    /// Adds `logged` to the log, and to the history of the career.
    fn push_log(&mut self, logged: LoggedChange) -> LoggedChange {
        self.history.add(&HistoryLine::Change(Box::new(StoredChange::of(&logged, &self.history.session))));
        self.log.push(logged.clone());
        self.writes += 1;
        logged
    }

    /// Logs a change just written; `batch` groups the changes of one mass edit.
    fn log_change(&mut self, change: Change, name: String, batch: Option<u32>) -> LoggedChange {
        // Before the lists take the new value: a nation's name is found among them.
        let objects = self.objects_of(&change);
        self.note_change(&change, change.new);
        self.push_log(LoggedChange { objects, ..self.entry(change, name, batch) })
    }

    /// Logs a recall from loan just written, as a change of the day the loan ends; with the change of its option to
    /// buy, if the recall took it away, which its undo writes back too.
    fn log_recall(&mut self, change: Change, name: String, option: Option<Change>) -> LoggedChange {
        self.note_change(&change, change.new);
        let entry = self.entry(change, name, None);
        match option {
            Some(option) => self.push_log(LoggedChange {
                recall: Some(RecallNote { option_fee: option.old }),
                undo: Some(Undo::Recall(option)),
                ..entry
            }),
            None => self.push_log(entry),
        }
    }

    /// Writes changes a mass edit worked out, each only while the game still holds the value it
    /// was planned from, and logs them as the batch `batch`.
    fn write_planned(&mut self, entity: Entity, planned: Vec<Planned>, batch: u32) -> MassReport {
        let fields: BTreeMap<String, Field> =
            self.session.fields(entity).into_iter().map(|field| (field.key.clone(), field)).collect();
        let mut report = MassReport { batch, applied: 0, failed: Vec::new() };
        for planned in planned {
            let field = &fields[&planned.field];
            match self.session.write_field_if(&planned.target, field, planned.old, planned.new) {
                Ok(change) => {
                    self.log_change(change, planned.name, Some(batch));
                    report.applied += 1;
                }
                Err(err) => report.failed.push(MassFailure {
                    uid: planned.uid,
                    name: planned.name,
                    field: planned.field,
                    error: err.into(),
                }),
            }
        }
        report
    }

    /// Logs a captaincy just written, as a change of the club's `captain` or `vice_captain`
    /// from one player's UID to the other's (0 for nobody).
    fn log_captain(&mut self, done: CaptainSet) -> LoggedChange {
        let field = match done.role {
            CaptainRole::Captain => "captain",
            CaptainRole::ViceCaptain => "vice_captain",
        };
        let change = Change {
            entity: Entity::Club,
            uid: done.club,
            field: field.to_owned(),
            old: i64::from(done.old.unwrap_or(0)),
            new: i64::from(done.new),
        };
        let captaincy = Captaincy {
            team: done.team,
            kind: done.kind,
            age_limit: done.age_limit,
            from: done.old.map(|uid| self.player_name(uid)),
            to: self.player_name(done.new),
            swapped: done.swapped,
        };
        let entry = self.entry(change, self.club_name(done.club), None);
        self.push_log(LoggedChange { captaincy: Some(captaincy), undo: Some(Undo::Captain(done)), ..entry })
    }

    /// Logs healing just written, as a change of the player's `injuries` from how many he had to none.
    fn log_heal(&mut self, done: Healed, batch: Option<u32>) -> LoggedChange {
        let change = Change {
            entity: Entity::Player,
            uid: done.player,
            field: "injuries".to_owned(),
            old: done.injuries as i64,
            new: 0,
        };
        let entry = self.entry(change, self.player_name(done.player), batch);
        self.forget_medical();
        self.push_log(LoggedChange { undo: Some(Undo::Heal(done)), ..entry })
    }

    /// Logs cohesion just set, as a change of the player's `cohesion` with his club from what it was to what it is.
    fn log_cohesion(&mut self, done: CohesionSet, batch: Option<u32>) -> LoggedChange {
        let change = Change {
            entity: Entity::Player,
            uid: done.player,
            field: "cohesion".to_owned(),
            old: i64::from(done.before),
            new: i64::from(done.value),
        };
        let entry = self.entry(change, self.player_name(done.player), batch);
        self.push_log(LoggedChange { undo: Some(Undo::Cohesion(done)), ..entry })
    }

    /// Logs Max or Min tactics just written, as a change of how well the player knows the tactic (`tactics`, 0..100)
    /// from what it was to what it is.
    fn log_tactics(&mut self, done: TacticsSet, batch: Option<u32>) -> LoggedChange {
        let change = Change {
            entity: Entity::Player,
            uid: done.player,
            field: "tactics".to_owned(),
            old: i64::from(done.before.overall),
            new: i64::from(done.after.overall),
        };
        let entry = self.entry(change, self.player_name(done.player), batch);
        self.push_log(LoggedChange { undo: Some(Undo::Tactics(done)), ..entry })
    }

    /// Logs lifting just written, as a change of the player's `bans` from how many he had to none.
    fn log_lift(&mut self, done: Lifted, batch: Option<u32>) -> LoggedChange {
        let change = Change {
            entity: Entity::Player,
            uid: done.player,
            field: "bans".to_owned(),
            old: done.bans as i64,
            new: 0,
        };
        let entry = self.entry(change, self.player_name(done.player), batch);
        self.forget_medical();
        self.push_log(LoggedChange { undo: Some(Undo::Lift(done)), ..entry })
    }

    /// Logs keeping a player from retiring just written, as a change of his `retirement` from the date he was to retire
    /// on (0 when the game had planned none) to 0; `batch` groups it with the other changes of a recipe.
    fn log_retirement(&mut self, done: RetirementSet, batch: Option<u32>) -> LoggedChange {
        let change = Change {
            entity: Entity::Player,
            uid: done.player,
            field: "retirement".to_owned(),
            old: done.date.map_or(0, FmDate::to_number),
            new: 0,
        };
        let entry = self.entry(change, self.player_name(done.player), batch);
        // The row's traits follow what keeping him playing wrote, as the filter reads them.
        self.players.update(done.player, |player| {
            player.traits = done.traits_after(player.traits);
        });
        self.push_log(LoggedChange { undo: Some(Undo::Retirement(done)), ..entry })
    }

    /// Logs keeping a member of staff from retiring just written, as a change of his `retirement` from the day he was
    /// to retire on to none, undone as a player's is.
    fn log_staff_retirement(&mut self, done: RetirementSet) -> LoggedChange {
        let change = Change {
            entity: Entity::Staff,
            uid: done.player,
            field: "retirement".to_owned(),
            old: done.date.map_or(0, FmDate::to_number),
            new: 0,
        };
        let entry = self.entry(change, self.staff_name(done.player), None);
        self.push_log(LoggedChange { undo: Some(Undo::Retirement(done)), ..entry })
    }

    /// Logs a change to a player's ties just written, as a change of his field `tie.nationality`,
    /// `tie.trainedInNation`, `tie.trainedAtClub` or `tie.workPermit` from one nation's or club's UID to the other's
    /// (0 for none).
    fn log_tie(&mut self, done: RelationSet) -> LoggedChange {
        let tie = done.before.as_ref().or(done.after.as_ref()).map_or(Tie::Nationality, |relation| relation.tie);
        // Only a change of a secondary nationality is what the nation filter matches on: read them again when next asked.
        if tie_changes_relations(tie) {
            self.forget_relations();
        }
        let field = match tie {
            Tie::Nationality => "tie.nationality",
            Tie::TrainedInNation => "tie.trainedInNation",
            Tie::TrainedAtClub => "tie.trainedAtClub",
            Tie::WorkPermit => "tie.workPermit",
        };
        let end = |relation: &Option<fmlibre_core::Relation>| {
            relation.as_ref().map(|relation| TieEnd {
                name: relation.name.clone().unwrap_or_else(|| relation.target_uid.to_string()),
                rule: relation.rule,
            })
        };
        let uid = |relation: &Option<fmlibre_core::Relation>| relation.as_ref().map_or(0, |r| i64::from(r.target_uid));
        let change = Change {
            entity: Entity::Player,
            uid: done.player,
            field: field.to_owned(),
            old: uid(&done.before),
            new: uid(&done.after),
        };
        let tie = TieChange { from: end(&done.before), to: end(&done.after) };
        let entry = self.entry(change, self.player_name(done.player), None);
        self.push_log(LoggedChange { tie: Some(tie), undo: Some(Undo::Tie(done)), ..entry })
    }

    /// Logs a stadium renamed, as a change of the club's `stadium.name` from one length in bytes to the other, with the
    /// names; its undo writes the old name back.
    fn log_stadium(&mut self, done: StadiumRename) -> LoggedChange {
        let change = Change {
            entity: Entity::Club,
            uid: done.club,
            field: "stadium.name".to_owned(),
            old: done.from.len() as i64,
            new: done.to.len() as i64,
        };
        let name = self.clubs.get(done.club).map_or_else(|| done.club.to_string(), |club| club.name.clone());
        let stadium = StadiumNames { from: done.from.clone(), to: done.to.clone() };
        let entry = self.entry(change, name, None);
        self.push_log(LoggedChange { stadium: Some(stadium), undo: Some(Undo::Stadium(done)), ..entry })
    }

    /// Logs a change of a person's name just written, as a change of his field `name.first`, `name.last`,
    /// `name.common` or `name.full` from one length in bytes to the other (0 for none), with the names. `entity` is the
    /// kind of person renamed, a player or a member of staff.
    fn log_name(&mut self, done: NameChange, entity: Entity) -> LoggedChange {
        let bytes = |name: &Option<String>| name.as_ref().map_or(0, |name| name.len() as i64);
        let change = Change {
            entity,
            uid: done.person,
            field: format!("name.{}", done.kind.key()),
            old: bytes(&done.from),
            new: bytes(&done.to),
        };
        let shown = match entity {
            Entity::Staff => self.staff_name(done.person),
            _ => self.player_name(done.person),
        };
        let person_name = PersonNameChange { from: done.from.clone(), to: done.to.clone() };
        let entry = self.entry(change, shown, None);
        self.push_log(LoggedChange { person_name: Some(person_name), undo: Some(Undo::Name(done)), ..entry })
    }

    /// Reads the names of the player `uid` again into his row of the list, after the editor gave him another one or
    /// put his old one back: the name he is shown and found by, and his full name.
    fn renamed_player(&mut self, uid: u32) {
        let Some(names) = self.players.get(uid).and_then(|player| self.session.player_names(player).ok()) else {
            return;
        };
        let shown = names.shown(uid);
        self.players.rename(uid, |player| {
            player.name = shown;
            player.full_name = names.full;
        });
    }

    /// Reads the names of the member of staff `uid` again into his row of the list, after the editor gave him another
    /// one or put his old one back: the name he is shown and found by, and his full name.
    fn renamed_staff(&mut self, uid: u32) {
        let Some(names) = self.staff.get(uid).and_then(|member| self.session.staff_names(member).ok()) else {
            return;
        };
        let shown = names.shown(uid);
        self.staff.rename(uid, |member| {
            member.name = shown;
            member.full_name = names.full;
        });
    }

    /// Logs a change to a player's contract clauses just written, as a change of his field `clause` from one amount to
    /// the other (0 for none, or for a clause added or taken out), with the clause before and after.
    fn log_clause(&mut self, done: ClauseSet) -> LoggedChange {
        let amount = |clause: &Option<Clause>| clause.as_ref().and_then(|c| c.amount).map_or(0, i64::from);
        let change = Change {
            entity: Entity::Player,
            uid: done.player,
            field: "clause".to_owned(),
            old: amount(&done.before),
            new: amount(&done.after),
        };
        let clause = ClauseChange { from: done.before.clone(), to: done.after.clone() };
        let entry = self.entry(change, self.player_name(done.player), None);
        self.push_log(LoggedChange { clause: Some(clause), undo: Some(Undo::Clause(done)), ..entry })
    }

    /// The nation with the UID `uid`, among the nations of the people in the lists.
    fn nation(&self, uid: u32) -> Result<Nation, Failure> {
        self.nations()
            .into_iter()
            .find(|nation| nation.uid == Some(uid))
            .ok_or_else(|| Failure::new("app.notFound", format!("No nation with UID {uid}")).with("uid", uid))
    }

    /// Works out moving the member of staff `uid` to the club `club`, as `job` if given, or else in his own job; one
    /// who has no club is signed for it, as `job`, on a contract the editor makes on `terms`.
    fn plan_staff_move(&self, uid: u32, club: u32, job: Option<u8>, terms: MoveTerms) -> Result<StaffPlan, Failure> {
        let member = self.staff.get(uid).ok_or_else(|| not_found(Entity::Staff, uid))?;
        let to = self.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        let planned = match member.club_uid {
            None => job.ok_or(MoveError::NoJob).and_then(|job| self.session.plan_staff_signing(member, to, job, terms)),
            Some(_) => self.session.plan_staff_move(member, to, job),
        };
        planned.map_err(|err| self.with_names(err.into()))
    }

    /// Works out giving the member of staff `uid` the job `job` at his club.
    fn plan_staff_job(&self, uid: u32, job: u8, team: Option<usize>) -> Result<StaffPlan, Failure> {
        let member = self.staff.get(uid).ok_or_else(|| not_found(Entity::Staff, uid))?;
        self.session.plan_staff_job(member, job, team).map_err(|err| self.with_names(err.into()))
    }

    /// Works out releasing the member of staff `uid` from his club.
    fn plan_staff_release(&self, uid: u32) -> Result<StaffPlan, Failure> {
        let member = self.staff.get(uid).ok_or_else(|| not_found(Entity::Staff, uid))?;
        self.session.plan_staff_release(member).map_err(|err| self.with_names(err.into()))
    }

    /// The club `to` that the whole staff of the club `club` would move to, checked as a whole (another club, and both
    /// men's or both women's clubs), and the ids of that staff in the order the move takes them: the senior team's
    /// manager first (see `Session::manager_first`), then as the list has them.
    fn staff_move_all(&self, club: u32, to: u32) -> Result<(ClubSummary, Vec<u32>), Failure> {
        let from = self.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        let joining = self.clubs.get(to).ok_or_else(|| not_found(Entity::Club, to))?;
        if club == to {
            return Err(MoveError::SameClub.into());
        }
        if from.women != joining.women {
            return Err(MoveError::MenAndWomen.into());
        }
        let mut members: Vec<u32> =
            self.staff.iter().filter(|member| member.club_uid == Some(club)).map(|member| member.uid).collect();
        self.session.manager_first(from, &mut members);
        Ok((joining.clone(), members))
    }

    /// Writes what `plan` works out for each of the members of staff `members`, one after another, each from the game
    /// as the one before left it, and logs them as one batch, which `undo_batch` undoes, the last one first. One refused
    /// for a reason `stays` keeps him at his club for is passed over; one that fails is reported, and the others go on.
    fn staff_batch(
        &mut self,
        members: Vec<u32>,
        plan: impl Fn(&Session, &StaffSummary) -> Result<StaffPlan, MoveError>,
        stays: fn(&MoveError) -> bool,
    ) -> MassReport {
        let batch = self.fresh_id();
        let mut report = MassReport { batch, applied: 0, failed: Vec::new() };
        for uid in members {
            let Some(member) = self.staff.get(uid) else {
                continue;
            };
            let name = member.name.clone();
            let done = match plan(&self.session, member) {
                Err(err) if stays(&err) => continue,
                planned => planned.and_then(|planned| self.session.apply_staff_plan(&planned)),
            };
            match done {
                Ok(done) => {
                    self.log_staff(done, None, Some(batch));
                    report.applied += 1;
                }
                Err(err) => {
                    let error = self.with_names(err.into());
                    report.failed.push(MassFailure { uid, name, field: "club".to_owned(), error });
                }
            }
        }
        report
    }

    /// Logs a member of staff's move, signing or release, as a change of his `club`, or his new job, as a change of
    /// `contract.job`, and brings his list row up to date: for one signed, with the end of the contract `made`; for one
    /// released, with no club, job or contract. `batch` groups the releases or moves of a club's whole staff.
    fn log_staff(&mut self, done: StaffChange, made: Option<NewStaffContract>, batch: Option<u32>) -> LoggedChange {
        let row = self.staff.get(done.member);
        let (club, club_uid, job, contract_expires) =
            row.map_or((None, None, None, None), |s| (s.club.clone(), s.club_uid, s.job, s.contract_expires));
        let name = row.map_or_else(String::new, |s| s.name.clone());
        let moved = done.from_club != done.to_club;
        // One signed had no club, and one released has none.
        let from = (done.from_club != 0).then(|| self.club_name(done.from_club));
        let released = done.to_club == 0;
        let to = (!released).then(|| self.club_name(done.to_club));
        self.staff.update(done.member, |member| {
            if moved {
                member.club = to.clone();
                member.club_uid = (!released).then_some(done.to_club);
            }
            member.job = (!released).then_some(done.job.1);
            if released {
                member.contract_expires = None;
            }
            if let Some(made) = made {
                member.contract_expires = FmDate::from_number(made.expires);
            }
        });
        let (field, old, new) = if moved {
            ("club", i64::from(done.from_club), i64::from(done.to_club))
        } else {
            ("contract.job", i64::from(done.job.0), i64::from(done.job.1))
        };
        let change = Change { entity: Entity::Staff, uid: done.member, field: field.to_owned(), old, new };
        let entry = self.entry(change, name, batch);
        self.push_log(LoggedChange {
            moved: moved.then_some(MovedClubs {
                from,
                to,
                with: None,
                released: None,
                fee: None,
                arranged: None,
                sell_on: None,
                profit_share: None,
                loan_until: None,
            }),
            undo: Some(Undo::Staff(LoggedStaff { done, club, club_uid, job, contract_expires })),
            ..entry
        })
    }

    /// Works out what the fee `fee` of moving the player from the club `from` to the club `to` does to their money:
    /// none for no fee.
    fn plan_fee(&self, from: u32, to: u32, fee: Option<i64>) -> Result<Option<FeePlan>, Failure> {
        // A free agent has no club to pay.
        let Some(fee) = fee.filter(|&fee| fee > 0 && from != 0) else {
            return Ok(None);
        };
        let buyer = self.clubs.get(to).ok_or_else(|| not_found(Entity::Club, to))?;
        let seller = self.clubs.get(from).ok_or_else(|| not_found(Entity::Club, from))?;
        Ok(Some(self.session.plan_fee(buyer, seller, fee)?))
    }

    /// Works out moving the player `uid` to the club `club` on the contract `terms`; with `release`, releasing that
    /// player of the club to make room for him.
    fn plan_move(&self, uid: u32, club: u32, terms: MoveTerms, release: Option<u32>) -> Result<MovePlan, Failure> {
        let player = self.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
        let to = self.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        self.refuse_while_arranged(&[Some(uid), release].into_iter().flatten().collect::<Vec<_>>())?;
        Ok(match release {
            Some(leaver) => {
                let leaver = self.players.get(leaver).ok_or_else(|| not_found(Entity::Player, leaver))?;
                self.session.plan_club_move_releasing(player, to, terms, leaver, &self.human_clubs)?
            }
            None => self.session.plan_club_move(player, to, terms, &self.human_clubs)?,
        })
    }

    /// Works out arranging the transfer of the player `uid` to the club `club` for the next day, for `fee` pounds, on
    /// the contract `terms`, for the game to make on that day.
    fn plan_arranged(
        &self,
        uid: u32,
        club: u32,
        terms: MoveTerms,
        fee: i64,
        shares: TransferShares,
    ) -> Result<ArrangedPlan, Failure> {
        let player = self.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
        let to = self.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        Ok(self.session.plan_arranged_transfer(player, to, terms, fee, shares, &self.human_clubs)?)
    }

    /// Works out arranging the loan of the player `uid` to the club `club` from the next day, on the terms `loan`, for
    /// the game to make on that day.
    fn plan_loan(&self, uid: u32, club: u32, loan: LoanDeal) -> Result<ArrangedPlan, Failure> {
        let player = self.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
        let to = self.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        Ok(self.session.plan_arranged_loan(player, to, loan, &self.human_clubs)?)
    }

    /// Refuses moving any of the players `uids` while a transfer this connection arranged for him waits for its day:
    /// the game makes it on that day from the club he is at, so he stays there until then, or until it is undone.
    fn refuse_while_arranged(&self, uids: &[u32]) -> Result<(), Failure> {
        let today = self.session.game_date().map(|date| date.to_number());
        let waiting = self.log.iter().any(|logged| {
            !logged.earlier
                && logged.undone_at.is_none()
                && logged.change.entity == Entity::Player
                && uids.contains(&logged.change.uid)
                && logged
                    .moved
                    .as_ref()
                    .and_then(|moved| moved.arranged)
                    .is_some_and(|day| today.is_none_or(|today| today < day))
        });
        if waiting { Err(MoveError::DealUnderWay.into()) } else { Ok(()) }
    }

    /// Logs a transfer just arranged for the game to make, as a change of the player's `club` from one club UID to the
    /// other on the day of the move. His list row stays as it is: he is still at his club until then.
    fn log_arranged(&mut self, done: Arranged, plan: &ArrangedPlan) -> LoggedChange {
        let moved = MovedClubs {
            from: Some(self.club_name(plan.from_club)),
            to: Some(self.club_name(plan.to_club)),
            with: None,
            released: None,
            fee: (plan.fee > 0).then_some(plan.fee),
            arranged: Some(plan.move_day.to_number()),
            sell_on: done.sell_on,
            profit_share: done.profit_share,
            loan_until: plan.loan.map(|loan| loan.until),
        };
        let change = Change {
            entity: Entity::Player,
            uid: plan.player,
            field: "club".to_owned(),
            old: i64::from(plan.from_club),
            new: i64::from(plan.to_club),
        };
        let entry = self.entry(change, self.player_name(plan.player), None);
        self.push_log(LoggedChange { moved: Some(moved), undo: Some(Undo::Arranged(done)), ..entry })
    }

    /// Works out making the loan of the player `uid` permanent on the contract `terms`.
    fn plan_permanent(&self, uid: u32, terms: MoveTerms) -> Result<MovePlan, Failure> {
        let player = self.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
        Ok(self.session.plan_loan_permanent(player, terms, &self.human_clubs)?)
    }

    /// Works out releasing the player `uid` from his club.
    fn plan_release(&self, uid: u32) -> Result<MovePlan, Failure> {
        let player = self.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
        self.refuse_while_arranged(&[uid])?;
        Ok(self.session.plan_release(player, &self.human_clubs)?)
    }

    /// Works out the players `uid` and `other` swapping clubs.
    fn plan_swap(&self, uid: u32, other: u32) -> Result<MovePlan, Failure> {
        let player = self.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
        let partner = self.players.get(other).ok_or_else(|| not_found(Entity::Player, other))?;
        self.refuse_while_arranged(&[uid, other])?;
        Ok(self.session.plan_club_swap(player, partner, &self.human_clubs)?)
    }

    /// What the list row of the player `uid` says about his club and contract end now.
    fn row_before(&self, uid: u32) -> RowBefore {
        let row = self.players.get(uid);
        RowBefore {
            uid,
            club: row.and_then(|player| player.club.clone()),
            club_uid: row.and_then(|player| player.club_uid),
            contract_expires: row.and_then(|player| player.contract_expires),
            wage: row.and_then(|player| player.wage),
        }
    }

    fn player_name(&self, uid: u32) -> String {
        self.players.get(uid).map_or_else(|| uid.to_string(), |player| player.name.clone())
    }

    /// `failure` with the name of the player it names by UID, for the window to say who.
    fn with_names(&self, failure: Failure) -> Failure {
        let holder = failure.params.get("uid").and_then(|uid| uid.parse().ok());
        let name = match failure.code {
            "edit.taken" => holder.and_then(|uid| self.players.get(uid)).map(|player| player.name.clone()),
            // The club's director of football or manager, a member of staff.
            "staff.directorTaken" | "staff.managerTaken" => {
                holder.and_then(|uid| self.staff.get(uid)).map(|member| member.name.clone())
            }
            _ => None,
        };
        match name {
            Some(name) => failure.with("name", name),
            None => failure,
        }
    }

    fn staff_name(&self, uid: u32) -> String {
        self.staff.get(uid).map_or_else(|| uid.to_string(), |member| member.name.clone())
    }

    /// What the league `uid` pays, as read last (see `league_prizes`); none when it was not read, or pays nothing.
    fn league_prizes(&self, uid: u32) -> Option<CompetitionPrizes> {
        competition_prizes(self.prizes.as_deref()?).into_iter().find(|league| league.competition.uid == uid)
    }

    /// Sets `amounts` in the stage `stage` of the league the club `club` plays in, in every settings of it alike, and
    /// logs each amount changed as a change of the club, in one batch when there are more. Only on the builds whose
    /// profile says the prize money was checked there, and while the game may be written to; each amount must still
    /// be what was read. An amount that is what it was already is left out.
    fn set_league_prizes(
        &mut self,
        club: u32,
        stage: usize,
        amounts: &[(PrizeAmount, u32)],
    ) -> Result<Vec<LoggedChange>, Failure> {
        if !self.session.profile.as_ref().is_some_and(|profile| profile.prize_money) {
            return Err(Failure::new("prize.unavailable", PrizeUnavailable::Build.to_string()));
        }
        if let Some(lock) = self.session.structure_lock() {
            return Err(MoveError::Locked(lock).into());
        }
        let league_uid = self.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?.league_uid;
        let league = league_uid.and_then(|uid| self.league_prizes(uid)).ok_or_else(|| {
            Failure::new("prize.noLeague", "What the club's league pays has not been read: read it again.")
        })?;
        let settings = league
            .stages
            .get(stage)
            .ok_or_else(|| {
                Failure::new("prize.noStage", format!("The league has no stage {stage}.")).with("stage", stage)
            })?
            .settings
            .clone();
        let note = PrizeNote {
            league: league.competition.name.clone(),
            league_uid: league.competition.uid,
            settings: settings.len(),
        };
        let batch = (amounts.len() > 1).then(|| self.fresh_id());
        let mut logged = Vec::new();
        for &(amount, to) in amounts {
            // As the amounts before left them: they may have changed the same settings.
            let targets: Vec<PrizeMoney> =
                self.prizes.iter().flatten().filter(|prize| settings.contains(&prize.settings)).cloned().collect();
            let plan = self.session.plan_prize_change(&targets.iter().collect::<Vec<_>>(), &[(amount, to)])?;
            let Some(from) = plan.edits.first().map(|edit| edit.from) else {
                continue;
            };
            if plan.edits.iter().all(|edit| edit.from == edit.to) {
                continue;
            }
            let done = self.session.apply_prize_change(&plan)?;
            if let Some(found) = &mut self.prizes {
                done.note(found, false);
            }
            let change = Change {
                entity: Entity::Club,
                uid: club,
                field: amount.key(),
                old: i64::from(from),
                new: i64::from(to),
            };
            let entry = self.entry(change, self.club_name(club), batch);
            logged.push(self.push_log(LoggedChange {
                prize: Some(note.clone()),
                undo: Some(Undo::Prize(done)),
                ..entry
            }));
        }
        Ok(logged)
    }

    fn club_name(&self, uid: u32) -> String {
        self.clubs.get(uid).map_or_else(|| uid.to_string(), |club| club.name.clone())
    }

    /// The squad rules of the competition `uid`, as read last (see `competition_rules`); none when they were not read,
    /// or the game is not playing it.
    fn rules_of(&self, uid: u32) -> Option<&CompetitionRules> {
        self.rules.as_deref()?.iter().find(|rules| rules.competition.uid == uid)
    }

    /// The competitions the game is playing, with their squad rules as read last. About a quarter register their
    /// squads under none (Scotland's and Slovakia's top divisions, most cups): they are listed too, so that the
    /// Competitions tab finds them and says so, rather than seem not to know them.
    fn listed_competitions(&self) -> Vec<CompetitionRules> {
        self.rules.clone().unwrap_or_default()
    }

    /// Sets squad rules of the competition `uid`: each the rule at a place of a season's list, as `competition_rules`
    /// listed it, to a new count of players. Each rule changed is logged as a change of the competition, in one batch
    /// when there are more. Only on the builds whose profile says the squad rules were checked there, and while the
    /// game may be written to; each rule must still be the one the window showed, at the value it showed. A count
    /// that is what it was already is left out.
    ///
    /// A rule of a competition whose rules the game keeps in no record (UEFA's) is written to its list alone, and is
    /// held from then on (see `hold_rule`): what `path` remembers of this save is written to the list again whenever
    /// the app reads the game anew.
    fn set_competition_rules(
        &mut self,
        path: Option<&Path>,
        uid: u32,
        changes: &[RuleInput],
    ) -> Result<Vec<LoggedChange>, Failure> {
        if !self.session.profile.as_ref().is_some_and(|profile| profile.squad_rules) {
            return Err(Failure::new("rule.unavailable", RuleUnavailable::Build.to_string()));
        }
        if let Some(lock) = self.session.structure_lock() {
            return Err(MoveError::Locked(lock).into());
        }
        let not_read =
            || Failure::new("rule.notRead", "The competition's squad rules have not been read: read them again.");
        // All of them first, as read: none is written when one of them cannot be.
        let read = self.rules_of(uid).ok_or_else(not_read)?;
        for change in changes {
            let shown = read.rules(change.season).and_then(|list| list.get(change.rule));
            if shown.is_some_and(|rule| (rule.kind, rule.value) != (change.kind, change.from)) {
                return Err(data_changed());
            }
        }
        let wanted: Vec<(Season, usize, i32)> = changes.iter().map(|c| (c.season, c.rule, c.value)).collect();
        self.session.plan_rule_change(read, &wanted)?;

        let names: HashMap<u32, String> = (self.rules.iter().flatten())
            .map(|rules| (rules.competition.uid, rules.competition.name.clone()))
            .collect();
        let batch = (changes.len() > 1).then(|| self.fresh_id());
        let mut logged = Vec::new();
        for &(season, at, to) in &wanted {
            // As the changes before left them.
            let read = self.rules_of(uid).ok_or_else(not_read)?.clone();
            let plan = self.session.plan_rule_change(&read, &[(season, at, to)])?;
            let (Some(edit), Some(rule)) = (plan.edits.first().cloned(), read.rules(season).and_then(|l| l.get(at)))
            else {
                continue;
            };
            if edit.from == edit.to {
                continue;
            }
            let done = self.session.apply_rule_change(&plan)?;
            if let Some(found) = &mut self.rules {
                done.note(found, false);
            }
            // A rule no record keeps lasts only until the game makes its list again: the editor holds it.
            let held = (edit.list_only && rule.unsaved).then(|| RuleKey::of(&read, season, rule));
            if let Some(key) = &held {
                self.hold_rule(path, key.clone(), edit.to, edit.from, false);
            }
            let note = RuleNote {
                held: held.is_some(),
                season,
                year: read.season.map(|year| if season == Season::Next { year + 1 } else { year }),
                kind: rule.kind,
                kind_name: rule.name.clone(),
                compare: rule.compare,
                condition: rule.condition.clone(),
                condition_competition: rule.condition_competition.and_then(|uid| names.get(&uid).cloned()),
                nation: read.competition.nation.clone(),
                shared: read.shared_with.len(),
            };
            let change = Change {
                entity: Entity::Competition,
                uid,
                field: rule_field(season, rule),
                old: i64::from(edit.from),
                new: i64::from(edit.to),
            };
            let entry = self.entry(change, read.competition.name.clone(), batch);
            logged.push(self.push_log(LoggedChange { rule: Some(note), undo: Some(Undo::Rule(done, held)), ..entry }));
        }
        Ok(logged)
    }

    /// Changes a held rule back to what it was before the change `done`, once putting back what that wrote is no
    /// longer possible: the game has made the rule's list anew since, and the editor gave the rule its count there
    /// again. As a new change would be made, and only while the list holds the count `done` wrote.
    fn undo_held_rule(&mut self, key: &RuleKey, done: &RuleChange) -> Result<(), Failure> {
        let edit = done.edits.first().ok_or_else(data_changed)?;
        let read = self.rules_of(key.competition).cloned().ok_or_else(data_changed)?;
        let list = read.rules(key.season).unwrap_or_default();
        let at = list.iter().position(|rule| key.names(rule)).ok_or_else(data_changed)?;
        if list[at].value != edit.to {
            return Err(data_changed());
        }
        let plan = self.session.plan_rule_change(&read, &[(key.season, at, edit.from)])?;
        let back = self.session.apply_rule_change(&plan)?;
        if let Some(found) = &mut self.rules {
            back.note(found, false);
        }
        Ok(())
    }

    /// Logs a move just written, as a change of the player's `club` from one club UID to the
    /// other; a swap is one change too, which names the player who went the other way, and so
    /// is a move that released a player of the new club, which names him.
    fn log_move(&mut self, done: ClubMove, terms: MoveTerms, paid: Vec<Paid>, fee: Option<i64>) -> LoggedChange {
        // A free agent signed had no club.
        let from = (done.from_club != 0).then(|| self.club_name(done.from_club));
        let to = self.club_name(done.to_club);
        let name = self.player_name(done.player);
        let mut rows = vec![self.row_before(done.player)];
        self.players.update(done.player, |player| {
            player.club = Some(to.clone());
            player.club_uid = Some(done.to_club);
            if let Some(wage) = terms.wage {
                player.wage = Some(wage as i32);
            }
            if let Some(expires) = terms.expires {
                player.contract_expires = FmDate::from_number(expires);
            }
        });
        let with = done.other.map(|other| {
            rows.push(self.row_before(other));
            self.players.update(other, |player| {
                player.club = from.clone();
                player.club_uid = Some(done.from_club);
            });
            self.player_name(other)
        });
        let released = done.released.map(|leaver| {
            rows.push(self.row_before(leaver));
            self.players.update(leaver, |player| {
                player.club = None;
                player.club_uid = None;
                player.contract_expires = None;
                player.wage = None;
            });
            self.player_name(leaver)
        });
        let before = LoggedMove { done: done.clone(), rows, paid };
        let change = Change {
            entity: Entity::Player,
            uid: done.player,
            field: "club".to_owned(),
            old: i64::from(done.from_club),
            new: i64::from(done.to_club),
        };
        let entry = self.entry(change, name, None);
        self.push_log(LoggedChange {
            moved: Some(MovedClubs {
                from,
                to: Some(to),
                with,
                released,
                fee,
                arranged: None,
                sell_on: None,
                profit_share: None,
                loan_until: None,
            }),
            undo: Some(Undo::Move(before)),
            ..entry
        })
    }

    /// Logs a release just written, as a change of the player's `club` from his club's UID
    /// to 0, and brings his list row up to date: no club and no contract. It is undone like a
    /// move.
    fn log_release(&mut self, done: ClubMove) -> LoggedChange {
        let rows = vec![self.row_before(done.player)];
        self.players.update(done.player, |player| {
            player.club = None;
            player.club_uid = None;
            player.contract_expires = None;
            player.wage = None;
        });
        let change = Change {
            entity: Entity::Player,
            uid: done.player,
            field: "club".to_owned(),
            old: i64::from(done.from_club),
            new: 0,
        };
        let moved = MovedClubs {
            from: Some(self.club_name(done.from_club)),
            to: None,
            with: None,
            released: None,
            fee: None,
            arranged: None,
            sell_on: None,
            profit_share: None,
            loan_until: None,
        };
        let entry = self.entry(change, self.player_name(done.player), None);
        self.push_log(LoggedChange {
            moved: Some(moved),
            undo: Some(Undo::Move(LoggedMove { done, rows, paid: Vec::new() })),
            ..entry
        })
    }

    /// Writes back the old value of the logged change `id`, if the game still holds the new
    /// one; a move or healing goes back if the game still holds everything it wrote. A change
    /// listed from the history goes back as `undo_earlier` says. Nothing goes back once the game
    /// has loaded a save since the lists were read (see `refuse_after_load`).
    fn undo(&mut self, id: usize) -> Result<LoggedChange, Failure> {
        let entry = self
            .log
            .iter()
            .find(|logged| logged.id == id)
            .cloned()
            .ok_or_else(|| Failure::new("app.noChange", format!("No change {id}")).with("id", id))?;
        if entry.undone_at.is_some() {
            return Err(Failure::new("app.alreadyUndone", "This change has already been undone."));
        }
        self.refuse_after_load()?;
        if entry.earlier {
            self.undo_earlier(&entry)?;
            return Ok(self.mark_undone(id));
        }
        match entry.undo {
            Some(Undo::Recall(option)) => {
                // The loan's end first, which checks that the game still holds the recall's day; then its option.
                let (target, _) = self.target(entry.change.entity, entry.change.uid)?;
                self.session.revert(&target, &entry.change)?;
                if let Err(err) = self.session.revert(&target, &option) {
                    let _ = self.session.write_field(
                        &target,
                        &self.session.field(entry.change.entity, &entry.change.field)?,
                        entry.change.new,
                    );
                    return Err(err.into());
                }
                self.note_change(&entry.change, entry.change.old);
            }
            Some(Undo::Stadium(renamed)) => self.undo_stadium(&renamed)?,
            Some(Undo::Name(done)) => {
                self.session.undo_name_change(&done)?;
                match entry.change.entity {
                    Entity::Staff => self.renamed_staff(done.person),
                    _ => self.renamed_player(done.person),
                }
            }
            Some(Undo::Move(moved)) => {
                // The fee goes back first, by what it changed; if the player cannot go back, it is paid again.
                self.session.refund_fee(&moved.paid)?;
                if let Err(err) = self.session.undo_club_move(&moved.done) {
                    let _ = self.session.repay_fee(&moved.paid);
                    // A squad number a team-mate has been given since is refused, naming him.
                    return Err(self.with_names(err.into()));
                }
                for row in moved.rows {
                    self.players.update(row.uid, |player| {
                        player.club = row.club;
                        player.club_uid = row.club_uid;
                        player.contract_expires = row.contract_expires;
                        player.wage = row.wage;
                    });
                }
            }
            Some(Undo::Arranged(done)) => self.session.undo_arranged_transfer(&done).map_err(|err| match err {
                // Once the day has come, the game has made the move, and what the editor wrote is the game's.
                MoveError::Changed { .. } => Failure::new(
                    "arrange.made",
                    "The game has made this transfer already, or changed what arranging it wrote: it cannot be \
                     undone.",
                ),
                err => err.into(),
            })?,
            Some(Undo::Heal(healed)) => {
                self.session.undo_heal(&healed)?;
                self.forget_medical();
            }
            Some(Undo::Lift(lifted)) => {
                self.session.undo_lift_bans(&lifted)?;
                self.forget_medical();
            }
            Some(Undo::Cohesion(cohesion)) => self.session.undo_cohesion(&cohesion)?,
            Some(Undo::Tactics(tactics)) => self.session.undo_tactics(&tactics)?,
            Some(Undo::Retirement(retirement)) => {
                self.session.undo_retirement(&retirement)?;
                // The trait keeping him playing leaves the row too (a member of staff has none).
                if entry.change.entity == Entity::Player {
                    self.players.update(retirement.player, |player| {
                        player.traits = retirement.traits_before(player.traits);
                    });
                }
            }
            Some(Undo::Tie(tie)) => {
                self.session.undo_relation(&tie)?;
                if tie.before.as_ref().or(tie.after.as_ref()).is_none_or(|relation| tie_changes_relations(relation.tie))
                {
                    self.forget_relations();
                }
            }
            Some(Undo::Clause(clause)) => self.session.undo_clause(&clause)?,
            Some(Undo::Staff(logged)) => {
                self.session.undo_staff_change(&logged.done)?;
                self.staff.update(logged.done.member, |member| {
                    member.club = logged.club;
                    member.club_uid = logged.club_uid;
                    member.job = logged.job;
                    member.contract_expires = logged.contract_expires;
                });
            }
            Some(Undo::Captain(captaincy)) => self.session.undo_captain(&captaincy)?,
            Some(Undo::Prize(done)) => {
                self.session.undo_prize_change(&done)?;
                if let Some(found) = &mut self.prizes {
                    done.note(found, true);
                }
            }
            Some(Undo::Substitutes(done)) => {
                self.session.undo_substitution_change(&done)?;
                self.substitutes = None;
            }
            Some(Undo::Rule(done, held)) => match (self.session.undo_rule_change(&done), &held) {
                (Ok(()), _) => {
                    if let Some(found) = &mut self.rules {
                        done.note(found, true);
                    }
                }
                // A held rule whose list the game has made anew since: changed back as a new change would be.
                (Err(err), Some(key)) => self.undo_held_rule(key, &done).map_err(|_| Failure::from(err))?,
                (Err(err), None) => return Err(err.into()),
            },
            None => {
                let (target, _) = self.target(entry.change.entity, entry.change.uid)?;
                // A squad number a team-mate has been given since is refused, naming him.
                self.session.revert(&target, &entry.change).map_err(|err| self.with_names(err.into()))?;
                self.note_change(&entry.change, entry.change.old);
            }
        }
        Ok(self.mark_undone(id))
    }

    /// Undoes `entry`, a change listed from the history, which Undo may take back (see `check_earlier`): its old value
    /// is written as a new edit would be, with every check, as the game has moved on since it was made, and only while
    /// the game still holds the value it wrote. A recall from loan goes back with its option to buy, or not at all.
    fn undo_earlier(&mut self, entry: &LoggedChange) -> Result<(), Failure> {
        if !entry.undoable {
            return Err(Failure::new(
                "app.historyOnly",
                "This change was made before the app last connected, and undoing it needed the game's memory as it was \
                 then: change it back by hand.",
            ));
        }
        let change = &entry.change;
        let (target, _) = self.target(change.entity, change.uid)?;
        let field = self.session.field(change.entity, &change.field)?;
        let written = self.session.write_field_if(&target, &field, change.new, change.old);
        written.map_err(|err| self.with_names(err.into()))?;
        if let Some(Undo::Recall(option)) = &entry.undo {
            let written = self
                .session
                .field(change.entity, &option.field)
                .and_then(|field| self.session.write_field_if(&target, &field, option.new, option.old));
            if let Err(err) = written {
                // The loan's end back to the day of the recall, which the game held.
                let back = Change { old: change.new, new: change.old, ..change.clone() };
                let _ = self.session.revert(&target, &back);
                return Err(err.into());
            }
        }
        self.note_change(change, change.old);
        Ok(())
    }

    /// Refuses an undo while the game has loaded a save, or gone back to its main menu, since the lists were read: the
    /// people and clubs there may be another save's, at the same places, and putting a value back skips the checks a new
    /// edit makes, that one among them. An undo of a change of this connection would write where the lists found its
    /// person, if a person with the same UID was there and held the value it wrote. Reload data reads the lists again,
    /// and keeps the log only while the game has the same career, its own changes then taken for earlier ones (see
    /// `forget_places`).
    fn refuse_after_load(&self) -> Result<(), Failure> {
        if self.session.save_changed() {
            return Err(MoveError::Locked(Lock::SaveChanged).into());
        }
        Ok(())
    }

    /// Marks the change `id` undone now, in the log and in the history of the career.
    /// Writes `edits` to the player, member of staff, club or national team `uid`, each a value of one field: a value
    /// the game holds already writes nothing, one written is logged, and one refused is said with why.
    fn apply_edits(&mut self, entity: Entity, uid: u32, edits: Vec<FieldEdit>) -> Result<ApplyReport, Failure> {
        let (target, name) = self.target(entity, uid)?;
        let mut report = ApplyReport { applied: Vec::new(), failed: Vec::new() };
        for edit in edits {
            let written = self
                .session
                .field(entity, &edit.field)
                .and_then(|field| self.session.write_field(&target, &field, edit.value));
            match written {
                // Already the value asked for: nothing was written.
                Ok(change) if change.old == change.new => {}
                Ok(change) => report.applied.push(self.log_change(change, name.clone(), None)),
                Err(err) => {
                    let error = self.with_names(err.into());
                    report.failed.push(FailedEdit { field: edit.field, value: edit.value, error });
                }
            }
        }
        Ok(report)
    }

    /// A template called `name` of the values the changes `ids` wrote: for each field the value of the newest of
    /// them, in the order the fields were first changed. The changes are of one kind of thing (players, or staff, or
    /// clubs), each a value written to a field the editor still writes, which is no pointer to an object of this
    /// save. Refused otherwise, and without a name or a change.
    fn template_of(&self, name: &str, ids: &[usize]) -> Result<Template, Failure> {
        let name: String = name.trim().chars().filter(|c| !c.is_control()).take(LONGEST_TEMPLATE_NAME).collect();
        let name = name.trim().to_owned();
        if name.is_empty() {
            return Err(Failure::new("template.name", "A template needs a name."));
        }
        let mut picked: Vec<&LoggedChange> = self.log.iter().filter(|logged| ids.contains(&logged.id)).collect();
        picked.sort_by_key(|logged| logged.id);
        let Some(entity) = picked.first().map(|logged| logged.change.entity) else {
            return Err(Failure::new("template.empty", "Pick the changes the template is made of."));
        };
        let mut values: Vec<FieldEdit> = Vec::new();
        for logged in picked {
            let change = &logged.change;
            let plain =
                if logged.earlier { logged.recall.is_none() && logged.undo.is_none() } else { logged.undo.is_none() };
            let field =
                self.session.field(change.entity, &change.field).ok().filter(|field| field.kind != Kind::Pointer);
            if change.entity != entity || !plain || field.is_none() {
                let failure = Failure::new(
                    "template.mixed",
                    "A template takes values written to fields of one kind of thing: players, staff or clubs.",
                );
                return Err(failure.with("field", &change.field));
            }
            match values.iter_mut().find(|value| value.field == change.field) {
                Some(value) => value.value = change.new,
                None => values.push(FieldEdit { field: change.field.clone(), value: change.new }),
            }
        }
        values.truncate(MOST_TEMPLATE_VALUES);
        Ok(Template { name, entity, values })
    }

    /// What `template` would write to `uid`, value by value: what the game holds now, and why a value will not be
    /// written when it will not. Writes nothing.
    fn plan_template(&self, template: &Template, uid: u32) -> Result<TemplatePlan, Failure> {
        let (target, _) = self.target(template.entity, uid)?;
        let rows = template
            .values
            .iter()
            .map(|value| {
                let read = self.session.field(template.entity, &value.field).and_then(|field| {
                    if let Some(lock) = self.session.field_lock(&field) {
                        return Err(EditError::Locked { field: field.key.clone(), lock });
                    }
                    if !field.takes(value.value) {
                        return Err(EditError::UnknownField { entity: template.entity, key: field.key.clone() });
                    }
                    self.session.read_field(&target, &field)
                });
                match read {
                    Ok(old) => {
                        TemplateRow { field: value.field.clone(), old: Some(old), new: value.value, error: None }
                    }
                    Err(err) => {
                        let error = Some(self.with_names(err.into()));
                        TemplateRow { field: value.field.clone(), old: None, new: value.value, error }
                    }
                }
            })
            .collect();
        Ok(TemplatePlan { name: template.name.clone(), rows })
    }

    /// Whether the change `logged`, undone, can be written again as it was: one that wrote a value to a field the
    /// editor still writes, that value being one the field takes. A move, a name, a tie and the like are made again
    /// where they were made.
    fn can_redo(&self, logged: &LoggedChange) -> bool {
        let plain = if logged.earlier { logged.undoable && logged.recall.is_none() } else { logged.undo.is_none() };
        let change = &logged.change;
        logged.undone_at.is_some()
            && plain
            && self
                .session
                .field(change.entity, &change.field)
                .is_ok_and(|field| field.kind != Kind::Pointer && field.takes(change.new))
    }

    /// Writes the undone change `id` again: the value it wrote, as a new edit of that field with every check an edit
    /// has, logged as a change of its own with the note of the one it repeats. Refused for a change that is not
    /// undone, for one that was more than a value written (see `can_redo`), and when the game holds the value already.
    fn redo(&mut self, id: usize) -> Result<LoggedChange, Failure> {
        let entry = self
            .log
            .iter()
            .find(|logged| logged.id == id)
            .cloned()
            .ok_or_else(|| Failure::new("app.noChange", format!("No change {id}")).with("id", id))?;
        if !self.can_redo(&entry) {
            return Err(Failure::new("app.noRedo", "This change cannot be written again from here."));
        }
        self.refuse_after_load()?;
        let (target, name) = self.target(entry.change.entity, entry.change.uid)?;
        let field = self.session.field(entry.change.entity, &entry.change.field)?;
        let change = self.session.write_field(&target, &field, entry.change.new)?;
        if change.old == change.new {
            return Err(Failure::new("app.redone", "The game holds that value already."));
        }
        let logged = self.log_change(change, name, None);
        match entry.note {
            Some(note) => self.set_note(logged.id, Some(note)),
            None => Ok(logged),
        }
    }

    /// Gives the change `id` the note `note`, or takes its note away, and has the career's history keep it.
    fn set_note(&mut self, id: usize, note: Option<String>) -> Result<LoggedChange, Failure> {
        let note = note.and_then(|note| {
            let note: String = note.trim().chars().filter(|c| !c.is_control()).take(LONGEST_NOTE).collect();
            (!note.trim().is_empty()).then(|| note.trim().to_owned())
        });
        let logged = self
            .log
            .iter_mut()
            .find(|logged| logged.id == id)
            .ok_or_else(|| Failure::new("app.noChange", format!("No change {id}")).with("id", id))?;
        logged.note = note.clone();
        let logged = logged.clone();
        let StoredKey { session, id } = self.history.key(&logged);
        self.history.add(&HistoryLine::Note { session, id, note });
        Ok(logged)
    }

    /// The changes written since the mark `mark` that Undo can still take back, newest first.
    fn since(&self, mark: &Mark) -> Vec<usize> {
        let since = self.log.iter().rev().filter(|logged| logged.at >= mark.at);
        since.filter(|logged| logged.undone_at.is_none() && logged.undoable).map(|logged| logged.id).collect()
    }

    /// The marks of the career's history as the window shows them, newest first.
    fn mark_infos(&self) -> Vec<MarkInfo> {
        let info = |mark: &Mark| MarkInfo {
            id: mark.id,
            at: mark.at,
            name: mark.name.clone(),
            changes: self.since(mark).len(),
        };
        self.history.marks.iter().rev().map(info).collect()
    }

    /// Puts a mark in the career's history now, under `name`.
    fn add_mark(&mut self, name: &str) -> Result<(), Failure> {
        let name: String = name.trim().chars().filter(|c| !c.is_control()).take(LONGEST_MARK).collect();
        let name = name.trim().to_owned();
        if name.is_empty() {
            return Err(Failure::new("app.markName", "A mark needs a name."));
        }
        let id = self.history.marks.iter().map(|mark| mark.id).max().unwrap_or(0) + 1;
        let key = StoredKey { session: self.history.session.clone(), id };
        let at = now_ms();
        self.history.add(&HistoryLine::Mark { session: key.session.clone(), id, at, name: name.clone() });
        self.history.marks.push(Mark { id, at, name, key });
        Ok(())
    }

    /// Takes the mark `id` out of the career's history. The changes stay as they are.
    fn remove_mark(&mut self, id: usize) -> Result<(), Failure> {
        let place = self.history.marks.iter().position(|mark| mark.id == id);
        let place = place.ok_or_else(|| Failure::new("app.noMark", format!("No mark {id}")).with("id", id))?;
        let mark = self.history.marks.remove(place);
        self.history.add(&HistoryLine::Unmark { session: mark.key.session, id: mark.key.id });
        Ok(())
    }

    /// Undoes every change written since the mark `id` that can still be undone, the newest first (see
    /// `undo_several`). Only what the editor wrote goes back: what the game did since is left as it is.
    fn undo_since(&mut self, id: usize) -> Result<BatchUndo, Failure> {
        let mark = self.history.marks.iter().find(|mark| mark.id == id).cloned();
        let mark = mark.ok_or_else(|| Failure::new("app.noMark", format!("No mark {id}")).with("id", id))?;
        self.undo_several(self.since(&mark))
    }

    /// Undoes the changes `ids`, the newest first, each as `undo` does: one the game has changed since, or that is
    /// undone already, is left as it is and said.
    fn undo_several(&mut self, mut ids: Vec<usize>) -> Result<BatchUndo, Failure> {
        self.refuse_after_load()?;
        ids.sort_unstable_by(|a, b| b.cmp(a));
        ids.dedup();
        let mut report = BatchUndo { undone: 0, failed: Vec::new() };
        for id in ids {
            match self.undo(id) {
                Ok(_) => report.undone += 1,
                Err(error) => report.failed.push(BatchUndoFailure { id, error }),
            }
        }
        Ok(report)
    }

    fn mark_undone(&mut self, id: usize) -> LoggedChange {
        let at = now_ms();
        let logged = self.log.iter_mut().find(|logged| logged.id == id).expect("in the log");
        logged.undone_at = Some(at);
        let logged = logged.clone();
        self.writes += 1;
        let StoredKey { session, id } = self.history.key(&logged);
        self.history.add(&HistoryLine::Undone { session, id, at });
        logged
    }

    /// Where the player, member of staff or club with `uid` lives in the game, and its name.
    fn target(&self, entity: Entity, uid: u32) -> Result<(Target, String), Failure> {
        match entity {
            Entity::Player => self.players.get(uid).map(|p| (p.target(), p.name.clone())),
            Entity::Staff => self.staff.get(uid).map(|s| (s.target(), s.name.clone())),
            Entity::Club => self.clubs.get(uid).map(|c| (c.target(), c.name.clone())),
            Entity::NationalTeam => {
                self.nationals.as_ref().ok().and_then(|n| n.get(uid)).map(|n| (n.target(), n.name.clone()))
            }
            // A competition has no fields of its own: its squad rules are found through its own lists (see
            // `set_competition_rules`).
            Entity::Competition => None,
        }
        .ok_or_else(|| not_found(entity, uid))
    }

    /// Keeps the balance of every frozen club, the attributes, energy and match sharpness of every frozen player and
    /// the attributes of every frozen member of staff from getting worse: what the game took is put back, and what it
    /// gave raises what they are held at. The position ratings of a frozen player are held exactly: what the game gave
    /// is put back too. These writes are not logged; unfreezing ends them.
    ///
    /// Once the game has loaded a save, or gone back to its main menu, since the lists were read, nothing is held at
    /// what they found until they are read again: the people and clubs there may be another save's, at the same places.
    /// Only the names of renamed stadiums are given again then, where the game is checked to have a save of this career
    /// (see `hold_stadiums`).
    fn hold_frozen(&mut self) {
        self.hold_stadiums();
        if self.session.save_changed() {
            return;
        }
        self.hold_money();
        if !self.frozen.attributes.is_empty() {
            let fields = self.attribute_fields(Entity::Player);
            let target_of = |uid| self.players.get(uid).map(|player| player.target());
            hold_people(&self.session, target_of, &mut self.frozen.attributes, &fields);
        }
        if !self.frozen.staff.is_empty() {
            let fields = self.attribute_fields(Entity::Staff);
            let target_of = |uid| self.staff.get(uid).map(|member| member.target());
            hold_people(&self.session, target_of, &mut self.frozen.staff, &fields);
        }
        if !self.frozen.fitness.is_empty()
            && let Ok(fields) = self.fitness_fields()
        {
            let target_of = |uid| self.players.get(uid).map(|player| player.target());
            hold_people(&self.session, target_of, &mut self.frozen.fitness, &fields);
        }
        if !self.frozen.positions.is_empty() {
            let fields = self.position_fields();
            let target_of = |uid| self.players.get(uid).map(|player| player.target());
            hold_positions(&self.session, target_of, &mut self.frozen.positions, &fields);
        }
    }

    fn hold_money(&mut self) {
        let Ok(field) = self.session.field(Entity::Club, "finance.balance") else {
            return;
        };
        for (&uid, floor) in self.frozen.money.iter_mut() {
            let Some(target) = self.clubs.get(uid).map(|club| club.target()) else {
                continue;
            };
            match self.session.read_field(&target, &field) {
                Ok(now) if now < *floor => {
                    // Only while the game still holds what was read: a day it is working out is left to it.
                    let _ = self.session.write_field_if(&target, &field, now, *floor);
                }
                Ok(now) => *floor = now,
                Err(_) => {}
            }
        }
    }

    /// The attributes of players or of staff (as `entity` says) the editor can change.
    fn attribute_fields(&self, entity: Entity) -> Vec<Field> {
        let fields = self.session.fields(entity).into_iter();
        fields.filter(|field| field.key.starts_with("attribute.")).collect()
    }

    /// A player's energy and match sharpness, which freezing his fitness holds.
    fn fitness_fields(&self) -> Result<Vec<Field>, EditError> {
        FITNESS.iter().map(|key| self.session.field(Entity::Player, key)).collect()
    }

    /// A player's position ratings, which freezing his positions holds.
    fn position_fields(&self) -> Vec<Field> {
        let fields = self.session.fields(Entity::Player).into_iter();
        fields.filter(|field| field.key.starts_with("position.")).collect()
    }

    /// Every attribute of a player or of a member of staff (as `entity` says) at its best: 20, or 1 where lower is
    /// better, which no attribute of staff is.
    fn best_attributes(&self, entity: Entity) -> Vec<(Field, Operation)> {
        self.attribute_fields(entity)
            .into_iter()
            .map(|field| {
                let value = best_value(&field);
                (field, Operation::Set { value })
            })
            .collect()
    }

    /// The nations of the players and staff in the lists.
    fn nations(&self) -> Vec<Nation> {
        let players = self.players.iter().map(|p| (p.nation_address, p.nation.as_deref(), p.nation_uid));
        let staff = self.staff.iter().map(|s| (s.nation_address, s.nation.as_deref(), s.nation_uid));
        nations(players.chain(staff))
    }

    /// Keeps the list rows in step with `value`, just written by the user to the field `change` names: by an edit or an
    /// undo, which a boost then lets go of (see `Frozen::let_go`).
    fn note_change(&mut self, change: &Change, value: i64) {
        if change.entity == Entity::Player
            && change.field.starts_with("attribute.")
            && let Ok(field) = self.session.field(change.entity, &change.field)
        {
            self.frozen.let_go(change, value, best_value(&field));
        }
        self.note_value(change, value);
    }

    /// Keeps the list rows, and what is frozen, in step with `value`, just written to the field `change` names.
    fn note_value(&mut self, change: &Change, value: i64) {
        self.frozen.note(change, value);
        // A new nation: its name and flag, as the rows of its other people have them.
        let nation = (change.field == "nation")
            .then(|| self.nations().into_iter().find(|n| n.address == value as u64))
            .flatten();
        // The rows keep attributes as FM shows them (1–20), for the lists' filters.
        let value = if change.field.starts_with("attribute.") {
            self.session.field(change.entity, &change.field).map_or(value, |field| field.scale.shown(value))
        } else {
            value
        };
        let today = self.session.game_date();
        match change.entity {
            Entity::Player => self.players.update(change.uid, |p| {
                p.note_change(&change.field, value);
                if change.field == "date_of_birth" {
                    p.note_birth(today);
                }
                if let Some(nation) = nation {
                    (p.nation, p.nation_uid) = (Some(nation.name), nation.uid);
                }
            }),
            Entity::Staff => self.staff.update(change.uid, |s| {
                s.note_change(&change.field, value);
                if change.field == "date_of_birth" {
                    s.note_birth(today);
                }
                if let Some(nation) = nation {
                    (s.nation, s.nation_uid) = (Some(nation.name), nation.uid);
                }
            }),
            Entity::Club => self.clubs.update(change.uid, |c| c.note_change(&change.field, value)),
            Entity::NationalTeam => match self.nationals.as_mut() {
                Ok(nationals) => nationals.update(change.uid, |n| n.note_change(&change.field, value)),
                Err(_) => false,
            },
            // The rules read keep their own values (see `RuleChange::note`).
            Entity::Competition => false,
        };
    }
}

/// A change written to the game: by this connection, or before it, as the history of the career lists it (see
/// `History`).
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct LoggedChange {
    id: usize,
    /// When it was written, in milliseconds since 1970.
    at: u64,
    /// The person's name when it was written.
    name: String,
    #[serde(flatten)]
    change: Change,
    /// When it was undone, if it was.
    undone_at: Option<u64>,
    /// The mass edit it was part of, if any.
    batch: Option<u32>,
    /// Whether it was written before this connection, and is listed from the history of the career.
    earlier: bool,
    /// Whether Undo may take it back: a change of this connection, or an earlier one as `Connection::check_earlier`
    /// works out.
    undoable: bool,
    /// For an earlier change that is not undone: whether the game held what it wrote when the lists were last read;
    /// none where that is not looked at (see `Connection::in_game`).
    #[serde(skip_serializing_if = "Option::is_none")]
    in_game: Option<bool>,
    /// For a move to another club, logged as a change of the field `club` from one club UID
    /// to the other: the clubs' names.
    #[serde(skip_serializing_if = "Option::is_none")]
    moved: Option<MovedClubs>,
    /// For a captaincy, logged as a change of the club's `captain` or `vice_captain` from one
    /// player's UID to the other's: the team and the players' names.
    #[serde(skip_serializing_if = "Option::is_none")]
    captaincy: Option<Captaincy>,
    /// For a change to a player's ties: the nations or clubs, and their homegrown rules.
    #[serde(skip_serializing_if = "Option::is_none")]
    tie: Option<TieChange>,
    /// For a change to a player's contract clauses: the clause before and after.
    #[serde(skip_serializing_if = "Option::is_none")]
    clause: Option<ClauseChange>,
    /// For a recall from loan that took the loan's option to buy away too: what the option was.
    #[serde(skip_serializing_if = "Option::is_none")]
    recall: Option<RecallNote>,
    /// For a stadium renamed, logged as a change of the club's field `stadium.name` from one length in bytes to the
    /// other: the names.
    #[serde(skip_serializing_if = "Option::is_none")]
    stadium: Option<StadiumNames>,
    /// For a player given another name, logged as a change of his field `name.first`, `name.last`, `name.common` or
    /// `name.full` from one length in bytes to the other (0 for none): the names.
    #[serde(skip_serializing_if = "Option::is_none")]
    person_name: Option<PersonNameChange>,
    /// For a change of a nation or a city of birth, logged with the objects' addresses as its values: their names,
    /// which outlive the addresses.
    #[serde(skip_serializing_if = "Option::is_none")]
    objects: Option<ObjectNames>,
    /// For an amount of prize money the club's league pays, logged as a change of the club's field `prize.place.N`,
    /// `prize.win`, `prize.draw` or `prize.loss` in pounds: the league, and how many settings of it were changed.
    #[serde(skip_serializing_if = "Option::is_none")]
    prize: Option<PrizeNote>,
    /// For a squad rule of a competition, logged as a change of the competition's field `rule.current.N` or
    /// `rule.next.N` (see `rule_field`) from one count of players to the other: the rule.
    #[serde(skip_serializing_if = "Option::is_none")]
    rule: Option<RuleNote>,
    #[serde(skip_serializing_if = "Option::is_none")]
    substitutes: Option<SubstitutionNote>,
    /// What the user wrote about the change: a name for it, or why it was made.
    #[serde(skip_serializing_if = "Option::is_none")]
    note: Option<String>,
    /// Whether the change, undone, can be written again as it was (see `Connection::redo`). Worked out when the
    /// window asks for the log.
    redoable: bool,
    /// For an earlier change: what the history file calls it.
    #[serde(skip)]
    stored: Option<StoredKey>,
    /// For a move, healing, lifting bans, a captaincy, a tie or a clause: what undoing it takes. Other changes write
    /// back `old`.
    #[serde(skip)]
    undo: Option<Undo>,
}

/// A recall from loan that took the loan's option to buy away, so that the game would not sell him to the club he is on
/// loan at when the loan ends.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RecallNote {
    /// The option to buy it took away, pounds.
    option_fee: i64,
}

/// The league whose prize money a change set, for every club in it: its name and UID, and how many settings of its
/// stage were changed alike (one per group of a group stage).
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PrizeNote {
    league: String,
    league_uid: u32,
    settings: usize,
}

/// The squad rule a change set in a competition: which season's list it is in, and what it limits.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RuleNote {
    /// Whether the editor holds the rule from then on: no record keeps it, and the game makes its list again itself
    /// whenever it loads a save.
    #[serde(default)]
    held: bool,
    season: Season,
    /// The year that season began in, as the competition's nation counts its seasons; none where the in-game date
    /// was not known.
    year: Option<i32>,
    /// The game's number for the kind of rule, and its name for it (`all_foreign_players_in_squad`) where it has one.
    kind: u16,
    kind_name: Option<String>,
    /// Which way the value limits: -1 at most, 1 at least.
    compare: i8,
    /// The key of the rule's condition (`1yol`, `tfrd`) where it has one; for one about the teams of a division,
    /// that division's name where the rules read name it.
    condition: Option<String>,
    condition_competition: Option<String>,
    /// The competition's nation, where it has one.
    nation: Option<String>,
    /// How many other competitions are played under the same lists, and so by the changed rule too.
    shared: usize,
}

/// The field a change of the rule `rule` of `season`'s list is logged under: `rule.current.all_foreign_players_in_squad`
/// by the game's name for the rule's kind, `rule.next.kind21` by its number where the game names none.
fn rule_field(season: Season, rule: &SquadRule) -> String {
    let season = match season {
        Season::Current => "current",
        Season::Next => "next",
    };
    match &rule.name {
        Some(name) => format!("rule.{season}.{name}"),
        None => format!("rule.{season}.kind{}", rule.kind),
    }
}

/// A stadium's name before and after a rename.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct StadiumNames {
    from: String,
    to: String,
}

/// A person's name before and after a change: none for a common or full name he did not have, or no longer has.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct PersonNameChange {
    from: Option<String>,
    to: Option<String>,
}

/// The names of the objects a change of a pointer pointed at and points at: nations, or cities; none where the game
/// had no name for the address.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ObjectNames {
    from: Option<String>,
    to: Option<String>,
}

/// What undoing a change takes when writing back its old value is not enough.
#[derive(Clone)]
enum Undo {
    /// A recall from loan that took the loan's option to buy away too: the change of the option, written back with the
    /// loan's end.
    Recall(Change),
    /// A stadium renamed: the bytes it wrote, which the undo writes back.
    Stadium(StadiumRename),
    /// A player given another name: the person's pointer it wrote, which the undo writes back.
    Name(NameChange),
    Move(LoggedMove),
    /// A transfer arranged for the game to make: what arranging it wrote, which the undo takes back until the day.
    Arranged(Arranged),
    Heal(Healed),
    Lift(Lifted),
    Cohesion(CohesionSet),
    Tactics(TacticsSet),
    Retirement(RetirementSet),
    Tie(RelationSet),
    Clause(ClauseSet),
    Captain(CaptainSet),
    Staff(LoggedStaff),
    /// Prize money a league pays: the amounts it wrote, which the undo writes back.
    Prize(PrizeChange),
    Substitutes(SubstitutionChange),
    /// A squad rule of a competition: what it wrote to the season's list and to the nation's rules, which the undo
    /// writes back; and, for a rule the editor holds from then on (see `Frozen::rules`), which rule that is.
    Rule(RuleChange, Option<RuleKey>),
}

/// A member of staff's move, new job or signing as the log keeps it: the writes to undo, and what his list row said
/// before.
#[derive(Clone)]
struct LoggedStaff {
    done: StaffChange,
    club: Option<String>,
    club_uid: Option<u32>,
    job: Option<u8>,
    contract_expires: Option<FmDate>,
}

/// A tie before and after a change: none before for one added, none after for one taken out.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TieChange {
    from: Option<TieEnd>,
    to: Option<TieEnd>,
}

/// The nation or club of a tie, and its homegrown rule for a training.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct TieEnd {
    name: String,
    rule: Option<u8>,
}

/// A contract clause before and after a change: none before for one added, none after for one taken out.
#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct ClauseChange {
    from: Option<Clause>,
    to: Option<Clause>,
}

#[derive(Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Captaincy {
    /// Where the team is in its club's list of teams; 0 is the senior team.
    team: usize,
    /// The team's kind and age limit, to name it by (see `TeamView`).
    kind: u8,
    age_limit: Option<u8>,
    /// Who held the role, and who took it.
    from: Option<String>,
    to: String,
    /// Whether the player who took the role held the other one, which `from` now holds.
    swapped: bool,
}

/// One of a club's teams as its squad screen shows it.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TeamView {
    /// The club the team belongs to, which with `index` is what a write to the team names: the club whose squad this
    /// is, or for a linked team the club the game keeps it as.
    club_uid: u32,
    /// For a linked team (a B team, which the game keeps as a club of its own): that club's short name, or its name
    /// where it has none. None for the club's own teams.
    linked_club: Option<String>,
    /// Where it is in the list of teams of the club it belongs to.
    index: usize,
    /// The game's code for the kind of team: 0 for the first team.
    kind: u8,
    age_limit: Option<u8>,
    captain: Option<u32>,
    vice_captain: Option<u32>,
    /// Whether a manager of the user's runs the club, as Destroy's question says: never for a national team.
    human_club: bool,
    players: Vec<SquadRow>,
}

/// A player of a team: his list row and the live values the squad screen shows.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SquadRow {
    #[serde(flatten)]
    player: PlayerSummary,
    plays_here: bool,
    loan: Option<Loan>,
    condition: u16,
    match_sharpness: u16,
    jadedness: i16,
    morale: u8,
    /// His cohesion with the club, 1..100; none where the layout has not placed it, or he has no entry for it yet.
    cohesion: Option<i8>,
    /// How well he knows the tactic the team plays, 0..100 (see `familiarity.rs`); none where the layout has not
    /// placed it, no human manager picks the team's tactic, or he has no record of familiarity.
    tactics: Option<u8>,
    /// Whether the game keeps a history of training for him: not for one who does not train, as when injured.
    trains: bool,
    /// How many of the club's other players hold a reason to be unhappy about him that is not over.
    concerned_teammates: usize,
    injuries: usize,
    bans: usize,
    /// Whether his attributes are frozen, his energy and match sharpness, or his positions (see `freeze_team`).
    attributes_frozen: bool,
    fitness_frozen: bool,
    positions_frozen: bool,
    /// Whether his attributes are at their best until the game's day is over (see `boost_team`).
    boosted: bool,
    /// His development pace in hundredths of a point a month, when the editor paces him (see `set_development_speed`).
    development_speed: Option<u16>,
}

/// A player a move can release to make room: his list row, and what makes him a worse choice.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RoomMakerRow {
    #[serde(flatten)]
    player: PlayerSummary,
    injured: bool,
    captain: bool,
}

/// A member of staff of a club, as its Staff tab lists him: his list row, and why Release all staff would leave him at
/// the club (none for one it releases).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ClubStaffRow {
    #[serde(flatten)]
    member: fmlibre_core::StaffSummary,
    stays: Option<Failure>,
}

/// What a team-wide action does to every player of the team.
#[derive(Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
enum TeamAction {
    /// Heals every current injury.
    Heal,
    /// Lifts every current ban.
    LiftBans,
    /// Morale to the top.
    Inspire,
    /// Energy and match sharpness to 100%.
    Refresh,
    /// Every attribute to its best: 20, or 1 where lower is better.
    MaxAttributes,
    /// Cohesion with the club to the top, for those who have an entry for it.
    MaxCohesion,
    /// The tactic the human manager plays with the team known at its best (see `familiarity.rs`).
    MaxTactics,
    /// The team at its best in one go: `AT_ITS_BEST`, each step skipped where it cannot run. Attributes and bans stay.
    AtItsBest,
    /// Morale, happiness and happiness with playing time to the bottom: `DEMORALIZE`, Destroy's first step.
    Demoralize,
    /// No energy, the least match sharpness and the most jadedness: `EXHAUST`, Destroy's second step.
    Exhaust,
    /// Cohesion with the club to the bottom, for those who have an entry for it.
    MinCohesion,
    /// The tactic the human manager plays with the team known at its least (see `familiarity.rs`).
    MinTactics,
    /// The team at its worst in one go: `DESTROY`, each step skipped where it cannot run. No value is made better than
    /// it was; attributes, injuries and bans stay.
    Destroy,
}

/// What Team at its best does, in order.
const AT_ITS_BEST: [TeamAction; 5] =
    [TeamAction::Heal, TeamAction::Inspire, TeamAction::Refresh, TeamAction::MaxCohesion, TeamAction::MaxTactics];

/// What Team at its best does for a national team, in order: cohesion and tactics are a club's.
const NATIONAL_AT_ITS_BEST: [TeamAction; 3] = [TeamAction::Heal, TeamAction::Inspire, TeamAction::Refresh];

/// What Destroy does, in order.
const DESTROY: [TeamAction; 4] =
    [TeamAction::Demoralize, TeamAction::Exhaust, TeamAction::MinCohesion, TeamAction::MinTactics];

/// Destroy's morale, happiness and happiness with playing time: the least the editor writes, as the game itself holds
/// them (1, -100 and -100 on the Game Pass save of 0.9.2524.0, November 2026). Lower values stay as they are.
const DEMORALIZE: [(&str, Operation); 3] = [
    ("morale", Operation::AtMost { value: 1 }),
    ("contract.happiness", Operation::AtMost { value: -100 }),
    ("contract.playing_time_happiness", Operation::AtMost { value: -100 }),
];

/// Destroy's energy, match sharpness and jadedness: no energy, the least sharpness the editor writes and the most
/// jadedness, each kept where it is worse already, as a youth intake's sharpness below 35%. On the same save the game
/// itself held energy down to 0.01% (players long injured), nobody's sharpness below 35%, and jadedness up to 605.
const EXHAUST: [(&str, Operation); 3] = [
    ("condition", Operation::AtMost { value: 0 }),
    ("match_sharpness", Operation::AtMost { value: 3_500 }),
    ("jadedness", Operation::AtLeast { value: 1_000 }),
];

#[derive(Clone, Serialize, Deserialize)]
struct MovedClubs {
    /// None for a free agent signed, who had no club.
    #[serde(skip_serializing_if = "Option::is_none")]
    from: Option<String>,
    /// None for a release, after which he has no club.
    #[serde(skip_serializing_if = "Option::is_none")]
    to: Option<String>,
    /// In a swap, the player who went the other way.
    #[serde(skip_serializing_if = "Option::is_none")]
    with: Option<String>,
    /// The player of the new club released to make room for him, if any.
    #[serde(skip_serializing_if = "Option::is_none")]
    released: Option<String>,
    /// The fee the buying club paid the selling one, in pounds, if any.
    #[serde(skip_serializing_if = "Option::is_none")]
    fee: Option<i64>,
    /// For a transfer arranged for the game to make: the day of the move, as a number like 20261019. The game pays the
    /// fee and moves him on that day.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    arranged: Option<i64>,
    /// The share of the next sale read from the arranged transfer offer.
    #[serde(rename = "sellOn", default, skip_serializing_if = "Option::is_none")]
    sell_on: Option<u8>,
    /// The share of the profit on the next sale read from the arranged transfer offer.
    #[serde(rename = "profitShare", default, skip_serializing_if = "Option::is_none")]
    profit_share: Option<u8>,
    /// For a loan arranged for the game to make: its last day, as a number like 20280629.
    #[serde(rename = "loanUntil", default, skip_serializing_if = "Option::is_none")]
    loan_until: Option<i64>,
}

/// A move as the log keeps it: the writes to undo, and what the list rows of the players it
/// moved said before.
#[derive(Clone)]
struct LoggedMove {
    done: ClubMove,
    rows: Vec<RowBefore>,
    /// What the fee changed, if one was paid.
    paid: Vec<Paid>,
}

/// What a player's list row said about his club, contract end and wage.
#[derive(Clone)]
struct RowBefore {
    uid: u32,
    club: Option<String>,
    club_uid: Option<u32>,
    contract_expires: Option<FmDate>,
    wage: Option<i32>,
}

/// The clubs a move is between.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MovePreview {
    /// None for a free agent, who has no club.
    #[serde(skip_serializing_if = "Option::is_none")]
    from: Option<ClubName>,
    to: ClubName,
    /// What the fee does to the two clubs' money, when one is to be paid.
    #[serde(skip_serializing_if = "Option::is_none")]
    fee: Option<FeePlan>,
    /// For a free agent, the contract the editor makes for him.
    #[serde(skip_serializing_if = "Option::is_none")]
    contract: Option<NewContract>,
    /// For a member of staff who has no club, the contract the editor makes for him.
    #[serde(skip_serializing_if = "Option::is_none")]
    staff_contract: Option<NewStaffContract>,
}

#[derive(Serialize)]
struct ClubName {
    uid: u32,
    name: String,
}

/// A transfer the game is to make on the day of the move: the clubs, the fee and the contract he is to have.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ArrangedPreview {
    from: ClubName,
    to: ClubName,
    /// Pounds; the game pays it on the day.
    fee: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    sell_on: Option<u8>,
    #[serde(skip_serializing_if = "Option::is_none")]
    profit_share: Option<u8>,
    /// The day the game makes the move, as a number like 20261019.
    move_day: i64,
    contract: NewContract,
}

/// A loan the game is to make the next day, as the plan has it: the clubs, the day, and the loan's terms.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LoanPreview {
    from: ClubName,
    to: ClubName,
    /// The day the game makes the loan, and its last day, as numbers like 20261019.
    move_day: i64,
    until: i64,
    /// Pounds a week of his wage the club he joins pays, and the part of his wage that is, in percent.
    wage: i64,
    wage_share: u8,
    /// Pounds a month the club he joins pays his own.
    monthly_fee: i64,
    /// Pounds for which the club he joins may sign him for good when the loan ends: an option to buy; none for none.
    #[serde(skip_serializing_if = "Option::is_none")]
    option_fee: Option<i64>,
    /// His squad status at the club he joins.
    squad_status: u8,
    /// The club he left this season, when the loan would take him to a third (see `Session::moved_this_season`):
    /// in a transfer window the game calls such a loan off.
    #[serde(skip_serializing_if = "Option::is_none")]
    moved_from: Option<MovedFrom>,
}

/// The club a player left this season, and the day he left it as a number like 20270901.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MovedFrom {
    uid: u32,
    name: String,
    left: i64,
}

/// A loan's terms as the dialog sends them.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct LoanRequest {
    until: i64,
    wage_share: u8,
    #[serde(default)]
    monthly_fee: i64,
    #[serde(default)]
    option_fee: Option<i64>,
}

impl From<LoanRequest> for LoanDeal {
    fn from(loan: LoanRequest) -> Self {
        LoanDeal {
            until: loan.until,
            wage_share: loan.wage_share,
            monthly_fee: loan.monthly_fee,
            option_fee: loan.option_fee,
        }
    }
}

/// The filter of the list a mass edit applies to; only the one for its entity is used.
#[derive(Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
struct Filters {
    player_filter: Option<PlayerListFilter>,
    staff_filter: Option<StaffFilter>,
    club_filter: Option<ClubFilter>,
}

/// One field of a mass edit and what to do with it.
#[derive(Deserialize)]
struct MassOperation {
    field: String,
    operation: Operation,
}

/// Most players, staff or clubs one mass edit may change.
const MASS_LIMIT: usize = 10_000;

/// Most changes and skipped fields a preview lists; the counts cover all of them.
const PREVIEW_ROWS: usize = 500;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MassPreview {
    /// What `apply_mass_edit` takes to write exactly these changes.
    id: u32,
    /// How many players, staff or clubs the search and filters selected.
    targets: usize,
    /// How many of them already have the values the edit would give them.
    unchanged: usize,
    /// How many values would change, in all.
    changes: usize,
    /// The first changes.
    rows: Vec<Planned>,
    /// How many values are left alone, and the first of them with the reason.
    skipped_count: usize,
    skipped: Vec<Skipped>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MassReport {
    /// Groups the changes in the log; `undo_batch` undoes them together.
    batch: u32,
    applied: usize,
    failed: Vec<MassFailure>,
}

/// From `team_action`: what it wrote, and the steps of Team at its best it left out (none for any other action).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TeamReport {
    #[serde(flatten)]
    report: MassReport,
    skipped: Vec<SkippedStep>,
}

impl From<MassReport> for TeamReport {
    fn from(report: MassReport) -> Self {
        TeamReport { report, skipped: Vec::new() }
    }
}

/// A step of Team at its best or Destroy that did not run, and why.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SkippedStep {
    action: TeamAction,
    reason: Failure,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct MassFailure {
    uid: u32,
    name: String,
    field: String,
    error: Failure,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct BatchUndo {
    undone: usize,
    /// Changes the game has changed since, which were left as they are.
    failed: Vec<BatchUndoFailure>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct BatchUndoFailure {
    id: usize,
    error: Failure,
}

/// One value to write, as stored.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
struct FieldEdit {
    field: String,
    value: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct FailedEdit {
    field: String,
    value: i64,
    error: Failure,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ApplyReport {
    applied: Vec<LoggedChange>,
    failed: Vec<FailedEdit>,
}

fn now_ms() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map_or(0, |since| since.as_millis() as u64)
}

#[derive(Default)]
struct AppState {
    connection: Mutex<Option<Connection>>,
    /// Held by what reads the game beside the connection (see `read_beside`): one such read at a time.
    reading: Mutex<()>,
}

impl AppState {
    /// Reads something that takes long from the game without holding the connection meanwhile: a pass over the
    /// game's memory takes a second or more, and every other question would wait behind it. `wanted` says, with the
    /// connection, whether there is something to read, and hands on what the read needs; `read` reads it with the
    /// session alone; `keep` gives the connection what was read. One such read goes on at a time: the next one finds
    /// what this one read, and wants nothing. What was read is dropped when the connection is another by then (the
    /// game was read again), or `read` has nothing. Returns whether something was kept.
    fn read_beside<Needs, Read>(
        &self,
        wanted: impl FnOnce(&Connection) -> Option<Needs>,
        read: impl FnOnce(&Session, Needs) -> Option<Read>,
        keep: impl FnOnce(&mut Connection, Read),
    ) -> bool {
        let _reading = self.reading.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        let asked = match self.lock() {
            Ok(guard) => guard.as_ref().and_then(|c| wanted(c).map(|needs| (Arc::clone(&c.session), needs))),
            Err(_) => None,
        };
        let Some((session, needs)) = asked else {
            return false;
        };
        let Some(found) = read(&session, needs) else {
            return false;
        };
        let Ok(mut guard) = self.lock() else {
            return false;
        };
        match guard.as_mut().filter(|connection| Arc::ptr_eq(&connection.session, &session)) {
            Some(connection) => {
                keep(connection, found);
                true
            }
            None => false,
        }
    }

    /// The connection, for one command or one turn of the app's own work at a time. A command that finds it taken
    /// tells the async runtime that it is about to wait (`block_in_place`): every command runs on one of the
    /// runtime's threads, and those that wait for a long read of the game must not use them all up. Outside the
    /// runtime's threads, as in the app's own threads, it simply waits.
    fn lock(&self) -> std::sync::LockResult<std::sync::MutexGuard<'_, Option<Connection>>> {
        match self.connection.try_lock() {
            Ok(guard) => Ok(guard),
            Err(std::sync::TryLockError::Poisoned(poisoned)) => Err(poisoned),
            Err(std::sync::TryLockError::WouldBlock) => tokio::task::block_in_place(|| self.connection.lock()),
        }
    }
}

/// The pictures the app shows: those of the user's graphics packs, once the packs have been read, and the game's own,
/// once the app has connected to it.
#[derive(Default)]
struct Graphics {
    packs: Arc<Mutex<Option<Arc<GraphicsIndex>>>>,
    game: Mutex<Option<Arc<GamePictures>>>,
}

impl Graphics {
    fn index(&self) -> Option<Arc<GraphicsIndex>> {
        self.packs.lock().ok()?.clone()
    }

    fn game(&self) -> Option<Arc<GamePictures>> {
        self.game.lock().ok()?.clone()
    }

    /// The game's own pictures, read anew for every connection, as the game may have been updated in between.
    fn set_game(&self, pictures: Option<GamePictures>) {
        if let Ok(mut slot) = self.game.lock() {
            *slot = pictures.map(Arc::new);
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct GraphicsInfo {
    /// Where the packs are looked for.
    root: Option<String>,
    /// False while the packs are still being read.
    ready: bool,
    counts: GraphicsCounts,
    /// How many pictures the game itself has, which are shown where the packs have none: none before the app has
    /// connected to the game, or where its pictures cannot be read.
    game: Option<GraphicsCounts>,
}

/// Where the graphics packs are and how many pictures they hold, and how many the game has.
#[tauri::command(async)]
fn graphics_info(graphics: State<'_, Graphics>) -> GraphicsInfo {
    let game = graphics.game().map(|game| game.counts());
    match graphics.index() {
        Some(index) => GraphicsInfo {
            root: Some(index.root().display().to_string()).filter(|root| !root.is_empty()),
            ready: true,
            counts: index.counts(),
            game,
        },
        None => GraphicsInfo { root: None, ready: false, counts: GraphicsCounts::default(), game },
    }
}

/// The colour most of the coloured pixels of a club's logo have, for the window's accent (see `logo_accent`): from the
/// same picture `fmgfx` serves, a pack's or else the game's own. None when there is no logo, until the packs have
/// been read, for a pack's JPEG logo (only PNG files are decoded), or when the logo has no colour but black, white
/// and grey.
#[tauri::command(async)]
fn club_accent(uid: u32, graphics: State<'_, Graphics>) -> Option<[u8; 3]> {
    let index = graphics.index()?;
    match index.file(Picture::ClubLogo, uid) {
        Some(file) => {
            let png = file.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("png"));
            png.then(|| std::fs::read(file).ok()).flatten().and_then(|bytes| logo_accent(&bytes))
        }
        None => logo_accent(&graphics.game()?.png(Picture::ClubLogo, uid)?),
    }
}

/// The macOS app bundle the executable `exe` is in (`FMLibreEditor.app/Contents/MacOS/FMLibreEditor`); none for a
/// development build, which runs from the target folder.
fn app_bundle(exe: &Path) -> Option<&Path> {
    let macos = exe.parent()?;
    let contents = macos.parent()?;
    let bundle = contents.parent()?;
    let inside = macos.file_name()? == "MacOS" && contents.file_name()? == "Contents" && bundle.extension()? == "app";
    inside.then_some(bundle)
}

/// Serves `fmgfx` requests such as `/club/728`, `/face/7458500` or `/flag/765`: from the graphics packs, or where they
/// have none, from the game's own pictures; anything unknown or missing is a 404. Until the packs have been read every
/// picture is a 404, so that one the packs have is never shown from the game instead (the window asks again then).
fn picture_response(graphics: &Graphics, path: &str) -> tauri::http::Response<Vec<u8>> {
    // The window's own origin differs from fmgfx's, so let it read the answers, not only show them.
    let not_found = || {
        tauri::http::Response::builder()
            .status(404)
            .header("Access-Control-Allow-Origin", "*")
            .body(Vec::new())
            .expect("a plain response")
    };
    let mut parts = path.trim_matches('/').split('/');
    let picture = match parts.next() {
        Some("club") => Picture::ClubLogo,
        Some("face") => Picture::Face,
        Some("flag") => Picture::Flag,
        Some("competition") => Picture::CompetitionLogo,
        _ => return not_found(),
    };
    let Some(id) = parts.next().and_then(|id| id.parse().ok()) else {
        return not_found();
    };
    let Some(index) = graphics.index() else {
        return not_found();
    };
    let from_pack = index.file(picture, id).and_then(|file| {
        let bytes = std::fs::read(file).ok()?;
        let png = file.extension().is_some_and(|ext| ext.eq_ignore_ascii_case("png"));
        Some((bytes, if png { "image/png" } else { "image/jpeg" }))
    });
    let found = from_pack.or_else(|| Some((graphics.game()?.png(picture, id)?.to_vec(), "image/png")));
    let Some((bytes, content_type)) = found else {
        return not_found();
    };
    tauri::http::Response::builder()
        .header("Content-Type", content_type)
        .header("Cache-Control", "max-age=3600")
        .header("Access-Control-Allow-Origin", "*")
        .body(bytes)
        .expect("a picture response")
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Detection {
    elevated: bool,
    games: Vec<DetectedGame>,
    /// macOS: whether the game loads the bridge, without which the app cannot reach it.
    bridge: Option<bridge::BridgeInfo>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct DetectedGame {
    pid: u32,
    info: Option<GameInfo>,
    plugin_loaded: bool,
    error: Option<Failure>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ConnectionInfo {
    game: GameInfo,
    profile: Option<String>,
    arrays: EntityArrays,
    players: usize,
    staff: usize,
    clubs: usize,
    game_date: Option<FmDate>,
    load_ms: u128,
    /// Whether edits can be written: the system let the app open the game for writing, and the build is one the
    /// editor knows or editing it was allowed.
    editable: bool,
    /// Whether the system let the app open the game for writing.
    writable: bool,
    /// Whether the editor has a profile for this build of the game: one it was checked with.
    known_build: bool,
    #[cfg(target_os = "macos")]
    reads_current_person: bool,
    /// Whether the layout tells women from men, players and staff alike: the lists offer that filter only then.
    gender_known: bool,
    /// Whether the layout places the game's mark of the players it made: the player list offers the newgens' filter
    /// only then.
    made_by_game_known: bool,
    /// Whether a human manager runs a club: only then does the player list leave players out, and say so.
    owns_clubs: bool,
    /// Whether a transfer can be arranged for the game to make the next day: this version of the game's layout places
    /// its transfers, and the editor can take blocks of the game's heap (Windows).
    arranges_transfers: bool,
    /// Whether a loan can be arranged the same way: the layout places the game's loan offers too.
    arranges_loans: bool,
    arranges_sell_on: bool,
    arranges_profit_share: bool,
    /// What the checks the editor makes before it writes found on this game.
    health: Health,
    /// Only from `connect`: what it froze again of what was frozen in this save before, when there was any.
    #[serde(skip_serializing_if = "Option::is_none")]
    refrozen: Option<Refrozen>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ReloadInfo {
    players: usize,
    staff: usize,
    clubs: usize,
    game_date: Option<FmDate>,
    /// The checks, run again with the game as it is now.
    health: Health,
    /// Only when the game has loaded another save since: what was frozen in that one before and is frozen again,
    /// when there was any. What was frozen in the save before is not held in this one.
    #[serde(skip_serializing_if = "Option::is_none")]
    refrozen: Option<Refrozen>,
}

/// How long something the app does beside the window took: its last turn, its slowest and how many there were. The
/// diagnostics report says it, as nothing in the window shows that work.
#[derive(Default)]
struct Took {
    turns: AtomicU64,
    last_us: AtomicU64,
    worst_us: AtomicU64,
}

impl Took {
    fn note(&self, took: Duration) {
        let micros = u64::try_from(took.as_micros()).unwrap_or(u64::MAX);
        self.turns.fetch_add(1, Ordering::Relaxed);
        self.last_us.store(micros, Ordering::Relaxed);
        self.worst_us.fetch_max(micros, Ordering::Relaxed);
    }

    /// "12 turns, 0.4 ms last, 3.1 ms worst"; "none yet" before the first.
    fn line(&self) -> String {
        let turns = self.turns.load(Ordering::Relaxed);
        if turns == 0 {
            return "none yet".to_owned();
        }
        let ms = |micros: &AtomicU64| micros.load(Ordering::Relaxed) as f64 / 1000.0;
        format!("{turns} turns, {:.1} ms last, {:.1} ms worst", ms(&self.last_us), ms(&self.worst_us))
    }
}

/// How long the work the app does by itself held the connection: the hold of what is frozen, boosted or sped up, and
/// the look for a weekly record of the players that is due.
#[derive(Default)]
struct Background {
    hold: Took,
    record: Took,
}

impl Background {
    /// The lines of the diagnostics report about how long things took: reading the game, and the work beside the
    /// window.
    fn lines(&self, load_ms: u128) -> String {
        format!(
            "Timings:\n  Reading the game: {load_ms} ms\n  Hold of frozen values: {}\n  Weekly record: {}\n",
            self.hold.line(),
            self.record.line()
        )
    }
}

/// How many of the careers a save may continue the window is told of.
const EARLIER_SHOWN: usize = 3;

/// What the window shows about the career the game has loaded.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CareerInfo {
    /// What it is called: the name the user gave it, else its save file's; none where neither is known.
    name: Option<String>,
    /// Whether that name is the user's own.
    named: bool,
    /// Whether it is a save to try things in.
    test: bool,
    /// Whether the save's file is known, which tells the career from a copy of it.
    file_known: bool,
    /// Whether what was frozen and sped up in it waits for the user's word (see `turn_on_career`).
    held_back: bool,
    /// How many freezes and how many development speeds it has: those that are on, or those that wait.
    frozen: usize,
    development: usize,
    /// For a save the app has not seen: the careers of the same managers it kept something for, which this save may be
    /// (see `continue_career`), last seen first. Empty otherwise.
    earlier: Vec<EarlierCareer>,
}

/// A career a save may continue.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct EarlierCareer {
    key: String,
    name: Option<String>,
    test: bool,
    frozen: usize,
    development: usize,
    /// How many changes its history lists.
    changes: usize,
}

/// A career with what turning it on froze and sped up again, when anything.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CareerOpened {
    career: Option<CareerInfo>,
    #[serde(skip_serializing_if = "Option::is_none")]
    refrozen: Option<Refrozen>,
}

/// The career the game has loaded, as the app knows it; none for a save without a human manager.
#[tauri::command(async)]
fn career(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    folders: State<'_, DataFolders>,
) -> Result<Option<CareerInfo>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(connection.career_info(file.0.as_deref(), &folders))
}

/// Continues the career with the key `from` in the save the game has loaded (see `Connection::continue_career`).
#[tauri::command(async)]
fn continue_career(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    folders: State<'_, DataFolders>,
    from: String,
) -> Result<CareerOpened, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let refrozen = connection.continue_career(&from, file.0.as_deref(), &folders)?;
    let career = connection.career_info(file.0.as_deref(), &folders);
    Ok(CareerOpened { career, refrozen: (!refrozen.is_empty()).then_some(refrozen) })
}

/// Turns on what was frozen and sped up in the career, where it waited for the user's word.
#[tauri::command(async)]
fn turn_on_career(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    folders: State<'_, DataFolders>,
) -> Result<CareerOpened, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let refrozen = connection.turn_on(file.0.as_deref());
    let career = connection.career_info(file.0.as_deref(), &folders);
    Ok(CareerOpened { career, refrozen: (!refrozen.is_empty()).then_some(refrozen) })
}

/// Gives the career a name of the user's own, or with an empty one its save file's name again; and says whether it is
/// a save to try things in.
#[tauri::command(async)]
fn set_career(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    folders: State<'_, DataFolders>,
    name: Option<String>,
    test: Option<bool>,
) -> Result<Option<CareerInfo>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.change_career(&folders, |career| {
        if let Some(name) = &name {
            career.name = careers::clean_name(name);
        }
        if let Some(test) = test {
            career.test = test;
        }
    })?;
    Ok(connection.career_info(file.0.as_deref(), &folders))
}

/// The career's favourites and the profiles it opened last (see `Career`).
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct KeptLists {
    favourites: careers::Kept,
    recent: careers::Kept,
}

impl KeptLists {
    /// What the career the connection opened holds: empty lists for a save with no career key.
    fn of(connection: &Connection) -> Self {
        if connection.save.is_none() {
            return Self { favourites: careers::Kept::default(), recent: careers::Kept::default() };
        }
        Self { favourites: connection.career.favourites.clone(), recent: connection.career.recent.clone() }
    }
}

/// The list of a career's kept lists a profile of `kind` goes in: players, staff and clubs have one each.
fn kept_kind(kind: Entity) -> Result<careers::KeptKind, Failure> {
    match kind {
        Entity::Player => Ok(careers::KeptKind::Player),
        Entity::Staff => Ok(careers::KeptKind::Staff),
        Entity::Club => Ok(careers::KeptKind::Club),
        other => Err(Failure::new("app.internal", format!("A {other} cannot be a favourite or opened as a profile."))),
    }
}

/// The career's favourites and the profiles it opened last, for the command palette and the lists' filters.
#[tauri::command(async)]
fn kept_lists(state: State<'_, AppState>) -> Result<KeptLists, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(KeptLists::of(connection))
}

/// Makes the player, member of staff or club `uid` a favourite of the career (`on`), or takes it out.
#[tauri::command(async)]
fn set_favourite(
    state: State<'_, AppState>,
    folders: State<'_, DataFolders>,
    kind: Entity,
    uid: u32,
    on: bool,
) -> Result<KeptLists, Failure> {
    let kind = kept_kind(kind)?;
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.change_career(&folders, |career| career.favourites.mark(kind, uid, on))?;
    Ok(KeptLists::of(connection))
}

/// Notes the profile of the player, member of staff or club `uid` as the one of its kind opened last. A save with no
/// career key keeps nothing, and answers with empty lists.
#[tauri::command(async)]
fn note_opened(
    state: State<'_, AppState>,
    folders: State<'_, DataFolders>,
    kind: Entity,
    uid: u32,
) -> Result<KeptLists, Failure> {
    let kind = kept_kind(kind)?;
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    if connection.save.is_some() && folders.careers.is_some() {
        connection.change_career(&folders, |career| career.recent.opened(kind, uid))?;
    }
    Ok(KeptLists::of(connection))
}

/// The player list's rows of the players `uids`, in the order asked; one the game no longer has is left out.
#[tauri::command(async)]
fn players_by_uid(state: State<'_, AppState>, uids: Vec<u32>) -> Result<Vec<PlayerSummary>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(uids.into_iter().filter_map(|uid| connection.players.get(uid).cloned()).collect())
}

/// The staff list's rows of the members of staff `uids`, as `players_by_uid` gives players'.
#[tauri::command(async)]
fn staff_by_uid(state: State<'_, AppState>, uids: Vec<u32>) -> Result<Vec<StaffSummary>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(uids.into_iter().filter_map(|uid| connection.staff.get(uid).cloned()).collect())
}

/// The club list's rows of the clubs `uids`, as `players_by_uid` gives players'.
#[tauri::command(async)]
fn clubs_by_uid(state: State<'_, AppState>, uids: Vec<u32>) -> Result<Vec<ClubSummary>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(uids.into_iter().filter_map(|uid| connection.clubs.get(uid).cloned()).collect())
}

/// What clearing a career of what the app does in it by itself took away.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CareerCleared {
    /// How many freezes, or development speeds, went.
    cleared: usize,
    career: Option<CareerInfo>,
}

/// Unfreezes everything frozen in the career (see `Connection::unfreeze_all`).
#[tauri::command(async)]
fn unfreeze_all(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    folders: State<'_, DataFolders>,
) -> Result<CareerCleared, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let cleared = connection.unfreeze_all(file.0.as_deref());
    Ok(CareerCleared { cleared, career: connection.career_info(file.0.as_deref(), &folders) })
}

/// Gives every player of the career the game's own pace of development again (see
/// `Connection::normal_development`).
#[tauri::command(async)]
fn normal_development(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    folders: State<'_, DataFolders>,
) -> Result<CareerCleared, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let cleared = connection.normal_development(file.0.as_deref());
    Ok(CareerCleared { cleared, career: connection.career_info(file.0.as_deref(), &folders) })
}

/// One page of search results.
#[derive(Serialize)]
struct Page<T> {
    total: usize,
    rows: Vec<T>,
    /// For each row, the values of the added columns the list asked for (see `fmlibre_core::player_extra`), one per
    /// column in the order asked; left out when it asked for none.
    #[serde(skip_serializing_if = "Option::is_none")]
    extra: Option<Vec<Vec<ColumnValue>>>,
}

/// The most rows a page asked for from an `offset` has: a list asks for the rows it scrolls to, a page at a time.
const MOST_PAGE_ROWS: usize = 500;

/// The order a list's last search put its rows in, kept so that the pages it scrolls to are cut from it instead of
/// searching again.
struct KeptOrder {
    /// The query and the other arguments the search was asked with, written out: a request with others searches again.
    asked: String,
    /// The connection's writes and the searched index's changes when it searched (see `Connection::writes` and
    /// `SearchIndex::changes`): once either has moved on, the rows may be in another order, or no longer selected.
    stamp: (u64, u64),
    /// The UIDs of every row the search and its filter selected, in order.
    uids: Vec<u32>,
}

/// What a list asks of its search besides the query and the filter: where its page starts, how long it is, and the
/// arguments and the moment it is asked at, which tell whether the order kept from its last search is still right.
struct PageAsk {
    /// The first row to answer with; none for a search that answers from the top and never from a kept order.
    offset: Option<usize>,
    limit: usize,
    /// The query and the other arguments, written out (see `KeptOrder::asked`).
    asked: String,
    stamp: (u64, u64),
}

impl PageAsk {
    /// A page from `offset` of the search for `query` with the other arguments `args`, asked at `stamp`.
    fn new(offset: Option<usize>, limit: usize, query: &str, args: impl std::fmt::Debug, stamp: (u64, u64)) -> Self {
        Self { offset, limit, asked: format!("{query:?} {args:?}"), stamp }
    }
}

/// Searches `index`, keeps the hits `keep` accepts and returns at most `limit` of them from the offset on (at most
/// `MOST_PAGE_ROWS` when an offset is asked for). Asked with an offset and the arguments and stamp of the order in
/// `kept`, it answers from that order instead, leaving out a row that is gone; whatever searches keeps its order there.
fn page<T: Listed + Clone>(
    kept: &mut Option<KeptOrder>,
    ask: PageAsk,
    index: &SearchIndex<T>,
    query: &str,
    keep: impl Fn(&T) -> bool,
    sort: impl FnOnce(&mut Vec<&T>),
) -> Page<T> {
    let (offset, limit) = match ask.offset {
        Some(offset) => (offset, ask.limit.min(MOST_PAGE_ROWS)),
        None => (0, ask.limit),
    };
    if let Some(order) = kept.as_ref().filter(|order| order.asked == ask.asked && order.stamp == ask.stamp)
        && ask.offset.is_some()
    {
        let rows = order.uids.iter().skip(offset).take(limit).filter_map(|&uid| index.get(uid).cloned()).collect();
        return Page { total: order.uids.len(), rows, extra: None };
    }
    let mut hits = index.search(query);
    hits.retain(|item| keep(item));
    sort(&mut hits);
    let rows = hits.iter().skip(offset).take(limit).map(|&item| item.clone()).collect();
    *kept = Some(KeptOrder { asked: ask.asked, stamp: ask.stamp, uids: hits.iter().map(|item| item.uid()).collect() });
    Page { total: hits.len(), rows, extra: None }
}

/// What a command reports when it fails: a code the window says in its own language, the
/// values the message names, and the message in English for a code the window does not know.
#[derive(Debug, Clone, Serialize)]
struct Failure {
    code: &'static str,
    params: BTreeMap<&'static str, String>,
    message: String,
}

impl Failure {
    /// A failure of the app's own, rather than of the game or of an edit.
    fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self { code, params: BTreeMap::new(), message: message.into() }
    }

    fn with(mut self, name: &'static str, value: impl ToString) -> Self {
        self.params.insert(name, value.to_string());
        self
    }

    fn coded(err: &impl Coded) -> Self {
        Self { code: err.code(), params: err.params().into_iter().collect(), message: err.to_string() }
    }
}

macro_rules! coded_failures {
    ($($error:ty),*) => {$(
        impl From<$error> for Failure {
            fn from(err: $error) -> Self {
                Failure::coded(&err)
            }
        }
    )*};
}

coded_failures!(
    EditError,
    MoveError,
    PrizeError,
    RecipeError,
    RuleError,
    ScoutError,
    SessionError,
    SubstitutionError,
    fmlibre_mem::Error
);

impl<T> From<std::sync::PoisonError<T>> for Failure {
    fn from(err: std::sync::PoisonError<T>) -> Self {
        Failure::new("app.internal", err.to_string())
    }
}

impl From<tauri::Error> for Failure {
    fn from(err: tauri::Error) -> Self {
        Failure::new("app.internal", err.to_string())
    }
}

fn not_connected() -> Failure {
    Failure::new("app.notConnected", "Not connected to the game")
}

/// No player, member of staff or club with `uid` in the lists read from the game.
fn not_found(entity: Entity, uid: u32) -> Failure {
    Failure::new("app.notFound", format!("No {entity} with id {uid}")).with("entity", entity).with("uid", uid)
}

/// A profile could not be read whole, as the game changed it meanwhile.
fn data_changed() -> Failure {
    Failure::new("app.dataChanged", "This data has changed in the game; reload and try again.")
}

/// Lists running Football Manager processes and whether they can be opened for reading.
#[tauri::command]
async fn detect_game(app: tauri::AppHandle) -> Result<Detection, Failure> {
    let running = find_processes(GAME_EXE)?;
    let games = running.into_iter().map(|entry| inspect(entry.pid)).collect();
    Ok(Detection { elevated: is_current_process_elevated(), games, bridge: bridge::status(&app) })
}

fn inspect(pid: u32) -> DetectedGame {
    let result = Process::open_read(pid).and_then(|process| {
        let info = GameInfo::inspect(&process)?;
        let plugin_loaded = list_modules(&process)?.iter().any(|m| m.name.eq_ignore_ascii_case(GAME_PLUGIN));
        Ok((info, plugin_loaded))
    });
    match result {
        Ok((info, plugin_loaded)) => DetectedGame { pid, info: Some(info), plugin_loaded, error: None },
        Err(err) => DetectedGame { pid, info: None, plugin_loaded: false, error: Some(err.into()) },
    }
}

/// Attaches to the running game, locates its data and reads every player, member of
/// staff and club. Only reads memory; the game is opened for writing too when the system
/// allows it, so that edits can be applied later, and so that what was frozen in this
/// save before can be held again (see `Connection::restore_frozen`). The change log lists
/// the history of the career the game has loaded (see `History`).
#[tauri::command]
async fn connect(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    folders: State<'_, DataFolders>,
    graphics: State<'_, Graphics>,
) -> Result<ConnectionInfo, Failure> {
    let started = Instant::now();
    let path = file.0.clone();
    let folders = DataFolders::clone(&folders);
    let (connection, refrozen, pictures) = tauri::async_runtime::spawn_blocking(move || -> Result<_, Failure> {
        let pid = find_game(None)?;
        let process = Process::open_read_write(pid).or_else(|_| Process::open_read(pid))?;
        let session = Session::connect(process, ArraySource::ProfileFirst)?;
        // The game's own logos, faces and flags, for where the graphics packs have none: only their catalog is read
        // now, which takes a few hundredths of a second.
        let pictures =
            GamePictures::folder_of(&session.game.exe_path).and_then(|folder| GamePictures::open(&folder).ok());
        let mut connection = Connection::load(Arc::new(session), &folders, None)?;
        let refrozen = connection.open_career(path.as_deref(), &folders);
        connection.take_record();
        Ok((connection, refrozen, pictures))
    })
    .await??;
    graphics.set_game(pictures);

    let mut connection = connection;
    connection.load_ms = started.elapsed().as_millis();
    let mut info = connection.info();
    info.refrozen = (!refrozen.is_empty()).then_some(refrozen);
    *state.lock()? = Some(connection);
    Ok(info)
}

/// The connection made before, if the app is still attached, without reading the game
/// again: lets the window pick it up after a reload (e.g. to change the language) with
/// the lists and the change log as they were. Off the window's thread, like the questions
/// it waits behind (see `save_changed`), so it cannot hold the window up while it waits for the connection.
#[tauri::command]
async fn current_connection(app: tauri::AppHandle) -> Result<Option<ConnectionInfo>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Option<ConnectionInfo>, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        Ok(guard.as_ref().map(Connection::info))
    })
    .await?
}

/// Lets the editor write to a build of the game it has no profile for, as far as its checks allow, for as long as
/// the app stays connected.
#[tauri::command(async)]
fn allow_editing(state: State<'_, AppState>) -> Result<ConnectionInfo, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    connection.session.allow_unknown_build();
    Ok(connection.info())
}

/// Whether the game has loaded a save, or gone back to its main menu, since the lists were read (see
/// `Session::save_changed`): until they are read again (`reload`), nothing is written and nothing frozen is held, but
/// for the names of stadiums renamed in a save of the same career. False while not connected, or reading again. Off
/// the window's thread, as it is asked every few seconds: a record being taken in the background must not hold the
/// window up while this question waits for the connection.
#[tauri::command]
async fn save_changed(app: tauri::AppHandle) -> Result<bool, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<bool, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        Ok(guard.as_ref().is_some_and(|connection| connection.session.save_changed()))
    })
    .await?
}

/// Reads everything again, e.g. after the game has moved on. A list not found when the app connected, as while the
/// game was still loading a save, is looked for again. Drops the connection when that fails. What is frozen stays
/// frozen, and the change log stays, unless the game has loaded another career: then what was frozen in that one
/// before is frozen instead, and the change log lists its history. After a save of the same career was loaded, the
/// log's own changes stay as earlier ones (see `Connection::forget_places`).
#[tauri::command]
async fn reload(
    app: tauri::AppHandle,
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    folders: State<'_, DataFolders>,
) -> Result<ReloadInfo, Failure> {
    let started = Instant::now();
    let old = state.lock()?.take().ok_or_else(not_connected)?;
    let path = file.0.clone();
    let folders = DataFolders::clone(&folders);
    let (mut connection, refrozen) = tauri::async_runtime::spawn_blocking(move || -> Result<_, Failure> {
        // A read that goes on beside the connection is over first: it keeps nothing, as its connection is gone, and
        // the session is this reload's alone.
        let state = app.state::<AppState>();
        let _reading = state.reading.lock().unwrap_or_else(std::sync::PoisonError::into_inner);
        // Asked before the lists are read again, which takes what the game has loaded now for what the editor read.
        let loaded = old.session.save_changed();
        let places = old.places();
        let Connection { mut session, save, frozen, log, history, records, career, held_back, .. } = old;
        if let Some(own) = Arc::get_mut(&mut session) {
            own.find_missing_arrays();
        }
        let kept = Kept { save: save.clone(), log, history, records, loaded, places };
        let mut connection = Connection::load(session, &folders, Some(kept))?;
        if connection.save == save {
            connection.frozen = frozen;
            connection.career = career;
            connection.held_back = held_back;
            if loaded {
                // The save loaded may be of an earlier day: each paced player's line starts again from what he has now.
                connection.frozen.restart_development();
            }
            // A save loaded again has its stadiums' own names back: the ones the editor gave are given again now. So
            // are the counts of the squad rules it holds, which the game makes anew whenever it loads a save. The save
            // may be of another day than the boosts', or made before them.
            connection.give_stadium_names();
            connection.give_held_rules();
            let mut settled = Refrozen::default();
            connection.settle_boosts(path.as_deref(), &mut settled, false);
            connection.take_record();
            return Ok((connection, (!settled.is_empty()).then_some(settled)));
        }
        let refrozen = connection.open_career(path.as_deref(), &folders);
        connection.take_record();
        Ok((connection, (!refrozen.is_empty()).then_some(refrozen)))
    })
    .await??;
    connection.load_ms = started.elapsed().as_millis();
    let info = ReloadInfo {
        players: connection.players.len(),
        staff: connection.staff.len(),
        clubs: connection.clubs.len(),
        game_date: connection.session.game_date(),
        health: Health::clone(&connection.session.health()),
        refrozen,
    };
    *state.lock()? = Some(connection);
    Ok(info)
}

/// The report Copy diagnostics puts on the clipboard for a bug report, built now from the connection as it is, with
/// the lists Reload data may have found since the app connected (see `fmlibre_core::diagnostics_report`). Off the
/// window's thread, as the retirement manager may be looked for then.
#[tauri::command]
async fn diagnostics(app: tauri::AppHandle) -> Result<String, Failure> {
    let version = app.package_info().version.to_string();
    tauri::async_runtime::spawn_blocking(move || -> Result<String, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let timings = app.state::<Background>().lines(connection.load_ms);
        Ok(diagnostics_report(&connection.session, &version) + &timings)
    })
    .await?
}

/// The keys a list's search sorts by: `orders`, or the one `order` of a caller that sends only that; none for the
/// search's own order.
fn sort_keys<O>(order: Option<O>, orders: Option<Vec<O>>) -> Vec<O> {
    orders.filter(|orders| !orders.is_empty()).unwrap_or_else(|| order.into_iter().collect())
}

/// Players matching `query`, highest current ability first unless the keys `orders` (or the one `order`) sort them
/// otherwise; at most `limit` rows from `offset` on (see `page`), with the values of the added `columns` the list shows
/// (see `Page::extra`). `kind_of` keeps to the players of the same kind as the player with that UID, men or women:
/// those a comparison offers beside him. Off the window's thread, as a search is asked while typing: a record being
/// taken in the background must not hold the window up while it waits.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn search_players(
    app: tauri::AppHandle,
    query: String,
    limit: usize,
    offset: Option<usize>,
    filter: Option<PlayerListFilter>,
    order: Option<PlayerOrder>,
    orders: Option<Vec<PlayerOrder>>,
    columns: Option<Vec<String>>,
    kind_of: Option<u32>,
) -> Result<Page<fmlibre_core::PlayerSummary>, Failure> {
    let orders = sort_keys(order, orders);
    tauri::async_runtime::spawn_blocking(move || -> Result<Page<fmlibre_core::PlayerSummary>, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let mut filter = filter.unwrap_or_default();
        if let Some(woman) = kind_of.and_then(|uid| connection.players.get(uid)).and_then(|player| player.woman) {
            filter.player.women = Some(woman);
        }
        connection.prepare_player_filter(&mut filter);
        let ask =
            PageAsk::new(offset, limit, &query, (&filter, &orders), (connection.writes, connection.players.changes()));
        let mut kept = connection.orders.remove("search_players");
        let mut found = page(
            &mut kept,
            ask,
            &connection.players,
            &query,
            |p| filter.matches(p),
            |hits| sort_players_by(hits, &orders),
        );
        connection.keep_order("search_players", kept);
        found.extra = columns.filter(|ids| !ids.is_empty()).map(|ids| player_extra(&found.rows, &ids));
        Ok(found)
    })
    .await?
}

/// Staff matching `query`, the human manager first, then by current ability, unless `orders` (or `order`) sort them
/// otherwise; at most `limit` rows from `offset` on (see `page`), with the values of the added `columns` the list
/// shows (see `Page::extra`). Off the window's thread, as in `search_players`.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn search_staff(
    app: tauri::AppHandle,
    query: String,
    limit: usize,
    offset: Option<usize>,
    filter: Option<StaffFilter>,
    order: Option<StaffOrder>,
    orders: Option<Vec<StaffOrder>>,
    columns: Option<Vec<String>>,
) -> Result<Page<fmlibre_core::StaffSummary>, Failure> {
    let orders = sort_keys(order, orders);
    tauri::async_runtime::spawn_blocking(move || -> Result<Page<fmlibre_core::StaffSummary>, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let filter = filter.unwrap_or_default();
        let ask =
            PageAsk::new(offset, limit, &query, (&filter, &orders), (connection.writes, connection.staff.changes()));
        let mut kept = connection.orders.remove("search_staff");
        let mut found =
            page(&mut kept, ask, &connection.staff, &query, |s| filter.matches(s), |hits| sort_staff_by(hits, &orders));
        connection.keep_order("search_staff", kept);
        found.extra = columns.filter(|ids| !ids.is_empty()).map(|ids| staff_extra(&found.rows, &ids));
        Ok(found)
    })
    .await?
}

/// Clubs matching `query`, highest reputation first; at most `limit` rows from `offset` on (see `page`). `kind_of`
/// keeps to the clubs of the same kind as the club with that UID, men's or women's: those its players and staff can
/// move to. `kind_of_player` does the same for the player with that UID, for one with no club: the clubs a free agent
/// can sign for; `kind_of_staff` for the member of staff with that id, for one with no club. Off the window's thread,
/// as in `search_players`.
#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn search_clubs(
    app: tauri::AppHandle,
    query: String,
    limit: usize,
    offset: Option<usize>,
    filter: Option<ClubFilter>,
    kind_of: Option<u32>,
    kind_of_player: Option<u32>,
    kind_of_staff: Option<u32>,
) -> Result<Page<fmlibre_core::ClubSummary>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Page<fmlibre_core::ClubSummary>, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let mut filter = filter.unwrap_or_default();
        if let Some(club) = kind_of.and_then(|uid| connection.clubs.get(uid)) {
            filter.women = Some(club.women);
        }
        if let Some(woman) = kind_of_player.and_then(|uid| connection.players.get(uid)).and_then(|player| player.woman)
        {
            filter.women = Some(woman);
        }
        if let Some(woman) = kind_of_staff.and_then(|uid| connection.staff.get(uid)).and_then(|member| member.woman) {
            filter.women = Some(woman);
        }
        let ask = PageAsk::new(offset, limit, &query, &filter, (connection.writes, connection.clubs.changes()));
        let mut kept = connection.orders.remove("search_clubs");
        let found = page(&mut kept, ask, &connection.clubs, &query, |c| filter.matches(c), |_| {});
        connection.keep_order("search_clubs", kept);
        Ok(found)
    })
    .await?
}

/// The colours of every club that has them, as the window draws a club in them (a shirt where a player has no
/// picture, the lines of a club's profile): for each such club its UID, the colour the game writes its name in and
/// the one it writes it on, each 0xRRGGBB, one after another. Only reads what the club list holds.
#[tauri::command(async)]
fn club_colours(state: State<'_, AppState>) -> Result<Vec<u32>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(connection
        .clubs
        .iter()
        .filter_map(|club| club.colours.map(|colours| [club.uid, colours.foreground, colours.background]))
        .flatten()
        .collect())
}

/// The leagues the clubs `filter` selects play in this season, for the club list's league filter: grouped by their
/// nation, a nation's best known first. The filter's own league is left out of it, so that every league its other
/// filters allow is offered. Only reads what the club list holds.
#[tauri::command(async)]
fn club_leagues(state: State<'_, AppState>, filter: Option<ClubFilter>) -> Result<Vec<fmlibre_core::League>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let filter = ClubFilter { league_uid: None, ..filter.unwrap_or_default() };
    Ok(fmlibre_core::leagues(connection.clubs.search("").into_iter().filter(|club| filter.matches(club))))
}

/// What the league the club `club` plays in pays this season, by position and per match, in each stage that pays
/// something; or why this version of the game shows none. The first time, and with `again`, read from the game: off
/// the window's thread, as it reads all of the game's memory once, which takes a few seconds, and longer the first
/// time on macOS. After that, as read then, with the changes the editor made since. Only reads.
#[tauri::command]
async fn league_prizes(app: tauri::AppHandle, club: u32, again: bool) -> Result<LeaguePrizes, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<LeaguePrizes, Failure> {
        let state = app.state::<AppState>();
        // Read beside the connection, which then finds them read; what cannot be read is said below, with it.
        let read_now = state.read_beside(
            |connection| {
                let in_league = connection.clubs.get(club).is_some_and(|club| club.league_uid.is_some());
                (in_league && (again || connection.prizes.is_none())).then_some(())
            },
            |session, ()| session.checked_prize_money().ok(),
            |connection, found| {
                connection.substitutes = None;
                connection.prizes = Some(found);
            },
        );
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let league_uid = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?.league_uid;
        let Some(league_uid) = league_uid else {
            return Ok(LeaguePrizes { unavailable: None, league: None });
        };
        if (again && !read_now) || connection.prizes.is_none() {
            connection.substitutes = None;
            connection.prizes = match connection.session.checked_prize_money() {
                Ok(found) => Some(found),
                Err(PrizeReadError::Unavailable(reason)) => {
                    return Ok(LeaguePrizes { unavailable: Some(reason), league: None });
                }
                Err(PrizeReadError::Memory(err)) => return Err(err.into()),
            };
        }
        Ok(LeaguePrizes { unavailable: None, league: connection.league_prizes(league_uid) })
    })
    .await?
}

#[derive(Clone, Serialize)]
struct SubstitutionNote {
    from: Option<SubstitutionRule>,
    to: Option<SubstitutionRule>,
}

impl SubstitutionNote {
    fn of(change: &Change) -> Option<Self> {
        let rule = |value| u8::try_from(value).ok().and_then(substitution_rule).copied();
        (change.field == "substitutes").then(|| Self { from: rule(change.old), to: rule(change.new) })
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SubstitutionOption {
    number: u8,
    #[serde(flatten)]
    rule: SubstitutionRule,
}

#[derive(Serialize)]
struct SubstitutesRead {
    unavailable: Option<&'static str>,
    competitions: BTreeMap<u32, CompetitionSubstitutionView>,
    options: Vec<SubstitutionOption>,
}

#[derive(Serialize)]
struct CompetitionSubstitutionView {
    rule: Option<SubstitutionOption>,
    unavailable: Option<&'static str>,
}

impl SubstitutionOption {
    fn of(number: u8) -> Option<Self> {
        substitution_rule(number).map(|&rule| Self { number, rule })
    }
}

#[tauri::command]
async fn competition_substitutes(app: tauri::AppHandle, again: bool) -> Result<SubstitutesRead, Failure> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        // Read beside the connection, which then finds them read; what cannot be read is said below, with it. The
        // prize money read before is what the rules are found by, unless all is read again.
        let read_now = state.read_beside(
            |connection| {
                let places = connection.session.places_substitution_rules();
                let missing = again || connection.prizes.is_none() || connection.substitutes.is_none();
                (places && missing).then(|| connection.prizes.clone().filter(|_| !again))
            },
            |session, prizes| {
                let prizes = prizes.or_else(|| session.checked_prize_money().ok())?;
                let substitutes = session.competition_substitutes(&prizes).ok()?;
                Some((prizes, substitutes))
            },
            |connection, (prizes, substitutes)| {
                connection.prizes = Some(prizes);
                connection.substitutes = Some(substitutes);
            },
        );
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let unavailable = |reason| {
            Ok(SubstitutesRead { unavailable: Some(reason), competitions: BTreeMap::new(), options: Vec::new() })
        };
        if !connection.session.places_substitution_rules() {
            return unavailable("layout");
        }
        if again && !read_now {
            connection.substitutes = None;
            connection.prizes = None;
        }
        if connection.prizes.is_none() {
            connection.prizes = Some(match connection.session.checked_prize_money() {
                Ok(found) => found,
                Err(PrizeReadError::Unavailable(PrizeUnavailable::Build)) => return unavailable("build"),
                Err(PrizeReadError::Unavailable(PrizeUnavailable::Unreadable)) => return unavailable("unreadable"),
                Err(PrizeReadError::Memory(err)) => return Err(err.into()),
            });
        }
        let found = connection.prizes.as_deref().unwrap_or_default();
        if connection.substitutes.is_none() {
            connection.substitutes = Some(connection.session.competition_substitutes(found)?);
        }
        let mut competitions: BTreeMap<_, _> = connection
            .substitutes
            .iter()
            .flatten()
            .map(|(&uid, entry)| {
                let rule = entry.rule.and_then(SubstitutionOption::of);
                let unavailable = if rule.is_some() {
                    None
                } else if entry.rule.is_none() {
                    Some("mixed")
                } else {
                    Some("unreadable")
                };
                (uid, CompetitionSubstitutionView { rule, unavailable })
            })
            .collect();
        for uid in found
            .iter()
            .filter_map(|prize| prize.competition.as_ref().map(|c| c.uid))
            .chain(connection.rules.iter().flatten().map(|rules| rules.competition.uid))
        {
            competitions
                .entry(uid)
                .or_insert(CompetitionSubstitutionView { rule: None, unavailable: Some("noSettings") });
        }
        let mut options: Vec<_> = (0..SUBSTITUTION_RULES.len() as u8)
            .filter(|&number| offered(number))
            .filter_map(SubstitutionOption::of)
            .collect();
        options.sort_by_key(|option| (option.rule.named, option.rule.used, option.rule.windows));
        Ok(SubstitutesRead { unavailable: None, competitions, options })
    })
    .await?
}

#[tauri::command(async)]
fn set_competition_substitutes(
    state: State<'_, AppState>,
    uid: u32,
    rule: u8,
) -> Result<Option<LoggedChange>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.refuse_after_load()?;
    if !connection.session.profile.as_ref().is_some_and(|profile| profile.prize_money) {
        return Err(SubstitutionError::NotInLayout.into());
    }
    let found = connection.prizes.as_deref().unwrap_or_default();
    let plan = connection.session.plan_substitution_change(found, uid, rule)?;
    if plan.is_empty() {
        return Ok(None);
    }
    let name = found
        .iter()
        .filter_map(|prize| prize.competition.as_ref())
        .find(|competition| competition.uid == uid)
        .map_or_else(|| uid.to_string(), |c| c.name.clone());
    connection.session.apply_substitution_change(&plan)?;
    connection.substitutes = None;
    let change = Change {
        entity: Entity::Competition,
        uid,
        field: "substitutes".to_owned(),
        old: plan.from.map_or(-1, i64::from),
        new: i64::from(rule),
    };
    let substitutes = SubstitutionNote::of(&change);
    let entry = connection.entry(change, name, None);
    Ok(Some(connection.push_log(LoggedChange { substitutes, undo: Some(Undo::Substitutes(plan)), ..entry })))
}

/// The sponsorship deals the club `club` holds, as its Sponsorship screen lists them and the ones that have ended too; or
/// why this version of the game shows none. Read from the game each time, a few pointers and no scan. Only reads.
#[tauri::command(async)]
fn club_sponsorships(state: State<'_, AppState>, club: u32) -> Result<ClubSponsorships, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let summary = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
    match connection.session.checked_sponsorships(summary) {
        Ok(deals) => Ok(ClubSponsorships { unavailable: None, deals }),
        Err(SponsorshipReadError::Unavailable(reason)) => {
            Ok(ClubSponsorships { unavailable: Some(reason), deals: Vec::new() })
        }
        Err(SponsorshipReadError::Memory(err)) => Err(err.into()),
    }
}

/// The sell-on clauses that concern the club `club`, as the game's Finances > Clauses page lists them: the shares of
/// players' next sales the club is owed, each with the player, who plays elsewhere, and those its own players carry,
/// each with the club owed; by the players' names. Empty where the editor cannot read them on this version of the game.
/// Read from the game each time: the chunks of the one pool that keeps them, and no scan. Only reads.
#[tauri::command(async)]
fn club_sale_shares(state: State<'_, AppState>, club: u32) -> Result<ClubSaleShares, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let summary = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
    let found = match connection.session.club_sale_shares(summary, &connection.players) {
        Ok(found) => found,
        Err(NextSaleError::Memory(err)) => return Err(err.into()),
        Err(NextSaleError::Unknown | NextSaleError::Unread) => return Ok(ClubSaleShares::default()),
    };
    // A share of a player the lists no longer hold, one who has retired, is left out: there is no one to name.
    let rows = |shares: Vec<SaleShare>| {
        let mut rows: Vec<ClubSaleShare> = shares
            .into_iter()
            .filter_map(|share| {
                connection.players.get(share.player_uid).map(|player| ClubSaleShare { player: player.clone(), share })
            })
            .collect();
        rows.sort_by(|a, b| a.player.name.cmp(&b.player.name));
        rows
    };
    Ok(ClubSaleShares { owed: rows(found.owed), carried: rows(found.carried) })
}

/// The sell-on clauses that concern a club (see `club_sale_shares`).
#[derive(Serialize, Default)]
#[serde(rename_all = "camelCase")]
struct ClubSaleShares {
    /// The shares the club is owed, of players it sold.
    owed: Vec<ClubSaleShare>,
    /// The shares its players carry, owed to other clubs.
    carried: Vec<ClubSaleShare>,
}

/// A share of a player's next sale, with the player, for his name, his club and his profile.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ClubSaleShare {
    player: PlayerSummary,
    share: SaleShare,
}

/// A club's sponsorship deals, or why the app shows none on this version of the game.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ClubSponsorships {
    /// "build": nobody has checked the deals on this build yet; "unreadable": it was checked, but what the editor found
    /// does not read as the game's.
    unavailable: Option<SponsorshipUnavailable>,
    deals: Vec<Sponsorship>,
}

/// What a club's league pays, or why the app shows none on this version of the game.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LeaguePrizes {
    /// "build": nobody has checked the prize money on this build yet; "unreadable": it was checked, but what the
    /// editor found does not read as the game's.
    unavailable: Option<PrizeUnavailable>,
    /// None where the club plays in no league, or its league pays nothing.
    league: Option<CompetitionPrizes>,
}

/// An amount of prize money to set, in pounds: for a final position (1 for the first place), or per win, draw or loss.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
enum PrizeInput {
    Place { place: usize, pounds: u32 },
    Win { pounds: u32 },
    Draw { pounds: u32 },
    Loss { pounds: u32 },
}

impl PrizeInput {
    fn amount(self) -> (PrizeAmount, u32) {
        match self {
            PrizeInput::Place { place, pounds } => (PrizeAmount::Place(place), pounds),
            PrizeInput::Win { pounds } => (PrizeAmount::Win, pounds),
            PrizeInput::Draw { pounds } => (PrizeAmount::Draw, pounds),
            PrizeInput::Loss { pounds } => (PrizeAmount::Loss, pounds),
        }
    }
}

/// Sets `amounts` in the stage `stage` (as `league_prizes` lists them) of the league the club `club` plays in, for
/// every club in it, and logs each amount changed, in one batch when there are more; Undo in Changes puts it back. The
/// game pays from these amounts and keeps them in its saves, until it sets the next season's stages up from its own.
#[tauri::command(async)]
fn set_league_prizes(
    state: State<'_, AppState>,
    club: u32,
    stage: usize,
    amounts: Vec<PrizeInput>,
) -> Result<LeaguePrizesSet, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let amounts: Vec<(PrizeAmount, u32)> = amounts.into_iter().map(PrizeInput::amount).collect();
    let changes = connection.set_league_prizes(club, stage, &amounts)?;
    let league = connection.clubs.get(club).and_then(|c| c.league_uid).and_then(|uid| connection.league_prizes(uid));
    Ok(LeaguePrizesSet { changes, league })
}

/// The changes `set_league_prizes` logged, and what the league pays now.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct LeaguePrizesSet {
    changes: Vec<LoggedChange>,
    league: Option<CompetitionPrizes>,
}

/// Every competition the game is playing, with its squad rules, this season's and next season's (none for about a
/// quarter of them): how many foreign players a squad may register, how many goalkeepers, how many players in all;
/// or why this version of the game shows none. The first time, and with `again`, read from the game: off the
/// window's thread, as it reads all of the game's memory once, which takes a few seconds. After that, as read then,
/// with the changes the editor made since. Only reads.
#[tauri::command]
async fn competition_rules(app: tauri::AppHandle, again: bool) -> Result<CompetitionRulesRead, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<CompetitionRulesRead, Failure> {
        let state = app.state::<AppState>();
        // Read beside the connection, which then finds them read; what cannot be read is said below, with it.
        let read_now = state.read_beside(
            |connection| (again || connection.rules.is_none()).then_some(()),
            |session, ()| session.checked_squad_rules().ok(),
            |connection, found| connection.rules = Some(found),
        );
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        if (again && !read_now) || connection.rules.is_none() {
            connection.rules = match connection.session.checked_squad_rules() {
                Ok(found) => Some(found),
                Err(RuleReadError::Unavailable(reason)) => {
                    let (competitions, held) = (Vec::new(), Vec::new());
                    return Ok(CompetitionRulesRead { unavailable: Some(reason), competitions, held });
                }
                Err(RuleReadError::Memory(err)) => return Err(err.into()),
            };
        }
        Ok(CompetitionRulesRead {
            unavailable: None,
            competitions: connection.listed_competitions(),
            held: connection.frozen.rules.clone(),
        })
    })
    .await?
}

/// The competitions' squad rules, or why the app shows none on this version of the game.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CompetitionRulesRead {
    /// "build": nobody has checked the squad rules on this build yet; "unreadable": it was checked, but what the
    /// editor found does not read as the game's.
    unavailable: Option<RuleUnavailable>,
    competitions: Vec<CompetitionRules>,
    /// The rules the editor holds in this save: of competitions whose rules the game keeps in no record, each with
    /// the count the editor gave it and the game's own.
    held: Vec<HeldRule>,
}

/// A squad rule to set: the rule at the place `rule` (from 0) of `season`'s list as `competition_rules` listed it,
/// of the kind `kind` and at `from` players there, to `value` players.
#[derive(Debug, Clone, Copy, Deserialize)]
#[serde(rename_all = "camelCase")]
struct RuleInput {
    season: Season,
    rule: usize,
    kind: u16,
    from: i32,
    value: i32,
}

/// Sets squad rules of the competition `competition`, as `competition_rules` listed them, and logs each rule changed,
/// in one batch when there are more; Undo in Changes puts it back. This season's rule goes to this season's list and
/// to the nation's rules the game makes that list from when it loads a save; next season's to next season's list and
/// to the rules it makes that one from. The game counts squads against the lists at once; its screens show a change
/// of this season's once a day has passed.
///
/// A competition whose rules the game keeps in no record (UEFA's Champions League) has its rule written to the list
/// alone, and to the days its squads are registered by where they repeat the squad's size. The game makes that list
/// again itself whenever it loads a save, so the editor holds such a rule: it remembers the count for this save and
/// writes it again each time it connects or reads the data again.
#[tauri::command(async)]
fn set_competition_rules(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    competition: u32,
    changes: Vec<RuleInput>,
) -> Result<CompetitionRulesSet, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let changes = connection.set_competition_rules(file.0.as_deref(), competition, &changes)?;
    Ok(CompetitionRulesSet {
        changes,
        competitions: connection.listed_competitions(),
        held: connection.frozen.rules.clone(),
    })
}

/// The changes `set_competition_rules` logged, the competitions' rules now (a rule changed is also that of the other
/// competitions played under the same lists) and the rules the editor holds.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CompetitionRulesSet {
    changes: Vec<LoggedChange>,
    competitions: Vec<CompetitionRules>,
    held: Vec<HeldRule>,
}

/// Writes the players `query` and `filter` select, in `orders` (or `order`), to a new file in the exports folder as
/// `format`: what their profiles hold, with the in-game date in the file and in its name ("players-2027-01-02.csv"; a
/// second export that day "players-2027-01-02-2.csv"). Only reads memory.
#[tauri::command]
async fn export_players(
    app: tauri::AppHandle,
    query: String,
    filter: Option<PlayerListFilter>,
    order: Option<PlayerOrder>,
    orders: Option<Vec<PlayerOrder>>,
    format: ExportFormat,
) -> Result<ExportReport, Failure> {
    let orders = sort_keys(order, orders);
    export_list(app, "players", format, move |connection, header, out| {
        let mut filter = filter.unwrap_or_default();
        connection.prepare_player_filter(&mut filter);
        let mut hits = connection.players.search(&query);
        hits.retain(|player| filter.matches(player));
        sort_players_by(&mut hits, &orders);
        connection.session.export_players(&hits, format, header, out)
    })
    .await
}

/// Writes the staff `query` and `filter` select, in `orders` (or `order`) or as the list shows them (the human manager
/// first, then by current ability), to a new file in the exports folder as `format`: what their profiles hold, with the
/// in-game date in the file and in its name ("staff-2027-01-02.csv"). Only reads memory.
#[tauri::command]
async fn export_staff(
    app: tauri::AppHandle,
    query: String,
    filter: Option<StaffFilter>,
    order: Option<StaffOrder>,
    orders: Option<Vec<StaffOrder>>,
    format: ExportFormat,
) -> Result<ExportReport, Failure> {
    let orders = sort_keys(order, orders);
    export_list(app, "staff", format, move |connection, header, out| {
        let filter = filter.unwrap_or_default();
        let mut hits = connection.staff.search(&query);
        hits.retain(|member| filter.matches(member));
        sort_staff_by(&mut hits, &orders);
        connection.session.export_staff(&hits, format, header, out)
    })
    .await
}

/// Writes the clubs `query` and `filter` select, highest reputation first as the list shows them, to a new file in the
/// exports folder as `format`: what their profiles hold, with the in-game date in the file and in its name
/// ("clubs-2027-01-02.csv"). Only reads memory.
#[tauri::command]
async fn export_clubs(
    app: tauri::AppHandle,
    query: String,
    filter: Option<ClubFilter>,
    format: ExportFormat,
) -> Result<ExportReport, Failure> {
    export_list(app, "clubs", format, move |connection, header, out| {
        let filter = filter.unwrap_or_default();
        let mut hits = connection.clubs.search(&query);
        hits.retain(|club| filter.matches(club));
        connection.session.export_clubs(&hits, format, header, out)
    })
    .await
}

/// Writes the changes `rows` to a new file in the exports folder as CSV, with commas or with semicolons (`format`), a row
/// each: what the Changes view lists for them, with the in-game date in the file's name ("changes-2027-01-02.csv"; a
/// second export that day "changes-2027-01-02-2.csv"). The window sends the rows its search and filters show, since it
/// alone has the texts that go with them: the values as shown, the field's name, the time in its zone. Nothing in the
/// game changes.
#[tauri::command]
async fn export_changes(
    app: tauri::AppHandle,
    rows: Vec<ChangeRow>,
    format: ExportFormat,
) -> Result<ExportReport, Failure> {
    if format == ExportFormat::Json {
        return Err(Failure::new("export.format", "The changes are exported as CSV."));
    }
    export_list(app, "changes", format, move |_, _, out| fmlibre_core::export_changes(rows, format, out)).await
}

/// Writes an export of `what` ("players", "staff", "clubs", "changes") with `write` to a new file in the exports
/// folder, named after it and the in-game date. Only reads memory.
async fn export_list(
    app: tauri::AppHandle,
    what: &'static str,
    format: ExportFormat,
    write: impl FnOnce(&mut Connection, &ExportHeader, &mut std::io::BufWriter<std::fs::File>) -> std::io::Result<Exported>
    + Send
    + 'static,
) -> Result<ExportReport, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<ExportReport, Failure> {
        let folder = app.state::<ExportsFolder>().0.clone();
        let folder = folder.ok_or_else(|| Failure::new("export.noFolder", "There is no folder to export to."))?;
        let failed = |err: std::io::Error| export_failure(&folder, err);
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let header = ExportHeader {
            writer: format!("FMLibreEditor {}", app.package_info().version),
            game: connection.session.game.name(),
            game_date: connection.session.game_date(),
            stored_attributes: false,
        };
        std::fs::create_dir_all(&folder).map_err(failed)?;
        let (path, file) = new_export_file(&folder, what, header.game_date, format.extension()).map_err(failed)?;
        let mut out = std::io::BufWriter::new(file);
        let exported = write(connection, &header, &mut out).map_err(failed)?;
        std::io::Write::flush(&mut out).map_err(failed)?;
        let file = path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default();
        Ok(ExportReport { path, file, folder, count: exported.count, skipped: exported.skipped })
    })
    .await?
}

/// What a failed write to the exports `folder` says. macOS may ask the user before an app first writes to the Documents
/// folder (see Info.plist): a no is said as such, with where to change it.
fn export_failure(folder: &Path, err: std::io::Error) -> Failure {
    if cfg!(target_os = "macos") && err.kind() == std::io::ErrorKind::PermissionDenied {
        Failure::new("export.notAllowed", format!("FMLibreEditor may not write to {}: {err}", folder.display()))
            .with("folder", folder.display())
    } else {
        Failure::new("export.failed", err.to_string()).with("reason", err)
    }
}

/// A new file for an export of `what` ("players", "staff", "clubs", "changes") in `folder`, named after the in-game date:
/// the first of "players-2027-01-02.json", "players-2027-01-02-2.json", ... that is not there yet.
fn new_export_file(
    folder: &Path,
    what: &str,
    date: Option<FmDate>,
    extension: &str,
) -> std::io::Result<(PathBuf, std::fs::File)> {
    let stem = date
        .map_or_else(|| what.to_owned(), |date| format!("{what}-{:04}-{:02}-{:02}", date.year, date.month, date.day));
    for n in 1.. {
        let name = if n == 1 { format!("{stem}.{extension}") } else { format!("{stem}-{n}.{extension}") };
        let path = folder.join(name);
        match std::fs::File::create_new(&path) {
            Ok(file) => return Ok((path, file)),
            Err(err) if err.kind() == std::io::ErrorKind::AlreadyExists && n < 1000 => continue,
            Err(err) => return Err(err),
        }
    }
    unreachable!("the loop returns")
}

/// `path`, when it is a file an export wrote: the only files the app opens or shows.
fn exported_file(folder: &ExportsFolder, path: &Path) -> Result<PathBuf, Failure> {
    let inside = folder.0.as_deref().is_some_and(|folder| path.parent() == Some(folder));
    if inside && path.is_file() {
        Ok(path.to_owned())
    } else {
        Err(Failure::new("export.notExported", "That is not a file FMLibreEditor exported."))
    }
}

/// Opens the file `path`, which an export wrote, in the app the system opens such files with (a spreadsheet, say).
#[tauri::command(async)]
fn open_export(folder: State<'_, ExportsFolder>, path: PathBuf) -> Result<(), Failure> {
    let path = exported_file(&folder, &path)?;
    tauri_plugin_opener::open_path(path, None::<&str>)
        .map_err(|err| Failure::new("export.openFailed", err.to_string()).with("reason", err))
}

/// Shows the file `path`, which an export wrote, in its folder: in Explorer, or in Finder on macOS.
#[tauri::command(async)]
fn show_export(folder: State<'_, ExportsFolder>, path: PathBuf) -> Result<(), Failure> {
    let path = exported_file(&folder, &path)?;
    tauri_plugin_opener::reveal_item_in_dir(path)
        .map_err(|err| Failure::new("export.openFailed", err.to_string()).with("reason", err))
}

/// The full profile of the club with `uid`. Only reads memory. Off the window's thread, as in `search_players`.
#[tauri::command]
async fn club_details(app: tauri::AppHandle, uid: u32) -> Result<ClubDetails, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<ClubDetails, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let club = connection.clubs.get(uid).ok_or_else(|| not_found(Entity::Club, uid))?;
        connection.session.club_details(club)?.ok_or_else(data_changed)
    })
    .await?
}

/// Whether this build of the game has national teams the editor can show: the National teams tab says why when it has
/// none. Only reads what the connection holds.
#[tauri::command(async)]
fn national_status(state: State<'_, AppState>) -> Result<NationalStatus, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(match &connection.nationals {
        Ok(nationals) => NationalStatus { available: true, reason: None, teams: nationals.len() },
        Err(reason) => NationalStatus { available: false, reason: Some(*reason), teams: 0 },
    })
}

/// Whether the National teams tab can show national teams, and if not, why.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NationalStatus {
    available: bool,
    /// "build": nobody has found where this build keeps them; "unreadable": the profile places them but what is there
    /// does not read as the game's.
    reason: Option<NationalUnavailable>,
    teams: usize,
}

/// Nations' national teams matching `query` (a name or a code), the best known first; at most `limit` rows from
/// `offset` on (see `page`). `women` keeps to the men's or the women's teams.
#[tauri::command(async)]
fn search_national_teams(
    state: State<'_, AppState>,
    query: String,
    limit: usize,
    offset: Option<usize>,
    women: Option<bool>,
) -> Result<Page<NationalTeamSummary>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let mut kept = connection.orders.remove("search_national_teams");
    let nationals = national_teams_of(connection)?;
    let ask = PageAsk::new(offset, limit, &query, women, (connection.writes, nationals.changes()));
    let found = page(&mut kept, ask, nationals, &query, |team| women.is_none_or(|women| team.women == women), |_| {});
    connection.keep_order("search_national_teams", kept);
    Ok(found)
}

/// The nations' index, or the failure that says this build has none.
fn national_teams_of(connection: &Connection) -> Result<&NationalIndex, Failure> {
    connection.nationals.as_ref().map_err(|reason| {
        Failure::new("national.unavailable", "The editor cannot read national teams on this version of the game.")
            .with("reason", format!("{reason:?}"))
    })
}

/// A nation's settings as the pre-game editor shows them, read from the game: the game importance and the federation's
/// financial power and patience in the men's or women's container, the attendance of the record behind it, and the
/// economic factor and state of development of its nation, which both containers share. Each is none where the layout
/// does not place it or it does not read.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NationSettings {
    game_importance: Option<i64>,
    fa_financial_power: Option<i64>,
    fa_patience: Option<i64>,
    attendance: Option<i64>,
    min_attendance: Option<i64>,
    max_attendance: Option<i64>,
    economic_factor: Option<i64>,
    state_of_development: Option<i64>,
}

/// A national team as its profile shows it: its list row, its teams (the senior team and the youth teams), and the one
/// asked for with its players.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NationalProfile {
    team: NationalTeamSummary,
    teams: Vec<NationalSide>,
    squad: TeamView,
    /// What the profile shows of the nation and its federation; none where the layout does not place it.
    nation: Option<fmlibre_core::NationDetails>,
    /// The youth rating of a men's or women's container, 0–200; none where the layout does not place it, or where it
    /// does not read.
    youth_rating: Option<i64>,
    /// The settings of a men's or women's container, its attendance record and its nation; none where the layout does
    /// not place them.
    settings: Option<NationSettings>,
}

/// The national team `uid` with its teams, and the players of its team of kind `kind` (its senior team when none is
/// asked for, or the first of its teams when it has no senior team), read now: each one's list row; and what the profile
/// shows of its nation and federation. Captains, cohesion and tactics are not read.
#[tauri::command(async)]
fn national_squad(state: State<'_, AppState>, uid: u32, kind: Option<u8>) -> Result<NationalProfile, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let team = national_teams_of(connection)?.get(uid).ok_or_else(|| not_found(Entity::NationalTeam, uid))?;
    let teams = connection.session.national_sides(team)?;
    let shown = kind
        .filter(|kind| teams.iter().any(|side| side.kind == *kind))
        .or_else(|| teams.iter().find(|side| side.kind == SENIOR_KIND).or(teams.first()).map(|side| side.kind));
    // A container the game gives no team at all has no squad to read.
    let squad = match shown {
        Some(kind) => connection.session.national_squad(team, kind, &connection.players)?,
        None => fmlibre_core::ClubTeam {
            index: 0,
            kind: SENIOR_KIND,
            age_limit: None,
            captain: None,
            vice_captain: None,
            players: Vec::new(),
        },
    };
    let squad = TeamView {
        club_uid: uid,
        linked_club: None,
        index: squad.index,
        kind: squad.kind,
        age_limit: squad.age_limit,
        captain: squad.captain,
        vice_captain: squad.vice_captain,
        human_club: false,
        players: squad
            .players
            .into_iter()
            .filter_map(|member| {
                let player = connection.players.get(member.uid)?.clone();
                Some(SquadRow {
                    player,
                    plays_here: member.plays_here,
                    loan: member.loan,
                    condition: member.condition,
                    match_sharpness: member.match_sharpness,
                    jadedness: member.jadedness,
                    morale: member.morale,
                    cohesion: None,
                    tactics: None,
                    trains: false,
                    concerned_teammates: 0,
                    injuries: member.injuries,
                    bans: member.bans,
                    attributes_frozen: connection.frozen.attributes.contains_key(&member.uid),
                    fitness_frozen: connection.frozen.fitness.contains_key(&member.uid),
                    positions_frozen: connection.frozen.positions.contains_key(&member.uid),
                    boosted: connection.frozen.boosted(member.uid),
                    development_speed: connection.frozen.development.get(&member.uid).map(|pace| pace.per_month),
                })
            })
            .collect(),
    };
    let nation = connection.session.nation_details(team, &connection.staff)?;
    let youth_rating =
        connection.session.field(Entity::NationalTeam, fmlibre_core::YOUTH_RATING).ok().and_then(|field| {
            connection.session.read_field(&team.target(), &field).ok().filter(|&v| field.is_plausible(v))
        });
    let keys = [
        "game_importance",
        "fa_financial_power",
        "fa_patience",
        "attendance",
        "min_attendance",
        "max_attendance",
        "economic_factor",
        "state_of_development",
    ];
    let settings_fields: Vec<Field> =
        keys.iter().filter_map(|key| connection.session.field(Entity::NationalTeam, key).ok()).collect();
    let settings = if settings_fields.is_empty() {
        None
    } else {
        let values = connection.session.read_fields(&team.target(), &settings_fields).ok();
        let value = |key: &str| -> Option<i64> {
            let at = settings_fields.iter().position(|field| field.key == key)?;
            let value = values.as_deref()?[at]?;
            settings_fields[at].is_plausible(value).then_some(value)
        };
        Some(NationSettings {
            game_importance: value("game_importance"),
            fa_financial_power: value("fa_financial_power"),
            fa_patience: value("fa_patience"),
            attendance: value("attendance"),
            min_attendance: value("min_attendance"),
            max_attendance: value("max_attendance"),
            economic_factor: value("economic_factor"),
            state_of_development: value("state_of_development"),
        })
    };
    Ok(NationalProfile { team: team.clone(), teams, squad, nation, youth_rating, settings })
}

/// The full profile of the player with `uid`. Only reads memory. Off the window's thread, as in `search_players`.
#[tauri::command]
async fn player_details(app: tauri::AppHandle, uid: u32) -> Result<PlayerDetails, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<PlayerDetails, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
        let mut details = connection.session.player_details(player)?.ok_or_else(data_changed)?;
        // The teammates his reasons to be unhappy are about, by name.
        if let Some(contract) = details.contract.as_mut().filter(|contract| !contract.concerns.is_empty()) {
            let everyone = || connection.people();
            connection.session.name_concerns(player, &mut contract.concerns, everyone, &connection.players);
        }
        // A loan that ends on the day this session's recall wrote, not undone, is the editor's doing.
        if let Some(loan) = details.loan.as_mut() {
            let until = loan.until.map(FmDate::to_number);
            loan.recalled = connection.log.iter().any(|logged| {
                let change = &logged.change;
                change.entity == Entity::Player
                    && change.uid == uid
                    && change.field == LOAN_EXPIRES
                    && logged.undone_at.is_none()
                    && Some(change.new) == until
            });
        }
        Ok(details)
    })
    .await?
}

/// How a player's abilities, value and attributes went, for his profile.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PlayerProgress {
    /// The records that hold him and what he is now (see `fmlibre_core::Progress`): what he is now alone, on the
    /// game's date, while there is no record of him. Nothing where the game's date is not known.
    #[serde(flatten)]
    progress: Progress,
    /// Whether the app keeps records of this career: not without a data folder, a manager of the user's in the save,
    /// or the checks of the players' values.
    recording: bool,
}

/// How the player with `uid` developed, from the records of the career (see `Records`). Reads no memory: what he is
/// now is what the lists have of him. Off the window's thread, as in `player_details`: it is asked with every profile.
#[tauri::command]
async fn player_progress(app: tauri::AppHandle, uid: u32) -> Result<PlayerProgress, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<PlayerProgress, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
        let progress = match connection.session.game_date() {
            Some(today) => {
                // One whose pace was taken away keeps what he was given, as his records do.
                let timeline = &connection.records.timeline;
                let given = connection.frozen.given(uid).or_else(|| timeline.latest(uid, DEVELOPMENT_GIVEN));
                timeline.progress(uid, today, &timeline_values(player, given))
            }
            None => Progress { dates: Vec::new(), series: BTreeMap::new() },
        };
        Ok(PlayerProgress { progress, recording: connection.records_players() })
    })
    .await?
}

/// For each of the players `uids` the records hold, his current ability at the record to compare him with: the oldest
/// of the last year of the game's time, or the last one where all are older (see `Timeline::earlier`). With `days`, the
/// newest record at least that many days before the game's date and at most twice as many (see
/// `Timeline::earlier_by`): My club's development card asks for a month. None for a player no such record holds.
/// Reads no memory. Off the window's thread, as in `player_progress`.
#[tauri::command]
async fn squad_progress(app: tauri::AppHandle, uids: Vec<u32>, days: Option<u32>) -> Result<Vec<Earlier>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<Earlier>, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let timeline = &connection.records.timeline;
        Ok(match (connection.session.game_date(), days) {
            (Some(today), Some(days)) => timeline.earlier_by(&uids, today, i64::from(days)),
            (Some(today), None) => timeline.earlier(&uids, today, PROGRESS_DAYS),
            (None, _) => Vec::new(),
        })
    })
    .await?
}

/// The full profile of the member of staff with `uid`. Only reads memory. Off the window's thread, as in
/// `player_details`.
#[tauri::command]
async fn staff_details(app: tauri::AppHandle, uid: u32) -> Result<StaffDetails, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<StaffDetails, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let member = connection.staff.get(uid).ok_or_else(|| not_found(Entity::Staff, uid))?;
        connection.session.staff_details(member)?.ok_or_else(data_changed)
    })
    .await?
}

/// The nations of the players and staff in the lists, by name: what a nation field can be set to.
#[tauri::command(async)]
fn list_nations(state: State<'_, AppState>) -> Result<Vec<Nation>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(connection.nations())
}

/// Freezes the money of the club `club`, or unfreezes it: while the app is connected, a frozen club's balance does not
/// go down. Refused while the balance may not be written. The app remembers it for this save, and freezes it again
/// when it connects to the save another time. Returns the clubs frozen now.
#[tauri::command(async)]
fn freeze_money(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    club: u32,
    frozen: bool,
) -> Result<Vec<u32>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    if frozen {
        connection.freeze_club(club)?;
    } else {
        connection.frozen.money.remove(&club);
    }
    connection.remember(file.0.as_deref(), |save| {
        if frozen {
            save.clubs.insert(club);
        } else {
            save.clubs.remove(&club);
        }
    });
    Ok(connection.frozen.money.keys().copied().collect())
}

/// The clubs whose money is frozen.
#[tauri::command(async)]
fn frozen_clubs(state: State<'_, AppState>) -> Result<Vec<u32>, Failure> {
    let guard = state.lock()?;
    Ok(guard.as_ref().map(|connection| connection.frozen.money.keys().copied().collect()).unwrap_or_default())
}

/// Freezes the attributes of the player `uid`, or unfreezes them: while the app is connected, a frozen player's
/// attributes do not get worse. Refused while the attributes may not be written. The app remembers it for this save,
/// and freezes them again when it connects to the save another time. Returns the players frozen now.
#[tauri::command(async)]
fn freeze_attributes(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    uid: u32,
    frozen: bool,
) -> Result<Vec<u32>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    if frozen {
        connection.freeze_player(uid)?;
    } else {
        connection.frozen.attributes.remove(&uid);
    }
    connection.remember(file.0.as_deref(), |save| {
        if frozen {
            save.players.insert(uid);
        } else {
            save.players.remove(&uid);
        }
    });
    Ok(connection.frozen.attributes.keys().copied().collect())
}

/// The development pace, in hundredths of a point of current ability a month, of each of the players `uids` that the
/// editor paces (see `development.rs`); those left out develop at the game's own pace.
#[tauri::command(async)]
fn development_speeds(state: State<'_, AppState>, uids: Vec<u32>) -> Result<BTreeMap<u32, u16>, Failure> {
    let guard = state.lock()?;
    let Some(connection) = guard.as_ref() else {
        return Ok(BTreeMap::new());
    };
    let paces = &connection.frozen.development;
    Ok(uids.into_iter().filter_map(|uid| paces.get(&uid).map(|pace| (uid, pace.per_month))).collect())
}

/// Gives each of the players `uids` the development pace `speed`, in hundredths of a point a month; 0 takes it away
/// (see `Connection::speed_up`). Returns how many of them have that pace now: those no longer in the lists are left out.
#[tauri::command(async)]
fn set_development_speed(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    uids: Vec<u32>,
    speed: u16,
) -> Result<usize, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.speed_up(file.0.as_deref(), uids, speed)
}

/// Paces the player `uid` so that he has `ability` current ability on the day `by` (see `Connection::pace_to_target`).
/// Returns the pace set, in hundredths of a point a month.
#[tauri::command(async)]
fn set_development_target(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    uid: u32,
    ability: i64,
    by: FmDate,
) -> Result<u16, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.pace_to_target(file.0.as_deref(), uid, ability, by)
}

/// How the players of a nation develop: how many of them the lists hold, and how many of those have each development
/// pace the editor gives (see `set_nation_development_speed`); those at the game's own pace are left out.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NationDevelopment {
    players: usize,
    speeds: BTreeMap<u16, usize>,
}

/// The players of the nation `nation` (its UID) in the lists: the women where `women`, else the men, as its national
/// team is the women's or the men's.
fn nation_players(connection: &Connection, nation: u32, women: bool) -> Vec<u32> {
    let players = connection.players.iter();
    players
        .filter(|player| player.nation_uid == Some(nation) && (player.woman == Some(true)) == women)
        .map(|player| player.uid)
        .collect()
}

/// How the players of the nation `nation` develop, the women's or the men's as `women` says.
#[tauri::command(async)]
fn nation_development(state: State<'_, AppState>, nation: u32, women: bool) -> Result<NationDevelopment, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let uids = nation_players(connection, nation, women);
    let mut speeds = BTreeMap::new();
    for uid in &uids {
        if let Some(pace) = connection.frozen.development.get(uid) {
            *speeds.entry(pace.per_month).or_insert(0) += 1;
        }
    }
    Ok(NationDevelopment { players: uids.len(), speeds })
}

/// Gives every player of the nation `nation` the lists hold, the women's or the men's as `women` says, the
/// development pace `speed`, in hundredths of a point a month, wherever they play (see `Connection::speed_up`). Players
/// the game makes later are not covered. Returns how many have that pace now.
#[tauri::command(async)]
fn set_nation_development_speed(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    nation: u32,
    women: bool,
    speed: u16,
) -> Result<usize, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let uids = nation_players(connection, nation, women);
    connection.speed_up(file.0.as_deref(), uids, speed)
}

/// The players whose attributes are frozen.
#[tauri::command(async)]
fn frozen_players(state: State<'_, AppState>) -> Result<Vec<u32>, Failure> {
    let guard = state.lock()?;
    Ok(guard.as_ref().map(|connection| connection.frozen.attributes.keys().copied().collect()).unwrap_or_default())
}

/// Freezes the attributes of the member of staff `id`, or unfreezes them: while the app is connected, a frozen member
/// of staff's attributes do not get worse. Refused while the attributes may not be written. The app remembers it for
/// this save, and freezes them again when it connects to the save another time. Returns the members of staff frozen
/// now.
#[tauri::command(async)]
fn freeze_staff_attributes(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    id: u32,
    frozen: bool,
) -> Result<Vec<u32>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    if frozen {
        connection.freeze_member(id)?;
    } else {
        connection.frozen.staff.remove(&id);
    }
    connection.remember(file.0.as_deref(), |save| {
        if frozen {
            save.staff.insert(id);
        } else {
            save.staff.remove(&id);
        }
    });
    Ok(connection.frozen.staff.keys().copied().collect())
}

/// The members of staff whose attributes are frozen.
#[tauri::command(async)]
fn frozen_staff(state: State<'_, AppState>) -> Result<Vec<u32>, Failure> {
    let guard = state.lock()?;
    Ok(guard.as_ref().map(|connection| connection.frozen.staff.keys().copied().collect()).unwrap_or_default())
}

/// Freezes the energy and match sharpness of the player `uid`, or unfreezes them: while the app is connected, they do
/// not go down, and a player frozen at full energy stays at it. Refused while they may not be written. The app
/// remembers it for this save, and freezes them again when it connects to the save another time. Returns the players
/// whose energy and match sharpness are frozen now.
#[tauri::command(async)]
fn freeze_fitness(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    uid: u32,
    frozen: bool,
) -> Result<Vec<u32>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    if frozen {
        connection.freeze_fitness(uid)?;
    } else {
        connection.frozen.fitness.remove(&uid);
    }
    connection.remember(file.0.as_deref(), |save| {
        if frozen {
            save.fitness.insert(uid);
        } else {
            save.fitness.remove(&uid);
        }
    });
    Ok(connection.frozen.fitness.keys().copied().collect())
}

/// The players whose energy and match sharpness are frozen.
#[tauri::command(async)]
fn frozen_fitness(state: State<'_, AppState>) -> Result<Vec<u32>, Failure> {
    let guard = state.lock()?;
    Ok(guard.as_ref().map(|connection| connection.frozen.fitness.keys().copied().collect()).unwrap_or_default())
}

/// Freezes the position ratings of the player `uid`, or unfreezes them: while the app is connected, they stay as
/// they are. Refused while they may not be written. The app remembers it for this save, and freezes them again when
/// it connects to the save another time. Returns the players whose positions are frozen now.
#[tauri::command(async)]
fn freeze_positions(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    uid: u32,
    frozen: bool,
) -> Result<Vec<u32>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.set_frozen(file.0.as_deref(), FreezeKind::Positions, &[uid], frozen)?;
    Ok(connection.frozen.positions.keys().copied().collect())
}

/// The players whose position ratings are frozen.
#[tauri::command(async)]
fn frozen_positions(state: State<'_, AppState>) -> Result<Vec<u32>, Failure> {
    let guard = state.lock()?;
    Ok(guard.as_ref().map(|connection| connection.frozen.positions.keys().copied().collect()).unwrap_or_default())
}

/// What freezing a player holds: his attributes, his energy and match sharpness, or his position ratings.
#[derive(Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
enum FreezeKind {
    Attributes,
    Fitness,
    Positions,
}

impl FreezeKind {
    /// What a player who could not be frozen is said to be refused, as the window names it (`MassFailure::field`).
    fn key(self) -> &'static str {
        match self {
            FreezeKind::Attributes => "attributes",
            FreezeKind::Fitness => "fitness",
            FreezeKind::Positions => "positions",
        }
    }
}

/// Whether a team plays a match on the game's day, and the next day it plays one: a boost for the match is given only
/// on a match day (see `boost_team`).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct MatchDay {
    today: bool,
    /// The first day after the game's day that it plays a match on; none when the game has arranged it none.
    next: Option<FmDate>,
}

/// A team's next match: its day, whether the team plays it at home, and whom against (see `next_match`).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct NextMatch {
    day: FmDate,
    home: bool,
    /// None where the other team is neither a club's the lists have nor a nation's.
    opponent: Option<Opponent>,
}

/// The other team of a match, by whose team it is: a club's (its UID and name, as the club lists have them) or a
/// nation's (`club` false: its national team's UID and the nation's name).
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct Opponent {
    uid: u32,
    name: String,
    club: bool,
}

/// The game's date cannot be read: nothing could tell when a day of the game is over.
fn no_game_date() -> Failure {
    Failure::new("boost.noDate", "the editor cannot read the game's date, so it cannot tell the day is over")
}

/// What freezing or unfreezing a team came to.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct TeamFreeze {
    /// How many of its players were frozen, or unfrozen, now: not those that already were.
    changed: usize,
    /// Its players who could not be frozen, and why.
    failed: Vec<MassFailure>,
}

/// Freezes what `kind` names for every player of the team `team` of the club `club`, read now, those out on loan
/// too, or unfreezes it, as `freeze_attributes`, `freeze_fitness` and `freeze_positions` do for one player. Refused at
/// once while those fields may not be written. The app remembers it for this save.
#[tauri::command(async)]
fn freeze_team(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    club: u32,
    team: usize,
    kind: FreezeKind,
    frozen: bool,
) -> Result<TeamFreeze, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let summary = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
    let members: Vec<u32> = connection
        .session
        .club_teams(summary, &connection.players)?
        .into_iter()
        .find(|found| found.index == team)
        .ok_or(MoveError::NoTeam { index: team })?
        .players
        .iter()
        .map(|member| member.uid)
        .collect();
    connection.set_frozen(file.0.as_deref(), kind, &members, frozen)
}

/// Gives every attribute of every player of the team `team` of the club `club`, read now, those out on loan too, its
/// best (20, and 1 for injury proneness and dirtiness) until the game's day is over: a boost for the match of the day.
/// Then the app puts each back as it was, where the game still holds it better (see `Connection::hold_boosts`). With
/// `on` false, puts back those of its boosted players now. Refused at once while the attributes may not be written, or
/// the game's date cannot be read, and to boost, on a day the team plays no match, or when the game's matches cannot be
/// read (see `match_day`). The app remembers it for this save. Off the window's thread, as the first question on a day
/// of the game reads all of its memory once.
#[tauri::command]
async fn boost_team(app: tauri::AppHandle, club: u32, team: usize, on: bool) -> Result<TeamFreeze, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<TeamFreeze, Failure> {
        let (state, file) = (app.state::<AppState>(), app.state::<FrozenFile>());
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        if on {
            let day = connection.match_day(club, team)?;
            if !day.today {
                let refusal =
                    Failure::new("boost.noMatch", "this team plays no match today, and a boost lasts a match day");
                return Err(match day.next {
                    Some(next) => refusal.with("next", next.to_number()),
                    None => refusal,
                });
            }
        }
        let summary = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        let members: Vec<u32> = connection
            .session
            .club_teams(summary, &connection.players)?
            .into_iter()
            .find(|found| found.index == team)
            .ok_or(MoveError::NoTeam { index: team })?
            .players
            .iter()
            .map(|member| member.uid)
            .collect();
        connection.boost_players(file.0.as_deref(), &members, on)
    })
    .await?
}

/// Whether the team `team` of the club `club` plays a match on the game's day, and the next day it plays one: the box
/// that boosts it waits for a match day. Refused when the game's date or its matches cannot be read. Off the window's
/// thread, as the first question on a day of the game reads all of its memory once. Only reads.
#[tauri::command]
async fn match_day(app: tauri::AppHandle, club: u32, team: usize) -> Result<MatchDay, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<MatchDay, Failure> {
        let state = app.state::<AppState>();
        read_fixtures_beside(&state);
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        connection.match_day(club, team)
    })
    .await?
}

/// The next match of the team `team` of the club `club`, on the game's day or after it, and its opponent: the head of
/// "My club" names it. None when the game has arranged it none; refused when the game's date or its matches cannot be
/// read. Off the window's thread, as `match_day`. Only reads.
#[tauri::command]
async fn next_match(app: tauri::AppHandle, club: u32, team: usize) -> Result<Option<NextMatch>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Option<NextMatch>, Failure> {
        let state = app.state::<AppState>();
        read_fixtures_beside(&state);
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        connection.next_match(club, team)
    })
    .await?
}

/// Reads the game's matches beside the connection, the first time a day of the game asks for them, so the connection
/// is not held for the second or two that takes: the connection then finds them read (see `Connection::fixtures_due`).
fn read_fixtures_beside(state: &AppState) {
    state.read_beside(
        |connection| connection.fixtures_due(),
        |session, today| match session.fixtures() {
            Ok(fixtures) => Some((today, Some(fixtures))),
            Err(FixtureError::Unknown | FixtureError::Unread) => Some((today, None)),
            // Read again with the connection, which says what went wrong.
            Err(FixtureError::Memory(_)) => None,
        },
        |connection, read| connection.fixtures = Some(read),
    );
}

/// The players whose boost the app put back as the game moved on from its day, since the window last asked, by name.
/// Off the window's thread, as it is asked every few seconds (see `save_changed`).
#[tauri::command]
async fn boosts_over(app: tauri::AppHandle) -> Result<Vec<String>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<String>, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        Ok(guard.as_mut().map(|connection| std::mem::take(&mut connection.boosts_over)).unwrap_or_default())
    })
    .await?
}

/// The fields of players or of staff that the editor can change. Off the window's thread, as in `player_details`:
/// it is asked with every edit dialog.
#[tauri::command]
async fn edit_fields(app: tauri::AppHandle, entity: Entity) -> Result<Vec<Field>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<Field>, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        Ok(connection.session.fields(entity))
    })
    .await?
}

/// The value of every field of one player, member of staff or club that can be edited
/// now, as stored, read now. Fields without their record (no contract, a club without
/// full finances), dates the game has not set and fields whose check did not pass are
/// left out. Off the window's thread, as in `edit_fields`.
#[tauri::command]
async fn read_values(app: tauri::AppHandle, entity: Entity, uid: u32) -> Result<BTreeMap<String, i64>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<BTreeMap<String, i64>, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let (target, _) = connection.target(entity, uid)?;
        let fields: Vec<Field> = connection
            .session
            .fields(entity)
            .into_iter()
            .filter(|field| connection.session.field_lock(field).is_none())
            .collect();
        let values = connection.session.read_fields(&target, &fields)?;
        Ok(fields
            .into_iter()
            .zip(values)
            .filter_map(|(field, value)| {
                let value = value.filter(|&value| field.is_plausible(value))?;
                (field.kind != Kind::Date || value != 0).then_some((field.key, value))
            })
            .collect())
    })
    .await?
}

/// Writes `edits` (values as stored) to one player or member of staff. Each edit is
/// checked and written on its own: the ones that fail change nothing and are reported. Off the window's thread,
/// as in `read_values`.
#[tauri::command]
async fn apply_edits(
    app: tauri::AppHandle,
    entity: Entity,
    uid: u32,
    edits: Vec<FieldEdit>,
) -> Result<ApplyReport, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<ApplyReport, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        connection.apply_edits(entity, uid, edits)
    })
    .await?
}

/// The templates kept, those for `entity` when one is given.
#[tauri::command(async)]
fn templates(folders: State<'_, DataFolders>, entity: Option<Entity>) -> Vec<Template> {
    let kept = Templates::read(folders.templates.as_deref()).templates;
    kept.into_iter().filter(|template| entity.is_none_or(|entity| template.entity == entity)).collect()
}

/// Keeps the values the changes `ids` wrote as a template called `name` (see `Connection::template_of`); the
/// templates as they are then.
#[tauri::command(async)]
fn save_template(
    state: State<'_, AppState>,
    folders: State<'_, DataFolders>,
    name: String,
    ids: Vec<usize>,
) -> Result<Vec<Template>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let template = connection.template_of(&name, &ids)?;
    let mut kept = Templates::read(folders.templates.as_deref());
    kept.keep(template)?;
    kept.write(folders.templates.as_deref())?;
    Ok(kept.templates)
}

/// Deletes the template called `name`; the templates as they are then.
#[tauri::command(async)]
fn delete_template(folders: State<'_, DataFolders>, name: String) -> Result<Vec<Template>, Failure> {
    let mut kept = Templates::read(folders.templates.as_deref());
    kept.templates.retain(|template| template.name != name);
    kept.write(folders.templates.as_deref())?;
    Ok(kept.templates)
}

/// What the template called `name` would write to the player, member of staff or club `uid`. Writes nothing.
#[tauri::command(async)]
fn plan_template(
    state: State<'_, AppState>,
    folders: State<'_, DataFolders>,
    name: String,
    uid: u32,
) -> Result<TemplatePlan, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let template = kept_template(&folders, &name)?;
    connection.plan_template(&template, uid)
}

/// Writes the template called `name` to the player, member of staff or club `uid`, each value as an edit is
/// written, with its checks, and logged as a change that can be undone.
#[tauri::command(async)]
fn apply_template(
    state: State<'_, AppState>,
    folders: State<'_, DataFolders>,
    name: String,
    uid: u32,
) -> Result<ApplyReport, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let template = kept_template(&folders, &name)?;
    connection.refuse_after_load()?;
    connection.apply_edits(template.entity, uid, template.values)
}

/// The template called `name` among those kept.
fn kept_template(folders: &DataFolders, name: &str) -> Result<Template, Failure> {
    let kept = Templates::read(folders.templates.as_deref()).templates;
    let found = kept.into_iter().find(|template| template.name == name);
    found.ok_or_else(|| Failure::new("template.none", format!("No template called {name}.")).with("name", name))
}

/// Brings the player `uid` back from his loan: the loan now ends on the day after the game's date, and when the game
/// gets there it ends the loan and brings him back to his club. Logged as a change of the day the loan ends, which an
/// undo puts back while the game has not ended the loan. Nothing is written or logged when it ends then already.
#[tauri::command(async)]
fn recall_loan(state: State<'_, AppState>, uid: u32) -> Result<Option<LoggedChange>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let (target, name) = connection.target(Entity::Player, uid)?;
    let session = &connection.session;
    let written = session.loan_recall_day().and_then(|day| {
        let field = session.field(Entity::Player, LOAN_EXPIRES)?;
        session.write_field(&target, &field, day.to_number())
    });
    let change = match written {
        Ok(change) if change.old == change.new => return Ok(None),
        Ok(change) => change,
        Err(err) => return Err(connection.with_names(err.into())),
    };
    // The loan's option to buy goes too: when a loan with one ends, the game may let the club he is on loan at sign him
    // for it (Anton Kade, recalled, went to Liverpool for his option). The undo writes it back with the loan's end.
    let option = session.field(Entity::Player, LOAN_OPTION_FEE).ok().and_then(|field| {
        let held = session.read_field(&target, &field).ok()?;
        (held >= 0).then(|| session.write_field_if(&target, &field, held, -1))
    });
    let option = match option {
        None => None,
        Some(Ok(option)) => Some(option),
        Some(Err(err)) => {
            // The end is written but not the option: put the end back, so that the recall is all or nothing.
            let _ = session.revert(&target, &change);
            return Err(connection.with_names(err.into()));
        }
    };
    Ok(Some(connection.log_recall(change, name, option)))
}

/// Makes the contract of the player or member of staff `uid` run `years` longer: the day it ends moves on by as many
/// years (see `Session::extend_contract`). Logged as a change of `contract.expires`, which Undo in Changes takes back.
#[tauri::command(async)]
fn extend_contract(state: State<'_, AppState>, entity: Entity, uid: u32, years: i64) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let (target, name) = connection.target(entity, uid)?;
    match connection.session.extend_contract(&target, years) {
        Ok(change) => Ok(connection.log_change(change, name, None)),
        Err(err) => Err(connection.with_names(err.into())),
    }
}

/// Every change written to the career the game has loaded, newest first: this connection's, and the earlier ones its
/// history lists.
#[tauri::command(async)]
fn change_log(state: State<'_, AppState>) -> Result<Vec<LoggedChange>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let redoable = |logged: &LoggedChange| LoggedChange { redoable: connection.can_redo(logged), ..logged.clone() };
    Ok(connection.log.iter().rev().map(redoable).collect())
}

/// Writes the undone change `id` again (see `Connection::redo`).
#[tauri::command(async)]
fn redo_change(state: State<'_, AppState>, id: usize) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.redo(id)
}

/// Gives the change `id` a note of the user's, or with an empty one takes it away.
#[tauri::command(async)]
fn note_change(state: State<'_, AppState>, id: usize, note: String) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.set_note(id, Some(note))
}

/// The marks the user put in the career's history, newest first.
#[tauri::command(async)]
fn change_marks(state: State<'_, AppState>) -> Result<Vec<MarkInfo>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(connection.mark_infos())
}

/// Puts a mark in the career's history now, under `name`; the marks as they are then.
#[tauri::command(async)]
fn add_mark(state: State<'_, AppState>, name: String) -> Result<Vec<MarkInfo>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.add_mark(&name)?;
    Ok(connection.mark_infos())
}

/// Takes the mark `id` away; the marks as they are then.
#[tauri::command(async)]
fn remove_mark(state: State<'_, AppState>, id: usize) -> Result<Vec<MarkInfo>, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.remove_mark(id)?;
    Ok(connection.mark_infos())
}

/// Undoes every change written since the mark `id` (see `Connection::undo_since`).
#[tauri::command(async)]
fn undo_since_mark(state: State<'_, AppState>, id: usize) -> Result<BatchUndo, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.undo_since(id)
}

/// Undoes the changes `ids`, the newest first (see `Connection::undo_several`).
#[tauri::command(async)]
fn undo_changes(state: State<'_, AppState>, ids: Vec<usize>) -> Result<BatchUndo, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.undo_several(ids)
}

/// Forgets the history of the career the game has loaded: its file is emptied, and the change log with it, this
/// connection's changes too. Every change stays in the game; Undo can no longer take them back.
#[tauri::command(async)]
fn clear_history(state: State<'_, AppState>) -> Result<(), Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.history.clear().map_err(|err| {
        Failure::new("app.history", format!("The history could not be cleared: {err}")).with("reason", err)
    })?;
    connection.log.clear();
    Ok(())
}

/// Writes back the old value of the logged change `id`, provided the game still holds the
/// value that change wrote. A stadium's name is held from then on as the undo left it: back to
/// the game's own, it is let go of.
#[tauri::command(async)]
fn undo_change(state: State<'_, AppState>, file: State<'_, FrozenFile>, id: usize) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let logged = connection.undo(id)?;
    if let Some(names) = &logged.stadium {
        connection.hold_stadium_name(file.0.as_deref(), logged.change.uid, &names.from, &names.to);
    }
    // A held squad rule is held from then on at what the undo left it: back at the game's own count, it is let go of.
    if let Some(Undo::Rule(_, Some(key))) = &logged.undo {
        let (now, before) = (logged.change.old as i32, logged.change.new as i32);
        connection.hold_rule(file.0.as_deref(), key.clone(), now, before, true);
    }
    Ok(logged)
}

/// Checks that the player `uid` can move to the club `club` on the contract `terms`, and
/// names the clubs; the error says why he cannot. With `release`, that player of the club is
/// released to make room for him (see `room_makers`). Nothing is written.
#[tauri::command(async)]
fn plan_club_move(
    state: State<'_, AppState>,
    uid: u32,
    club: u32,
    terms: MoveTerms,
    fee: Option<i64>,
    release: Option<u32>,
) -> Result<MovePreview, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let plan = connection.plan_move(uid, club, terms, release)?;
    let fee = connection.plan_fee(plan.from_club, plan.to_club, fee)?;
    let name = |uid: u32| ClubName { uid, name: connection.club_name(uid) };
    let from = (plan.from_club != 0).then(|| name(plan.from_club));
    Ok(MovePreview { from, to: name(plan.to_club), fee, contract: plan.contract, staff_contract: None })
}

/// The players of the senior team of the club `club` that a move to it can release to make room in a full squad list,
/// the one to suggest first: each one's list row, and whether he is injured or a captain. Off the window's thread: it
/// reads the club's teams and checks each player as a release would.
#[tauri::command]
async fn room_makers(app: tauri::AppHandle, club: u32) -> Result<Vec<RoomMakerRow>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<RoomMakerRow>, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let to = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        let makers = connection.session.room_makers(to, &connection.players, &connection.human_clubs)?;
        Ok(makers
            .into_iter()
            .filter_map(|maker| {
                let player = connection.players.get(maker.uid)?.clone();
                Some(RoomMakerRow { player, injured: maker.injured, captain: maker.captain })
            })
            .collect())
    })
    .await?
}

/// Moves the player `uid` to the senior team of the club `club` on the contract `terms`, the club paying his old
/// one `fee` pounds if given, worked out again from the game as it is now, and logs the move. With `release`, that
/// player of the club is released in the same move, to make room for him. When the fee cannot be paid, the move is
/// undone. Off the window's thread: leaving a club a human manager runs takes a few seconds.
#[tauri::command]
async fn move_player(
    app: tauri::AppHandle,
    uid: u32,
    club: u32,
    terms: MoveTerms,
    fee: Option<i64>,
    release: Option<u32>,
) -> Result<LoggedChange, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<LoggedChange, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let plan = connection.plan_move(uid, club, terms, release)?;
        let fee_plan = connection.plan_fee(plan.from_club, plan.to_club, fee)?;
        let club = |uid: u32| connection.clubs.get(uid).cloned().ok_or_else(|| not_found(Entity::Club, uid));
        let buyer = club(plan.to_club)?;
        // A free agent signed has no club (and pays no fee: see `plan_fee`).
        let seller = if plan.from_club == 0 { None } else { Some(club(plan.from_club)?) };
        let done = connection.session.apply_club_move(&plan)?;
        let paid = match (fee_plan, &seller) {
            (Some(fee_plan), Some(seller)) => match connection.session.pay_fee(&fee_plan, &buyer, seller) {
                Ok(paid) => paid,
                Err(err) => {
                    let _ = connection.session.undo_club_move(&done);
                    return Err(err.into());
                }
            },
            _ => Vec::new(),
        };
        // The contract made for a free agent sets his wage and end date, given or not.
        let terms = MoveTerms {
            wage: terms.wage.or(plan.contract.map(|made| made.wage)),
            expires: terms.expires.or(plan.contract.map(|made| made.expires)),
        };
        Ok(connection.log_move(done, terms, paid, fee_plan.map(|plan| plan.fee)))
    })
    .await?
}

/// Checks that the transfer of the player `uid` to the club `club` can be arranged for the game to make the next day,
/// for `fee` pounds, on the contract `terms`, and says what it would be; the error says why it cannot. Nothing is
/// written. Off the window's thread: the first time, finding the game's transfers takes a few seconds.
#[tauri::command]
async fn plan_arranged_transfer(
    app: tauri::AppHandle,
    uid: u32,
    club: u32,
    terms: MoveTerms,
    fee: Option<i64>,
    sell_on: Option<u8>,
    profit_share: Option<u8>,
) -> Result<ArrangedPreview, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<ArrangedPreview, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let plan =
            connection.plan_arranged(uid, club, terms, fee.unwrap_or(0), TransferShares { sell_on, profit_share })?;
        let name = |uid: u32| ClubName { uid, name: connection.club_name(uid) };
        Ok(ArrangedPreview {
            from: name(plan.from_club),
            to: name(plan.to_club),
            fee: plan.fee,
            sell_on: plan.sell_on,
            profit_share: plan.profit_share,
            move_day: plan.move_day.to_number(),
            contract: plan.terms,
        })
    })
    .await?
}

/// Arranges the transfer of the player `uid` to the club `club` for the game to make the next day, for `fee` pounds,
/// on the contract `terms`, worked out again from the game as it is now, and logs it. The game moves him, writes the
/// move into his history and pays the fee on that day; until then one undo takes it back. Off the window's thread.
#[tauri::command]
async fn arrange_transfer(
    app: tauri::AppHandle,
    uid: u32,
    club: u32,
    terms: MoveTerms,
    fee: Option<i64>,
    sell_on: Option<u8>,
    profit_share: Option<u8>,
) -> Result<LoggedChange, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<LoggedChange, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let plan =
            connection.plan_arranged(uid, club, terms, fee.unwrap_or(0), TransferShares { sell_on, profit_share })?;
        let done = connection.session.apply_arranged_transfer(&plan)?;
        Ok(connection.log_arranged(done, &plan))
    })
    .await?
}

/// The last day of a loan of the player `uid` agreed now until the end of the season: 29 June, at least a month away,
/// and no later than his contract runs; none without an in-game date.
#[tauri::command(async)]
fn season_loan_end(state: tauri::State<'_, AppState>, uid: u32) -> Result<Option<i64>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    Ok(connection.session.season_loan_end(player))
}

/// Checks that the loan of the player `uid` to the club `club` can be arranged for the game to make the next day, on
/// the terms `loan`, and says what it would be; the error says why it cannot. Nothing is written. Off the window's
/// thread: the first time, finding the game's transfers takes a few seconds.
#[tauri::command]
async fn plan_arranged_loan(
    app: tauri::AppHandle,
    uid: u32,
    club: u32,
    loan: LoanRequest,
) -> Result<LoanPreview, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<LoanPreview, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let loan = LoanDeal::from(loan);
        let plan = connection.plan_loan(uid, club, loan)?;
        let name = |uid: u32| ClubName { uid, name: connection.club_name(uid) };
        let moved_from =
            connection.players.get(uid).zip(connection.clubs.get(plan.to_club)).and_then(|(player, to)| {
                let last = connection.session.moved_this_season(player, to, plan.move_day)?;
                Some(MovedFrom {
                    uid: last.uid,
                    name: last.name.unwrap_or_else(|| connection.club_name(last.uid)),
                    left: last.left.map_or(0, FmDate::to_number),
                })
            });
        Ok(LoanPreview {
            from: name(plan.from_club),
            to: name(plan.to_club),
            move_day: plan.move_day.to_number(),
            until: loan.until,
            wage: plan.terms.wage,
            wage_share: loan.wage_share,
            monthly_fee: loan.monthly_fee,
            option_fee: loan.option_fee,
            squad_status: plan.terms.squad_status,
            moved_from,
        })
    })
    .await?
}

/// Arranges the loan of the player `uid` to the club `club` for the game to make the next day, on the terms `loan`,
/// worked out again from the game as it is now, and logs it. The game makes the loan on that day, as it makes its own;
/// until then one undo takes it back. Off the window's thread.
#[tauri::command]
async fn arrange_loan(app: tauri::AppHandle, uid: u32, club: u32, loan: LoanRequest) -> Result<LoggedChange, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<LoggedChange, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let plan = connection.plan_loan(uid, club, LoanDeal::from(loan))?;
        let done = connection.session.apply_arranged_transfer(&plan)?;
        Ok(connection.log_arranged(done, &plan))
    })
    .await?
}

/// Checks that the loan of the player `uid` can be made permanent on the contract `terms`, the club he is on loan to
/// paying his own one `fee` pounds if given, and names the clubs; the error says why it cannot. Nothing is written.
#[tauri::command(async)]
fn plan_loan_permanent(
    state: State<'_, AppState>,
    uid: u32,
    terms: MoveTerms,
    fee: Option<i64>,
) -> Result<MovePreview, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let plan = connection.plan_permanent(uid, terms)?;
    let fee = connection.plan_fee(plan.from_club, plan.to_club, fee)?;
    let name = |uid: u32| ClubName { uid, name: connection.club_name(uid) };
    Ok(MovePreview {
        from: Some(name(plan.from_club)),
        to: name(plan.to_club),
        fee,
        contract: None,
        staff_contract: None,
    })
}

/// Makes the loan of the player `uid` permanent on the contract `terms`, the club he is on loan to paying his own one
/// `fee` pounds if given, worked out again from the game as it is now: he stays where he plays, now under contract
/// with that club, and leaves his own. Logged as a move between the two clubs, which one undo takes back. When the fee
/// cannot be paid, nothing stays changed. Off the window's thread: leaving a club a human manager runs takes a few
/// seconds.
#[tauri::command]
async fn make_loan_permanent(
    app: tauri::AppHandle,
    uid: u32,
    terms: MoveTerms,
    fee: Option<i64>,
) -> Result<LoggedChange, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<LoggedChange, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let plan = connection.plan_permanent(uid, terms)?;
        let fee_plan = connection.plan_fee(plan.from_club, plan.to_club, fee)?;
        let club = |uid: u32| connection.clubs.get(uid).cloned().ok_or_else(|| not_found(Entity::Club, uid));
        let (buyer, seller) = (club(plan.to_club)?, club(plan.from_club)?);
        let done = connection.session.apply_club_move(&plan)?;
        let paid = match fee_plan {
            Some(fee_plan) => match connection.session.pay_fee(&fee_plan, &buyer, &seller) {
                Ok(paid) => paid,
                Err(err) => {
                    let _ = connection.session.undo_club_move(&done);
                    return Err(err.into());
                }
            },
            None => Vec::new(),
        };
        Ok(connection.log_move(done, terms, paid, fee_plan.map(|plan| plan.fee)))
    })
    .await?
}

/// Checks that the player `uid` can be released from his club, and names it; the error says why he cannot. Nothing is
/// written.
#[tauri::command(async)]
fn plan_release(state: State<'_, AppState>, uid: u32) -> Result<ClubName, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let plan = connection.plan_release(uid)?;
    Ok(ClubName { uid: plan.from_club, name: connection.club_name(plan.from_club) })
}

/// Releases the player `uid` from his club, worked out again from the game as it is now, and logs it: he becomes a
/// free agent. Off the window's thread, as a move.
#[tauri::command]
async fn release_player(app: tauri::AppHandle, uid: u32) -> Result<LoggedChange, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<LoggedChange, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let plan = connection.plan_release(uid)?;
        let done = connection.session.apply_club_move(&plan)?;
        Ok(connection.log_release(done))
    })
    .await?
}

/// Checks that the member of staff `uid` can move to the club `club`, as `job` if given (else in his own job), and
/// names the clubs; the error says why he cannot. One who has no club is signed, as `job`, on a contract the editor
/// makes on `terms`, which the answer says. Nothing is written.
#[tauri::command(async)]
fn plan_staff_move(
    state: State<'_, AppState>,
    uid: u32,
    club: u32,
    job: Option<u8>,
    terms: Option<MoveTerms>,
) -> Result<MovePreview, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let plan = connection.plan_staff_move(uid, club, job, terms.unwrap_or_default())?;
    let name = |uid: u32| ClubName { uid, name: connection.club_name(uid) };
    let from = (plan.from_club != 0).then(|| name(plan.from_club));
    Ok(MovePreview { from, to: name(plan.to_club), fee: None, contract: None, staff_contract: plan.contract })
}

/// Moves the member of staff `uid` to the club `club`, as `job` if given (else in the departments he works in), or
/// signs him for it as `job` on `terms` when he has no club, worked out again from the game as it is now, and logs it.
#[tauri::command(async)]
fn move_staff(
    state: State<'_, AppState>,
    uid: u32,
    club: u32,
    job: Option<u8>,
    terms: Option<MoveTerms>,
) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let plan = connection.plan_staff_move(uid, club, job, terms.unwrap_or_default())?;
    let done = connection.session.apply_staff_plan(&plan)?;
    Ok(connection.log_staff(done, plan.contract, None))
}

/// Gives the member of staff `uid` the job `job` (a contract code) at his club, and logs it.
#[tauri::command(async)]
fn change_staff_job(
    state: State<'_, AppState>,
    uid: u32,
    job: u8,
    team: Option<usize>,
) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let plan = connection.plan_staff_job(uid, job, team)?;
    let done = connection.session.apply_staff_plan(&plan)?;
    Ok(connection.log_staff(done, None, None))
}

/// Checks that the member of staff `uid` can be released from his club, and names it; the error says why he cannot.
/// Nothing is written.
#[tauri::command(async)]
fn plan_staff_release(state: State<'_, AppState>, uid: u32) -> Result<ClubName, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let plan = connection.plan_staff_release(uid)?;
    Ok(ClubName { uid: plan.from_club, name: connection.club_name(plan.from_club) })
}

/// Releases the member of staff `uid` from his club, worked out again from the game as it is now, and logs it: he has
/// no club and no contract then, as the game's own staff without a club have none (see `Session::plan_staff_release`).
/// One undo puts him back on his contract.
#[tauri::command(async)]
fn release_staff(state: State<'_, AppState>, uid: u32) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let plan = connection.plan_staff_release(uid)?;
    let done = connection.session.apply_staff_plan(&plan)?;
    Ok(connection.log_staff(done, None, None))
}

/// The staff of the club `club` as the lists have them, the human manager first and then the best, each with why
/// Release all staff would leave him at the club: the human manager, the board, a player-coach, ... (none for one it
/// releases). Off the window's thread: each is checked as his release would be.
#[tauri::command]
async fn club_staff(app: tauri::AppHandle, club: u32) -> Result<Vec<ClubStaffRow>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<ClubStaffRow>, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        Ok(connection
            .staff
            .iter()
            .filter(|member| member.club_uid == Some(club))
            .map(|member| ClubStaffRow {
                member: member.clone(),
                stays: connection.session.plan_staff_release(member).err().map(|err| connection.with_names(err.into())),
            })
            .collect())
    })
    .await?
}

/// Whether a release refused for `err` leaves the member of staff at his club for good, as Release all staff leaves
/// the human manager, the board, a player-coach and one his club points at in another way: not a failure to report.
fn stays_at_club(err: &MoveError) -> bool {
    matches!(err, MoveError::You | MoveError::UnusualJob { .. } | MoveError::PlayerCoach | MoveError::StaffRole)
}

/// Releases every member of staff of the club `club` that can be released, one after another, each worked out from the
/// game as the release before left it: the human manager, the board and those `stays_at_club` keeps stay. Logged as
/// one batch, which `undo_batch` undoes, the last one first; a release that fails is reported and the others go on.
/// Off the window's thread, as a club may have seventy.
#[tauri::command]
async fn release_club_staff(app: tauri::AppHandle, club: u32) -> Result<MassReport, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<MassReport, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
        // A release changes the club's lists: refused once, not once for every member of staff.
        if let Some(lock) = connection.session.structure_lock() {
            return Err(MoveError::Locked(lock).into());
        }
        let members: Vec<u32> =
            connection.staff.iter().filter(|member| member.club_uid == Some(club)).map(|member| member.uid).collect();
        Ok(connection.staff_batch(members, |session, member| session.plan_staff_release(member), stays_at_club))
    })
    .await?
}

/// Whether a move of a club's whole staff leaves a member of staff refused for `err` at his club, as `stays_at_club`
/// does for Release all staff, and a director of football or a manager whose place at the new club is taken, or is the
/// human manager's: not a failure to report.
fn stays_on_move(err: &MoveError) -> bool {
    stays_at_club(err)
        || matches!(err, MoveError::DirectorTaken { .. } | MoveError::ManagerTaken { .. } | MoveError::YourClub)
}

/// Who takes the new club's places for a director of football and for a manager as a whole staff moves there, one after
/// another: once one of them takes a place, the next one for it is refused, as the game will refuse him by then.
#[derive(Default)]
struct PlacesTaken {
    director: Option<u32>,
    manager: Option<u32>,
}

impl PlacesTaken {
    /// Refuses `plan` where it puts its member of staff into a place that one before him takes; else notes him there.
    fn take(&mut self, plan: &StaffPlan) -> Result<(), MoveError> {
        let (place, taken): (_, fn(u32) -> MoveError) = match plan.job.1 {
            DIRECTOR_OF_FOOTBALL => (&mut self.director, |uid| MoveError::DirectorTaken { uid }),
            MANAGER => (&mut self.manager, |uid| MoveError::ManagerTaken { uid }),
            _ => return Ok(()),
        };
        match *place {
            Some(uid) => Err(taken(uid)),
            None => {
                *place = Some(plan.member);
                Ok(())
            }
        }
    }
}

/// The staff of the club `club` as moving all of them to the club `to` would leave them, in the order the move takes
/// them: each with why he would stay at his club (none for one who moves). Each is worked out from the game as it is
/// now, but for the places for a director of football and a manager at the new club: one that one of them takes is
/// taken for those after him. Refused as a whole for the same club, or a men's and a women's club. Nothing is written.
/// Off the window's thread, as `club_staff`.
#[tauri::command]
async fn plan_club_staff_move(app: tauri::AppHandle, club: u32, to: u32) -> Result<Vec<ClubStaffRow>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<ClubStaffRow>, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let (joining, members) = connection.staff_move_all(club, to)?;
        let mut places = PlacesTaken::default();
        Ok(members
            .into_iter()
            .filter_map(|uid| connection.staff.get(uid))
            .map(|member| {
                let planned = connection.session.plan_staff_move(member, &joining, None);
                let stays = planned.and_then(|plan| places.take(&plan)).err();
                ClubStaffRow { member: member.clone(), stays: stays.map(|err| connection.with_names(err.into())) }
            })
            .collect())
    })
    .await?
}

/// Moves every member of staff of the club `club` that can be moved to the club `to`, each in his own job and on his
/// contract, one after another in the order `plan_club_staff_move` lists them, each worked out from the game as the
/// move before left it: those `stays_on_move` keeps stay. Logged as one batch, which `undo_batch` undoes, the last one
/// first; a move that fails is reported and the others go on. Off the window's thread, as a club may have seventy.
#[tauri::command]
async fn move_club_staff(app: tauri::AppHandle, club: u32, to: u32) -> Result<MassReport, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<MassReport, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        // A move changes the clubs' lists: refused once, not once for every member of staff.
        if let Some(lock) = connection.session.structure_lock() {
            return Err(MoveError::Locked(lock).into());
        }
        let (joining, members) = connection.staff_move_all(club, to)?;
        let plan = |session: &Session, member: &StaffSummary| session.plan_staff_move(member, &joining, None);
        Ok(connection.staff_batch(members, plan, stays_on_move))
    })
    .await?
}

/// The jobs `change_staff_job` gives, and a move or a signing of staff can, by contract code: in the game connected
/// to, those its layout places (see `Session::staff_jobs`).
#[tauri::command(async)]
fn staff_jobs(state: State<'_, AppState>) -> Result<Vec<u8>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(connection.session.staff_jobs())
}

/// Checks that the players `uid` and `other` can swap clubs, and names the clubs (`from` is
/// the club of `uid`); the error says why they cannot. Nothing is written.
#[tauri::command(async)]
fn plan_club_swap(state: State<'_, AppState>, uid: u32, other: u32) -> Result<MovePreview, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let plan = connection.plan_swap(uid, other)?;
    let name = |uid: u32| ClubName { uid, name: connection.club_name(uid) };
    Ok(MovePreview {
        from: Some(name(plan.from_club)),
        to: name(plan.to_club),
        fee: None,
        contract: None,
        staff_contract: None,
    })
}

/// Swaps the clubs of the players `uid` and `other`, worked out again from the game as it is
/// now; each keeps his contract's terms. Logged as one change of `uid`'s club. Off the
/// window's thread, as a move.
#[tauri::command]
async fn swap_players(app: tauri::AppHandle, uid: u32, other: u32) -> Result<LoggedChange, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<LoggedChange, Failure> {
        let state = app.state::<AppState>();
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        let plan = connection.plan_swap(uid, other)?;
        let done = connection.session.apply_club_move(&plan)?;
        Ok(connection.log_move(done, MoveTerms::default(), Vec::new(), None))
    })
    .await?
}

/// Heals every current injury of the player `uid`, as the game does when he gets over them,
/// and logs it as one change of his `injuries` to none.
#[tauri::command(async)]
fn heal_player(state: State<'_, AppState>, uid: u32) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let plan = connection.session.plan_heal(player)?;
    let done = connection.session.apply_heal(&plan)?;
    Ok(connection.log_heal(done, None))
}

/// Lifts every current ban of the player `uid`, as the game does once he has served them, and
/// logs it as one change of his `bans` to none.
#[tauri::command(async)]
fn lift_bans(state: State<'_, AppState>, uid: u32) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let plan = connection.session.plan_lift_bans(player)?;
    let done = connection.session.apply_lift_bans(&plan)?;
    Ok(connection.log_lift(done, None))
}

/// Keeps the player `uid` from retiring: the retirement the game has planned for him is taken out of its plans, and he
/// gets the trait "Will play football as long as possible" in place of "Will retire at top". Logged as one change of
/// his `retirement` to none, and undone as one.
#[tauri::command(async)]
fn keep_playing(state: State<'_, AppState>, uid: u32) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let plan = connection.session.plan_keep_playing(player)?;
    let done = connection.session.apply_retirement(&plan)?;
    Ok(connection.log_retirement(done, None))
}

/// Keeps the member of staff `uid` from retiring: the retirement the game has planned for him is taken out of its plans
/// (staff have no trait that keeps them working, so the game may plan one again later). Logged as one change of his
/// `retirement` to none, and undone as one.
#[tauri::command(async)]
fn keep_working(state: State<'_, AppState>, uid: u32) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let member = connection.staff.get(uid).ok_or_else(|| not_found(Entity::Staff, uid))?;
    let plan = connection.session.plan_keep_working(member)?;
    let done = connection.session.apply_retirement(&plan)?;
    Ok(connection.log_staff_retirement(done))
}

/// Points the tie `index` of the player `uid` at the nation `nation` or the club `club` (by UID), and gives a
/// training the homegrown rule `rule`; what is left out stays. Logged and undone like any change.
#[tauri::command(async)]
fn change_tie(
    state: State<'_, AppState>,
    uid: u32,
    index: usize,
    nation: Option<u32>,
    club: Option<u32>,
    rule: Option<u8>,
) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let nation = nation.map(|nation| connection.nation(nation)).transpose()?;
    let club = club.map(|club| connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))).transpose()?;
    let target = nation.as_ref().map(TieTarget::Nation).or(club.map(TieTarget::Club));
    let plan = connection.session.plan_relation_change(player, index, target, rule)?;
    let done = connection.session.apply_relation(&plan)?;
    Ok(connection.log_tie(done))
}

/// Takes the tie `index` of the player `uid` out of his list. Logged and undone like any change.
#[tauri::command(async)]
fn remove_tie(state: State<'_, AppState>, uid: u32, index: usize) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let plan = connection.session.plan_relation_removal(player, index)?;
    let done = connection.session.apply_relation(&plan)?;
    Ok(connection.log_tie(done))
}

/// Gives the player `uid` a tie of `tie` to the nation or club with the UID `target`, under the homegrown rule
/// `rule` for a training: where his list has no room, it is grown (see `relations.rs`). Logged and undone like any
/// change.
#[tauri::command(async)]
fn add_tie(
    state: State<'_, AppState>,
    uid: u32,
    tie: Tie,
    target: u32,
    rule: Option<u8>,
) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let nation;
    let target = if tie == Tie::TrainedAtClub {
        TieTarget::Club(connection.clubs.get(target).ok_or_else(|| not_found(Entity::Club, target))?)
    } else {
        nation = connection.nation(target)?;
        TieTarget::Nation(&nation)
    };
    let plan = connection.session.plan_relation_add(player, tie, target, rule)?;
    let done = connection.session.apply_relation(&plan)?;
    Ok(connection.log_tie(done))
}

/// Gives the clause `index` of the contract of the player `uid` the amount `amount` and the condition `condition`;
/// what is left out stays, and only what the clause has can be changed. Logged and undone like any change.
#[tauri::command(async)]
fn change_clause(
    state: State<'_, AppState>,
    uid: u32,
    index: usize,
    amount: Option<u32>,
    condition: Option<u16>,
) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let plan = connection.session.plan_clause_change(player, index, amount, condition)?;
    let done = connection.session.apply_clause(&plan)?;
    Ok(connection.log_clause(done))
}

/// Takes the clause `index` out of the contract of the player `uid`. Logged and undone like any change.
#[tauri::command(async)]
fn remove_clause(state: State<'_, AppState>, uid: u32, index: usize) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let plan = connection.session.plan_clause_removal(player, index)?;
    let done = connection.session.apply_clause(&plan)?;
    Ok(connection.log_clause(done))
}

/// The name of the stadium the club `club` plays at, with the names it can take in place. Only reads memory.
#[tauri::command(async)]
fn stadium_name(state: State<'_, AppState>, club: u32) -> Result<StadiumName, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let found = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
    Ok(connection.session.stadium_name(found)?)
}

/// Renames the stadium the club `club` plays at to `name`: over the old name where it fits its block, in a string of the
/// editor's own otherwise (see `stadium_name.rs`). Logged and undone like any change. The game keeps no stadium names in
/// its saves, so the app remembers the name for this save and gives it again whenever the game gives the stadium its
/// own back, for as long as it is open (see `Connection::hold_stadiums`).
#[tauri::command(async)]
fn rename_stadium(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    club: u32,
    name: String,
) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let found = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
    let plan = connection.session.plan_stadium_rename(found, &name)?;
    let done = connection.session.apply_stadium_rename(&plan)?;
    let (from, to) = (done.from.clone(), done.to.clone());
    let logged = connection.log_stadium(done);
    connection.hold_stadium_name(file.0.as_deref(), club, &to, &from);
    Ok(logged)
}

/// The names of the player `uid` as stored, and how many new names the game's tables of names take (see `names.rs`).
/// Only reads memory.
#[tauri::command(async)]
fn player_names(state: State<'_, AppState>, uid: u32) -> Result<PersonNames, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    Ok(connection.session.player_names(player)?)
}

/// Gives the player `uid` the name `name` of kind `kind` (his first, last, common or full name), or with none takes his
/// common or full name away, as the game names a person it makes (see `names.rs`). Logged and undone like any change.
/// The game keeps people's names in its saves, so the name stays once the game is saved.
#[tauri::command(async)]
fn rename_player(
    state: State<'_, AppState>,
    uid: u32,
    kind: NameKind,
    name: Option<String>,
) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let plan = connection.session.plan_player_name(player, kind, name.as_deref())?;
    let done = connection.session.apply_name_change(&plan)?;
    connection.renamed_player(uid);
    Ok(connection.log_name(done, Entity::Player))
}

/// The names of the member of staff `uid` as stored, and how many new names the game's tables of names take (see
/// `names.rs`). Only reads memory.
#[tauri::command(async)]
fn staff_names(state: State<'_, AppState>, uid: u32) -> Result<PersonNames, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let member = connection.staff.get(uid).ok_or_else(|| not_found(Entity::Staff, uid))?;
    Ok(connection.session.staff_names(member)?)
}

/// Gives the member of staff `uid` the name `name` of kind `kind` (his first, last, common or full name), or with none
/// takes his common or full name away, as the game names a person it makes (see `names.rs`). Logged and undone like any
/// change. The game keeps people's names in its saves, so the name stays once the game is saved.
#[tauri::command(async)]
fn rename_staff(
    state: State<'_, AppState>,
    uid: u32,
    kind: NameKind,
    name: Option<String>,
) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let member = connection.staff.get(uid).ok_or_else(|| not_found(Entity::Staff, uid))?;
    let plan = connection.session.plan_staff_name(member, kind, name.as_deref())?;
    let done = connection.session.apply_name_change(&plan)?;
    connection.renamed_staff(uid);
    Ok(connection.log_name(done, Entity::Staff))
}

/// Gives the contract of the player `uid`, which has none, a release clause of `amount` pounds, where its list has
/// room. Logged and undone like any change.
#[tauri::command(async)]
fn add_release_clause(state: State<'_, AppState>, uid: u32, amount: u32) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let plan = connection.session.plan_release_clause(player, amount)?;
    let done = connection.session.apply_clause(&plan)?;
    Ok(connection.log_clause(done))
}

/// The homegrown rules `change_tie` and `add_tie` write, by the game's code.
#[tauri::command(async)]
fn homegrown_rules() -> Vec<u8> {
    HOMEGROWN_RULES.to_vec()
}

/// What the Scouting tab starts from: the human manager's club, its money, its senior squad line by line with the
/// players a scout would let go, and the positions and roles a recommendation can be asked for.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ScoutingOverview {
    club: ClubSummary,
    /// Pounds; a week for the wages. The wage budget is the most the club's wages may come to.
    transfer_budget: Option<i64>,
    wage_budget: Option<i64>,
    /// What the club can still add to its wage bill a week: the wage budget the game has left.
    wage_room: Option<i64>,
    report: SquadReport,
    positions: &'static [ScoutPosition],
    roles: &'static [Role],
}

/// The human manager's club for scouting: the first club a human manager runs.
fn scouting_club(connection: &Connection) -> Result<&ClubSummary, Failure> {
    let uid = connection
        .human_clubs
        .first()
        .copied()
        .ok_or_else(|| Failure::new("scout.noClub", "Your manager has no club to scout for"))?;
    connection.clubs.get(uid).ok_or_else(|| not_found(Entity::Club, uid))
}

/// The club as a buyer: its transfer budget, wage budget and wage spending, pounds, when its finances can be read.
fn scouting_buyer<'a>(connection: &'a Connection, club: &'a ClubSummary) -> Result<Buyer<'a>, Failure> {
    let finances = connection.session.club_details(club)?.and_then(|details| details.finances);
    Ok(Buyer::new(club, finances))
}

/// The Scouting tab's overview, read now. Only reads memory, in well under a second.
#[tauri::command(async)]
fn scouting_overview(state: State<'_, AppState>) -> Result<ScoutingOverview, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let club = scouting_club(connection)?;
    let buyer = scouting_buyer(connection, club)?;
    let report = connection.session.squad_report(club, &connection.players)?;
    Ok(ScoutingOverview {
        club: club.clone(),
        transfer_budget: buyer.transfer_budget,
        wage_budget: buyer.wage_budget,
        wage_room: buyer.wage_room(),
        report,
        positions: SCOUT_POSITIONS,
        roles: ROLES,
    })
}

/// Players a scout would recommend for the position `request` describes, for the human manager's club, each with what
/// he would add to the best eleven for the tactic its first team plays, where that tactic can be read (the injured and
/// the banned left out of the squad); without it the suggestions carry no gain. Only reads memory.
#[tauri::command(async)]
fn scouting_suggest(state: State<'_, AppState>, request: ScoutRequest) -> Result<Scouted, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let club = scouting_club(connection)?;
    let buyer = scouting_buyer(connection, club)?;
    let session = &connection.session;
    let slots = session.team_slots(club, 0).ok().flatten();
    let squad = slots.as_ref().and_then(|_| session.eleven_squad(club, 0, &connection.players, false).ok());
    let eleven = slots
        .as_deref()
        .zip(squad.as_ref())
        .map(|(slots, squad)| fmlibre_core::ElevenOf { slots, squad: &squad.squad });
    let (players, clubs, humans) = (&connection.players, &connection.clubs, &connection.human_clubs);
    Ok(session.scout(&request, &buyer, players, clubs, humans, eleven)?)
}

/// What `best_eleven` answers: the club, the places of its first team's tactic with their first and second choices,
/// the first choices' total fit, and the players left out as injured or banned.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct BestElevenAnswer {
    club: ClubSummary,
    #[serde(flatten)]
    eleven: fmlibre_core::BestEleven,
    left_out: Vec<fmlibre_core::Unavailable>,
}

/// The best eleven of the human manager's club for the tactic its first team plays, read through the game's tactics
/// manager (no pass over memory): the squad is the team's players who play for it, the injured and the banned left out
/// unless `with_unavailable`. Fails with `scouting.noTactic` where the tactic cannot be read. Only reads memory.
#[tauri::command(async)]
fn best_eleven(state: State<'_, AppState>, with_unavailable: bool) -> Result<BestElevenAnswer, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let club = scouting_club(connection)?;
    let slots = connection
        .session
        .team_slots(club, 0)?
        .ok_or_else(|| Failure::new("scouting.noTactic", "The game has no tactic for this team."))?;
    let squad = connection.session.eleven_squad(club, 0, &connection.players, with_unavailable)?;
    Ok(BestElevenAnswer {
        club: club.clone(),
        eleven: fmlibre_core::best_eleven(&slots, &squad.squad),
        left_out: squad.left_out,
    })
}

/// The players of one list of opportunities (contracts running out, release clauses below a player's value, unhappy
/// players, clubs in the red, the transfer and loan lists, wonderkids) for the human manager's club, and how many every
/// list holds. Only reads memory.
#[tauri::command(async)]
fn scouting_opportunities(
    state: State<'_, AppState>,
    request: fmlibre_core::OpportunityRequest,
) -> Result<fmlibre_core::Opportunities, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let club = scouting_club(connection)?;
    let buyer = scouting_buyer(connection, club)?;
    let (players, clubs, humans) = (&connection.players, &connection.clubs, &connection.human_clubs);
    Ok(connection.session.opportunities(&request, &buyer, players, clubs, humans)?)
}

/// Players like the player `request.uid` at a position, most alike first, as signings for the human manager's club.
/// Only reads memory.
#[tauri::command(async)]
fn scouting_similar(
    state: State<'_, AppState>,
    request: fmlibre_core::SimilarRequest,
) -> Result<fmlibre_core::Similar, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let club = scouting_club(connection)?;
    let buyer = scouting_buyer(connection, club)?;
    let reference = connection.players.get(request.uid).ok_or_else(|| not_found(Entity::Player, request.uid))?;
    let (players, clubs, humans) = (&connection.players, &connection.clubs, &connection.human_clubs);
    Ok(connection.session.similar(reference, &request, &buyer, players, clubs, humans)?)
}

/// How well the player `uid` fits every role of a line he can play (see `fmlibre_core::role_fit`): the Role fit section
/// of his profile's Tactics tab. Only reads what the list holds of him.
#[tauri::command(async)]
fn role_fit(state: State<'_, AppState>, uid: u32) -> Result<Vec<fmlibre_core::RoleFit>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    Ok(fmlibre_core::role_fit(player))
}

/// The youth intakes of the club `club`, or of the human manager's club when none is given: the players the game made
/// who began their careers there, by the day they joined it, the newest first. Only reads memory.
#[tauri::command(async)]
fn youth_intakes(state: State<'_, AppState>, club: Option<u32>) -> Result<fmlibre_core::YouthIntakes, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let club = match club {
        Some(uid) => connection.clubs.get(uid).ok_or_else(|| not_found(Entity::Club, uid))?,
        None => scouting_club(connection)?,
    };
    Ok(connection.session.youth_intakes(club, &connection.players)?)
}

/// The cities the players of the save were born in, each once, by name: what a player's city of birth can be set to.
/// Only reads memory.
#[tauri::command(async)]
fn birth_cities(state: State<'_, AppState>) -> Result<Vec<fmlibre_core::City>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    Ok(connection.session.birth_cities(connection.players.iter()))
}

/// The headers of `save_scout_report`: the UID of the player the report is about, and what the body is, "png" or
/// "pdf".
const REPORT_PLAYER_HEADER: &str = "x-fmlibre-player";
const REPORT_FORMAT_HEADER: &str = "x-fmlibre-format";

/// A player's name as part of a file name: its letters and digits in lower case, words joined by dashes.
fn file_slug(name: &str) -> String {
    let words: Vec<String> =
        name.split(|c: char| !c.is_alphanumeric()).filter(|word| !word.is_empty()).map(str::to_lowercase).collect();
    words.join("-")
}

/// Saves the scout report the request's body holds, a PNG picture or a PDF (as the `x-fmlibre-format` header says), to
/// a new file in the exports folder, named after the player whose UID the `x-fmlibre-player` header gives and the
/// in-game date ("scout-report-arda-güler-2027-01-02.png").
#[tauri::command(async)]
fn save_scout_report(app: tauri::AppHandle, request: tauri::ipc::Request<'_>) -> Result<ExportReport, Failure> {
    let header = |name: &str| request.headers().get(name).and_then(|value| value.to_str().ok());
    let (extension, signature): (&str, &[u8]) = match header(REPORT_FORMAT_HEADER) {
        Some("pdf") => ("pdf", b"%PDF-"),
        _ => ("png", b"\x89PNG\r\n\x1a\n"),
    };
    let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else {
        return Err(Failure::new("export.failed", "The report came without its file.").with("reason", "no file"));
    };
    if !bytes.starts_with(signature) {
        let reason = format!("not a {}", extension.to_uppercase());
        return Err(Failure::new("export.failed", format!("The report is {reason}.")).with("reason", reason));
    }
    let uid = header(REPORT_PLAYER_HEADER).and_then(|value| value.parse::<u32>().ok());
    let folder = app.state::<ExportsFolder>().0.clone();
    let folder = folder.ok_or_else(|| Failure::new("export.noFolder", "There is no folder to export to."))?;
    let (name, date) = {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let name = uid.and_then(|uid| connection.players.get(uid)).map(|player| file_slug(&player.name));
        (name.filter(|name| !name.is_empty()).unwrap_or_else(|| "player".to_owned()), connection.session.game_date())
    };
    let failed = |err: std::io::Error| export_failure(&folder, err);
    std::fs::create_dir_all(&folder).map_err(failed)?;
    let (path, mut file) =
        new_export_file(&folder, &format!("scout-report-{name}"), date, extension).map_err(failed)?;
    std::io::Write::write_all(&mut file, bytes).map_err(failed)?;
    let file = path.file_name().map(|name| name.to_string_lossy().into_owned()).unwrap_or_default();
    Ok(ExportReport { path, file, folder, count: 1, skipped: 0 })
}

/// The teams of the club `uid`, the senior team first, with their players: each one's list
/// row and the live values a squad screen shows, read now. After its own teams come those of other clubs it runs: a
/// B team is a club of its own to the game (1. FC Nürnberg II), and is read, and written, as that club's team. Off
/// the window's thread, as in `player_details`.
#[tauri::command]
async fn club_squads(app: tauri::AppHandle, uid: u32) -> Result<Vec<TeamView>, Failure> {
    tauri::async_runtime::spawn_blocking(move || -> Result<Vec<TeamView>, Failure> {
        let state = app.state::<AppState>();
        let guard = state.lock()?;
        let connection = guard.as_ref().ok_or_else(not_connected)?;
        let club = connection.clubs.get(uid).ok_or_else(|| not_found(Entity::Club, uid))?;
        let session = &connection.session;
        // The club's own teams, then the teams of other clubs it runs (its B team), each read as a team of its own club.
        let mut teams: Vec<(&ClubSummary, fmlibre_core::ClubTeam)> =
            session.club_teams(club, &connection.players)?.into_iter().map(|team| (club, team)).collect();
        for link in session.linked_teams(club, &connection.clubs) {
            // One that cannot be read is left out: the club's own teams are shown all the same.
            if let Ok(team) = session.club_team_at(link.club, link.index, &connection.players) {
                teams.push((link.club, team));
            }
        }
        // Cohesion is shown only where the lists checked out: a build that moved them would read other bytes. So is how
        // well the players know the tactic.
        let cohesion_read = connection.session.health().passed(Check::Cohesion);
        let tactics_read = connection.session.health().passed(Check::Tactics);
        // Who each club's players hold reasons to be unhappy about, across its teams.
        let owners: BTreeSet<u32> = teams.iter().map(|(owner, _)| owner.uid).collect();
        let concerned: HashMap<u32, HashMap<u32, usize>> = owners
            .into_iter()
            .map(|owner| {
                let members: BTreeSet<u32> = teams
                    .iter()
                    .filter(|(of, _)| of.uid == owner)
                    .flat_map(|(_, team)| team.players.iter().map(|member| member.uid))
                    .collect();
                let members: Vec<&PlayerSummary> =
                    members.iter().filter_map(|&uid| connection.players.get(uid)).collect();
                (owner, session.concerned_teammates(&members))
            })
            .collect();
        let human = |club: u32| connection.human_clubs.contains(&club);
        Ok(teams
            .into_iter()
            .map(|(club, team)| {
                let known = tactics_read
                    .then(|| connection.session.team_familiarity(club, team.index, &connection.players).ok().flatten())
                    .flatten()
                    .unwrap_or_default();
                let linked = club.uid != uid;
                let concerned = concerned.get(&club.uid);
                TeamView {
                    club_uid: club.uid,
                    linked_club: linked.then(|| club.short_name.clone().unwrap_or_else(|| club.name.clone())),
                    index: team.index,
                    kind: team.kind,
                    age_limit: team.age_limit,
                    captain: team.captain,
                    vice_captain: team.vice_captain,
                    // A linked team is the user's own when its parent club is.
                    human_club: human(club.uid) || human(uid),
                    players: team
                        .players
                        .into_iter()
                        .filter_map(|member| {
                            let player = connection.players.get(member.uid)?.clone();
                            let cohesion = cohesion_read
                                .then(|| connection.session.cohesion(&player, club).ok().flatten())
                                .flatten();
                            let familiarity = known.get(&member.uid);
                            Some(SquadRow {
                                player,
                                plays_here: member.plays_here,
                                loan: member.loan,
                                condition: member.condition,
                                match_sharpness: member.match_sharpness,
                                jadedness: member.jadedness,
                                morale: member.morale,
                                cohesion,
                                tactics: familiarity.map(|f| f.overall),
                                trains: familiarity.is_some_and(|f| f.trains),
                                concerned_teammates: concerned.and_then(|by| by.get(&member.uid)).copied().unwrap_or(0),
                                injuries: member.injuries,
                                bans: member.bans,
                                attributes_frozen: connection.frozen.attributes.contains_key(&member.uid),
                                fitness_frozen: connection.frozen.fitness.contains_key(&member.uid),
                                positions_frozen: connection.frozen.positions.contains_key(&member.uid),
                                boosted: connection.frozen.boosted(member.uid),
                                development_speed: connection
                                    .frozen
                                    .development
                                    .get(&member.uid)
                                    .map(|pace| pace.per_month),
                            })
                        })
                        .collect(),
                }
            })
            .collect())
    })
    .await?
}

/// Makes the player `uid` the captain or vice-captain of the team `team` of the club `club`;
/// he must play for that team. When he held the other role, the two captains swap.
#[tauri::command(async)]
fn set_captain(
    state: State<'_, AppState>,
    club: u32,
    team: usize,
    role: CaptainRole,
    uid: u32,
) -> Result<LoggedChange, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let summary = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let plan = connection.session.plan_captain(summary, team, role, player, &connection.players)?;
    if plan.writes() == 0 {
        return Err(Failure::new("captain.unchanged", "The player holds that role already."));
    }
    let done = connection.session.apply_captain(&plan)?;
    Ok(connection.log_captain(done))
}

/// Does `action` to every player the team of kind `kind` (the senior team when none is asked for) of the national team
/// `uid` lists, read now, as `team_action` does for a club's team: Heal all, Lift all bans, Inspire all, Refresh all,
/// Max attributes, or Team at its best, which for a national team is `NATIONAL_AT_ITS_BEST` (cohesion and tactics are
/// a club's). Every other action is refused. The changes are logged as one batch, which `undo_batch` undoes.
#[tauri::command(async)]
fn national_team_action(
    state: State<'_, AppState>,
    uid: u32,
    action: TeamAction,
    kind: Option<u8>,
) -> Result<TeamReport, Failure> {
    if !matches!(
        action,
        TeamAction::Heal
            | TeamAction::LiftBans
            | TeamAction::Inspire
            | TeamAction::Refresh
            | TeamAction::MaxAttributes
            | TeamAction::AtItsBest
    ) {
        return Err(Failure::new("national.action", "A national team has no such action."));
    }
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let members = national_members(connection, uid, kind)?;
    let batch = connection.fresh_id();
    match action {
        TeamAction::AtItsBest => Ok(run_steps(connection, None, &members, batch, &NATIONAL_AT_ITS_BEST)),
        _ => act_on_players(connection, &members, action, batch).map(TeamReport::from),
    }
}

/// The players the team of kind `kind` (the senior team when none is asked for) of the national team `uid` lists now.
fn national_members(connection: &Connection, uid: u32, kind: Option<u8>) -> Result<Vec<SquadMember>, Failure> {
    let team = national_teams_of(connection)?.get(uid).ok_or_else(|| not_found(Entity::NationalTeam, uid))?;
    Ok(connection.session.national_squad(team, kind.unwrap_or(SENIOR_KIND), &connection.players)?.players)
}

/// Freezes what `freeze` names for every player the team of kind `kind` (the senior team when none is asked for) of
/// the national team `uid` lists now, or unfreezes it, as `freeze_team` does for a club's team. The app remembers it
/// for this save.
#[tauri::command(async)]
fn freeze_national_team(
    state: State<'_, AppState>,
    file: State<'_, FrozenFile>,
    uid: u32,
    kind: Option<u8>,
    freeze: FreezeKind,
    frozen: bool,
) -> Result<TeamFreeze, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let members: Vec<u32> = national_members(connection, uid, kind)?.iter().map(|member| member.uid).collect();
    connection.set_frozen(file.0.as_deref(), freeze, &members, frozen)
}

/// Does `action` to every player of the team `team` of the club `club`, read now: those out
/// on loan too. The changes are logged as one batch, which `undo_batch` undoes.
#[tauri::command(async)]
fn team_action(state: State<'_, AppState>, club: u32, team: usize, action: TeamAction) -> Result<TeamReport, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    // A copy, for the log can be written while it is in use.
    let summary = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?.clone();
    let members = connection
        .session
        .club_teams(&summary, &connection.players)?
        .into_iter()
        .find(|found| found.index == team)
        .ok_or(MoveError::NoTeam { index: team })?
        .players;
    let batch = connection.fresh_id();
    match action {
        TeamAction::MaxCohesion | TeamAction::MinCohesion => {
            Ok(set_cohesion(connection, &summary, &members, batch, action == TeamAction::MaxCohesion).0.into())
        }
        TeamAction::MaxTactics | TeamAction::MinTactics => {
            let report = set_tactics(connection, &summary, team, batch, action == TeamAction::MaxTactics)?;
            Ok(report.unwrap_or(MassReport { batch, applied: 0, failed: Vec::new() }).into())
        }
        TeamAction::AtItsBest => Ok(run_steps(connection, Some((&summary, team)), &members, batch, &AT_ITS_BEST)),
        TeamAction::Destroy => Ok(run_steps(connection, Some((&summary, team)), &members, batch, &DESTROY)),
        _ => act_on_players(connection, &members, action, batch).map(TeamReport::from),
    }
}

/// Team at its best or Destroy: every one of `steps` under the one batch `batch`, so one Undo takes them all back. A
/// step that cannot run (nobody injured, a lock, a part of the game this version has not been checked for, a team whose
/// tactic no human picks) is left out and named, and the others still run. `club` is the club and the index of its team
/// that cohesion and tactics need; none for a national team, which has neither.
fn run_steps(
    connection: &mut Connection,
    club: Option<(&ClubSummary, usize)>,
    members: &[SquadMember],
    batch: u32,
    steps: &[TeamAction],
) -> TeamReport {
    let mut done = TeamReport::from(MassReport { batch, applied: 0, failed: Vec::new() });
    for &action in steps {
        let ran = match (action, club) {
            (TeamAction::Heal, _) if !members.iter().any(|member| member.injuries > 0) => {
                Err(Failure::new("team.nobodyInjured", "nobody in the team is injured"))
            }
            (TeamAction::MaxCohesion | TeamAction::MinCohesion, Some((summary, _))) => {
                match set_cohesion(connection, summary, members, batch, action == TeamAction::MaxCohesion) {
                    (report, true) => Ok(report),
                    (_, false) => Err(Failure::new(
                        "team.noCohesion",
                        "no player of the team has an entry for cohesion with the club that the editor can read",
                    )),
                }
            }
            (TeamAction::MaxTactics | TeamAction::MinTactics, Some((summary, team))) => {
                set_tactics(connection, summary, team, batch, action == TeamAction::MaxTactics).and_then(|report| {
                    report.ok_or_else(|| {
                        Failure::new("team.noTactics", "the editor cannot read how well the team knows its tactic")
                    })
                })
            }
            _ => act_on_players(connection, members, action, batch),
        };
        match ran {
            Ok(report) => {
                done.report.applied += report.applied;
                done.report.failed.extend(report.failed);
            }
            Err(reason) => done.skipped.push(SkippedStep { action, reason }),
        }
    }
    done
}

/// Cohesion with the club at its best, 100, or with `best` false at its least, 1, for every one of `members` who has an
/// entry for the club, logged under `batch`: one is added nowhere, and the app counts those without one. One there
/// already, or past it, is left as it is. The game shows the team's cohesion on its Dynamics page once it moves on.
/// Also says whether any of them has an entry the editor could read.
fn set_cohesion(
    connection: &mut Connection,
    summary: &ClubSummary,
    members: &[SquadMember],
    batch: u32,
    best: bool,
) -> (MassReport, bool) {
    let (least, most) = COHESION_RANGE;
    let value = if best { most } else { least };
    let mut report = MassReport { batch, applied: 0, failed: Vec::new() };
    let mut read = false;
    for member in members {
        let Some(player) = connection.players.get(member.uid) else {
            continue;
        };
        let name = player.name.clone();
        let planned = connection.session.plan_cohesion(player, summary, value);
        read |= matches!(planned, Ok(Some(_)));
        let set = match planned {
            Ok(Some(plan)) if (best && plan.before >= value) || (!best && plan.before <= value) => continue,
            Ok(Some(plan)) => connection.session.apply_cohesion(&plan),
            Ok(None) => continue,
            Err(err) => Err(err),
        };
        match set {
            Ok(done) => {
                connection.log_cohesion(done, Some(batch));
                report.applied += 1;
            }
            Err(err) => report.failed.push(MassFailure {
                uid: member.uid,
                name,
                field: "cohesion".to_owned(),
                error: err.into(),
            }),
        }
    }
    (report, read)
}

/// Sets the tactical familiarity of the team `team` of the club `club` to `percent` (10..=100; 0 is Min tactics).
#[tauri::command(async)]
fn set_team_tactics(state: State<'_, AppState>, club: u32, team: usize, percent: u8) -> Result<TeamReport, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let summary = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?.clone();
    let batch = connection.fresh_id();
    let report = set_custom_tactics(connection, &summary, team, batch, percent)?;
    Ok(report.unwrap_or(MassReport { batch, applied: 0, failed: Vec::new() }).into())
}

/// The tactic the human manager plays with the team at `team` of the club known at its best, or with `best` false at
/// its least, logged under `batch`: each player's record and history of training (see `familiarity.rs`). One the game
/// keeps no history for has his record written; the app counts them. None where the editor cannot read the team's
/// familiarity with its tactic, as for a team whose tactic no human picks.
fn set_tactics(
    connection: &mut Connection,
    summary: &ClubSummary,
    team: usize,
    batch: u32,
    best: bool,
) -> Result<Option<MassReport>, Failure> {
    set_custom_tactics(connection, summary, team, batch, if best { 100 } else { 0 })
}

/// Sets the tactical familiarity of `summary`'s `team` to `percent` (10..=100; 0 is Min tactics), logged under `batch`.
fn set_custom_tactics(
    connection: &mut Connection,
    summary: &ClubSummary,
    team: usize,
    batch: u32,
    percent: u8,
) -> Result<Option<MassReport>, Failure> {
    if let Some(lock) = connection.session.tactics_lock().or_else(|| connection.session.structure_lock()) {
        return Err(MoveError::Locked(lock).into());
    }
    let (session, players) = (&connection.session, &connection.players);
    let planned = if percent == 0 {
        session.plan_min_tactics(summary, team, players)?
    } else {
        session.plan_custom_tactics(summary, team, players, percent)?
    };
    let Some(plans) = planned else {
        return Ok(None);
    };
    let mut report = MassReport { batch, applied: 0, failed: Vec::new() };
    for plan in plans.iter().filter(|plan| plan.writes()) {
        let name = connection.player_name(plan.player);
        match connection.session.apply_tactics(plan) {
            Ok(done) => {
                connection.log_tactics(done, Some(batch));
                report.applied += 1;
            }
            Err(err) => report.failed.push(MassFailure {
                uid: plan.player,
                name,
                field: "tactics".to_owned(),
                error: err.into(),
            }),
        }
    }
    Ok(Some(report))
}

/// Does `action` to `members`, the players of one team, logged under `batch`: the actions a club's team and a national
/// team share. Cohesion, tactics, Team at its best and Destroy need the club, and are `team_action`'s own.
fn act_on_players(
    connection: &mut Connection,
    members: &[SquadMember],
    action: TeamAction,
    batch: u32,
) -> Result<MassReport, Failure> {
    // Healing and lifting bans change the players' records: refused once, not once for every player.
    if matches!(action, TeamAction::Heal | TeamAction::LiftBans)
        && let Some(lock) = connection.session.structure_lock()
    {
        return Err(MoveError::Locked(lock).into());
    }
    let values: &[(&str, Operation)] = match action {
        TeamAction::Heal => {
            let mut report = MassReport { batch, applied: 0, failed: Vec::new() };
            for member in members.iter().filter(|member| member.injuries > 0) {
                let Some(player) = connection.players.get(member.uid) else {
                    continue;
                };
                let name = player.name.clone();
                let healed = connection.session.plan_heal(player).and_then(|plan| connection.session.apply_heal(&plan));
                match healed {
                    Ok(done) => {
                        connection.log_heal(done, Some(batch));
                        report.applied += 1;
                    }
                    Err(err) => report.failed.push(MassFailure {
                        uid: member.uid,
                        name,
                        field: "injuries".to_owned(),
                        error: err.into(),
                    }),
                }
            }
            return Ok(report);
        }
        TeamAction::LiftBans => {
            let mut report = MassReport { batch, applied: 0, failed: Vec::new() };
            for member in members.iter().filter(|member| member.bans > 0) {
                let Some(player) = connection.players.get(member.uid) else {
                    continue;
                };
                let name = player.name.clone();
                let lifted = connection
                    .session
                    .plan_lift_bans(player)
                    .and_then(|plan| connection.session.apply_lift_bans(&plan));
                match lifted {
                    Ok(done) => {
                        connection.log_lift(done, Some(batch));
                        report.applied += 1;
                    }
                    Err(err) => report.failed.push(MassFailure {
                        uid: member.uid,
                        name,
                        field: "bans".to_owned(),
                        error: err.into(),
                    }),
                }
            }
            return Ok(report);
        }
        // Morale at its best, and the reasons to be unhappy gone.
        TeamAction::Inspire => {
            &[("morale", Operation::Set { value: 20 }), ("contract.unhappiness", Operation::Set { value: 0 })]
        }
        // Rested as the game rests a player: full energy and sharpness, and jadedness at its least.
        TeamAction::Refresh => &[
            ("condition", Operation::Set { value: 10_000 }),
            ("match_sharpness", Operation::Set { value: 10_000 }),
            ("jadedness", Operation::Set { value: -500 }),
        ],
        TeamAction::Demoralize => &DEMORALIZE,
        TeamAction::Exhaust => &EXHAUST,
        TeamAction::MaxAttributes => &[],
        TeamAction::MaxCohesion
        | TeamAction::MaxTactics
        | TeamAction::AtItsBest
        | TeamAction::MinCohesion
        | TeamAction::MinTactics
        | TeamAction::Destroy => {
            return Err(Failure::new("team.action", "This action needs the club the team belongs to."));
        }
    };
    let targets: Vec<(Target, String)> = members
        .iter()
        .filter_map(|member| connection.players.get(member.uid))
        .map(|player| (player.target(), player.name.clone()))
        .collect();
    let operations = if action == TeamAction::MaxAttributes {
        connection.best_attributes(Entity::Player)
    } else {
        values
            .iter()
            .map(|&(key, operation)| Ok((connection.session.field(Entity::Player, key)?, operation)))
            .collect::<Result<Vec<_>, EditError>>()?
    };
    let plan = connection.session.plan_mass_edit(&targets, &operations)?;
    Ok(connection.write_planned(Entity::Player, plan.planned, batch))
}

/// Adds and/or removes traits for all players in a team of a club.
/// Traits in `add_traits` are set to 1 (if not already 1).
/// Traits in `remove_traits` are set to 0 (if not already 0).
#[tauri::command(async)]
fn batch_traits_team(
    state: State<'_, AppState>,
    club: u32,
    team: usize,
    add_traits: Vec<u8>,
    remove_traits: Vec<u8>,
) -> Result<MassReport, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    if let Some(lock) = connection.session.structure_lock() {
        return Err(MoveError::Locked(lock).into());
    }
    let summary = connection.clubs.get(club).ok_or_else(|| not_found(Entity::Club, club))?.clone();
    let members = connection
        .session
        .club_teams(&summary, &connection.players)?
        .into_iter()
        .find(|found| found.index == team)
        .ok_or(MoveError::NoTeam { index: team })?
        .players;

    let targets: Vec<(Target, String)> = members
        .iter()
        .filter_map(|member| connection.players.get(member.uid))
        .map(|player| (player.target(), player.name.clone()))
        .collect();

    let mut operations = Vec::new();
    for bit in add_traits {
        let field_key = format!("trait.{bit}");
        let field = connection.session.field(Entity::Player, &field_key)?;
        operations.push((field, Operation::Set { value: 1 }));
    }
    for bit in remove_traits {
        let field_key = format!("trait.{bit}");
        let field = connection.session.field(Entity::Player, &field_key)?;
        operations.push((field, Operation::Set { value: 0 }));
    }

    if operations.is_empty() {
        return Ok(MassReport { batch: connection.fresh_id(), applied: 0, failed: Vec::new() });
    }

    let plan = connection.session.plan_mass_edit(&targets, &operations)?;
    let batch = connection.fresh_id();
    Ok(connection.write_planned(Entity::Player, plan.planned, batch))
}

/// Sets every attribute of the player `uid` to its best, as Max attributes does for a team: 20, and 1 for injury
/// proneness and dirtiness. The changes are logged as one batch, which `undo_batch` undoes.
#[tauri::command(async)]
fn max_attributes(state: State<'_, AppState>, uid: u32) -> Result<MassReport, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let player = connection.players.get(uid).ok_or_else(|| not_found(Entity::Player, uid))?;
    let targets = [(player.target(), player.name.clone())];
    let plan = connection.session.plan_mass_edit(&targets, &connection.best_attributes(Entity::Player))?;
    let batch = connection.fresh_id();
    let mut report = connection.write_planned(Entity::Player, plan.planned, batch);
    // An attribute that could not be read is said, not passed over: it is one player, not a team.
    report.failed.extend(plan.skipped.into_iter().map(|skipped| MassFailure {
        uid: skipped.uid,
        name: skipped.name,
        field: skipped.field,
        error: Failure { code: skipped.code, params: skipped.params, message: skipped.reason },
    }));
    Ok(report)
}

/// Sets every attribute of the member of staff `id` to its best (20), as `max_attributes` does for a player. The
/// changes are logged as one batch, which `undo_batch` undoes.
#[tauri::command(async)]
fn max_staff_attributes(state: State<'_, AppState>, id: u32) -> Result<MassReport, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let member = connection.staff.get(id).ok_or_else(|| not_found(Entity::Staff, id))?;
    let targets = [(member.target(), member.name.clone())];
    let plan = connection.session.plan_mass_edit(&targets, &connection.best_attributes(Entity::Staff))?;
    let batch = connection.fresh_id();
    let mut report = connection.write_planned(Entity::Staff, plan.planned, batch);
    // An attribute that could not be read is said, not passed over: it is one member of staff, not a team.
    report.failed.extend(plan.skipped.into_iter().map(|skipped| MassFailure {
        uid: skipped.uid,
        name: skipped.name,
        field: skipped.field,
        error: Failure { code: skipped.code, params: skipped.params, message: skipped.reason },
    }));
    Ok(report)
}

/// The targets a mass edit is for: those of `targets` whose UIDs are in `uids` when it is given (the rows picked or in
/// view in the list), else all of them. The order of `targets` is kept.
fn only_uids(targets: Vec<(Target, String)>, uids: Option<&[u32]>) -> Vec<(Target, String)> {
    match uids {
        None => targets,
        Some(uids) => {
            let wanted: HashSet<u32> = uids.iter().copied().collect();
            targets.into_iter().filter(|(target, _)| wanted.contains(&target.uid)).collect()
        }
    }
}

/// Works out a mass edit: `operations` applied to every player, member of staff or club
/// that `query` and the entity's filter select, from the values the game holds now; with
/// `uids`, only to those of them with these UIDs. Nothing is written; the plan waits for
/// `apply_mass_edit` with the preview's id.
#[tauri::command(async)]
fn plan_mass_edit(
    state: State<'_, AppState>,
    entity: Entity,
    query: String,
    filters: Filters,
    operations: Vec<MassOperation>,
    uids: Option<Vec<u32>>,
) -> Result<MassPreview, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    if operations.is_empty() {
        return Err(Failure::new("mass.noOperations", "Choose at least one field to change."));
    }
    let targets = only_uids(connection.select(entity, &query, filters), uids.as_deref());
    if targets.len() > MASS_LIMIT {
        let message = format!(
            "{} match. Narrow the search or the filters to {MASS_LIMIT} or fewer for a mass edit.",
            targets.len()
        );
        return Err(Failure::new("mass.tooMany", message).with("count", targets.len()).with("limit", MASS_LIMIT));
    }
    let operations = operations
        .into_iter()
        .map(|op| Ok((connection.session.field(entity, &op.field)?, op.operation)))
        .collect::<Result<Vec<_>, EditError>>()?;
    let plan = connection.session.plan_mass_edit(&targets, &operations)?;
    let id = connection.fresh_id();
    let preview = MassPreview {
        id,
        targets: targets.len(),
        unchanged: plan.unchanged,
        changes: plan.planned.len(),
        rows: plan.planned.iter().take(PREVIEW_ROWS).cloned().collect(),
        skipped_count: plan.skipped.len(),
        skipped: plan.skipped.into_iter().take(PREVIEW_ROWS).collect(),
    };
    connection.mass = Some(PendingMass { id, entity, planned: plan.planned });
    Ok(preview)
}

/// Writes the mass edit previewed as `id`, exactly as it was shown: each change only while
/// the game still holds the value it was planned from. The changes are logged as one batch.
#[tauri::command(async)]
fn apply_mass_edit(state: State<'_, AppState>, id: u32) -> Result<MassReport, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let pending = match connection.mass.take() {
        Some(pending) if pending.id == id => pending,
        other => {
            connection.mass = other;
            return Err(Failure::new("mass.outOfDate", "This preview is out of date. Preview the mass edit again."));
        }
    };
    let batch = connection.fresh_id();
    Ok(connection.write_planned(pending.entity, pending.planned, batch))
}

/// What a recipe would do to one player or club, as `plan_recipe` worked it out: every value that changes, from what
/// to what, the values that stay because they are as good already, the ones left alone and why, and the steps on the
/// game's own lists (healing, keeping him from retiring) with the ones that have nothing to do.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct RecipePreview {
    /// What `apply_recipe` takes to write exactly these changes.
    id: u32,
    recipe: &'static str,
    entity: Entity,
    uid: u32,
    name: String,
    /// How many changes Apply logs: one for each value, and one for each step on the game's lists.
    changes: usize,
    rows: Vec<Planned>,
    kept: Vec<fmlibre_core::Kept>,
    skipped: Vec<Skipped>,
    /// How many injuries it heals, where it heals any.
    heals: Option<usize>,
    /// Where it keeps him from retiring: what the game had planned.
    keeps_playing: Option<KeepsPlaying>,
    left: Vec<fmlibre_core::LeftOut>,
}

/// Keeping a player from retiring as a recipe's step: the day the game planned him to retire on, none where it had
/// planned nothing and he only gets the trait "Will play football as long as possible".
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct KeepsPlaying {
    retires: Option<FmDate>,
}

/// The recipes there are, in the order to offer them: each one's key, and whether it is a player's or a club's.
#[tauri::command(async)]
fn recipes() -> &'static [Recipe] {
    RECIPES
}

/// Works out the recipe `recipe` for the player or the club `uid` (as the recipe is for one or the other), from the
/// values the game holds now. Nothing is written; the plan waits for `apply_recipe` with the preview's id.
#[tauri::command(async)]
fn plan_recipe(state: State<'_, AppState>, recipe: String, uid: u32) -> Result<RecipePreview, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let found = fmlibre_core::recipe(&recipe)?;
    let entity = found.entity;
    let plan = match entity {
        Entity::Player => {
            let player = connection.players.get(uid).ok_or_else(|| not_found(entity, uid))?;
            connection.session.plan_recipe(found, Subject::Player(player))?
        }
        Entity::Club => {
            let club = connection.clubs.get(uid).ok_or_else(|| not_found(entity, uid))?;
            connection.session.plan_recipe(found, Subject::Club(club))?
        }
        // Recipes are for players and for clubs.
        _ => return Err(RecipeError::WrongEntity { recipe: found.key, entity }.into()),
    };
    let id = connection.fresh_id();
    let preview = RecipePreview {
        id,
        recipe: found.key,
        entity,
        uid: plan.uid,
        name: plan.name.clone(),
        changes: plan.changes(),
        rows: plan.planned.clone(),
        kept: plan.kept.clone(),
        skipped: plan.skipped.clone(),
        heals: plan.heal.as_ref().map(|heal| heal.injuries),
        keeps_playing: plan.retirement.as_ref().map(|retirement| KeepsPlaying { retires: retirement.date }),
        left: plan.left.clone(),
    };
    connection.recipe = Some(PendingRecipe { id, plan });
    Ok(preview)
}

/// Writes the recipe previewed as `id`, exactly as it was shown: each value only while the game still holds the one it
/// was planned from, and each step on the game's lists only while they are as the plan found them. Everything is
/// logged as one batch, which `undo_batch` takes back.
#[tauri::command(async)]
fn apply_recipe(state: State<'_, AppState>, id: u32) -> Result<MassReport, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    let plan = match connection.recipe.take() {
        Some(pending) if pending.id == id => pending.plan,
        other => {
            connection.recipe = other;
            return Err(Failure::new("recipe.outOfDate", "This preview is out of date. Open the recipe again."));
        }
    };
    let batch = connection.fresh_id();
    // The steps on the game's lists first: keeping him from retiring writes two of his traits, which no value of a
    // recipe is.
    let (mut applied, mut failed) = (0, Vec::new());
    let mut fail = |field: &str, error: Failure| {
        failed.push(MassFailure { uid: plan.uid, name: plan.name.clone(), field: field.to_owned(), error });
    };
    if let Some(heal) = &plan.heal {
        match connection.session.apply_heal(heal) {
            Ok(done) => {
                connection.log_heal(done, Some(batch));
                applied += 1;
            }
            Err(err) => fail("injuries", err.into()),
        }
    }
    if let Some(retirement) = &plan.retirement {
        match connection.session.apply_retirement(retirement) {
            Ok(done) => {
                connection.log_retirement(done, Some(batch));
                applied += 1;
            }
            Err(err) => fail("retirement", err.into()),
        }
    }
    let mut report = connection.write_planned(plan.recipe.entity, plan.planned, batch);
    report.applied += applied;
    failed.append(&mut report.failed);
    report.failed = failed;
    Ok(report)
}

/// Undoes every change of the mass edit `batch` that is not undone yet, newest first.
/// Changes the game has changed since are left as they are and reported. Refused at once
/// while the game has loaded a save since the lists were read, as each undo would be.
#[tauri::command(async)]
fn undo_batch(state: State<'_, AppState>, batch: u32) -> Result<BatchUndo, Failure> {
    let mut guard = state.lock()?;
    let connection = guard.as_mut().ok_or_else(not_connected)?;
    connection.refuse_after_load()?;
    let ids: Vec<usize> = connection
        .log
        .iter()
        .rev()
        .filter(|logged| logged.batch == Some(batch) && logged.undone_at.is_none())
        .map(|logged| logged.id)
        .collect();
    let mut report = BatchUndo { undone: 0, failed: Vec::new() };
    for id in ids {
        match connection.undo(id) {
            Ok(_) => report.undone += 1,
            Err(error) => report.failed.push(BatchUndoFailure { id, error }),
        }
    }
    Ok(report)
}

/// Brings the app's window to the front, restored if it was minimized: what a second copy of the app asks for.
#[cfg(windows)]
fn show_window(app: &tauri::AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default();
    // One copy of the app at a time on Windows: two would each write to the game without knowing what the other wrote,
    // holds frozen or would undo. Starting a second brings the first one's window to the front, and the second quits
    // before it sets anything up, which is why the plugin goes first. A copy started with DATA_FOLDER set is not held
    // back, and holds no one back: the smoke tests start their copies so, beside each other and beside the one the
    // user has open. On macOS, starting a running app brings it to the front by itself.
    #[cfg(windows)]
    let builder = if std::env::var_os(DATA_FOLDER).is_some() {
        builder
    } else {
        builder.plugin(tauri_plugin_single_instance::init(|app, _, _| show_window(app)))
    };
    builder
        // Opens the page of a new release in the browser (see app/src/update.ts).
        .plugin(tauri_plugin_opener::init())
        // Downloads a new version, checks its signature against the key in tauri.conf.json and installs it: the
        // installer on Windows, the app in place of this one on macOS (see self_update.rs).
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState::default())
        .manage(Graphics::default())
        .manage(Background::default())
        .setup(|app| {
            // Reading the packs' config files takes a moment: do it beside the window. FM keeps its user data
            // in the documents folder on Windows and in Application Support on macOS, or somewhere else, which
            // GRAPHICS_FOLDER can name.
            #[cfg(target_os = "macos")]
            let user_data = app.path().data_dir();
            #[cfg(not(target_os = "macos"))]
            let user_data = app.path().document_dir();
            let root = match std::env::var_os(GRAPHICS_FOLDER) {
                Some(folder) => Some(PathBuf::from(folder)),
                None => user_data.ok().map(|folder| GraphicsIndex::default_root(&folder, 27)),
            };
            let data = std::env::var_os(DATA_FOLDER).map(PathBuf::from).or_else(|| app.path().app_data_dir().ok());
            app.manage(DataFolders {
                history: data.as_ref().map(|folder| folder.join(HISTORY_FOLDER)),
                timeline: data.as_ref().map(|folder| folder.join(TIMELINE_FOLDER)),
                careers: data.as_ref().map(|folder| folder.join(careers::CAREERS_FILE)),
                templates: data.as_ref().map(|folder| folder.join(TEMPLATES_FILE)),
            });
            app.manage(FrozenFile(data.map(|folder| folder.join(FROZEN_FILE))));
            let exports = std::env::var_os(EXPORTS_FOLDER)
                .map(PathBuf::from)
                .or_else(|| app.path().document_dir().ok().map(|folder| folder.join("FMLibreEditor").join("Exports")));
            app.manage(ExportsFolder(exports));
            // macOS: after an update, the game is to load the bridge that came with this version.
            bridge::refresh(app.handle());
            // Frozen money, attributes, energy and sharpness: every little while, what the game took is put back. So are
            // boosted attributes, until the day is over and they go back as they were. And on each day of the game's, the
            // players whose development is paced are lifted to their lines.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                loop {
                    std::thread::sleep(FREEZE_EVERY);
                    let state = handle.state::<AppState>();
                    let file = handle.state::<FrozenFile>();
                    if let Ok(mut guard) = state.lock()
                        && let Some(connection) = guard.as_mut()
                        && !connection.frozen.is_empty()
                    {
                        let started = Instant::now();
                        connection.hold_frozen();
                        connection.hold_boosts(file.0.as_deref());
                        connection.hold_development(file.0.as_deref());
                        handle.state::<Background>().hold.note(started.elapsed());
                    }
                }
            });
            let graphics = app.state::<Graphics>().packs.clone();
            std::thread::spawn(move || {
                let index = root.map_or_else(GraphicsIndex::default, |root| GraphicsIndex::scan(&root));
                if let Ok(mut slot) = graphics.lock() {
                    *slot = Some(Arc::new(index));
                }
            });
            // How the players develop: a record every week of the game's time while the app stays connected, not only
            // when it reads the lists. A record reads every player again, which takes a while: beside the connection,
            // so that no question of the window's waits behind it.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                loop {
                    std::thread::sleep(RECORD_CHECK_EVERY);
                    let state = handle.state::<AppState>();
                    let started = Instant::now();
                    let taken = state.read_beside(
                        Connection::record_due,
                        |session, date| session.players().ok().map(|players| (date, players)),
                        |connection, (date, players)| connection.take_record_of(date, &players),
                    );
                    if taken {
                        handle.state::<Background>().record.note(started.elapsed());
                    }
                }
            });
            Ok(())
        })
        .register_asynchronous_uri_scheme_protocol("fmgfx", |ctx, request, responder| {
            // A picture from the game is decoded when it is asked for: off the window's thread.
            let app = ctx.app_handle().clone();
            let path = request.uri().path().to_owned();
            tauri::async_runtime::spawn_blocking(move || {
                responder.respond(picture_response(&app.state::<Graphics>(), &path));
            });
        })
        .invoke_handler(tauri::generate_handler![
            detect_game,
            connect,
            current_connection,
            allow_editing,
            save_changed,
            reload,
            career,
            continue_career,
            turn_on_career,
            set_career,
            kept_lists,
            set_favourite,
            note_opened,
            players_by_uid,
            #[cfg(target_os = "macos")]
            current_person::current_person,
            staff_by_uid,
            clubs_by_uid,
            unfreeze_all,
            normal_development,
            diagnostics,
            search_players,
            search_staff,
            search_clubs,
            club_leagues,
            league_prizes,
            club_sponsorships,
            club_sale_shares,
            set_league_prizes,
            competition_substitutes,
            set_competition_substitutes,
            competition_rules,
            set_competition_rules,
            national_status,
            search_national_teams,
            national_squad,
            export_players,
            export_staff,
            export_clubs,
            export_changes,
            open_export,
            show_export,
            player_details,
            player_progress,
            squad_progress,
            staff_details,
            club_details,
            list_nations,
            freeze_money,
            frozen_clubs,
            freeze_attributes,
            frozen_players,
            development_speeds,
            set_development_speed,
            set_development_target,
            nation_development,
            set_nation_development_speed,
            freeze_staff_attributes,
            frozen_staff,
            max_staff_attributes,
            freeze_fitness,
            frozen_fitness,
            freeze_positions,
            frozen_positions,
            freeze_team,
            boost_team,
            match_day,
            next_match,
            boosts_over,
            edit_fields,
            read_values,
            apply_edits,
            recall_loan,
            extend_contract,
            change_log,
            redo_change,
            note_change,
            undo_changes,
            change_marks,
            add_mark,
            remove_mark,
            undo_since_mark,
            templates,
            save_template,
            delete_template,
            plan_template,
            apply_template,
            clear_history,
            undo_change,
            plan_mass_edit,
            apply_mass_edit,
            recipes,
            plan_recipe,
            apply_recipe,
            undo_batch,
            plan_club_move,
            room_makers,
            move_player,
            plan_arranged_transfer,
            arrange_transfer,
            season_loan_end,
            plan_arranged_loan,
            arrange_loan,
            plan_loan_permanent,
            make_loan_permanent,
            plan_release,
            release_player,
            plan_club_swap,
            swap_players,
            plan_staff_move,
            move_staff,
            change_staff_job,
            plan_staff_release,
            release_staff,
            club_staff,
            release_club_staff,
            plan_club_staff_move,
            move_club_staff,
            staff_jobs,
            heal_player,
            lift_bans,
            keep_playing,
            keep_working,
            change_tie,
            remove_tie,
            add_tie,
            change_clause,
            remove_clause,
            add_release_clause,
            stadium_name,
            rename_stadium,
            player_names,
            rename_player,
            staff_names,
            rename_staff,
            homegrown_rules,
            club_squads,
            scouting_overview,
            scouting_suggest,
            best_eleven,
            scouting_opportunities,
            scouting_similar,
            role_fit,
            save_scout_report,
            youth_intakes,
            birth_cities,
            set_captain,
            team_action,
            set_team_tactics,
            national_team_action,
            freeze_national_team,
            batch_traits_team,
            max_attributes,
            graphics_info,
            club_accent,
            club_colours,
            self_update::can_self_update,
            self_update::install_update,
            self_update::restart_app,
            bridge::bridge_status,
            bridge::set_up_bridge,
            bridge::remove_bridge
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A command that is not async runs on the window's thread, where waiting for the connection freezes the window:
    /// every command is an `async fn`, or marked `#[tauri::command(async)]`. Restarting the app is the one that stays.
    #[test]
    fn no_command_runs_on_the_windows_thread() {
        let sources = [include_str!("lib.rs"), include_str!("bridge.rs"), include_str!("self_update.rs")];
        let mut on_window = Vec::new();
        for source in sources {
            let lines: Vec<&str> = source.lines().collect();
            for (at, line) in lines.iter().enumerate() {
                if line.trim() != "#[tauri::command]" {
                    continue;
                }
                let declared = lines[at + 1..].iter().find(|line| line.contains("fn ")).expect("a function");
                if !declared.contains("async fn ") {
                    let name = declared.split("fn ").nth(1).and_then(|rest| rest.split('(').next());
                    on_window.push(name.unwrap_or(declared).to_owned());
                }
            }
        }
        assert_eq!(on_window, ["restart_app"]);
    }

    /// A mass edit for some UIDs is for those of the rows selected that have them, in the rows' order; a UID the search
    /// no longer selects adds nobody. Without UIDs it is for every row selected.
    #[test]
    fn a_mass_edit_for_some_uids_keeps_only_those_selected() {
        let player = |uid: u32| (Target { entity: Entity::Player, uid, address: 0, shift: 0 }, format!("p{uid}"));
        let selected = || vec![player(3), player(1), player(7)];
        let uids = |targets: Vec<(Target, String)>| targets.iter().map(|(t, _)| t.uid).collect::<Vec<_>>();
        assert_eq!(uids(only_uids(selected(), Some(&[7, 3, 99]))), [3, 7]);
        assert_eq!(uids(only_uids(selected(), Some(&[]))), Vec::<u32>::new());
        assert_eq!(uids(only_uids(selected(), None)), [3, 1, 7]);
    }

    /// A row of a list in the tests of `page`: the higher its UID, the earlier it comes.
    #[derive(Clone, Debug, PartialEq)]
    struct Row(u32);

    impl Listed for Row {
        fn uid(&self) -> u32 {
            self.0
        }
        fn names(&self) -> String {
            format!("row {}", self.0)
        }
        fn display_name(&self) -> &str {
            "row"
        }
        fn rank(&self) -> i32 {
            self.0 as i32
        }
    }

    /// The rows 1 to `count`, which a search lists from `count` down.
    fn rows(count: u32) -> SearchIndex<Row> {
        SearchIndex::new((1..=count).map(Row).collect())
    }

    #[test]
    fn a_page_starts_at_its_offset_and_a_long_one_is_cut_only_when_one_is_asked_for() {
        let index = rows(10);
        let ask = |offset, limit| PageAsk::new(offset, limit, "", (), (0, 0));
        let found = page(&mut None, ask(Some(3), 2), &index, "", |_| true, |_| {});
        assert_eq!((found.total, found.rows), (10, vec![Row(7), Row(6)]));
        let found = page(&mut None, ask(Some(9), 5), &index, "", |_| true, |_| {});
        assert_eq!((found.total, found.rows), (10, vec![Row(1)]));
        let found = page(&mut None, ask(Some(10), 5), &index, "", |_| true, |_| {});
        assert_eq!((found.total, found.rows), (10, vec![]));
        // The filter and the order count before the offset.
        let found = page(&mut None, ask(Some(1), 2), &index, "", |row| row.0 % 2 == 0, |hits| hits.reverse());
        assert_eq!((found.total, found.rows), (5, vec![Row(4), Row(6)]));
        // Without an offset, a search answers as it did before there were offsets.
        let index = rows(700);
        assert_eq!(page(&mut None, ask(None, 1000), &index, "", |_| true, |_| {}).rows.len(), 700);
        assert_eq!(page(&mut None, ask(Some(0), 1000), &index, "", |_| true, |_| {}).rows.len(), MOST_PAGE_ROWS);
    }

    #[test]
    fn the_kept_order_answers_until_the_arguments_a_write_or_a_changed_row_make_it_stale() {
        let mut index = rows(10);
        let mut kept = None;
        let ask = |offset, args: &str, writes, index: &SearchIndex<Row>| {
            PageAsk::new(offset, 3, "", args, (writes, index.changes()))
        };
        let found = page(&mut kept, ask(Some(0), "a", 0, &index), &index, "", |_| true, |_| {});
        assert_eq!(found.rows, vec![Row(10), Row(9), Row(8)]);
        assert_eq!(kept.as_ref().map(|order| order.uids.len()), Some(10));

        // The same arguments at the same moment answer from the kept order: a filter that keeps nobody is not asked.
        let found = page(&mut kept, ask(Some(3), "a", 0, &index), &index, "", |_| false, |_| {});
        assert_eq!((found.total, found.rows), (10, vec![Row(7), Row(6), Row(5)]));
        // A search without an offset searches again, and so do other arguments.
        assert_eq!(page(&mut kept, ask(None, "a", 0, &index), &index, "", |_| false, |_| {}).total, 0);
        assert_eq!(page(&mut kept, ask(Some(0), "a", 0, &index), &index, "", |_| false, |_| {}).total, 0);
        page(&mut kept, ask(Some(0), "a", 0, &index), &index, "", |_| true, |_| {});
        assert_eq!(page(&mut kept, ask(Some(3), "b", 0, &index), &index, "", |_| false, |_| {}).total, 0);

        // A write to the game makes it stale.
        page(&mut kept, ask(Some(0), "a", 0, &index), &index, "", |_| true, |_| {});
        assert_eq!(page(&mut kept, ask(Some(3), "a", 1, &index), &index, "", |_| false, |_| {}).total, 0);

        // So does a row changed in the list, e.g. by an undo or the hold of a frozen value.
        page(&mut kept, ask(Some(0), "a", 1, &index), &index, "", |_| true, |_| {});
        assert!(index.update(4, |_| {}));
        assert_eq!(page(&mut kept, ask(Some(3), "a", 1, &index), &index, "", |_| false, |_| {}).total, 0);

        // A row that is gone is left out of the page.
        kept = Some(KeptOrder {
            asked: ask(None, "a", 1, &index).asked,
            stamp: (1, index.changes()),
            uids: vec![10, 99, 9],
        });
        let found = page(&mut kept, ask(Some(0), "a", 1, &index), &index, "", |_| true, |_| {});
        assert_eq!(found.rows, vec![Row(10), Row(9)]);
    }

    #[test]
    fn what_the_background_work_took_is_said_in_milliseconds() {
        let took = Took::default();
        assert_eq!(took.line(), "none yet");
        took.note(Duration::from_micros(3100));
        took.note(Duration::from_micros(400));
        assert_eq!(took.line(), "2 turns, 0.4 ms last, 3.1 ms worst");
        let background = Background::default();
        background.hold.note(Duration::from_millis(2));
        assert_eq!(
            background.lines(5234),
            "Timings:\n  Reading the game: 5234 ms\n  Hold of frozen values: 1 turns, 2.0 ms last, 2.0 ms worst\n  \
             Weekly record: none yet\n"
        );
    }

    #[test]
    fn only_a_nationality_or_training_tie_invalidates_the_read_names() {
        for tie in [Tie::Nationality, Tie::TrainedInNation, Tie::TrainedAtClub] {
            assert!(tie_changes_relations(tie), "{tie:?}");
        }
        assert!(!tie_changes_relations(Tie::WorkPermit));
    }

    #[test]
    fn release_all_leaves_the_board_and_reports_what_went_wrong() {
        // Those who stay are not failures: the human manager, the board, a player-coach, one held in another way.
        for stays in [MoveError::You, MoveError::UnusualJob { job: 4 }, MoveError::PlayerCoach, MoveError::StaffRole] {
            assert!(stays_at_club(&stays), "{stays}");
        }
        // A release the game's memory did not let through is.
        for failed in [MoveError::Changed { address: 0x10 }, MoveError::NotInDepartment, MoveError::UnusualContract] {
            assert!(!stays_at_club(&failed), "{failed}");
        }
    }

    #[test]
    fn report_files_are_named_after_the_player() {
        assert_eq!(file_slug("Arda Güler"), "arda-güler");
        assert_eq!(file_slug("N'Golo Kanté"), "n-golo-kanté");
        assert_eq!(file_slug("  Vinícius Júnior / 7 "), "vinícius-júnior-7");
        assert_eq!(file_slug("?:*"), "");
    }

    #[test]
    fn frozen_files_of_earlier_versions_are_read() {
        // As 0.4.2 wrote it, before energy and match sharpness could be frozen.
        let file = r#"{ "saves": { "Steam:1000": { "players": [28122642], "clubs": [602] } } }"#;
        let remembered: Remembered = serde_json::from_str(file).expect("an earlier file");
        let save = &remembered.saves["Steam:1000"];
        assert!(save.players.contains(&28122642) && save.clubs.contains(&602) && save.fitness.is_empty());
    }

    #[test]
    fn a_stadium_keeps_the_name_the_editor_gave_it_until_it_has_its_own_back() {
        let held = |name: &str, original: &str| HeldName { name: name.to_owned(), original: original.to_owned() };
        // Renamed, renamed again, then two undos.
        let first = HeldName::after(None, "North Bank", "Emirates Stadium");
        assert_eq!(first, Some(held("North Bank", "Emirates Stadium")));
        let second = HeldName::after(first.as_ref(), "Highbury", "North Bank");
        assert_eq!(second, Some(held("Highbury", "Emirates Stadium")));
        let undone = HeldName::after(second.as_ref(), "North Bank", "Highbury");
        assert_eq!(undone, Some(held("North Bank", "Emirates Stadium")));
        assert_eq!(HeldName::after(undone.as_ref(), "Emirates Stadium", "North Bank"), None);
        // Renamed back by hand, and that undone: the editor's name is held again.
        assert_eq!(HeldName::after(first.as_ref(), "Emirates Stadium", "North Bank"), None);
        assert_eq!(HeldName::after(None, "North Bank", "Emirates Stadium"), first);
    }

    #[test]
    fn stadium_names_are_remembered_beside_what_is_frozen() {
        // As 0.4.4 wrote it, before stadium names were remembered.
        let file = r#"{ "saves": { "Steam:1000": { "players": [], "staff": [], "clubs": [602], "fitness": [] } } }"#;
        let mut remembered: Remembered = serde_json::from_str(file).expect("an earlier file");
        let save = remembered.saves.get_mut("Steam:1000").expect("the save");
        assert!(save.stadiums.is_empty());
        save.clubs.clear();
        assert!(save.is_empty());
        let name = HeldName { name: "North Bank".to_owned(), original: "Emirates Stadium".to_owned() };
        save.stadiums.insert(602, name.clone());
        assert!(!save.is_empty());
        let written = serde_json::to_string(&remembered).expect("written");
        let read: Remembered = serde_json::from_str(&written).expect("read back");
        assert_eq!(read.saves["Steam:1000"].stadiums.get(&602), Some(&name));
    }

    #[test]
    fn frozen_files_without_staff_are_read() {
        // As 0.4.3 wrote it, before the attributes of staff could be frozen.
        let file = r#"{ "saves": { "Steam:1000": { "players": [1], "clubs": [], "fitness": [] } } }"#;
        let remembered: Remembered = serde_json::from_str(file).expect("an earlier file");
        assert!(remembered.saves["Steam:1000"].staff.is_empty());
    }

    #[test]
    fn frozen_files_without_positions_are_read() {
        // As 0.4.3 wrote it, before positions could be frozen.
        let file = r#"{ "saves": { "Steam:1000": { "players": [1], "clubs": [], "fitness": [], "staff": [] } } }"#;
        let remembered: Remembered = serde_json::from_str(file).expect("an earlier file");
        assert!(remembered.saves["Steam:1000"].positions.is_empty());
    }

    #[test]
    fn remembered_staff_keep_a_save_from_being_empty() {
        let mut save = RememberedSave::default();
        assert!(save.is_empty());
        save.staff.insert(5);
        assert!(!save.is_empty());
        let mut frozen = Frozen::default();
        assert!(frozen.is_empty());
        frozen.staff.insert(5, BTreeMap::new());
        assert!(!frozen.is_empty());
    }

    #[test]
    fn each_kind_of_freeze_is_remembered_apart() {
        let mut save = RememberedSave::default();
        save.of(FreezeKind::Fitness).insert(7);
        assert!(save.fitness.contains(&7) && save.players.is_empty() && !save.is_empty());
        save.of(FreezeKind::Attributes).insert(8);
        save.of(FreezeKind::Positions).insert(9);
        let written = serde_json::to_string(&save).expect("written");
        let read: RememberedSave = serde_json::from_str(&written).expect("read back");
        assert!(read.players.contains(&8) && read.fitness.contains(&7) && read.positions.contains(&9));
    }

    /// A boost of the player 7 on 19 October 2026: finishing was 12 and injury proneness 14, as stored.
    fn boost(active: bool) -> Boost {
        let originals = [("attribute.finishing", 60), ("attribute.injury_proneness", 70)];
        let originals = originals.map(|(key, value)| (key.to_owned(), value)).into();
        Boost { day: 20_261_019, originals, released: BTreeMap::new(), active }
    }

    #[test]
    fn boosts_are_remembered_and_earlier_files_read_without_them() {
        // As 0.5.5 wrote it, before a team could be boosted.
        let file = r#"{ "saves": { "Steam:1000": { "players": [1], "clubs": [], "fitness": [], "staff": [] } } }"#;
        let remembered: Remembered = serde_json::from_str(file).expect("an earlier file");
        assert!(remembered.saves["Steam:1000"].boosts.is_empty());
        let mut save = RememberedSave::default();
        save.boosts.insert(7, boost(true));
        assert!(!save.is_empty());
        let read: RememberedSave = serde_json::from_str(&serde_json::to_string(&save).expect("written")).expect("read");
        assert_eq!(read.boosts[&7], boost(true));
        // One that is over is kept, for a save made during it: it still keeps the save in the file.
        save.boosts.insert(7, boost(false));
        assert!(!save.is_empty());
    }

    #[test]
    fn only_a_boost_that_holds_gives_the_hold_work() {
        let mut frozen = Frozen::default();
        frozen.boosts.insert(7, boost(false));
        assert!(frozen.is_empty() && !frozen.boosted(7));
        frozen.boosts.insert(7, boost(true));
        assert!(!frozen.is_empty() && frozen.boosted(7));
    }

    #[test]
    fn a_boost_lets_go_of_what_the_user_writes_himself() {
        let mut frozen = Frozen::default();
        frozen.boosts.insert(7, boost(true));
        frozen.boosts.insert(9, boost(false));
        let change = |uid: u32| Change {
            entity: Entity::Player,
            uid,
            field: "attribute.finishing".to_owned(),
            old: 100,
            new: 75,
        };
        // Another player's, or a boost that is over, is none of its business.
        frozen.let_go(&change(8), 75, 100);
        frozen.let_go(&change(9), 75, 100);
        assert!(!frozen.boosts_changed && frozen.boosts[&9].originals.len() == 2);
        frozen.let_go(&change(7), 75, 100);
        let boost = &frozen.boosts[&7];
        assert!(
            frozen.boosts_changed && boost.released.contains_key("attribute.finishing") && boost.originals.len() == 1
        );
        // The file is to learn of it, even once nothing holds.
        frozen.boosts.insert(7, Boost { active: false, ..boost.clone() });
        frozen.boosts.remove(&9);
        assert!(!frozen.is_empty());
    }

    /// A change of a player of this connection, as the log keeps it.
    fn logged(id: usize, field: &str, old: i64, new: i64, batch: Option<u32>) -> LoggedChange {
        LoggedChange {
            id,
            at: 1_700_000_000_000 + id as u64,
            name: format!("Player {id}"),
            change: Change { entity: Entity::Player, uid: 1000 + id as u32, field: field.to_owned(), old, new },
            undone_at: None,
            batch,
            earlier: false,
            undoable: true,
            in_game: None,
            moved: None,
            captaincy: None,
            tie: None,
            clause: None,
            recall: None,
            stadium: None,
            person_name: None,
            objects: None,
            prize: None,
            rule: None,
            substitutes: None,
            note: None,
            redoable: false,
            stored: None,
            undo: None,
        }
    }

    /// `logged` as a line of the history of the connection called `session`.
    fn line(logged: &LoggedChange, session: &str) -> HistoryLine {
        HistoryLine::Change(Box::new(StoredChange::of(logged, session)))
    }

    /// A folder of a test's own under the system's temporary folder, empty.
    fn test_folder(name: &str) -> PathBuf {
        let folder = std::env::temp_dir().join(format!("fmlibre-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&folder);
        folder
    }

    #[test]
    fn the_records_of_a_career_are_added_to_its_file_and_read_again() {
        let folder = test_folder("timeline");
        let career = Some("Steam:1");
        let date = |day| FmDate { year: 2026, month: 7, day };
        let player = |ability| [(7, vec![Some(ability), Some(160)])];
        assert_eq!(timeline_file_name("Steam:1"), "Steam-1.jsonl.gz");

        let mut records = Records::open(Some(&folder), career);
        assert!(records.timeline.is_empty());
        records.take(date(1), player(100));
        // Within a week nothing is due, and nothing is added.
        records.take(date(3), player(101));
        let path = folder.join("Steam-1.jsonl.gz");
        let first = std::fs::metadata(&path).expect("the file of the records").len();
        records.take(date(8), player(102));
        assert!(std::fs::metadata(&path).expect("the file").len() > first);

        // Another connection reads both, and its record follows them.
        let mut again = Records::open(Some(&folder), career);
        assert_eq!((again.timeline.len(), again.timeline.last_date()), (2, Some(date(8))));
        again.take(date(15), player(103));
        let whole = std::fs::metadata(&path).expect("the file").len();

        // A record cut short at the end is cut off, and the next one follows the last whole one.
        let mut file = OpenOptions::new().append(true).open(&path).expect("the file");
        file.write_all(&[0x1F, 0x8B, 8, 0, 0]).expect("written");
        drop(file);
        let mut repaired = Records::open(Some(&folder), career);
        assert_eq!(repaired.timeline.len(), 3);
        assert_eq!(std::fs::metadata(&path).expect("the file").len(), whole);
        repaired.take(date(22), player(104));
        assert_eq!(Records::open(Some(&folder), career).timeline.len(), 4);

        // Another career has its own file; without a folder or a career nothing is kept.
        assert!(Records::open(Some(&folder), Some("Steam:2")).timeline.is_empty());
        let mut nowhere = Records::open(None, career);
        nowhere.take(date(1), player(100));
        assert!(nowhere.timeline.is_empty());
        let _ = std::fs::remove_dir_all(&folder);
    }

    #[test]
    fn a_long_career_is_thinned_and_its_file_written_anew() {
        let folder = test_folder("timeline-thinned");
        let career = Some("Steam:1");
        let path = folder.join("Steam-1.jsonl.gz");
        let start = FmDate { year: 2025, month: 1, day: 1 };
        let week = |n: i64| start.plus_days(7 * n);
        let player = |ability: i64| [(7, vec![Some(100 + ability as i32), Some(160)])];
        let mut records = Records::open(Some(&folder), career);
        for n in 0..105 {
            records.take(week(n), player(n));
        }
        // Two years of weekly records: in memory, those over a year old are thinned as they come of age (weeks 0, 4,
        // ..., 48 kept, and the last year's 53), while the file holds every one.
        assert_eq!(records.timeline.len(), 66);
        let whole = std::fs::metadata(&path).expect("the file").len();

        // Read again, the file is written anew from what was kept: smaller, and read back the same.
        let mut again = Records::open(Some(&folder), career);
        assert_eq!(again.timeline.len(), 66);
        assert!(std::fs::metadata(&path).expect("the file").len() < whole);
        assert!(!folder.join("Steam-1.jsonl.gz.new").exists());
        assert_eq!(Records::open(Some(&folder), career).timeline.len(), 66);
        // Records follow it as before.
        again.take(week(105), player(105));
        assert_eq!(Records::open(Some(&folder), career).timeline.last_date(), Some(week(105)));
        let _ = std::fs::remove_dir_all(&folder);
    }

    #[test]
    fn history_files_are_named_after_the_career() {
        assert_eq!(history_file_name("Steam:28122642"), "Steam-28122642.jsonl");
        assert_eq!(history_file_name("GamePass:1+2"), "GamePass-1+2.jsonl");
        assert_eq!(history_file_name(r"Steam:..\x"), "Steam----x.jsonl");
    }

    #[test]
    fn templates_are_kept_by_name_and_read_back() {
        let folder = test_folder("templates");
        let path = folder.join(TEMPLATES_FILE);
        let template = |name: &str, value: i64| Template {
            name: name.to_owned(),
            entity: Entity::Player,
            values: vec![FieldEdit { field: "attribute.pace".to_owned(), value }],
        };
        let mut kept = Templates::read(Some(&path));
        assert!(kept.templates.is_empty());
        kept.keep(template("Quick winger", 80)).expect("kept");
        kept.keep(template("Target man", 40)).expect("kept");
        // The same name, case aside, takes the place of the one kept.
        kept.keep(template("quick winger", 95)).expect("kept");
        kept.write(Some(&path)).expect("written");
        let read = Templates::read(Some(&path)).templates;
        assert_eq!(read, [template("quick winger", 95), template("Target man", 40)]);
        // No more than the app keeps, but a name that is kept can still be replaced.
        let mut full = Templates::default();
        for number in 0..MOST_TEMPLATES {
            full.keep(template(&format!("t{number}"), 1)).expect("kept");
        }
        assert!(full.keep(template("one more", 1)).is_err());
        assert!(full.keep(template("T0", 2)).is_ok());
        let _ = std::fs::remove_dir_all(folder);
    }

    #[test]
    fn the_history_keeps_the_last_note_given_to_a_change() {
        let folder = test_folder("history-notes");
        let career = Some("Steam:7");
        let (mut history, _) = History::open(Some(&folder), career);
        history.session = "first".to_owned();
        history.add(&line(&logged(1, "attribute.finishing", 70, 100, None), "first"));
        history.add(&line(&logged(2, "morale", 10, 20, None), "first"));
        let note = |id: usize, note: Option<&str>| HistoryLine::Note {
            session: "first".to_owned(),
            id,
            note: note.map(str::to_owned),
        };
        history.add(&note(1, Some("before the cup final")));
        history.add(&note(2, Some("a slip")));
        history.add(&note(2, None));
        // A note for a change the file does not list is passed over.
        history.add(&note(9, Some("nobody's")));
        drop(history);
        let (_, log) = History::open(Some(&folder), career);
        assert_eq!(log.len(), 2);
        assert_eq!(log[0].note.as_deref(), Some("before the cup final"));
        assert_eq!(log[1].note, None);
        let _ = std::fs::remove_dir_all(folder);
    }

    #[test]
    fn the_history_keeps_the_marks_put_in_it_but_for_those_taken_away() {
        let folder = test_folder("history-marks");
        let career = Some("Steam:8");
        let (mut history, _) = History::open(Some(&folder), career);
        history.session = "first".to_owned();
        let mark = |id: usize, at: u64, name: &str| HistoryLine::Mark {
            session: "first".to_owned(),
            id,
            at,
            name: name.to_owned(),
        };
        history.add(&mark(1, 300, "after the window"));
        history.add(&line(&logged(1, "morale", 10, 20, None), "first"));
        history.add(&mark(2, 100, "before the cup"));
        history.add(&mark(3, 200, "a slip"));
        history.add(&HistoryLine::Unmark { session: "first".to_owned(), id: 3 });
        // The same mark listed twice counts once.
        history.add(&mark(2, 100, "before the cup"));
        drop(history);
        let (history, log) = History::open(Some(&folder), career);
        assert_eq!(log.len(), 1);
        let marks: Vec<(usize, u64, &str)> =
            history.marks.iter().map(|mark| (mark.id, mark.at, mark.name.as_str())).collect();
        assert_eq!(marks, [(1, 100, "before the cup"), (2, 300, "after the window")]);
        let _ = std::fs::remove_dir_all(folder);
    }

    #[test]
    fn the_history_lists_the_changes_of_two_connections_again_with_their_undos() {
        let folder = test_folder("history");
        let career = Some("Steam:1");
        let (mut first, log) = History::open(Some(&folder), career);
        assert!(log.is_empty());
        first.session = "first".to_owned();
        let (mut second, _) = History::open(Some(&folder), career);
        second.session = "second".to_owned();
        // A value, a recall from loan that took the option to buy away, and a mass edit, which both connections number 1.
        let value = logged(1, "attribute.finishing", 70, 100, None);
        let option =
            Change { entity: Entity::Player, uid: 1002, field: LOAN_OPTION_FEE.to_owned(), old: 5_000_000, new: -1 };
        let recall = LoggedChange {
            recall: Some(RecallNote { option_fee: 5_000_000 }),
            undo: Some(Undo::Recall(option)),
            ..logged(2, LOAN_EXPIRES, 20270630, 20261115, None)
        };
        for change in [&value, &recall, &logged(3, "morale", 10, 20, Some(1)), &logged(4, "morale", 12, 20, Some(1))] {
            first.add(&line(change, "first"));
        }
        // A move, whose undo needed the game's memory as it was.
        let mut moved = StoredChange::of(&logged(1, "club", 728, 1139, None), "second");
        moved.plain = false;
        moved.moved = Some(MovedClubs {
            from: Some("Tottenham".to_owned()),
            to: Some("Juventus".to_owned()),
            with: None,
            released: None,
            fee: None,
            arranged: None,
            sell_on: None,
            profit_share: None,
            loan_until: None,
        });
        second.add(&HistoryLine::Change(Box::new(moved)));
        second.add(&line(&logged(2, "morale", 9, 20, Some(1)), "second"));
        first.add(&HistoryLine::Undone { session: "first".to_owned(), id: 1, at: 99 });
        // A change listed twice, a line that is no JSON and one cut short by a crash: passed over.
        first.add(&line(&value, "first"));
        drop((first, second));
        let path = folder.join(history_file_name("Steam:1"));
        let mut file = OpenOptions::new().append(true).open(&path).expect("the history file");
        file.write_all(b"not json\n{\"line\":\"change\",\"sess").expect("written");
        drop(file);

        let (_, log) = History::open(Some(&folder), career);
        assert_eq!(log.iter().map(|logged| logged.id).collect::<Vec<_>>(), [1, 2, 3, 4, 5, 6]);
        assert!(log.iter().all(|logged| logged.earlier));
        let [value, recall, mass, same_mass, moved, other_mass] = &log[..] else {
            panic!("six changes");
        };
        assert_eq!(value.undone_at, Some(99));
        assert_eq!((value.change.old, value.change.new, value.undoable), (70, 100, true));
        assert!(recall.undoable && matches!(&recall.undo, Some(Undo::Recall(option)) if option.old == 5_000_000));
        assert_eq!(recall.recall.as_ref().map(|note| note.option_fee), Some(5_000_000));
        assert!(mass.batch.is_some() && mass.batch == same_mass.batch);
        assert_ne!(mass.batch, other_mass.batch, "the mass edits of two connections are told apart");
        assert!(!moved.undoable && moved.undo.is_none());
        assert_eq!(moved.moved.as_ref().and_then(|clubs| clubs.to.as_deref()), Some("Juventus"));
        assert_eq!(moved.stored, Some(StoredKey { session: "second".to_owned(), id: 1 }));
        let _ = std::fs::remove_dir_all(&folder);
    }

    #[test]
    fn after_a_load_the_changes_of_the_connection_are_listed_as_its_history_lists_them() {
        // One listed from the history already, a value of a mass edit that was undone, and a recall from loan that took
        // the option to buy away.
        let listed = LoggedChange {
            earlier: true,
            undoable: false,
            stored: Some(StoredKey { session: "before".to_owned(), id: 1 }),
            ..logged(1, "morale", 10, 20, None)
        };
        let value = LoggedChange { undone_at: Some(42), ..logged(2, "attribute.finishing", 70, 100, Some(2)) };
        let option =
            Change { entity: Entity::Player, uid: 1003, field: LOAN_OPTION_FEE.to_owned(), old: 5_000_000, new: -1 };
        let recall = LoggedChange {
            recall: Some(RecallNote { option_fee: 5_000_000 }),
            undo: Some(Undo::Recall(option)),
            ..logged(3, LOAN_EXPIRES, 20270630, 20261115, None)
        };
        let mut log = vec![listed, value, recall];
        take_as_earlier(&mut log, "this");
        assert!(log.iter().all(|logged| logged.earlier));
        let [listed, value, recall] = &log[..] else {
            panic!("three changes");
        };
        // The one from the history keeps what the history calls it, and whether Undo may take it back.
        assert_eq!(listed.stored, Some(StoredKey { session: "before".to_owned(), id: 1 }));
        assert!(!listed.undoable);
        // This connection's keep their ids and undos, and are called what this connection wrote them as: an undo marks
        // the line of the change in the history file.
        for (logged, id) in [(value, 2), (recall, 3)] {
            assert_eq!(logged.stored, Some(StoredKey { session: "this".to_owned(), id }));
            assert!(logged.undoable && logged.in_game.is_none());
        }
        assert_eq!((value.id, value.batch, value.undone_at), (2, Some(2), Some(42)));
        assert!(matches!(&recall.undo, Some(Undo::Recall(option)) if option.old == 5_000_000));
        assert_eq!(recall.recall.as_ref().map(|note| note.option_fee), Some(5_000_000));
    }

    #[test]
    fn a_cleared_history_lists_nothing_and_goes_on_after() {
        let folder = test_folder("history-clear");
        let career = Some("GamePass:7");
        let (mut history, _) = History::open(Some(&folder), career);
        history.add(&line(&logged(1, "morale", 10, 20, None), "one"));
        assert_eq!(History::open(Some(&folder), career).1.len(), 1);
        history.clear().expect("cleared");
        assert!(History::open(Some(&folder), career).1.is_empty());
        history.add(&line(&logged(1, "morale", 20, 15, None), "two"));
        let (_, log) = History::open(Some(&folder), career);
        assert_eq!(log.iter().map(|logged| logged.change.new).collect::<Vec<_>>(), [15]);
        // Without a data folder, or a career, nothing is kept and nothing fails.
        let (mut nowhere, log) = History::open(None, career);
        assert!(log.is_empty() && nowhere.clear().is_ok());
        nowhere.add(&HistoryLine::Undone { session: "x".to_owned(), id: 1, at: 1 });
        assert!(History::open(Some(&folder), None).1.is_empty());
        let _ = std::fs::remove_dir_all(&folder);
    }
}
