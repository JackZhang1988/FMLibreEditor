// The filter bar of the player and staff lists: a button that shows or hides the filters, with how many are in effect,
// and Clear. Under it, the filters the two lists share (whom to show, favourites or the profiles opened last, age,
// abilities, nation, club, contract end and attributes), between which each list puts its own (see PlayerFilters.tsx
// and StaffFilters.tsx).

import { useId, useRef, useState, type ReactNode } from "react";
import { readAttributeRows, toAttributeBounds, type AttributeChoices, type AttributeRow } from "./AttributeFilters";
import { formatDate } from "./format";
import { keptOf } from "./kept";
import { playerListText } from "./labels";
import { SuggestInput, type SuggestSource } from "./Suggest";
import type { Entity, FmDate, KeptLists, PersonFilter } from "./types";

const text = playerListText.filters;

/** What the number inputs hold, at most: ability is 1–200; the ages only keep absurd numbers out of the request. */
const AGE_RANGE = { min: 0, max: 99 };
const ABILITY_RANGE = { min: 1, max: 200 };

/** Whom the list shows: everyone (""), only men, or only women. */
export type Gender = "" | "men" | "women";

/** Whom else the list keeps to: everyone (""), the career's favourites, or those whose profiles were opened last. */
export type Only = "" | "favourites" | "recent";

/** The filters both lists have, as their inputs hold them: an empty string is no filter. */
export interface PersonFilterFields {
  only: Only;
  gender: Gender;
  minAge: string;
  maxAge: string;
  minCurrentAbility: string;
  maxCurrentAbility: string;
  minPotentialAbility: string;
  maxPotentialAbility: string;
  nation: string;
  club: string;
  /** `YYYY-MM-DD`, as a date input holds it. */
  contractExpiresBy: string;
  attributes: AttributeRow[];
}

export const NO_PERSON_FILTERS: PersonFilterFields = {
  only: "",
  gender: "",
  minAge: "",
  maxAge: "",
  minCurrentAbility: "",
  maxCurrentAbility: "",
  minPotentialAbility: "",
  maxPotentialAbility: "",
  nation: "",
  club: "",
  contractExpiresBy: "",
  attributes: [],
};

/** A whole number within `range`; nothing for an empty or unreadable input. */
export function whole(input: string, range: { min: number; max: number }): number | undefined {
  if (input.trim() === "") {
    return undefined;
  }
  const value = Number(input);
  return Number.isFinite(value) ? Math.min(range.max, Math.max(range.min, Math.round(value))) : undefined;
}

/** A date input's `YYYY-MM-DD` as the game's date; nothing until the whole date is there. */
export function toFmDate(input: string): FmDate | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  return match ? { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) } : undefined;
}

/**
 * The people `only` keeps a list of `kind` to, from the career's lists; nothing while it keeps to no one in particular.
 * An empty list is nobody, and is sent as it is. The UIDs are sorted: opening a profile again reorders the profiles
 * opened last without changing whom the list holds, and must not make it search again.
 */
export function onlyList(only: Only, kept: KeptLists, kind: Entity): number[] | undefined {
  if (only === "") {
    return undefined;
  }
  return [...keptOf(only === "favourites" ? kept.favourites : kept.recent, kind)].sort((a, b) => a - b);
}

/** What the shared inputs ask for; a field with nothing in it is left out. `kept` holds the lists `only` picks from. */
export function toPersonFilter(fields: PersonFilterFields, kept: KeptLists, kind: Entity): PersonFilter {
  return {
    uids: onlyList(fields.only, kept, kind),
    women: fields.gender === "" ? undefined : fields.gender === "women",
    minAge: whole(fields.minAge, AGE_RANGE),
    maxAge: whole(fields.maxAge, AGE_RANGE),
    minCurrentAbility: whole(fields.minCurrentAbility, ABILITY_RANGE),
    maxCurrentAbility: whole(fields.maxCurrentAbility, ABILITY_RANGE),
    minPotentialAbility: whole(fields.minPotentialAbility, ABILITY_RANGE),
    maxPotentialAbility: whole(fields.maxPotentialAbility, ABILITY_RANGE),
    nation: fields.nation.trim() || undefined,
    club: fields.club.trim() || undefined,
    contractExpiresBy: toFmDate(fields.contractExpiresBy),
    attributes: toAttributeBounds(fields.attributes),
  };
}

/**
 * How many of the shared filters are in effect; the two ends of the age range count as one, and each attribute bound
 * as one.
 */
export function countPersonFilters(filter: PersonFilter): number {
  const single = [
    filter.uids,
    filter.women,
    filter.minAge ?? filter.maxAge,
    filter.minCurrentAbility ?? filter.maxCurrentAbility,
    filter.minPotentialAbility ?? filter.maxPotentialAbility,
    filter.nation,
    filter.club,
    filter.contractExpiresBy,
  ].filter((value) => value !== undefined).length;
  return single + (filter.attributes?.length ?? 0);
}

