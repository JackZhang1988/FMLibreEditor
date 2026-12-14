use std::collections::{BTreeMap, HashMap};

use fmlibre_mem::{Module, Process, is_user_pointer};
use serde::Serialize;

use crate::calibrate::ArrayRef;
use crate::date::FmDate;
use crate::details::{Attribute, PERSONALITY, Reputation};
use crate::filter::attribute_keys;
use crate::index::{Listed, SearchIndex};
use crate::players::{club_of_team, club_uid_of_team, is_woman, nation_name, nation_uid};
use crate::profile::{Layout, StaffLayout};
use crate::text::{Memo, display_name, is_name_like, read_fm_string, read_name_entry};

/// Staff attributes grouped the way FM shows them.
pub const STAFF_ATTRIBUTE_GROUPS: &[(&str, &[&str])] = &[
    (
        "coaching",
        &[
            "attacking",
            "defending",
            "fitness",
            "goalkeeping",
            "possession",
            "set_pieces",
            "tactical",
            "technical",
            "working_with_youngsters",
        ],
    ),
    ("mental", &["authority", "determination", "motivating", "people_management"]),
    (
        "knowledge",
        &[
            "data_analysis",
            "judging_ability",
            "judging_potential",
            "judging_staff",
            "negotiating",
            "tactical_knowledge",
        ],
    ),
    ("medical", &["physiotherapy", "sports_science"]),
];

/// The bit of the human manager's [`StaffLayout::unsackable`] byte that is the game's No Sacking ("Become Unsackable"):
/// set, "you cannot and will not be sacked for poor performance or for any other reason", as the game says. Making one
/// of two human managers unsackable set the byte from 0 to 2 and touched no other bit (Game Pass 0.9.2562.0).
pub const NO_SACKING_BIT: u8 = 1;

/// English name of an FM job code, as stored in contracts. Coaching jobs of
/// player-coaches use the code plus one. Named as the game's English text names the jobs (see the game's
/// `data/game_simulation/templates/user_folder/languages/example.ltf`), told apart by who holds them.
pub fn job_name(code: u8) -> Option<&'static str> {
    let base = if code > 1 && code % 2 == 1 { code - 1 } else { code };
    Some(match base {
        1 => "Player",
        2 => "Coach",
        4 => "Chairperson",
        6 => "Director",
        // Deco (Barcelona), Julian Ward (Liverpool), Luís Campos (Paris Saint-Germain), as the game names their job.
        10 => "Director of Football",
        // Giuseppe Marotta (Inter) and Florentino Pérez (Real Madrid).
        70 => "President",
        // John Henry (Liverpool), Al Waleed bin Talal (Al Hilal).
        66 => "Owner",
        12 => "Physio",
        14 => "Scout",
        16 => "Manager",
        20 => "Assistant Coach",
        22 => "Set Piece Coach",
        26 => "Fitness Coach",
        34 => "Goalkeeping Coach",
        // Head of a club's doctors, one at nearly every club that has one: Ricard Pruna (Barcelona), Max Sala
        // (Manchester City), José María Villalón (Atlético de Madrid).
        38 => "Chief Doctor",
        40 => "Head of Sports Science",
        44 => "Chief Scout",
        // Up to nine at a club: Eduardo Mauri (Manchester City), Óscar Celada (Atlético de Madrid).
        46 => "Doctor",
        48 => "Sports Scientist",
        50 => "Head Physio",
        58 => "Recruitment Analyst",
        60 => "Performance Analyst",
        // One at each club that has one: Harry Dunn (Manchester City), Ben Chadwick (Arsenal).
        62 => "Head Performance Analyst",
        64 => "Head of Youth Development",
        86 => "Loan Manager",
        88 => "Technical Director",
        _ => return None,
    })
}

