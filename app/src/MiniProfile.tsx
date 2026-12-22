// The mini profile: who a name is, in a small box, while the pointer rests on the name. An element says whose mini
// profile it has in `data-mini` ("player:1234", "staff:1234" or "club:1234"), and the one `MiniProfiles` of the app
// shows it: the face or the logo, the name, and a few short lines from the row the lists have for them. Only where
// the UID is known already: a name is not looked up to find one.
//
// It works as the notes of the controls do (see `Tips`), and wins over them on such a name: it shows once the pointer
// has rested on the element for a moment, never for the keys, and goes when the pointer leaves it, on a press, a key, a
// scroll or a turn of the wheel, and when the element leaves the page. The box hangs under the element (over it at the
// foot of the window), inside the window's edges; the pointer goes through it, and it takes no focus.

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Ability } from "./Ability";
import { clubsByUid, playersByUid, staffByUid } from "./editing";
import { clubListText, jobLabel, positionLabel, profileText } from "./labels";
import { ClubLogo, NationFlag, PersonFace, PICTURE_SIZE, WithPicture } from "./Picture";
import { ReputationMeter } from "./ProfileParts";
import type { ClubSummary, PlayerSummary, StaffSummary } from "./types";

/** The room between the box and its element, and between the box and the edge of the window. */
const GAP = 4;

/** How long the pointer rests on a name before its mini profile shows, in milliseconds. */
const REST = 450;

/** How far under the pointer the box begins on an element that is taller than a line or two. */
const UNDER_POINTER = 20;

/** How many positions a player's mini profile shows, as the command palette does. */
const POSITIONS_SHOWN = 3;

/** Whom a mini profile is of: the row the lists have for them. */
type Found =
  | { kind: "player"; row: PlayerSummary }
  | { kind: "staff"; row: StaffSummary }
  | { kind: "club"; row: ClubSummary };

interface Shown {
  anchor: HTMLElement;
  found: Found;
}

/** The element whose mini profile `target` shows: itself, or the nearest element around it that has one. */
function anchorOf(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>("[data-mini]") : null;
}

/** Asks for the row of `key` ("player:1234"); null for a key that names no one, or a UID the game does not have. */
async function rowOf(key: string): Promise<Found | null> {
  const [kind, number] = key.split(":");
  const uid = Number(number);
  if (!Number.isInteger(uid)) {
    return null;
  }
  switch (kind) {
    case "player": {
      const [row] = await playersByUid([uid]);
      return row ? { kind, row } : null;
    }
    case "staff": {
      const [row] = await staffByUid([uid]);
      return row ? { kind, row } : null;
    }
    case "club": {
      const [row] = await clubsByUid([uid]);
      return row ? { kind, row } : null;
    }
    default:
      return null;
  }
}

/** A club after a person's name: its logo and its name; with none, `none` as the person's list says it. */
function ClubOf({ uid, name, none }: { uid: number | null; name: string | null; none: ReactNode }) {
  if (name === null) {
    return <span className="muted">{none}</span>;
  }
  return (
    <WithPicture inline picture={<ClubLogo uid={uid} name={name} size={PICTURE_SIZE.textLogo} />}>
      {name}
    </WithPicture>
  );
}

/** The current and the potential ability, as the profile's header names them. */
function Abilities({ current, potential }: { current: number; potential: number }) {
  return (
    <span className="mini-profile-abilities">
      <abbr title={profileText.currentAbility}>{profileText.currentAbilityShort}</abbr>
      <Ability value={current} />
      <abbr title={profileText.potentialAbility}>{profileText.potentialAbilityShort}</abbr>
      <Ability value={potential} />
    </span>
  );
}

/** The parts that are there, with a dot between them. */
function dotted(parts: ReactNode[]): ReactNode {
  return parts
    .filter((part) => part !== null && part !== undefined && part !== false && part !== "")
    .map((part, index) => (
      <span key={index}>
        {index > 0 && " · "}
        {part}
      </span>
    ));
}

