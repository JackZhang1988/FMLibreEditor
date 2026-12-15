// The menu a row of the player and staff lists opens on the right mouse button, or on the Menu key or Shift+F10 (see
// `ListBrowser`): drawn over the window at the pointer, built as the squad's More actions menu is (`TeamActionMenu`),
// with its items' roles, the arrow keys, Escape and the focus back on the row.

import { Fragment, useEffect, useLayoutEffect, useRef, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";

/** The room the menu keeps between itself and the edge of the window. */
const GAP = 4;

/** One item of a row's menu. */
export interface RowMenuItem {
  /** What it is, unique in the menu. */
  id: string;
  label: string;
  /** Its note, shown beside the menu: why it waits, where it does. Kept short. */
  title?: string;
  /** Whether there is nothing it can do now: the item is dimmed, and its note says why. */
  waiting?: boolean;
  /** Whether it opens a dialog. */
  dialog?: boolean;
  /** Whether a rule stands above it. */
  rule?: boolean;
  run: () => void;
}

interface RowMenuProps {
  /** Where it opens: the window's coordinates of the pointer, or of the row's start for the keys. */
  x: number;
  y: number;
  /** Its name for assistive technology. */
  label: string;
  items: readonly RowMenuItem[];
  /** Closes it; `refocus` gives the focus back to the row it was opened on. */
  onClose: (refocus: boolean) => void;
}

/** A row's menu, open at `x`, `y`. */
export function RowMenu({ x, y, label, items, onClose }: RowMenuProps) {
  const menu = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  useLayoutEffect(() => {
    close.current = onClose;
  });

  // Once it is on screen it moves above the pointer if it would run off the bottom of the window, and left of it if
  // it would run off its right edge; then its first item takes focus.
  useLayoutEffect(() => {
    const list = menu.current;
    if (list === null) {
      return;
    }
    const { height, width } = list.getBoundingClientRect();
    if (y + height > window.innerHeight - GAP) {
      list.style.top = `${Math.max(GAP, y - height)}px`;
    }
    const room = document.documentElement.clientWidth - GAP;
    if (x + width > room) {
      list.style.left = `${Math.max(GAP, x - width)}px`;
    }
    list.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
  }, [x, y]);

  // A press elsewhere closes it, and so does a scroll or a resize: the row moves with the list, the menu does not.
  useEffect(() => {
    const pressed = (event: Event) => {
      if (event.target instanceof Node && menu.current?.contains(event.target)) {
        return;
      }
      close.current(false);
    };
    const hide = () => close.current(false);
    document.addEventListener("pointerdown", pressed, true);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("resize", hide);
    return () => {
      document.removeEventListener("pointerdown", pressed, true);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("resize", hide);
    };
  }, []);

  const pick = (item: RowMenuItem) => {
    if (item.waiting) {
      return;
    }
    onClose(true);
    item.run();
  };

  const keyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'));
    const at = buttons.findIndex((button) => button === document.activeElement);
    let next: HTMLElement | undefined;
    switch (event.key) {
      case "ArrowDown":
        next = buttons[(at + 1) % buttons.length];
        break;
      case "ArrowUp":
        next = buttons[(at - 1 + buttons.length) % buttons.length];
        break;
      case "Home":
        next = buttons[0];
        break;
      case "End":
        next = buttons[buttons.length - 1];
        break;
      case "Escape":
        // A profile beside the list closes on Escape too: this one is the menu's.
        event.stopPropagation();
        event.preventDefault();
        onClose(true);
        return;
      case "Tab":
        event.preventDefault();
        onClose(true);
        return;
      default:
        return;
    }
    event.preventDefault();
    next?.focus();
  };

  return createPortal(
    <div
      ref={menu}
      className="squad-menu squad-actions-menu row-menu"
      role="menu"
      data-takes-escape
      data-tip-beside
      aria-label={label}
      style={{ top: y, left: x }}
      onKeyDown={keyDown}
      // The web view's own menu has no place over this one.
      onContextMenu={(event) => event.preventDefault()}
    >
      {items.map((item, at) => (
        <Fragment key={item.id}>
          {item.rule && at > 0 && <div className="squad-menu-rule" role="separator" />}
          <button
            type="button"
            role="menuitem"
            tabIndex={-1}
            // Dimmed, not disabled: the keys still reach it, and its note says why it waits.
            aria-disabled={item.waiting || undefined}
            aria-haspopup={item.dialog ? "dialog" : undefined}
            data-tip={item.title || undefined}
            onClick={() => pick(item)}
          >
            {item.label}
          </button>
        </Fragment>
      ))}
    </div>,
    document.body,
  );
}
