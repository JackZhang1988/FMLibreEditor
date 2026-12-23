// The More actions menu of a squad: the actions on the whole team one at a time, Heal all to Max tactics, which Team at
// its best does together, then Set tactics and Batch traits, which open their dialogs, less those the user made
// buttons in the row, and last Choose buttons, which picks those (see `SquadTab`). The tab's controls sit in a box that
// scrolls, which would cut a menu off at its edge, so the menu is drawn over the window, under its button (above it
// where the window has no room below). The Recipes button of a player's and a club's profile is the same button and
// menu, with its own name (see `RecipeMenu`).
//
// What an item does is its note (see `Tips`), which shows beside the menu while the pointer is on the item or the keys
// have reached it.

import { Fragment, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref } from "react";
import { createPortal } from "react-dom";
import { squadText as text } from "./labels";
import type { TeamAction } from "./types";
import { EditorContext } from "./useProfileEditing";

/** The room the menu keeps between itself and its button, and between itself and the edge of the window. */
const GAP = 4;

/** Where the open menu hangs: the window's coordinates of its button, and the element it is drawn in. */
interface Anchor {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /**
   * The dialog the button is in, or else the page: a dialog keeps focus and the keys to itself (see `useModal`), so a
   * menu of a button inside one, such as Recipes in the profile of a player opened from a squad, is drawn inside it.
   */
  host: HTMLElement;
}

/** What an item of the menu does: an action on the team, or Set tactics or Batch traits, which open their dialogs. */
export type MenuItemAction = TeamAction | "setTactics" | "batchTraits";

/** One action of the menu, as its button in the row would have shown it. */
export interface MenuAction<A extends string = MenuItemAction> {
  action: A;
  label: string;
  /** Its note, shown beside the menu: what it does, or why it waits. Kept short. */
  title: string;
  /** Whether there is nothing it can do now: the item is dimmed, and says why. */
  waiting: boolean;
  /** Whether it opens a dialog first rather than writing at once. */
  dialog?: boolean;
  /** The heading of the section it starts or is part of, such as Templates in the Recipes menu; none for the first. */
  section?: string;
  /** Whether a rule without a heading stands above it, such as over Choose buttons at the end of More actions. */
  rule?: boolean;
  /** Whether it removes something or makes it worse (Release, Destroy): its words are red. */
  danger?: boolean;
}

interface TeamActionMenuProps<A extends string> {
  actions: readonly MenuAction<A>[];
  /** Whether the game can be written to: without it the button is disabled, and says why. */
  editable: boolean;
  /** Whether a write is under way: the menu waits for it. */
  busy: boolean;
  onPick: (action: A) => void;
  /** The More actions button, which takes focus back once a dialog one of its items opened is closed. */
  buttonRef?: Ref<HTMLButtonElement>;
  /** The button's name and hover text, and its classes, where it is not the squad's More actions. */
  label?: string;
  title?: string;
  className?: string;
  /** Called each time the menu opens, to read again what it lists. */
  onOpen?: () => void;
  /**
   * Whether the button is three dots with no words, as the menu of a profile's header is: `label` is then its name
   * for assistive technology and its note. The menu hangs from the button's right edge, where the header ends.
   */
  icon?: boolean;
}

