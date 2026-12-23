// What puts players into a comparison and opens it: the Compare button in the header of a player's profile, which
// asks who to compare him with, and the tray under the player list with the players picked so far (see
// `useComparison`). Both show the same players: the app's comparison.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { Ability } from "./Ability";
import { call } from "./api";
import { ComparisonDialog } from "./ComparisonDialog";
import { describeError } from "./format";
import { comparisonText as text, moveText, playerListText, profileText } from "./labels";
import { PlayerLine } from "./MoveDialog";
import type { PlayerPage, PlayerSummary } from "./types";
import { MAX_COMPARED, type ComparedPlayer, type Comparison } from "./useComparison";
import { useModal } from "./useModal";

interface CompareButtonProps {
  comparison: Comparison;
  player: ComparedPlayer;
  /** His best position, as a key (see `PlayerFilter`): the players the picker offers before anything is typed. */
  position?: string | null;
}

/**
 * The Compare button of a player's profile. It puts the player into the comparison and opens the picker, which asks
 * who to compare him with (see `ComparePicker`); from there the comparison itself opens. The button stays pressed
 * while he is in the comparison. Where the comparison is full, the picker says so, and he joins it once one is taken
 * out.
 */
export function CompareButton({ comparison, player, position }: CompareButtonProps) {
  const included = comparison.has(player.uid);
  const { full, toggle } = comparison;
  const [picking, setPicking] = useState(false);
  // The players the comparison shows: those of the moment it was opened. Null while it is closed.
  const [opened, setOpened] = useState<readonly ComparedPlayer[] | null>(null);
  // Whether he still has to join: the comparison was full when the button was pressed.
  const waiting = useRef(false);
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // He joins as soon as there is room, once.
  useEffect(() => {
    if (picking && waiting.current && !included && !full) {
      waiting.current = false;
      toggle(player);
    }
  }, [picking, included, full, toggle, player]);

  // Once the dialogs are gone, focus goes back to the button. Doing it earlier, with one still up, would only make it
  // take focus back.
  const open = picking || opened !== null;
  useEffect(() => {
    if (wasOpen.current && !open) {
      button.current?.focus();
    }
    wasOpen.current = open;
  }, [open]);

  return (
    <>
      <button
        ref={button}
        type="button"
        className="compare-toggle"
        aria-pressed={included}
        aria-haspopup="dialog"
        data-tip={text.pick}
        onClick={() => {
          if (!included) {
            if (full) {
              waiting.current = true;
            } else {
              toggle(player);
            }
          }
          setPicking(true);
        }}
      >
        {text.compare}
      </button>
      {picking && (
        <ComparePicker
          comparison={comparison}
          subject={player}
          position={position ?? null}
          onCompare={() => {
            setPicking(false);
            setOpened(comparison.players);
          }}
          onClose={() => setPicking(false)}
        />
      )}
      {opened && <ComparisonDialog players={opened} onClose={() => setOpened(null)} />}
    </>
  );
}

/** How many players the picker lists: the best at his position, or the best matches of what was typed. */
const RESULT_LIMIT = 8;

/** How long the search waits after the last key, so that a burst of keys asks the game once. */
const SEARCH_DELAY = 150;

/** What the search found for `query`, or why it could not look. */
type Found = { query: string } & ({ rows: PlayerSummary[]; more: number } | { error: string });

interface ComparePickerProps {
  comparison: Comparison;
  /** The player whose Compare button was pressed: the dialog names him. */
  subject: ComparedPlayer;
  position: string | null;
  /** Opens the comparison of the players picked. */
  onCompare: () => void;
  onClose: () => void;
}

/**
 * Who to compare a player with: the players in the comparison as chips, each with a × that takes him out, and a search
 * of all the players under them. Before anything is typed it lists the best players at his position, men for a man
 * and women for a woman. A click on a player, or Enter on the one marked, puts him into the comparison; Compare opens
 * it once there are two, and so does Enter while nothing is typed and no row was reached with the arrows.
 */
