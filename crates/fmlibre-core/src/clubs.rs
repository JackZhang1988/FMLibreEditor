use std::collections::{BTreeMap, BTreeSet, HashMap};

use fmlibre_mem::{Module, Process, is_user_pointer};
use serde::Serialize;

use crate::calibrate::ArrayRef;
use crate::index::{Listed, SearchIndex};
use crate::profile::{ClubFinanceLayout, Layout, StadiumLayout};
use crate::rtti::{class_of, mangled};
use crate::text::{fold, read_fm_string};

/// Supporter-mix percentages in the order FM stores them, as the game's Supporter Profile names them.
pub const SUPPORTER_MIX: [&str; 6] = ["hardcore", "core", "family", "fair_weather", "corporate", "casual"];

/// Supporter traits (1–20) in the order FM stores them.
pub const SUPPORTER_TRAITS: [&str; 6] = ["loyalty", "passion", "patience", "affluence", "temperament", "expectations"];

/// A club's two colours as the game has them: the one it writes the club's name in, and the one it writes it on.
/// Galatasaray's are yellow on red, Beşiktaş's black on white. Each is 0xRRGGBB.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
pub struct ClubColours {
    pub foreground: u32,
    pub background: u32,
}

/// One colour from the four bytes the game keeps it in: blue, green, red and 0xFF. None for anything else, so that a
/// place that holds no colour gives none.
fn colour_of(bytes: [u8; 4]) -> Option<u32> {
    let [blue, green, red, alpha] = bytes;
    (alpha == 0xFF).then(|| u32::from_be_bytes([0, red, green, blue]))
}

/// The colours in the record at `record`, where the layout places them and both are colours.
pub(crate) fn read_colours(process: &Process, layout: &Layout, record: u64) -> Option<ClubColours> {
    let (foreground, background) = layout.club.foreground_colour.zip(layout.club.background_colour)?;
    if !is_user_pointer(record) {
        return None;
    }
    let colour = |at: u64| colour_of(process.read_u32(record + at).ok()?.to_le_bytes());
    Some(ClubColours { foreground: colour(foreground)?, background: colour(background)? })
}

/// The fields shown in club lists.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClubSummary {
    pub uid: u32,
    /// Full name, e.g. "Tottenham Hotspur".
    pub name: String,
    pub short_name: Option<String>,
    /// A women's club.
    pub women: bool,
    /// 0–10000, from the senior team.
    pub reputation: Option<u16>,
    pub founded: Option<u16>,
    /// The nation the club is from, as its profile in the game names it (Wales for Cardiff City, who play in England),
    /// in the game's language, and its UID.
    pub nation: Option<String>,
    pub nation_uid: Option<u32>,
    /// The league its senior team plays in this season, in the game's language, its UID and the nation whose league it
    /// is; none for a club outside the leagues.
    pub league: Option<String>,
    pub league_uid: Option<u32>,
    pub league_nation: Option<String>,
    /// Its colours, where the layout places them.
    pub colours: Option<ClubColours>,
    #[serde(skip)]
    pub address: u64,
}

impl Listed for ClubSummary {
    fn uid(&self) -> u32 {
        self.uid
    }

    fn names(&self) -> String {
        match &self.short_name {
            Some(short) => format!("{} {short}", self.name),
            None => self.name.clone(),
        }
    }

    fn display_name(&self) -> &str {
        &self.name
    }

    fn rank(&self) -> i32 {
        self.reputation.map_or(-1, i32::from)
    }
}

pub type ClubIndex = SearchIndex<ClubSummary>;

