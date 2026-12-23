// The Korean text of the UI: the same shape as `en.ts` (a missing or extra key fails the build), in the Korean of
// South Korea, whose conventions the dates and numbers follow too (see `index.ts`). It speaks to the player in the
// polite formal style, as FM's Korean does ("…합니다", "…하세요"). The comments in `en.ts` say what each string is for.
//
// The football words are the game's own: FM27 keeps every language in `languages.fmf`, and matching its English and
// Korean strings by key names attributes, traits, clauses, squad statuses, jobs and roles as the Korean game does
// ("골 결정력", "현재 능력", "경기력", "팀 내 위상", "방출 허용 최소 이적료 조항"). The editor's own text is translated
// here.
//
// Korean has no plural, and counts take a counter word after the number ("선수 3명", "구단 12개", "변경 사항 3건"). The
// particle after a word depends on whether it ends in a consonant ("구단을", "선수를"), so the sentences that put one
// after a name or a number pick it with `particle`.

import type { Concern, Entity, OpportunityKind } from "../types";
import type { ErrorTexts, Strings } from "./en";
import { fieldName } from "./fieldNames";
import { reasonText } from "./reasons";
import { placeNameKO, REASONS_KO } from "./reasons/ko";

const numbers = new Intl.NumberFormat("ko-KR");
const percents = new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 1 });

/** A count or an amount with the thousands separators of the language: "12,345". */
const format = (value: number) => numbers.format(value);

/** Whether the Korean reading of a digit ends in a consonant: 영, 일, 삼, 육, 칠, 팔 do; 이, 사, 오, 구 do not. */
const DIGIT_HAS_FINAL = [true, true, false, true, false, false, true, true, true, false];

/**
 * `word` with the particle that fits its last sound: `closed` after a final consonant ("구단" + "을"), `open` after a
 * vowel ("선수" + "를"). A word that ends in neither Hangul nor a digit (a name in Latin letters, say) gets both, as
 * Korean writes it when the reading is not known: "Arsenal을(를)".
 */
const particle = (word: string, closed: string, open: string) => {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) {
    return `${word}${(code - 0xac00) % 28 === 0 ? open : closed}`;
  }
  if (last >= "0" && last <= "9") {
    return `${word}${DIGIT_HAS_FINAL[Number(last)] ? closed : open}`;
  }
  return `${word}${closed}(${open})`;
};

/** "변경 사항 3건". */
const changes = (count: number) => `변경 사항 ${format(count)}건`;

/** For the places that say how many changes there are, which may be none: "변경 사항 없음", "변경 사항 3건". */
const changeCount = (count: number) => (count === 0 ? "변경 사항 없음" : changes(count));

/** "선수 12명". */
const playerCount = (count: number) => `선수 ${format(count)}명`;

/** "값 12개 유지". */
const valuesLeftAlone = (count: number) => `그대로 둔 값 ${format(count)}개`;

/** What each list holds, and the counter word its count takes. */
const nouns: Record<Entity, { noun: string; counter: string }> = {
  player: { noun: "선수", counter: "명" },
  staff: { noun: "스태프", counter: "명" },
  club: { noun: "구단", counter: "개" },
};

/** "선수 237명", "스태프 1명", "구단 12개". */
const entityCount = (entity: Entity, count: number) =>
  `${nouns[entity].noun} ${format(count)}${nouns[entity].counter}`;

/** Squad statuses, by the codes contracts hold them as (see `en.ts`); named as the game's Korean text names them. */
const SQUAD_STATUSES: Partial<Record<number, string>> = {
  1: "인기 선수",
  2: "주요 선수",
  3: "주전 선수",
  4: "선수단 선수",
  5: "임팩트 서브",
  7: "비주전 선수",
  9: "비상 후보",
  10: "눈부신 유망주",
  11: "차세대 유망주",
  13: "어린 선수",
  14: "B팀 주전",
  15: "주전 골키퍼",
  16: "컵 대회용 골키퍼",
  17: "국내 컵 골키퍼",
  20: "후보",
  21: "비상 후보(골키퍼)",
  22: "잉여 자원",
};

/** The kinds of contract, by the codes contracts hold them as (see `en.ts`). */
const CONTRACT_TYPES: Partial<Record<number, string>> = {
  0: "파트 타임 계약",
  1: "전임 계약",
  2: "아마추어 계약",
  3: "유소년 계약",
  4: "무계약",
  8: "성인 계약",
  10: "성인 최소 급료 계약",
  11: "성인 계약",
};

/** The name of the field a failure names. */
const field = (key: string | undefined) => fieldName(ko, key ?? "");

/** A day the commands name as "20280131", written out in the language's own way. */
const dayText = (value: string | undefined) => {
  const [y, m, d] = [Number(value?.slice(0, 4)), Number(value?.slice(4, 6)), Number(value?.slice(6, 8))];
  return new Date(y, m - 1, d).toLocaleDateString("ko-KR", { day: "numeric", month: "long", year: "numeric" });
};

/** What a check is about, from the key a failure gives. */
const checkName = (key: string | undefined) => (ko.checks as Partial<Record<string, string>>)[key ?? ""] ?? key ?? "";

/** The name of a job code a failure gives, as `jobs` below has it. */
const jobName = (code: string | undefined) => (ko.jobs as Partial<Record<number, string>>)[Number(code)] ?? code ?? "";

/** The noun of the kind of record a failure names, or "기록" when it names none. */
const recordNoun = (entity: string | undefined) =>
  entity === "player" || entity === "staff" || entity === "club" ? nouns[entity].noun : "기록";

/** The reasons the Rust side gives for a field that cannot be changed some way. */
const UNSUPPORTED: Partial<Record<string, string>> = {
  "a date can only be set or moved by years": "날짜는 직접 지정하거나 햇수를 더하는 것만 할 수 있습니다",
  "only a date can be moved by years": "햇수는 날짜에만 더할 수 있습니다",
  "it is changed one person at a time": "한 사람씩만 변경할 수 있습니다",
  "the new value is not one of the game's own records of that kind": "새 값이 게임에 있는 해당 종류의 기록이 아닙니다",
  "the in-game date is not known": "게임 내 날짜를 알 수 없습니다",
};

const reload = "데이터를 다시 불러온 뒤 다시 시도하세요";

/** The lists of a club's staff, as `staff.noRoom` names them. */
const STAFF_DEPARTMENTS: Partial<Record<string, string>> = {
  medical: "의료진",
  coaching: "코치진",
  scouting: "스카우트진",
};

/**
 * The kinds of contract clauses and bonuses, by the codes contracts hold them as (see `en.ts`); named as the game's
 * Korean contract screen names them where it has the kind.
 */
const CLAUSE_NAMES_KO: Partial<Record<number, string>> = {
  0: "방출 허용 최소 이적료 조항",
  1: "강등 시 이적 허용 조항",
  2: "승격 실패 시 이적 허용 조항",
  3: "매년 급료 인상",
  4: "승격 시 급료 인상",
  5: "강등 시 급료 삭감",
  6: "스태프 직책 제의 시 방출 조항",
  8: "이적료 비율",
  9: "이적료 이윤 비율",
  10: "시즌별 주요 득점 보너스",
  11: "리그 경기 출장 후 1년 연장(마지막 시즌)",
  12: "최고 연봉자 조항",
  13: "구단 리그 경기 일정 횟수 출장 후 급료",
  14: "1부 리그 승격 급료 인상",
  15: "1부 리그 강등 급료 감봉",
  16: "방출 허용 최소 이적료 조항(외국 구단)",
  17: "방출 허용 최소 이적료 조항(상위 리그의 국내 구단)",
  18: "방출 허용 최소 이적료 조항(국내 구단)",
  19: "A매치 출장 후 급료",
  20: "스폰서 지불 급료 비율",
  21: "선수에게 지불한 입장권 수입 비율",
  22: "구단에서 임의로 계약 연장",
  23: "감독직 제의 시 구단 보상금 포기",
  25: "리그 경기 출장 후 1년 연장(마지막 시즌 승격)",
  26: "리그 경기 출장 후 1년 연장(마지막 시즌 강등 탈출)",
  27: "방출 허용 최소 이적료 조항(UEFA 챔피언스리그 참가 구단)",
  28: "MLS 보증 계약 조항",
  29: "승격 후 계약 연장",
  30: "부상 시 방출 조항",
  31: "방출 허용 최소 이적료 조항(대륙간 대회 참가 구단)",
  32: "출장 수당",
  33: "득점 보너스",
  34: "무실점 보너스",
  37: "A매치 출장 보너스",
  38: "교체 미출전 수당",
  39: "도움 보너스",
  40: "시즌별 주요 도움 보너스",
  41: "시즌별 주요 합산 득점 및 도움 보너스",
  54: "게임에 표시되지 않음 (54)",
  55: "강등 시 이적 허용 조항 발동",
  56: "승격 실패 시 이적 허용 조항 발동",
  58: "게임에 표시되지 않음 (58)",
  63: "게임에 표시되지 않음 (63)",
};

/** Players' traits (preferred moves), by their bit in the game's mask (see `en.ts`); the game's Korean names. */
const TRAIT_NAMES_KO: readonly (string | undefined)[] = [
  "왼쪽 측면 돌파 선호",
  "오른쪽 측면 돌파 선호",
  "중앙 돌파 선호",
  "페널티 박스 안으로 침투 선호",
  "수비수와 풀백 사이로 침투",
  "가능할 때마다 최전방으로 침투 선호",
  "짧고 간단한 패스 선호",
  "스루패스를 자주 시도",
  "중거리 슛 선호",
  "강력한 슛 선호",
  "정확한 슛 선호",
  "휘어차는 슛 선호",
  "골키퍼를 제치는 것을 선호",
  "오프사이드 트랩 돌파를 선호",
  "아웃프론트킥 선호",
  "상대 선수를 엄격하게 마크",
  "상대 선수를 거칠게 대하는 것을 선호",
  "심판과 언쟁하는 것을 선호",
  "골문을 등지는 것을 선호",
  "공을 받기 위해 포지션보다 내려옴",
  "2대1 패스 선호",
  "골키퍼를 넘기는 로빙 슛 선호",
  "템포 조절을 선호",
  "오버헤드킥을 시도",
  "득점보다는 패스하는 것을 선호",
  "스루패스 하지 않는 것을 선호",
  "공을 가지면 잠시 멈추는 플레이 선호",
  "공을 차놓고 상대를 제치는 것을 선호",
  "공을 몰기 전 오른발에 공을 가지려고 시도",
  "공을 몰기 전 왼발에 공을 가지려고 시도",
  "공을 오래 소유하는 것을 선호",
  "필요 시 상대 페널티 박스에 한 박자 늦게 침투하는 것을 선호",
  "위기 상황을 벗어나기 위해 개인기를 자주 시도",
  "항상 후방에 있는 것을 선호",
  "약한 발을 사용하지 않는 것을 선호",
  "현란한 개인기를 자주 시도",
  "먼 거리에서 프리킥 시 슛을 자주 시도",
  "슬라이딩 태클 선호",
  "슬라이딩 태클을 하지 않는 것을 선호",
  "측면에서 중앙으로 침투",
  "터치라인을 따라 움직이는 것을 선호",
  "관중들을 열광시키는 행동 선호",
  "빠른 박자에 슛을 자주 시도",
  "긴 패스를 자주 시도",
  "패스를 발밑으로 받는 것을 선호",
  "프리킥 시 강력한 슛 선호",
  "상대를 여러 차례 속이는 것을 선호",
  "반대편 측면으로 공을 전환하는 것을 선호",
  "정상에서 은퇴 예정",
  "가능하다면 최대한 길게 축구를 함",
  "빠르고 낮게 깔리는 스로인 구사",
  "공을 자주 드리블",
  "공을 드물게 드리블",
  "약한 발을 단련하려고 시도",
  "움직임이 적은 타깃맨",
  "역습을 시작할 때 장거리 스로인 사용",
  "중거리 슛 자제",
  "왼쪽 측면에서 중앙으로 침투",
  "오른쪽 측면에서 중앙으로 침투",
  "얼리 크로스",
  "수비 진영에서 드리블하기",
  // Bits 61 and 62: the game shows no trait for them.
  undefined,
  undefined,
  "발로 공을 다룸",
];

const errors: ErrorTexts = {
  "subs.notInLayout": () => "교체 규칙을 읽을 수 없습니다.",
  "subs.notOffered": () => "이 교체 규칙은 선택할 수 없습니다.",
  "subs.noSettings": () => "이 대회에는 교체 설정이 있는 시작된 단계가 없습니다.",
  "team.nobodyInjured": () => "이 팀에는 부상 선수가 없습니다.",
  "development.targetDate": () => "게임 날짜 이후의 날짜를 고르세요.",
  "development.targetLow": (p) =>
    p.ability ? `현재 능력이 이미 ${p.ability}입니다. 더 높은 값을 고르세요.` : "현재 능력이 이미 그만큼입니다.",
  "development.targetHigh": (p) =>
    p.potential ? `잠재력(${p.potential})보다 높습니다.` : "잠재력보다 높습니다.",
  "development.targetFast": () => "월 +20보다 빠른 속도가 필요합니다. 더 늦은 날짜나 더 낮은 목표를 고르세요.",
  "team.noCohesion": () => "이 팀의 결속력을 읽을 수 없습니다. 이 게임 버전에서 아직 확인되지 않았거나, 구단에 대한 결속력 항목이 있는 선수가 없습니다.",
  "boost.noDate": () =>
    "게임 날짜를 읽을 수 없어 경기일이 언제 끝나는지 알 수 없습니다.",
  "boost.noMatch": (p) =>
    p.next
      ? `이 팀은 오늘 경기가 없습니다. 강화는 경기일에만 쓸 수 있습니다. 다음 경기는 ${dayText(p.next)}입니다.`
      : "이 팀은 오늘 경기가 없습니다. 강화는 경기일에만 쓸 수 있습니다.",
  "boost.noFixtures": () =>
    "이 버전의 게임에서는 경기를 읽을 수 없어 경기일을 알 수 없습니다.",
  "template.name": () => "템플릿 이름을 입력하세요.",
  "template.empty": () => "고른 변경 사항 중 템플릿에 담을 수 있는 값이 없습니다.",
  "template.mixed": () => "템플릿에는 한 종류의 값만 담을 수 있습니다. 선수, 스태프, 구단 중 하나의 변경 사항만 고르세요.",
  "template.full": () => "템플릿을 더 만들 수 없습니다. 먼저 하나를 삭제하세요.",
  "team.noTactics": () => "이 팀이 전술을 얼마나 익혔는지 읽을 수 없습니다. 이 게임 버전에서 아직 확인되지 않았거나, 팀이 직접 고른 전술을 쓰지 않습니다.",
  "guard.unknownBuild": () =>
    "FMLibreEditor는 이 게임 버전에서 아직 확인되지 않아 게임에 쓰지 않습니다. 위쪽 알림의 '그래도 편집'을 누르면 " +
    "편집할 수 있습니다.",
  "guard.failed": (p) =>
    `${checkName(p.check)} 항목이 이 게임 버전에서 검사를 통과하지 못해 FMLibreEditor가 변경하지 않습니다.`,
  "edit.unknownField": (p) => `여기에는 “${p.field}”(이)라는 편집 가능한 항목이 없습니다.`,
  "edit.outOfRange": (p) =>
    `${p.value}: ${field(p.field)}에 쓸 수 없는 값입니다. ${p.min}에서 ${p.max}까지 입력할 수 있습니다.`,
  "edit.notADate": (p) => `${p.value}: ${field(p.field)}에 쓸 수 있는 날짜가 아닙니다.`,
  "edit.notAChoice": (p) => `${p.value}: ${field(p.field)}에서 선택할 수 있는 값이 아닙니다.`,
  "edit.taken": (p) =>
    `등번호 ${p.value}번은 이미 사용 중입니다: ${p.name ?? `UID ${p.uid} 선수`}의 번호입니다.`,
  "edit.unsupported": (p) => `${field(p.field)}: 이 방식으로는 변경할 수 없습니다. ${UNSUPPORTED[p.reason] ?? p.reason}.`,
  "edit.moved": (p) => `이 ${recordNoun(p.entity)}의 데이터가 게임 메모리에서 옮겨졌습니다. ${reload}.`,
  "edit.noRecord": (p) => `${field(p.field)}: 여기서 변경할 수 없습니다. 해당 기록이 없거나 검사를 통과하지 못했습니다.`,
  "edit.unset": (p) => `${field(p.field)}: 게임에서 설정되어 있지 않아 그대로 두었습니다.`,
  "edit.implausible": (p) =>
    `${field(p.field)}: 읽은 값 ${p.value}은(는) 있을 수 없는 값이어서 안전을 위해 그대로 두었습니다.`,
  "edit.notApplied": (p) => `${field(p.field)}: ${p.wrote}을(를) 썼지만 다시 읽으니 ${p.read}입니다.`,
  "edit.conflict": (p) =>
    `${field(p.field)}: 지금 값은 ${p.expected}이(가) 아니라 ${p.found}입니다. 그사이 게임이 값을 바꿨습니다.`,
  "move.moved": () => `선수의 데이터가 게임 메모리에서 옮겨졌습니다. ${reload}.`,
  "move.notAClub": () => "이 구단에는 선수가 들어갈 1군이 없습니다.",
  "move.freeAgent": () => "이 선수는 자유 계약 선수입니다. 떠날 구단도, 맞교환할 구단도 없습니다.",
  "move.sameClub": () => "선수가 이미 이 구단 소속입니다.",
  "move.onLoan": () =>
    "선수가 임대 중입니다. 먼저 프로필의 임대 항목에서 임대 복귀시키거나 완전 이적으로 전환하세요.",
  "move.bTeam": () =>
    "이 선수는 소속 구단의 B팀에서 뜁니다. 게임은 B팀을 별도의 구단으로 다룹니다. 이적을 다음 날로 예약하세요. 게임이 직접 처리합니다.",
  "move.notOnLoan": () => "선수가 임대 중이 아닙니다.",
  "move.playerCoach": () => "플레잉 코치는 이적시킬 수 없습니다. 스태프로도 일하고 있기 때문입니다.",
  "move.unusualContract": () => "이 선수의 계약은 일반적인 선수 계약이 아닙니다.",
  "move.humanClub": () =>
    "이 선수는 사람이 감독하는 구단 소속입니다. 이 게임 버전에서는 에디터가 그 구단의 전술 명단을 아직 찾지 못하므로, " +
    "게임 안에서만 구단을 떠날 수 있습니다.",
  "move.menAndWomen": () => "한 구단은 남자 구단이고 다른 구단은 여자 구단입니다.",
  "move.notListed": () => "선수단 명단에서 선수가 있어야 할 자리에 없습니다.",
  "move.noRoom": (p) =>
    `구단의 선수단 명단에 선수를 더 넣을 자리가 없고(현재 ${p.players}명), 이 시스템에서는 에디터가 명단을 늘릴 수 ` +
    "없습니다.",
  "sign.noPool": () =>
    "이 게임 버전에서 게임이 계약을 보관하는 곳을 에디터가 찾지 못해 자유 계약 선수에게 계약을 줄 수 없습니다.",
  "sign.poolFull": () =>
    "게임이 스스로 새 계약 자리를 만들기 전까지는 계약을 더 넣을 자리가 없습니다. 게임에서 하루 진행한 뒤 다시 " +
    "시도하세요.",
  "arrange.unknown": () => "이 게임 버전에서 게임이 이적 정보를 어디에 보관하는지 에디터가 찾지 못했습니다.",
  "arrange.underWay": () => "선수에게 이미 합의된 이동이 있거나, 아직 응답하지 않은 제안이 있습니다.",
  "arrange.noMemory": () =>
    "에디터가 이를 위한 게임 메모리를 확보하지 못했습니다. 시스템이 게임 자체의 함수를 대신 실행하도록 허용하지 " +
    "않았습니다.",
  "arrange.made": () => "게임이 이미 이 이적을 진행했거나 예약 시 기록한 내용을 바꿔서 되돌릴 수 없습니다.",
  "sign.noModel": () => "이 구단 1군에는 새 계약의 본보기로 삼을 일반 계약 선수가 없습니다.",
  "sign.noDate": () => "새 계약의 시작일이 되는 게임 내 날짜를 에디터가 읽지 못했습니다.",
  "loan.end": (p) => `임대는 선수가 합류한 뒤에 끝나야 하며 계약 기간을 넘길 수 없습니다: ${dayText(p.earliest)}부터 ${dayText(p.latest)}까지.`,
  "loan.noModel": () => "게임에 이 임대의 기준으로 삼을 진행 중인 자체 임대가 없습니다. 게임에서 하루가 지난 뒤 다시 시도하세요.",
  "move.sellOn": () => "1~50 사이의 비율을 입력하세요.",
  "move.sellOnLayout": () => "이 게임 버전에서는 재이적료 배분을 지원하지 않습니다.",
  "move.profitShare": () => "수익 배분 비율은 1~50%로 입력하세요.",
  "move.profitShareLayout": () => "이 게임 버전에서는 재이적 수익 배분을 지원하지 않습니다.",
  "move.bothShares": () => "게임은 재이적 시 한 가지 몫만 지급합니다. 재이적시 일부 지급과 수익 일부 지급 중 하나만 입력하세요.",
  "move.outOfRange": (p) =>
    `${p.value}: ${field(p.field)}에 쓸 수 없는 값입니다. ${p.min}에서 ${p.max}까지 입력할 수 있습니다.`,
  "move.changed": () => `그사이 게임이 해당 메모리를 바꿨습니다. ${reload}.`,
  "move.notApplied": () => "메모리에 썼지만 다시 읽으니 다른 값이 들어 있습니다.",
  "retirement.unknown": () => "이 게임 버전에서 에디터가 예정된 은퇴 정보를 찾지 못했습니다.",
  "retirement.none": () => "게임이 이 선수의 은퇴를 예정하지 않았습니다. 이미 계속 뛰려고 합니다.",
  "clause.noContract": () => "선수에게 계약이 없습니다.",
  "clause.missing": () => `이 조항은 이제 계약에 없습니다. ${reload}.`,
  "clause.notInClause": (p) => `이 조항에는 변경할 ${p.field === "clause.amount" ? "금액" : "조건"}이 없습니다.`,
  "clause.same": () => "계약에 이미 같은 내용이 있습니다.",
  "clause.noRoom": () =>
    "계약의 조항 목록에 자리가 없고 에디터가 목록을 늘릴 수 없습니다. 대신 기존 조항을 변경하세요.",
  "heal.notInjured": () => "선수에게 치료할 부상이 없습니다.",
  "ban.notBanned": () => "선수에게 해제할 출장 정지가 없습니다.",
  "relation.missing": () => `해당 국적 또는 훈련 기록이 이제 선수의 목록에 없습니다. ${reload}.`,
  "relation.noRoom": () => "선수의 목록에 자리가 없고 에디터가 목록을 늘릴 수 없습니다. 대신 기존 항목을 변경하세요.",
  "relation.target": () => "이 항목에 넣을 수 있는 종류의 게임 내 국가나 구단이 아닙니다.",
  "relation.same": () => "선수에게 이미 같은 내용이 있습니다.",
  "relation.rule": (p) => `홈그로운 규정 ${p.rule}은(는) 에디터가 쓸 수 있는 규정이 아닙니다.`,
  "staff.you": () => "당신이 조종하는 감독입니다.",
  "staff.unemployed": () => "이 스태프는 소속 구단이 없습니다.",
  "staff.role": () =>
    "구단이나 구단의 팀이 이 스태프를 직접 가리키고 있습니다(풋볼 디렉터를 겸하는 감독이나 팀을 직접 이끄는 회장처럼). " +
    "이런 경우의 이동은 게임에 맡깁니다.",
  "staff.notListed": () => "구단의 스태프 명단에서 이 스태프가 있어야 할 자리에 없습니다.",
  "staff.noRoom": (p) =>
    `구단의 ${STAFF_DEPARTMENTS[p.department] ?? p.department} 명단에 자리가 없고(현재 ${p.staff}명), 여기서는 에디터가 ` +
    "명단을 늘릴 수 없습니다.",
  "names.unknown": () =>
    "에디터가 이 게임 버전에서 사람 이름이 저장된 위치를 찾지 못해 이름을 바꿀 수 없습니다.",
  "names.noRoom": (p) =>
    `지금은 게임에 새 ${({ first: "이름", last: "성", common: "호칭" } as Record<string, string>)[p.table] ?? "이름"} 항목을 더 넣을 자리가 없습니다. ` +
    "새 선수와 스태프가 들어오면 게임이 스스로 자리를 만듭니다. 또는 게임을 저장하고 저장 파일을 다시 불러온 뒤 다시 시도하세요.",
  "names.same": () => "이미 그 이름입니다.",
  "names.bad": (p) =>
    `이름과 성은 비워 둘 수 없고, 어떤 이름도 공백으로 시작하거나 끝날 수 없으며, 제어 문자를 넣거나 ${p.max}바이트를 넘길 수 없습니다.`,
  "stadium.none": () => "구단 1군이 사용하는 경기장을 읽을 수 없습니다.",
  "stadium.shared": (p) => `게임 안의 ${p.holders}곳이 이 이름을 함께 쓰고 있어 경기장 이름만 따로 바꿀 수 없습니다.`,
  "stadium.nameLength": (p) =>
    `게임이 이름을 보관하는 자리에 맞으려면 이 경기장의 새 이름은 ${p.min}~${p.max}바이트여야 합니다. 입력한 이름은 ` +
    `${p.bytes}바이트입니다.`,
  "stadium.badName": () =>
    "경기장 이름은 비워 둘 수 없고, 공백으로 시작하거나 끝날 수 없으며, 제어 문자를 넣을 수 없습니다.",
  "staff.job": (p) => `에디터는 아직 ${jobName(p.job)} 직책의 스태프를 이동시키거나 그 직책을 줄 수 없습니다.`,
  "staff.directorTaken": (p) =>
    `구단에 이미 풋볼 디렉터가 있습니다: ${p.name ?? "다른 사람"}. 이 스태프에게 그 구단의 다른 직책을 주거나, 먼저 ` +
    `${p.name ?? "그 사람"}을(를) 이동시키세요.`,
  "staff.team": () => "이 구단 소속 팀을 선택하세요.",
  "staff.teamJob": () => "이 직책은 1군에서만 맡을 수 있습니다.",
  "staff.managerTaken": (p) =>
    `팀에 이미 감독이 있습니다: ${p.name ?? "다른 사람"}. 이 스태프에게 그 구단의 다른 직책을 주거나, 먼저 ` +
    `${p.name ?? "그 사람"}을(를) 이동시키세요.`,
  "staff.yourClub": () =>
    "당신이 감독하는 구단입니다. 이 스태프에게 다른 직책을 주세요. FMLibreEditor는 당신의 자리를 빼앗지 않습니다.",
  "staff.noJob": () => "구단에서 맡을 직책을 선택하세요.",
  "staff.noModel": (p) =>
    p.staff === "0"
      ? "이 구단에는 스태프가 전혀 없습니다. 이 세이브에서 플레이할 수 없는 리그의 구단에는 게임이 스태프를 두지 않습니다."
      : "이 구단의 스태프 중에는 새 계약의 본보기로 삼을 온전한 계약을 가진 사람이 없습니다.",
  "squad.noTeam": () => `구단에 해당 팀이 없거나 검사를 통과하지 못했습니다. ${reload}.`,
  "captain.notInTeam": () => "선수가 이 팀에서 뛰지 않습니다. 주장은 그 팀의 선수만 맡을 수 있습니다.",
  "captain.unchanged": () => "선수가 이미 그 역할을 맡고 있습니다.",
  "session.notRunning": () =>
    "풋볼 매니저 27이 실행되고 있지 않습니다. 게임을 실행하고 세이브를 불러온 뒤 다시 시도하세요.",
  "session.noSuchProcess": (p) => `PID ${p.pid}인 ${p.exe ?? "fm.exe"} 프로세스가 없습니다.`,
  "session.severalRunning": (p) =>
    `${p.exe ?? "fm.exe"}이(가) ${p.count}개 실행 중입니다(${p.pids}). 하나를 선택하세요.`,
  "session.pluginNotLoaded": () =>
    "게임 데이터가 아직 불러와지지 않았습니다. 메인 메뉴가 나올 때까지 기다린 뒤 다시 시도하세요.",
  "session.unsupportedEdition": (p) => `FM${p.edition}은(는) 아직 지원하지 않습니다.`,
  "session.unknownEdition": () => "어떤 풋볼 매니저인지 알 수 없습니다.",
  "session.playersNotFound": () =>
    "선수 목록을 찾지 못했습니다. 세이브를 불러온 뒤(메인 메뉴만으로는 부족합니다) 다시 시도하세요.",
  "memory.win32": (p) => `Windows가 작업을 거부했습니다(${p.operation}, 오류 ${p.code}).`,
  "memory.read": (p) => `게임 메모리를 읽을 수 없습니다(시스템 오류 ${p.code}).`,
  "memory.write": (p) => `게임 메모리에 쓸 수 없습니다(시스템 오류 ${p.code}).`,
  "memory.readOnly": () => "게임이 읽기 전용으로 열렸습니다. Windows가 쓰기를 허용하지 않았습니다.",
  "memory.notWritable": () => "해당 주소는 게임의 쓰기 가능한 데이터 메모리가 아니어서 쓰지 않았습니다.",
  "memory.invalidPe": () => "게임 모듈을 읽을 수 없습니다.",
  "memory.invalidMachO": () => "게임 모듈을 읽을 수 없습니다.",
  "memory.mach": (p) => `macOS가 작업을 거부했습니다(${p.operation}, 오류 ${p.code}).`,
  "memory.posix": (p) => `macOS가 작업을 거부했습니다(${p.operation}, errno ${p.code}).`,
  "guard.saveChanged": () =>
    "FMLibreEditor가 게임을 읽은 뒤 게임이 세이브를 불러왔거나 메인 메뉴로 돌아갔으므로, '데이터 다시 불러오기'를 " +
    "누를 때까지 아무것도 바꾸지 않습니다.",
  "memory.noBridge": () =>
    "macOS가 FMLibreEditor의 게임 접근을 막고 있습니다. 게임이 FMLibreEditor 브리지 없이 실행되었습니다. 브리지를 " +
    "설정한 뒤 Steam에서 게임을 다시 실행하세요.",
  "memory.bridge": (p) => `게임 안의 FMLibreEditor 브리지가 메모리를 넘겨주지 않았습니다(${p.reason}).`,
  "scout.noClub": () => "이 세이브에서는 감독하는 구단이 없어 스카우트할 대상 구단이 없습니다.",
  "scout.noTactic": (p) => `게임에서 ${p.club}의 전술을 읽을 수 없습니다.`,
  "scout.notPlaced": () => "선수가 전술의 어느 자리에도 배치되어 있지 않습니다.",
  "scouting.noTactic": () => "게임에 이 팀의 전술이 없습니다.",
  "scout.unknownRole": (p) => `에디터가 모르는 역할입니다: ${p.role}.`,
  "setup.steamRunning": () =>
    "Steam이 실행 중이어서 FM27의 시작 옵션은 건드리지 않았습니다. 브리지 자체는 설치되었습니다. Steam을 종료한 뒤 " +
    "다시 시도하거나, Steam에서 시작 옵션을 직접 입력하세요.",
  "setup.noSteamAccount": () => "이 Mac에서 Steam 계정을 찾지 못했습니다. Steam을 열고 한 번 이상 로그인하세요.",
  "setup.noLibrary": (p) => `앱에 브리지 파일이 없습니다: ${p.path}`,
  "setup.unknownConfig": (p) => `${p.path}: FMLibreEditor가 아는 형식이 아니어서 건드리지 않았습니다.`,
  "setup.io": (p) => `${p.path}: ${p.error}`,
  "app.internal": () => "앱에서 예기치 않은 오류가 발생했습니다.",
  "app.notConnected": () => "게임에 연결되어 있지 않습니다.",
  "app.notFound": (p) => `목록에 ID ${p.uid}인 ${recordNoun(p.entity)}이(가) 없습니다. 데이터를 다시 불러오세요.`,
  "app.dataChanged": () => `이 데이터가 게임에서 바뀌었습니다. ${reload}.`,
  "app.noChange": (p) => `변경 사항 ${p.id}번이 없습니다.`,
  "app.alreadyUndone": () => "이 변경 사항은 이미 되돌렸습니다.",
  "app.historyOnly": () => "이 변경은 앱이 마지막으로 연결되기 전에 했으며, 되돌리려면 당시의 게임 메모리가 필요했습니다. 직접 원래대로 바꿔 주세요.",
  "app.history": (p) => `기록을 지우지 못했습니다: ${p.reason}`,
  "export.failed": (p) => `파일을 쓸 수 없습니다: ${p.reason}`,
  "export.notAllowed": (p) =>
    `FMLibreEditor가 ${p.folder}에 쓸 수 없습니다. macOS가 문서 폴더 사용 여부를 물었다면 시스템 설정 › 개인정보 보호 및 ` +
    "보안 › 파일 및 폴더에서 허용한 뒤 다시 내보내세요.",
  "export.noFolder": () => "내보낼 폴더가 없습니다.",
  "export.notExported": () => "FMLibreEditor가 내보낸 파일이 아닙니다.",
  "export.openFailed": (p) => `열 수 없습니다: ${p.reason}`,
  "mass.noOperations": () => "변경할 항목을 하나 이상 선택하세요.",
  "mass.tooMany": (p) =>
    `결과가 ${p.count}건입니다. 일괄 편집을 하려면 검색이나 필터로 ${p.limit}건 이하로 줄이세요.`,
  "recipe.tooOld": (p) => `이 선수는 ${p.age}세입니다. 이 레시피는 ${p.oldest}세 이하 선수용입니다.`,
  "recipe.ageUnknown": () => "선수의 나이를 알 수 없습니다. 이 레시피는 나이를 기준으로 합니다.",
  "recipe.outOfDate": () => "이 미리보기는 더 이상 최신이 아닙니다. 레시피를 다시 여세요.",
  "mass.outOfDate": () => "이 미리보기는 더 이상 최신이 아닙니다. 일괄 편집 미리보기를 다시 실행하세요.",
};

