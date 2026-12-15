// The Best XI view of Squad depth: the best eleven of the club for the tactic its first team plays, read through the
// game's tactics manager, place by place on a pitch: each place's position and roles, its first choice with his fit
// and, under him, the second. Under the pitch the total fit, who was left out, and a switch that counts the injured
// and the banned too. It is asked for when shown and again when the club is read again.

import { type CSSProperties, useEffect, useMemo, useState } from "react";
import { describeError, errorCode, formatNumber } from "./format";
import { positionLabel, scoutingText as text, squadText } from "./labels";
import { tierClass } from "./ProfileParts";
import { roleName } from "./ScoutParts";
import { bestEleven } from "./scoutApi";
import type { BestEleven, ElevenPick, Line, PlayerSummary, SquadReport, TacticSlot } from "./types";

/** Where each position stands on a pitch of five columns, attack at the top: [first column, columns, row]. */
const CELLS: Record<string, readonly [number, number, number]> = {
  st: [2, 3, 1],
  aml: [1, 1, 2],
  amc: [2, 3, 2],
  amr: [5, 1, 2],
  ml: [1, 1, 3],
  mc: [2, 3, 3],
  mr: [5, 1, 3],
  wbl: [1, 1, 4],
  dm: [2, 3, 4],
  wbr: [5, 1, 4],
  dl: [1, 1, 5],
  dc: [2, 3, 5],
  dr: [5, 1, 5],
  gk: [2, 3, 6],
};

/** The row of a place whose position is not known, from its line; it then stands in the middle. */
const LINE_ROWS: Record<Line, number> = {
  striker: 1,
  attackingMidfield: 2,
  wide: 2,
  centralMidfield: 3,
  defensiveMidfield: 4,
  wingBack: 4,
  fullBack: 5,
  centreBack: 5,
  goalkeeper: 6,
};

const cellOf = (place: TacticSlot): readonly [number, number, number] =>
  (place.position !== null ? CELLS[place.position] : undefined) ?? [2, 3, place.line ? LINE_ROWS[place.line] : 3];

