//! C++ classes by name. The compiler keeps the name of every class with virtual functions, and the game's objects of
//! such a class start with a pointer to its vtable: so the vtables of a class can be found from its name, and its
//! objects from the vtables. Some of the game's data, such as the season's statistics, hangs off nothing the editor
//! reads otherwise.
//!
//! The macOS build follows the Itanium C++ ABI: a vtable is preceded by the offset to the top of the object and a
//! pointer to the class's type info, whose second word points at the mangled name ("15GAME_COMP_STATS",
//! "N2db4TEAME"). On Apple silicon the compiler may set the top bit of that pointer, for a name that is not unique.
//!
//! Windows builds keep MSVC's descriptors instead: a vtable is preceded by a pointer to its complete object locator,
//! which names the class's type descriptor by its offset in the module, and the descriptor holds the mangled name
//! (".?AVGAME_COMP_STATS@@", ".?AVTEAM@db@@") after a vtable pointer and a spare word.

use std::collections::HashMap;
#[cfg(windows)]
use std::ops::Range;
use std::sync::atomic::{AtomicUsize, Ordering};

use fmlibre_mem::{Module, Process, Region, regions};

/// Bytes read at a time.
const CHUNK: u64 = 16 << 20;

/// The top bit an Apple silicon build may set in a type info's name pointer.
#[cfg(target_os = "macos")]
const NON_UNIQUE: u64 = 1 << 63;

/// The bytes of a complete object locator (MSVC, x64): signature 1, the offset of the vtable in the object, a
/// constructor displacement, then the offsets in the module of the type descriptor (at +12), of the class hierarchy
/// and of the locator itself (at +20).
#[cfg(windows)]
const LOCATOR: usize = 24;

/// Where a type descriptor (MSVC) holds the class's name: after the pointer to `type_info`'s vtable and a spare word.
#[cfg(windows)]
const DESCRIPTOR_NAME: u64 = 0x10;

/// The name the compiler keeps for `class` (as written in C++, e.g. `db::TEAM`) in this build: [`itanium_name`] on
/// macOS, [`msvc_name`] on Windows.
pub fn mangled(class: &str) -> String {
    if cfg!(target_os = "macos") { itanium_name(class) } else { msvc_name(class) }
}

/// The Itanium mangled name of a class: `GAME_COMP_STATS` is `15GAME_COMP_STATS`, `db::TEAM` is `N2db4TEAME`.
pub fn itanium_name(class: &str) -> String {
    let parts: Vec<String> = class.split("::").map(|part| format!("{}{part}", part.len())).collect();
    match parts.as_slice() {
        [single] => single.clone(),
        _ => format!("N{}E", parts.concat()),
    }
}

/// MSVC's name of a class: `GAME_COMP_STATS` is `.?AVGAME_COMP_STATS@@`, `db::TEAM` is `.?AVTEAM@db@@`. A template's
/// name (`?$…`, as the probe's `types` lists it) is kept as it is.
pub fn msvc_name(class: &str) -> String {
    if class.starts_with("?$") {
        return format!(".?AV{class}@@");
    }
    let mut parts: Vec<&str> = class.split("::").collect();
    parts.reverse();
    format!(".?AV{}@@", parts.join("@"))
}

