import { useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAppearance } from "./appearance";
import { AttributeActions } from "./AttributeActions";
import { ClauseList } from "./ClauseList";
import { CompareButton } from "./Comparison";
import { paceLabel } from "./DevelopmentSpeed";
import { EditableValue, EditInput } from "./EditControls";
import { call } from "./api";
import { developmentSpeeds, frozenFitness, frozenPlayers, frozenPositions, keepPlaying, keepWorking } from "./editing";
import { describeError, formatDate, formatNumber, formatMoney, formatWage } from "./format";
import { useClubColours } from "./clubColours";
import { useKeptProfile } from "./kept";
import {
  ATTRIBUTE_LABELS,
  developmentText,
  editText,
  fieldLabel,
  playerListText,
  profileTabsText,
  profileText,
  progressText,
  scoutingText,
  wageLabel,
  type AttributeKey,
} from "./labels";
import { MedicalGroup, percentText } from "./MedicalGroup";
import { ProfileHistory } from "./ProfileHistory";
import { panelIds, ProfileTabs, TabPanel, TabsPlaceholder, useChangedTabs, useSeenTabs } from "./ProfileTabs";
import { moveLabel, moveNote, useMoveDialog } from "./MoveDialog";
import { ClubLogo, NationFlag, PersonFace, PICTURE_SIZE, WithPicture } from "./Picture";
import { FEET, GOALKEEPING, HIDDEN, isGoalkeeper, MENTAL, PHYSICAL, TECHNICAL } from "./playerAttributes";
import { PositionFreeze, PositionPitch, PositionRatings } from "./PositionPitch";
import { PermanentDialog } from "./PermanentDialog";
import { RecommendedAbility } from "./RecommendedAbility";
import { AbilityTrend, changeTitle, ProgressTab } from "./PlayerProgress";
import { attributeChanges, DEFAULT_RANGE, referenceOf, type Change } from "./progress";
import { RecallDialog } from "./RecallDialog";
import { renameLabel, renameNote, useRenameDialog } from "./NamesDialog";
import { releaseLabel, releaseNote, useReleaseDialog } from "./ReleaseDialog";
import { roleFit } from "./scoutApi";
import { roleName } from "./ScoutParts";
import { TiesGroup } from "./TiesGroup";
import {
  attributeRow,
  Born,
  ContractDates,
  CopyUid,
  Fact,
  type Loaded,
  LOWER_IS_BETTER,
  type PanelIds,
  personalityRows,
  personalityTypeName,
  PersonalityTypeNote,
  ProfileFrame,
  RatingGroup,
  type RatingRow,
  ReputationBars,
  tierClass,
  useProfileDetails,
  WageFact,
} from "./ProfileParts";
import type {
  ApplyReport,
  Concern,
  Contract,
  FmDate,
  Line,
  LoanDetails,
  Phase,
  PlayerDetails,
  PlayerProgress,
  PlayerSummary,
  RoleFit,
} from "./types";
import { ComparisonContext, type Comparison } from "./useComparison";
import { EditorContext, useEditableField, useEditSession, useProfileEditing } from "./useProfileEditing";

interface PlayerProfileProps {
  /** The row that was picked; its fields fill the header while the full profile loads. */
  player: PlayerSummary;
  /** Changes when the game data is read again, so the profile is too. */
  version: number;
  onClose: () => void;
  /**
   * The players picked for a comparison: the header has the button that adds this player to it, or takes them out.
   * None outside the connected app.
   */
  comparison: Comparison | null;
  /** A dialog over the window instead of a panel beside the player list (see `PlayerDialog`). */
  modal?: boolean;
}

/**
 * The profile of a player named in a club's squad, as a dialog over the window: the squad stays as it was behind it,
 * and closing it goes back there. It offers what the profile in the player list does, and its Compare adds to the
 * comparison that list's tray shows.
 */
export function PlayerDialog({ player, version, onClose }: Omit<PlayerProfileProps, "comparison" | "modal">) {
  const comparison = useContext(ComparisonContext);
  return createPortal(
    // A click beside the dialog does nothing, and keeps focus where it is, as for the other dialogs.
    <div
      className="modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          event.preventDefault();
        }
      }}
    >
      <PlayerProfile
        key={player.uid}
        player={player}
        version={version}
        onClose={onClose}
        comparison={comparison}
        modal
      />
    </div>,
    document.body,
  );
}

/**
 * The tabs of the profile: a digest, his attributes, his positions, his contract, his health, the rest of what he is,
 * how he developed, and what the editor wrote for him.
 */
type PlayerTab = "overview" | "attributes" | "tactics" | "contract" | "health" | "personal" | "progress" | "history";

const TABS: readonly PlayerTab[] = [
  "overview", "attributes", "tactics", "contract", "health", "personal", "progress", "history",
];

/**
 * The tab the profile last shown was on, beside the player list and as a dialog: the next player opens on it too, as
 * the next club does on a club's tab.
 */
const lastTab: Record<"list" | "dialog", PlayerTab> = { list: "overview", dialog: "overview" };

