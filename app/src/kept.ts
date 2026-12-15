// The career's favourites and the profiles it opened last, as the app last answered them (see `kept_lists`): kept in
// this module, so that the stars of the profiles, the command palette and the lists' filters all show the same lists,
// and each is drawn again when they change.

import { useEffect, useSyncExternalStore } from "react";
import { keptLists, noteOpenedProfile, setFavourite } from "./editing";
import type { Entity, Kept, KeptLists } from "./types";

/** No one: the lists before the app has asked, and those of a save with no human manager. */
const NONE: KeptLists = {
  favourites: { players: [], staff: [], clubs: [] },
  recent: { players: [], staff: [], clubs: [] },
};

let lists: KeptLists = NONE;
const listeners = new Set<() => void>();

/** The profiles opened since the window was opened, newest first: the lists keep each kind apart, this mixes them. */
let openedNow: { kind: Entity; uid: number }[] = [];

function keep(next: KeptLists): void {
  lists = next;
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The lists as the app last answered them. */
export function useKept(): KeptLists {
  return useSyncExternalStore(subscribe, () => lists);
}

/** Asks for the lists again: when the app connects, and when the game is read again (another career may be loaded). */
export async function loadKept(): Promise<void> {
  try {
    keep(await keptLists());
  } catch {
    // Without a connection there is no career to keep anything for.
    keep(NONE);
  }
}

/** The list of a kind in `kept`. */
export function keptOf(kept: Kept, kind: Entity): number[] {
  return kind === "player" ? kept.players : kind === "staff" ? kept.staff : kept.clubs;
}

/** Whether the player, member of staff or club `uid` is a favourite. */
export function isFavourite(kept: KeptLists, kind: Entity, uid: number): boolean {
  return keptOf(kept.favourites, kind).includes(uid);
}

/** Makes `uid` a favourite, or takes it out when it is one. Fails as the command does. */
export async function toggleFavourite(kind: Entity, uid: number): Promise<void> {
  keep(await setFavourite(kind, uid, !isFavourite(lists, kind, uid)));
}

/**
 * Makes each of `uids` a favourite (`on`), or takes each out, one after the other; those that are so already are left
 * alone. Fails as the command does, keeping what was done before.
 */
export async function setFavourites(kind: Entity, uids: readonly number[], on: boolean): Promise<void> {
  for (const uid of uids) {
    if (isFavourite(lists, kind, uid) !== on) {
      keep(await setFavourite(kind, uid, on));
    }
  }
}

/** Notes a profile as the one of its kind opened last. Nothing is said when that fails: it is not what was asked. */
export async function noteOpened(kind: Entity, uid: number): Promise<void> {
  openedNow = [{ kind, uid }, ...openedNow.filter((one) => one.kind !== kind || one.uid !== uid)];
  try {
    keep(await noteOpenedProfile(kind, uid));
  } catch {
    // The profile shows all the same.
  }
}

/**
 * What a profile of the player, member of staff or club `uid` does with the lists: it notes itself as opened once when
 * it is shown (not again when it reads its data again), and gives its star (see `ProfileFrame`).
 */
export function useKeptProfile(kind: Entity, uid: number): { on: boolean; onToggle: () => void } {
  const kept = useKept();
  useEffect(() => {
    void noteOpened(kind, uid);
  }, [kind, uid]);
  return {
    on: isFavourite(kept, kind, uid),
    onToggle: () => {
      toggleFavourite(kind, uid).catch(() => {
        // A save with no human manager has no career to keep favourites for: the star stays as it was.
      });
    },
  };
}

/**
 * The profiles opened last, the three kinds mixed, newest first, `limit` at most. Those opened since the window was
 * opened come in the order they were; the lists do not say which kind was opened before which, so the rest take turns:
 * the newest player, member of staff and club, then the next of each.
 */
export function recentMixed(recent: Kept, limit: number): { kind: Entity; uid: number }[] {
  const kinds: Entity[] = ["player", "staff", "club"];
  const held = (kind: Entity, uid: number) => keptOf(recent, kind).includes(uid);
  const mixed = openedNow.filter((one) => held(one.kind, one.uid));
  const longest = Math.max(...kinds.map((kind) => keptOf(recent, kind).length));
  for (let at = 0; at < longest; at++) {
    for (const kind of kinds) {
      const uid = keptOf(recent, kind)[at];
      if (uid !== undefined && !mixed.some((one) => one.kind === kind && one.uid === uid)) {
        mixed.push({ kind, uid });
      }
    }
  }
  return mixed.slice(0, limit);
}
