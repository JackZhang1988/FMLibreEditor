# FM27: where the game keeps injuries

Notes on a player's current injuries, and on why the editor does not give one. They were read from the Windows Game Pass build (FM 27.2.0) on a test save,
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
index in the array at `+0x08`, and the name at `+0x18` (an FM string, in the game's language). The test save had 1## The record is not all there is to an injury

I tried giving one: a record laid out as most of the game's own are (zeros but for the kind, his team, the game's day
with the flags `0x4200`, `0xFFFFFFFF` at `+0x24`, 9 days at the latest and 6 at the soonest, and the details
`00 00 03 02 01 00 00 FF`, which five of the game's own hamstring strains carried), in the pool's first free slot,
taken as the game takes one, with its address added to the player's list.

- The game showed it at once: "Inj" beside him on the squad screen, and on his profile "A hamstring strain. Expected to
  return in 8 - 11 days", with training not available. The pool's chain of free slots still ran through as many slots
  as it counted free.
- The game never let it go. Eleven game days later, two days after its latest day, the record was still in his list,
  byte for byte as written, and he was still injured. The game's own injuries go on their latest day: of 4,252 in use,
  284 were on that day and none was one, two or three days past it (45 were long past it, by 65 days at the
  median; I did not look into whose those are).

So the game keeps something else for an injury it is going to end, and the record in the player's list is not what
its daily work goes through. I did not find it. What I looked at:

- Nine places in memory point at each of two of the game's own injuries, and eight at the one I gave after the game
  had shown it, so most of them are copies the screens and the news keep. No two of the game's injuries are pointed
  at from one list.
- The small lists that hold both injured players of the club side by side belong to news items about a match.
- Nothing in the two players' objects (the first `0x600` bytes) that a healthy player has as zero looks like a count
  of days left.

A second try, with three cases set up on one day and read three days later:

- One of the game's own injuries, with its days at the latest and at the soonest rewritten so that it was due the
  next day: still there. So the game does not end an injury by the days in its record; it wrote them when it made the
  injury, and keeps the day he is back somewhere else.
- A copy, byte for byte, of one of the game's own records, due the next day, given to a healthy player: still there.
- A record as the editor lays one out, due the next day: still there.

Over two more days, the game's own injured players lost match sharpness day by day (the `u16` at `+0x258` of the
player object went down by 107 to 236), and the two players given an injury did not: the game does not take them for
injured in its daily work, whatever their lists hold. Nothing else in a player's object (`0x800` bytes), his record,
its lists or what the record points at moved in step with the days in the injured players only; I found no count of
days left there, and no day of the coming weeks beside any pointer to an injured player or his UID.

Until that is found, giving an injury would leave a player marked injured for good, with the game not treating him
as injured, so the editor does not offer it. The code that built the record is on the branch `give-injury`.

## Not known

- What ends an injury: where the game keeps the ones it is going to let go.
- What the details at `+0x2D` to `+0x30` mean.
- The pointer at `+0x10` that 27 injuries hold.
- What the other flags of the date (those of the injuries without `0x4200`) stand for.