/** The tab the field `field` is edited on; null for one of the head, which every tab shows. */
function playerTabOf(field: string): PlayerTab | null {
  const group = field.split(".")[0];
  if (group === "attribute") {
    return "attributes";
  }
  if (group === "position") {
    return "tactics";
  }
  if (group === "trait") {
    return "overview";
  }
  if (group === "contract" || group === "loan") {
    return "contract";
  }
  if (["condition", "match_sharpness", "jadedness", "morale"].includes(field)) {
    return "health";
  }
  if (["personality", "international", "reputation", "asking_price"].includes(group)) {
    return "personal";
  }
  return null;
}

/** The profile of one player. Mount it with `key={uid}` so a new player starts at the top. */
export function PlayerProfile({ player, version, onClose, comparison, modal }: PlayerProfileProps) {
  const loaded = useProfileDetails<PlayerDetails>("player_details", player.uid, version);
  // The records the app keeps of the career: read by themselves, so that the profile does not wait for them.
  const progress = useProfileDetails<PlayerProgress>("player_progress", player.uid, version);
  const editing = useProfileEditing("player", player.uid);
  const favourite = useKeptProfile("player", player.uid);
  // His club's colours, for the dynamic club theme.
  const colours = useClubColours((loaded?.details ?? player).clubUid);
  // Transfer, Rename and Release are in the menu of the head: its button takes focus back when their dialogs close.
  const menuButton = useRef<HTMLButtonElement>(null);
  const move = useMoveDialog("player", menuButton);
  const rename = useRenameDialog("player", menuButton);
  const release = useReleaseDialog("player", menuButton);
  const base = useId();
  const where = modal ? "dialog" : "list";
  const [tab, setTab] = useState<PlayerTab>(lastTab[where]);
  const select = (next: PlayerTab) => {
    lastTab[where] = next;
    setTab(next);
  };
  // Every tab stays open while he is edited: Development and History hold nothing to edit, the others keep what was
  // typed in their panels, which stay in the page.
  const changed = useChangedTabs(editing, playerTabOf);
  const seen = useSeenTabs(tab);
  const details = loaded?.details;
  const info = details ?? player;
  // The birth date and the height, like the nationality above them and the abilities, are inputs where they are shown
  // while the player is edited.
  const vitals = [
    info.dateOfBirth && <Born dateOfBirth={info.dateOfBirth} age={info.age} />,
    details && details.heightCm > 0 && <Height cm={details.heightCm} />,
    <CopyUid label={profileText.uid} uid={info.uid} />,
  ];

  return (
    <ProfileFrame
      picture={
        <PersonFace
          uid={info.uid}
          name={info.name}
          size={PICTURE_SIZE.face}
          shirt
          club={info.clubUid}
          number={details?.contract?.squadNumber ?? null}
        />
      }
      colours={colours}
      name={info.name}
      fullName={info.fullName}
      meta={
        <>
          {info.club === null ? (
            <span className="muted">{profileText.freeAgent}</span>
          ) : (
            <WithPicture
              inline
              picture={<ClubLogo uid={info.clubUid} name={info.club} size={PICTURE_SIZE.textLogo} open />}
            >
              <span data-mini={info.clubUid === null ? undefined : `club:${info.clubUid}`}>{info.club}</span>
            </WithPicture>
          )}
          {info.nation && (
            <>
              {" · "}
              <EditableValue field="nation">
                <WithPicture inline picture={<NationFlag uid={info.nationUid} />}>
                  {info.nation}
                </WithPicture>
              </EditableValue>
            </>
          )}
        </>
      }
      vitals={vitals}
      currentAbility={info.currentAbility}
      potentialAbility={info.potentialAbility}
      abilityNote={progress?.details && <AbilityTrend progress={progress.details} onOpen={() => select("progress")} />}
      abilityEditNote={<RecommendedAbility />}
      tabs={
        details ? (
          <ProfileTabs
            tabs={TABS}
            tab={tab}
            base={base}
            label={progressText.tabsLabel}
            names={profileTabsText.tabs}
            changed={changed}
            onSelect={select}
          />
        ) : (
          <TabsPlaceholder />
        )
      }
      shownTab={tab}
      loaded={loaded}
      onClose={onClose}
      editing={editing}
      modal={modal}
      favourite={favourite}
      actions={
        <>
          {comparison && (
            <CompareButton
              comparison={comparison}
              player={{ uid: info.uid, name: info.name }}
              position={player.positions?.[0] ?? null}
            />
          )}
          {move.dialog}
          {rename.dialog}
          {release.dialog}
        </>
      }
      // Only while the profile is read, not edited. The Transfer dialog starts from his contract, so it waits for the
      // details; for a free agent it signs him for a club. Release is for a player with a club, and is kept last.
      menu={
        editing.editable && editing.stage === "view"
          ? [
              {
                action: "transfer",
                label: moveLabel(),
                title: moveNote("player", info.club),
                waiting: details === undefined,
                dialog: true,
              },
              { action: "rename", label: renameLabel(), title: renameNote(), waiting: false, dialog: true },
              ...(info.club !== null
                ? [
                    {
                      action: "release",
                      label: releaseLabel(),
                      title: releaseNote("player"),
                      waiting: false,
                      dialog: true,
                      rule: true,
                      danger: true,
                    },
                  ]
                : []),
            ]
          : undefined
      }
      menuButton={menuButton}
      onMenuPick={(action) => {
        const who = { uid: info.uid, name: info.name, club: info.club, clubUid: info.clubUid };
        if (action === "transfer") {
          move.open(who, details?.contract ?? null);
        } else if (action === "rename") {
          rename.open({ uid: info.uid, name: info.name });
        } else if (action === "release" && info.club !== null) {
          release.open({ ...who, club: info.club });
        }
      }}
    >
      {details && (
        <PlayerPanels
          details={details}
          progress={progress}
          version={version}
          ids={(id) => panelIds(base, id, tab)}
          seen={seen}
        />
      )}
    </ProfileFrame>
  );
}

