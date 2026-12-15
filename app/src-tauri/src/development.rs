//! Development pace: a player the editor gives a pace gains at least that much current ability a month. He has a line,
//! from the ability he had on the day it started, rising by his pace; whenever he has less than the line says, up to his
//! potential, the editor gives him what he lacks. What the game gives him by itself counts towards the line, and nothing
//! is added on top of it. The game then spreads the new ability over his attributes itself, at his next step of
//! development, as it does with its own. What a pace is and how its line runs; the app's connection (`Connection` in
//! lib.rs) reads and writes the game.
//!
//! Checked in FM27 (Steam 26797085, a save of July 2032): the game raises a player's ability and his attributes at the
//! same step, which comes about once a month for each player; four 15 to 17-year-olds given 15 more ability, their
//! attributes left alone, had their attributes raised to fit it at their next step, as far as the game's own players
//! fit theirs. A season's experiment (docs/recon/fm27-development.md) showed that a multiplier of the game's own rises
//! does not give what it says: the game gives less of its own the more the editor adds, while a line gives what it says.

use fmlibre_core::FmDate;
use serde::{Deserialize, Serialize};

/// The fastest pace there is: +20 a month, which takes a player from nothing to the most in under a season.
pub const MOST_PACE: u16 = 2000;

/// The most current ability the game holds.
const MOST_ABILITY: i64 = 200;

/// Days in a hundred months: 30.44 days a month, so that a pace in hundredths a month works out in whole numbers.
const DAYS_IN_100_MONTHS: i64 = 3044;

/// A player whose development the editor paces.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Pace {
    /// Hundredths of a point of current ability a month; 1 to `MOST_PACE`.
    pub per_month: u16,
    /// The day (see `day_number`) his line starts on; none until the hold next looks at him, which starts it there.
    pub since: Option<i64>,
    /// His current ability on that day.
    pub from: i64,
    /// All the current ability the editor has given him under a pace.
    pub given: i64,
}

impl Pace {
    pub fn new(per_month: u16) -> Self {
        Self { per_month, since: None, from: 0, given: 0 }
    }

    /// The least current ability his line says he should have on the day `today`, held to his potential `potential`
    /// and to the most the game holds; none before his line has started.
    pub fn due(&self, today: i64, potential: i64) -> Option<i64> {
        let since = self.since?;
        // A day before the line started (an older save of the career, before a reload noticed) has it where it began.
        let days = (today - since).max(0);
        let line = self.from + i64::from(self.per_month) * days / DAYS_IN_100_MONTHS;
        Some(line.min(potential.min(MOST_ABILITY)))
    }

    /// The current ability to give him on the day `today`, now that the game holds `now` and his potential is
    /// `potential`; none when he has as much as his line says, or more. The first look only starts his line, from
    /// what he has. A fall is the game's: the line lifts him back, and never takes anything away.
    pub fn look(&mut self, today: i64, now: i64, potential: i64) -> Option<i64> {
        if self.since.is_none() {
            self.since = Some(today);
            self.from = now;
            return None;
        }
        self.due(today, potential).filter(|&due| due > now)
    }

    /// The editor gave him `to` where he had `now`: it counts as given. A write that failed is not counted, and the
    /// next look tries again.
    pub fn gave(&mut self, now: i64, to: i64) {
        self.given += to - now;
    }

    /// The editor wrote `ability` for him by an edit or an undo: his line starts again from it.
    pub fn written(&mut self, ability: i64) {
        self.from = ability;
        self.since = None;
    }

    /// His line starts again from what he has at the next look: his pace changed, or a save was loaded.
    pub fn restart(&mut self) {
        self.since = None;
    }
}

/// Whether `per_month` is a pace the editor gives; 0 is the game's own pace, which takes a player's away.
pub fn offered(per_month: u16) -> bool {
    (1..=MOST_PACE).contains(&per_month)
}

/// The pace an old development speed (a multiplier of the game's own rises) becomes: about what it gave in the
/// experiment, as the game gives about one point a month to the young players it was used on. None for a speed there
/// never was.
pub fn pace_of_speed(speed: u8) -> Option<u16> {
    match speed {
        2 | 3 => Some(100),
        5 => Some(150),
        10 => Some(200),
        _ => None,
    }
}

/// The pace that takes a player from `now` to `ability` in `days`: rounded up, so that he gets there, and at least 1.
/// The caller makes sure `days` is above 0 and `ability` above `now`, and refuses one above `MOST_PACE`.
pub fn pace_to(now: i64, ability: i64, days: i64) -> i64 {
    let needed = (ability - now) * DAYS_IN_100_MONTHS;
    (needed / days + i64::from(needed % days > 0)).max(1)
}

/// The days from 1 January 1970 to `date`: day numbers whose difference is the days between two dates.
pub fn day_number(date: FmDate) -> i64 {
    // Counted from 1 March, so that a leap day falls at the end of a year.
    let (month, day) = (i64::from(date.month), i64::from(date.day));
    let year = i64::from(date.year) - i64::from(month <= 2);
    let era = year.div_euclid(400);
    let year_of_era = year - era * 400;
    let day_of_year = (153 * (month + if month > 2 { -3 } else { 9 }) + 2) / 5 + day - 1;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    era * 146_097 + day_of_era - 719_468
}

