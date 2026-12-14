// The suggestions under the filter boxes that take a name (nation, club, homegrown nation and club), and the picker
// that searches the list of attributes and traits: a box to type in, with the matches under it. A name box keeps
// whatever is typed, since the lists match part of a name; a picker keeps only what is picked.

import { Fragment, useEffect, useId, useState, type KeyboardEvent } from "react";
import { call } from "./api";
import { listNations } from "./editing";
import { playerListText } from "./labels";
import type { ClubPage } from "./types";

const text = playerListText.filters;

/** How many suggestions a box shows at a time. */
const SUGGESTION_LIMIT = 8;

/** How long the club search waits after the last key, so that a burst of keys asks the game once. */
const SEARCH_DELAY = 150;

/** One line under a box: the value a pick sets, how it reads, and whether it belongs to a group. */
export interface Suggestion {
  value: string;
  label: string;
  /** A second, quieter line, e.g. the nation of a club. */
  hint?: string;
  /** The heading over the suggestions of a group, e.g. one of the attribute groups. */
  group?: string;
}

/** What a name box suggests: the nations of the lists, or the clubs of the game. */
export type SuggestSource = "nations" | "clubs";

/** `value` without its accents or its case, for finding it as it is typed. */
function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();
}

/** The suggestions whose label holds `query`, at most `limit`. */
function matching(options: readonly Suggestion[], query: string, limit = SUGGESTION_LIMIT): Suggestion[] {
  const needle = fold(query);
  if (needle === "") {
    return [];
  }
  return options.filter((option) => fold(option.label).includes(needle)).slice(0, limit);
}

/**
 * The suggestions, one per value: more than one club can carry a name (a women's side, say), and the filter takes the
 * name, so a second line for it would only pick the same thing again.
 */
function distinct(options: Suggestion[]): Suggestion[] {
  const seen = new Set<string>();
  return options.filter((option) => {
    if (seen.has(option.value)) {
      return false;
    }
    seen.add(option.value);
    return true;
  });
}

