//! The careers the app knows. A career is the saves of one game: the same human managers, in one save file. Before
//! the file was told (see `fmlibre_core::SaveFile`), a career was its human managers alone, and a copy kept as a test
//! save shared what was frozen, sped up and written with the career it was copied from.
//!
//! A career has a key. What is frozen in it (`frozen.json`), the history of its changes and the records of how its
//! players develop are each kept by that key. The key of a save whose file is known is its managers and its file; the
//! key of one whose file is not known is its managers alone, as every key was before, so what was kept then is still
//! found under it. `careers.json` keeps, by key, the name the user gave the career and whether it is a save to try
//! things in.

use std::collections::BTreeMap;
use std::path::Path;

use fmlibre_core::SaveFile;
use serde::{Deserialize, Serialize};

/// The file in the app's data folder that keeps the names of the careers (see `Careers`).
pub const CAREERS_FILE: &str = "careers.json";

/// What comes between the managers and the file in a key: no storefront's name or number holds it.
const FILE_MARK: char = '@';

/// The longest name a career is given, in characters.
pub const LONGEST_NAME: usize = 60;

/// The key of the career with the human managers `managers` (see `save_of`) whose save is in `file`.
pub fn key_of(managers: &str, file: Option<&SaveFile>) -> String {
    match file {
        Some(file) => format!("{managers}{FILE_MARK}{:016x}", stable_hash(file.key().as_bytes())),
        None => managers.to_owned(),
    }
}

/// The managers a key is of: what the keys of the copies of one career have in common.
pub fn managers_of(key: &str) -> &str {
    key.split(FILE_MARK).next().unwrap_or(key)
}

/// Whether the key is of a save whose file is known.
pub fn has_file(key: &str) -> bool {
    key.contains(FILE_MARK)
}

/// FNV-1a over `bytes`: the same on every system and in every version of the app, as a key is kept in files.
fn stable_hash(bytes: &[u8]) -> u64 {
    bytes.iter().fold(0xcbf2_9ce4_8422_2325, |hash, &byte| (hash ^ u64::from(byte)).wrapping_mul(0x0000_0100_0000_01b3))
}

/// What the app keeps about one career besides what it froze and wrote in it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Career {
    /// The name the user gave it; none while it goes by its save file's name.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub name: Option<String>,
    /// The name of its save file as the app last found it (`SaveFile::name`); none where the file is not known.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub file: Option<String>,
    /// Whether it is a save to try things in, not the career itself.
    pub test: bool,
    /// When the app last connected to it, in milliseconds since 1970.
    pub seen: u64,
    /// The players, staff and clubs the user marked as favourites, in the order they were marked.
    #[serde(skip_serializing_if = "Kept::is_empty")]
    pub favourites: Kept,
    /// Those whose profiles were opened last, newest first: at most `MOST_RECENT` of a kind.
    #[serde(skip_serializing_if = "Kept::is_empty")]
    pub recent: Kept,
}

/// The most favourites a career keeps of a kind: past it, the one marked first goes.
pub const MOST_FAVOURITES: usize = 200;

/// The most profiles of a kind a career remembers as opened.
pub const MOST_RECENT: usize = 20;

/// Which of a career's kept lists a person or a club goes in.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum KeptKind {
    Player,
    Staff,
    Club,
}

/// Players, staff and clubs by UID, each kind in a list of its own: a career's favourites, or the profiles it opened.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Kept {
    pub players: Vec<u32>,
    pub staff: Vec<u32>,
    pub clubs: Vec<u32>,
}

impl Kept {
    /// Whether it holds no one.
    pub fn is_empty(&self) -> bool {
        self.players.is_empty() && self.staff.is_empty() && self.clubs.is_empty()
    }

    fn list(&mut self, kind: KeptKind) -> &mut Vec<u32> {
        match kind {
            KeptKind::Player => &mut self.players,
            KeptKind::Staff => &mut self.staff,
            KeptKind::Club => &mut self.clubs,
        }
    }

    /// Marks `uid` as a favourite (`on`) at the end of its kind's list, or takes it out. One marked already keeps its
    /// place; past `MOST_FAVOURITES` the oldest goes.
    pub fn mark(&mut self, kind: KeptKind, uid: u32, on: bool) {
        let list = self.list(kind);
        if !on {
            list.retain(|&kept| kept != uid);
        } else if !list.contains(&uid) {
            list.push(uid);
            let over = list.len().saturating_sub(MOST_FAVOURITES);
            list.drain(..over);
        }
    }