/// The fields shown in staff lists.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StaffSummary {
    pub uid: u32,
    pub name: String,
    pub full_name: Option<String>,
    pub date_of_birth: Option<FmDate>,
    pub age: Option<u16>,
    pub nation: Option<String>,
    /// The nation's UID, e.g. for its flag.
    pub nation_uid: Option<u32>,
    /// Address of the nation object, which the nation field points at.
    #[serde(skip)]
    pub nation_address: u64,
    /// The employer, from the contract.
    pub club: Option<String>,
    /// The employer's UID, e.g. for its logo.
    pub club_uid: Option<u32>,
    /// FM job code from the contract; see [`job_name`].
    pub job: Option<u8>,
    pub current_ability: u16,
    pub potential_ability: i16,
    /// The manager the player controls in this save.
    pub is_human: bool,
    /// The attributes as FM shows them (1–20), in [`STAFF_ATTRIBUTE_GROUPS`] order, for the list's filters; 0 for one
    /// the layout does not place.
    #[serde(skip)]
    pub attributes: Vec<u8>,
    /// When the contract ends, for the list's filter.
    #[serde(skip)]
    pub contract_expires: Option<FmDate>,
    /// Whether this is a woman, for the list's filter; unknown where the layout does not place the gender flags.
    #[serde(skip)]
    pub woman: Option<bool>,
    #[serde(skip)]
    pub address: u64,
    /// How far this object's identity block is shifted (see [`StaffLayout::identity_shifts`]).
    #[serde(skip)]
    pub shift: u64,
}

impl Listed for StaffSummary {
    fn uid(&self) -> u32 {
        self.uid
    }

    fn names(&self) -> String {
        match &self.full_name {
            Some(full) => format!("{} {full}", self.name),
            None => self.name.clone(),
        }
    }

    fn display_name(&self) -> &str {
        &self.name
    }

    fn rank(&self) -> i32 {
        // The human manager first, then by current ability.
        i32::from(self.current_ability) + if self.is_human { 1000 } else { 0 }
    }
}

pub type StaffIndex = SearchIndex<StaffSummary>;

