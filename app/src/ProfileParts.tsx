import {
  createContext,
  Fragment,
  useContext,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
  type Ref,
} from "react";
import { Ability } from "./Ability";
import { call } from "./api";
import { bandLimits, useAppearance } from "./appearance";
import { useClubTheme, type Colours } from "./clubColours";
import { EditableValue, EditBar, EditButton, EditInput, LOWER_IS_BETTER } from "./EditControls";

export { LOWER_IS_BETTER };
import { converts } from "./currency";
import { extendContract, numberFromDate, plusYears } from "./editing";
import { InfoTip } from "./InfoTip";
import { scalesWages } from "./wagePeriod";
import { describeError, formatDate, formatNumber, formatWage } from "./format";
import {
  appText,
  PERSONALITY_LABELS,
  PERSONALITY_TYPE_LABELS,
  profileTabsText,
  profileText,
  squadText,
  wageLabel,
  type PersonalityKey,
} from "./labels";
import { PanelResizer, usePanelWidth } from "./PanelResizer";
import { FIRST_NEWGEN_UID, personalityType, type PersonalityValues } from "./personality";
import { DialogCloser } from "./Picture";
import { SkeletonProfile } from "./Skeleton";
import { TeamActionMenu, type MenuAction } from "./TeamActionMenu";
import type { Attribute, FmDate, PlayerDetails, Reputation } from "./types";
import { useModal } from "./useModal";
import {
  EditorContext,
  NONE_SAVED,
  ProfileSlotContext,
  SavedContext,
  SessionContext,
  useEditableField,
  useEditSession,
  type ProfileEditing,
} from "./useProfileEditing";

// What the player, staff and club profiles have in common: the panel frame, loading, rating rows and
// the label/value blocks. The frame also holds what editing adds to a profile (see EditControls).

/** Reputation is stored on a 0–10000 scale. */
const REPUTATION_MAX = 10000;

export type Loaded<T> = { details: T; error?: undefined } | { details?: undefined; error: string };

/**
 * What ties a tab to its panel for assistive technology: the panel's own id, and the id of the tab that names it; and
 * whether the panel is hidden, another tab being on show (see `panelIds`).
 */
export interface PanelIds {
  id: string;
  labelledBy: string;
  hidden?: boolean;
}

/**
 * How far the body of a profile is scrolled, in pixels, before its head becomes one line. It becomes whole again only
 * once the body is back at its very top, so that a few pixels of scroll at the threshold do not flip it.
 */
const SMALL_HEAD_FROM = 24;

/** The full-window button's icon: corners that point out to take the window, and in to give it back. */
const FULL_ICON = "M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5";
const BESIDE_ICON = "M8 3v5H3M12 3v5h5M8 17v-5H3M12 17v-5h5";

/**
 * What a list's area of open profiles (see `ListBrowser`) gives each profile in it. A profile outside the lists, and
 * one shown as a dialog, has none: it keeps the whole window to itself.
 */
export interface ProfileArea {
  /** Whether the area has the whole window, the list hidden; the full-window button of each profile changes it. */
  full: boolean;
  setFull: (on: boolean) => void;
  /** Over the head: the strip of the profiles open in tabs, while it is shown and not over the whole area. */
  strip?: ReactNode;
  /** At the start of the head's buttons while there is no strip: back and forward through what the tab showed. */
  nav?: ReactNode;
  /** Whether the profile is one of two side by side: they share the area, and neither has a handle to resize it. */
  pair: boolean;
}

export const ProfileAreaContext = createContext<ProfileArea | null>(null);

/** Loads a profile with `command`, and again when `version` changes: the game data was read again. */
export function useProfileDetails<T>(command: string, uid: number, version: number): Loaded<T> | null {
  const [loaded, setLoaded] = useState<Loaded<T> | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const details = await call<T>(command, { uid });
        if (!cancelled) {
          setLoaded({ details });
        }
      } catch (e) {
        if (!cancelled) {
          setLoaded({ error: describeError(e) });
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [command, uid, version]);

  return loaded;
}

