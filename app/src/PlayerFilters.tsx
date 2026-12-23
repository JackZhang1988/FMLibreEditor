import { useId, useState, type ReactNode } from "react";
import { AttributeFilters, PLAYER_ATTRIBUTES } from "./AttributeFilters";
import { toPounds } from "./currency";
import {
  AbilityRangeInputs,
  AgeInputs,
  attributeChips,
  CheckInput,
  ContractEndInput,
  countPersonFilters,
  FilterBar,
  GenderInput,
  NO_PERSON_FILTERS,
  personChips,
  rangeLabel,
  RangeInputs,
  ShowInput,
  TextInput,
  toPersonFilter,
  whole,
  type FilterChip,
  type PersonFilterFields,
} from "./FilterBar";
import { currencySymbol, formatAmount, formatMoney } from "./format";
import { playerListText, POSITION_LABELS, profileText, wagePerPeriodShort, type PositionKey } from "./labels";
import { Picker, SuggestInput, type Suggestion } from "./Suggest";
import type { KeptLists, PlayerFilter } from "./types";
import { wageMaxToPounds, wageMinToPounds, wagePeriod, wageToShown, type WagePeriod } from "./wagePeriod";

const text = playerListText.filters;

/** The positions in the select, from the goal to the front; their labels are in `POSITION_LABELS`. */
export const POSITION_ORDER: readonly PositionKey[] = [
  "gk", "sw", "dl", "dc", "dr", "wbl", "wbr", "dm", "ml", "mc", "mr", "aml", "amc", "amr", "st",
];

/** The players the game made (newgens): with the others (""), on their own, or left out. */
export type Newgens = "" | "only" | "excluded";

/** Who is injured (or banned): anyone (""), only those who are, or only those who are not. */
export type HealthState = "" | "only" | "excluded";

/** His stronger foot: anyone (""), left or right. */
export type StrongFoot = "" | "left" | "right";

/** What the filter inputs hold, as typed: an empty string, or `false`, is no filter. */
export interface PlayerFilterFields extends PersonFilterFields {
  /** A position key. */
  position: string;
  /** Also match the secondary nationalities by the nation filter. */
  nationSecondary: boolean;
  minValue: string;
  maxValue: string;
  minHeight: string;
  maxHeight: string;
  minWage: string;
  maxWage: string;
  /** Part of the name of a nation he was trained in, and of a club he was trained at (his homegrown status). */
  homegrownNation: string;
  homegrownClub: string;
  /** Leaves out the players of the clubs the user's human managers run. */
  hideOwnClub: boolean;
  strongFoot: StrongFoot;
  injured: HealthState;
  banned: HealthState;
  /** Bits of traits he must have at least one of; `NO_TRAIT` for a row whose trait is not picked yet. */
  traits: number[];
  freeAgents: boolean;
  transferListed: boolean;
  loanListed: boolean;
  newgens: Newgens;
}

export const NO_PLAYER_FILTERS: PlayerFilterFields = {
  ...NO_PERSON_FILTERS,
  position: "",
  nationSecondary: false,
  minValue: "",
  maxValue: "",
  minHeight: "",
  maxHeight: "",
  minWage: "",
  maxWage: "",
  homegrownNation: "",
  homegrownClub: "",
  hideOwnClub: false,
  strongFoot: "",
  injured: "",
  banned: "",
  traits: [],
  freeAgents: false,
  transferListed: false,
  loanListed: false,
  newgens: "",
};

/** The most pounds the game keeps in a field, an i32: a larger bound would not survive the trip to the lists. */
const MOST_POUNDS = 2_147_483_647;

function valueBound(typed: string): number | undefined {
  const amount = whole(typed, { min: 0, max: MOST_POUNDS });
  return amount === undefined ? undefined : toPounds(amount);
}

function wageTyped(typed: string, period?: WagePeriod): number | undefined {
  return whole(typed, { min: 0, max: wageToShown(MOST_POUNDS, period) });
}

function wageBound(typed: string, edge: "min" | "max", period?: WagePeriod): number | undefined {
  const amount = wageTyped(typed, period);
  if (amount === undefined) {
    return undefined;
  }
  return edge === "min" ? wageMinToPounds(amount, period) : wageMaxToPounds(amount, period);
}