/** What the box shows of whom it is about. */
function MiniContent({ found }: { found: Found }) {
  if (found.kind === "player") {
    const player = found.row;
    return (
      <>
        <PersonFace uid={player.uid} name={player.name} size={PICTURE_SIZE.mini} shirt club={player.clubUid} />
        <div className="mini-profile-text">
          <span className="mini-profile-name">{player.name}</span>
          <span className="mini-profile-line">
            {dotted([
              player.age !== null && profileText.age(player.age),
              player.nation !== null && (
                <WithPicture inline picture={<NationFlag uid={player.nationUid} />}>
                  {player.nation}
                </WithPicture>
              ),
              player.positions.slice(0, POSITIONS_SHOWN).map(positionLabel).join(", "),
            ])}
          </span>
          <span className="mini-profile-line">
            <ClubOf uid={player.clubUid} name={player.club} none={profileText.freeAgent} />
          </span>
          <Abilities current={player.currentAbility} potential={player.potentialAbility} />
        </div>
      </>
    );
  }
  if (found.kind === "staff") {
    const member = found.row;
    return (
      <>
        <PersonFace uid={member.uid} name={member.name} size={PICTURE_SIZE.mini} />
        <div className="mini-profile-text">
          <span className="mini-profile-name">{member.name}</span>
          <span className="mini-profile-line">
            {dotted([member.age !== null && profileText.age(member.age), jobLabel(member.job)])}
          </span>
          <span className="mini-profile-line">
            {/* As the staff list has it: "Unemployed" with no job at all, and nothing for a job at a club unknown. */}
            <ClubOf
              uid={member.clubUid}
              name={member.club}
              none={member.job === null ? profileText.unemployed : profileText.none}
            />
          </span>
          <Abilities current={member.currentAbility} potential={member.potentialAbility} />
        </div>
      </>
    );
  }
  const club = found.row;
  return (
    <>
      <ClubLogo uid={club.uid} name={club.name} size={PICTURE_SIZE.mini} />
      <div className="mini-profile-text">
        <span className="mini-profile-name">
          {club.name}
          {club.women && <span className="tag women">{clubListText.women}</span>}
        </span>
        <span className="mini-profile-line">
          {dotted([
            <WithPicture inline picture={<NationFlag uid={club.nationUid} />}>
              {club.nation ?? profileText.none}
            </WithPicture>,
            club.league,
          ])}
        </span>
        <span className="mini-profile-line">
          {clubListText.columns.reputation} <ReputationMeter value={club.reputation} />
        </span>
      </div>
    </>
  );
}

/**
 * Shows the mini profiles of the names marked `data-mini`. It is mounted once, by `App`, while the app is connected.
 * The rows it asks for are kept until `version` changes: the game data was read again.
 */
