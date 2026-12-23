import { useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { EditableValue } from "./EditControls";
import { freezeMoney, frozenClubs, renameStadium, stadiumName } from "./editing";
import { converts, inCurrency } from "./currency";
import { describeError, formatMoney, formatNumber, formatWage } from "./format";
import { InfoTip } from "./InfoTip";
import { useKeptProfile } from "./kept";
import { LeaguePrizesGroup } from "./LeaguePrizes";
import { SponsorshipsGroup } from "./Sponsorships";
import {
  appText,
  CLUB_FACILITY_LABELS,
  clubProfileText,
  fieldLabel,
  profileTabsText,
  profileText,
  SUPPORTER_MIX_LABELS,
  SUPPORTER_TRAIT_LABELS,
  wagePerPeriod,
  type SupporterMixKey,
} from "./labels";
import { scalesWages } from "./wagePeriod";
import { ClubLogo, PICTURE_SIZE } from "./Picture";
import { ProfileHistory } from "./ProfileHistory";
import { panelIds, ProfileTabs, TabPanel, TabsPlaceholder, useChangedTabs, useSeenTabs } from "./ProfileTabs";
import { RecipeMenu } from "./RecipeMenu";
import {
  CopyUid,
  Fact,
  type PanelIds,
  ProfileFrame,
  RatingGroup,
  RatingList,
  type RatingRow,
  ReputationMeter,
  useProfileDetails,
  GroupTitle,
} from "./ProfileParts";
import { ClubStaffTab } from "./ClubStaffTab";
import { SellOnClauses } from "./SellOnClauses";
import { SquadTab } from "./SquadTab";
import {
  FIERCE_RIVALRY,
  SHOWN_RIVALRY,
  type Attendance,
  type ClubDetails,
  type ClubSummary,
  type FinanceItem,
  type FinancePeriod,
  type FinancePeriodKey,
  type Finances,
  type Rival,
  type Stadium,
  type StadiumName,
} from "./types";
import { EditorContext, useProfileEditing } from "./useProfileEditing";

const text = clubProfileText;

/** The tabs of the profile: what the club has, its squad, its staff, its stadium, and what the editor wrote for it. */
export type ClubTab = "overview" | "squad" | "staff" | "stadium" | "history";

const TABS: readonly ClubTab[] = ["overview", "squad", "staff", "stadium", "history"];

const TAB_NAMES: Record<ClubTab, string> = { ...text.tabs, history: profileTabsText.tabs.history };

/** The tabs that are out of reach while the club is edited: they write to the game themselves. */
const LOCKED_WHILE_EDITED: readonly ClubTab[] = ["squad", "staff"];

/** The tab the field `field` is edited on; null for one of the head (the reputation), which every tab shows. */
function clubTabOf(field: string): ClubTab | null {
  const group = field.split(".")[0];
  if (group === "facilities" || group === "finance") {
    return "overview";
  }
  if (group === "stadium" || ["attendance", "min_attendance", "max_attendance"].includes(field)) {
    return "stadium";
  }
  return null;
}

/** The tab saved before the language was switched; the overview when there is none. */
export const readTab = (value: unknown): ClubTab =>
  TABS.includes(value as ClubTab) ? (value as ClubTab) : "overview";

interface ClubProfileProps {
  /** The row that was picked; its fields fill the header while the full profile loads. */
  club: ClubSummary;
  /** Changes when the game data is read again, so the profile is too. */
  version: number;
  /** The open tab. The list keeps it, so that the next club picked opens on it too. */
  tab: ClubTab;
  onTab: (tab: ClubTab) => void;
  onClose: () => void;
}

/** The profile of one club. Mount it with `key={uid}` so a new club starts at the top. */
export function ClubProfile({ club, version, tab, onTab, onClose }: ClubProfileProps) {
  const loaded = useProfileDetails<ClubDetails>("club_details", club.uid, version);
  const editing = useProfileEditing("club", club.uid);
  const favourite = useKeptProfile("club", club.uid);
  const base = useId();
  const details = loaded?.details;
  const info: ClubSummary = details ?? club;
  const vitals = [
    info.founded !== null && text.founded(info.founded),
    <CopyUid label={profileText.uid} uid={info.uid} />,
  ];

  // The club is edited on the Overview and the Stadium tab, which have its inputs: editing starts on the Overview
  // unless the Stadium tab is open, and the Squad and Staff tabs are not offered until it is done.
  const locked = editing.stage !== "view";
  const away = locked && LOCKED_WHILE_EDITED.includes(tab);
  useEffect(() => {
    if (away) {
      onTab("overview");
    }
  }, [away, onTab]);
  const shown = away ? "overview" : tab;
  const ids = (id: ClubTab) => panelIds(base, id, shown);
  const changed = useChangedTabs(editing, clubTabOf);
  const seen = useSeenTabs(shown);

  return (
    <ProfileFrame
      picture={<ClubLogo uid={info.uid} name={info.name} size={PICTURE_SIZE.clubLogo} />}
      colours={info.colours}
      name={info.name}
      fullName={info.shortName}
      badge={info.women ? <span className="tag women">{text.womensClub}</span> : undefined}
      vitals={vitals}
      side={
        // Laid out like the abilities of a person: a label and a bar with the number on it. While the club is
        // edited the number is an input, where it is shown.
        <div className="profile-abilities">
          <abbr title={text.reputationTitle}>{text.reputationShort}</abbr>
          <EditableValue field="reputation">
            <ReputationMeter value={info.reputation} />
          </EditableValue>
        </div>
      }
      favourite={favourite}
      actions={
        // Only while the club is read, not edited, and can be written to: the recipes write to it themselves.
        details && editing.editable && !locked && <RecipeMenu entity="club" uid={club.uid} name={info.name} />
      }
      tabs={
        details ? (
          <ProfileTabs
            tabs={TABS}
            tab={shown}
            base={base}
            label={text.tabsLabel}
            names={TAB_NAMES}
            // The Squad and Staff tabs are out of reach while the club is edited.
            locked={(id) => {
              if (!locked || !LOCKED_WHILE_EDITED.includes(id)) {
                return undefined;
              }
              return id === "staff" ? text.staffLocked : text.squadLocked;
            }}
            changed={changed}
            onSelect={onTab}
          />
        ) : (
          <TabsPlaceholder />
        )
      }
      shownTab={shown}
      wide={details !== undefined && shown === "squad"}
      loaded={loaded}
      onClose={onClose}
      editing={editing}
    >
      {/* The Overview and the Stadium hold the club's inputs, and History reads nothing until it is opened: they stay
          in the page, hidden while another tab is on show. The Squad and the Staff read their tables when opened. */}
      {details && (
        <>
          <ClubBody details={details} version={version} panel={ids("overview")} />
          {shown === "squad" && (
            <SquadTab clubUid={club.uid} clubName={info.name} version={version} panel={ids("squad")} />
          )}
          {shown === "staff" && (
            <ClubStaffTab
              club={{ uid: club.uid, name: info.name, women: info.women }}
              version={version}
              panel={ids("staff")}
            />
          )}
          <StadiumTab
            club={club.uid}
            stadium={details.stadium}
            attendance={details.attendance}
            panel={ids("stadium")}
          />
          <TabPanel ids={ids("history")}>
            {seen("history") && <ProfileHistory entity="club" uid={club.uid} version={version} />}
          </TabPanel>
        </>
      )}
    </ProfileFrame>
  );
}

/**
 * Two columns: what the club has on the left, its money and what its league pays among it, the people around it on
 * the right.
 */
function ClubBody({ details, version, panel }: { details: ClubDetails; version: number; panel: PanelIds }) {
  return (
    <div
      className="profile-split"
      role="tabpanel"
      id={panel.id}
      aria-labelledby={panel.labelledBy}
      hidden={panel.hidden}
    >
      <div className="profile-stack">
        <Facilities facilities={details.facilities} />
        <FinancesGroup club={details.uid} finances={details.finances} version={version} />
        <IncomeAndSpend periods={details.financePeriods} />
        <SponsorshipsGroup club={details.uid} version={version} />
        {details.leagueUid !== null && <LeaguePrizesGroup club={details.uid} version={version} />}
      </div>
      <div className="profile-stack">
        <Supporters traits={details.supporterTraits} mix={details.supporterMix} />
        <ClubInfo details={details} />
        <Rivals rivals={details.rivals} />
      </div>
    </div>
  );
}

/** The keys of `labels` that `values` has, in the order of `labels`. */
function knownKeys<K extends string>(labels: Record<K, string>, values: Record<string, number>): K[] {
  return (Object.keys(labels) as K[]).filter((key) => values[key] !== undefined);
}

/**
 * Rating rows for the keys of `labels` that `values` has; a rating the game does not give is left out. The rows of
 * values the editor can change have `fieldGroup` (e.g. "facilities"): their field is `fieldGroup.key`.
 */
function ratingRows(
  labels: Record<string, string>,
  values: Record<string, number>,
  fieldGroup?: string,
): RatingRow[] {
  return knownKeys(labels, values).map((key) => ({
    key,
    field: fieldGroup === undefined ? undefined : `${fieldGroup}.${key}`,
    label: labels[key],
    value: values[key],
  }));
}

/** The club's facilities as ratings; inputs while the club is edited. */
function Facilities({ facilities }: { facilities: Record<string, number> }) {
  const rows = ratingRows(CLUB_FACILITY_LABELS, facilities, "facilities");
  return rows.length > 0 ? <RatingGroup title={text.facilities} rows={rows} /> : null;
}

function Supporters({ traits, mix }: { traits: Record<string, number>; mix: Record<string, number> }) {
  const traitRows = ratingRows(SUPPORTER_TRAIT_LABELS, traits);
  const segments = mixSegments(mix);
  if (traitRows.length === 0 && segments.length === 0) {
    return null;
  }
  return (
    <section className="profile-group">
      <h3>{text.supporters}</h3>
      {traitRows.length > 0 && <RatingList rows={traitRows} />}
      {segments.length > 0 && <SupporterMix segments={segments} />}
    </section>
  );
}

interface MixSegment {
  key: SupporterMixKey;
  label: string;
  /** Percent of the supporters. */
  value: number;
}

/** The kinds of supporters the game gives, in the order of the bar; nothing when it gives none. */
function mixSegments(mix: Record<string, number>): MixSegment[] {
  const segments = knownKeys(SUPPORTER_MIX_LABELS, mix).map((key) => ({
    key,
    label: SUPPORTER_MIX_LABELS[key],
    value: mix[key],
  }));
  // A mix of zeroes tells no more than none at all.
  return segments.some((segment) => segment.value > 0) ? segments : [];
}

/**
 * The supporter mix as one stacked bar, split by percent, with a legend that has every share as
 * text. Each kind keeps its colour (see `.mix-*` in App.css), whatever the others are.
 */
function SupporterMix({ segments }: { segments: MixSegment[] }) {
  return (
    <div className="mix">
      <h4>{text.supporterMix}</h4>
      {/* The legend has every share as text, so the bar is only for the eye. */}
      <div className="mix-bar" aria-hidden="true">
        {segments
          .filter((segment) => segment.value > 0)
          .map(({ key, label, value }) => (
            <span
              key={key}
              className={`mix-${key}`}
              style={{ flexGrow: value }}
              title={text.mixTooltip(label, text.percent(value))}
            />
          ))}
      </div>
      <ul className="legend mix-legend">
        {segments.map(({ key, label, value }) => (
          <li key={key} className={`mix-${key}`}>
            <span className="swatch" />
            {label}
            <span className="range">{text.percent(value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * The club's money; the four amounts the editor can change are inputs while the club is edited, and the money can be
 * frozen. Under it, the sell-on clauses that concern the club, where there are any.
 */
function FinancesGroup({ club, finances, version }: { club: number; finances: Finances | null; version: number }) {
  return (
    <section className="profile-group">
      <GroupTitle note={finances ? profileText.wageNote(converts, scalesWages) : null}>{text.finances}</GroupTitle>
      {finances ? (
        <>
          <dl className="stats">
            <Fact label={text.balance}>
              <EditableValue field="finance.balance">
                <span className={finances.balance < 0 ? "negative" : undefined}>{formatMoney(finances.balance)}</span>
              </EditableValue>
            </Fact>
            <Fact label={text.transferBudget}>
              <EditableValue field="finance.transfer_budget">
                {/* FM stores -1 when the board has not set a transfer budget, and less for a club that spent more than
                    its board gave. */}
                {finances.transferBudget === -1 ? (
                  profileText.notSet
                ) : (
                  <span className={finances.transferBudget < 0 ? "negative" : undefined}>
                    {formatMoney(finances.transferBudget)}
                  </span>
                )}
              </EditableValue>
            </Fact>
            <Fact label={perWagePeriod(text.wageBudget)}>
              <EditableValue field="finance.wage_budget">{formatWage(finances.wageBudget)}</EditableValue>
            </Fact>
            <Fact label={perWagePeriod(text.totalWageBudget)}>
              <EditableValue field="finance.total_wage_budget">{formatWage(finances.totalWageBudget)}</EditableValue>
            </Fact>
            <Fact label={text.ticketPrice}>{formatTicketPrice(finances.ticketPrice)}</Fact>
          </dl>
          <FreezeMoney club={club} />
        </>
      ) : (
        <p className="note">{text.noFinances}</p>
      )}
      <SellOnClauses club={club} version={version} />
    </section>
  );
}

/**
 * The Stadium tab: the stadium the senior team plays at, its name, which can be changed in place, and its capacities,
 * inputs while the club is edited.
 */
function StadiumTab({
  club,
  stadium,
  attendance,
  panel,
}: {
  club: number;
  stadium: Stadium | null;
  attendance: Attendance | null;
  panel: PanelIds;
}) {
  return (
    <div
      className="profile-stack stadium-tab"
      role="tabpanel"
      id={panel.id}
      aria-labelledby={panel.labelledBy}
      hidden={panel.hidden}
    >
      <StadiumGroup club={club} stadium={stadium} attendance={attendance} />
    </div>
  );
}

/**
 * The stadium the senior team plays at: its name, its capacities and, where the editor reads them, how many come to its
 * matches; inputs while the club is edited.
 */
function StadiumGroup({
  club,
  stadium,
  attendance,
}: {
  club: number;
  stadium: Stadium | null;
  attendance: Attendance | null;
}) {
  return (
    <section className="profile-group">
      <h3>{text.stadium}</h3>
      {stadium && <StadiumNameRow club={club} name={stadium.name} />}
      {stadium ? (
        <dl className="stats">
          <Fact label={text.capacity}>
            <EditableValue field="stadium.capacity">{formatNumber(stadium.capacity)}</EditableValue>
          </Fact>
          <Fact label={text.seating}>
            <EditableValue field="stadium.seating">{formatNumber(stadium.seating)}</EditableValue>
          </Fact>
          <Fact label={text.used} title={text.usedTitle}>
            <EditableValue field="stadium.used">{stadium.used === 0 ? text.usedAll : formatNumber(stadium.used)}</EditableValue>
          </Fact>
          <Fact label={text.expansion}>
            <EditableValue field="stadium.expansion">{formatNumber(stadium.expansion)}</EditableValue>
          </Fact>
          {attendance && <AttendanceFacts attendance={attendance} />}
        </dl>
      ) : (
        <>
          <p className="note">{text.noStadium}</p>
          {/* The club keeps its attendance apart from the stadium, so it shows even where the stadium is not read. */}
          {attendance && (
            <dl className="stats">
              <AttendanceFacts attendance={attendance} />
            </dl>
          )}
        </>
      )}
    </section>
  );
}

/** The club's attendance and the least and most the game lets come, inputs while the club is edited. */
function AttendanceFacts({ attendance }: { attendance: Attendance }) {
  return (
    <>
      <Fact label={fieldLabel("club", "attendance")} title={text.attendanceTitle}>
        <EditableValue field="attendance">{formatNumber(attendance.average)}</EditableValue>
      </Fact>
      <Fact label={fieldLabel("club", "min_attendance")}>
        <EditableValue field="min_attendance">{formatNumber(attendance.minimum)}</EditableValue>
      </Fact>
      <Fact label={fieldLabel("club", "max_attendance")}>
        <EditableValue field="max_attendance">{formatNumber(attendance.maximum)}</EditableValue>
      </Fact>
    </>
  );
}

/** How many bytes of UTF-8 `text` takes, as the game keeps a name. */
const utf8Length = (value: string) => new TextEncoder().encode(value).length;

/**
 * A stadium's name, with Rename while the game can be written to: under it, an input, Save and Cancel, and a note of
 * its length. Any name of 1 to 80 bytes (see `stadium_name`): written over the old one where it fits, given a string
 * of its own otherwise. Where the editor cannot rename it (a shared name, where it cannot take memory), a note says
 * so. Written at once, and logged. An (i) after it says how a new name lasts: the app gives it again each time the
 * game loads the save, while it is open.
 */
function StadiumNameRow({ club, name }: { club: number; name: string | null }) {
  const { editable, onEdited } = useContext(EditorContext);
  const [room, setRoom] = useState<StadiumName | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const noteId = useId();

  // What the name may become, read again whenever it changes.
  useEffect(() => {
    let alive = true;
    setRoom(null);
    stadiumName(club).then(
      (found) => alive && setRoom(found),
      () => alive && setRoom(null),
    );
    return () => {
      alive = false;
    };
  }, [club, name]);

  // The input takes the focus when it comes.
  const renamingNow = draft !== null;
  useEffect(() => {
    if (renamingNow) {
      input.current?.focus();
    }
  }, [renamingNow]);

  // Where the editor cannot rename it (a name other things share, where it cannot take memory), the note says why.
  const shared = room !== null && !room.renamable;
  const row = (
    <dl className="stats stadium-name-row">
      <Fact label={text.stadiumName}>
        <span className="stadium-name">
          <span>{name ?? profileText.none}</span>
          {room !== null && !shared && draft === null && (
            <button
              type="button"
              className="heal-toggle"
              disabled={!editable}
              data-tip={text.renameTitle}
              onClick={() => {
                setError(null);
                setDraft(room.name);
              }}
            >
              {text.rename}
            </button>
          )}
          {room !== null && !shared && <InfoTip label={text.renameInfoLabel} note={text.renameInfo} />}
        </span>
      </Fact>
    </dl>
  );
  if (draft === null) {
    return (
      <>
        {row}
        {shared && <p className="note">{text.nameShared(room.holders)}</p>}
      </>
    );
  }

  const bytes = utf8Length(draft);
  const fits = room !== null && bytes >= room.minBytes && bytes <= room.maxBytes;
  const clean = draft.trim() === draft && draft.length > 0;
  const changed = draft !== room?.name;
  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      await renameStadium(club, draft);
      setDraft(null);
      onEdited();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setSaving(false);
    }
  };
  return (
    <>
      {row}
      <div className="stadium-rename">
        <div className="stadium-rename-line">
          <input
            ref={input}
            type="text"
            className="stadium-name-input"
            aria-label={text.stadiumName}
            aria-describedby={noteId}
            aria-invalid={!fits || !clean || undefined}
            value={draft}
            disabled={saving}
            onChange={(e) => setDraft(e.currentTarget.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && fits && clean && changed && !saving) {
                void save();
              } else if (e.key === "Escape") {
                e.stopPropagation();
                setDraft(null);
              }
            }}
          />
          <button
            type="button"
            className="primary"
            disabled={saving || !fits || !clean || !changed}
            onClick={() => void save()}
          >
            {saving ? text.renaming : text.saveName}
          </button>
          <button type="button" disabled={saving} onClick={() => setDraft(null)}>
            {text.cancelRename}
          </button>
        </div>
        {room !== null && (
          <p id={noteId} className={fits && clean ? "move-note" : "move-note invalid"}>
            {text.nameLength(bytes, room.minBytes, room.maxBytes)}
          </p>
        )}
        {error !== null && (
          <p className="move-note invalid" role="alert">
            {error}
          </p>
        )}
      </div>
    </>
  );
}

/**
 * Freezing the club's money: while the app is open and connected, its balance does not go down. Offered while the game
 * can be written to; once frozen, a note says what it does.
 */
function FreezeMoney({ club }: { club: number }) {
  const { editable } = useContext(EditorContext);
  // Whether the club's money is frozen; null until the app has said.
  const [frozen, setFrozen] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    frozenClubs()
      .then((clubs) => alive && setFrozen(clubs.includes(club)))
      .catch(() => alive && setFrozen(false));
    return () => {
      alive = false;
    };
  }, [club]);

  if (!editable || frozen === null) {
    return null;
  }
  const toggle = async (on: boolean) => {
    setError(null);
    try {
      setFrozen((await freezeMoney(club, on)).includes(club));
    } catch (e) {
      setError(describeError(e));
    }
  };
  return (
    <>
      <div className="freeze-line">
        <label className="freeze-toggle" data-tip={text.freezeNote}>
          <input type="checkbox" checked={frozen} onChange={(e) => void toggle(e.currentTarget.checked)} />
          <span>{text.freeze}</span>
        </label>
        <InfoTip label={appText.freezeInfo.label} note={appText.freezeInfo.note} />
      </div>
      {frozen && <p className="note">{text.freezeNote}</p>}
      {error && (
        <p className="note error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}

/** The label of a wage amount: the name, with the chosen wage period ("per week", "per month", "per year") under it. */
function perWagePeriod(label: string): ReactNode {
  return (
    <>
      {label}
      <span className="unit">{wagePerPeriod}</span>
    </>
  );
}

/** A ticket price: a whole amount as it is, anything else with two decimals ("£41.80"). */
function formatTicketPrice(price: number): string {
  return Number.isInteger(inCurrency(price))
    ? formatMoney(price)
    : formatMoney(price, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function ClubInfo({ details }: { details: ClubDetails }) {
  const count = (value: number | null) => (value === null ? profileText.none : formatNumber(value));
  return (
    <section className="profile-group">
      <h3>{text.info}</h3>
      <dl className="stats">
        <Fact label={text.seasonTickets}>{count(details.seasonTickets)}</Fact>
        <Fact label={text.socialMedia}>{count(details.socialMedia)}</Fact>
      </dl>
    </section>
  );
}

/** The periods of the income and expenditure, in the order of the switch. */
const FINANCE_PERIODS: readonly FinancePeriodKey[] = ["thisMonth", "lastMonth", "thisSeason", "lastSeason"];

/** The sum of the amounts of some items. */
const sumOf = (items: FinanceItem[]) => items.reduce((total, item) => total + item.amount, 0);

/**
 * What the club took in and paid out, item by item, over the period picked (last season to start with): the game's
 * Income and Expenditure rows, in its order, with a total each. Items of nothing are left out; nothing shows for a club
 * without the full finances.
 */
function IncomeAndSpend({ periods }: { periods: FinancePeriod[] }) {
  const [picked, setPicked] = useState<FinancePeriodKey>("lastSeason");
  if (periods.length === 0) {
    return null;
  }
  const period = periods.find((entry) => entry.period === picked) ?? periods[0];
  return (
    <section className="profile-group">
      <h3>{text.incomeAndSpend}</h3>
      {/* A select, not a row of buttons: four periods do not fit the profile's narrow column side by side. */}
      <select
        className="edit-input finance-period"
        aria-label={text.periodsLabel}
        value={period.period}
        onChange={(event) => setPicked(event.target.value as FinancePeriodKey)}
      >
        {FINANCE_PERIODS.filter((key) => periods.some((entry) => entry.period === key)).map((key) => (
          <option key={key} value={key}>
            {text.periods[key]}
          </option>
        ))}
      </select>
      <div className="finance-sides">
        <FinanceSide title={text.income} items={period.income} />
        <FinanceSide title={text.expenditure} items={period.expenditure} />
      </div>
    </section>
  );
}

/** One side of a period: its items that are not nothing, and their total. */
function FinanceSide({ title, items }: { title: string; items: FinanceItem[] }) {
  const names: Record<string, string> = text.financeItems;
  const shown = items.filter((item) => item.amount !== 0);
  return (
    <div className="finance-side">
      <h4>{title}</h4>
      <dl className="stats">
        {shown.map((item) => (
          <Fact key={item.key} label={item.key === "unnamed" ? text.unnamedItems : (names[item.key] ?? item.key)}>
            <span className={item.amount < 0 ? "negative" : undefined}>{formatMoney(item.amount)}</span>
          </Fact>
        ))}
        <Fact label={<strong>{text.total}</strong>}>
          <strong>{formatMoney(sumOf(items))}</strong>
        </Fact>
      </dl>
    </div>
  );
}

/**
 * The club's rivals, the strongest first, with the strength of each rivalry. A rivalry of `FIERCE_RIVALRY` and up is
 * tagged as the game does ("Fierce"), one of `SHOWN_RIVALRY` and up "Other"; a weaker one, which the game does not list,
 * is shown muted. Nothing shows for a club with no rivals.
 */
function Rivals({ rivals }: { rivals: Rival[] }) {
  if (rivals.length === 0) {
    return null;
  }
  return (
    <section className="profile-group">
      <h3 data-tip={text.rivalsTitle}>{text.rivals}</h3>
      <dl className="stats">
        {rivals.map((rival) => {
          const listed = rival.strength >= SHOWN_RIVALRY;
          return (
            <div
              key={rival.uid}
              className={listed ? "stat" : "stat rival-unlisted"}
              data-tip={listed ? undefined : text.rivalHiddenTitle}
            >
              <dt>{rival.name ?? profileText.none}</dt>
              <dd>
                {listed && (
                  <span className={rival.strength >= FIERCE_RIVALRY ? "tag rival-fierce" : "tag"}>
                    {rival.strength >= FIERCE_RIVALRY ? text.rivalFierce : text.rivalOther}
                  </span>
                )}{" "}
                {rival.strength}
              </dd>
            </div>
          );
        })}
      </dl>
    </section>
  );
}
