import { memo, useState } from "react";
import { PLAYER_COLUMNS, PLAYER_DEFAULT_COLUMNS, sortName, useTableLayout } from "./columns";
import { ComparisonTray } from "./Comparison";
import { ExportButton } from "./ExportDialog";
import { useKept } from "./kept";
import { playerListText } from "./labels";
import { ListBrowser, type ListRequest } from "./ListBrowser";
import { MassEditButton } from "./MassEditDialog";
import { countFilters, PlayerFilterBar, toPlayerFilter, type PlayerFilterFields } from "./PlayerFilters";
import { PlayerProfile } from "./PlayerProfile";
import { restored, useSnapshot } from "./restore";
import { SavedFilterControls } from "./SavedFilterControls";
import { PLAYER_FILTERS, readFields, readOrder } from "./savedFilters";
import type { PlayerOrder, PlayerSummary } from "./types";
import type { Comparison } from "./useComparison";

const text = playerListText;

/** What the list is in until a column header is clicked: the best players first. */
const DEFAULT_ORDER: PlayerOrder = { by: "currentAbility", ascending: false };

/** The columns whose first click sorts from A to Z or from the earliest date; the numbers start with the highest. */
const FIRST_ASCENDING: ReadonlySet<string> = new Set(["name", "nation", "club", "contractExpires", "fullName"]);

/** Where the layout of the list's columns is kept (see columns.tsx). */
const LAYOUT_KEY = "fmlibre.table.players";

/** The name of what the list is sorted by, as the line beside the search box says it. */
function sortedName(by: PlayerOrder["by"]): string {
  return Object.prototype.hasOwnProperty.call(text.sortNames, by)
    ? text.sortNames[by as keyof typeof text.sortNames]
    : sortName(PLAYER_COLUMNS, by);
}

interface PlayerBrowserProps {
  version: number;
  active: boolean;
  /** Whether the game's layout tells women from men, for the filter that keeps to one of them. */
  genderKnown: boolean;
  /** Whether the game's layout places its mark of the players it made, for the filter that keeps to them (newgens). */
  madeByGameKnown: boolean;
  /** Whether a human manager runs a club: only then are there players of the user's clubs to leave out. */
  ownsClubs: boolean;
  /** The players picked for a comparison, which the tray under the table shows (see `useComparison`). */
  comparison: Comparison;
  /** What the command palette asks of the list (see `ListRequest`). */
  request: ListRequest<PlayerSummary> | null;
}

/** The players table with the profile of the selected player beside it. */
function PlayerBrowserView({
  version,
  active,
  genderKnown,
  madeByGameKnown,
  ownsClubs,
  comparison,
  request,
}: PlayerBrowserProps) {
  // The filters and the sort start as they were before the language was switched, if it was (see `restore.ts`).
  const [fields, setFields] = useState<PlayerFilterFields>(() => restored("playerFields", readFields));
  // Null until a header is clicked: no order is asked for, and the search answers with the best current ability first.
  const [order, setOrder] = useState<PlayerOrder | null>(() => restored("playerOrder", readOrder));
  useSnapshot("playerFields", () => fields);
  useSnapshot("playerOrder", () => order);

  // The career's favourites and the profiles it opened last: the list asks again when they change while Show keeps to
  // one of them.
  const kept = useKept();
  // Where the layout cannot tell women from men, or the game's players from the database's, the bar offers no such
  // choice, and a saved filter that made one is taken without it. The same for hiding a club when the user runs none.
  const filter = toPlayerFilter(
    {
      ...fields,
      gender: genderKnown ? fields.gender : "",
      newgens: madeByGameKnown ? fields.newgens : "",
      hideOwnClub: ownsClubs && fields.hideOwnClub,
    },
    kept,
  );
  const filterCount = countFilters(filter);
  const sorted = order ?? DEFAULT_ORDER;
  const sortBy = (by: string) => {
    const ascending = sorted.by === by ? !sorted.ascending : FIRST_ASCENDING.has(by);
    setOrder({ by: by as PlayerOrder["by"], ascending });
  };
  const layout = useTableLayout(LAYOUT_KEY, PLAYER_COLUMNS, PLAYER_DEFAULT_COLUMNS);

  return (
    <ListBrowser<PlayerSummary>
      name="players"
      command="search_players"
      requestArgs={{ filter, order: order ?? undefined }}
      request={request}
      version={version}
      active={active}
      placeholder={text.search}
      summary={(total) =>
        text.summary(total, order && { by: sortedName(order.by), ascending: order.ascending })
      }
      empty={(query) => text.empty(query, filterCount > 0)}
      filterBar={
        <PlayerFilterBar
          fields={fields}
          onChange={setFields}
          active={filterCount}
          genderKnown={genderKnown}
          madeByGameKnown={madeByGameKnown}
          ownsClubs={ownsClubs}
          actions={
            <SavedFilterControls
              kind={PLAYER_FILTERS}
              fields={fields}
              order={order}
              filtered={filterCount > 0}
              onApply={(savedFields, savedOrder) => {
                setFields(savedFields);
                setOrder(savedOrder);
              }}
            />
          }
        />
      }
      toolbarActions={(list) => (
        <>
          <ExportButton entity="player" list={list} args={{ filter, order: order ?? undefined }} />
          <MassEditButton entity="player" filters={{ playerFilter: filter }} list={list} />
        </>
      )}
      footer={<ComparisonTray comparison={comparison} />}
      tableClass="player-grid"
      columns={{ layout, order: sorted, onSort: sortBy }}
      profile={(p, panel) => (
        <PlayerProfile player={p} version={panel.version} onClose={panel.onClose} comparison={comparison} />
      )}
    />
  );
}

/** Drawn again only when what it is given changes, not whenever the app around it is. */
export const PlayerBrowser = memo(PlayerBrowserView);
