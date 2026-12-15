//! A player's current injuries and bans, and healing and lifting them.
//!
//! A player who was ever injured points at an injury record whose first field is the list
//! `(begin, end, capacity)` of his current injuries (see [`InjuryLayout`]). When he gets over
//! them the game empties that list and keeps the record: on the test save 5,354 players had an
//! empty list and 2,563 one injury. Healing does what the game does, and empties the list; the
//! injuries themselves are left where they are, unlisted, and come back with an undo.
//!
//! The same record lists his other absences: his bans, and others such as a call-up (see
//! [`BanLayout`]). A ban the game is done with leaves that list. Lifting his bans takes them out
//! of it the same way, and keeps the other absences.
//!
//! Giving him an injury does what the game does when he gets one: a new injury, a plain record with no vtable, goes in
//! a slot of the game's pool of injuries (or in a block of its heap when the pool has none free), and its address at
//! the end of his list. It is laid out as most of the game's own are (docs/recon/fm27-injuries.md): the kind, his team,
//! the game's day with the flags most of them carry, how long he is out, and the details of the game's injuries of
//! that kind in use, which are not understood but copied. An undo takes it out of his list and gives the slot back.

use std::collections::HashMap;

use fmlibre_mem::is_user_pointer;
use serde::Serialize;

use crate::arranged::Placement;
use crate::date::FmDate;
use crate::players::PlayerSummary;
use crate::profile::{BanLayout, InjuryGiving, InjuryLayout};
use crate::session::Session;
use crate::text::read_fm_string;
use crate::transfer::{MoveError, Patch, Patches};

/// The longest list of current injuries, or of absences, the editor reads.
const MOST_INJURIES: u64 = 16;

/// The longest an injury the editor gives keeps a player out, in days, and the longest of the game's own injuries it
/// models one on.
pub const MOST_INJURY_DAYS: u16 = 365;

/// The flags above the day of the year of the date an injury began, as most of the game's injuries carry them.
const STARTED_FLAGS: u16 = 0x4200;

/// What `ended` holds in every injury in use.
const NOT_ENDED: u32 = 0xFFFF_FFFF;

/// A kind of injury the editor can give, modelled on the game's own injuries of that kind in use.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InjuryModel {
    /// The kind, one of the game's `db::INJURY` objects.
    #[serde(skip)]
    pub kind: u64,
    /// Its place in the game's array of kinds, which names it to the editor.
    pub index: u32,
    /// The game's name for it, in the game's language.
    pub name: Option<String>,
    /// The days until he is back at the latest that its injuries in use have, at the median.
    pub days: u16,
    /// The two bytes of the details (at `details + 3` and `+ 4`) most common among them: they go with the kind.
    #[serde(skip)]
    pub details: [u8; 2],
    /// An injury in the game's pool of injuries, by which that pool is found again.
    #[serde(skip)]
    pub(crate) sample: u64,
}

/// An injury worked out: its bytes and where they go. Nothing is written.
#[derive(Debug, Clone)]
pub struct InjuryPlan {
    pub player: u32,
    /// The kind, by its place in the game's array, and its name.
    pub kind: u32,
    pub name: Option<String>,
    pub days: u16,
    record: Vec<u8>,
    /// The header of his list of current injuries.
    header: u64,
    placement: Placement,
}

/// An injury that was given: where it went, and what undoing it takes.
#[derive(Debug, Clone)]
pub struct InjuryGiven {
    pub player: u32,
    pub kind: u32,
    pub name: Option<String>,
    pub days: u16,
    /// Where the injury is, and whether that is a block of the game's heap rather than a slot of its pool.
    pub at: u64,
    pub in_heap: bool,
    patches: Vec<Patch>,
    /// The blocks of the game's heap the editor took, given back by an undo.
    blocks: Vec<u64>,
}

/// What the game's injuries in use of one kind hold: the days until he is back at the latest of each, and how many
/// carry each two bytes of the details that go with the kind.
type KindSeen = (Vec<u16>, HashMap<[u8; 2], usize>);