interface ProfileFrameProps {
  /** Left of the names: a person's face, or a club's logo. */
  picture?: ReactNode;
  name: string;
  /** A second name under the name when it differs: a person's full name, a club's short name. */
  fullName: string | null;
  /** Sits beside the name. */
  badge?: ReactNode;
  /** The line under the names; a profile with nothing to say there leaves it out. */
  meta?: ReactNode;
  /**
   * The small print under that, e.g. the birth date: its parts, set apart by dots, each kept on one line. A part may
   * hold an input, which takes the place of its value while the profile is edited.
   */
  vitals: ReadonlyArray<ReactNode>;
  /** The abilities of a person, under the close button; inputs where they are while the person is edited. */
  currentAbility?: number;
  potentialAbility?: number;
  /** Under the abilities while the person is not edited: how the current ability moved (see `AbilityTrend`). */
  abilityNote?: ReactNode;
  /** Under the abilities while the person is edited: the ability that fits (see `RecommendedAbility`). */
  abilityEditNote?: ReactNode;
  /** Under the close button instead of the abilities, e.g. the reputation of a club. */
  side?: ReactNode;
  /** Buttons before Edit in the header, e.g. the player's Compare button: the few that stay in sight. */
  actions?: ReactNode;
  /**
   * What else can be done with the profile, in the menu behind the three dots after Edit: Transfer, Rename, and what
   * is risky, such as Release, which is not left in sight. With none there is no menu.
   */
  menu?: readonly MenuAction<string>[];
  onMenuPick?: (action: string) => void;
  /** The menu's button, which takes focus back once a dialog one of its items opened is closed. */
  menuButton?: Ref<HTMLButtonElement>;
  /** The star that leads the bar: whether the profile is a favourite, and what a click on it does. */
  favourite?: { on: boolean; onToggle: () => void };
  /**
   * The colours of the club the profile is of, or of the club a person is at; of a nation for a national team. Under
   * the dynamic club theme the profile shows them in its details (see `useClubTheme`).
   */
  colours?: Colours | null;
  /** Between the header and the body, so that it stays in view while the body scrolls: the tabs of a profile. */
  tabs?: ReactNode;
  /** The tab on show: another one starts the body at its top, with the whole head. */
  shownTab?: string;
  /** For a body that holds a table, such as a club's squad: the panel takes more of the window than a profile does. */
  wide?: boolean;
  /**
   * A dialog over the window instead of a panel beside a list, as a player opened from a club's squad is: Tab and
   * Escape stay in it (see `useModal`), and it has no handle to resize it.
   */
  modal?: boolean;
  loaded: Loaded<unknown> | null;
  onClose: () => void;
  /**
   * The editing of a profile, from `useProfileEditing`: it adds the Edit button, the footer and the inputs (of the
   * body, and of the header too: see `side`), and makes closing the profile ask first while changes are pending.
   */
  editing?: ProfileEditing;
  /** The body, once the profile has loaded. */
  children?: ReactNode;
}

/**
 * The panel beside a list, or a dialog over the window (`modal`): header with the abilities (or another summary, as
 * `side`) and a close button, and a scrolling body that shows the loading state or error. Mount it with `key={uid}` so
 * a new person starts at the top.
 *
 * The head is a bar of what can be done (the star, Compare, Edit and a menu of the rest, then the window's buttons)
 * over who it is: the picture, the names and the abilities. While the body is scrolled away from its top the head is
 * one line: a small picture, the name, the abilities and the buttons Edit, the star and Close. A panel beside a list
 * has a button that gives it the whole window, the list hidden, until it is pressed again, Escape is pressed or the
 * profile is closed. In a list's area of open profiles (see `ProfileArea`) the button is the area's, and the strip of
 * the open profiles stands over the head of the one on show.
 */
