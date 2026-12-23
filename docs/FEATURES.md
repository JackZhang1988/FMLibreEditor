# What FMLibreEditor does

Everything the editor does, by what you want to do. A few of these need a check on each
version of the game: [COMPATIBILITY.md](COMPATIBILITY.md) lists which versions have them.
How to install the app and find your way around it: [INSTALL.md](INSTALL.md).

The game shows a change once you press **Continue** in FM.

## Browse and find

- Browse, search and filter every player, member of staff and club. The player list filters by
  position, age, current and potential ability ranges, value, wage, height, nationality (and
  secondary), homegrown nation and club, club (**Hide my club** leaves your own
  players out), strong foot, injuries, bans, traits (preferred moves), contract, transfer and loan
  listing and attributes; clubs by nation, league and reputation. The player list's **Newgens**
  filter keeps to the players the game made itself, e.g. to mass edit their potential, or leaves
  them out.
- Save the filters and the sort under a name of your own. The player list also has a ready-made
  **Wonderkids** filter: 21 or younger with a potential ability of 150 or more, the highest
  potential first. Change its age or potential in the filters, and save that as your own.
- The lists show every player, member of staff and club the search and the filters find, not
  the first few hundred: rows load as you scroll.
- Arrange a list's columns: drag a head to move it, its edge to resize it, and add or hide
  columns from the button at the end of the heads (every attribute and position rating can be
  one). Shift+click a head to sort by a second and a third column. **Layout** keeps the
  columns, their order and the sort under a name, with six ready-made ones (Wonderkid search,
  Contract watch, Hidden attributes, Transfer list, Goalkeeper analysis, Physical performance).
- Pick several rows with Ctrl+click or Shift+click, and right-click a row for a menu: open, open
  in a new tab, compare, favourite, copy the UID or the name, mass edit.
- The app opens on **My club**: the club you manage, its money, its next match, the team's
  average age, ability, energy and morale, who needs a look (the injured, the banned, low
  morale, the tired, contracts about to end, who developed in the last month) and the actions
  on the whole team one click away; you choose which of them are buttons. A card's title lists
  its players alone in the table. You choose the cards too: hide any, change their order, or add
  low match sharpness, low cohesion, low tactical familiarity, unrest, room to grow and the
  players out or in on loan. **Export** writes the players of the team shown, or of all the
  club's teams, to CSV or JSON. **Staff**, beside its team buttons, lists the club's entire staff;
  click a name to open their profile. With no club of your own, pick one to follow.
- A club's squad has a button for each of its teams, its B teams too (Real Madrid: First team,
  U19, Castilla, Real Madrid C), and the actions on a team work on each of them.
- A name in a club's squad or staff opens that person's profile over it, Edit and all. Resting
  the pointer on a name shows a small profile, and a club's logo opens the club.
- A profile is in tabs under a head that stays in place (a player's: Overview, Attributes,
  Tactics, Contract, Health, Personal, Development, History); a button gives it the whole
  window. History lists what the editor wrote for that player, member of staff or club.
- Keep several profiles open as tabs over the profile: a middle click or Ctrl+Enter opens
  another, a tab can be pinned, each goes back and forward through the profiles it showed,
  Ctrl+Shift+T brings back the one closed last, and two can stand side by side.
- Mark players, staff and clubs as favourites with the star in their profile. The palette
  lists the favourites and what you opened lately, and the lists can show only them.
- **Current profile** in the top bar opens the player or member of staff whose profile is open in the
  game: leave it open there and press the button.
- **Ctrl+K** (**⌘K** on macOS) opens one search over players, staff, clubs and the app's
  commands. The tabs (Ctrl+1 to 7), the list's search (Ctrl+F), Edit (Ctrl+E), Apply (Ctrl+S)
  and Reload data (Ctrl+R) have shortcuts too, with ⌘ on macOS. **Keyboard shortcuts…** in the
  settings lists them and lets you change each.
- In Scouting, **Best XI** (in Squad depth) puts your players on the eleven places of the
  tactic you play, by how well each fits the place's two roles, with a second choice for each;
  Transfer advice then has a **Gain** column: how much the best XI would gain with that player.
  A player's Tactics tab lists his fit for every role of the lines he can play, and which
  attributes each role leans on.
- See each nation's men's and women's national team in the Clubs tab (its **National teams**
  switch), with the players the game lists for its senior team. On Windows and Apple silicon
  Macs, its profile also shows, read only, the year its federation was founded, the nation's
  continent and the federation's staff, team by team, each with their job in the national team,
  and its world ranking, with its points.