#[cfg(test)]
mod tests {
    use super::*;

    fn date(year: u16, month: u8, day: u8) -> FmDate {
        FmDate { year, month, day }
    }

    #[test]
    fn day_numbers_count_days() {
        assert_eq!(day_number(date(1970, 1, 1)), 0);
        assert_eq!(day_number(date(2000, 3, 1)), 11_017);
        assert_eq!(day_number(date(2032, 7, 1)), 22_827);
        // Across a leap day, a year end, and a whole year.
        assert_eq!(day_number(date(2032, 3, 1)) - day_number(date(2032, 2, 28)), 2);
        assert_eq!(day_number(date(2033, 1, 1)) - day_number(date(2032, 12, 31)), 1);
        assert_eq!(day_number(date(2033, 6, 4)) - day_number(date(2032, 6, 4)), 365);
        for days in [1, 30, 59, 365, 1000] {
            let start = date(2031, 11, 20);
            assert_eq!(day_number(start.plus_days(days)) - day_number(start), days);
        }
    }

    #[test]
    fn the_first_look_only_starts_the_line() {
        let mut pace = Pace::new(200);
        assert_eq!(pace.look(1000, 80, 150), None);
        assert_eq!((pace.since, pace.from), (Some(1000), 80));
    }

    #[test]
    fn the_line_rises_by_the_pace_a_month() {
        let pace = Pace { per_month: 200, since: Some(1000), from: 80, given: 0 };
        assert_eq!(pace.due(1000, 150), Some(80));
        // 30.44 days a month, rounded down: 30 days on is a hair short of two points, 61 days on four.
        assert_eq!(pace.due(1030, 150), Some(81));
        assert_eq!(pace.due(1061, 150), Some(84));
        let pace = Pace { per_month: 150, since: Some(0), from: 100, given: 0 };
        assert_eq!(pace.due(61, 150), Some(103));
        assert_eq!(pace.due(365, 150), Some(117));
    }

    #[test]
    fn what_the_game_gives_counts_towards_the_line() {
        let mut pace = Pace { per_month: 300, since: Some(0), from: 100, given: 0 };
        // The game gave him 4 in a month: the line says 103, nothing to add.
        assert_eq!(pace.look(31, 104, 150), None);
        // Two months on the line is at 106: he gets 2.
        assert_eq!(pace.look(61, 104, 150), Some(106));
        pace.gave(104, 106);
        assert_eq!(pace.given, 2);
        assert_eq!(pace.look(61, 106, 150), None);
    }

    #[test]
    fn a_fall_is_lifted_back_to_the_line() {
        let mut pace = Pace { per_month: 100, since: Some(0), from: 100, given: 0 };
        assert_eq!(pace.look(10, 98, 150), Some(100));
    }

    #[test]
    fn the_line_stops_at_the_potential_and_at_200() {
        let mut pace = Pace { per_month: 2000, since: Some(0), from: 80, given: 0 };
        assert_eq!(pace.look(365, 82, 90), Some(90));
        assert_eq!(pace.look(365, 90, 90), None);
        assert_eq!(pace.look(3650, 150, 220), Some(200));
        // A potential set below his ability, or one the game has not settled (negative): nothing is taken away.
        assert_eq!(pace.look(365, 125, 110), None);
        assert_eq!(pace.look(365, 61, -150), None);
    }

    #[test]
    fn an_edit_and_a_change_of_pace_start_the_line_again() {
        let mut pace = Pace { per_month: 200, since: Some(0), from: 100, given: 7 };
        pace.written(130);
        assert_eq!((pace.since, pace.from, pace.given), (None, 130, 7));
        assert_eq!(pace.look(500, 131, 150), None);
        assert_eq!((pace.since, pace.from), (Some(500), 131));
        pace.restart();
        assert_eq!(pace.due(600, 150), None);
    }

    #[test]
    fn a_day_before_the_line_started_has_it_where_it_began() {
        let pace = Pace { per_month: 500, since: Some(100), from: 90, given: 0 };
        assert_eq!(pace.due(40, 150), Some(90));
    }

    #[test]
    fn old_speeds_become_paces() {
        assert_eq!([2, 3, 5, 10].map(pace_of_speed), [Some(100), Some(100), Some(150), Some(200)]);
        assert_eq!(pace_of_speed(4), None);
        assert_eq!(pace_of_speed(1), None);
    }

    #[test]
    fn a_target_gives_the_pace_that_reaches_it() {
        // 30 points in a year: 2.5 a month, rounded up.
        assert_eq!(pace_to(100, 130, 365), 251);
        // 5 points in 50 months: a tenth of a point a month, exactly.
        assert_eq!(pace_to(100, 105, 1522), 10);
        assert_eq!(pace_to(100, 101, 100_000), 1);
    }

    #[test]
    fn only_paces_from_1_to_the_most_are_offered() {
        assert!([100, 200, 300, 500].iter().all(|&pace| offered(pace)));
        assert!(offered(1) && offered(MOST_PACE));
        assert!(!offered(0) && !offered(MOST_PACE + 1));
    }
}
