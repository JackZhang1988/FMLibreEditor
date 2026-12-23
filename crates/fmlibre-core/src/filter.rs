use std::collections::HashMap;
use std::sync::LazyLock;

use serde::{Deserialize, Deserializer};

use crate::clubs::ClubSummary;
use crate::columns::{PlayerColumn, StaffColumn};
use crate::date::FmDate;
use crate::details::{ATTRIBUTE_GROUPS, POSITIONS};
use crate::players::{PLAYABLE_RATING, PlayerSummary};
use crate::scouting::known_value;
use crate::staff::{STAFF_ATTRIBUTE_GROUPS, StaffSummary};
use crate::text::fold;

/// The attribute keys of `groups`, group after group: the order of the summaries' `attributes`.
pub(crate) fn attribute_keys(
    groups: &'static [(&'static str, &'static [&'static str])],
) -> impl Iterator<Item = &'static str> {
    groups.iter().flat_map(|(_, keys)| keys.iter().copied())
}

/// Where each attribute sits in [`PlayerSummary::attributes`] and in [`StaffSummary::attributes`].
static PLAYER_ATTRIBUTES: LazyLock<HashMap<&'static str, usize>> =
    LazyLock::new(|| attribute_keys(ATTRIBUTE_GROUPS).enumerate().map(|(i, key)| (key, i)).collect());
static STAFF_ATTRIBUTES: LazyLock<HashMap<&'static str, usize>> =
    LazyLock::new(|| attribute_keys(STAFF_ATTRIBUTE_GROUPS).enumerate().map(|(i, key)| (key, i)).collect());

/// Where the attribute `key` sits in [`PlayerSummary::attributes`].
pub(crate) fn player_attribute(key: &str) -> Option<usize> {
    PLAYER_ATTRIBUTES.get(key).copied()
}

/// Where the attribute `key` sits in [`StaffSummary::attributes`].
pub(crate) fn staff_attribute(key: &str) -> Option<usize> {
    STAFF_ATTRIBUTES.get(key).copied()
}

/// A bound on one attribute as FM shows it (1–20): at least `min` and at most `max`, either of which may be unset.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AttributeBound {
    /// An attribute key of the list's entity, e.g. "finishing" for players or "tactical" for staff.
    pub key: String,
    pub min: Option<u8>,
    pub max: Option<u8>,
}

impl AttributeBound {
    /// Whether `values`, a summary's attributes, keep to the bound. An attribute the entity does not have, or one the
    /// game's layout does not place (0), keeps to no bound: a mass edit must never widen to everyone over it.
    fn holds(&self, index: &HashMap<&'static str, usize>, values: &[u8]) -> bool {
        match index.get(self.key.as_str()).and_then(|&i| values.get(i)) {
            Some(&value) if value > 0 => {
                self.min.is_none_or(|min| value >= min) && self.max.is_none_or(|max| value <= max)
            }
            _ => false,
        }
    }
}

/// Whether `text` contains `needle`, ignoring accents and case; an empty needle matches anything.
fn contains(text: Option<&str>, needle: Option<&str>) -> bool {
    match needle.map(str::trim).filter(|n| !n.is_empty()) {
        Some(needle) => text.is_some_and(|text| fold(text).contains(&fold(needle))),
        None => true,
    }
}

/// The person-level filters a player and a member of staff share, borrowed from one list filter: both lists match
/// these fields the same way, so the rules live here once.
struct PersonFilter<'a> {
    min_age: Option<u16>,
    max_age: Option<u16>,
    min_current_ability: Option<u16>,
    max_current_ability: Option<u16>,
    min_potential_ability: Option<i16>,
    max_potential_ability: Option<i16>,
    /// Part of the nation's name; with `nation_secondary` a secondary nationality matches too.
    nation: Option<&'a str>,
    nation_secondary: bool,
    /// Part of the club's name, accents and case ignored.
    club: Option<&'a str>,
    club_uid: Option<u32>,
    contract_expires_by: Option<FmDate>,
    women: Option<bool>,
    attributes: &'a [AttributeBound],
}

/// The fields of a player's or a member of staff's summary that [`PersonFilter`] reads.
struct PersonFields<'a> {
    age: Option<u16>,
    current_ability: u16,
    potential_ability: i16,
    nation: Option<&'a str>,
    secondary_nations: &'a [String],
    club: Option<&'a str>,
    club_uid: Option<u32>,
    contract_expires: Option<FmDate>,
    woman: Option<bool>,
    attributes: &'a [u8],
}

impl<'a> PersonFilter<'a> {
    fn of_player(filter: &'a PlayerFilter) -> Self {
        Self {
            min_age: filter.min_age,
            max_age: filter.max_age,
            min_current_ability: filter.min_current_ability,
            max_current_ability: filter.max_current_ability,
            min_potential_ability: filter.min_potential_ability,
            max_potential_ability: filter.max_potential_ability,
            nation: filter.nation.as_deref(),
            nation_secondary: filter.nation_secondary,
            club: filter.club.as_deref(),
            club_uid: filter.club_uid,
            contract_expires_by: filter.contract_expires_by,
            women: filter.women,
            attributes: &filter.attributes,
        }
    }

    fn of_staff(filter: &'a StaffFilter) -> Self {
        Self {
            min_age: filter.min_age,
            max_age: filter.max_age,
            min_current_ability: filter.min_current_ability,
            max_current_ability: filter.max_current_ability,
            min_potential_ability: filter.min_potential_ability,
            max_potential_ability: filter.max_potential_ability,
            nation: filter.nation.as_deref(),
            nation_secondary: false,
            club: filter.club.as_deref(),
            club_uid: filter.club_uid,
            contract_expires_by: filter.contract_expires_by,
            women: filter.women,
            attributes: &filter.attributes,
        }
    }

    /// Whether `person` keeps to the filters. `index` places the entity's attributes, so a bound over one it does
    /// not have keeps to none.
    fn matches(&self, person: PersonFields<'_>, index: &HashMap<&'static str, usize>) -> bool {
        let nation = match self.nation.map(str::trim).filter(|nation| !nation.is_empty()) {
            Some(needle) => {
                let needle = fold(needle);
                person.nation.is_some_and(|name| fold(name).contains(&needle))
                    || (self.nation_secondary
                        && person.secondary_nations.iter().any(|name| fold(name).contains(&needle)))
            }
            None => true,
        };
        self.min_age.is_none_or(|min| person.age.is_some_and(|age| age >= min))
            && self.max_age.is_none_or(|max| person.age.is_some_and(|age| age <= max))
            && self.min_current_ability.is_none_or(|min| person.current_ability >= min)
            && self.max_current_ability.is_none_or(|max| person.current_ability <= max)
            && self.min_potential_ability.is_none_or(|min| person.potential_ability >= min)
            && self.max_potential_ability.is_none_or(|max| person.potential_ability <= max)
            && nation
            && contains(person.club, self.club)
            && self.club_uid.is_none_or(|uid| person.club_uid == Some(uid))
            && self.contract_expires_by.is_none_or(|by| person.contract_expires.is_some_and(|end| end <= by))
            && self.women.is_none_or(|women| person.woman == Some(women))
            && self.attributes.iter().all(|bound| bound.holds(index, person.attributes))
    }
}

impl<'a> PersonFields<'a> {
    fn of_player(player: &'a PlayerSummary) -> Self {
        Self {
            age: player.age,
            current_ability: player.current_ability,
            potential_ability: player.potential_ability,
            nation: player.nation.as_deref(),
            secondary_nations: &player.secondary_nations,
            club: player.club.as_deref(),
            club_uid: player.club_uid,
            contract_expires: player.contract_expires,
            woman: player.woman,
            attributes: &player.attributes,
        }
    }

