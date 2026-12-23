//! Whose profile is open in the game.
//!
//! The game keeps a history of the pages it opens and closes, for its crash reports: a file among the user's own, a
//! JSON array it adds a line to each time. The line of a page that opens says what the page is about, and a player's
//! or a member of staff's profile names him by the id the game gives people (player `player_person`), as its planned
//! retirements do. So nothing is searched for in the game's memory, and nothing here depends on the game's build but
//! the place of that id, which the layout gives.

use std::path::{Path, PathBuf};

use serde::Deserialize;
use serde_json::{Map, Value};

use crate::players::{PlayerIndex, PlayerSummary};
use crate::session::Session;
use crate::staff::{StaffIndex, StaffSummary};

/// The part of the game's window its profiles open in, one page at a time.
const PROFILE_LAYER: &str = "ReportBody";

/// Whose profile is open, by the id the game gives the person.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum OpenProfile {
    Player(u32),
    Staff(u32),
}

/// The history of the pages of Football Manager `edition`, under the folder the game keeps the user's files in:
/// `~/Library/Application Support` on macOS, `AppData\LocalLow` in the user's folder on Windows.
pub fn page_history(user_data: &Path, edition: u32) -> PathBuf {
    let game = user_data.join("Sports Interactive").join(format!("Football Manager {edition}"));
    game.join("backtrace").join("bt-breadcrumbs-0")
}

#[derive(Deserialize)]
struct Event {
    message: String,
    #[serde(default)]
    attributes: Map<String, Value>,
}

impl Event {
    fn text(&self, key: &str) -> Option<&str> {
        self.attributes.get(key)?.as_str()
    }

    /// Whose profile the page that opens is, when it is one: `"panel.arg.Player": "Person:24689"`.
    fn profile(&self) -> Option<OpenProfile> {
        let whose = match self.text("panel.name")? {
            "PlayerReport" => OpenProfile::Player,
            "NonPlayerReport" => OpenProfile::Staff,
            _ => return None,
        };
        let mut about = self.attributes.iter().filter(|(key, _)| key.starts_with("panel.arg."));
        about.find_map(|(_, what)| what.as_str()?.strip_prefix("Person:")?.parse().ok()).map(whose)
    }
}

/// The profile open at the end of `history`, the text of the game's history of its pages.
pub fn open_profile(history: &str) -> Option<OpenProfile> {
    // The pages open in the profiles' part of the window, by name, the one opened last at the end: a page may finish
    // closing after the next one has opened, which may be another of its kind.
    let mut open: Vec<(String, Option<OpenProfile>)> = Vec::new();
    for line in history.lines() {
        // The array's brackets are lines of their own, and the last line may be one the game is still writing.
        let Ok(event) = serde_json::from_str::<Event>(line.trim_end_matches(',')) else {
            continue;
        };
        let (Some(PROFILE_LAYER), Some(name)) = (event.text("panel.layer"), event.text("panel.name")) else {
            continue;
        };
        match event.message.as_str() {
            "Panel Opening" => open.push((name.to_owned(), event.profile())),
            "Panel Closed" => {
                if let Some(at) = open.iter().position(|(page, _)| page == name) {
                    open.remove(at);
                }
            }
            _ => {}
        }
    }
    open.pop()?.1
}

impl Session {
    /// The one of `players` to whom the game gives the id `person`.
    pub fn player_of_person<'a>(&self, players: &'a PlayerIndex, person: u32) -> Option<&'a PlayerSummary> {
        players.iter().find(|player| self.person_id(player).is_ok_and(|id| id == person))
    }

    /// The one of `staff` to whom the game gives the id `person`.
    pub fn staff_of_person<'a>(&self, staff: &'a StaffIndex, person: u32) -> Option<&'a StaffSummary> {
        staff.iter().find(|member| self.staff_person_id(member).is_ok_and(|id| id == person))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Lines as FM 27.2.1 writes them.
    fn page(message: &str, name: &str, layer: &str, about: &str) -> String {
        format!(
            r#"{{"timestamp":1797954522101,"id":1797926466205,"type":"manual","level":"info","message":"{message}","attributes":{{"panel.name":"{name}","panel.layer":"{layer}"{about}}}}},"#
        )
    }

    fn opening(name: &str, about: &str) -> String {
        page("Panel Opening", name, PROFILE_LAYER, about)
    }

    fn event(message: &str, name: &str) -> String {
        page(message, name, PROFILE_LAYER, "")
    }

    const SAKA: &str = r#","panel.arg.Team":"Team:461","panel.arg.Player":"Person:24689""#;
    const RICE: &str = r#","panel.arg.Team":"Team:461","panel.arg.Player":"Person:24690""#;

    fn open_after(lines: &[String]) -> Option<OpenProfile> {
        open_profile(&format!("[\n{}\n]\n", lines.join("\n").trim_end_matches(',')))
    }

    #[test]
    fn names_the_profile_that_is_open_until_it_closes() {
        let mut lines = vec![
            page("Panel Opening", "SquadScreen", "MenuBody", ""),
            opening("PlayerReport", SAKA),
            event("Panel Opened", "PlayerReport"),
            r#"{"timestamp":1,"id":2,"type":"manual","level":"info","message":"Element clicked","attributes":{"name":"BackButton"}},"#.to_owned(),
        ];
        assert_eq!(open_after(&lines), Some(OpenProfile::Player(24689)));
        lines.push(event("Panel Closing", "PlayerReport"));
        lines.push(event("Panel Closed", "PlayerReport"));
        assert_eq!(open_after(&lines), None);
        lines.push(opening("NonPlayerReport", r#","panel.arg.Person":"Person:89001""#));
        assert_eq!(open_after(&lines), Some(OpenProfile::Staff(89001)));
        // Another page in its place, whatever it is about.
        lines.push(opening("ClubSite", r#","panel.arg.Club":"Club:330""#));
        lines.push(event("Panel Closed", "NonPlayerReport"));
        assert_eq!(open_after(&lines), None);
    }

    #[test]
    fn a_profile_that_closes_late_does_not_close_the_next() {
        let lines = [
            opening("PlayerReport", SAKA),
            event("Panel Opened", "PlayerReport"),
            event("Panel Closing", "PlayerReport"),
            opening("PlayerReport", RICE),
            event("Panel Opened", "PlayerReport"),
            event("Panel Closed", "PlayerReport"),
        ];
        assert_eq!(open_after(&lines), Some(OpenProfile::Player(24690)));
    }

    #[test]
    fn a_line_cut_short_or_a_page_of_no_one_is_no_profile() {
        assert_eq!(open_profile(""), None);
        assert_eq!(open_after(&[opening("PlayerReport", "")]), None);
        assert_eq!(open_after(&[page("Panel Opening", "PlayerReport", "CardBody", SAKA)]), None);
        let cut = format!("[\n{}\n{}", opening("PlayerReport", SAKA), r#"{"timestamp":1,"mess"#);
        assert_eq!(open_profile(&cut), Some(OpenProfile::Player(24689)));
    }
}
