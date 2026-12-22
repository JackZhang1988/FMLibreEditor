//! Players, staff or clubs written to a file that a spreadsheet or a script reads: CSV, a row each, or JSON, an object
//! each. What a profile holds that is worth comparing, across players, staff or clubs and over time. For a player:
//! the club and its UID (clubs share names, so the UID is what joins a player to a clubs export), whether the player is
//! a woman and whether the game made the player, the club a player on loan belongs to with the loan's last day,
//! abilities, positions, the attributes on the 1–20 scale the game shows (or as stored, when the export asks: see
//! `ExportHeader::stored_attributes`), personality, reputation, caps, the contract with its clauses, and the shares of
//! the next sale that clubs are owed. For a member of staff: the job, abilities, attributes, personality, reputation
//! and the contract. For a club: reputation, supporters, facilities, the stadium and the finances. Each with the
//! in-game date they were read on. Money is in pounds, as the game keeps it. Only reads memory.
//!
//! The rows of the Changes view are written the same way, as CSV (see `export_changes`): the window sends the rows its
//! search and filters show, with the texts only it has (the values as shown, the field's name, the time in its zone).

use std::io::{self, Write};

use serde::{Deserialize, Serialize, Serializer};

use crate::{
    ATTRIBUTE_GROUPS, Attribute, ClubDetails, ClubSummary, Contract, Entity, FmDate, International, LoanDetails,
    PERSONALITY, PlayerDetails, PlayerSummary, RELEASE_CLAUSE, RELEASE_CLAUSES, Reputation, STAFF_ATTRIBUTE_GROUPS,
    SUPPORTER_MIX, SUPPORTER_TRAITS, Session, StaffContract, StaffDetails, StaffSummary, job_name, read_player_details,
    read_staff_details, release_clause_expiry, release_clause_never_expires,
};

/// How an export writes the players, staff or clubs.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ExportFormat {
    /// Values separated by commas, a row per player, member of staff or club.
    Csv,
    /// The same, separated by semicolons: what Excel takes where the comma is the decimal mark (in Turkish, Spanish
    /// or German, say).
    CsvSemicolon,
    /// An object per player, member of staff or club, with groups of values (a player's attributes, a club's
    /// facilities) as objects of their own.
    Json,
}

impl ExportFormat {
    /// The extension of the file's name.
    pub fn extension(self) -> &'static str {
        match self {
            ExportFormat::Csv | ExportFormat::CsvSemicolon => "csv",
            ExportFormat::Json => "json",
        }
    }
}

/// What an export says about where it comes from: at the top of a JSON file. A CSV file has the in-game date on every
/// row, so that exports can be put together and compared.
#[derive(Debug, Clone)]
pub struct ExportHeader {
    /// What wrote it, e.g. "FMLibreEditor 0.4.1".
    pub writer: String,
    /// The game it was read from, e.g. "FM27 Steam build 26340721".
    pub game: String,
    pub game_date: Option<FmDate>,
    /// Whether a player's attributes are written as the game stores them (0–100) rather than as it shows them (1–20):
    /// for working out how the game weighs them, where the steps between two shown values count. Staff exports keep
    /// the scale the game shows, as some of their attributes are stored on it.
    pub stored_attributes: bool,
}

/// What an export wrote.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Exported {
    /// The players, staff, clubs or changes written.
    pub count: usize,
    /// Players, staff or clubs whose objects had changed since the lists were read: left out.
    pub skipped: usize,
}

/// One change of the Changes view, as the window sends it for a CSV export: what the change log holds of it, and the
/// texts the window shows for it, in its language and its time zone, which only the window knows.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ChangeRow {
    /// When it was written, as the window writes a moment: the local time with its offset from UTC, ISO 8601.
    pub time: String,
    /// The person's name when it was written; the club's, for a change to a club.
    pub name: String,
    pub uid: u32,
    pub entity: Entity,
    /// The field's key, "attribute.finishing".
    pub field: String,
    /// The field's name in the window's language.
    pub field_label: String,
    /// The value before and the value written, as the game stores them: an attribute 0–100, a date 20290630, money in
    /// pounds, a club by its UID.
    pub old: i64,
    pub new: i64,
    /// The same two values as the window shows them: an attribute 1–20, a date as the language writes it, money in the
    /// chosen currency, a club by its name. Empty where the window has no words for the field.
    pub old_shown: String,
    pub new_shown: String,
    /// What the window says under the two values, apart by " | ": the other player of a swap, a fee, a captaincy's team.
    pub notes: String,
    /// The mass edit it was part of, if any.
    pub batch: Option<u32>,
    /// When it was undone, written as `time` is, if it was.
    pub undone_at: Option<String>,
    /// Whether it was written before the app last connected: listed from the history of the career.
    pub earlier: bool,
    /// For an earlier change that is not undone: whether the game held its value when the data was last read. None
    /// where the app does not look.
    pub in_game: Option<bool>,
}

/// The position ratings an export has, in the order of the pitch: each but the sweeper, which the game no longer plays.
const RATINGS: [&str; 14] = ["gk", "dl", "dc", "dr", "wbl", "wbr", "dm", "ml", "mc", "mr", "aml", "amc", "amr", "st"];

impl Session {
    /// Writes `players`, in their order, to `out` as `format`. Each is read again, as his profile is; one whose object
    /// has changed since the lists were read is left out and counted. Only reads memory.
    pub fn export_players(
        &self,
        players: &[&PlayerSummary],
        format: ExportFormat,
        header: &ExportHeader,
        out: &mut impl Write,
    ) -> io::Result<Exported> {
        let mut exported = Exported::default();
        // The shares of the players' next sales, read once for them all (see `next_sale.rs`).
        let shares = self.owed_sale_shares(players);
        let details =
            players.iter().filter_map(|player| match read_player_details(&self.process, &self.layout, player) {
                Ok(Some(mut details)) => {
                    exported.count += 1;
                    // The profile's loan hangs off a record of its own: a few reads for each player.
                    details.loan = self.loan(player).unwrap_or(None);
                    details.sale_shares = shares.as_ref().map(|all| all.get(&player.uid).cloned().unwrap_or_default());
                    Some(details)
                }
                _ => {
                    exported.skipped += 1;
                    None
                }
            });
        match format {
            ExportFormat::Csv => write_csv(out, header, details, b',')?,
            ExportFormat::CsvSemicolon => write_csv(out, header, details, b';')?,
            ExportFormat::Json => write_json(out, header, details)?,
        }
        Ok(exported)
    }

    /// Writes `staff`, in their order, to `out` as `format`. Each is read again, as their profile is; one whose object
    /// has changed since the lists were read is left out and counted. Only reads memory.
    pub fn export_staff(
        &self,
        staff: &[&StaffSummary],
        format: ExportFormat,
        header: &ExportHeader,
        out: &mut impl Write,
    ) -> io::Result<Exported> {
        let mut exported = Exported::default();
        let details = staff.iter().filter_map(|member| match read_staff_details(&self.process, &self.layout, member) {
            Ok(Some(details)) => {
                exported.count += 1;
                Some(details)
            }
            _ => {
                exported.skipped += 1;
                None
            }
        });
        match format {
            ExportFormat::Csv => write_staff_csv(out, header, details, b',')?,
            ExportFormat::CsvSemicolon => write_staff_csv(out, header, details, b';')?,
            ExportFormat::Json => write_staff_json(out, header, details)?,
        }
        Ok(exported)
    }

    /// Writes `clubs`, in their order, to `out` as `format`. Each is read again, as its profile is; one whose object
    /// has changed since the lists were read is left out and counted. Only reads memory.
    pub fn export_clubs(
        &self,
        clubs: &[&ClubSummary],
        format: ExportFormat,
        header: &ExportHeader,
        out: &mut impl Write,
    ) -> io::Result<Exported> {
        let mut exported = Exported::default();
        let details = clubs.iter().filter_map(|club| match self.club_details(club) {
            Ok(Some(details)) => {
                exported.count += 1;
                Some(details)
            }
            _ => {
                exported.skipped += 1;
                None
            }
        });
        match format {
            ExportFormat::Csv => write_club_csv(out, header, details, b',')?,
            ExportFormat::CsvSemicolon => write_club_csv(out, header, details, b';')?,
            ExportFormat::Json => write_club_json(out, header, details)?,
        }
        Ok(exported)
    }
}

/// Writes the changes `changes`, in their order, to `out` as CSV with commas or with semicolons: a row of the names of
/// the columns, then a row per change. The change log is the editor's own, so nothing is read from the game, and every
/// row is written. JSON is not one of the formats of the change log: asking for it is an error.
pub fn export_changes(changes: Vec<ChangeRow>, format: ExportFormat, out: &mut impl Write) -> io::Result<Exported> {
    let separator = match format {
        ExportFormat::Csv => b',',
        ExportFormat::CsvSemicolon => b';',
        ExportFormat::Json => {
            return Err(io::Error::new(io::ErrorKind::InvalidInput, "the change log is exported as CSV"));
        }
    };
    let count = changes.len();
    write_rows(out, &change_columns(), changes.into_iter(), separator)?;
    Ok(Exported { count, skipped: 0 })
}

/// A cell of a CSV row, read from a player's, a member of staff's or a club's profile.
type Cell<T> = Box<dyn Fn(&T) -> String>;

/// The columns of a CSV export, in order: the name of each, and how it reads a profile.
struct Columns<T>(Vec<(String, Cell<T>)>);

impl<T> Default for Columns<T> {
    fn default() -> Self {
        Self(Vec::new())
    }
}

impl<T> Columns<T> {
    fn add(&mut self, name: impl Into<String>, cell: impl Fn(&T) -> String + 'static) {
        self.0.push((name.into(), Box::new(cell)));
    }
}

impl Columns<PlayerDetails> {
    /// A column read from the contract: empty for a player without one.
    fn contract(&mut self, name: &str, cell: fn(&Contract) -> String) {
        self.add(name, move |d| d.contract.as_ref().map(cell).unwrap_or_default());
    }

    /// A column read from the loan: empty for a player who is not on loan.
    fn loan(&mut self, name: &str, cell: fn(&LoanDetails) -> String) {
        self.add(name, move |d| d.loan.as_ref().map(cell).unwrap_or_default());
    }
}