/// Reads every club. Entries without a name (a few special records share the array)
/// are skipped. Only reads memory.
pub fn read_clubs(
    process: &Process,
    module: &Module,
    array: &ArrayRef,
    layout: &Layout,
) -> fmlibre_mem::Result<Vec<ClubSummary>> {
    let c = &layout.club;
    let (begin, count) = array.locate(process, module)?;
    let pointers = process.read_bytes(begin, (count * 8) as usize)?;
    let mut buf = vec![0u8; c.end() as usize];
    // Clubs share their nations and leagues: each is read once.
    let mut nations = HashMap::new();
    let mut leagues = HashMap::new();

    let mut clubs = Vec::with_capacity(count as usize);
    for chunk in pointers.as_chunks::<8>().0 {
        let object = u64::from_le_bytes(*chunk);
        if !is_user_pointer(object) || process.read_into(object, &mut buf).is_err() {
            continue;
        }
        let u64_at =
            |offset: u64| u64::from_le_bytes(buf[offset as usize..offset as usize + 8].try_into().expect("8 bytes"));
        let Some(name) = read_fm_string(process, u64_at(c.name)) else {
            continue;
        };
        let info = u64_at(c.info);
        let senior = senior_team(process, u64_at(c.teams));
        let nation = c.nation.and_then(|at| nation_named(process, layout, &mut nations, u64_at(at)));
        let league = senior
            .zip(layout.team.competition)
            .and_then(|(team, at)| process.read_u64(team + at).ok())
            .and_then(|competition| league_named(process, layout, &mut nations, &mut leagues, competition));
        let (nation_uid, nation) = nation.unzip();
        let (league_uid, league, league_nation) = match league {
            Some((uid, name, nation)) => (Some(uid), Some(name), nation),
            None => (None, None, None),
        };
        clubs.push(ClubSummary {
            uid: u32::from_le_bytes(buf[c.uid as usize..c.uid as usize + 4].try_into().expect("4 bytes")),
            name,
            short_name: read_fm_string(process, u64_at(c.short_name)),
            women: buf[c.women as usize] == 1,
            reputation: senior.and_then(|team| read_u16(process, team + layout.team.reputation)),
            founded: is_user_pointer(info)
                .then(|| read_u16(process, info + layout.club_info.founded))
                .flatten()
                .filter(|&year| year > 1800),
            nation,
            nation_uid,
            league,
            league_uid,
            league_nation,
            colours: c.attendance_record.and_then(|at| read_colours(process, layout, u64_at(at))),
            address: object,
        });
    }
    Ok(clubs)
}

/// The UID and name of the nation at `nation`, read once for all the clubs (`seen`); none where it is no nation.
fn nation_named(
    process: &Process,
    layout: &Layout,
    seen: &mut HashMap<u64, Option<(u32, String)>>,
    nation: u64,
) -> Option<(u32, String)> {
    if !is_user_pointer(nation) {
        return None;
    }
    seen.entry(nation)
        .or_insert_with(|| {
            let uid = process.read_u32(nation + layout.nation.uid).ok()?;
            Some((uid, read_fm_string(process, process.read_u64(nation + layout.nation.name).ok()?)?))
        })
        .clone()
}

/// A league: its UID, its name and the name of the nation whose league it is.
type LeagueNamed = (u32, String, Option<String>);

/// The league at `competition`, read once for all the clubs (`seen`); none where the layout does not place
/// competitions, or it is no competition.
fn league_named(
    process: &Process,
    layout: &Layout,
    nations: &mut HashMap<u64, Option<(u32, String)>>,
    seen: &mut HashMap<u64, Option<LeagueNamed>>,
    competition: u64,
) -> Option<LeagueNamed> {
    let comp = layout.competition.as_ref()?;
    if !is_user_pointer(competition) {
        return None;
    }
    if let Some(known) = seen.get(&competition) {
        return known.clone();
    }
    let read = || {
        let uid = process.read_u32(competition + comp.uid).ok()?;
        let name = read_fm_string(process, process.read_u64(competition + comp.name).ok()?)?;
        Some((uid, name))
    };
    let league = read().map(|(uid, name)| {
        let nation = comp
            .nation
            .and_then(|at| process.read_u64(competition + at).ok())
            .and_then(|nation| nation_named(process, layout, nations, nation))
            .map(|(_, name)| name);
        (uid, name, nation)
    });
    seen.insert(competition, league.clone());
    league
}

/// A league the clubs play in, for the club list's filter.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct League {
    pub uid: u32,
    /// In the game's language.
    pub name: String,
    /// The nation whose league it is.
    pub nation: Option<String>,
    /// How many of the clubs play in it.
    pub clubs: usize,
    /// The highest reputation among those clubs, 0–10000: a nation's top league comes first.
    pub reputation: u16,
}

/// The leagues `clubs` play in: by the name of their nation (leagues without one last), then a nation's best known
/// first.
pub fn leagues<'a>(clubs: impl IntoIterator<Item = &'a ClubSummary>) -> Vec<League> {
    let mut by_uid: HashMap<u32, League> = HashMap::new();
    for club in clubs {
        let (Some(uid), Some(name)) = (club.league_uid, &club.league) else {
            continue;
        };
        let league = by_uid.entry(uid).or_insert_with(|| League {
            uid,
            name: name.clone(),
            nation: club.league_nation.clone(),
            clubs: 0,
            reputation: 0,
        });
        league.clubs += 1;
        league.reputation = league.reputation.max(club.reputation.unwrap_or(0));
    }
    let mut leagues: Vec<League> = by_uid.into_values().collect();
    leagues.sort_by_cached_key(|league| {
        (
            league.nation.is_none(),
            league.nation.as_deref().map(fold),
            std::cmp::Reverse(league.reputation),
            fold(&league.name),
            league.uid,
        )
    });
    leagues
}

