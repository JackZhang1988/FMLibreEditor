// The tabs of a player's, a member of staff's and a club's profile: the strip under the head, and the panels it opens.
// Every panel that holds the profile's values stays in the page, hidden while another tab is on show, so that the
// inputs of a profile being edited keep what was typed whatever tab is open. A tab whose panel holds a value that is
// being changed has a dot after its name.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { profileTabsText } from "./labels";
import type { PanelIds } from "./ProfileParts";
import type { ProfileEditing } from "./useProfileEditing";

/** The ids of the panel of tab `id` of the tab strip `base`, and whether it is hidden: `shown` is the tab on show. */
export function panelIds(base: string, id: string, shown: string): PanelIds {
  return { id: `${base}-${id}-panel`, labelledBy: `${base}-${id}`, hidden: id !== shown };
}

/** A tab's panel, hidden while another tab is on show; `className` lays out what is in it. */
/**
 * The room of a profile's tabs while the profile is read: as tall as the tabs, so that the body does not move down
 * when they come.
 */
export function TabsPlaceholder() {
  return <div className="profile-tabs-waiting" aria-hidden="true" />;
}

export function TabPanel({ ids, className, children }: { ids: PanelIds; className?: string; children?: ReactNode }) {
  return (
    <div className={className} role="tabpanel" id={ids.id} aria-labelledby={ids.labelledBy} hidden={ids.hidden}>
      {children}
    </div>
  );
}

/**
 * The tabs whose panels hold a value that is being changed: `tabOf` says which tab a field is in (null for a field of
 * the head, which is on show whatever the tab).
 */
export function useChangedTabs<T extends string>(
  editing: ProfileEditing,
  tabOf: (field: string) => T | null,
): ReadonlySet<T> {
  const { changes } = editing;
  return useMemo(
    () => new Set(changes.map((change) => tabOf(change.field.key)).filter((tab): tab is T => tab !== null)),
    [changes, tabOf],
  );
}

/**
 * Whether each tab has been on show: a panel that reads something of its own (the change log, the records of a
 * career) is filled the first time its tab is opened, and kept after that.
 */
export function useSeenTabs<T extends string>(shown: T): (tab: T) => boolean {
  const [seen, setSeen] = useState<ReadonlySet<T>>(() => new Set([shown]));
  if (!seen.has(shown)) {
    setSeen(new Set([...seen, shown]));
  }
  return (tab) => tab === shown || seen.has(tab);
}

interface ProfileTabsProps<T extends string> {
  /** The tabs, in their order. */
  tabs: readonly T[];
  /** The tab on show. */
  tab: T;
  /** The start of the ids of the tabs and their panels (see `panelIds`). */
  base: string;
  /** The name of the strip for assistive technology. */
  label: string;
  names: Record<T, string>;
  /** Why a tab cannot be opened now (the profile is being edited), for its hover text; undefined when it can. */
  locked?: (tab: T) => string | undefined;
  /** The tabs whose panels hold a value that is being changed (see `useChangedTabs`). */
  changed: ReadonlySet<T>;
  onSelect: (tab: T) => void;
}

/**
 * The strip of tabs under a profile's head. The arrow keys, Home and End move between the tabs that can be opened, as
 * in any tab list. Where the panel is too narrow for all of them the strip scrolls sideways, without a scroll bar.
 */
export function ProfileTabs<T extends string>(props: ProfileTabsProps<T>) {
  const { tabs, tab, base, label, names, locked, changed, onSelect } = props;
  const buttons = useRef<Partial<Record<T, HTMLButtonElement | null>>>({});
  const strip = useRef<HTMLDivElement>(null);
  const offered = tabs.filter((id) => locked?.(id) === undefined);

  // The tab on show is scrolled into the strip where the strip is too narrow for all of them; nothing else moves.
  useEffect(() => {
    const box = strip.current?.getBoundingClientRect();
    const button = buttons.current[tab]?.getBoundingClientRect();
    if (!strip.current || !box || !button) {
      return;
    }
    if (button.left < box.left) {
      strip.current.scrollLeft -= box.left - button.left;
    } else if (button.right > box.right) {
      strip.current.scrollLeft += button.right - box.right;
    }
  }, [tab]);

  const keyDown = (event: KeyboardEvent) => {
    // Alt with an arrow goes back and forward through the profiles a list's tab showed (see `ListBrowser`).
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    const at = offered.indexOf(tab);
    const target =
      event.key === "ArrowRight"
        ? offered[(at + 1) % offered.length]
        : event.key === "ArrowLeft"
          ? offered[(at - 1 + offered.length) % offered.length]
          : event.key === "Home"
            ? offered[0]
            : event.key === "End"
              ? offered[offered.length - 1]
              : undefined;
    if (target !== undefined) {
      event.preventDefault();
      onSelect(target);
      buttons.current[target]?.focus();
    }
  };

  return (
    <div ref={strip} className="profile-tabs" role="tablist" aria-label={label} onKeyDown={keyDown}>
      {tabs.map((id) => {
        const why = locked?.(id);
        return (
          <button
            key={id}
            ref={(button) => {
              buttons.current[id] = button;
            }}
            type="button"
            role="tab"
            id={`${base}-${id}`}
            className="profile-tab"
            aria-selected={id === tab}
            aria-controls={`${base}-${id}-panel`}
            // Only the tab that is open is a Tab stop; the arrow keys reach the others.
            tabIndex={id === tab ? 0 : -1}
            disabled={why !== undefined}
            title={why}
            onClick={() => onSelect(id)}
          >
            {names[id]}
            {changed.has(id) && <span className="tab-changed" role="img" aria-label={profileTabsText.hasChanges} />}
          </button>
        );
      })}
    </div>
  );
}