fn csv_columns(game_date: Option<FmDate>, stored_attributes: bool) -> Columns<PlayerDetails> {
    let mut columns = Columns::<PlayerDetails>::default();
    columns.add("game_date", move |_| game_date.map(iso).unwrap_or_default());
    columns.add("uid", |d| d.summary.uid.to_string());
    columns.add("name", |d| d.summary.name.clone());
    columns.add("full_name", |d| d.summary.full_name.clone().unwrap_or_default());
    columns.add("date_of_birth", |d| d.summary.date_of_birth.map(iso).unwrap_or_default());
    columns.add("age", |d| text(d.summary.age));
    columns.add("nationality", |d| d.summary.nation.clone().unwrap_or_default());
    columns.add("woman", |d| text(d.summary.woman));
    columns.add("made_by_game", |d| text(d.summary.made_by_game));
    columns.add("club", |d| d.summary.club.clone().unwrap_or_default());
    columns.add("club_uid", |d| text(d.summary.club_uid));
    // For a player on loan, `club` is where he plays; these are the club he belongs to and the loan's last day.
    columns.loan("loan_parent_club", |l| l.parent.clone().unwrap_or_default());
    columns.loan("loan_parent_club_uid", |l| text(l.parent_uid));
    columns.loan("loan_until", |l| l.until.map(iso).unwrap_or_default());
    columns.add("positions", |d| positions(&d.summary).join(" "));
    columns.add("current_ability", |d| d.summary.current_ability.to_string());
    columns.add("potential_ability", |d| d.summary.potential_ability.to_string());
    columns.add("height_cm", |d| d.height_cm.to_string());
    for key in RATINGS {
        columns.add(format!("rating_{key}"), move |d| text(d.position_ratings.get(key)));
    }
    for key in ATTRIBUTE_GROUPS.iter().flat_map(|(_, keys)| keys.iter().copied()) {
        columns.add(key, move |d| {
            text(d.attributes.get(key).map(|attribute| attribute_value(attribute, stored_attributes)))
        });
    }
    for key in PERSONALITY {
        columns.add(key, move |d| text(d.personality.get(key)));
    }
    columns.add("reputation_home", |d| d.reputation.home.to_string());
    columns.add("reputation_current", |d| d.reputation.current.to_string());
    columns.add("reputation_world", |d| d.reputation.world.to_string());
    columns.add("international_caps", |d| d.international.caps.to_string());
    columns.add("international_goals", |d| d.international.goals.to_string());
    columns.add("u21_caps", |d| d.international.u21_caps.to_string());
    columns.add("u21_goals", |d| d.international.u21_goals.to_string());
    columns.add("asking_price_gbp", |d| text(d.asking_price));
    columns.contract("wage_per_week_gbp", |c| c.wage.to_string());
    columns.contract("contract_signed", |c| c.signed.map(iso).unwrap_or_default());
    columns.contract("contract_expires", |c| c.expires.map(iso).unwrap_or_default());
    columns.contract("contract_joined", |c| c.joined.map(iso).unwrap_or_default());
    columns.contract("contract_type", |c| {
        c.contract_type
            .map(|code| contract_type_name(code).map_or_else(|| code.to_string(), str::to_owned))
            .unwrap_or_default()
    });
    columns.contract("squad_status", |c| {
        squad_status_name(c.squad_status).map_or_else(|| c.squad_status.to_string(), str::to_owned)
    });
    columns.contract("squad_number", |c| text(c.squad_number));
    columns.contract("transfer_listed", |c| c.transfer_listed.to_string());
    columns.contract("loan_listed", |c| c.loan_listed.to_string());
    columns.contract("release_clause_gbp", |c| text(release_clause(c)));
    columns.contract("clauses", clauses_text);
    columns.add("sell_on_clauses", |d| d.sale_shares.as_deref().map(sale_shares_text).unwrap_or_default());
    columns
}

impl Columns<StaffDetails> {
    /// A column read from the contract: empty for a member of staff without one.
    fn contract(&mut self, name: &str, cell: fn(&StaffContract) -> String) {
        self.add(name, move |d| d.contract.as_ref().map(cell).unwrap_or_default());
    }
}

/// The columns of a staff export: who they are, their job and employer, then what their profile shows.
fn staff_columns(game_date: Option<FmDate>) -> Columns<StaffDetails> {
    let mut columns = Columns::<StaffDetails>::default();
    columns.add("game_date", move |_| game_date.map(iso).unwrap_or_default());
    columns.add("uid", |d| d.summary.uid.to_string());
    columns.add("name", |d| d.summary.name.clone());
    columns.add("full_name", |d| d.summary.full_name.clone().unwrap_or_default());
    columns.add("date_of_birth", |d| d.summary.date_of_birth.map(iso).unwrap_or_default());
    columns.add("age", |d| text(d.summary.age));
    columns.add("nationality", |d| d.summary.nation.clone().unwrap_or_default());
    columns.add("club", |d| d.summary.club.clone().unwrap_or_default());
    columns.add("job_code", |d| text(staff_job(d)));
    columns.add("job", |d| staff_job(d).and_then(job_name).unwrap_or_default().to_owned());
    columns.add("human_manager", |d| d.summary.is_human.to_string());
    columns.add("current_ability", |d| d.summary.current_ability.to_string());
    columns.add("potential_ability", |d| d.summary.potential_ability.to_string());
    for key in STAFF_ATTRIBUTE_GROUPS.iter().flat_map(|(_, keys)| keys.iter().copied()) {
        columns.add(key, move |d| text(d.attributes.get(key).map(|attribute| attribute.value)));
    }
    for key in PERSONALITY {
        columns.add(key, move |d| text(d.personality.get(key)));
    }
    columns.add("reputation_home", |d| d.reputation.home.to_string());
    columns.add("reputation_current", |d| d.reputation.current.to_string());
    columns.add("reputation_world", |d| d.reputation.world.to_string());
    columns.contract("wage_per_week_gbp", |c| c.wage.to_string());
    columns.contract("contract_signed", |c| c.signed.map(iso).unwrap_or_default());
    columns.contract("contract_expires", |c| c.expires.map(iso).unwrap_or_default());
    columns.contract("contract_joined", |c| c.joined.map(iso).unwrap_or_default());
    columns
}

/// The job of a member of staff: the contract's, as the profile reads it, or the list's.
fn staff_job(d: &StaffDetails) -> Option<u8> {
    d.contract.map(|c| c.job).or(d.summary.job)
}

/// The facilities a club export has, in the order of the club profile; corporate only where the club has the full
/// finance record.
const FACILITIES: [&str; 5] = ["training", "youth_facilities", "youth_coaching", "youth_recruitment", "corporate"];

/// The columns of a club export. `decimal_mark` is what the ticket price, the one value with a fraction, is written
/// with: a comma beside a semicolon separator, for the Excel that takes the comma as the decimal mark.
fn club_columns(game_date: Option<FmDate>, decimal_mark: char) -> Columns<ClubDetails> {
    let mut columns = Columns::<ClubDetails>::default();
    columns.add("game_date", move |_| game_date.map(iso).unwrap_or_default());
    columns.add("uid", |d| d.summary.uid.to_string());
    columns.add("name", |d| d.summary.name.clone());
    columns.add("short_name", |d| d.summary.short_name.clone().unwrap_or_default());
    columns.add("women", |d| d.summary.women.to_string());
    columns.add("nation", |d| d.summary.nation.clone().unwrap_or_default());
    columns.add("league", |d| d.summary.league.clone().unwrap_or_default());
    columns.add("reputation", |d| text(d.summary.reputation));
    columns.add("founded", |d| text(d.summary.founded));
    columns.add("season_tickets", |d| text(d.season_tickets));
    columns.add("social_media_followers", |d| text(d.social_media));
    for key in SUPPORTER_MIX {
        columns.add(format!("supporters_{key}_pct"), move |d| text(d.supporter_mix.get(key)));
    }
    for key in SUPPORTER_TRAITS {
        columns.add(format!("supporter_{key}"), move |d| text(d.supporter_traits.get(key)));
    }
    for (key, name) in [
        ("training", "training_facilities"),
        ("youth_facilities", "youth_facilities"),
        ("youth_coaching", "youth_coaching"),
        ("youth_recruitment", "youth_recruitment"),
        ("corporate", "corporate_facilities"),
    ] {
        columns.add(name, move |d| text(d.facilities.get(key)));
    }
    columns.add("stadium", |d| d.stadium.as_ref().and_then(|s| s.name.clone()).unwrap_or_default());
    columns.add("stadium_capacity", |d| text(d.stadium.as_ref().map(|s| s.capacity)));
    columns.add("stadium_seating", |d| text(d.stadium.as_ref().map(|s| s.seating)));
    columns.add("stadium_capacity_used", |d| text(d.stadium.as_ref().map(|s| s.used)));
    columns.add("stadium_expansion", |d| text(d.stadium.as_ref().map(|s| s.expansion)));
    columns.add("attendance", |d| text(d.attendance.map(|a| a.average)));
    columns.add("min_attendance", |d| text(d.attendance.map(|a| a.minimum)));
    columns.add("max_attendance", |d| text(d.attendance.map(|a| a.maximum)));
    columns.add("rivals", |d| {
        let named = d.rivals.iter().map(|r| format!("{} ({})", r.name.as_deref().unwrap_or("?"), r.strength));
        named.collect::<Vec<_>>().join("; ")
    });
    columns.add("balance_gbp", |d| text(d.finances.map(|f| f.balance)));
    columns.add("transfer_budget_gbp", |d| text(d.finances.map(|f| f.transfer_budget)));
    columns.add("wage_spend_per_week_gbp", |d| text(d.finances.map(|f| f.wage_budget)));
    columns.add("wage_budget_per_week_gbp", |d| text(d.finances.map(|f| f.total_wage_budget)));
    columns.add("ticket_price_gbp", move |d| {
        let price = d.finances.map(|f| format!("{:.2}", f.ticket_price));
        price.map_or_else(String::new, |price| price.replace('.', &decimal_mark.to_string()))
    });
    for (period, name) in [
        ("thisMonth", "this_month"),
        ("lastMonth", "last_month"),
        ("thisSeason", "this_season"),
        ("lastSeason", "last_season"),
    ] {
        let total = move |d: &ClubDetails, income: bool| {
            let found = d.finance_periods.iter().find(|p| p.period == period);
            text(found.map(|p| if income { &p.income } else { &p.expenditure }.iter().map(|i| i.amount).sum::<i64>()))
        };
        columns.add(format!("income_{name}_gbp"), move |d| total(d, true));
        columns.add(format!("expenditure_{name}_gbp"), move |d| total(d, false));
    }
    columns
}