/** The nations of the players and staff, read from the game the first time a nation box is shown. */
function useNations(enabled: boolean): Suggestion[] {
  const [nations, setNations] = useState<Suggestion[]>([]);
  useEffect(() => {
    if (!enabled) {
      return;
    }
    let cancelled = false;
    listNations().then(
      (list) => {
        if (!cancelled) {
          setNations(list.map((nation) => ({ value: nation.name, label: nation.name })));
        }
      },
      // A nation box still takes what is typed when the game cannot list its nations.
      () => {},
    );
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return enabled ? nations : [];
}

/** The clubs matching `query`, asked of the game a moment after the last key. */
function useClubs(enabled: boolean, query: string): Suggestion[] {
  const [clubs, setClubs] = useState<Suggestion[]>([]);
  useEffect(() => {
    if (!enabled || query.trim() === "") {
      setClubs([]);
      return;
    }
    let cancelled = false;
    const timer = setTimeout(() => {
      call<ClubPage>("search_clubs", { query, limit: SUGGESTION_LIMIT }).then(
        (page) => {
          if (!cancelled) {
            setClubs(
              distinct(
                page.rows.map((club) => ({ value: club.name, label: club.name, hint: club.nation ?? undefined })),
              ),
            );
          }
        },
        () => {
          if (!cancelled) {
            setClubs([]);
          }
        },
      );
    }, SEARCH_DELAY);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [enabled, query]);
  return enabled ? clubs : [];
}

/** The moves of the arrows through a list of suggestions, from wherever the highlight is now. */
function stepped(index: number, step: number, count: number): number {
  if (count === 0) {
    return -1;
  }
  const base = index < 0 ? (step > 0 ? -1 : 0) : index;
  return (base + step + count) % count;
}

interface SuggestInputProps {
  /** The box's name for assistive technology. */
  label: string;
  /** Where the suggestions come from. */
  source: SuggestSource;
  /** What the box holds: the text of the filter. */
  value: string;
  /** Called with the text as typed, and with the name a suggestion sets. */
  onChange: (value: string) => void;
  autoFocus?: boolean;
}

/**
 * A name box with its matches under it. The text is the filter as typed; a suggestion only fills the box, since the
 * lists match part of a nation's or club's name.
 */
export function SuggestInput({ label, source, value, onChange, autoFocus }: SuggestInputProps) {
  const listId = useId();
  const nations = useNations(source === "nations");
  const clubs = useClubs(source === "clubs", value);
  const options = source === "nations" ? matching(nations, value) : clubs;
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  const pick = (option: Suggestion) => {
    onChange(option.value);
    setOpen(false);
    setActive(-1);
  };

  const move = (step: number) => {
    setOpen(true);
    setActive((index) => stepped(index, step, options.length));
  };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      // The arrows move through the suggestions, not the caret.
      event.preventDefault();
      move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter") {
      const option = options[active];
      if (open && option) {
        event.preventDefault();
        pick(option);
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      setOpen(false);
      setActive(-1);
    }
  };

  const showing = open && options.length > 0;
  return (
    <>
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={showing}
        aria-controls={showing ? listId : undefined}
        aria-activedescendant={showing && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        value={value}
        onChange={(event) => {
          onChange(event.currentTarget.value);
          setOpen(true);
          setActive(-1);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          setOpen(false);
          setActive(-1);
        }}
        onKeyDown={keyDown}
      />
      {showing && (
        <ul id={listId} className="suggest-list" role="listbox" aria-label={label}>
          {options.map((option, index) => (
            <li
              key={option.value}
              id={`${listId}-${index}`}
              role="option"
              aria-selected={index === active}
              className={index === active ? "suggest-option active" : "suggest-option"}
              // The box keeps the focus: a click only picks.
              onMouseDown={(event) => event.preventDefault()}
              onMouseEnter={() => setActive(index)}
              onClick={() => pick(option)}
            >
              <span className="suggest-label">{option.label}</span>
              {option.hint && <span className="suggest-hint">{option.hint}</span>}
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

interface PickerProps {
  /** The box's name for assistive technology. */
  label: string;
  /** The value picked, or "" before one is. */
  value: string;
  /** What can be picked. */
  options: readonly Suggestion[];
  onChange: (value: string) => void;
  /** What the box says while nothing is picked. */
  placeholder: string;
  autoFocus?: boolean;
}

/**
 * A box that searches a list and keeps only what is picked: it shows what is picked, opens the whole list when it is
 * focused, narrows it as the user types, and takes the highlighted suggestion on Enter or a click. Escape or leaving
 * the box without a pick keeps what was there before.
 */
export function Picker({ label, value, options, onChange, placeholder, autoFocus }: PickerProps) {
  const listId = useId();
  const [editing, setEditing] = useState(false);
  const [typed, setTyped] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const chosen = options.find((option) => option.value === value);
  const matches = query.trim() === "" ? options : matching(options, query, options.length);
  const showing = open && matches.length > 0;

  const close = () => {
    setOpen(false);
    setEditing(false);
    setQuery("");
  };

  const pick = (option: Suggestion) => {
    onChange(option.value);
    setOpen(false);
    setEditing(false);
    setQuery("");
  };

  const move = (step: number) => {
    setOpen(true);
    setActive((index) => stepped(index, step, matches.length));
  };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter") {
      const option = matches[active];
      if (open && option) {
        event.preventDefault();
        pick(option);
      }
    } else if (event.key === "Escape" && open) {
      event.preventDefault();
      event.stopPropagation();
      close();
    }
  };

  return (
    <span className="suggest-host">
      <input
        type="text"
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={showing}
        aria-controls={showing ? listId : undefined}
        aria-activedescendant={showing ? `${listId}-${active}` : undefined}
        autoComplete="off"
        spellCheck={false}
        autoFocus={autoFocus}
        placeholder={placeholder}
        value={editing ? typed : (chosen?.label ?? "")}
        onFocus={(event) => {
          // The whole name is picked, so that typing starts it afresh; the whole list shows until then.
          setEditing(true);
          setTyped(chosen?.label ?? "");
          setQuery("");
          setOpen(true);
          setActive(0);
          event.currentTarget.select();
        }}
        onChange={(event) => {
          setEditing(true);
          setTyped(event.currentTarget.value);
          setQuery(event.currentTarget.value);
          setOpen(true);
          setActive(0);
        }}
        onBlur={close}
        onKeyDown={keyDown}
      />
      {showing && (
        <ul id={listId} className="suggest-list" role="listbox" aria-label={label}>
          {matches.map((option, index) => (
            <Fragment key={option.value}>
              {option.group && option.group !== matches[index - 1]?.group && (
                <li className="suggest-group" role="presentation">
                  {option.group}
                </li>
              )}
              <li
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === active}
                className={index === active ? "suggest-option active" : "suggest-option"}
                onMouseDown={(event) => event.preventDefault()}
                onMouseEnter={() => setActive(index)}
                onClick={() => pick(option)}
              >
                <span className="suggest-label">{option.label}</span>
                {option.hint && <span className="suggest-hint">{option.hint}</span>}
              </li>
            </Fragment>
          ))}
        </ul>
      )}
      {open && matches.length === 0 && (
        <ul className="suggest-list" aria-label={label}>
          <li className="suggest-empty">{text.noMatch}</li>
        </ul>
      )}
    </span>
  );
}
