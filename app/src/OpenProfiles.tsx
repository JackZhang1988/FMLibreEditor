// The profiles a list keeps open in tabs (see `ListBrowser`): the strip over the profile, with back and forward at its
// start and Side by side at its end, and the two buttons back and forward alone, which stand in the profile's head
// while there is no strip. The strip is in the look of the tabs a profile has inside (see ProfileTabs.tsx), smaller,
// as it is a level above them.

import { useLayoutEffect, useRef, type KeyboardEvent, type MouseEvent } from "react";
import { openProfilesText as text } from "./labels";
import { isMac } from "./shortcuts";

/** One tab of the strip: the profile it shows, and what the strip marks on it. */
export interface StripTab {
  id: number;
  /** The name of the profile it shows, cut short in the tab and whole in its note. */
  name: string;
  /** A pinned tab comes first, shows a pin in place of its close button, and is never replaced by a click on a row. */
  pinned: boolean;
  /** Whether its profile has edits that were not applied: a dot after the name. */
  pending: boolean;
}

/** What the strip and the buttons back and forward ask of the list. */
export interface StripActions {
  /** Shows the tab: the one on show, or with two side by side the one picked second (see `ListBrowser`). */
  show: (id: number) => void;
  /** Closes the tab, asking first while its profile has edits pending. */
  close: (id: number) => void;
  pin: (id: number, on: boolean) => void;
  /** Opens the tab's menu at `x`, `y`. */
  menu: (id: number, x: number, y: number) => void;
  /** Goes back (-1) or forward (1) through the profiles the tab on show showed. */
  go: (step: -1 | 1) => void;
  /** Shows two profiles side by side, or one again. */
  pair: () => void;
}

/** The ids of a tab of the strip `base` and of the box of its profile, which the tab names for assistive technology. */
export const stripTabId = (base: string, id: number) => `${base}-tab-${id}`;
export const stripPanelId = (base: string, id: number) => `${base}-panel-${id}`;

/**
 * The id of the tab to focus once the strip is drawn again: the strip stands in the head of the profile on show, so a
 * tab that is shown from the strip finds itself in a new strip, over its own profile.
 */
let focusAfterMove: string | null = null;

/** The keys of back and forward, as the notes show them: Alt with an arrow, Option with one on macOS. */
const BACK_KEYS = isMac ? "⌥←" : "Alt+←";
const FORWARD_KEYS = isMac ? "⌥→" : "Alt+→";

const BACK_ICON = "M12 4 6 10l6 6";
const FORWARD_ICON = "m8 4 6 6-6 6";
const CLOSE_ICON = "m6 6 8 8M14 6l-8 8";
const PIN_ICON = "M7.5 3h5M8.5 3v5L6 11h8l-2.5-3V3M10 11v6";
const PAIR_ICON = "M3 4h14v12H3zM10 4v12";

/** Whether the tab on show can go back, and forward. */
export interface NavState {
  back: boolean;
  forward: boolean;
}

/**
 * The buttons back and forward. At an end a button waits: dimmed, with the reason as its note, and still a Tab stop
 * (`aria-disabled`, not `disabled`, which would lose the focus on it).
 */
export function ProfileNav({ nav, go }: { nav: NavState; go: (step: -1 | 1) => void }) {
  return (
    <span className="profile-nav">
      <NavButton
        icon={BACK_ICON}
        can={nav.back}
        label={text.back}
        keys={BACK_KEYS}
        waits={text.noBack}
        onGo={() => go(-1)}
      />
      <NavButton
        icon={FORWARD_ICON}
        can={nav.forward}
        label={text.forward}
        keys={FORWARD_KEYS}
        waits={text.noForward}
        onGo={() => go(1)}
      />
    </span>
  );
}

interface NavButtonProps {
  icon: string;
  can: boolean;
  label: string;
  keys: string;
  waits: string;
  onGo: () => void;
}

function NavButton({ icon, can, label, keys, waits, onGo }: NavButtonProps) {
  return (
    <button
      type="button"
      className="icon-button profile-nav-button"
      aria-label={label}
      aria-disabled={!can || undefined}
      data-tip={can ? `${label} (${keys})` : waits}
      onClick={() => can && onGo()}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d={icon} />
      </svg>
    </button>
  );
}

interface OpenProfilesStripProps {
  /** The start of the ids of the tabs and of the boxes of their profiles (see `stripTabId`). */
  base: string;
  tabs: readonly StripTab[];
  /** The tab on show, which the keys reach; with two side by side, the other one shown is `beside`. */
  front: number | null;
  beside: number | null;
  nav: NavState;
  /** Whether the area is wide enough for two profiles side by side, and whether they are. */
  canPair: boolean;
  pair: boolean;
  actions: StripActions;
}

/**
 * The strip of the open profiles. A click on a tab shows it, the middle button closes it and the right one opens its
 * menu; the arrow keys, Home and End move between the tabs, as in any tab list, and Delete closes the one on show.
 * Where it is too narrow for all of them the tabs shrink, their names cut short.
 */