/// The first of a club's teams, which is its senior team.
fn senior_team(process: &Process, teams: u64) -> Option<u64> {
    if !is_user_pointer(teams) {
        return None;
    }
    process.read_u64(teams).ok().filter(|&team| is_user_pointer(team))
}

fn read_u16(process: &Process, addr: u64) -> Option<u16> {
    let bytes = process.read_bytes(addr, 2).ok()?;
    Some(u16::from_le_bytes([bytes[0], bytes[1]]))
}

/// Everything the club profile shows.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ClubDetails {
    #[serde(flatten)]
    pub summary: ClubSummary,
    pub season_tickets: Option<u32>,
    pub social_media: Option<u32>,
    /// Supporter-mix percentages by [`SUPPORTER_MIX`] key; empty when unknown.
    pub supporter_mix: BTreeMap<&'static str, u8>,
    /// Supporter traits (1–20) by [`SUPPORTER_TRAITS`] key; empty when unknown.
    pub supporter_traits: BTreeMap<&'static str, u8>,
    /// training, youth_facilities, youth_coaching, youth_recruitment and, with full
    /// finances, corporate (1–20).
    pub facilities: BTreeMap<&'static str, u8>,
    /// Only clubs with the full finance record have these.
    pub finances: Option<Finances>,
    /// The stadium the senior team plays at, when the layout knows where it is and it looks real.
    pub stadium: Option<Stadium>,
    /// How many come to its matches, and the least and most the game lets come; where the layout places them.
    pub attendance: Option<Attendance>,
    /// Its rivals, the strongest rivalry first; empty where the layout does not place them.
    pub rivals: Vec<Rival>,
    /// What it took in and paid out, item by item: this month, last month, this season and last season. Only clubs
    /// with the full finance record have them, where the layout places them.
    pub finance_periods: Vec<FinancePeriod>,
}

/// How many come to a club's matches, as the game keeps it with the least and most it lets come.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Attendance {
    pub average: u32,
    pub minimum: u32,
    pub maximum: u32,
}

/// One of a club's rivals: the club, and the strength of the rivalry (1 to 100), which the game shows from
/// [`SHOWN_RIVALRY`] up: from [`FIERCE_RIVALRY`] up as a fierce rivalry, the rest as other rivals.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Rival {
    pub uid: u32,
    pub name: Option<String>,
    pub strength: u8,
}

/// The relation under which a club lists a rival.
pub const RIVAL: u8 = 5;
/// The least strength the game shows a rivalry for, on a club's Club Info page, and the least it calls fierce: Chelsea
/// (85) is among Arsenal's Rivalries, Manchester United (80) among its Other Rivals.
pub const SHOWN_RIVALRY: u8 = 50;
pub const FIERCE_RIVALRY: u8 = 85;

/// What a club took in and paid out over one period, item by item, in pounds.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FinancePeriod {
    /// `thisMonth`, `lastMonth`, `thisSeason` or `lastSeason`.
    pub period: &'static str,
    /// Each item the game names, in the order of its Income page, and `unnamed` for what it keeps at places not
    /// matched to a row yet; together they make the page's total.
    pub income: Vec<FinanceItem>,
    /// The same for its Expenditure page.
    pub expenditure: Vec<FinanceItem>,
}

/// One item of a period: its key and the pounds.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FinanceItem {
    pub key: &'static str,
    pub amount: i64,
}

/// The periods of [`crate::profile::ClubFinanceLayout::periods`], in their order.
pub const FINANCE_PERIODS: [&str; 4] = ["thisMonth", "lastMonth", "thisSeason", "lastSeason"];

/// Where a block of a period keeps each item, as `i32` pounds: the expenditure from `+0x00` to `+0x98`, the income
/// from `+0x9C` to `+0xE0` (RootTourist, #295). Tax is the sum of four places, as the game's page shows it.
pub const FINANCE_ITEMS: &[(&str, bool, &[u64])] = &[
    ("gate_receipts", true, &[0x9C]),
    ("season_tickets", true, &[0xA4]),
    ("tv_revenue", true, &[0xD4]),
    ("merchandising", true, &[0xB0]),
    ("players_sold", true, &[0xB4]),
    ("prize_money", true, &[0xD0]),
    ("interest", true, &[0xA8]),
    ("sponsorship", true, &[0xB8]),
    ("match_day_income", true, &[0xBC]),
    ("corporate_facilities", true, &[0xD8]),
    ("grants", true, &[0xC8]),
    ("solidarity_payments", true, &[0xDC]),
    ("loan_income", true, &[0xE0]),
    ("other_income", true, &[0xA0]),
    ("player_wages", false, &[0x10]),
    ("staff_wages", false, &[0x14]),
    ("bonuses", false, &[0x1C]),
    ("loyalty_bonuses", false, &[0x20]),
    ("transfer_expenditure", false, &[0x24]),
    ("tax", false, &[0x34, 0x38, 0x40, 0x64]),
    ("ground_maintenance", false, &[0x0C]),
    ("match_day_expenses", false, &[0x74]),
    ("director_emoluments", false, &[0x78]),
    ("non_football_costs", false, &[0x7C]),
    ("agent_fees", false, &[0x80]),
    ("youth_setup", false, &[0x84]),
    ("scouting_costs", false, &[0x88]),
    ("travel_costs", false, &[0x8C]),
    ("insurance", false, &[0x94]),
    ("loan_fees", false, &[0x98]),
    ("other_expenditure", false, &[0x00]),
];