/// The columns of a change log export: when and to whom, what was changed from and to what (as the game stores it and
/// as the window showed it), and where the change stands.
fn change_columns() -> Columns<ChangeRow> {
    let mut columns = Columns::<ChangeRow>::default();
    columns.add("time", |c| c.time.clone());
    columns.add("name", |c| c.name.clone());
    columns.add("uid", |c| c.uid.to_string());
    columns.add("entity", |c| c.entity.to_string());
    columns.add("field", |c| c.field.clone());
    columns.add("field_label", |c| c.field_label.clone());
    columns.add("old", |c| c.old.to_string());
    columns.add("new", |c| c.new.to_string());
    columns.add("old_shown", |c| c.old_shown.clone());
    columns.add("new_shown", |c| c.new_shown.clone());
    columns.add("notes", |c| c.notes.clone());
    columns.add("mass_edit", |c| text(c.batch));
    columns.add("undone_at", |c| c.undone_at.clone().unwrap_or_default());
    columns.add("earlier", |c| c.earlier.to_string());
    columns.add("in_game", |c| text(c.in_game));
    columns
}

/// Writes the players as CSV: a row of column names, then a row per player, each cell apart by `separator`.
fn write_csv(
    out: &mut impl Write,
    header: &ExportHeader,
    players: impl Iterator<Item = PlayerDetails>,
    separator: u8,
) -> io::Result<()> {
    write_rows(out, &csv_columns(header.game_date, header.stored_attributes), players, separator)
}

/// A player's attribute as an export writes it: as stored (0–100) or as shown (1–20).
fn attribute_value(attribute: &Attribute, stored: bool) -> u8 {
    if stored { attribute.raw } else { attribute.value }
}

/// Writes the staff as CSV: a row of column names, then a row per member of staff, each cell apart by `separator`.
fn write_staff_csv(
    out: &mut impl Write,
    header: &ExportHeader,
    staff: impl Iterator<Item = StaffDetails>,
    separator: u8,
) -> io::Result<()> {
    write_rows(out, &staff_columns(header.game_date), staff, separator)
}

/// Writes the clubs as CSV: a row of column names, then a row per club, each cell apart by `separator`.
fn write_club_csv(
    out: &mut impl Write,
    header: &ExportHeader,
    clubs: impl Iterator<Item = ClubDetails>,
    separator: u8,
) -> io::Result<()> {
    let decimal_mark = if separator == b';' { ',' } else { '.' };
    write_rows(out, &club_columns(header.game_date, decimal_mark), clubs, separator)
}

/// Writes a CSV file: a row of the names of `columns`, then a row per profile, each cell apart by `separator`.
fn write_rows<T>(
    out: &mut impl Write,
    columns: &Columns<T>,
    rows: impl Iterator<Item = T>,
    separator: u8,
) -> io::Result<()> {
    // The byte order mark tells Excel the file is UTF-8, so that the accents in names come through.
    out.write_all("\u{FEFF}".as_bytes())?;
    write_csv_row(out, columns.0.iter().map(|(name, _)| name.as_str()), separator)?;
    for row in rows {
        let cells: Vec<String> = columns.0.iter().map(|(_, cell)| cell(&row)).collect();
        write_csv_row(out, cells.iter().map(String::as_str), separator)?;
    }
    Ok(())
}

/// One line of a CSV file: the cells apart by `separator`, each in quotes where it holds the separator, a quote or a
/// line break, with its quotes doubled.
fn write_csv_row<'a>(out: &mut impl Write, cells: impl Iterator<Item = &'a str>, separator: u8) -> io::Result<()> {
    for (i, cell) in cells.enumerate() {
        if i > 0 {
            out.write_all(&[separator])?;
        }
        if cell.bytes().any(|byte| byte == separator || matches!(byte, b'"' | b'\n' | b'\r')) {
            write!(out, "\"{}\"", cell.replace('"', "\"\""))?;
        } else {
            out.write_all(cell.as_bytes())?;
        }
    }
    out.write_all(b"\r\n")
}

/// Writes the players as JSON: where they come from, then the players, one object to a line.
fn write_json(
    out: &mut impl Write,
    header: &ExportHeader,
    players: impl Iterator<Item = PlayerDetails>,
) -> io::Result<()> {
    write_json_header(out, header)?;
    let scale = if header.stored_attributes { "0-100" } else { "1-20" };
    writeln!(out, "  \"attributeScale\": \"{scale}\",")?;
    write!(out, "  \"players\": [")?;
    for (i, details) in players.enumerate() {
        out.write_all(if i == 0 { b"\n    " } else { b",\n    " })?;
        serde_json::to_writer(&mut *out, &JsonPlayer::new(&details, header.stored_attributes))?;
    }
    writeln!(out, "\n  ]\n}}")
}

/// Writes the staff as JSON: where they come from, then the staff, one object to a line.
fn write_staff_json(
    out: &mut impl Write,
    header: &ExportHeader,
    staff: impl Iterator<Item = StaffDetails>,
) -> io::Result<()> {
    write_json_header(out, header)?;
    writeln!(out, "  \"attributeScale\": \"1-20\",")?;
    write!(out, "  \"staff\": [")?;
    for (i, details) in staff.enumerate() {
        out.write_all(if i == 0 { b"\n    " } else { b",\n    " })?;
        serde_json::to_writer(&mut *out, &JsonStaff::from(&details))?;
    }
    writeln!(out, "\n  ]\n}}")
}

/// Writes the clubs as JSON: where they come from, then the clubs, one object to a line.
fn write_club_json(
    out: &mut impl Write,
    header: &ExportHeader,
    clubs: impl Iterator<Item = ClubDetails>,
) -> io::Result<()> {
    write_json_header(out, header)?;
    write!(out, "  \"clubs\": [")?;
    for (i, details) in clubs.enumerate() {
        out.write_all(if i == 0 { b"\n    " } else { b",\n    " })?;
        serde_json::to_writer(&mut *out, &JsonClub::from(&details))?;
    }
    writeln!(out, "\n  ]\n}}")
}

/// The start of a JSON export: where it comes from, and the currency of its money.
fn write_json_header(out: &mut impl Write, header: &ExportHeader) -> io::Result<()> {
    writeln!(out, "{{")?;
    writeln!(out, "  \"writer\": {},", serde_json::to_string(&header.writer)?)?;
    writeln!(out, "  \"game\": {},", serde_json::to_string(&header.game)?)?;
    writeln!(out, "  \"gameDate\": {},", serde_json::to_string(&header.game_date.map(iso))?)?;
    writeln!(out, "  \"currency\": \"GBP\",")
}

/// A player as a JSON export writes him.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonPlayer<'a> {
    uid: u32,
    name: &'a str,
    full_name: Option<&'a str>,
    date_of_birth: Option<String>,
    age: Option<u16>,
    nationality: Option<&'a str>,
    /// None where the build's layout cannot tell; the same for `made_by_game`.
    woman: Option<bool>,
    made_by_game: Option<bool>,
    /// For a player on loan, the club he plays for on loan.
    club: Option<&'a str>,
    club_uid: Option<u32>,
    /// None for a player who is not on loan.
    loan: Option<JsonLoan<'a>>,
    positions: Vec<String>,
    current_ability: u16,
    potential_ability: i16,
    height_cm: u16,
    position_ratings: InOrder<String, Option<u8>>,
    /// 1–20, or 0–100 as stored (see `ExportHeader::stored_attributes`), in the game's groups.
    attributes: InOrder<&'static str, u8>,
    personality: InOrder<&'static str, Option<u8>>,
    reputation: Reputation,
    international: International,
    /// Pounds; none when the club has set none.
    asking_price: Option<i32>,
    contract: Option<JsonContract>,
    /// The shares of his next sale that clubs are owed; none where the editor cannot read them.
    sell_on_clauses: Option<Vec<JsonSaleShare<'a>>>,
}

/// The loan of a player: who he belongs to, and until when he is away.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonLoan<'a> {
    parent_club: Option<&'a str>,
    parent_club_uid: Option<u32>,
    /// The loan's last day.
    until: Option<String>,
}

