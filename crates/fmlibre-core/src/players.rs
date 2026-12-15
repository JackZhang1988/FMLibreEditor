use std::collections::HashMap;

use fmlibre_mem::{Module, Process, is_user_pointer};
use serde::{Serialize, Serializer};

use crate::calibrate::ArrayRef;
use crate::date::FmDate;
use crate::details::{ATTRIBUTE_GROUPS, Attribute, POSITIONS};
use crate::filter::attribute_keys;
use crate::index::{Listed, SearchIndex};
use crate::profile::{Layout, PlayerLayout};
use crate::scouting::{NOT_FOR_SALE, known_value};
use crate::text::{Memo, display_name, is_name_like, read_fm_string, read_name_entry};
use crate::youth_intake::MADE_BY_GAME;

/// The fields shown in player lists.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerSummary {
    pub uid: u32,
    /// Display name: the common name if set, otherwise first and last name.
    pub name: String,
    /// Full birth name, when FM stores one.
    pub full_name: Option<String>,
    pub date_of_birth: Option<FmDate>,
    /// Age on the in-game date, when both dates are known.
    pub age: Option<u16>,
    pub nation: Option<String>,
    /// The nation's UID, e.g. for its flag.
    pub nation_uid: Option<u32>,
    /// Address of the nation object, which the nation field points at.
    #[serde(skip)]
    pub nation_address: u64,
    /// The names of his secondary nationalities (see `Session::relations`), read for the list's filter only when
    /// one asks for them; empty until then, and never sent to the window.
    #[serde(skip)]
    pub secondary_nations: Vec<String>,
    pub club: Option<String>,
    /// The club's UID, e.g. for its logo.
    pub club_uid: Option<u32>,
    /// Positions rated 15 or more (see [`crate::POSITIONS`] keys), best first.
    pub positions: Vec<&'static str>,
    pub contract_expires: Option<FmDate>,
    pub current_ability: u16,
    pub potential_ability: i16,
    /// All 15 position ratings, in [`crate::POSITIONS`] order.
    #[serde(skip)]
    pub position_ratings: [u8; 15],
    /// The attributes as FM shows them (1–20), in [`crate::ATTRIBUTE_GROUPS`] order, for the list's filters; 0 for
    /// one the layout does not place.
    #[serde(skip)]
    pub attributes: Vec<u8>,
    /// Whether his club has put him on the transfer list, and on the loan list.
    #[serde(skip)]
    pub transfer_listed: bool,
    #[serde(skip)]
    pub loan_listed: bool,
    /// His transfer value in pounds, where the layout places it (see [`PlayerLayout::transfer_value`]).
    #[serde(flatten, serialize_with = "serialize_transfer_value")]
    pub transfer_value: Option<i32>,
    /// Whether this is a woman, for the list's filter; unknown where the layout does not place the gender flags.
    #[serde(skip)]
    pub woman: Option<bool>,
    /// Whether the game made him (a newgen), for the list's filter and the youth intakes; unknown where the layout does
    /// not place the game's mark (see [`PlayerLayout::made_by_game`]).
    #[serde(skip)]
    pub made_by_game: Option<bool>,
    /// Height in centimetres; 0 where the layout does not place it.
    #[serde(skip)]
    pub height_cm: u16,
    /// His wage in pounds a week; none without a contract.
    #[serde(skip)]
    pub wage: Option<i32>,
    /// His traits (preferred moves), bit n for the n-th (see [`PlayerLayout::traits`]).
    #[serde(skip)]
    pub traits: u64,
    /// Whether he is injured now, and banned now, for the list's filters; read only when a filter asks (see
    /// `Session::medical_flags`), and false until then.
    #[serde(skip)]
    pub injured: bool,
    #[serde(skip)]
    pub banned: bool,
    /// The names of the nations he was trained in and of the clubs he was trained at (see `Session::relations`), read
    /// for the list's filters only when one asks for them; empty until then, and never sent to the window.
    #[serde(skip)]
    pub trained_nations: Vec<String>,
    #[serde(skip)]
    pub trained_clubs: Vec<String>,
    /// Address of the player object in the game process.
    #[serde(skip)]
    pub address: u64,
    /// How far this object's person block is shifted (see [`PlayerLayout::person_block_shifts`]).
    #[serde(skip)]
    pub shift: u64,
}