/// The last expenditure and the last income of a block, and the bytes of a block read.
const LAST_EXPENDITURE: u64 = 0x98;
const LAST_INCOME: u64 = 0xE0;
pub(crate) const FINANCE_BLOCK: usize = LAST_INCOME as usize + 4;

/// The items of one period from the bytes of its block: those named, then `unnamed` with the rest of each side,
/// where it is not 0.
pub fn finance_period(period: &'static str, block: &[u8]) -> FinancePeriod {
    // A block read short leaves what it lacks at 0.
    let at = |offset: u64| {
        let bytes = block.get(offset as usize..offset as usize + 4).and_then(|bytes| bytes.try_into().ok());
        bytes.map_or(0, |bytes| i64::from(i32::from_le_bytes(bytes)))
    };
    let (mut income, mut expenditure) = (Vec::new(), Vec::new());
    let mut named = BTreeSet::new();
    for &(key, is_income, offsets) in FINANCE_ITEMS {
        named.extend(offsets.iter().copied());
        let item = FinanceItem { key, amount: offsets.iter().map(|&offset| at(offset)).sum() };
        if is_income {
            income.push(item);
        } else {
            expenditure.push(item);
        }
    }
    let rest = |range: std::ops::RangeInclusive<u64>| -> i64 {
        range.step_by(4).filter(|offset| !named.contains(offset)).map(at).sum()
    };
    let (unnamed_expenditure, unnamed_income) = (rest(0..=LAST_EXPENDITURE), rest(LAST_EXPENDITURE + 4..=LAST_INCOME));
    if unnamed_income != 0 {
        income.push(FinanceItem { key: "unnamed", amount: unnamed_income });
    }
    if unnamed_expenditure != 0 {
        expenditure.push(FinanceItem { key: "unnamed", amount: unnamed_expenditure });
    }
    FinancePeriod { period, income, expenditure }
}

/// A stadium's name and capacities, as stored.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Stadium {
    pub name: Option<String>,
    pub capacity: u32,
    pub seating: u32,
    /// The capacity in use when it is limited; 0 when it is not.
    pub used: u32,
    /// The most it can be expanded to.
    pub expansion: u32,
}

/// The largest capacity a stadium's fields are believed to hold; the biggest of the test save held 115,109.
const MOST_SEATS: u32 = 300_000;

/// Whether a stadium's bytes (from its start to [`StadiumLayout::end`]) look like a stadium's: capacities in range,
/// with no more seats than room.
pub(crate) fn stadium_looks_real(bytes: &[u8], s: &StadiumLayout) -> bool {
    let u32_at =
        |offset: u64| u32::from_le_bytes(bytes[offset as usize..offset as usize + 4].try_into().expect("4 bytes"));
    let (capacity, seating) = (u32_at(s.capacity), u32_at(s.seating));
    capacity <= MOST_SEATS && seating <= capacity && u32_at(s.used) <= MOST_SEATS && u32_at(s.expansion) <= MOST_SEATS
}

/// The stadium the senior team of the club at `club` plays at, with its address, when the layout knows where it is
/// and it looks real.
pub(crate) fn club_stadium(process: &Process, layout: &Layout, club: u64) -> Option<(u64, Vec<u8>)> {
    let s = layout.stadium.as_ref()?;
    let teams = process.read_u64(club + layout.club.teams).ok().filter(|&p| is_user_pointer(p))?;
    let team = process.read_u64(teams).ok().filter(|&p| is_user_pointer(p))?;
    if process.read_u64(team + layout.team.club).ok()? != club {
        return None;
    }
    let stadium = process.read_u64(team + s.team_pointer).ok().filter(|&p| is_user_pointer(p))?;
    let bytes = process.read_bytes(stadium, s.end() as usize).ok()?;
    stadium_looks_real(&bytes, s).then_some((stadium, bytes))
}