    /// Notes `uid` as the profile of its kind opened last: first in the list, which keeps `MOST_RECENT`.
    pub fn opened(&mut self, kind: KeptKind, uid: u32) {
        let list = self.list(kind);
        list.retain(|&kept| kept != uid);
        list.insert(0, uid);
        list.truncate(MOST_RECENT);
    }
}

impl Career {
    /// What the career is called: the name the user gave it, else its save file's.
    pub fn shown_name(&self) -> Option<&str> {
        self.name.as_deref().or(self.file.as_deref())
    }
}

/// The careers by key, as `careers.json` keeps them.
#[derive(Debug, Default, Serialize, Deserialize)]
pub struct Careers {
    #[serde(default)]
    pub careers: BTreeMap<String, Career>,
}

impl Careers {
    /// What the file at `path` holds: nothing when there is none, or it cannot be read.
    pub fn read(path: &Path) -> Self {
        std::fs::read(path).ok().and_then(|bytes| serde_json::from_slice(&bytes).ok()).unwrap_or_default()
    }

    /// Writes it whole to `path`, through a file beside it, so that a write cut short never leaves half a file.
    pub fn write(&self, path: &Path) -> std::io::Result<()> {
        if let Some(folder) = path.parent() {
            std::fs::create_dir_all(folder)?;
        }
        let part = path.with_extension("json.part");
        std::fs::write(&part, serde_json::to_vec_pretty(self)?)?;
        std::fs::rename(&part, path)
    }

    /// Notes that the app connected to the career `key` at `now`, whose save file is called `file` when it is known.
    /// Returns what is kept about it now.
    pub fn seen(&mut self, key: &str, file: Option<&SaveFile>, now: u64) -> Career {
        let career = self.careers.entry(key.to_owned()).or_default();
        career.seen = now;
        if let Some(file) = file {
            career.file = Some(file.name.clone());
        }
        career.clone()
    }

    /// The other careers of the managers of `key`, last seen first: its copies, and what was kept for those managers
    /// before save files were told apart.
    pub fn others_of(&self, key: &str) -> Vec<(&String, &Career)> {
        let managers = managers_of(key);
        let mut others: Vec<_> =
            self.careers.iter().filter(|(other, _)| other.as_str() != key && managers_of(other) == managers).collect();
        others.sort_by(|a, b| b.1.seen.cmp(&a.1.seen).then_with(|| a.0.cmp(b.0)));
        others
    }
}

