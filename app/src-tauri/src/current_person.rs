//! FM27 on Apple silicon, build 26385295. Cache binding locations, not the person:
//! the bindings update in place but retain their UID after the report closes.

use std::path::Path;
use std::sync::Arc;

use fmlibre_core::{Entity, PlayerSummary, PluginFingerprint, StaffSummary, find_game};
use fmlibre_mem::{Process, regions};
use memchr::memmem::Finder;
use serde::{Deserialize, Serialize};
use tauri::Manager;

use crate::{AppState, Failure, data_changed, not_connected, not_found};

const HISTORY: &str = "Library/Application Support/Sports Interactive/Football Manager 27/backtrace/bt-breadcrumbs-0";

pub(super) const BUILD: PluginFingerprint = PluginFingerprint::MachO {
    uuid: [0x2a, 0x2d, 0x0e, 0xd6, 0x32, 0x4e, 0x3d, 0x0d, 0xa2, 0x7d, 0x10, 0xae, 0xdb, 0xd0, 0xe2, 0x70],
};

#[derive(Deserialize)]
struct Event {
    id: Option<u64>,
    message: Option<String>,
    attributes: Option<Panel>,
}

#[derive(Deserialize)]
struct Panel {
    #[serde(rename = "panel.name")]
    name: Option<String>,
    #[serde(rename = "panel.layer")]
    layer: Option<String>,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Kind {
    Player,
    Staff,
}

#[derive(Serialize)]
#[serde(tag = "kind", rename_all = "lowercase")]
pub(crate) enum CurrentPerson {
    Player { row: PlayerSummary, players: usize },
    Staff { row: StaffSummary },
}

fn open_report(events: &[Event]) -> Option<(u64, Kind)> {
    let mut active = None;
    for event in events {
        let Some(panel) = &event.attributes else { continue };
        if panel.layer.as_deref() != Some("ReportBody") {
            continue;
        }
        let kind = match panel.name.as_deref() {
            Some("PlayerReport") => Some(Kind::Player),
            Some("NonPlayerReport") => Some(Kind::Staff),
            _ => None,
        };
        match event.message.as_deref() {
            Some("Panel Opened") => active = event.id.zip(kind),
            Some("Panel Opening") => active = None,
            // The previous panel may finish closing after the new one has opened.
            Some("Panel Closed" | "Panel Closing") if active.map(|(_, k)| k) == kind => active = None,
            _ => {}
        }
    }
    active
}

fn report(path: &Path) -> Result<Option<(u64, Kind)>, Failure> {
    let error = |why: String| Failure::new("app.reportHistory", format!("Cannot read FM27's panel history: {why}"));
    let file = std::fs::read(path).map_err(|e| error(e.to_string()))?;
    let events: Vec<Event> = serde_json::from_slice(&file).map_err(|e| error(e.to_string()))?;
    Ok(open_report(&events))
}

// SI.Bindable.PanelSubtabInfo: the common report key at +0x88, its flags at +0xa0
// and the person UID at +0xa8. Each subtab has a different key at +0x80.
const REPORT_KEY: [u8; 8] = 0xf0ff_0a24_f5ff_3ad7u64.to_le_bytes();
const VIEWED_ID: &str = "gameworldsubtabsandbookmarks.CurrentViewedPlayer.UniqueId";

fn viewed_id_path(process: &Process, at: u64) -> bool {
    let Some(header) = at.checked_add(0x10) else { return false };
    let Ok(bytes) = process.read_bytes(header, 4 + 2 * VIEWED_ID.len()) else { return false };
    bytes[..4] == (VIEWED_ID.len() as u32).to_le_bytes()
        && bytes[4..].as_chunks::<2>().0.iter().zip(VIEWED_ID.bytes()).all(|(pair, c)| *pair == [c, 0])
}

#[derive(Clone, Default)]
pub(super) struct ReportTabs {
    locations: Vec<u64>,
    event: Option<(u64, Kind)>,
    uid: Option<u32>,
}

impl ReportTabs {
    pub(super) fn locate(process: &Process) -> Self {
        // Prewarming is optional. The command reports a history error if it persists.
        let event = std::env::home_dir().and_then(|home| report(&home.join(HISTORY)).ok().flatten());
        let Some(bindings) = scan(process) else { return Self::default() };
        Self { event, uid: bindings.confirmed(), locations: bindings.locations }
    }

    fn read(&self, process: &Process, event: (u64, Kind)) -> Option<u32> {
        let mut bindings = Bindings::default();
        for &at in &self.locations {
            bindings.read(process, at)?;
        }
        let uid = bindings.confirmed()?;
        // A newly allocated report may leave the previous objects readable.
        if bindings.locations.len() != self.locations.len() || !self.accepts(event, uid) {
            return None;
        }
        Some(uid)
    }