/// The days until he is back at the soonest of an injury the editor gives for `days` at the latest.
fn soonest_days(days: u16) -> u16 {
    (days.saturating_mul(3) / 4).max(1)
}

/// Writes `value` into `bytes` at `offset`.
fn put(bytes: &mut [u8], offset: u64, value: &[u8]) {
    bytes[offset as usize..offset as usize + value.len()].copy_from_slice(value);
}

/// The bytes of an injury of `model`'s kind that began `today` and keeps him out `days` at the latest, with the team
/// he is with: zeros but for those, `ended` and the details.
fn injury_bytes(
    i: &InjuryLayout,
    g: InjuryGiving,
    model: &InjuryModel,
    team: u64,
    today: FmDate,
    days: u16,
) -> Vec<u8> {
    let mut bytes = vec![0; g.size as usize];
    put(&mut bytes, i.kind, &model.kind.to_le_bytes());
    put(&mut bytes, i.team, &team.to_le_bytes());
    put(&mut bytes, i.started, &(today.day_of_year() | STARTED_FLAGS).to_le_bytes());
    put(&mut bytes, i.started + 2, &today.year.to_le_bytes());
    put(&mut bytes, g.ended, &NOT_ENDED.to_le_bytes());
    put(&mut bytes, i.longest, &days.to_le_bytes());
    put(&mut bytes, i.shortest, &soonest_days(days).to_le_bytes());
    put(&mut bytes, g.details, &[0, 0, 3, model.details[0], model.details[1], 0, 0, 0xFF]);
    bytes
}

/// The kind and the days until he is back at the latest of the injury in `slot`, a slot of the game's pool of
/// injuries, when it holds one in use: its first word 0 (a free slot's points at the next free one, but for the last),
/// `ended` set, a kind that is a pointer, and 1 to [`MOST_INJURY_DAYS`] days at the latest, no fewer than at the
/// soonest. Whether the kind is one of the game's kinds is looked at apart.
fn in_use(i: &InjuryLayout, g: InjuryGiving, slot: &[u8]) -> Option<(u64, u16)> {
    if (slot.len() as u64) < g.size {
        return None;
    }
    let u16_at = |offset: u64| u16::from_le_bytes([slot[offset as usize], slot[offset as usize + 1]]);
    let u32_at = |offset: u64| u32::from_le_bytes(slot[offset as usize..offset as usize + 4].try_into().expect("4"));
    let u64_at = |offset: u64| u64::from_le_bytes(slot[offset as usize..offset as usize + 8].try_into().expect("8"));
    let (kind, latest, soonest) = (u64_at(i.kind), u16_at(i.longest), u16_at(i.shortest));
    let used = u64_at(0) == 0
        && u32_at(g.ended) == NOT_ENDED
        && is_user_pointer(kind)
        && (1..=MOST_INJURY_DAYS).contains(&latest)
        && soonest <= latest;
    used.then_some((kind, latest))
}

/// The median of `days`, the lower of the two middle ones for an even count; 0 for none.
fn median(days: &mut [u16]) -> u16 {
    days.sort_unstable();
    days.get(days.len().saturating_sub(1) / 2).copied().unwrap_or(0)
}

/// The details seen most often; of those seen as often, the smallest.
fn most_common(details: &HashMap<[u8; 2], usize>) -> [u8; 2] {
    details.iter().max_by(|a, b| a.1.cmp(b.1).then(b.0.cmp(a.0))).map_or([0, 0], |(details, _)| *details)
}

/// What marks an entry of the list of absences as a ban.
const BAN: u16 = 0xFFFF;

/// One current injury, as the profile shows it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Injury {
    /// The game's name for it, in the game's language, e.g. "omurgada zedelenme".
    pub name: Option<String>,
    pub started: Option<FmDate>,
    /// When he is expected back, at the soonest and at the latest.
    pub back_soonest: Option<FmDate>,
    pub back_latest: Option<FmDate>,
}