/// The address points of the vtables the compiler made for `class` (as written in C++, e.g. `db::TEAM`): what the
/// first word of its objects holds. Only the vtables of whole objects, not those of a base inside another class.
#[cfg(target_os = "macos")]
pub fn vtables(process: &Process, plugin: &Module, class: &str) -> Vec<u64> {
    let name = itanium_name(class);
    let needle: Vec<u8> = name.bytes().chain([0]).collect();
    // Every place the name ends with its NUL. What comes before it does not tell whether it starts there: the linker
    // puts some names right after other bytes, with no NUL between (`game_plugin::GAME_UI` follows random-looking
    // text on Steam build 26385295), and a name can end a longer one ("P15X" is a pointer's). The type info that
    // points at it tells: a longer name's points at where that one starts.
    let mut names = Vec::new();
    each_chunk(process, plugin.base, plugin.end(), needle.len(), |base, bytes, limit| {
        let finder = memchr::memmem::Finder::new(&needle);
        names.extend(finder.find_iter(bytes).filter(|&at| at < limit).map(|at| base + at as u64));
    });
    if names.is_empty() {
        return Vec::new();
    }
    let named: Vec<u64> = names.iter().flat_map(|&name| [name, name | NON_UNIQUE]).collect();
    // A type info's second word is the name pointer.
    let infos: Vec<u64> =
        words_equal_to(process, plugin.base, plugin.end(), &named).into_iter().map(|at| at - 8).collect();
    // A vtable's type info slot follows the offset to the top of the object, 0 for a whole object.
    words_equal_to(process, plugin.base, plugin.end(), &infos)
        .into_iter()
        .filter(|&at| process.read_u64(at - 8).is_ok_and(|top| top == 0))
        .map(|at| at + 8)
        .collect()
}

/// The address points of the vtables the compiler made for `class` (as written in C++, e.g. `db::TEAM`, a class or a
/// struct): what the first word of its objects holds. Only the vtables of whole objects, not those of a base inside
/// another class.
#[cfg(windows)]
pub fn vtables(process: &Process, plugin: &Module, class: &str) -> Vec<u64> {
    let name = msvc_name(class);
    // A struct's name starts ".?AU" where a class's starts ".?AV".
    let needles: Vec<Vec<u8>> =
        [name.clone(), name.replacen(".?AV", ".?AU", 1)].iter().map(|name| name.bytes().chain([0]).collect()).collect();
    let mut descriptors = Vec::new();
    each_chunk(process, plugin.base, plugin.end(), needles[0].len(), |base, bytes, limit| {
        for needle in &needles {
            for at in memchr::memmem::find_iter(bytes, needle).filter(|&at| at < limit) {
                // Descriptors are 8-byte aligned.
                let descriptor = (base + at as u64).wrapping_sub(DESCRIPTOR_NAME);
                if descriptor.is_multiple_of(8) && plugin.contains(descriptor) {
                    descriptors.push(descriptor - plugin.base);
                }
            }
        }
    });
    if descriptors.is_empty() {
        return Vec::new();
    }
    // The locators of the class's whole objects: the vtable at offset 0 in the object.
    let mut locators = Vec::new();
    each_chunk(process, plugin.base, plugin.end(), LOCATOR, |base, bytes, limit| {
        let words: Vec<u32> = bytes.as_chunks::<4>().0.iter().map(|word| u32::from_le_bytes(*word)).collect();
        for start in 0..words.len().saturating_sub(LOCATOR / 4 - 1) {
            let locator = base + 4 * start as u64;
            if 4 * start < limit
                && descriptors.contains(&u64::from(words[start + 3]))
                && words[start] == 1
                && words[start + 1] == 0
                && u64::from(words[start + 5]) == locator - plugin.base
            {
                locators.push(locator);
            }
        }
    });
    // A vtable is preceded by a pointer to its locator.
    words_equal_to(process, plugin.base, plugin.end(), &locators).into_iter().map(|at| at + 8).collect()
}

/// The mangled name of the class of the object at `object` (see [`mangled`]); `None` when its first word is not a
/// vtable of `plugin`.
#[cfg(target_os = "macos")]
pub fn class_of(process: &Process, plugin: &Module, object: u64) -> Option<String> {
    let vtable = process.read_u64(object).ok()?;
    if !plugin.contains(vtable) {
        return None;
    }
    let info = process.read_u64(vtable - 8).ok()?;
    let name = process.read_u64(info + 8).ok()? & !NON_UNIQUE;
    if !plugin.contains(name) {
        return None;
    }
    let bytes = process.read_bytes(name, 128).ok()?;
    let end = bytes.iter().position(|&b| b == 0)?;
    String::from_utf8(bytes[..end].to_vec()).ok()
}