    fn accepts(&self, event: (u64, Kind), uid: u32) -> bool {
        self.event == Some(event) || self.uid != Some(uid)
    }
}

fn class_matches(process: &Process, class: u64) -> bool {
    let matches = |offset, expected: &[u8]| {
        class
            .checked_add(offset)
            .and_then(|at| process.read_u64(at).ok())
            .and_then(|at| process.read_bytes(at, expected.len()).ok())
            .as_deref()
            == Some(expected)
    };
    matches(0x10, b"PanelSubtabInfo\0") && matches(0x18, b"SI.Bindable\0")
}

#[derive(Default)]
struct Bindings {
    uid: Option<u32>,
    tabs: std::collections::HashSet<u64>,
    locations: Vec<u64>,
    class: Option<u64>,
    path: Option<u64>,
}

impl Bindings {
    fn add(&mut self, tab: u64, uid: u32) -> Option<()> {
        if self.uid.is_some_and(|previous| previous != uid) {
            return None;
        }
        self.uid = Some(uid);
        self.tabs.insert(tab);
        Some(())
    }

    fn confirmed(&self) -> Option<u32> {
        self.uid.filter(|_| self.tabs.len() >= 3)
    }

    fn read(&mut self, process: &Process, at: u64) -> Option<()> {
        let Ok(record) = process.read_bytes(at, 0xb0) else { return Some(()) };
        let word = |i| u64::from_le_bytes(record[i..i + 8].try_into().unwrap());
        if record[0x88..0x90] != REPORT_KEY || word(0xa0) != 0x0000_0001_0101_0101 {
            return Some(());
        }
        let class = word(0);
        if self.class != Some(class) {
            if !class_matches(process, class) {
                return Some(());
            }
            self.class = Some(class);
        }
        let Ok(uid) = u32::try_from(word(0xa8)) else { return Some(()) };
        let path = word(0x30);
        if self.path == Some(path) || viewed_id_path(process, path) {
            self.path = Some(path);
            self.locations.push(at);
        }
        self.add(word(0x80), uid)
    }
}

fn scan(process: &Process) -> Option<Bindings> {
    let mut bindings = Bindings::default();
    let finder = Finder::new(&REPORT_KEY);
    let mut buffer = vec![0; 4 << 20];
    // This build allocates its managed subtab objects in 16 MiB Unity arenas.
    for region in regions(process, 0x10000, 0x7fff_ffff_0000)
        .into_iter()
        .filter(|r| r.user_tag == 0 && r.size == 16 << 20 && r.holds_data())
    {
        for base in (region.base..region.end()).step_by(buffer.len()) {
            let len = (region.end() - base).min(buffer.len() as u64) as usize;
            let bytes = &mut buffer[..len];
            if process.read_into(base, bytes).is_err() {
                continue;
            }
            for offset in finder.find_iter(bytes) {
                if offset % 8 != 0 {
                    continue;
                }
                let Some(at) = (base + offset as u64).checked_sub(0x88) else { continue };
                if at >= region.base && at <= region.end() - 0xb0 {
                    bindings.read(process, at)?;
                }
            }
        }
    }
    Some(bindings)
}

fn viewed_uid(process: &Process, history: &Path, cached: &mut ReportTabs) -> Result<Option<(Kind, u32)>, Failure> {
    let Some(before) = report(history)? else { return Ok(None) };
    let uid = if let Some(uid) = cached.read(process, before) {
        uid
    } else {
        let Some(bindings) = scan(process) else { return Ok(None) };
        let Some(uid) = bindings.confirmed() else { return Ok(None) };
        cached.locations = bindings.locations;
        uid
    };
    if report(history)? != Some(before) {
        return Ok(None);
    }
    cached.event = Some(before);
    cached.uid = Some(uid);
    Ok(Some((before.1, uid)))
}

#[tauri::command]
pub(crate) async fn current_person(app: tauri::AppHandle) -> Result<Option<CurrentPerson>, Failure> {
    let history = app.path().home_dir()?.join(HISTORY);
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let _reading = state.reading.lock()?;
        let (session, mut tabs) = {
            let guard = state.lock()?;
            let connection = guard.as_ref().ok_or_else(not_connected)?;
            (Arc::clone(&connection.session), connection.report_tabs.clone())
        };
        if session.fingerprint != BUILD || find_game(None)? != session.process.pid() {
            return Ok(None);
        }
        let Some((kind, uid)) = viewed_uid(&session.process, &history, &mut tabs)? else { return Ok(None) };
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        if !Arc::ptr_eq(&connection.session, &session) || session.save_changed() {
            return Err(data_changed());
        }
        let event = tabs.event;
        connection.report_tabs = tabs;
        if kind == Kind::Staff {
            let row = connection.staff.get(uid).cloned().ok_or_else(|| not_found(Entity::Staff, uid))?;
            return Ok(Some(CurrentPerson::Staff { row }));
        }
        if let Some(player) = connection.players.get(uid) {
            return Ok(Some(CurrentPerson::Player { row: player.clone(), players: connection.players.len() }));
        }
        drop(guard);
        let player = session.player_by_uid(uid)?;
        if report(&history)? != event {
            return Ok(None);
        }
        let mut guard = state.lock()?;
        let connection = guard.as_mut().ok_or_else(not_connected)?;
        if !Arc::ptr_eq(&connection.session, &session) || session.save_changed() {
            return Err(data_changed());
        }
        let player = player.ok_or_else(|| not_found(Entity::Player, uid))?;
        connection.players.insert_if_absent(player.clone());
        connection.people.take();
        connection.relations_read = false;
        connection.medical_read = false;
        Ok(Some(CurrentPerson::Player { row: player, players: connection.players.len() }))
    })
    .await?
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn changing_reports_requires_a_fresh_uid_or_a_rescan() {
        let tabs = ReportTabs { event: Some((1, Kind::Player)), uid: Some(80), ..Default::default() };
        assert!(tabs.accepts((1, Kind::Player), 80));
        assert!(tabs.accepts((2, Kind::Player), 81));
        assert!(!tabs.accepts((2, Kind::Player), 80));
    }

    #[test]
    #[ignore = "requires FM27 with FM_EXPECTED_UID and FM_EXPECTED_NAME set"]
    fn live_unindexed_player() {
        let process = Process::open_read(find_game(None).unwrap()).unwrap();
        let session = fmlibre_core::Session::connect(process, fmlibre_core::ArraySource::ProfileFirst).unwrap();
        let uid = std::env::var("FM_EXPECTED_UID").unwrap().parse().unwrap();
        let start = std::time::Instant::now();
        let player = session.player_by_uid(uid).unwrap().unwrap();
        eprintln!("Unindexed player lookup: {:?}", start.elapsed());
        assert_eq!(player.uid, uid);
        assert_eq!(player.name, std::env::var("FM_EXPECTED_NAME").unwrap());
        assert!(session.player_details(&player).unwrap().is_some());
    }

    #[test]
    fn only_a_current_report_counts() {
        let panel = |id, name: &str, message: &str| Event {
            id: Some(id),
            message: Some(message.into()),
            attributes: Some(Panel { name: Some(name.into()), layer: Some("ReportBody".into()) }),
        };
        let mut events = vec![panel(1, "PlayerReport", "Panel Opened"), panel(2, "ClubSite", "Panel Closed")];
        assert_eq!(open_report(&events), Some((1, Kind::Player)));
        events.push(panel(3, "PlayerReport", "Panel Closing"));
        assert_eq!(open_report(&events), None);
        events.push(panel(4, "PlayerReport", "Panel Opened"));
        events.push(panel(5, "ClubSite", "Panel Opening"));
        assert_eq!(open_report(&events), None);
        events.push(panel(6, "NonPlayerReport", "Panel Opened"));
        events.push(panel(7, "PlayerReport", "Panel Closed"));
        assert_eq!(open_report(&events), Some((6, Kind::Staff)));
        events.push(panel(8, "NonPlayerReport", "Panel Closed"));
        assert_eq!(open_report(&events), None);
    }

    #[test]
    fn distinct_tabs_must_agree() {
        let mut bindings = Bindings::default();
        for tab in [1, 1, 2] {
            bindings.add(tab, 80).unwrap();
        }
        assert_eq!(bindings.confirmed(), None);
        bindings.add(3, 80).unwrap();
        assert_eq!(bindings.confirmed(), Some(80));
        assert_eq!(bindings.add(4, 81), None);
    }

    #[test]
    #[ignore = "requires an open FM27 profile, FM_EXPECTED_UID and optionally FM_EXPECTED_STAFF"]
    fn live_report() {
        let process = Process::open_read(find_game(None).unwrap()).unwrap();
        let history = Path::new(&std::env::var_os("HOME").unwrap()).join(HISTORY);
        let kind = if std::env::var_os("FM_EXPECTED_STAFF").is_some() { Kind::Staff } else { Kind::Player };
        let expected = (kind, std::env::var("FM_EXPECTED_UID").unwrap().parse().unwrap());
        let start = std::time::Instant::now();
        let mut cached = ReportTabs::locate(&process);
        eprintln!("Located {} bindings in {:?}", cached.locations.len(), start.elapsed());
        let start = std::time::Instant::now();
        assert_eq!(find_game(None).unwrap(), process.pid());
        assert_eq!(viewed_uid(&process, &history, &mut cached).unwrap(), Some(expected));
        eprintln!("First lookup: {:?}", start.elapsed());
        assert!(start.elapsed() < std::time::Duration::from_millis(100));
        assert_eq!(viewed_uid(&process, &history, &mut cached).unwrap(), Some(expected));
    }
}
