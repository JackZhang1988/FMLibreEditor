# FM27: where the game keeps injuries

Notes behind giving a player an injury. They were read from the Windows Game Pass build (FM 27.2.0) on a test save,
with the probe.

## A player's record of injuries

A player's `injuries` pointer leads to a record of his own (a 104-byte slot of one of the game's pools) with two lists,
each `(begin, end, capacity)`: his current injuries at `+0x00`, and his absences at `+0x18` (see
[fm27-bans.md](fm27-bans.md)). Nearly every player has one, also one who was never injured: both lists are then empty,
with no block. Healing empties the first list (see `medical.rs`).

## A current injury

The first list holds pointers to the injuries. Each is a plain record of 56 bytes (`0x38`), with no vtable, in a slot
of one of the game's pools of 56-byte slots (see [fm27-object-pools.md](fm27-object-pools.md)): 4,367 were in use on
the test save. A free slot's first 8 bytes point at the next free one.

| Offset | Field |
| --- | --- |
| `+0x00` | `u64` 0 in every injury in use |
| `+0x08` | pointer to the kind of injury, a `db::INJURY` |
| `+0x10` | `u64` 0 (a pointer in 27 of 4,252) |
| `+0x18` | pointer to the team he was with |
| `+0x20` | date it began: `u16` day of the year with flags above bit 8, `u16` year |
| `+0x24` | `u32` `0xFFFFFFFF` in all |
| `+0x28` | `u16` days until he is back at the latest, then `u16` at the soonest (never more than the latest) |
| `+0x2C` | `u8` 0 in all |
| `+0x2D` | `u8` 0 to 16; 0 in 1,224 |
| `+0x2E` | `u8` 3 in 3,482, 7 in 760 (5 and 6 in ten) |
| `+0x2F` | `u8` 1, 2 or 3 |
| `+0x30` | `u8` 1, 2, 8, 16 or 32: goes with the kind (the same for every injury of 72 of 103 kinds) |
| `+0x31` | `u8` 0, `u8` 0, `u8` `0xFF`, then `u32` 0 |

The flags of the date are `0b0100001` (the day field ORed with `0x4200`) in 3,275 of 4,252 injuries, all of them with
`+0x2E` = 3.

## The kinds

The kinds are `db::INJURY` objects of `0x78` bytes, one after another in one array: the vtable at `+0x00`, a `u32`
index in the array at `+0x08`, and the name at `+0x18` (an FM string, in the game's language). The test save had 136;
123 of them had an injury in use.

## Giving one

The editor lays a new injury out as most of the game's own are: zeros but for the kind, his team, the game's day with
the flags `0x4200`, `0xFFFFFFFF` at `+0x24`, the days at the latest and three quarters of them at the soonest (one at
the least), and the details `00 00 03`, then `+0x2F` and `+0x30` as most of the game's injuries of that kind in use
have them, then `00 00 FF`. It takes the pool's first free slot as the game does (or a block of the game's heap when
the pool has none free), and adds the address to his list. The probe's `heal UID --kinds` lists the kinds that can be
given, and `heal UID --give KIND --days N --restore` gives one and takes it back.

## Not known

- What the details at `+0x2D` to `+0x30` mean. The editor copies `+0x2F` and `+0x30` from the game's injuries of the
  same kind, writes 3 at `+0x2E` (the value the dated injuries above carry) and 0 at `+0x2D`.
- The pointer at `+0x10` that 27 injuries hold.
- What the other flags of the date (those of the injuries without `0x4200`) stand for.
- Whether the game treats an injury the editor gave like its own in every way (treatment, the medical centre, news).
