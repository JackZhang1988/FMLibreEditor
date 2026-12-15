# FM27: how players develop, and pacing it

Read on the Steam build 26797085 (FM 27.1.1), a save of July 2032 (69,957 players), with `fmlibre-probe players
--export --stored` taken after every press of Continue and compared, and `fmlibre-probe set` for the abilities given.
What the app's development speed is built on (`app/src-tauri/src/development.rs`, discussion #314, issue #351).

## The game raises ability and attributes together, at a player's step

The game keeps a player's current ability (`player +0x264`) apart from his attributes, and moves the attributes
towards it (see the recommended ability, #282, which found attributes set above it pulled down within a month). It
changes both at once, at what this note calls his development step:

- Between 2 and 5 July 2032, 507 players had a higher ability and 855 a lower one. The attributes of 500 of the 507
  moved at the same time, worth about what the ability gained (the recommended ability's sum, `abilityFit`, rose by
  1.28 on average for a mean rise of 1.55); those of 833 of the 855 fell likewise. Over the same days the attributes
  of 4,368 players whose ability stayed moved too, up and down by as much (the sum's mean change 0.00).
- A player gets a step about once a month. From 2 to 14 July, the attributes or the ability of 23,903 of 69,627
  players moved in exactly one of the five spans between the reads, and those of 53 in two. Players of a club do not
  share a day: no club of 20 or more had more than 40% of its players moved in one span.

The rises were small and rare for the young: in the first three days, 66 of 3,942 players of 16 gained ability.

## A higher ability alone is filled in by the game

Four players of 15 to 17 with a potential 60 to 75 above their ability (Barcelona, Villarreal, AS Monaco and
Brighton, each beside a team-mate of his age and ability left alone) were given 15 more current ability on 2 July,
their attributes left as they were. Each one's next step raised his attributes to fit it: every attribute the sum
counts, most of them by 3 to 5 stored points (about one step of 1–20), one by 8 or 9, as the game's own rises do:

| Player's club | Ability given | Step | Attributes' sum before → after |
| --- | --- | --- | --- |
| Barcelona | 76 → 91 | 5–8 July | 75.8 → 90.2 |
| Villarreal | 83 → 98 (99 at the step) | 5–8 July | 82.2 → 97.9 |
| AS Monaco | 88 → 103 | 14–17 July | 90.0 → 103.0 |
| Brighton | 90 → 105 (106 at the step) | 22–24 July | 89.7 → 105.8 |

Nothing else changed for them meanwhile (the ability stayed what was given), and the team-mates kept to their own
pace. The aggression, determination, flair, natural fitness and hidden attributes, which no sum counts, were left
alone, as the pull downwards leaves them.

## A season's experiment: a multiplier does not give what it says

The first development speed was a multiplier: each rise of ability the game gave counted N times (×2, ×3, ×5, ×10).
To see what it gave, and what else would, a copy of the app moved a save on from 5 August 2032 to 4 June 2033 (303
days, on holiday) and read 882 players at every day the game showed, 254,016 readings in all. The players were of 15
to 21, each with 15 or more between his ability and his potential, at clubs outside the hundred best known, drawn by
lot into 7 groups of 126 with the same ages and gaps in each:

| Group | What was done |
| --- | --- |
| control | nothing |
| app5, app10 | the multiplier ×5 and ×10, as the app gave it |
| spread10 | ×10, the nine on top paid out at one a day |
| weekly1 | one more ability a week, whatever the game gave |
| daily2 | one more ability every two days |
| target30 | thirty more than at the start by day 300, along a straight line: raised to the line whenever below it |

What each player gained over the season, on average: what the game gave by itself, and what the editor added.

| Group | Gain | The game's own | The editor's | Reached his potential |
| --- | --- | --- | --- | --- |
| control | 5.1 | 5.1 | 0 | 0 |
| app5 | 13.1 | 4.0 | 9.1 | 0 |
| app10 | 19.0 | 3.0 | 16.0 | 14 |
| spread10 | 19.1 | 1.9 | 17.2 | 15 |
| weekly1 | 35.6 | 1.8 | 33.8 | 80 |
| daily2 | 39.3 | 0.5 | 38.7 | 126 |
| target30 | 27.4 | 2.9 | 24.5 | 48 |

The control by age: 10.0 from 15 to 17, 3.5 at 18 and 19, 1.8 at 20 and 21.

- The game gives less of its own the more the editor adds: 5.1 alone, 4.0 under ×5, 3.0 under ×10, 0.5 under one
  every two days. A multiplier multiplies a base that shrinks as it works, so ×10 gave 3.7 times the control's gain
  (2.8 times from 15 to 17, 5.4 times from 18 to 21), and it can say nothing of what a player will get.
- Spreading the bonus out changes nothing: ×10 paid at once and paid out a point a day gave the same (19.0 and 19.1).
- Attributes follow the ability in every group alike: their sum rose by 7.5 to 8.3 points for each point of ability
  the player gained, whether the game gave it or the editor.
- A line gives what it says: target30 gained 30.0 exactly among the players with 30 to 49 between ability and
  potential, and stopped at the potential of those with less room.

## Speeding it up: a pace

So the editor gives a pace, the least current ability a player gains a month (+1, +2, +3 or +5, or one a target
works out), rather than a multiplier. He has a line, from the ability he had on the day his pace started, rising by
the pace over the game's days (30.44 days to a month); whenever he has less than the line says, up to his potential
and 200, the editor writes what the line says, and the game fills in his attributes at his next step. What the game
gives by itself counts towards the line: nothing is added on top of it. A fall is left to the game; the line lifts
him back. A target (a current ability by a date) sets the pace that takes him from what he has to it, rounded up.

The editor looks at the paced players from the 2-second hold the freezes use, once the game is on another day and at
once after a pace is set. It remembers each pace with its line and all it has given in `frozen.json` per save, so the
line goes on across a restart: connecting to the save later lifts a player to where his line is by then. An edit of
his ability by hand, a change of pace, and a save loaded again (of an earlier day, perhaps) start his line again
from what he has. The weekly records keep what the editor has given each player by then (`development_given`), from
which his Development tab tells what the game gave from what the editor added.

The multipliers an earlier version remembered become the paces they about gave the young players they were used on:
×2 and ×3 become +1 a month, ×5 +1.5 and ×10 +2.