    fn of_staff(member: &'a StaffSummary) -> Self {
        Self {
            age: member.age,
            current_ability: member.current_ability,
            potential_ability: member.potential_ability,
            nation: member.nation.as_deref(),
            secondary_nations: &[],
            club: member.club.as_deref(),
            club_uid: member.club_uid,
            contract_expires: member.contract_expires,
            woman: member.woman,
            attributes: &member.attributes,
        }
    }
}

/// Filters the player list applies on top of a name search. Unset fields match everyone.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PlayerFilter {
    /// A [`POSITIONS`] key; matches players rated [`PLAYABLE_RATING`] or more there.
    pub position: Option<String>,
    pub min_age: Option<u16>,
    pub max_age: Option<u16>,
    pub min_current_ability: Option<u16>,
    pub max_current_ability: Option<u16>,
    pub min_potential_ability: Option<i16>,
    pub max_potential_ability: Option<i16>,
    /// Inclusive bounds on his height in centimetres; a player whose height is not known matches none.
    pub min_height: Option<u16>,
    pub max_height: Option<u16>,
    /// Part of the nation's name, accents and case ignored.
    pub nation: Option<String>,
    /// Also matches part of a secondary nationality's name, accents and case ignored; with no `nation` it
    /// changes nothing.
    pub nation_secondary: bool,
    /// Part of the club's name, accents and case ignored.
    pub club: Option<String>,
    /// Only players of the club with this UID, e.g. those a player can swap with.
    pub club_uid: Option<u32>,
    /// Leaves out the players of the clubs the user's human managers run; the lists' commands fill `exclude_clubs`
    /// from the clubs they know.
    pub exclude_own_club: bool,
    /// The clubs `exclude_own_club` leaves out, filled by the lists' commands; never read from the window.
    #[serde(skip)]
    pub exclude_clubs: Vec<u32>,
    /// Only players without a club.
    pub free_agents: bool,
    /// Only players whose contract ends on or before this date.
    pub contract_expires_by: Option<FmDate>,
    /// Only players their club has put on the transfer list, and on the loan list.
    pub transfer_listed: bool,
    pub loan_listed: bool,
    /// Inclusive bounds on his wage in pounds a week; a player without a contract matches none.
    pub min_wage: Option<i32>,
    pub max_wage: Option<i32>,
    /// Part of the name of a nation he was trained in, and of a club he was trained at (his homegrown status),
    /// accents and case ignored.
    pub homegrown_nation: Option<String>,
    pub homegrown_club: Option<String>,
    /// The stronger foot to keep.
    pub strong_foot: Option<StrongFoot>,
    /// Only players injured now (`Some(true)`), or only those who are not (`Some(false)`).
    pub injured: Option<bool>,
    /// The same for bans.
    pub banned: Option<bool>,
    /// Bits of traits he must have at least one of, as [`crate::PlayerLayout::traits`] numbers them.
    pub traits: Vec<u8>,
    /// `Some(true)` for women only, `Some(false)` for men only. Whom the layout cannot tell apart matches neither.
    pub women: Option<bool>,
    /// `Some(true)` for the players the game made (newgens) only, `Some(false)` for the database's own only. Whom the
    /// layout cannot tell apart, as where it does not place the game's mark, matches neither.
    pub made_by_game: Option<bool>,
    /// Bounds on attributes, every one of which must hold.
    pub attributes: Vec<AttributeBound>,
    /// Only the players with these UIDs, e.g. the user's favourites; an empty list matches no one.
    pub uids: Option<Vec<u32>>,
}

/// Whether `uid` is among `uids`, where the filter asks for some; every UID is when it does not.
fn among(uids: Option<&[u32]>, uid: u32) -> bool {
    uids.is_none_or(|uids| uids.contains(&uid))
}

/// A player's stronger foot, as his two foot ratings tell it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum StrongFoot {
    Left,
    Right,
}

/// What a caller must read into the players' summaries before [`PlayerFilter::matches`] can answer the filter.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct PlayerFilterNeeds {
    /// The secondary nationalities and the nations and clubs he was trained in: [`PlayerSummary::secondary_nations`],
    /// [`PlayerSummary::trained_nations`] and [`PlayerSummary::trained_clubs`].
    pub relations: bool,
    /// Whether he is injured and whether he is banned: [`PlayerSummary::injured`] and [`PlayerSummary::banned`].
    pub medical: bool,
}

impl PlayerFilter {
    /// Resolves the filter's derived fields before matching: fills `exclude_clubs` from the clubs the user's human
    /// managers run, and reports the lazy reads `matches` needs. Call it before every `matches` over summaries that
    /// a search or export has not filled yet.
    pub fn prepare(&mut self, own_clubs: &[u32]) -> PlayerFilterNeeds {
        self.fill_own_clubs(own_clubs);
        PlayerFilterNeeds { relations: self.asks_relations(), medical: self.asks_medical() }
    }

    /// Whether the filter asks for secondary nationalities or trainings: only alongside a non-blank name, since without
    /// one they change nothing.
    pub fn asks_relations(&self) -> bool {
        self.asks_secondary_nation() || non_blank(&self.homegrown_nation) || non_blank(&self.homegrown_club)
    }

    /// Whether the filter asks for injuries and bans, which the summaries do not hold until read.
    pub fn asks_medical(&self) -> bool {
        self.injured.is_some() || self.banned.is_some()
    }

    /// Fills the clubs `exclude_own_club` leaves out from the clubs the user's human managers run; empties them when
    /// the filter does not ask for it. Only [`PlayerFilter::prepare`] calls it, so a caller cannot fill the wrong ones.
    fn fill_own_clubs(&mut self, own: &[u32]) {
        self.exclude_clubs.clear();
        if self.exclude_own_club {
            self.exclude_clubs.extend_from_slice(own);
        }
    }

    /// Whether the filter asks for secondary nationalities: only alongside a non-blank `nation`, since without one
    /// the flag changes nothing.
    pub fn asks_secondary_nation(&self) -> bool {
        self.nation_secondary && self.nation.as_deref().is_some_and(|nation| !nation.trim().is_empty())
    }

    pub fn matches(&self, p: &PlayerSummary) -> bool {
        let position = match self.position.as_deref() {
            Some(key) => {
                POSITIONS.iter().position(|&k| k == key).is_some_and(|i| p.position_ratings[i] >= PLAYABLE_RATING)
            }
            None => true,
        };
        let height_known = p.height_cm > 0;
        position
            && among(self.uids.as_deref(), p.uid)
            && PersonFilter::of_player(self).matches(PersonFields::of_player(p), &PLAYER_ATTRIBUTES)
            && self.min_height.is_none_or(|min| height_known && p.height_cm >= min)
            && self.max_height.is_none_or(|max| height_known && p.height_cm <= max)
            && !p.club_uid.is_some_and(|uid| self.exclude_clubs.contains(&uid))
            && (!self.free_agents || p.club.is_none())
            && (!self.transfer_listed || p.transfer_listed)
            && (!self.loan_listed || p.loan_listed)
            && self.min_wage.is_none_or(|min| p.wage.is_some_and(|wage| wage >= min))
            && self.max_wage.is_none_or(|max| p.wage.is_some_and(|wage| wage <= max))
            && contains_any(&p.trained_nations, self.homegrown_nation.as_deref())
            && contains_any(&p.trained_clubs, self.homegrown_club.as_deref())
            && self.strong_foot.is_none_or(|foot| foot_holds(foot, &p.attributes))
            && self.injured.is_none_or(|injured| p.injured == injured)
            && self.banned.is_none_or(|banned| p.banned == banned)
            && (self.traits.is_empty() || self.traits.iter().any(|&bit| bit < 64 && p.traits >> bit & 1 == 1))
            && self.made_by_game.is_none_or(|made| p.made_by_game == Some(made))
    }
}