/// Reads every member of staff; ages are computed for `today`. Only reads memory.
pub fn read_staff(
    process: &Process,
    module: &Module,
    array: &ArrayRef,
    layout: &Layout,
    today: Option<FmDate>,
) -> fmlibre_mem::Result<Vec<StaffSummary>> {
    let s = &layout.staff;
    let c = &layout.contract;
    let (begin, count) = array.locate(process, module)?;
    let pointers = process.read_bytes(begin, (count * 8) as usize)?;
    let plain_len = s.end() as usize;
    let mut buf = Vec::with_capacity(plain_len + s.max_shift() as usize);
    let mut contract = vec![0u8; c.end() as usize];
    // Each attribute's offset, and whether it is stored as FM shows it (a rating) rather than 0–100.
    let attribute_offsets: Vec<Option<(u64, bool)>> = attribute_keys(STAFF_ATTRIBUTE_GROUPS)
        .map(|key| {
            s.attributes.get(key).map(|&offset| (offset, false)).or(s.ratings.get(key).map(|&offset| (offset, true)))
        })
        .collect();

    let mut shifts: HashMap<u64, u64> = HashMap::new();
    let mut names = Memo::default();
    let mut clubs = Memo::default();
    let mut club_uids: HashMap<u64, Option<u32>> = HashMap::new();
    let mut nations = Memo::default();
    let mut nation_uids: HashMap<u64, Option<u32>> = HashMap::new();

    let mut staff = Vec::with_capacity(count as usize);
    for chunk in pointers.as_chunks::<8>().0 {
        let object = u64::from_le_bytes(*chunk);
        if !is_user_pointer(object) {
            continue;
        }
        buf.resize(plain_len, 0);
        if process.read_into(object, &mut buf).is_err() {
            continue;
        }
        let class = u64::from_le_bytes(buf[..8].try_into().expect("8 bytes"));
        let shift = *shifts.entry(class).or_insert_with(|| person_shift(process, s, object));
        if shift > 0 {
            buf.resize(plain_len + shift as usize, 0);
            if process.read_into(object, &mut buf).is_err() {
                continue;
            }
        }

        let u16_at = |offset: usize| u16::from_le_bytes([buf[offset], buf[offset + 1]]);
        let u32_at = |offset: usize| u32::from_le_bytes(buf[offset..offset + 4].try_into().expect("4 bytes"));
        let u64_at = |offset: usize| u64::from_le_bytes(buf[offset..offset + 8].try_into().expect("8 bytes"));
        let at = |offset: u64| s.at(offset, shift) as usize;

        let uid = u32_at(at(s.uid));
        let full_name = read_fm_string(process, u64_at(at(s.full_name)));
        let mut name_part = |offset| names.get(u64_at(at(offset)), |entry| read_name_entry(process, entry));
        let (common, first, last) = (name_part(s.common_name), name_part(s.first_name), name_part(s.last_name));
        let name = display_name(common, first, last, full_name.as_ref(), uid);
        let date_of_birth = FmDate::from_raw(u16_at(at(s.date_of_birth)), u16_at(at(s.date_of_birth) + 2));
        // The human-manager class also holds an account placeholder with no person behind it.
        if shift != 0 && date_of_birth.is_none() {
            continue;
        }
        let nation_ptr = u64_at(at(s.nation));
        let nation = nations.get(nation_ptr, |nation| nation_name(process, layout, nation));
        let nation_uid = *nation_uids.entry(nation_ptr).or_insert_with(|| nation_uid(process, layout, nation_ptr));

        let contract_ptr = u64_at(at(s.contract));
        let (job, club, club_uid, contract_expires) = if is_user_pointer(contract_ptr)
            && process.read_into(contract_ptr, &mut contract).is_ok()
        {
            let team = u64::from_le_bytes(contract[c.team as usize..c.team as usize + 8].try_into().expect("8 bytes"));
            let club = clubs.get(team, |team| club_of_team(process, layout, team));
            let club_uid = *club_uids.entry(team).or_insert_with(|| club_uid_of_team(process, layout, team));
            let contract_u16 =
                |offset: u64| u16::from_le_bytes([contract[offset as usize], contract[offset as usize + 1]]);
            let expires = FmDate::from_raw(contract_u16(c.expires), contract_u16(c.expires + 2));
            (Some(contract[c.job as usize]), club.clone(), club.and(club_uid), expires)
        } else {
            (None, None, None, None)
        };

        staff.push(StaffSummary {
            uid,
            name,
            full_name,
            date_of_birth,
            age: date_of_birth.zip(today).and_then(|(born, today)| born.age_on(today)),
            nation_uid: nation.as_ref().and(nation_uid),
            nation,
            nation_address: nation_ptr,
            club,
            club_uid,
            job,
            current_ability: u16_at(at(s.current_ability)),
            potential_ability: u16_at(at(s.potential_ability)) as i16,
            is_human: shift != 0,
            attributes: attribute_offsets
                .iter()
                .map(|place| match *place {
                    Some((offset, true)) => buf[at(offset)],
                    Some((offset, false)) => Attribute::from_raw(buf[at(offset)]).value,
                    None => 0,
                })
                .collect(),
            contract_expires,
            woman: s.gender.map(|offset| is_woman(buf[at(offset)])),
            address: object,
            shift,
        });
    }
    Ok(staff)
}