/** What the filter inputs can hold at the most, however a stored value got there. */
const MAX_TEXT_LENGTH = 200;

/** A date input's `YYYY-MM-DD`. */
const DATE_TEXT = /^\d{4}-\d{2}-\d{2}$/;

/** A number as a number input holds it: empty, or something `Number` reads. */
export const isNumberText = (text: string) => text.trim() === "" || Number.isFinite(Number(text));

/** `value` when it is a text that `fits`, `fallback` otherwise. */
export function textOr(value: unknown, fallback: string, fits: (text: string) => boolean = () => true): string {
  return typeof value === "string" && value.length <= MAX_TEXT_LENGTH && fits(value) ? value : fallback;
}

/**
 * The shared fields from a stored value (a saved filter, or the bar before the language was switched); a field that
 * is missing or is not what the bar holds is empty. `choices` are the attributes of the list's people.
 */
export function readPersonFields(given: Record<string, unknown>, choices: AttributeChoices): PersonFilterFields {
  const none = NO_PERSON_FILTERS;
  return {
    only: given.only === "favourites" || given.only === "recent" ? given.only : none.only,
    gender: given.gender === "men" || given.gender === "women" ? given.gender : none.gender,
    minAge: textOr(given.minAge, none.minAge, isNumberText),
    maxAge: textOr(given.maxAge, none.maxAge, isNumberText),
    minCurrentAbility: textOr(given.minCurrentAbility, none.minCurrentAbility, isNumberText),
    maxCurrentAbility: textOr(given.maxCurrentAbility, none.maxCurrentAbility, isNumberText),
    minPotentialAbility: textOr(given.minPotentialAbility, none.minPotentialAbility, isNumberText),
    maxPotentialAbility: textOr(given.maxPotentialAbility, none.maxPotentialAbility, isNumberText),
    nation: textOr(given.nation, none.nation),
    club: textOr(given.club, none.club),
    contractExpiresBy: textOr(
      given.contractExpiresBy,
      none.contractExpiresBy,
      (text) => text === "" || DATE_TEXT.test(text),
    ),
    attributes: readAttributeRows(given.attributes, choices),
  };
}

/** One filter in effect as the head of the bar shows it: how its chip reads, and how to take it away. */
export interface FilterChip {
  /** What the chip is about: a field's name, or the attribute's key. */
  key: string;
  /** The chip's words, e.g. "Age 18–23". */
  label: string;
  remove: () => void;
}

/** A range as a chip reads it: "18–23", "18+", "≤23"; nothing when neither end is set. */
export function rangeLabel(min: string, max: string): string {
  const low = min.trim();
  const high = max.trim();
  return low !== "" && high !== "" ? `${low}–${high}` : low !== "" ? `${low}+` : high !== "" ? `≤${high}` : "";
}

/**
 * The shared filters in effect, as chips, in the order of their fields: gender, age, current and potential ability,
 * nation, club and the contract end. `onChange` takes the fields with the one the chip is about taken away.
 */
export function personChips(fields: PersonFilterFields, onChange: (fields: PersonFilterFields) => void): FilterChip[] {
  const chips: FilterChip[] = [];
  if (fields.only !== "") {
    chips.push({
      key: "only",
      label: fields.only === "favourites" ? text.favourites : text.recent,
      remove: () => onChange({ ...fields, only: "" }),
    });
  }
  if (fields.gender !== "") {
    chips.push({
      key: "gender",
      label: fields.gender === "women" ? text.women : text.men,
      remove: () => onChange({ ...fields, gender: "" }),
    });
  }
  const ages = rangeLabel(fields.minAge, fields.maxAge);
  if (ages !== "") {
    chips.push({ key: "age", label: `${text.age} ${ages}`, remove: () => onChange({ ...fields, minAge: "", maxAge: "" }) });
  }
  const current = rangeLabel(fields.minCurrentAbility, fields.maxCurrentAbility);
  if (current !== "") {
    chips.push({
      key: "currentAbility",
      label: `${text.currentAbility} ${current}`,
      remove: () => onChange({ ...fields, minCurrentAbility: "", maxCurrentAbility: "" }),
    });
  }
  const potential = rangeLabel(fields.minPotentialAbility, fields.maxPotentialAbility);
  if (potential !== "") {
    chips.push({
      key: "potentialAbility",
      label: `${text.potentialAbility} ${potential}`,
      remove: () => onChange({ ...fields, minPotentialAbility: "", maxPotentialAbility: "" }),
    });
  }
  const nation = fields.nation.trim();
  if (nation !== "") {
    chips.push({
      key: "nation",
      label: text.chipValue(text.nation, nation),
      remove: () => onChange({ ...fields, nation: "" }),
    });
  }
  const club = fields.club.trim();
  if (club !== "") {
    chips.push({ key: "club", label: text.chipValue(text.club, club), remove: () => onChange({ ...fields, club: "" }) });
  }
  const contract = toFmDate(fields.contractExpiresBy);
  if (contract) {
    chips.push({
      key: "contractExpiresBy",
      label: `${text.contractEndsBy} ${formatDate(contract)}`,
      remove: () => onChange({ ...fields, contractExpiresBy: "" }),
    });
  }
  return chips;
}