fn serialize_transfer_value<S: Serializer>(raw: &Option<i32>, serializer: S) -> Result<S::Ok, S::Error> {
    #[derive(Serialize)]
    #[serde(rename_all = "camelCase")]
    struct TransferValue {
        value: Option<i32>,
        not_for_sale: bool,
    }

    TransferValue { value: known_value(*raw), not_for_sale: *raw == Some(NOT_FOR_SALE) }.serialize(serializer)
}

impl Listed for PlayerSummary {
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
        i32::from(self.current_ability)
    }
}

impl PlayerSummary {
    /// Takes what changes as the game moves on and the records of a career follow (his abilities, height, wage, traits,
    /// transfer value and attributes) from `now`, the same player read again from the same object; nothing from another.
    pub fn take_values(&mut self, now: &PlayerSummary) {
        if now.uid != self.uid || now.address != self.address {
            return;
        }
        self.current_ability = now.current_ability;
        self.potential_ability = now.potential_ability;
        self.transfer_value = now.transfer_value;
        self.height_cm = now.height_cm;
        self.wage = now.wage;
        self.traits = now.traits;
        self.attributes.clone_from(&now.attributes);
    }
}

/// Players with a search index over their names.
pub type PlayerIndex = SearchIndex<PlayerSummary>;

/// The names a player's ties give him: his secondary nationalities, the nations he was trained in, and the clubs he was
/// trained at.
pub type TieNames = (Vec<String>, Vec<String>, Vec<String>);

/// Fills each player's secondary nationalities and the nations and clubs he was trained in from `names`, which reads
/// them (see `Session::relations`), so that a filter can match them; a player `names` gives none for is left with none.
pub fn fill_tie_names(players: &mut PlayerIndex, mut names: impl FnMut(&PlayerSummary) -> TieNames) {
    let filled: Vec<(u32, TieNames)> = players.iter().map(|player| (player.uid, names(player))).collect();
    for (uid, (secondary, nations, clubs)) in filled {
        players.update(uid, |player| {
            player.secondary_nations = secondary;
            player.trained_nations = nations;
            player.trained_clubs = clubs;
        });
    }
}

/// Reads every player in the players array; ages are computed for `today`. Only reads memory.
pub fn read_players(
    process: &Process,
    module: &Module,
    array: &ArrayRef,
    layout: &Layout,
    today: Option<FmDate>,
) -> fmlibre_mem::Result<Vec<PlayerSummary>> {
    let (begin, count) = array.locate(process, module)?;
    let pointers = process.read_bytes(begin, (count * 8) as usize)?;
    Ok(player_rows(process, layout, today, pointers.as_chunks::<8>().0.iter(), None))
}