interface PlayerPanelsProps {
  details: PlayerDetails;
  /** The records of him, as read: the attributes that moved over the last year get an arrow. */
  progress: Loaded<PlayerProgress> | null;
  version: number;
  ids: (tab: PlayerTab) => PanelIds;
  /** Whether a tab has been on show: Development and History are filled the first time they are opened. */
  seen: (tab: PlayerTab) => boolean;
}

/** The panels of the tabs, all in the page; the ones of the tabs not on show are hidden. */
function PlayerPanels({ details, progress, version, ids, seen }: PlayerPanelsProps) {
  const goalkeeper = isGoalkeeper(details);
  const records = progress?.details;
  const moved = records ? attributeChanges(records, referenceOf(records, DEFAULT_RANGE)) : NO_CHANGES;
  const attributeRows = (shown: PlayerDetails, keys: readonly AttributeKey[]) => rowsOf(shown, keys, moved);
  return (
    <>
      <TabPanel ids={ids("overview")} className="profile-panel">
        <PlayerDigest details={details} />
        <TraitsGroup traits={details.traits} />
      </TabPanel>

      <TabPanel ids={ids("attributes")} className="profile-panel">
        <AttributeActions entity="player" details={details} />
        <div className="profile-pair">
          <div className="profile-columns">
            {goalkeeper ? (
              <RatingGroup title={profileText.goalkeeping} rows={attributeRows(details, GOALKEEPING)} />
            ) : (
              <RatingGroup title={profileText.technical} rows={attributeRows(details, TECHNICAL)} />
            )}
            <RatingGroup title={profileText.mental} rows={attributeRows(details, MENTAL)} />
            <RatingGroup title={profileText.physical} rows={attributeRows(details, PHYSICAL)} />
          </div>
          <div className="profile-columns">
            <RatingGroup title={profileText.hidden} rows={attributeRows(details, HIDDEN)} />
            <RatingGroup title={profileText.feet} rows={attributeRows(details, FEET)} />
          </div>
        </div>
      </TabPanel>

      <TabPanel ids={ids("tactics")} className="profile-panel">
        <div className="profile-split">
          <section className="profile-group">
            <h3>{profileText.positions}</h3>
            <PositionPitch ratings={details.positionRatings}>
              <PositionFreeze details={details} />
            </PositionPitch>
          </section>
          <PositionRatings ratings={details.positionRatings} />
        </div>
        <RoleFitGroup details={details} />
      </TabPanel>

      <TabPanel ids={ids("contract")} className="profile-panel">
        {details.contract ? (
          <ContractGroup details={details} contract={details.contract} />
        ) : (
          <p className="note">{profileText.freeAgent}</p>
        )}
      </TabPanel>

      <TabPanel ids={ids("health")} className="profile-panel">
        <MedicalGroup details={details} />
      </TabPanel>

      <TabPanel ids={ids("personal")} className="profile-panel">
        <div className="profile-columns">
          <RatingGroup
            title={profileText.personality}
            aside={<PersonalityTypeNote details={details} />}
            rows={personalityRows(details.personality)}
          />
        </div>
        <CareerGroup details={details} />
        <TiesGroup details={details} />
      </TabPanel>

      <TabPanel ids={ids("progress")}>
        {seen("progress") && <ProgressTab uid={details.uid} loaded={progress} />}
      </TabPanel>

      <TabPanel ids={ids("history")}>
        {seen("history") && <ProfileHistory entity="player" uid={details.uid} version={version} />}
      </TabPanel>
    </>
  );
}

const NO_CHANGES: ReadonlyMap<string, Change> = new Map();

/**
 * The Overview's digest, nothing to edit: in two columns, his club and contract and his value; his fitness, morale,
 * injuries and bans, his personality, the pace he develops at when the app gives him one, and what it keeps frozen.
 */
