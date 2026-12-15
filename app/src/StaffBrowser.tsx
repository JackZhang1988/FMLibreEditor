import { memo, useState } from "react";
import {
  nextSortKeys,
  readSortKeys,
  sortName,
  STAFF_COLUMNS,
  STAFF_DEFAULT_COLUMNS,
  useTableLayout,
  type LayoutKind,
} from "./columns";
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

/** Rows picked several at a time, and the menu of a row. */
const ROW_MENU = { entity: "staff" as const, name: (s: StaffSummary) => s.name };

/** The order the headers show until one is clicked: the best first, as the search has them (the manager first). */
const DEFAULT_ORDER: StaffOrder = { by: "currentAbility", ascending: false };

/** The columns whose first click sorts from A to Z or from the earliest date; the numbers start with the highest. */
const FIRST_ASCENDING: ReadonlySet<string> = new Set(["name", "nation", "club", "fullName", "contractExpires"]);

/** Where the layout of the list's columns is kept (see columns.tsx). */
const LAYOUT_KEY = "fmlibre.table.staff";

/** Where the layouts the user saves under a name are kept; the staff list comes with none. */
const LAYOUTS: LayoutKind = { storageKey: "fmlibre.layouts.staff", ready: [] };

/** The sort keys from a stored value, e.g. after the language was switched. */
const readOrders = (value: unknown) => readSortKeys(value, readStaffOrder);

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
  // The sort keys, none until a head is clicked: no order is asked for, and the search answers with the human manager
  // first.
  const [orders, setOrders] = useState<StaffOrder[]>(() => restored("staffOrders", readOrders));
  useSnapshot("staffFields", () => fields);
  useSnapshot("staffOrders", () => orders);
  // Where the layout cannot tell women from men, the bar offers no such choice, and a saved filter that made one is
  // taken without it.
  // Show keeps to the career's favourites or to the profiles it opened last: the list asks again when they change.
  const kept = useKept();
  const filter = toStaffFilter(genderKnown ? fields : { ...fields, gender: "" }, kept);
  const filterCount = countStaffFilters(filter);
  // The first key is what the line beside the search box names, and what a saved filter keeps.
  const order = orders[0] ?? null;
  const sortBy = (by: string, add: boolean) => {
    const keys = orders.length > 0 ? orders : [DEFAULT_ORDER];
    setOrders(nextSortKeys(keys, by as StaffOrder["by"], add, FIRST_ASCENDING.has(by)));
  };
  const layout = useTableLayout(LAYOUT_KEY, STAFF_COLUMNS, STAFF_DEFAULT_COLUMNS, LAYOUTS);
  const asked = { filter, orders: orders.length > 0 ? orders : undefined };

  return (
    <ListBrowser<StaffSummary>
      name="staff"
      command="search_staff"
      requestArgs={asked}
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
                setOrders(savedOrder ? [savedOrder] : []);
              }}
            />
          }
        />
      }
      toolbarActions={(list) => (
        <>
          <ExportButton entity="staff" list={list} args={asked} />
          <MassEditButton entity="staff" filters={{ staffFilter: filter }} list={list} />
        </>
      )}
      tableClass="staff-grid"
      rowMenu={ROW_MENU}
      columns={{
        layout,
        orders,
        defaultOrder: DEFAULT_ORDER,
        onSort: sortBy,
        onOrders: (keys) => setOrders(keys as StaffOrder[]),
      }}
      profile={(s, panel) => <StaffProfile member={s} version={panel.version} onClose={panel.onClose} />}
    />
  );
}

/** Drawn again only when what it is given changes, not whenever the app around it is. */
export const StaffBrowser = memo(StaffBrowserView);