function ComparePicker({ comparison, subject, position, onCompare, onClose }: ComparePickerProps) {
  const base = useId();
  const id = (part: string) => `${base}-${part}`;
  const dialog = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const results = useRef<HTMLUListElement>(null);
  // Set when a key moved the highlight, so that the row it reached scrolls into view; the mouse is not followed.
  const keyboardMoved = useRef(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<Found | null>(null);
  // The row Enter picks.
  const [active, setActive] = useState(0);
  // Whether the arrows have moved the mark since the list last changed: Enter then picks the row marked. Until then,
  // with nothing typed and two players or more in the comparison, Enter is Compare: the list is only an offer.
  const [moved, setMoved] = useState(false);
  const { players, full } = comparison;

  useModal(dialog, true, onClose);

  useEffect(() => {
    input.current?.focus();
  }, []);

  // The search asks a moment after the last key. An answer that comes after the text changed is dropped.
  useEffect(() => {
    let cancelled = false;
    const answer = (next: Found) => {
      if (!cancelled) {
        setFound(next);
        setActive(0);
        setMoved(false);
      }
    };
    const term = query.trim();
    const timer = setTimeout(
      () => {
        // A few more than are shown: those in the comparison already are left out of the list. What is offered before
        // anything is typed keeps to his position and to the men or the women, as he is; a name typed finds anyone.
        const offer = term === "";
        const ask = {
          query: term,
          limit: RESULT_LIMIT + MAX_COMPARED,
          filter: offer && position ? { position } : undefined,
          kindOf: offer ? subject.uid : undefined,
        };
        call<PlayerPage>("search_players", ask).then(
          (page) => answer({ query, rows: page.rows, more: page.total - page.rows.length }),
          (e) => answer({ query, error: describeError(e) }),
        );
      },
      // The first look, at the best players, needs no wait.
      query === "" ? 0 : SEARCH_DELAY,
    );
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, position, subject.uid]);

  useEffect(() => {
    if (keyboardMoved.current) {
      keyboardMoved.current = false;
      results.current?.children[active]?.scrollIntoView?.({ block: "nearest" });
    }
  }, [active]);

  // Until the search has answered for what is typed the rows are the last ones: Enter leaves them alone.
  const settled = found !== null && found.query === query;
  const rows =
    found !== null && "rows" in found
      ? found.rows.filter((row) => !comparison.has(row.uid)).slice(0, RESULT_LIMIT)
      : [];
  const marked = Math.min(active, Math.max(0, rows.length - 1));

  const pick = (row: PlayerSummary) => {
    if (!full) {
      comparison.toggle({ uid: row.uid, name: row.name });
      setQuery("");
      setActive(0);
      setMoved(false);
    }
  };

  const searchKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      // The arrows move through the players, not the caret.
      event.preventDefault();
      if (rows.length > 0) {
        const step = event.key === "ArrowDown" ? 1 : -1;
        keyboardMoved.current = true;
        setMoved(true);
        setActive((marked + step + rows.length) % rows.length);
      }
    } else if (event.key === "Enter") {
      event.preventDefault();
      const row = rows[marked];
      if (query.trim() === "" && !moved && players.length >= 2) {
        onCompare();
      } else if (settled && row) {
        pick(row);
      }
    }
  };

  // What the search says under its list: a live region that is always there, so that it is read out when it fills.
  const note =
    found === null
      ? moveText.playersSearching
      : !settled
        ? ""
        : "error" in found
          ? moveText.playersSearchFailed(found.error)
          : rows.length === 0
            ? playerListText.empty(query.trim(), false)
            : found.more > 0
              ? moveText.more(found.more)
              : "";
  const noteIsError = found !== null && settled && "error" in found;
  // What stands in the way of Compare, at the foot: too few players, or no room for another.
  const footNote = full ? text.full(MAX_COMPARED) : players.length < 2 ? text.tooFew : "";

  return createPortal(
    // A click beside the dialog does nothing, and keeps focus where it is.
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
        }
      }}
    >
      <div
        ref={dialog}
        className="modal compare-picker"
        role="dialog"
        aria-modal="true"
        aria-labelledby={id("title")}
        aria-describedby={id("hint")}
        tabIndex={-1}
      >
        <header className="modal-head">
          <h2 id={id("title")}>{text.compare}</h2>
          <p className="move-player">{subject.name}</p>
        </header>

        <div className="modal-body">
          <p id={id("hint")} className="compare-picker-hint">
            {text.pickHint(MAX_COMPARED)}
          </p>
          <ul className="compare-chips" aria-label={text.trayLabel}>
            {players.map((player) => (
              <li key={player.uid} className="compare-chip">
                <span className="compare-chip-name" title={player.name}>
                  {player.name}
                </span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={text.removePlayer(player.name)}
                  title={text.removePlayer(player.name)}
                  onClick={() => {
                    comparison.remove(player.uid);
                    input.current?.focus();
                  }}
                >
                  <svg viewBox="0 0 20 20" aria-hidden="true">
                    <path d="m5 5 10 10M15 5 5 15" />
                  </svg>
                </button>
              </li>
            ))}
          </ul>
          <label className="search move-search">
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <circle cx="8.5" cy="8.5" r="5.5" />
              <path d="m13 13 4.5 4.5" />
            </svg>
            <input
              ref={input}
              role="combobox"
              aria-label={playerListText.search}
              aria-autocomplete="list"
              aria-expanded={rows.length > 0}
              aria-controls={id("players")}
              aria-activedescendant={rows.length > 0 ? id(`player-${marked}`) : undefined}
              value={query}
              placeholder={playerListText.search}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => setQuery(e.currentTarget.value)}
              onKeyDown={searchKeyDown}
            />
          </label>
          <div className="move-results-box compare-picker-results" aria-busy={!settled || undefined}>
            <ul ref={results} id={id("players")} className="move-results" role="listbox" aria-label={moveText.playersLabel}>
              {rows.map((row, index) => (
                <li
                  key={row.uid}
                  id={id(`player-${index}`)}
                  className={index === marked ? "move-option active" : "move-option"}
                  role="option"
                  aria-selected={index === marked}
                  // A full comparison takes no one more: the rows wait, and the foot says why.
                  aria-disabled={full || undefined}
                  data-tip={full ? undefined : text.add}
                  // Focus stays in the search box: a click only picks.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(row)}
                >
                  <PlayerLine player={row} />
                  <span className="move-abilities">
                    <abbr title={profileText.currentAbility}>{profileText.currentAbilityShort}</abbr>
                    <Ability value={row.currentAbility} />
                    <abbr title={profileText.potentialAbility}>{profileText.potentialAbilityShort}</abbr>
                    <Ability value={row.potentialAbility} />
                  </span>
                </li>
              ))}
            </ul>
            <p className={noteIsError ? "move-results-note error" : "move-results-note"} role="status">
              {note}
            </p>
          </div>
        </div>

        <footer className="modal-foot">
          <span className="move-foot-note" role="status">
            {footNote}
          </span>
          <button type="button" onClick={onClose}>
            {text.close}
          </button>
          <button type="button" className="primary compare-go" disabled={players.length < 2} onClick={onCompare}>
            {text.open(players.length)}
          </button>
        </footer>
      </div>
    </div>,
    document.body,
  );
}

