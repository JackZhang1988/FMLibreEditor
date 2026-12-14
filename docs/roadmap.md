# Roadmap

Each phase ends with something that runs. Release builds of FM27 move data around,
so every phase keeps game-specific addresses in data, not code, and checks them
before trusting them.

## Phase 0: reconnaissance (done)

- [x] Read-only probe: find `fm.exe`, tell Steam / Epic / Game Pass apart, attach,
  list modules, read `game_plugin.dll` headers from memory. Attaching to the Game
  Pass build works without administrator rights.
- [x] Locate the entity arrays (players, staff, clubs) in `game_plugin.dll` by
  scanning for `(begin, end)` pointer pairs and counting element vtables.
- [x] Confirm on the Game Pass build that object layouts match the Steam notes in
  `docs/recon/` (player, staff and club layouts).
- [x] Tauri app shell that builds and shows whether the game is detected.

## Phase 1: memory core (done)

- [x] Build profiles and object layouts as data files in `profiles/`, matched by
  the `game_plugin.dll` fingerprint.
- [x] Automatic calibration: check the profile's arrays, or find them by scanning
  when there is no profile or it does not check out, validated by decoding names.
- [x] Decoders for FM strings, name-table entries and dates.
- [x] First read-only player list in the app: search by name or UID, accents
  ignored.
- [x] Attribute scale and the rest of the player fields in the data model:
  attributes, positions, personality, reputation, caps, contract; player-coaches
  handled.
- [x] Player profile panel in the app.
- [x] Locate the in-game date; ages in the list and the profile.

## Phase 2: data model (done)

- [x] Players: names, ages, attributes, CA/PA, positions, personality, contracts.
- [x] Staff: names, ages, jobs, employers, attributes, personality, contracts,
  including the human manager.
- [x] Clubs: reputation, founding year, facilities, supporters, finances.
- Every field needs two independent confirmations before it becomes writable.

## Phase 3: read-only MVP (done)

- [x] Search and player / staff / club profiles in the app.
- [x] Player filters (position, age, CA/PA, nation, club, free agents, contract
  end) and sortable columns; staff filters (job, unemployed); club filter
  (men's / women's).
- [x] A local release build: `npm run release` in `app/` makes a stand-alone exe
  with its own icon, no installer. The first public release is the maintainer's
  call.

## Phase 4: editing (done)

- [x] Guarded writes, heap only. Editable fields for players are CA/PA,
  attributes, positions, personality, height, reputation and caps. For staff they
  are CA/PA, attributes, personality and reputation.
  - Every write re-checks the target and the field's range, and is read back.
  - Undo works when the game has not changed the value since.
  - The probe has `fields`, `get` and `set`. Each field was written, read back and
    restored live on the test save.
- [x] Editing in the app:
  - an Edit mode in the player and staff profiles that marks changed and
    invalid values;
  - a review of the pending changes;
  - a Changes view that logs every change of the session, with Undo.
- [x] Contracts and clubs, in the probe and the app:
  - player and staff contracts (wage, end date);
  - club reputation, facilities and finances.

  Each record is checked before it is written: a contract must point back at its
  owner, the senior team at its club, and finances must be the full finance record.
- [x] Mass editing with a preview:
  - **Targets:** the players, staff or clubs that the list's search and filters
    select, up to 10,000.
  - **Operations:** set a field, add to it, or change it by a percentage.
  - **Preview:** lists every old → new value and what is left alone.
  - **Apply:** writes exactly the previewed changes, each only while the game still
    holds the previewed value.
  - **Undo:** the whole batch at once, from the Changes view.

## Phase 5: polish and reach (in progress)

- [x] Turkish and English UI:
  - an EN | TR switch in the sidebar;
  - dates and numbers follow the language;
  - the connection and the change log survive the switch.
- [x] A history of each career's changes: the Changes view lists the changes of earlier sessions too, from a file per
  career in the app's data folder (one line per change or undo, added as they are made). An earlier change says
  whether the game held its value when the data was read (the game may not have been saved after it); a change of a
  value is undone as a new edit back to the old value, with every check, while moves, healing, ties, clauses, names
  and the like stay as history, as their undo needed the game's memory as it was. Clear history empties it. Loading
  another career and reading the data again lists that career's history instead: before, the list kept the other
  career's changes, whose Undo could write to the people with the same UIDs in this one. And once the game has loaded
  a save, nothing is undone until the data is read again, as no other write is: putting a value back skipped that
  check.