pub(crate) fn player_rows<'a>(
    process: &Process,
    layout: &Layout,
    today: Option<FmDate>,
    objects: impl ExactSizeIterator<Item = &'a [u8; 8]>,
    wanted: Option<u32>,
) -> Vec<PlayerSummary> {
    let p = &layout.player;
    let c = &layout.contract;
    let plain_len = p.end() as usize;
    let mut buf = Vec::with_capacity(plain_len + p.max_shift() as usize);
    let mut contract_buf = vec![0u8; c.end() as usize];
    let attribute_offsets: Vec<Option<u64>> =
        attribute_keys(ATTRIBUTE_GROUPS).map(|key| p.attributes.get(key).copied()).collect();

    // The person-block shift is a property of the object's class, so decide it once per vtable.
    let mut shifts: HashMap<u64, u64> = HashMap::new();
    // Many players share first names, clubs and nations; resolve each pointer once.
    let mut names = Memo::default();
    let mut clubs = Memo::default();
    let mut club_uids: HashMap<u64, Option<u32>> = HashMap::new();
    let mut nations = Memo::default();
    let mut nation_uids: HashMap<u64, Option<u32>> = HashMap::new();

    let mut players = Vec::with_capacity(if wanted.is_some() { 1 } else { objects.len() });
    for chunk in objects {
        let object = u64::from_le_bytes(*chunk);
        if !is_user_pointer(object) {
            continue;
        }
        buf.resize(plain_len, 0);
        if process.read_into(object, &mut buf).is_err() {
            continue;
        }
        let class = u64::from_le_bytes(buf[..8].try_into().expect("8 bytes"));
        let shift = *shifts.entry(class).or_insert_with(|| person_shift(process, p, object));
        if shift > 0 {
            buf.resize(plain_len + shift as usize, 0);
            if process.read_into(object, &mut buf).is_err() {
                continue;
            }
        }

        let at = |offset: u64| p.at(offset, shift) as usize;
        let u16_at = |offset: u64| u16::from_le_bytes([buf[at(offset)], buf[at(offset) + 1]]);
        let u32_at = |offset: u64| u32::from_le_bytes(buf[at(offset)..at(offset) + 4].try_into().expect("4 bytes"));
        let u64_at = |offset: u64| u64::from_le_bytes(buf[at(offset)..at(offset) + 8].try_into().expect("8 bytes"));

        let uid = u32_at(p.uid);
        if wanted.is_some_and(|target| target != uid) {
            continue;
        }
        let full_name = read_fm_string(process, u64_at(p.full_name));
        let mut name_part = |offset| names.get(u64_at(offset), |entry| read_name_entry(process, entry));
        let (common, first, last) = (name_part(p.common_name), name_part(p.first_name), name_part(p.last_name));
        let name = display_name(common, first, last, full_name.as_ref(), uid);

        let team = u64_at(p.team);
        let club = clubs.get(team, |team| club_of_team(process, layout, team));
        let club_uid = *club_uids.entry(team).or_insert_with(|| club_uid_of_team(process, layout, team));
        let nation_ptr = u64_at(p.nation);
        let nation = nations.get(nation_ptr, |nation| nation_name(process, layout, nation));
        let nation_uid = *nation_uids.entry(nation_ptr).or_insert_with(|| nation_uid(process, layout, nation_ptr));

        let date_of_birth = FmDate::from_raw(u16_at(p.date_of_birth), u16_at(p.date_of_birth + 2));
        let mut position_ratings = [0u8; POSITIONS.len()];
        position_ratings.copy_from_slice(&buf[at(p.positions)..at(p.positions) + POSITIONS.len()]);
        let attributes = attribute_offsets
            .iter()
            .map(|offset| offset.map_or(0, |offset| Attribute::from_raw(buf[at(offset)]).value))
            .collect();
        // The contract in one read: its end date, and the listings.
        let contract = u64_at(p.contract);
        let has_contract = is_user_pointer(contract) && process.read_into(contract, &mut contract_buf).is_ok();
        let contract_u16 =
            |offset: u64| u16::from_le_bytes([contract_buf[offset as usize], contract_buf[offset as usize + 1]]);
        let contract_expires =
            has_contract.then(|| FmDate::from_raw(contract_u16(c.expires), contract_u16(c.expires + 2))).flatten();
        let listing = if has_contract { contract_buf[c.listing as usize] } else { 0 };
        let wage = has_contract.then(|| {
            i32::from_le_bytes(contract_buf[c.wage as usize..c.wage as usize + 4].try_into().expect("4 bytes"))
        });
        players.push(PlayerSummary {
            uid,
            name,
            full_name,
            date_of_birth,
            age: date_of_birth.zip(today).and_then(|(born, today)| born.age_on(today)),
            nation_uid: nation.as_ref().and(nation_uid),
            nation,
            nation_address: nation_ptr,
            secondary_nations: Vec::new(),
            club_uid: club.as_ref().and(club_uid),
            club,
            positions: natural_positions(&position_ratings),
            contract_expires,
            current_ability: u16_at(p.current_ability),
            potential_ability: u16_at(p.potential_ability) as i16,
            position_ratings,
            attributes,
            transfer_listed: listing & 1 != 0,
            loan_listed: listing & 2 != 0,
            transfer_value: p.transfer_value.map(|offset| u32_at(offset) as i32),
            woman: p.gender.map(|offset| is_woman(buf[at(offset)])),
            made_by_game: p.made_by_game.map(|offset| buf[at(offset)] & MADE_BY_GAME != 0),
            height_cm: u16_at(p.height),
            wage,
            traits: u64_at(p.traits),
            injured: false,
            banned: false,
            trained_nations: Vec::new(),
            trained_clubs: Vec::new(),
            address: object,
            shift,
        });
        if wanted.is_some() {
            break;
        }
    }
    players
}