/// The mangled name of the class of the object at `object` (see [`mangled`]); `None` when its first word is not a
/// vtable of `plugin`.
#[cfg(windows)]
pub fn class_of(process: &Process, plugin: &Module, object: u64) -> Option<String> {
    let vtable = process.read_u64(object).ok()?;
    if !plugin.contains(vtable) {
        return None;
    }
    let locator = process.read_u64(vtable - 8).ok().filter(|&at| plugin.contains(at))?;
    let bytes = process.read_bytes(locator, LOCATOR).ok()?;
    let word = |at: usize| u32::from_le_bytes(bytes[at..at + 4].try_into().expect("4 bytes"));
    if word(0) != 1 || u64::from(word(20)) != locator - plugin.base {
        return None;
    }
    let name = process.read_bytes(plugin.base + u64::from(word(12)) + DESCRIPTOR_NAME, 128).ok()?;
    let end = name.iter().position(|&b| b == 0)?;
    String::from_utf8(name[..end].to_vec()).ok()
}

/// How many threads read the game's memory at once in [`scan_heap`]: reading is what takes the time, and the system
/// reads for several threads at once. More than this gained nothing where it was measured.
const SCANNERS: usize = 6;

/// The pieces a stretch of memory is read in when it cannot be read whole.
const PIECE: usize = 64 << 10;

/// The objects on the game's heap whose first word is one of `vtables`, by vtable, each list in the order of the
/// addresses. One pass over the game's memory (see [`scan_heap`]): about a second for a large save.
pub fn objects(process: &Process, plugin: &Module, vtables: &[u64]) -> fmlibre_mem::Result<HashMap<u64, Vec<u64>>> {
    let mut found: HashMap<u64, Vec<u64>> = vtables.iter().map(|&vtable| (vtable, Vec::new())).collect();
    let (Some(&low), Some(&high)) = (vtables.iter().min(), vtables.iter().max()) else {
        return Ok(found);
    };
    // Nearly every word of the heap is no vtable at all: one comparison with the span of the vtables asked for tells
    // that, before the word is looked up among them.
    let span = high - low;
    let hits = scan_heap(process, plugin, 0, |base, bytes, _| {
        let mut hits = Vec::new();
        for (i, word) in bytes.as_chunks::<8>().0.iter().enumerate() {
            let word = u64::from_le_bytes(*word);
            if word.wrapping_sub(low) <= span && found.contains_key(&word) {
                hits.push((word, base + (i * 8) as u64));
            }
        }
        hits
    })?;
    for (vtable, object) in hits {
        found.entry(vtable).or_default().push(object);
    }
    for objects in found.values_mut() {
        objects.sort_unstable();
    }
    Ok(found)
}

