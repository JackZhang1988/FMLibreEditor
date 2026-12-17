// The colours of the clubs, as the game has them: the colour it writes a club's name in and the one it writes it on
// (Galatasaray yellow on red, Beşiktaş black on white). The window draws a club in them: the shirt that stands in for
// a player's picture, the badge that stands in for a logo, and, where the Appearance dialog asks for it, the lines of
// a profile (see `clubTheme` in appearance.ts). They are read once for all the clubs whenever the game is read, so
// that a row or a profile has its club's without asking.

import { useSyncExternalStore, type CSSProperties } from "react";
import { call } from "./api";
import { useAppearance } from "./appearance";
import { onThemeChange } from "./theme";

/** Two colours of a club or a national team, each 0xRRGGBB, as the game keeps them (see `ClubColours` in clubs.rs). */
export interface Colours {
  /** The colour the game writes the name in. */
  foreground: number;
  /** The colour it writes it on: the club's main colour. */
  background: number;
}

let colours: ReadonlyMap<number, Colours> = new Map();

/** Counts the times the colours were read: a component that shows some draws again under a new count. */
let generation = 0;
const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const currentGeneration = () => generation;

function keep(next: ReadonlyMap<number, Colours>): void {
  colours = next;
  generation += 1;
  listeners.forEach((listener) => listener());
}

/** Counts the times the colours were asked for: only the latest answer counts. */
let asked = 0;

/**
 * Reads the colours of every club again while the app is `connected`, and forgets them while it is not: call it
 * whenever the game is read. A game whose layout places no colours answers with none, and a club is then drawn as it
 * was before there were any.
 */
export function updateClubColours(connected: boolean): void {
  const ask = ++asked;
  if (!connected) {
    keep(new Map());
    return;
  }
  call<number[]>("club_colours").then(
    (flat) => {
      if (ask !== asked) {
        return;
      }
      const next = new Map<number, Colours>();
      for (let at = 0; at + 2 < flat.length; at += 3) {
        next.set(flat[at], { foreground: flat[at + 1], background: flat[at + 2] });
      }
      keep(next);
    },
    () => ask === asked && keep(new Map()),
  );
}

/** The colours of the club `uid`, and a new render when they are read again; null for no club or one without any. */
export function useClubColours(uid: number | null | undefined): Colours | null {
  useSyncExternalStore(subscribe, currentGeneration, currentGeneration);
  return uid === null || uid === undefined ? null : (colours.get(uid) ?? null);
}

/** `#rrggbb` for a colour kept as 0xRRGGBB. */
export const cssColour = (colour: number): string => `#${(colour & 0xffffff).toString(16).padStart(6, "0")}`;

const channels = (colour: number): [number, number, number] => [(colour >> 16) & 0xff, (colour >> 8) & 0xff, colour & 0xff];

/** The relative luminance of a colour, as WCAG reckons it. */
function luminance(colour: number): number {
  const linear = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const [r, g, b] = channels(colour);
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** The contrast ratio of two colours, from 1 to 21. */
export function contrast(a: number, b: number): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** How far apart two colours must be for one to be read on the other as a number on a shirt is: large, bold digits. */
const LEGIBLE = 2.4;

/**
 * What is written on a club's main colour: its other colour where that can be read on it, or else white or black,
 * whichever is further from it. Two colours of a club can be close (a navy on a black).
 */
export function inkOn(colours: Colours): number {
  if (contrast(colours.foreground, colours.background) >= LEGIBLE) {
    return colours.foreground;
  }
  return luminance(colours.background) > 0.4 ? 0x16181d : 0xffffff;
}

/** The colour of the page in the theme in use (`--bg`, see App.css), as 0xRRGGBB; white where it cannot be read. */
function pageColour(): number {
  const value = getComputedStyle(document.documentElement).getPropertyValue("--bg").trim().replace(/^#/, "");
  const hex = value.length === 3 ? [...value].map((digit) => digit + digit).join("") : value;
  return /^[0-9a-f]{6}$/i.test(hex) ? parseInt(hex, 16) : 0xffffff;
}

/** The theme in use, as the root carries it: a profile that shows a club's colours draws again under another. */
const themeInUse = () => document.documentElement.getAttribute("data-theme") ?? "";

/** How far a club's colour must be from the page to be drawn on it as a thin line, such as the one under a tab. */
const VISIBLE = 2.2;

/**
 * The dynamic club theme of a profile: the properties that give its details the colours `colours` (see `.club-themed`
 * in App.css), or null while the Appearance dialog has it off or there are no colours. `--club-a` is the main colour
 * and `--club-b` the other; `--club-accent` is the one of the two that shows on the page of the theme in use, the main
 * one first, and is left out where neither does (white and a pale yellow on a white page).
 */
export function useClubTheme(colours: Colours | null | undefined): CSSProperties | null {
  const { clubTheme } = useAppearance();
  useSyncExternalStore(onThemeChange, themeInUse, themeInUse);
  if (!clubTheme || !colours) {
    return null;
  }
  const page = pageColour();
  const accent = [colours.background, colours.foreground].find((colour) => contrast(colour, page) >= VISIBLE);
  return {
    "--club-a": cssColour(colours.background),
    "--club-b": cssColour(colours.foreground),
    "--club-ink": cssColour(inkOn(colours)),
    ...(accent === undefined ? {} : { "--club-accent": cssColour(accent) }),
  } as CSSProperties;
}
