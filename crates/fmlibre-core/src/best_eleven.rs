//! The best eleven for the tactic a human manager plays with a team, and what a signing would add to it.
//!
//! The places are read straight from the game's tactics manager ([`Session::tactic_in_use`]): a handful of small
//! reads, no pass over memory. A player's fit for a place is his fit for its two roles, as the Role fit section of his
//! profile weighs them (see [`crate::role_fit`]), at the place's positions; the best eleven is the assignment of the
//! squad to the places with the highest total fit, found exactly (the Hungarian method), and the second choices are
//! the best assignment again among those it left out.
//!
//! Everything here only reads memory.

use std::collections::{HashMap, HashSet};

use serde::Serialize;

use crate::clubs::ClubSummary;
use crate::details::ATTRIBUTE_GROUPS;
use crate::filter::attribute_keys;
use crate::players::{PlayerIndex, PlayerSummary};
use crate::scouting::{Phase, TacticSlot, one_decimal, position_factor, role, role_rating, weights};
use crate::session::Session;
use crate::transfer::MoveError;

/// How well a player fits one place of a tactic, 1–20 to one decimal.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct PlaceFit {
    /// The mean of the two below, or of the one known; for a place whose roles the editor knows neither of, how well
    /// he plays its position times his current ability on the 1–20 scale. 0 where he cannot play there.
    pub fit: f32,
    /// His fit for the place's role with the ball at its position, and for its role without the ball at its position
    /// then; none for a role the editor does not know.
    pub fit_in: Option<f32>,
    pub fit_out: Option<f32>,
}

/// One place prepared for weighing players: its roles' attribute weights and its positions.
struct Place {
    with: Option<Vec<(usize, f32)>>,
    without: Option<Vec<(usize, f32)>>,
    /// Its positions with and without the ball, as indexes into the ratings; without the ball the one with it where
    /// the place has none.
    at: Option<usize>,
    at_without: Option<usize>,
    /// The positions of its line, on its side where known: what a position not known is rated from (his best of them).
    line: &'static [usize],
}

/// Where the position `key` is in the ratings.
fn position_index(key: Option<&str>) -> Option<usize> {
    key.and_then(|key| crate::POSITIONS.iter().position(|&position| position == key))
}

impl Place {
    fn new(slot: &TacticSlot, places: &HashMap<&str, usize>) -> Self {
        let weighted =
            |phase: Phase, key: Option<&str>| key.and_then(|key| role(phase, key)).map(|role| weights(role, places));
        let at = position_index(slot.position);
        Place {
            with: weighted(Phase::InPossession, slot.in_possession),
            without: weighted(Phase::OutOfPossession, slot.out_of_possession),
            at,
            at_without: position_index(slot.position_without).or(at),
            line: slot.line.map_or(&[], |line| line.positions(slot.side)),
        }
    }

    /// The player's rating at the position `at`, or his best at the place's line where it is not known.
    fn rating(&self, at: Option<usize>, ratings: &[u8; 15]) -> u8 {
        match at {
            Some(i) => ratings[i],
            None => self.line.iter().map(|&i| ratings[i]).max().unwrap_or(0),
        }
    }

    fn fit(&self, player: &PlayerSummary) -> PlaceFit {
        let ratings = &player.position_ratings;
        let phase = |weights: &Option<Vec<(usize, f32)>>, at: Option<usize>| {
            let rating = role_rating(&player.attributes, weights.as_deref()?)?;
            Some(rating * position_factor(self.rating(at, ratings)))
        };
        let fit_in = phase(&self.with, self.at);
        let fit_out = phase(&self.without, self.at_without);
        let fit = match (fit_in, fit_out) {
            (Some(with), Some(without)) => (with + without) / 2.0,
            (Some(one), None) | (None, Some(one)) => one,
            (None, None) => position_factor(self.rating(self.at, ratings)) * f32::from(player.current_ability) / 10.0,
        };
        PlaceFit { fit: one_decimal(fit), fit_in: fit_in.map(one_decimal), fit_out: fit_out.map(one_decimal) }
    }
}

/// The places of `slots`, prepared.
fn prepare(slots: &[TacticSlot]) -> Vec<Place> {
    let places: HashMap<&str, usize> = attribute_keys(ATTRIBUTE_GROUPS).enumerate().map(|(i, key)| (key, i)).collect();
    slots.iter().map(|slot| Place::new(slot, &places)).collect()
}