/// A share of a player's next sale that a club is owed.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonSaleShare<'a> {
    club: Option<&'a str>,
    club_uid: u32,
    /// Percent.
    percentage: u8,
    /// For a share of the profit, the fee it is measured from, in pounds; none for a share of the whole fee.
    profit_over: Option<u32>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonContract {
    /// Pounds.
    wage_per_week: i32,
    signed: Option<String>,
    expires: Option<String>,
    joined: Option<String>,
    squad_status: u8,
    squad_status_name: Option<&'static str>,
    /// The game's code for the kind of contract; none where the build's layout does not know where it is.
    contract_type: Option<u8>,
    contract_type_name: Option<&'static str>,
    squad_number: Option<u8>,
    transfer_listed: bool,
    loan_listed: bool,
    clauses: Vec<JsonClause>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonClause {
    /// The game's code for what it is.
    kind: u16,
    name: Option<&'static str>,
    /// Pounds.
    amount: Option<u32>,
    /// Goals, assists, league games, years or a percentage, by kind; for a release clause, the days from the
    /// contract's start until it expires.
    condition: Option<u16>,
    /// The day a release clause expires.
    expires: Option<String>,
}

impl<'a> JsonPlayer<'a> {
    /// The player `d`, with his attributes as stored (0–100) or as shown (1–20).
    fn new(d: &'a PlayerDetails, stored_attributes: bool) -> Self {
        let p = &d.summary;
        let attributes = ATTRIBUTE_GROUPS.iter().flat_map(|(_, keys)| keys.iter().copied());
        Self {
            uid: p.uid,
            name: &p.name,
            full_name: p.full_name.as_deref(),
            date_of_birth: p.date_of_birth.map(iso),
            age: p.age,
            nationality: p.nation.as_deref(),
            woman: p.woman,
            made_by_game: p.made_by_game,
            club: p.club.as_deref(),
            club_uid: p.club_uid,
            loan: d.loan.as_ref().map(|l| JsonLoan {
                parent_club: l.parent.as_deref(),
                parent_club_uid: l.parent_uid,
                until: l.until.map(iso),
            }),
            positions: positions(p),
            current_ability: p.current_ability,
            potential_ability: p.potential_ability,
            height_cm: d.height_cm,
            position_ratings: InOrder(
                RATINGS.iter().map(|&key| (key.to_uppercase(), d.position_ratings.get(key).copied())).collect(),
            ),
            attributes: InOrder(
                attributes
                    .filter_map(|key| Some((key, attribute_value(d.attributes.get(key)?, stored_attributes))))
                    .collect(),
            ),
            personality: InOrder(PERSONALITY.iter().map(|&key| (key, d.personality.get(key).copied())).collect()),
            reputation: d.reputation,
            international: d.international,
            asking_price: d.asking_price,
            contract: d.contract.as_ref().map(|c| JsonContract {
                wage_per_week: c.wage,
                signed: c.signed.map(iso),
                expires: c.expires.map(iso),
                joined: c.joined.map(iso),
                squad_status: c.squad_status,
                squad_status_name: squad_status_name(c.squad_status),
                contract_type: c.contract_type,
                contract_type_name: c.contract_type.and_then(contract_type_name),
                squad_number: c.squad_number,
                transfer_listed: c.transfer_listed,
                loan_listed: c.loan_listed,
                clauses: c
                    .clauses
                    .iter()
                    .map(|clause| JsonClause {
                        kind: clause.kind,
                        name: clause_name(clause.kind),
                        amount: clause.amount,
                        condition: clause.condition,
                        expires: release_clause_expiry(clause, c.signed).map(iso),
                    })
                    .collect(),
            }),
            sell_on_clauses: d.sale_shares.as_ref().map(|shares| {
                shares
                    .iter()
                    .map(|share| JsonSaleShare {
                        club: share.club.as_deref(),
                        club_uid: share.club_uid,
                        percentage: share.percentage,
                        profit_over: share.over,
                    })
                    .collect()
            }),
        }
    }
}

/// A member of staff as a JSON export writes them.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonStaff<'a> {
    uid: u32,
    name: &'a str,
    full_name: Option<&'a str>,
    date_of_birth: Option<String>,
    age: Option<u16>,
    nationality: Option<&'a str>,
    club: Option<&'a str>,
    /// The game's code for the job; a player-coach's coaching jobs are the code plus one.
    job: Option<u8>,
    job_name: Option<&'static str>,
    /// The manager the player controls in this save.
    human_manager: bool,
    current_ability: u16,
    potential_ability: i16,
    /// 1–20, in the game's groups; only those the build's layout places.
    attributes: InOrder<&'static str, u8>,
    personality: InOrder<&'static str, Option<u8>>,
    reputation: Reputation,
    contract: Option<JsonStaffContract>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonStaffContract {
    /// Pounds.
    wage_per_week: i32,
    signed: Option<String>,
    expires: Option<String>,
    joined: Option<String>,
}

impl<'a> From<&'a StaffDetails> for JsonStaff<'a> {
    fn from(d: &'a StaffDetails) -> Self {
        let s = &d.summary;
        let attributes = STAFF_ATTRIBUTE_GROUPS.iter().flat_map(|(_, keys)| keys.iter().copied());
        let job = staff_job(d);
        Self {
            uid: s.uid,
            name: &s.name,
            full_name: s.full_name.as_deref(),
            date_of_birth: s.date_of_birth.map(iso),
            age: s.age,
            nationality: s.nation.as_deref(),
            club: s.club.as_deref(),
            job,
            job_name: job.and_then(job_name),
            human_manager: s.is_human,
            current_ability: s.current_ability,
            potential_ability: s.potential_ability,
            attributes: InOrder(attributes.filter_map(|key| Some((key, d.attributes.get(key)?.value))).collect()),
            personality: InOrder(PERSONALITY.iter().map(|&key| (key, d.personality.get(key).copied())).collect()),
            reputation: d.reputation,
            contract: d.contract.map(|c| JsonStaffContract {
                wage_per_week: c.wage,
                signed: c.signed.map(iso),
                expires: c.expires.map(iso),
                joined: c.joined.map(iso),
            }),
        }
    }
}

/// A club as a JSON export writes it.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonClub<'a> {
    uid: u32,
    name: &'a str,
    short_name: Option<&'a str>,
    women: bool,
    /// The nation the club is from, and its UID.
    nation: Option<&'a str>,
    nation_uid: Option<u32>,
    /// The league its senior team plays in this season, and its UID.
    league: Option<&'a str>,
    league_uid: Option<u32>,
    /// 0–10000, of the senior team.
    reputation: Option<u16>,
    founded: Option<u16>,
    season_tickets: Option<u32>,
    social_media_followers: Option<u32>,
    /// Percentages, by kind of supporter; empty when not known.
    supporter_mix: InOrder<&'static str, u8>,
    /// 1–20; empty when not known.
    supporter_traits: InOrder<&'static str, u8>,
    /// 1–20; corporate only with the full finance record.
    facilities: InOrder<&'static str, u8>,
    stadium: Option<JsonStadium<'a>>,
    /// None for a club without the full finance record: FM keeps finances only for clubs in the leagues being played.
    finances: Option<JsonFinances>,
    /// How many come to its matches, and the least and most the game lets come.
    attendance: Option<crate::Attendance>,
    /// Its rivals, the strongest rivalry first, with the strength of each (1 to 100).
    rivals: &'a [crate::Rival],
    /// What it took in and paid out, item by item in pounds, for this month, last month, this season and last season.
    finance_periods: &'a [crate::FinancePeriod],
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonStadium<'a> {
    name: Option<&'a str>,
    capacity: u32,
    seating: u32,
    /// The capacity in use when it is limited; 0 when it is not.
    capacity_used: u32,
    /// The most it can be expanded to.
    expansion: u32,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct JsonFinances {
    /// Pounds.
    balance: i32,
    /// Pounds.
    transfer_budget: i32,
    /// What the club pays in wages now, pounds a week (the game's "Spending Wage"). Read from the
    /// finance record's `wage_budget`.
    wage_spend_per_week: i32,
    /// The wage limit, pounds a week; minus the spend it is the game's available wage budget. Read
    /// from the finance record's `total_wage_budget`.
    wage_budget_per_week: i32,
    /// The average match ticket, pounds.
    ticket_price: f32,
}

impl<'a> From<&'a ClubDetails> for JsonClub<'a> {
    fn from(d: &'a ClubDetails) -> Self {
        let c = &d.summary;
        let in_order = |keys: &[&'static str], values: &std::collections::BTreeMap<&'static str, u8>| {
            InOrder(keys.iter().filter_map(|&key| Some((key, *values.get(key)?))).collect())
        };
        Self {
            uid: c.uid,
            name: &c.name,
            short_name: c.short_name.as_deref(),
            women: c.women,
            nation: c.nation.as_deref(),
            nation_uid: c.nation_uid,
            league: c.league.as_deref(),
            league_uid: c.league_uid,
            reputation: c.reputation,
            founded: c.founded,
            season_tickets: d.season_tickets,
            social_media_followers: d.social_media,
            supporter_mix: in_order(&SUPPORTER_MIX, &d.supporter_mix),
            supporter_traits: in_order(&SUPPORTER_TRAITS, &d.supporter_traits),
            facilities: in_order(&FACILITIES, &d.facilities),
            stadium: d.stadium.as_ref().map(|s| JsonStadium {
                name: s.name.as_deref(),
                capacity: s.capacity,
                seating: s.seating,
                capacity_used: s.used,
                expansion: s.expansion,
            }),
            finances: d.finances.map(|f| JsonFinances {
                balance: f.balance,
                transfer_budget: f.transfer_budget,
                wage_spend_per_week: f.wage_budget,
                wage_budget_per_week: f.total_wage_budget,
                ticket_price: pence(f.ticket_price),
            }),
            attendance: d.attendance,
            rivals: &d.rivals,
            finance_periods: &d.finance_periods,
        }
    }
}

/// Keys and values written as one JSON object, in their order.
struct InOrder<K, V>(Vec<(K, V)>);

impl<K: Serialize, V: Serialize> Serialize for InOrder<K, V> {
    fn serialize<S: Serializer>(&self, serializer: S) -> Result<S::Ok, S::Error> {
        serializer.collect_map(self.0.iter().map(|(key, value)| (key, value)))
    }
}

/// "2027-01-02".
fn iso(date: FmDate) -> String {
    format!("{:04}-{:02}-{:02}", date.year, date.month, date.day)
}

/// Pounds rounded to the penny.
fn pence(pounds: f32) -> f32 {
    (pounds * 100.0).round() / 100.0
}

/// A value as text; nothing for none.
fn text<T: ToString>(value: Option<T>) -> String {
    value.map_or_else(String::new, |value| value.to_string())
}

/// The positions he plays (rated 15 or more), best first, as the game abbreviates them: "AMR", "AML".
fn positions(player: &PlayerSummary) -> Vec<String> {
    player.positions.iter().map(|key| key.to_uppercase()).collect()
}

/// The amount of the contract's minimum fee release clause, if it has one.
fn release_clause(contract: &Contract) -> Option<u32> {
    contract.clauses.iter().find(|clause| clause.kind == RELEASE_CLAUSE).and_then(|clause| clause.amount)
}

/// The clauses and bonuses of a contract in words, apart by semicolons: "Minimum fee release clause: 100000000 GBP;
/// Yearly wage rise: 10%".
fn clauses_text(contract: &Contract) -> String {
    contract.clauses.iter().map(|clause| clause_text(clause, contract.signed)).collect::<Vec<_>>().join("; ")
}