/** One chip for each attribute bound in effect: the attribute's name and its range. */
export function attributeChips(
  rows: readonly AttributeRow[],
  choices: AttributeChoices,
  onChange: (rows: AttributeRow[]) => void,
): FilterChip[] {
  return rows.flatMap((row, index): FilterChip[] => {
    const range = rangeLabel(row.min, row.max);
    if (row.key === "" || range === "") {
      return [];
    }
    return [
      {
        key: `attribute:${row.key}:${index}`,
        label: `${choices.labels[row.key] ?? row.key} ${range}`,
        remove: () => onChange(rows.filter((_, i) => i !== index)),
      },
    ];
  });
}

interface FilterBarProps {
  /** How many filters are in effect. */
  active: number;
  /** Takes every filter away. */
  onClear: () => void;
  /** The filters in effect, as chips in the head: shown whether the panel is open or not. */
  chips?: readonly FilterChip[];
  /** More controls after Clear in the head of the bar, e.g. those of the saved filters. */
  actions?: ReactNode;
  /** A class of the bar's own, besides `filter-bar`, for a list whose inputs are laid out differently. */
  className?: string;
  /** The inputs shown first, under the head while the bar is open: the ones used most. */
  children: ReactNode;
  /** The rest of the inputs, behind "More filters". */
  more?: ReactNode;
  /** A class of the box of those inputs, for a list that lays them out differently. */
  moreClassName?: string;
}

