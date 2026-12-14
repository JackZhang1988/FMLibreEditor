import { invoke } from "@tauri-apps/api/core";

/** True inside the Tauri app; false in a plain browser, where fixtures stand in for the game. */
export const inTauri = "__TAURI_INTERNALS__" in window;

/** How long the calls of one command took, as the window saw them, in milliseconds. */
export interface CommandTiming {
  calls: number;
  last: number;
  worst: number;
  total: number;
}

/** By command, since the window was loaded: what Copy diagnostics adds to its report, and the smoke tests read. */
const timings = new Map<string, CommandTiming>();

function took(command: string, ms: number): void {
  const timing = timings.get(command) ?? { calls: 0, last: 0, worst: 0, total: 0 };
  timing.calls += 1;
  timing.last = ms;
  timing.worst = Math.max(timing.worst, ms);
  timing.total += ms;
  timings.set(command, timing);
}

/** How long each command took, by its name. */
export function commandTimings(): Record<string, CommandTiming> {
  return Object.fromEntries(timings);
}

/** How many commands the report lists: the slowest. */
const REPORTED = 15;

/**
 * The lines Copy diagnostics adds to the report: the commands that took longest, slowest first. In English whatever
 * the language of the app, as the rest of the report is.
 */
export function timingsReport(): string {
  const slowest = [...timings].sort(([, a], [, b]) => b.worst - a.worst).slice(0, REPORTED);
  if (slowest.length === 0) {
    return "";
  }
  const lines = slowest.map(
    ([command, timing]) =>
      `  ${command}: ${timing.calls} calls, ${Math.round(timing.last)} ms last, ${Math.round(timing.worst)} ms worst`,
  );
  return ["Slowest commands, as the window saw them:", ...lines].join("\n") + "\n";
}

declare global {
  interface Window {
    /** For the smoke tests, and for a look from the developer tools. */
    fmlibreTimings?: typeof commandTimings;
  }
}
window.fmlibreTimings = commandTimings;

/** Calls a Rust command, or its fixture stand-in when the UI runs in a plain browser. */
export async function call<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const start = performance.now();
  try {
    if (inTauri) {
      return await invoke<T>(command, args);
    }
    const { mockInvoke } = await import("./dev/mock");
    return await mockInvoke<T>(command, args);
  } finally {
    took(command, performance.now() - start);
  }
}
