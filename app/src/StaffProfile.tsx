import { Fragment, useContext, useEffect, useId, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AttributeActions } from "./AttributeActions";
import { EditableValue } from "./EditControls";
import { changeStaffJob, offeredStaffJobs, youthStaffJob } from "./editing";
import { describeError, formatDate, formatNumber, formatWage } from "./format";
import { useKeptProfile } from "./kept";
import {
  editText,
  fieldLabel,
  jobLabel,
  profileTabsText,
  profileText,
  STAFF_ATTRIBUTE_LABELS,
  staffListText,
  teamLabel,
  wageLabel,
  type StaffAttributeKey,
} from "./labels";
import { MoveButton } from "./MoveDialog";
import { RetirementPlan } from "./PlayerProfile";
import { RenameButton } from "./NamesDialog";
import { ClubLogo, NationFlag, PersonFace, PICTURE_SIZE, WithPicture } from "./Picture";
import { ProfileHistory } from "./ProfileHistory";
import { panelIds, ProfileTabs, TabPanel, useChangedTabs, useSeenTabs } from "./ProfileTabs";
import { ReleaseButton } from "./ReleaseDialog";
import {
  attributeRow,
  Born,
  ContractDates,
  CopyUid,
  Fact,
  type PanelIds,
  personalityRows,
  ProfileFrame,
  RatingGroup,
  type RatingRow,
  ReputationBars,
  useProfileDetails,
  WageFact,
} from "./ProfileParts";
import type { FmDate, StaffContract, StaffDetails, StaffSummary, StaffTeam } from "./types";
import { EditorContext, useProfileEditing } from "./useProfileEditing";

// Attributes in the order FM lists them, by group.
const COACHING: StaffAttributeKey[] = [
  "attacking", "defending", "fitness", "goalkeeping", "possession", "set_pieces", "tactical", "technical",
  "working_with_youngsters",
];
const MENTAL: StaffAttributeKey[] = ["authority", "determination", "motivating", "people_management"];
const KNOWLEDGE: StaffAttributeKey[] = [
  "data_analysis", "judging_ability", "judging_potential", "judging_staff", "negotiating", "tactical_knowledge",
];
const MEDICAL: StaffAttributeKey[] = ["physiotherapy", "sports_science"];

/** The game stores these two as shown (1–20); every other attribute is stored as 0–100. */
const STORED_AS_SHOWN = new Set<string>(["working_with_youngsters", "authority"]);

/** The "You" badge of the manager the user controls. */
export function HumanBadge() {
  return (
    <span className="tag you" title={profileText.youTitle}>
      {profileText.you}
    </span>
  );
}

/**
 * Where a member of staff works: the club, "Unemployed" when they have no job at all, and nothing
 * when they have a job at a team whose club is unknown.
 */
export function employerOf(member: StaffSummary): ReactNode {
  if (member.club !== null) {
    return member.club;
  }
  return member.job === null ? <span className="muted">{profileText.unemployed}</span> : null;
}

/** `employerOf` for a line of text: the club comes with its logo. */
function employerLine(member: StaffSummary): ReactNode {
  if (member.club === null) {
    return employerOf(member);
  }
  return (
    <WithPicture
      inline
      picture={<ClubLogo uid={member.clubUid} name={member.club} size={PICTURE_SIZE.textLogo} open />}
    >
      <span data-mini={member.clubUid === null ? undefined : `club:${member.clubUid}`}>{member.club}</span>
    </WithPicture>
  );
}

/** The parts that are there, with a dot between them. */
function dotted(parts: ReactNode[]): ReactNode {
  return parts
    .filter((part) => part !== null && part !== undefined && part !== false && part !== "")
    .map((part, index) => (
      <Fragment key={index}>
        {index > 0 && " · "}
        {part}
      </Fragment>
    ));
}

interface StaffProfileProps {
  /** The row that was picked; its fields fill the header while the full profile loads. */
  member: StaffSummary;
  /** Changes when the game data is read again, so the profile is too. */
  version: number;
  onClose: () => void;
  /** A dialog over the window instead of a panel beside the staff list (see `StaffDialog`). */
  modal?: boolean;
}

/**
 * The profile of a member of staff named in a club's Staff tab, as a dialog over the window: the tab stays as it was
 * behind it, and closing it goes back there. It offers what the profile in the staff list does, Edit included.
 */
export function StaffDialog({ member, version, onClose }: Omit<StaffProfileProps, "modal">) {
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
      <StaffProfile key={member.uid} member={member} version={version} onClose={onClose} modal />
    </div>,
    document.body,
  );
}