/// A player's fit for the place `slot` (see [`PlaceFit`]).
pub fn place_fit(slot: &TacticSlot, player: &PlayerSummary) -> PlaceFit {
    prepare(std::slice::from_ref(slot))[0].fit(player)
}

/// A fit in tenths, which the assignment adds up exactly.
fn tenths(fit: f32) -> i64 {
    (fit * 10.0).round() as i64
}

/// The column each row takes in the assignment of rows to columns, one column a row and one row a column, whose total
/// of `gains` (by row, then by column, `columns` of them) is highest: the Hungarian method, on costs that are the gains
/// turned round. A row whose column would gain nothing takes none.
fn assign(gains: &[Vec<i64>], columns: usize) -> Vec<Option<usize>> {
    let n = gains.len();
    if n == 0 || columns == 0 {
        return vec![None; n];
    }
    // Columns that gain nothing make up for fewer columns than rows.
    let m = columns.max(n);
    let cost = |row: usize, column: usize| if column < columns { -gains[row][column] } else { 0 };
    const INFINITE: i64 = i64::MAX / 4;
    // The potentials of the rows and the columns, the row each column is given (1-based, 0 for none) and the way back.
    let mut u = vec![0i64; n + 1];
    let mut v = vec![0i64; m + 1];
    let mut given = vec![0usize; m + 1];
    let mut way = vec![0usize; m + 1];
    for row in 1..=n {
        given[0] = row;
        let mut j0 = 0;
        let mut least = vec![INFINITE; m + 1];
        let mut used = vec![false; m + 1];
        loop {
            used[j0] = true;
            let i0 = given[j0];
            let (mut delta, mut j1) = (INFINITE, 0);
            for j in 1..=m {
                if !used[j] {
                    let reduced = cost(i0 - 1, j - 1) - u[i0] - v[j];
                    if reduced < least[j] {
                        least[j] = reduced;
                        way[j] = j0;
                    }
                    if least[j] < delta {
                        delta = least[j];
                        j1 = j;
                    }
                }
            }
            for j in 0..=m {
                if used[j] {
                    u[given[j]] += delta;
                    v[j] -= delta;
                } else {
                    least[j] -= delta;
                }
            }
            j0 = j1;
            if given[j0] == 0 {
                break;
            }
        }
        loop {
            let j1 = way[j0];
            given[j0] = given[j1];
            j0 = j1;
            if j0 == 0 {
                break;
            }
        }
    }
    let mut out = vec![None; n];
    for (j, &row) in given.iter().enumerate().skip(1) {
        if row != 0 && j <= columns && gains[row - 1][j - 1] > 0 {
            out[row - 1] = Some(j - 1);
        }
    }
    out
}

/// The total of an assignment's gains.
fn total_of(gains: &[Vec<i64>], assigned: &[Option<usize>]) -> i64 {
    assigned.iter().enumerate().filter_map(|(row, column)| column.map(|column| gains[row][column])).sum()
}

/// One player picked for a place, with his fit there (see [`PlaceFit`]).
#[derive(Debug, Clone, PartialEq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ElevenPick {
    pub uid: u32,
    pub name: String,
    pub fit: f32,
    pub fit_in: Option<f32>,
    pub fit_out: Option<f32>,
}

/// A place of the tactic with its first and its second choice; none where nobody can play it.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ElevenPlace {
    pub place: TacticSlot,
    pub first: Option<ElevenPick>,
    pub second: Option<ElevenPick>,
}

/// The best eleven for a tactic's places.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BestEleven {
    pub places: Vec<ElevenPlace>,
    /// The total fit of the first choices, the sum of their fits (each to one decimal).
    pub total: f32,
}