/// Reads only the UIDs of the human managers in `array`, in the order they are found there. They are the members of
/// staff whose class shifts their person block (see [`read_staff`], where the same test is `is_human`), less the
/// account placeholder of that class, which has no date of birth behind it. What [`read_staff`] resolves for every
/// member — names, nation, contract and attributes — is not read here: checking whose save the game holds (see
/// `Session::human_uids`) asks for the managers alone, and often (see the app). Only reads memory.
pub fn read_human_uids(
    process: &Process,
    module: &Module,
    array: &ArrayRef,
    layout: &Layout,
) -> fmlibre_mem::Result<Vec<u32>> {
    let s = &layout.staff;
    let (begin, count) = array.locate(process, module)?;
    let pointers = process.read_bytes(begin, (count * 8) as usize)?;
    let plain_len = s.end() as usize;
    let mut buf = Vec::with_capacity(plain_len + s.max_shift() as usize);
    // The person-block shift is a property of the object's class, so decide it once per vtable.
    let mut shifts: HashMap<u64, u64> = HashMap::new();
    let mut humans = Vec::new();
    for chunk in pointers.as_chunks::<8>().0 {
        let object = u64::from_le_bytes(*chunk);
        if !is_user_pointer(object) {
            continue;
        }
        buf.resize(plain_len, 0);
        if process.read_into(object, &mut buf).is_err() {
            continue;
        }
        let class = u64::from_le_bytes(buf[..8].try_into().expect("8 bytes"));
        let shift = *shifts.entry(class).or_insert_with(|| person_shift(process, s, object));
        if shift > 0 {
            buf.resize(plain_len + shift as usize, 0);
            if process.read_into(object, &mut buf).is_err() {
                continue;
            }
        }
        if let Some(uid) = human_at(&buf, s, shift) {
            humans.push(uid);
        }
    }
    Ok(humans)
}

/// The UID held in `buf`, read from an object of `shift` as [`read_staff`] reads it, where the object is a human
/// manager's: its class shifts its person block, and it has a date of birth, which the class's account placeholder
/// has not.
fn human_at(buf: &[u8], s: &StaffLayout, shift: u64) -> Option<u32> {
    if shift == 0 {
        return None;
    }
    let at = |offset: u64| s.at(offset, shift) as usize;
    let u16_at = |offset: usize| Some(u16::from_le_bytes(buf.get(offset..offset + 2)?.try_into().ok()?));
    let _born = FmDate::from_raw(u16_at(at(s.date_of_birth))?, u16_at(at(s.date_of_birth) + 2)?)?;
    Some(u32::from_le_bytes(buf.get(at(s.uid)..at(s.uid) + 4)?.try_into().ok()?))
}

/// Finds where `object` keeps its person block: the candidate shift under which most
/// of the name decodes, preferring the smaller shift on a tie.
pub(crate) fn person_shift(process: &Process, s: &StaffLayout, object: u64) -> u64 {
    let named = |text: Option<String>| u32::from(text.is_some_and(|t| is_name_like(&t)));
    let mut best = (0, 0);
    for &shift in &s.person_block_shifts {
        let pointer_at = |offset: u64| process.read_u64(object + s.at(offset, shift)).unwrap_or(0);
        let score = named(read_fm_string(process, pointer_at(s.full_name)))
            + named(read_name_entry(process, pointer_at(s.first_name)))
            + named(read_name_entry(process, pointer_at(s.last_name)))
            + named(read_name_entry(process, pointer_at(s.common_name)));
        if score > best.0 {
            best = (score, shift);
        }
    }
    best.1
}

/// Everything the staff profile shows.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StaffDetails {
    #[serde(flatten)]
    pub summary: StaffSummary,
    pub reputation: Reputation,
    /// Personality ratings (1–20) by [`PERSONALITY`] key.
    pub personality: BTreeMap<&'static str, u8>,
    /// Attributes by key. Ratings FM stores as shown have `raw` equal to `value`.
    pub attributes: BTreeMap<String, Attribute>,
    pub contract: Option<StaffContract>,
    /// Teams in the contract club, in Squad tab order.
    pub club_teams: Vec<StaffTeam>,
    /// Whether the game's No Sacking keeps the board from ever sacking him (see [`NO_SACKING_BIT`]): only for the
    /// human manager, and only where the layout places it; `None` otherwise.
    pub unsackable: Option<bool>,
    /// Whether the editor can read the retirements the game has planned in this build, and the day the game plans him
    /// to retire on: none when it plans none (see `Session::planned_staff_retirement`).
    pub retirement_known: bool,
    pub retires: Option<FmDate>,
}