/**
 * A wage bound typed when wages were shown over the period `from`, for the period they are shown over now: the weekly
 * pounds it stood for as shown now, so that the filter keeps to the same players.
 */
export function convertWageBound(typed: string, edge: "min" | "max", from: WagePeriod): string {
  const pounds = from === wagePeriod ? undefined : wageBound(typed, edge, from);
  return pounds === undefined ? typed : String(wageToShown(pounds));
}

/** A height bound in centimetres; 0 is none, as it is where the layout does not place the height. */
function heightBound(typed: string): number | undefined {
  return whole(typed, { min: 0, max: 300 }) || undefined;
}

/** A trait row before its trait is picked: it filters nothing. */
export const NO_TRAIT = -1;

/** The filter the inputs ask for; a field with nothing in it is left out. `kept` holds the lists `only` picks from. */
export function toPlayerFilter(fields: PlayerFilterFields, kept: KeptLists): PlayerFilter {
  const traits = fields.traits.filter((bit) => bit !== NO_TRAIT);
  const filter: PlayerFilter = {
    ...toPersonFilter(fields, kept, "player"),
    position: fields.position || undefined,
    nationSecondary: fields.nationSecondary || undefined,
    minValue: valueBound(fields.minValue),
    maxValue: valueBound(fields.maxValue),
    minHeight: heightBound(fields.minHeight),
    maxHeight: heightBound(fields.maxHeight),
    minWage: wageBound(fields.minWage, "min"),
    maxWage: wageBound(fields.maxWage, "max"),
    homegrownNation: fields.homegrownNation.trim() || undefined,
    homegrownClub: fields.homegrownClub.trim() || undefined,
    excludeOwnClub: fields.hideOwnClub || undefined,
    strongFoot: fields.strongFoot || undefined,
    injured: fields.injured === "" ? undefined : fields.injured === "only",
    banned: fields.banned === "" ? undefined : fields.banned === "only",
    traits: traits.length > 0 ? traits : undefined,
    freeAgents: fields.freeAgents || undefined,
    transferListed: fields.transferListed || undefined,
    loanListed: fields.loanListed || undefined,
    madeByGame: fields.newgens === "" ? undefined : fields.newgens === "only",
  };
  return filter;
}

/** How many filters are in effect; each two-ended range counts as one, and each attribute bound as one. */
export function countFilters(filter: PlayerFilter | undefined): number {
  if (!filter) {
    return 0;
  }
  const single = [
    filter.position,
    filter.minValue ?? filter.maxValue,
    filter.minHeight ?? filter.maxHeight,
    filter.minWage ?? filter.maxWage,
    filter.homegrownNation,
    filter.homegrownClub,
    filter.excludeOwnClub,
    filter.strongFoot,
    filter.injured,
    filter.banned,
    filter.traits?.length,
    filter.freeAgents,
    filter.transferListed,
    filter.loanListed,
    filter.madeByGame,
  ].filter((value) => value !== undefined).length;
  return single + countPersonFilters(filter);
}

interface PlayerFilterBarProps {
  fields: PlayerFilterFields;
  onChange: (fields: PlayerFilterFields) => void;
  /** How many filters are in effect, from `countFilters`. */
  active: number;
  /** Whether the game's layout tells women from men: only then is there a choice between them. */
  genderKnown: boolean;
  /** Whether the game's layout places its mark of the players it made: only then can the list keep to or leave them. */
  madeByGameKnown: boolean;
  /** Whether a human manager runs a club: only then are there players of the user's clubs to leave out. */
  ownsClubs: boolean;
  /** More controls after Clear in the head of the bar, e.g. those of the saved filters. */
  actions?: ReactNode;
}