/** Where focus goes when the control that has it goes away with the player or the tray: the search box of the list. */
const searchBoxOf = (tray: HTMLElement) => tray.closest(".players")?.querySelector<HTMLElement>(".search input");

/**
 * The slim tray under the player list: a chip for each player picked (with a × to take them out), Clear, and the
 * Compare button that opens the comparison. There is nothing of it while no one is picked.
 */
export function ComparisonTray({ comparison }: { comparison: Comparison }) {
  const { players, remove, clear } = comparison;
  // The players the dialog shows: those of the moment it was opened. Null while it is closed.
  const [opened, setOpened] = useState<readonly ComparedPlayer[] | null>(null);
  const tray = useRef<HTMLElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // Once the dialog is gone, focus goes back to the button that opened it. Doing it earlier, with the dialog still up,
  // would only make the dialog take focus back.
  useEffect(() => {
    if (wasOpen.current && opened === null) {
      openButton.current?.focus();
    }
    wasOpen.current = opened !== null;
  }, [opened]);

  if (players.length === 0) {
    return null;
  }

  /** Keyboard focus is not lost with the chip: it moves first to the next one, or to the last, or off the tray. */
  const removeAt = (index: number) => {
    const box = tray.current;
    if (box?.contains(document.activeElement)) {
      const buttons = Array.from(box.querySelectorAll<HTMLElement>(".compare-chip button"));
      (buttons[index + 1] ?? buttons[index - 1] ?? searchBoxOf(box))?.focus();
    }
    remove(players[index].uid);
  };

  const clearAll = () => {
    const box = tray.current;
    if (box?.contains(document.activeElement)) {
      searchBoxOf(box)?.focus();
    }
    clear();
  };

  return (
    <>
      <section ref={tray} className="compare-tray" aria-label={text.trayLabel}>
        <ul className="compare-chips">
          {players.map((player, index) => (
            <li key={player.uid} className="compare-chip">
              <span className="compare-chip-name" title={player.name}>
                {player.name}
              </span>
              <button
                type="button"
                className="icon-button"
                aria-label={text.removePlayer(player.name)}
                title={text.removePlayer(player.name)}
                onClick={() => removeAt(index)}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="m5 5 10 10M15 5 5 15" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
        <button type="button" className="compare-clear" onClick={clearAll}>
          {text.clear}
        </button>
        {/* One player is no comparison yet: the button is plain until there are two, but the dialog says why. */}
        <button
          ref={openButton}
          type="button"
          className={players.length >= 2 ? "primary compare-open" : "compare-open"}
          aria-haspopup="dialog"
          onClick={() => setOpened(players)}
        >
          {text.open(players.length)}
        </button>
      </section>
      {opened && <ComparisonDialog players={opened} onClose={() => setOpened(null)} />}
    </>
  );
}