/// The app's player list filter, also used to select the players for a mass edit or export.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PlayerListFilter {
    #[serde(flatten)]
    pub player: PlayerFilter,
    /// Inclusive bounds on known transfer values, in pounds.
    pub min_value: Option<i64>,
    pub max_value: Option<i64>,
}

impl PlayerListFilter {
    /// Resolves the list's derived fields before matching, as [`PlayerFilter::prepare`] does.
    pub fn prepare(&mut self, own_clubs: &[u32]) -> PlayerFilterNeeds {
        self.player.prepare(own_clubs)
    }

    pub fn matches(&self, player: &PlayerSummary) -> bool {
        (self.min_value.is_none() && self.max_value.is_none()
            || known_value(player.transfer_value).map(i64::from).is_some_and(|value| {
                self.min_value.is_none_or(|min| value >= min) && self.max_value.is_none_or(|max| value <= max)
            }))
            && self.player.matches(player)
    }
}

/// Whether any of `names` contains `needle`, ignoring accents and case; an empty needle matches anything.
fn contains_any(names: &[String], needle: Option<&str>) -> bool {
    match needle.map(str::trim).filter(|n| !n.is_empty()) {
        Some(needle) => {
            let needle = fold(needle);
            names.iter().any(|name| fold(name).contains(&needle))
        }
        None => true,
    }
}

/// Whether `option` holds a text with something in it but spaces.
fn non_blank(option: &Option<String>) -> bool {
    option.as_deref().is_some_and(|text| !text.trim().is_empty())
}

/// Whether a player's foot ratings in `attributes` say his stronger foot is `foot`: the higher of the two, and neither
/// where they are equal, as FM shows "Either".
fn foot_holds(foot: StrongFoot, attributes: &[u8]) -> bool {
    let rating = |key: &str| player_attribute(key).and_then(|i| attributes.get(i)).copied().unwrap_or(0);
    let (left, right) = (rating("left_foot"), rating("right_foot"));
    match foot {
        StrongFoot::Left => left > right,
        StrongFoot::Right => right > left,
    }
}

/// Columns the player list can be sorted by: those every row has, or one it can add (see [`PlayerColumn`]).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum PlayerSort {
    #[default]
    CurrentAbility,
    PotentialAbility,
    Age,
    Name,
    Nation,
    Club,
    ContractExpires,
    Value,
    Column(PlayerColumn),
}

impl<'de> Deserialize<'de> for PlayerSort {
    /// A sort as the window names it: "currentAbility", "contractExpires", … or the id of an added column
    /// ("attribute.pace", "height").
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let by = String::deserialize(deserializer)?;
        Ok(match by.as_str() {
            "currentAbility" => Self::CurrentAbility,
            "potentialAbility" => Self::PotentialAbility,
            "age" => Self::Age,
            "name" => Self::Name,
            "nation" => Self::Nation,
            "club" => Self::Club,
            "contractExpires" => Self::ContractExpires,
            "value" => Self::Value,
            other => Self::Column(PlayerColumn::parse(other).ok_or_else(|| unknown_sort::<D>(other))?),
        })
    }
}

/// What a sort no list knows fails with.
fn unknown_sort<'de, D: Deserializer<'de>>(by: &str) -> D::Error {
    serde::de::Error::custom(format!("unknown sort: {by}"))
}

#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PlayerOrder {
    pub by: PlayerSort,
    pub ascending: bool,
}

/// Sorts `players` by `order`; unknown values go last either way. Text compares without
/// accents or case. The sort is stable: equal players keep their order, which after a
/// search is best first.
pub fn sort_players(players: &mut [&PlayerSummary], order: PlayerOrder) {
    sort_players_by(players, &[order]);
}

/// Sorts `players` by the keys `orders`, each its own way: the first decides, the next decides between the players the
/// first ties, and so on. Equal players keep their order, as with [`sort_players`].
pub fn sort_players_by(players: &mut [&PlayerSummary], orders: &[PlayerOrder]) {
    let ascending: Vec<bool> = orders.iter().map(|order| order.ascending).collect();
    sort_rows(players, &ascending, |p, at| match orders[at].by {
        PlayerSort::CurrentAbility => Some(SortKey::Number(p.current_ability.into())),
        PlayerSort::PotentialAbility => Some(SortKey::Number(p.potential_ability.into())),
        PlayerSort::Age => p.age.map(|age| SortKey::Number(age.into())),
        PlayerSort::Name => Some(SortKey::Text(&p.name)),
        PlayerSort::Nation => p.nation.as_deref().map(SortKey::Text),
        PlayerSort::Club => p.club.as_deref().map(SortKey::Text),
        PlayerSort::ContractExpires => p.contract_expires.map(|end| SortKey::Number(end.to_number())),
        PlayerSort::Value => known_value(p.transfer_value).map(|value| SortKey::Number(value.into())),
        PlayerSort::Column(PlayerColumn::FullName) => p.full_name.as_deref().map(SortKey::Text),
        PlayerSort::Column(column) => column.value(p).map(SortKey::Number),
    });
}

/// What a row of a list is sorted by: a number, or a text, which compares without accents or case.
enum SortKey<'a> {
    Number(i64),
    Text(&'a str),
}

/// Sorts `rows` by the keys `key` gives each, key by key: key `at` the lowest first when `ascending[at]`, and only
/// between the rows the keys before it tie. The rows a key gives nothing for go last among them either way. The sort is
/// stable: rows equal in every key keep their order.
fn sort_rows<'a, T>(rows: &mut [&'a T], ascending: &[bool], key: impl Fn(&'a T, usize) -> Option<SortKey<'a>>) {
    /// A key as it is compared.
    #[derive(PartialEq, Eq, PartialOrd, Ord)]
    enum Compared {
        Number(i64),
        Text(String),
    }
    // Fold each distinct text once rather than on every comparison.
    let mut folded: HashMap<&str, String> = HashMap::new();
    let mut keyed: Vec<(Vec<Option<Compared>>, &'a T)> = rows
        .iter()
        .map(|&row| {
            let compared = (0..ascending.len())
                .map(|at| {
                    key(row, at).map(|key| match key {
                        SortKey::Number(number) => Compared::Number(number),
                        SortKey::Text(text) => Compared::Text(folded.entry(text).or_insert_with(|| fold(text)).clone()),
                    })
                })
                .collect();
            (compared, row)
        })
        .collect();
    keyed.sort_by(|(a, _), (b, _)| {
        a.iter()
            .zip(b)
            .zip(ascending)
            .map(|((a, b), &ascending)| match (a, b) {
                (Some(a), Some(b)) if ascending => a.cmp(b),
                (Some(a), Some(b)) => b.cmp(a),
                _ => b.is_some().cmp(&a.is_some()),
            })
            .find(|ordering| ordering.is_ne())
            .unwrap_or(std::cmp::Ordering::Equal)
    });
    for (slot, (_, row)) in rows.iter_mut().zip(keyed) {
        *slot = row;
    }
}

/// Filters for the staff list, the player list's where they apply to staff. Unset fields match everyone.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StaffFilter {
    /// FM job code; a player-coach variant (code + 1) matches too.
    pub job: Option<u8>,
    pub min_age: Option<u16>,
    pub max_age: Option<u16>,
    pub min_current_ability: Option<u16>,
    pub max_current_ability: Option<u16>,
    pub min_potential_ability: Option<i16>,
    pub max_potential_ability: Option<i16>,
    /// Part of the nation's name, accents and case ignored.
    pub nation: Option<String>,
    /// Part of the employer's name, accents and case ignored.
    pub club: Option<String>,
    /// Only the staff of the club with this UID, as its Staff tab lists them, e.g. for a mass edit of them all.
    pub club_uid: Option<u32>,
    /// Only staff without a contract.
    pub unemployed: bool,
    /// Only contracts ending on or before this date.
    pub contract_expires_by: Option<FmDate>,
    /// `Some(true)` for women only, `Some(false)` for men only. Whom the layout cannot tell apart matches neither.
    pub women: Option<bool>,
    /// Bounds on attributes, every one of which must hold.
    pub attributes: Vec<AttributeBound>,
    /// Only the staff with these ids, e.g. the user's favourites; an empty list matches no one.
    pub uids: Option<Vec<u32>>,
}