/// The class (vtable) of stadiums: the one the clubs' stadiums share, when nearly all of them share one. Only objects
/// of this class are written to.
pub(crate) fn stadium_class(process: &Process, module: &Module, array: &ArrayRef, layout: &Layout) -> Option<u64> {
    let (begin, count) = array.locate(process, module).ok()?;
    let pointers = process.read_bytes(begin, (count * 8) as usize).ok()?;
    let mut classes: BTreeMap<u64, usize> = BTreeMap::new();
    let mut found = 0;
    for chunk in pointers.as_chunks::<8>().0 {
        let club = u64::from_le_bytes(*chunk);
        if let Some((_, bytes)) = is_user_pointer(club).then(|| club_stadium(process, layout, club)).flatten() {
            found += 1;
            *classes.entry(u64::from_le_bytes(bytes[..8].try_into().expect("8 bytes"))).or_default() += 1;
        }
    }
    let (&class, &count) = classes.iter().max_by_key(|&(_, &count)| count)?;
    (count >= 10 && count * 100 >= found * 99).then_some(class)
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Finances {
    /// Pounds.
    pub balance: i32,
    /// Pounds.
    pub transfer_budget: i32,
    /// Pounds per week: not a budget but what the club's wages come to now, as the game counts them against
    /// `total_wage_budget` (#135). The wage budget left is the difference.
    pub wage_budget: i32,
    /// Pounds per week: the wage budget, the most the club's wages may come to.
    pub total_wage_budget: i32,
    /// Average match ticket, pounds.
    pub ticket_price: f32,
}

/// Reads the full profile of `club`; `None` when its object no longer belongs to it.
/// Only reads memory.
pub fn read_club_details(
    process: &Process,
    layout: &Layout,
    club: &ClubSummary,
) -> fmlibre_mem::Result<Option<ClubDetails>> {
    let c = &layout.club;
    let buf = process.read_bytes(club.address, c.end() as usize)?;
    let u64_at =
        |offset: u64| u64::from_le_bytes(buf[offset as usize..offset as usize + 8].try_into().expect("8 bytes"));
    if u32::from_le_bytes(buf[c.uid as usize..c.uid as usize + 4].try_into().expect("4 bytes")) != club.uid {
        return Ok(None);
    }

    let mut details = ClubDetails {
        summary: club.clone(),
        season_tickets: None,
        social_media: None,
        supporter_mix: BTreeMap::new(),
        supporter_traits: BTreeMap::new(),
        facilities: BTreeMap::new(),
        finances: None,
        stadium: None,
        attendance: read_attendance(process, layout, club.address),
        rivals: read_rivals(process, layout, club.address),
        finance_periods: Vec::new(),
    };
    if let (Some(s), Some((_, bytes))) = (layout.stadium.as_ref(), club_stadium(process, layout, club.address)) {
        let u32_at =
            |offset: u64| u32::from_le_bytes(bytes[offset as usize..offset as usize + 4].try_into().expect("4 bytes"));
        let name = u64::from_le_bytes(bytes[s.name as usize..s.name as usize + 8].try_into().expect("8 bytes"));
        details.stadium = Some(Stadium {
            name: read_fm_string(process, name),
            capacity: u32_at(s.capacity),
            seating: u32_at(s.seating),
            used: u32_at(s.used),
            expansion: u32_at(s.expansion),
        });
    }

    let i = &layout.club_info;
    let info = u64_at(c.info);
    if let Some(info) = is_user_pointer(info).then(|| process.read_bytes(info, i.end() as usize).ok()).flatten() {
        let u32_at =
            |offset: u64| u32::from_le_bytes(info[offset as usize..offset as usize + 4].try_into().expect("4 bytes"));
        details.season_tickets = Some(u32_at(i.season_tickets));
        // u32::MAX where the game has no count: most clubs outside the biggest leagues.
        details.social_media = Some(u32_at(i.social_media)).filter(|&n| n != u32::MAX);
        details.supporter_mix =
            SUPPORTER_MIX.iter().enumerate().map(|(n, &key)| (key, info[i.supporter_mix as usize + n])).collect();
        details.supporter_traits =
            SUPPORTER_TRAITS.iter().enumerate().map(|(n, &key)| (key, info[i.supporter_traits as usize + n])).collect();
        for (key, offset) in [
            ("training", i.training),
            ("youth_facilities", i.youth_facilities),
            ("youth_coaching", i.youth_coaching),
            ("youth_recruitment", i.youth_recruitment),
        ] {
            details.facilities.insert(key, info[offset as usize]);
        }
    }

    let f = &layout.club_finance;
    let finance = u64_at(c.finance);
    if let Some(bytes) = is_user_pointer(finance).then(|| process.read_bytes(finance, f.end() as usize).ok()).flatten()
        && finances_look_real(&bytes, f)
    {
        let i32_at =
            |offset: u64| i32::from_le_bytes(bytes[offset as usize..offset as usize + 4].try_into().expect("4 bytes"));
        details.facilities.insert("corporate", bytes[f.corporate as usize]);
        details.finances = Some(Finances {
            balance: i32_at(f.balance),
            transfer_budget: i32_at(f.transfer_budget),
            wage_budget: i32_at(f.wage_budget),
            total_wage_budget: i32_at(f.total_wage_budget),
            ticket_price: f32_at(&bytes, f.ticket_price),
        });
        if let Some(periods) = f.periods {
            for (period, offset) in FINANCE_PERIODS.into_iter().zip(periods) {
                let Ok(block) = process.read_bytes(finance + offset, FINANCE_BLOCK) else {
                    details.finance_periods.clear();
                    break;
                };
                details.finance_periods.push(finance_period(period, &block));
            }
        }
    }
    Ok(Some(details))
}

/// The record the club at `club` points at as a team container, when the layout places it and it starts as the
/// game's own do: a list of pointers, or three zeros where it holds none.
pub(crate) fn attendance_record(process: &Process, layout: &Layout, club: u64) -> Option<u64> {
    let record = process.read_u64(club + layout.club.attendance_record?).ok().filter(|&p| is_user_pointer(p))?;
    crate::transfer::PointerList::read_or_empty(process, record).ok().flatten().map(|_| record)
}

/// The attendance of the club at `club`, where the layout places it.
fn read_attendance(process: &Process, layout: &Layout, club: u64) -> Option<Attendance> {
    let c = &layout.club;
    let (average, minimum, maximum) = (c.attendance?, c.min_attendance?, c.max_attendance?);
    let record = attendance_record(process, layout, club)?;
    Some(Attendance {
        average: process.read_u32(record + average).ok()?,
        minimum: process.read_u32(record + minimum).ok()?,
        maximum: process.read_u32(record + maximum).ok()?,
    })
}

/// The rivals of the club at `club`, the strongest rivalry first: the clubs its relations list under [`RIVAL`],
/// each checked to be a club (of the club's own class). Empty where the layout does not place them.
fn read_rivals(process: &Process, layout: &Layout, club: u64) -> Vec<Rival> {
    let Some(at) = layout.club.relations else {
        return Vec::new();
    };
    let r = &layout.relation;
    // Every place an entry is read at must lie inside the entry.
    let size = r.size;
    if size == 0 || [r.target + 8, r.target_kind + 1, r.relation + 1, r.value + 1].iter().any(|&end| end > size) {
        return Vec::new();
    }
    let (Ok(header), Ok(class)) = (process.read_bytes(club + at, 24), process.read_u64(club)) else {
        return Vec::new();
    };
    let word = |n: usize| u64::from_le_bytes(header[n * 8..n * 8 + 8].try_into().expect("8 bytes"));
    let (begin, end, capacity) = (word(0), word(1), word(2));
    // A list as the game keeps one: its entries within its room, whole entries, and not more than a club has.
    if !is_user_pointer(begin)
        || end <= begin
        || capacity < end
        || (end - begin) % size != 0
        || (capacity - begin) % size != 0
        || (end - begin) / size > 4096
    {
        return Vec::new();
    }
    let Ok(bytes) = process.read_bytes(begin, (end - begin) as usize) else {
        return Vec::new();
    };
    let mut rivals: Vec<Rival> = bytes
        .chunks_exact(size as usize)
        .filter(|entry| entry[r.target_kind as usize] == 1 && entry[r.relation as usize] == RIVAL)
        .filter_map(|entry| {
            let target = u64::from_le_bytes(entry[r.target as usize..r.target as usize + 8].try_into().ok()?);
            if !is_user_pointer(target) || process.read_u64(target).ok()? != class {
                return None;
            }
            let uid = process.read_u32(target + layout.club.uid).ok()?;
            let name = process.read_u64(target + layout.club.name).ok().and_then(|name| read_fm_string(process, name));
            Some(Rival { uid, name, strength: entry[r.value as usize] })
        })
        .collect();
    rivals.sort_by(|a, b| b.strength.cmp(&a.strength).then_with(|| a.name.cmp(&b.name)));
    rivals
}

fn f32_at(bytes: &[u8], offset: u64) -> f32 {
    f32::from_le_bytes(bytes[offset as usize..offset as usize + 4].try_into().expect("4 bytes"))
}

/// Whether the bytes of a finance record (from its start to [`ClubFinanceLayout::end`]) look like those of a full
/// record read with a layout that fits it. They do not tell the full record from the smaller one: that one ends long
/// before the budgets, so what is read there belongs to the records after it, and some of it looks real. The class
/// tells them apart (see `Session::finance_class`). A transfer budget can be below zero, for a club that spent more than
/// its board gave, so it is not looked at.
pub(crate) fn finances_look_real(bytes: &[u8], f: &ClubFinanceLayout) -> bool {
    let i32_at =
        |offset: u64| i32::from_le_bytes(bytes[offset as usize..offset as usize + 4].try_into().expect("4 bytes"));
    let ticket_price = f32_at(bytes, f.ticket_price);
    ticket_price.is_finite()
        && (1.0..=1000.0).contains(&ticket_price)
        && (1..=20).contains(&bytes[f.corporate as usize])
        && i32_at(f.wage_budget) >= 0
        && i32_at(f.total_wage_budget) >= 0
}

/// Where the finance record of the club at `club` is; `None` when it has none.
fn finance_record(process: &Process, layout: &Layout, club: u64) -> Option<u64> {
    let record = is_user_pointer(club).then(|| process.read_u64(club + layout.club.finance).ok()).flatten()?;
    is_user_pointer(record).then_some(record)
}

/// The class (vtable) of the full finance record, told by the name of its type, `class` as written in C++
/// (`db::CLUB_FINANCE`): the class of the first club's finance record that the plugin names so. `None` where no club's
/// record is of that class, as while a save is loading, or the plugin names no class so.
pub(crate) fn named_finance_class(
    process: &Process,
    module: &Module,
    array: &ArrayRef,
    layout: &Layout,
    class: &str,
) -> Option<u64> {
    let (begin, count) = array.locate(process, module).ok()?;
    let pointers = process.read_bytes(begin, (count * 8) as usize).ok()?;
    let name = mangled(class);
    // Most clubs' records are of the smaller class: the name of each class is looked at once.
    let mut seen = BTreeSet::new();
    for chunk in pointers.as_chunks::<8>().0 {
        let Some(record) = finance_record(process, layout, u64::from_le_bytes(*chunk)) else {
            continue;
        };
        let Ok(vtable) = process.read_u64(record) else {
            continue;
        };
        if seen.insert(vtable) && class_of(process, module, record).is_some_and(|found| found == name) {
            return Some(vtable);
        }
    }
    None
}

/// How many clubs' finance records are of the class `vtable`, and how many of those look real
/// ([`finances_look_real`]): nearly all where the layout fits the record, almost none where it does not.
pub(crate) fn count_finance_records(
    process: &Process,
    module: &Module,
    array: &ArrayRef,
    layout: &Layout,
    vtable: u64,
) -> Option<(usize, usize)> {
    let f = &layout.club_finance;
    let (begin, count) = array.locate(process, module).ok()?;
    let pointers = process.read_bytes(begin, (count * 8) as usize).ok()?;
    let (mut records, mut real) = (0, 0);
    for chunk in pointers.as_chunks::<8>().0 {
        let Some(record) = finance_record(process, layout, u64::from_le_bytes(*chunk)) else {
            continue;
        };
        if process.read_u64(record).ok() != Some(vtable) {
            continue;
        }
        records += 1;
        real += usize::from(process.read_bytes(record, f.end() as usize).is_ok_and(|b| finances_look_real(&b, f)));
    }
    Some((records, real))
}

/// The class (vtable) of the full finance record as the values of the clubs' records tell it: the one shared by those
/// that look real, when nearly all of them share one. Only where the class cannot be told by its name (see
/// [`named_finance_class`]): records of the smaller class can look real too, and a save can hold enough of them for no
/// class to be shared so.
pub(crate) fn full_finance_class(process: &Process, module: &Module, array: &ArrayRef, layout: &Layout) -> Option<u64> {
    let f = &layout.club_finance;
    let (begin, count) = array.locate(process, module).ok()?;
    let pointers = process.read_bytes(begin, (count * 8) as usize).ok()?;
    let mut classes: BTreeMap<u64, usize> = BTreeMap::new();
    let mut real = 0;
    for chunk in pointers.as_chunks::<8>().0 {
        let Some(finance) = finance_record(process, layout, u64::from_le_bytes(*chunk)) else {
            continue;
        };
        let Ok(bytes) = process.read_bytes(finance, f.end() as usize) else {
            continue;
        };
        if finances_look_real(&bytes, f) {
            real += 1;
            *classes.entry(u64::from_le_bytes(bytes[..8].try_into().expect("8 bytes"))).or_default() += 1;
        }
    }
    let (&class, &count) = classes.iter().max_by_key(|&(_, &count)| count)?;
    // One class for (nearly) every real-looking record, and more than a handful of them.
    (count >= 10 && count * 100 >= real * 99).then_some(class)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_colour_is_blue_green_red_and_a_full_byte() {
        // Galatasaray's yellow and red, as the game keeps them.
        assert_eq!(colour_of([0x42, 0xD6, 0xFF, 0xFF]), Some(0xFFD642));
        assert_eq!(colour_of([0x26, 0x26, 0x97, 0xFF]), Some(0x972626));
        // Black is a colour; a pointer's bytes, or nothing at all, are not.
        assert_eq!(colour_of([0, 0, 0, 0xFF]), Some(0));
        assert_eq!(colour_of([0xA4, 0x01, 0x00, 0x00]), None);
        assert_eq!(colour_of([0; 4]), None);
    }

    /// The finance record as Windows builds since 17 November 2026 lay it out.
    fn layout() -> ClubFinanceLayout {
        ClubFinanceLayout {
            balance: 0x0C,
            transfer_budget: 0x7C4,
            total_wage_budget: 0x808,
            wage_budget: 0x814,
            ticket_price: 0x864,
            corporate: 0x8AD,
            class: None,
            periods: None,
        }
    }

    fn record(
        f: &ClubFinanceLayout,
        transfer_budget: i32,
        wage_budget: i32,
        ticket_price: f32,
        corporate: u8,
    ) -> Vec<u8> {
        let mut bytes = vec![0; f.end() as usize];
        let mut put = |at: u64, data: &[u8]| bytes[at as usize..at as usize + data.len()].copy_from_slice(data);
        put(f.balance, &12_635_408_i32.to_le_bytes());
        put(f.transfer_budget, &transfer_budget.to_le_bytes());
        put(f.total_wage_budget, &449_927_i32.to_le_bytes());
        put(f.wage_budget, &wage_budget.to_le_bytes());
        put(f.ticket_price, &ticket_price.to_le_bytes());
        put(f.corporate, &[corporate]);
        bytes
    }

    /// A club that spent more than its board gave has a transfer budget below zero (Sampdoria's was -£124,633 on a
    /// Game Pass save), and its finances still look real.
    #[test]
    fn a_transfer_budget_below_zero_looks_real() {
        let f = layout();
        assert!(finances_look_real(&record(&f, -124_633, 382_786, 38.55, 6), &f));
        assert!(finances_look_real(&record(&f, 151_759_591, 382_786, 38.55, 6), &f));
    }

    #[test]
    fn values_no_full_record_holds_do_not_look_real() {
        let f = layout();
        assert!(!finances_look_real(&record(&f, 0, 382_786, 38.55, 0), &f), "corporate facilities of 0");
        assert!(!finances_look_real(&record(&f, 0, 382_786, 38.55, 21), &f), "corporate facilities above 20");
        assert!(!finances_look_real(&record(&f, 0, 382_786, 0.0, 6), &f), "no ticket price");
        assert!(!finances_look_real(&record(&f, 0, 382_786, f32::NAN, 6), &f), "a ticket price that is no number");
        assert!(!finances_look_real(&record(&f, 0, -1, 38.55, 6), &f), "a wage budget below zero");
    }

    /// Empoli's income this month on Game Pass 0.9.2562.0, item by item at the places RootTourist found (#295), with
    /// made-up amounts at places no row is known for, which go to `unnamed`.
    #[test]
    fn a_period_names_its_items_and_keeps_the_rest_as_unnamed() {
        let mut block = vec![0u8; FINANCE_BLOCK];
        let mut put = |at: usize, value: i32| block[at..at + 4].copy_from_slice(&value.to_le_bytes());
        put(0x00, 1_464_418);
        put(0x04, 1_000);
        put(0x10, 334_136);
        put(0x34, 1);
        put(0x38, 3_543);
        put(0x40, 2);
        put(0x64, 3);
        put(0xA0, 666_637);
        put(0xA8, 5_076);
        put(0xAC, 77);
        put(0xB0, 16_109);
        put(0xB4, 736);
        put(0xB8, 1_909_580);
        put(0xC8, 110);
        put(0xD4, 504_175);
        let period = finance_period("thisMonth", &block);
        let item = |items: &[FinanceItem], key: &str| items.iter().find(|item| item.key == key).map(|item| item.amount);
        assert_eq!(item(&period.income, "tv_revenue"), Some(504_175));
        assert_eq!(item(&period.income, "unnamed"), Some(77));
        assert_eq!(item(&period.expenditure, "tax"), Some(3_549));
        assert_eq!(item(&period.expenditure, "unnamed"), Some(1_000));
        let total: i64 = period.income.iter().map(|item| item.amount).sum();
        assert_eq!(total, 3_102_500);
        assert_eq!(period.income.first().map(|item| item.key), Some("gate_receipts"));
    }
}