const oneDecimal = (value: number) => formatNumber(value, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

type Place = BestEleven["places"][number];

export function ScoutEleven({ report, onOpen }: { report: SquadReport; onOpen: (player: PlayerSummary) => void }) {
  const [withUnavailable, setWithUnavailable] = useState(false);
  const [eleven, setEleven] = useState<BestEleven | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [noTactic, setNoTactic] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Asked again when the club is read again (a new report) or the switch changes; a late answer to an old ask is
  // dropped.
  useEffect(() => {
    let live = true;
    setLoading(true);
    bestEleven(withUnavailable).then(
      (found) => {
        if (live) {
          setEleven(found);
          setError(null);
          setNoTactic(null);
          setLoading(false);
        }
      },
      (e) => {
        if (live) {
          setEleven(null);
          if (errorCode(e) === "scouting.noTactic") {
            setNoTactic(describeError(e));
            setError(null);
          } else {
            setNoTactic(null);
            setError(describeError(e));
          }
          setLoading(false);
        }
      },
    );
    return () => {
      live = false;
    };
  }, [report, withUnavailable]);

  // The squad's players as the report has them, for their profiles.
  const players = useMemo(
    () => new Map(report.lines.flatMap((line) => [...line.players, ...line.cover]).map((d) => [d.player.uid, d.player])),
    [report],
  );

  if (noTactic !== null) {
    return <p className="note scout-eleven-note">{noTactic}</p>;
  }
  if (error !== null) {
    return <div className="banner scout-banner">{error}</div>;
  }
  if (eleven === null) {
    return <p className="empty">{loading ? text.reading : ""}</p>;
  }

  // The places of one cell side by side, in the tactic's order.
  const cells = new Map<string, { at: readonly [number, number, number]; places: Place[] }>();
  for (const place of eleven.places) {
    const at = cellOf(place.place);
    const key = at.join(":");
    const cell = cells.get(key) ?? { at, places: [] };
    cell.places.push(place);
    cells.set(key, cell);
  }
  const why = (injured: boolean, banned: boolean) =>
    [injured && squadText.injured, banned && squadText.banned]
      .filter((word): word is string => typeof word === "string")
      .map((word) => word.toLocaleLowerCase())
      .join(", ");
  const leftOut = eleven.leftOut.map((p) => `${p.name} (${why(p.injured, p.banned)})`).join(", ");

  return (
    <div className="scout-eleven" aria-busy={loading || undefined}>
      <div className="scout-big-pitch scout-eleven-pitch" role="group" aria-label={text.depth.views.eleven}>
        <svg className="scout-pitch-lines" viewBox="0 0 300 420" preserveAspectRatio="none" aria-hidden="true">
          <rect x="6" y="6" width="288" height="408" rx="2" />
          <line x1="6" y1="210" x2="294" y2="210" />
          <circle cx="150" cy="210" r="34" />
          <rect x="70" y="6" width="160" height="58" />
          <rect x="112" y="6" width="76" height="22" />
          <rect x="70" y="356" width="160" height="58" />
          <rect x="112" y="392" width="76" height="22" />
        </svg>
        {[...cells.values()].map(({ at: [column, span, row], places }) => (
          <div
            key={`${row}:${column}`}
            className="scout-eleven-cell"
            style={{ gridColumn: `${column} / span ${span}`, gridRow: row } as CSSProperties}
          >
            {places.map((place) => (
              <ElevenPlace key={place.place.index} place={place} players={players} onOpen={onOpen} />
            ))}
          </div>
        ))}
      </div>
      <div className="scout-eleven-foot">
        <span className="scout-eleven-total">{text.depth.eleven.total(oneDecimal(eleven.total))}</span>
        {eleven.leftOut.length > 0 && (
          <span className="scout-eleven-left muted">{text.depth.eleven.leftOut(leftOut)}</span>
        )}
        <label className="scout-check">
          <input
            type="checkbox"
            checked={withUnavailable}
            onChange={(e) => setWithUnavailable(e.currentTarget.checked)}
          />
          {text.depth.eleven.withUnavailable}
        </label>
      </div>
    </div>
  );
}

/** One place: its position, its two roles, its first choice with his fit, and the second under him. */
function ElevenPlace({
  place: { place, first, second },
  players,
  onOpen,
}: {
  place: Place;
  players: Map<number, PlayerSummary>;
  onOpen: (player: PlayerSummary) => void;
}) {
  const position =
    place.position !== null ? positionLabel(place.position) : place.line !== null ? text.lines[place.line] : "?";
  const roles = [place.inPossession, place.outOfPossession].map((key) => (key === null ? "?" : roleName(key))).join(" · ");
  const name = (pick: ElevenPick) => {
    const player = players.get(pick.uid);
    return player ? (
      <button
        type="button"
        className="name-link scout-eleven-name"
        aria-haspopup="dialog"
        title={text.openProfile}
        data-mini={`player:${pick.uid}`}
        onClick={() => onOpen(player)}
      >
        {pick.name}
      </button>
    ) : (
      <span className="scout-eleven-name">{pick.name}</span>
    );
  };
  return (
    <div className="scout-eleven-place" data-index={place.index} data-empty={first === null || undefined}>
      <span className="scout-spot-name">{position}</span>
      <span className="scout-eleven-roles" data-tip={roles}>
        {roles}
      </span>
      {first === null ? (
        <span className="muted">{text.depth.eleven.nobody}</span>
      ) : (
        <span className="scout-eleven-first">
          {name(first)}
          <span className={`value ${tierClass(Math.round(first.fit))}`}>{oneDecimal(first.fit)}</span>
        </span>
      )}
      {second !== null && (
        <span className="scout-eleven-second">
          {name(second)}
          <span>{oneDecimal(second.fit)}</span>
        </span>
      )}
    </div>
  );
}