/// A nation as the editor offers it for a person's nation field.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Nation {
    /// Address of the nation object: what a nation field holds.
    pub address: u64,
    /// For its flag.
    pub uid: Option<u32>,
    pub name: String,
}

/// The nations `people` belong to, given as (nation address, name, UID): each once, by name, accents and case
/// ignored. A nation without a name is left out; the game names every nation that has people.
pub fn nations<'a>(people: impl IntoIterator<Item = (u64, Option<&'a str>, Option<u32>)>) -> Vec<Nation> {
    let mut seen: HashMap<u64, Nation> = HashMap::new();
    for (address, name, uid) in people {
        if let Some(name) = name.filter(|_| is_user_pointer(address)) {
            seen.entry(address).or_insert_with(|| Nation { address, uid, name: name.to_owned() });
        }
    }
    let mut out: Vec<Nation> = seen.into_values().collect();
    out.sort_by_cached_key(|nation| (crate::text::fold(&nation.name), nation.address));
    out
}

/// Whether the gender flags of a player or member of staff (see [`crate::PlayerLayout::gender`]) are a woman's. The
/// flag 0x10 is set for every player of a women's club and for no player of a men's club; among staff, for women, and
/// not for the men who work for women's clubs. The other flags are not known.
pub fn is_woman(flags: u8) -> bool {
    flags & 0x10 != 0
}

/// Rating from which FM calls a position one the player can play ("accomplished").
pub const PLAYABLE_RATING: u8 = 15;

/// Positions rated at least [`PLAYABLE_RATING`], best first.
pub(crate) fn natural_positions(ratings: &[u8; POSITIONS.len()]) -> Vec<&'static str> {
    let mut playable: Vec<(u8, usize)> =
        ratings.iter().enumerate().filter(|&(_, &r)| r >= PLAYABLE_RATING).map(|(i, &r)| (r, i)).collect();
    playable.sort_by(|a, b| b.0.cmp(&a.0).then(a.1.cmp(&b.1)));
    playable.into_iter().map(|(_, i)| POSITIONS[i]).collect()
}

/// The name of the club a team belongs to.
pub(crate) fn club_of_team(process: &Process, layout: &Layout, team: u64) -> Option<String> {
    let club = process.read_u64(team + layout.team.club).ok()?;
    read_fm_string(process, process.read_u64(club + layout.club.name).ok()?)
}

/// The UID of the club a team belongs to.
pub(crate) fn club_uid_of_team(process: &Process, layout: &Layout, team: u64) -> Option<u32> {
    if !is_user_pointer(team) {
        return None;
    }
    let club = process.read_u64(team + layout.team.club).ok().filter(|&club| is_user_pointer(club))?;
    process.read_u32(club + layout.club.uid).ok()
}