function PlayerDigest({ details }: { details: PlayerDetails }) {
  const { uid, contract } = details;
  // What the app keeps frozen for him and the pace it gives him, which it says by itself; null until it has said.
  const [frozen, setFrozen] = useState<string[] | null>(null);
  const [pace, setPace] = useState<number | null>(null);

  // Asked again whenever the profile is read again, as the groups that change them do.
  useEffect(() => {
    let current = true;
    const parts = profileTabsText.frozenParts;
    Promise.all([frozenPlayers(), frozenFitness(), frozenPositions()]).then(
      ([attributes, fitness, positions]) =>
        current &&
        setFrozen(
          [
            attributes.includes(uid) && parts.attributes,
            fitness.includes(uid) && parts.fitness,
            positions.includes(uid) && parts.positions,
          ].filter((part): part is string => part !== false),
        ),
      () => current && setFrozen(null),
    );
    developmentSpeeds([uid]).then(
      (paces) => current && setPace(paces[String(uid)] ?? 0),
      () => current && setPace(null),
    );
    return () => {
      current = false;
    };
  }, [uid, details]);

  const count = (items: readonly unknown[]) => (items.length === 0 ? profileTabsText.none : formatNumber(items.length));
  const personality = personalityTypeName(details);
  return (
    <section className="profile-group">
      <div className="profile-split">
        <dl className="stats">
          <Fact label={playerListText.columns.club}>
            {details.club === null ? (
              <span className="muted">{profileText.freeAgent}</span>
            ) : (
              <span data-mini={details.clubUid === null ? undefined : `club:${details.clubUid}`}>{details.club}</span>
            )}
          </Fact>
          {details.loan?.club && <Fact label={profileText.loanAt}>{details.loan.club}</Fact>}
          {contract && (
            <>
              <Fact label={profileText.squadStatus}>{profileText.squadStatusName(contract.squadStatus)}</Fact>
              <Fact label={wageLabel}>{formatWage(contract.wage)}</Fact>
              <Fact label={profileText.expires}>{formatDate(contract.expires) || profileText.none}</Fact>
            </>
          )}
          <Fact label={playerListText.columns.value}>
            {details.value === null ? profileText.none : formatMoney(details.value)}
          </Fact>
        </dl>
        <dl className="stats">
          <Fact label={fieldLabel("player", "condition")}>{percentText(details.condition)}</Fact>
          <Fact label={fieldLabel("player", "match_sharpness")}>{percentText(details.matchSharpness)}</Fact>
          <Fact label={fieldLabel("player", "morale")}>{profileText.morale(details.morale)}</Fact>
          <Fact label={fieldLabel("player", "injuries")}>{count(details.injuries)}</Fact>
          <Fact label={fieldLabel("player", "bans")}>{count(details.bans)}</Fact>
          {personality !== null && <Fact label={profileText.personality}>{personality}</Fact>}
          {pace !== null && pace > 0 && <Fact label={developmentText.label}>{paceLabel(pace)}</Fact>}
          {frozen !== null && (
            <Fact label={profileTabsText.frozen}>
              {frozen.length === 0 ? profileTabsText.none : frozen.join(", ")}
            </Fact>
          )}
        </dl>
      </div>
    </section>
  );
}

/** The positions of a line, on either side (as `Line::positions` in the core has them). */
const LINE_POSITIONS: Record<Line, readonly string[]> = {
  goalkeeper: ["gk"],
  centreBack: ["dc"],
  fullBack: ["dr", "dl", "wbr", "wbl"],
  wingBack: ["wbr", "wbl", "dr", "dl"],
  defensiveMidfield: ["dm", "mc"],
  centralMidfield: ["mc", "dm"],
  attackingMidfield: ["amc", "mc"],
  wide: ["amr", "aml", "mr", "ml"],
  striker: ["st"],
};

/** How much of his attributes a player brings to a position he rates `rating` (as `position_factor` in the core). */
function positionFactor(rating: number): number {
  return rating >= 18 ? 1 : rating >= 15 ? 0.97 : rating >= 13 ? 0.88 : rating >= 10 ? 0.75 : 0;
}

const oneDecimal = (value: number) => Math.round(value * 10) / 10;

/** How many roles a table of Role fit shows until Show all is clicked. */
const ROLE_ROWS = 8;

const PHASES: readonly Phase[] = ["inPossession", "outOfPossession"];

/**
 * Role fit, under the positions of the Tactics tab: how well he fits each role of the lines he can play, the best first,
 * in a table for each phase. A role opens the attributes it leans on. While he is edited the fit follows the values
 * typed (attributes and position ratings), worked out here as the core does; nothing shows for a player with no role.
 */