/// Healing worked out: the writes that empty the player's list of current injuries.
#[derive(Debug, Clone)]
pub struct HealPlan {
    pub player: u32,
    /// How many injuries he gets over.
    pub injuries: usize,
    patches: Vec<Patch>,
}

/// Healing that was written: what undoing it takes.
#[derive(Debug, Clone)]
pub struct Healed {
    pub player: u32,
    pub injuries: usize,
    patches: Vec<Patch>,
}

/// One current ban, as the profile shows it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Ban {
    pub started: Option<FmDate>,
    /// How many matches he still has to miss.
    pub matches: u8,
}

/// Lifting worked out: the writes that take the player's bans out of his list of absences.
#[derive(Debug, Clone)]
pub struct LiftPlan {
    pub player: u32,
    /// How many bans are lifted.
    pub bans: usize,
    patches: Vec<Patch>,
}

/// Lifting that was written: what undoing it takes.
#[derive(Debug, Clone)]
pub struct Lifted {
    pub player: u32,
    pub bans: usize,
    patches: Vec<Patch>,
}

/// A list of a player's injury record: where its header is, and its records.
struct InjuryList {
    header: u64,
    begin: u64,
    end: u64,
    records: Vec<u64>,
}

impl Session {
    /// The current injuries of `player`, read now.
    pub fn injuries(&self, player: &PlayerSummary) -> Result<Vec<Injury>, MoveError> {
        let Some(list) = self.injury_list(player)? else {
            return Ok(Vec::new());
        };
        list.records.iter().map(|&record| self.read_injury(record, &self.layout.injury)).collect()
    }

    /// How many current injuries `player` has; none when his list does not check out.
    pub(crate) fn injury_count(&self, player: &PlayerSummary) -> usize {
        self.injury_list(player).ok().flatten().map_or(0, |list| list.records.len())
    }

    /// Whether `player` is injured now and banned now, as the list's filters ask; a list that does not check out counts
    /// as neither, so a filter over it never widens to everyone.
    pub fn medical_flags(&self, player: &PlayerSummary) -> (bool, bool) {
        let injured = self.injury_list(player).ok().flatten().is_some_and(|list| !list.records.is_empty());
        let banned = self.absence_list(player).ok().flatten().is_some_and(|list| {
            list.records.iter().any(|&entry| matches!(self.read_ban(entry, &self.layout.ban), Ok(Some(_))))
        });
        (injured, banned)
    }

    /// Works out healing every current injury of `player`. Nothing is written.
    pub fn plan_heal(&self, player: &PlayerSummary) -> Result<HealPlan, MoveError> {
        let list = self.injury_list(player)?.filter(|list| !list.records.is_empty()).ok_or(MoveError::NotInjured)?;
        let mut patches = Patches::default();
        // The list ends where it begins; the injuries it held stay in its block, unlisted.
        patches.push(list.header + 8, list.end.to_le_bytes(), list.begin.to_le_bytes());
        Ok(HealPlan { player: player.uid, injuries: list.records.len(), patches: patches.0 })
    }

    /// Writes planned healing, each write only over what the plan found.
    pub fn apply_heal(&self, plan: &HealPlan) -> Result<Healed, MoveError> {
        self.apply_patches(&plan.patches)?;
        Ok(Healed { player: plan.player, injuries: plan.injuries, patches: plan.patches.clone() })
    }

    /// Lists the injuries again, provided the list is still as the healing left it.
    pub fn undo_heal(&self, done: &Healed) -> Result<(), MoveError> {
        self.undo_patches(&done.patches)
    }

    /// Whether the editor can give injuries on this build: its layout places what an injury holds, the game's pools,
    /// and the editor can take blocks of the game's heap.
    pub fn gives_injuries(&self) -> bool {
        self.layout.injury.giving().is_some() && self.layout.pool.is_some() && self.takes_heap_blocks()
    }

