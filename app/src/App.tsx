import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { call, inTauri } from "./api";
import { updateClubAccent } from "./appearance";
import { updateClubColours } from "./clubColours";
import { BridgeSetup } from "./BridgeSetup";
import { useCareer } from "./career";
import { CareerNotice } from "./CareerNotice";
import { ChangesView, useChangeFilter, useChangeLog } from "./ChangesView";
import { CommandPalette, Keys, SearchIcon, type Command, type Found, type FoundKind } from "./CommandPalette";
import { CompatibilityNotice } from "./CompatibilityNotice";
import { recipeCommand, recipesOnShow } from "./RecipeMenu";
import { CopyDiagnostics } from "./CopyDiagnostics";
import { clubsByUid, redoChange, undoChange, undoChanges } from "./editing";
import { forgetFieldTables } from "./fieldTables";
import { describeError, describeGame, formatDate } from "./format";
import { FrozenNotice, NOTHING_REFROZEN, useBoostsOver } from "./FrozenNotice";
import { useGraphicsNotes } from "./GraphicsStatus";
import { loadKept } from "./kept";
import { SettingsMenu } from "./SettingsMenu";
import {
  appText,
  careerText,
  changesText,
  clubListText,
  editText,
  competitionsText,
  nationalText,
  homeText,
  openProfilesText,
  paletteText,
  playerListText,
  scoutingText,
  staffListText,
  updateText,
  whatsNewText,
} from "./labels";
import { profileTabsOnShow, type ListRequest } from "./ListBrowser";
import { useMastheadFit } from "./mastheadFit";
import { MiniProfiles } from "./MiniProfile";
import { ClubOpener, type OpenClub } from "./Picture";
import { PlayerBrowser } from "./PlayerBrowser";
import { PlayerDialog } from "./PlayerProfile";
import { StaffDialog } from "./StaffProfile";
import { restored, useSnapshot } from "./restore";
import { SaveChangedNotice, useSaveChanged } from "./SaveChangedNotice";
import { SkeletonWorkspace } from "./Skeleton";
import { MyClub } from "./MyClub";
import {
  isWebViewShortcut,
  matches,
  SHORTCUTS,
  useShortcutsVersion,
  viewShortcut,
  withShortcut,
} from "./shortcuts";
import { StarRequest, useStarRequest } from "./StarRequest";
import { readTeams, TeamsSwitch, type Teams } from "./TeamsSwitch";
import { Tips } from "./Tips";
import type {
  BridgeInfo,
  CareerOpened,
  ClubSummary,
  ConnectionInfo,
  Detection,
  LoggedChange,
  PlayerSummary,
  Refrozen,
  ReloadInfo,
  StaffSummary,
} from "./types";
import { useUpdateCheck } from "./update";
import { UpdateCheck, UpdateNotice } from "./UpdateNotice";
import { ComparisonContext, useComparison } from "./useComparison";
import { modalOpen, topModal } from "./useModal";
import { askToLeave, EditorContext, profileOnTop } from "./useProfileEditing";
import { useWhatsNew } from "./whatsNew";
import { WhatsNewDialog } from "./WhatsNewDialog";
import "./App.css";

// The views behind the tabs that are not where the app opens: each is a file of its own, loaded when its tab is first
// shown.
const StaffBrowser = lazy(() => import("./StaffBrowser").then((file) => ({ default: file.StaffBrowser })));
const ClubBrowser = lazy(() => import("./ClubBrowser").then((file) => ({ default: file.ClubBrowser })));
const NationalBrowser = lazy(() => import("./NationalBrowser").then((file) => ({ default: file.NationalBrowser })));
const CompetitionBrowser = lazy(() =>
  import("./CompetitionBrowser").then((file) => ({ default: file.CompetitionBrowser })),
);
const ScoutingBrowser = lazy(() => import("./ScoutingBrowser").then((file) => ({ default: file.ScoutingBrowser })));

type View = "home" | "players" | "staff" | "clubs" | "competitions" | "scouting" | "changes";

/** A view that stays once it was shown: a list, which then keeps its search and selection while another is shown. */
type Pane = Exclude<View, "home" | "changes"> | "nationals";

// The national teams are listed in the Clubs tab, behind its switch (see `TeamsSwitch`), not in a tab of their own.
const VIEWS: { id: View; label: string }[] = [
  { id: "home", label: homeText.nav },
  { id: "players", label: playerListText.nav },
  { id: "staff", label: staffListText.nav },
  { id: "clubs", label: clubListText.nav },
  { id: "competitions", label: competitionsText.nav },
  { id: "scouting", label: scoutingText.nav },
  { id: "changes", label: changesText.nav },
];

/** The names of the tabs, in their order, as the Keyboard shortcuts dialog lists them. */
const VIEW_LABELS = VIEWS.map(({ label }) => label);

/** The list each kind of thing the command palette finds is in. */
const VIEW_OF: Record<FoundKind, View> = { player: "players", staff: "staff", club: "clubs" };

type CurrentPerson = Extract<Found, { kind: "player" | "staff" }>;

/** What the command palette asks of one of the lists: someone's profile, or a search (see `ListRequest`). */
type Request =
  | { kind: "player"; ask: ListRequest<PlayerSummary> }
  | { kind: "staff"; ask: ListRequest<StaffSummary> }
  | { kind: "club"; ask: ListRequest<ClubSummary> };