/// The name of a nation object.
pub(crate) fn nation_name(process: &Process, layout: &Layout, nation: u64) -> Option<String> {
    read_fm_string(process, process.read_u64(nation + layout.nation.name).ok()?)
}

/// The UID of a nation object, e.g. for its flag.
pub(crate) fn nation_uid(process: &Process, layout: &Layout, nation: u64) -> Option<u32> {
    is_user_pointer(nation).then(|| process.read_u32(nation + layout.nation.uid).ok()).flatten()
}

/// Finds where `object` keeps its person block: the candidate shift under which most
/// of the player's name decodes, preferring the smaller shift on a tie.
pub(crate) fn person_shift(process: &Process, p: &PlayerLayout, object: u64) -> u64 {
    let mut best = (0, 0);
    for &shift in &p.person_block_shifts {
        let score = name_score(process, p, object, shift);
        if score > best.0 {
            best = (score, shift);
        }
    }
    best.1
}

/// How many of a player's name parts (full name, first, last) decode under `shift`;
/// zero when the UID is unset.
pub(crate) fn name_score(process: &Process, p: &PlayerLayout, object: u64, shift: u64) -> u32 {
    if !process.read_u32(object + p.at(p.uid, shift)).is_ok_and(|uid| uid != 0) {
        return 0;
    }
    let pointer_at = |offset: u64| process.read_u64(object + p.at(offset, shift)).unwrap_or(0);
    let named = |text: Option<String>| u32::from(text.is_some_and(|t| is_name_like(&t)));
    named(read_fm_string(process, pointer_at(p.full_name)))
        + named(read_name_entry(process, pointer_at(p.first_name)))
        + named(read_name_entry(process, pointer_at(p.last_name)))
}

