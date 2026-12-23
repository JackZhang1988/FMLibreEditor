//! Current profile: the player or member of staff whose profile is open in FM27 (see `fmlibre_core::open_profile`).

use std::path::{Path, PathBuf};

use fmlibre_core::{OpenProfile, PlayerSummary, StaffSummary, open_profile, page_history};
use serde::Serialize;
use tauri::State;

use crate::{AppState, Failure, data_changed, not_connected};

#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub(crate) enum CurrentPerson {
    Player { row: PlayerSummary },
    Staff { row: StaffSummary },
}

/// The game's history of its pages, where it keeps one.
pub(crate) fn history() -> Option<PathBuf> {
    let user_data = if cfg!(target_os = "macos") { "Library/Application Support" } else { "AppData/LocalLow" };
    let file = page_history(&std::env::home_dir()?.join(Path::new(user_data)), 27);
    file.is_file().then_some(file)
}

/// Whose profile is open in the game, as the lists have him; none when no profile is. Someone the lists do not have,
/// as a youth player the game has made since they were read, needs them read again.
#[tauri::command(async)]
pub(crate) fn current_person(state: State<'_, AppState>) -> Result<Option<CurrentPerson>, Failure> {
    let guard = state.lock()?;
    let connection = guard.as_ref().ok_or_else(not_connected)?;
    let session = &connection.session;
    // Read as it is: the game may be in the middle of writing a line.
    let Some(profile) = history()
        .and_then(|file| std::fs::read(file).ok())
        .and_then(|pages| open_profile(&String::from_utf8_lossy(&pages)))
    else {
        return Ok(None);
    };
    if session.save_changed() {
        return Err(data_changed());
    }
    let found = match profile {
        OpenProfile::Player(person) => session
            .player_of_person(&connection.players, person)
            .map(|player| CurrentPerson::Player { row: player.clone() }),
        OpenProfile::Staff(person) => session
            .staff_of_person(&connection.staff, person)
            .map(|member| CurrentPerson::Staff { row: member.clone() }),
    };
    found.map(Some).ok_or_else(data_changed)
}