/// One pass over every page of data the game has allocated, read by a few threads at once in stretches of up to
/// [`CHUNK`] bytes. The threads' stacks are left out: they hold only copies a function made for a while. So is the
/// plugin's own data. `visit` is given where the bytes it gets begin, the bytes, and how many of them are the `lead`:
/// the bytes before the stretch (fewer at the start of a region), for what is looked for backwards from a place in
/// the stretch. What it returns for each stretch comes back as one list, in no order. A stretch with a page that
/// cannot be read is read piece by piece, the pieces that cannot as zeros. Fails when the stacks cannot be told apart.
pub(crate) fn scan_heap<T: Send>(
    process: &Process,
    plugin: &Module,
    lead: usize,
    visit: impl Fn(u64, &[u8], usize) -> Vec<T> + Sync,
) -> fmlibre_mem::Result<Vec<T>> {
    let stacks = Stacks::of(process)?;
    let mut stretches = Vec::new();
    for region in regions(process, 0x1_0000, 0x7FFF_FFFF_0000).into_iter().filter(|r| r.holds_data() && !stacks.hold(r))
    {
        if plugin.contains(region.base) {
            continue;
        }
        let mut offset = 0;
        while offset < region.size {
            let before = (lead as u64).min(offset);
            let len = (region.size - offset).min(CHUNK) + before;
            stretches.push((region.base + offset - before, len as usize, before as usize));
            offset += CHUNK;
        }
    }
    let next = AtomicUsize::new(0);
    let scan = || {
        let mut found = Vec::new();
        let mut bytes = Vec::new();
        while let Some(&(base, len, before)) = stretches.get(next.fetch_add(1, Ordering::Relaxed)) {
            bytes.resize(len, 0);
            if process.read_into(base, &mut bytes).is_err() {
                for (piece, part) in bytes.chunks_mut(PIECE).enumerate() {
                    if process.read_into(base + (piece * PIECE) as u64, part).is_err() {
                        part.fill(0);
                    }
                }
            }
            found.extend(visit(base, &bytes, before));
        }
        found
    };
    let scanners =
        std::thread::available_parallelism().map_or(1, usize::from).min(SCANNERS).min(stretches.len()).max(1);
    Ok(std::thread::scope(|scope| {
        let threads: Vec<_> = (0..scanners).map(|_| scope.spawn(scan)).collect();
        threads.into_iter().flat_map(|thread| thread.join().expect("a scanner does not panic")).collect()
    }))
}

/// The threads' stacks, which macOS tags as such.
#[cfg(target_os = "macos")]
struct Stacks;

#[cfg(target_os = "macos")]
impl Stacks {
    fn of(_process: &Process) -> fmlibre_mem::Result<Self> {
        Ok(Self)
    }

    fn hold(&self, region: &Region) -> bool {
        const VM_MEMORY_STACK: u32 = 30;
        region.user_tag == VM_MEMORY_STACK
    }
}

/// The threads' stacks, which Windows does not tag: each thread's environment block says where its stack is (see
/// [`fmlibre_mem::thread_stacks`]).
#[cfg(windows)]
struct Stacks(Vec<Range<u64>>);

#[cfg(windows)]
impl Stacks {
    fn of(process: &Process) -> fmlibre_mem::Result<Self> {
        fmlibre_mem::thread_stacks(process).map(Self)
    }

    fn hold(&self, region: &Region) -> bool {
        self.0.iter().any(|stack| stack.contains(&region.base))
    }
}

/// Calls `visit` with each readable stretch of `[start, end)`, `overlap` bytes longer than the part it should look at
/// (`limit`), so that a pattern across two stretches is seen once.
pub(crate) fn each_chunk(
    process: &Process,
    start: u64,
    end: u64,
    overlap: usize,
    mut visit: impl FnMut(u64, &[u8], usize),
) {
    for region in regions(process, start, end).into_iter().filter(|r| r.is_readable()) {
        let mut offset = 0;
        while offset < region.size {
            let base = region.base + offset;
            let limit = (region.size - offset).min(CHUNK);
            let len = (region.size - offset).min(CHUNK + overlap as u64);
            if let Ok(bytes) = process.read_bytes(base, len as usize) {
                visit(base, &bytes, limit as usize);
            }
            offset += CHUNK;
        }
    }
}