/// The assignment of `players` to the places of `slots` with the highest total fit, one player a place and one place
/// a player, a place left empty where nobody can play it; then the second choices, the best assignment again among the
/// players the first left out.
pub fn best_eleven(slots: &[TacticSlot], players: &[&PlayerSummary]) -> BestEleven {
    let places = prepare(slots);
    let fits: Vec<Vec<PlaceFit>> =
        places.iter().map(|place| players.iter().map(|player| place.fit(player)).collect()).collect();
    let gains: Vec<Vec<i64>> = fits.iter().map(|row| row.iter().map(|fit| tenths(fit.fit)).collect()).collect();
    let first = assign(&gains, players.len());
    let picked: HashSet<usize> = first.iter().flatten().copied().collect();
    let rest: Vec<usize> = (0..players.len()).filter(|i| !picked.contains(i)).collect();
    let rest_gains: Vec<Vec<i64>> = gains.iter().map(|row| rest.iter().map(|&i| row[i]).collect()).collect();
    let second: Vec<Option<usize>> =
        assign(&rest_gains, rest.len()).into_iter().map(|column| column.map(|column| rest[column])).collect();
    let pick = |place: usize, player: Option<usize>| {
        player.map(|i| {
            let fit = fits[place][i];
            ElevenPick {
                uid: players[i].uid,
                name: players[i].name.clone(),
                fit: fit.fit,
                fit_in: fit.fit_in,
                fit_out: fit.fit_out,
            }
        })
    };
    let total = total_of(&gains, &first);
    BestEleven {
        places: slots
            .iter()
            .enumerate()
            .map(|(k, slot)| ElevenPlace { place: slot.clone(), first: pick(k, first[k]), second: pick(k, second[k]) })
            .collect(),
        total: total as f32 / 10.0,
    }
}

/// The places of a tactic and the fits of a squad there, against which what a signing adds is weighed.
pub(crate) struct Board {
    places: Vec<Place>,
    /// By place, then by player of the squad, in tenths.
    gains: Vec<Vec<i64>>,
    /// The best eleven's total, in tenths.
    total: i64,
}

impl Board {
    pub(crate) fn new(slots: &[TacticSlot], squad: &[&PlayerSummary]) -> Self {
        let places = prepare(slots);
        let gains: Vec<Vec<i64>> =
            places.iter().map(|place| squad.iter().map(|player| tenths(place.fit(player).fit)).collect()).collect();
        let total = total_of(&gains, &assign(&gains, squad.len()));
        Board { places, gains, total }
    }

    /// How much the best eleven's total rises with `candidate` in the squad, to one decimal, and the index of the place
    /// he takes; 0 and none when he would not make it.
    pub(crate) fn gain(&self, candidate: &PlayerSummary) -> (f32, Option<usize>) {
        let squad = self.gains.first().map_or(0, Vec::len);
        let gains: Vec<Vec<i64>> = self
            .gains
            .iter()
            .zip(&self.places)
            .map(|(row, place)| row.iter().copied().chain([tenths(place.fit(candidate).fit)]).collect())
            .collect();
        let assigned = assign(&gains, squad + 1);
        let rise = total_of(&gains, &assigned) - self.total;
        let slot = assigned.iter().position(|&column| column == Some(squad));
        match slot {
            Some(slot) if rise > 0 => (rise as f32 / 10.0, Some(slot)),
            _ => (0.0, None),
        }
    }
}

/// How much the total fit of the best eleven of `squad` for the places of `slots` rises with `candidate` added to the
/// squad, to one decimal, and the index of the place he would take; 0 and none when he would not make it.
pub fn eleven_gain(slots: &[TacticSlot], squad: &[&PlayerSummary], candidate: &PlayerSummary) -> (f32, Option<usize>) {
    Board::new(slots, squad).gain(candidate)
}

/// A player of the team left out of its squad for the best eleven, as he cannot play now.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Unavailable {
    pub uid: u32,
    pub name: String,
    pub injured: bool,
    pub banned: bool,
}

/// A team's squad for the best eleven, and who was left out of it.
#[derive(Debug, Clone)]
pub struct ElevenSquad<'a> {
    pub squad: Vec<&'a PlayerSummary>,
    pub left_out: Vec<Unavailable>,
}

impl Session {
    /// The eleven places of the tactic the human manager plays with the team `team` of `club` (0 is the first team),
    /// read through the game's tactics manager: no pass over memory. `None` where the build's layout places no
    /// tactics, no human manager picks the team's tactics, or the block does not read as a tactic.
    pub fn team_slots(&self, club: &ClubSummary, team: usize) -> Result<Option<Vec<TacticSlot>>, MoveError> {
        if self.layout.tactic.is_none() {
            return Ok(None);
        }
        let Some(&object) = self.team_objects(club)?.get(team) else {
            return Ok(None);
        };
        let Some(block) = self.tactic_in_use(object)? else {
            return Ok(None);
        };
        Ok(self.read_tactic(block, &[], &HashMap::new()).map(|(_, tactic)| tactic.slots))
    }