export function ProfileFrame(props: ProfileFrameProps) {
  const { picture, name, fullName, badge, meta, vitals, currentAbility, potentialAbility } = props;
  const { side, actions, tabs, shownTab, wide, modal = false, loaded, onClose, editing, children } = props;
  const { menu, onMenuPick, menuButton } = props;
  const clubTheme = useClubTheme(props.colours);
  const { abilityNote, abilityEditNote, favourite } = props;
  // The list's area around the profile, if any (a dialog is over it, not in it), and whether the keys reach the
  // profile: not while its tab is hidden, or the other profile of two side by side has them.
  const shared = useContext(ProfileAreaContext);
  const area = modal ? null : shared;
  const front = useContext(ProfileSlotContext)?.front ?? true;
  // Whether the panel has the whole window, and whether its head is one line (see `SMALL_HEAD_FROM`).
  const [ownFull, setOwnFull] = useState(false);
  const full = area ? area.full : ownFull;
  const setFull = area ? area.setFull : setOwnFull;
  const pair = area?.pair ?? false;
  const [small, setSmall] = useState(false);
  const closeProfile = editing ? () => editing.guardClose(onClose) : onClose;
  // Escape gives the list back first.
  const onEscape = full ? () => setFull(false) : editing ? () => editing.escape(onClose) : onClose;
  const panelWidth = usePanelWidth(wide ? "wide" : "profile");
  const section = useRef<HTMLElement>(null);
  const head = useRef<HTMLElement>(null);
  const body = useRef<HTMLDivElement>(null);

  // Another tab starts at the top of the body, with the whole head.
  useEffect(() => {
    body.current?.scrollTo({ top: 0 });
    setSmall(false);
  }, [shownTab]);

  // The head becomes one line past the threshold, and whole again at the very top. Only where the body has more to
  // scroll than the head gives up: the room the smaller head leaves must not bring the body back to its top.
  const onScroll = () => {
    const box = body.current;
    if (!box) {
      return;
    }
    if (box.scrollTop <= 0) {
      setSmall(false);
    } else if (
      !small &&
      box.scrollTop > SMALL_HEAD_FROM &&
      box.scrollHeight - box.clientHeight > (head.current?.offsetHeight ?? 0) + SMALL_HEAD_FROM
    ) {
      setSmall(true);
    }
  };
  const fullTip = full ? profileTabsText.besideList : profileTabsText.fullWindow;

  // A dialog keeps Escape from the profile behind it, which would close too, and takes focus when it opens.
  useModal(section, true, onEscape, modal);
  useEffect(() => {
    if (modal) {
      section.current?.focus();
    }
  }, [modal]);

  // Only the profile the keys reach answers Escape: not one left in a hidden tab.
  useEffect(() => {
    if (modal || !front) {
      return;
    }
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !event.isComposing) {
        onEscape();
      }
    };
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [onEscape, modal, front]);

  // The inputs reach the whole panel, so `side` can hold one too (a club's reputation is in the header).
  return (
    <SessionContext.Provider value={editing?.session ?? null}>
      <SavedContext.Provider value={editing?.saved ?? NONE_SAVED}>
        {/* A logo that opens its club closes a profile shown as a dialog first (see `ClubLogo`). */}
        <DialogCloser.Provider value={modal ? onClose : null}>
          <section
            ref={section}
            className={[
              "profile",
              editing?.stage === "edit" && "editing",
              wide && "wide",
              modal && "popup",
              full && "full",
              small && "small-head",
              clubTheme && "club-themed",
            ]
              .filter(Boolean)
              .join(" ")}
            role="dialog"
            aria-modal={modal || undefined}
            aria-label={name}
            aria-busy={!loaded}
            tabIndex={modal ? -1 : undefined}
            style={{ ...clubTheme, ...(modal || full || pair ? undefined : panelWidth.style) }}
          >
            {!modal && !full && !pair && <PanelResizer panelWidth={panelWidth} />}
            {area?.strip}
            <header ref={head} className="profile-head">
              <div className="profile-bar">
                {area?.nav}
                <div className="profile-actions">
                  {favourite && <FavouriteStar {...favourite} />}
                  {/* What the one-line head leaves out (see `.small-head`). */}
                  {actions !== undefined && <div className="profile-more-actions">{actions}</div>}
                  {editing && <EditButton editing={editing} ready={loaded?.details !== undefined} />}
                  {menu !== undefined && menu.length > 0 && onMenuPick && (
                    <TeamActionMenu
                      icon
                      actions={menu}
                      editable
                      busy={false}
                      onPick={onMenuPick}
                      buttonRef={menuButton}
                      label={squadText.moreActions}
                      title=""
                      className="icon-button profile-more"
                    />
                  )}
                </div>
                <div className="profile-buttons">
                  {!modal && (
                    <button
                      type="button"
                      className="icon-button full-toggle"
                      aria-label={fullTip}
                      data-tip={fullTip}
                      onClick={() => setFull(!full)}
                    >
                      <svg viewBox="0 0 20 20" aria-hidden="true">
                        <path d={full ? BESIDE_ICON : FULL_ICON} />
                      </svg>
                    </button>
                  )}
                  <button
                    className="icon-button"
                    onClick={closeProfile}
                    aria-label={profileText.close}
                    title={profileText.close}
                  >
                    <svg viewBox="0 0 20 20" aria-hidden="true">
                      <path d="m5 5 10 10M15 5 5 15" />
                    </svg>
                  </button>
                </div>
              </div>
              <div className="profile-ident">
                {picture}
                <div className="profile-id">
                  <h2>
                    {name}
                    {badge}
                  </h2>
                  {fullName && fullName !== name && <p className="profile-fullname">{fullName}</p>}
                  {meta !== undefined && <p className="profile-meta">{meta}</p>}
                  <p className="profile-vitals">
                    {/* The dot stays at the end of a line, with the part before it. */}
                    {vitals.filter(Boolean).map((part, i) => (
                      <Fragment key={i}>
                        {i > 0 && " · "}
                        <span className="vital">{part}</span>
                      </Fragment>
                    ))}
                  </p>
                </div>
                <div className="profile-side">
                  {side ??
                    (currentAbility !== undefined && potentialAbility !== undefined && (
                      <div className="profile-abilities">
                        <abbr title={profileText.currentAbility}>{profileText.currentAbilityShort}</abbr>
                        <EditableValue field="current_ability">
                          <Ability value={currentAbility} />
                        </EditableValue>
                        <abbr title={profileText.potentialAbility}>{profileText.potentialAbilityShort}</abbr>
                        <EditableValue field="potential_ability">
                          <Ability value={potentialAbility} />
                        </EditableValue>
                      </div>
                    ))}
                  {editing?.stage === "edit" ? abilityEditNote : abilityNote}
                </div>
              </div>
            </header>

            {tabs}

            <div ref={body} className="profile-body" onScroll={onScroll}>
              {!loaded && (
                <>
                  <SkeletonProfile />
                  <p className="profile-status sr-only" role="status">
                    {profileText.loading}
                  </p>
                </>
              )}
              {loaded?.error !== undefined && (
                <div className="banner" role="alert">
                  {loaded.error}
                </div>
              )}
              {children}
            </div>

            {editing && <EditBar editing={editing} />}
          </section>
        </DialogCloser.Provider>
      </SavedContext.Provider>
    </SessionContext.Provider>
  );
}