function RoleFitGroup({ details }: { details: PlayerDetails }) {
  const [fits, setFits] = useState<RoleFit[] | null>(null);
  // The role open, as "phase:key"; one at a time.
  const [open, setOpen] = useState<string | null>(null);
  const session = useEditSession();
  // The bands' limits may change while it is shown.
  useAppearance();

  // Asked again whenever the profile is read again, after a change was written.
  useEffect(() => {
    let current = true;
    roleFit(details.uid).then(
      (found) => current && setFits(found),
      () => current && setFits(null),
    );
    return () => {
      current = false;
    };
  }, [details]);

  if (fits === null) {
    return null;
  }
  // The value typed for `field` where it is a whole number the input takes, otherwise the one read.
  const typed = (field: string, stored: number): number => {
    const input = session?.has(field) ? session.input(field) : null;
    const value = input && input.status !== "invalid" ? Number(input.text.trim()) : NaN;
    return input && Number.isInteger(value) && value >= input.range.min && value <= input.range.max ? value : stored;
  };
  const shown: RoleFit[] =
    session === null
      ? fits
      : fits
          .map((fit) => {
            const attributes = fit.attributes.map((attribute) => ({
              ...attribute,
              value: typed(`attribute.${attribute.key}`, details.attributes[attribute.key]?.value ?? attribute.value),
            }));
            const total = attributes.reduce((sum, { weight }) => sum + weight, 0);
            const rating = attributes.reduce((sum, { value, weight }) => sum + value * weight, 0) / (total || 1);
            const best = Math.max(
              0,
              ...LINE_POSITIONS[fit.line].map((key) => typed(`position.${key}`, details.positionRatings[key] ?? 0)),
            );
            return { ...fit, attributes, rating: oneDecimal(rating), fit: oneDecimal(rating * positionFactor(best)) };
          })
          .filter((fit) => fit.fit > 0);
  if (shown.length === 0) {
    return null;
  }
  const text = profileTabsText.roleFit;
  return (
    <section className="profile-group role-fit">
      <h3>{text.title}</h3>
      <div className="role-fit-tables">
        {PHASES.map((phase) => (
          <RoleFitTable
            key={phase}
            title={phase === "inPossession" ? scoutingText.brief.inPossession : scoutingText.brief.outOfPossession}
            fits={shown.filter((fit) => fit.phase === phase).sort((a, b) => b.fit - a.fit)}
            open={open}
            onToggle={(id) => setOpen(open === id ? null : id)}
          />
        ))}
      </div>
    </section>
  );
}

