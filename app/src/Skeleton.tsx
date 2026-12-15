// The shape of what is being read, in grey bars, where the words "Loading…" stood: the rows of a table, the groups of
// a profile, the blocks of the My club page, a whole list. They are still (no shimmer, nothing moves), they are only
// decoration (`aria-hidden`: the words stay beside them for screen readers, in `.sr-only`), and they take the room
// the content will take, so the page does not jump when it comes. Their styles are in App.css beside the styles of what
// they stand for.
//
// None of them uses the classes or elements the smoke tests wait for (`table.grid tbody tr`, `.stat`, `.search input`):
// a test that waits for the rows still waits for the real ones.

import { useEffect, useState, type ReactNode } from "react";

/** How long a read lasts before its skeleton shows, in milliseconds: one that takes a few milliseconds shows none. */
const WAIT = 120;

/** False until `ms` milliseconds after the component that asks was mounted, then true. */
export function useDelayed(ms: number): boolean {
  const [due, setDue] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setDue(true), ms);
    return () => clearTimeout(timer);
  }, [ms]);
  return due;
}

/** Its children once the wait (see `WAIT`) is over; nothing before. */
function Delayed({ children }: { children: ReactNode }) {
  return useDelayed(WAIT) ? children : null;
}

/** One grey bar as wide as `width` of its box, as tall as a part of a line of text. */
function Bar({ width }: { width: string }) {
  return <span className="skeleton-bar" style={{ width }} />;
}

/** The widths of the names down a column, so that the bars do not read as a ruled block. */
const NAME_WIDTHS = ["72%", "56%", "64%", "48%", "68%", "60%"];

/** The rows themselves, with no wait: `SkeletonRows` and `SkeletonWorkspace` wait once for all of them. */
function Rows({ rows, columns }: { rows: number; columns: number }) {
  return (
    <div className="skeleton-rows">
      {Array.from({ length: rows }, (_, row) => (
        <div key={row} className="skeleton-row">
          {Array.from({ length: columns }, (_, column) => (
            <span key={column} className="skeleton-cell">
              <Bar width={column === 0 ? NAME_WIDTHS[row % NAME_WIDTHS.length] : "60%"} />
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Bars laid out as `rows` rows of a table of `columns` columns (see `.grid`), the first column, the name, wider. */
export function SkeletonRows({ rows, columns }: { rows: number; columns: number }) {
  return (
    <Delayed>
      <div aria-hidden="true">
        <Rows rows={rows} columns={columns} />
      </div>
    </Delayed>
  );
}

/** How many rows each of the three columns of a player's profile holds: technical, mental and physical. */
const PROFILE_GROUPS = [14, 14, 8];

/** The body of a profile: three columns of short bars, as the attribute groups of a player's profile stand. */
export function SkeletonProfile() {
  return (
    <Delayed>
      <div className="profile-columns" aria-hidden="true">
        {PROFILE_GROUPS.map((lines, group) => (
          <div key={group} className="skeleton-group">
            <div className="skeleton-group-head">
              <Bar width="45%" />
            </div>
            {Array.from({ length: lines }, (_, line) => (
              <div key={line} className="skeleton-line">
                <Bar width={NAME_WIDTHS[(line + group) % NAME_WIDTHS.length]} />
                <Bar width="18px" />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Delayed>
  );
}

/** How many name lines a block of the My club page shows at most. */
const BLOCK_LINES = 4;

/** `count` outlines as the blocks of the My club page stand: a head, then a few short lines. */
export function SkeletonBlocks({ count }: { count: number }) {
  return (
    <Delayed>
      <div className="home-cards" aria-hidden="true">
        {Array.from({ length: count }, (_, block) => (
          <div key={block} className="skeleton-block">
            <div className="skeleton-block-head">
              <Bar width="55%" />
              <Bar width="16px" />
            </div>
            {Array.from({ length: BLOCK_LINES }, (_, line) => (
              <div key={line} className="skeleton-block-line">
                <Bar width={NAME_WIDTHS[(line + block) % NAME_WIDTHS.length]} />
              </div>
            ))}
          </div>
        ))}
      </div>
    </Delayed>
  );
}

/** The head of the My club page: the logo's square, the club's name and its manager's, over the page's rule. */
export function SkeletonHead() {
  return (
    <Delayed>
      <div className="home-head skeleton-head" aria-hidden="true">
        <span className="skeleton-logo" />
        <div className="home-id">
          <div className="skeleton-head-name">
            <Bar width="14rem" />
          </div>
          <Bar width="9rem" />
        </div>
      </div>
    </Delayed>
  );
}

/** Rows enough to fill the table of a list in a tall window; the table hides those that do not fit. */
const WORKSPACE_ROWS = 24;

/** The columns a list's skeleton has. */
const WORKSPACE_COLUMNS = 6;

/**
 * A whole list, for inside a `.workspace`: the toolbar's search box as an outline with a bar for its placeholder, the
 * head of the table, then its rows (see `SkeletonRows`).
 */
export function SkeletonWorkspace() {
  return (
    <Delayed>
      <div className="players" aria-hidden="true">
        <div className="skeleton-toolbar">
          <span className="skeleton-search">
            <Bar width="40%" />
          </span>
        </div>
        <div className="skeleton-table">
          <div className="skeleton-table-head" />
          <Rows rows={WORKSPACE_ROWS} columns={WORKSPACE_COLUMNS} />
        </div>
      </div>
    </Delayed>
  );
}