- [x] The Changes view can be searched, filtered and exported, as its history grows: a search box (a person's or
  club's name, a UID, the field, the clubs of a move, the names of a rename), the choices this session / earlier
  sessions, not undone and not in the game, the count and the pages following them, and a mass edit listed, opened on
  its changes that pass, when any of them does. Export writes what is shown to a CSV file (comma or semicolon) in the
  exports folder: the time, the name and UID, the field, the old and new values as stored and as shown, the mass edit,
  when it was undone, and whether it is from an earlier session and in the game. That file is for people and
  spreadsheets: it is not the edit package below, which has to be read back.
- [x] How a career's players develop: a record of every player's abilities, transfer value and attributes, added
  to a file per career every week of the game's time while the app is connected (only what changed): when it reads
  the game, from the lists, and as the game moves on, from the players read again for it every week, which brings
  the lists' abilities, values and attributes up to date too. At first a record was taken only when the app read
  the game (connecting, Reload data), so a career played on with the app left open had one. Records more than a
  year older than the last are thinned to about one every four weeks (what one left out holds counts from the next
  kept), values that repeat are dropped (most of a whole record of an older save), a value takes 8 bytes in memory,
  and a file whose reading leaves out at least a quarter of its values is written anew (beside it, then renamed). A
  player's profile has a
  Development tab beside the profile itself: his abilities and value over time, a period to look back over, and the
  attributes that changed. Under his abilities a note says how far the current ability moved over the last year,
  the attributes that moved have an arrow, and a squad's table has the change before each current ability. No new
  page: the records show where the values they are about already are. Checked on Game Pass 0.9.2524.0 with the
  `progress` smoke test, whose second record is one it dates back itself (50,417 players: a first record of 3.4 MB,
  a later one of a few hundred bytes where one player changed); not yet over weeks played in the game, nor on Steam
  or macOS. A member of staff's development, and a view of who gained the most across the whole game, are not done.
- [ ] Edit packages: the changes of the history written to a file, and read into another save of the same database,
  with a preview as a mass edit has (people found by UID and birth date, nations and cities by name), applied as one
  batch.
- [x] Spanish, and flags for the languages:
  - a menu in the masthead, under the flag of the language in use, lists each language with its flag;
  - the system's language is the default where the app has it, English otherwise;
  - the Windows installer offers Spanish too.
- [x] A settings menu under a gear in the masthead, with the language and the currency money is shown in: pounds,
  euros, US dollars, Turkish lira, Brazilian reals, Argentine and Mexican pesos. The game keeps every amount in pounds;
  the app converts at FM27's own rates (its 2025 ones, the last its database holds) and writes the nearest whole pound.
- [x] Pitch position map.
- [x] Pictures from the user's graphics packs:
  - club logos, flags and faces, in the lists and the profiles;
  - read from the packs' `config.xml` mappings in the FM27 graphics folder;
  - initials stand in where a pack has no picture.
- [x] The game's own pictures where the packs have none (see `docs/recon/fm27-game-pictures.md`):
  - club logos, photos of players, flags and competition logos, which FM27 ships for the leagues it has licences
    for (900 logos and 16,049 photos in 27.1.1), found by the UIDs the editor already reads;
  - read from the game's asset bundles when shown and kept in memory only: nothing is copied out of the game;
  - set aside: kits, the look-alike faces of the other players and the badges of clubs without a licence.
- [x] Player comparisons and saved filters:
  - up to four players side by side, with the best value of each row marked;
  - player filters and sort saved under a name.
- [x] The Steam build on Windows (build 26227640), with its own build profile. Every
  release from here on is checked on both Game Pass and Steam.
- [x] The Game Pass update 0.9.2409.0 (November 2026), whose in-game date moved away from the arrays (see the
  [notes on it](recon/fm27-gamepass-0.9.2409.md)).
- [x] The same update on Steam, build 26340721 (27.0.0): its own profile, as on Game Pass (see the
  [notes on it](recon/fm27-steam-26340721.md)). On macOS, new profiles for both halves of the game, whose data stayed
  where the Launch Preview kept it (see the [macOS notes](recon/fm27-steam-macos.md#2700-steam-build-26340721)).
- [x] Safeguards for the next update (see [After an update of the game](DEVELOPING.md#after-an-update-of-the-game)):
  - a version of the game without a build profile is read-only until Edit anyway, with a notice that says so;
  - checks of the layout against the running game before anything is written: what does not check out stays
    read-only, and a date that does not fit the game's contracts is not used, so no age is shown wrong;
  - `fmlibre-probe health` shows what the checks find, and Copy diagnostics in the app copies it for a bug report,
    with how close a list that was not found came;
  - the in-game date and the retirement manager found without a profile too: the date among the values in the
    plugin's writable data that read as dates, by the contracts and the current injuries, and told from the values the
    game keeps for the day before or the day after by where other builds keep it, by how well each fits or by how
    many places hold each; the manager's static from where other builds keep it or from its class name;
  - `fmlibre-probe profile` writes the profile of a new build and compares it with a built-in one, and
    `FMLIBRE_IGNORE_PROFILES=1` rehearses an update on a build the editor knows;
  - smoke tests in `tools/smoke` that drive the built app against the running game, the same on every storefront.
- [x] macOS, the Steam build (see the [macOS notes](recon/fm27-steam-macos.md)):
  - memory access through a task port that the game hands over: a small bridge library,
    which the game loads as it does Steam's overlay, through a launcher that a Steam launch
    option names. System Integrity Protection stays on;
  - the same guarded, heap-only writes as on Windows: a module's data is refused even once
    the game has written to it;
  - the app sets the bridge up and takes it out again, and gives the launch option to
    enter in Steam by hand while Steam runs;
  - a universal bridge and launcher, so that Intel builds of the game load it too;
  - the Mac build's own object layout (`layout-macos.toml`), checked on a save: reads,
    edits, captaincies, swaps and moves;
  - build profiles for both halves of the universal `game_plugin`, with the in-game date
    the Mac build keeps apart;
  - the game's own allocator, with the same size classes as on Windows, so a move can use
    the room a full squad list's block has past its capacity.
- [ ] Epic; possibly Linux/Proton.

## Phase 6: Game Pass completeness (in progress)

- [x] Move a player to another club's senior team, on his contract or new terms,
  with undo. At first nothing was allocated in the game, so the new club's squad list had
  to have room in its block; since free agents are signed (Phase 7, Wave 2), a full list is
  grown. Loans are refused. A player at a human manager's
  club also leaves its team selections (see Transfers in Phase 7).
- [x] Make room in a full squad list: the dialog offers to release one of the club's
  players in the same transfer (the weakest who is neither injured nor a captain, by
  default), who leaves his place in the list to the player who joins; or to make it a
  swap with him. One change, one undo. The list is grown instead now; this stays for a
  list the editor cannot grow.
- [x] The rough edges of what shipped:
  - opening a mass edit asks about unapplied profile edits;
  - the Changes view pages and folds mass edits;
  - a language switch keeps the view, the filters and the open profile;
  - the Rust side's errors appear in Turkish too;
  - faces are checked with a test pack, and `FMLIBRE_GRAPHICS` points the app at
    another graphics folder.
- [x] Check in the game that moved players play for their new club and that the
  following days run normally. Arda Güler was moved to the human manager's club;
  the game ran on for several days and took a work permit application for him
  without trouble.
- [x] More of what FM Live Editor and FMRTE users reach for, as far as data-only
  writes allow:
  - a player's squad number, squad status, and transfer and loan listing;
  - swapping two players between clubs, with undo;
  - healing injuries, with undo; setting energy, match sharpness and morale, one
    player at a time or in a mass edit.
- [x] A squad tab in the club profile, like FM Live Editor's Teams tab:
  - each team's players with their fitness, morale, injuries and loans;
  - captain and vice-captain;
  - heal all, inspire all (morale to 20) and refresh all (energy and match
    sharpness to 100%), each undone as one batch.
- [ ] Next: suspensions ("Unban All"), and the squad status codes past 5 (youth and
  backup roles), once the game's own data names them.
- [x] Team cohesion: Max cohesion in the squad tab, and each player's cohesion in its
  table, guarded by the `cohesion` check. No single stored value matched ten clubs'
  readings because the game works the team's cohesion out from each player's: his entry
  for the club in the second list of his record of relations, as FM27 Editor found it on
  Windows (see `cohesion.rs` and the Steam macOS notes). On the Mac Steam save the
  Dynamics page showed Poor with those entries as they were (a mean of 26), Excellent with
  all at 100, and fell the day after all were set to 1. Checked on Game Pass 0.9.2409.0
  too (#140).
- [ ] Cohesion for players without an entry for their club, such as some moved by an
  editor: adding one means growing the list, as ties do, since every list read was full.
  First, whether the game gives them one later.
- [x] Tactical familiarity (FMLE's "Max Tactics"): Max tactics in the squad tab, and each
  player's familiarity with the team's tactic in its table, guarded by the `tactics`
  check. The Tactical Effectiveness screen takes each of the eight areas from two places:
  the player's record of familiarity and the history of training the training manager
  keeps, for the options the game works out from the tactic in use (see `familiarity.rs`,
  `tactical_areas.rs` and the Steam macOS notes). Max tactics writes both, growing the
  lists of players new to the club into the editor's memory. On the Mac and on Windows,
  where the maps are MSVC's (`tree.rs`), for the builds whose profiles place the two
  managers: 27.0.0, 27.0.1 and Steam build 26577676 on the Mac (Apple silicon), Steam
  builds 26385295 and 26577676 and Game Pass 0.9.2435.0 on Windows. On the others the column stays empty and
  the button waits.
- [x] Set tactics in the squad tab: the same familiarity at any percentage from 10 to 100, each player's record
  and his history of training both written at it. It holds for some six weeks as Max tactics does; 100 is Max
  tactics.
- [x] Team at its best in the squad tab: Heal all, Inspire all, Refresh all, Max cohesion and Max tactics as one
  team action and one batch, undone with one Undo; attributes and bans stay. A step that cannot run (nobody
  injured, a lock, a build where Max tactics is off) is skipped and named, and the others still run (#227).
- [ ] Team at its best for one player, in his profile.
- [x] Recipes: named sets of edits to one player or one club, worked out as one plan from the values the game holds,
  previewed value by value, written as one batch and undone with one Undo. They are data (`RECIPES` in
  `recipes.rs`): steps over the fields the editor already writes, each a floor (or a ceiling, where lower is better)
  as the game shows the value, by age where the recipe says so, plus healing and keeping a player from retiring as
  those are written elsewhere. No step makes a value worse; a value the game already shows as asked stays (an
  attribute stored as 98 is a 20), and the preview lists what changes, what stays because it is as good already, and
  what is left alone and why. A build the editor does not know, or a save loaded since the lists were read, refuses
  the recipe; a failed check of one part of the game leaves that part's values alone and says so. The five:
  - Make a wonderkid, for a player of 21 or younger (an older one is refused, as is one whose age is not known):
    potential ability at least 180; current ability at least 110 at 15 or younger, 120 at 16, 130 at 17, 140 at 18,
    150 at 19, 155 at 20, 160 at 21; every technical (for a goalkeeper, goalkeeping), mental and physical attribute
    at least 10 at 15 or younger, 11 at 16, 12 at 17 and 18, 13 at 19 and 20, 14 at 21; determination at least 16;
    consistency and important matches at least 15; injury proneness at most 6; ambition at least 16, professionalism
    at least 17, pressure at least 15. Positions, feet, traits, the other hidden attributes, contract and reputation
    stay.
  - Injury-proof: injury proneness 1, natural fitness 20, stamina at least 15, and his current injuries healed.
  - Extend his career: the retirement the game plans taken out of its plans, with the trait "Will play football as
    long as possible" in place of "Will retire at top"; his contract run on by whole years until it ends three years
    after the game's date at least (a new operation of the mass edit's kind, which keeps its day); natural fitness 20
    and professionalism at least 18. It does not freeze his attributes: a freeze is the app's, held only while it is
    open, and would not go back with the recipe's Undo.
  - Make the club rich: balance at least £500,000,000, transfer budget at least £200,000,000, wage budget at least
    £6,000,000 a week (not the wage spending, which the game takes from it).
  - Top facilities: training, youth facilities, youth coaching, youth recruitment and corporate facilities at 20.

  In the interface they have no tab and no block of their own: a Recipes button at the end of the row of Max
  attributes in a player's profile, and in the header of a club's (before Edit, gone while the club is edited),
  opens a menu of them, the squad's More actions menu by another name; a recipe that is not for the player is
  dimmed and says whom it is for. What an item of the menu does is said in a small box beside the menu while the
  pointer or the keys are on the item (the squad's More actions too), in place of the browser's hover text, which
  is one long strip: the box is narrow, so that it fits a small window, and the recipes' notes are a line each.
  The command palette finds the recipes of the profile on show once something is
  typed. The dialog is the mass edit's preview for one subject: the changes, the values that stay behind a line
  that opens them, what is left alone with the reasons, Apply, and Undo.
- [x] The notes of the other controls the same way: what a button does, what a number means and why a control
  waits show in the same small box (`Tips`, an element's `data-tip`) while the pointer rests on the element or the
  keys have reached it, under it and inside the window, where the browser's hover text was one long strip. The
  long ones were cut to a line each in every language. A few words, a name or a number can stay a hover text.
- [ ] Recipes for a whole team from the squad's More actions menu, and recipes of the user's own.
- [x] Destroy in the squad tab, the other way: morale 1, happiness and playing time happiness -100, no energy,
  35% match sharpness, jadedness 1000, cohesion 1 and the tactic known at its least (where a human picks it), as
  one team action and one batch after a question, undone with one Undo. No value is made better than it was (a
  youth intake's lower sharpness stays); attributes, injuries and bans stay. The game itself held each of those
  values on the Game Pass save of 0.9.2524.0 (energy down to 0.01%, jadedness up to 605). Team at its best,
  a More actions menu with the single actions and Destroy now share the row, which fits every language.
- [ ] Destroy for a rival's tactic: the editor reads no familiarity where no human picks the tactic, and the game
  shows it nowhere, so whether the record alone counts there is not known.
- [ ] A freeze that holds a team at its worst: Freeze energy and sharpness only keeps them from going down.
- [x] Boost for the match ([#270](https://github.com/tozmoz/FMLibreEditor/issues/270)): a box after the squad tab's
  freezes gives every attribute of the team's players its best until the game's day changes, then puts each back as
  it was, where the game holds it better: not as Undo does, which leaves a value the game changed. The app holds the
  boost through the day and remembers it in `frozen.json` with the day and the values before: started again on that
  day it holds it again, on a later day it puts it back as it connects, on an earlier one (an older save) it writes
  nothing, and a save made during the boost and loaded on its day brings it back. A value the user writes himself is
  his, until the undo of his change writes the best back. No record of the career is taken while a boost holds. The
  box can be ticked only on a day the team plays a match: the editor reads the game's matches (`sicomps::FIXTURE`,
  found by its class, see [the recon](recon/fm27-fixtures.md)), and on another day the box waits and says when the
  team plays next. Placed on Windows as on the Mac, where they were read; the app checks the first matches it reads
  point at teams.

## Phase 7: what FMRTE, FM Live Editor and FM27€0 users reach for (in progress)

FMRTE 27, FM Live Editor 27 and FM27€0 (a free editor on sortitoutsi) set what players expect from a live
editor, and FM27€0's comments ask for more. Each item lands with the same guarded writes, a preview where it
changes many at once, and undo.

- Wave 1, what is already mapped or needs no new memory research:
  - [x] Filter the player and staff lists by any attribute (at least, at most) and the player list by the
    transfer and loan lists. The mass edit follows the same filters, as FMRTE's does.
  - [x] Further player filters: current and potential ability, height and wage ranges, homegrown nation and
    club, stronger foot, injured and banned, and traits (preferred moves).
  - [x] Date of birth (age), asking price and nationality, editable. Nationality is a pointer to a nation
    object: only another object of the same class takes its place, and the app offers the nations of the
    people in its lists.
  - [x] One click in a club's squad tab to max out its players' attributes.
  - [x] Freeze a club's money: while the app runs, its balance does not go down.
  - [x] The same for one player ([#70](https://github.com/tozmoz/FMLibreEditor/issues/70)): Max attributes in his
    profile, undone as one batch, and Freeze attributes: while the app runs, what the game takes from an attribute
    is put back and what it adds stays (injury proneness and dirtiness the other way round). A value written in the
    editor, or undone, becomes the one held. His nationality, birth date and height are edited at the top of the
    profile, where the header shows them.
  - [x] What is frozen is remembered per save (`frozen.json` in the app's data folder; a save is its storefront and
    the UIDs of its human managers) and frozen again on connecting, from the values then, with a notice. Only on a
    build with a profile and where the checks pass: after an update of the game the freezes wait, remembered, and
    nothing is written. Players gone from the game are forgotten. A reload after the game loaded another save stops
    holding the old save's freezes and picks up the new one's.
  - [x] Freeze a whole team from its squad tab ([#82](https://github.com/tozmoz/FMLibreEditor/issues/82)): one box for
    the players' attributes and one for their energy and match sharpness, which a player's profile also has for
    him alone. A box is half ticked, with a count, while some of the team are frozen; frozen players are tagged in
    the table. Energy and sharpness are held from what they were, and rise with the player: one frozen at 100%
    stays there. Injuries are not held: healing them the moment they happen needs looking into first. Checked on
    the Mac Steam build and both Windows builds, each change restored.
  - [x] Export the player list ([#71](https://github.com/tozmoz/FMLibreEditor/issues/71)): what its search, filters
    and order select, to CSV (commas, or semicolons for Excel where decimals take a comma; UTF-8 with a byte order
    mark) or JSON, in `Documents\FMLibreEditor\Exports`, named after the in-game date. A row or object per player:
    abilities, positions and position ratings, attributes on the 1–20 scale, personality, reputation, caps, contract
    and clauses, money in pounds, the in-game date on every row. Only reads; the whole Steam save (37,971 players)
    takes under a second. The probe writes the same with `players --export FILE`. The staff and club lists export
    the same way (`staff --export`, `clubs --export`): a member of staff's job, employer, abilities, attributes,
    personality, reputation and contract; a club's reputation, supporters, facilities, stadium and finances.
  - [x] Updates from inside the app: an installed Windows copy downloads the new installer, checks its signature
    (Tauri's updater, the key in the repository's secrets) and runs it, then opens again; the release workflow
    signs the installer and writes `latest.json`. Portable copies keep the Download link.
  - [x] The same for the macOS app: the notarized app in a signed `.tar.gz` takes the place of the running one's
    bundle, and the app opens again; at startup the installed bridge and launcher become the ones it came with.
    Max and Freeze attributes, the frozen file, Export and editing in place were checked on the Mac Steam build.
  - Checked on the Mac Steam build and on the Windows Steam and Game Pass builds: the filters on a real save,
    and each new field written, read back and restored. Next: freezing money through a game day.
- Asked for in the issues, on SortItOutSI and on Reddit:
  - [x] A player's name in a club's squad tab opens his profile over the squad, as a dialog with everything the
    player list's profile offers (editing, Transfer, Release, Compare, the freezes). Closing it goes back to the
    squad as it was. A dialog it opens, such as Transfer, is the only one Escape and Tab reach until it closes.
  - [x] Men or women in the player and staff lists: a flag in the person's identity block, set for women (see the
    [macOS notes](recon/fm27-steam-macos.md#men-and-women)). On the Mac Steam build and both Windows builds; the
    lists offer the choice only where the layout places the flag.
  - [x] The staff list filters as the player list does
    ([#80](https://github.com/tozmoz/FMLibreEditor/issues/80)): age, current and potential ability, nation, club,
    contract end and men or women, besides the job, the unemployed and the attributes, behind the same Filters
    button. The mass edit follows them. As in the player list, they can be saved under a name, with the sort a
    column header was clicked for (name, age, club, nation, CA or PA).
  - [x] Extend a contract by five years in one click ([#127](https://github.com/tozmoz/FMLibreEditor/issues/127)):
    under the dates of a player's or a member of staff's contract, the day it ends moves on by five years (29 February
    to 28 February in a year without one), one change Changes undoes. The mass edit moves a date by whole years (Add
    years), so the contracts a list shows are extended at once. A contract without an end, such as the basic contract
    most doctors and the board have, has no button and is refused. The other two asks of the issue, a player who always
    accepts a contract and one always interested, are decided by the game's code, which the editor does not change.
- Transfers, which users asked for next:
  - [x] A move with a fee: the buying club pays it out of its balance and transfer budget, the selling
    club's balance takes it, and one undo takes back the move and the fee (the money by what it changed, as
    the game moves money on every day). Checked on the Mac Steam build and both Windows builds.
  - [x] Players out of a club a human manager runs: a move, a release or a swap also empties the player's
    places in the club's team selections, as the game does when he leaves, so that its tactics screen shows
    "None" there; an undo puts him back in each one nothing has changed since. The match engine keeps them by
    the game's person id in several copies, found by their class in a few seconds (see the
    [transfer notes](recon/fm27-transfers.md#a-club-a-human-manager-runs)). Checked on the Mac Steam build: Declan
    Rice, Arsenal's captain and a regular starter, moved to Ipswich; the next match and the days after it went as
    usual. On Windows the class is found from MSVC's descriptors and the threads' stacks are left out; checked
    on the Game Pass build with Bruno Fernandes, Manchester United's captain, moved to Juventus and back, and on
    the Steam build with a player of a club whose new manager had no selection yet.
  - [ ] The transfer in the game's history. When the game makes a transfer it writes events (date, fee,
    player, clubs) into a stream that nothing points at one by one: see the
    [transfer notes](recon/fm27-transfers.md).
  - [ ] Transfers agreed for a later date.
- Wave 2, new memory research:
  - [x] Traits (preferred moves): a `u64` bitmask at player `+0x348`, bit n the n-th of FMRTE's list read row by
    row; checked against Messi, Olise, Gvardiol, Kane and Güler. The profile lists them and edits each as a checkbox;
    the mass edit has them as a group. 62 are named, Plays Ball With Feet as bit 63 (seen in the game); bits 61 and
    62, which the game shows no trait for, go by number. On the Mac at `+0x308`, where Messi reads the same bits.
  - [x] Prevent retirement. The game's retirement manager (`RETIREMENT_MANAGER`, from a static each build profile
    places) lists the retirements it has planned twice: pointers to 24-byte entries (the person's id, which a player
    keeps at `+0x290`, and the date he retires at `+0x0C`) and an index of them by person id. The profile shows the
    date; "Prevent retirement" takes his entry out of both and gives him the trait "Will play football as long as
    possible" in place of "Will retire at top", one change Changes undoes. Matched against FMRTE's list (Ronaldo,
    Wass, Aspas, Kobayashi, Billy Sharp, Hugo Broos) on the Game Pass build. On Steam the static is 0xDAC0 before
    the players pair, not 0xED60 as on Game Pass, so each Windows build profile places it too. A second list of the manager (5 entries, flag 4, short windows) looks like international
    retirements and is left alone. Checked in the game over three days (6 to 9 September): Meshal Al-Ajmi, kept,
    still played and was not planned again; Cristian Tello and Adel Taarabt, planned for 7 and 8 September, retired
    and left both lists. As the game shifts the lists that way, an undo after a Continue puts the entry back in date
    order, and into the index by id, instead of writing back the bytes it found. Clause edits (#57) held over the
    same days, as FMRTE showed them. On the Mac the manager is laid out alike, but its static is a variable of its
    own, which the build profiles place: read on the arm64 half (Ronaldo, Wass, Aspas kept and restored), found in
    the file for the Intel half (see the [macOS notes](recon/fm27-steam-macos.md)).
  - [x] Move a member of staff to another club, keeping the job and the contract, and change a job. A club
    keeps its staff in three department lists (medical, coaching, scouting); a move takes them out of the
    old club's and into the new club's, and a new job moves them between departments. Staff whom the club or
    a team points at directly, such as a team's manager, were left to the game (see the next item). Checked on the Mac
    Steam build and both Windows builds, each change restored. A full department (most of them, once a save is loaded)
    is grown into memory the editor takes in the game, as the lists of ties are.
  - [x] Make a member of staff a club's manager (Windows): moved, signed or given the job at his club, he takes its
    senior team's place for one (team `+0x80`) when it is empty, and is refused where the club has a manager or the
    human manager runs it. A manager who is moved or given another job leaves his team's place empty, for the club to
    fill, as the game leaves a club between two managers. Nothing else the game keeps says who manages a club now (see
    the [staff notes](recon/fm27-staff.md#managers)). Checked with the probe on the Steam and Game Pass builds, each
    change undone, and in the game on Steam: a manager signed, one moved and one given the job, kept through a save, a
    load, a restart of the game and a month of matches; the place the move left empty, the game filled itself.
  - [x] Release a player on a free: he leaves his club's lists, and his team and contract pointers are
    cleared, as the game's own free agents have them. A captaincy he held is left empty; so is one a player
    gives up by moving. Checked on the Mac Steam build and both Windows builds, restored.
  - [x] Release a member of staff, or all of a club's staff at once (#170): Release in his profile, and Release all
    staff in the club's new Staff tab, each asking first. He leaves the club's department lists, and its place for a
    director of football or its senior team's for a manager, left empty for the club to fill, and then has no
    contract, as the game's own staff without a club have none. The human manager, the board and player-coaches stay.
    Release all is one batch, which one undo takes back. A contract's end moved to the game's date is no release: on
    the Windows Steam build the game showed the new end and ended none of four such contracts in six days. Checked in
    the game on Steam: seven staff of a club no human runs and of the human manager's released, a day played, the game
    saved and loaded again, and they stayed without a club (see the [staff notes](recon/fm27-staff.md#releasing-staff)).
    Game Pass and macOS not checked yet.
  - [x] Move all of a club's staff to another club at once (#170): Move all staff, beside Release all in the club's Staff
    tab, asks for the club in a dialog that lists who moves and who stays, and why. Each one moves as a move of one
    does, in his own job and on his contract, the senior team's manager first; a manager or a director of football only
    into an empty place at the new club. The human manager, the board and player-coaches stay. One batch, which one
    undo takes back; the probe's `staff-move-all` does the same. Checked in the game on the Mac (Steam): 63 of Real
    Madrid's 72 staff moved to Barcelona, two days played, the game saved and loaded again: they stayed, and the game
    let none of Barcelona's own go (see the [staff notes](recon/fm27-staff.md#moving-a-whole-staff)). Windows not
    checked yet.
  - [x] Sign a free agent: the Transfer dialog, without fee or swap, signs him for a club's senior team
    under a contract the editor makes. The game keeps its contracts in a pool of 200-byte slots, a static of the game
    plugin (one of 279 pools in its data, each chaining its free slots): the editor takes the first free slot as the
    game does, writing the pool's first free slot and counts (the only statics of the game it writes), and fills it
    with a copy of the contract of the club's player nearest his ability (the same kind of contract and squad status,
    a goalkeeper's for a goalkeeper), on the wage and end date given, or that player's wage and the end of next
    season, with no squad number, clauses or bonuses. A full squad list is grown, as the lists of ties are, and so is
    one a transfer or a swap joins. See the [pool notes](recon/fm27-object-pools.md); the probe's `pools` and `move`.
  - [x] Contract bonuses and release clauses: read, edited and removed, and a release clause added where the list
    has room (see the contract extras below).
  - [x] Suspensions: lift a player's bans, or all of a squad's. A player's bans are listed in the record his
    injuries hang off, with his other absences; lifting takes them out of that list and keeps the others, as
    healing does with injuries. Checked on the Mac Steam build and both Windows builds, restored: see the
    [ban notes](recon/fm27-bans.md).
  - [x] Secondary nationalities and homegrown status: the nations and clubs a player was trained in, under the
    rule each meets (15-21, 0-21, ...). They are entries of the person's list of relations; the editor changes,
    removes and, where the list has room, adds them. Checked on the Mac Steam build against the game's eligibility
    page, and on both Windows builds: see the [nationality notes](recon/fm27-nationality.md).
  - [x] Trained at club: the dialog points a club he was trained at at another one, found by a search, and adds one.
    The game sizes each list to what it holds, so a full list (all of them after a load) is grown into memory the
    editor takes in the game, and the undo points it back at its old buffer. The probe's `tie-add`,
    `relation-kinds` (room) and `relation-blocks` (how the allocator places the buffers).
  - [x] No work permit needed: England or Scotland as a nation a player needs no work permit in, the relation (109)
    the game gives players of the EU who were in the United Kingdom before Brexit, for as many days as theirs have
    left. In the same dialog, with an (i). Ordinary work permits are kept elsewhere, not yet found.
  - [x] Names (#79): a player's first, last, common and full name, from the Rename button of his profile. A person
    points at entries of the game's tables of first, last and common names, which a save keeps by their ids; the full
    name is a string of his own. A new name is made as the game makes one for a new person: a slot of its pool of
    entries, the next id at the end of the table's list by id, and weight 0, so that the game never gives it to anyone
    else. Each list takes 32 new names after a load; the game makes more room as it names people. Checked through a
    save and a load on Game Pass and on the Mac (Steam, Apple silicon; the Intel half in the file only). See the
    [notes on names](recon/fm27-names.md), `names.rs`, and the probe's `names` and `rename`.
  - [ ] Place of birth: a pointer to a city record (`+0x2C8` on macOS), whose nation the game shows.
  - [ ] Appearance. FM27 keeps a person's looks as dozens of 3D face values for the match engine
    (`MATCH_PERSON_APPEARANCE_INPUT`: skin tone, hair and eye colours, face shape); set aside.
  - [x] Stadium capacity: a club's senior team points at its stadium (`db::STADIUM`, team `+0x78`), whose capacity,
    seats, capacity in use and expansion ceiling the club profile shows and edits. Checked on the Windows Game Pass
    build (Old Trafford 74,879; the Emirates 60,704) and on the Mac Steam build, where stadiums are laid out alike.
  - [x] Stadium name, in the club's Stadium tab: any name of 1 to 80 bytes. One that keeps the size of the old name's
    block is written over it, for a name the stadium alone holds; any other goes into memory the editor takes in the
    game, as a string the game never lets go, and the stadium is pointed at it (also for the 2,293 shared names of the
    Game Pass save, such as the Maracanã's). On the Mac the game's strings come in blocks of steps of 8 bytes, not 16
    (`[heap] string_step`), so the Emirates Stadium takes 16 to 23 bytes in place there; both layouts take 8, which is
    safe whatever the steps are on Windows. See `stadium_name.rs`; the
    probe's `stadium-name`. The game keeps no stadium names in its saves: it gives every stadium the name in its
    database (`lang_db.dat`) whenever it loads one, and an `.lnc` in the editor data folder does not reach a save
    already started. So the app remembers each new name for the save, in `frozen.json` beside what is frozen, and
    gives it again on connecting, on a reload and within seconds of the game loading the save, while it is open;
    undone, or renamed back, it is forgotten. An (i) beside the name, and beside every freeze, says the app has to stay
    open for it.
  - [ ] Sponsors (#114), ticket prices and prize money. A club's sponsorship deals are shown, read only, in its
    finances (see the [sponsorship notes](recon/fm27-sponsorships.md)); changing them is not done. What a competition pays by final position and per match is
    in the settings of its stages (`sicomps::LEAGUE_SETTINGS`, #123), which the probe's `prizes` reads and changes, to
    find out whether the game pays from them: see the [prize money notes](recon/fm27-prize-money.md).
  - [x] Jadedness: how worn out a player is by playing, which rest takes away (an `i16` at player `+0x25A`,
    -500 when rested). Found from the numbers FMRTE shows for three players, read without editing in FMRTE;
    shown in the profile and the squad tab, editable, and a team's Refresh rests it to -500. Checked on the
    Windows Game Pass build, and on the Mac Steam build at `+0x252` (all players from -500 to 643).
- Wave 3, what the others find hard:
  - [x] Clear a player's unhappiness, not only his morale. His happiness and his happiness with his playing time,
    as FMRTE shows them, are signed bytes of his contract (`+0x5A`, `+0x5C`): the app edits them (below). An earlier
    search missed them because the probe took the eight bytes around them for a pointer; it now checks that a
    pointer points into readable memory. His reasons to be unhappy (FMRTE's "Unhappiness") are a record his contract
    points at (`+0x30`: a count, then pointers to 28-byte entries); "Remove all" in his profile and the squad tab's
    Inspire set the count to none, which an undo puts back. Three motives are named so far. The contract is laid out
    alike on the Mac, where these and the extras below were read and written too.
  - [x] Whom a reason to be unhappy is about (#154). A reason a player holds about a teammate names him, by the
    game's id of the person: the profile shows his name, and the squad tab marks the players their teammates hold
    reasons about. A group of unhappy players is no more than those entries, and the game ends them itself within two
    days once the player they are about has none of his own, so Remove all is enough (see the
    [Steam macOS notes](recon/fm27-steam-macos.md#who-a-reason-to-be-unhappy-is-about)). The other motives and the
    categories have no names yet.
  - [x] Contract extras: the loyalty bonus (`+0x38`), happiness and playing time happiness, editable, and the list of
    clauses and bonuses (`+0x68`: amount, condition and kind), shown by name. Kinds named against FMRTE's contract
    page for Kane, Haaland, Alex Scott, Courtois and Olise.
  - [x] Every clause kind, squad status and kind of contract the game uses, named as its English contract screen
    names them, with the day a release clause expires and the kind of contract (`+0xC3`) in the profile and the
    export: see the [contract notes](recon/fm27-contracts.md). The squad status menu still offers 1 to 5.
  - [x] Edit the clauses and bonuses: an entry's amount or condition (a condition only for the kinds whose meaning is
    known: goals, assists, international matches, years, a percentage), take an entry out, and add a release clause
    to a contract without one. The editor allocates nothing, so a release clause goes only where the list's capacity
    has room: 384 of 53,356 contracts on the Game Pass save. Checked there with Kane, Mbappé and Bisseck, restored.
    The competition bonuses (`+0x80`) are not named or edited yet.
  - [x] Keep a player from retiring (see Wave 2 above).
  - [x] Team cohesion and tactical familiarity (see Phase 6).
  - [ ] A competition's squad rules: how many foreign players a squad may register, how many goalkeepers, how many
    players in all. They are data the game keeps with the nation and makes its lists from, one for this season and
    one for the next; the probe's `rules` reads both and changes a rule in the list and in the record a save keeps
    (Game Pass 0.9.2524.0: the Süper Lig's limit on foreign players, seen in the game's Competition Stages and
    Registration screens and kept by a save; on the Mac, Steam build 26620374 for Apple silicon, the Premier League's
    squad size). The app has them in its Competitions tab, an area for each season, where a rule's count can be
    changed and undone, on the builds whose profile says `squad_rules = true`: those two, and the builds of the update
    of 24 November 2026 that read the same on the same save, Game Pass 0.9.2562.0 and Steam build 26797085 for Apple
    silicon, and Steam build 27154886 for Apple silicon (9 December 2026). Played over a turn
    of the season on Game Pass: a change of this season's rule lasts the season, a change of next season's becomes
    this season's at the turn and stays while the same rule file is in force (England has another from 2028). The
    rules of UEFA's Champions, Europa and Conference League are kept in no record (the game makes them itself
    whenever it loads a save), so the app holds a change of them: it writes it to the running game and again each
    time it connects or reads the data again. The other continents' competitions are held the same way for now,
    though their rules are in records of their continent, found and not read yet. Steam for Windows and the Intel
    half of the Mac build are not checked; the rules of the women's leagues, MLS and a few cups are shown but not
    found in the nation's rules, so they are left alone; adding a rule or taking one away is not done. See the
    [league rules notes](recon/fm27-league-rules.md).
  - [ ] Epic.