/** The tabs of the profile: a digest, the attributes, the contract, the rest of what they are, the editor's changes. */
type StaffTab = "overview" | "attributes" | "contract" | "personal" | "history";

const TABS: readonly StaffTab[] = ["overview", "attributes", "contract", "personal", "history"];

/** The tab the profile last shown was on, beside the staff list and as a dialog: the next one opens on it too. */
const lastTab: Record<"list" | "dialog", StaffTab> = { list: "overview", dialog: "overview" };

/** The tab the field `field` is edited on; null for one of the head, which every tab shows. */
function staffTabOf(field: string): StaffTab | null {
  const group = field.split(".")[0];
  if (group === "attribute") {
    return "attributes";
  }
  if (group === "contract" || field === "unsackable") {
    return "contract";
  }
  if (group === "personality" || group === "reputation") {
    return "personal";
  }
  return null;
}

/** The profile of one member of staff. Mount it with `key={uid}` so a new person starts at the top. */
export function StaffProfile({ member, version, onClose, modal }: StaffProfileProps) {
  const loaded = useProfileDetails<StaffDetails>("staff_details", member.uid, version);
  const editing = useProfileEditing("staff", member.uid);
  const favourite = useKeptProfile("staff", member.uid);
  const base = useId();
  const where = modal ? "dialog" : "list";
  const [tab, setTab] = useState<StaffTab>(lastTab[where]);
  const select = (next: StaffTab) => {
    lastTab[where] = next;
    setTab(next);
  };
  const changed = useChangedTabs(editing, staffTabOf);
  const seen = useSeenTabs(tab);
  const details = loaded?.details;
  const info: StaffSummary = details ?? member;
  const vitals = [
    info.dateOfBirth && <Born dateOfBirth={info.dateOfBirth} age={info.age} />,
    <CopyUid label={profileText.id} uid={info.uid} />,
  ];

  return (
    <ProfileFrame
      picture={<PersonFace uid={info.uid} name={info.name} size={PICTURE_SIZE.face} />}
      name={info.name}
      fullName={info.fullName}
      badge={info.isHuman ? <HumanBadge /> : undefined}
      meta={dotted([
        info.job !== null && jobLabel(info.job),
        employerLine(info),
        // An input where it is shown while the member of staff is edited, like the abilities.
        info.nation && (
          <EditableValue field="nation">
            <WithPicture inline picture={<NationFlag uid={info.nationUid} />}>
              {info.nation}
            </WithPicture>
          </EditableValue>
        ),
      ])}
      vitals={vitals}
      currentAbility={info.currentAbility}
      potentialAbility={info.potentialAbility}
      tabs={
        details && (
          <ProfileTabs
            tabs={TABS}
            tab={tab}
            base={base}
            label={profileTabsText.staffTabsLabel}
            names={profileTabsText.tabs}
            changed={changed}
            onSelect={select}
          />
        )
      }
      shownTab={tab}
      loaded={loaded}
      onClose={onClose}
      editing={editing}
      modal={modal}
      favourite={favourite}
      actions={
        // Only while the profile is read, not edited. Someone who is not you is signed (with no club) or moved, and
        // released (with a club); anyone, you too, is renamed.
        editing.editable &&
        editing.stage === "view" && (
          <div className="move-actions">
            {!info.isHuman && (
              <MoveButton
                kind="staff"
                player={{ uid: info.uid, name: info.name, club: info.club, clubUid: info.clubUid, job: info.job }}
                contract={null}
                ready={details !== undefined}
              />
            )}
            {!info.isHuman && info.club !== null && info.job !== null && (
              <StaffRelease
                job={info.job}
                member={{ uid: info.uid, name: info.name, club: info.club, clubUid: info.clubUid }}
              />
            )}
            <RenameButton person={{ uid: info.uid, name: info.name }} kind="staff" />
          </div>
        )
      }
    >
      {details && (
        <StaffPanels
          details={details}
          canChangeJob={editing.stage === "view" && !info.isHuman}
          version={version}
          ids={(id) => panelIds(base, id, tab)}
          seen={seen}
        />
      )}
    </ProfileFrame>
  );
}

interface StaffReleaseProps {
  /** The member of staff's job, as a contract code. */
  job: number;
  member: { uid: number; name: string; club: string; clubUid: number | null };
}

/**
 * Release, beside Transfer, for a member of staff whose job the editor gives and takes away: not the board, nor a job
 * it cannot name, whom the game keeps in another way. The dialog says why another cannot be released.
 */