export const ko: Strings = {
  attributes: {
    // Technical
    corners: "코너킥",
    crossing: "크로스",
    dribbling: "드리블",
    finishing: "골 결정력",
    first_touch: "퍼스트 터치",
    free_kicks: "프리킥",
    heading: "헤더",
    long_shots: "중거리 슛",
    long_throws: "장거리 스로인",
    marking: "일대일 마크",
    passing: "패스",
    penalty_taking: "페널티킥",
    tackling: "태클",
    technique: "개인기",
    // Mental
    aggression: "적극성",
    anticipation: "예측력",
    bravery: "대담성",
    composure: "침착성",
    concentration: "집중력",
    decisions: "판단력",
    determination: "승부욕",
    flair: "천재성",
    leadership: "리더십",
    off_the_ball: "오프 더 볼",
    positioning: "위치 선정",
    teamwork: "팀워크",
    vision: "시야",
    work_rate: "활동량",
    // Physical
    acceleration: "가속도",
    agility: "민첩성",
    balance: "균형 감각",
    jumping_reach: "점프 거리",
    natural_fitness: "타고난 체력",
    pace: "주력",
    stamina: "지구력",
    strength: "몸싸움",
    // Goalkeeping
    aerial_reach: "공중 장악력",
    command_of_area: "페널티 박스 장악력",
    communication: "수비 조율",
    eccentricity: "기행",
    handling: "핸들링",
    kicking: "골킥",
    one_on_ones: "일대일 방어",
    punching: "펀칭(빈도)",
    reflexes: "반사 신경",
    rushing_out: "돌진(빈도)",
    throwing: "스로잉",
    // Hidden
    consistency: "꾸준함",
    dirtiness: "더티 플레이",
    important_matches: "중요 경기",
    injury_proneness: "부상 빈도",
    versatility: "다재다능",
    // Feet
    left_foot: "왼발",
    right_foot: "오른발",
  },

  staffAttributes: {
    // Coaching
    attacking: "공격",
    defending: "수비",
    fitness: "체력 관리",
    goalkeeping: "골키퍼",
    possession: "공 점유",
    set_pieces: "세트피스",
    tactical: "전술",
    technical: "기술",
    working_with_youngsters: "유소년 육성 능력",
    // Mental
    authority: "기강 유지",
    determination: "승부욕",
    motivating: "동기 부여",
    people_management: "선수 관리",
    // Knowledge
    data_analysis: "데이터 분석",
    judging_ability: "선수 능력 평가",
    judging_potential: "선수 잠재력 평가",
    judging_staff: "스태프 능력 평가",
    negotiating: "협상 능력",
    tactical_knowledge: "전술 이해도",
    // Medical
    physiotherapy: "물리 치료",
    sports_science: "스포츠 과학",
  },

  personality: {
    adaptability: "적응력",
    ambition: "포부",
    loyalty: "의리",
    pressure: "압박감 대처",
    professionalism: "프로 의식",
    sportsmanship: "스포츠맨십",
    temperament: "참을성",
    controversy: "논쟁성",
  },

  personalityTypes: {
    modelCitizen: "모범이 될 만함",
    perfectionist: "완벽주의자",
    temperamental: "성깔이 있음",
    bornLeader: "타고난 리더십이 있음",
    charismaticLeader: "카리스마와 리더십이 있음",
    leader: "리더형",
    modelProfessional: "프로 선수의 모범이 될 만함",
    professional: "프로다움",
    slack: "게으름",
    casual: "느긋함",
    driven: "열의가 있음",
    mercenary: "돈에 의해 움직임",
    fickle: "변덕스러움",
    veryAmbitious: "큰 야망을 품고 있음",
    ambitious: "야심이 있음",
    determined: "결연함",
    unambitious: "야심이 없음",
    unsporting: "비겁함",
    realist: "현실주의적임",
    honest: "믿음직함",
    sporting: "정정당당함",
    easilyDiscouraged: "쉽게 좌절하는 경향이 있음",
    lowDetermination: "승부욕이 낮음",
    devoted: "헌신적임",
    veryLoyal: "매우 충성스러운",
    loyal: "충성스러운",
    spineless: "결단력 부족",
    lowSelfBelief: "자신감이 부족함",
    ironWilled: "강철같은 의지를 지녔음",
    resilient: "쾌활함",
    lightHearted: "밝고 쾌활함",
    spirited: "활발함",
    resolute: "단호함",
    jovial: "명랑함",
    fairlyDetermined: "꽤 결연함",
    fairlyProfessional: "프로 의식이 높음",
    fairlyAmbitious: "꽤 패기만만함",
    fairlyLoyal: "꽤 충성스러움",
    fairlySporting: "스포츠맨십이 있음",
    balanced: "균형",
  },

  /** The abbreviations of the positions: the same in every language. */
  positions: {
    gk: "GK",
    sw: "SW",
    dl: "DL",
    dc: "DC",
    dr: "DR",
    dm: "DM",
    ml: "ML",
    mc: "MC",
    mr: "MR",
    aml: "AML",
    amc: "AMC",
    amr: "AMR",
    st: "ST",
    wbl: "WBL",
    wbr: "WBR",
  },

  clubFacilities: {
    training: "훈련",
    youth_facilities: "유소년 시설",
    youth_coaching: "유소년 코치",
    youth_recruitment: "유소년 모집",
    corporate: "기업",
  },

  supporterTraits: {
    loyalty: "충성도",
    passion: "열정",
    patience: "인내",
    affluence: "경제력",
    temperament: "기질",
    expectations: "기대치",
  },

  supporterMix: {
    hardcore: "강성형",
    core: "핵심형",
    family: "가족형",
    fair_weather: "철새형",
    corporate: "기업형",
    casual: "캐주얼형",
  },

  jobs: {
    1: "선수",
    2: "코치",
    4: "의장",
    6: "디렉터",
    10: "풋볼 디렉터",
    12: "팀닥터",
    14: "스카우트",
    16: "감독",
    20: "수석 코치",
    22: "세트피스 코치",
    26: "체력 코치",
    34: "골키퍼 코치",
    38: "수석 주치의",
    40: "수석 스포츠 과학자",
    44: "수석 스카우트",
    46: "주치의",
    48: "스포츠 과학자",
    50: "수석 팀닥터",
    58: "영입 분석가",
    60: "기록 분석가",
    62: "수석 기록 분석가",
    64: "수석 유소년 육성가",
    66: "소유주",
    70: "회장",
    86: "임대 매니저",
    88: "테크니컬 디렉터",
  },

  fields: {
    current_ability: "현재 능력",
    potential_ability: "잠재 능력",
    height: "신장 (cm)",
    date_of_birth: "생년월일",
    asking_price: "이적 요구 금액",
    nation: "국적",
    city_of_birth: "출생지",
    "reputation.home": "국내 명성",
    "reputation.current": "현재 명성",
    "reputation.world": "세계 명성",
    "international.caps": "A매치 출장",
    "international.goals": "A매치 득점",
    "international.u21_caps": "U21 출장",
    "international.u21_goals": "U21 득점",
    condition: "컨디션",
    match_sharpness: "경기력",
    jadedness: "피로도",
    morale: "사기",
    "contract.wage": "주급",
    wageShare: "급여 부담 비율",
    monthlyFee: "월 임대료",
    optionFee: "완전 이적 옵션",
    "contract.loyalty_bonus": "로열티 보너스(주당)",
    "contract.happiness": "만족도",
    "contract.playing_time_happiness": "출전 시간 만족도",
    "contract.unhappiness": "불만 사항",
    "contract.expires": "계약 만료",
    "contract.squad_number": "등번호",
    "contract.squad_status": "팀 내 위상",
    "contract.transfer_listed": "이적 명단 등록",
    "contract.loan_listed": "임대 명단 등록",
    unsackable: "해고 불가능",
    "loan.expires": "임대 만료",
    "loan.option_fee": "완전 영입 옵션",
    "contract.job": "직책",
    "tie.nationality": "추가 국적",
    "tie.trainedInNation": "국가에서 훈련",
    "tie.trainedAtClub": "구단에서 훈련",
    "tie.workPermit": "취업 비자 불필요 국가",
    club: "구단",
    injuries: "부상",
    cohesion: "결속력",
    tactics: "전술 숙련도",
    bans: "출장 정지",
    retirement: "은퇴",
    clause: "계약 조항",
    "clause.amount": "조항 금액",
    "clause.condition": "조항 조건",
    captain: "주장",
    vice_captain: "부주장",
    reputation: "명성",
    "facilities.training": "훈련 시설",
    "facilities.youth_facilities": "유소년 시설",
    "facilities.youth_coaching": "유소년 코치",
    "facilities.youth_recruitment": "유소년 모집",
    "facilities.corporate": "기업 시설",
    youth_rating: "유소년 평가",
    game_importance: "축구의 중요도",
    fa_financial_power: "협회의 재정력",
    fa_patience: "협회의 인내심",
    attendance: "관중 수",
    min_attendance: "최소 관중 수",
    max_attendance: "최대 관중 수",
    economic_factor: "경제 요인",
    state_of_development: "발전 상태",
    "finance.balance": "보유 금액",
    "finance.transfer_budget": "이적 예산",
    "finance.wage_budget": "급료 예산(지출)",
    "finance.total_wage_budget": "총 급료 예산",
    "stadium.capacity": "경기장 수용 인원",
    "stadium.name": "경기장 이름",
    "name.first": "이름",
    "name.last": "성",
    "name.common": "호칭",
    "name.full": "성명",
    "stadium.seating": "좌석 수",
    "stadium.used": "사용 중인 수용 인원",
    "stadium.expansion": "확장 용량",
    "prize.win": "리그 상금(승리당)",
    "prize.draw": "리그 상금(무승부당)",
    "prize.loss": "리그 상금(패배당)",
  },

  profile: {
    close: "프로필 닫기",
    addFavourite: "즐겨찾기에 추가",
    removeFavourite: "즐겨찾기에서 제거",
    loading: "프로필 불러오는 중…",
    resize: "프로필 패널 크기 조절",
    resizeHint: "드래그하여 패널 너비를 조절합니다. 더블 클릭하면 원래 크기로 돌아갑니다",
    none: "—",

    // Header
    freeAgent: "자유 계약",
    born: "출생",
    height: (cm) => `${cm} cm`,
    heightUnit: "cm",
    uid: "UID",
    currentAbility: "현재 능력",
    currentAbilityShort: "CA",
    potentialAbility: "잠재 능력",
    potentialAbilityShort: "PA",
    potentialRange: "잠재 능력이 범위로 설정됨",
    recommendedAbility: "권장",
    recommendedAbilityTip: "이 능력치를 유지하는 CA입니다. 게임은 능력치를 CA 쪽으로 맞춰 갑니다.",
    abilityOverMost: (fitted: number) => `능력치 기준 ${fitted}`,
    abilityOverMostTip: (most: number) => `CA는 최대 ${most}입니다.`,
    abilityAbovePotential: "PA 초과",

    // Attributes
    technical: "기술",
    goalkeeping: "골키퍼",
    mental: "정신",
    physical: "신체",
    hidden: "숨김",
    feet: "발",
    personality: "성격",
    personalityType: "이 수치로 게임이 정하는 성격",
    raw: (raw, scale = 100) => `원본 값 ${raw} / ${scale}`,
    lowerIsBetter: "낮을수록 좋음",
    age: (age) => `${age}세`,

    // Positions
    positions: "포지션",
    positionsSummary: (best) => `포지션 적응도: ${best}`,
    positionRatings: "포지션 적응도",
    positionTiers: {
      natural: "자연스러움",
      accomplished: "능숙함",
      competent: "가능함",
      unconvincing: "불확실함",
      ineffective: "서투름",
    },
    positionTooltip: (position, rating, tier) => `${position} · ${rating} · ${tier}`,

    // Contract
    contract: "계약",
    wage: {
      weekly: "주급",
      monthly: "월급",
      yearly: "연봉",
    },
    wageNote: (converted, scaled): string =>
      converted && scaled
        ? "게임은 주당 파운드로 보관합니다. FM의 환율과 연 52주 기준으로 환산해 표시합니다"
        : converted
          ? "게임은 파운드로 보관합니다. FM의 환율로 환산해 표시합니다"
          : scaled
            ? "게임은 주당 파운드로 보관합니다. 연 52주 기준으로 환산해 표시합니다"
            : "게임은 주당 파운드로 보관합니다. 설정에서 통화와 급여 단위를 선택할 수 있습니다",
    signed: "계약일",
    expires: "만료",
    joined: "입단",
    extendContract: (years: number) => `${years}년 연장`,
    extendingContract: "연장 중…",
    extendContractTitle: (years: number, until: string) => `계약을 ${years}년 연장해 ${until}까지로 합니다`,
    squadStatus: "팀 내 위상",
    squadStatusName: (status) => SQUAD_STATUSES[status] ?? `위상 ${status}`,
    contractType: "계약 유형",
    contractTypeName: (code) => CONTRACT_TYPES[code] ?? `유형 ${code}`,
    squadNumber: "등번호",
    transferListed: "이적 명단 등록",
    loanListed: "임대 명단 등록",

    // Career
    career: "경력",
    internationalCaps: "A매치 출장",
    internationalGoals: "A매치 득점",
    u21Caps: "U21 출장",
    u21Goals: "U21 득점",
    askingPrice: "이적 요구 금액",
    notSet: "설정되지 않음",
    reputation: "명성",
    reputationHome: "국내",
    reputationCurrent: "현재",
    reputationWorld: "세계",
    retirement: "은퇴",
    retires: "은퇴 예정일",
    noRetirement: "게임이 이 선수의 은퇴를 예정하지 않았습니다",
    keepPlaying: "은퇴 막기",
    keepingPlaying: "막는 중…",
    keepWorkingTitle: "예정된 은퇴를 취소합니다. 게임이 나중에 다시 예정할 수 있습니다.",
    keepPlayingTitle: "예정된 은퇴를 취소하고 특성 “가능하다면 최대한 길게 축구를 함”을 줍니다",

    // Medical
    morale: (value) => `${value} / 20`,
    traits: "특성",
    noTraits: "특성 없음",
    traitName: (bit) => TRAIT_NAMES_KO[bit] ?? `특성 ${bit}`,
    unhappiness: "불만",
    noUnhappiness: "불만 사항이 없습니다",
    removeUnhappiness: "모두 제거",
    removingUnhappiness: "제거하는 중…",
    removeUnhappinessTitle: "이 선수의 불만 사항을 목록에서 모두 지웁니다",
    removeUnhappinessFollows: "팀 동료들의 불만 사항은 게임이 진행되면 사라집니다. 게임에서 '진행하기'를 누르세요",
    concernSince: (date) => `${date}부터`,
    concernAbout: (name) => `${name} 관련`,
    concernKind: (kind) => (kind === 1 ? "우려" : kind === 2 ? "내부" : `유형 ${kind}`),
    concernMotive: (concern: Concern) => reasonText(REASONS_KO, concern, placeNameKO) ?? `사유 ${concern.motive}`,
    clauses: "보너스 및 조항",
    noClauses: "보너스나 조항 없음",
    loyaltyBonus: "로열티 보너스",
    happiness: "만족도",
    playingTimeHappiness: "출전 시간 만족도",
    moodTitle: "FMRTE가 보여 주는 값으로, -100에서 100까지입니다. 게임은 이를 글로 표시합니다",
    clauseName: (kind) => CLAUSE_NAMES_KO[kind] ?? `조항 ${kind}`,
    loan: "임대",
    loanAt: "임대 중인 구단",
    loanParent: "원소속 구단",
    loanFrom: "시작",
    loanUntil: "종료",
    loanNumber: "임대 구단 등번호",
    recall: "임대 복귀",
    recallTitle: "오늘 원소속 구단으로 복귀시킵니다. 먼저 확인을 받습니다",
    recallAgain: "다시 복귀시키기",
    makePermanent: "완전 이적으로 전환",
    makePermanentTitle: "임대 중인 구단에 그 구단과의 계약으로 남깁니다. 먼저 확인을 받습니다",
    recalledWaiting: "복귀 처리됨 · 복귀 대기 중",
    endsTodayWaiting: "오늘 종료 · 복귀 대기 중",
    pendingTitle: (parent) => `임대가 오늘 끝납니다. 게임에서 하루 진행하면 ${parent}(으)로 돌아옵니다`,
    endPassed: (date) =>
      `임대가 ${date}에 끝날 예정이었지만 게임이 선수를 복귀시키지 않았습니다. 다시 복귀시킨 뒤 하루 진행하세요.`,
    loanCanRecall: "복귀 가능",
    loanCanRecallTitle: "게임에서 원소속 구단이 선수를 복귀시킬 수 있는지 여부입니다. 여기의 임대 복귀는 어느 쪽이든 작동합니다",
    loanCanTerminate: "조기 종료 가능",
    loanCupMatches: "컵 대회 출전",
    loanAgainstClub: "원소속 구단 상대 출전",
    loanOptionFee: "완전 영입 옵션",
    loanOptionFeeTitle: "임대 중인 구단이 선수를 완전 영입할 수 있는 금액",
    loanMonthlyFee: "월간 임대료",
    loanMonthlyFeeTitle: "선수가 출전한 달마다 임대 구단이 원소속 구단에 지급하는 금액",
    loanUnusedFee: "미출전 시 월간 임대료",
    loanUnusedFeeTitle: "선수가 출전하지 않은 달마다 임대 구단이 원소속 구단에 지급하는 금액",
    clauseCondition: (kind, value) => {
      switch (kind) {
        case 10:
          return `${value}골`;
        case 40:
          return `도움 ${value}개`;
        case 41:
          return `득점 및 도움 ${value}개`;
        case 19:
          return `A매치 ${value}경기`;
        case 11:
        case 13:
        case 25:
        case 26:
          return `리그 ${value}경기`;
        case 22:
        case 29:
          return `${value}년`;
        case 3:
        case 4:
        case 5:
        case 8:
        case 9:
        case 14:
        case 15:
        case 20:
        case 21:
          return `${value}%`;
        default:
          return String(value);
      }
    },
    clauseExpires: (date) => `${date} 만료`,
    clauseExpiresAfter: (days) => `계약 후 ${format(days)}일 뒤 만료`,
    clauseProfitShare: (percent, amount) => `${amount} 초과 이익의 ${percent}`,
    clauseWage: {
      weekly: (amount) => `주급 ${amount}`,
      monthly: (amount) => `월급 ${amount}`,
      yearly: (amount) => `연봉 ${amount}`,
    },
    saleShareTitle: (club) => `다음 이적 때 ${club}에 지급`,
    moraleTitle: "게임의 전반적인 만족도입니다. 10이면 만족, 11이면 약간 행복, 15와 20이면 매우 행복입니다",
    jadednessTitle: "경기를 뛰며 쌓인 피로입니다. -500은 완전히 회복된 상태이며, 높을수록 휴식이 더 필요합니다",
    noInjuries: "부상 없음",
    unknownInjury: "알 수 없는 부상",
    injuryStarted: (date) => `${date} 발생`,
    injuryBack: (dates) => `복귀 예정 ${dates}`,
    heal: "치료",
    healTitle: "게임에서 이 선수의 모든 부상을 치료합니다",
    noBans: "출장 정지 없음",
    banMatches: (matches) => `${format(matches)}경기`,
    banStarted: (date) => `${date}부터`,
    liftBans: "해제",
    liftBansTitle: "게임에서 이 선수의 모든 출장 정지를 해제합니다",

    // Above the attributes
    maxAttributes: "능력치 최대",
    maxAttributesTitle: "모든 능력치를 최고로 만듭니다. 20으로, 부상 빈도와 더티 플레이는 1로 설정합니다",
    maxAttributesDone: (count) => (count === 0 ? "모든 능력치가 이미 최고입니다" : `${changes(count)} 기록됨`),
    maxAttributesUndone: (count) => (count === 0 ? "되돌린 내용이 없습니다" : `${changes(count)} 되돌림`),
    undoMax: "되돌리기",
    undoMaxTitle: "이전 능력치를 게임에 다시 씁니다",
    freezeAttributes: "능력치 고정",
    freezeAttributesNote: "앱이 열려 있고 연결된 동안 이 선수의 능력치가 떨어지지 않습니다. 오른 능력치는 그대로 반영됩니다",
    maxStaffAttributesTitle: "이 스태프의 모든 능력치를 최고인 20으로 설정합니다",
    undoMaxStaffTitle: "이전 능력치를 게임에 다시 씁니다",
    freezeStaffAttributesNote: "앱이 열려 있고 연결된 동안 이 스태프의 능력치가 떨어지지 않습니다. 오른 능력치는 그대로 반영됩니다",
    freezeFitness: "컨디션 및 경기력 고정",
    freezeFitnessNote: "앱이 열려 있고 연결된 동안 이 선수의 컨디션과 경기력이 떨어지지 않습니다. 오른 값은 그대로 반영됩니다",
    freezePositions: "고정",
    freezePositionsInfo: "포지션 고정이란?",
    freezePositionsNote:
      "앱이 열려 있고 연결된 동안에는 이 선수의 포지션 적응도가 그대로 유지됩니다. 새 포지션을 익히지 않고, 적응도가 " +
      "오르거나 내리지도 않습니다. 앱은 이 세이브에 대해 이 설정을 기억합니다.",

    // Staff
    you: "나",
    youTitle: "이 세이브에서 당신이 조종하는 감독",
    unsackableTitle: "게임의 “해고 불가능”: 절대 해고되지 않습니다.",
    id: "ID",
    job: "직책",
    changeJob: "직책 변경",
    changeJobTitle: "게임에서 이 스태프에게 소속 구단의 다른 직책을 줍니다",
    staffTeam: "팀",
    newJob: "새 직책",
    applyJob: "적용",
    cancelJob: "취소",
    unemployed: "무직",
    coaching: "코칭",
    knowledge: "지식",
    medical: "의료",
    playerCoach: (job) => `${job} (플레잉 코치)`,
    unknownJob: (code) => `직책 ${code}`,
  },

  playerList: {
    nav: "선수",
    count: (total) => playerCount(total),
    search: "이름 또는 UID로 선수 검색",
    summary: (total, sorted) => {
      const count = playerCount(total);
      return sorted === null
        ? `${count} · 현재 능력순`
        : `${count} · ${sorted.by} ${sorted.ascending ? "오름차순" : "내림차순"}`;
    },
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "이 필터에 맞는 선수가 없습니다." : "선수를 찾지 못했습니다.";
      }
      return filtered ? `이 필터에서 “${query}”에 맞는 선수가 없습니다.` : `“${query}”에 맞는 선수가 없습니다.`;
    },
    columns: {
      name: "이름",
      age: "나이",
      positions: "포지션",
      nation: "국적",
      club: "구단",
      contractExpires: "계약",
      born: "출생",
      currentAbility: "CA",
      potentialAbility: "PA",
      value: "몸값",
      uid: "UID",
    },
    sortBy: (by) => `${by} 기준으로 정렬`,
    sortNames: {
      currentAbility: "현재 능력",
      potentialAbility: "잠재 능력",
      age: "나이",
      name: "이름",
      nation: "국적",
      club: "구단",
      contractExpires: "계약 만료",
      value: "몸값",
    },
    notForSale: "판매 불가",
    filters: {
      toggle: "필터",
      toggleActive: (count) => `필터, ${count}개 적용 중`,
      nationSecondary: "두 번째 국적도 일치",
      nationSecondaryActive: "두 번째 국적 포함됨",
      more: "필터 더 보기",
      fewer: "필터 접기",
      chips: "적용 중인 필터",
      removeChip: (label) => `필터 제거: ${label}`,
      chipValue: (label, value) => `${label}: ${value}`,
      noMatch: "일치 항목 없음",
      clear: "지우기",
      any: "전체",
      position: "포지션",
      show: "표시",
      everyone: "전체",
      favourites: "즐겨찾기",
      recent: "최근 연 항목",
      gender: "성별",
      men: "남자",
      women: "여자",
      age: "나이",
      minAge: "최소 나이",
      maxAge: "최대 나이",
      minPlaceholder: "최소",
      maxPlaceholder: "최대",
      currentAbility: "CA",
      currentAbilityTitle: "현재 능력",
      potentialAbility: "PA",
      potentialAbilityTitle: "잠재 능력",
      height: "신장",
      minHeight: "최소 신장",
      maxHeight: "최대 신장",
      wage: "급여",
      homegrownNation: "육성 국가",
      homegrownClub: "육성 구단",
      hideOwnClub: "내 구단 숨기기",
      strongFoot: "주발",
      footLeft: "왼발",
      footRight: "오른발",
      injured: "부상",
      injuredOnly: "부상자만",
      notInjuredOnly: "부상자 제외",
      banned: "출장 정지",
      bannedOnly: "출장 정지 선수만",
      notBannedOnly: "출장 정지 선수 제외",
      traits: "특성",
      traitsTitle: "선호 플레이: 선택한 것 중 하나 이상을 가진 선수",
      traitsPick: "특성",
      traitsAdd: "특성 추가",
      traitsRemove: (name: string) => (name ? `${name} 제거` : "이 행 제거"),
      nation: "국적",
      club: "구단",
      freeAgentsOnly: "자유 계약 선수만",
      contractEndsBy: "계약 만료일 이전",
      transferListedOnly: "이적 명단 등록 선수만",
      loanListedOnly: "임대 명단 등록 선수만",
      newgens: "생성된 선수",
      newgensTitle: "게임이 직접 만들어 낸 선수",
      newgensOnly: "해당 선수만",
      newgensExcluded: "제외",
      attributes: {
        heading: "능력치",
        attribute: "능력치",
        pick: "능력치 선택",
        min: (name) => (name ? `${name} 최소` : "최소"),
        max: (name) => (name ? `${name} 최대` : "최대"),
        add: "능력치 추가",
        remove: (name) => (name ? `${name} 제거` : "이 줄 제거"),
      },
      saved: {
        save: "저장",
        saveTitle: "적용 중인 필터와 정렬을 이름을 붙여 저장합니다",
        name: "저장할 필터 이름",
        namePlaceholder: "필터 이름",
        ok: "확인",
        cancel: "취소",
        select: "저장된 필터",
        delete: "삭제",
        deleteTitle: (name) => `저장된 필터 삭제: ${name}`,
        replaceQuestion: (name) => `“${name}”(이)라는 저장된 필터가 이미 있습니다. 바꿀까요?`,
        replace: "바꾸기",
        full: (max) =>
          `필터는 ${max}개까지 저장할 수 있습니다. 먼저 하나를 삭제하거나, 저장된 필터의 이름을 써서 그 필터를 바꾸세요.`,
        readyGroup: "기본 제공",
        savedGroup: "저장됨",
      },
      ready: {
        wonderkids: "유망주",
      },
    },
  },

  staffList: {
    nav: "스태프",
    count: (total) => entityCount("staff", total),
    search: "이름 또는 ID로 스태프 검색",
    summary: (total, sorted) => {
      const count = entityCount("staff", total);
      return sorted === null
        ? `${count} · 현재 능력순`
        : `${count} · ${sorted.by} ${sorted.ascending ? "오름차순" : "내림차순"}`;
    },
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "이 필터에 맞는 스태프가 없습니다." : "스태프를 찾지 못했습니다.";
      }
      return filtered ? `이 필터에서 “${query}”에 맞는 스태프가 없습니다.` : `“${query}”에 맞는 스태프가 없습니다.`;
    },
    columns: {
      name: "이름",
      age: "나이",
      job: "직책",
      club: "구단",
      nation: "국적",
      born: "출생",
      currentAbility: "CA",
      potentialAbility: "PA",
      id: "ID",
    },
    sortBy: (by) => `${by} 기준으로 정렬`,
    sortNames: {
      currentAbility: "현재 능력",
      potentialAbility: "잠재 능력",
      age: "나이",
      name: "이름",
      nation: "국적",
      club: "구단",
    },
    filters: {
      job: "직책",
      anyJob: "전체",
      unemployedOnly: "무직만",
    },
  },

  clubProfile: {
    // Header
    womensClub: "여자 구단",
    founded: (year) => `${year}년 창단`,
    reputationShort: "명성",
    reputationTitle: "명성",

    tabsLabel: "구단 섹션",
    tabs: { overview: "개요", squad: "선수단", staff: "스태프", stadium: "경기장" },
    squadLocked: "선수단을 열려면 편집을 마치세요",
    staffLocked: "스태프를 열려면 편집을 마치세요",

    facilities: "시설",

    // Supporters
    supporters: "서포터",
    supporterMix: "서포터 구성",
    percent: (value) => `${percents.format(value)}%`,
    mixTooltip: (kind, percent) => `${kind} · ${percent}`,

    // Finances
    finances: "재정",
    balance: "보유 금액",
    transferBudget: "이적 예산",
    wageBudget: "급료 예산(지출)",
    totalWageBudget: "총 급료 예산",
    ticketPrice: "평균 입장권 가격",
    perPeriod: {
      weekly: "주당",
      monthly: "월당",
      yearly: "연간",
    },
    noFinances: "FM은 플레이 중인 리그의 구단에 대해서만 재정을 보관합니다.",
    freeze: "자금 고정",
    freezeNote: "앱이 열려 있고 연결된 동안 보유 금액이 줄지 않습니다. 수입은 그대로 반영됩니다",
    sellOnClauses: "이적 조항",
    sellOnOwed: "이 클럽이 받는 몫",
    sellOnCarried: "다른 클럽이 받는 몫",

    // Stadium
    stadium: "경기장",
    capacity: "수용 인원",
    seating: "좌석 수",
    used: "사용 중",
    usedAll: "전체",
    usedTitle: "게임이 수용 인원을 제한할 때 입장시키는 인원입니다. 0은 전체를 뜻합니다",
    expansion: "확장 가능 인원",
    noStadium: "이 구단의 경기장을 읽을 수 없습니다.",
    stadiumName: "이름",
    rename: "이름 변경",
    renameTitle: "경기장에 다른 이름을 붙입니다. 바로 기록됩니다",
    renameInfoLabel: "이름 변경은 어떻게 작동하나요?",
    renameInfo:
      "게임은 세이브에 경기장 이름을 저장하지 않고, 세이브를 불러올 때마다 데이터베이스에서 가져옵니다. 그래서 " +
      "FMLibreEditor가 이 세이브의 새 이름을 기억해 두었다가, 앱이 열려 있고 연결된 동안 게임이 세이브를 불러올 때마다 " +
      "몇 초 안에 다시 넣어 줍니다. 앱이 닫힌 상태에서 게임이 세이브를 불러오면 앱이 다시 연결될 때까지 게임의 원래 " +
      "이름이 표시됩니다. 이전 이름으로 돌아가려면 변경 내역에서 이름 변경을 되돌리거나 경기장 이름을 다시 바꾸세요.",
    saveName: "저장",
    renaming: "저장하는 중…",
    cancelRename: "취소",
    nameLength: (bytes, min, max) =>
      min <= 1
        ? `최대 ${max}바이트 중 ${bytes}바이트 (한글 한 글자는 3바이트)`
        : `${bytes}바이트: 게임이 이름을 보관하는 자리에 맞도록 ${min}~${max}바이트 (한글 한 글자는 3바이트)`,
    nameShared: (holders) => `게임 안의 ${holders}곳이 이 이름을 함께 쓰고 있어 경기장 이름만 따로 바꿀 수 없습니다`,

    // Club info
    info: "구단 정보",
    seasonTickets: "시즌권",
    socialMedia: "소셜 미디어 팔로워",

    // Rivals, attendance, and the club's income and expenditure by period (the names are the game's own)
    /** Hover text of the attendance rows on the Stadium tab. */
    attendanceTitle: "경기에 오는 관중 수이며, 게임은 최소와 최다 사이로 유지합니다.",
    /** The heading of the rivals, the tags of a rivalry the game calls fierce and one it does not, and the hover texts. */
    rivals: "라이벌",
    rivalFierce: "험악한 관계",
    rivalOther: "기타",
    rivalsTitle: "라이벌 관계의 강도(1~100)이며, 게임은 50 이상만 표시합니다.",
    rivalHiddenTitle: "게임은 이 라이벌 관계를 표시하지 않습니다.",
    /** The group of a club's income and expenditure, over the period picked. */
    incomeAndSpend: "수입과 지출",
    periodsLabel: "기간",
    periods: { thisMonth: "이번 달", lastMonth: "지난 달", thisSeason: "이번 시즌", lastSeason: "지난 시즌" },
    income: "수입",
    expenditure: "지출",
    total: "합계",
    /** What the editor keeps where no row of the game is known yet. */
    unnamedItems: "기타 항목",
    /** The rows of the income and expenditure, by the key of `FinanceItem`. */
    financeItems: {
      gate_receipts: "입장권",
      season_tickets: "시즌권 판매",
      tv_revenue: "TV 중계권료",
      merchandising: "구단 판촉 상품",
      players_sold: "이적료 수입",
      prize_money: "상금",
      interest: "이자",
      sponsorship: "스폰서 계약",
      match_day_income: "경기일 수입",
      corporate_facilities: "공동 시설 수입",
      grants: "유소년 장려금",
      solidarity_payments: "연대 지불로 구단이 받은 수익",
      loan_income: "임대 수입",
      other_income: "기타",
      player_wages: "선수 급료",
      staff_wages: "스탭 급료",
      bonuses: "보너스",
      loyalty_bonuses: "로열티 보너스",
      transfer_expenditure: "이적 지출",
      tax: "세금",
      ground_maintenance: "구장 유지비",
      match_day_expenses: "경기일 지출",
      director_emoluments: "디렉터 수당",
      non_football_costs: "축구 외 비용",
      agent_fees: "에이전트 및 중개인 비용",
      youth_setup: "유소년 시설",
      scouting_costs: "스카우트 비용",
      travel_costs: "이동 비용",
      insurance: "보험",
      loan_fees: "임대료",
      other_expenditure: "기타",
    },
  },

  clubStaff: {
    loading: "스태프를 읽는 중…",
    empty: "게임이 이 구단의 스태프를 두지 않습니다. 이 세이브에서 플레이하지 않는 리그의 구단에는 스태프가 없습니다.",
    count: (total, staying) =>
      staying === 0 ? `스태프 ${format(total)}명` : `스태프 ${format(total)}명 · 나머지를 방출해도 ${format(staying)}명은 남습니다`,

    actionsLabel: "스태프 전체에 대한 작업",
    massEditTitle: "스태프 전체의 값을 변경합니다. 먼저 미리보기를 보여 줍니다",
    releaseAll: (count) => (count === 0 ? "스태프 전원 방출" : `스태프 전원 방출 (${format(count)}명)`),
    releaseAllTitle: "나와 이사진을 뺀 구단의 모든 스태프를 방출합니다. 먼저 확인을 받습니다",
    releaseNone: "이 구단에는 방출할 수 있는 스태프가 없습니다",
    hint: "나와 이사진을 뺀 모두가 곧바로 구단을 떠납니다. 변경 내역 화면에서도 되돌릴 수 있습니다.",
    released: (count) => `스태프 ${format(count)}명을 방출했습니다`,
    refused: (name, reason) => `${name}: ${reason}`,
    undo: "되돌리기",
    undoTitle: "방출한 스태프를 같은 계약으로 구단에 되돌립니다",

    tableLabel: "구단 스태프",
    openProfile: "프로필 열기",
    staysColumn: "잔류",
    stays: {
      you: "나",
      board: "이사진",
      player: "선수 겸직",
      held: "구단이 따로 보유",
      other: "방출할 수 없음",
    },

    title: "스태프 전원 방출",
    from: "구단",
    leaving: (count) => `${format(count)}명이 구단을 떠납니다`,
    staying: (count) => `${format(count)}명이 남습니다`,
    more: (count) => `외 ${format(count)}명`,
    doesHeading: "바뀌는 것",
    does: [
      "각자 곧바로 구단 스태프에서 빠지고 계약이 끝나, 게임의 소속 구단 없는 스태프처럼 무직이 됩니다",
      "누구에게도 돈이 지급되지 않습니다",
      "감독이나 풋볼 디렉터 자리는 비워 두어 구단이 채우게 합니다",
      "나, 이사진, 에디터가 방출할 수 없는 사람은 남습니다",
      "변경 내역에 기록되며, 되돌리기 한 번으로 모두 같은 계약으로 돌아옵니다",
    ],
    dialogHint: "'전원 방출'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    release: "전원 방출",
    releasing: "방출하는 중…",
    cancel: "취소",

    moveAll: "스태프 전원 이적",
    moveAllTitle: "나와 이사진을 뺀 구단의 모든 스태프를 다른 구단으로 이적시킵니다. 먼저 확인을 받습니다",
    moveNone: "이 구단에는 이적시킬 수 있는 스태프가 없습니다",
    moved: (count, club) => `스태프 ${format(count)}명이 ${club}에 합류했습니다`,
    undoMoveTitle: "이적한 스태프를 같은 계약으로 이 구단에 되돌립니다",
    moveTitle: "스태프 전원 이적",
    moveSearch: "스태프가 이적할 구단 검색",
    movePick: "스태프가 이적할 구단을 선택하세요.",
    movePlanning: "이적할 수 있는 사람을 확인하는 중…",
    movePlan: (count, club) => `${club}에 스태프 ${format(count)}명이 합류합니다`,
    moveNobody: (club) => `이 구단의 스태프 중 ${club}에 합류할 수 있는 사람이 없습니다.`,
    moveStays: {
      managerTaken: (club) => `${club}에 이미 감독이 있습니다`,
      directorTaken: (club) => `${club}에 이미 풋볼 디렉터가 있습니다`,
      yourClub: (club) => `내가 ${club} 구단을 맡고 있습니다`,
      other: "이적시킬 수 없음",
    },
    moveDoes: [
      "각자 새 구단에서 직책에 맞는 곳에 합류합니다. 의료진, 코치진, 스카우트진 중 하나입니다",
      "직책, 급여, 계약 만료일은 그대로이며, 각 계약 시작일은 게임 내 날짜가 됩니다",
      "감독이나 풋볼 디렉터는 새 구단의 그 자리가 비어 있을 때만 합류하며, 이쪽에서 빈 자리는 비워 두어 구단이 채우게 합니다",
      "나, 이사진, 에디터가 이적시킬 수 없는 사람은 남습니다",
      "변경 내역에 기록되며, 되돌리기 한 번으로 모두 이 구단으로 돌아옵니다",
    ],
    moveHint: "'전원 이적'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    move: "전원 이적",
    moving: "이적하는 중…",
  },

  clubList: {
    nav: "구단",
    count: (total) => entityCount("club", total),
    search: "이름 또는 UID로 구단 검색",
    summary: (total) => `${entityCount("club", total)} · 명성순`,
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "이 필터에 맞는 구단이 없습니다." : "구단을 찾지 못했습니다.";
      }
      return filtered ? `이 필터에서 “${query}”에 맞는 구단이 없습니다.` : `“${query}”에 맞는 구단이 없습니다.`;
    },
    women: "여자",
    columns: {
      name: "이름",
      nation: "국가",
      league: "리그",
      reputation: "명성",
      founded: "창단",
      uid: "UID",
    },
    filters: {
      kind: "표시할 구단",
      all: "모든 구단",
      men: "남자 구단",
      women: "여자 구단",
      nation: "국가",
      league: "리그",
      anyLeague: "모든 리그",
      leagueTitle: "1군이 이번 시즌에 뛰는 리그",
      reputation: "명성",
      reputationTitle: "게임에 저장된 값으로 0~10,000",
      minReputation: "최저 명성",
      maxReputation: "최고 명성",
    },
  },
  /** The Clubs tab's national teams: each nation's men's and women's team, its senior team's squad and reputation. */
  national: {
    /** The button of the Clubs tab's switch that lists them, and the palette's command to go there. */
    nav: "국가대표",
    switchLabel: "구단 또는 국가대표",
    search: "이름, 코드 또는 UID로 국가대표 검색",
    summary: (total) => `국가대표: ${format(total)} · 명성순`,
    /** The message under an empty table; `filtered` is whether a filter is in effect. */
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "이 필터에 맞는 국가대표가 없습니다." : "국가대표를 찾지 못했습니다.";
      }
      return filtered ? `이 필터에서 “${query}”에 맞는 국가대표가 없습니다.` : `“${query}”에 맞는 국가대표가 없습니다.`;
    },
    /** The small tag on a women's team. */
    women: "여자",
    columns: {
      name: "국가",
      code: "코드",
      reputation: "명성",
      players: "선수",
      uid: "UID",
    },
    filters: {
      /** The label of the select of which teams to show. */
      kind: "표시할 팀",
      all: "모든 팀",
      men: "남자 팀",
      women: "여자 팀",
    },
    /** In the header of a profile, by the name. */
    womensTeam: "여자 국가대표팀",
    mensTeam: "남자 국가대표팀",
    reputationShort: "명성",
    reputationTitle: "1군의 명성, 0~10,000",
    settings: {
      heading: "국가",
      note: "게임에서 읽은 값입니다. 경제 요인과 발전 상태는 국가에 속하므로 남자 국가대표팀과 여자 국가대표팀이 이를 함께 사용합니다.",
      gameImportance: {
        0: "설정되지 않음",
        1: "매우 중요",
        2: "중요",
        3: "별로 중요하지 않음",
        4: "중요하지 않음",
      } as Partial<Record<number, string>>,
      stateOfDevelopment: {
        0: "설정되지 않음",
        1: "선진국",
        2: "개발도상국",
        3: "저개발국",
      } as Partial<Record<number, string>>,
    },
    teamKinds: { 0: "1군", 9: "U-23", 10: "U-21", 18: "U-20", 11: "U-19", 12: "U-18" },
    teamType: (kind) => `유형 ${kind}`,
    teamsLabel: "이 나라의 팀",
    teamReputation: (team) => `명성 (${team})`,
    teamReputationTitle: "이 팀의 명성, 0~10,000",
    squadHeading: (team, count) => `${team}: 선수 ${format(count)}명`,
    squadLabel: (team) => `대표팀 선수: ${team}`,
    squadNote: "게임이 이 팀에 올려 둔 선수를 게임의 순서대로 보여 줍니다. 소집, 주장, 감독 계약은 여기서 편집하지 않습니다.",
    details: {
      nation: "국가",
      founded: "협회 창립",
      continent: "대륙",
      ranking: "세계 순위",
      rankingValue: (rank: number, points: string) => `${rank}위 · ${points}점`,
      staff: (count) => `협회 스태프 (${format(count)})`,
      noStaff: "협회 스태프가 없습니다.",
      job: "국가대표팀 직무",
      team: "팀",
      staffNote: "게임에서 읽은 것이며 여기서 편집하지 않습니다. 직무는 클럽이 아닌 국가대표팀에서의 직무입니다.",
    },
    actionsHint: "작업은 이 팀에 올라 있는 모든 선수에게 적용됩니다. 변경 내역 화면에서도 되돌릴 수 있습니다.",
    atItsBestTitle: "모두 치료·사기 진작·회복을 한 번에 실행합니다. '되돌리기' 한 번으로 취소합니다",
    noTeams: "게임에 이 대표팀의 팀이 없어서 보여 줄 선수단이나 명성이 없습니다.",
    reading: "선수단을 읽는 중…",
    noPlayers: "게임이 이 팀에 올려 둔 선수가 없습니다.",
    /** Where the tab cannot show national teams: why, for a version of the game the editor has not been checked with. */
    unavailableTitle: "이 게임 버전에서는 국가대표를 쓸 수 없습니다",
    unavailableBuild: "이 게임 버전이 국가대표를 어디에 두는지 아직 아무도 찾지 못해서, 에디터는 엉뚱한 메모리를 읽는 대신 아무것도 보여 주지 않습니다.",
    unavailableUnreadable: "에디터가 이 게임 버전에서 국가대표가 있을 것으로 예상한 곳을 살펴봤지만, 찾은 것이 게임의 데이터로 읽히지 않아 아무것도 보여 주지 않습니다.",
  },

  leaguePrizes: {
    title: "리그 상금",
    league: (league) => `${league}이(가) 이번 시즌 지급하는 금액`,
    reading: "게임에서 리그 상금을 읽는 중… 처음에는 30초 이상 걸릴 수 있습니다.",
    readAgain: "다시 읽기",
    readAgainTitle: "게임에서 금액을 다시 읽습니다. 그 사이 시작된 단계도 상금을 지급할 수 있습니다",
    paysNothing: "이 클럽의 리그는 이번 시즌 최종 순위별로도 경기당으로도 상금을 지급하지 않습니다.",
    stageStarted: "진행 중인 단계",
    stageFuture: "아직 시작하지 않은 단계",
    alike: (count) => `${format(count)}개 조 또는 단계에서 같은 금액`,
    byPosition: "최종 순위별",
    place: (place) => `${format(place)}위`,
    perMatch: "경기당",
    win: "승리당",
    draw: "무승부당",
    loss: "패배당",
    noList: "최종 순위별 상금이 없습니다.",
    noPerMatch: "경기당 상금이 없습니다.",
    note: "결승 승자와 패자 같은 토너먼트 라운드의 상금과 대회 참가 수당은 아직 읽지 않습니다.",
    unavailableBuild: "이 버전의 게임이 상금을 어디에 보관하는지 아직 아무도 확인하지 않았습니다. 잘못된 메모리를 읽지 않도록 에디터는 아무것도 표시하지 않습니다.",
    unavailableUnreadable: "에디터가 이 버전의 게임에서 상금이 있어야 할 곳을 찾았지만, 찾은 내용이 게임의 것으로 읽히지 않아 아무것도 표시하지 않습니다.",
    edit: "금액 변경",
    editTitle: "리그의 이 단계가 지급하는 금액을 참가하는 모든 클럽에 대해 변경합니다",
    save: "금액 저장",
    saving: "저장 중…",
    cancel: "취소",
    everyClub: (league) =>
      `${league}이(가) 참가하는 모든 클럽에 지급하는 금액이 바뀝니다. 이 클럽만이 아닙니다. 게임은 이를 저장 파일에 보관하지만 이번 시즌뿐입니다. 다음 시즌은 게임 자체의 금액으로 다시 설정합니다. 변경 내역의 되돌리기로 이전 금액을 되돌릴 수 있습니다.`,
    infoLabel: "상금 변경이 유지되는 기간",
    invalid: (most) => `0부터 ${most}까지의 정수 금액을 입력하세요.`,
    allNothing: "아무것도 지급하지 않는 단계는 더 이상 표시되지 않습니다. 최소 한 금액은 0보다 크게 두세요.",
    placeField: (place) => `리그 상금(${format(place)}위)`,
    changedIn: (league, groups) =>
      groups > 1 ? `${league}의 모든 클럽, ${format(groups)}개 조` : `${league}의 모든 클럽`,
  },

  sponsorships: {
    title: "스폰서 계약",
    reading: "구단의 스폰서 계약을 읽는 중…",
    none: "이 구단에는 스폰서 계약이 없습니다.",
    perSeason: "시즌당",
    total: "총액",
    term: "기간",
    years: (count) => `${format(count)}년`,
    unnamed: (kind) => `유형 ${format(kind)}`,
    unnamedTitle: "이 계약 유형은 아직 게임 화면의 이름과 맞춰 보지 않았습니다",
    ended: "종료",
    endedTitle: "게임 날짜 이전에 종료되어 게임의 스폰서 화면에는 더 이상 표시되지 않습니다",
    falls: (percent) => `강등 시 ${format(percent)}% 감소`,
    rises: (percent) => `1부 리그 승격 시 ${format(percent)}% 증가`,
    note: "읽기 전용입니다. 게임이 각 계약에 대해 보관하는 금액입니다. 게임의 스폰서 화면에는 종료되지 않은 계약이 표시됩니다.",
    unavailableBuild: "이 게임 버전이 스폰서 계약을 어디에 보관하는지 아직 확인되지 않아, 엉뚱한 메모리를 읽지 않도록 표시하지 않습니다.",
    unavailableUnreadable: "편집기는 이 게임 버전에서 예상되는 위치에서 스폰서 계약을 찾았지만, 찾은 내용이 게임의 데이터로 읽히지 않아 표시하지 않습니다.",
  },

  competitions: {
    substitutes: "교체",
    substitutesNote: "지금부터 리그 경기에 적용되며, 다음 시즌 단계는 게임 파일을 바탕으로 설정됩니다.",
    substitutesUnavailable: "교체 규칙을 읽을 수 없습니다.",
    substitutesMixed: "단계마다 교체 규칙이 다릅니다.",
    substitutesCounts: (n: string, u: string) => `벤치 ${n}명, 교체 ${u}명`,
    substitutesWindows: (w: string) => `, 교체 기회 ${w}회`,
    substitutesExtraTime: (e: string) => `, 연장전에서 ${e}명 추가`,
    nav: "대회",
    search: "이름, 국가 또는 UID로 대회 검색",
    summary: (total, shown) =>
      total > shown ? `대회 ${format(total)}개 중 ${format(shown)}개` : `대회 ${format(total)}개`,
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "이 국가에는 스쿼드 규칙이 있는 대회가 없습니다." : "스쿼드 규칙이 있는 대회를 찾지 못했습니다.";
      }
      return filtered ? `이 국가에서 “${query}”에 맞는 대회가 없습니다.` : `“${query}”에 맞는 대회가 없습니다.`;
    },
    reading: "게임에서 대회의 스쿼드 규칙을 읽는 중… 몇 초 걸립니다.",
    readAgain: "다시 읽기",
    readAgainTitle: "게임에서 규칙을 다시 읽습니다",
    listNote: "이 세이브에서 게임이 치르고 있는 대회만 표시됩니다.",
    unavailableTitle: "표시할 스쿼드 규칙이 없습니다",
    unavailableBuild: "이 게임 버전이 대회의 스쿼드 규칙을 어디에 보관하는지 아직 확인되지 않아, 엉뚱한 메모리를 읽지 않도록 표시하지 않습니다.",
    unavailableUnreadable: "에디터가 이 게임 버전에서 스쿼드 규칙이 있을 것으로 예상한 곳을 살펴봤지만, 찾은 내용이 게임의 데이터로 읽히지 않아 아무것도 표시하지 않습니다.",
    columns: {
      name: "대회",
      nation: "국가",
      level: "레벨",
      rules: "규칙",
      uid: "UID",
    },
    level: (level) => format(level),
    rulesCount: (current, next) =>
      next === null || next === current ? format(current) : `${format(current)} · ${format(next)}`,
    rulesCountTitle: "이번 시즌의 스쿼드 규칙 수. 다음 시즌의 수가 다르면 함께 표시됩니다",
    international: "국제",
    filters: {
      nation: "국가",
      allNations: "모든 국가",
    },
    title: "스쿼드 규칙",
    intro: "이 대회에서 스쿼드에 등록하거나 팀이 한 경기에 선택할 수 있는 특정 종류의 선수 수입니다. 누가 외국인 또는 홈그로운으로 인정되는지는 게임이 직접 정합니다.",
    seasons: { current: "이번 시즌", next: "다음 시즌" },
    began: (year) => `${year}년에 시작`,
    begins: (year) => `${year}년에 시작 예정`,
    noRules: "스쿼드 규칙이 없습니다.",
    noNext: "게임에 다음 시즌 규칙이 없습니다.",
    noneGiven: "게임이 이 대회에 스쿼드 규칙을 두지 않아서 여기서 바꿀 것이 없습니다.",
    ruleColumns: {
      rule: "규칙",
      where: "집계 대상",
      limit: "한도",
      value: "선수",
    },
    atMost: "최대",
    atLeast: "최소",
    scopes: {
      squad: "스쿼드",
      matchSquad: "경기 엔트리",
      eleven: "출전 11명",
      startingEleven: "선발 11명",
      bench: "벤치",
    },
    who: {
      squadSize: "스쿼드 선수",
      foreign: "외국인 선수",
      foreignExceptAsian: "외국인 선수(아시아 선수 제외)",
      foreignGoalkeepers: "외국인 골키퍼",
      nonEu: "비EU 선수",
      domestic: "자국 선수",
      domesticGoalkeepers: "자국 골키퍼",
      goalkeepers: "골키퍼",
      outfield: "필드 플레이어",
      nonHomegrown: "홈그로운이 아닌 선수",
      youthContract: "유스 계약 선수",
      fullTime: "풀타임 계약 선수",
      amateur: "아마추어 선수",
      youthOrAmateur: "유스 또는 아마추어 선수",
      trialists: "테스트 선수",
      loans: "임대 선수",
      internationals: "국가대표 선수",
      otherTeam: "다른 팀에 등록된 선수",
      firstTeam: "1군에 등록된 선수",
      over: (age) => `${format(age)}세 초과 선수`,
      under: (age) => `${format(age)}세 미만 선수`,
      domesticUnder: (age) => `${format(age)}세 미만 자국 선수`,
      foreignOver: (age) => `${format(age)}세 초과 외국인 선수`,
      goalkeepersOver: (age) => `${format(age)}세 초과 골키퍼`,
      outfieldOver: (age) => `${format(age)}세 초과 필드 플레이어`,
      homegrown: (from, fromAge, toAge) => {
        const ages = `${format(fromAge)}–${format(toAge)}세에 육성`;
        if (from === "club") {
          return `구단 육성 선수(${ages})`;
        }
        return from === "nation" ? `자국 육성 선수(${ages})` : `구단 또는 자국 육성 선수(${ages})`;
      },
      homegrownUnder: (age, fromAge, toAge) =>
        `${format(age)}세 미만 자국 육성 선수(${format(fromAge)}–${format(toAge)}세에 육성)`,
    },
    unnamedKind: (kind) => `종류 ${format(kind)} 규칙`,
    gameKey: (key) => `게임에서 이 규칙의 이름: ${key}`,
    teamsFrom: (competition) => `${competition} 소속 팀`,
    teamsFromUnknown: "다른 디비전의 팀",
    condition: (code) => `조건부(${code})`,
    conditionTitle: "게임이 자체 조건에 따라 이 규칙을 적용하지만, 에디터는 아직 그 조건을 설명하지 않습니다.",
    years: (from, to) => {
      if (from !== null && to !== null) {
        return from === to ? `${from}` : `${from}–${to}`;
      }
      return from !== null ? `${from}년부터` : `${to}년까지`;
    },
    yearsTitle: "국가의 규칙이 이 규칙을 적용하는 시즌, 시즌이 시작되는 연도 기준",
    leftAlone: "건드리지 않음",
    notSavedTitle: "저장 파일에 이런 규칙이 없어 변경해도 불러오면 사라지므로, 에디터는 이 규칙을 건드리지 않습니다",
    notACountTitle: "선수 수가 아니라 금액입니다. 에디터는 건드리지 않습니다.",
    noneChangeable: "이 규칙들은 시기와 관계없이 아직 변경할 수 없습니다. 에디터는 저장 파일이 보관하는 규칙에서도 같은 규칙을 찾은 경우에만 변경하는데(저장 파일을 불러와도 변경이 남도록), 이 대회의 규칙은 거기에서 찾지 못했습니다. 현재 여자 리그, 메이저 리그 사커, 일부 컵 대회가 이에 해당합니다.",
    unsavedNote: "게임은 이 대회의 규칙을 어떤 저장 파일에도 보관하지 않습니다. 저장 파일을 불러올 때마다, 그리고 새 시즌마다 게임이 직접 다시 만듭니다. 그래서 에디터가 여기서 바꾼 내용을 유지합니다. 실행 중인 게임에 기록하고, 이 커리어용으로 기억해 두었다가, 연결하거나 데이터를 다시 불러올 때마다 다시 기록합니다. 저장 파일을 불러온 뒤에는 변경 사항이 돌아오도록 에디터를 한 번 연결하세요(또는 데이터 다시 불러오기를 누르세요). 변경 내역의 되돌리기를 누르면 유지를 해제합니다.",
    heldTag: "유지 중",
    heldTitle: (original) =>
      `에디터가 이 수치를 유지하며 게임을 읽을 때마다 다시 기록합니다. 게임의 원래 값은 ${format(original)}입니다`,
    savedDiffers: (value) => `저장 파일의 규칙에는 ${format(value)}`,
    savedDiffersTitle: "게임은 목록에 따라 진행하며 불러올 때 저장 파일의 규칙으로 목록을 만듭니다. 여기서 변경하면 둘 다 설정됩니다",
    edit: "규칙 변경",
    editTitle: "이 대회의 스쿼드 규칙 수치를 변경합니다",
    save: "규칙 저장",
    saving: "저장하는 중…",
    cancel: "취소",
    invalid: (most) => `0부터 ${format(most)}까지의 정수를 입력하세요.`,
    shared: (names) => `이 규칙은 ${names}의 규칙이기도 합니다. 변경은 그쪽에도 적용됩니다.`,
    currentNote: (turn) =>
      `여기서 바꾼 내용은 이번 시즌이 끝날 때까지 적용됩니다${turn === null ? "" : ` (시즌은 ${turn}에 바뀝니다)`}. 게임은 변경 사항을 반영해 스쿼드를 바로 집계합니다. 게임 자체 화면에는 하루가 지나야 표시됩니다.`,
    nextNote: (turn) =>
      `여기서 바꾼 내용은 시즌이 바뀔 때${turn === null ? "" : `(${turn})`} 이번 시즌의 규칙이 되며, 더 뒤의 시즌에 대해 게임에 별도의 규칙이 없는 한 그 뒤 시즌에도 유지됩니다. 게임의 다음 시즌 페이지에는 바로 표시됩니다.`,
    lasts: "변경 사항은 게임이 따르는 목록과 저장 파일이 보관하는 국가의 규칙에 모두 기록되므로, 저장 파일을 불러와도 그대로 남아 있습니다. 이번 시즌 규칙의 변경은 시즌이 바뀌면 끝나고, 다음 시즌의 규칙이 그 자리를 대신합니다. 변경 내역의 되돌리기를 누르면 이전 수치로 돌아갑니다.",
    infoLabel: "스쿼드 규칙 변경이 유지되는 방식",
    ruleField: (season, rule) => `스쿼드 규칙, ${season}: ${rule}`,
    alsoFor: (count) =>
      count === 1 ? "같은 규칙을 쓰는 다른 대회 1곳에도 적용" : `같은 규칙을 쓰는 다른 대회 ${format(count)}곳에도 적용`,
  },
  app: {
    stage: "베타",
    settingsLabel: "설정",
    languageLabel: "언어",
    currencyLabel: "통화",
    wagesLabel: "급여",
    wagePeriods: {
      weekly: "주급",
      monthly: "월급",
      yearly: "연봉",
    },
    themeLabel: "테마",
    themeSystem: "시스템",
    themeLight: "라이트",
    themeDark: "다크",
    themeNavy: "네이비",
    themeBlack: "블랙",
    themeContrast: "고대비",
    settingsBack: "뒤로",

    noteEditable: "편집한 내용은 적용해야 게임에 반영됩니다. 먼저 세이브를 백업하세요.",
    noteReadOnly: "읽기 전용: Windows가 FMLibreEditor의 게임 쓰기를 허용하지 않았습니다.",
    noteUnknownBuild: "읽기 전용: FMLibreEditor가 아직 확인하지 않은 게임 버전입니다.",
    noteNotConnected: "편집하고 적용하기 전까지 게임은 아무것도 바뀌지 않습니다.",

    notConnected: "연결되지 않음",
    connected: "연결됨",
    previewTag: "브라우저 미리보기 · 샘플 데이터",
    noDate: "게임 내 날짜 없음",
    noDateTitle: "게임 내 날짜를 읽지 못해 나이가 표시되지 않고 나이 필터로 아무도 찾을 수 없습니다. 업데이트를 확인하세요.",
    reload: "데이터 다시 불러오기",
    currentPerson: "현재 프로필",
    noCurrentPerson: "프로필을 확인할 수 없습니다. FM27에서 선수 또는 스태프 프로필을 열어 둔 채 다시 시도하세요.",
    refresh: "새로 고침",
    detecting: "풋볼 매니저를 찾는 중…",
    connecting: "선수, 스태프, 구단을 읽는 중…",
    reloading: "선수, 스태프, 구단을 다시 읽는 중…",

    /**
     * The notice under the masthead once the game has loaded a save, or gone back to its main menu, since the data was
     * read (`SaveChangedNotice`), beside a Reload data button.
     */
    saveChanged: {
      title: "게임의 세이브가 바뀌었습니다",
      text:
        "FMLibreEditor가 게임을 읽은 뒤 게임이 세이브를 불러왔거나 메인 메뉴로 돌아갔습니다. '데이터 다시 불러오기'를 " +
        "누를 때까지 게임에서 아무것도 바꾸지 않고 고정도 유지하지 않습니다. 지금 보이는 내용은 다른 세이브의 것일 수 " +
        "있습니다.",
    },

    refrozen: {
      title: "지난번 고정 항목을 다시 고정했습니다",
      waitingTitle: "고정했던 항목이 지금은 대기 중입니다",
      players: (names) => `능력치: ${names}`,
      staff: (names) => `스태프 능력치: ${names}`,
      clubs: (names) => `자금: ${names}`,
      fitness: (names) => `컨디션 및 경기력: ${names}`,
      positions: (names) => `포지션: ${names}`,
      stadiums: (names) => `경기장 이름: ${names}`,
      boosted: (names) => `경기용 강화: ${names}`,
      putBack: (names) => `강화 종료: ${names}`,
      development: (names) => `성장 속도: ${names}`,
      putBackTitle: "능력치가 원래대로 돌아왔습니다",
      more: (count) => `외 ${format(count)}개`,
      waiting: (count) =>
        `${format(count)}개 항목을 기억하고 있지만 지금은 고정하지 못했습니다. FMLibreEditor가 아직 이 게임 버전에 쓸 수 ` +
        "없습니다.",
      dismiss: "닫기",
    },

    boostInfo: {
      label: "경기용 강화는 어떻게 작동하나요?",
      note:
        "경기일 하루만을 위한 기능입니다. 팀의 경기가 있는 날 체크하면 게임 날짜가 바뀔 때까지 모든 능력치가 최고가 " +
        "되고, 그 뒤 원래대로 돌아갑니다. 그때까지 앱을 켜 두세요.",
    },

    freezeInfo: {
      label: "고정은 어떻게 작동하나요?",
      note:
        "고정은 게임을 영구적으로 바꾸지 않습니다. FMLibreEditor가 2초마다 게임이 깎은 값을 되돌려 놓습니다. 그래서 " +
        "앱이 열려 있고 연결된 동안에만 작동하며, 앱을 닫으면 게임이 값을 다시 바꿉니다. 앱은 이 세이브에서 고정한 " +
        "항목을 기억하고, 다음에 연결하면 다시 고정합니다.",
    },
    moreInfo: "자세한 정보",

    connect: {
      title: "풋볼 매니저 27에 연결",
      intro: "FMLibreEditor는 게임이 실행되는 동안 게임의 메모리를 읽습니다. 게임을 실행하고 세이브를 불러온 뒤 연결하세요.",
      notRunning: "풋볼 매니저 27이 실행되고 있지 않습니다.",
      openFailed: (error) => `게임을 열 수 없습니다: ${error}`,
      game: "게임",
      gameData: "게임 데이터",
      loaded: "불러옴",
      stillLoading: "아직 불러오는 중입니다. 메인 메뉴가 나올 때까지 기다리세요",
      process: "프로세스",
      pid: (pid) => `pid ${pid}`,
      several: "게임이 여러 개 실행 중입니다. 첫 번째 게임을 사용합니다.",
      button: "연결하고 선수, 스태프, 구단 읽기",

      bridge: {
        title: "브리지(macOS)",
        intro:
          "macOS는 어떤 앱도 다른 앱의 메모리에 들어가지 못하게 하므로, FM27이 직접 메모리를 넘겨줘야 합니다. FM27이 " +
          "FMLibreEditor의 브리지를 불러오면 그렇게 됩니다. 브리지는 게임의 어떤 것도 후킹하거나 바꾸지 않고 메모리를 이 " +
          "앱에만 넘겨주는 작은 라이브러리입니다. Steam의 시작 옵션으로 FM27이 브리지를 불러오게 합니다.",
        library: "브리지",
        installed: "설치됨",
        missing: "설치되지 않음",
        launchOption: "시작 옵션",
        set: "Steam에 설정됨",
        notSet: "설정되지 않음",
        ready: "설정이 끝났습니다. Steam에서 FM27을 실행하고(실행 중이면 종료한 뒤 다시 실행), 세이브를 불러온 뒤 연결하세요.",
        steamRunning:
          "Steam이 실행 중이며, 실행 중에는 Steam이 시작 옵션을 쥐고 있습니다. 시작 옵션을 자동으로 설정하려면 Steam을 " +
          "종료하거나, Steam에서 직접 입력하세요.",
        setUp: "브리지 설정",
        remove: "브리지 제거",
        manual: "또는 Steam에서 Football Manager 27을 우클릭 › 속성 › 일반 › 시작 옵션에 다음을 입력하세요:",
        copy: "복사",
        copied: "복사됨",
      },
    },
  },

  graphics: {
    reading: "그래픽 팩을 읽는 중…",
    summary: ({ clubLogos, flags, faces }) =>
      `그래픽: 구단 로고 ${format(clubLogos)}개 · 국기 ${format(flags)}개 · 얼굴 사진 ${format(faces)}개`,
    none: "그래픽 팩을 찾지 못했습니다",
    noneHint: "로고와 얼굴 사진 팩은 FM27 graphics 폴더에 넣습니다.",
    game: ({ clubLogos, flags, faces }) =>
      `게임 내장: 구단 로고 ${format(clubLogos)}개 · 국기 ${format(flags)}개 · 얼굴 사진 ${format(faces)}개`,
    gameHint: "팩에 이미지가 없으면 게임 자체의 이미지를 보여 줍니다. 게임에는 라이선스가 있는 리그의 이미지만 있습니다.",
  },

  compatibility: {
    unknownBuild: (game) => `FMLibreEditor가 아직 ${game}에서 확인되지 않았습니다`,
    unknownBuildText:
      "게임이 업데이트된 것으로 보입니다. FMLibreEditor가 게임 데이터를 찾아 검사했지만, 테스트하지 않은 버전에는 " +
      "허용하기 전까지 쓰지 않습니다. 보통 며칠 안에 새 FMLibreEditor가 나옵니다.",
    failedTitle: "게임 데이터 일부가 검사를 통과하지 못했습니다",
    reloadHint: "세이브를 불러오는 중이었다면 '데이터 다시 불러오기'로 다시 검사할 수 있습니다.",
    noDate: "게임 내 날짜가 검사를 통과하지 못해 나이를 표시하지 않습니다.",
    failed: (names) => `읽기 전용으로 둔 항목: ${names}.`,
    failedCheck: (name, fit, sampled) => `${name}(${format(sampled)}개 중 ${format(fit)}개 일치)`,
    join: (names) => names.join(", "),
    allow: "그래도 편집",
    allowTitle: "앱을 닫거나 다시 연결할 때까지 편집을 켭니다. 먼저 세이브를 백업하세요.",
  },

  diagnostics: {
    copy: "진단 정보 복사",
    copyTitle: "앱이 게임에서 찾은 내용을 버그 보고용으로 복사합니다. 이름이나 파일 경로는 들어 있지 않습니다",
    copied: "복사됨",
    failed: (reason) => `진단 정보를 복사하지 못했습니다: ${reason}`,
  },

  checks: {
    gameDate: "게임 내 날짜",
    players: "선수 정보",
    positions: "포지션",
    attributes: "능력치",
    personality: "성격",
    liveValues: "컨디션, 경기력, 피로도, 사기",
    contracts: "계약",
    teams: "팀",
    staff: "스태프",
    clubs: "구단",
    cohesion: "구단과의 결속력",
    tactics: "전술 숙련도",
  },

  update: {
    available: (version) => `${particle(`FMLibreEditor ${version}`, "을", "를")} 사용할 수 있습니다`,
    youHave: (version) => `현재 버전: ${version}.`,
    download: "다운로드",
    install: "업데이트",
    installTitle: "새 버전을 다운로드해 설치합니다. 앱이 닫혔다가 새 버전으로 다시 열립니다",
    preparing: "준비 중…",
    downloading: (percent) => (percent === null ? "다운로드 중…" : `다운로드 중… ${percent}%`),
    installing: "설치 중: FMLibreEditor가 닫혔다가 새 버전으로 다시 열립니다.",
    installFailed: (reason) => `업데이트할 수 없습니다: ${reason}. 대신 해당 페이지에서 다운로드하세요.`,
    notInstallable: "이 버전은 여기서 설치할 수 없습니다. 대신 해당 페이지에서 다운로드하세요.",
    later: "나중에",
    check: "업데이트 확인",
    checking: "업데이트 확인 중…",
    upToDate: "최신 버전을 사용 중입니다.",
    failed: "업데이트를 확인할 수 없습니다.",
  },

  star: {
    title: "FMLibreEditor가 마음에 드시나요?",
    text: "GitHub 스타는 더 많은 플레이어에게 알려지고 더 빠르게 발전하는 데 도움이 됩니다.",
    star: "GitHub에서 스타 주기",
    dismiss: "닫기",
  },

  edit: {
    unknownNation: "알 수 없는 국가",
    unknownCity: "알 수 없는 도시",
    edit: "편집",
    editTitle: "게임에서 이 프로필의 값을 변경합니다",
    startFailed: (reason) => `편집을 시작할 수 없습니다: ${reason}`,
    positionRating: (position) => `${position} 적응도`,
    was: (value) => `이전 값: ${value}`,
    invalid: (min, max) => `${min}에서 ${max} 사이의 정수를 입력하세요`,
    invalidDate: (from, to) => `${from}에서 ${to} 사이의 날짜를 입력하세요`,
    invalidMoney: (from, to) => `${from}에서 ${to} 사이의 금액을 정수로 입력하세요`,
    invalidPercentage: (from, to) => `${from}에서 ${to} 사이의 백분율을 정수로 입력하세요`,
    percent: "%",
    yes: "예",
    no: "아니요",
    none: "없음",

    // The footer
    footer: "편집 중",
    changes: changeCount,
    invalidCount: (count) => `잘못된 값 ${count}개`,
    review: "검토",
    reviewList: "적용할 변경 사항",
    discard: "변경 취소",
    apply: "적용",
    applying: "적용하는 중…",
    applyBlocked: "먼저 잘못된 값을 고치세요",
    done: "완료",
    confirmDiscard: (count) => `${changes(count)}을 취소할까요?`,
    keepEditing: "계속 편집",

    // After Apply
    applied: (count) => (count === 0 ? "적용한 변경 사항 없음" : `${changes(count)} 적용됨`),
    nothingToChange: "변경할 것이 없습니다. 게임에 이미 같은 값이 있습니다.",
    refused: (label, reason) => `${label}: ${reason}`,
    rereadFailed: (reason) => `값을 다시 읽을 수 없습니다: ${reason}`,
    dismiss: "닫기",
  },

  changes: {
    nav: "변경 내역",
    title: "변경 내역",
    hint:
      "최근 것부터 표시합니다. 앱은 커리어별로 변경 내역을 보관하므로 다시 시작해도 목록에 나타납니다. 변경은 게임에 기록한 값이 그대로 남아 있을 때만 되돌릴 수 있습니다.",
    /** Under the hint, when the list holds changes from earlier sessions: how many, and how many of them the game did not hold. */
    earlierNote: (count, missing) =>
      `이전 세션의 ${changeCount(count)}` + (missing > 0 ? `, 그중 ${format(missing)}건은 데이터를 읽을 때 게임에 없었습니다` : "") + ". 이적, 치료, 연결, 조항, 이름 변경은 되돌리기 없이 기록으로만 남습니다.",
    /** The small tag after the name of an earlier change, and its hover text. */
    earlierTag: "이전",
    earlierTitle: "앱이 마지막으로 연결되기 전에 기록되었으며, 이 커리어의 기록에 보관됩니다",
    /** Under the status of an earlier change: whether the game held its value when the data was last read. */
    inGame: "게임에 있음",
    inGameTitle: "데이터를 마지막으로 읽었을 때 게임에 이 값이 있었습니다",
    notInGame: "게임에 없음",
    notInGameTitle: "마지막으로 읽었을 때 게임에 없었습니다. 변경 후 저장하지 않았거나, 그 뒤 게임이 값을 바꾼 것입니다",
    /** In the place of Undo for an earlier change that cannot be undone from here, and its hover text. */
    historyOnly: "기록",
    historyOnlyTitle: "앱이 마지막으로 연결되기 전에 한 변경입니다. 되돌리려면 당시의 게임 메모리가 필요했습니다",
    /** Under a mass edit: how many of its earlier changes the game did not hold. */
    batchNotInGame: (count) => `${format(count)}건 게임에 없음`,
    /** Empties the list and the history of the career; the question that asks first, and its two answers. */
    clearHistory: "기록 지우기",
    clearHistoryTitle: "이 목록을 비우고 이 커리어의 기록을 잊습니다. 변경 사항은 게임에 남습니다",
    confirmClear: "이 커리어의 기록을 지울까요? 변경 사항은 게임에 남지만, 더 이상 여기서 되돌릴 수 없습니다.",
    keepHistory: "유지",
    clearConfirm: "지우기",
    continueHint: "변경은 게임이 한 번 진행된 뒤에 게임에 표시됩니다. 게임에서 '진행하기'를 누르세요.",
    swappedWith: (name) => `${name}와(과) 맞교환`,
    released: (name) => `${name} 방출됨`,
    fee: (amount) => `이적료 ${amount}`,
    arranged: (date) => `게임이 ${date}에 이동을 진행합니다`,
    arrangedLoan: (day, until) => `게임이 ${day}에 임대를 진행합니다 (${until}까지)`,
    optionRemoved: (amount) => `완전 영입 옵션(${amount}) 제거됨`,
    healed: (count) => `부상 ${format(count)}건 치료`,
    lifted: (count) => `출장 정지 ${format(count)}건 해제`,
    keptPlaying: (date) => (date === null ? "계속 선수 생활을 합니다" : `${date} 은퇴를 막음`),
    count: (total, undone) => {
      const count = changeCount(total);
      return undone === 0 ? count : `${count} · ${undone}건 되돌림`;
    },
    empty:
      "아직 변경 사항이 없습니다. 선수, 스태프, 구단을 열어 '편집'을 선택하거나 목록에서 '일괄 편집'을 사용하세요.",
    columns: {
      time: "시간",
      name: "이름",
      field: "항목",
      before: "이전",
      after: "이후",
      lasts: "유지",
      status: "상태",
    },
    kinds: { player: "선수", staff: "스태프", club: "구단", nationalTeam: "국가대표", competition: "대회" },
    stored: (change) => `저장된 값 ${change}`,
    undone: (time) => `${time}에 되돌림`,
    undo: "되돌리기",
    undoTitle: (label) => `${label}의 이전 값을 게임에 다시 씁니다`,
    batch: "일괄 편집",
    batchCount: (total, remaining) =>
      remaining === 0
        ? `${changeCount(total)} · 모두 되돌림`
        : `${changeCount(total)} · ${format(remaining)}건 되돌리지 않음`,
    showChanges: "변경 사항 보기",
    hideChanges: "변경 사항 숨기기",
    undoBatch: "일괄 편집 되돌리기",
    undoBatchTitle: (remaining) =>
      `이 일괄 편집의 이전 값을 게임에 다시 씁니다(${format(remaining)}건이 아직 적용된 상태)`,

    pages: "목록 페이지",
    batchPages: "이 일괄 편집의 변경 사항 페이지",
    previous: "이전",
    next: "다음",
    range: (first, last, total) => `${format(total)}건 중 ${format(first)}–${format(last)}`,

    // Search and filters
    /** The search box: what it looks through. Its name for assistive technology is the same. */
    searchPlaceholder: "이름, UID, 항목, 구단, 메모로 변경 사항 검색",
    /** The name of the three buttons that choose which sessions' changes are listed, for assistive technology. */
    sessionGroup: "세션",
    sessions: { all: "전체", this: "이번 세션", earlier: "이전 세션" },
    /** The check boxes: only changes still in place, and only earlier ones the game did not hold; their hover text. */
    notUndone: "되돌리지 않음",
    notUndoneTitle: "아직 적용 중인 변경 사항만",
    notInGameFilterTitle: "데이터를 마지막으로 읽었을 때 게임에 없던 이전 변경 사항만",
    /** Takes the search text and every choice away. */
    clearFilter: "필터 해제",
    /** The line beside the title while a search or a filter is on: `matching` of the `total` changes, `undone` of those undone. */
    filteredCount: (matching, total, undone) => {
      const count = `${changes(total)} 중 ${format(matching)}건`;
      return undone === 0 ? count : `${count} · ${format(undone)}건 되돌림`;
    },
    /** Under a mass edit while a search or a filter is on: how many of its changes they leave. */
    batchMatching: (matching, total) => `${format(total)}건 중 ${format(matching)}건 일치`,
    /** In the place of the list when the search and the filters leave no change. */
    noMatches: "검색과 필터에 맞는 변경 사항이 없습니다.",

    lasting: { save: "세이브에 유지", season: "이번 시즌", open: "열려 있는 동안" },
    lastingTitle: {
      save: "게임이 저장하면 유지됩니다.",
      season: "게임이 다음 시즌을 준비할 때까지입니다.",
      open: "게임은 세이브를 불러올 때 자기 값으로 되돌립니다. 앱은 연결된 동안 이 값을 다시 씁니다.",
    },
    addNote: "메모 추가",
    editNote: "메모 편집",
    pickAll: "보이는 변경 사항 모두 선택",
    pickChange: "이 변경 사항 선택",
    picked: (count: number) => `${format(count)}건 선택됨`,
    undoPicked: "선택한 항목 되돌리기",
    clearPicked: "선택 해제",
    redo: "다시 실행",
    redoTitle: "값을 새 변경 사항으로 다시 씁니다.",
    mark: "책갈피",
    markPlaceholder: "책갈피 이름",
    addMark: "추가",
    saveTemplate: "템플릿으로 저장",
    saveTemplateTitle: (menu: string) => `이 값들을 저장해 프로필의 ${menu}에서 다른 대상에 쓸 수 있습니다.`,
    templatePlaceholder: "템플릿 이름",
    saveTemplateButton: "저장",
    templateSaved: (name: string) => `"${name}"(으)로 저장했습니다`,
    markSince: (count: number) => `이후 ${changes(count)}`,
    undoSince: "이후 되돌리기",
    undoSinceTitle: "이 책갈피 이후 에디터가 쓴 것을 되돌립니다. 그동안 게임이 한 일은 남습니다.",
    removeMark: "책갈피 삭제",
    undoUntilLoad: "게임이 세이브를 불러오거나 앱을 닫기 전까지 되돌릴 수 있습니다.",
    undoUntilMove: "다음 날 게임이 실행하기 전까지 되돌릴 수 있습니다.",
  },

  export: {
    button: "내보내기",
    buttonTitle: {
      player: "목록에 표시된 선수를 CSV 또는 JSON 파일로 저장합니다",
      staff: "목록에 표시된 스태프를 CSV 또는 JSON 파일로 저장합니다",
      club: "목록에 표시된 구단을 CSV 또는 JSON 파일로 저장합니다",
    },
    title: { player: "선수 내보내기", staff: "스태프 내보내기", club: "구단 내보내기" },
    scope: (entity, count) =>
      count === 0
        ? `검색과 필터에 맞는 ${particle(nouns[entity].noun, "이", "가")} 없습니다.`
        : `${entityCount(entity, count)}: 목록의 검색과 필터로 선택된 항목을 목록 순서대로 내보냅니다.`,
    formatLabel: "형식",
    formats: {
      csv: "CSV, 쉼표로 구분",
      csvSemicolon: "CSV, 세미콜론으로 구분",
      json: "JSON",
    },
    formatHints: {
      csv: "대부분의 스프레드시트와 스크립트용",
      csvSemicolon: "소수점을 쉼표로 쓰는 Excel용: 터키어, 스페인어, 독일어 Excel 등",
      json: {
        player: "스크립트용: 포지션, 능력치, 성격을 각각 별도의 객체로 담습니다",
        staff: "스크립트용: 능력치, 성격, 계약을 각각 별도의 객체로 담습니다",
        club: "스크립트용: 서포터, 시설, 경기장, 재정을 각각 별도의 객체로 담습니다",
      },
    },
    contents: {
      player:
        "각 선수의 능력, 포지션과 포지션 적응도, 1–20 기준의 능력치(숨겨진 능력치 포함), 성격, 명성, A매치 출장, " +
        "조항을 포함한 계약을 게임 내 날짜와 함께 담습니다. 구단과 구단 UID, 여자 선수인지와 생성된 선수인지, " +
        "임대 중인 선수는 원소속 구단과 임대 마지막 날도 담습니다. 금액은 게임이 보관하는 대로 파운드입니다. " +
        "게임은 아무것도 바뀌지 않습니다.",
      staff:
        "각 스태프의 직책과 소속 구단, 능력, 1–20 기준의 능력치, 성격, 명성, 계약(급여와 날짜)을 게임 내 날짜와 함께 " +
        "담습니다. 금액은 게임이 보관하는 대로 파운드입니다. 게임은 아무것도 바뀌지 않습니다.",
      club:
        "각 구단의 국가, 리그, 명성, 창단 연도, 시즌권, 소셜 미디어 팔로워, 서포터 구성과 성향, 시설, 경기장, 재정(보유 금액, 이적 " +
        "예산, 주간 급료 지출과 급료 예산, 입장권 가격)을 게임 내 날짜와 함께 담습니다. FM은 플레이 중인 리그의 구단에 " +
        "대해서만 재정을 보관합니다. 금액은 게임이 보관하는 대로 파운드입니다. 게임은 아무것도 바뀌지 않습니다.",
    },
    export: "내보내기",
    exporting: "내보내는 중…",
    done: (entity, count, file) => `${entityCount(entity, count)}을(를) ${file}에 내보냈습니다`,
    folder: (folder) => `위치: ${folder}`,
    skipped: (entity, count) => `${entityCount(entity, count)}은(는) 읽는 동안 게임에서 값이 바뀌어 제외했습니다.`,
    open: "열기",
    openTitle: "시스템의 기본 앱으로 파일을 엽니다",
    show: "폴더에서 보기",
    showTitle: "파일이 있는 폴더에서 파일을 표시합니다",
    close: "닫기",

    /** The export of "My club": the players of the shown team, or of all of the club's teams. */
    squad: {
      buttonTitle: "구단의 선수를 CSV 또는 JSON 파일로 저장합니다",
      choiceLabel: "팀",
      allTeams: "구단의 모든 팀",
      teamScope: (count: number) =>
        count === 0 ? "이 팀에는 선수가 없습니다." : `${entityCount("player", count)}: 표시 중인 팀의 모든 선수를 능력이 높은 순으로 내보냅니다.`,
      allScope: (count: number) =>
        count === 0 ? "구단의 팀에는 선수가 없습니다." : `${entityCount("player", count)}: 구단 모든 팀의 선수를 중복 없이 능력이 높은 순으로 내보냅니다.`,
    },

    /** The export of the Changes view: a CSV file of the changes its search and filters show. */
    changes: {
      buttonTitle: "목록에 표시된 변경 사항을 CSV 파일로 저장합니다",
      title: "변경 사항 내보내기",
      /** What the export covers: everything the list's search and filters select, or, with none on, the whole history. */
      scope: (count, filtering) =>
        count === 0
          ? "검색과 필터에 맞는 변경 사항이 없습니다."
          : filtering
            ? `${changes(count)}: 검색과 필터로 선택된 항목을 최신순으로 내보냅니다.`
            : `${changes(count)}: 이 커리어의 전체 기록을 최신순으로 내보냅니다.`,
      contents:
        "각 변경 사항의 시각(현지 시간, UTC와의 차이 포함), 이름과 UID, 항목, 게임이 저장하는 형태와 여기에 표시되는 " +
        "형태의 이전 값과 새 값, 목록이 아래에 보여 주는 설명, 속해 있던 일괄 편집, 되돌린 시각, 이전 세션의 " +
        "변경인지와 게임에 있는지 여부가 담깁니다. 게임에는 아무것도 바뀌지 않습니다.",
      done: (count, file) => `${changes(count)}을 ${file}에 내보냈습니다`,
    },
  },

  massEdit: {
    button: "일괄 편집",
    buttonTitle: "목록에 표시된 모든 항목의 값을 변경합니다. 먼저 미리보기를 보여 줍니다",
    title: {
      player: "선수 일괄 편집",
      staff: "스태프 일괄 편집",
      club: "구단 일괄 편집",
    },

    // What it applies to
    scope: (entity, total) => `지금 목록에 표시된 ${entityCount(entity, total)} (검색 및 필터 기준)`,
    scopeAll: (shown) => `화면에 보이는 처음 ${format(shown)}줄만이 아니라 조건에 맞는 전체입니다.`,
    scopeClub: (entity, total, club) => `${club}의 ${entityCount(entity, total)}`,
    scopeNone: (entity) =>
      `검색과 필터에 맞는 ${particle(nouns[entity].noun, "이", "가")} 없어 변경할 것이 없습니다.`,
    scopeTooMany: (entity, total, limit) =>
      `목록에 표시된 ${entityCount(entity, total)}은(는) 일괄 편집 한 번에 처리할 수 있는 수(${format(limit)})보다 ` +
      "많습니다. 먼저 검색이나 필터로 범위를 좁히세요.",
    loadingFields: "항목을 읽는 중…",
    fieldsFailed: (reason) => `항목을 읽을 수 없습니다: ${reason}`,
    applyTo: "적용 대상",
    targetPicked: (count) => `선택한 행 (${format(count)})`,
    targetView: (count) => `보이는 행 (${format(count)})`,
    targetAll: (count) => `조건에 맞는 전체 (${format(count)})`,
    scopePicked: (entity, total) => `목록에서 선택한 ${entityCount(entity, total)}`,
    scopeView: (entity, total) => `목록에 보이는 ${entityCount(entity, total)}`,

    // The fields to change
    groups: {
      ability: "능력",
      technical: "기술 능력치",
      mental: "정신 능력치",
      physical: "신체 능력치",
      goalkeeping: "골키퍼 능력치",
      hidden: "숨겨진 능력치",
      feet: "발",
      coaching: "코칭 능력치",
      knowledge: "지식 능력치",
      medical: "의료 능력치",
      positions: "포지션",
      personality: "성격",
      reputation: "명성",
      international: "국가대표",
      contract: "계약",
      facilities: "시설",
      finances: "재정",
      stadium: "경기장",
      traits: "특성",
      health: "의료",
      other: "기타",
    },
    fieldsLabel: "변경할 항목",
    row: (position) => `변경 ${position}`,
    field: "항목",
    operation: "작업",
    operations: { set: "값으로 설정", add: "더하기", scale: "%로 조정", addYears: "햇수 더하기" },
    values: { set: "값", add: "더할 값", scale: "퍼센트", addYears: "햇수" },
    addTitle: "표시된 값 그대로 모든 값에 더합니다. 음수를 넣으면 뺍니다",
    addPointsTitle: "모든 값에 퍼센트포인트를 더합니다(70%에 10을 더하면 80%). 음수를 넣으면 뺍니다",
    rangeHint: (min, max) => `${format(min)}–${format(max)}`,
    amountHint: (max) => `±${format(max)}`,
    ofCurrent: "현재 값의 %",
    percentTitle: "현재 값에 대한 퍼센트입니다. 100은 그대로, 110은 10분의 1만큼 올리고, 50은 절반으로 줄입니다",
    addYearsTitle: "각 날짜에 더할 햇수입니다. 음수를 넣으면 앞당기며, 2월 29일은 2월 28일이 될 수 있습니다",
    years: "년",
    invalidAdd: (min, max) => `${format(min)}에서 ${format(max)} 사이의 정수를 입력하세요`,
    invalidPercent: (min, max) => `${min}에서 ${max} 사이의 퍼센트를 정수로 입력하세요`,
    invalidYears: (min: number, max: number) => `${format(min)}에서 ${format(max)} 사이의 햇수를 정수로 입력하세요`,
    dateSetOnly: "날짜는 직접 지정하거나 햇수를 더하는 것만 할 수 있습니다",
    yearsDateOnly: "햇수는 날짜에만 더할 수 있습니다",
    addField: "항목 추가",
    addFieldFull: (max) => `일괄 편집 한 번에 항목을 ${max}개까지 변경할 수 있습니다`,
    remove: "이 항목 제거",
    removeLast: "일괄 편집에는 항목이 하나 이상 있어야 합니다",

    // The preview
    preview: "미리보기",
    previewing: "미리보기를 만드는 중…",
    previewBlocked: "미리보기를 하려면 모든 항목에 올바른 값을 채우세요",
    summary: (entity, preview) =>
      [
        preview.changes === 0
          ? "변경 사항 없음"
          : `${entityCount(entity, preview.targets)} 중 ${format(preview.targets - preview.unchanged)}` +
            `${nouns[entity].counter}에 ${changes(preview.changes)}`,
        preview.unchanged > 0 &&
          `${particle(`${format(preview.unchanged)}${nouns[entity].counter}`, "은", "는")} 이미 같은 값`,
        preview.skippedCount > 0 && valuesLeftAlone(preview.skippedCount),
      ]
        .filter(Boolean)
        .join(" · "),
    tableLabel: "일괄 편집이 만들 변경 사항",
    columns: { name: "이름", field: "항목", change: "변경", reason: "사유" },
    more: (count) => `외 ${format(count)}건`,
    skippedHeading: valuesLeftAlone,
    skippedLabel: "일괄 편집이 그대로 두는 값",

    // Apply and undo
    apply: "적용",
    applying: "적용하는 중…",
    applyTitle: (count) => `${changes(count)}을 게임에 씁니다`,
    applyFirst: "먼저 일괄 편집을 미리보기하세요",
    applyNothing: "미리보기에 기록할 변경 사항이 없습니다",
    hint: "적용하기 전까지 게임은 아무것도 바뀌지 않습니다.",
    applied: (count) => (count === 0 ? "기록한 변경 사항이 없습니다" : `${changes(count)} 적용됨`),
    failure: (name, label, reason) => `${name} · ${label}: ${reason}`,
    undo: "이 일괄 편집 되돌리기",
    undoing: "되돌리는 중…",
    undoTitle: "이 일괄 편집의 이전 값을 게임에 다시 씁니다",
    undone: (count) => (count === 0 ? "되돌린 내용이 없습니다" : `${changes(count)} 되돌림`),
    undoFailure: (who, reason) => `${who}: ${reason}`,
    changeNumber: (id) => `변경 ${id}`,
    close: "닫기",
  },

  comparison: {
    compare: "비교",
    add: "비교에 추가",
    remove: "비교에서 제거",
    full: (max) => `비교에는 선수를 ${max}명까지 넣을 수 있습니다. 이 선수를 추가하려면 한 명을 제거하세요.`,

    // The tray under the player list
    trayLabel: "비교할 선수",
    removePlayer: (name) => `비교에서 제거: ${name}`,
    clear: "지우기",
    open: (count) => `비교 (${count})`,

    // The dialog
    title: "비교",
    hint: "각 줄에서 가장 좋은 값을 강조합니다. 가장 높은 값이며, 낮을수록 좋은 항목은 가장 낮은 값입니다.",
    tooFew: "비교하려면 선수를 두 명 이상 추가하세요.",
    pick: "비교할 선수 선택",
    pickHint: (max) => `선수를 검색해 선택하세요. 최대 ${max}명까지 나란히 비교합니다.`,
    loading: "선수를 불러오는 중…",
    tableLabel: "비교하는 선수들의 값",
    highest: "최고",
    lowest: "최저",
    profile: "프로필",
    close: "닫기",
  },

  move: {
    button: "이적",
    buttonTitle: "게임에서 이 선수를 다른 구단으로 이적시킵니다. 원하면 이적료도 정할 수 있습니다",

    // The dialog
    title: "이적",
    from: "출발",
    to: "도착",

    modeLabel: "이적, 임대, 바로 이동 또는 맞교환",
    modeMove: "바로 이동",
    modeSwap: "선수와 맞교환",
    modeArrange: "이적",
    arrangeNote:
      "게임이 자체 이적과 똑같이 다음 날 이적을 진행합니다. 선수 이력에는 이번 시즌 경기가 이전 구단 소속으로 남고, " +
      "새 구단이 이적료와 함께 기록되며, 이적료는 게임이 지불합니다.",
    moveNote:
      "에디터가 선수를 즉시 이동시킵니다. 게임의 이력에는 기록되지 않습니다. 이번 시즌은 새 구단 소속으로 표시되고 " +
      "이적료는 없습니다.",
    arrangeUnavailable:
      "이 게임 버전이나 이 시스템에서는 에디터가 게임이 진행할 이적을 예약할 수 없습니다. '바로 이동'은 선수를 " +
      "즉시 이동시킵니다.",
    arrangeChecking: "이적을 확인하는 중… 처음에는 게임의 이적 정보를 찾는 데 몇 초 걸립니다.",
    movesOn: (date) => `게임이 ${date}에 이동을 진행합니다`,
    sellOn: "재이적시 일부 지급",
    sellOnTip: "선수가 다시 이적하면 기존 구단이 이적료의 이 비율만큼 받습니다.",
    sellOnSummary: (percent: number) => `${percent}%를 재이적 시 지급`,
    sellOnInvalid: "1~50 사이의 비율을 입력하세요.",
    profitShare: "재이적시 수익 일부 지급",
    profitShareTip: "다음 이적료가 이번 이적료를 넘으면 기존 구단은 그 차액의 이 비율만큼 받습니다.",
    profitShareSummary: (percent: number) => `재이적 수익의 ${percent}%`,
    profitShareInvalid: "수익 배분 비율은 1~50%로 입력하세요.",
    oneShare: "게임은 두 몫 중 하나만 지급합니다. 이 칸을 쓰려면 다른 칸을 비우세요.",
    arrangeFee: (amount) => `이적료 ${amount}, 당일 게임이 지불`,
    arrangeContract: (wage, expires) => `계약: ${wage}, ${expires}까지`,
    arrangeDoes: [
      "지금 예약됩니다. 게임 안에서 다음 날이 되면 게임이 이동을 진행합니다",
      "이력에는 이번 시즌 경기가 이전 구단 소속으로 남고, 새 구단이 이적료와 함께 기록됩니다",
      "이적료는 게임 자체 이적과 마찬가지로 당일 게임이 지불합니다",
      "그날부터 새 구단과 계약합니다. 급여와 계약 종료일은 새 값을 입력하지 않으면 그대로입니다",
      "변경 내역에 기록되며, 당일까지는 되돌리기 한 번으로 취소할 수 있습니다",
    ],
    arrangeButton: "이적 예약",

    modeLoan: "임대",
    loanNote: "게임이 다음 날 자체 임대처럼 임대를 진행하며, 이후 선수는 원래 구단으로 돌아갑니다.",
    loanChecking: "임대를 확인하는 중…",
    loanOn: (date: string) => `게임이 ${date}에 임대를 진행합니다`,
    loanUntil: (date: string) => `임대는 ${date}까지입니다`,
    loanWage: (money: string, share: number) => `구단이 ${money} 지급 (급여의 ${format(share)}%)`,
    loanMonthlyFee: (money: string) => `월 임대료 ${money}`,
    loanOption: (money: string) => `완전 이적 옵션 ${money}`,
    loanThirdClub: (club: string, date: string) =>
      `${date}에 ${club}을(를) 떠났습니다. 이번 시즌 그곳에서 뛰었다면 이적 시장 기간의 세 번째 클럽 임대를 게임이 취소할 수 있습니다. ${club}(으)로 돌아가는 임대는 성사됩니다.`,
    loanDoes: [
      "지금 합의: 게임이 다음 날이 되면 임대를 진행합니다",
      "선수 기록에 임대가 남고, 마지막 날 다음 날 원래 구단으로 복귀합니다",
      "구단이 급여 분담분을 지급하며, 월 임대료를 정하면 함께 지급합니다",
      "옵션이 있으면 임대 종료 시 임대 구단이 그 금액으로 완전 영입할 수 있습니다",
    ],
    loanDoesHeading: "임대가 하는 일",
    loanHint: "'임대 예약'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    loanButton: "임대 예약",
    loanLastDay: "임대 마지막 날",
    loanLastDayHint: "다음 날 원래 구단으로 복귀합니다",
    loanShare: "급여 부담 비율",
    loanShareHint: "영입 구단이 내는 비율이며, 나머지는 원래 구단이 부담합니다",
    loanShareInvalid: "0에서 100 사이의 정수를 입력하세요",
    loanMonthly: "월 임대료",
    loanOptionFee: "완전 이적 옵션",
    loanOptionFeeHint: "임대가 끝나면 임대 구단이 이 금액으로 완전 영입할 수 있습니다. 비우면 없음",

    // Choosing the club
    searchLabel: "이적할 구단 검색",
    resultsLabel: "찾은 구단",
    searching: "구단을 검색하는 중…",
    searchFailed: (reason) => `구단을 검색할 수 없습니다: ${reason}`,
    more: (count) => `외 ${format(count)}개. 더 입력해 검색 범위를 좁히세요`,
    change: "다른 구단 선택",

    // The fee
    feeHeading: "이적료",
    fee: "이적료",
    feeHint: "자유 이적이면 비워 두세요",
    feeInvalid: (max) => `0에서 ${max} 사이의 금액을 정수로 입력하세요`,
    pays: (club, fee, balance, budget) =>
      `${club}: ${fee} 지급 · 보유 금액 ${balance}${budget === null ? "" : `, 이적 예산 ${budget}`}`,
    receives: (club, fee, balance) => `${club}: ${fee} 수령 · 보유 금액 ${balance}`,
    noFinances: (club) => `${club}: 게임에 재정 정보가 없어 자금은 그대로입니다`,

    // The contract
    wageInvalid: "0 이상의 금액을 정수로 입력하세요",
    expiresInvalid: "날짜를 입력하세요",

    // What the dialog says about the move itself
    chooseClub: "선수를 이적시킬 구단을 선택하세요.",
    fixTerms: "먼저 이적료나 계약 값을 고치세요.",
    checking: "이적을 확인하는 중…",
    route: (from, to) => `${from} → ${to}`,
    doesHeading: "이적으로 바뀌는 것",
    does: [
      "새 구단의 1군에 합류합니다",
      "계약 시작일은 게임 내 날짜가 되고, 등번호는 비워집니다",
      "이적 명단과 임대 명단에서 빠집니다",
      "급여와 계약 만료일은 새로 정한 경우에만 바뀝니다",
      "이적료는 영입 구단의 보유 금액과 이적 예산에서 빠져 판매 구단의 보유 금액에 더해집니다",
      "이전 구단에서 맡던 주장직은 비워 둡니다",
      "게임의 이적 기록에는 아직 표시되지 않습니다",
      "변경 내역에 기록되며, 되돌리기 한 번으로 이적과 이적료를 모두 되돌립니다",
    ],

    // A club whose squad list is full
    noRoom: (club) => `${club}의 선수단에 자리가 없습니다.`,
    noRoomInfoLabel: "왜 그런가요?",
    noRoomInfo:
      "에디터는 가능한 경우 꽉 찬 선수단 명단을 늘리지만, 이 명단은 늘릴 수 없습니다. 자리를 만들려면 선수 한 명이 " +
      "떠나야 합니다.",
    noRoomNeed: (player, club) => `${player}이(가) 합류하려면 ${club}에서 선수 한 명이 떠나야 합니다.`,
    releaseChoice: "방출:",
    releasePickLabel: "방출할 선수",
    releaseOutcome: "→ 자유 계약 선수가 됩니다",
    injuredTag: "부상",
    captainTag: "주장",
    swapChoice: "맞교환으로 전환:",
    swapChoiceOutcome: (club) => `이 선수가 ${club}(으)로 갑니다`,
    moveAndRelease: (name) => `이적시키고 ${name} 방출`,
    makeRoomDoes: [
      "방출되는 선수의 자리를 대신해 새 구단의 1군에 합류합니다",
      "방출되는 선수는 그 구단의 모든 팀에서 빠지고 계약이 끝나 자유 계약 선수가 됩니다",
      "계약 시작일은 게임 내 날짜가 되고, 등번호는 비워집니다",
      "이적 명단과 임대 명단에서 빠집니다",
      "급여와 계약 만료일은 새로 정한 경우에만 바뀝니다",
      "이적료는 영입 구단의 보유 금액과 이적 예산에서 빠져 판매 구단의 보유 금액에 더해집니다",
      "두 선수가 떠나는 구단에서 맡던 주장직은 비워 둡니다",
      "게임의 이적 기록에는 아직 표시되지 않습니다",
      "변경 내역에 하나의 변경으로 기록되며, 되돌리기 한 번으로 이적, 방출, 이적료를 모두 되돌립니다",
    ],

    // Swapping with a player of the club instead
    swapTitle: "선수와 맞교환",
    swapWith: "맞교환 상대",
    playerSearchLabel: "맞교환할 선수 검색",
    playerSearch: "이 구단의 선수를 이름으로 검색",
    playersLabel: "찾은 선수",
    playersSearching: "선수를 검색하는 중…",
    playersSearchFailed: (reason) => `선수를 검색할 수 없습니다: ${reason}`,
    playersEmpty: (query) =>
      query === "" ? "이 구단에는 선수가 없습니다." : `이 구단에는 “${query}”에 맞는 선수가 없습니다.`,
    changePlayer: "다른 선수 선택",

    // What the dialog says about the swap
    swapContract: "두 선수 모두 자신의 계약을 유지합니다. 급여와 계약 만료일은 바뀌지 않습니다.",
    staffButtonTitle: "게임에서 이 스태프를 다른 구단으로 옮깁니다",
    staffChooseClub: "이 스태프를 옮길 구단을 선택하세요.",
    staffContract: "직책, 급여, 계약 만료일을 유지합니다. 계약 시작일은 게임 내 날짜가 됩니다.",
    staffJob: "직책",
    staffJobChoose: "직책 선택…",
    staffJobKept: (job) => `${job} (유지)`,
    staffNewJob: "새 직책을 맡고 급여와 계약 만료일은 유지합니다. 계약 시작일은 게임 내 날짜가 됩니다.",
    staffDoes: [
      "새 구단에서 직책에 맞는 곳에 합류합니다. 의료진, 코치진, 스카우트진에 들어가거나 풋볼 디렉터 또는 감독이 되며, " +
        "이미 그 자리가 찬 구단으로는 갈 수 없습니다",
      "급여와 계약 만료일은 그대로이며, 계약 시작일은 게임 내 날짜가 됩니다",
      "팀을 떠나는 감독의 자리는 비워 두어 구단이 채우게 합니다. 이사진은 게임에 맡깁니다",
      "변경 내역에 기록되며, 거기서 되돌릴 수 있습니다",
    ],
    staffSignButtonTitle: "소속 구단이 없는 이 스태프를 게임 안의 구단과 계약시킵니다",
    staffSignTitle: "스태프 영입",
    staffSignChooseClub: "이 스태프를 영입할 구단을 선택하세요.",
    staffSignChooseJob: "구단에서 맡을 직책을 선택하세요.",
    staffSignTerms:
      "비워 두면 그 구단에서 직책이 가장 비슷한 스태프의 급여와 다음 시즌 종료까지의 계약으로 정해집니다.",
    staffSignRoute: (to) => `소속 없음 → ${to}`,
    staffSignContract: (wage, expires) => `새 계약: ${wage}, ${expires}까지`,
    staffSignDoes: [
      "구단에서 직책에 맞는 곳에 합류합니다. 해당 부서에 들어가며(꽉 찼으면 늘립니다), 풋볼 디렉터나 감독은 그 자리가 " +
        "비어 있을 때만 맡습니다",
      "게임 내 날짜부터 시작하는 새 계약을, 게임이 직접 만들 때처럼 게임의 빈 계약 자리 중 하나에 만듭니다",
      "그 구단에서 같은 직책(없으면 같은 부서, 그것도 없으면 아무 스태프) 중 능력이 가장 비슷한 스태프의 계약을 " +
        "본보기로 삼습니다",
      "입력한 급여와 계약 만료일, 또는 본보기 계약의 급여와 다음 시즌 종료일이 적용됩니다. 조항이나 보너스는 없습니다",
      "변경 내역에 기록되며, 되돌리기 한 번으로 모두 되돌립니다",
    ],
    swapChooseClub: "맞교환할 선수의 구단을 선택하세요.",
    swapChoosePlayer: "맞교환할 선수를 선택하세요.",
    swapChecking: "맞교환을 확인하는 중…",
    swapRoute: (player, from, to, other) => `${player}: ${from} → ${to}\n${other}: ${to} → ${from}`,
    swapDoesHeading: "맞교환으로 바뀌는 것",
    swapDoes: [
      "두 선수가 각각 상대 구단의 1군에 합류합니다",
      "계약 시작일은 게임 내 날짜가 되고, 등번호는 비워집니다",
      "두 선수 모두 이적 명단과 임대 명단에서 빠집니다",
      "이전 구단에서 맡던 주장직은 비워 둡니다",
      "이적료는 오가지 않으며, 경력 기록은 갱신되지 않습니다",
      "변경 내역에 하나의 변경으로 기록되며, 되돌리면 두 이동이 모두 취소됩니다",
    ],

    // Signing a free agent
    signButtonTitle: "이 자유 계약 선수를 게임 안의 구단과 계약시킵니다",
    signTitle: "자유 계약 선수 영입",
    signChooseClub: "선수를 영입할 구단을 선택하세요.",
    signChecking: "영입을 확인하는 중…",
    signTerms: "비워 두면 그 구단에서 능력이 가장 비슷한 선수의 급여와 다음 시즌 종료까지의 계약으로 정해집니다.",
    signRoute: (to) => `자유 계약 → ${to}`,
    signContract: (wage, expires, status) => `새 계약: ${wage}, ${expires}까지, ${status}`,
    signDoesHeading: "영입으로 바뀌는 것",
    signDoes: [
      "구단의 1군에 합류합니다. 선수단 명단이 꽉 찼으면 늘립니다",
      "게임 내 날짜부터 시작하는 새 계약을, 게임이 직접 만들 때처럼 게임의 빈 계약 자리 중 하나에 만듭니다",
      "그 구단에서 능력이 가장 비슷한 선수의 계약을 본보기로 삼습니다. 계약 유형과 팀 내 위상이 같습니다",
      "입력한 급여와 계약 만료일, 또는 그 선수의 급여와 다음 시즌 종료일이 적용됩니다",
      "등번호, 로열티 보너스, 조항, 보너스는 없습니다",
      "게임의 이적 기록에는 아직 표시되지 않습니다",
      "변경 내역에 기록되며, 되돌리기 한 번으로 모두 되돌립니다",
    ],
    signHint: "'영입'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    sign: "영입",
    signing: "영입하는 중…",

    // The foot
    hint: "'이적'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    arrangeHint: "'이적 예약'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    moveNowHint: "'바로 이동'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    move: "이적",
    moving: "이적시키는 중…",
    cancel: "취소",
    swapHint: "'맞교환'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    swap: "맞교환",
    swapping: "맞교환하는 중…",
  },

  ties: {
    heading: "국적 및 홈그로운",
    nationalities: "추가 국적",
    trainedInNation: "국가에서 훈련",
    trainedAtClub: "구단에서 훈련",
    workPermit: "취업 비자 불필요 국가",
    none: "없음",
    rules: {
      1: "15-21 홈그로운",
      2: "0-21 홈그로운",
      5: "15-21 홈그로운(임대 제외)",
      10: "0-19 홈그로운(1년)",
    },
    rule: (code) => `홈그로운 규정 ${format(code)}`,

    change: "변경",
    changeTitle: "게임에서 이 선수의 추가 국적과 홈그로운 상태를 변경합니다",
    title: "국적 및 홈그로운",
    hint: "각 변경은 바로 게임에 기록되고 변경 내역에 남으며, 거기서 되돌릴 수 있습니다.",
    full:
      "게임이 이 선수의 목록을 지금 내용에 딱 맞는 크기로 만들어 두었습니다. 국적이나 훈련 기록을 바꾸거나 지울 수는 " +
      "있지만 추가할 수는 없습니다.",
    nationOf: (name) => `${name} 대신 넣을 국가`,
    ruleOf: (name) => `${name}의 홈그로운 규정`,
    remove: "제거",
    removeTitle: (name) => `${name} 제거`,
    addNationality: "국적 추가…",
    addNation: "국가 추가…",
    addPermit: "취업 비자가 필요 없는 국가 추가…",
    daysLeft: (days) => `${format(days)}일 남음`,
    permitInfoLabel: "이것은 무엇을 하나요?",
    permitInfo:
      "게임은 브렉시트 이전에 잉글랜드나 스코틀랜드에 있던 유럽 연합 선수가 일정 기간 취업 비자 없이 그곳에서 뛸 수 " +
      "있게 합니다. 이 항목을 받은 선수도 그 나라에서 뛸 때 취업 비자가 필요 없으며, 기간은 그 선수들에게 남은 날수와 " +
      "같습니다(세이브에 그런 선수가 없으면 10년).",
    newRule: "새 국가의 홈그로운 규정",
    add: "추가",
    changeClub: "구단 변경",
    changeClubTitle: (name) => `${name} 대신 다른 구단에서 훈련받은 것으로 바꿉니다`,
    clubInsteadOf: (name) => `${name} 대신 넣을 구단`,
    addClub: "구단 추가…",
    addClubTitle: "훈련받은 구단을 하나 더 추가합니다",
    newClub: "새 구단",
    pickAnother: "다른 구단 선택",
    newClubRule: "새 구단의 홈그로운 규정",
    cancel: "취소",
    working: "게임에 쓰는 중…",
    close: "닫기",
  },

  clauses: {
    change: "변경",
    changeTitle: "게임에서 이 선수의 보너스와 조항을 변경합니다",
    title: "보너스 및 조항",
    hint: "각 변경은 바로 게임에 기록되고 변경 내역에 남으며, 거기서 되돌릴 수 있습니다.",
    full:
      "게임이 이 계약의 목록을 지금 내용에 딱 맞는 크기로 만들어 두었습니다. 보너스나 조항을 바꾸거나 지울 수는 있지만 " +
      "방출 조항을 추가할 수는 없습니다.",
    amountOf: (name) => `${name} 금액`,
    conditionOf: (name) => `${name} 조건`,
    save: "저장",
    remove: "제거",
    removeTitle: (name) => `${name} 제거`,
    addRelease: "방출 조항 추가",
    releaseAmount: "새 방출 조항의 금액",
    add: "추가",
    outOfRange: (max) => `0에서 ${max} 사이의 정수를 입력하세요.`,
    working: "게임에 쓰는 중…",
    close: "닫기",
  },

  release: {
    button: "방출",
    buttonTitle: "게임에서 이 선수를 소속 구단에서 방출합니다. 자유 계약 선수가 됩니다",
    staffButtonTitle: "게임에서 이 스태프를 소속 구단에서 방출합니다. 소속 구단이 없어집니다",

    title: "방출",
    from: "떠나는 구단",
    checking: "방출을 확인하는 중…",
    ready: (club) => `${club} → 자유 계약`,
    staffReady: (club) => `${club} → 무직`,
    doesHeading: "방출로 바뀌는 것",
    does: [
      "구단의 모든 팀에서 빠지고 계약이 끝나, 어느 구단이든 영입할 수 있는 자유 계약 선수가 됩니다",
      "누구에게도 돈이 지급되지 않습니다",
      "구단에서 맡던 주장직은 비워 둡니다",
      "게임의 이적 기록에는 표시되지 않습니다",
      "변경 내역에 기록되며, 되돌리기 한 번으로 선수가 같은 계약으로 돌아옵니다",
    ],
    staffDoes: [
      "곧바로 구단 스태프에서 빠지고 계약이 끝나, 게임의 소속 구단 없는 스태프처럼 무직이 됩니다",
      "누구에게도 돈이 지급되지 않습니다",
      "감독이나 풋볼 디렉터 자리는 비워 두어 구단이 채우게 합니다",
      "변경 내역에 기록되며, 되돌리기 한 번으로 같은 계약으로 돌아옵니다",
    ],

    hint: "'방출'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    release: "방출",
    releasing: "방출하는 중…",
    cancel: "취소",
  },

  rename: {
    button: "이름 변경",
    buttonTitle: "게임에서 이 사람의 이름을 바꿉니다",

    title: "이름 변경",
    loading: "이름을 읽는 중…",
    first: "이름",
    last: "성",
    common: "호칭",
    commonHint:
      "게임이 이름과 성 대신 보여 주는 이름으로, Pedri나 Vinícius Júnior 같은 경우입니다. 비워 두면 없음",
    full: "성명",
    fullHint: "프로필에 표시되는 전체 이름입니다. 비워 두면 없음",
    none: "없음",
    required: "비워 둘 수 없습니다",
    tooLong: (max: number) => `너무 깁니다: 최대 ${max}바이트`,
    noRoom:
      "지금은 게임에 이 종류의 새 이름을 더 넣을 자리가 없습니다. 게임을 저장하고 저장 파일을 다시 불러온 뒤 다시 시도하세요",
    unavailable: "이 게임 버전에서는 에디터가 이름을 바꿀 수 없습니다",
    doesHeading: "바뀌는 것",
    does: [
      "게임에서 '진행하기'를 누르면 새 이름이 표시됩니다",
      "게임을 저장해도 이름은 그대로 유지됩니다",
      "새 이름, 성, 호칭은 게임의 이름 표에 들어가며, 게임은 이를 이 사람에게만 사용합니다",
      "변경 내역에 이름마다 한 줄씩 기록되며, 되돌리기를 누르면 이전 이름으로 돌아갑니다",
    ],

    hint: "'이름 변경'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    rename: "이름 변경",
    renaming: "이름을 바꾸는 중…",
    cancel: "취소",
  },

  permanent: {
    title: "임대를 완전 이적으로 전환",
    stays: "남는 구단",
    leaves: "떠나는 구단",
    checking: "확인하는 중…",
    doesHeading: "바뀌는 것",
    does: [
      "지금 뛰는 구단에 남고, 오늘부터 위 조건으로 그 구단과 계약합니다",
      "그 구단에서 쓰던 등번호와 팀 내 위상을 유지합니다",
      "원소속 구단의 모든 팀에서 빠지고 임대가 끝납니다",
      "게임의 이적 기록에는 표시되지 않습니다",
      "변경 내역에 이적으로 기록되며, 되돌리기 한 번으로 임대 상태로 돌아갑니다",
    ],
    optionFee: (money) => `임대의 완전 영입 옵션 금액으로 채웠습니다: ${money}`,
    hint: "'완전 이적으로 전환'을 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    confirm: "완전 이적으로 전환",
    confirming: "전환하는 중…",
    cancel: "취소",
  },

  recall: {
    title: "임대 복귀",
    from: "임대 중인 구단",
    to: "돌아갈 구단",
    doesHeading: "임대 복귀로 바뀌는 것",
    does: (parent) => [
      "오늘이 임대 마지막 날이 됩니다. 하루가 끝나면 게임이 직접 임대를 종료합니다",
      `게임에서 하루 진행하면 선수가 ${parent}(으)로 돌아옵니다`,
      "그때까지는 변경 내역에 기록되어 있으며, 되돌리면 임대의 원래 종료일로 돌아갑니다",
    ],
    termsHeading: "게임 안에서는",
    notRecallable: (parent) => `임대 조건상 ${parent}은(는) 선수를 복귀시킬 수 없습니다`,
    notTerminable: "임대를 조기 종료할 수 없습니다",
    worksAnyway:
      "그래도 여기의 임대 복귀는 작동합니다. 게임의 복귀 절차를 거치지 않고 임대 마지막 날을 옮기기 때문입니다",
    dropsOption: (club, amount) =>
      `${club}의 완전 영입 옵션(${amount})을 제거합니다. 그대로 두면 임대가 끝날 때 게임이 선수를 ${club}에 팔 수 있습니다`,
    hint: "'복귀'를 누르기 전까지 게임은 아무것도 바뀌지 않습니다.",
    confirm: "복귀",
    confirming: "복귀시키는 중…",
    cancel: "취소",
  },

  batchTraits: {
    title: "선수단 선호 플레이 설정",
    addMode: "+ 선수단에 추가",
    removeMode: "- 선수단에서 삭제",
    addHint: "선택한 선호 플레이를 아직 가지고 있지 않은 선수에게 추가합니다. 기존 선호 플레이는 유지됩니다.",
    removeHint: "선택한 선호 플레이를 보유한 선수에게서 삭제합니다. 다른 선호 플레이는 변경되지 않습니다.",
    noneSelected: "선택된 선호 플레이 없음",
    selectedCount: (count: number) => `${format(count)}개 선택됨`,
    deselectAll: "모두 선택 해제",
    oppositeModeNote: "반대 모드에서 선택됨",
    applyNote: (players: number) => `선수 ${format(players)}명에게 적용 · 한 번의 클릭으로 되돌리기 가능`,
    emptySquad: (players: number) => `선수 ${format(players)}명으로 구성된 팀`,
    cancel: "취소",
    apply: "적용",
    applying: "적용 중…",
  },

  squad: {
    teamsLabel: "팀",
    teams: {
      first: "1군",
      b: "B팀",
      age: (limit) => `U${limit}`,
      other: (place) => `팀 ${place}`,
    },
    noTeams: "이 구단에는 팀이 없습니다.",
    loading: "선수단을 읽는 중…",
    empty: "이 팀에는 선수가 없습니다.",

    // Above the table
    players: (count) => playerCount(count),
    averageAge: (age) => `평균 연령 ${age}세`,
    averageEnergy: (value: string) => `평균 컨디션 ${value}`,
    averageMorale: (value: string) => `평균 사기 ${value}`,
    captains: (captain, viceCaptain) => `주장: ${captain} · 부주장: ${viceCaptain}`,

    // The actions on the whole team
    actionsLabel: "팀 전체에 대한 작업",
    healAll: (injured) => (injured === 0 ? "모두 치료" : `모두 치료 (부상 ${format(injured)}명)`),
    healAllTitle: "이 팀 모든 선수의 모든 부상을 치료합니다",
    healNone: "이 팀에는 부상 선수가 없습니다",
    liftAll: (banned) => (banned === 0 ? "출장 정지 해제" : `출장 정지 해제 (${format(banned)}명)`),
    liftAllTitle: "이 팀 모든 선수의 모든 출장 정지를 해제합니다",
    liftNone: "이 팀에는 출장 정지 선수가 없습니다",
    inspireAll: "모두 사기 진작",
    inspireAllTitle: "모든 선수의 사기를 최고인 20으로 설정하고 불만 사항을 제거합니다",
    maxCohesion: "결속력 최대",
    maxCohesionTitle: "모든 선수의 구단과의 결속력을 최고인 100으로 설정합니다. 게임이 진행된 뒤 표시됩니다",
    cohesionNone: "읽을 수 없습니다. 이 게임 버전에서 아직 확인되지 않았거나, 구단에 대한 결속력 항목이 있는 선수가 없습니다",
    cohesionWithout: (count) => `${playerCount(count)}은 아직 구단과의 결속력이 없습니다`,
    maxTactics: "전술 최대",
    customTactics: "전술 설정",
    customTacticsTitle:
      "이 팀의 각 선수가 팀이 쓰는 전술을 '전술 효율성' 화면의 여덟 영역에서 최고의 몇 퍼센트까지 익히게 할지 설정합니다",
    tacticsDialog: {
      title: "전술 숙련도 설정",
      description: "이 팀의 각 선수가 팀이 쓰는 전술을 여덟 영역에서 얼마나 익히게 할지 설정합니다.",
      percentage: "숙련도",
      range: "10에서 100까지의 정수",
      presets: "자주 쓰는 값",
      hint:
        "10%('전술 효율성' 화면이 선택지에 보여 주는 최솟값)부터 100%까지입니다. 능력치는 바뀌지 않습니다. 훈련이 " +
        "오래되면 약 6주 뒤부터 다시 떨어지며, 다른 전술로 바꾸면 다시 눌러야 합니다. 게임이 진행된 뒤 화면에 " +
        "반영됩니다. 게임에서 '진행하기'를 누르세요",
      apply: "설정",
      applying: "설정 중…",
      cancel: "취소",
    },
    maxTacticsTitle: "모든 선수가 팀 전술을 최고 수준으로 익히게 합니다. 훈련처럼 약 6주 뒤부터 다시 떨어집니다",
    tacticsNone:
      "이 팀이 전술을 얼마나 익혔는지 읽을 수 없습니다. 이 게임 버전에서 아직 확인되지 않았거나, 팀이 직접 고른 " +
      "전술을 쓰지 않습니다",
    tacticsUntrained: (count) => `${playerCount(count)}은 훈련하지 않아(부상 등) 훈련 기록이 그대로 남습니다`,
    refreshAll: "모두 회복",
    refreshAllTitle: "모든 선수의 컨디션과 경기력을 100%로 설정하고 완전히 쉬게 합니다(피로도 -500)",
    batchTraits: "선수단 선호 플레이 일괄 설정",
    batchTraitsTitle: "이 팀 선수의 선호 플레이를 일괄 추가하거나 삭제합니다",
    maxAll: "능력치 최대",
    maxAllTitle: "모든 선수의 모든 능력치를 최고로 만듭니다. 20으로, 부상 빈도와 더티 플레이는 1로 설정합니다",
    atItsBest: "팀 최상 상태",
    atItsBestTitle: "모두 치료·사기 진작·회복하고 결속력과 전술을 최대로, 한 번에 실행합니다. '되돌리기' 한 번으로 취소합니다",
    atItsBestSkipped: (step, reason) => `'${step}' 건너뜀: ${reason}`,
    destroy: "팀 최악 상태",
    destroyTitle: "모든 선수의 사기, 컨디션, 결속력, 전술 숙련도를 최악으로 만듭니다. 먼저 확인을 받습니다",
    destroySteps: {
      demoralize: "사기와 만족도",
      exhaust: "컨디션과 경기력",
      minCohesion: "결속력",
      minTactics: "전술",
    },
    moreActions: "다른 작업",
    moreActionsTitle: "팀 전체 작업을 하나씩",
    chooseButtons: "버튼 선택…",
    chooseButtonsTitle: "줄에 버튼으로 둘 작업 선택",
    buttonsDialog: {
      title: "줄의 버튼",
      note: "체크한 작업은 버튼이 되고, 나머지는 '다른 작업'에 들어갑니다.",
      reset: "초기화",
      close: "닫기",
    },
    destroyDialog: {
      title: "팀을 최악의 상태로 만들까요?",
      doesHeading: "목록의 모든 선수 대상(임대를 떠난 선수 포함)",
      does: [
        "사기를 최저인 1로, 만족도와 출전 시간 만족도를 -100으로",
        "컨디션 0%, 경기력 35%, 피로도 1000으로",
        "구단과의 결속력을 1로(결속력 기록이 있는 선수)",
        "전술 숙련도를 최저로(팀 전술을 직접 고르는 경우)",
      ],
      keeps: "어떤 값도 지금보다 좋아지지 않습니다. 능력치, 부상, 출장 정지는 그대로입니다.",
      ownClub: "내 구단의 팀입니다.",
      hint: "게임이 진행되기 전이라면 '되돌리기' 한 번으로 모두 취소할 수 있습니다.",
      cancel: "취소",
    },
    hint: "작업은 목록의 모든 선수에게 적용되며, 임대를 떠난 선수도 포함됩니다. 변경 내역 화면에서도 되돌릴 수 있습니다.",

    // Freezing the whole team
    freezeLabel: "팀 전체 고정",
    freezeAttributes: "능력치 고정",
    freezeAttributesTitle: "앱이 열려 있고 연결된 동안 이 팀 모든 선수의 능력치가 떨어지지 않습니다",
    freezeFitness: "컨디션 및 경기력 고정",
    freezeFitnessTitle: "앱이 연결된 동안 모든 선수의 컨디션과 경기력이 떨어지지 않습니다. 100%로 유지하려면 먼저 '모두 회복'을 누르세요",
    freezePositions: "포지션 고정",
    freezePositionsTitle: "앱이 열려 있고 연결된 동안 이 팀 모든 선수의 포지션 적응도가 그대로 유지됩니다",
    frozenCount: (frozen, total) => `${format(total)}명 중 ${format(frozen)}명`,
    freezeHint:
      "고정은 목록의 모든 선수에게 적용되며, 선수가 어디로 가든 그 선수에게 유지됩니다. 앱은 이 세이브에 대해 이 설정을 " +
      "기억합니다.",
    frozeAttributes: (count) =>
      count === 0 ? "능력치가 이미 고정되어 있습니다" : `${playerCount(count)}의 능력치를 고정했습니다`,
    unfrozeAttributes: (count) => `${playerCount(count)}의 능력치 고정을 해제했습니다`,
    frozeFitness: (count) =>
      count === 0
        ? "컨디션과 경기력이 이미 고정되어 있습니다"
        : `${playerCount(count)}의 컨디션과 경기력을 고정했습니다`,
    unfrozeFitness: (count) => `${playerCount(count)}의 컨디션과 경기력 고정을 해제했습니다`,
    frozePositions: (count) =>
      count === 0 ? "포지션이 이미 고정되어 있습니다" : `${playerCount(count)}의 포지션을 고정했습니다`,
    unfrozePositions: (count) => `${playerCount(count)}의 포지션 고정을 해제했습니다`,
    boost: "경기용 강화",
    boostTitle: "게임 날짜가 바뀔 때까지 모든 능력치를 최고로 두고, 그 뒤 원래대로 되돌립니다. 앱을 켜 두세요",
    boostLooking: "이 팀의 오늘 경기를 확인하는 중…",
    boostNoMatch: (next) =>
      next === null
        ? "경기일에만 쓸 수 있습니다. 이 팀에는 잡힌 경기가 없습니다"
        : `경기일에만 쓸 수 있습니다. 이 팀의 다음 경기는 ${next}입니다`,
    boostDone: (count) =>
      count === 0 ? "이미 강화되어 있습니다" : `${playerCount(count)}의 능력치를 날짜가 바뀔 때까지 강화했습니다`,
    boostPutBack: (count) => `${playerCount(count)}의 능력치를 원래대로 되돌렸습니다`,

    // What an action did
    written: (count) => `${changeCount(count)} 기록됨`,
    refused: (name, reason) => `${name}: ${reason}`,
    undo: "되돌리기",
    undoTitle: "이 변경 사항의 이전 값을 게임에 다시 씁니다",

    // Captains
    captainShort: "C",
    viceCaptainShort: "VC",
    menuLabel: (name) => `${name}의 주장직`,
    menuTitle: "주장직",
    makeCaptain: "주장으로 지정",
    makeViceCaptain: "부주장으로 지정",
    nowCaptain: (name) => `이제 ${name}이(가) 주장입니다`,
    nowViceCaptain: (name) => `이제 ${name}이(가) 부주장입니다`,
    noCaptain: "이제 주장이 없습니다",
    noViceCaptain: "이제 부주장이 없습니다",

    // The table
    tableLabel: (team) => `${team} 선수`,
    openProfile: "선수 프로필 열기",
    columns: {
      name: "이름",
      position: "포지션",
      age: "나이",
      currentAbility: "CA",
      potentialAbility: "PA",
      condition: "컨디션",
      matchSharpness: "경기력",
      jadedness: "피로도",
      morale: "사기",
      cohesion: "결속력",
      tactics: "전술",
      actions: "주장직",
    },
    sortBy: (by) => `${by} 기준으로 정렬`,
    sortNames: {
      name: "이름",
      position: "포지션",
      age: "나이",
      currentAbility: "현재 능력",
      potentialAbility: "잠재 능력",
      condition: "컨디션",
      matchSharpness: "경기력",
      jadedness: "피로도",
      morale: "사기",
      cohesion: "결속력",
      tactics: "전술 숙련도",
    },

    // The tags after a name
    injured: "부상",
    injuredTitle: (count) => `부상 ${format(count)}건`,
    banned: "출장 정지",
    bannedTitle: (count) => `출장 정지 ${format(count)}건`,
    unrest: "동료 불만",
    unrestTitle: (count) =>
      `팀 동료 ${format(count)}명이 이 선수에게 불만이 있습니다. 프로필의 '모두 제거'를 누르면 게임이 진행된 뒤 해소됩니다`,
    onLoan: "임대 중",
    onLoanTitle: "다른 구단으로 임대를 떠나 있습니다",
    loanee: "임대생",
    loaneeTitle: "다른 구단에서 임대로 와 있습니다",
    elsewhere: "다른 팀",
    elsewhereTitle: "구단의 다른 팀에서 뜁니다",
    boostedTag: "강화됨",
    boostedTagTitle: "게임 날짜가 바뀔 때까지 능력치가 최고입니다",
    frozen: "고정됨",
    frozenTitle: (attributes, fitness, positions): string => {
      const frozen = [
        ...(attributes ? ["능력치"] : []),
        ...(fitness ? ["컨디션", "경기력"] : []),
        ...(positions ? ["포지션"] : []),
      ];
      return `고정됨: ${frozen.join(", ")}`;
    },
  },

  game: {
    name: "풋볼 매니저",
    storefronts: {
      gamePass: "Game Pass",
      steam: "Steam",
      epic: "Epic Games",
      unknown: "알 수 없는 스토어",
    },
    steamBuild: (id) => `빌드 ${id}`,
  },

  scouting: {
    nav: "스카우트",
    reading: "구단을 읽는 중…",
    refresh: "새로 고침",
    refreshTitle: "게임에서 구단을 다시 읽습니다",
    searching: "검색하는 중…",
    none: "—",
    perPeriod: {
      weekly: "/주",
      monthly: "/월",
      yearly: "/년",
    },
    openProfile: "프로필 열기",
    freeAgent: "자유 계약",
    loan: "임대",
    header: {
      transferBudget: "이적 예산",
      wageRoom: "급료 여유분",
      wageBudget: "급료 예산",
      squad: "선수단",
      averageAge: "평균 연령",
      players: (count) => playerCount(count),
    },
    tabs: {
      label: "스카우트 섹션",
      recommend: "영입 조언",
      opportunities: "기회",
      similar: "비슷한 선수",
      depth: "선수층",
      departures: "내보낼 선수",
      youth: "유소년 입단",
    },
    status: {
      missing: "없음",
      thin: "부족",
      fine: "적정",
      crowded: "과밀",
    },
    lines: {
      goalkeeper: "골키퍼",
      centreBack: "센터백",
      fullBack: "풀백",
      wingBack: "윙백",
      defensiveMidfield: "수비형 미드필더",
      centralMidfield: "중앙 미드필더",
      attackingMidfield: "공격형 미드필더",
      wide: "측면",
      striker: "스트라이커",
    },
    depthLines: {
      gk: "골키퍼",
      dc: "센터백",
      rightBack: "오른쪽 수비수",
      leftBack: "왼쪽 수비수",
      dm: "수비형 미드필더",
      mc: "중앙 미드필더",
      rightWing: "오른쪽 윙어",
      leftWing: "왼쪽 윙어",
      amc: "공격형 미드필더",
      st: "공격수",
    },
    positionTip: (line, count, target, status) =>
      `${line}: 선수단에 ${format(count)}명 (보통 ${format(target)}명) — ${status}`,
    brief: {
      heading: "어떤 선수를 찾고 있나요?",
      pitch: "포지션",
      legend: "점은 각 라인의 선수단 상태를 나타냅니다.",
      inPossession: "공 소유 시",
      outOfPossession: "공 미소유 시",
      anyRole: "전체 — 선수마다 가장 잘 맞는 역할",
      purpose: "용도",
      filters: "필터",
      minAge: "최소 나이",
      maxAge: "최대 나이",
      maxFee: "최대 이적료",
      minProbability: "가능성",
      anyProbability: "전체",
      noFreeAgents: "자유 계약 선수 제외",
    },
    purposes: {
      firstTeam: "1군",
      rotation: "로테이션",
      future: "미래",
      any: "전체",
    },
    purposeTips: {
      firstTeam: "이 포지션에서 당신의 최고 선수보다 나은 선수",
      rotation: "당신의 두 번째 선택지만큼 좋고 가격이 합리적인 선수",
      future: "21세 이하이며 성장 여지가 있는 선수",
      any: "맞는 선수 전체",
    },
    ask: {
      before: "",
      after: " 포지션 조언",
      anyRole: "선수별 최적 역할",
    },
    own: {
      heading: "내 선수단",
      empty: "내 선수단에는 이 자리에서 뛰는 선수가 없습니다.",
      position: "포지션",
    },
    summary: (candidates, eligible, shown, purpose) =>
      `이 자리에서 뛸 수 있는 선수 ${format(candidates)}명 · ${purpose} 조건에 맞는 선수 ${format(eligible)}명 · ` +
      `추천 ${format(shown)}명`,
    how: {
      label: "이 목록은 어떻게 만들어지나요?",
      note: (rule, count) =>
        `이 포지션에서 적응도 10 이상인 선수(내 구단과 다른 사람 감독 구단의 선수 제외) 중 ${rule} 선수를 적합도(70%)와 가능성(30%)을 함께 따져 상위 ${count}명 보여 줍니다. 로테이션은 둘을 같은 비중으로 보고, 미래는 잠재 능력도 함께 봅니다. 열 제목을 누르면 정렬할 수 있습니다.`,
    },
    purposeRules: {
      firstTeam: "그 포지션에서 내 최고 선수보다 더 잘 맞는",
      rotation: "내 두 번째 선택지 이상으로 잘 맞는",
      future: "21세 이하이고 성장 여지가 있는(잠재 능력이 현재 능력보다 15 이상 높은)",
      any: "조금이라도 맞는",
    },
    sortBy: (by) => `${by} 기준으로 정렬`,
    sortNames: {
      rank: "스카우트 순서",
      name: "이름",
      age: "나이",
      ca: "현재 능력",
      pa: "잠재 능력",
      fit: "적합도",
      probability: "가능성",
      fee: "이적료",
      similarity: "유사도",
      gain: "향상",
    },
    backToScoutOrder: "스카우트 순서로 돌아가기",
    showMore: (count) => `${format(count)}명 더 보기`,
    playsFor: (club) => `${club}에서 뛰는 중`,
    empty: "이 설정으로는 이 포지션에 대한 조언이 없습니다. 용도를 '전체'로 바꾸거나 필터를 느슨하게 해 보세요.",
    columns: {
      rank: "#",
      ca: "CA",
      pa: "PA",
      player: "선수",
      age: "나이",
      fit: "적합도",
      role: "역할",
      probability: "가능성",
      fee: "예상 이적료",
      wage: "급여",
      note: "스카우트 메모",
      money: "이적료",
      gain: "향상",
      value: "몸값",
    },
    probabilityInfo: "선수가 내 구단에 올 가능성입니다. 선수의 몸값, 계약, 소속 구단, 명성으로 추정한 값입니다.",
    probabilityInfoLabel: "가능성이란?",
    /** The hover of the Gain column. */
    gainTitle: "이 선수가 오면 베스트 11의 총 적합도가 몇 점 오르는지",
    fitTitle: (inPossession, outOfPossession, position) =>
      [
        inPossession !== null && `공 소유 시: ${inPossession}`,
        outOfPossession !== null && `공 미소유 시: ${outOfPossession}`,
        `포지션: ${position}`,
      ]
        .filter(Boolean)
        .join("\n"),
    note: "적합도는 역할별로 에디터가 정한 능력치 가중치를 사용합니다. 이적료, 급여, 가능성은 추정값입니다.",
    depth: {
      summary: (size, age, level) =>
        `선수 ${format(size)}명${age === null ? "" : ` · 평균 연령 ${age}세`} · 베스트 11 평균 능력 ${level}`,
      weak: "선수단 수준 미달",
      ageing: "고령화",
      cover: (names) => `이 자리에서도 뛸 수 있는 선수: ${names}`,
      advice: "조언 받기",
      adviceTitle: "이 라인에 대한 영입 조언",
      empty: "없음",
      ability: "현재 능력",
      more: (count) => `+${format(count)}명`,
      columns: {
        line: "라인",
        status: "상태",
        count: "선수",
        players: "능력 순",
        cover: "이 자리에서도 뛸 수 있는 선수",
        age: "평균 연령",
      },
      countTitle: (count, target) =>
        `가장 잘 맞는 포지션이 이 라인인 선수 ${format(count)}명. 선수단에는 보통 ${format(target)}명을 둡니다`,
      statusHelp: {
        missing: "이 자리에서 뛰는 선수가 없습니다.",
        thin: "선수단이 보통 두는 수보다 적습니다. 대신 뛸 수 있는 선수는 절반으로 셉니다.",
        fine: "선수단이 보통 두는 수와 비슷합니다.",
        crowded: "선수단이 보통 두는 수보다 두 명 이상 많습니다.",
      },
      attention: "살펴볼 곳:",
      allFine: "모든 라인이 균형 잡혀 있습니다.",
      /** The switch between the pitch and the table. */
      views: { label: "선수단 보기", pitch: "경기장", table: "표", eleven: "베스트 11" },
      /** The Best XI view: the best eleven for the first team's tactic, with the second choices. */
      eleven: {
        nobody: "없음",
        total: (n: string) => `총 적합도 ${n}`,
        leftOut: (names: string) => `제외: ${names}`,
        withUnavailable: "부상 선수와 출장 정지 선수도 포함",
      },
      pitchLabel: "경기장 위의 선수단, 라인별",
      /** Under a line on the pitch: how many players of other lines can play there. */
      coverCount: (count) => `${format(count)}명이 대신 뛸 수 있음`,
      /** The button under a line picked on the pitch. */
      adviceFor: (position) => `${position} 영입 조언`,
    },
    departures: {
      intro: "스카우트가 내보내도 좋다고 보는 선수들입니다. 시급한 순서로 표시합니다.",
      filter: "조언",
      all: "전체",
      empty: "지금은 스카우트가 내보낼 선수가 없다고 봅니다.",
      sortNames: {
        rank: "스카우트 순서",
        name: "이름",
        age: "나이",
        ca: "현재 능력",
        pa: "잠재 능력",
        value: "몸값",
        wage: "급여",
        contract: "계약 만료",
      },
      columns: {
        player: "선수",
        age: "나이",
        ability: "능력",
        value: "몸값",
        wage: "급여",
        contract: "계약 만료",
        advice: "조언",
        reasons: "사유",
      },
      actions: { sell: "판매", loan: "임대 보내기", release: "방출" },
      rank: (line, rank) => `${line} · ${rank}번째`,
    },
    /** The actions at the end of a row of players the scout found, and on a player he would let go. */
    actions: {
      column: "동작",
      compare: "내 선수단과 비교",
      compareLabel: (name) => `내 선수단과 비교: ${name}`,
      similar: "비슷한 선수 찾기",
      similarLabel: (name) => `${name}와(과) 비슷한 선수 찾기`,
      report: "스카우트 보고서",
      reportLabel: (name) => `스카우트 보고서: ${name}`,
      replacement: "대체자 찾기",
      replacementLabel: (name) => `대체자 찾기: ${name}`,
      replacementTitle: "그와 비슷하고 그의 자리를 대신할 수 있는 선수",
    },
    /**
     * What makes a player an opportunity, by code: `value` is the reason's value as text (days, an amount, a count,
     * a potential), `against` his value for a release clause (null when he is not for sale).
     */
    why: {
      freeAgent: () => "자유 계약",
      expiring: (value) => `계약 만료까지 ${value}일`,
      releaseClause: (value, against) =>
        against === null
          ? `방출 허용 최소 이적료 조항 ${value}`
          : `방출 허용 최소 이적료 조항 ${value} (몸값 ${against})`,
      unhappy: (value) => (value === "1" ? "소속 구단에 불만" : `소속 구단에 불만 (사유 ${value}개)`),
      inTheRed: (value) => `소속 구단 재정 적자 (${value})`,
      listed: () => "이적 명단 등록",
      loanListed: () => "임대 명단 등록",
      wonderkid: (value) => `잠재 능력 ${value}`,
    } as Record<string, (value: string, against: string | null) => string>,
    /** How a player the scout found compares with the club's best player at his position. */
    verdicts: {
      better: "내 1번 선수보다 나음",
      close: "내 1번 선수와 비슷함",
      below: "내 1번 선수보다 못함",
      none: "내 선수단에는 이 자리에서 뛰는 선수가 없음",
    },
    /** How likely a player is to join, in words, by the probability: 70% and above, 50% and above, below. */
    chances: { likely: "올 가능성이 높음", possible: "올 수도 있음", hard: "영입이 어려움" },
    opportunities: {
      kindsLabel: "기회 목록",
      kinds: {
        bosman: "보스만",
        releaseClause: "방출 허용 최소 이적료 조항",
        unhappy: "불만 선수",
        inTheRed: "적자 구단",
        listed: "이적 명단",
        loanListed: "임대 명단",
        wonderkid: "유망주",
      } satisfies Record<OpportunityKind, string>,
      hints: {
        bosman: "자유 계약 선수와 6개월 안에 계약이 끝나는 선수",
        releaseClause: "몸값보다 낮은 방출 허용 최소 이적료 조항",
        unhappy: "소속 구단에 불만이 있음",
        inTheRed: "소속 구단이 돈이 필요함",
        listed: "소속 구단이 팔 의향이 있음",
        loanListed: "소속 구단이 임대를 보낼 의향이 있음",
        wonderkid: "19세 이하이며 전망이 매우 밝음",
      } satisfies Record<OpportunityKind, string>,
      countLabel: "이 목록의 선수",
      /** "34", or "300+" for a list that holds more. */
      count: (count, more) => (more ? `${format(count)}+` : format(count)),
      position: "포지션",
      anyPosition: "전체 포지션",
      maxAge: "최대 나이",
      maxFee: "최대 이적료",
      betterOnly: "내 1번 선수보다 나은 선수만",
      betterOnlyTitle: "그 포지션에서 내 최고 선수보다 더 잘 맞는 선수만",
      summary: (kind, lowest, highest, pool) =>
        `${kind} · 능력 ${lowest}–${highest}의 선수(내 선수단 수준 안팎) · ${pool}명 살펴봄`,
      how: {
        label: "이 목록들은 어떻게 만들어지나요?",
        note: "현재 능력이 내 베스트 11과 가까운(30 낮은 선수부터 45 높은 선수까지) 선수로, 내 구단과 다른 사람 감독 구단의 선수는 제외합니다. 각 선수는 가장 잘 뛰는 포지션(또는 내가 고른 포지션)에서 평가합니다. 각 목록은 적합도와 가능성을 함께 본 순서로 정렬됩니다.",
      },
      empty: "이 필터에 맞는 선수가 이 목록에 없습니다.",
      emptyWonderkids: "이 필터에 맞는 유망주가 없습니다.",
      better: "여기서 내 1번 선수보다 나음",
      columns: { position: "포지션", why: "사유" },
    },
    similar: {
      intro: "선수를 하나 고르면 비슷한 선수를 찾습니다. 그 선수의 포지션에 필요한 능력치를 비교합니다.",
      search: "비교할 선수",
      searchPlaceholder: "이름으로 선수 검색…",
      noMatch: "그 이름의 선수가 없습니다.",
      quickPicks: "또는 내 선수에서 시작:",
      change: "다른 선수 고르기",
      reference: "기준 선수",
      position: "비교 포지션",
      cheaper: "더 저렴한",
      cheaperTitle: "그보다 몸값이 낮은 선수만",
      younger: "더 어린",
      youngerTitle: "그보다 어린 선수만",
      maxFee: "최대 이적료",
      value: "몸값",
      notForSale: "판매 불가",
      doesNotPlay: (position) => `이 선수는 ${position} 포지션에서 뛰지 않습니다. 능력치만 비교합니다.`,
      summary: (candidates, shown, position) => `${position}에서 뛰는 선수 ${candidates}명 · 가장 비슷한 ${shown}명`,
      how: {
        label: "유사도는 어떻게 측정하나요?",
        note: "스카우트는 그 포지션의 역할들이 중요하게 보는 능력치를 비교하며, 가장 중요한 것은 더 크게 반영합니다. 수준보다 선수가 어디에 강하고 어디에 약한지가 더 중요하므로, 더 저렴하거나 더 어린 선수도 매우 비슷할 수 있습니다.",
      },
      empty: "이 설정으로는 비슷한 선수가 없습니다.",
      columns: { similarity: "유사도", value: "몸값" },
      similarityTitle: (value) => `${format(value)}% 유사`,
    },
    compare: {
      title: "내 선수단과 비교",
      hint: (position, name) => `${position} 포지션의 내 최고 선수 ${name}와(과) 비교합니다. 역할의 핵심 능력치가 먼저 나옵니다.`,
      noStarter: "내 선수단에는 이 포지션에서 뛰는 선수가 없습니다.",
      starter: "내 1번 선수",
      candidate: "후보",
      inPossession: "공 소유 시",
      outOfPossession: "공 미소유 시",
      add: "선수 추가",
      addNone: "목록에서 고르기…",
      remove: (name) => `${name} 비교에서 빼기`,
      removeShort: "빼기",
      scoutView: "스카우트의 시각",
      rows: {
        fit: "적합도",
        position: (position) => `${position} 포지션`,
        roleRating: (role) => `${role} 역할`,
        probability: "가능성",
        fee: "예상 이적료",
        wage: "급여",
        contract: "계약 만료",
        verdict: "평가",
      },
      ownPlayer: "내 선수",
      roleAttributes: (roles) => `역할의 능력치: ${roles}`,
      keyAttribute: "역할의 핵심 능력치",
      versus: (difference) => `내 1번 선수 대비 ${difference}`,
      best: "최고",
      age: (age) => `${format(age)}세`,
      allAttributes: "모든 능력치",
      loading: "선수를 읽는 중…",
      close: "닫기",
    },
    report: {
      title: (name) => `스카우트 보고서: ${name}`,
      hint: "이미지로 저장하거나 복사해서 공유하세요.",
      making: "보고서를 작성하는 중…",
      failed: (reason) => `보고서를 만들 수 없습니다: ${reason}`,
      alt: (name) => `${name}의 스카우트 보고서`,
      save: "이미지로 저장",
      savePdf: "PDF로 저장",
      saving: "저장하는 중…",
      copy: "이미지 복사",
      copied: "클립보드에 복사했습니다.",
      copyFailed: (reason) => `이미지를 복사할 수 없습니다: ${reason}`,
      similar: "비슷한 선수 찾기",
      saved: (file) => `${file}(으)로 저장했습니다.`,
      open: "열기",
      show: "폴더에서 보기",
      close: "닫기",
      /** The texts on the picture itself. */
      heading: "스카우트 보고서",
      age: (age) => `${format(age)}세`,
      freeAgent: "자유 계약",
      contract: "계약 만료",
      fit: "적합도",
      probability: "가능성",
      fee: "예상 이적료",
      abilities: "CA / PA",
      value: "몸값",
      role: "역할",
      strengths: "강점",
      weaknesses: "약점",
      profile: "성격",
      note: "스카우트 메모",
      similarity: (value) => `${format(value)}% 유사`,
      footer: "FMLibreEditor 스카우트 보고서 · 이적료, 급여, 가능성은 추정값입니다",
      traits: {
        consistent: "꾸준함",
        inconsistent: "기복이 있음",
        bigGames: "큰 경기에 강함",
        nervous: "큰 경기에 약함",
        injuryProne: "부상이 잦음",
        robust: "부상이 드묾",
        versatile: "다재다능",
        professional: "모범적인 프로",
        ambitious: "야심가",
        loyal: "충성스러움",
        hotHeaded: "다혈질",
      },
    },
    /** "Youth intake": the players the game made at a club's youth intakes, by the day they joined it, and their edits. */
    youth: {
      intro: "게임이 구단의 유소년 입단에서 만들어 냈고 지금도 구단에 있는 선수들을, 입단한 날짜별로 보여 줍니다.",
      otherClub: "다른 구단 보기",
      searchLabel: "볼 구단",
      mine: "내 구단으로 돌아가기",
      intakesLabel: "유소년 입단",
      /** A day nothing says. */
      noDay: "날짜 알 수 없음",
      /** `best` is a name and the potential in brackets. */
      summary: (count, average, best) => `선수 ${format(count)}명 · 평균 잠재력 ${average} · 최고: ${best}`,
      lent: (count) => `임대 ${format(count)}명`,
      how: {
        label: "이 목록은 어떻게 만들어지나요?",
        note: "게임이 만든 선수 중 17세 이하로 이 구단에 들어왔고 다른 구단에서 훈련받지 않은 선수를 입단 날짜별로 보여 줍니다. 임대 중인 선수는 포함되고, 팔렸거나 내보낸 선수는 포함되지 않습니다.",
      },
      unmarked:
        "이 버전의 게임이 자신이 만든 선수를 어떻게 표시하는지 에디터가 알지 못합니다. 그래서 게임 데이터베이스에 있는 구단 소속 어린 선수도 함께 표시됩니다.",
      empty: (club) => `${club}에는 현재 유소년 입단 선수가 없습니다.`,
      emptyHint: "입단한 선수는 구단에 있는 동안 여기에 표시됩니다. 다른 구단을 보면 그 구단의 유소년 입단을 확인할 수 있습니다.",
      columns: {
        player: "선수",
        position: "포지션",
        born: "생년월일",
        nation: "국적",
        city: "출생지",
        ca: "CA",
        pa: "PA",
        actions: "편집",
      },
      age: (age) => `${format(age)}세`,
      joinedAt: (age) => `${format(age)}세에 입단`,
      onLoan: (club) => `${club}에 임대 중`,
      youthContract: "유소년 계약",
      edit: (name) => `${name} 편집`,
      editor: {
        label: (name) => `${name} 편집 중`,
        reading: "값을 읽는 중…",
        dateOfBirth: "생년월일",
        nation: "국적",
        city: "출생지",
        /** The city select of a player without a city: the game keeps none for him, and the editor sets none. */
        noCity: "게임에 없음",
        /** Above the cities of the nation picked: they are the ones people of the save were born in. */
        cityHint: "이 세이브의 인물들이 태어난 도시",
        ca: "현재 능력",
        pa: "잠재 능력",
        save: "저장",
        saving: "저장하는 중…",
        cancel: "취소",
        profile: "전체 프로필",
        profileTitle: "선수 프로필에서 포지션, 능력치 등을 확인할 수 있습니다",
        nothing: "저장할 내용이 없습니다: 변경된 값이 없습니다.",
        saved: (count) => `${format(count)}개의 변경 사항을 저장했습니다.`,
        failed: (field, reason) => `${field}: ${reason}`,
        invalid: (field) => `${field}: 사용할 수 없는 값입니다.`,
      },
      loading: "유소년 입단을 읽는 중…",
      failed: (reason) => `유소년 입단을 읽지 못했습니다: ${reason}`,
    },
    // The game's names, matched through the editor's keys, which are the game's abbreviations: its AP is the Advanced
    // Playmaker, its IFB and IWB the Inside Full-Back and Wing-Back, its OAM and OCF the Central Outlet roles.
    roles: {
      bgk: "볼 플레잉 골키퍼",
      ngk: "안정형 골키퍼",
      sk: "스위퍼 키퍼",
      lhk: "라인 홀딩 키퍼",
      cb: "센터백",
      bcb: "볼 플레잉 센터백",
      ncb: "안정형 센터백",
      acb: "전진형 센터백",
      ocb: "오버래핑 센터백",
      scb: "스토핑 센터백",
      ccb: "커버링 센터백",
      wcb: "와이드 센터백",
      fb: "풀백",
      ifb: "인사이드 풀백",
      pfb: "압박형 풀백",
      hfb: "홀딩 풀백",
      wb: "윙백",
      iwb: "인사이드 윙백",
      pwb: "플레이메이킹 윙백",
      awb: "전진형 윙백",
      hwb: "홀딩 윙백",
      dm: "수비형 미드필더",
      hb: "하프백",
      ddm: "처진 수비형 미드필더",
      pdm: "압박형 수비형 미드필더",
      wdm: "와이드 커버링 수비형 미드필더",
      bbm: "박스 투 박스 미드필더",
      bbp: "박스 투 박스 플레이메이커",
      dlp: "딥라잉 플레이메이커",
      cm: "중앙 미드필더",
      pcm: "압박형 중앙 미드필더",
      scm: "스크리닝 중앙 미드필더",
      chm: "채널 미드필더",
      wcm: "와이드 중앙 미드필더",
      ap: "전진형 플레이메이커",
      am: "공격형 미드필더",
      oam: "중앙 지향 공격형 미드필더",
      w: "윙어",
      if: "인사이드 포워드",
      iw: "인사이드 윙어",
      pw: "플레이메이킹 윙어",
      wfd: "와이드 포워드",
      tw: "추적형 윙어",
      iow: "인사이드 지향 윙어",
      wow: "측면 지향 윙어",
      cfd: "센터 포워드",
      dlf: "딥라잉 포워드",
      chf: "채널 포워드",
      p: "포처",
      tcf: "추적형 센터 포워드",
      ocf: "중앙 지향 센터 포워드",
      gk: "골키퍼",
      wm: "와이드 미드필더",
      tf: "타겟 포워드",
      fn: "폴스 나인",
      ss: "세컨드 스트라이커",
      fr: "프리 롤",
      mp: "미드필드 플레이메이커",
      twm: "추적형 와이드 미드필더",
      wowm: "측면 지향 와이드 미드필더",
      wccm: "와이드 커버링 중앙 미드필더",
      sdm: "스크리닝 수비형 미드필더",
      socf: "분리 지향 센터 포워드",
      tam: "추적형 공격형 미드필더",
      prwb: "압박형 윙백",
      swcb: "스토핑 와이드 센터백",
      cwcb: "커버링 와이드 센터백",
    },
    reasons: {
      listed: () => "이적 명단 등록",
      freeAgent: () => "자유 계약",
      expiring: (value) => `계약 만료까지 ${value}일`,
      releaseClause: (value) => `방출 조항 ${value}`,
      fringe: () => "소속 구단에서 주전이 아님",
      keyPlayer: () => "소속 구단의 핵심 선수",
      unwanted: () => "소속 구단에서 잉여 자원",
      overBudget: (value) => `예산을 ${value} 초과`,
      stretch: (value) => `예산을 약간 초과 (+${value})`,
      wageHigh: (value) => `급여가 급료 여유분보다 ${value} 많음`,
      biggerClub: () => "더 큰 구단 소속",
      smallerClub: () => "더 작은 구단 소속",
      reputationGap: () => "내 구단에는 너무 큰 이름값",
      ambitious: () => "포부가 큼: 더 큰 무대를 반길 것",
      notForSale: () => "판매 불가",
    },
    departureReasons: {
      surplus: (value) => `과밀한 라인 (${value}명)`,
      belowLevel: () => "선수단 수준 미달",
      ageing: (value) => `나이가 많아짐 (${value})`,
      expiring: (value) => `계약 만료까지 ${value}일`,
      highWage: (value) => `역할에 비해 높은 급여 (${value})`,
      unhappy: () => "불만",
      lowMorale: () => "낮은 사기",
      blocked: () => "성장하려면 출전이 필요함",
      unwanted: () => "팀 내 위상: 잉여 자원",
      listed: () => "이미 이적 명단에 등록됨",
    },
  },

  /** Recipes (`RecipeMenu`): see `en.ts`. */
  recipes: {
    button: "레시피",
    buttonTitle: "미리 준비된 변경 묶음. 쓰기 전에 미리보기",
    names: {
      wonderkid: "유망주로 만들기",
      injuryProof: "부상에 강하게",
      longCareer: "선수 생활 연장",
      richClub: "구단을 부자로",
      topFacilities: "최고 시설",
    },
    notes: {
      wonderkid: "21세 이하: 잠재 능력 180 이상, 현재 능력과 능력치를 나이에 맞게. 더 높은 값은 그대로.",
      injuryProof: "부상 빈도 1, 타고난 체력 20, 지구력 15 이상, 현재 부상 치료.",
      longCareer: "예정된 은퇴 취소, 계약 3년 이상 연장, 타고난 체력 20, 프로 의식 18 이상.",
      richClub: "보유 금액, 이적 예산, 급료 예산을 가장 부유한 구단 수준으로.",
      topFacilities: "다섯 시설을 모두 20으로.",
    },
    tooOld: (oldest: number) => `${oldest}세 이하 선수용`,
    command: (recipe: string) => `레시피: ${recipe}`,
    working: "변경 사항을 계산하는 중…",
    summary: (changes: number, kept: number, left: number) =>
      [changeCount(changes), kept > 0 && `이미 충분한 값 ${format(kept)}개`, left > 0 && valuesLeftAlone(left)]
        .filter(Boolean)
        .join(" · "),
    tableLabel: "레시피가 만들 변경 사항",
    keptHeading: (count: number) => `그대로 두는 값 ${format(count)}개: 이미 충분함`,
    keptLabel: "이미 충분한 값",
    valueColumn: "값",
    leftLabel: "레시피가 그대로 두는 것",
    undo: "이 레시피 되돌리기",
    undoTitle: "이 레시피가 바꾼 모든 것을 게임에 다시 씁니다",
    templates: "템플릿",
    template: "템플릿",
    templateValues: (count: number) => `값 ${format(count)}개`,
    templateNow: "현재",
    templateAfter: "변경 후",
    templateTable: "템플릿이 쓸 값",
    templateNothing: "쓸 것이 없습니다. 값이 이미 같습니다.",
    deleteTemplate: "템플릿 삭제",
    cancel: "취소",
    templateApplied: (written: number, refused: number) => `값 ${format(written)}개 씀, ${format(refused)}개 거부됨`,
  },

  /** A player's development: the Development tab of his profile, the note under his abilities, the squad's arrows (see en.ts). */
  progress: {
    tabsLabel: "선수 프로필 구역",
    openTab: "성장 탭 열기",
    loading: "기록을 읽는 중…",
    failed: (reason: string) => `기록을 읽지 못했습니다: ${reason}`,
    since: (date: string) => `${date} 이후`,
    change: (from: string, to: string, date: string) => `${date} 이후 ${from} → ${to}`,
    rangeLabel: "기간",
    ranges: { quarter: "3개월", year: "1년", all: "전체" },
    recorded: (count: number, first: string) => `기록: ${count}개 · 첫 기록 ${first}`,
    abilityTitle: "능력",
    valueTitle: "가치",
    attributesTitle: "변한 능력치",
    noAttributeChanges: (date: string) => `${date} 이후 변한 능력치가 없습니다.`,
    gameGave: "게임",
    editorGave: "에디터",
    shares: (game: string, editor: string) => `게임 ${game} · 에디터 ${editor}`,
    emptyTitle: "아직 비교할 기록이 없습니다",
    emptyText:
      "앱이 열려 있는 동안 게임 시간으로 일주일에 한 번 모든 선수의 능력, 가치, 능력치를 기록합니다. 앱을 연 채로 게임을 진행하면 이 선수의 성장이 여기에 표시됩니다.",
    offTitle: "이 저장 파일에는 기록이 없습니다",
    offText:
      "앱은 직접 조종하는 감독이 있는 저장 파일에서, 데이터가 앱의 검사를 통과하는 게임 버전일 때 기록을 남깁니다.",
  },

  /** Development speed (see en.ts). */
  development: {
    label: "성장 속도",
    normal: "보통",
    perMonth: (amount) => `월 +${amount}`,
    mixed: "혼합",
    title: "앱이 켜져 있는 동안 매달 최소 이만큼 현재 능력이 오릅니다(PA까지)",
    info: {
      label: "성장 속도는 어떻게 작동하나요?",
      note: "매달 최소 이만큼 현재 능력이 오릅니다. 게임이 올려 준 만큼도 여기에 포함됩니다. 잠재력에서 멈춥니다.",
    },
    set: (count, amount) => `${playerCount(count)}의 성장을 월 +${amount}로 설정했습니다`,
    normalAgain: (count) => `${playerCount(count)}의 성장을 보통으로 되돌렸습니다`,
    tagTitle: (amount) => `앱이 켜져 있는 동안 매달 최소 ${amount}만큼 현재 능력이 오릅니다`,
    nationLabel: "소속 선수 성장 속도",
    nationTitle: (count) => `게임 속 이 국가의 ${playerCount(count)}에게 적용(소속팀 무관)`,
    target: {
      label: "목표",
      ability: "도달할 현재 능력",
      date: "도달할 날짜",
      set: "설정",
      title: "이 날짜까지 이 현재 능력에 도달하는 속도를 설정합니다",
    },
  },

  /** The command palette and the names of the keys in the keyboard shortcuts (see en.ts). */
  palette: {
    button: "검색",
    title: "검색 또는 명령 실행",
    placeholder: "선수, 스태프, 구단, 명령 검색",
    placeholderCommands: "명령 검색",
    commands: "명령",
    recent: "최근 연 항목",
    favourites: "즐겨찾기",
    goTo: (list: string) => `${list} 탭으로 이동`,
    searchList: "이 목록에서 검색",
    editProfile: "이 프로필 편집",
    doneEditing: "이 프로필 편집 끝내기",
    applyChanges: "이 프로필의 변경 사항 적용",
    showAll: (count: number, list: string) => `${list}에서 ${format(count)}개 모두 보기`,
    searching: "검색하는 중…",
    empty: (query: string) => `“${query}”와(과) 일치하는 항목이 없습니다.`,
    notConnected: "선수, 스태프, 구단을 검색하려면 게임에 연결하세요.",
    failed: (reason: string) => `검색하지 못했습니다: ${reason}`,
    hintMove: "이동",
    hintOpen: "열기",
    hintClose: "닫기",
    undoLast: "마지막 변경 되돌리기",
    redo: "다시 실행",
    keys: { ctrl: "Ctrl", shift: "Shift", enter: "Enter", escape: "Esc" },
    shortcuts: {
      menu: "키보드 단축키…",
      title: "키보드 단축키",
      action: "동작",
      keys: "키",
      press: "새 키를 누르세요",
      reset: "초기화",
      resetAll: "모두 초기화",
      taken: (keys, action) => `${keys}은(는) 이미 “${action}”에 쓰이고 있습니다`,
      reserved: (keys) => `${keys}은(는) 시스템 단축키입니다`,
    },
  },

  /** "My club", the page the app opens on (see en.ts). */
  home: {
    nav: "내 구단",
    loading: "구단을 찾는 중…",
    failed: (reason: string) => `구단을 찾을 수 없습니다: ${reason}`,
    manager: (name: string) => `감독: ${name}`,
    following: "팔로우하는 구단",
    nextMatch: (date: string) => `다음 경기: ${date}`,
    atHome: "홈",
    away: "원정",
    atHomeTitle: "홈 경기",
    awayTitle: "원정 경기",
    opponentTitle: "이 구단의 프로필 열기",
    clubsLabel: "내 구단들",
    openProfile: "구단 프로필",
    openProfileTitle: "구단 탭에서 이 구단 열기: 시설, 재정, 경기장 등",
    noClubTitle: "이 세이브에는 맡고 있는 구단이 없습니다",
    noClubText:
      "대신 여기서 팔로우할 구단을 선택하세요: 선수단, 살펴봐야 할 선수, 팀 전체에 적용하는 기능을 볼 수 있습니다.",
    chooseAnother: "다른 구단 선택",
    searchLabel: "팔로우할 구단",
    squad: "선수단",
    cards: {
      label: "살펴봐야 할 선수",
      lowMorale: "낮은 사기",
      tired: "피로",
      contracts: "계약 만료 임박",
      injuredHint: "부상 중인 선수",
      bannedHint: "출장 정지 중인 선수",
      lowMoraleHint: (below: string) => `사기가 ${below} 미만인 선수`,
      tiredHint: (below: string) => `컨디션이 ${below} 미만인 선수`,
      contractsHint: (months: number) => `계약이 ${months}개월 안에 끝나는 선수`,
      development: "성장",
      developmentHint: "한 달 전과 비교한 현재 능력 (앱의 주간 기록 기준)",
      more: (count: number) => `외 ${format(count)}명`,
      listed: (title: string, count: number) => `${title}: ${format(count)}명`,
      showAll: "모두 보기",
      lowSharpness: "낮은 경기력",
      lowCohesion: "낮은 결속력",
      lowTactics: "낮은 전술 숙련도",
      growth: "성장 여지",
      lowSharpnessHint: (below: string) => `경기력이 ${below} 미만인 선수`,
      lowCohesionHint: (below: string) => `구단과의 결속력이 ${below} 미만인 선수`,
      lowTacticsHint: (below: string) => `전술 숙련도가 ${below} 미만인 선수`,
      unrestHint: "일부 동료가 불만을 가진 선수",
      growthHint: (points: number) => `잠재 능력이 현재 능력보다 ${points} 이상 높은 선수`,
      none: "없음",
      choose: "카드 선택",
      chooseNote: "체크한 카드가 표시되고, 화살표로 순서를 바꿉니다.",
      moveUp: (card: string) => `${card} 위로`,
      moveDown: (card: string) => `${card} 아래로`,
    },
  },

  /** What's new: what a version brings (see en.ts). */
  whatsNew: {
    title: (version: string) => `${version} 버전의 새 기능`,
    updated: "FMLibreEditor가 업데이트되었습니다.",
    version: (version: string) => `${version} 버전`,
    thanks: (names: string) => `${names} 님께 감사드립니다.`,
    allChanges: "모든 변경 사항",
    allChangesTitle: "이 버전의 전체 노트를 GitHub에서 열기",
    close: "확인",
    link: "새 기능",
    command: "이 버전의 새 기능",
    versions: {
      "0.6.1": [
        {
          title: "FM 27.2.1.",
          text: "12월 15일 업데이트를 Game Pass, Steam, Mac에서 인식하며, 모든 기능이 이전처럼 작동합니다.",
        },
      ],
      "0.6.0": [
        {
          title: "더 빨라지고, 더 이상 멈추지 않습니다.",
          text: "에디터가 게임을 읽는 동안에도 창이 멈추지 않습니다. 가장 길게 멈추던 시간이 3.5초에서 50분의 1초로 줄었습니다. 검색은 220ms 걸리던 것이 약 60ms 만에 응답하고, 프로필은 170ms 걸리던 것이 60ms 만에 열리며, 시작할 때 앱이 불러오는 양은 예전의 약 7분의 1입니다.",
        },
        {
          title: "표.",
          text: "목록이 처음 몇백 행이 아니라 모든 행을 보여 줍니다. 열을 옮기고, 너비를 조정하고, 숨기고, 추가할 수 있으며, 여러 열로 정렬하고 레이아웃을 이름을 붙여 저장할 수 있습니다. 여러 행을 선택하고, 행을 오른쪽 클릭해 메뉴를 열고, 셀을 더블클릭해 그 자리에서 값을 편집하세요.",
        },
        {
          title: "프로필.",
          text: "프로필은 제자리에 머무는 머리글 아래 탭으로 나뉘며, 창 전체를 쓸 수도 있습니다. 여러 프로필을 탭으로 열어 두고, 고정하고, 뒤로·앞으로 이동하거나, 두 개를 나란히 놓으세요. 이름 위에 포인터를 올리면 작은 프로필이 보이고, 즐겨찾기에 별표를 할 수 있습니다.",
        },
        {
          title: "커리어별로 따로.",
          text: "고정한 항목, 성장 속도, 변경 내역, 주간 기록이 이제 저장 파일별로 관리되므로, 커리어를 다른 이름으로 저장한 사본은 자기만의 것으로 시작합니다.",
        },
        {
          title: "성장 속도.",
          text: "×2~×10 대신 월 +1, +2, +3 또는 +5의 현재 능력, 또는 날짜까지 도달할 목표 능력을 정합니다. 게임이 올려 주는 만큼도 여기에 포함되므로, 한 달이 지나면 속도에 정한 만큼 오릅니다.",
        },
        {
          title: "변경 사항.",
          text: "게임에 값을 쓴 직후 알림에 되돌리기가 나타납니다. 변경 내역 화면에서는 변경에 메모를 달고, 여러 개를 한 번에 되돌리고, 되돌린 변경을 다시 쓰고, 기록에 책갈피를 넣고, 값을 템플릿으로 저장해 다른 대상에게 쓸 수 있습니다.",
        },
        {
          title: "내 구단과 스카우트.",
          text: "내 구단에 다음 경기, 팀의 평균, 최근 성장한 선수가 표시되며, 어떤 팀 작업을 버튼으로 둘지 고를 수 있습니다. 스카우트에는 지금 쓰는 전술의 베스트 11과 어떤 선수를 영입하면 거기에 무엇이 더해지는지가 나오고, 선수의 전술 탭에는 역할별 적합도가 나옵니다.",
        },
        {
          title: "그 밖의 새 기능.",
          text: "모양 설정(배율, 행 높이, 능력치 색상, 내 구단에서 가져온 강조 색상, 테마 3개 추가), 바꿀 수 있는 키보드 단축키, 더 많은 선수 필터, 그리고 국가대표의 팀 작업과 고정이 생겼습니다.",
        },
        {
          title: "수정 사항.",
          text: "B팀 선수를 더 이상 임대 선수로 착각하지 않으므로, 그 선수의 이적을 다음 날로 예약할 수 있습니다.",
        },
      ],
      "0.5.7": [
        {
          title: "FM 27.2.0.",
          text: "12월 9일 업데이트를 Game Pass, Steam, Mac에서 인식하며, 모든 기능이 이전처럼 작동합니다.",
        },
        {
          title: "성장 속도.",
          text: "선수는 성장 탭에서, 팀은 선수단 탭에서, 한 나라의 선수들은 국가대표 프로필에서 ×2, ×3, ×5, ×10을 고르세요. 앱이 열려 있는 동안 능력이 오를 때마다 그 배수만큼 계산됩니다.",
        },
        {
          title: "이적 조항.",
          text: "선수 계약에 다음 이적 시 다른 클럽이 받을 몫이 표시되고, 클럽 재정에는 클럽이 받을 몫과 소속 선수들이 지닌 몫이 표시됩니다. 이적을 예약할 때 판매 클럽에 재이적시 일부 지급이나 수익 일부 지급을 정할 수 있습니다.",
        },
        {
          title: "클럽 세부 정보.",
          text: "클럽 프로필에 관중 수(변경 가능), 라이벌, 항목별 수입과 지출이 표시됩니다.",
        },
        {
          title: "스태프.",
          text: "게임이 계획한 스태프의 은퇴를 막고, 클럽 유스 팀의 직무를 맡기거나, 생년월일을 바꿀 수 있습니다. 클럽 스태프 탭의 이름을 누르면 프로필이 열리고, 그곳의 일괄 편집은 스태프 전원에게 적용됩니다.",
        },
        {
          title: "선수 목록.",
          text: "유망주 기본 필터, 생성된 선수 필터, 정렬과 필터가 가능한 몸값 열, 추가 국적까지 찾는 국적 필터가 생겼습니다. 선수 프로필에 게임이 정한 성격이 표시됩니다.",
        },
        {
          title: "그 밖의 새 기능.",
          text: "대회 탭에서 리그의 교체 규칙을 바꾸고, 국가대표의 세계 순위와 주장을 확인하고, 앱을 포르투갈어(포르투갈)로 쓸 수 있습니다. 스카우트가 전술 화면의 모든 역할을 인식합니다.",
        },
        {
          title: "수정 사항.",
          text: "스카우트의 급료 여유분이 게임에 남은 급료 예산이 되었고, 평가는 언어의 소수점 기호를 따르며, 이적 대화상자는 임대로 선수가 한 시즌에 세 번째 클럽으로 가게 되면(게임이 취소함) 알려 줍니다.",
        },
      ],
      "0.5.6": [
        {
          title: "해고 불가능.",
          text: "내 감독을 해고할 수 없게 만듭니다. 편집하는 동안 프로필의 해고 불가능에 체크하세요.",
        },
        {
          title: "게임 자체 이미지.",
          text: "그래픽 팩에 없는 구단 로고, 얼굴, 국기, 대회 로고를 게임 자체에서 가져와 보여 줍니다.",
        },
        {
          title: "경기용 강화.",
          text: "팀의 경기일에 선수단 탭의 경기용 강화로 모든 선수의 능력치를 최고로 올리고, 다음 날 앱이 원래대로 되돌립니다.",
        },
        {
          title: "권장 CA.",
          text: "선수를 편집하는 동안 능력치와 포지션에 맞는 CA가 현재 CA 옆에 표시되며, 한 번 클릭하면 입력됩니다.",
        },
        {
          title: "국가대표.",
          text: "국가대표팀 프로필에 국가 정보가 표시되고, 유소년 평가와 국가 설정을 바꿀 수 있습니다.",
        },
        {
          title: "그 밖의 새 기능.",
          text: "스태프 이름 변경, 팀의 전술 숙련도를 원하는 비율로 설정, 라이트 또는 다크 테마 선택, 브라질 포르투갈어 사용이 가능합니다. 스카우트가 역할 5개를 더 알아보고, 성장 탭은 앱이 열려 있는 동안 게임 속 한 주마다 기록을 추가합니다.",
        },
        {
          title: "수정 사항.",
          text: "모든 변경이 거부되던 세이브에서도 구단 자금을 다시 바꿀 수 있고, 오류가 무엇이 잘못됐는지 알려 주며, 선수 등록 규정이 없는 대회도 대회 탭에 나옵니다. 게임에서 세이브를 불러온 뒤에는 데이터 다시 불러오기가 그 전의 변경을 이전 세션의 변경처럼 표시합니다.",
        },
      ],
      "0.5.5": [
        {
          title: "FM 27.1.1.",
          text: "11월 24일 업데이트를 Game Pass, Steam, Mac에서 인식하며 모든 기능이 이전처럼 작동합니다. 앞으로 업데이트가 나오면 그 버전을 아는 새 버전이 나올 때까지 구단 재정과 사용 중인 전술을 계속 읽습니다.",
        },
        {
          title: "대회 탭.",
          text: "각 대회의 선수 등록 규정(선수단에 등록할 수 있는 외국인 선수 수 등)을 이번 시즌과 다음 시즌으로 나누어 확인하고 바꿀 수 있습니다.",
        },
        {
          title: "임대.",
          text: "이적 대화 상자의 새 임대 옵션으로 이적 시장 기간 안팎에 상관없이 게임의 다음 날로 임대를 예약합니다. 마지막 날, 상대 구단이 부담할 급여 비율, 월 임대료, 원하면 완전 이적 옵션을 정할 수 있습니다.",
        },
        {
          title: "레시피.",
          text: "선수나 구단을 위한 준비된 변경 세트입니다. 유망주로 만들기, 부상에 강하게, 선수 생활 연장, 구단을 부자로, 최고 시설이 있으며, 쓰기 전에 무엇이 바뀌는지 먼저 보여 줍니다. 되돌리기 한 번으로 취소됩니다.",
        },
        {
          title: "성장.",
          text: "앱이 게임을 읽을 때 게임 속 한 주에 한 번 모든 선수를 기록하며, 선수 프로필의 새 성장 탭에서 커리어 동안 능력, 잠재력, 가치, 능력치가 어떻게 변했는지 볼 수 있습니다.",
        },
        {
          title: "B팀.",
          text: "구단의 선수단 탭에서 구단의 팀들 다음에 B팀(레알 마드리드의 카스티야 등)도 보여 주며, 팀 작업도 그대로 적용됩니다.",
        },
        {
          title: "더 짧은 설명.",
          text: "버튼 설명이 한 줄로 줄었고, 창을 가로지르는 긴 띠 대신 작은 상자에 나타납니다.",
        },
      ],
      "0.5.4": [
        {
          title: "선수 경력에 남는 이적.",
          text: "선수를 옮길 때 첫 번째 선택지가 된 이적은 게임의 다음 날로 이적을 예약합니다. 게임이 자신의 이적처럼 처리해 이적료를 지급하고 선수의 경력 기록에 남기며, 이번 시즌 이전 구단에서 뛴 경기는 별도의 줄로 남습니다. 바로 이동은 지금처럼 즉시 옮깁니다.",
        },
        {
          title: "팀 최상 상태와 팀 최악 상태.",
          text: "구단의 선수단 탭에서 한 번 누르면 팀 전체를 치료하고 사기를 높이고 회복시키며 결속력과 전술을 최고로 올립니다. 팀 최악 상태는 확인을 거친 뒤 그 반대로 합니다. 어느 쪽이든 되돌리기 한 번으로 취소되며, 개별 작업은 다른 작업에 있습니다.",
        },
        {
          title: "선수단 선호 플레이 일괄 설정.",
          text: "구단의 선수단 탭에서 다른 작업 메뉴의 선수단 선호 플레이 일괄 설정으로 고른 특성을 팀 선수 전원에게 추가하거나 삭제합니다. 다른 특성은 그대로 둡니다. 되돌리기 한 번으로 취소됩니다.",
        },
        {
          title: "스태프 전원 이적.",
          text: "구단의 스태프 탭에서 스태프 전원을 한 번에 다른 구단으로, 각자 같은 직책 그대로 옮깁니다. 되돌리기 한 번이면 모두 돌아옵니다.",
        },
        {
          title: "국가대표.",
          text: "국가대표 성인 팀 선수단에 모두 치료, 모두 사기 진작, 모두 회복이 생겼고, 선수단 표에 컨디션, 경기력, 사기가 표시됩니다.",
        },
        {
          title: "스폰서 계약.",
          text: "구단 재정에 스폰서 계약을 읽기 전용으로 보여 줍니다. 각 계약이 시즌마다, 그리고 전체로 지급하는 금액, 기간, 강등 시 달라지는 내용을 볼 수 있습니다.",
        },
        {
          title: "수정.",
          text: "일부 커리어에서 스태프를 제대로 읽었는데도 스태프 검사가 실패해 스태프가 읽기 전용이 되고 치료, 결속력 최대, 전술 최대가 거부되었습니다. 이제 통과합니다.",
        },
      ],
      "0.5.3": [
        {
          title: "FM27의 11월 17일 업데이트.",
          text: "Windows와 macOS에서 Game Pass 0.9.2524.0과 Steam 빌드 26620374를 지원합니다. 업데이트로 위치가 바뀐 구단 재정과 팀이 쓰는 전술을 다시 읽습니다.",
        },
        {
          title: "국가대표.",
          text: "구단 목록 위의 전환 버튼으로 모든 나라의 남자·여자 국가대표를 볼 수 있습니다. 팀의 선수단, 유소년 팀(U-21, U-20 등)과 그 선수단, 각 팀의 명성을 보여 주며 명성은 편집할 수 있습니다.",
        },
        {
          title: "리그 상금.",
          text: "구단 개요에 소속 리그가 이번 시즌 최종 순위별·경기당 지급하는 상금을 보여 주며, 금액은 시즌이 끝날 때까지 리그의 모든 구단에 대해 바꿀 수 있습니다.",
        },
        {
          title: "수정.",
          text: "유소년 선수가 2020년 이후 출생한 세이브도 이제 편집기가 쓰기 전에 하는 검사를 통과합니다.",
        },
      ],
      "0.5.2": [
        {
          title: "내 구단.",
          text: "앱이 지휘하는 구단 화면으로 열립니다. 살펴봐야 할 선수, 구단 자금, 선수단 작업을 한곳에 모았습니다. 내 구단이 없으면 구단 하나를 팔로우할 수 있습니다.",
        },
        {
          title: "명령 팔레트.",
          text: "Ctrl+K(Mac에서는 ⌘K)로 선수, 스태프, 구단, 명령을 찾을 수 있고, 단축키로 탭 사이를 이동할 수 있습니다.",
        },
        {
          title: "스카우트.",
          text: "시장의 기회, 내보낼 선수와 비슷한 선수, 같은 포지션의 1번 선수와의 비교, 이미지나 PDF로 저장하는 스카우트 보고서, 경기장 위의 선수단, 유소년 입단.",
        },
        {
          title: "선수 이름 변경.",
          text: "이름, 성, 호칭, 전체 이름을 바꿀 수 있습니다. 게임이 새 이름을 세이브에 보관합니다.",
        },
        {
          title: "계약과 스태프.",
          text: "클릭 한 번으로 계약을 5년 연장하거나, 일괄 편집으로 여러 선수에게 연수를 더할 수 있습니다. 스태프 한 명 또는 구단의 전체 스태프를 방출해도 되돌리기 한 번으로 복구됩니다.",
        },
        {
          title: "전술 최대.",
          text: "구단의 선수단 탭에서 팀의 전술 숙련도를 최대로 올립니다. 불만 사유도 이제 게임이 쓰는 표현 그대로 표시됩니다.",
        },
        {
          title: "변경 내용 보관.",
          text: "각 커리어의 변경 내용이 재시작 후에도 변경 내역 탭에 남고, 검색, 필터, 내보내기를 할 수 있습니다.",
        },
        {
          title: "구단 필터.",
          text: "국가, 리그, 명성. 일괄 편집과 내보내기는 목록에 표시된 구단을 대상으로 합니다.",
        },
        {
          title: "러시아어와 일본어.",
          text: "언어가 두 개 더 늘었습니다. 11월 12일 Steam 업데이트도 이제 지원하는 빌드입니다.",
        },
      ],
    } as Record<string, { title: string; text: string }[]>,
  },

  career: {
    heldBack: "앱이 어떤 세이브 파일인지 알 수 없어 아직 아무것도 고정하거나 가속하지 않았습니다.",
    heldLast: (frozen, development) => {
      const parts = [
        frozen > 0 && `고정 ${format(frozen)}건`,
        development > 0 && `성장 속도 ${format(development)}건`,
      ].filter(Boolean);
      return parts.length === 0
        ? "지난번에 대기 중인 항목이 있었습니다."
        : `지난번에는 ${parts.join(", ")}이 켜져 있었습니다.`;
    },
    turnOn: "켜기",
    notNow: "나중에",
    unseen: "앱이 처음 보는 세이브 파일이라 아무것도 고정하거나 가속하지 않았습니다.",
    continueHint: "앱이 아는 커리어라면 여기서 이어 가세요.",
    continueNamed: (name) => `'${name}' 이어 가기`,
    continueEarlier: "이전 세이브 이어 가기",
    brings: (frozen, development, count) =>
      [
        frozen > 0 && `고정 ${format(frozen)}건`,
        development > 0 && `성장 속도 ${format(development)}건`,
        count > 0 && changes(count),
      ]
        .filter(Boolean)
        .join(", "),
    newSave: "새 세이브입니다",
    test: "테스트",
    menu: "커리어…",
    title: "커리어",
    name: "이름",
    save: "저장",
    noFile: "앱이 이 세이브의 파일을 알 수 없어 커리어와 그 복사본을 구별하지 못합니다.",
    testSave: "테스트 세이브",
    testNote: "이것저것 시험해 보는 세이브입니다. 상태 줄에 표시됩니다.",
    frozen: (count) => `고정: ${format(count)}`,
    development: (count) => `성장 속도: ${format(count)}`,
    unfreezeAll: "고정 모두 해제",
    allToNormal: "모두 보통으로",
    unfrozen: (count) => `${format(count)}건 고정 해제`,
    normalAgain: (count) => `${format(count)}건 게임 속도로 복귀`,
    close: "닫기",
    allSpeedsNormal: "성장 속도 모두 보통으로",
  },

  tableColumns: {
    menu: "열",
    general: "일반",
    reset: "열 초기화",
    resize: (name: string) => `${name} 너비 조정`,
    sortKey: (place: number) => `정렬 키 ${place}`,
    layout: "레이아웃",
    layoutDefault: "기본값",
    layoutCustom: "사용자 지정",
    saveLayout: "다른 이름으로 레이아웃 저장…",
    layoutName: "레이아웃 이름",
    layoutPlaceholder: "레이아웃 이름",
    deleteLayout: "레이아웃 삭제",
    replaceLayout: (name: string) => `“${name}”(이)라는 레이아웃이 이미 있습니다. 바꿀까요?`,
    layoutsFull: (max: number) => `레이아웃은 ${max}개까지 저장할 수 있습니다. 먼저 하나를 삭제하거나, 이름으로 하나를 바꾸세요.`,
    ready: {
      wonderkids: "유망주 찾기",
      contracts: "계약 점검",
      hidden: "숨겨진 능력치",
      transfers: "이적 명단",
      goalkeepers: "골키퍼 분석",
      physical: "신체 능력",
    },
  },

  listRows: {
    picked: (count) => `${format(count)}개 선택됨`,
    cut: (max) => `Shift+클릭으로 최대 ${format(max)}행까지 선택됩니다`,
    clear: "선택 해제",
    menu: "행 작업",
    open: "프로필 열기",
    favourite: "즐겨찾기에 추가",
    unfavourite: "즐겨찾기에서 제거",
    copyUid: "UID 복사",
    copyName: "이름 복사",
    massEdit: "일괄 편집…",
    cellChanges: "목록의 변경 사항",
    cellProblem: (name, problem) => `${name}: ${problem}`,
  },

  appearance: {
    menu: "모양…",
    title: "모양",
    scale: "인터페이스 배율",
    density: "표 밀도",
    compact: "좁게",
    normal: "보통",
    comfortable: "넓게",
    bands: "능력치 색상",
    bandColour: (from: number, to: number) => `${from}–${to} 색상`,
    limit: (band: number) => `${band}단계 최고값`,
    reset: "초기화",
    clubAccent: "내 구단 강조 색상",
    clubAccentNote: "내 구단 엠블럼에서 색을 가져옵니다.",
    clubTheme: "동적 클럽 테마",
    clubThemeNote: "구단과 소속 선수의 프로필에 구단 색상을 표시합니다.",
    close: "닫기",
  },

  profileTabs: {
    tabs: {
      overview: "개요",
      attributes: "능력치",
      tactics: "전술",
      contract: "계약",
      health: "건강",
      personal: "개인",
      progress: "성장",
      history: "기록",
    },
    staffTabsLabel: "스태프 프로필 구역",
    hasChanges: "변경 있음",
    fullWindow: "창 전체",
    besideList: "목록 옆",
    none: "없음",
    frozen: "고정됨",
    frozenParts: { attributes: "능력치", fitness: "컨디션 및 경기력", positions: "포지션" },
    noHistory: "아직 에디터로 여기에서 바꾼 것이 없습니다",
    roleFit: {
      title: "역할 적합도",
      showAll: (n: number) => `모두 보기 (${format(n)})`,
      showFewer: "적게 보기",
      lowestNote: "가장 낮은 핵심 능력치를 올리면 적합도가 가장 많이 오릅니다.",
    },
  },

  openProfiles: {
    label: "열린 프로필",
    notApplied: "적용하지 않은 변경",
    close: "탭 닫기",
    pin: "탭 고정",
    unpin: "탭 고정 해제",
    menu: "탭 작업",
    closeOne: "닫기",
    closeOthers: "다른 탭 닫기",
    back: "뒤로",
    forward: "앞으로",
    noBack: "이전 프로필이 없습니다",
    noForward: "다음 프로필이 없습니다",
    pair: "프로필 두 개를 나란히",
    single: "프로필 하나",
    openInTab: "새 탭에서 열기",
    reopen: "닫은 프로필 다시 열기",
  },

  errors,
};
