// The theme of the UI: as the system is, light, dark, navy, black or high contrast. The choice is saved, and applied as
// soon as this module loads (see `main.tsx`), so that the window opens in it. The root always carries the theme in use
// as `data-theme`, which is all App.css goes by: for "system" it is "light" or "dark" as the system has it, and follows
// the system's setting while the window is open. Unlike the language and the currency, a new theme needs no reload:
// it takes effect at once.

export type Theme = "system" | "light" | "dark" | "navy" | "black" | "contrast";

/** The choices, in the order of the settings menu. */
export const THEMES: readonly Theme[] = ["system", "light", "dark", "navy", "black", "contrast"];

const STORAGE_KEY = "fmlibre.theme";

/** The system's dark mode, where the window can ask for it. */
const systemDark: MediaQueryList | null =
  typeof window.matchMedia === "function" ? window.matchMedia("(prefers-color-scheme: dark)") : null;

function readTheme(): Theme {
  try {
    const value = window.localStorage.getItem(STORAGE_KEY);
    const saved = THEMES.find((choice) => choice === value);
    if (saved) {
      return saved;
    }
  } catch {
    // Without storage the theme follows the system.
  }
  return "system";
}

/** The theme chosen. */
export let theme: Theme = readTheme();

const listeners = new Set<() => void>();

/** Calls `listener` whenever the theme in use changes: chosen anew, or the system's setting while it is followed. */
export function onThemeChange(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function applyTheme(): void {
  const shown = theme === "system" ? (systemDark?.matches ? "dark" : "light") : theme;
  document.documentElement.setAttribute("data-theme", shown);
  listeners.forEach((listener) => listener());
}

applyTheme();
systemDark?.addEventListener("change", () => {
  if (theme === "system") {
    applyTheme();
  }
});

/** Saves and applies a theme, at once and without a reload, so that edits pending in an open profile stay. */
export function setTheme(next: Theme): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    // Not saved, but still applied until the app closes.
  }
  theme = next;
  applyTheme();
}
