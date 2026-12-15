# The file a save is in

Read on FM 27.2.0 (Game Pass 0.9.2667.0, Windows), 2026-12-15, with a save loaded from the documents folder. Only
read: no save was made or loaded for this, so what the game does to the path when it saves under another name, or
loads another save, is not seen yet.

## Why

Two copies of a career have the same clubs, people and human managers. The editor told careers apart by the
storefront and the UIDs of the human managers, so a copy kept as a test save shared the frozen values, development
speeds and history of the career it was copied from (#350). Nothing the editor reads of the save itself differs
between the two. The file they are in does.

## Where the game keeps it

The game holds the path of the save's file as one of its own strings, with forward slashes:

```
C:/Users/<user>/Documents/Sports Interactive/Football Manager 27/games/<name>.fm
```

A string of the game's is laid out as everywhere else: a capacity, a word that was `0x2BC` here, the count of
holders, the length, then the text and a zero. What points at one points at its length.

```
-0x0C  u32  capacity (0x5F for a text of 0x56 bytes)
-0x08  u32  0x2BC
-0x04  u32  holders
+0x00  u32  length in bytes
+0x04       the text, UTF-8, then 0
```

The path was there twice, as two strings of the same text, held once and three times. What holds them are slots of
the interface's own tables of values, pairs of a pointer to a type and a value:

```
0x2bc434d7628  ->  <the string>      a text
0x2bc434d75c8  ->  4                 a number
0x2bc434d7658  ->  <an object>
```

Nothing in `game_plugin.dll` points at those tables from a fixed place that was found, and the game's own object
(`game_plugin.dll+0x545F8B8` on this build) holds only two strings, the version and the leagues picked. So there is
no chain of pointers to follow.

The name without its folder and `.fm` is also there as UTF-16, seven times, as strings of the interface's managed
side.

## How the editor finds it

By what it is. In all of the game's memory (5 GB) `.fm` followed by a zero came up eight times. Two of them were
strings of the game's with the right length before them: the two copies of the path. The other six were the ends of
other texts and of file names in the plugin's data.

`Session::save_file` (`save_file.rs`) makes one pass over the game's data, as the pass for objects by class does,
and takes each text that ends in `.fm` and a zero, has its own length just before it, at least one holder before
that, and a slash in it. It took 0.6 s here. Where it finds no such text, or the paths of more than one save, it says
that it does not know the file, and the app asks the user instead of guessing.

The probe prints it: `fmlibre-probe save-file`.

## What tells two saves apart

The folder and the name, whatever the case and the slashes. The game adds ` (v02)`, ` (v03)` to the copies it keeps
of a save as it saves over and over (rolling saves), sometimes more than once (`<name> (v03) (v02).fm` was among
the saves seen): those marks are left out, so the copies of one save are one save.

## Not known yet

- Whether the path follows Save As at once, and what the game holds after its Load game list was open, which
  lists every save. More than one live path makes the editor ask.
- A new game that has not been saved: no path is expected, and the editor asks.
- Steam on Windows, and a save kept in the Game Pass cloud, whose saves are containers and not files in the
  documents folder.

## macOS

Read on FM 27.2.0 (Steam build 27154886, Apple silicon), 2026-12-15. The game holds the path the same way, as one of
its strings with the length before the text, and `Session::save_file` finds it as it is (0.4 s, 40,316 players):

```
/Users/<user>/Library/Application Support/Sports Interactive/Football Manager 27/games/<name>.fm
```

A name with letters outside ASCII is held as UTF-8 and read whole.