/** The filter bar of the player list: a button with the number of filters in effect, and the inputs behind it. */
export function PlayerFilterBar({
  fields,
  onChange,
  active,
  genderKnown,
  madeByGameKnown,
  ownsClubs,
  actions,
}: PlayerFilterBarProps) {
  const set = <K extends keyof PlayerFilterFields>(key: K, value: PlayerFilterFields[K]) =>
    onChange({ ...fields, [key]: value });
  const input = <K extends keyof PlayerFilterFields>(key: K) => ({
    value: fields[key],
    onChange: (value: PlayerFilterFields[K]) => set(key, value),
  });

  const chips: FilterChip[] = [];
  const push = (chip: FilterChip | undefined) => {
    if (chip) {
      chips.push(chip);
    }
  };
  /** The two ends of a money range as one chip, with the amounts as the list shows them. */
  const moneyChip = (key: "value" | "wage", label: string, min: string, max: string, clear: () => void) => {
    const parse = key === "wage" ? wageTyped : valueBound;
    const show = key === "wage" ? formatAmount : formatMoney;
    const low = parse(min);
    const high = parse(max);
    if (low === undefined && high === undefined) {
      return undefined;
    }
    const range =
      low !== undefined && high !== undefined
        ? `${show(low)}–${show(high)}`
        : low !== undefined
          ? `${show(low)}+`
          : `≤${show(high ?? 0)}`;
    return { key, label: text.chipValue(label, range), remove: clear };
  };

  if (fields.position !== "") {
    chips.push({
      key: "position",
      label: text.chipValue(text.position, POSITION_LABELS[fields.position as PositionKey] ?? fields.position),
      remove: () => set("position", ""),
    });
  }
  chips.push(
    ...personChips(fields, (next) =>
      // The secondary nationalities match only with a nation to match them to: taking the nation away takes that too.
      onChange({ ...fields, ...next, nationSecondary: next.nation === "" ? false : fields.nationSecondary }),
    ),
  );
  if (ownsClubs && fields.hideOwnClub) {
    chips.push({ key: "hideOwnClub", label: text.hideOwnClub, remove: () => set("hideOwnClub", false) });
  }
  {
    const height = rangeLabel(fields.minHeight, fields.maxHeight);
    if (height !== "") {
      chips.push({
        key: "height",
        label: `${text.height} ${height} cm`,
        remove: () => onChange({ ...fields, minHeight: "", maxHeight: "" }),
      });
    }
  }
  if (fields.strongFoot !== "") {
    chips.push({
      key: "strongFoot",
      label: text.chipValue(text.strongFoot, fields.strongFoot === "left" ? text.footLeft : text.footRight),
      remove: () => set("strongFoot", ""),
    });
  }
  if (fields.injured !== "") {
    chips.push({
      key: "injured",
      label: fields.injured === "only" ? text.injuredOnly : text.notInjuredOnly,
      remove: () => set("injured", ""),
    });
  }
  if (fields.banned !== "") {
    chips.push({
      key: "banned",
      label: fields.banned === "only" ? text.bannedOnly : text.notBannedOnly,
      remove: () => set("banned", ""),
    });
  }
  if (fields.homegrownNation.trim() !== "") {
    chips.push({
      key: "homegrownNation",
      label: text.chipValue(text.homegrownNation, fields.homegrownNation.trim()),
      remove: () => set("homegrownNation", ""),
    });
  }
  if (fields.homegrownClub.trim() !== "") {
    chips.push({
      key: "homegrownClub",
      label: text.chipValue(text.homegrownClub, fields.homegrownClub.trim()),
      remove: () => set("homegrownClub", ""),
    });
  }
  push(
    moneyChip("value", playerListText.columns.value, fields.minValue, fields.maxValue, () =>
      onChange({ ...fields, minValue: "", maxValue: "" }),
    ),
  );
  push(
    moneyChip("wage", text.wage, fields.minWage, fields.maxWage, () =>
      onChange({ ...fields, minWage: "", maxWage: "" }),
    ),
  );
  if (fields.freeAgents) {
    chips.push({ key: "freeAgents", label: text.freeAgentsOnly, remove: () => set("freeAgents", false) });
  }
  if (fields.transferListed) {
    chips.push({ key: "transferListed", label: text.transferListedOnly, remove: () => set("transferListed", false) });
  }
  if (fields.loanListed) {
    chips.push({ key: "loanListed", label: text.loanListedOnly, remove: () => set("loanListed", false) });
  }
  if (fields.newgens !== "") {
    chips.push({
      key: "newgens",
      label: `${text.newgens}: ${fields.newgens === "only" ? text.newgensOnly : text.newgensExcluded}`,
      remove: () => set("newgens", ""),
    });
  }
  {
    const picked = fields.traits.filter((bit) => bit !== NO_TRAIT);
    if (picked.length > 0) {
      chips.push({
        key: "traits",
        label: text.chipValue(text.traits, picked.map((bit) => profileText.traitName(bit)).join(", ")),
        remove: () => set("traits", []),
      });
    }
  }
  chips.push(...attributeChips(fields.attributes, PLAYER_ATTRIBUTES, (rows) => set("attributes", rows)));

  return (
    <FilterBar
      active={active}
      onClear={() => onChange(NO_PLAYER_FILTERS)}
      chips={chips}
      actions={actions}
      moreClassName="filter-more-flat"
      more={
        <>
          {genderKnown && <GenderInput {...input("gender")} />}
          {madeByGameKnown && (
            <label className="filter-field" title={text.newgensTitle}>
              <span>{text.newgens}</span>
              <select
                className="newgens-select"
                value={fields.newgens}
                onChange={(e) => set("newgens", e.currentTarget.value as Newgens)}
              >
                <option value="">{text.any}</option>
                <option value="only">{text.newgensOnly}</option>
                <option value="excluded">{text.newgensExcluded}</option>
              </select>
            </label>
          )}
          <RangeInputs
            label={text.height}
            unit="cm"
            limits={{ min: 0, max: 300 }}
            minAria={text.minHeight}
            maxAria={text.maxHeight}
            min={input("minHeight")}
            max={input("maxHeight")}
          />
          <label className="filter-field">
            <span>{text.strongFoot}</span>
            <select value={fields.strongFoot} onChange={(e) => set("strongFoot", e.currentTarget.value as StrongFoot)}>
              <option value="">{text.any}</option>
              <option value="left">{text.footLeft}</option>
              <option value="right">{text.footRight}</option>
            </select>
          </label>
          <HealthSelect
            label={text.injured}
            only={text.injuredOnly}
            notOnly={text.notInjuredOnly}
            value={fields.injured}
            onChange={(value) => set("injured", value)}
          />
          <HealthSelect
            label={text.banned}
            only={text.bannedOnly}
            notOnly={text.notBannedOnly}
            value={fields.banned}
            onChange={(value) => set("banned", value)}
          />
          <TextInput label={text.homegrownNation} suggest="nations" {...input("homegrownNation")} />
          <TextInput label={text.homegrownClub} suggest="clubs" {...input("homegrownClub")} />
          <div className="filter-money-pair">
            <RangeInputs
              label={playerListText.columns.value}
              unit={currencySymbol}
              limits={{ min: 0, step: "any" }}
              className="money-field"
              min={input("minValue")}
              max={input("maxValue")}
            />
            <RangeInputs
              label={text.wage}
              unit={`${currencySymbol}${wagePerPeriodShort}`}
              limits={{ min: 0, step: "any" }}
              className="money-field"
              min={input("minWage")}
              max={input("maxWage")}
            />
          </div>
          <CheckInput label={text.freeAgentsOnly} {...input("freeAgents")} />
          <CheckInput label={text.transferListedOnly} {...input("transferListed")} />
          <CheckInput label={text.loanListedOnly} {...input("loanListed")} />
          {ownsClubs && <CheckInput label={text.hideOwnClub} {...input("hideOwnClub")} />}
          <div className="filter-attribute-row">
            <TraitsInput selected={fields.traits} onChange={(bits) => set("traits", bits)} />
            <AttributeFilters
              rows={fields.attributes}
              choices={PLAYER_ATTRIBUTES}
              onChange={(rows) => set("attributes", rows)}
            />
          </div>
        </>
      }
    >
      <div className="filter-primary">
        <label className="filter-field">
          <span>{text.position}</span>
          <select value={fields.position} onChange={(e) => set("position", e.currentTarget.value)}>
            <option value="">{text.any}</option>
            {POSITION_ORDER.map((key) => (
              <option key={key} value={key}>
                {POSITION_LABELS[key]}
              </option>
            ))}
          </select>
        </label>
        <AgeInputs min={input("minAge")} max={input("maxAge")} />
        <AbilityRangeInputs
          label={text.currentAbility}
          title={text.currentAbilityTitle}
          min={input("minCurrentAbility")}
          max={input("maxCurrentAbility")}
        />
        <AbilityRangeInputs
          label={text.potentialAbility}
          title={text.potentialAbilityTitle}
          min={input("minPotentialAbility")}
          max={input("maxPotentialAbility")}
        />
        <NationInput
          {...input("nation")}
          secondary={fields.nationSecondary}
          onSecondary={(value) => set("nationSecondary", value)}
        />
        <TextInput label={text.club} suggest="clubs" {...input("club")} />
        <ContractEndInput {...input("contractExpiresBy")} />
        <ShowInput {...input("only")} />
      </div>
    </FilterBar>
  );
}

