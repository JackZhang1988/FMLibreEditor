// Which of a team's actions are buttons in the squad's row of actions, and which stay in the More actions menu: the
// user's choice, made in the Choose buttons dialog (see `TeamButtonsDialog`), and the same for every squad the app
// shows. It is kept in `localStorage`, which anyone can edit and which can be unavailable (a private window, blocked
// site data): every access is guarded, and an unknown key is dropped.

import { useSyncExternalStore } from "react";

/** Every action of a team, in the order the dialog lists them: Team at its best first, the menu's, Destroy last. */
export const TEAM_BUTTONS = [
  "atItsBest",
  "heal",
  "liftBans",
  "inspire",
  "refresh",
  "maxAttributes",
  "maxCohesion",
  "maxTactics",
  "setTactics",
  "batchTraits",
  "destroy",
] as const;

export type TeamButton = (typeof TEAM_BUTTONS)[number];

/**
 * The app's own choice, while the user has made none: Team at its best. Destroy, the one action that makes a team
 * worse, stays in the menu, last and in red, until the user makes it a button: what is risky is not kept in sight.
 */
export const DEFAULT_TEAM_BUTTONS: readonly TeamButton[] = ["atItsBest"];

/** Where the choice is kept: a JSON array of the actions' keys. */
const STORAGE_KEY = "fmlibre.teamButtons";

const KNOWN: ReadonlySet<string> = new Set(TEAM_BUTTONS);

/** The actions a stored value names, in the dialog's order; unknown keys are dropped. */
function readButtons(value: unknown): TeamButton[] {
  if (!Array.isArray(value)) {
    return [...DEFAULT_TEAM_BUTTONS];
  }
  const named = new Set(value.filter((key): key is string => typeof key === "string" && KNOWN.has(key)));
  return TEAM_BUTTONS.filter((key) => named.has(key));
}

/** The choice kept from earlier; the app's own when nothing is kept or it cannot be read. */
function readStored(): readonly TeamButton[] {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === null ? DEFAULT_TEAM_BUTTONS : readButtons(JSON.parse(stored));
  } catch {
    return DEFAULT_TEAM_BUTTONS;
  }
}

/** The choice in use, read once when a squad first asks for it; the squads that show it are told of a change. */
let chosen: readonly TeamButton[] | null = null;
const listeners = new Set<() => void>();

function current(): readonly TeamButton[] {
  chosen ??= readStored();
  return chosen;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Puts `next` in use and keeps it; null gives the app's own choice back, and keeps nothing. */
function change(next: readonly TeamButton[] | null): void {
  chosen = next === null ? DEFAULT_TEAM_BUTTONS : TEAM_BUTTONS.filter((key) => next.includes(key));
  try {
    if (next === null) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(chosen));
    }
  } catch {
    // Without storage the choice lasts until the window is closed.
  }
  listeners.forEach((listener) => listener());
}

/** Makes the action a button in the row (`on`), or an item of the menu. */
export function setTeamButton(key: TeamButton, on: boolean): void {
  const now = current();
  change(on ? [...now, key] : now.filter((other) => other !== key));
}

/** Gives the app's own choice back. */
export const resetTeamButtons = (): void => change(null);

/** The actions that are buttons in the row, in the dialog's order. */
export function useTeamButtons(): readonly TeamButton[] {
  return useSyncExternalStore(subscribe, current);
}
