import { memo, useState } from "react";
import { sortName, STAFF_COLUMNS, STAFF_DEFAULT_COLUMNS, useTableLayout } from "./columns";
import { ExportButton } from "./ExportDialog";
import { useKept } from "./kept";
import { staffListText } from "./labels";
import { ListBrowser, type ListRequest } from "./ListBrowser";
import { MassEditButton } from "./MassEditDialog";
import { restored, useSnapshot } from "./restore";
import { SavedFilterControls } from "./SavedFilterControls";
import { readStaffOrder, STAFF_FILTERS } from "./savedFilters";
import { countStaffFilters, readStaffFields, StaffFilterBar, toStaffFilter } from "./StaffFilters";
import { StaffProfile } from "./StaffProfile";
import type { StaffOrder, StaffSummary } from "./types";

const text = staffListText;

/** The order the headers show until one is clicked: the best first, as the search has them (the manager first). */
const DEFAULT_ORDER: StaffOrder = { by: "currentAbility", ascending: false };

/** The columns whose first click sorts from A to Z or from the earliest date; the numbers start with the highest. */
const FIRST_ASCENDING: ReadonlySet<string> = new Set(["name", "nation", "club", "fullName", "contractExpires"]);

/** Where the layout of the list's columns is kept (see columns.tsx). */
const LAYOUT_KEY = "fmlibre.table.staff";

/** The name of what the list is sorted by, as the line beside the search box says it. */
function sortedName(by: StaffOrder["by"]): string {
  return Object.prototype.hasOwnProperty.call(text.sortNames, by)
    ? text.sortNames[by as keyof typeof text.sortNames]
    : sortName(STAFF_COLUMNS, by);
}

interface StaffBrowserProps {
  version: number;
  active: boolean;
  /** Whether the game's layout tells women from men, for the filter that keeps to one of them. */
  genderKnown: boolean;
  /** What the command palette asks of the list (see `ListRequest`). */
  request: ListRequest<StaffSummary> | null;
}

/** The staff table with the profile of the selected member of staff beside it. */
function StaffBrowserView({ version, active, genderKnown, request }: StaffBrowserProps) {
  // The filters and the sort start as they were before the language was switched, if it was (see `restore.ts`).
  const [fields, setFields] = useState(() => restored("staffFields", readStaffFields));
  // Null until a header is clicked: no order is asked for, and the search answers with the human manager first.
  const [order, setOrder] = useState<StaffOrder | null>(() => restored("staffOrder", readStaffOrder));
  useSnapshot("staffFields", () => fields);
  useSnapshot("staffOrder", () => order);
  // Where the layout cannot tell women from men, the bar offers no such choice, and a saved filter that made one is
  // taken without it.
  // Show keeps to the career's favourites or to the profiles it opened last: the list asks again when they change.
  const kept = useKept();
  const filter = toStaffFilter(genderKnown ? fields : { ...fields, gender: "" }, kept);
  const filterCount = countStaffFilters(filter);
  const sorted = order ?? DEFAULT_ORDER;
  const sortBy = (by: string) => {
    const ascending = sorted.by === by ? !sorted.ascending : FIRST_ASCENDING.has(by);
    setOrder({ by: by as StaffOrder["by"], ascending });
  };
  const layout = useTableLayout(LAYOUT_KEY, STAFF_COLUMNS, STAFF_DEFAULT_COLUMNS);

  return (
    <ListBrowser<StaffSummary>
      name="staff"
      command="search_staff"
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
        <StaffFilterBar
          fields={fields}
          onChange={setFields}
          active={filterCount}
          genderKnown={genderKnown}
          actions={
            <SavedFilterControls
              kind={STAFF_FILTERS}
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
          <ExportButton entity="staff" list={list} args={{ filter, order: order ?? undefined }} />
          <MassEditButton entity="staff" filters={{ staffFilter: filter }} list={list} />
        </>
      )}
      tableClass="staff-grid"
      columns={{ layout, order: sorted, onSort: sortBy }}
      profile={(s, panel) => <StaffProfile member={s} version={panel.version} onClose={panel.onClose} />}
    />
  );
}

/** Drawn again only when what it is given changes, not whenever the app around it is. */
export const StaffBrowser = memo(StaffBrowserView);