/** One phase's roles, best first: eight until Show all is clicked. */
function RoleFitTable({
  title,
  fits,
  open,
  onToggle,
}: {
  title: string;
  fits: RoleFit[];
  open: string | null;
  onToggle: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  const text = profileTabsText.roleFit;
  const rows = all ? fits : fits.slice(0, ROLE_ROWS);
  return (
    <div className="role-fit-table">
      <h4>{title}</h4>
      {fits.length === 0 ? (
        <p className="note">{profileTabsText.none}</p>
      ) : (
        <ul className="stats role-fit-list">
          {rows.map((fit) => {
            const id = `${fit.phase}:${fit.key}`;
            const expanded = open === id;
            return (
              <li key={id}>
                <button
                  type="button"
                  className="stat role-fit-role"
                  data-role={fit.key}
                  aria-expanded={expanded}
                  onClick={() => onToggle(id)}
                >
                  <span className="role-fit-name">{roleName(fit.key)}</span>
                  <span className={`value ${tierClass(Math.round(fit.fit))}`}>
                    {formatNumber(fit.fit, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
                  </span>
                </button>
                {expanded && <RoleAttributes fit={fit} />}
              </li>
            );
          })}
        </ul>
      )}
      {fits.length > ROLE_ROWS && (
        <button type="button" className="role-fit-more" onClick={() => setAll(!all)}>
          {all ? text.showFewer : text.showAll(fits.length)}
        </button>
      )}
    </div>
  );
}

/** The attributes a role leans on, with his values: the key ones first, in bold, then the others, the lowest first. */
function RoleAttributes({ fit }: { fit: RoleFit }) {
  const lowestFirst = (weight: number) =>
    fit.attributes.filter((attribute) => attribute.weight === weight).sort((a, b) => a.value - b.value);
  const label = (key: string) => (ATTRIBUTE_LABELS as Record<string, string>)[key] ?? key;
  return (
    <div className="role-fit-attributes">
      <p className="note">{profileTabsText.roleFit.lowestNote}</p>
      <dl className="stats ratings">
        {[...lowestFirst(3), ...lowestFirst(1)].map((attribute) => (
          <div className="stat" key={attribute.key}>
            <dt>{attribute.weight === 3 ? <strong>{label(attribute.key)}</strong> : label(attribute.key)}</dt>
            <dd className={`value ${tierClass(attribute.value)}`}>{attribute.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** "178 cm" in the header; the number is an input while the player is edited. */
function Height({ cm }: { cm: number }) {
  if (!useEditableField("height")) {
    return profileText.height(cm);
  }
  return (
    <span className="edit-with-unit">
      <EditInput field="height" />
      {profileText.heightUnit}
    </span>
  );
}

/** The rows of the attributes `keys`; one that moved (see `attributeChanges`) gets an arrow that says from what. */
function rowsOf(details: PlayerDetails, keys: readonly AttributeKey[], moved: ReadonlyMap<string, Change>): RatingRow[] {
  return keys.map((key) => {
    const lowerIsBetter = LOWER_IS_BETTER.has(key);
    const row = attributeRow(key, ATTRIBUTE_LABELS[key], details.attributes[key], { lowerIsBetter });
    const change = moved.get(key);
    // Only while the profile shows what the record ends with: not a value edited since.
    if (!change || change.to !== row.value) {
      return row;
    }
    const up = change.to > change.from;
    return { ...row, trend: { up, good: up !== lowerIsBetter, title: changeTitle(change) } };
  });
}

/**
 * The wage, squad status and number, whether he is on the transfer and the loan list, and the dates. While he is
 * edited each value is an input where it is shown, a list a checkbox.
 */
function ContractGroup({ details, contract }: { details: PlayerDetails; contract: Contract }) {
  const uid = details.uid;
  const yesNo = (on: boolean) => (on ? editText.yes : editText.no);
  return (
    <section className="profile-group">
      <h3>{profileText.contract}</h3>
      <div className="profile-split">
        <div>
          <WageFact wage={contract.wage} />
          <dl className="stats">
            {contract.contractType !== null && (
              <Fact label={profileText.contractType}>{profileText.contractTypeName(contract.contractType)}</Fact>
            )}
            <Fact label={profileText.squadStatus}>
              <EditableValue field="contract.squad_status">
                {profileText.squadStatusName(contract.squadStatus)}
              </EditableValue>
            </Fact>
            <Fact label={profileText.squadNumber}>
              <EditableValue field="contract.squad_number">{contract.squadNumber ?? profileText.none}</EditableValue>
            </Fact>
            <Fact label={profileText.transferListed}>
              <EditableValue field="contract.transfer_listed" inFact>
                {yesNo(contract.transferListed)}
              </EditableValue>
            </Fact>
            <Fact label={profileText.loanListed}>
              <EditableValue field="contract.loan_listed" inFact>
                {yesNo(contract.loanListed)}
              </EditableValue>
            </Fact>
            <Fact label={profileText.loyaltyBonus}>
              <EditableValue field="contract.loyalty_bonus">{formatMoney(contract.loyaltyBonus)}</EditableValue>
            </Fact>
            <Fact label={profileText.happiness} title={profileText.moodTitle}>
              <EditableValue field="contract.happiness">{formatNumber(contract.happiness)}</EditableValue>
            </Fact>
            <Fact label={profileText.playingTimeHappiness} title={profileText.moodTitle}>
              <EditableValue field="contract.playing_time_happiness">
                {formatNumber(contract.playingTimeHappiness)}
              </EditableValue>
            </Fact>
          </dl>
        </div>
        <ContractDates entity="player" uid={uid} contract={contract} />
      </div>
      {details.loan && <LoanFacts uid={uid} name={details.name} loan={details.loan} contract={contract} />}
      <ClauseList
        uid={uid}
        name={details.name}
        clauses={contract.clauses}
        room={details.clauseRoom}
        signed={contract.signed}
        shares={details.saleShares}
      />
      <ConcernList uid={uid} concerns={contract.concerns} />
    </section>
  );
}

/**
 * Where a player is on loan, from his loan contract, and the buttons that end it. Recall opens a dialog that says what
 * the recall does and asks first (see `RecallDialog`): today becomes the last day of the loan, and the game brings him
 * back to his club when the day is over. Make permanent opens one that keeps him where he plays, under contract with
 * that club (see `PermanentDialog`). Once the loan ends today the Recall button gives way to a status saying his return
 * is pending; a loan whose end has passed while he is still away gets a warning and the button again. The end date is
 * an input while he is edited.
 */
function LoanFacts({ uid, name, loan, contract }: { uid: number; name: string; loan: LoanDetails; contract: Contract }) {
  const { editable, onEdited } = useContext(EditorContext);
  // The dialog that is up, if any.
  const [asking, setAsking] = useState<"recall" | "permanent" | null>(null);
  const recallButton = useRef<HTMLButtonElement>(null);
  const permanentButton = useRef<HTMLButtonElement>(null);
  const wasAsking = useRef<"recall" | "permanent" | null>(null);

  // Once a dialog is gone, focus goes back to the button that opened it, while there is one: after a recall the
  // status takes its place, and after Make permanent the loan is gone with both buttons.
  useEffect(() => {
    if (wasAsking.current !== null && asking === null) {
      (wasAsking.current === "recall" ? recallButton : permanentButton).current?.focus();
    }
    wasAsking.current = asking;
  }, [asking]);

  const club = (clubUid: number | null, name: string | null) =>
    name === null ? (
      profileText.none
    ) : (
      <WithPicture inline picture={clubUid !== null && <ClubLogo uid={clubUid} name={name} size={PICTURE_SIZE.textLogo} />}>
        <span data-mini={clubUid === null ? undefined : `club:${clubUid}`}>{name}</span>
      </WithPicture>
    );
  const date = (value: FmDate | null) => formatDate(value) || profileText.none;
  const yesNo = (on: boolean) => (on ? editText.yes : editText.no);
  // An amount of nothing is no fee, as none is.
  const fee = (pounds: number | null) => (pounds !== null && pounds > 0 ? formatMoney(pounds) : profileText.none);
  const terms = loan.terms;

  return (
    <div className="clauses loan">
      <div className="injuries-head">
        <h4>{profileText.loan}</h4>
        <div className="loan-actions">
          {loan.ends === "today" ? (
            <span className="tag loan loan-status" role="status" data-tip={profileText.pendingTitle(loan.parent ?? "")}>
              {loan.recalled ? profileText.recalledWaiting : profileText.endsTodayWaiting}
            </span>
          ) : (
            <button
              ref={recallButton}
              type="button"
              className="heal-toggle recall-toggle"
              aria-haspopup="dialog"
              disabled={!editable}
              data-tip={profileText.recallTitle}
              onClick={() => setAsking("recall")}
            >
              {loan.ends === "passed" ? profileText.recallAgain : profileText.recall}
            </button>
          )}
          <button
            ref={permanentButton}
            type="button"
            className="heal-toggle permanent-toggle"
            aria-haspopup="dialog"
            disabled={!editable}
            data-tip={profileText.makePermanentTitle}
            onClick={() => setAsking("permanent")}
          >
            {profileText.makePermanent}
          </button>
        </div>
      </div>
      <dl className="stats">
        <Fact label={profileText.loanAt}>{club(loan.clubUid, loan.club)}</Fact>
        <Fact label={profileText.loanParent}>{club(loan.parentUid, loan.parent)}</Fact>
        <Fact label={profileText.loanFrom}>{date(loan.from)}</Fact>
        <Fact label={profileText.loanUntil}>
          <EditableValue field="loan.expires">{date(loan.until)}</EditableValue>
        </Fact>
        <Fact label={profileText.loanNumber}>{loan.squadNumber ?? profileText.none}</Fact>
        {terms !== null && (
          <>
            <Fact label={profileText.loanCanRecall} title={profileText.loanCanRecallTitle}>
              {yesNo(terms.canBeRecalled)}
            </Fact>
            <Fact label={profileText.loanCanTerminate}>{yesNo(terms.canBeTerminated)}</Fact>
            <Fact label={profileText.loanCupMatches}>{yesNo(terms.cupMatches)}</Fact>
            <Fact label={profileText.loanAgainstClub}>{yesNo(terms.againstOwnClub)}</Fact>
            <Fact label={profileText.loanOptionFee} title={profileText.loanOptionFeeTitle}>
              <EditableValue field="loan.option_fee">{fee(terms.optionFee)}</EditableValue>
            </Fact>
            <Fact label={profileText.loanMonthlyFee} title={profileText.loanMonthlyFeeTitle}>
              {fee(terms.monthlyFee)}
            </Fact>
            <Fact label={profileText.loanUnusedFee} title={profileText.loanUnusedFeeTitle}>
              {fee(terms.unusedFee)}
            </Fact>
          </>
        )}
      </dl>
      {loan.ends === "passed" && (
        <div className="banner move-error" role="alert">
          {profileText.endPassed(date(loan.until))}
        </div>
      )}
      {asking === "recall" && (
        <RecallDialog uid={uid} name={name} loan={loan} onRecalled={onEdited} onClose={() => setAsking(null)} />
      )}
      {asking === "permanent" && (
        <PermanentDialog
          uid={uid}
          name={name}
          loan={loan}
          contract={contract}
          onDone={onEdited}
          onClose={() => setAsking(null)}
        />
      )}
    </div>
  );
}

/**
 * The reasons to be unhappy that last, in the game's words, naming the teammate a reason is held about, and the
 * button that removes them all (FMRTE's "Remove all"): the count of the player's list goes to none, and an undo in
 * Changes lists them again. The reasons his teammates hold about him the game then ends itself, as the button says.
 */
function ConcernList({ uid, concerns }: { uid: number; concerns: Concern[] }) {
  const { editable, onEdited } = useContext(EditorContext);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lasting = concerns.filter((concern) => concern.ended === null);

  useEffect(() => {
    setRemoving(false);
  }, [concerns]);

  const remove = async () => {
    if (removing) {
      return;
    }
    setRemoving(true);
    setError(null);
    try {
      const report = await call<ApplyReport>("apply_edits", {
        entity: "player",
        uid,
        edits: [{ field: "contract.unhappiness", value: 0 }],
      });
      if (report.failed.length > 0) {
        throw report.failed[0].error;
      }
      onEdited();
    } catch (e) {
      setError(describeError(e));
      setRemoving(false);
    }
  };

  return (
    <div className="clauses">
      <div className="injuries-head">
        <h4>{profileText.unhappiness}</h4>
        {lasting.length > 0 && (
          <button
            type="button"
            className="heal-toggle"
            disabled={!editable}
            aria-disabled={removing || undefined}
            data-tip={`${profileText.removeUnhappinessTitle}\n${profileText.removeUnhappinessFollows}`}
            onClick={() => void remove()}
          >
            {removing ? profileText.removingUnhappiness : profileText.removeUnhappiness}
          </button>
        )}
      </div>
      {lasting.length === 0 ? (
        <p className="note">{profileText.noUnhappiness}</p>
      ) : (
        <dl className="stats">
          {lasting.map((concern, i) => {
            const reason = profileText.concernMotive(concern);
            return (
              <Fact key={i} label={reason}>
                {[
                  profileText.concernKind(concern.kind),
                  concern.started && profileText.concernSince(formatDate(concern.started)),
                  // The teammate, when the sentence does not name him already.
                  concern.about && !reason.includes(concern.about.name) && profileText.concernAbout(concern.about.name),
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </Fact>
            );
          })}
        </dl>
      )}
      {error && <p className="banner">{error}</p>}
    </div>
  );
}

/**
 * The bits a player's traits are kept in: `trait.0` to `trait.63`. All are named but 61 and 62, which the game shows
 * no trait for.
 */
const TRAIT_BITS = Array.from({ length: 64 }, (_, bit) => bit);

/**
 * His traits (preferred moves) by name; while he is edited, a checkbox for each, which writes its bit of the mask.
 */
function TraitsGroup({ traits }: { traits: number[] }) {
  const editing = useEditableField("trait.0");
  return (
    <section className="profile-group">
      <h3>{profileText.traits}</h3>
      {editing ? (
        <div className="tags traits-edit">
          {TRAIT_BITS.map((bit) => (
            <EditInput key={bit} field={`trait.${bit}`} />
          ))}
        </div>
      ) : traits.length === 0 ? (
        <p className="note">{profileText.noTraits}</p>
      ) : (
        <div className="tags">
          {traits.map((bit) => (
            <span key={bit} className="tag">
              {profileText.traitName(bit)}
            </span>
          ))}
        </div>
      )}
    </section>
  );
}

/** International record, reputation and asking price, and the retirement the game plans for the player. */
function CareerGroup({ details }: { details: PlayerDetails }) {
  const { international, reputation, askingPrice } = details;
  return (
    <section className="profile-group">
      <h3>{profileText.career}</h3>
      <div className="profile-split">
        <dl className="stats">
          <Fact label={profileText.internationalCaps}>
            <EditableValue field="international.caps">{international.caps}</EditableValue>
          </Fact>
          <Fact label={profileText.internationalGoals}>
            <EditableValue field="international.goals">{international.goals}</EditableValue>
          </Fact>
          <Fact label={profileText.u21Caps}>
            <EditableValue field="international.u21_caps">{international.u21Caps}</EditableValue>
          </Fact>
          <Fact label={profileText.u21Goals}>
            <EditableValue field="international.u21_goals">{international.u21Goals}</EditableValue>
          </Fact>
          <Fact label={profileText.askingPrice}>
            <EditableValue field="asking_price">
              {askingPrice === null ? profileText.notSet : formatMoney(askingPrice)}
            </EditableValue>
          </Fact>
        </dl>
        <div>
          <h4>{profileText.reputation}</h4>
          <ReputationBars reputation={reputation} />
        </div>
      </div>
      {details.retirementKnown && <RetirementPlan uid={details.uid} retires={details.retires} />}
    </section>
  );
}

/**
 * The date the game plans the player to retire on, with the button that keeps him playing: his plan comes out of the
 * game's, and he gets the trait to play on as long as possible. Like healing, it asks no question; Changes undoes it.
 */
export function RetirementPlan({
  uid,
  retires,
  entity = "player",
}: {
  uid: number;
  retires: FmDate | null;
  /** A member of staff is kept working the same way, without the trait (see `keepWorking`). */
  entity?: "player" | "staff";
}) {
  const { editable, readOnlyNote, onEdited } = useContext(EditorContext);
  const [keeping, setKeeping] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // The button stays busy until the profile has read the game again.
  useEffect(() => {
    setKeeping(false);
  }, [retires]);

  const keep = async () => {
    if (keeping) {
      return;
    }
    setKeeping(true);
    setError(null);
    try {
      await (entity === "staff" ? keepWorking(uid) : keepPlaying(uid));
      onEdited();
    } catch (e) {
      setError(describeError(e));
      setKeeping(false);
    }
  };

  return (
    <div className="clauses">
      <div className="injuries-head">
        <h4>{profileText.retirement}</h4>
        {retires !== null && (
          <button
            type="button"
            className="heal-toggle"
            disabled={!editable}
            aria-disabled={keeping || undefined}
            aria-busy={keeping || undefined}
            data-tip={
              editable ? (entity === "staff" ? profileText.keepWorkingTitle : profileText.keepPlayingTitle) : readOnlyNote
            }
            onClick={() => void keep()}
          >
            {keeping ? profileText.keepingPlaying : profileText.keepPlaying}
          </button>
        )}
      </div>
      {retires === null ? (
        <p className="note">{profileText.noRetirement}</p>
      ) : (
        <dl className="stats">
          <Fact label={profileText.retires}>{formatDate(retires)}</Fact>
        </dl>
      )}
      {error && <p className="banner">{error}</p>}
    </div>
  );
}