/**
 * The nation to match: part of the primary nation's name in the input, or, while the small "2" at its end is
 * pressed, of a secondary nationality too.
 */
function NationInput({
  value,
  onChange,
  secondary,
  onSecondary,
}: {
  value: string;
  onChange: (value: string) => void;
  secondary: boolean;
  onSecondary: (value: boolean) => void;
}) {
  const label = useId();
  return (
    <div className="filter-field nation-field-group" role="group" aria-labelledby={label}>
      <span id={label}>{text.nation}</span>
      <span className="nation-field">
        <SuggestInput label={text.nation} source="nations" value={value} onChange={onChange} />
        <button
          type="button"
          className="nation-toggle"
          aria-pressed={secondary}
          aria-label={text.nationSecondary}
          title={secondary ? text.nationSecondaryActive : text.nationSecondary}
          onClick={() => onSecondary(!secondary)}
        >
          2
        </button>
      </span>
    </div>
  );
}

/** Who is injured or banned: anyone, only those who are, or only those who are not. */
function HealthSelect({
  label,
  only,
  notOnly,
  value,
  onChange,
}: {
  label: string;
  only: string;
  notOnly: string;
  value: HealthState;
  onChange: (value: HealthState) => void;
}) {
  return (
    <label className="filter-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.currentTarget.value as HealthState)}>
        <option value="">{text.any}</option>
        <option value="only">{only}</option>
        <option value="excluded">{notOnly}</option>
      </select>
    </label>
  );
}