/// A clause or bonus in words, with what it pays and depends on: "Seasonal landmark goal bonus: 250000 GBP, 25 goals",
/// "Minimum fee release clause: 50000000 GBP, expires 2029-09-01"; `signed`, the contract's start, dates a release
/// clause's expiry.
fn clause_text(clause: &crate::Clause, signed: Option<FmDate>) -> String {
    let name = clause_name(clause.kind).map_or_else(|| format!("Clause {}", clause.kind), str::to_owned);
    let condition = match (release_clause_expiry(clause, signed), clause.condition) {
        (Some(expires), _) => Some(format!("expires {}", iso(expires))),
        // A mark, not a day (see `MOST_RELEASE_CLAUSE_DAYS`).
        (None, Some(_)) if release_clause_never_expires(clause) => None,
        (None, Some(value)) => Some(condition_text(clause.kind, value)),
        (None, None) => None,
    };
    let amount = clause.amount.map(|amount| match clause.kind {
        // The wage he gets from then on.
        13 | 19 => format!("{amount} GBP a week"),
        _ => format!("{amount} GBP"),
    });
    match (amount, condition) {
        // The percentage of the profit over the amount.
        (Some(amount), Some(condition)) if clause.kind == SELL_ON_PROFIT => {
            format!("{name}: {condition} of the profit over {amount}")
        }
        (Some(amount), Some(condition)) => format!("{name}: {amount}, {condition}"),
        (Some(amount), None) => format!("{name}: {amount}"),
        (None, Some(condition)) => format!("{name}: {condition}"),
        (None, None) => name,
    }
}

/// The shares of a player's next sale that clubs are owed, in words, apart by semicolons: "Manchester City: 25% of the
/// next fee; Real Madrid: 50% of the profit over 10000000 GBP".
fn sale_shares_text(shares: &[crate::SaleShare]) -> String {
    let share = |share: &crate::SaleShare| {
        let club = share.club.clone().unwrap_or_else(|| format!("Club {}", share.club_uid));
        match share.over {
            Some(over) => format!("{club}: {}% of the profit over {over} GBP", share.percentage),
            None => format!("{club}: {}% of the next fee", share.percentage),
        }
    };
    shares.iter().map(share).collect::<Vec<_>>().join("; ")
}

/// The kind of the sell-on clause whose amount is a threshold: the club that sold the player gets the percentage of
/// the profit over it.
const SELL_ON_PROFIT: u16 = 9;

/// The English name of a squad status, by the code a contract holds it as; as the app's English dictionary names it
/// (see docs/recon/fm27-contracts.md).
fn squad_status_name(code: u8) -> Option<&'static str> {
    Some(match code {
        1 => "Star player",
        2 => "Important player",
        3 => "Regular starter",
        4 => "Squad player",
        5 => "Impact sub",
        7 => "Fringe player",
        9 => "Emergency backup",
        10 => "Breakthrough prospect",
        11 => "Future prospect",
        13 => "Youngster",
        14 => "B team regular",
        15 => "First-choice goalkeeper",
        16 => "Cup goalkeeper",
        17 => "Domestic cup goalkeeper",
        20 => "Backup",
        21 => "Emergency backup (goalkeeper)",
        22 => "Surplus to requirements",
        _ => return None,
    })
}

/// The English name of a kind of contract, by the code a contract holds it as; as the app's English dictionary names
/// it.
fn contract_type_name(code: u8) -> Option<&'static str> {
    Some(match code {
        0 => "Part-time contract",
        1 => "Full-time contract",
        2 => "Amateur contract",
        3 => "Youth contract",
        4 => "Non-contract",
        8 | 11 => "Senior contract",
        10 => "Senior minimum salary contract",
        _ => return None,
    })
}

/// The English name of a clause or bonus, by its kind; as the app's English dictionary names it (see
/// docs/recon/fm27-contracts.md).
fn clause_name(kind: u16) -> Option<&'static str> {
    Some(match kind {
        0 => "Minimum fee release clause",
        1 => "Relegation release clause",
        2 => "Non promotion release clause",
        3 => "Yearly wage rise",
        4 => "Promotion wage rise",
        5 => "Relegation wage drop",
        6 => "Release clause for a staff role",
        8 => "Sell on fee percentage",
        9 => "Sell on fee profit percentage",
        10 => "Seasonal landmark goal bonus",
        11 => "One-year extension after league games (final season)",
        12 => "Match highest earner clause",
        13 => "Wage after reaching club league games",
        14 => "Top division promotion wage rise",
        15 => "Top division relegation wage drop",
        16 => "Minimum fee release clause (foreign clubs)",
        17 => "Minimum fee release clause (domestic clubs in higher division)",
        18 => "Minimum fee release clause (domestic clubs)",
        19 => "Wage after reaching international appearances",
        20 => "Percentage of wages paid by sponsor",
        21 => "Percentage of gate receipts paid to player",
        22 => "Optional contract extension by club",
        23 => "Waive club compensation for managerial role",
        25 => "One-year extension after league games (promoted final season)",
        26 => "One-year extension after league games (avoid relegation final season)",
        27 => "Minimum fee release clause (clubs in UEFA Champions League)",
        28 => "MLS guaranteed contract clause",
        29 => "Contract extension after promotion",
        30 => "Injury release clause",
        31 => "Minimum fee release clause (clubs in a continental competition)",
        32 => "Appearance fee",
        33 => "Goal bonus",
        34 => "Clean sheet bonus",
        37 => "International cap bonus",
        38 => "Unused substitute fee",
        39 => "Assist bonus",
        40 => "Seasonal landmark assist bonus",
        41 => "Seasonal landmark combined goal and assist bonus",
        54 => "Not shown in the game (54)",
        55 => "Active relegation release clause",
        56 => "Active non promotion release clause",
        58 => "Not shown in the game (58)",
        63 => "Not shown in the game (63)",
        _ => return None,
    })
}