#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StaffContract {
    /// Pounds per week.
    pub wage: i32,
    pub signed: Option<FmDate>,
    pub expires: Option<FmDate>,
    pub joined: Option<FmDate>,
    pub job: u8,
    pub team: Option<StaffTeam>,
}

/// The name and index of a team in the club list.
#[derive(Debug, Clone, Copy, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StaffTeam {
    pub index: usize,
    pub kind: u8,
    pub age_limit: Option<u8>,
}

/// Reads the full profile of `member`. Returns `None` when the object no longer belongs
/// to them. Only reads memory.
pub fn read_staff_details(
    process: &Process,
    layout: &Layout,
    member: &StaffSummary,
) -> fmlibre_mem::Result<Option<StaffDetails>> {
    let s = &layout.staff;
    let shift = member.shift;
    let buf = process.read_bytes(member.address, (s.end() + shift) as usize)?;
    let at = |offset: u64| s.at(offset, shift) as usize;
    let u8_at = |offset: u64| buf[at(offset)];
    let u16_at = |offset: u64| u16::from_le_bytes([buf[at(offset)], buf[at(offset) + 1]]);
    let u32_at = |offset: u64| u32::from_le_bytes(buf[at(offset)..at(offset) + 4].try_into().expect("4 bytes"));
    let u64_at = |offset: u64| u64::from_le_bytes(buf[at(offset)..at(offset) + 8].try_into().expect("8 bytes"));

    if u32_at(s.uid) != member.uid {
        return Ok(None);
    }
    let personality = PERSONALITY.iter().enumerate().map(|(i, &key)| (key, u8_at(s.personality + i as u64))).collect();
    let attributes = s
        .attributes
        .iter()
        .map(|(key, &offset)| (key.clone(), Attribute::from_raw(u8_at(offset))))
        .chain(s.ratings.iter().map(|(key, &offset)| {
            let value = u8_at(offset);
            (key.clone(), Attribute { raw: value, value })
        }))
        .collect();
    // Only the human manager's object has the block it lies in: anyone else's holds his person block there.
    let unsackable = match s.unsackable {
        Some(offset) if member.is_human => {
            let byte = match buf.get(offset as usize) {
                Some(&byte) => byte,
                None => process.read_bytes(member.address + offset, 1)?[0],
            };
            Some((byte >> NO_SACKING_BIT) & 1 == 1)
        }
        _ => None,
    };

    let (contract, club_teams) = read_staff_contract(process, layout, u64_at(s.contract))
        .map_or((None, Vec::new()), |(contract, teams)| (Some(contract), teams));
    Ok(Some(StaffDetails {
        summary: member.clone(),
        reputation: Reputation {
            home: u16_at(s.home_reputation),
            current: u16_at(s.current_reputation),
            world: u16_at(s.world_reputation),
        },
        personality,
        attributes,
        contract,
        club_teams,
        unsackable,
        retirement_known: false,
        retires: None,
    }))
}

fn read_staff_contract(process: &Process, layout: &Layout, address: u64) -> Option<(StaffContract, Vec<StaffTeam>)> {
    if !is_user_pointer(address) {
        return None;
    }
    let c = &layout.contract;
    let buf = process
        .read_bytes(address, c.end() as usize)
        .or_else(|_| process.read_bytes(address, crate::staff_move::BASIC_CONTRACT_BYTES as usize))
        .ok()?;
    let date_at = |offset: u64| {
        let [lo, hi, flags_lo, flags_hi] = *buf.get(offset as usize..offset as usize + 4)? else {
            return None;
        };
        FmDate::from_raw(u16::from_le_bytes([lo, hi]), u16::from_le_bytes([flags_lo, flags_hi]))
    };
    let pointer =
        |offset: u64| u64::from_le_bytes(buf[offset as usize..offset as usize + 8].try_into().expect("8 bytes"));
    let (team, teams) =
        staff_contract_teams(process, layout, pointer(c.team), pointer(c.senior_team)).unwrap_or_default();
    Some((
        StaffContract {
            wage: i32::from_le_bytes(buf[c.wage as usize..c.wage as usize + 4].try_into().expect("4 bytes")),
            signed: date_at(c.signed),
            expires: date_at(c.expires),
            joined: date_at(c.joined),
            job: buf[c.job as usize],
            team,
        },
        teams,
    ))
}