impl StaffFilter {
    pub fn matches(&self, s: &StaffSummary) -> bool {
        among(self.uids.as_deref(), s.uid)
            && self.job.is_none_or(|job| s.job.is_some_and(|code| code == job || code == job + 1))
            && PersonFilter::of_staff(self).matches(PersonFields::of_staff(s), &STAFF_ATTRIBUTES)
            && (!self.unemployed || s.job.is_none())
    }
}

/// Columns the staff list can be sorted by: those every row has, or one it can add (see [`StaffColumn`]).
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum StaffSort {
    #[default]
    CurrentAbility,
    PotentialAbility,
    Age,
    Name,
    Nation,
    Club,
    Column(StaffColumn),
}

impl<'de> Deserialize<'de> for StaffSort {
    /// A sort as the window names it, as for [`PlayerSort`].
    fn deserialize<D: Deserializer<'de>>(deserializer: D) -> Result<Self, D::Error> {
        let by = String::deserialize(deserializer)?;
        Ok(match by.as_str() {
            "currentAbility" => Self::CurrentAbility,
            "potentialAbility" => Self::PotentialAbility,
            "age" => Self::Age,
            "name" => Self::Name,
            "nation" => Self::Nation,
            "club" => Self::Club,
            other => Self::Column(StaffColumn::parse(other).ok_or_else(|| unknown_sort::<D>(other))?),
        })
    }
}

#[derive(Debug, Clone, Copy, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct StaffOrder {
    pub by: StaffSort,
    pub ascending: bool,
}

/// Sorts `staff` by `order` as [`sort_players`] sorts players. Unlike the search's own order, it does not put the
/// human manager first.
pub fn sort_staff(staff: &mut [&StaffSummary], order: StaffOrder) {
    sort_staff_by(staff, &[order]);
}

/// Sorts `staff` by the keys `orders` as [`sort_players_by`] sorts players.
pub fn sort_staff_by(staff: &mut [&StaffSummary], orders: &[StaffOrder]) {
    let ascending: Vec<bool> = orders.iter().map(|order| order.ascending).collect();
    sort_rows(staff, &ascending, |s, at| match orders[at].by {
        StaffSort::CurrentAbility => Some(SortKey::Number(s.current_ability.into())),
        StaffSort::PotentialAbility => Some(SortKey::Number(s.potential_ability.into())),
        StaffSort::Age => s.age.map(|age| SortKey::Number(age.into())),
        StaffSort::Name => Some(SortKey::Text(&s.name)),
        StaffSort::Nation => s.nation.as_deref().map(SortKey::Text),
        StaffSort::Club => s.club.as_deref().map(SortKey::Text),
        StaffSort::Column(StaffColumn::FullName) => s.full_name.as_deref().map(SortKey::Text),
        StaffSort::Column(column) => column.value(s).map(SortKey::Number),
    });
}

/// Filters for the club list. Unset fields match every club; a club whose nation, league or reputation is not known
/// keeps to no filter on it, so that a mass edit never widens to it.
#[derive(Debug, Clone, Default, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct ClubFilter {
    /// `Some(true)` for women's clubs only, `Some(false)` for men's clubs only.
    pub women: Option<bool>,
    /// Part of the name of the nation the club is from, accents and case ignored.
    pub nation: Option<String>,
    /// Only the clubs whose senior team plays in the league with this UID this season.
    pub league_uid: Option<u32>,
    /// Bounds on the reputation, 0–10000 as stored.
    pub min_reputation: Option<u16>,
    pub max_reputation: Option<u16>,
}