    /// The squad of the team `team` of `club` for its best eleven: its players who play for it (not those away on
    /// loan or in another of the club's teams). The injured and the banned are left out unless `with_unavailable`, and
    /// listed apart.
    pub fn eleven_squad<'a>(
        &self,
        club: &ClubSummary,
        team: usize,
        players: &'a PlayerIndex,
        with_unavailable: bool,
    ) -> Result<ElevenSquad<'a>, MoveError> {
        let teams = self.club_teams(club, players)?;
        let members = teams.iter().find(|found| found.index == team).map_or(&[][..], |found| &found.players[..]);
        let mut squad = Vec::new();
        let mut left_out = Vec::new();
        for player in members.iter().filter(|member| member.plays_here).filter_map(|member| players.get(member.uid)) {
            let (injured, banned) = self.medical_flags(player);
            if (injured || banned) && !with_unavailable {
                left_out.push(Unavailable { uid: player.uid, name: player.name.clone(), injured, banned });
            } else {
                squad.push(player);
            }
        }
        Ok(ElevenSquad { squad, left_out })
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::scouting::Line;

    /// Numbers that look random and come out the same every run.
    struct Steady(u64);

    impl Steady {
        fn next(&mut self, below: u64) -> u64 {
            self.0 = self.0.wrapping_mul(6_364_136_223_846_793_005).wrapping_add(1_442_695_040_888_963_407);
            (self.0 >> 33) % below
        }
    }

    /// The highest total of any assignment, by trying every one: each row takes a column not taken, or none.
    fn best_by_trying(gains: &[Vec<i64>], columns: usize) -> i64 {
        fn go(gains: &[Vec<i64>], row: usize, taken: &mut Vec<bool>) -> i64 {
            if row == gains.len() {
                return 0;
            }
            let mut best = go(gains, row + 1, taken);
            for column in 0..taken.len() {
                if !taken[column] {
                    taken[column] = true;
                    best = best.max(gains[row][column] + go(gains, row + 1, taken));
                    taken[column] = false;
                }
            }
            best
        }
        go(gains, 0, &mut vec![false; columns])
    }

    #[test]
    fn the_assignment_is_the_best_of_all() {
        let mut steady = Steady(265);
        for round in 0..300 {
            let rows = 1 + steady.next(5) as usize;
            let columns = steady.next(7) as usize;
            // Some fits of 0: a player who cannot play a place.
            let gains: Vec<Vec<i64>> = (0..rows)
                .map(|_| (0..columns).map(|_| if steady.next(4) == 0 { 0 } else { steady.next(200) as i64 }).collect())
                .collect();
            let assigned = assign(&gains, columns);
            let used: Vec<usize> = assigned.iter().flatten().copied().collect();
            let unique: HashSet<usize> = used.iter().copied().collect();
            assert_eq!(used.len(), unique.len(), "round {round}: a column taken twice");
            assert!(assigned.iter().enumerate().all(|(row, c)| c.is_none_or(|c| gains[row][c] > 0)), "round {round}");
            assert_eq!(total_of(&gains, &assigned), best_by_trying(&gains, columns), "round {round}: {gains:?}");
        }
    }

    #[test]
    fn nobody_and_no_places() {
        assert_eq!(assign(&[vec![], vec![]], 0), vec![None, None]);
        assert!(assign(&[], 3).is_empty());
        // A place nobody can play is left empty, though a player is free.
        assert_eq!(assign(&[vec![0, 0], vec![5, 0]], 2), vec![None, Some(0)]);
    }

    fn keys() -> Vec<&'static str> {
        attribute_keys(ATTRIBUTE_GROUPS).collect()
    }

    /// A made-up player rated `rating` at the positions `at` and 1 elsewhere, with every attribute at `level`.
    fn player(uid: u32, at: &[&str], rating: u8, level: u8) -> PlayerSummary {
        let mut ratings = [1u8; 15];
        for &key in at {
            ratings[position_index(Some(key)).expect(key)] = rating;
        }
        PlayerSummary {
            position_ratings: ratings,
            attributes: vec![level; keys().len()],
            current_ability: u16::from(level) * 10,
            ..PlayerSummary::test(uid, &format!("Player {uid}"))
        }
    }

    fn slot(index: usize, ip: Option<&'static str>, oop: Option<&'static str>, position: &'static str) -> TacticSlot {
        let line = ip.and_then(|key| role(Phase::InPossession, key)).map(|role| role.line);
        TacticSlot {
            index,
            in_possession: ip,
            out_of_possession: oop,
            in_possession_mask: String::new(),
            out_of_possession_mask: String::new(),
            line,
            side: None,
            position: Some(position),
            position_without: None,
            player: None,
        }
    }

    #[test]
    fn a_places_fit_is_the_mean_of_its_two_phases() {
        // Every attribute 15: any role rates 15. Rated 14 at dl (0.88): 13.2 in both phases.
        let left_back = player(1, &["dl"], 14, 15);
        let fb = slot(0, Some("fb"), Some("fb"), "dl");
        assert_eq!(place_fit(&fb, &left_back), PlaceFit { fit: 13.2, fit_in: Some(13.2), fit_out: Some(13.2) });
        // Without the ball at a position he plays better: dl 14 with it, wbl 18 (1.0) without: (13.2 + 15) / 2.
        let mut wing_back = player(2, &["dl"], 14, 15);
        wing_back.position_ratings[position_index(Some("wbl")).unwrap()] = 18;
        let moving = TacticSlot { position_without: Some("wbl"), ..fb.clone() };
        assert_eq!(place_fit(&moving, &wing_back), PlaceFit { fit: 14.1, fit_in: Some(13.2), fit_out: Some(15.0) });
        // A role the editor does not know is left out of the mean.
        let half = slot(0, Some("fb"), None, "dl");
        assert_eq!(place_fit(&half, &left_back), PlaceFit { fit: 13.2, fit_in: Some(13.2), fit_out: None });
        // Neither known: how well he plays the position times his ability on the 1–20 scale (150 → 15 × 0.88).
        let bare = slot(0, None, None, "dl");
        assert_eq!(place_fit(&bare, &left_back), PlaceFit { fit: 13.2, fit_in: None, fit_out: None });
        // He cannot play a position he is rated 9 at.
        assert_eq!(place_fit(&slot(0, Some("cb"), Some("cb"), "dc"), &left_back).fit, 0.0);
    }

    #[test]
    fn a_position_not_known_is_read_from_the_line() {
        let striker = player(1, &["st"], 20, 12);
        let place = TacticSlot { position: None, line: Some(Line::Striker), ..slot(0, Some("p"), Some("cfd"), "st") };
        assert_eq!(place_fit(&place, &striker).fit, 12.0);
    }

    #[test]
    fn the_best_eleven_and_the_second_choices() {
        let slots = [slot(0, Some("gk"), Some("gk"), "gk"), slot(1, Some("cb"), Some("cb"), "dc")];
        let keeper = player(1, &["gk"], 20, 14);
        let reserve = player(2, &["gk"], 20, 10);
        let defender = player(3, &["dc"], 20, 16);
        // He plays both, but the defender is better in the centre and the keeper in goal.
        let both = player(4, &["gk", "dc"], 20, 15);
        let squad = [&keeper, &reserve, &defender, &both];
        let eleven = best_eleven(&slots, &squad);
        let first: Vec<Option<u32>> = eleven.places.iter().map(|p| p.first.as_ref().map(|pick| pick.uid)).collect();
        let second: Vec<Option<u32>> = eleven.places.iter().map(|p| p.second.as_ref().map(|pick| pick.uid)).collect();
        // 15 + 16 beats 14 + 15: the one who plays both goes in goal.
        assert_eq!(first, vec![Some(4), Some(3)]);
        assert_eq!(second, vec![Some(1), None]);
        assert_eq!(eleven.total, 31.0);
        let sum: f32 = eleven.places.iter().filter_map(|p| p.first.as_ref()).map(|pick| pick.fit).sum();
        assert_eq!(sum, eleven.total);
    }

    #[test]
    fn what_a_signing_adds() {
        let slots = [slot(0, Some("gk"), Some("gk"), "gk"), slot(1, Some("cb"), Some("cb"), "dc")];
        let keeper = player(1, &["gk"], 20, 14);
        let defender = player(2, &["dc"], 20, 12);
        let squad = [&keeper, &defender];
        // A better centre-back takes the second place: 16 instead of 12.
        assert_eq!(eleven_gain(&slots, &squad, &player(3, &["dc"], 20, 16)), (4.0, Some(1)));
        // A worse one would not make it.
        assert_eq!(eleven_gain(&slots, &squad, &player(4, &["dc"], 20, 10)), (0.0, None));
        // Into an empty place: all of his fit.
        assert_eq!(eleven_gain(&slots, &[&keeper], &player(5, &["dc"], 20, 11)), (11.0, Some(1)));
        // A striker fits no place of these.
        assert_eq!(eleven_gain(&slots, &squad, &player(6, &["st"], 20, 20)), (0.0, None));
    }
}
