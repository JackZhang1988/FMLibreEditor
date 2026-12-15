import { useEffect, useRef, useState } from "react";
import { graphicsText } from "./labels";
import { retryMissingPictures } from "./Picture";
import { graphicsInfo } from "./pictures";
import type { GraphicsCounts, GraphicsInfo } from "./types";

const text = graphicsText;

/** How often the app is asked while it is still reading the packs, and for how long at most. */
const POLL_MS = 1000;
const POLL_FOR_MS = 20_000;

/** What the status bar knows about the packs. `info` is null when the app could not say, or never finished reading. */
type Graphics = { phase: "asking" } | { phase: "reading" } | { phase: "known"; info: GraphicsInfo | null };

/**
 * Asks the app about the graphics packs. It reads them in the background when it starts, which takes under a second,
 * so while it says it is not ready the question is repeated every second, for twenty at most. Pictures asked for in
 * the meantime were answered 404, so they are told to ask again once the packs are ready. The game's own pictures come
 * with a connection to the game, so the app is asked again whenever `game` (the process connected to) changes; the
 * line keeps what it said until the answer comes.
 */
function useGraphics(game: number | null): Graphics {
  const [graphics, setGraphics] = useState<Graphics>({ phase: "asking" });
  // Whether the game's pictures were there at the last answer: pictures missing before they came are asked for again.
  const hadGame = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const giveUpAt = Date.now() + POLL_FOR_MS;
    // Whether an answer said "not ready": only then can a picture have been asked for too early.
    let waited = false;

    const ask = async () => {
      let info: GraphicsInfo | null = null;
      try {
        info = await graphicsInfo();
      } catch {
        // No answer: there is nothing to wait for, and the packs cannot be shown.
      }
      if (cancelled) {
        return;
      }
      if (info !== null && !info.ready && Date.now() < giveUpAt) {
        waited = true;
        setGraphics({ phase: "reading" });
        timer = setTimeout(ask, POLL_MS);
        return;
      }
      const hasGame = Boolean(info?.ready && info.game);
      if ((waited && info?.ready) || (hasGame && !hadGame.current)) {
        retryMissingPictures();
      }
      hadGame.current = hasGame;
      setGraphics({ phase: "known", info: info?.ready ? info : null });
    };
    void ask();

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [game]);

  return graphics;
}

/** Whether the packs, or the game, hold any picture at all. */
const hasPictures = (counts: GraphicsCounts): boolean =>
  counts.clubLogos + counts.faces + counts.flags + counts.competitionLogos > 0;

/**
 * What the pictures come from, as lines for the note of the status bar at the foot of the window: how many club logos,
 * flags and faces the graphics packs hold, or that there are no packs and where they go, and once the app is
 * connected, how many the game itself has, which are shown where the packs have none. `game` is the process id of the
 * game the app is connected to; null when it is not. No lines until the app has answered.
 */
export function useGraphicsNotes(game: number | null): string[] {
  const graphics = useGraphics(game);
  if (graphics.phase === "asking") {
    return [];
  }
  if (graphics.phase === "reading") {
    return [text.reading];
  }
  const { info } = graphics;
  const lines =
    info !== null && hasPictures(info.counts) ? [text.summary(info.counts)] : [text.none, text.noneHint];
  if (info?.root) {
    lines.push(info.root);
  }
  if (info?.game && hasPictures(info.game)) {
    lines.push(text.game(info.game));
  }
  return lines;
}