export function MiniProfiles({ version }: { version: number }) {
  const [shown, setShown] = useState<Shown | null>(null);
  const box = useRef<HTMLDivElement>(null);
  // Where the pointer was last, for a box under a wide or tall element.
  const pointer = useRef({ x: 0, y: 0 });
  // The rows asked for, by `data-mini`: each is asked once, and again only after the data was read again.
  const rows = useRef(new Map<string, Promise<Found | null>>());

  useEffect(() => {
    rows.current = new Map();
    setShown(null);
  }, [version]);

  useEffect(() => {
    // The element the pointer is on, while it rests there or its mini profile shows, and the key it has.
    let on: HTMLElement | null = null;
    let onKey = "";
    // The element a press, a key or a scroll put the mini profile away for, until the pointer leaves it.
    let quiet: HTMLElement | null = null;
    let timer: number | undefined;

    // The box follows its element: it goes when the element leaves the page or is given another name.
    const watcher = new MutationObserver(() => {
      if (on !== null && (!on.isConnected || on.dataset.mini !== onKey)) {
        forget();
      }
    });

    // The browser's own hover texts (`title`) of the element, of what it holds and of the cell around it, put away
    // while the pointer is on it: they would show over the box. They come back when the pointer leaves.
    let titles: { element: HTMLElement; title: string }[] = [];
    const takeTitles = (anchor: HTMLElement) => {
      const around = anchor.parentElement?.closest<HTMLElement>("[title]") ?? null;
      const titled = [anchor, ...anchor.querySelectorAll<HTMLElement>("[title]"), ...(around ? [around] : [])];
      for (const element of titled) {
        const title = element.getAttribute("title");
        if (title !== null) {
          titles.push({ element, title });
          element.removeAttribute("title");
        }
      }
    };
    const giveTitles = () => {
      for (const { element, title } of titles) {
        if (element.isConnected && !element.hasAttribute("title")) {
          element.setAttribute("title", title);
        }
      }
      titles = [];
    };

    const forget = () => {
      window.clearTimeout(timer);
      watcher.disconnect();
      giveTitles();
      on = null;
      setShown(null);
    };

    const ask = (key: string): Promise<Found | null> => {
      let row = rows.current.get(key);
      if (row === undefined) {
        const known = rows.current;
        row = rowOf(key);
        known.set(key, row);
        // A failed answer is not kept: the next rest asks again.
        row.catch(() => known.delete(key));
      }
      return row;
    };

    const over = (event: PointerEvent) => {
      if (event.pointerType === "touch") {
        return;
      }
      pointer.current = { x: event.clientX, y: event.clientY };
      const anchor = anchorOf(event.target);
      if (anchor !== quiet) {
        quiet = null;
      }
      if (anchor === on || anchor === quiet) {
        return;
      }
      forget();
      const key = anchor?.dataset.mini?.trim() ?? "";
      if (anchor === null || key === "") {
        return;
      }
      on = anchor;
      onKey = key;
      takeTitles(anchor);
      timer = window.setTimeout(() => {
        ask(key).then(
          (found) => {
            // Nothing shows for a UID the game does not have, nor once the pointer has moved on.
            if (found !== null && on === anchor && onKey === key && anchor.isConnected) {
              watcher.observe(document.body, {
                subtree: true,
                childList: true,
                attributes: true,
                attributeFilter: ["data-mini"],
              });
              setShown({ anchor, found });
            }
          },
          () => {
            // Nothing to show: the name stays as it is.
          },
        );
      }, REST);
    };

    const move = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
    };

    // The pointer left the window.
    const out = (event: PointerEvent) => {
      if (event.relatedTarget === null) {
        quiet = null;
        forget();
      }
    };

    // A press, a key, a scroll or the wheel puts the mini profile away, as the browser does with its own notes.
    const hush = () => {
      if (on !== null) {
        quiet = on;
        forget();
      }
    };

    const keyDown = (event: KeyboardEvent) => {
      if (event.key !== "Shift" && event.key !== "Control" && event.key !== "Alt" && event.key !== "Meta") {
        hush();
      }
    };

    document.addEventListener("pointerover", over, true);
    document.addEventListener("pointermove", move, { capture: true, passive: true });
    document.addEventListener("pointerout", out, true);
    document.addEventListener("pointerdown", hush, true);
    window.addEventListener("keydown", keyDown, true);
    window.addEventListener("scroll", hush, true);
    window.addEventListener("wheel", hush, { capture: true, passive: true });
    return () => {
      window.clearTimeout(timer);
      watcher.disconnect();
      document.removeEventListener("pointerover", over, true);
      document.removeEventListener("pointermove", move, true);
      document.removeEventListener("pointerout", out, true);
      document.removeEventListener("pointerdown", hush, true);
      window.removeEventListener("keydown", keyDown, true);
      window.removeEventListener("scroll", hush, true);
      window.removeEventListener("wheel", hush, true);
    };
  }, []);

  // Where the box goes: under the element near the pointer, over it at the foot of the window, inside its edges.
  useLayoutEffect(() => {
    const card = box.current;
    if (shown === null || card === null) {
      return;
    }
    const at = shown.anchor.getBoundingClientRect();
    const { width, height } = card.getBoundingClientRect();
    const right = document.documentElement.clientWidth - GAP;
    const bottom = window.innerHeight - GAP;
    const { x, y } = pointer.current;
    const left = Math.max(at.left, Math.min(x - width / 2, at.right - width));
    let top = Math.min(at.bottom + GAP, y + UNDER_POINTER);
    if (top + height > bottom) {
      const over = Math.max(at.top - GAP - height, y - UNDER_POINTER - height);
      top = over >= GAP ? over : top;
    }
    card.style.left = `${Math.round(Math.max(GAP, Math.min(left, right - width)))}px`;
    card.style.top = `${Math.round(Math.max(GAP, Math.min(top, bottom - height)))}px`;
  }, [shown]);

  return shown === null
    ? null
    : createPortal(
        <div ref={box} className="mini-profile" role="tooltip">
          <MiniContent found={shown.found} />
        </div>,
        document.body,
      );
}