    /// The kinds of injury the editor can give, each modelled on the game's own injuries of that kind in use, sorted by
    /// name: those of the pool the injury of the first player of `players` who has one is in, read one chunk at a time.
    /// None when the build gives no injuries, nobody is injured, or the pool cannot be found.
    pub fn injury_models<'a>(&self, players: impl IntoIterator<Item = &'a PlayerSummary>) -> Option<Vec<InjuryModel>> {
        if !self.gives_injuries() {
            return None;
        }
        let i = &self.layout.injury;
        let g = i.giving()?;
        let sample =
            players.into_iter().find_map(|player| self.injury_list(player).ok().flatten()?.records.first().copied())?;
        let pool = self.pool_holding(sample, g.size).ok()?;
        let first_kind = self.process.read_u64(sample + i.kind).ok().filter(|&kind| is_user_pointer(kind))?;
        let vtable = self.process.read_u64(first_kind).ok()?;
        let mut found: HashMap<u64, KindSeen> = HashMap::new();
        let details = g.details as usize + 3;
        pool.each_slot(&self.process, |_, slot| {
            if let Some((kind, latest)) = in_use(i, g, slot) {
                let (days, seen) = found.entry(kind).or_default();
                days.push(latest);
                *seen.entry([slot[details], slot[details + 1]]).or_default() += 1;
            }
        })
        .ok()?;
        let mut models = Vec::new();
        for (kind, (mut days, seen)) in found {
            // The kind is one of the game's when it has the class of the first injury's kind.
            let Ok(bytes) = self.process.read_bytes(kind, g.kind_size as usize) else {
                continue;
            };
            let word = |at: u64| u64::from_le_bytes(bytes[at as usize..at as usize + 8].try_into().expect("8 bytes"));
            if word(0) != vtable {
                continue;
            }
            let at = g.kind_index as usize;
            let index = u32::from_le_bytes(bytes[at..at + 4].try_into().expect("4 bytes"));
            let text = word(i.kind_name);
            // The text of a name is not at a pointer's alignment, so it is only checked for being somewhere.
            let name = (text > 0x1_0000).then(|| read_fm_string(&self.process, text)).flatten();
            models.push(InjuryModel {
                kind,
                index,
                name,
                days: median(&mut days),
                details: most_common(&seen),
                sample,
            });
        }
        models.sort_by_cached_key(|model| {
            (model.name.is_none(), model.name.as_deref().map(str::to_lowercase), model.index)
        });
        Some(models)
    }

    /// Works out giving `player` an injury of `model`'s kind that keeps him out `days` (1 to [`MOST_INJURY_DAYS`]) at
    /// the latest, from the game's day. Refused when he has no injury record, no team, a list that does not check out
    /// or as many injuries as the editor reads. Nothing is written; the slot of the pool it goes in is worked out.
    pub fn plan_injury(&self, player: &PlayerSummary, model: &InjuryModel, days: u16) -> Result<InjuryPlan, MoveError> {
        let i = &self.layout.injury;
        let (Some(g), Some(pools)) = (i.giving(), self.layout.pool.as_ref()) else {
            return Err(MoveError::NoPool);
        };
        if !(1..=MOST_INJURY_DAYS).contains(&days) {
            let most = i64::from(MOST_INJURY_DAYS);
            return Err(MoveError::OutOfRange { field: "injury.days", value: i64::from(days), min: 1, max: most });
        }
        let record = self.injury_record(player)?.ok_or(MoveError::NoInjuryRecord)?;
        let list = self.record_list(record)?;
        if list.records.len() as u64 >= MOST_INJURIES {
            return Err(MoveError::InjuriesFull);
        }
        let p = &self.layout.player;
        let team = self.process.read_u64(player.address + p.at(p.team, player.shift))?;
        if !is_user_pointer(team) {
            return Err(MoveError::FreeAgent);
        }
        let today = self.game_date().ok_or(MoveError::NoDate)?;
        let pool = self.pool_holding(model.sample, g.size)?;
        let placement = match pool.take(&self.process, pools) {
            Ok(taken) => Placement::Slot { slot: taken.slot, was: taken.was, pool: taken.pool },
            Err(MoveError::PoolFull) => Placement::Heap,
            Err(err) => return Err(err),
        };
        Ok(InjuryPlan {
            player: player.uid,
            kind: model.index,
            name: model.name.clone(),
            days,
            record: injury_bytes(i, g, model, team, today, days),
            header: list.header,
            placement,
        })
    }

    /// Writes a planned injury: into its slot, or into a block of the game's heap taken now, then its address at the
    /// end of his list (in a block of the heap when the list has no room). When a write fails, the ones before it are
    /// put back and the blocks given back.
    pub fn apply_injury(&self, plan: &InjuryPlan) -> Result<InjuryGiven, MoveError> {
        // Refused before any block of the game's heap is taken, as the writes themselves would be.
        if let Some(lock) = self.structure_lock() {
            return Err(MoveError::Locked(lock));
        }
        let mut blocks = Vec::new();
        let mut patches = Patches::default();
        match self.injury_patches(plan, &mut patches, &mut blocks) {
            Ok(at) => Ok(InjuryGiven {
                player: plan.player,
                kind: plan.kind,
                name: plan.name.clone(),
                days: plan.days,
                at,
                in_heap: matches!(plan.placement, Placement::Heap),
                patches: patches.0,
                blocks,
            }),
            Err(err) => {
                self.give_back(&blocks);
                Err(err)
            }
        }
    }

    /// Takes a given injury back, provided the game still holds all that giving it wrote: out of his list, and its
    /// slot free again. The blocks of the game's heap it took are given back.
    pub fn undo_injury(&self, done: &InjuryGiven) -> Result<(), MoveError> {
        self.undo_patches(&done.patches)?;
        self.give_back(&done.blocks);
        Ok(())
    }

    /// Places a planned injury and adds it to his list, then writes it all; where it went.
    fn injury_patches(
        &self,
        plan: &InjuryPlan,
        patches: &mut Patches,
        blocks: &mut Vec<u64>,
    ) -> Result<u64, MoveError> {
        let at = self.place(&plan.placement, &plan.record, patches, blocks)?;
        self.add_to_list(plan.header, &at.to_le_bytes(), patches, blocks)?;
        self.apply_patches(&patches.0)?;
        Ok(at)
    }

    /// The current bans of `player`, read now.
    pub fn bans(&self, player: &PlayerSummary) -> Result<Vec<Ban>, MoveError> {
        let Some(list) = self.absence_list(player)? else {
            return Ok(Vec::new());
        };
        list.records.iter().filter_map(|&entry| self.read_ban(entry, &self.layout.ban).transpose()).collect()
    }

    /// How many current bans `player` has; none when his list does not check out.
    pub(crate) fn ban_count(&self, player: &PlayerSummary) -> usize {
        self.bans(player).map_or(0, |bans| bans.len())
    }

    /// Works out lifting every current ban of `player`. Nothing is written.
    pub fn plan_lift_bans(&self, player: &PlayerSummary) -> Result<LiftPlan, MoveError> {
        let list = self.absence_list(player)?.ok_or(MoveError::NotBanned)?;
        let mut kept = Vec::new();
        for &entry in &list.records {
            if self.read_ban(entry, &self.layout.ban)?.is_none() {
                kept.push(entry);
            }
        }
        let bans = list.records.len() - kept.len();
        if bans == 0 {
            return Err(MoveError::NotBanned);
        }
        let bytes = |entries: &[u64]| entries.iter().flat_map(|entry| entry.to_le_bytes()).collect::<Vec<u8>>();
        let mut patches = Patches::default();
        // The absences he keeps move to the front, and the list ends after them; the bans stay in its block, unlisted.
        patches.push(list.begin, bytes(&list.records[..kept.len()]), bytes(&kept));
        let end = list.begin + 8 * kept.len() as u64;
        patches.push(list.header + 8, list.end.to_le_bytes(), end.to_le_bytes());
        Ok(LiftPlan { player: player.uid, bans, patches: patches.0 })
    }

    /// Writes planned lifting, each write only over what the plan found.
    pub fn apply_lift_bans(&self, plan: &LiftPlan) -> Result<Lifted, MoveError> {
        self.apply_patches(&plan.patches)?;
        Ok(Lifted { player: plan.player, bans: plan.bans, patches: plan.patches.clone() })
    }

    /// Lists the bans again, provided the list is still as the lifting left it.
    pub fn undo_lift_bans(&self, done: &Lifted) -> Result<(), MoveError> {
        self.undo_patches(&done.patches)
    }

    /// The list of current injuries of `player`, or `None` for a player never injured.
    fn injury_list(&self, player: &PlayerSummary) -> Result<Option<InjuryList>, MoveError> {
        let Some(record) = self.injury_record(player)? else {
            return Ok(None);
        };
        self.record_list(record).map(Some)
    }

    /// The list of absences of `player`, or `None` for a player who has no injury record.
    fn absence_list(&self, player: &PlayerSummary) -> Result<Option<InjuryList>, MoveError> {
        let Some(record) = self.injury_record(player)? else {
            return Ok(None);
        };
        self.record_list(record + self.layout.ban.list).map(Some)
    }

    /// The injury record of `player`, or `None` for a player who has none.
    fn injury_record(&self, player: &PlayerSummary) -> Result<Option<u64>, MoveError> {
        let p = &self.layout.player;
        if self.process.read_u32(player.address + p.at(p.uid, player.shift))? != player.uid {
            return Err(MoveError::Moved { uid: player.uid });
        }
        let record = self.process.read_u64(player.address + p.injuries)?;
        Ok(is_user_pointer(record).then_some(record))
    }

    /// The list whose header is at `header` in an injury record.
    fn record_list(&self, header: u64) -> Result<InjuryList, MoveError> {
        let begin = self.process.read_u64(header)?;
        let end = self.process.read_u64(header + 8)?;
        if begin == end {
            return Ok(InjuryList { header, begin, end, records: Vec::new() });
        }
        if !is_user_pointer(begin) || end < begin || !(end - begin).is_multiple_of(8) || end - begin > 8 * MOST_INJURIES
        {
            return Err(MoveError::NotListed);
        }
        let bytes = self.process.read_bytes(begin, (end - begin) as usize)?;
        let records: Vec<u64> = bytes.as_chunks::<8>().0.iter().map(|word| u64::from_le_bytes(*word)).collect();
        if !records.iter().all(|&record| is_user_pointer(record)) {
            return Err(MoveError::NotListed);
        }
        Ok(InjuryList { header, begin, end, records })
    }

    /// The ban `entry` of a list of absences is, or `None` for another absence.
    fn read_ban(&self, entry: u64, b: &BanLayout) -> Result<Option<Ban>, MoveError> {
        let bytes = self.process.read_bytes(entry, b.end() as usize)?;
        let u16_at = |offset: u64| u16::from_le_bytes([bytes[offset as usize], bytes[offset as usize + 1]]);
        if u16_at(b.marker) != BAN {
            return Ok(None);
        }
        let started = FmDate::from_raw(u16_at(b.started), u16_at(b.started + 2));
        Ok(Some(Ban { started, matches: bytes[b.matches as usize] }))
    }

    fn read_injury(&self, record: u64, i: &InjuryLayout) -> Result<Injury, MoveError> {
        let bytes = self.process.read_bytes(record, i.end() as usize)?;
        let u16_at = |offset: u64| u16::from_le_bytes([bytes[offset as usize], bytes[offset as usize + 1]]);
        let kind = u64::from_le_bytes(bytes[i.kind as usize..i.kind as usize + 8].try_into().expect("8 bytes"));
        let name = is_user_pointer(kind)
            .then(|| self.process.read_u64(kind + i.kind_name).ok())
            .flatten()
            .and_then(|text| read_fm_string(&self.process, text));
        let started = FmDate::from_raw(u16_at(i.started), u16_at(i.started + 2));
        let after = |days: u16| started.map(|date| date.plus_days(i64::from(days)));
        Ok(Injury { name, started, back_soonest: after(u16_at(i.shortest)), back_latest: after(u16_at(i.longest)) })
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn layout() -> (InjuryLayout, InjuryGiving) {
        let i = crate::layout_for(27).expect("FM27 layout").injury;
        let g = i.giving().expect("the Windows layout gives injuries");
        (i, g)
    }

    fn model() -> InjuryModel {
        InjuryModel {
            kind: 0x1e5_6a00_1078,
            index: 41,
            name: Some("Hamstring strain".to_owned()),
            days: 21,
            details: [2, 8],
            sample: 0,
        }
    }

    #[test]
    fn an_injury_is_laid_out_as_the_games_own() {
        let (i, g) = layout();
        let today = FmDate { year: 2027, month: 2, day: 3 };
        let bytes = injury_bytes(&i, g, &model(), 0x1e5_7b00_2040, today, 21);
        assert_eq!(bytes.len(), 0x38);
        assert_eq!(bytes[..8], [0; 8]);
        assert_eq!(bytes[0x08..0x10], 0x1e5_6a00_1078_u64.to_le_bytes());
        assert_eq!(bytes[0x10..0x18], [0; 8]);
        assert_eq!(bytes[0x18..0x20], 0x1e5_7b00_2040_u64.to_le_bytes());
        // 3 February is day 34, with the flags 0x4200; then the year.
        assert_eq!(bytes[0x20..0x24], [34, 0x42, 0xEB, 0x07]);
        assert_eq!(FmDate::from_raw(u16::from_le_bytes([bytes[0x20], bytes[0x21]]), 2027), Some(today));
        assert_eq!(bytes[0x24..0x28], [0xFF; 4]);
        // 21 days at the latest, 15 at the soonest.
        assert_eq!(bytes[0x28..0x2C], [21, 0, 15, 0]);
        assert_eq!(bytes[0x2C..0x34], [0, 0, 3, 2, 8, 0, 0, 0xFF]);
        assert_eq!(bytes[0x34..], [0; 4]);
    }

    #[test]
    fn a_short_injury_keeps_him_out_a_day_at_the_soonest() {
        assert_eq!([1, 2, 4, 9, 365].map(soonest_days), [1, 1, 3, 6, 273]);
    }

    #[test]
    fn tells_an_injury_in_use_from_a_free_slot() {
        let (i, g) = layout();
        let today = FmDate { year: 2027, month: 2, day: 3 };
        let used = injury_bytes(&i, g, &model(), 0x1e5_7b00_2040, today, 21);
        assert_eq!(in_use(&i, g, &used), Some((0x1e5_6a00_1078, 21)));
        // A free slot points at the next free one.
        let mut free = used.clone();
        free[..8].copy_from_slice(&0x1e5_6b00_0038_u64.to_le_bytes());
        assert_eq!(in_use(&i, g, &free), None);
        // An injury that ended, and one without a kind.
        let mut ended = used.clone();
        ended[0x24..0x28].copy_from_slice(&[0; 4]);
        assert_eq!(in_use(&i, g, &ended), None);
        let mut no_kind = used.clone();
        no_kind[0x08..0x10].copy_from_slice(&[0; 8]);
        assert_eq!(in_use(&i, g, &no_kind), None);
        // No days, more than a year, and sooner days past the latest.
        for days in [[0, 0, 0, 0], [110, 1, 1, 0], [10, 0, 11, 0]] {
            let mut odd = used.clone();
            odd[0x28..0x2C].copy_from_slice(&days);
            assert_eq!(in_use(&i, g, &odd), None, "{days:?}");
        }
        assert_eq!(in_use(&i, g, &used[..0x30]), None);
    }

    #[test]
    fn a_kinds_model_takes_the_median_days_and_the_commonest_details() {
        assert_eq!(median(&mut [30, 7, 12]), 12);
        assert_eq!(median(&mut [30, 7, 12, 9]), 9);
        assert_eq!(median(&mut []), 0);
        let seen = HashMap::from([([1, 8], 3), ([2, 8], 5), ([3, 16], 5)]);
        assert_eq!(most_common(&seen), [2, 8]);
        assert_eq!(most_common(&HashMap::new()), [0, 0]);
    }
}