/// The addresses of the 8-byte aligned words in `[start, end)` that hold one of `values`.
pub(crate) fn words_equal_to(process: &Process, start: u64, end: u64, values: &[u64]) -> Vec<u64> {
    let mut found = Vec::new();
    each_chunk(process, start, end, 0, |base, bytes, _| {
        for (i, word) in bytes.as_chunks::<8>().0.iter().enumerate() {
            if values.contains(&u64::from_le_bytes(*word)) {
                found.push(base + (i * 8) as u64);
            }
        }
    });
    found
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn names_are_mangled_as_the_compiler_keeps_them() {
        assert_eq!(itanium_name("GAME_COMP_STATS"), "15GAME_COMP_STATS");
        assert_eq!(itanium_name("db::TEAM"), "N2db4TEAME");
        assert_eq!(itanium_name("sicomps::FRIENDLY_ACTUAL_COMP"), "N7sicomps20FRIENDLY_ACTUAL_COMPE");
        assert_eq!(msvc_name("RETIREMENT_MANAGER"), ".?AVRETIREMENT_MANAGER@@");
        assert_eq!(msvc_name("db::TEAM"), ".?AVTEAM@db@@");
        assert_eq!(
            msvc_name("simatch::PREPARED_TACTICS_CREATOR_ARRAY"),
            ".?AVPREPARED_TACTICS_CREATOR_ARRAY@simatch@@"
        );
    }

    /// Words on the heap are found as the objects of the vtables they hold, each list in the order of the addresses,
    /// across more than one stretch of memory; a word that only lies between the vtables asked for is not.
    #[test]
    fn objects_are_found_by_their_first_word() {
        let process = Process::open_read(std::process::id()).expect("open this process");
        // Nothing of the test's is at these addresses: the plugin they stand for holds none of its memory.
        let base = 0x7E00_0000_1000_u64;
        let plugin = Module { name: "test".to_owned(), base, size: 0x1000, path: std::path::PathBuf::new() };
        let (first, second, between) = (base + 0x10, base + 0x40, base + 0x20);
        let mut heap = vec![0u64; 3 << 20];
        let planted = [(5, first), (70_000, second), (2_100_000, first), (2_999_999, between)];
        for (at, word) in planted {
            heap[at] = word;
        }
        let found = objects(&process, &plugin, &[first, second]).expect("the heap is read");
        let address = |at: usize| heap.as_ptr() as u64 + 8 * at as u64;
        assert_eq!(found.len(), 2);
        for objects in found.values() {
            assert!(objects.windows(2).all(|pair| pair[0] < pair[1]));
        }
        for (at, word) in planted {
            let listed = found.get(&word).is_some_and(|objects| objects.contains(&address(at)));
            assert_eq!(listed, word != between, "the word at {at}");
        }
    }

    /// A class's name right after other bytes, as game_plugin keeps `game_plugin::GAME_UI`'s, is found by the type
    /// info that points at it; the same name ending a pointer's name, whose type info points at its start, is not.
    #[cfg(target_os = "macos")]
    #[test]
    fn a_name_right_after_other_bytes_is_found_by_its_type_info() {
        // A page of the test's own memory stands in for the plugin: a region of its own, so that what is searched is
        // only what is laid out below, as a plugin's regions hold only the plugin.
        let process = Process::open_read_write(std::process::id()).expect("open this process");
        let base = process.allocate(4096).expect("a page of its own");
        let mut bytes = vec![0u8; 24 * 8];
        let mut put = |at: usize, data: &[u8]| bytes[at..at + data.len()].copy_from_slice(data);
        put(0, b"lzm9LpyN4test7GAME_UIE\0"); // the class's name at 7
        put(32, b"PN4test7GAME_UIE\0"); // a pointer's name at 32, ending with the same bytes
        // The class's type info at 64 and the pointer's at 80: a pointer out of the plugin, then the name. A vtable of
        // each, at 96 and 128: the offset to the top of the object, the type info, then a function.
        let runtime = 0x1_0000_0000_u64;
        for (at, word) in [(64, runtime), (72, base + 7), (80, runtime), (88, base + 32)] {
            put(at, &word.to_le_bytes());
        }
        for (at, word) in [(96, 0), (104, base + 64), (112, runtime), (128, 0), (136, base + 80), (144, runtime)] {
            put(at, &word.to_le_bytes());
        }
        process.write_bytes(base, &bytes).expect("lay the bytes out");
        let plugin = Module { name: "test".to_owned(), base, size: 4096, path: std::path::PathBuf::new() };
        // The vtable's address point, after its type info.
        assert_eq!(vtables(&process, &plugin, "test::GAME_UI"), vec![base + 112]);
    }
}