#[cfg(test)]
impl PlayerSummary {
    /// A summary for tests: `uid` and `name` as given, the rest set to values a test can update. Tests then list only
    /// the fields they care about, so a new field touches this helper alone.
    pub(crate) fn test(uid: u32, name: &str) -> Self {
        Self {
            uid,
            name: name.to_owned(),
            full_name: None,
            date_of_birth: None,
            age: Some(24),
            nation: None,
            nation_uid: None,
            nation_address: 0,
            secondary_nations: Vec::new(),
            club: None,
            club_uid: None,
            positions: Vec::new(),
            contract_expires: None,
            current_ability: 120,
            potential_ability: 140,
            position_ratings: [1; 15],
            attributes: Vec::new(),
            transfer_listed: false,
            loan_listed: false,
            transfer_value: None,
            woman: None,
            made_by_game: None,
            height_cm: 180,
            wage: Some(10_000),
            traits: 0,
            injured: false,
            banned: false,
            trained_nations: Vec::new(),
            trained_clubs: Vec::new(),
            address: 0,
            shift: 0,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn summary(uid: u32, address: u64, ability: u16, attribute: u8) -> PlayerSummary {
        PlayerSummary {
            uid,
            name: "A".to_owned(),
            age: Some(20),
            club: Some("Club".to_owned()),
            club_uid: Some(9),
            positions: vec!["st"],
            current_ability: ability,
            potential_ability: 150,
            position_ratings: [1; POSITIONS.len()],
            attributes: vec![attribute; ATTRIBUTE_GROUPS.iter().map(|(_, keys)| keys.len()).sum()],
            transfer_value: Some(1_000),
            address,
            ..PlayerSummary::test(uid, "A")
        }
    }

    #[test]
    fn a_new_player_is_searchable_without_replacing_an_existing_row() {
        let mut players = PlayerIndex::new(vec![PlayerSummary::test(7, "First")]);
        players.insert_if_absent(PlayerSummary::test(8, "Kelechi"));
        players.insert_if_absent(PlayerSummary::test(7, "Duplicate"));
        assert_eq!(players.search("kelechi")[0].uid, 8);
        assert_eq!(players.get(7).unwrap().name, "First");
        assert_eq!(players.len(), 2);
        assert_eq!(players.changes(), 1);
    }

    #[test]
    fn tie_names_are_filled_from_their_names() {
        let mut players = PlayerIndex::new(vec![summary(7, 0x1000, 120, 10), summary(8, 0x1000, 120, 10)]);
        fill_tie_names(&mut players, |player| {
            if player.uid == 7 {
                (vec!["Nederland".to_owned()], vec!["England".to_owned()], vec!["Chelsea".to_owned()])
            } else {
                (Vec::new(), Vec::new(), Vec::new())
            }
        });
        assert_eq!(players.get(7).unwrap().secondary_nations, ["Nederland"]);
        assert_eq!(players.get(7).unwrap().trained_nations, ["England"]);
        assert_eq!(players.get(7).unwrap().trained_clubs, ["Chelsea"]);
        assert!(players.get(8).unwrap().secondary_nations.is_empty());
        assert!(players.get(8).unwrap().trained_clubs.is_empty());
        // Reading again replaces what was there, including with none.
        fill_tie_names(&mut players, |_| (Vec::new(), Vec::new(), Vec::new()));
        assert!(players.iter().all(|player| {
            player.secondary_nations.is_empty() && player.trained_nations.is_empty() && player.trained_clubs.is_empty()
        }));
    }

    #[test]
    fn a_list_row_takes_the_values_read_again() {
        let mut listed = summary(7, 0x1000, 120, 10);
        let mut now = summary(7, 0x1000, 126, 12);
        now.potential_ability = 155;
        now.transfer_value = Some(2_000);
        now.wage = Some(20_000);
        now.height_cm = 185;
        now.traits = 1 << 3;
        now.club = Some("Another".to_owned());
        listed.take_values(&now);
        assert_eq!((listed.current_ability, listed.potential_ability, listed.transfer_value), (126, 155, Some(2_000)));
        assert_eq!((listed.wage, listed.height_cm, listed.traits), (Some(20_000), 185, 1 << 3));
        assert_eq!(listed.attributes, now.attributes);
        // Only the values the records follow: the club stays as the lists read it.
        assert_eq!(listed.club.as_deref(), Some("Club"));
        // Another object, or another player, gives nothing.
        let mut other = summary(7, 0x1000, 120, 10);
        other.take_values(&summary(7, 0x2000, 140, 15));
        other.take_values(&summary(8, 0x1000, 140, 15));
        assert_eq!((other.current_ability, other.attributes[0]), (120, 10));
    }

    #[test]
    fn a_list_row_serializes_the_value_and_keeps_internal_fields_private() {
        let mut row = summary(7, 0x1000, 120, 10);
        for (raw, value, not_for_sale) in [
            (Some(1_000), Some(1_000), false),
            (Some(0), Some(0), false),
            (Some(NOT_FOR_SALE), None, true),
            (Some(-1), None, false),
            (None, None, false),
        ] {
            row.transfer_value = raw;
            let json = serde_json::to_value(&row).unwrap();
            assert_eq!(json.get("value"), Some(&serde_json::json!(value)));
            assert_eq!(json["notForSale"], not_for_sale);
            for key in ["address", "nationAddress", "shift", "transferValue"] {
                assert!(json.get(key).is_none(), "unexpected {key}");
            }
        }
    }

    #[test]
    fn nations_are_listed_once_by_name() {
        let people = [
            (0x2_0000, Some("Türkiye"), Some(1)),
            (0x3_0000, Some("Brazil"), Some(2)),
            (0x2_0000, Some("Türkiye"), Some(1)),
            (0x4_0000, None, Some(3)),
            (0, Some("Nowhere"), None),
            (0x5_0000, Some("Österreich"), Some(4)),
        ];
        let names: Vec<String> = nations(people).into_iter().map(|n| n.name).collect();
        assert_eq!(names, ["Brazil", "Österreich", "Türkiye"]);
    }
}