/** The bits the game names a trait for: all but 61 and 62, which it shows no trait for. */
const TRAIT_FILTER_BITS = Array.from({ length: 64 }, (_, bit) => bit).filter((bit) => bit !== 61 && bit !== 62);

/** The traits a row can pick, by name. */
const TRAIT_OPTIONS: readonly Suggestion[] = TRAIT_FILTER_BITS.map((bit) => ({
  value: String(bit),
  label: profileText.traitName(bit),
})).sort((a, b) => a.label.localeCompare(b.label));

/**
 * The traits (preferred moves) to keep, picked as the attribute bounds are: a row each, and a button for one more,
 * which starts with no trait picked. The players who have at least one of the ones picked match.
 */
function TraitsInput({ selected, onChange }: { selected: number[]; onChange: (bits: number[]) => void }) {
  const id = useId();
  const [added, setAdded] = useState(false);
  const name = (bit: number) => (bit === NO_TRAIT ? "" : profileText.traitName(bit));
  const set = (index: number, bit: number) => onChange(selected.map((old, i) => (i === index ? bit : old)));
  return (
    <div className="filter-attributes" role="group" aria-labelledby={id}>
      <div className="filter-attributes-head">
        <span id={id} data-tip={text.traitsTitle}>
          {text.traits}
        </span>
        {selected.length < TRAIT_FILTER_BITS.length && (
          <button
            type="button"
            className="bound-add"
            onClick={() => {
              setAdded(true);
              onChange([...selected, NO_TRAIT]);
            }}
          >
            {text.traitsAdd}
          </button>
        )}
      </div>
      {selected.map((bit, index) => (
        <div key={index} className="attribute-bound trait-bound">
          <Picker
            label={text.traitsPick}
            value={bit === NO_TRAIT ? "" : String(bit)}
            options={TRAIT_OPTIONS.filter(
              (option) => option.value === String(bit) || !selected.includes(Number(option.value)),
            )}
            onChange={(value) => set(index, Number(value))}
            placeholder={text.traitsPick}
            autoFocus={added && index === selected.length - 1}
          />
          <button
            type="button"
            className="bound-remove"
            aria-label={text.traitsRemove(name(bit))}
            title={text.traitsRemove(name(bit))}
            onClick={() => onChange(selected.filter((_, i) => i !== index))}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