fn staff_contract_teams(
    process: &Process,
    layout: &Layout,
    team: u64,
    senior: u64,
) -> Option<(Option<StaffTeam>, Vec<StaffTeam>)> {
    let t = &layout.team;
    if !is_user_pointer(senior) {
        return None;
    }
    let club = process.read_u64(senior + t.club).ok()?;
    if !is_user_pointer(club) {
        return None;
    }
    let uid = process.read_u32(club + layout.club.uid).ok()?;
    let objects = crate::squad::read_team_objects(process, layout, club, uid).ok()?;
    let mut contracted = None;
    let teams = objects
        .into_iter()
        .enumerate()
        .filter_map(|(index, object)| {
            let kind = process.read_bytes(object + t.kind, 1).ok()?[0];
            let age = process.read_bytes(object + t.age_limit, 1).ok()?[0];
            let info = StaffTeam { index, kind, age_limit: crate::squad::team_age_limit(age) };
            if object == team {
                contracted = Some(info);
            }
            Some(info)
        })
        .collect();
    Some((contracted, teams))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn job_names() {
        assert_eq!(job_name(16), Some("Manager"));
        assert_eq!(job_name(35), Some("Goalkeeping Coach")); // player-coach variant
        assert_eq!(job_name(1), Some("Player"));
        assert_eq!(job_name(3), Some("Coach"));
        assert_eq!(job_name(7), Some("Director"));
        assert_eq!(job_name(10), Some("Director of Football"));
        assert_eq!(job_name(38), Some("Chief Doctor"));
        assert_eq!(job_name(46), Some("Doctor"));
        assert_eq!(job_name(62), Some("Head Performance Analyst"));
        assert_eq!(job_name(8), None, "not told apart yet");
        assert_eq!(job_name(255), None);
    }

    #[test]
    fn staff_groups_cover_the_layout() {
        let layout = crate::layout_for(27).expect("FM27 layout");
        let mut grouped: Vec<&str> = STAFF_ATTRIBUTE_GROUPS.iter().flat_map(|(_, keys)| keys.iter().copied()).collect();
        grouped.sort_unstable();
        let mut mapped: Vec<&str> =
            layout.staff.attributes.keys().chain(layout.staff.ratings.keys()).map(String::as_str).collect();
        mapped.sort_unstable();
        assert_eq!(grouped, mapped);
    }

    #[test]
    fn a_human_manager_shows_his_uid_at_his_shift_and_a_placeholder_none() {
        let layout = crate::layout_for(27).expect("FM27 layout");
        let s = &layout.staff;
        let shift = 0x340;
        assert!(s.person_block_shifts.contains(&shift), "the human manager's shift");
        let born = FmDate { year: 1980, month: 5, day: 17 };
        let mut buf = vec![0u8; usize::try_from(s.end() + shift).expect("a buffer length")];
        let put = |buf: &mut [u8], at: usize, bytes: &[u8]| buf[at..at + bytes.len()].copy_from_slice(bytes);
        put(&mut buf, s.at(s.date_of_birth, shift) as usize, &born.day_of_year().to_le_bytes());
        put(&mut buf, s.at(s.date_of_birth, shift) as usize + 2, &born.year.to_le_bytes());
        put(&mut buf, s.at(s.uid, shift) as usize, &2_900_000_001u32.to_le_bytes());
        assert_eq!(human_at(&buf, s, shift), Some(2_900_000_001), "a human manager, at his shift");
        assert_eq!(human_at(&buf, s, 0), None, "a plain member of staff is no human manager");
        buf[s.at(s.date_of_birth, shift) as usize..].fill(0);
        assert_eq!(human_at(&buf, s, shift), None, "the account placeholder has no date of birth");
    }
}