function StaffRelease({ job, member }: StaffReleaseProps) {
  const [jobs, setJobs] = useState<number[] | null>(null);

  useEffect(() => {
    let alive = true;
    offeredStaffJobs().then(
      (codes) => alive && setJobs(codes),
      () => alive && setJobs([]),
    );
    return () => {
      alive = false;
    };
  }, []);

  return jobs?.includes(job) ? <ReleaseButton kind="staff" player={member} /> : null;
}

interface StaffPanelsProps {
  details: StaffDetails;
  /** Whether the job may be changed now (see `ContractGroup`). */
  canChangeJob: boolean;
  version: number;
  ids: (tab: StaffTab) => PanelIds;
  /** Whether a tab has been on show: History is filled the first time it is opened. */
  seen: (tab: StaffTab) => boolean;
}

/** The panels of the tabs, all in the page; the ones of the tabs not on show are hidden. */
function StaffPanels({ details, canChangeJob, version, ids, seen }: StaffPanelsProps) {
  return (
    <>
      <TabPanel ids={ids("overview")} className="profile-panel">
        <StaffDigest details={details} />
      </TabPanel>

      <TabPanel ids={ids("attributes")} className="profile-panel">
        <AttributeActions entity="staff" details={details} />
        <div className="profile-columns">
          <RatingGroup title={profileText.coaching} rows={attributeRows(details, COACHING)} />
          <div className="profile-stack">
            <RatingGroup title={profileText.mental} rows={attributeRows(details, MENTAL)} />
            <RatingGroup title={profileText.medical} rows={attributeRows(details, MEDICAL)} />
          </div>
          <RatingGroup title={profileText.knowledge} rows={attributeRows(details, KNOWLEDGE)} />
        </div>
      </TabPanel>

      <TabPanel ids={ids("contract")} className="profile-panel">
        {details.contract ? (
          <ContractGroup
            uid={details.uid}
            contract={details.contract}
            clubTeams={details.clubTeams}
            canChangeJob={canChangeJob}
            unsackable={details.unsackable}
            retires={details.retirementKnown ? details.retires : undefined}
          />
        ) : (
          <p className="note">{profileText.unemployed}</p>
        )}
      </TabPanel>

      <TabPanel ids={ids("personal")} className="profile-split">
        <RatingGroup title={profileText.personality} rows={personalityRows(details.personality)} />
        <section className="profile-group">
          <h3>{profileText.reputation}</h3>
          <ReputationBars reputation={details.reputation} />
        </section>
      </TabPanel>

      <TabPanel ids={ids("history")}>
        {seen("history") && <ProfileHistory entity="staff" uid={details.uid} version={version} />}
      </TabPanel>
    </>
  );
}

/** The Overview's digest, nothing to edit: the club and the job, the wage, when the contract ends, the reputation. */
function StaffDigest({ details }: { details: StaffDetails }) {
  const contract = details.contract;
  return (
    <section className="profile-group">
      <div className="profile-split">
        <dl className="stats">
          <Fact label={staffListText.columns.club}>{employerOf(details) ?? profileText.none}</Fact>
          {details.job !== null && <Fact label={profileText.job}>{jobLabel(details.job)}</Fact>}
          {contract?.team && contract.team.index > 0 && (
            <Fact label={profileText.staffTeam}>{teamLabel(contract.team)}</Fact>
          )}
        </dl>
        <dl className="stats">
          {contract && (
            <>
              <Fact label={wageLabel}>{formatWage(contract.wage)}</Fact>
              <Fact label={profileText.expires}>{formatDate(contract.expires) || profileText.none}</Fact>
            </>
          )}
          <Fact label={profileText.reputation} title={profileText.reputationCurrent}>
            {formatNumber(details.reputation.current)}
          </Fact>
        </dl>
      </div>
    </section>
  );
}

function attributeRows(details: StaffDetails, keys: StaffAttributeKey[]): RatingRow[] {
  return keys.map((key) =>
    attributeRow(key, STAFF_ATTRIBUTE_LABELS[key], details.attributes[key], {
      scale: STORED_AS_SHOWN.has(key) ? 20 : 100,
    }),
  );
}

interface ContractGroupProps {
  uid: number;
  contract: StaffContract;
  clubTeams: StaffTeam[];
  /** Whether the job may be changed now: the profile is read, not edited, and it is not yours. */
  canChangeJob: boolean;
  /** Your manager's No Sacking, which the board never sacks him with; null for anyone else. */
  unsackable: boolean | null;
  /** The day the game plans him to retire on, null for none; left out where the editor cannot read the plans. */
  retires?: FmDate | null;
}