impl ClubFilter {
    pub fn matches(&self, c: &ClubSummary) -> bool {
        self.women.is_none_or(|women| c.women == women)
            && contains(c.nation.as_deref(), self.nation.as_deref())
            && self.league_uid.is_none_or(|uid| c.league_uid == Some(uid))
            && self.min_reputation.is_none_or(|min| c.reputation.is_some_and(|rep| rep >= min))
            && self.max_reputation.is_none_or(|max| c.reputation.is_some_and(|rep| rep <= max))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn player(name: &str, age: Option<u16>, ca: u16, club: Option<&str>, st: u8) -> PlayerSummary {
        let mut position_ratings = [1u8; 15];
        position_ratings[12] = st;
        PlayerSummary {
            uid: 1,
            name: name.to_owned(),
            age,
            nation: Some("Türkiye".to_owned()),
            club: club.map(str::to_owned),
            contract_expires: Some(FmDate { year: 2027, month: 6, day: 30 }),
            current_ability: ca,
            potential_ability: ca as i16 + 10,
            position_ratings,
            attributes: vec![10; PLAYER_ATTRIBUTES.len()],
            woman: Some(false),
            made_by_game: Some(false),
            ..PlayerSummary::test(1, name)
        }
    }

    fn staff(name: &str, age: Option<u16>, ca: u16, club: Option<&str>, job: Option<u8>) -> StaffSummary {
        StaffSummary {
            uid: 1,
            name: name.to_owned(),
            full_name: None,
            date_of_birth: None,
            age,
            nation: Some("Nederland".to_owned()),
            nation_uid: None,
            nation_address: 0,
            club: club.map(str::to_owned),
            club_uid: None,
            job,
            current_ability: ca,
            potential_ability: ca as i16 + 5,
            is_human: false,
            attributes: vec![10; STAFF_ATTRIBUTES.len()],
            contract_expires: club.map(|_| FmDate { year: 2027, month: 7, day: 31 }),
            woman: Some(false),
            address: 0,
            shift: 0,
        }
    }

    fn bound(key: &str, min: Option<u8>, max: Option<u8>) -> AttributeBound {
        AttributeBound { key: key.to_owned(), min, max }
    }

    fn club(name: &str, nation: Option<&str>, league: Option<u32>, reputation: Option<u16>) -> ClubSummary {
        ClubSummary {
            uid: 1,
            name: name.to_owned(),
            short_name: None,
            women: false,
            reputation,
            founded: None,
            nation: nation.map(str::to_owned),
            nation_uid: None,
            league: league.map(|uid| format!("League {uid}")),
            league_uid: league,
            league_nation: None,
            colours: None,
            address: 0,
        }
    }

    #[test]
    fn club_filters_combine() {
        let cardiff = club("Cardiff City", Some("Wales"), Some(9), Some(5273));
        let persija = club("Persija Jakarta", Some("Indonésia"), Some(70), Some(3200));
        let unknown = club("Somewhere", None, None, None);
        let by = |filter: ClubFilter| {
            [&cardiff, &persija, &unknown]
                .into_iter()
                .filter(|c| filter.matches(c))
                .map(|c| c.name.as_str())
                .collect::<Vec<_>>()
        };
        assert_eq!(by(ClubFilter::default()), ["Cardiff City", "Persija Jakarta", "Somewhere"]);
        // A nation by part of its name, accents and case ignored.
        assert_eq!(by(ClubFilter { nation: Some("indonesia".into()), ..Default::default() }), ["Persija Jakarta"]);
        assert_eq!(by(ClubFilter { league_uid: Some(9), ..Default::default() }), ["Cardiff City"]);
        assert_eq!(by(ClubFilter { min_reputation: Some(5000), ..Default::default() }), ["Cardiff City"]);
        assert_eq!(by(ClubFilter { max_reputation: Some(5000), ..Default::default() }), ["Persija Jakarta"]);
        // Every filter must hold; a club whose nation, league or reputation is unknown keeps to none of them.
        let both = ClubFilter { nation: Some("wal".into()), max_reputation: Some(5000), ..Default::default() };
        assert!(by(both).is_empty());
        assert_eq!(by(ClubFilter { women: Some(false), ..Default::default() }).len(), 3);
    }

    #[test]
    fn women_and_men() {
        let mut player = player("Bonmatí", Some(28), 170, Some("Barcelona"), 1);
        let women = PlayerFilter { women: Some(true), ..PlayerFilter::default() };
        let men = PlayerFilter { women: Some(false), ..PlayerFilter::default() };
        assert!(men.matches(&player) && !women.matches(&player));
        player.woman = Some(true);
        assert!(women.matches(&player) && !men.matches(&player));
        // Where the layout cannot tell, the player is neither, and only a list without the filter shows him.
        player.woman = None;
        assert!(!women.matches(&player) && !men.matches(&player));
        assert!(PlayerFilter::default().matches(&player));
    }

    #[test]
    fn newgens() {
        let mut player = player("Yıldız", Some(16), 90, Some("Fenerbahçe"), 1);
        let newgens = PlayerFilter { made_by_game: Some(true), ..PlayerFilter::default() };
        let database = PlayerFilter { made_by_game: Some(false), ..PlayerFilter::default() };
        assert!(!newgens.matches(&player) && database.matches(&player));
        player.made_by_game = Some(true);
        assert!(newgens.matches(&player) && !database.matches(&player));
        // With the other filters, as a mass edit of the newgens' potential takes them.
        let promising = PlayerFilter { min_potential_ability: Some(150), ..newgens.clone() };
        assert!(!promising.matches(&player));
        player.potential_ability = 170;
        assert!(promising.matches(&player));
        // Where the layout does not place the game's mark, neither: a mass edit must never widen to everyone.
        player.made_by_game = None;
        assert!(!newgens.matches(&player) && !database.matches(&player));
        assert!(PlayerFilter::default().matches(&player));
    }

    #[test]
    fn staff_filters_combine() {
        let mut coach = staff("Wiegman", Some(56), 160, Some("England Women"), Some(16));
        coach.woman = Some(true);
        let filter = StaffFilter {
            job: Some(16),
            min_age: Some(50),
            max_age: Some(60),
            min_current_ability: Some(150),
            min_potential_ability: Some(160),
            nation: Some("nederland".to_owned()),
            club: Some("england".to_owned()),
            contract_expires_by: Some(FmDate { year: 2027, month: 12, day: 31 }),
            women: Some(true),
            ..StaffFilter::default()
        };
        assert!(filter.matches(&coach));
        assert!(!StaffFilter { women: Some(false), ..StaffFilter::default() }.matches(&coach));
        assert!(!StaffFilter { max_age: Some(55), ..StaffFilter::default() }.matches(&coach));
        assert!(!StaffFilter { min_potential_ability: Some(170), ..StaffFilter::default() }.matches(&coach));
        assert!(!StaffFilter { club: Some("arsenal".to_owned()), ..StaffFilter::default() }.matches(&coach));
        assert!(!StaffFilter { unemployed: true, ..StaffFilter::default() }.matches(&coach));
        let by = |year| StaffFilter {
            contract_expires_by: Some(FmDate { year, month: 1, day: 1 }),
            ..StaffFilter::default()
        };
        assert!(!by(2027).matches(&coach) && by(2028).matches(&coach));
        // A club by its UID: that club's staff only, as its Staff tab lists them.
        coach.club_uid = Some(1306);
        let at = |uid| StaffFilter { club_uid: Some(uid), ..StaffFilter::default() };
        assert!(at(1306).matches(&coach) && !at(602).matches(&coach));

        // Without a contract: no club and no end, so only the unemployed filter takes him.
        let free = staff("Ten Hag", None, 150, None, None);
        assert!(StaffFilter { unemployed: true, ..StaffFilter::default() }.matches(&free));
        assert!(!by(2030).matches(&free));
        assert!(!at(1306).matches(&free));
        assert!(!StaffFilter { min_age: Some(30), ..StaffFilter::default() }.matches(&free));
        assert!(!StaffFilter { nation: Some("türk".to_owned()), ..StaffFilter::default() }.matches(&free));
    }

    #[test]
    fn only_the_uids_asked_for() {
        let mut striker = player("Arda", Some(19), 140, Some("Fenerbahçe"), 18);
        striker.uid = 7;
        let mut coach = staff("Ten Hag", Some(55), 140, Some("Fenerbahçe"), Some(10));
        coach.uid = 9;
        let players = |uids: Option<Vec<u32>>| PlayerFilter { uids, ..Default::default() };
        let staff = |uids: Option<Vec<u32>>| StaffFilter { uids, ..Default::default() };
        assert!(players(None).matches(&striker) && staff(None).matches(&coach));
        assert!(players(Some(vec![3, 7])).matches(&striker) && staff(Some(vec![9])).matches(&coach));
        assert!(!players(Some(vec![3])).matches(&striker) && !staff(Some(vec![7])).matches(&coach));
        // An empty list is nobody, not everyone.
        assert!(!players(Some(Vec::new())).matches(&striker) && !staff(Some(Vec::new())).matches(&coach));
        // The other filters still hold.
        let young = PlayerFilter { max_age: Some(18), ..players(Some(vec![7])) };
        assert!(!young.matches(&striker));
        // As the window sends it, alongside the list's own fields.
        let sent: PlayerListFilter = serde_json::from_str(r#"{"uids":[7],"minValue":0}"#).unwrap();
        assert_eq!(sent.player.uids.as_deref(), Some(&[7][..]));
        let sent: StaffFilter = serde_json::from_str(r#"{"uids":[]}"#).unwrap();
        assert!(!sent.matches(&coach));
    }

    #[test]
    fn secondary_nation() {
        let other = player("Other", None, 100, None, 1);
        let mut player = player("Arda", Some(19), 140, Some("Fenerbahçe"), 18);
        player.secondary_nations = vec!["Nederland".to_owned(), "Côte d'Ivoire".to_owned()];
        let by = |nation: &str, nation_secondary: bool| PlayerFilter {
            nation: Some(nation.to_owned()),
            nation_secondary,
            ..PlayerFilter::default()
        };
        // A secondary nationality matches only while the filter asks for it, accents and case ignored either way.
        assert!(!by("nederland", false).matches(&player) && by("nederland", true).matches(&player));
        assert!(!by("ivoire", false).matches(&player) && by("ivoire", true).matches(&player));
        // The primary nationality matches either way, folded as it does now.
        assert!(by("turkiye", false).matches(&player) && by("turkiye", true).matches(&player));
        // With no nation asked for, the flag changes nothing.
        let only_secondary = PlayerFilter { nation_secondary: true, ..PlayerFilter::default() };
        assert!(only_secondary.matches(&player) && only_secondary.matches(&other));
        // The other filters still hold over a secondary match.
        let listed = PlayerFilter { nation_secondary: true, free_agents: true, ..by("nederland", true) };
        assert!(!listed.matches(&player));
    }

    #[test]
    fn secondary_nations_are_asked_for_only_with_a_nation() {
        let filter = |nation: Option<&str>, nation_secondary: bool| PlayerFilter {
            nation: nation.map(str::to_owned),
            nation_secondary,
            ..PlayerFilter::default()
        };
        assert!(filter(Some("Poland"), true).asks_secondary_nation());
        assert!(!filter(Some("Poland"), false).asks_secondary_nation());
        // Blank is no nation: the read would not change what the filter matches.
        assert!(!filter(None, true).asks_secondary_nation());
        assert!(!filter(Some("   "), true).asks_secondary_nation());
        // A missing flag in an older message means no secondary nationalities, and the flag does not ask without one.
        let sent: PlayerListFilter = serde_json::from_str(r#"{"nation":"Poland"}"#).unwrap();
        assert!(!sent.player.nation_secondary && !sent.player.asks_secondary_nation());
        let sent: PlayerListFilter = serde_json::from_str(r#"{"nation":"Poland","nationSecondary":true}"#).unwrap();
        assert!(sent.player.nation_secondary && sent.player.asks_secondary_nation());
    }

    #[test]
    fn attribute_bounds_and_listings() {
        let mut striker = player("Arda", Some(19), 140, Some("Fenerbahçe"), 18);
        striker.attributes[PLAYER_ATTRIBUTES["finishing"]] = 17;
        striker.attributes[PLAYER_ATTRIBUTES["injury_proneness"]] = 4;
        let with = |attributes| PlayerFilter { attributes, ..PlayerFilter::default() };
        assert!(with(vec![bound("finishing", Some(15), None)]).matches(&striker));
        assert!(
            with(vec![bound("finishing", Some(15), None), bound("injury_proneness", None, Some(5))]).matches(&striker)
        );
        assert!(!with(vec![bound("finishing", Some(18), None)]).matches(&striker));
        assert!(!with(vec![bound("injury_proneness", None, Some(3))]).matches(&striker));
        // A key players do not have, or an attribute the layout does not place, matches no one.
        assert!(!with(vec![bound("tactical", None, None)]).matches(&striker));
        striker.attributes[PLAYER_ATTRIBUTES["flair"]] = 0;
        assert!(!with(vec![bound("flair", None, Some(20))]).matches(&striker));

        assert!(!PlayerFilter { transfer_listed: true, ..PlayerFilter::default() }.matches(&striker));
        striker.transfer_listed = true;
        assert!(PlayerFilter { transfer_listed: true, ..PlayerFilter::default() }.matches(&striker));
        assert!(!PlayerFilter { loan_listed: true, ..PlayerFilter::default() }.matches(&striker));
    }

    #[test]
    fn filters_combine() {
        let striker = player("Arda", Some(19), 140, Some("Fenerbahçe"), 18);
        let filter = PlayerFilter {
            position: Some("st".to_owned()),
            max_age: Some(21),
            min_current_ability: Some(120),
            nation: Some("turkiye".to_owned()),
            club: Some("fenerbahce".to_owned()),
            contract_expires_by: Some(FmDate { year: 2027, month: 12, day: 31 }),
            ..PlayerFilter::default()
        };
        assert!(filter.matches(&striker));
        assert!(!PlayerFilter { position: Some("gk".to_owned()), ..PlayerFilter::default() }.matches(&striker));
        assert!(!PlayerFilter { free_agents: true, ..PlayerFilter::default() }.matches(&striker));
        assert!(!PlayerFilter { min_age: Some(20), ..PlayerFilter::default() }.matches(&striker));
        let no_age = player("Unknown", None, 100, None, 1);
        assert!(!PlayerFilter { max_age: Some(30), ..PlayerFilter::default() }.matches(&no_age));
        assert!(PlayerFilter { free_agents: true, ..PlayerFilter::default() }.matches(&no_age));
    }

    #[test]
    fn player_filters_do_not_leave_out_clubs_unless_asked() {
        let mut striker = player("Arda", Some(19), 140, Some("Fenerbahçe"), 18);
        striker.club_uid = Some(1306);
        let mut filter = PlayerFilter { exclude_own_club: true, ..Default::default() };
        filter.prepare(&[1306, 44]);
        assert!(!filter.matches(&striker));
        filter.prepare(&[44]);
        assert!(filter.matches(&striker));
        // Without the flag the clubs are not left out, even where they were filled before.
        filter.exclude_own_club = false;
        filter.prepare(&[1306]);
        assert!(filter.matches(&striker));
        // A player without a club is never left out.
        let free = player("Free", None, 100, None, 1);
        let mut filter = PlayerFilter { exclude_own_club: true, ..Default::default() };
        filter.prepare(&[1306]);
        assert!(filter.matches(&free));
    }

    #[test]
    fn prepare_fills_own_clubs_and_reports_the_lazy_reads() {
        let mut filter = PlayerFilter {
            exclude_own_club: true,
            homegrown_club: Some("Chelsea".to_owned()),
            injured: Some(true),
            ..Default::default()
        };
        let needs = filter.prepare(&[1306]);
        assert!(needs.relations && needs.medical);
        assert_eq!(filter.exclude_clubs, [1306]);

        // A filter that asks for neither reads nothing, and one that no longer excludes the own club keeps no clubs.
        let mut filter = PlayerFilter { exclude_own_club: true, ..Default::default() };
        filter.prepare(&[1306]);
        filter.exclude_own_club = false;
        let needs = filter.prepare(&[1306]);
        assert!(!needs.relations && !needs.medical);
        assert!(filter.exclude_clubs.is_empty());
    }

    #[test]
    fn person_filters_hold_the_same_for_players_and_staff() {
        let mut player = player("Arda", Some(19), 140, Some("Fenerbahçe"), 18);
        let mut coach = staff("Ten Hag", Some(19), 140, Some("Fenerbahçe"), Some(10));
        let held = |min_age: Option<u16>,
                    max_age: Option<u16>,
                    min_ca: Option<u16>,
                    player: &PlayerSummary,
                    coach: &StaffSummary| {
            (
                PlayerFilter { min_age, max_age, min_current_ability: min_ca, ..Default::default() }.matches(player),
                StaffFilter { min_age, max_age, min_current_ability: min_ca, ..Default::default() }.matches(coach),
            )
        };
        assert_eq!(held(Some(19), Some(19), Some(140), &player, &coach), (true, true));
        assert_eq!(held(Some(20), None, None, &player, &coach), (false, false));
        // An unknown age keeps to no age bound, in either list.
        player.age = None;
        coach.age = None;
        assert_eq!(held(None, Some(30), None, &player, &coach), (false, false));
    }

    #[test]
    fn ability_height_wage_and_medical_bounds() {
        let mut player = player("Arda", Some(19), 140, Some("Fenerbahçe"), 18);
        player.height_cm = 182;
        player.wage = Some(50_000);
        let by = |filter: PlayerFilter| filter.matches(&player);
        assert!(by(PlayerFilter {
            min_current_ability: Some(140),
            max_current_ability: Some(140),
            ..Default::default()
        }));
        assert!(!by(PlayerFilter { max_current_ability: Some(139), ..Default::default() }));
        assert!(by(PlayerFilter { max_potential_ability: Some(150), ..Default::default() }));
        assert!(!by(PlayerFilter { max_potential_ability: Some(149), ..Default::default() }));
        assert!(by(PlayerFilter { min_height: Some(180), max_height: Some(185), ..Default::default() }));
        assert!(!by(PlayerFilter { min_height: Some(183), ..Default::default() }));
        assert!(by(PlayerFilter { min_wage: Some(50_000), max_wage: Some(50_000), ..Default::default() }));
        assert!(!by(PlayerFilter { min_wage: Some(50_001), ..Default::default() }));
        // A height or a wage the editor does not know matches no bound.
        player.height_cm = 0;
        player.wage = None;
        let by = |filter: PlayerFilter| filter.matches(&player);
        assert!(!by(PlayerFilter { max_height: Some(250), ..Default::default() }));
        assert!(!by(PlayerFilter { max_wage: Some(1_000_000), ..Default::default() }));
        // Injured and banned keep the ones the flags say, either way round.
        assert!(!by(PlayerFilter { injured: Some(true), ..Default::default() }));
        assert!(by(PlayerFilter { injured: Some(false), ..Default::default() }));
        assert!(!by(PlayerFilter { banned: Some(true), ..Default::default() }));
        player.injured = true;
        let by = |filter: PlayerFilter| filter.matches(&player);
        assert!(by(PlayerFilter { injured: Some(true), ..Default::default() }));
        assert!(!by(PlayerFilter { injured: Some(false), ..Default::default() }));
        assert!(!by(PlayerFilter { banned: Some(true), ..Default::default() }));
        player.banned = true;
        let by = |filter: PlayerFilter| filter.matches(&player);
        assert!(by(PlayerFilter { injured: Some(true), banned: Some(true), ..Default::default() }));
    }

    #[test]
    fn homegrown_foot_and_traits() {
        let mut player = player("Arda", Some(19), 140, Some("Fenerbahçe"), 18);
        player.trained_nations = vec!["England".to_owned()];
        player.trained_clubs = vec!["Chelsea".to_owned()];
        player.attributes[PLAYER_ATTRIBUTES["left_foot"]] = 20;
        player.attributes[PLAYER_ATTRIBUTES["right_foot"]] = 5;
        player.traits = 1 << 7 | 1 << 10;
        let by = |filter: PlayerFilter| filter.matches(&player);
        // Homegrown by part of the nation's or the club's name, accents and case ignored.
        assert!(by(PlayerFilter { homegrown_nation: Some("engl".into()), ..Default::default() }));
        assert!(!by(PlayerFilter { homegrown_nation: Some("spain".into()), ..Default::default() }));
        assert!(by(PlayerFilter { homegrown_club: Some("chelsea".into()), ..Default::default() }));
        assert!(!by(PlayerFilter { homegrown_club: Some("arsenal".into()), ..Default::default() }));
        // The stronger foot; equal feet are neither, as FM shows "Either".
        let foot = |foot| PlayerFilter { strong_foot: Some(foot), ..Default::default() };
        assert!(by(foot(StrongFoot::Left)) && !by(foot(StrongFoot::Right)));
        player.attributes[PLAYER_ATTRIBUTES["right_foot"]] = 20;
        let by = |filter: PlayerFilter| filter.matches(&player);
        assert!(!by(foot(StrongFoot::Left)) && !by(foot(StrongFoot::Right)));
        // At least one of the traits asked for.
        let traits = |bits| PlayerFilter { traits: bits, ..Default::default() };
        assert!(by(traits(vec![7])) && by(traits(vec![7, 11])) && !by(traits(vec![11])));
        assert!(by(traits(Vec::new())));
        // The lazy reads are asked for only when they can change the match.
        assert!(PlayerFilter { homegrown_nation: Some("England".into()), ..Default::default() }.asks_relations());
        assert!(PlayerFilter { homegrown_club: Some("Chelsea".into()), ..Default::default() }.asks_relations());
        assert!(!PlayerFilter { homegrown_club: Some("  ".into()), ..Default::default() }.asks_relations());
        assert!(PlayerFilter { injured: Some(true), ..Default::default() }.asks_medical());
        assert!(PlayerFilter { banned: Some(false), ..Default::default() }.asks_medical());
        assert!(!PlayerFilter::default().asks_medical());
    }

    #[test]
    fn value_bounds_match_only_known_values_in_range() {
        let mut player = player("A", None, 100, None, 1);
        let filters = [
            PlayerListFilter::default(),
            PlayerListFilter { min_value: Some(1_000), ..PlayerListFilter::default() },
            PlayerListFilter { max_value: Some(2_000), ..PlayerListFilter::default() },
            PlayerListFilter { min_value: Some(1_000), max_value: Some(2_000), ..PlayerListFilter::default() },
        ];
        for (value, expected) in [
            (Some(0), [true, false, true, false]),
            (Some(1_000), [true, true, true, true]),
            (Some(2_000), [true, true, true, true]),
            (Some(2_001), [true, true, false, false]),
            (Some(crate::scouting::NOT_FOR_SALE), [true, false, false, false]),
            (Some(-1), [true, false, false, false]),
            (None, [true, false, false, false]),
        ] {
            player.transfer_value = value;
            for (filter, matches) in filters.iter().zip(expected) {
                assert_eq!(filter.matches(&player), matches, "{value:?} with {filter:?}");
            }
        }
    }

    #[test]
    fn list_filter_reads_value_bounds_alongside_existing_fields() {
        let filter: PlayerListFilter =
            serde_json::from_str(r#"{"position":"st","minValue":0,"maxValue":2000}"#).unwrap();
        let mut striker = player("A", None, 100, None, 18);
        striker.transfer_value = Some(0);
        assert_eq!((filter.min_value, filter.max_value), (Some(0), Some(2_000)));
        assert!(filter.matches(&striker));
        striker.position_ratings[POSITIONS.iter().position(|&key| key == "st").unwrap()] = 1;
        assert!(!filter.matches(&striker));
    }

    #[test]
    fn sorting_by_value_puts_not_for_sale_and_never_valued_players_last() {
        let with_value = |name, value| {
            let mut row = player(name, None, 100, None, 1);
            row.transfer_value = Some(value);
            row
        };
        let cheap = with_value("Cheap", 0);
        let expensive = with_value("Expensive", 2_000);
        let not_for_sale = with_value("Not for sale", crate::scouting::NOT_FOR_SALE);
        let never_valued = with_value("Never valued", -1);
        for (ascending, expected) in [
            (false, ["Expensive", "Cheap", "Not for sale", "Never valued"]),
            (true, ["Cheap", "Expensive", "Not for sale", "Never valued"]),
        ] {
            let mut list = [&not_for_sale, &cheap, &never_valued, &expensive];
            sort_players(&mut list, PlayerOrder { by: PlayerSort::Value, ascending });
            assert_eq!(list.map(|p| p.name.as_str()), expected);
        }
    }

    #[test]
    fn sorting_puts_unknowns_last() {
        let a = player("A", Some(30), 100, Some("X"), 1);
        let b = player("B", None, 120, Some("Y"), 1);
        let c = player("C", Some(20), 110, None, 1);
        let mut list = vec![&a, &b, &c];
        sort_players(&mut list, PlayerOrder { by: PlayerSort::Age, ascending: true });
        assert_eq!(list.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["C", "A", "B"]);
        sort_players(&mut list, PlayerOrder { by: PlayerSort::Age, ascending: false });
        assert_eq!(list.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["A", "C", "B"]);
        sort_players(&mut list, PlayerOrder { by: PlayerSort::CurrentAbility, ascending: false });
        assert_eq!(list.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["B", "C", "A"]);
    }

    #[test]
    fn staff_sorting() {
        let mut human = staff("Zeki", Some(40), 120, Some("Arsenal"), Some(16));
        human.is_human = true;
        let free = staff("Ünal", None, 160, None, None);
        let coach = staff("Ali", Some(55), 140, Some("Beşiktaş"), Some(2));
        let mut list = vec![&human, &free, &coach];
        let by = |by, ascending| StaffOrder { by, ascending };
        let names = |list: &[&StaffSummary]| list.iter().map(|s| s.name.clone()).collect::<Vec<_>>();
        sort_staff(&mut list, by(StaffSort::Name, true));
        assert_eq!(names(&list), ["Ali", "Ünal", "Zeki"]);
        sort_staff(&mut list, by(StaffSort::CurrentAbility, false));
        assert_eq!(names(&list), ["Ünal", "Ali", "Zeki"]);
        // No age and no club go last, whichever way.
        sort_staff(&mut list, by(StaffSort::Age, false));
        assert_eq!(names(&list), ["Ali", "Zeki", "Ünal"]);
        sort_staff(&mut list, by(StaffSort::Club, true));
        assert_eq!(names(&list), ["Zeki", "Ali", "Ünal"]);
        sort_staff(&mut list, by(StaffSort::Club, false));
        assert_eq!(names(&list), ["Ali", "Zeki", "Ünal"]);
    }

    #[test]
    fn sorting_by_an_added_column_takes_its_id() {
        let order = |json: &str| serde_json::from_str::<PlayerOrder>(json).unwrap();
        let with_pace = |name, pace| {
            let mut row = player(name, Some(25), 100, Some("X"), 1);
            row.attributes[player_attribute("pace").unwrap()] = pace;
            row
        };
        let (slow, fast, unplaced) = (with_pace("Slow", 8), with_pace("Fast", 19), with_pace("Unplaced", 0));
        let mut list = [&slow, &unplaced, &fast];
        // The window's first click on a number: the highest first; a rating the layout does not place goes last.
        sort_players(&mut list, order(r#"{"by":"attribute.pace","ascending":false}"#));
        assert_eq!(list.map(|p| p.name.as_str()), ["Fast", "Slow", "Unplaced"]);
        sort_players(&mut list, order(r#"{"by":"attribute.pace","ascending":true}"#));
        assert_eq!(list.map(|p| p.name.as_str()), ["Slow", "Fast", "Unplaced"]);
        // A position rating, and the full name, a text.
        let mut keeper = player("Keeper", Some(25), 100, Some("X"), 1);
        keeper.position_ratings[0] = 20;
        keeper.full_name = Some("Ángel Keeper".to_owned());
        let mut striker = player("Striker", Some(25), 100, Some("X"), 20);
        striker.full_name = Some("Bruno Striker".to_owned());
        let mut list = [&striker, &keeper];
        sort_players(&mut list, order(r#"{"by":"position.gk","ascending":false}"#));
        assert_eq!(list.map(|p| p.name.as_str()), ["Keeper", "Striker"]);
        sort_players(&mut list, order(r#"{"by":"fullName","ascending":false}"#));
        assert_eq!(list.map(|p| p.name.as_str()), ["Striker", "Keeper"]);
        // The sorts every row has keep their names; a sort no list knows is refused.
        assert_eq!(order(r#"{"by":"value"}"#).by, PlayerSort::Value);
        assert!(serde_json::from_str::<PlayerOrder>(r#"{"by":"attribute.nothing"}"#).is_err());
        let staff_order = serde_json::from_str::<StaffOrder>(r#"{"by":"attribute.tactical","ascending":false}"#);
        assert!(matches!(staff_order.unwrap().by, StaffSort::Column(StaffColumn::Attribute(_))));
        assert!(serde_json::from_str::<StaffOrder>(r#"{"by":"attribute.pace"}"#).is_err());
    }

    #[test]
    fn sorting_by_two_keys_breaks_the_first_ones_ties_with_the_second() {
        // Potential ability is current ability + 10 here.
        let a = player("A", Some(19), 120, Some("X"), 1);
        let b = player("B", Some(17), 120, Some("X"), 1);
        let c = player("C", Some(18), 150, Some("X"), 1);
        let d = player("D", None, 120, Some("X"), 1);
        let e = player("E", Some(17), 120, Some("X"), 1);
        let names = |list: &[&PlayerSummary]| list.iter().map(|p| p.name.clone()).collect::<Vec<_>>();
        let potential = PlayerOrder { by: PlayerSort::PotentialAbility, ascending: false };
        let age = |ascending| PlayerOrder { by: PlayerSort::Age, ascending };
        // Potential ability, highest first, then age, youngest first: no age goes last, equal rows keep their order.
        let mut list = vec![&a, &d, &e, &c, &b];
        sort_players_by(&mut list, &[potential, age(true)]);
        assert_eq!(names(&list), ["C", "E", "B", "A", "D"]);
        // Each key its own way.
        sort_players_by(&mut list, &[potential, age(false)]);
        assert_eq!(names(&list), ["C", "A", "E", "B", "D"]);
        // No keys leave the list as it is.
        sort_players_by(&mut list, &[]);
        assert_eq!(names(&list), ["C", "A", "E", "B", "D"]);
        // The staff list the same way.
        let x = staff("X", Some(40), 120, None, None);
        let y = staff("Y", Some(30), 120, None, None);
        let z = staff("Z", Some(50), 140, None, None);
        let mut members = vec![&x, &y, &z];
        let by = |by, ascending| StaffOrder { by, ascending };
        sort_staff_by(&mut members, &[by(StaffSort::CurrentAbility, false), by(StaffSort::Age, true)]);
        assert_eq!(members.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(), ["Z", "Y", "X"]);
    }

    #[test]
    fn text_sorts_ignore_accents_and_keep_ties_in_order() {
        let ozil = player("Özil", Some(30), 150, Some("Fenerbahçe"), 1);
        let pele = player("pelé", Some(30), 160, Some("Santos"), 1);
        let zico = player("Zico", Some(30), 140, Some("Flamengo"), 1);
        let mut list = vec![&zico, &pele, &ozil];
        sort_players(&mut list, PlayerOrder { by: PlayerSort::Name, ascending: true });
        assert_eq!(list.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["Özil", "pelé", "Zico"]);
        sort_players(&mut list, PlayerOrder { by: PlayerSort::Club, ascending: true });
        assert_eq!(list.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["Özil", "Zico", "pelé"]);
        // Same age: the incoming order (here by club) decides.
        sort_players(&mut list, PlayerOrder { by: PlayerSort::Age, ascending: true });
        assert_eq!(list.iter().map(|p| p.name.as_str()).collect::<Vec<_>>(), ["Özil", "Zico", "pelé"]);
    }
}
