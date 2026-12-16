import { useState } from "react";

/**
 * The data version a view reads the game at: `version` while it is on show (`active`), and the one it was last shown at
 * while it is not. The data is read again after every change written; a view not on show reads it again when it is
 * shown, so that the commands of views nobody sees do not hold up the window's next question.
 */
export function useShownVersion(version: number, active: boolean): number {
  const [shown, setShown] = useState(version);
  if (active && shown !== version) {
    setShown(version);
  }
  return active ? version : shown;
}