export function OpenProfilesStrip(props: OpenProfilesStripProps) {
  const { base, tabs, front, beside, nav, canPair, pair, actions } = props;
  const buttons = useRef(new Map<number, HTMLButtonElement>());

  useLayoutEffect(() => {
    if (focusAfterMove !== null) {
      document.getElementById(focusAfterMove)?.focus();
      focusAfterMove = null;
    }
  });

  /** Shows tab `id`, and keeps the focus on its tab where the strip had it. */
  const show = (id: number) => {
    if (id !== front && document.activeElement?.closest(".open-profiles")) {
      focusAfterMove = stripTabId(base, id);
    }
    actions.show(id);
    buttons.current.get(id)?.focus();
  };

  const keyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) {
      return;
    }
    // Delete closes the tab on show, and so does the key a Mac's keyboard has in its place, which is Backspace to the
    // page; the Menu key and Shift+F10 open its menu, under it.
    const closes = event.key === "Delete" || (isMac && event.key === "Backspace");
    if (front !== null && closes && !event.shiftKey) {
      event.preventDefault();
      actions.close(front);
      return;
    }
    if (front !== null && (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey))) {
      event.preventDefault();
      const box = buttons.current.get(front)?.getBoundingClientRect();
      if (box) {
        actions.menu(front, box.left, box.bottom);
      }
      return;
    }
    const at = tabs.findIndex((tab) => tab.id === front);
    const target =
      event.key === "ArrowRight"
        ? tabs[(at + 1) % tabs.length]
        : event.key === "ArrowLeft"
          ? tabs[(at - 1 + tabs.length) % tabs.length]
          : event.key === "Home"
            ? tabs[0]
            : event.key === "End"
              ? tabs[tabs.length - 1]
              : undefined;
    if (target !== undefined) {
      event.preventDefault();
      show(target.id);
    }
  };

  // The middle button closes a tab, as in a browser; it must not start the web view's scrolling by the pointer.
  const onMiddle = (event: MouseEvent, id: number) => {
    if (event.button === 1) {
      event.preventDefault();
      actions.close(id);
    }
  };

  const pairTip = pair ? text.single : text.pair;
  return (
    <div className="open-profiles">
      <ProfileNav nav={nav} go={actions.go} />
      <div className="open-profiles-tabs" role="tablist" aria-label={text.label} onKeyDown={keyDown}>
        {tabs.map((tab) => {
          const shown = tab.id === front;
          const className = ["open-profile", shown && "shown", tab.id === beside && "beside", tab.pinned && "pinned"];
          return (
            <div key={tab.id} className={className.filter(Boolean).join(" ")}>
              <button
                ref={(button) => {
                  if (button) {
                    buttons.current.set(tab.id, button);
                  } else {
                    buttons.current.delete(tab.id);
                  }
                }}
                type="button"
                role="tab"
                id={stripTabId(base, tab.id)}
                className="open-profile-tab"
                aria-selected={shown}
                aria-controls={stripPanelId(base, tab.id)}
                // Only the tab on show is a Tab stop; the arrow keys reach the others.
                tabIndex={shown ? 0 : -1}
                data-tip={tab.name}
                onClick={() => show(tab.id)}
                onMouseDown={(event) => event.button === 1 && event.preventDefault()}
                onAuxClick={(event) => onMiddle(event, tab.id)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  actions.menu(tab.id, event.clientX, event.clientY);
                }}
              >
                <span className="open-profile-name">{tab.name}</span>
                {tab.pending && (
                  <span className="tab-changed" role="img" aria-label={text.notApplied} data-tip={text.notApplied} />
                )}
              </button>
              {shown && !tab.pinned && (
                <TabButton
                  icon={PIN_ICON}
                  label={text.pin}
                  className="open-profile-pin"
                  onClick={() => actions.pin(tab.id, true)}
                />
              )}
              {tab.pinned ? (
                <TabButton
                  icon={PIN_ICON}
                  label={text.unpin}
                  className="open-profile-pin"
                  onClick={() => actions.pin(tab.id, false)}
                />
              ) : (
                <TabButton
                  icon={CLOSE_ICON}
                  label={text.close}
                  className="open-profile-close"
                  onClick={() => actions.close(tab.id)}
                />
              )}
            </div>
          );
        })}
      </div>
      {(canPair || pair) && (
        <button
          type="button"
          className="icon-button open-profiles-pair"
          aria-pressed={pair}
          aria-label={pairTip}
          data-tip={pairTip}
          onClick={actions.pair}
        >
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d={PAIR_ICON} />
          </svg>
        </button>
      )}
    </div>
  );
}

interface TabButtonProps {
  icon: string;
  label: string;
  className: string;
  onClick: () => void;
}

/** A small button of a tab: its pin, or its close button. Out of the Tab order: the keys of the tab do the same. */
function TabButton({ icon, label, className, onClick }: TabButtonProps) {
  return (
    <button
      type="button"
      className={`open-profile-button ${className}`}
      aria-label={label}
      data-tip={label}
      tabIndex={-1}
      onClick={onClick}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d={icon} />
      </svg>
    </button>
  );
}