/** The More actions button and, once it is pressed, its menu. */
export function TeamActionMenu<A extends string = MenuItemAction>(props: TeamActionMenuProps<A>) {
  const { actions, editable, busy, onPick, buttonRef, onOpen, icon = false } = props;
  const { label = text.moreActions, title = text.moreActionsTitle, className = "squad-action squad-more" } = props;
  const { readOnlyNote } = useContext(EditorContext);
  const [anchor, setAnchor] = useState<Anchor | null>(null);
  const button = useRef<HTMLButtonElement | null>(null);
  const menu = useRef<HTMLDivElement>(null);
  const open = anchor !== null;

  // The button is the menu's own, and the squad's too where it asks for it.
  const setButton = useCallback(
    (node: HTMLButtonElement | null) => {
      button.current = node;
      if (typeof buttonRef === "function") {
        buttonRef(node);
      } else if (buttonRef) {
        buttonRef.current = node;
      }
    },
    [buttonRef],
  );

  const show = () => {
    const box = button.current?.getBoundingClientRect();
    if (box) {
      const host = button.current?.closest<HTMLElement>('[aria-modal="true"]') ?? document.body;
      setAnchor({ left: box.left, right: box.right, top: box.top, bottom: box.bottom, host });
      onOpen?.();
    }
  };

  const close = (refocus: boolean) => {
    setAnchor(null);
    if (refocus) {
      button.current?.focus();
    }
  };

  // Once the menu is on screen it moves above its button if it would run off the bottom of the window, and left if it
  // would run off its right edge; then its first item takes focus.
  useLayoutEffect(() => {
    const list = menu.current;
    if (anchor === null || list === null) {
      return;
    }
    const { height, width } = list.getBoundingClientRect();
    if (anchor.bottom + GAP + height > window.innerHeight - GAP) {
      list.style.top = `${Math.max(GAP, anchor.top - GAP - height)}px`;
    }
    const room = document.documentElement.clientWidth - GAP;
    // An icon's menu ends where its button does; any menu stays inside the window.
    const left = icon ? anchor.right - width : anchor.left;
    list.style.left = `${Math.max(GAP, Math.min(left, room - width))}px`;
    list.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [anchor, icon]);

  // A press elsewhere closes it, and so does a scroll or a resize: the button moves with the page, the menu does not.
  useEffect(() => {
    if (!open) {
      return;
    }
    const pressed = (event: Event) => {
      const target = event.target;
      if (target instanceof Node && (menu.current?.contains(target) || button.current?.contains(target))) {
        return;
      }
      setAnchor(null);
    };
    const hide = () => setAnchor(null);
    document.addEventListener("pointerdown", pressed, true);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("pointerdown", pressed, true);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, [open]);

  // A write that starts while it is open (from another control) closes it: its items would act on numbers out of date.
  useEffect(() => {
    if (busy) {
      setAnchor(null);
    }
  }, [busy]);

  const pick = (item: MenuAction<A>) => {
    if (item.waiting) {
      return;
    }
    close(true);
    onPick(item.action);
  };

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const at = items.findIndex((item) => item === document.activeElement);
    let next: HTMLElement | undefined;
    switch (event.key) {
      case "ArrowDown":
        next = items[(at + 1) % items.length];
        break;
      case "ArrowUp":
        next = items[(at - 1 + items.length) % items.length];
        break;
      case "Home":
        next = items[0];
        break;
      case "End":
        next = items[items.length - 1];
        break;
      case "Escape":
        // A profile behind closes on Escape too: this one is the menu's.
        event.stopPropagation();
        event.preventDefault();
        close(true);
        return;
      case "Tab":
        // Tab leaves the menu for the controls after its button.
        close(true);
        return;
      default:
        return;
    }
    event.preventDefault();
    next?.focus();
  };

  return (
    <>
      <button
        ref={setButton}
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={open}
        // While a write is under way the button is only dimmed (aria-disabled): a disabled button loses focus.
        aria-disabled={busy || undefined}
        aria-label={icon ? label : undefined}
        disabled={!editable}
        data-tip={editable ? (icon ? title || label : title) : readOnlyNote}
        onClick={() => {
          if (open) {
            setAnchor(null);
          } else if (!busy) {
            show();
          }
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowDown" && !open && !busy) {
            event.preventDefault();
            show();
          }
        }}
      >
        {icon ? (
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <circle cx="4.5" cy="10" r="1.4" />
            <circle cx="10" cy="10" r="1.4" />
            <circle cx="15.5" cy="10" r="1.4" />
          </svg>
        ) : (
          <>
            <span>{label}</span>
            <svg viewBox="0 0 20 20" aria-hidden="true">
              <path d="M5.5 8l4.5 4.5L14.5 8" />
            </svg>
          </>
        )}
      </button>
      {anchor !== null &&
        createPortal(
          <div
            ref={menu}
            className="squad-menu squad-actions-menu"
            role="menu"
            // Escape is the menu's: a dialog around it stays open.
            data-takes-escape
            // The items' notes hang beside the menu, where they cover none of its items.
            data-tip-beside
            aria-label={label}
            style={{ top: anchor.bottom + GAP, left: anchor.left }}
            onKeyDown={keyDown}
          >
            {actions.map((item, at) => (
              <Fragment key={item.action}>
                {item.section !== undefined && item.section !== actions[at - 1]?.section && (
                  <div className="squad-menu-section" role="presentation">
                    {item.section}
                  </div>
                )}
                {item.rule && at > 0 && <div className="squad-menu-rule" role="separator" />}
                <button
                  type="button"
                  role="menuitem"
                  tabIndex={-1}
                  // Dimmed, not disabled: the keys still reach it, and its note says why it waits.
                  aria-disabled={item.waiting || undefined}
                  aria-haspopup={item.dialog ? "dialog" : undefined}
                  className={item.danger ? "danger" : undefined}
                  data-action={item.action}
                  data-tip={item.title || undefined}
                  onClick={() => pick(item)}
                >
                  {item.label}
                </button>
              </Fragment>
            ))}
          </div>,
          anchor.host,
        )}
    </>
  );
}
