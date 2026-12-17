// The period the app shows wages over: per week, per month or per year, matching FM's Preferences > Formats > Wages.
// The game keeps every wage in pounds per week and converts it only to show it (52 weeks a year, and a twelfth of that
// a month); the app does the same so that it shows what FM shows. Like the language and the currency, the wage period
// is chosen once, when the app starts: changing it saves the choice and reloads the window (see `setWagePeriod`).

import { inCurrency, toPounds } from "./currency";
import { saveSnapshot } from "./restore";

/** The wage periods on offer, in the order of the menu. */
export const WAGE_PERIODS = ["weekly", "monthly", "yearly"] as const;

export type WagePeriod = (typeof WAGE_PERIODS)[number];

/** Weeks in each period, as Football Manager converts weekly wages: 52 weeks a year, and a twelfth of that a month. */
const WEEKS: Record<WagePeriod, number> = {
  weekly: 1,
  monthly: 52 / 12,
  yearly: 52,
};

/** Where the chosen wage period is kept. */
const STORAGE_KEY = "fmlibre.wagePeriod";

/** Whether `value` names one of the wage periods. */
export function isWagePeriod(value: unknown): value is WagePeriod {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(WEEKS, value);
}

/** The wage period the user chose earlier; weekly, as the game keeps wages, when none is saved or it cannot be read. */
function savedWagePeriod(): WagePeriod {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return isWagePeriod(saved) ? saved : "weekly";
  } catch {
    return "weekly";
  }
}

/** The wage period of this run. */
export const wagePeriod: WagePeriod = savedWagePeriod();

const weeks: number = WEEKS[wagePeriod];

/** Whether wages are shown over another period than the weekly amounts the game keeps. */
export const scalesWages = wagePeriod !== "weekly";

/** The editable fields whose stored i32 value is a weekly wage in pounds, rather than a one-off amount. */
const WAGE_FIELDS: ReadonlySet<string> = new Set([
  "contract.wage",
  "finance.wage_budget",
  "finance.total_wage_budget",
]);

/** Whether `key` names a field the game stores as pounds per week. */
export const isWageField = (key: string): boolean => WAGE_FIELDS.has(key);

/** A weekly wage the game keeps, in pounds, in the chosen currency and period, unrounded: for compact figures. */
export const inWagePeriod = (poundsPerWeek: number): number => inCurrency(poundsPerWeek) * weeks;

/** A weekly wage the game keeps, in pounds, as shown: in the chosen currency and period, to the whole unit. */
export const wageToShown = (poundsPerWeek: number): number => Math.round(inCurrency(poundsPerWeek) * weeks);

/**
 * The weekly pounds to write for a wage typed in the chosen currency and period: the nearest whole pound, as the game
 * keeps no less. Because every currency rate and period factor is at least 1, an amount shown from the game rounds back
 * to the exact weekly pounds it came from.
 */
export const wageToPounds = (shown: number): number => toPounds(shown / weeks);

/**
 * The smallest whole weekly pound whose shown wage is at least `shown`: for an inclusive minimum wage filter,
 * so no player shown below the bound matches.
 */
export function wageMinToPounds(shown: number): number {
  if (shown <= 0) {
    return 0;
  }
  let pounds = Math.max(0, Math.floor(toPounds(shown / weeks)));
  while (wageToShown(pounds) < shown) {
    pounds += 1;
  }
  while (pounds > 0 && wageToShown(pounds - 1) >= shown) {
    pounds -= 1;
  }
  return pounds;
}

/**
 * The largest whole weekly pound whose shown wage is at most `shown`: for an inclusive maximum wage filter,
 * so no player shown above the bound matches.
 */
export function wageMaxToPounds(shown: number): number {
  if (shown <= 0) {
    return 0;
  }
  let pounds = Math.max(0, Math.floor(toPounds(shown / weeks)));
  while (wageToShown(pounds + 1) <= shown) {
    pounds += 1;
  }
  while (pounds > 0 && wageToShown(pounds) > shown) {
    pounds -= 1;
  }
  return pounds;
}

/**
 * Converts a wage amount typed in `from` to the current wage period (in the same currency), rounded to the nearest
 * whole unit. Keeps wage filter bounds pointing at the same salary when the period changes.
 */
export function convertWageAmount(amount: number, from: WagePeriod): number {
  return from === wagePeriod ? amount : Math.round((amount * weeks) / WEEKS[from]);
}

/**
 * Makes `next` the wage period and reloads the window to apply it, as a new language or currency is (see `setLocale`
 * and `setCurrency`): the choice is saved first, and what the window shows too; when the choice cannot be saved, the
 * window is left alone.
 */
export function setWagePeriod(next: WagePeriod): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    return;
  }
  saveSnapshot();
  window.location.reload();
}
