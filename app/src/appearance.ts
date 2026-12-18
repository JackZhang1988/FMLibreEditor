// How the window looks, beyond the theme: the interface scale, the table density, the limits and colours of the four
// bands a 1–20 value is coloured by, whether the accent colour is taken from the logo of the user's club, and whether
// a profile shows its club's own colours. Set in
// the Appearance dialog (see AppearanceDialog.tsx), kept in the window's storage, and applied as soon as this module
// loads (see `main.tsx`), as the theme is, so that the window opens as it was left. Every change applies at once; the
// components that depend on it hear of it through `useAppearance`.

import { useSyncExternalStore } from "react";
import { call, inTauri } from "./api";
import { onThemeChange } from "./theme";
import type { StaffPage } from "./types";

/** How tall the rows of the tables are: `data-density` on the root, which App.css turns into `--row-height`. */
export type Density = "compact" | "normal" | "comfortable";

/** The choices of the interface scale, in the order of the dialog: 1 is the web view's own size. */
export const SCALES: readonly number[] = [0.8, 0.9, 1, 1.1, 1.25, 1.5];

export const DENSITIES: readonly Density[] = ["compact", "normal", "comfortable"];

/** The highest value of each of the first three bands, as FM has them: 1–5, 6–10, 11–15 and 16–20. */
export const DEFAULT_LIMITS: readonly [number, number, number] = [5, 10, 15];

/** The lowest and the highest a band's limit can be: each band keeps at least one value of 1–20. */
export const LIMIT_RANGE = { min: 1, max: 19 } as const;

export interface Appearance {
  scale: number;
  density: Density;
  /** The highest value of the first, the second and the third band, each above the one before. */
  limits: readonly [number, number, number];
  /** The colour of each of the four bands as `#rrggbb`, or null for the theme's own. */
  bandColours: readonly [string | null, string | null, string | null, string | null];
  /** Whether the accent colour is taken from the logo of the club the user manages or follows. */
  clubAccent: boolean;
  /**
   * The dynamic club theme: whether a profile shows its club's own colours in its details, a band over its head, the
   * line under its open tab and the ground of its picture (see `clubColours.ts`). On until the user turns it off.
   */
  clubTheme: boolean;
}

const DEFAULTS: Appearance = {
  scale: 1,
  density: "normal",
  limits: DEFAULT_LIMITS,
  bandColours: [null, null, null, null],
  clubAccent: false,
  clubTheme: true,
};

const STORAGE_KEY = "fmlibre.appearance";

/** The club picked to follow on the My club page, by UID (see `MyClub.tsx`): its logo gives the accent then. */
const FOLLOWED_KEY = "fmlibre.homeClub";

const isColour = (value: unknown): value is string => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value);

/** Whether `limits` are three whole numbers in range, each above the one before. */
export function validLimits(limits: readonly number[]): boolean {
  return (
    limits.length === 3 &&
    limits.every((limit) => Number.isInteger(limit) && limit >= LIMIT_RANGE.min && limit <= LIMIT_RANGE.max) &&
    limits[0] < limits[1] &&
    limits[1] < limits[2]
  );
}

/** What was saved, each value checked on its own: one that cannot be read is the default. */
function readAppearance(): Appearance {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "{}");
    if (typeof parsed === "object" && parsed !== null) {
      saved = parsed as Record<string, unknown>;
    }
  } catch {
    // Without storage, or with something else in it, the window looks as it does by default.
  }
  const { scale, density, limits, bandColours, clubAccent, clubTheme } = saved;
  const colours = Array.isArray(bandColours) && bandColours.length === 4 ? bandColours : [];
  return {
    scale: typeof scale === "number" && SCALES.includes(scale) ? scale : DEFAULTS.scale,
    density: DENSITIES.find((choice) => choice === density) ?? DEFAULTS.density,
    limits:
      Array.isArray(limits) && validLimits(limits) ? (limits as [number, number, number]) : DEFAULTS.limits,
    bandColours: [0, 1, 2, 3].map((band) => (isColour(colours[band]) ? colours[band] : null)) as [
      string | null,
      string | null,
      string | null,
      string | null,
    ],
    clubAccent: clubAccent === true,
    clubTheme: clubTheme !== false,
  };
}

let current: Appearance = readAppearance();

/** The colour of the logo of the user's club, while there is one to take; null otherwise. */
let clubColour: readonly [number, number, number] | null = null;

const listeners = new Set<() => void>();

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

const snapshot = () => current;

/** How the window looks now, and a new render of the component whenever that changes. */
export function useAppearance(): Appearance {
  return useSyncExternalStore(subscribe, snapshot, snapshot);
}

/** The limits of the bands in use, for `tierClass`. */
export const bandLimits = (): readonly [number, number, number] => current.limits;

/** Sets the web view's zoom, so that the layout fills the window at every scale; CSS zoom in a plain browser. */
function applyScale(): void {
  const { scale } = current;
  if (inTauri) {
    void import("@tauri-apps/api/webview")
      .then(({ getCurrentWebview }) => getCurrentWebview().setZoom(scale))
      .catch(() => {
        // The window stays at the size it has.
      });
  } else {
    document.documentElement.style.zoom = scale === 1 ? "" : String(scale);
  }
}