/** The star in a profile's header: a click makes the profile a favourite, another takes it out. */
function FavouriteStar({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const tip = on ? profileText.removeFavourite : profileText.addFavourite;
  return (
    <button
      type="button"
      className="icon-button favourite-star"
      aria-pressed={on}
      aria-label={tip}
      data-tip={tip}
      onClick={onToggle}
    >
      <svg viewBox="0 0 20 20" aria-hidden="true">
        <path d="m10 2.5 2.3 4.7 5.2.8-3.8 3.6.9 5.2-4.6-2.4-4.6 2.4.9-5.2-3.8-3.6 5.2-.8z" />
      </svg>
    </button>
  );
}

/** How long a UID that was copied says so. */
const COPIED_MS = 1500;

/**
 * A UID in the small print of a profile, "UID 1009102": a click copies the number, and the words say so for a moment,
 * in the room they had, so that the line does not move.
 */
export function CopyUid({ label, uid }: { label: string; uid: number }) {
  const [copied, setCopied] = useState(false);
  const button = useRef<HTMLButtonElement>(null);
  const width = useRef<number | undefined>(undefined);
  const words = appText.connect.bridge;

  useEffect(() => {
    if (!copied) {
      return;
    }
    const timer = window.setTimeout(() => setCopied(false), COPIED_MS);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    width.current = button.current?.getBoundingClientRect().width;
    try {
      await navigator.clipboard.writeText(String(uid));
      setCopied(true);
    } catch {
      // The clipboard can be refused: the number is still there to read.
    }
  };

  return (
    <button
      type="button"
      ref={button}
      className="uid-copy"
      data-tip={copied ? undefined : words.copy}
      style={copied ? { minWidth: width.current } : undefined}
      onClick={() => void copy()}
    >
      {copied ? words.copied : `${label} ${uid}`}
    </button>
  );
}

/**
 * "Born 26 Mar 1982 (age 44)", for a person whose birth date is known; the date is an input while it can be edited.
 */
export function Born({ dateOfBirth, age }: { dateOfBirth: FmDate; age: number | null }) {
  return (
    <>
      {profileText.born} <EditableValue field="date_of_birth">{formatDate(dateOfBirth)}</EditableValue>
      {age !== null && ` (${profileText.age(age)})`}
    </>
  );
}

export interface RatingRow {
  key: string;
  /** The key of the editable field behind the row, e.g. "attribute.finishing"; while editing, its value is an input. */
  field?: string;
  label: string;
  value: number | undefined;
  /** Hover text, e.g. the value as stored. */
  title?: string;
  /** A low value is the good one, so the colours run the other way. */
  lowerIsBetter?: boolean;
  /** How the value moved lately, shown as a small arrow before it: up or down, and whether that is for the better. */
  trend?: { up: boolean; good: boolean; title: string };
}


const PERSONALITY: PersonalityKey[] = [
  "adaptability", "ambition", "loyalty", "pressure", "professionalism", "sportsmanship", "temperament", "controversy",
];

/** An attribute as FM shows it (1–20), with the value as stored in the hover text. */
export function attributeRow(
  key: string,
  label: string,
  attribute: Attribute | undefined,
  options: { lowerIsBetter?: boolean; scale?: number } = {},
): RatingRow {
  const { lowerIsBetter = false, scale } = options;
  const notes = [attribute && profileText.raw(attribute.raw, scale), lowerIsBetter && profileText.lowerIsBetter];
  return {
    key,
    field: `attribute.${key}`,
    label,
    value: attribute?.value,
    title: notes.filter(Boolean).join(" · ") || undefined,
    lowerIsBetter,
  };
}

export function personalityRows(personality: Record<string, number>): RatingRow[] {
  return PERSONALITY.map((key) => {
    const lowerIsBetter = LOWER_IS_BETTER.has(key);
    return {
      key,
      field: `personality.${key}`,
      label: PERSONALITY_LABELS[key],
      value: personality[key],
      title: lowerIsBetter ? profileText.lowerIsBetter : undefined,
      lowerIsBetter,
    };
  });
}

/** The fields of the values the personality type is worked out from. */
const PERSONALITY_TYPE_FIELDS: Record<keyof PersonalityValues, string> = {
  determination: "attribute.determination",
  leadership: "attribute.leadership",
  ambition: "personality.ambition",
  loyalty: "personality.loyalty",
  pressure: "personality.pressure",
  professionalism: "personality.professionalism",
  sportsmanship: "personality.sportsmanship",
  temperament: "personality.temperament",
};

/** The value of a player's attribute or personality field ("attribute.determination") as the profile read it. */
function storedValue(details: PlayerDetails, field: string): number | undefined {
  const [group, key] = field.split(".");
  return group === "attribute" ? details.attributes[key]?.value : details.personality[key];
}

/**
 * The name of the personality the game gives a player whose values `value` gives (by default, those the profile read);
 * null where his age or a value is not known.
 */
export function personalityTypeName(
  details: PlayerDetails,
  value: (field: string) => number | undefined = (field) => storedValue(details, field),
): string | null {
  const age = details.age;
  if (age === null) {
    return null;
  }
  const values: Partial<PersonalityValues> = {};
  for (const [key, field] of Object.entries(PERSONALITY_TYPE_FIELDS) as [keyof PersonalityValues, string][]) {
    values[key] = value(field);
  }
  if (Object.values(values).some((v) => v === undefined)) {
    return null;
  }
  const newgen = details.madeByGame ?? details.uid >= FIRST_NEWGEN_UID;
  return PERSONALITY_TYPE_LABELS[personalityType(values as PersonalityValues, { age, newgen })];
}

/**
 * The personality the game gives a player, for the end of the Personality title: from the values shown, or while he
 * is edited from the ones typed, so that it changes as they do. Devoted needs his favourite clubs, which the editor
 * does not read: a player who would be Devoted shows Very Loyal.
 */
export function PersonalityTypeNote({ details }: { details: PlayerDetails }) {
  const session = useEditSession();
  const value = (field: string): number | undefined => {
    const input = session?.has(field) ? session.input(field) : null;
    const typed = input && input.status !== "invalid" ? Number(input.text.trim()) : NaN;
    if (input && Number.isInteger(typed) && typed >= input.range.min && typed <= input.range.max) {
      return typed;
    }
    return storedValue(details, field);
  };
  const name = personalityTypeName(details, value);
  if (name === null) {
    return null;
  }
  // The name is cut short where the column is narrow: the note repeats it.
  return (
    <span className="group-aside" data-tip={`${name} · ${profileText.personalityType}`}>
      {name}
    </span>
  );
}

/**
 * The colour band of a 1–20 rating, 1 to 4: FM's 1–5, 6–10, 11–15 and 16–20, or the limits set in the Appearance
 * dialog (see `appearance.ts`). A component that shows it re-renders on a change of them through `useAppearance`.
 */
export function tierOfValue(value: number, lowerIsBetter = false): 1 | 2 | 3 | 4 {
  const score = lowerIsBetter ? 21 - value : value;
  const [first, second, third] = bandLimits();
  return score <= first ? 1 : score <= second ? 2 : score <= third ? 3 : 4;
}

/** The class that colours a 1–20 rating by its band (`--tier-1` … `--tier-4`). */
export function tierClass(value: number, lowerIsBetter = false): string {
  return `tier-${tierOfValue(value, lowerIsBetter)}`;
}

/** The rows of a rating group: a label and the value on a chip coloured by band, or an input while editing. */
export function RatingList({ rows }: { rows: RatingRow[] }) {
  // The bands' limits may change while it is shown.
  useAppearance();
  return (
    <dl className="stats ratings">
      {rows.map((row) => (
        <RatingItem key={row.key} row={row} />
      ))}
    </dl>
  );
}

function RatingItem({ row }: { row: RatingRow }) {
  const editing = useEditableField(row.field);
  // A rating just written is lit for a moment, as any value written is (see `EditableValue`).
  const saved = useContext(SavedContext).has(row.field ?? "");
  const band = row.value === undefined ? "value" : `value ${tierClass(row.value, row.lowerIsBetter)}`;
  return (
    <div className="stat" title={row.title}>
      <dt>{row.label}</dt>
      {editing && row.field ? (
        <dd className="edit-cell">
          <EditInput field={row.field} />
        </dd>
      ) : (
        <dd className={saved ? `${band} just-saved` : band}>
          {row.trend && (
            <span className={`trend ${row.trend.good ? "good" : "bad"}`} title={row.trend.title} aria-label={row.trend.title}>
              {row.trend.up ? "▲" : "▼"}
            </span>
          )}
          {row.value ?? profileText.none}
        </dd>
      )}
    </div>
  );
}

/** A titled list of ratings; `aside` sits at the right end of the title. */
export function RatingGroup({ title, aside, rows }: { title: string; aside?: ReactNode; rows: RatingRow[] }) {
  return (
    <section className="profile-group">
      <h3 className={aside ? "with-aside" : undefined}>
        {title}
        {aside}
      </h3>
      <RatingList rows={rows} />
    </section>
  );
}

export function Fact({ label, title, children }: { label: ReactNode; title?: string; children: ReactNode }) {
  return (
    <div className="stat" data-tip={title}>
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

/**
 * The heading of a group of a profile, with what most people need not read about the group behind an (i) at its end
 * rather than in lines under it: where the values come from, or what the game does with them.
 */
export function GroupTitle({ children, note }: { children: ReactNode; note?: string | null }) {
  if (!note) {
    return <h3>{children}</h3>;
  }
  return (
    <h3 className="with-info">
      <span>{children}</span>
      <InfoTip label={appText.moreInfo} note={note} />
    </h3>
  );
}

/** The wage in the chosen period, with the note that the game keeps weekly pounds on hover; an input while editable. */
export function WageFact({ wage }: { wage: number }) {
  return (
    <dl className="stats">
      <Fact label={wageLabel} title={profileText.wageNote(converts, scalesWages)}>
        <EditableValue field="contract.wage">{formatWage(wage)}</EditableValue>
      </Fact>
    </dl>
  );
}

/**
 * When the contract of the player or member of staff `uid` was signed, ends and began; the end is a date input while it
 * can be edited. Under the dates, a contract that has an end can be extended (see `ContractExtension`).
 */
export function ContractDates({
  entity,
  uid,
  contract,
}: {
  entity: "player" | "staff";
  uid: number;
  contract: { signed: FmDate | null; expires: FmDate | null; joined: FmDate | null };
}) {
  const date = (value: FmDate | null) => formatDate(value) || profileText.none;
  return (
    <div className="contract-dates">
      <dl className="stats">
        <Fact label={profileText.signed}>{date(contract.signed)}</Fact>
        <Fact label={profileText.expires}>
          <EditableValue field="contract.expires">{date(contract.expires)}</EditableValue>
        </Fact>
        <Fact label={profileText.joined}>{date(contract.joined)}</Fact>
      </dl>
      {contract.expires && <ContractExtension entity={entity} uid={uid} expires={contract.expires} />}
    </div>
  );
}

/** How many years Extend makes a contract run longer. */
const CONTRACT_YEARS = 5;

/**
 * Extend: the contract runs five years longer, the day it ends moved on by as many years (30 June 2028 to 30 June
 * 2033). Like healing, it asks no question; Changes undoes it. It waits while the game cannot be written to, and is not
 * there while the profile is edited, when the end is an input.
 */
function ContractExtension({ entity, uid, expires }: { entity: "player" | "staff"; uid: number; expires: FmDate }) {
  const { editable, readOnlyNote, onEdited } = useContext(EditorContext);
  const editing = useEditSession() !== null;
  const [extending, setExtending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const alive = useRef(true);
  const ends = numberFromDate(expires);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  // After extending, the button stays busy until the profile has read the game again, which gives the new end.
  useEffect(() => {
    setExtending(false);
  }, [ends]);

  if (editing) {
    return null;
  }

  const extend = async () => {
    // While it is under way the button is only dimmed (aria-disabled), not disabled: a disabled button loses focus.
    if (extending) {
      return;
    }
    setExtending(true);
    setError(null);
    try {
      await extendContract(entity, uid, CONTRACT_YEARS);
      // The game has changed: the lists, the profile and the change log read it again.
      onEdited();
    } catch (e) {
      if (alive.current) {
        setError(describeError(e));
        setExtending(false);
      }
    }
  };

  return (
    <div className="contract-extend">
      <button
        type="button"
        className="heal-toggle"
        disabled={!editable}
        aria-disabled={extending || undefined}
        aria-busy={extending || undefined}
        data-tip={
          editable
            ? profileText.extendContractTitle(CONTRACT_YEARS, formatDate(plusYears(expires, CONTRACT_YEARS)))
            : readOnlyNote
        }
        onClick={() => void extend()}
      >
        {extending ? profileText.extendingContract : profileText.extendContract(CONTRACT_YEARS)}
      </button>
      {error !== null && (
        <p className="heal-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

/** Home, current and world reputation as bars; the figures are inputs while the person is edited. */
export function ReputationBars({ reputation }: { reputation: Reputation }) {
  return (
    <dl className="stats">
      <ReputationBar label={profileText.reputationHome} value={reputation.home} field="reputation.home" />
      <ReputationBar label={profileText.reputationCurrent} value={reputation.current} field="reputation.current" />
      <ReputationBar label={profileText.reputationWorld} value={reputation.world} field="reputation.world" />
    </dl>
  );
}

function ReputationBar({ label, value, field }: { label: string; value: number; field: string }) {
  const style = { "--fill": reputationFill(value) } as CSSProperties;
  return (
    <div className="stat bar-stat">
      <dt>{label}</dt>
      <dd>
        <span className="bar" style={style} aria-hidden="true" />
        <EditableValue field={field}>
          <span className="figure">{formatNumber(value)}</span>
        </EditableValue>
      </dd>
    </div>
  );
}

/** How much of a bar a reputation fills, as a CSS length. */
function reputationFill(value: number): string {
  return `${Math.min(100, (value * 100) / REPUTATION_MAX)}%`;
}

/**
 * One reputation as a compact bar with the number on it, in the style of the abilities; a dash
 * when the reputation is unknown. For the club list and the club header.
 */
export function ReputationMeter({ value }: { value: number | null }) {
  if (value === null) {
    return <span className="muted">{profileText.none}</span>;
  }
  const style = { "--fill": reputationFill(value) } as CSSProperties;
  return (
    <span className="ability rep" style={style}>
      {formatNumber(value)}
    </span>
  );
}