/** The request that opens the profile of what the palette found. */
function profileRequest(found: Found): Request {
  switch (found.kind) {
    case "player":
      return { kind: "player", ask: { row: found.row } };
    case "staff":
      return { kind: "staff", ask: { row: found.row } };
    case "club":
      return { kind: "club", ask: { row: found.row } };
  }
}

/** Puts the caret in the search box of the list on show, with its text selected. */
function focusListSearch(): void {
  const box = document.querySelector<HTMLInputElement>(".views > .workspace:not(.inactive) .toolbar .search input");
  box?.focus();
  box?.select();
}

/** The view the window was in before the language was switched; the first one when there was no such switch. */
const readView = (value: unknown): View => VIEWS.find(({ id }) => id === value)?.id ?? "home";

/** How long the notice of what was just written stays, and how soon after a write its changes must be in the log. */
const WRITTEN_SHOWN_MS = 6000;
const WRITTEN_WITHIN_MS = 4000;

interface WrittenNoticeProps {
  /** How many changes were written. */
  count: number;
  onUndo: () => void;
  onGone: () => void;
}

/**
 * What was just written, with the button that takes it back, at the foot of the window for a few seconds: longer while
 * the pointer is on it or the keys are in it. For changes made on their own; a mass edit says what it did where it was
 * started, with an Undo of its own.
 */
function WrittenNotice({ count, onUndo, onGone }: WrittenNoticeProps) {
  const [held, setHeld] = useState(false);
  useEffect(() => {
    if (held) {
      return;
    }
    const timer = window.setTimeout(onGone, WRITTEN_SHOWN_MS);
    return () => window.clearTimeout(timer);
  }, [held, onGone]);

  return (
    <div
      className="written-notice"
      role="status"
      onMouseEnter={() => setHeld(true)}
      onMouseLeave={() => setHeld(false)}
      onFocus={() => setHeld(true)}
      onBlur={() => setHeld(false)}
    >
      <span>{editText.applied(count)}</span>
      <button type="button" onClick={onUndo}>
        {changesText.undo}
      </button>
    </div>
  );
}

/** The app's mark, as on its icon: FML over FM's four bands. */
function BrandMark() {
  return (
    <span className="brand" title="FMLibreEditor">
      <span className="brand-word" aria-hidden="true">
        FML
      </span>
      <span className="brand-bands" aria-hidden="true">
        <span />
        <span />
        <span />
        <span />
      </span>
      <span className="sr-only">FMLibreEditor</span>
    </span>
  );
}