/// A name as it is kept: without the spaces around it and no longer than a name may be; none for an empty one.
pub fn clean_name(name: &str) -> Option<String> {
    let name: String = name.trim().chars().filter(|c| !c.is_control()).take(LONGEST_NAME).collect();
    let name = name.trim();
    (!name.is_empty()).then(|| name.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn file(path: &str) -> SaveFile {
        SaveFile::of(path).expect("a save file")
    }

    #[test]
    fn a_career_is_keyed_by_its_managers_and_its_file() {
        let main = file("C:/Users/someone/Documents/Sports Interactive/Football Manager 27/games/Lisbon.fm");
        let copy = file("C:/Users/someone/Documents/Sports Interactive/Football Manager 27/games/Lisbon test.fm");
        let rolling =
            file("C:\\Users\\someone\\Documents\\Sports Interactive\\Football Manager 27\\games\\Lisbon (v02).fm");
        let key = key_of("Steam:2000123", Some(&main));
        // As it was before the file was told: the key of a save whose file is not known.
        assert_eq!(key_of("Steam:2000123", None), "Steam:2000123");
        assert_eq!(key, "Steam:2000123@77993256cb2cf6ff");
        assert_ne!(key, key_of("Steam:2000123", Some(&copy)));
        assert_eq!(key, key_of("Steam:2000123", Some(&rolling)));
        assert_ne!(key, key_of("GamePass:2000123", Some(&main)));
        assert_eq!(managers_of(&key), "Steam:2000123");
        assert_eq!(managers_of("Steam:2000123+2000456"), "Steam:2000123+2000456");
        assert!(has_file(&key) && !has_file("Steam:2000123"));
    }

    #[test]
    fn the_other_careers_of_the_same_managers_come_last_seen_first() {
        let mut careers = Careers::default();
        let main = file("C:/games/Lisbon.fm");
        let test = file("C:/games/Lisbon test.fm");
        let (main_key, test_key) = (key_of("Steam:1", Some(&main)), key_of("Steam:1", Some(&test)));
        careers.seen("Steam:1", None, 10);
        careers.seen(&main_key, Some(&main), 30);
        careers.seen("Steam:2", None, 40);
        let now = careers.seen(&test_key, Some(&test), 50);
        assert_eq!(now.shown_name(), Some("Lisbon test"));
        let others: Vec<&str> = careers.others_of(&test_key).into_iter().map(|(key, _)| key.as_str()).collect();
        assert_eq!(others, [main_key.as_str(), "Steam:1"]);
        // A name of the user's goes before the file's, and the file's follows the file.
        careers.careers.get_mut(&main_key).expect("the career").name = clean_name("  My Lisbon  ");
        let renamed = file("C:/games/Lisbon.fm");
        assert_eq!(careers.seen(&main_key, Some(&renamed), 60).shown_name(), Some("My Lisbon"));
    }

    #[test]
    fn a_name_is_kept_trimmed_and_no_longer_than_it_may_be() {
        assert_eq!(clean_name("  Test save \n"), Some("Test save".to_owned()));
        assert_eq!(clean_name(" \t "), None);
        assert_eq!(clean_name(&"x".repeat(200)).map(|name| name.len()), Some(LONGEST_NAME));
    }

    #[test]
    fn favourites_keep_the_order_they_were_marked_in_without_doubles() {
        let mut kept = Kept::default();
        kept.mark(KeptKind::Player, 7, true);
        kept.mark(KeptKind::Player, 3, true);
        kept.mark(KeptKind::Player, 7, true);
        kept.mark(KeptKind::Club, 7, true);
        assert_eq!((kept.players.as_slice(), kept.clubs.as_slice()), (&[7, 3][..], &[7][..]));
        kept.mark(KeptKind::Player, 7, false);
        kept.mark(KeptKind::Staff, 5, false);
        assert_eq!(kept.players, [3]);
        assert!(kept.staff.is_empty());
        // Past the most a kind keeps, the one marked first goes.
        for uid in 100..100 + MOST_FAVOURITES as u32 {
            kept.mark(KeptKind::Player, uid, true);
        }
        assert_eq!(kept.players.len(), MOST_FAVOURITES);
        assert_eq!(kept.players.first(), Some(&100));
        assert!(!kept.players.contains(&3));
    }

    #[test]
    fn the_profile_opened_last_comes_first() {
        let mut kept = Kept::default();
        kept.opened(KeptKind::Staff, 1);
        kept.opened(KeptKind::Staff, 2);
        kept.opened(KeptKind::Staff, 1);
        kept.opened(KeptKind::Club, 2);
        assert_eq!((kept.staff.as_slice(), kept.clubs.as_slice()), (&[1, 2][..], &[2][..]));
        for uid in 10..10 + MOST_RECENT as u32 {
            kept.opened(KeptKind::Staff, uid);
        }
        assert_eq!(kept.staff.len(), MOST_RECENT);
        assert_eq!(kept.staff.first(), Some(&(9 + MOST_RECENT as u32)));
        assert!(!kept.staff.contains(&1));
    }

    #[test]
    fn empty_lists_are_left_out_of_the_file_and_missing_ones_are_empty() {
        let career = Career { seen: 1, ..Career::default() };
        let written = serde_json::to_string(&career).expect("written");
        assert!(!written.contains("favourites") && !written.contains("recent"), "{written}");
        let read: Career = serde_json::from_str(r#"{"test":true,"favourites":{"players":[4]}}"#).expect("read");
        assert_eq!(read.favourites.players, [4]);
        assert!(read.favourites.clubs.is_empty() && read.recent.is_empty());
    }

    #[test]
    fn a_file_of_careers_is_read_back_as_written() {
        let folder = std::env::temp_dir().join(format!("fmlibre-careers-{}", std::process::id()));
        let path = folder.join(CAREERS_FILE);
        let mut careers = Careers::default();
        careers.seen("Steam:1", None, 5);
        careers.careers.get_mut("Steam:1").expect("the career").test = true;
        careers.write(&path).expect("written");
        let read = Careers::read(&path);
        assert_eq!(read.careers, careers.careers);
        assert!(Careers::read(&folder.join("none.json")).careers.is_empty());
        let _ = std::fs::remove_dir_all(folder);
    }
}