/// What a clause depends on, in words, by its kind: goals, assists, league games, international matches, years or a
/// percentage; for a release clause whose contract's start is not known, the days after it.
fn condition_text(kind: u16, value: u16) -> String {
    let plural = |one: &str, many: &str| if value == 1 { format!("1 {one}") } else { format!("{value} {many}") };
    match kind {
        10 => plural("goal", "goals"),
        40 => plural("assist", "assists"),
        41 => format!("{value} goals and assists"),
        19 => plural("international appearance", "international appearances"),
        11 | 13 | 25 | 26 => plural("league game", "league games"),
        22 | 29 => plural("year", "years"),
        3 | 4 | 5 | 8 | 9 | 14 | 15 | 20 | 21 => format!("{value}%"),
        _ if RELEASE_CLAUSES.contains(&kind) => format!("expires {} after signing", plural("day", "days")),
        _ => value.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use std::collections::BTreeMap;

    use super::*;
    use crate::clubs::Stadium;
    use crate::{Attribute, Clause, Finances, LoanEnd, POSITIONS};

    fn saka() -> PlayerDetails {
        let summary = PlayerSummary {
            uid: 28122642,
            name: "Bukayo Saka".to_owned(),
            full_name: Some("Bukayo Ayoyinka Saka".to_owned()),
            date_of_birth: Some(FmDate { year: 2001, month: 9, day: 5 }),
            age: Some(25),
            nation: Some("England".to_owned()),
            nation_uid: Some(765),
            club: Some("Arsenal".to_owned()),
            club_uid: Some(602),
            positions: vec!["amr", "aml"],
            contract_expires: Some(FmDate { year: 2031, month: 6, day: 30 }),
            current_ability: 181,
            potential_ability: 188,
            position_ratings: [1; 15],
            attributes: Vec::new(),
            woman: Some(false),
            made_by_game: Some(false),
            height_cm: 178,
            wage: Some(100_000),
            ..PlayerSummary::test(28122642, "Bukayo Saka")
        };
        let attributes: BTreeMap<String, Attribute> = ATTRIBUTE_GROUPS
            .iter()
            .flat_map(|(_, keys)| keys.iter())
            .map(|&key| (key.to_owned(), Attribute::from_raw(70)))
            .collect();
        PlayerDetails {
            summary,
            height_cm: 178,
            asking_price: None,
            reputation: Reputation { home: 8000, current: 7600, world: 7400 },
            international: International { caps: 50, goals: 12, u21_caps: 10, u21_goals: 3 },
            position_ratings: POSITIONS.iter().map(|&key| (key, if key == "amr" { 20 } else { 10 })).collect(),
            personality: PERSONALITY.iter().map(|&key| (key, 15)).collect(),
            made_by_game: Some(false),
            attributes,
            contract: Some(Contract {
                wage: 195_000,
                signed: Some(FmDate { year: 2025, month: 5, day: 23 }),
                expires: Some(FmDate { year: 2031, month: 6, day: 30 }),
                joined: Some(FmDate { year: 2018, month: 7, day: 1 }),
                squad_status: 1,
                contract_type: Some(1),
                squad_number: Some(7),
                transfer_listed: false,
                loan_listed: false,
                loyalty_bonus: 0,
                happiness: 0,
                playing_time_happiness: 0,
                clauses: vec![
                    Clause { index: 0, kind: 0, amount: Some(150_000_000), condition: None },
                    Clause { index: 1, kind: 3, amount: None, condition: Some(10) },
                ],
                concerns: Vec::new(),
            }),
            condition: 10_000,
            match_sharpness: 10_000,
            jadedness: -500,
            morale: 15,
            traits: Vec::new(),
            injuries: Vec::new(),
            bans: Vec::new(),
            ties: Vec::new(),
            tie_room: 0,
            ties_grow: false,
            retirement_known: false,
            retires: None,
            last_club: None,
            sale_shares: None,
            clause_room: 0,
            loan: None,
        }
    }

    /// Saka away on loan from Arsenal: his club is the one he plays for, the loan names the one he belongs to.
    fn lent() -> PlayerDetails {
        let mut player = saka();
        (player.summary.club, player.summary.club_uid) = (Some("Ajax".to_owned()), Some(1013));
        player.loan = Some(LoanDetails {
            club_uid: Some(1013),
            club: Some("Ajax".to_owned()),
            parent_uid: Some(602),
            parent: Some("Arsenal".to_owned()),
            from: Some(FmDate { year: 2026, month: 7, day: 1 }),
            until: Some(FmDate { year: 2027, month: 6, day: 30 }),
            squad_number: Some(7),
            wage: 50_000,
            ends: LoanEnd::Later,
            recalled: false,
            terms: None,
        });
        player
    }

    /// A club with everything a profile can hold, and one outside the leagues being played: no finances, no stadium.
    fn ajax() -> ClubDetails {
        ClubDetails {
            summary: ClubSummary {
                uid: 1013,
                name: "AFC Ajax".to_owned(),
                short_name: Some("Ajax".to_owned()),
                women: false,
                reputation: Some(7_200),
                founded: Some(1900),
                nation: Some("Netherlands".to_owned()),
                nation_uid: Some(157),
                league: Some("Eredivisie".to_owned()),
                league_uid: Some(14),
                league_nation: Some("Netherlands".to_owned()),
                colours: None,
                address: 0,
            },
            season_tickets: Some(42_000),
            social_media: Some(9_500_000),
            supporter_mix: SUPPORTER_MIX.iter().zip([10, 30, 25, 15, 15, 5]).map(|(&key, pct)| (key, pct)).collect(),
            supporter_traits: SUPPORTER_TRAITS.iter().map(|&key| (key, 14)).collect(),
            facilities: FACILITIES.iter().map(|&key| (key, 17)).collect(),
            finances: Some(Finances {
                balance: 61_250_000,
                transfer_budget: 35_180_000,
                wage_budget: 975_000,
                total_wage_budget: 1_060_000,
                ticket_price: 31.456,
            }),
            stadium: Some(Stadium {
                name: Some("Johan Cruijff ArenA".to_owned()),
                capacity: 55_865,
                seating: 55_865,
                used: 0,
                expansion: 60_000,
            }),
            attendance: Some(crate::Attendance { average: 54_000, minimum: 30_000, maximum: 55_865 }),
            rivals: vec![crate::Rival { uid: 1012, name: Some("Feyenoord".to_owned()), strength: 100 }],
            finance_periods: Vec::new(),
        }
    }

    fn amateurs() -> ClubDetails {
        let mut club = ajax();
        club.summary.uid = 99;
        club.summary.name = "Amateurs, Zaterdag".to_owned();
        club.summary.short_name = None;
        club.summary.reputation = None;
        (club.summary.league, club.summary.league_uid, club.summary.league_nation) = (None, None, None);
        club.facilities.remove("corporate");
        club.finances = None;
        club.stadium = None;
        club
    }

    /// A manager with a contract, and one out of work: no club, no contract.
    fn arteta() -> StaffDetails {
        let summary = StaffSummary {
            uid: 2_000_073_164,
            name: "Mikel Arteta".to_owned(),
            full_name: Some("Mikel Arteta Amatriain".to_owned()),
            date_of_birth: Some(FmDate { year: 1982, month: 3, day: 26 }),
            age: Some(44),
            nation: Some("Spain".to_owned()),
            nation_uid: Some(796),
            nation_address: 0,
            club: Some("Arsenal".to_owned()),
            club_uid: Some(602),
            job: Some(16),
            current_ability: 160,
            potential_ability: 170,
            is_human: false,
            attributes: Vec::new(),
            contract_expires: Some(FmDate { year: 2027, month: 6, day: 30 }),
            woman: Some(false),
            address: 0,
            shift: 0,
        };
        let attributes = STAFF_ATTRIBUTE_GROUPS
            .iter()
            .flat_map(|(_, keys)| keys.iter())
            .filter(|&&key| key != "data_analysis")
            .map(|&key| (key.to_owned(), Attribute::from_raw(80)))
            .collect();
        StaffDetails {
            summary,
            reputation: Reputation { home: 8200, current: 7900, world: 7500 },
            personality: PERSONALITY.iter().map(|&key| (key, 17)).collect(),
            attributes,
            club_teams: Vec::new(),
            contract: Some(StaffContract {
                team: None,
                wage: 160_000,
                signed: Some(FmDate { year: 2024, month: 9, day: 12 }),
                expires: Some(FmDate { year: 2027, month: 6, day: 30 }),
                joined: Some(FmDate { year: 2019, month: 12, day: 20 }),
                job: 16,
            }),
            unsackable: None,
            retirement_known: false,
            retires: None,
        }
    }

    fn out_of_work() -> StaffDetails {
        let mut member = arteta();
        member.summary.uid = 42;
        member.summary.name = "Gennaro Gattuso".to_owned();
        member.summary.club = None;
        member.summary.club_uid = None;
        member.summary.job = None;
        member.contract = None;
        member
    }

    fn header() -> ExportHeader {
        ExportHeader {
            writer: "FMLibreEditor test".to_owned(),
            game: "FM27 Steam build 26340721".to_owned(),
            game_date: Some(FmDate { year: 2027, month: 1, day: 2 }),
            stored_attributes: false,
        }
    }

    #[test]
    fn attributes_can_be_written_as_stored() {
        let stored = ExportHeader { stored_attributes: true, ..header() };
        let mut out = Vec::new();
        write_json(&mut out, &stored, std::iter::once(saka())).unwrap();
        let value: serde_json::Value = serde_json::from_str(&String::from_utf8(out).unwrap()).unwrap();
        assert_eq!(value["attributeScale"], "0-100");
        assert_eq!(value["players"][0]["attributes"]["finishing"], 70);
        // Position ratings and abilities are on their own scales either way.
        assert_eq!(value["players"][0]["positionRatings"]["AMR"], 20);

        let mut out = Vec::new();
        write_csv(&mut out, &stored, std::iter::once(saka()), b',').unwrap();
        let text = String::from_utf8(out).unwrap();
        let lines: Vec<&str> = text.trim_start_matches('\u{FEFF}').split("\r\n").collect();
        let names: Vec<&str> = lines[0].split(',').collect();
        let finishing = names.iter().position(|&name| name == "finishing").unwrap();
        assert_eq!(lines[1].split(',').nth(finishing), Some("70"));
    }

    #[test]
    fn csv_has_a_header_and_a_row_of_the_same_length() {
        let mut out = Vec::new();
        write_csv(&mut out, &header(), std::iter::once(saka()), b',').unwrap();
        let text = String::from_utf8(out).unwrap();
        let text = text.strip_prefix('\u{FEFF}').expect("a byte order mark");
        let lines: Vec<&str> = text.split("\r\n").filter(|line| !line.is_empty()).collect();
        assert_eq!(lines.len(), 2);
        let header: Vec<&str> = lines[0].split(',').collect();
        assert_eq!(&header[..4], ["game_date", "uid", "name", "full_name"]);
        assert!(header.contains(&"finishing") && header.contains(&"rating_amr") && header.contains(&"ambition"));
        assert!(!header.contains(&"rating_sw"));
        // The clauses hold no comma, so the row splits like the header.
        let row: Vec<&str> = lines[1].split(',').collect();
        assert_eq!(row.len(), header.len());
        let cell = |name: &str| row[header.iter().position(|&column| column == name).unwrap()];
        assert_eq!(cell("game_date"), "2027-01-02");
        assert_eq!(cell("positions"), "AMR AML");
        assert_eq!(cell("rating_amr"), "20");
        assert_eq!(cell("finishing"), "14");
        assert_eq!(cell("squad_status"), "Star player");
        assert_eq!(cell("contract_type"), "Full-time contract");
        assert_eq!(cell("release_clause_gbp"), "150000000");
        assert_eq!(cell("asking_price_gbp"), "");
        assert_eq!(cell("clauses"), "Minimum fee release clause: 150000000 GBP; Yearly wage rise: 10%");
        // The shares of his next sale were not read.
        assert_eq!(cell("sell_on_clauses"), "");
    }

    #[test]
    fn csv_tells_the_club_by_uid_and_who_a_player_on_loan_belongs_to() {
        let mut unknown = saka();
        (unknown.summary.woman, unknown.summary.made_by_game, unknown.summary.club_uid) = (None, None, None);
        for separator in [b',', b';'] {
            let mut out = Vec::new();
            write_csv(&mut out, &header(), [lent(), saka(), unknown.clone()].into_iter(), separator).unwrap();
            let text = String::from_utf8(out).unwrap();
            let text = text.strip_prefix('\u{FEFF}').expect("a byte order mark");
            let lines: Vec<&str> = text.split("\r\n").filter(|line| !line.is_empty()).collect();
            assert_eq!(lines.len(), 4);
            // Only the clauses hold a separator (the semicolon); every cell read here comes before them.
            let names: Vec<&str> = lines[0].split(char::from(separator)).collect();
            let cell = |line: usize, name: &str| {
                let at = names.iter().position(|&column| column == name).unwrap();
                lines[line].split(char::from(separator)).nth(at).unwrap()
            };
            assert_eq!(cell(1, "club"), "Ajax");
            assert_eq!(cell(1, "club_uid"), "1013");
            assert_eq!(cell(1, "loan_parent_club"), "Arsenal");
            assert_eq!(cell(1, "loan_parent_club_uid"), "602");
            assert_eq!(cell(1, "loan_until"), "2027-06-30");
            assert_eq!(cell(2, "club_uid"), "602");
            assert_eq!(cell(2, "woman"), "false");
            assert_eq!(cell(2, "made_by_game"), "false");
            assert_eq!(cell(2, "loan_parent_club"), "");
            assert_eq!(cell(2, "loan_parent_club_uid"), "");
            assert_eq!(cell(2, "loan_until"), "");
            assert_eq!(cell(3, "woman"), "");
            assert_eq!(cell(3, "made_by_game"), "");
            assert_eq!(cell(3, "club_uid"), "");
        }
    }

    #[test]
    fn json_tells_the_club_by_uid_and_who_a_player_on_loan_belongs_to() {
        let mut unknown = saka();
        (unknown.summary.woman, unknown.summary.made_by_game, unknown.summary.club_uid) = (None, None, None);
        let mut out = Vec::new();
        write_json(&mut out, &header(), [lent(), saka(), unknown].into_iter()).unwrap();
        let value: serde_json::Value = serde_json::from_str(&String::from_utf8(out).unwrap()).unwrap();
        let players = &value["players"];
        assert_eq!(players[0]["clubUid"], 1013);
        assert_eq!(
            players[0]["loan"],
            serde_json::json!({ "parentClub": "Arsenal", "parentClubUid": 602, "until": "2027-06-30" })
        );
        assert_eq!(players[1]["clubUid"], 602);
        assert_eq!(players[1]["woman"], false);
        assert_eq!(players[1]["madeByGame"], false);
        assert_eq!(players[1]["loan"], serde_json::Value::Null);
        assert_eq!(players[2]["woman"], serde_json::Value::Null);
        assert_eq!(players[2]["madeByGame"], serde_json::Value::Null);
        assert_eq!(players[2]["clubUid"], serde_json::Value::Null);
    }

    #[test]
    fn sell_on_clauses_in_words_and_in_json() {
        let share = |club: &str, club_uid, percentage, over| crate::SaleShare {
            player_uid: 28122642,
            club_uid,
            club: Some(club.to_owned()),
            percentage,
            over,
        };
        let shares = vec![share("Manchester City", 679, 50, Some(10_000_000)), share("Fiorentina", 1129, 25, None)];
        assert_eq!(
            sale_shares_text(&shares),
            "Manchester City: 50% of the profit over 10000000 GBP; Fiorentina: 25% of the next fee"
        );
        let mut player = saka();
        player.sale_shares = Some(shares);
        let mut out = Vec::new();
        write_json(&mut out, &header(), [player, saka()].into_iter()).unwrap();
        let value: serde_json::Value = serde_json::from_str(&String::from_utf8(out).unwrap()).unwrap();
        let first = &value["players"][0]["sellOnClauses"];
        assert_eq!(first[0]["club"], "Manchester City");
        assert_eq!(first[0]["clubUid"], 679);
        assert_eq!(first[0]["percentage"], 50);
        assert_eq!(first[0]["profitOver"], 10_000_000);
        assert!(first[1]["profitOver"].is_null());
        // Where they could not be read: none, not an empty list.
        assert!(value["players"][1]["sellOnClauses"].is_null());
    }

    #[test]
    fn clauses_in_words() {
        let clause = |kind, amount, condition| Clause { index: 0, kind, amount, condition };
        let signed = Some(FmDate { year: 2027, month: 7, day: 3 });
        let said = |kind, amount, condition| clause_text(&clause(kind, amount, condition), signed);
        // Ben Schlicke's release clause for domestic clubs in a higher division: 791 days after 3 July 2027.
        assert_eq!(
            said(17, Some(20_000_000), Some(791)),
            "Minimum fee release clause (domestic clubs in higher division): 20000000 GBP, expires 2029-09-01"
        );
        assert_eq!(
            clause_text(&clause(17, Some(20_000_000), Some(791)), None),
            "Minimum fee release clause (domestic clubs in higher division): 20000000 GBP, expires 791 days after signing"
        );
        assert_eq!(said(27, Some(5), None), "Minimum fee release clause (clubs in UEFA Champions League): 5 GBP");
        // Sylla's sell-on clause: 7% of the profit over £2.1M.
        assert_eq!(
            said(9, Some(2_147_579), Some(7)),
            "Sell on fee profit percentage: 7% of the profit over 2147579 GBP"
        );
        assert_eq!(
            said(13, Some(118_462), Some(30)),
            "Wage after reaching club league games: 118462 GBP a week, 30 league games"
        );
        assert_eq!(said(10, Some(250_000), Some(1)), "Seasonal landmark goal bonus: 250000 GBP, 1 goal");
        assert_eq!(said(14, None, Some(20)), "Top division promotion wage rise: 20%");
        assert_eq!(said(56, Some(161_288), None), "Active non promotion release clause: 161288 GBP");
        assert_eq!(
            said(19, Some(158_689), Some(5)),
            "Wage after reaching international appearances: 158689 GBP a week, 5 international appearances"
        );
        // Jon Moncayola's 65,505 is a mark, not the day 2202.
        assert_eq!(said(0, Some(1_000_000), Some(65_505)), "Minimum fee release clause: 1000000 GBP");
        assert_eq!(said(63, None, None), "Not shown in the game (63)");
        assert_eq!(said(99, None, Some(3)), "Clause 99: 3");
    }

    #[test]
    fn every_squad_status_and_contract_type_seen_is_named() {
        for code in [1, 2, 3, 4, 5, 7, 9, 10, 11, 13, 14, 15, 16, 17, 20, 21, 22] {
            assert!(squad_status_name(code).is_some(), "{code}");
        }
        assert_eq!(squad_status_name(4), Some("Squad player"));
        for code in [0, 1, 2, 3, 4, 8, 10, 11] {
            assert!(contract_type_name(code).is_some(), "{code}");
        }
        assert_eq!(contract_type_name(8), contract_type_name(11));
    }

    #[test]
    fn csv_quotes_what_holds_the_separator() {
        let mut out = Vec::new();
        write_csv_row(&mut out, ["plain", "a;b", "say \"hi\"", "a,b"].into_iter(), b';').unwrap();
        assert_eq!(String::from_utf8(out).unwrap(), "plain;\"a;b\";\"say \"\"hi\"\"\";a,b\r\n");
    }

    #[test]
    fn json_reads_back_in_order() {
        let mut out = Vec::new();
        write_json(&mut out, &header(), [saka(), saka()].into_iter()).unwrap();
        let text = String::from_utf8(out).unwrap();
        let value: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(value["gameDate"], "2027-01-02");
        assert_eq!(value["players"].as_array().unwrap().len(), 2);
        let player = &value["players"][0];
        assert_eq!(player["positions"], serde_json::json!(["AMR", "AML"]));
        assert_eq!(player["attributes"]["finishing"], 14);
        assert_eq!(player["positionRatings"]["AMR"], 20);
        assert_eq!(player["contract"]["squadStatusName"], "Star player");
        assert_eq!(player["contract"]["contractType"], 1);
        assert_eq!(player["contract"]["contractTypeName"], "Full-time contract");
        assert_eq!(player["contract"]["clauses"][0]["amount"], 150_000_000);
        assert_eq!(player["contract"]["clauses"][0]["expires"], serde_json::Value::Null);
        // The object keeps the order it was written in: the UID first, the attributes in the game's groups.
        let line = text.lines().find(|line| line.contains("28122642")).unwrap();
        assert!(line.trim_start().starts_with("{\"uid\":28122642,\"name\":\"Bukayo Saka\""));
        assert!(line.find("\"corners\"").unwrap() < line.find("\"finishing\"").unwrap());
    }

    #[test]
    fn staff_csv_has_a_header_and_rows_of_the_same_length() {
        let mut out = Vec::new();
        write_staff_csv(&mut out, &header(), [arteta(), out_of_work()].into_iter(), b',').unwrap();
        let text = String::from_utf8(out).unwrap();
        let text = text.strip_prefix('\u{FEFF}').expect("a byte order mark");
        let lines: Vec<&str> = text.split("\r\n").filter(|line| !line.is_empty()).collect();
        assert_eq!(lines.len(), 3);
        let header: Vec<&str> = lines[0].split(',').collect();
        assert_eq!(&header[..4], ["game_date", "uid", "name", "full_name"]);
        assert!(header.contains(&"tactical_knowledge") && header.contains(&"ambition"));
        let row: Vec<&str> = lines[1].split(',').collect();
        assert_eq!(row.len(), header.len());
        let cell = |row: &[&str], name: &str| row[header.iter().position(|&column| column == name).unwrap()].to_owned();
        assert_eq!(cell(&row, "game_date"), "2027-01-02");
        assert_eq!(cell(&row, "job_code"), "16");
        assert_eq!(cell(&row, "job"), "Manager");
        assert_eq!(cell(&row, "human_manager"), "false");
        assert_eq!(cell(&row, "tactical"), "16");
        // An attribute the layout does not place is empty.
        assert_eq!(cell(&row, "data_analysis"), "");
        assert_eq!(cell(&row, "ambition"), "17");
        assert_eq!(cell(&row, "reputation_world"), "7500");
        assert_eq!(cell(&row, "wage_per_week_gbp"), "160000");
        assert_eq!(cell(&row, "contract_expires"), "2027-06-30");
        // Without a club or a contract, those cells are empty, and the row is as long as the header.
        let row: Vec<&str> = lines[2].split(',').collect();
        assert_eq!(row.len(), header.len());
        assert_eq!(cell(&row, "club"), "");
        assert_eq!(cell(&row, "job_code"), "");
        assert_eq!(cell(&row, "job"), "");
        assert_eq!(cell(&row, "wage_per_week_gbp"), "");
    }

    #[test]
    fn staff_json_reads_back_in_order() {
        let mut out = Vec::new();
        write_staff_json(&mut out, &header(), [arteta(), out_of_work()].into_iter()).unwrap();
        let text = String::from_utf8(out).unwrap();
        let value: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(value["gameDate"], "2027-01-02");
        assert_eq!(value["attributeScale"], "1-20");
        assert_eq!(value["staff"].as_array().unwrap().len(), 2);
        let manager = &value["staff"][0];
        assert_eq!(manager["job"], 16);
        assert_eq!(manager["jobName"], "Manager");
        assert_eq!(manager["humanManager"], false);
        assert_eq!(manager["attributes"]["tactical"], 16);
        assert!(manager["attributes"].get("data_analysis").is_none());
        assert_eq!(manager["reputation"]["world"], 7500);
        assert_eq!(manager["contract"]["wagePerWeek"], 160_000);
        assert_eq!(manager["contract"]["joined"], "2019-12-20");
        let free = &value["staff"][1];
        assert_eq!(free["club"], serde_json::Value::Null);
        assert_eq!(free["job"], serde_json::Value::Null);
        assert_eq!(free["contract"], serde_json::Value::Null);
        // The object keeps the order it was written in: the UID first, the attributes in the game's groups.
        let line = text.lines().find(|line| line.contains("2000073164")).unwrap();
        assert!(line.trim_start().starts_with("{\"uid\":2000073164,\"name\":\"Mikel Arteta\""));
        assert!(line.find("\"attacking\"").unwrap() < line.find("\"physiotherapy\"").unwrap());
    }

    #[test]
    fn club_csv_has_a_header_and_a_row_of_the_same_length() {
        let mut out = Vec::new();
        write_club_csv(&mut out, &header(), [ajax(), amateurs()].into_iter(), b';').unwrap();
        let text = String::from_utf8(out).unwrap();
        let text = text.strip_prefix('\u{FEFF}').expect("a byte order mark");
        let lines: Vec<&str> = text.split("\r\n").filter(|line| !line.is_empty()).collect();
        assert_eq!(lines.len(), 3);
        let header: Vec<&str> = lines[0].split(';').collect();
        assert_eq!(&header[..4], ["game_date", "uid", "name", "short_name"]);
        let row: Vec<&str> = lines[1].split(';').collect();
        assert_eq!(row.len(), header.len());
        let cell = |row: &[&str], name: &str| row[header.iter().position(|&column| column == name).unwrap()].to_owned();
        assert_eq!(cell(&row, "game_date"), "2027-01-02");
        assert_eq!(cell(&row, "short_name"), "Ajax");
        assert_eq!(cell(&row, "women"), "false");
        assert_eq!(cell(&row, "nation"), "Netherlands");
        assert_eq!(cell(&row, "league"), "Eredivisie");
        assert_eq!(cell(&row, "supporters_hardcore_pct"), "10");
        assert_eq!(cell(&row, "supporter_loyalty"), "14");
        assert_eq!(cell(&row, "training_facilities"), "17");
        assert_eq!(cell(&row, "corporate_facilities"), "17");
        assert_eq!(cell(&row, "stadium"), "Johan Cruijff ArenA");
        assert_eq!(cell(&row, "transfer_budget_gbp"), "35180000");
        assert_eq!(cell(&row, "wage_spend_per_week_gbp"), "975000");
        assert_eq!(cell(&row, "wage_budget_per_week_gbp"), "1060000");
        assert_eq!(cell(&row, "ticket_price_gbp"), "31,46");
        // Without finances or a stadium, their cells are empty, and the row is as long as the header.
        let row: Vec<&str> = lines[2].split(';').collect();
        assert_eq!(row.len(), header.len());
        assert_eq!(cell(&row, "balance_gbp"), "");
        assert_eq!(cell(&row, "corporate_facilities"), "");
        assert_eq!(cell(&row, "stadium_capacity"), "");
        assert_eq!(cell(&row, "reputation"), "");
        assert_eq!(cell(&row, "league"), "");
    }

    #[test]
    fn club_csv_quotes_a_name_with_a_comma() {
        let mut out = Vec::new();
        write_club_csv(&mut out, &header(), std::iter::once(amateurs()), b',').unwrap();
        let text = String::from_utf8(out).unwrap();
        assert!(text.contains(",\"Amateurs, Zaterdag\","));
    }

    #[test]
    fn club_csv_writes_the_ticket_price_to_the_penny_with_a_point_beside_commas() {
        let mut out = Vec::new();
        write_club_csv(&mut out, &header(), std::iter::once(ajax()), b',').unwrap();
        let text = String::from_utf8(out).unwrap();
        // The totals of the four periods come after it, empty for a club without them.
        assert!(text.contains(",31.46,"));
    }

    #[test]
    fn club_json_reads_back_in_order() {
        let mut out = Vec::new();
        write_club_json(&mut out, &header(), [ajax(), amateurs()].into_iter()).unwrap();
        let text = String::from_utf8(out).unwrap();
        let value: serde_json::Value = serde_json::from_str(&text).unwrap();
        assert_eq!(value["gameDate"], "2027-01-02");
        assert_eq!(value["currency"], "GBP");
        assert!(value.get("attributeScale").is_none());
        assert_eq!(value["clubs"].as_array().unwrap().len(), 2);
        let club = &value["clubs"][0];
        assert_eq!(club["shortName"], "Ajax");
        assert_eq!(club["socialMediaFollowers"], 9_500_000);
        assert_eq!(club["supporterMix"]["fair_weather"], 15);
        assert_eq!(club["supporterMix"]["corporate"], 15);
        assert_eq!(club["supporterMix"]["casual"], 5);
        assert_eq!(club["facilities"]["corporate"], 17);
        assert_eq!(club["stadium"]["capacityUsed"], 0);
        assert_eq!(club["finances"]["transferBudget"], 35_180_000);
        assert_eq!(club["finances"]["wageSpendPerWeek"], 975_000);
        assert_eq!(club["finances"]["wageBudgetPerWeek"], 1_060_000);
        assert_eq!(club["finances"]["ticketPrice"], 31.46);
        let amateurs = &value["clubs"][1];
        assert_eq!(amateurs["finances"], serde_json::Value::Null);
        assert_eq!(amateurs["stadium"], serde_json::Value::Null);
        assert!(amateurs["facilities"].get("corporate").is_none());
        // The object keeps the order it was written in: the UID first, the supporters in the order the game keeps them.
        let line = text.lines().find(|line| line.contains("\"uid\":1013")).unwrap();
        assert!(line.trim_start().starts_with("{\"uid\":1013,\"name\":\"AFC Ajax\""));
        assert!(line.find("\"hardcore\"").unwrap() < line.find("\"casual\"").unwrap());
        let facilities = line.find("\"facilities\"").unwrap();
        assert!(line[facilities..].find("\"training\"").unwrap() < line[facilities..].find("\"corporate\"").unwrap());
    }

    /// A change of this session, and one from an earlier session that was undone and had been part of a mass edit.
    fn change_rows() -> Vec<ChangeRow> {
        vec![
            ChangeRow {
                time: "2027-01-02T14:05:09+03:00".to_owned(),
                name: "Bukayo Saka".to_owned(),
                uid: 28122642,
                entity: Entity::Player,
                field: "attribute.finishing".to_owned(),
                field_label: "Finishing".to_owned(),
                old: 70,
                new: 85,
                old_shown: "14".to_owned(),
                new_shown: "17".to_owned(),
                notes: String::new(),
                batch: None,
                undone_at: None,
                earlier: false,
                in_game: None,
            },
            ChangeRow {
                time: "2027-01-01T09:30:00+03:00".to_owned(),
                name: "AFC Ajax".to_owned(),
                uid: 1013,
                entity: Entity::Club,
                field: "finance.transfer_budget".to_owned(),
                field_label: "Transfer budget".to_owned(),
                old: 5_000_000,
                new: 25_000_000,
                old_shown: "£5,000,000".to_owned(),
                new_shown: "£25,000,000".to_owned(),
                notes: "Fee £5,000,000".to_owned(),
                batch: Some(3),
                undone_at: Some("2027-01-02T10:00:00+03:00".to_owned()),
                earlier: true,
                in_game: Some(false),
            },
        ]
    }

    #[test]
    fn changes_csv_has_a_header_and_rows_of_the_same_length() {
        let mut out = Vec::new();
        let exported = export_changes(change_rows(), ExportFormat::CsvSemicolon, &mut out).unwrap();
        assert_eq!(exported, Exported { count: 2, skipped: 0 });
        let text = String::from_utf8(out).unwrap();
        let text = text.strip_prefix('\u{FEFF}').expect("a byte order mark");
        let lines: Vec<&str> = text.split("\r\n").filter(|line| !line.is_empty()).collect();
        assert_eq!(lines.len(), 3);
        let header: Vec<&str> = lines[0].split(';').collect();
        assert_eq!(
            header,
            [
                "time",
                "name",
                "uid",
                "entity",
                "field",
                "field_label",
                "old",
                "new",
                "old_shown",
                "new_shown",
                "notes",
                "mass_edit",
                "undone_at",
                "earlier",
                "in_game"
            ]
        );
        let cell = |row: &[&str], name: &str| row[header.iter().position(|&column| column == name).unwrap()].to_owned();
        // A change made on its own, this session: nothing in the cells that do not apply.
        let row: Vec<&str> = lines[1].split(';').collect();
        assert_eq!(row.len(), header.len());
        assert_eq!(cell(&row, "time"), "2027-01-02T14:05:09+03:00");
        assert_eq!(cell(&row, "uid"), "28122642");
        assert_eq!(cell(&row, "entity"), "player");
        assert_eq!(cell(&row, "field"), "attribute.finishing");
        assert_eq!((cell(&row, "old"), cell(&row, "new")), ("70".to_owned(), "85".to_owned()));
        assert_eq!((cell(&row, "old_shown"), cell(&row, "new_shown")), ("14".to_owned(), "17".to_owned()));
        assert_eq!(cell(&row, "notes"), "");
        assert_eq!(cell(&row, "mass_edit"), "");
        assert_eq!(cell(&row, "undone_at"), "");
        assert_eq!(cell(&row, "earlier"), "false");
        assert_eq!(cell(&row, "in_game"), "");
        // An undone change of an earlier session that the game did not hold, from a mass edit; with commas in its
        // shown amounts, which a file with semicolons leaves as they are.
        let row: Vec<&str> = lines[2].split(';').collect();
        assert_eq!(row.len(), header.len());
        assert_eq!(cell(&row, "entity"), "club");
        assert_eq!(cell(&row, "old_shown"), "£5,000,000");
        assert_eq!(cell(&row, "notes"), "Fee £5,000,000");
        assert_eq!(cell(&row, "mass_edit"), "3");
        assert_eq!(cell(&row, "undone_at"), "2027-01-02T10:00:00+03:00");
        assert_eq!(cell(&row, "earlier"), "true");
        assert_eq!(cell(&row, "in_game"), "false");
    }

    #[test]
    fn changes_csv_with_commas_quotes_what_holds_one() {
        let mut changes = change_rows();
        changes[1].name = "Amateurs, \"Zaterdag\"".to_owned();
        let mut out = Vec::new();
        export_changes(changes, ExportFormat::Csv, &mut out).unwrap();
        let text = String::from_utf8(out).unwrap();
        assert!(text.contains(",\"Amateurs, \"\"Zaterdag\"\"\","));
        assert!(text.contains(",\"£5,000,000\",\"£25,000,000\",\"Fee £5,000,000\","));
        // The first change holds no comma, so it is written as it is.
        assert!(text.contains(
            "2027-01-02T14:05:09+03:00,Bukayo Saka,28122642,player,attribute.finishing,Finishing,70,85,14,17,,,,false,\r\n"
        ));
    }

    #[test]
    fn the_change_log_is_not_written_as_json() {
        let mut out = Vec::new();
        let err = export_changes(change_rows(), ExportFormat::Json, &mut out).unwrap_err();
        assert_eq!(err.kind(), io::ErrorKind::InvalidInput);
        assert!(out.is_empty());
    }

    #[test]
    fn the_window_sends_changes_in_camel_case_without_what_does_not_apply() {
        // As `JSON.stringify` writes a row of the window: a value that is undefined is not there at all.
        let sent = r#"{"time":"2027-01-02T14:05:09+03:00","name":"Bukayo Saka","uid":28122642,"entity":"player",
            "field":"attribute.finishing","fieldLabel":"Finishing","old":70,"new":85,"oldShown":"14","newShown":"17",
            "notes":"","batch":null,"undoneAt":null,"earlier":false}"#;
        let row: ChangeRow = serde_json::from_str(sent).unwrap();
        assert_eq!(row.entity, Entity::Player);
        assert_eq!((row.old, row.new), (70, 85));
        assert_eq!((row.batch, row.undone_at, row.in_game), (None, None, None));
    }
}