function applyLooks(): void {
  const root = document.documentElement;
  if (current.density === "normal") {
    root.removeAttribute("data-density");
  } else {
    root.setAttribute("data-density", current.density);
  }
  current.bandColours.forEach((colour, band) => {
    if (colour === null) {
      root.style.removeProperty(`--tier-${band + 1}`);
    } else {
      root.style.setProperty(`--tier-${band + 1}`, colour);
    }
  });
}

/** `#rrggbb` or `#rgb` as its three channels; null for anything else. */
function channels(colour: string): [number, number, number] | null {
  const hex = colour.trim().replace(/^#/, "");
  const full = hex.length === 3 ? [...hex].map((digit) => digit + digit).join("") : hex;
  if (!/^[0-9a-f]{6}$/i.test(full)) {
    return null;
  }
  return [0, 2, 4].map((at) => parseInt(full.slice(at, at + 2), 16)) as [number, number, number];
}

/** The relative luminance of a colour, as WCAG reckons it. */
function luminance([r, g, b]: readonly number[]): number {
  const linear = (value: number) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
}

/** The contrast ratio of two colours, from 1 to 21. */
function contrast(a: readonly number[], b: readonly number[]): number {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

/** How much text needs against its ground to be read: WCAG's AA for ordinary text. */
const READABLE = 4.5;

/**
 * `colour` lightened on a dark ground, or darkened on a light one, step by step until it has `READABLE` against
 * `ground`.
 */
function readableOn(colour: readonly number[], ground: readonly number[]): [number, number, number] {
  const towards = luminance(ground) < 0.5 ? 255 : 0;
  const steps = 20;
  for (let step = 0; step <= steps; step++) {
    const mixed = colour.map((value) => Math.round(value + ((towards - value) * step) / steps)) as [
      number,
      number,
      number,
    ];
    if (contrast(mixed, ground) >= READABLE) {
      return mixed;
    }
  }
  return [towards, towards, towards];
}

/** The accent colours the club's logo sets on the root; without them the theme's own are used. */
const ACCENT_NAMES = ["--accent", "--accent-hover", "--accent-text", "--accent-soft", "--accent-faint"];

/** Sets the accent colours from the club's logo, made readable on the theme's ground; or leaves the theme's. */
function applyAccent(): void {
  const root = document.documentElement;
  ACCENT_NAMES.forEach((name) => root.style.removeProperty(name));
  if (!current.clubAccent || clubColour === null) {
    return;
  }
  const ground = channels(getComputedStyle(root).getPropertyValue("--bg"));
  if (ground === null) {
    return;
  }
  const [r, g, b] = readableOn(clubColour, ground);
  const colour = `rgb(${r} ${g} ${b})`;
  root.style.setProperty("--accent", colour);
  root.style.setProperty("--accent-hover", `color-mix(in srgb, ${colour} 85%, var(--text))`);
  root.style.setProperty("--accent-text", colour);
  root.style.setProperty("--accent-soft", `rgb(${r} ${g} ${b} / 0.1)`);
  root.style.setProperty("--accent-faint", `rgb(${r} ${g} ${b} / 0.06)`);
}

applyScale();
applyLooks();
// Another theme has another ground: the club's colour is made readable on it again.
onThemeChange(applyAccent);

/** Saves and applies a change, at once. */
export function setAppearance(change: Partial<Appearance>): void {
  const before = current;
  current = { ...current, ...change };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(current));
  } catch {
    // Not saved, but still applied until the app closes.
  }
  if (current.scale !== before.scale) {
    applyScale();
  }
  applyLooks();
  if (current.clubAccent !== before.clubAccent) {
    updateClubAccent(connectedNow);
  } else {
    applyAccent();
  }
  listeners.forEach((listener) => listener());
}

/** The limits and the colours of the bands as FM has them, and the theme's. */
export function resetBands(): void {
  setAppearance({ limits: DEFAULTS.limits, bandColours: DEFAULTS.bandColours });
}

/** The club picked to follow on the My club page; null when none is, or the storage cannot be read. */
function followedClub(): number | null {
  try {
    const saved = Number(window.localStorage.getItem(FOLLOWED_KEY));
    return Number.isInteger(saved) && saved > 0 ? saved : null;
  } catch {
    return null;
  }
}

/** The colour of the logo of the club a manager of the user's runs, or else of the club followed; null for none. */
async function findClubColour(): Promise<[number, number, number] | null> {
  // Without an order the search lists the managers the user controls first (see `MyClub`).
  const staff = await call<StaffPage>("search_staff", { query: "", limit: 20 });
  const uid = staff.rows.find((member) => member.isHuman && member.clubUid !== null)?.clubUid ?? followedClub();
  return uid === null ? null : call<[number, number, number] | null>("club_accent", { uid });
}

/** Counts the times the club's colour was asked for: only the latest answer counts. */
let asked = 0;

/** Whether the app was connected when last told (see `updateClubAccent`): the check box asks for the colour then. */
let connectedNow = false;

function setClubColour(colour: readonly [number, number, number] | null): void {
  clubColour = colour;
  applyAccent();
}

/**
 * Takes the colour of the user's club's logo again, while the check box is on and the app is `connected`: call it
 * whenever the game is read again, or another club is followed. Off, or not connected, the theme's accent is used.
 */
export function updateClubAccent(connected: boolean): void {
  const ask = ++asked;
  connectedNow = connected;
  if (!connected || !current.clubAccent) {
    setClubColour(null);
    return;
  }
  findClubColour().then(
    (colour) => ask === asked && setClubColour(colour),
    () => ask === asked && setClubColour(null),
  );
}