- Logos, flags and faces come from your graphics packs. Where a pack has none, the app shows the
  game's own: FM27 ships club logos, photos of players, flags and competition logos for the leagues
  it has licences for. Where neither has a picture, a club gets a badge in its own colours, read
  from the game, and a player a shirt in his club's colours with his squad number.
- See and sort player transfer values in the **Value** column, and filter by minimum or maximum
  value in your chosen currency.
- See wages per week, per month or per year, as in the game's own preferences: pick one under
  **Wages** in the settings. The lists, the filters, the profiles and every edit follow it.

![The player list and a player's profile](images/players.png)

## Edit a player or a member of staff

- Attributes, abilities, positions, personality, traits, reputation and more.
- Edit a value in its cell of the players' or the staff's list: double-click it (or F2), and
  the values you keep wait in a bar over the table until you apply or discard them.
- While you edit a player, the current ability his attributes and positions fit, as FM's own
  editors recommend one: one click puts it in, so raised attributes are not pulled back down by
  the game.
- The personality the game gives a player (Model Citizen, Determined...), beside the
  Personality title: it changes as you edit his values, so you see it before you apply.
- Contracts with their bonuses and clauses. One click extends a contract by five years.
- Rename a player: first, last, common and full name. The game keeps names in its saves, so a
  new name stays once you save.
- Change the date of birth of a player or a member of staff, your own manager too: the age
  follows the new date. In a mass edit, set one date for all or move each by whole years.
- Make your own manager unsackable, as the game's own No Sacking does: Unsackable, in the
  contract box of his profile, is a yes or no you tick while you edit him.

## Fix things in one click

- Heal injuries, lift bans, remove unhappiness, prevent retirement, raise morale and fitness,
  max out attributes, set captains, for one player or a whole team.
- Prevent the retirement the game plans for a member of staff, a manager included, from his
  profile. Staff have no trait to play on, so the game may plan one again later.
- **Team at its best** heals, inspires and refreshes a whole team and takes its cohesion and
  tactic to the top in one press. **Destroy**, after a question, does the other way round.
  One Undo takes either back.
- **Set tactics** sets how well every player of a team knows the tactic it plays to any
  percentage from 10 to 100, as weeks of training on it would, rather than all the way to the
  top.
- **Batch traits** gives every player of a team the traits you pick, or takes them away.
- **Recipes**: ready-made sets of changes for one player or one club, each shown value by value
  before anything is written and taken back with one Undo. Make a wonderkid (21 or younger),
  Injury-proof and Extend his career for a player; Make the club rich and Top facilities for a
  club. A recipe only ever raises a value to what it gives: one that is better already stays.
- A national team's squad has Team at its best, the other team actions and the freezes too.

## Freeze

Freeze a player's attributes, energy and match sharpness, a whole team's from its squad tab,
or a club's money. While the app runs, they do not go down, and the app freezes them again
when you connect to that save another time.

The app tells a career by its human managers and its save file, so a copy you keep as a test
save has its own freezes, development speeds and change history. A save file the app has not
seen starts with nothing frozen, and a notice offers to continue a career it knows there, one
you saved under another name, say. Where the game does not tell the file, the app asks before
it freezes anything again. **Career…** in the settings gives the career a name, marks it as a
test save, and has **Unfreeze all** and **All to normal** for the development speeds.

Boost for the match, the box after them in a squad tab, gives every attribute of every player
its best (20, and 1 for injury proneness and dirtiness) until the game's day changes, then puts
each back as it was, one the game changed meanwhile too. It is for one match day: the box can be
ticked only on a day the team plays a match (the editor reads the game's fixtures), and its hover
says when the team plays next. Keep the app open: closed, it leaves the boost in the game until
it connects again and puts it back. A value you write yourself during the boost stays yours.

## Transfers and staff moves

- Transfer, swap or release players, and sign free agents.
- Move staff between clubs in their own job or another (doctors, analysts and directors of
  football too), one by one or a club's whole staff at once, or sign staff who have no club.
- Assign staff to their club's youth or reserve teams, including as manager. The game refreshes its staff list on Continue.
- Arrange a transfer for the game to make on its next day (Windows, and Macs with Apple
  silicon): the game moves the player, pays the fee, and keeps the move in his career
  history, with this season's matches at his old club, as it does for its own transfers.
  The selling club can get a share of the next sale or a share of the profit on that sale,
  1% to 50%: one of the two, as the game pays only one. This is also how a player of a B team
  that the game keeps as a club of its own (Real Madrid Castilla) is moved.
- Arrange a loan the same way (Windows, and Macs with Apple silicon): until the day you pick,
  with the share of his wage the other club pays, a monthly fee and, if you like, an option
  to buy, which that club may take up when the loan ends; the game makes the loan the next
  day, in a transfer window or out of one, and his history shows it, as it does for its own.
  When he moved earlier in the season, the loan's preview names the club he left: in a transfer
  window the game may call off a loan to a third club in one season, but not one back there.

## Clubs, money and rules

- Edit a club's reputation and finances.
- Rename a stadium. The game takes stadium names from its database each time it loads a
  save, so the app gives the new name back whenever it does, while the app is open.
- See and change the prize money a club's league pays this season, by final position and per
  win, draw and loss, in the club's finances. The change is for every club in that league,
  until the game sets the next season up with its own amounts.
- See what a club took in and paid out, item by item as the game's Income and Expenditure
  pages list it (gate receipts, TV revenue, wages, tax...), for this month, last month, this
  season and last season, for any club with full finances, not only yours.
- See a club's rivals and how strong each rivalry is; the game lists those of 50 and up, from
  85 as fierce.
- Change a club's attendance and the least and most the game lets come, beside the stadium's
  capacities: a bigger stadium alone does not bring more fans in.
- See a club's sponsorship deals in its finances, read only: each deal by the name the game
  gives its kind, what it pays per season and in all, its term, and what a relegation changes.
- See the sell-on clauses the game keeps, read only, also from sales years ago: in a player's
  profile, with his contract clauses, which clubs get a share of his next fee and how much; in a
  club's finances, the shares it is owed and those its players carry, as the game's Finances >
  Clauses page lists them for your own club. The export has them too.
- Change how many substitutes a league can name and use in its matches.
- See and change a competition's squad rules in the Competitions tab: how many foreign
  players a squad may register, how many goalkeepers, how many players in all, and what a
  team may pick for a match, this season's and next season's apart. A change is kept in the
  save. UEFA's Champions, Europa and Conference League keep their rules in none, so the
  editor holds a change of them and writes it again each time it connects. Competitions the
  game gives no squad rules (Scotland's and Slovakia's top divisions, most cups) are listed
  too, and say so.
- Edit a national team's reputation.

## Follow a career

While the app is open, it notes every player's abilities, value and attributes once a week of
the game's time. A profile's **Development** tab draws them over time and
lists the attributes that changed. A note under his abilities, arrows beside the attributes
and a club's squad say who gained and who lost over the last year.

**Development speed** (+1, +2, +3 or +5 a month) makes players develop faster: while the app is
open, a player gains at least that much current ability a month, up to his potential. What the
game gives him counts towards it, and the game spreads the new ability over his attributes at
his next development step, about once a month. Set it for one player at the head of his
Development tab, for a whole team beside the freezing boxes of its squad tab, or for every player
of a nation in its national team's profile. In the Development tab, **Target** takes a current
ability and a date and sets the pace that gets him there, and the ability chart shows what the
game gave apart from what the app added. The app remembers it for the save.

## Mass edit, undo and export

- Mass edit many players or staff at once, with a preview: the rows you picked, the rows in
  view or all that match, or a club's whole staff from its Staff tab. It adds years to many
  contracts at once too.
- Undo any change: a notice offers it for a few seconds after a write, and the **Changes**
  view keeps the changes of each career. There, give a change a note, undo several at once,
  write an undone one again, and put marks in the history to undo back to.
- Keep the values of changes, or of a mass edit, as a **template**, and write it to another
  player or member of staff from the Ready-made actions menu of a profile.
- Export the player, staff or club list, with its search and filters, to CSV or JSON for a
  spreadsheet or your own tools: attributes, positions, personality, contracts, club finances
  and more, with the in-game date. Players come with their club's UID, which the club export has
  too, and players on loan with the club they belong to and the loan's last day.
- Export your own players from **My club**: the team shown or all the club's teams, its linked B
  team included, with the columns of the player list's export. They are picked by player, so a
  namesake club's players never slip in.

## Care with your save

- The app checks how it reads the game before it writes, and stays read-only on a version of
  FM27 it has not been checked with yet.
- It notices when the game loads a save or goes back to its main menu, and then changes
  nothing, freezes included, until you reload the data.

Even so: use it with offline, single-player saves, and back up your save before editing.

## Languages and updates

- English, Turkish, Spanish, German, French, Indonesian, Italian, Japanese, Korean, Brazilian
  and European Portuguese, Russian and Simplified Chinese.
- The app updates itself on Windows and macOS: one click downloads and installs a new
  version.
- **Appearance…** in the settings: the interface's scale (80% to 150%), compact, normal or
  comfortable rows, the colours and limits of the attribute bands, an accent colour taken
  from your club's logo, and the dynamic club theme, which shows a club's own colours in its
  profile and its players'. Six themes: System, Light, Dark, Navy, Black and High contrast.
