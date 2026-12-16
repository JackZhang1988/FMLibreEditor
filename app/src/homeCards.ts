// Which cards the My club page shows over the squad, and in what order: the user's choice, made in the Choose cards
// dialog (see `HomeCardsDialog`), and the same for every club and team the page shows. It is kept in `localStorage`,
// which anyone can edit and which can be unavailable (a private window, blocked site data): every access is guarded,
// and an unknown key is dropped.

import { useSyncExternalStore } from "react";

/** Every card the page can show, in the app's own order: the six it shows unasked, then those the user can add. */
export const HOME_CARDS = [
  "injured",
  "banned",
  "morale",
  "tired",
  "contracts",
  "development",
  "sharpness",
  "cohesion",
  "tactics",
  "unrest",
  "growth",
  "loanedOut",
  "loanedIn",
] as const;

export type HomeCard = (typeof HOME_CARDS)[number];

/** The cards shown while the user has chosen none: who needs a look, and who developed. */
const DEFAULT_SHOWN: readonly HomeCard[] = ["injured", "banned", "morale", "tired", "contracts", "development"];

/** The choice: every card in the user's order, and those of them that are not shown. */
export interface HomeCardLayout {
  order: readonly HomeCard[];
  hidden: readonly HomeCard[];
}

/** The app's own choice. */
const DEFAULT_LAYOUT: HomeCardLayout = {
  order: HOME_CARDS,
  hidden: HOME_CARDS.filter((key) => !DEFAULT_SHOWN.includes(key)),
};

/** Where the choice is kept: a JSON object of the two lists of keys. */
const STORAGE_KEY = "fmlibre.homeCards";

const isCard = (key: unknown): key is HomeCard =>
  typeof key === "string" && (HOME_CARDS as readonly string[]).includes(key);

/** The known keys of a stored list, each once; nothing where it is not a list. */
const cardsIn = (value: unknown): HomeCard[] => (Array.isArray(value) ? [...new Set(value.filter(isCard))] : []);

/**
 * The choice a stored value holds. A card it does not name, one added to the app since, goes after those it names and
 * is shown only if the app shows it unasked.
 */
function readLayout(value: unknown): HomeCardLayout {
  if (typeof value !== "object" || value === null) {
    return DEFAULT_LAYOUT;
  }
  const stored = value as { order?: unknown; hidden?: unknown };
  const named = cardsIn(stored.order);
  const added = HOME_CARDS.filter((key) => !named.includes(key));
  const hidden = new Set([...cardsIn(stored.hidden), ...added.filter((key) => !DEFAULT_SHOWN.includes(key))]);
  const order = [...named, ...added];
  return { order, hidden: order.filter((key) => hidden.has(key)) };
}

/** The choice kept from earlier; the app's own when nothing is kept or it cannot be read. */
function readStored(): HomeCardLayout {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    return stored === null ? DEFAULT_LAYOUT : readLayout(JSON.parse(stored));
  } catch {
    return DEFAULT_LAYOUT;
  }
}

/** The choice in use, read once when the page first asks for it; what shows it is told of a change. */
let chosen: HomeCardLayout | null = null;
const listeners = new Set<() => void>();

function current(): HomeCardLayout {
  chosen ??= readStored();
  return chosen;
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** Puts `next` in use and keeps it; null gives the app's own choice back, and keeps nothing. */
function change(next: HomeCardLayout | null): void {
  chosen = next ?? DEFAULT_LAYOUT;
  try {
    if (next === null) {
      window.localStorage.removeItem(STORAGE_KEY);
    } else {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    }
  } catch {
    // Without storage the choice lasts until the window is closed.
  }
  listeners.forEach((listener) => listener());
}

/** Shows the card (`on`) or hides it; it keeps its place in the order. */
export function setHomeCardShown(key: HomeCard, on: boolean): void {
  const { order, hidden } = current();
  const rest = hidden.filter((other) => other !== key);
  change({ order, hidden: on ? rest : order.filter((other) => other === key || rest.includes(other)) });
}

/** Moves the card one place towards the start (`by` -1) or the end (1) of the order; nothing at either end. */
export function moveHomeCard(key: HomeCard, by: -1 | 1): void {
  const { order, hidden } = current();
  const from = order.indexOf(key);
  const to = from + by;
  if (from < 0 || to < 0 || to >= order.length) {
    return;
  }
  const next = [...order];
  [next[from], next[to]] = [next[to], next[from]];
  change({ order: next, hidden: next.filter((other) => hidden.includes(other)) });
}

/** Gives the app's own choice back. */
export const resetHomeCards = (): void => change(null);

/** The choice in use. */
export function useHomeCards(): HomeCardLayout {
  return useSyncExternalStore(subscribe, current);
}

/** The cards the page shows, in the user's order. */
export const shownHomeCards = (layout: HomeCardLayout): HomeCard[] =>
  layout.order.filter((key) => !layout.hidden.includes(key));