function App() {
  const [detection, setDetection] = useState<Detection | null>(null);
  const [connection, setConnection] = useState<ConnectionInfo | null>(null);
  // False until the app has asked whether it is connected already (see the effect below): the connect panel would
  // flash up for a moment after the window was reloaded to change the language.
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dataVersion, setDataVersion] = useState(0);
  // What connecting froze again of what was frozen in the save before, until the notice that says so is dismissed.
  const [refrozen, setRefrozen] = useState<Refrozen | null>(null);
  // How often the game was read whole: on connecting and on Reload data, not after each edit. A career notice put
  // aside shows again after the next one.
  const [readings, setReadings] = useState(0);
  const [view, setView] = useState<View>(() => restored("view", readView));
  useSnapshot("view", () => view);
  // Which teams the Clubs tab lists: the clubs, or the nations' national teams.
  const [teams, setTeams] = useState<Teams>(() => restored("teams", readTeams));
  useSnapshot("teams", () => teams);
  // Whether the view on show is one that was asked for: a tab, a shortcut, the palette, or the view the window was in
  // before the language was switched. Until then the app is where it opened, on My club, and goes to the players
  // instead when the save has no club for that page (see `MyClub`).
  const viewChosen = useRef(restored("view", (value) => value !== undefined));
  // The lists shown since the app connected. A list is built when its tab is first shown, not when the app connects:
  // building all six then meant six searches and their rows before anything was asked for.
  const pane: Pane | null = view === "home" || view === "changes" ? null : view === "clubs" ? teams : view;
  const [shown, setShown] = useState<ReadonlySet<Pane>>(() => new Set());
  const connected = connection !== null;
  useEffect(() => {
    if (!connected) {
      setShown((old) => (old.size === 0 ? old : new Set()));
    } else if (pane !== null) {
      setShown((old) => (old.has(pane) ? old : new Set(old).add(pane)));
    }
  }, [connected, pane]);
  const built = (id: Pane) => pane === id || shown.has(id);
  // The accent from the club's logo, where the Appearance dialog asks for it: the user's club may have changed when the
  // game is read again.
  useEffect(() => updateClubAccent(connected), [connected, readings]);
  // The colours of the clubs, for the shirts, the badges and the dynamic club theme: read with the game.
  useEffect(() => updateClubColours(connected), [connected, readings]);
  // What a lazily loaded list shows while its code is loaded: the skeleton of a list if its tab is on show.
  const loadingList = (id: Pane) =>
    pane === id ? (
      <div className="workspace">
        <SkeletonWorkspace />
      </div>
    ) : null;
  // The players picked for a comparison: in the player list's profiles and in those opened from a club's squad.
  const comparison = useComparison();
  const { log, error: logError, reload: reloadLog } = useChangeLog();
  // The search and the filters of the Changes view stay when another view is shown, as a list's search does.
  const [changeFilter, setChangeFilter] = useChangeFilter();
  // The Changes tab counts what this connection wrote: the earlier changes of the history are not news.
  const sessionChanges = log.filter((change) => !change.earlier).length;
  // The masthead stands closer when it would not fit: the count after the Changes tab, the game's date and Reload in
  // place of Refresh widen it.
  const masthead = useRef<HTMLElement>(null);
  useMastheadFit(masthead, [sessionChanges, connection !== null, connection?.gameDate]);
  const update = useUpdateCheck();
  // What this version brings: told once after an update, and again from the foot of the window or the palette.
  const whatsNew = useWhatsNew(update.current);
  // The note that asks for a star on GitHub, once: it waits for a connection, and for an update or what's new to be told.
  const starRequest = useStarRequest(connection !== null && update.notice === null && whatsNew.shown === null);
  // Whether Check for updates was pressed: only then does the foot of the window say what was found.
  const [askedUpdate, setAskedUpdate] = useState(false);
  // Whether the game has loaded a save, or gone back to its main menu, since the data was read.
  const saveChanged = useSaveChanged(connection !== null, dataVersion);
  // The career the game has loaded: its name and test mark, and whether what was frozen in it waits for the user.
  const { career, set: setCareer, reload: reloadCareer } = useCareer(connection !== null, dataVersion);
  // The career's favourites and the profiles it opened last: asked when the app connects and when the game is read
  // again, which may have found another career.
  useEffect(() => {
    if (connected) {
      void loadKept();
    }
  }, [connected, readings]);
  // The command palette: whether it is up, what had focus before it, and what it last asked of a list.
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [currentPerson, setCurrentPerson] = useState<CurrentPerson | null>(null);
  const currentPersonButton = useRef<HTMLButtonElement>(null);
  const focusBefore = useRef<Element | null>(null);
  const [request, setRequest] = useState<Request | null>(null);
  // The keys the user gave the shortcuts: the hover texts and the palette are drawn again when they change.
  useShortcutsVersion();

  const run = useCallback(async (label: string, task: () => Promise<void>) => {
    setBusy(label);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(null);
    }
  }, []);

  const detect = useCallback(
    () => run(appText.detecting, async () => setDetection(await call<Detection>("detect_game"))),
    [run],
  );

  const connect = () =>
    run(appText.connecting, async () => {
      const { refrozen: again, ...connected } = await call<ConnectionInfo>("connect");
      // A new connection lists the history of the career the game has loaded, and its field tables may differ. Its
      // lists start afresh, with no one picked for a comparison.
      forgetFieldTables();
      comparison.clear();
      setConnection(connected);
      void reloadLog();
      setRefrozen(again ?? null);
      setDataVersion((v) => v + 1);
      setReadings((r) => r + 1);
    });

  const reload = () =>
    run(appText.reloading, async () => {
      try {
        const { refrozen: again, ...reloaded } = await call<ReloadInfo>("reload");
        // The game's date, which birth dates end at, may have moved on, and another save has nations and cities of its own.
        forgetFieldTables();
        setConnection((c) => c && { ...c, ...reloaded });
        // Reading the game again may have found another career, whose history replaces the list.
        void reloadLog();
        if (again) {
          setRefrozen(again);
        }
        setDataVersion((v) => v + 1);
        setReadings((r) => r + 1);
      } catch (e) {
        // The Rust side drops the connection when reading fails (e.g. the game was closed).
        setConnection(null);
        void detect();
        throw e;
      }
    });

  // At startup: the Rust side keeps its connection, lists and change log when the window is reloaded (that is how a
  // change of language keeps the connection), so the app first asks for the connection it may have already. With
  // one, it shows the connected app right away, without reading the game again; without one, it looks for the game.
  useEffect(() => {
    let cancelled = false;
    const start = async () => {
      let current: ConnectionInfo | null = null;
      try {
        current = await call<ConnectionInfo | null>("current_connection");
      } catch {
        // Not knowing is no reason to stop: looking for the game says what is wrong, if anything is.
      }
      if (cancelled) {
        return;
      }
      if (current) {
        setConnection(current);
        setDataVersion((v) => v + 1);
        void reloadLog();
      } else {
        void detect();
      }
      setChecked(true);
    };
    void start();
    return () => {
      cancelled = true;
    };
  }, [detect, reloadLog]);

  // Changes were written or undone: the lists and the open profile read the game again, and so does the log.
  // The lists keep their search, filters, sort and selection when they do.
  const wroteAt = useRef(0);
  const edited = useCallback(() => {
    wroteAt.current = Date.now();
    setDataVersion((v) => v + 1);
    void reloadLog();
  }, [reloadLog]);

  // What was just written, for the notice that offers to undo it (see `WrittenNotice`): the changes the log has
  // that it did not have before a write, made on their own and still to be undone. Not in the Changes view, where
  // each has its Undo beside it.
  const [written, setWritten] = useState<number[] | null>(null);
  const loggedBefore = useRef<ReadonlySet<number> | null>(null);
  const viewNow = useRef(view);
  viewNow.current = view;
  useEffect(() => {
    const before = loggedBefore.current;
    loggedBefore.current = new Set(log.map((change) => change.id));
    if (before === null || Date.now() - wroteAt.current > WRITTEN_WITHIN_MS) {
      return;
    }
    const fresh = log
      .filter(
        (change) =>
          !before.has(change.id) &&
          !change.earlier &&
          change.batch === null &&
          change.undoneAt === null &&
          change.undoable,
      )
      .map((change) => change.id);
    if (fresh.length > 0 && viewNow.current !== "changes") {
      setWritten(fresh);
    }
  }, [log]);
  const forgetWritten = useCallback(() => setWritten(null), []);

  // What Undo the last change and Redo take, from the palette or the keys while the Changes view is on show: the newest
  // change of this session that can be undone (one made on its own, not part of a mass edit), and the change undone
  // most recently that can be written again.
  const lastUndoable = log.find(
    (change) => !change.earlier && change.undoneAt === null && change.undoable && change.batch === null,
  );
  const lastRedoable = log.reduce<LoggedChange | undefined>(
    (latest, change) =>
      change.redoable && change.undoneAt !== null && (latest === undefined || change.undoneAt > (latest.undoneAt ?? 0))
        ? change
        : latest,
    undefined,
  );
  // One undo or redo from here at a time: a key held down repeats.
  const stepping = useRef(false);
  const step = async (task: () => Promise<unknown>) => {
    if (stepping.current) {
      return;
    }
    stepping.current = true;
    setError(null);
    try {
      await task();
      edited();
    } catch (e) {
      setError(describeError(e));
      void reloadLog();
    } finally {
      stepping.current = false;
    }
  };
  const undoLast = () => {
    if (lastUndoable) {
      void step(() => undoChange(lastUndoable.id));
    }
  };
  // Undo of the notice: the changes it told of go, and what could not be undone is said where errors are.
  const undoWritten = () => {
    const ids = written;
    setWritten(null);
    if (ids !== null) {
      void step(async () => {
        const done = await undoChanges(ids);
        if (done.failed.length > 0) {
          throw done.failed[0].error;
        }
      });
    }
  };
  const redoLast = () => {
    if (lastRedoable) {
      void step(() => redoChange(lastRedoable.id));
    }
  };

  // A boost for the match that the app put back, the game having moved on from its day: the notice says whose, and the
  // lists and the open profile read the game again.
  const boostsOver = useCallback(
    (names: string[]) => {
      setRefrozen((shown) => ({ ...(shown ?? NOTHING_REFROZEN), putBack: [...(shown?.putBack ?? []), ...names] }));
      edited();
    },
    [edited],
  );
  useBoostsOver(connection !== null, boostsOver);

  // A career turned on or continued from the career notice: what was frozen again in it is listed as on connecting,
  // and the lists, the open profile and the change log (another career's history, maybe) read again.
  const careerOpened = (opened: CareerOpened) => {
    setCareer(opened.career);
    setRefrozen(opened.refrozen ?? null);
    edited();
    // The favourites and the profiles opened last are the career's: they come with it.
    void loadKept();
  };

  // Freezes or speeds cleared from the frozen notice: the career's counts change, and the game is held differently.
  const careerCleared = () => {
    reloadCareer();
    edited();
  };

  // A version of the game the editor has no profile for is read-only until editing it is allowed.
  const allowEditing = async () => {
    setError(null);
    try {
      setConnection(await call<ConnectionInfo>("allow_editing"));
    } catch (e) {
      setError(describeError(e));
    }
  };

  const checkUpdates = () => {
    setAskedUpdate(true);
    update.check();
  };

  const editable = connection?.editable ?? false;
  // The note on applying edits, the colophon's first: whole in its hover too, should a window ever be too narrow for it.
  // While nothing can be edited, it is also the hover of what that turns off.
  const note = !connection
    ? appText.noteNotConnected
    : editable
      ? appText.noteEditable
      : connection.writable
        ? appText.noteUnknownBuild
        : appText.noteReadOnly;
  // The status bar's note: what was read, what the pictures come from, and the advice on applying edits. What keeps
  // the game from being edited is said in the bar itself.
  const graphicsNotes = useGraphicsNotes(connection?.game.pid ?? null);
  const statusNote = [
    ...(connection
      ? [
          // Which game and which build of it: said here, and in the bar itself only while the career has no name.
          describeGame(connection.game),
          [
            playerListText.count(connection.players),
            staffListText.count(connection.staff),
            clubListText.count(connection.clubs),
          ].join(" · "),
        ]
      : []),
    ...graphicsNotes,
    ...(connection && !editable ? [] : [note]),
  ].join("\n");
  const arrangesTransfers = connection?.arrangesTransfers ?? false;
  const arrangesLoans = connection?.arrangesLoans ?? false;
  const arrangesSellOn = connection?.arrangesSellOn ?? false;
  const arrangesProfitShare = connection?.arrangesProfitShare ?? false;
  const editor = useMemo(
    () => ({
      editable,
      readOnlyNote: note,
      arrangesTransfers,
      arrangesLoans,
      arrangesSellOn,
      arrangesProfitShare,
      onEdited: edited,
    }),
    [editable, note, arrangesTransfers, arrangesLoans, arrangesSellOn, arrangesProfitShare, edited],
  );

  // With edits pending in the open profile, leaving for another view asks first.
  const show = (id: View) => {
    viewChosen.current = true;
    if (id !== view) {
      askToLeave(() => setView(id));
    }
  };

  // The Clubs tab's switch between the clubs and the national teams: like another tab, it asks first while edits are
  // pending in the open profile.
  const showTeams = (next: Teams) => {
    viewChosen.current = true;
    if (next !== teams || view !== "clubs") {
      askToLeave(() => {
        setView("clubs");
        setTeams(next);
      });
    }
  };
  // The same element while the choice is the same, so that the lists it is given to are not drawn again for it; it
  // calls the `showTeams` of the last draw.
  const latestShowTeams = useRef(showTeams);
  useLayoutEffect(() => {
    latestShowTeams.current = showTeams;
  });
  const teamsSwitch = useMemo(
    () => <TeamsSwitch teams={teams} onChange={(next) => latestShowTeams.current(next)} />,
    [teams],
  );

  // A club's profile, opened from My club: the Clubs tab shows it.
  const openClub = (club: ClubSummary) => {
    viewChosen.current = true;
    setView("clubs");
    setTeams("clubs");
    setRequest({ kind: "club", ask: { row: club } });
  };

  // A club's logo that opens the club (see `ClubLogo`): its row is asked for, and the Clubs tab shows it as `openClub`
  // does. Edits pending in the open profile ask first. The same function on every draw, so that the lists are not
  // drawn again for it; it calls the `openClub` of the last draw.
  const latestOpenClub = useRef(openClub);
  useLayoutEffect(() => {
    latestOpenClub.current = openClub;
  });
  const clubOpener = useCallback<OpenClub>(
    (uid, before) =>
      askToLeave(() => {
        clubsByUid([uid]).then(
          ([club]) => {
            if (club) {
              before?.();
              latestOpenClub.current(club);
            }
          },
          (e) => setError(describeError(e)),
        );
      }),
    [],
  );

  // Under a dialog the palette stays shut: the dialog has the keys.
  const openPalette = () => {
    if (!paletteOpen && !modalOpen()) {
      focusBefore.current = document.activeElement;
      setPaletteOpen(true);
    }
  };

  // Closes the palette at once, gives focus back to what had it, and only then runs `then`: what that does (another
  // view, a search box) may take focus from there.
  const closePalette = (then?: () => void) => {
    flushSync(() => setPaletteOpen(false));
    const before = focusBefore.current;
    focusBefore.current = null;
    if (before instanceof HTMLElement && before.isConnected) {
      before.focus();
    }
    then?.();
  };

  // The palette found someone: the list they are in shows their profile. Edits pending in the open profile ask first.
  const openFound = (found: Found) =>
    closePalette(() =>
      askToLeave(() => {
        viewChosen.current = true;
        setView(VIEW_OF[found.kind]);
        if (found.kind === "club") {
          setTeams("clubs");
        }
        setRequest(profileRequest(found));
      }),
    );

  // The palette's line that shows all of a list's matches: the list searches for what was typed in the palette.
  const showAll = (kind: FoundKind, query: string) =>
    closePalette(() =>
      askToLeave(() => {
        viewChosen.current = true;
        setView(VIEW_OF[kind]);
        if (kind === "club") {
          setTeams("clubs");
        }
        setRequest({ kind, ask: { query } });
      }),
    );

  const game = detection?.games[0];
  const idle = busy === null;
  const openCurrentPerson = () => {
    if (!idle || modalOpen() || saveChanged) {
      return;
    }
    askToLeave(() => {
      void run(appText.currentPerson + "…", async () => {
        const person = await call<CurrentPerson | null>("current_person");
        if (!person) {
          setError(appText.noCurrentPerson);
        } else if (!modalOpen()) {
          setCurrentPerson(person);
        }
      });
    });
  };
  const closeCurrentPerson = () => {
    flushSync(() => setCurrentPerson(null));
    currentPersonButton.current?.focus();
  };
  const searchable =
    connection !== null &&
    (view === "players" || view === "staff" || view === "clubs" || view === "competitions" || view === "changes");

  // What the palette lists, read when it opens: the commands of the profile on show, then the lists, then the rest.
  const commands: Command[] = [];
  if (paletteOpen) {
    const profile = profileOnTop();
    if (profile?.canApply) {
      commands.push({ id: "apply", label: paletteText.applyChanges, shortcut: SHORTCUTS.apply, run: profile.apply });
    }
    if (profile?.canEdit()) {
      commands.push({
        id: "edit",
        label: profile.editing ? paletteText.doneEditing : paletteText.editProfile,
        shortcut: SHORTCUTS.edit,
        run: profile.toggleEdit,
      });
    }
    // The profile closed last in the list on show, opened again in a tab of its own.
    const openTabs = profileTabsOnShow();
    if (openTabs?.canReopen()) {
      commands.push({
        id: "reopen",
        label: openProfilesText.reopen,
        shortcut: SHORTCUTS.reopen,
        run: openTabs.reopen,
      });
    }
    // The recipes of the player or the club on show, as its Recipes button offers them: found by typing, not listed.
    const recipes = recipesOnShow();
    recipes?.keys.forEach((key) =>
      commands.push({ id: `recipe-${key}`, label: recipeCommand(key), typedOnly: true, run: () => recipes.open(key) }),
    );
    VIEWS.forEach(({ id, label }, index) =>
      commands.push({
        id: `view-${id}`,
        label: paletteText.goTo(label),
        shortcut: viewShortcut(index),
        run: () => show(id),
      }),
    );
    // The national teams have no tab of their own: the Clubs tab lists them behind its switch.
    commands.push({
      id: "view-nationals",
      label: paletteText.goTo(nationalText.nav),
      run: () => showTeams("nationals"),
    });
    // Undo and Redo show the Changes view first, where what they did is seen.
    const inChanges = (then: () => void) => () => {
      viewChosen.current = true;
      askToLeave(() => {
        setView("changes");
        then();
      });
    };
    if (connection && lastUndoable) {
      commands.push({
        id: "undo-last",
        label: paletteText.undoLast,
        shortcut: SHORTCUTS.undo,
        run: inChanges(undoLast),
      });
    }
    if (connection && lastRedoable) {
      commands.push({ id: "redo", label: paletteText.redo, shortcut: SHORTCUTS.redo, run: inChanges(redoLast) });
    }
    if (searchable) {
      commands.push({ id: "find", label: paletteText.searchList, shortcut: SHORTCUTS.find, run: focusListSearch });
    }
    if (idle && connection) {
      commands.push({ id: "reload", label: appText.reload, shortcut: SHORTCUTS.reload, run: () => void reload() });
    } else if (idle) {
      if (game?.info && game.pluginLoaded) {
        commands.push({ id: "connect", label: appText.connect.button, run: () => void connect() });
      }
      commands.push({ id: "refresh", label: appText.refresh, shortcut: SHORTCUTS.reload, run: () => void detect() });
    }
    if (update.current) {
      commands.push({ id: "updates", label: updateText.check, run: checkUpdates });
    }
    if (whatsNew.available) {
      commands.push({ id: "whats-new", label: whatsNewText.command, run: whatsNew.show });
    }
  }

  // The keyboard shortcuts. A dialog that is up has the keys to itself, but for a profile opened as one: Edit and
  // Apply are its own. A shortcut that does something here keeps the key from the web view, which would search the
  // page, load it again or save it.
  const onShortcut = (event: KeyboardEvent) => {
    if (event.defaultPrevented || event.isComposing) {
      return;
    }
    if (matches(event, SHORTCUTS.palette)) {
      event.preventDefault();
      if (paletteOpen) {
        closePalette();
      } else {
        openPalette();
      }
      return;
    }
    if (isWebViewShortcut(event) || matches(event, SHORTCUTS.apply) || matches(event, SHORTCUTS.reload)) {
      // Never the web view's own, whatever is up and whatever keys the user gave the shortcuts: searching the page,
      // printing it, saving it, or loading it again.
      event.preventDefault();
    }
    if (paletteOpen) {
      return;
    }
    const profile = profileOnTop();
    if (profile && (!modalOpen() || topModal() === profile.box())) {
      if (matches(event, SHORTCUTS.edit) && profile.canEdit()) {
        event.preventDefault();
        profile.toggleEdit();
        return;
      }
      if (matches(event, SHORTCUTS.apply) && profile.canApply) {
        profile.apply();
        return;
      }
    }
    if (modalOpen()) {
      return;
    }
    // The profile closed last in the list on show, opened again.
    if (matches(event, SHORTCUTS.reopen)) {
      const openTabs = profileTabsOnShow();
      if (openTabs?.canReopen()) {
        event.preventDefault();
        openTabs.reopen();
      }
      return;
    }
    // Undo and Redo of the Changes view, but where a box takes the keys for its own text.
    const typing = document.activeElement?.matches("input, select, textarea") ?? false;
    if (view === "changes" && connection && !typing) {
      if (matches(event, SHORTCUTS.undo)) {
        event.preventDefault();
        undoLast();
        return;
      }
      if (matches(event, SHORTCUTS.redo) || matches(event, SHORTCUTS.redoOther)) {
        event.preventDefault();
        redoLast();
        return;
      }
    }
    const tab = VIEWS.findIndex((_, index) => matches(event, viewShortcut(index)));
    if (tab >= 0) {
      event.preventDefault();
      show(VIEWS[tab].id);
    } else if (matches(event, SHORTCUTS.reload)) {
      if (idle) {
        void (connection ? reload() : detect());
      }
    } else if (matches(event, SHORTCUTS.find) && searchable) {
      event.preventDefault();
      focusListSearch();
    }
  };
  // The listener is put up once, and calls the handler of the last render.
  const latestShortcut = useRef(onShortcut);
  useLayoutEffect(() => {
    latestShortcut.current = onShortcut;
  });
  useEffect(() => {
    const listener = (event: KeyboardEvent) => latestShortcut.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  return (
    <div className="app">
      <header className="masthead" ref={masthead}>
        <BrandMark />
        <nav className="tabs">
          {VIEWS.map(({ id, label }, index) => (
            <button
              key={id}
              type="button"
              className={id === view ? "tab active" : "tab"}
              aria-current={id === view ? "page" : undefined}
              title={withShortcut(label, viewShortcut(index))}
              onClick={() => show(id)}
            >
              {label}
              {id === "changes" && sessionChanges > 0 && <small>{sessionChanges}</small>}
            </button>
          ))}
        </nav>
        <div className="masthead-side">
          {busy && <span className="busy">{busy}</span>}
          {connection?.readsCurrentPerson && (
            <button
              ref={currentPersonButton}
              type="button"
              className="current-person"
              aria-haspopup="dialog"
              aria-label={appText.currentPerson}
              title={appText.currentPerson}
              disabled={!idle || saveChanged}
              onClick={openCurrentPerson}
            >
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true">
                <path d="M2 7V2h5m6 0h5v5M2 13v5h5m6 0h5v-5" />
                <circle cx="10" cy="7" r="2.5" />
                <path d="M5 15a5 4 0 0 1 10 0" />
              </svg>
              <span>{appText.currentPerson}</span>
            </button>
          )}
          <button
            type="button"
            className="palette-open"
            aria-haspopup="dialog"
            title={withShortcut(paletteText.title, SHORTCUTS.palette)}
            onClick={openPalette}
          >
            <SearchIcon />
            <span className="palette-open-label">{paletteText.button}</span>
            <Keys shortcut={SHORTCUTS.palette} />
          </button>
          {connection &&
            (connection.gameDate ? (
              <span className="game-date">{formatDate(connection.gameDate)}</span>
            ) : (
              <span className="game-date missing" data-tip={appText.noDateTitle}>
                {appText.noDate}
              </span>
            ))}
          {connection ? (
            <button
              className="reload-data"
              aria-label={appText.reload}
              onClick={reload}
              disabled={!idle}
              title={withShortcut(appText.reload, SHORTCUTS.reload)}
            >
              {/* On show only in the narrowest masthead, in place of the words (see mastheadFit.ts). */}
              <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M16.1 12.2a6.5 6.5 0 1 1-1.5-6.8l1.9 2.1m0-4v4h-4" />
              </svg>
              <span>{appText.reload}</span>
            </button>
          ) : (
            <button onClick={detect} disabled={!idle} title={withShortcut(appText.refresh, SHORTCUTS.reload)}>
              {appText.refresh}
            </button>
          )}
          <SettingsMenu
            busy={busy !== null}
            career={connection ? career : null}
            onCareer={setCareer}
            onCareerChanged={edited}
            views={VIEW_LABELS}
          />
        </div>
      </header>

      <div className="main">
        {update.notice && (
          <UpdateNotice
            release={update.notice}
            current={update.current}
            selfUpdate={update.selfUpdate}
            onLater={update.later}
          />
        )}
        {connection && (
          <CompatibilityNotice
            connection={connection}
            busy={busy !== null}
            onAllow={allowEditing}
            onCheckUpdates={checkUpdates}
          />
        )}
        {connection && saveChanged && <SaveChangedNotice busy={busy !== null} onReload={reload} />}
        {connection && career && <CareerNotice career={career} version={readings} onOpened={careerOpened} />}
        {connection && refrozen && (
          <FrozenNotice refrozen={refrozen} onDismiss={() => setRefrozen(null)} onCleared={careerCleared} />
        )}
        {error && <div className="banner">{error}</div>}
        {starRequest.shown && <StarRequest onClose={starRequest.close} />}

        {connection ? (
          // A list stays once its tab was shown, so it keeps its search and selection while another is shown.
          <EditorContext.Provider value={editor}>
            <ComparisonContext.Provider value={comparison}>
              <ClubOpener.Provider value={clubOpener}>
                {currentPerson?.kind === "player" && (
                  <PlayerDialog player={currentPerson.row} version={dataVersion} onClose={closeCurrentPerson} />
                )}
                {currentPerson?.kind === "staff" && (
                  <StaffDialog member={currentPerson.row} version={dataVersion} onClose={closeCurrentPerson} />
                )}
                <div className="views">
                  {view === "home" && (
                    <MyClub
                      version={dataVersion}
                      gameDate={connection.gameDate}
                      onOpenClub={openClub}
                      onEmpty={() => {
                        if (!viewChosen.current) {
                          setView("players");
                        }
                      }}
                    />
                  )}
                  {built("players") && (
                    <PlayerBrowser
                      version={dataVersion}
                      active={view === "players"}
                      genderKnown={connection.genderKnown}
                      madeByGameKnown={connection.madeByGameKnown}
                      ownsClubs={connection.ownsClubs}
                      comparison={comparison}
                      request={request?.kind === "player" ? request.ask : null}
                    />
                  )}
                  {/* Each of the others in a boundary of its own: one that is being loaded leaves the rest as they
                      are. */}
                  {built("staff") && (
                    <Suspense fallback={loadingList("staff")}>
                      <StaffBrowser
                        version={dataVersion}
                        active={view === "staff"}
                        genderKnown={connection.genderKnown}
                        request={request?.kind === "staff" ? request.ask : null}
                      />
                    </Suspense>
                  )}
                  {built("clubs") && (
                    <Suspense fallback={loadingList("clubs")}>
                      <ClubBrowser
                        version={dataVersion}
                        active={view === "clubs" && teams === "clubs"}
                        request={request?.kind === "club" ? request.ask : null}
                        scope={teamsSwitch}
                      />
                    </Suspense>
                  )}
                  {built("nationals") && (
                    <Suspense fallback={loadingList("nationals")}>
                      <NationalBrowser
                        version={dataVersion}
                        active={view === "clubs" && teams === "nationals"}
                        scope={teamsSwitch}
                      />
                    </Suspense>
                  )}
                  {built("competitions") && (
                    <Suspense fallback={loadingList("competitions")}>
                      <CompetitionBrowser version={dataVersion} active={view === "competitions"} />
                    </Suspense>
                  )}
                  {built("scouting") && (
                    <Suspense fallback={null}>
                      <ScoutingBrowser
                        version={dataVersion}
                        active={view === "scouting"}
                        gameDate={connection.gameDate}
                      />
                    </Suspense>
                  )}
                  {view === "changes" && (
                    <ChangesView
                      log={log}
                      error={logError}
                      reload={reloadLog}
                      onUndone={edited}
                      filter={changeFilter}
                      onFilter={setChangeFilter}
                    />
                  )}
                </div>
              </ClubOpener.Provider>
            </ComparisonContext.Provider>
          </EditorContext.Provider>
        ) : busy === appText.connecting ? (
          // The game is being read: the shape of the list that comes, in place of the connect card.
          <div className="workspace">
            <SkeletonWorkspace />
          </div>
        ) : (
          checked && (
            <ConnectPanel
              detection={detection}
              busy={busy !== null}
              onConnect={connect}
              onBridge={(bridge) => setDetection((d) => d && { ...d, bridge })}
            />
          )
        )}
        {connection && written && (
          <WrittenNotice key={written[0]} count={written.length} onUndo={undoWritten} onGone={forgetWritten} />
        )}
      </div>

      <footer className="colophon">
        <span className={`status ${connection ? "on" : ""}`} data-tip={statusNote}>
          <span className="dot" />
          <span className="status-word">{connection ? appText.connected : appText.notConnected}</span>
          {connection && (
            <span className="status-text">
              {/* The career's name, where it is known, with the tag of a test save after it: the game and its build
                  are in the note of the status. A career without a name is told by them instead. */}
              {career?.name ? (
                <>
                  {career.name}
                  {career.test && (
                    <>
                      {" "}
                      <span className="tag">{careerText.test}</span>
                    </>
                  )}
                </>
              ) : (
                describeGame(connection.game)
              )}
            </span>
          )}
        </span>
        {/* Why the game cannot be edited is never left to a note. */}
        {connection && !editable && (
          <span className="colophon-warning" data-tip={note}>
            {note}
          </span>
        )}
        {!inTauri && <span className="tag">{appText.previewTag}</span>}
        <span className="colophon-end">
          <span className="colophon-name">
            FMLibreEditor{update.current && ` ${update.current}`} · {appText.stage}
          </span>
          {update.current && <UpdateCheck state={update.state} asked={askedUpdate} onCheck={checkUpdates} />}
          {whatsNew.available && (
            <button type="button" className="update-link whats-new-link" onClick={whatsNew.show}>
              {whatsNewText.link}
            </button>
          )}
          {connection && <CopyDiagnostics className="update-link" />}
        </span>
      </footer>

      <Tips />
      {connection && <MiniProfiles version={dataVersion} />}

      {whatsNew.shown && (
        <WhatsNewDialog notes={whatsNew.shown} updated={whatsNew.updated} onClose={whatsNew.close} />
      )}

      {paletteOpen && (
        <CommandPalette
          commands={commands}
          connected={connection !== null}
          onRun={(command) => closePalette(command.run)}
          onOpen={openFound}
          onShowAll={showAll}
          onClose={closePalette}
        />
      )}
    </div>
  );
}

function ConnectPanel(props: {
  detection: Detection | null;
  busy: boolean;
  onConnect: () => void;
  onBridge: (bridge: BridgeInfo) => void;
}) {
  const { detection, busy, onConnect, onBridge } = props;
  const game = detection?.games[0];
  // macOS: the bridge comes first while it is not set up, as nothing connects without it.
  const bridge = detection?.bridge;
  const bridgeSetup = bridge && <BridgeSetup bridge={bridge} busy={busy} onChange={onBridge} />;
  const ready = Boolean(game?.info && game.pluginLoaded);
  const text = appText.connect;

  return (
    <section className="connect">
      <div className="card">
        <h2>{text.title}</h2>
        <p className="muted">{text.intro}</p>
        {bridge && !bridge.ready && bridgeSetup}

        {detection && detection.games.length === 0 && <p className="hint">{text.notRunning}</p>}
        {game && !game.info && <p className="hint error">{text.openFailed(describeError(game.error))}</p>}
        {game?.info && (
          <dl className="facts">
            <dt>{text.game}</dt>
            <dd>{describeGame(game.info)}</dd>
            <dt>{text.gameData}</dt>
            <dd>{game.pluginLoaded ? text.loaded : text.stillLoading}</dd>
            <dt>{text.process}</dt>
            <dd>{text.pid(game.info.pid)}</dd>
          </dl>
        )}
        {detection && detection.games.length > 1 && <p className="hint">{text.several}</p>}

        <button className="primary" onClick={onConnect} disabled={busy || !ready}>
          {text.button}
        </button>
        {bridge?.ready && bridgeSetup}
      </div>
    </section>
  );
}

export default App;