function ContractGroup({ uid, contract, clubTeams, canChangeJob, unsackable, retires }: ContractGroupProps) {
  return (
    <section className="profile-group">
      <h3>{profileText.contract}</h3>
      <dl className="stats">
        <Fact label={profileText.job}>{jobLabel(contract.job)}</Fact>
        {contract.team && contract.team.index > 0 && (
          <Fact label={profileText.staffTeam}>{teamLabel(contract.team)}</Fact>
        )}
        {unsackable !== null && (
          <Fact label={fieldLabel("staff", "unsackable")} title={profileText.unsackableTitle}>
            <EditableValue field="unsackable" inFact>
              {unsackable ? editText.yes : editText.no}
            </EditableValue>
          </Fact>
        )}
      </dl>
      {canChangeJob && (
        <JobChange uid={uid} job={contract.job} currentTeam={contract.team?.index ?? 0} teams={clubTeams} />
      )}
      <WageFact wage={contract.wage} />
      <ContractDates entity="staff" uid={uid} contract={contract} />
      {retires !== undefined && <RetirementPlan entity="staff" uid={uid} retires={retires} />}
    </section>
  );
}

/**
 * Giving the member of staff another job at their club: a button, then a select of the jobs the editor gives and
 * Apply. Offered while the game can be written to, for a job the editor can take away; the game moves them between
 * the club's departments as the job needs, and the change log can undo it.
 */
function JobChange({
  uid,
  job,
  currentTeam,
  teams,
}: {
  uid: number;
  job: number;
  /** The team of the club his contract is with, by its place in the club's list (0 the senior team). */
  currentTeam: number;
  /** The club's own teams, offered for a job its youth and reserve teams have. */
  teams: StaffTeam[];
}) {
  const { editable, onEdited } = useContext(EditorContext);
  const selectId = useId();
  const [jobs, setJobs] = useState<number[] | null>(null);
  const [open, setOpen] = useState(false);
  const [picked, setPicked] = useState(job);
  const [pickedTeam, setPickedTeam] = useState(currentTeam);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    offeredStaffJobs().then(
      (codes) => alive && setJobs(codes),
      () => alive && setJobs([]),
    );
    return () => {
      alive = false;
    };
  }, []);

  if (!editable || jobs === null || !jobs.includes(job)) {
    return null;
  }
  if (!open) {
    return (
      <button
        type="button"
        className="job-change"
        data-tip={profileText.changeJobTitle}
        onClick={() => {
          setPicked(job);
          setPickedTeam(currentTeam);
          setError(null);
          setOpen(true);
        }}
      >
        {profileText.changeJob}
      </button>
    );
  }
  const byName = [...jobs].sort((a, b) => jobLabel(a).localeCompare(jobLabel(b)));
  const showTeam = teams.length > 1 && youthStaffJob(picked);
  const team = showTeam ? pickedTeam : currentTeam > 0 && !youthStaffJob(picked) ? 0 : undefined;
  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      await changeStaffJob(uid, picked, team);
      setOpen(false);
      // The game has changed: the lists, the profile and the change log read it again.
      onEdited();
    } catch (e) {
      setError(describeError(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="job-change-form">
      <label htmlFor={selectId}>{profileText.newJob}</label>
      <select id={selectId} value={picked} disabled={busy} onChange={(e) => setPicked(Number(e.currentTarget.value))}>
        {byName.map((code) => (
          <option key={code} value={code}>
            {jobLabel(code)}
          </option>
        ))}
      </select>
      {showTeam && (
        <>
          <label htmlFor={selectId + "-team"}>{profileText.staffTeam}</label>
          <select
            id={selectId + "-team"}
            value={pickedTeam}
            disabled={busy}
            onChange={(e) => setPickedTeam(Number(e.currentTarget.value))}
          >
            {teams.map((team) => (
              <option key={team.index} value={team.index}>
                {teamLabel(team)}
              </option>
            ))}
          </select>
        </>
      )}
      <button
        type="button"
        className="primary"
        disabled={busy || (picked === job && (team ?? currentTeam) === currentTeam)}
        onClick={() => void apply()}
      >
        {profileText.applyJob}
      </button>
      <button type="button" disabled={busy} onClick={() => setOpen(false)}>
        {profileText.cancelJob}
      </button>
      {error && (
        <p className="note error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