/** The head of the bar, with the inputs under it while it is open. */
export function FilterBar({
  active,
  onClear,
  chips,
  actions,
  className,
  children,
  more,
  moreClassName,
}: FilterBarProps) {
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);

  return (
    <div className={className ? `filter-bar ${className}` : "filter-bar"}>
      <div className="filter-head">
        <button
          ref={toggle}
          type="button"
          className="filter-toggle"
          aria-expanded={open}
          aria-label={active > 0 ? text.toggleActive(active) : undefined}
          onClick={() => {
            // Closing the panel leaves the fields used most on show when it opens again, not the whole of More too.
            if (open) {
              setMoreOpen(false);
            }
            setOpen(!open);
          }}
        >
          {text.toggle}
          {active > 0 && <span className="filter-count">{active}</span>}
          <svg viewBox="0 0 20 20" aria-hidden="true">
            <path d="m5 8 5 5 5-5" />
          </svg>
        </button>
        {active > 0 && (
          <button
            type="button"
            className="filter-clear"
            onClick={() => {
              onClear();
              // This button goes away with the filters: keep keyboard focus on the bar.
              toggle.current?.focus();
            }}
          >
            {text.clear}
          </button>
        )}
        {actions}
      </div>

      {/* The chips take a row of their own under the buttons: they wrap across the whole bar, and the saved filters
          keep their place at the end of the row above however many there are. */}
      {chips && chips.length > 0 && (
        <ul className="filter-chips" aria-label={text.chips}>
          {chips.map((chip) => (
            <li key={chip.key} className="filter-chip">
              <span className="filter-chip-text" title={chip.label}>
                {chip.label}
              </span>
              <button
                type="button"
                className="icon-button"
                aria-label={text.removeChip(chip.label)}
                title={text.removeChip(chip.label)}
                onClick={(event) => {
                  if (event.currentTarget === document.activeElement) {
                    toggle.current?.focus();
                  }
                  chip.remove();
                }}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="m5 5 10 10M15 5 5 15" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      {open && (
        <div className="filter-fields">
          {children}
          {more && (
            <div className="filter-more-block">
              <button
                type="button"
                className="filter-more-toggle"
                aria-expanded={moreOpen}
                onClick={() => setMoreOpen(!moreOpen)}
              >
                {moreOpen ? text.fewer : text.more}
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  <path d="m5 8 5 5 5-5" />
                </svg>
              </button>
              {moreOpen && (
                <div className={moreClassName ? `filter-more ${moreClassName}` : "filter-more"}>{more}</div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** The inputs of one shared filter: what it holds now, and what to call with what was typed or picked. */
interface InputProps<T> {
  value: T;
  onChange: (value: T) => void;
}

/** Whom to show: everyone, men or women. */
export function GenderInput({ value, onChange }: InputProps<Gender>) {
  return (
    <label className="filter-field">
      <span>{text.gender}</span>
      <select value={value} onChange={(e) => onChange(e.currentTarget.value as Gender)}>
        <option value="">{text.any}</option>
        <option value="men">{text.men}</option>
        <option value="women">{text.women}</option>
      </select>
    </label>
  );
}

/** Whom else to show: everyone, the career's favourites, or those whose profiles were opened last. */
export function ShowInput({ value, onChange }: InputProps<Only>) {
  return (
    <label className="filter-field">
      <span>{text.show}</span>
      <select className="show-select" value={value} onChange={(e) => onChange(e.currentTarget.value as Only)}>
        <option value="">{text.everyone}</option>
        <option value="favourites">{text.favourites}</option>
        <option value="recent">{text.recent}</option>
      </select>
    </label>
  );
}

/** The bounds of a number input, and how finely it steps. */
interface RangeLimits {
  min?: number;
  max?: number;
  step?: number | "any";
}

/**
 * A lowest and a highest, side by side under one label: an input each, the label's unit after its name. The range
 * filters (age, ability, height, money) differ only in their limits, unit and input class.
 */
export function RangeInputs({
  label,
  title,
  unit,
  limits,
  minAria,
  maxAria,
  className,
  min,
  max,
}: {
  label: string;
  title?: string;
  /** Shown in parentheses after the label, e.g. "cm" or the currency symbol. */
  unit?: string;
  limits?: RangeLimits;
  /** The accessible names of the inputs; "Min <label>" and "Max <label>" by default. */
  minAria?: string;
  maxAria?: string;
  className?: string;
  min: InputProps<string>;
  max: InputProps<string>;
}) {
  const id = useId();
  const step = limits?.step ?? 1;
  return (
    <div
      className={className ? `filter-field ${className}` : "filter-field"}
      role="group"
      aria-labelledby={id}
      title={title}
    >
      <span id={id}>{unit ? `${label} (${unit})` : label}</span>
      <input
        type="number"
        min={limits?.min}
        max={limits?.max}
        step={step}
        placeholder={text.minPlaceholder}
        aria-label={minAria ?? `${text.minPlaceholder} ${label}`}
        value={min.value}
        onChange={(e) => min.onChange(e.currentTarget.value)}
      />
      <span aria-hidden="true">–</span>
      <input
        type="number"
        min={limits?.min}
        max={limits?.max}
        step={step}
        placeholder={text.maxPlaceholder}
        aria-label={maxAria ?? `${text.maxPlaceholder} ${label}`}
        value={max.value}
        onChange={(e) => max.onChange(e.currentTarget.value)}
      />
    </div>
  );
}

/** The youngest and the oldest, side by side under one label. */
export function AgeInputs({ min, max }: { min: InputProps<string>; max: InputProps<string> }) {
  return (
    <RangeInputs label={text.age} limits={AGE_RANGE} minAria={text.minAge} maxAria={text.maxAge} min={min} max={max} />
  );
}

/** The least and the most current or potential ability, side by side under one label. */
export function AbilityRangeInputs({
  label,
  title,
  min,
  max,
}: {
  label: string;
  title: string;
  min: InputProps<string>;
  max: InputProps<string>;
}) {
  return <RangeInputs label={label} title={title} limits={ABILITY_RANGE} min={min} max={max} />;
}

/** Part of a name, e.g. the nation's or the club's, with suggestions from the game's lists. */
export function TextInput({
  label,
  value,
  onChange,
  suggest,
}: InputProps<string> & { label: string; suggest?: SuggestSource }) {
  return (
    <div className="filter-field">
      <span>{label}</span>
      {suggest ? (
        <SuggestInput label={label} source={suggest} value={value} onChange={onChange} />
      ) : (
        <input
          type="text"
          autoComplete="off"
          spellCheck={false}
          aria-label={label}
          value={value}
          onChange={(e) => onChange(e.currentTarget.value)}
        />
      )}
    </div>
  );
}

/** The last day a contract may end on. */
export function ContractEndInput({ value, onChange }: InputProps<string>) {
  return (
    <label className="filter-field">
      <span>{text.contractEndsBy}</span>
      <input
        type="date"
        aria-label={text.contractEndsBy}
        value={value}
        onChange={(e) => onChange(e.currentTarget.value)}
      />
    </label>
  );
}

/** A yes-or-no: the box and its words. */
export function CheckInput({ label, value, onChange }: InputProps<boolean> & { label: string }) {
  return (
    <label className="filter-field">
      <input
        type="checkbox"
        aria-label={label}
        checked={value}
        onChange={(e) => onChange(e.currentTarget.checked)}
      />
      <span>{label}</span>
    </label>
  );
}
