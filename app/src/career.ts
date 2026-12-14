// The career the game has loaded, as the app knows it: its name, whether it is a test save, and what is frozen and sped
// up in it. The Rust side tells a career from a copy of it by the save file the game has loaded; where it cannot tell,
// or the file is new to it, what was frozen waits for the user's word (see `CareerNotice`).

import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "./api";
import type { CareerInfo } from "./types";

/**
 * The career, asked whenever the app connects and whenever the data is read again (`version`). An answer that comes
 * back after a newer question is dropped, as it may be about the save before. While not connected, or when the
 * question fails, there is none.
 */
export function useCareer(connected: boolean, version: number) {
  const [career, setCareer] = useState<CareerInfo | null>(null);
  // How many questions were asked: only the answer to the last one counts.
  const asked = useRef(0);
  const [reloads, setReloads] = useState(0);

  useEffect(() => {
    const question = ++asked.current;
    if (!connected) {
      setCareer(null);
      return;
    }
    call<CareerInfo | null>("career").then(
      (answer) => question === asked.current && setCareer(answer),
      () => question === asked.current && setCareer(null),
    );
  }, [connected, version, reloads]);

  // A career set from another command's answer is newer than any question still out.
  const set = useCallback((next: CareerInfo | null) => {
    asked.current += 1;
    setCareer(next);
  }, []);

  const reload = useCallback(() => setReloads((count) => count + 1), []);

  return { career, set, reload };
}
