// The European Portuguese text of the UI: the same shape as `en.ts` (a missing or extra key fails the build). The
// comments in `en.ts` say what each string is for.
//
// The football words are the game's own: `languages.fmf` holds FM27's European Portuguese in its "Português" block, and
// the attributes, positions, roles, jobs, squad statuses, contract clauses and traits are worded as it words them
// (guarda-redes, defesa-central, equipa, plantel, adeptos, golo), in the spelling used in Portugal today.

import type {
  CheckKey,
  Concern,
  EditEntity,
  Entity,
  ExportEntity,
  ExportFormat,
  GraphicsCounts,
  MassOperationKind,
  MassPreview,
  OpportunityKind,
  PlayerSort,
  SessionChoice,
  SquadSort,
  StaffSort,
  Storefront,
} from "../types";
import { fieldName } from "./fieldNames";
import { reasonText } from "./reasons";
import type { ErrorTexts, Strings } from "./en";
import { REASONS_PT_PT } from "./reasons/pt-PT";

const numbers = new Intl.NumberFormat("pt-PT");
const percents = new Intl.NumberFormat("pt-PT", { maximumFractionDigits: 1 });

/** A count or an amount with the language's thousands separators: "12 345" ("1234" with four digits). */
const format = (value: number) => numbers.format(value);

/** "Nenhuma alteração", "1 alteração", "3 alterações", "12 345 alterações". */
const changeCount = (count: number) =>
  count === 0 ? "Nenhuma alteração" : count === 1 ? "1 alteração" : `${format(count)} alterações`;

/** "1 jogador", "12 jogadores". */
const playerCount = (count: number) => (count === 1 ? "1 jogador" : `${format(count)} jogadores`);

/** "1 valor mantido", "12 valores mantidos". */
const valuesLeftAlone = (count: number) =>
  count === 1 ? "1 valor mantido" : `${format(count)} valores mantidos`;

/** "237 jogadores", "1 jogador", "237 funcionários", "1 funcionário", "12 clubes", "1 clube". */
const entityCount: Record<Entity, (count: number) => string> = {
  player: (count) => (count === 1 ? "1 jogador" : `${format(count)} jogadores`),
  staff: (count) => (count === 1 ? "1 funcionário" : `${format(count)} funcionários`),
  club: (count) => (count === 1 ? "1 clube" : `${format(count)} clubes`),
};

/** What each list holds, in the plural. */
const entityNouns: Record<Entity, string> = { player: "jogadores", staff: "funcionários", club: "clubes" };

/**
 * Squad statuses, by the codes contracts hold them as; named as the game's contract screen names them. 15, 16,
 * 17, 20 and 21 are goalkeepers' (21 is the game's "Emergency Backup" too).
 */
const SQUAD_STATUSES: Partial<Record<number, string>> = {
  1: "Jogador estrela",
  2: "Jogador importante",
  3: "Titular regular",
  4: "Jogador do plantel",
  5: "Suplente de impacto",
  7: "Jogador de grupo",
  9: "Reserva de emergência",
  10: "Promessa no imediato",
  11: "Promessa para o futuro",
  13: "Jovem",
  14: "Titular da equipa B",
  15: "Guarda-redes titular",
  16: "Guarda-redes das taças",
  17: "Guarda-redes das taças nacionais",
  20: "Reserva",
  21: "Reserva de emergência (guarda-redes)",
  22: "Excedentário",
};

/** The kinds of contract, by the codes contracts hold them as; 8, 10 and 11 are the MLS's, and the game
 * shows 8 and 11 under one name. */
const CONTRACT_TYPES: Partial<Record<number, string>> = {
  0: "Contrato a tempo parcial",
  1: "Contrato a tempo inteiro",
  2: "Contrato de amador",
  3: "Contrato de formação",
  4: "Sem contrato",
  8: "Contrato sénior",
  10: "Contrato sénior de salário mínimo",
  11: "Contrato sénior",
};

/**
 * Sentences for the failures of the Rust commands, by code (see `describeError` in format.ts). Each gets the values
 * the failure names, its amounts and dates already written out; fields come as keys, which `fieldName` names. A code
 * a dictionary leaves out shows the English message the command sent.
 */

/** The name of the field a failure names. */
const field = (key: string | undefined) => fieldName(ptPT, key ?? "");

/** A day the commands name as "20280131", written out: "31 de janeiro de 2028". */
const dayText = (value: string | undefined) => {
  const [y, m, d] = [Number(value?.slice(0, 4)), Number(value?.slice(4, 6)), Number(value?.slice(6, 8))];
  return new Date(y, m - 1, d).toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" });
};

/** What a check is about, from the key a failure gives, with a capital: "Contratos". */
const checkName = (key: string | undefined) => {
  const name = (ptPT.checks as Partial<Record<string, string>>)[key ?? ""] ?? key ?? "";
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** Messages for the commands' failures, in Portuguese. */
const errors: ErrorTexts = {
  "subs.notInLayout": () => "As regras de substituição não estão disponíveis.",
  "subs.notOffered": () => "Esta regra de substituição não pode ser escolhida.",
  "subs.noSettings": () => "Nenhuma fase iniciada desta competição tem regras de substituição.",
  "team.nobodyInjured": () => "Ninguém nesta equipa está lesionado.",
  "development.targetDate": () => "Escolha uma data depois da data do jogo.",
  "development.targetLow": (p) =>
    p.ability ? `Já tem ${p.ability} de capacidade atual: escolha um valor mais alto.` : "Já tem essa capacidade atual.",
  "development.targetHigh": (p) =>
    p.potential ? `Isso ultrapassa o potencial dele (${p.potential}).` : "Isso ultrapassa o potencial dele.",
  "development.targetFast": () => "Seria preciso mais de +20 por mês: escolha uma data mais distante ou um objetivo mais baixo.",
  "team.noCohesion": () =>
    "O editor não consegue ler o coesão desta equipa: esta versão do jogo ainda não foi verificada para isso, ou nenhum jogador tem registo no clube.",
  "boost.noDate": () =>
    "O editor não consegue ler a data do jogo, por isso não sabe quando termina o dia de jogo.",
  "boost.noMatch": (p) =>
    p.next
      ? "Esta equipa não joga hoje: o reforço só vale para um dia de jogo. " +
        `O próximo jogo é em ${dayText(p.next)}.`
      : "Esta equipa não joga hoje: o reforço só vale para um dia de jogo.",
  "boost.noFixtures": () =>
    "O editor não consegue ler o calendário nesta versão do jogo, por isso não sabe quando é dia de jogo.",
  "template.name": () => "Dê um nome ao modelo.",
  "template.empty": () => "Nenhuma das alterações selecionadas é um valor que um modelo possa guardar.",
  "template.mixed": () => "Um modelo guarda valores de um só tipo. Selecione só alterações de jogadores, de funcionários ou de clubes.",
  "template.full": () => "Não há espaço para outro modelo. Apague um primeiro.",
  "team.noTactics": () =>
    "O editor não consegue ler o grau de familiaridade desta equipa com a tática: esta versão do jogo ainda não foi verificada para isso, ou a equipa não joga com uma tática escolhida por si.",
  "edit.unknownField": (p) => `Não existe um campo editável “${p.field}” aqui.`,
  "edit.outOfRange": (p) => `${p.value} não é um valor válido para ${field(p.field)}: aceita de ${p.min} a ${p.max}.`,
  "edit.notADate": (p) => `${p.value} não é uma data válida para ${field(p.field)}.`,
  "edit.notAChoice": (p) => `${p.value} não é um dos valores que ${field(p.field)} aceita.`,
  "edit.taken": (p) => `O número ${p.value} já está a ser usado: ${p.name ?? `o jogador com UID ${p.uid}`} usa essa camisola.`,
  "edit.unsupported": (p) => `${field(p.field)} não pode ser alterado desta forma: ${p.reason}.`,
  "edit.noRecord": (p) => `${field(p.field)} não pode ser alterado aqui: o registo está ausente ou não coincide.`,
  "edit.unset": (p) => `${field(p.field)} não está definido no jogo, por isso foi mantido como está.`,
  "edit.implausible": (p) => `${field(p.field)} mostra ${p.value}, um valor que não pode ter; foi mantido como está por segurança.`,
  "edit.notApplied": (p) => `${field(p.field)}: foi gravado ${p.wrote}, mas a leitura devolveu ${p.read}.`,
  "edit.conflict": (p) => `${field(p.field)} é agora ${p.found}, e não ${p.expected}: o jogo alterou-o depois.`,
  "move.sellOn": () => "Introduza uma percentagem entre 1 e 50.",
  "move.sellOnLayout": () => "Esta versão do jogo não permite dar uma parte da próxima venda.",
  "move.profitShare": () => "Introduza uma percentagem do lucro entre 1 e 50.",
  "move.profitShareLayout": () => "Esta versão do jogo não permite partilhar o lucro da próxima transferência.",
  "move.bothShares": () => "O jogo paga apenas uma percentagem da próxima transferência: indique a da transferência ou a do lucro, não as duas.",
  "move.outOfRange": (p) => `${p.value} não é um valor válido para ${field(p.field)}: aceita de ${p.min} a ${p.max}.`,
  "loan.end": (p) => `O empréstimo tem de terminar depois da chegada dele e, no máximo, junto com o contrato: de ${dayText(p.earliest)} a ${dayText(p.latest)}.`,
  "loan.noModel": () =>
    "O jogo não tem nenhum empréstimo em curso que sirva de modelo a este. Tente de novo depois de passar um dia no jogo.",
  "names.unknown": () =>
    "O editor não encontra onde o jogo guarda os nomes das pessoas nesta versão, por isso não consegue alterá-los.",
  "names.noRoom": (p) =>
    `O jogo não tem espaço para ${({ first: "mais um nome", last: "mais um apelido", common: "mais um nome popular" } as Record<string, string>)[p.table] ?? "mais um nome"} novo neste momento. ` +
    "Ele abre espaço sozinho à medida que chegam novos jogadores e funcionários; ou grave o jogo, carregue o jogo gravado de novo e tente outra vez.",
  "names.same": () => "Esse já é o nome.",
  "names.bad": (p) =>
    `O nome ou o apelido não pode ficar vazio, e nenhum nome pode começar ou terminar com um espaço, ter carateres de controlo ou ultrapassar ${p.max} bytes.`,
  "export.failed": (p) => `Não foi possível gravar o ficheiro: ${p.reason}`,
  "export.notAllowed": (p) =>
    `O FMLibreEditor não pode gravar em ${p.folder}. Se o macOS perguntou se podia usar a pasta Documentos, permita-o ` +
    "em Definições do Sistema › Privacidade e Segurança › Ficheiros e Pastas e exporte de novo.",
  "export.openFailed": (p) => `Não foi possível abrir: ${p.reason}`,
  "guard.unknownBuild": () =>
    "O FMLibreEditor não foi verificado com esta versão do jogo, por isso não grava nela. “Editar mesmo assim”, no " +
    "aviso no topo, ativa a edição.",
  "guard.failed": (p) =>
    `${checkName(p.check)} não coincidiu nesta versão do jogo, por isso o FMLibreEditor deixa esses dados como estão.`,
  "guard.saveChanged": () =>
    "O jogo carregou um jogo gravado ou voltou ao menu principal depois de o FMLibreEditor o ler, por isso nada é alterado " +
    "até recarregar os dados.",
  "memory.noBridge": () =>
    "O macOS não deixa o FMLibreEditor aceder ao jogo: o jogo foi iniciado sem a ponte do FMLibreEditor. Configure " +
    "a ponte e inicie o jogo de novo pela Steam.",
  "staff.directorTaken": (p) =>
    `${p.name ?? "Outra pessoa"} já é o diretor desportivo do clube. Atribua a este funcionário outra função ` +
    `lá, ou mova primeiro ${p.name ?? "essa pessoa"}.`,
  "staff.managerTaken": (p) =>
    `${p.name ?? "Outra pessoa"} já é o treinador desta equipa. Atribua a este funcionário outra função lá, ou ` +
    `mova primeiro ${p.name ?? "essa pessoa"}.`,
  "staff.yourClub": () =>
    "Treina este clube. Atribua a este funcionário outra função lá: o FMLibreEditor nunca toma o seu lugar.",
  "staff.noJob": () => "Escolha a função que a pessoa assume no clube.",
  "staff.team": () => "Escolha uma das equipas deste clube.",
  "staff.teamJob": () => "Esta função só existe na equipa principal.",
  "staff.noModel": (p) =>
    p.staff === "0"
      ? "Este clube não tem funcionários: o jogo não mantém nenhum nos clubes de ligas que não são jogáveis neste jogo gravado."
      : "Nenhum funcionário deste clube tem um contrato a tempo inteiro próprio que sirva de modelo a um novo.",
  "scout.noClub": () => "Não treina nenhum clube neste jogo gravado, por isso não há para quem observar jogadores.",
  "scout.noTactic": (p) => `Não foi possível ler a tática de ${p.club} no jogo.`,
  "scout.notPlaced": () => "O jogador não está numa posição da tática.",
  "scouting.noTactic": () => "O jogo não tem tática para esta equipa.",
  "scout.unknownRole": (p) => `O editor não conhece a função ${p.role}.`,
  "setup.steamRunning": () =>
    "A Steam está aberta, por isso as opções de arranque do FM27 foram mantidas; a ponte em si está instalada. Feche a Steam e " +
    "tente de novo, ou escreva você mesmo a opção de arranque na Steam.",
};

/**
 * The kinds of contract clauses and bonuses, by the codes contracts hold them as; named as the game's contract
 * screen names them (6, which only the German one was seen in, after what it does). The game shows no 54, 58 or 63.
 */
const CLAUSE_NAMES_EN: Partial<Record<number, string>> = {
  0: "Cláusula de rescisão",
  1: "Cláusula de dispensa por despromoção",
  2: "Cláusula de dispensa por falhar a promoção",
  3: "Aumento salarial anual",
  4: "Aumento salarial por promoção",
  5: "Redução salarial por despromoção",
  6: "Cláusula de rescisão para um cargo na equipa técnica",
  8: "Percentagem da comissão de venda",
  9: "Percentagem do lucro da comissão de venda",
  10: "Bónus por atingir uma marca de golos na época",
  11: "Extensão de 1 ano após jogos na liga (última época)",
  12: "Cláusula de igualdade com o mais bem pago",
  13: "Salário após alcançar jogos da liga pelo clube",
  14: "Aumento salarial por subida à divisão principal",
  15: "Redução salarial por despromoção da divisão principal",
  16: "Cláusula de rescisão (clubes estrangeiros)",
  17: "Cláusula de rescisão (clubes do mesmo país em divisões superiores)",
  18: "Cláusula de rescisão (clubes do mesmo país)",
  19: "Salário após alcançar internacionalizações",
  20: "Percentagem do ordenado paga por patrocinador",
  21: "Percentagem das receitas de bilheteira paga ao jogador",
  22: "Opção de extensão de contrato pelo clube",
  23: "Dispensar compensação do clube pelo cargo de treinador",
  25: "Extensão de 1 ano após jogos na liga (promovido na última época)",
  26: "Extensão de 1 ano após jogos na liga (evitou a descida na última época)",
  27: "Cláusula de rescisão (clubes na Liga dos Campeões da UEFA)",
  28: "Cláusula de contrato garantido da MLS",
  29: "Extensão de contrato após promoção",
  30: "Cláusula de rescisão por lesão",
  31: "Cláusula de rescisão (clubes numa competição continental)",
  32: "Bónus por presença",
  33: "Bónus por golo marcado",
  34: "Bónus por jogo sem sofrer golos",
  37: "Bónus por internacionalização",
  38: "Bónus de suplente não utilizado",
  39: "Bónus por assistência",
  40: "Bónus por atingir uma marca de assistências na época",
  41: "Bónus por atingir uma marca combinada de golos e assistências na época",
  54: "Não mostrado no jogo (54)",
  55: "Cláusula de rescisão ativa por despromoção",
  56: "Cláusula de rescisão ativa por falhar a promoção",
  58: "Não mostrado no jogo (58)",
  63: "Não mostrado no jogo (63)",
};

/** Players' traits (preferred moves), by their bit in the game's mask; named as FMRTE names them. */
const TRAIT_NAMES_EN: readonly (string | undefined)[] = [
  "Corre com a bola pela esquerda",
  "Corre com a bola pela direita",
  "Corre com a bola pelo meio",
  "Entra na grande área adversária",
  "Explora os espaços",
  "Chega à frente sempre que possível",
  "Joga curto e simples",
  "Tenta desmarcar colegas regularmente",
  "Remata de longe",
  "Remata com força",
  "Remata colocado",
  "Remata com efeito",
  "Gosta de fintar o guarda-redes",
  "Gosta de jogar no limite do fora de jogo",
  "Usa a parte de fora do pé",
  "Faz marcação cerrada",
  "Provoca adversários",
  "Discute com os árbitros",
  "Joga de costas para a baliza",
  "Vem atrás buscar jogo",
  "Procura fazer tabelinhas",
  "Gosta de fazer chapéus ao guarda-redes",
  "Gere o ritmo de jogo",
  "Tenta pontapés de bicicleta",
  "Procura o passe em vez de tentar o golo",
  "Não faz passes a rasgar",
  "Para o jogo",
  "Mete a bola por um lado e vai buscar pelo outro",
  "Coloca a bola no pé direito antes de ir para a finta",
  "Coloca a bola no pé esquerdo antes de ir para a finta",
  "Lento com a bola nos pés",
  "Chega tarde à área adversária",
  "Tenta sair com a bola controlada",
  "Fica sempre atrás",
  "Evita utilizar o pé mais fraco",
  "Tenta fintar",
  "Tenta pontapés livres de longe",
  "Faz entradas de carrinho",
  "Não faz entradas de carrinho",
  "Flecte para o centro",
  "Vai à linha",
  "Puxa pelos adeptos",
  "Tenta chutar de primeira",
  "Tenta fazer passes longos",
  "Gosta da bola no pé",
  "Marca livres com força",
  "Gosta de fintar várias vezes o mesmo adversário",
  "Gosta de inverter o jogo para o outro flanco",
  "Vai reformar-se no auge",
  "Vai jogar futebol o máximo de tempo possível",
  "Tem lançamento longo e tenso",
  "Corre frequentemente com a bola",
  "Raramente corre com a bola",
  "Tenta desenvolver o pé mais fraco",
  "Avançado de referência fixo",
  "Usa lançamento longo para iniciar contra-ataques",
  "Evita rematar de longa distância",
  "Flecte para o centro desde a ala esquerda",
  "Flecte para o centro desde a ala direita",
  "Cruza cedo",
  "Conduz a bola para longe da zona defensiva",
  // Bits 61 and 62: the game shows no trait for them.
  undefined,
  undefined,
  "Joga com os pés"
];

export const ptPT: Strings = {
  attributes: {
    // Technical
    corners: "Cantos",
    crossing: "Cruzamentos",
    dribbling: "Drible",
    finishing: "Finalização",
    first_touch: "Primeiro Toque",
    free_kicks: "Livres",
    heading: "Cabeceamento",
    long_shots: "Remates de Longe",
    long_throws: "Lançamentos Longos",
    marking: "Marcação",
    passing: "Passe",
    penalty_taking: "Penáltis",
    tackling: "Desarme",
    technique: "Técnica",
    // Mental
    aggression: "Agressividade",
    anticipation: "Antecipação",
    bravery: "Bravura",
    composure: "Compostura",
    concentration: "Concentração",
    decisions: "Decisões",
    determination: "Determinação",
    flair: "Imprevisibilidade",
    leadership: "Liderança",
    off_the_ball: "Jogo Sem Bola",
    positioning: "Posicionamento",
    teamwork: "Trabalho de Equipa",
    vision: "Visão de Jogo",
    work_rate: "Índice de Trabalho",
    // Physical
    acceleration: "Aceleração",
    agility: "Agilidade",
    balance: "Equilíbrio",
    jumping_reach: "Impulsão",
    natural_fitness: "Aptidão Física",
    pace: "Velocidade",
    stamina: "Resistência",
    strength: "Força",
    // Goalkeeping (first touch and passing are shared with Technical)
    aerial_reach: "Alcance Aéreo",
    command_of_area: "Comando da Grande Área",
    communication: "Comunicação",
    eccentricity: "Excentricidade",
    handling: "Jogo de Mãos",
    kicking: "Pontapé",
    one_on_ones: "Duelos Individuais",
    punching: "Saídas a Punhos (Tendência)",
    reflexes: "Reflexos",
    rushing_out: "Saídas da Baliza (Tendência)",
    throwing: "Lançamentos",
    // Hidden
    consistency: "Consistência",
    dirtiness: "Jogo Sujo",
    important_matches: "Jogos Importantes",
    injury_proneness: "Propensão a Lesões",
    versatility: "Versatilidade",
    // Feet
    left_foot: "Pé Esquerdo",
    right_foot: "Pé Direito",
  },

  staffAttributes: {
    // Coaching
    attacking: "Ataque",
    defending: "Defesa",
    fitness: "Preparação Física",
    goalkeeping: "Guarda-redes",
    possession: "Posse de Bola",
    set_pieces: "Bolas Paradas",
    tactical: "Tática",
    technical: "Técnica",
    working_with_youngsters: "Trabalhar com Jovens",
    // Mental
    authority: "Autoridade",
    determination: "Determinação",
    motivating: "Motivação",
    people_management: "Gestão de Pessoal",
    // Knowledge
    data_analysis: "Análise de Dados",
    judging_ability: "Avaliação da Capacidade do Jogador",
    judging_potential: "Avaliação do Potencial do Jogador",
    judging_staff: "Avaliação da Capacidade da Equipa Técnica",
    negotiating: "Negociação",
    tactical_knowledge: "Conhecimento Tático",
    // Medical
    physiotherapy: "Fisioterapia",
    sports_science: "Ciência do Desporto",
  },

  personality: {
    adaptability: "Adaptabilidade",
    ambition: "Ambição",
    loyalty: "Lealdade",
    pressure: "Pressão",
    professionalism: "Profissionalismo",
    sportsmanship: "Desportivismo",
    temperament: "Temperamento",
    controversy: "Controvérsia",
  },

  personalityTypes: {
    modelCitizen: "Cidadão-modelo",
    perfectionist: "Perfeccionista",
    temperamental: "Temperamental",
    bornLeader: "Líder natural",
    charismaticLeader: "Líder carismático",
    leader: "Líder",
    modelProfessional: "Profissional exemplar",
    professional: "Profissional",
    slack: "Preguiçoso",
    casual: "Descontraído",
    driven: "Motivado",
    mercenary: "Mercenário",
    fickle: "Inconstante",
    veryAmbitious: "Muito ambicioso",
    ambitious: "Ambicioso",
    determined: "Determinado",
    unambitious: "Acomodado",
    unsporting: "Desleal",
    realist: "Realista",
    honest: "Honesto",
    sporting: "Íntegro",
    easilyDiscouraged: "Pouco perseverante",
    lowDetermination: "Pouco determinado",
    devoted: "Dedicado",
    veryLoyal: "Muito leal",
    loyal: "Leal",
    spineless: "Influenciável",
    lowSelfBelief: "Baixa autoestima",
    ironWilled: "Muito determinado",
    resilient: "Persistente",
    lightHearted: "Bem-humorado",
    spirited: "Cheio de energia",
    resolute: "Decidido",
    jovial: "Alegre",
    fairlyDetermined: "Bastante determinado",
    fairlyProfessional: "Bastante profissional",
    fairlyAmbitious: "Bastante ambicioso",
    fairlyLoyal: "Bastante leal",
    fairlySporting: "Bastante íntegro",
    balanced: "Equilibrado",
  },

  /** The abbreviations of the positions, as FM27's Portuguese shows them. */
  positions: {
    gk: "GR",
    sw: "LIB",
    dl: "DE",
    dc: "DC",
    dr: "DD",
    dm: "MDC",
    ml: "ME",
    mc: "MC",
    mr: "MD",
    aml: "MOE",
    amc: "MOC",
    amr: "MOD",
    st: "PL",
    wbl: "AlE",
    wbr: "AlD",
  },

  clubFacilities: {
    training: "Treino",
    youth_facilities: "Instalações das Camadas Jovens",
    youth_coaching: "Treino das Camadas Jovens",
    youth_recruitment: "Recrutamento de Jovens",
    /** Only a club with finances has it. */
    corporate: "Camarotes Empresariais",
  },

  supporterTraits: {
    loyalty: "Lealdade",
    passion: "Paixão",
    patience: "Paciência",
    affluence: "Afluência",
    temperament: "Temperamento",
    expectations: "Expectativas",
  },

  /** The kinds of supporters, in the order of the supporter-mix bar. */
  supporterMix: {
    hardcore: "Fanáticos",
    core: "Fiéis",
    family: "Família",
    fair_weather: "Bons Momentos",
    corporate: "Empresariais",
    casual: "Ocasionais",
  },

  /** FM's job codes as stored in contracts. */
  jobs: {
    1: "Jogador",
    2: "Preparador",
    4: "Presidente da Direção",
    6: "Diretor",
    10: "Diretor Desportivo",
    12: "Fisioterapeuta",
    14: "Olheiro",
    16: "Treinador",
    20: "Treinador Adjunto",
    22: "Preparador de Lances de Bola Parada",
    26: "Preparador Físico",
    34: "Treinador de Guarda-redes",
    38: "Médico-Chefe",
    40: "Cientista Desportivo Chefe",
    44: "Olheiro-Chefe",
    46: "Médico",
    48: "Cientista Desportivo",
    50: "Fisioterapeuta Chefe",
    58: "Analista de Recrutamento",
    60: "Analista de Desempenho",
    62: "Analista de Desempenho Principal",
    64: "Coordenador de Formação",
    66: "Proprietário",
    70: "Presidente",
    86: "Gestor de Empréstimos",
    88: "Diretor Técnico",
  },

  /** The names of the fields that are not attributes, personality or positions, by key. */
  fields: {
    current_ability: "Capacidade atual",
    potential_ability: "Potencial",
    height: "Altura (cm)",
    date_of_birth: "Data de nascimento",
    asking_price: "Preço pedido",
    nation: "Nacionalidade",
    city_of_birth: "Cidade de nascimento",
    "reputation.home": "Reputação nacional",
    "reputation.current": "Reputação atual",
    "reputation.world": "Reputação mundial",
    "international.caps": "Jogos pela seleção",
    "international.goals": "Golos pela seleção",
    "international.u21_caps": "Jogos pela seleção sub-21",
    "international.u21_goals": "Golos pela seleção sub-21",
    // What the game changes every day.
    condition: "Energia",
    match_sharpness: "Ritmo de jogo",
    jadedness: "Cansaço acumulado",
    morale: "Moral",
    "contract.wage": "Salário por semana",
    wageShare: "parcela do salário",
    monthlyFee: "taxa mensal",
    optionFee: "opção de compra",
    "contract.loyalty_bonus": "Bónus de lealdade por semana",
    "contract.happiness": "Felicidade",
    "contract.playing_time_happiness": "Felicidade com o tempo de jogo",
    "contract.unhappiness": "Motivos de insatisfação",
    "contract.expires": "Fim do contrato",
    "contract.squad_number": "Número da camisola",
    "contract.squad_status": "Estatuto no plantel",
    "contract.transfer_listed": "Na lista de transferências",
    "contract.loan_listed": "Na lista de empréstimos",
    unsackable: "Imune a despedimento",
    "loan.expires": "Fim do empréstimo",
    "loan.option_fee": "Opção de compra",
    // A member of staff's job, which the change log keeps as a change of its code.
    "contract.job": "Função",
    // A player's ties, which the change log keeps as changes of the nation or club (see `ties`).
    "tie.nationality": "Segunda nacionalidade",
    "tie.trainedInNation": "Formado no país",
    "tie.trainedAtClub": "Formado no clube",
    "tie.workPermit": "Sem necessidade de licença de trabalho em",
    // A move to another club, which the change log keeps as a change of the player's club.
    club: "Clube",
    // Healing a player, which the change log keeps as a change of his injuries.
    injuries: "Lesões",
    // Setting a player's cohesion with his club, which the change log keeps as a change of it.
    cohesion: "Coesão",
    tactics: "Familiaridade tática",
    // Lifting a player's bans, which the change log keeps as a change of his bans.
    bans: "Suspensões",
    // Keeping a player from retiring, which the change log keeps as a change of the date he was to retire on.
    retirement: "Reforma",
    // A change to a player's contract clauses, which the change log keeps as a change of the clause's amount.
    clause: "Cláusula do contrato",
    "clause.amount": "Valor da cláusula",
    "clause.condition": "Condição da cláusula",
    // Making a player the captain or vice-captain of one of a club's teams, which the change log keeps as a change of
    // the club's captain or vice-captain.
    captain: "Capitão",
    vice_captain: "Subcapitão",
    // A club's own reputation, which has no home, current or world.
    reputation: "Reputação",
    "facilities.training": "Instalações de treino",
    "facilities.youth_facilities": "Instalações das camadas jovens",
    "facilities.youth_coaching": "Treino das camadas jovens",
    "facilities.youth_recruitment": "Recrutamento de jovens",
    "facilities.corporate": "Camarotes empresariais",
    youth_rating: "Avaliação das camadas jovens",
    game_importance: "Importância do futebol",
    fa_financial_power: "Poder financeiro da federação",
    fa_patience: "Paciência da federação",
    attendance: "Assistência",
    min_attendance: "Assistência mínima",
    max_attendance: "Assistência máxima",
    economic_factor: "Fator económico",
    state_of_development: "Estado de desenvolvimento",
    "finance.balance": "Saldo",
    "finance.transfer_budget": "Orçamento de transferências",
    "finance.wage_budget": "Orçamento salarial (gasto)",
    "finance.total_wage_budget": "Orçamento salarial total",
    "stadium.capacity": "Capacidade do estádio",
    "stadium.name": "Nome do estádio",
    "name.first": "Nome",
    "name.last": "Apelido",
    "name.common": "Nome popular",
    "name.full": "Nome completo",
    "stadium.seating": "Capacidade sentada",
    "stadium.used": "Capacidade em uso",
    "stadium.expansion": "Capacidade de ampliação",
    // Prize money a club's league pays, which the change log keeps as a change of the club (see `leaguePrizes`).
    "prize.win": "Prémios da liga por vitória",
    "prize.draw": "Prémios da liga por empate",
    "prize.loss": "Prémios da liga por derrota",
  },

  profile: {
    close: "Fechar perfil",
    addFavourite: "Adicionar aos favoritos",
    removeFavourite: "Remover dos favoritos",
    loading: "A carregar perfil…",
    /** The handle on the left edge of the panel. */
    resize: "Redimensionar o painel do perfil",
    resizeHint: "Arraste para deixar o painel mais largo ou mais estreito; clique duas vezes para restaurar",
    /** Shown where a value is missing. */
    none: "—",

    // Header
    freeAgent: "Sem clube",
    born: "Nascimento",
    height: (cm: number) => `${cm} cm`,
    /** After the input of the height, while the player is edited. */
    heightUnit: "cm",
    uid: "UID",
    currentAbility: "Capacidade atual",
    currentAbilityShort: "CA",
    potentialAbility: "Potencial",
    potentialAbilityShort: "POT",
    /** Hover text of a potential ability that is set as a range (the game stores it as a negative number). */
    potentialRange: "Potencial definido como intervalo",
    recommendedAbility: "Recomendada",
    recommendedAbilityTip: "A CA que mantém esses atributos. O jogo aproxima os atributos da CA.",
    abilityOverMost: (fitted: number) => `Atributos valem ${fitted}`,
    abilityOverMostTip: (most: number) => `A CA vai até ${most}.`,
    abilityAbovePotential: "Acima do POT",

    // Attributes
    technical: "Técnicos",
    goalkeeping: "Guarda-redes",
    mental: "Mentais",
    physical: "Físicos",
    hidden: "Ocultos",
    feet: "Pés",
    personality: "Personalidade",
    personalityType: "A personalidade que o jogo dá a esses valores",
    /** Hover text of an attribute: the value as stored, 0–100 unless the game stores it on another scale. */
    raw: (raw: number, scale = 100) => `bruto ${raw} / ${scale}`,
    lowerIsBetter: "quanto menor, melhor",
    age: (age: number) => `${age} anos`,

    // Positions
    positions: "Posições",
    positionsSummary: (best: string) => `Avaliação das posições: ${best}`,
    /** The group of every position's rating, under the pitch. */
    positionRatings: "Avaliação das posições",
    positionTiers: {
      natural: "Natural",
      accomplished: "Experiente",
      competent: "Competente",
      unconvincing: "Pouco convincente",
      ineffective: "Ineficaz",
    },
    positionTooltip: (position: string, rating: number, tier: string) => `${position} · ${rating} · ${tier}`,

    // Contract
    contract: "Contrato",
    wage: {
      weekly: "Salário por semana",
      monthly: "Salário por mês",
      yearly: "Salário por ano",
    },
    /** Under the wage: the game keeps money in weekly pounds; `converted` for another currency, `scaled` for monthly/yearly. */
    wageNote: (converted: boolean, scaled: boolean): string =>
      converted && scaled
        ? "o jogo guarda libras por semana; mostrado à taxa de câmbio do próprio FM e 52 semanas por ano"
        : converted
          ? "o jogo guarda libras; mostrado à taxa de câmbio do próprio FM"
          : scaled
            ? "o jogo guarda libras por semana; mostrado com 52 semanas por ano"
            : "o jogo guarda libras por semana; moeda e período podem ser escolhidos nas definições",
    signed: "Assinado em",
    expires: "Expira em",
    joined: "Juntou-se em",
    /** Under a contract's dates: the button that makes it run `years` longer, while it does, and its hover text. */
    extendContract: (years: number) => `Estender por ${years} anos`,
    extendingContract: "A estender…",
    /** `until` is the day the contract would end then. */
    extendContractTitle: (years: number, until: string) => `Faz o contrato durar ${years} anos a mais, até ${until}`,
    squadStatus: "Estatuto no plantel",
    squadStatusName: (status: number) => SQUAD_STATUSES[status] ?? `Estatuto ${status}`,
    contractType: "Tipo de contrato",
    contractTypeName: (code: number) => CONTRACT_TYPES[code] ?? `Tipo ${code}`,
    squadNumber: "Número da camisola",
    transferListed: "Na lista de transferências",
    loanListed: "Na lista de empréstimos",

    // Career
    career: "Carreira",
    internationalCaps: "Jogos pela seleção",
    internationalGoals: "Golos pela seleção",
    u21Caps: "Jogos pela seleção sub-21",
    u21Goals: "Golos pela seleção sub-21",
    askingPrice: "Preço pedido",
    notSet: "Não definido",
    reputation: "Reputação",
    reputationHome: "Nacional",
    reputationCurrent: "Atual",
    reputationWorld: "Mundial",
    /** The retirement the game has planned for a player, and the button that keeps him playing. */
    retirement: "Reforma",
    retires: "Pretende reformar-se",
    noRetirement: "O jogo não planeou a reforma dele",
    keepPlaying: "Impedir reforma",
    keepingPlaying: "A impedir…",
    keepWorkingTitle: "Cancela a reforma planeada. O jogo pode planear outra mais tarde.",
    keepPlayingTitle: "Cancela a reforma planeada e dá-lhe o traço “Vai jogar futebol o máximo de tempo possível”",

    // Medical (the group's heading is `medical`, below; the names of its values are in `fields`)
    /** A player's morale, 1–20. */
    morale: (value: number) => `${value} / 20`,
    /** Hover text of his morale: the game shows it as his overall happiness. */
    /** A player's traits (preferred moves): the heading, none, and each one's name by its bit. */
    traits: "Traços",
    noTraits: "Sem traços",
    traitName: (bit: number) => TRAIT_NAMES_EN[bit] ?? `Traço ${bit}`,
    /** A player's reasons to be unhappy, as FMRTE lists them, and the button that removes them all. */
    unhappiness: "Insatisfação",
    noUnhappiness: "Nada o deixa insatisfeito",
    removeUnhappiness: "Remover todos",
    removingUnhappiness: "A remover…",
    removeUnhappinessTitle: "Retira todos os motivos de insatisfação da lista dele",
    /** The second line of Remove all's hover text: what the game then does about his teammates. */
    removeUnhappinessFollows: "Os motivos dos companheiros em relação a ele terminam quando o jogo avança: clique em Continuar no jogo",
    concernSince: (date: string) => `desde ${date}`,
    /** After a reason held about a teammate whose sentence does not name him: who he is. */
    concernAbout: (name: string) => `sobre ${name}`,
    concernKind: (kind: number) => (kind === 1 ? "Preocupado" : kind === 2 ? "Interno" : `Tipo ${kind}`),
    /** A reason by the game's sentence for it (see `reasons.ts`); a motive without one by its number. */
    concernMotive: (concern: Concern) => reasonText(REASONS_PT_PT, concern) ?? `Motivo ${concern.motive}`,
    /** A contract's clauses and bonuses: the heading, and what each kind the game has is called. */
    clauses: "Bónus e cláusulas",
    noClauses: "Sem bónus ou cláusulas",
    loyaltyBonus: "Bónus de lealdade",
    happiness: "Felicidade",
    playingTimeHappiness: "Felicidade com o tempo de jogo",
    moodTitle: "Como o FMRTE o mostra, de -100 a 100; o jogo mostra-o em palavras",
    /** The name of a clause or bonus by its kind; a kind the app does not know yet by its number. */
    clauseName: (kind: number) => CLAUSE_NAMES_EN[kind] ?? `Cláusula ${kind}`,
    /** A player's loan: where he is on loan, and the button that brings him back. */
    loan: "Empréstimo",
    loanAt: "Emprestado a",
    loanParent: "Pertence a",
    loanFrom: "De",
    loanUntil: "Até",
    loanNumber: "Número lá",
    recall: "Chamar de volta",
    recallTitle: "Traz-o de volta ao clube hoje; pede confirmação antes",
    recallAgain: "Chamar de volta de novo",
    makePermanent: "Tornar definitivo",
    makePermanentTitle: "Mantém-no no clube que o recebeu por empréstimo, com contrato; pede confirmação antes",
    /** Where the Recall button was, once the loan ends today: recalled by the editor, or ending today anyway. */
    recalledWaiting: "Chamado de volta · regresso pendente",
    endsTodayWaiting: "Termina hoje · regresso pendente",
    pendingTitle: (parent: string) => `O empréstimo termina hoje: avance um dia no jogo e ele regressa a ${parent}`,
    endPassed: (date: string) =>
      `O empréstimo deveria terminar em ${date}, mas o jogo não o trouxe de volta. Chame-o de volta de novo e avance um dia.`,
    /** The loan's terms, as the game's Loan Club tab shows them. */
    loanCanRecall: "Pode ser chamado de volta",
    loanCanRecallTitle: "Se o clube dele pode chamá-lo de volta no jogo. “Chamar de volta” aqui funciona de qualquer forma",
    loanCanTerminate: "Pode ser encerrado antes",
    loanCupMatches: "Joga em jogos de taça",
    loanAgainstClub: "Joga contra o próprio clube",
    loanOptionFee: "Opção de compra",
    loanOptionFeeTitle: "O valor pelo qual o clube que o recebeu por empréstimo pode contratá-lo em definitivo",
    loanMonthlyFee: "Taxa mensal",
    loanMonthlyFeeTitle: "O que o clube que o recebeu paga ao clube dele por cada mês em que ele joga",
    loanUnusedFee: "Taxa mensal se não utilizado",
    loanUnusedFeeTitle: "O que o clube que o recebeu paga ao clube dele por cada mês em que ele não é utilizado",
    /** What a clause depends on, by kind: goals, assists, league games, matches, years or a percentage. */
    clauseCondition: (kind: number, value: number) => {
      switch (kind) {
        case 10:
          return value === 1 ? "1 golo" : `${value} golos`;
        case 40:
          return value === 1 ? "1 assistência" : `${value} assistências`;
        case 41:
          return `${value} golos e assistências`;
        case 19:
          return value === 1 ? "1 jogo pela seleção" : `${value} jogos pela seleção`;
        case 11:
        case 13:
        case 25:
        case 26:
          return value === 1 ? "1 jogo na liga" : `${value} jogos na liga`;
        case 22:
        case 29:
          return value === 1 ? "1 ano" : `${value} anos`;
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
    /** When a release clause expires: on `date`, or, with the contract's start not known, `days` after it. */
    clauseExpires: (date: string) => `expira em ${date}`,
    clauseExpiresAfter: (days: number) =>
      days === 1 ? "expira 1 dia após a assinatura" : `expira ${format(days)} dias após a assinatura`,
    /** A sell-on clause on the profit: its percentage of what the selling club makes over the amount. */
    clauseProfitShare: (percent: string, amount: string) => `${percent} do lucro acima de ${amount}`,
    /** The wage a clause gives from then on. */
    clauseWage: {
      weekly: (amount: string) => `${amount} por semana`,
      monthly: (amount: string) => `${amount} por mês`,
      yearly: (amount: string) => `${amount} por ano`,
    },
    /** Hover text of a share of his next sale that a club is owed, listed with his clauses. */
    saleShareTitle: (club: string) => `Vai para ${club} na próxima transferência dele`,
    moraleTitle: "Felicidade geral no jogo: satisfeito com 10, um pouco feliz com 11, extremamente feliz com 15 e 20",
    /** Hover text of jadedness, which the profile shows as stored. */
    jadednessTitle:
      "O desgaste dele por jogar: -500 é totalmente descansado e, quanto maior, mais precisa de descanso",
    noInjuries: "Sem lesões",
    /** The name of an injury the game gave none for. */
    unknownInjury: "Lesão desconhecida",
    /** Under the name of an injury: when it began, and when he is expected back (`dates`: one date, or a range). */
    injuryStarted: (date: string) => `Início em ${date}`,
    injuryBack: (dates: string) => `Volta prevista: ${dates}`,
    /** Heals every injury of the player at once. */
    heal: "Curar",
    healTitle: "Cura todas as lesões deste jogador no jogo",
    noBans: "Sem suspensões",
    /** A ban: how many matches the player still has to miss, and under it when it began. */
    banMatches: (matches: number) => (matches === 1 ? "1 jogo" : `${format(matches)} jogos`),
    banStarted: (date: string) => `A partir de ${date}`,
    /** Lifts every ban of the player at once. */
    liftBans: "Anular",
    liftBansTitle: "Cancela todas as suspensões deste jogador no jogo",

    // Above the attributes, while the profile is read
    /** Sets every attribute of the player to its best at once. */
    maxAttributes: "Maximizar atributos",
    maxAttributesTitle: "Coloca todos os atributos no máximo: 20, e 1 para propensão a lesões e jogo sujo",
    /** What Max attributes wrote, beside the button that takes it back; then what that undid. */
    maxAttributesDone: (count: number) =>
      count === 0 ? "Todos os atributos já estão no máximo" : `Gravado: ${changeCount(count)}`,
    maxAttributesUndone: (count: number) => (count === 0 ? "Nada foi desfeito" : `Desfeito: ${changeCount(count)}`),
    undoMax: "Desfazer",
    undoMaxTitle: "Grava de volta no jogo os atributos antigos dele",
    /** Freezing his attributes, while the game can be written to, and what that does. */
    freezeAttributes: "Congelar atributos",
    freezeAttributesNote:
      "Os atributos dele não pioram enquanto a app está aberta e ligada; as melhorias continuam a valer",
    /** The same for a member of staff, who has no injury proneness or dirtiness. */
    maxStaffAttributesTitle: "Coloca todos os atributos deste funcionário no máximo: 20",
    undoMaxStaffTitle: "Grava de volta no jogo os atributos antigos",
    freezeStaffAttributesNote:
      "Os atributos deles não pioram enquanto a app está aberta e ligada; as melhorias continuam a valer",
    /** Freezing his energy and match sharpness, under them in the Medical group, and what that does. */
    freezeFitness: "Congelar energia e ritmo de jogo",
    freezeFitnessNote:
      "A energia e o ritmo de jogo dele não caem enquanto a app está aberta e ligada; os ganhos continuam a valer",
    /** Freezing his position ratings: the box under the pitch, and the (i) after it, which says what that does. */
    freezePositions: "Congelar",
    freezePositionsInfo: "O que faz congelar as posições?",
    freezePositionsNote:
      "Enquanto a app está aberta e ligada, as avaliações de posição dele ficam como estão: ele não aprende uma posição nova, " +
      "e as avaliações não sobem nem caem. A app memoriza isto para este jogo gravado.",

    // Staff
    /** Badge on the manager the user controls. */
    you: "Você",
    youTitle: "O treinador que controla neste jogo gravado",
    unsackableTitle: "“Sem despedimentos” do jogo: nunca será despedido.",
    id: "ID",
    job: "Função",
    /** Giving a member of staff another job at their club, under the job in the contract. */
    changeJob: "Mudar função",
    changeJobTitle: "Dá a este funcionário outra função no clube dele, no jogo",
    staffTeam: "Equipa",
    newJob: "Nova função",
    applyJob: "Aplicar",
    cancelJob: "Cancelar",
    unemployed: "Desempregado",
    coaching: "Treino",
    knowledge: "Conhecimento",
    medical: "Médico",
    /** A coaching job held by someone who still plays. */
    playerCoach: (job: string) => `${job} (jogador-treinador)`,
    unknownJob: (code: number) => `Função ${code}`,
  },

  /** The player list: search, filter bar and columns. */
  playerList: {
    /** The entry in the sidebar. */
    nav: "Jogadores",
    /** In the status line, once connected. */
    count: (total: number) => `${format(total)} jogadores`,
    search: "Pesquisar jogadores por nome ou UID",
    /**
     * The line beside the search box. `sorted` is the order a column header was clicked for, or null while the
     * list is in its default order (best current ability first); its `by` is a name from `sortNames`.
     */
    summary: (total: number, sorted: { by: string; ascending: boolean } | null) => {
      const count = `${format(total)} jogadores`;
      return sorted === null
        ? `${count} · ordenados por capacidade atual`
        : `${count} · ordenados por ${sorted.by}, ordem ${sorted.ascending ? "crescente" : "decrescente"}`;
    },
    /** The message under an empty table; `filtered` is whether any filter is in effect. */
    empty: (query: string, filtered: boolean) => {
      if (query === "") {
        return filtered ? "Nenhum jogador corresponde a esses filtros." : "Nenhum jogador encontrado.";
      }
      return filtered ? `Nenhum jogador corresponde a “${query}” com esses filtros.` : `Nenhum jogador corresponde a “${query}”.`;
    },
    columns: {
      name: "Nome",
      age: "Idade",
      positions: "Posições",
      nation: "País",
      club: "Clube",
      contractExpires: "Contrato",
      born: "Nascimento",
      currentAbility: "CA",
      potentialAbility: "POT",
      value: "Valor",
      uid: "UID",
    } satisfies Record<PlayerSort | "positions" | "born" | "uid", string>,
    /** Hover text of a column header that sorts the list; `by` is a name from `sortNames`. */
    sortBy: (by: string) => `Ordenar por ${by}`,
    /** The name of each sortable column, as the summary line and the hover text of a header say it. */
    sortNames: {
      currentAbility: "capacidade atual",
      potentialAbility: "potencial",
      age: "idade",
      name: "nome",
      nation: "país",
      club: "clube",
      contractExpires: "fim do contrato",
      value: "valor",
    } satisfies Record<PlayerSort, string>,
    notForSale: "Não está à venda",
    /** The filters; the staff list has those that are not about players too (see FilterBar.tsx). */
    filters: {
      /** The button that shows or hides the filters. */
      toggle: "Filtros",
      /** Its name for assistive technology while `count` of the filters are in effect. */
      toggleActive: (count: number) => `Filtros ativos: ${count}`,
      nationSecondary: "Corresponder também à nacionalidade secundária",
      nationSecondaryActive: "Nacionalidade secundária incluída",
      more: "Mais filtros",
      fewer: "Menos filtros",
      chips: "Filtros ativos",
      removeChip: (label) => `Remover o filtro: ${label}`,
      chipValue: (label, value) => `${label}: ${value}`,
      noMatch: "Nenhuma correspondência",
      clear: "Limpar",
      /** The entry of the position select that is no filter. */
      any: "Qualquer",
      position: "Posição",
      /** Whom the list shows: the select's name, and its choices after `any`. */
      show: "Mostrar",
      everyone: "Todos",
      favourites: "Favoritos",
      recent: "Abertos recentemente",
      gender: "Género",
      men: "Homens",
      women: "Mulheres",
      age: "Idade",
      minAge: "Idade mínima",
      maxAge: "Idade máxima",
      /** The hint in an empty age input. */
      minPlaceholder: "Mín",
      maxPlaceholder: "Máx",
      currentAbility: "CA",
      currentAbilityTitle: "Capacidade atual",
      potentialAbility: "POT",
      potentialAbilityTitle: "Potencial",
      height: "Altura",
      minHeight: "Altura mínima",
      maxHeight: "Altura máxima",
      wage: "Salário",
      homegrownNation: "País de formação",
      homegrownClub: "Clube de formação",
      hideOwnClub: "Ocultar o meu clube",
      strongFoot: "Pé forte",
      footLeft: "Esquerdo",
      footRight: "Direito",
      injured: "Lesionado",
      injuredOnly: "Apenas lesionados",
      notInjuredOnly: "Apenas não lesionados",
      banned: "Suspenso",
      bannedOnly: "Apenas suspensos",
      notBannedOnly: "Apenas não suspensos",
      traits: "Traços",
      traitsTitle: "Movimentos preferidos: jogadores com pelo menos um dos selecionados",
      traitsPick: "Traço",
      traitsAdd: "Adicionar traço",
      traitsRemove: (name: string) => (name ? `Remover ${name}` : "Remover esta linha"),
      /** The hint in an empty ability input: what it accepts. */
      nation: "País",
      club: "Clube",
      freeAgentsOnly: "Só sem clube",
      contractEndsBy: "Contrato termina até",
      transferListedOnly: "Só na lista de transferências",
      loanListedOnly: "Só na lista de empréstimos",
      newgens: "Jogadores gerados",
      newgensTitle: "Jogadores criados pelo próprio jogo",
      newgensOnly: "Só eles",
      newgensExcluded: "Excluídos",
      /** Bounds on attributes, a row each, under the other filters; the staff list has them too. */
      attributes: {
        heading: "Atributos",
        /** The select of a row, for assistive technology, and its entry before an attribute is picked. */
        attribute: "Atributo",
        pick: "Escolha um atributo",
        /** The two inputs of a row, for assistive technology; `name` is the attribute, "" before one is picked. */
        min: (name: string) => (name ? `Mínimo de ${name}` : "Mínimo"),
        max: (name: string) => (name ? `Máximo de ${name}` : "Máximo"),
        add: "Adicionar atributo",
        /** The button that takes a row away, for assistive technology and as its hover text. */
        remove: (name: string) => (name ? `Remover ${name}` : "Remover esta linha"),
      },
      /** Saving the filters in effect, and the sort, under a name of the user's own; the names stay as typed. */
      saved: {
        /** The button that starts saving, and its hover text. */
        save: "Guardar",
        saveTitle: "Guarda os filtros e a ordenação atuais com um nome",
        /** The name input, for assistive technology, and the hint in it while it is empty. */
        name: "Nome do filtro guardado",
        namePlaceholder: "Nome do filtro",
        ok: "OK",
        cancel: "Cancelar",
        /** The select of the saved filters: its name, and what it shows while none is the one in effect. */
        select: "Filtros guardados",
        delete: "Apagar",
        /** The name and hover text of Delete; `name` is the saved filter's. */
        deleteTitle: (name: string) => `Apagar o filtro guardado: ${name}`,
        /** The question when the name is taken; `name` is the one typed. */
        replaceQuestion: (name: string) => `Já existe um filtro guardado chamado “${name}”. Substituir?`,
        replace: "Substituir",
        /** When the name is a new one and `max` filters are saved already. */
        full: (max: number) =>
          `É possível guardar até ${max} filtros. Apague um antes, ou use o nome de um filtro guardado para substituí-lo.`,
        readyGroup: "Predefinidos",
        savedGroup: "Guardados",
      },
      ready: {
        wonderkids: "Prodígios",
      },
    },
  },

  /** The staff list. */
  staffList: {
    /** The entry in the sidebar. */
    nav: "Equipa técnica",
    /** In the status line, once connected. */
    count: (total: number) => `${format(total)} funcionários`,
    search: "Pesquisar funcionários por nome ou ID",
    /**
     * The line beside the search box. `sorted` is the order a column header was clicked for, or null while the
     * list is in its default order (the human manager first, then the best current ability); its `by` is a name from
     * `sortNames`.
     */
    summary: (total: number, sorted: { by: string; ascending: boolean } | null) => {
      const count = `${format(total)} funcionários`;
      return sorted === null
        ? `${count} · ordenados por capacidade atual`
        : `${count} · ordenados por ${sorted.by}, ordem ${sorted.ascending ? "crescente" : "decrescente"}`;
    },
    /** The message under an empty table; `filtered` is whether any filter is in effect. */
    empty: (query: string, filtered: boolean) => {
      if (query === "") {
        return filtered ? "Nenhum funcionário corresponde a esses filtros." : "Nenhum funcionário encontrado.";
      }
      return filtered ? `Nenhum funcionário corresponde a “${query}” com esses filtros.` : `Nenhum funcionário corresponde a “${query}”.`;
    },
    columns: {
      name: "Nome",
      age: "Idade",
      job: "Função",
      club: "Clube",
      nation: "País",
      born: "Nascimento",
      currentAbility: "CA",
      potentialAbility: "POT",
      id: "ID",
    } satisfies Record<StaffSort | "job" | "born" | "id", string>,
    /** Hover text of a column header that sorts the list; `by` is a name from `sortNames`. */
    sortBy: (by: string) => `Ordenar por ${by}`,
    /** The name of each sortable column, as the summary line and the hover text of a header say it. */
    sortNames: {
      currentAbility: "capacidade atual",
      potentialAbility: "potencial",
      age: "idade",
      name: "nome",
      nation: "país",
      club: "clube",
    } satisfies Record<StaffSort, string>,
    /** The filters only the staff list has; the others are the player list's (`playerList.filters`). */
    filters: {
      job: "Função",
      /** The entry of the job select that is no filter. */
      anyJob: "Qualquer",
      unemployedOnly: "Só desempregados",
    },
  },

  /** The club profile: what the player and staff panels do not have. */
  clubProfile: {
    // Header
    womensClub: "Clube feminino",
    /** "Founded 1882", in the line under the name. */
    founded: (year: number) => `Fundado em ${year}`,
    reputationShort: "REP",
    reputationTitle: "Reputação",

    // The tabs under the header: what the club has, and its squad (see `squad`).
    /** The name of the tabs for assistive technology. */
    tabsLabel: "Secções do clube",
    tabs: { overview: "Visão geral", squad: "Plantel", staff: "Equipa técnica", stadium: "Estádio" },
    /** Hover text of the Squad tab while the club is edited: its values are on the Overview. */
    squadLocked: "Termine a edição para abrir o plantel",
    /** The same for the Staff tab (see `clubStaff`). */
    staffLocked: "Termine a edição para abrir os funcionários",

    facilities: "Instalações",

    // Supporters
    supporters: "Adeptos",
    supporterMix: "Perfil dos adeptos",
    /** A share of the supporters; `value` is already a percentage (35 for 35%). */
    percent: (value: number) => `${percents.format(value)}%`,
    /** Hover text of a segment of the supporter-mix bar. */
    mixTooltip: (kind: string, percent: string) => `${kind} · ${percent}`,

    // Finances
    finances: "Finanças",
    balance: "Saldo",
    transferBudget: "Orçamento de transferências",
    wageBudget: "Orçamento salarial (gasto)",
    totalWageBudget: "Orçamento salarial total",
    ticketPrice: "Preço médio do bilhete",
    /** Under the labels of the two wage budgets, which are amounts per week. */
    perPeriod: {
      weekly: "por semana",
      monthly: "por mês",
      yearly: "por ano",
    },
    /** Clubs outside the leagues being played have no finance record in memory. */
    noFinances: "O FM guarda finanças apenas dos clubes das ligas que estão a ser jogadas.",
    /** Freezing the club's money, while the game can be written to, and what that does. */
    freeze: "Congelar dinheiro",
    freezeNote: "O saldo não diminui enquanto a app está aberta e ligada; as receitas continuam a valer",
    /**
     * The sell-on clauses in the club's finances, as the game's Finances > Clauses page lists them: the shares of
     * players' next sales the club is owed, and those its own players carry, owed to other clubs.
     */
    sellOnClauses: "Cláusulas de venda",
    sellOnOwed: "Para o clube",
    sellOnCarried: "Para outros clubes",

    // Stadium
    stadium: "Estádio",
    capacity: "Capacidade",
    seating: "Sentados",
    used: "Em uso",
    /** The capacity in use when the game does not limit it (stored as 0). */
    usedAll: "Toda",
    usedTitle: "A parte da capacidade que o jogo permite usar enquanto a limita; 0 significa toda",
    expansion: "Pode crescer até",
    /** When the layout of this build does not know where the stadium is, or the club's stadium did not check out. */
    noStadium: "Não foi possível ler o estádio deste clube.",
    /** Its name, which can be changed in place: in the block the game gave the old one. */
    stadiumName: "Nome",
    rename: "Renomear",
    renameTitle: "Dá outro nome ao estádio; é gravado de imediato",
    /** The (i) beside the name: how a new name lasts, and that the app has to stay open for it. */
    renameInfoLabel: "Como funciona a renomeação?",
    renameInfo:
      "O jogo não guarda nomes de estádios nos jogos gravados: vai buscá-los à base de dados sempre que carrega um jogo gravado. Por isso " +
      "o FMLibreEditor memoriza o novo nome para este jogo gravado e devolve-o ao fim de poucos segundos sempre que o jogo o carrega, " +
      "desde que a app esteja aberta e ligada. Se o jogo carregar o jogo gravado com a app fechada, mostra o próprio " +
      "nome até a app voltar a ligar-se. Para voltar ao nome antigo, desfaça a renomeação em Alterações ou renomeie o " +
      "estádio de volta.",
    saveName: "Guardar",
    renaming: "A guardar…",
    cancelRename: "Cancelar",
    /** How long the name being typed is, in bytes of UTF-8, and how long it may be. */
    nameLength: (bytes: number, min: number, max: number) =>
      min <= 1
        ? `${bytes} de um máximo de ${max} carateres (uma letra acentuada conta como dois)`
        : `${bytes} carateres: de ${min} a ${max}, para caber onde o jogo guarda o nome (uma letra acentuada conta como dois)`,
    /** Instead of Rename, when other things in the game hold the same name. */
    nameShared: (holders: number) =>
      `${holders} itens no jogo têm este nome, por isso não pode ser mudado só para o estádio`,

    // Club info
    info: "Informações do clube",
    seasonTickets: "Bilhetes anuais",
    socialMedia: "Seguidores nas redes sociais",

    // Rivals, attendance, and the club's income and expenditure by period (the names are the game's own)
    attendanceTitle: "Quantos vão aos jogos; o jogo mantém-nos entre o mínimo e o máximo.",
    rivals: "Rivalidades",
    rivalFierce: "Acirrada",
    rivalOther: "Outra",
    rivalsTitle: "Intensidade da rivalidade, de 1 a 100; o jogo lista a partir de 50.",
    rivalHiddenTitle: "O jogo não lista esta rivalidade.",
    incomeAndSpend: "Receitas e despesas",
    periodsLabel: "Período",
    periods: { thisMonth: "Este mês", lastMonth: "Último mês", thisSeason: "Esta época", lastSeason: "Época passada" },
    income: "Receitas",
    expenditure: "Despesas",
    total: "Total",
    unnamedItems: "Outros itens",
    financeItems: {
      gate_receipts: "Receitas de bilheteira",
      season_tickets: "Bilhetes anuais",
      tv_revenue: "Receitas de televisão",
      merchandising: "Merchandising",
      players_sold: "Jogadores vendidos",
      prize_money: "Prémios em dinheiro",
      interest: "Juros",
      sponsorship: "Patrocínio",
      match_day_income: "Receita de dia de jogo",
      corporate_facilities: "Condições corporativas",
      grants: "Subsídios",
      solidarity_payments: "Pagamentos solidários",
      loan_income: "Receita de empréstimos",
      other_income: "Outras",
      player_wages: "Salários de jogadores",
      staff_wages: "Salários da equipa técnica",
      bonuses: "Prémios",
      loyalty_bonuses: "Bónus de lealdade",
      transfer_expenditure: "Despesas com transferências",
      tax: "Imposto",
      ground_maintenance: "Manutenção do relvado",
      match_day_expenses: "Despesas em dia de jogo",
      director_emoluments: "Remunerações do diretor",
      non_football_costs: "Custos não relacionados com o futebol",
      agent_fees: "Honorários de agentes e intermediários",
      youth_setup: "Camadas jovens",
      scouting_costs: "Custos de observação",
      travel_costs: "Custos de deslocação",
      insurance: "Seguro",
      loan_fees: "Taxas de empréstimo",
      other_expenditure: "Outras",
    },
  },

  /**
   * The Staff tab of a club's profile: the club's staff, and Release all staff, which releases every one of them the
   * editor can (not you, not the board) after a dialog that asks first.
   */
  clubStaff: {
    loading: "A ler os funcionários…",
    /** When the game keeps no staff for the club. */
    empty: "O jogo não guarda funcionários para este clube: clubes de ligas que não são jogadas neste jogo gravado não têm.",
    /**
     * Above the table: how many staff the club has, and how many of them stay when the rest are released (0 when there
     * is nobody to release).
     */
    count: (total: number, staying: number) => {
      const all = total === 1 ? "1 funcionário" : `${format(total)} funcionários`;
      return staying === 0 ? all : `${all} · ${format(staying)} permanecem se os demais forem dispensados`;
    },

    // The action on the whole staff
    /** The name of the group of buttons for assistive technology. */
    actionsLabel: "Ações sobre todos os funcionários",
    massEditTitle: "Altera valores de todos os funcionários, com uma antevisão antes",
    /** `count` is how many of the club's staff it releases. */
    releaseAll: (count: number) => (count === 0 ? "Dispensar todos os funcionários" : `Dispensar todos os funcionários (${format(count)})`),
    releaseAllTitle: "Dispensa todos os funcionários do clube, exceto você e a direção; pede confirmação antes",
    /** Hover text of Release all staff while none of the club's staff can be released. */
    releaseNone: "Nenhum funcionário deste clube pode ser dispensado",
    /** Beside the button: whom it leaves, and where undoing is. */
    hint: "Todos, exceto você e a direção, saem do clube de imediato. Também é possível desfazer no ecrã Alterações.",
    /** What Release all did, under the button; `count` is how many were released. */
    released: (count: number) =>
      count === 1 ? "1 funcionário dispensado" : `${format(count)} funcionários dispensados`,
    /** A release the game refused: `name` is the member of staff's, `reason` the game's answer. */
    refused: (name: string, reason: string) => `${name}: ${reason}`,
    undo: "Desfazer",
    undoTitle: "Traz de volta ao clube os funcionários dispensados, com os mesmos contratos",

    // The table
    /** The table's name for assistive technology. */
    tableLabel: "Funcionários do clube",
    openProfile: "Abrir o perfil",
    /** The last column: why a member of staff stays when the rest are released (empty for one who leaves). */
    staysColumn: "Permanece",
    /** The reasons, short; the hover text has the game's answer in full. */
    stays: {
      you: "Você",
      board: "A direção",
      player: "Também é jogador",
      held: "Retido pelo clube",
      other: "Não pode ser dispensado",
    },

    // The dialog that asks first
    title: "Dispensar todos os funcionários",
    /** The club the staff leave. */
    from: "Clube",
    /** The headings over those who leave and over those who stay; `count` is how many. */
    leaving: (count: number) => (count === 1 ? "1 sai do clube" : `${format(count)} saem do clube`),
    staying: (count: number) => (count === 1 ? "1 permanece" : `${format(count)} permanecem`),
    /** After the names shown: how many more there are. */
    more: (count: number) => `e mais ${format(count)}`,
    doesHeading: "O que isso faz",
    /** What the release does to each one, one line each. */
    does: [
      "Cada um sai do quadro de funcionários de imediato e o contrato termina: desempregados, como os funcionários sem clube do próprio jogo",
      "Ninguém recebe nenhum pagamento",
      "A vaga de treinador ou de diretor desportivo fica vazia, para o clube preencher",
      "Você, a direção e quem o editor não pode dispensar permanecem",
      "Listado em Alterações, onde um único desfazer traz todos de volta com os mesmos contratos",
    ],
    /** In the dialog's foot: nothing changes in the game until Release all. */
    dialogHint: "Nada muda no jogo até clicar em Dispensar todos.",
    release: "Dispensar todos",
    releasing: "A dispensar…",
    cancel: "Cancelar",

    // Moving the whole staff to another club: a button beside Release all staff, and a dialog that asks for the club
    moveAll: "Mover todos os funcionários",
    moveAllTitle: "Move todos os funcionários do clube, exceto você e a direção, para outro clube; pede confirmação antes",
    /** Hover text of Move all staff while none of the club's staff can be moved. */
    moveNone: "Nenhum funcionário deste clube pode ser movido",
    /** What Move all did, under the button; `count` is how many moved, `club` the club they joined. */
    moved: (count: number, club: string) =>
      count === 1 ? `1 funcionário movido para ${club}` : `${format(count)} funcionários movidos para ${club}`,
    undoMoveTitle: "Traz de volta a este clube os funcionários movidos, com os mesmos contratos",
    moveTitle: "Mover todos os funcionários",
    /** The name of the search box for the club the staff move to, for assistive technology. */
    moveSearch: "Pesquisar o clube para onde os funcionários vão",
    /** The line under the club in the dialog: before a club is picked, while the move is worked out, and then. */
    movePick: "Escolha o clube para onde os funcionários vão.",
    movePlanning: "A calcular quem pode ser movido…",
    movePlan: (count: number, club: string) =>
      count === 1 ? `1 funcionário vai para ${club}` : `${format(count)} funcionários vão para ${club}`,
    moveNobody: (club: string) => `Nenhum funcionário deste clube pode ir para ${club}.`,
    /**
     * Why one stays when the rest move, short, beyond the reasons a release has (see `stays`); `club` is the club they
     * move to. The hover text has the game's answer in full.
     */
    moveStays: {
      managerTaken: (club: string) => `${club} já tem treinador`,
      directorTaken: (club: string) => `${club} já tem diretor desportivo`,
      yourClub: (club: string) => `Você treina ${club}`,
      other: "Não pode ser movido",
    },
    /** What the move does to each one, one line each. */
    moveDoes: [
      "Cada um entra no novo clube onde fica a função: no departamento médico, de treino ou de observação",
      "Mesma função, salário e fim de contrato; cada contrato começa na data do jogo",
      "Um treinador ou diretor desportivo só entra se a vaga no novo clube estiver livre; a vaga deixada aqui fica " +
        "vazia, para o clube preencher",
      "Você, a direção e quem o editor não pode mover permanecem",
      "Listado em Alterações, onde um único desfazer traz todos de volta a este clube",
    ],
    /** In the dialog's foot: nothing changes in the game until Move all. */
    moveHint: "Nada muda no jogo até clicar em Mover todos.",
    move: "Mover todos",
    moving: "A mover…",
  },

  /** The club list, with the sidebar entry and the status-line count that go with it. */
  clubList: {
    /** The entry in the sidebar. */
    nav: "Clubes",
    /** In the status line, once connected. */
    count: (total: number) => `${format(total)} clubes`,
    search: "Pesquisar clubes por nome ou UID",
    summary: (total: number) => `${format(total)} clubes · ordenados por reputação`,
    /** The message under an empty table; `filtered` is whether a filter is in effect. */
    empty: (query: string, filtered: boolean) => {
      if (query === "") {
        return filtered ? "Nenhum clube corresponde a este filtro." : "Nenhum clube encontrado.";
      }
      return filtered ? `Nenhum clube corresponde a “${query}” com este filtro.` : `Nenhum clube corresponde a “${query}”.`;
    },
    /** The small tag on a women's club. */
    women: "Mulheres",
    columns: {
      name: "Nome",
      nation: "País",
      league: "Liga",
      reputation: "Reputação",
      founded: "Fundação",
      uid: "UID",
    },
    filters: {
      /** The label of the select of which clubs to show. */
      kind: "Clubes a mostrar",
      all: "Todos os clubes",
      men: "Clubes masculinos",
      women: "Clubes femininos",
      nation: "País",
      league: "Liga",
      /** The first entry of the league select. */
      anyLeague: "Qualquer liga",
      /** The hover text of the league select. */
      leagueTitle: "A liga em que a equipa principal joga nesta época",
      reputation: "Reputação",
      /** The hover text of the reputation range. */
      reputationTitle: "De 0 a 10.000, como o jogo guarda",
      /** The names of the two ends of the range, which have no labels of their own. */
      minReputation: "Reputação mínima",
      maxReputation: "Reputação máxima",
    },
  },
  /** The Clubs tab's national teams: each nation's men's and women's team, its senior team's squad and reputation. */
  national: {
    /** The button of the Clubs tab's switch that lists them, and the palette's command to go there. */
    nav: "Seleções",
    /** The name of the Clubs tab's switch between the clubs and the national teams, for assistive technology. */
    switchLabel: "Clubes ou seleções",
    search: "Pesquisar países por nome, código ou UID",
    summary: (total: number) => `${format(total)} seleções · ordenadas por reputação`,
    /** The message under an empty table; `filtered` is whether a filter is in effect. */
    empty: (query: string, filtered: boolean) => {
      if (query === "") {
        return filtered ? "Nenhuma seleção corresponde a este filtro." : "Nenhuma seleção encontrada.";
      }
      return filtered ? `Nenhuma seleção corresponde a “${query}” com este filtro.` : `Nenhuma seleção corresponde a “${query}”.`;
    },
    /** The small tag on a women's team. */
    women: "Mulheres",
    columns: {
      name: "País",
      code: "Código",
      reputation: "Reputação",
      players: "Jogadores",
      uid: "UID",
    },
    filters: {
      /** The label of the select of which teams to show. */
      kind: "Seleções a mostrar",
      all: "Todas as seleções",
      men: "Seleções masculinas",
      women: "Seleções femininas",
    },
    /** In the header of a profile, by the name. */
    womensTeam: "Seleção feminina",
    mensTeam: "Seleção masculina",
    reputationShort: "REP",
    reputationTitle: "Reputação da seleção principal, de 0 a 10.000",
    settings: {
      heading: "País",
      note: "Lido do jogo. O fator económico e o estado de desenvolvimento pertencem ao país, por isso as seleções masculina e feminina partilham-nos.",
      gameImportance: {
        0: "Não definido",
        1: "Muito importante",
        2: "Importante",
        3: "Não muito importante",
        4: "Sem importância",
      } as Partial<Record<number, string>>,
      stateOfDevelopment: {
        0: "Não definido",
        1: "País desenvolvido",
        2: "País em desenvolvimento",
        3: "País menos desenvolvido",
      } as Partial<Record<number, string>>,
    },
    /**
     * The game's names of a nation's teams by the code of their kind, as its national team screens name them; a kind
     * missing here is named by `teamType`. Kind 0 is the senior team.
     */
    teamKinds: { 0: "Seleção principal", 9: "Sub-23", 10: "Sub-21", 18: "Sub-20", 11: "Sub-19", 12: "Sub-18" } as Partial<Record<number, string>>,
    /** A team of a kind the editor has no name for: the game's code for it. */
    teamType: (kind: number) => `Tipo ${kind}`,
    /** The name of the group of buttons that picks one of the nation's teams, for assistive technology. */
    teamsLabel: "Seleções deste país",
    /** The name of the reputation of a team other than the senior one, in the Changes view; `team` is its name. */
    teamReputation: (team: string) => `Reputação (${team})`,
    /** Hover text of the reputation of the team picked, other than the senior one. */
    teamReputationTitle: "Reputação desta seleção, de 0 a 10.000",
    /** Over the squad; `team` is the name of the team picked and `count` how many players it lists. */
    squadHeading: (team: string, count: number) => `${team}: ${format(count)} ${count === 1 ? "jogador" : "jogadores"}`,
    /** The name of the squad table for assistive technology; `team` is the name of the team picked. */
    squadLabel: (team: string) => `Jogadores da seleção: ${team}`,
    squadNote: "Os jogadores que o jogo lista para esta seleção, na ordem dele. Convocações, capitães e o contrato do treinador não são editados aqui.",
    /** What the profile shows of the nation and its federation, read from the game; the staff's heading has how many there are. */
    details: {
      nation: "País",
      founded: "Federação fundada em",
      continent: "Continente",
      ranking: "Ranking mundial",
      rankingValue: (rank: number, points: string) => `${rank}.º · ${points} pts`,
      staff: (count: number) => `Funcionários da federação (${format(count)})`,
      noStaff: "Nenhum funcionário da federação encontrado.",
      job: "Função na seleção",
      team: "Seleção",
      staffNote: "Lido do jogo; não é editado aqui. A função é a que cada um tem na federação, e não num clube.",
    },
    /** Beside Heal all, Inspire all and Refresh all, which the senior team has: whom they cover, and where undoing is. */
    actionsHint: "As ações valem para todos os jogadores que esta seleção lista. Também é possível desfazer no ecrã Alterações.",
    atItsBestTitle: "Curar todos, Motivar todos e Recuperar todos com um clique; um Desfazer reverte tudo",
    /** For a nation the game keeps no team for. */
    noTeams: "O jogo não guarda seleções para este país, por isso não há plantel nem reputação para mostrar.",
    reading: "A ler o plantel…",
    noPlayers: "O jogo não lista jogadores para esta seleção.",
    /** Where the tab cannot show national teams: why, for a version of the game the editor has not been checked with. */
    unavailableTitle: "As seleções não estão disponíveis nesta versão do jogo",
    unavailableBuild: "Ninguém descobriu ainda onde esta versão do jogo guarda as seleções, por isso o editor não mostra nenhuma para não ler a memória errada.",
    unavailableUnreadable: "O editor procurou as seleções onde espera encontrá-las nesta versão do jogo, mas o que achou não parece ser do jogo, por isso não mostra nenhuma.",
  },

  /**
   * The Prize money tab: the competitions whose stages pay prize money, what each pays by final position and per match.
   * It only reads; the amounts are kept in pounds and shown in the chosen currency.
   */
  leaguePrizes: {
    /** The heading of the group in a club's Overview, under its finances. */
    title: "Prémios da liga",
    /** Under the heading: the league and its nation. */
    league: (league: string) => `O que ${league} paga nesta época`,
    /** While the amounts are read: the editor reads all of the game's memory once. */
    reading: "A ler os prémios da liga no jogo… À primeira vez pode demorar meio minuto ou mais.",
    readAgain: "Ler de novo",
    readAgainTitle: "Lê os valores do jogo de novo: uma fase que começou depois também pode pagar",
    /** When the club's league pays nothing the editor reads. */
    paysNothing: "A liga do clube não paga prémios por posição final nem por jogo nesta época.",
    /** The heading of one stage of the league. */
    stageStarted: "Fase em curso",
    stageFuture: "Fase ainda não iniciada",
    /** Under a stage's heading, when several of its groups (or stages) pay the same. */
    alike: (count: number) => `Os mesmos valores em ${format(count)} grupos ou fases`,
    byPosition: "Por posição final",
    /** A row of the list by position. */
    place: (place: number) => `${format(place)}.`,
    perMatch: "Por jogo",
    win: "Por vitória",
    draw: "Por empate",
    loss: "Por derrota",
    noList: "Nada por posição final.",
    noPerMatch: "Nada por jogo.",
    /** Under the amounts. */
    note: "O que as fases eliminatórias pagam, como o campeão e o vice-campeão de uma final, e a taxa de participação numa competição ainda não são lidos.",
    /** Where the app cannot show prize money: why. */
    unavailableBuild: "Ninguém verificou ainda onde esta versão do jogo guarda os prémios, por isso o editor não mostra nenhuma para não ler a memória errada.",
    unavailableUnreadable: "O editor procurou os prémios onde espera encontrá-los nesta versão do jogo, mas o que encontrou não parece ser do jogo, por isso não mostra nenhum.",
    /** The button that turns a stage's amounts into inputs. */
    edit: "Alterar valores",
    editTitle: "Altera o que esta fase da liga paga, para todos os clubes dela",
    save: "Guardar valores",
    saving: "A guardar…",
    cancel: "Cancelar",
    /** Under the inputs, and in the (i) beside the button. */
    everyClub: (league: string) =>
      `Isto muda o que ${league} paga a todos os clubes dela, e não só a este. O jogo guarda isto no jogo gravado, mas só nesta época: na próxima, define os valores de novo. Desfazer em Alterações devolve os valores antigos.`,
    infoLabel: "Quanto tempo dura uma mudança nos prémios",
    /** Under an input that does not hold an amount the editor writes. */
    invalid: (most: string) => `Introduza um valor inteiro de 0 a ${most}.`,
    /** Under the inputs, when every amount of the stage would be nothing. */
    allNothing: "Uma fase que não paga nada deixa de ser listada: mantenha pelo menos um valor acima de zero.",
    /** What the Changes view calls a change of the amount for a final position. */
    placeField: (place: number) => `Prémios da liga para a ${format(place)}ª posição`,
    /** In the Changes view, under a change of the prize money: the league, and how many of its groups it changed. */
    changedIn: (league: string, groups: number) =>
      groups > 1 ? `Para todos os clubes de ${league}, em ${format(groups)} grupos` : `Para todos os clubes de ${league}`,
  },

  /**
   * A club's sponsorship deals, in its finances: each deal by the name the game's Sponsorship screen gives its kind, what
   * it pays per season and in all, its term and the change a relegation (or a promotion) brings. It only reads; the
   * amounts are kept in pounds and shown in the chosen currency.
   */
  sponsorships: {
    /** The heading of the group in a club's Overview, under its finances. */
    title: "Contratos de patrocínio",
    reading: "A ler os contratos de patrocínio do clube…",
    /** When the club holds no deal. */
    none: "O clube não tem contratos de patrocínio.",
    perSeason: "Por época",
    total: "Valor total",
    term: "Duração",
    /** The length of a deal, as the game's screen counts it. */
    years: (count: number) => (count === 1 ? "1 ano" : `${format(count)} anos`),
    /** The name of a kind the game's screen is not known to name here. */
    unnamed: (kind: number) => `Tipo ${format(kind)}`,
    unnamedTitle: "Este tipo de contrato ainda não foi associado a um nome no ecrã do jogo",
    /** A badge on a deal that ended before the game's date. */
    ended: "Encerrado",
    endedTitle: "Encerrado antes da data do jogo: o ecrã de Patrocínio do jogo já não o lista",
    /** What a deal's percentage does: on relegation, and for a kit manufacturer on promotion. */
    falls: (percent: number) => `Cai ${format(percent)}% em caso de despromoção`,
    rises: (percent: number) => `Sobe ${format(percent)}% em caso de subida à divisão principal`,
    /** Under the deals. */
    note: "Só de leitura. Estes são os valores que o jogo guarda para cada contrato. O ecrã de Patrocínio dele lista os contratos que não terminaram.",
    /** Where the app cannot show the deals: why. */
    unavailableBuild: "Ninguém verificou ainda onde esta versão do jogo guarda os contratos de patrocínio, por isso o editor não mostra nenhum para não ler a memória errada.",
    unavailableUnreadable: "O editor procurou os contratos de patrocínio onde espera encontrá-los nesta versão do jogo, mas o que achou não parece ser do jogo, por isso não mostra nenhum.",
  },

  /**
   * The Competitions tab: the competitions that have squad rules, and beside the list the rules of the one picked, this
   * season's and next season's in an area each: how many players of a kind a squad may register or a team may pick.
   * While the game can be written to, the counts can be changed.
   */
  competitions: {
    substitutes: "Suplentes",
    substitutesNote: "O jogo usa-a nos jogos desta época ainda por disputar; a fase da próxima época volta a tirar a regra dos ficheiros do jogo.",
    substitutesUnavailable: "As regras de substituição não estão disponíveis.",
    substitutesMixed: "As fases usam regras diferentes.",
    substitutesCounts: (n: string, u: string) => `${n} suplentes, ${u} substituições`,
    substitutesWindows: (w: string) => `, em ${w} paragens`,
    substitutesExtraTime: (e: string) => `, mais ${e} no prolongamento`,
    /** The tab in the masthead, and the palette's command to go there. */
    nav: "Competições",
    search: "Pesquisar competições por nome, país ou UID",
    summary: (total: number, shown: number) =>
      total > shown ? `${format(shown)} de ${format(total)} competições` : `${format(total)} competições`,
    /** The message under an empty table; `filtered` is whether a nation is picked. */
    empty: (query: string, filtered: boolean) => {
      if (query === "") {
        return filtered ? "Nenhuma competição deste país tem regras de plantel." : "Nenhuma competição com regras de plantel encontrada.";
      }
      return filtered ? `Nenhuma competição corresponde a “${query}” neste país.` : `Nenhuma competição corresponde a “${query}”.`;
    },
    /** While the rules are read: the editor reads all of the game's memory once. */
    reading: "A ler as regras de plantel das competições no jogo… Isso leva alguns segundos.",
    readAgain: "Ler de novo",
    readAgainTitle: "Lê as regras do jogo de novo",
    /** Under the list. */
    listNote: "Só são listadas as competições disputadas neste jogo gravado.",
    /** Where the app cannot show the rules: the heading, and why. */
    unavailableTitle: "Sem regras de plantel para mostrar",
    unavailableBuild: "Ninguém verificou ainda onde esta versão do jogo guarda as regras de plantel das competições, por isso o editor não mostra nenhuma para não ler a memória errada.",
    unavailableUnreadable: "O editor procurou as regras de plantel onde espera encontrá-las nesta versão do jogo, mas o que achou não parece ser do jogo, por isso não mostra nenhuma.",
    columns: {
      name: "Competição",
      nation: "País",
      level: "Nível",
      rules: "Regras",
      uid: "UID",
    },
    /** In the Level column: the top division is level 1. */
    level: (level: number) => format(level),
    /** In the Rules column: how many rules this season, and next season when its list differs in length. */
    rulesCount: (current: number, next: number | null) =>
      next === null || next === current ? format(current) : `${format(current)} · ${format(next)}`,
    rulesCountTitle: "Regras de plantel desta época e, onde há outra quantidade, da próxima",
    /** In the place of a nation, for a continent's competition, and in the filter. */
    international: "Internacional",
    filters: {
      nation: "País",
      allNations: "Todos os países",
    },
    /** The heading of the panel's body, and the line under it. */
    title: "Regras de plantel",
    intro: "Quantos jogadores de um tipo um plantel pode inscrever, ou uma equipa pode alinhar num jogo, nesta competição. Quem conta como estrangeiro ou formado no clube é definido pelo próprio jogo.",
    /** The headings of the two areas, and beside each the year the season begins in. */
    seasons: { current: "Esta época", next: "Próxima época" },
    began: (year: number) => `começou em ${year}`,
    begins: (year: number) => `começa em ${year}`,
    /** In an area with no rules, and in next season's when the game holds no list for it. */
    noRules: "Sem regras de plantel.",
    noNext: "O jogo não tem regras para a próxima época.",
    noneGiven: "O jogo não define nenhuma regra de plantel para esta competição, por isso não há nada para mudar aqui.",
    ruleColumns: {
      rule: "Regra",
      where: "Contado em",
      limit: "Limite",
      value: "Jogadores",
    },
    atMost: "No máximo",
    atLeast: "No mínimo",
    /** Where a rule counts players. */
    scopes: {
      squad: "Plantel",
      matchSquad: "Convocados",
      eleven: "Onze",
      startingEleven: "Equipa titular",
      bench: "Banco",
    },
    /** Whom a rule counts, by the game's key for its kind; the ages a kind names are given. */
    who: {
      squadSize: "Jogadores no plantel",
      foreign: "Jogadores estrangeiros",
      foreignExceptAsian: "Jogadores estrangeiros, exceto asiáticos",
      foreignGoalkeepers: "Guarda-redes estrangeiros",
      nonEu: "Jogadores de fora da UE",
      domestic: "Jogadores nacionais",
      domesticGoalkeepers: "Guarda-redes nacionais",
      goalkeepers: "Guarda-redes",
      outfield: "Jogadores de linha",
      nonHomegrown: "Jogadores que não são formados no clube",
      youthContract: "Jogadores com contrato de formação",
      fullTime: "Jogadores com contrato a tempo inteiro",
      amateur: "Jogadores amadores",
      youthOrAmateur: "Jogadores de formação ou amadores",
      trialists: "Jogadores em teste",
      loans: "Jogadores emprestados",
      internationals: "Jogadores internacionais",
      otherTeam: "Jogadores inscritos em outra equipa",
      firstTeam: "Jogadores inscritos na equipa principal",
      over: (age: number) => `Jogadores com mais de ${format(age)} anos`,
      under: (age: number) => `Jogadores com menos de ${format(age)} anos`,
      domesticUnder: (age: number) => `Jogadores nacionais com menos de ${format(age)} anos`,
      foreignOver: (age: number) => `Jogadores estrangeiros com mais de ${format(age)} anos`,
      goalkeepersOver: (age: number) => `Guarda-redes com mais de ${format(age)} anos`,
      outfieldOver: (age: number) => `Jogadores de linha com mais de ${format(age)} anos`,
      /** Trained at the club, in the nation, or at either, between two ages. */
      homegrown: (from: "club" | "nation" | "clubOrNation", fromAge: number, toAge: number) => {
        const ages = `formados entre ${format(fromAge)} e ${format(toAge)} anos`;
        if (from === "club") {
          return `Formado no clube (${ages})`;
        }
        return from === "nation" ? `Formado no país (${ages})` : `Formado no clube ou no país (${ages})`;
      },
      /** The same in the nation, for players under an age. */
      homegrownUnder: (age: number, fromAge: number, toAge: number) =>
        `Sub-${format(age)} formados no país (formados entre ${format(fromAge)} e ${format(toAge)} anos)`,
    },
    /** A rule of a kind the game gives no name. */
    unnamedKind: (kind: number) => `Regra do tipo ${format(kind)}`,
    /** The hover text of a rule's name: the game's own key for the kind. */
    gameKey: (key: string) => `Nome desta regra no jogo: ${key}`,
    /** The small tag under a rule that holds for some teams, or under a condition of the game's. */
    teamsFrom: (competition: string) => `Equipas de ${competition}`,
    teamsFromUnknown: "Equipas de outra divisão",
    condition: (code: string) => `Condicional (${code})`,
    conditionTitle: "O jogo aplica esta regra sob uma condição própria, que o editor ainda não explica.",
    /** The years the nation's rules give a rule, where they give any. */
    years: (from: number | null, to: number | null) => {
      if (from !== null && to !== null) {
        return from === to ? `${from}` : `${from}–${to}`;
      }
      return from !== null ? `a partir de ${from}` : `até ${to}`;
    },
    yearsTitle: "As épocas para as quais as regras do país dão esta regra, pelo ano em que a época começa",
    /** In the place of an input, for a rule the editor leaves alone, and why. */
    leftAlone: "Mantido",
    notSavedTitle:
      "O jogo gravado não guarda esta regra, por isso uma mudança desapareceria ao carregá-lo: o editor mantém-na como está",
    notACountTitle: "Um valor em dinheiro, não uma contagem de jogadores: o editor mantém-no como está.",
    /** Over the areas, when the editor changes none of the competition's rules: why, and that no date changes it. */
    noneChangeable: "Estas regras ainda não podem ser alteradas, em nenhuma data: o editor só muda uma regra onde a encontra nas regras que o jogo gravado guarda, para que a mudança continue lá quando o jogo gravado for carregado, e não encontrou as desta competição. Por agora isto vale para as ligas femininas, a Major League Soccer e algumas taças.",
    /**
     * In the place of `lasts`, for a competition whose rules the game keeps in no record (UEFA's Champions League): the
     * editor holds a change of them. The small tag under a rule it holds, and the tag's hover text with the game's own
     * count.
     */
    unsavedNote: "O jogo não guarda as regras desta competição em nenhum jogo gravado: monta-as sozinho sempre que carrega um e de novo a cada nova época. Por isso o editor retém a mudança aqui: grava no jogo em execução, memoriza-a nesta carreira e grava de novo sempre que se liga ou lê os dados outra vez. Depois de carregar um jogo gravado, ligue o editor (ou clique em Recarregar dados) uma vez para a mudança voltar. Desfazer em Alterações liberta-a.",
    heldTag: "Retido",
    heldTitle: (original: number) =>
      `O editor retém esta contagem e grava-a de novo quando lê o jogo; a do próprio jogo é ${format(original)}`,
    /** Under a rule whose count in the save's rules is another than the list's. */
    savedDiffers: (value: number) => `As regras do jogo gravado indicam ${format(value)}`,
    savedDiffersTitle:
      "O jogo joga pela lista e monta-a a partir das regras do jogo gravado ao carregar; uma mudança aqui altera as duas",
    /** The button that turns the counts into inputs, and the ones under them. */
    edit: "Alterar regras",
    editTitle: "Altera as contagens das regras de plantel desta competição",
    save: "Guardar regras",
    saving: "A guardar…",
    cancel: "Cancelar",
    /** Under an input that does not hold a count the editor writes. */
    invalid: (most: number) => `Introduza um número inteiro de 0 a ${format(most)}.`,
    /** Over the areas, when other competitions are played under the same lists: their names. */
    shared: (names: string) => `Estas regras também são as de ${names}: uma mudança vale para elas também.`,
    /**
     * Under each area: how long a change of it holds, and when the game shows it. `turn` is the day the nation's seasons
     * turn on ("20 June") where its rules give one. Seen over a turn of the season: this season's change is gone with
     * it, next season's becomes this season's and stays, unless the nation has another rule (the Süper Lig's on
     * foreign players over 24 from 2028) or another file of rules (England's from 2028) for a later season.
     */
    currentNote: (turn: string | null) =>
      `Uma mudança aqui vale pelo resto desta época${turn === null ? "" : `, que muda em ${turn}`}. O jogo passa a contar os plantéis por ela de imediato; os ecrãs dele mostram-na depois de passar um dia.`,
    nextNote: (turn: string | null) =>
      `Uma mudança aqui passa a ser a regra desta época quando a época muda${turn === null ? "" : ` em ${turn}`}, e vale para as seguintes, a menos que o jogo tenha regras próprias para uma posterior. A página Próxima Época do jogo mostra-a de imediato.`,
    /** Under the areas, and in the (i) beside the button. */
    lasts: "Uma mudança é gravada na lista pela qual o jogo joga e nas regras do país que o jogo gravado guarda, por isso volta quando o jogo gravado é carregado. Uma mudança na regra desta época termina quando a época muda: as regras da próxima ocupam o lugar. Desfazer em Alterações devolve a contagem antiga.",
    infoLabel: "Por quanto tempo uma mudança numa regra de plantel dura",
    /** What the Changes view calls a change of a rule: the season, and the rule. */
    ruleField: (season: string, rule: string) => `Regra de plantel, ${season.toLowerCase()}: ${rule}`,
    /** In the Changes view, under a change of a rule: how many other competitions it is for too. */
    alsoFor: (count: number) =>
      count === 1 ? "Vale também para outra competição com as mesmas regras" : `Vale também para outras ${format(count)} competições com as mesmas regras`,
  },

  /** The app around the lists: the sidebar, the status line and the connect panel. */
  app: {
    /** The small line under the name in the sidebar. */
    stage: "beta",
    /** The settings menu at the right of the masthead: its name, and the headings of its two lists. */
    settingsLabel: "Definições",
    languageLabel: "Idioma",
    currencyLabel: "Moeda",
    wagesLabel: "Salários",
    wagePeriods: {
      weekly: "Semanal",
      monthly: "Mensal",
      yearly: "Anual",
    },
    themeLabel: "Tema",
    themeSystem: "Sistema",
    themeLight: "Claro",
    themeDark: "Escuro",
    themeNavy: "Azul-marinho",
    themeBlack: "Preto",
    themeContrast: "Alto contraste",
    settingsBack: "Voltar",

    // The note at the foot of the sidebar; which one shows depends on the connection (see `ConnectionInfo.editable`).
    /** Connected, and the game was opened for writing. */
    noteEditable: "As edições só chegam ao jogo quando as aplicar. Faça uma cópia de segurança do jogo gravado antes.",
    /** Connected, but Windows did not allow writing. */
    noteReadOnly: "Só de leitura: o Windows não permitiu que o FMLibreEditor gravasse no jogo.",
    /** Read-only because the game is a version FMLibreEditor was not checked with (see `compatibility`). */
    noteUnknownBuild: "Só de leitura: esta versão do jogo é nova para o FMLibreEditor.",
    noteNotConnected: "Nada muda no jogo até editar e aplicar.",

    // The status line and the busy texts beside it
    notConnected: "Desligado",
    connected: "Ligado",
    /** Beside the status line in a plain browser, where fixtures stand in for the game. */
    previewTag: "pré-visualização no navegador · dados de exemplo",
    /** In place of the game's date when it could not be read, and the note it shows on hover. */
    noDate: "Sem data no jogo",
    noDateTitle:
      "Não foi possível ler a data do jogo: as idades não são mostradas e os filtros de idade não encontram ninguém. Verifique se há atualizações.",
    /** The button that reads the game again, once connected. */
    reload: "Recarregar dados",
    currentPerson: "Perfil atual",
    noCurrentPerson: "Não foi possível identificar o perfil. Abra o perfil de um jogador ou funcionário no FM27 e tente novamente sem o fechar.",
    /** The button that looks for the game again, while not connected. */
    refresh: "Atualizar",
    detecting: "A procurar o Football Manager…",
    connecting: "A ler jogadores, funcionários e clubes…",
    reloading: "A recarregar jogadores, funcionários e clubes…",

    /**
     * The notice under the masthead once the game has loaded a save, or gone back to its main menu, since the data was
     * read (`SaveChangedNotice`), beside a Reload data button.
     */
    saveChanged: {
      title: "O jogo gravado mudou",
      text:
        "O jogo carregou um jogo gravado, ou voltou ao menu principal, desde que o FMLibreEditor o leu. Até recarregar os " +
        "dados, ele não altera nada no jogo e não mantém nada congelado: o que ele mostra pode ser de outro jogo gravado.",
    },

    /** The notice after connecting to a save in which something was frozen before (`FrozenNotice`). */
    refrozen: {
      title: "Congelado de novo, como da última vez",
      /** When nothing could be frozen again. */
      waitingTitle: "O que estava congelado fica em espera por agora",
      /** `names` are the players' names, set apart by commas. */
      players: (names: string) => `Atributos: ${names}`,
      staff: (names: string) => `Atributos de funcionários: ${names}`,
      clubs: (names: string) => `Dinheiro: ${names}`,
      fitness: (names: string) => `Energia e ritmo de jogo: ${names}`,
      positions: (names: string) => `Posições: ${names}`,
      /** `names` are the stadiums' new names, given again. */
      stadiums: (names: string) => `Nomes de estádios: ${names}`,
      boosted: (names: string) => `Reforço para o jogo: ${names}`,
      putBack: (names: string) => `Fim do reforço: ${names}`,
      development: (names: string) => `Velocidade de evolução: ${names}`,
      putBackTitle: "Atributos de volta ao que eram",
      /** After the first few names. */
      more: (count: number) => `e mais ${format(count)}`,
      /** What was left for later: an update of the game, say. */
      waiting: (count: number) =>
        `${count === 1 ? "1 item está memorizado" : `${format(count)} itens estão memorizados`}, mas não ${count === 1 ? "congelado" : "congelados"} agora: o FMLibreEditor ainda não consegue gravar ` +
        "nesta versão do jogo.",
      dismiss: "Fechar",
    },

    boostInfo: {
      label: "Como funciona o reforço para o jogo?",
      note:
        "Para um dia de jogo: marcado num dia em que a equipa joga, todo atributo fica no máximo até o dia mudar no " +
        "jogo e depois volta ao que era. Mantenha a app aberta até lá.",
    },

    /** The (i) beside every box that freezes something: how freezing works, and that the app has to stay open. */
    freezeInfo: {
      label: "Como funciona o congelamento?",
      note:
        "Congelar não muda o jogo para sempre: a cada 2 segundos, o FMLibreEditor recoloca o que o jogo tirou. Por isso " +
        "só funciona enquanto a app está aberta e ligada; feche-a e o jogo volta a alterar esses valores. A app memoriza " +
        "o que está congelado neste jogo gravado e congela de novo na próxima vez que se ligar a ele.",
    },
    moreInfo: "Mais informações",

    /** The panel shown while not connected. */
    connect: {
      title: "Ligar ao Football Manager 27",
      intro: "O FMLibreEditor lê a memória do jogo enquanto ele está em execução. Abra o jogo e carregue um jogo gravado; depois ligue.",
      notRunning: "O Football Manager 27 não está em execução.",
      /** `error` is the answer of the Rust side, which stays in English. */
      openFailed: (error: string) => `Não foi possível abrir o jogo: ${error}`,
      game: "Jogo",
      gameData: "Dados do jogo",
      loaded: "Carregados",
      stillLoading: "Ainda a carregar; aguarde o menu principal",
      process: "Processo",
      pid: (pid: number) => `pid ${pid}`,
      several: "Há várias cópias do jogo em execução; a primeira é usada.",
      button: "Ligar e ler jogadores, funcionários e clubes",

      /** macOS: the bridge FM27 has to load before the app can reach it, and setting it up. */
      bridge: {
        title: "A ponte (macOS)",
        intro:
          "O macOS não deixa nenhuma app aceder à memória de outra, por isso o FM27 tem de entregar a sua própria memória. Faz isso quando " +
          "carrega a ponte do FMLibreEditor: uma pequena biblioteca que não intercepta nem altera nada no jogo e entrega a memória " +
          "apenas a esta app. Uma opção de arranque na Steam faz o FM27 carregá-la.",
        library: "Ponte",
        installed: "Instalada",
        missing: "Não instalada",
        launchOption: "Opção de arranque",
        set: "Definida na Steam",
        notSet: "Não definida",
        ready: "Configurada. Inicie o FM27 pela Steam (feche e abra de novo se estiver em execução), carregue um jogo gravado e ligue.",
        steamRunning:
          "A Steam está aberta e mantém as opções de arranque enquanto isso. Feche a Steam para que a opção seja definida " +
          "por si, ou introduza-a manualmente na Steam.",
        setUp: "Configurar a ponte",
        remove: "Remover a ponte",
        manual: "Ou, na Steam, clique com o botão direito do rato em Football Manager 27 › Propriedades › Geral › Opções de Arranque e introduza:",
        copy: "Copiar",
        copied: "Copiado",
      },
    },
  },

  /** The graphics packs the pictures (club logos, faces, flags) come from: their status at the foot of the sidebar. */
  graphics: {
    /** While the app is still reading the packs, which takes a moment after it starts. */
    reading: "A ler pacotes gráficos…",
    /** What the packs hold: "Graphics: 68,131 club logos · 250 flags · 0 faces". */
    summary: ({ clubLogos, flags, faces }: Pick<GraphicsCounts, "clubLogos" | "flags" | "faces">) =>
      `Gráficos: ${format(clubLogos)} ${clubLogos === 1 ? "escudo" : "escudos"} · ` +
      `${format(flags)} ${flags === 1 ? "bandeira" : "bandeiras"} · ${format(faces)} ${faces === 1 ? "rosto" : "rostos"}`,
    /** When the app found no pack, and under it where packs go. The folder itself is the hover text of both lines. */
    none: "Nenhum pacote gráfico encontrado",
    noneHint: "Pacotes de escudos e rostos vão na pasta de gráficos do FM27.",
    /** The game's own pictures, which are shown where the packs have none. */
    game: ({ clubLogos, flags, faces }: Pick<GraphicsCounts, "clubLogos" | "flags" | "faces">) =>
      `Do jogo: ${format(clubLogos)} ${clubLogos === 1 ? "escudo" : "escudos"} · ` +
      `${format(flags)} ${flags === 1 ? "bandeira" : "bandeiras"} · ${format(faces)} ${faces === 1 ? "rosto" : "rostos"}`,
    /** The hover text of that line. */
    gameHint: "Onde um pacote não tem a imagem, aparece a do próprio jogo. O jogo só tem imagens das ligas licenciadas.",
  },

  /**
   * The notice under the masthead when the game is a version FMLibreEditor has no profile for, or some of the checks
   * it makes before writing did not pass (`CompatibilityNotice`).
   */
  compatibility: {
    /** The headline for a version without a profile; `game` as the status line names it. */
    unknownBuild: (game: string) => `O FMLibreEditor ainda não foi verificado com ${game}`,
    unknownBuildText:
      "O jogo provavelmente foi atualizado. O FMLibreEditor encontrou os dados do jogo e verificou-os, mas não " +
      "grava numa versão com a qual não foi testado até o permitir. Uma nova versão do FMLibreEditor costuma sair em poucos dias.",
    /** The headline when checks did not pass on a version the editor knows or may edit, and what may help. */
    failedTitle: "Alguns dados do jogo não coincidiram",
    reloadHint: "Se um jogo gravado ainda estava a carregar, Recarregar dados volta a verificar.",
    /** The in-game date did not check out: shown apart, as it leaves nothing read-only. */
    noDate: "A data do jogo não coincidiu, por isso nenhuma idade é mostrada.",
    /** The other checks that did not pass, joined (see `join`), each as `failedCheck` words it. */
    failed: (names: string) => `Mantido só de leitura: ${names}.`,
    /** A check that did not pass: its name (see `checks`), and how many of the people or clubs it sampled fit. */
    failedCheck: (name: string, fit: number, sampled: number) => `${name} (${format(fit)} de ${format(sampled)} coincidem)`,
    /** Joins the names of the checks that did not pass. */
    join: (names: string[]) =>
      names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`,
    allow: "Editar mesmo assim",
    allowTitle: "Ativa a edição até a app ser fechada ou voltar a ligar-se. Faça uma cópia de segurança do jogo gravado antes.",
  },

  /**
   * Copy diagnostics, at the foot of the window and in the notice under the masthead: copies a report of what the app
   * found in the game, in English whatever the language, to paste into a bug report (`CopyDiagnostics`).
   */
  diagnostics: {
    copy: "Copiar diagnóstico",
    copyTitle: "Copia o que a app encontrou no jogo, para um relatório de erro; não contém nomes nem caminhos",
    /** Said by the button for a moment once the report is on the clipboard. */
    copied: "Copiado",
    failed: (reason: string) => `Não foi possível copiar o diagnóstico: ${reason}`,
  },

  /** What each check is about (`CheckKey`), as the notice lists the ones that did not pass and the errors name them. */
  checks: {
    gameDate: "a data do jogo",
    players: "dados dos jogadores",
    positions: "posições",
    attributes: "atributos",
    personality: "personalidade",
    liveValues: "energia, ritmo de jogo, cansaço acumulado e moral",
    contracts: "contratos",
    teams: "equipas",
    staff: "funcionários",
    clubs: "clubes",
    cohesion: "coesão com os clubes",
    tactics: "familiaridade tática",
  } satisfies Record<CheckKey, string>,

  /** New versions: the notice under the masthead, and the version and Check for updates at the foot of the window. */
  update: {
    /** The notice's headline, and what a check by hand found. */
    available: (version: string) => `O FMLibreEditor ${version} está disponível`,
    youHave: (version: string) => `Está a utilizar a ${version}.`,
    /** Opens the release's page in the browser. */
    download: "Transferir",
    /** Downloads the new version's installer and runs it, where the app can update itself (see `can_self_update`). */
    install: "Atualizar",
    installTitle: "Transfere e instala a nova versão; a app fecha e volta a abrir com ela",
    preparing: "A preparar…",
    /** `percent` is null while the size of the download is not known. */
    downloading: (percent: number | null) => (percent === null ? "A transferir…" : `A transferir… ${percent}%`),
    installing: "A instalar: o FMLibreEditor fecha e volta a abrir com a nova versão.",
    installFailed: (reason: string) => `Não foi possível atualizar: ${reason}. Transfira-a a partir da página dela.`,
    notInstallable: "Esta versão não pode ser instalada daqui. Transfira-a a partir da página dela.",
    /** Hides the notice until the app starts again. */
    later: "Depois",
    check: "Verificar atualizações",
    checking: "A verificar atualizações…",
    upToDate: "Está a utilizar a versão mais recente.",
    failed: "Não foi possível verificar atualizações.",
  },

  /** Once, after a few starts: the note in the top right corner that asks for a star on GitHub (see `StarRequest`). */
  star: {
    title: "Está a gostar do FMLibreEditor?",
    text: "Uma estrela no GitHub ajuda o projeto a chegar a mais jogadores e a crescer mais depressa.",
    /** Opens the project's page on GitHub, where the star is; the note does not come back. */
    star: "Dar uma estrela no GitHub",
    /** Puts the note away for good. */
    dismiss: "Não, obrigado",
  },

  /** Editing a person or a club: the Edit button, the inputs, and the footer under the profile. */
  edit: {
    /** A nation field's value whose name the app has not read: one no one in the lists belongs to. */
    unknownNation: "País desconhecido",
    unknownCity: "Cidade desconhecida",
    /** The button in the header of a profile that can be edited. */
    edit: "Editar",
    editTitle: "Altera os valores deste perfil no jogo",
    /** Why editing did not start: the field table or the values could not be read. */
    startFailed: (reason: string) => `Não foi possível iniciar a edição: ${reason}`,
    /** The name of a position's field, e.g. "ST rating"; `position` is its entry in `positions`. */
    positionRating: (position: string) => `Avaliação de ${position}`,
    /** Hover text of a changed input: the value it started from, as shown. */
    was: (value: string) => `era ${value}`,
    /** Hover text of an input that cannot be applied; `min` and `max` are the values it takes, as shown. */
    invalid: (min: number, max: number) => `Introduza um número inteiro de ${min} a ${max}`,
    /** The same for a date input; `from` and `to` are the earliest and the latest date it takes, as dates are shown. */
    invalidDate: (from: string, to: string) => `Introduza uma data de ${from} a ${to}`,
    /**
     * The same for an amount of money, in whole units of the chosen currency; `from` and `to` are the least and the
     * most it takes, as amounts are shown.
     */
    invalidMoney: (from: string, to: string) => `Introduza um valor inteiro de ${from} a ${to}`,
    /** The same for a percentage, in whole percent; `from` and `to` are the least and the most it takes, as shown. */
    invalidPercentage: (from: string, to: string) => `Introduza uma percentagem inteira de ${from} a ${to}`,
    /** After the input of a percentage: the game shows energy and match sharpness as 0–100%. */
    percent: "%",
    /** The two values of a yes-or-no field, as the lists of changes and the hover text of its checkbox say them. */
    yes: "Sim",
    no: "Não",
    /**
     * What an input that may be left empty reads as then, in its hint, the hover text and the lists of changes:
     * "Squad number 20 → none". The profile itself shows a dash for it (`profile.none`).
     */
    none: "nenhum",

    // The footer
    footer: "A editar",
    changes: changeCount,
    /** After the number of changes, while some inputs hold values that cannot be applied. */
    invalidCount: (count: number) => (count === 1 ? "1 inválido" : `${count} inválidos`),
    /** Opens the list of the changes Apply would write. */
    review: "Revisar",
    reviewList: "Alterações a aplicar",
    /** Puts the inputs back to the values the game has. */
    discard: "Descartar",
    apply: "Aplicar",
    applying: "A aplicar…",
    /** Hover text of Apply while an input holds a value that cannot be written. */
    applyBlocked: "Corrija antes os valores inválidos",
    /** Leaves edit mode. */
    done: "Concluir",
    /** Takes the place of the buttons when leaving (Done, close, another row) would lose `count` changes. */
    confirmDiscard: (count: number) => `Descartar ${changeCount(count)}?`,
    keepEditing: "Continuar a editar",

    // After Apply
    applied: (count: number) => `Aplicado: ${changeCount(count)}`,
    /** Every value asked for was the game's already. */
    nothingToChange: "Nada a alterar: o jogo já tem esses valores.",
    /** A change the game refused; `label` is the field's name (see `fieldLabel`) and `reason` the game's answer. */
    refused: (label: string, reason: string) => `${label}: ${reason}`,
    rereadFailed: (reason: string) => `Não foi possível reler os valores: ${reason}`,
    dismiss: "Fechar",
  },

  /** The Changes view: what was written to the game this session. */
  changes: {
    /** The entry in the sidebar. */
    nav: "Alterações",
    title: "Alterações",
    hint: "Mais recentes primeiro. A app guarda as alterações de cada carreira, por isso elas voltam a aparecer após reiniciar. Uma alteração só pode ser desfeita enquanto o jogo ainda mantém o valor que ela gravou.",
    /** Under the hint, when the list holds changes from earlier sessions: how many, and how many of them the game did not hold. */
    earlierNote: (count: number, missing: number) =>
      `${changeCount(count)} de sessões anteriores` +
      (missing > 0 ? `, ${format(missing)} delas fora do jogo quando os dados foram lidos` : "") +
      ". Transferências, curas, vínculos, cláusulas e nomes entre elas ficam como histórico, sem Desfazer.",
    /** The small tag after the name of an earlier change, and its hover text. */
    earlierTag: "Anterior",
    earlierTitle: "Gravada antes da última ligação da app e mantida no histórico desta carreira",
    /** Under the status of an earlier change: whether the game held its value when the data was last read. */
    inGame: "No jogo",
    inGameTitle: "O jogo tinha este valor quando os dados foram lidos pela última vez",
    notInGame: "Fora do jogo",
    notInGameTitle:
      "Fora do jogo na última leitura dos dados: não foi guardada após a alteração ou foi alterada pelo jogo depois",
    /** In the place of Undo for an earlier change that cannot be undone from here, and its hover text. */
    historyOnly: "Histórico",
    historyOnlyTitle: "Feita antes da última ligação da app: desfazê-la exigiria a memória do jogo como estava naquele momento",
    /** Under a mass edit: how many of its earlier changes the game did not hold. */
    batchNotInGame: (count: number) => `${format(count)} fora do jogo`,
    /** Empties the list and the history of the career; the question that asks first, and its two answers. */
    clearHistory: "Limpar histórico",
    clearHistoryTitle: "Esvazia esta lista e esquece o histórico desta carreira; as alterações continuam no jogo",
    confirmClear: "Limpar o histórico desta carreira? As alterações continuam no jogo, mas já não poderão ser desfeitas por aqui.",
    keepHistory: "Manter",
    clearConfirm: "Limpar",
    /** Under the hint: a change shows in the game only after it has moved on once. */
    continueHint: "O jogo mostra uma alteração depois de avançar: clique em Continuar no jogo.",
    /** Under a move to another club that was a swap: the player who went the other way. */
    swappedWith: (name: string) => `Trocado com ${name}`,
    /** Under a move that released a player of the new club to make room: that player. */
    released: (name: string) => `${name} dispensado`,
    /** Under a transfer that had a fee: the amount, written out. */
    fee: (amount: string) => `Valor: ${amount}`,
    /** Under a transfer arranged for the game to make: the day it moves him (and pays the fee). */
    arranged: (date: string) => `O jogo faz a transferência em ${date}`,
    /** Under a loan arranged for the game to make: the day it sends him there, and the loan's last day. */
    arrangedLoan: (day: string, until: string) => `O jogo faz o empréstimo em ${day}, até ${until}`,
    /** Under a recall from loan that took the loan's option to buy away, which its undo writes back. */
    optionRemoved: (amount: string) => `Opção de compra (${amount}) removida`,
    /** What a heal changed, in the place of its values: `count` is how many injuries the player had. */
    healed: (count: number) => (count === 1 ? "1 lesão curada" : `${format(count)} lesões curadas`),
    /** The same for lifting bans: `count` is how many bans the player had. */
    lifted: (count: number) => (count === 1 ? "1 suspensão cancelada" : `${format(count)} suspensões canceladas`),
    /** What keeping a player from retiring changed: the date he was to retire on, or none when only his traits changed. */
    keptPlaying: (date: string | null) => (date === null ? "Continuará a jogar" : `Reforma em ${date} impedida`),
    /** The line beside the title; `undone` of the `total` changes were undone. */
    count: (total: number, undone: number) => {
      const count = changeCount(total);
      return undone === 0 ? count : `${count} · ${undone === 1 ? "1 desfeita" : `${undone} desfeitas`}`;
    },
    empty: "Nenhuma alteração ainda. Abra um jogador, um funcionário ou um clube e escolha Editar, ou use Edição em massa numa lista.",
    columns: {
      time: "Hora",
      /** The player, member of staff or club the change was made to. */
      name: "Nome",
      field: "Campo",
      before: "Antes",
      after: "Depois",
      lasts: "Duração",
      status: "Estado",
    },
    /** The small tag after a name. */
    kinds: {
      player: "Jogador",
      staff: "Funcionário",
      club: "Clube",
      nationalTeam: "Seleção",
      competition: "Competição",
    } satisfies Record<EditEntity, string>,
    /** Hover text of a change of an attribute: the values as stored; `change` is from `valueChange`. */
    stored: (change: string) => `armazenado ${change}`,
    undone: (time: string) => `Desfeita às ${time}`,
    undo: "Desfazer",
    /** Hover text of Undo; `label` is the field's name. */
    undoTitle: (label: string) => `Grava de volta no jogo o valor antigo de ${label}`,
    /** The small tag after the fields a mass edit changed: a mass edit is one row of the list. */
    batch: "Edição em massa",
    /** Under those fields: how many changes the mass edit made, and how many of them are not undone. */
    batchCount: (total: number, remaining: number) =>
      remaining === 0
        ? `${changeCount(total)} · todas desfeitas`
        : `${changeCount(total)} · ${format(remaining)} não desfeitas`,
    /** Opens the list of the changes of a mass edit under its row, and closes it again. */
    showChanges: "Mostrar alterações",
    hideChanges: "Ocultar alterações",
    /** Undoes the whole mass edit. */
    undoBatch: "Desfazer edição em massa",
    /** Hover text of Undo mass edit; `remaining` is how many of its changes are not undone yet. */
    undoBatchTitle: (remaining: number) =>
      `Grava de volta no jogo os valores antigos desta edição em massa (${format(remaining)} ainda em vigor)`,

    // Pages: the list, and the changes of a mass edit that is open, are shown a page at a time.
    /** The names of the two groups of buttons for assistive technology. */
    pages: "Páginas da lista",
    batchPages: "Páginas das alterações desta edição em massa",
    previous: "Anterior",
    next: "Próxima",
    /** Between the buttons: the rows on show and how many there are, e.g. "101–200 of 450". */
    range: (first: number, last: number, total: number) => `${format(first)}–${format(last)} de ${format(total)}`,

    // Search and filters
    /** The search box: what it looks through. Its name for assistive technology is the same. */
    searchPlaceholder: "Pesquisar alterações por nome, UID, campo, clube ou nota",
    /** The name of the three buttons that choose which sessions' changes are listed, for assistive technology. */
    sessionGroup: "Sessão",
    sessions: { all: "Todas", this: "Esta sessão", earlier: "Sessões anteriores" } satisfies Record<SessionChoice, string>,
    /** The check boxes: only changes still in place, and only earlier ones the game did not hold; their hover text. */
    notUndone: "Não desfeitas",
    notUndoneTitle: "Só as alterações que ainda estão em vigor",
    notInGameFilterTitle: "Só as alterações anteriores que o jogo não tinha na última leitura dos dados",
    /** Takes the search text and every choice away. */
    clearFilter: "Limpar filtro",
    /** The line beside the title while a search or a filter is on: `matching` of the `total` changes, `undone` of those undone. */
    filteredCount: (matching: number, total: number, undone: number) => {
      const count = `${format(matching)} de ${changeCount(total)}`;
      return undone === 0 ? count : `${count} · ${undone === 1 ? "1 desfeita" : `${format(undone)} desfeitas`}`;
    },
    /** Under a mass edit while a search or a filter is on: how many of its changes they leave. */
    batchMatching: (matching: number, total: number) => `${format(matching)} de ${format(total)} correspondem`,
    /** In the place of the list when the search and the filters leave no change. */
    noMatches: "Nenhuma alteração corresponde à pesquisa e aos filtros.",

    lasting: { save: "No jogo gravado", season: "Esta época", open: "Com a aplicação aberta" },
    lastingTitle: {
      save: "Fica quando o jogo grava.",
      season: "Até o jogo preparar a época seguinte.",
      open: "O jogo repõe o seu valor ao carregar o jogo gravado; a aplicação volta a escrevê-lo enquanto está ligada.",
    },
    addNote: "Adicionar nota",
    editNote: "Editar a nota",
    pickAll: "Selecionar todas as alterações mostradas",
    pickChange: "Selecionar esta alteração",
    picked: (count: number) => (count === 1 ? "1 selecionada" : `${format(count)} selecionadas`),
    undoPicked: "Desfazer selecionadas",
    clearPicked: "Limpar",
    redo: "Refazer",
    redoTitle: "Volta a escrever o valor, como uma nova alteração.",
    mark: "Marca",
    markPlaceholder: "Nome da marca",
    addMark: "Adicionar",
    saveTemplate: "Guardar como modelo",
    saveTemplateTitle: (menu: string) => `Guarda estes valores para os escrever noutros, a partir de ${menu} num perfil.`,
    templatePlaceholder: "Nome do modelo",
    saveTemplateButton: "Guardar",
    templateSaved: (name: string) => `Guardado como "${name}"`,
    markSince: (count: number) => `${changeCount(count)} desde então`,
    undoSince: "Desfazer desde aqui",
    undoSinceTitle: "Desfaz o que o editor escreveu desde esta marca. O que o jogo fez desde então fica.",
    removeMark: "Remover a marca",
    undoUntilLoad: "É possível desfazer até o jogo carregar um jogo gravado ou a aplicação fechar.",
    undoUntilMove: "É possível desfazer até o jogo fazer a operação, no dia seguinte.",
  },

  /** Exporting players or clubs to a file: the button in the toolbar of the player and club lists and its dialog. */
  export: {
    button: "Exportar",
    buttonTitle: {
      player: "Grava os jogadores mostrados na lista num ficheiro CSV ou JSON",
      staff: "Grava os funcionários mostrados na lista num ficheiro CSV ou JSON",
      club: "Grava os clubes mostrados na lista num ficheiro CSV ou JSON",
    } satisfies Record<ExportEntity, string>,
    title: { player: "Exportar jogadores", staff: "Exportar funcionários", club: "Exportar clubes" } satisfies Record<
      ExportEntity,
      string
    >,
    /** What the export covers: everything the list's search and filters select, in its order. */
    scope: (entity: ExportEntity, count: number) =>
      count === 0
        ? `Nenhum ${({ player: "jogador", staff: "funcionário", club: "clube" } as const)[entity]} corresponde à pesquisa e aos filtros.`
        : `${entityCount[entity](count)}: o que a pesquisa e os filtros da lista selecionam, na ordem dela.`,
    formatLabel: "Formato",
    formats: {
      csv: "CSV, separado por vírgulas",
      csvSemicolon: "CSV, separado por ponto e vírgula",
      json: "JSON",
    } satisfies Record<ExportFormat, string>,
    formatHints: {
      csv: "Para a maioria das folhas de cálculo e scripts",
      csvSemicolon: "Para o Excel em que os decimais são escritos com vírgula, como em português, espanhol ou alemão",
      json: {
        player: "Para scripts: posições, atributos e personalidade como objetos próprios",
        staff: "Para scripts: atributos, personalidade e contrato como objetos próprios",
        club: "Para scripts: adeptos, instalações, estádio e finanças como objetos próprios",
      } satisfies Record<ExportEntity, string>,
    },
    contents: {
      player:
        "Capacidades, posições e avaliações de posição de cada jogador, atributos na escala de 1 a 20 (inclusive os ocultos), " +
        "personalidade, reputação, jogos pela seleção e contrato com as cláusulas, com a data do jogo. O dinheiro está em " +
        "libras, como o jogo guarda. Também o clube e o respetivo UID, se é uma jogadora ou um jogador gerado e, " +
        "para quem está emprestado, o clube a que pertence e o último dia do empréstimo. Nada muda no jogo.",
      staff:
        "Função e empregador de cada funcionário, capacidades, atributos na escala de 1 a 20, personalidade, reputação " +
        "e contrato (salário e datas), com a data do jogo. O dinheiro está em libras, como o jogo guarda. Nada " +
        "muda no jogo.",
      club:
        "País, liga, reputação, ano de fundação, bilhetes anuais, seguidores nas redes sociais, perfil e traços dos " +
        "adeptos, " +
        "instalações, estádio e finanças de cada clube: saldo, orçamento de transferências, gasto semanal com salários e orçamento salarial, e preço " +
        "do bilhete, com a data do jogo. O FM guarda finanças apenas dos clubes das ligas que estão a ser jogadas. O dinheiro está em " +
        "libras, como o jogo guarda. Nada muda no jogo.",
    } satisfies Record<ExportEntity, string>,
    export: "Exportar",
    exporting: "A exportar…",
    /** After the export: what was written, and where. */
    done: (entity: ExportEntity, count: number, file: string) => `Exportado: ${entityCount[entity](count)} em ${file}`,
    folder: (folder: string) => `em ${folder}`,
    skipped: (entity: ExportEntity, count: number) => {
      const changedWord = count === 1 ? "mudou" : "mudaram";
      return (
        `${entityCount[entity](count)} ${changedWord} no jogo durante a leitura e ` +
        `${count === 1 ? "ficou" : "ficaram"} de fora.`
      );
    },
    open: "Abrir",
    openTitle: "Abre o ficheiro na app com que o sistema o abre",
    show: "Mostrar na pasta",
    showTitle: "Mostra o ficheiro na pasta dele",
    close: "Fechar",

    /** The export of "My club": the players of the shown team, or of all of the club's teams. */
    squad: {
      buttonTitle: "Grava os jogadores do clube num ficheiro CSV ou JSON",
      choiceLabel: "Equipas",
      allTeams: "Todas as equipas do clube",
      teamScope: (count: number) =>
        count === 0
          ? "Esta equipa não tem jogadores."
          : `${entityCount.player(count)}: todos os da equipa mostrada, os melhores primeiro.`,
      allScope: (count: number) =>
        count === 0
          ? "As equipas do clube não têm jogadores."
          : `${entityCount.player(count)}: todos os das equipas do clube, cada um uma vez, os melhores primeiro.`,
    },

    /** The export of the Changes view: a CSV file of the changes its search and filters show. */
    changes: {
      buttonTitle: "Grava as alterações mostradas na lista num ficheiro CSV",
      title: "Exportar alterações",
      /** What the export covers: everything the list's search and filters select, or, with none on, the whole history. */
      scope: (count: number, filtering: boolean) =>
        count === 0
          ? "Nenhuma alteração corresponde à pesquisa e aos filtros."
          : filtering
            ? `${changeCount(count)}: o que a pesquisa e os filtros selecionam, mais recentes primeiro.`
            : `${changeCount(count)}: todo o histórico desta carreira, mais recentes primeiro.`,
      contents:
        "Hora de cada alteração (local, com o desvio em relação ao UTC), nome e UID, o campo, os valores antigo e novo como " +
        "o jogo os guarda e como aparecem aqui, o que a lista diz sob eles, a edição em massa de que fez parte, quando " +
        "foi desfeita e se é de uma sessão anterior e está no jogo. Nada muda no jogo.",
      done: (count: number, file: string) => `Exportado: ${changeCount(count)} em ${file}`,
    },
  },

  /** Mass editing: the button in the toolbar of a list and the dialog it opens. */
  massEdit: {
    /** The button in the toolbar of the player, staff and club lists. */
    button: "Edição em massa",
    buttonTitle: "Altera valores de tudo o que a lista mostra, com uma antevisão antes",
    title: {
      player: "Edição em massa de jogadores",
      staff: "Edição em massa de funcionários",
      club: "Edição em massa de clubes",
    } satisfies Record<Entity, string>,

    // What it applies to
    /** `total` is the list's: the search and the filters of the list select them. */
    scope: (entity: Entity, total: number) =>
      `${entityCount[entity](total)} mostrados agora na lista (pesquisa e filtros)`,
    /** After the scope, when the list shows only the first `shown` rows of its `total`. */
    scopeAll: (shown: number) => `São todas as correspondências, não só as ${format(shown)} primeiras linhas no ecrã.`,
    scopeClub: (entity: Entity, total: number, club: string) => `${entityCount[entity](total)} do clube ${club}`,
    scopeNone: (entity: Entity) =>
      `Não há ${entityNouns[entity]} que correspondam à pesquisa e aos filtros, por isso não há nada a alterar.`,
    /** `limit` is the most one mass edit takes. */
    scopeTooMany: (entity: Entity, total: number, limit: number) =>
      `${entityCount[entity](total)} mostrados na lista são mais do que uma edição em massa aceita (${format(limit)}). ` +
      "Restrinja antes a pesquisa ou os filtros.",
    loadingFields: "A ler os campos…",
    fieldsFailed: (reason: string) => `Não foi possível ler os campos: ${reason}`,
    applyTo: "Aplicar a",
    targetPicked: (count) => `As linhas selecionadas (${format(count)})`,
    targetView: (count) => `As linhas visíveis (${format(count)})`,
    targetAll: (count) => `Todas as correspondências (${format(count)})`,
    scopePicked: (entity, total) => `Selecionados na lista: ${entityCount[entity](total)}`,
    scopeView: (entity, total) => `Visíveis na lista: ${entityCount[entity](total)}`,

    // The fields to change
    /** The groups of the field select, in the order the dialog lists them. */
    groups: {
      ability: "Capacidade",
      technical: "Atributos técnicos",
      mental: "Atributos mentais",
      physical: "Atributos físicos",
      goalkeeping: "Atributos de guarda-redes",
      hidden: "Atributos ocultos",
      feet: "Pés",
      coaching: "Atributos de treino",
      knowledge: "Atributos de conhecimento",
      medical: "Atributos médicos",
      positions: "Posições",
      personality: "Personalidade",
      reputation: "Reputação",
      international: "Seleção",
      contract: "Contrato",
      facilities: "Instalações",
      finances: "Finanças",
      stadium: "Estádio",
      traits: "Traços",
      /** A player's energy, match sharpness and morale: the Medical group of his profile. */
      health: "Médico",
      /** Whatever the other groups do not have, e.g. a player's height. */
      other: "Outros",
    },
    fieldsLabel: "Campos a alterar",
    /** The name of a row of the dialog for assistive technology; `position` counts from 1. */
    row: (position: number) => `Alteração ${position}`,
    field: "Campo",
    operation: "Operação",
    operations: { set: "Definir como", add: "Somar", scale: "Escalar para %", addYears: "Somar anos" } satisfies Record<
      MassOperationKind["op"],
      string
    >,
    /** The name of the value input, by operation. */
    values: { set: "Valor", add: "Quantia", scale: "Percentagem", addYears: "Anos" } satisfies Record<
      MassOperationKind["op"],
      string
    >,
    /** Hover text of the amount of an Add. */
    addTitle: "Somada a cada valor como mostrado; um número negativo subtrai",
    /** The same for a percentage: the amount is in percentage points, not a percent of the value (that is Scale). */
    addPointsTitle: "Pontos percentuais somados a cada valor (70% mais 10 dá 80%); um número negativo subtrai",
    /** The hint in an empty value input: what it takes. */
    rangeHint: (min: number, max: number) => `${format(min)}–${format(max)}`,
    /** The same for an amount, which may be negative: up to `max` either way. */
    amountHint: (max: number) => `±${format(max)}`,
    /** After the input of a Scale: the number is a percent of the value the game has now. */
    ofCurrent: "% do atual",
    percentTitle: "Uma percentagem do valor atual: 100 mantém, 110 aumenta em um décimo, 50 reduz pela metade",
    /** Hover text of the years of an Add years, and the word after its input. */
    addYearsTitle: "Anos somados a cada data; um número negativo recua a data, e 29 de fevereiro pode passar a 28",
    years: "anos",
    /** Hover text of an amount that cannot be applied; `min` and `max` are what it takes. */
    invalidAdd: (min: number, max: number) => `Introduza um número inteiro de ${format(min)} a ${format(max)}`,
    invalidPercent: (min: number, max: number) => `Introduza uma percentagem inteira de ${min} a ${max}`,
    invalidYears: (min: number, max: number) => `Introduza um número inteiro de anos de ${format(min)} a ${format(max)}`,
    /** A date cannot be added to or scaled, only set or moved by years; and nothing else is moved by years. */
    dateSetOnly: "Uma data só pode ser definida ou movida em anos",
    yearsDateOnly: "Só uma data pode ser movida em anos",
    addField: "Adicionar um campo",
    /** Hover text of Add a field when the rows are full; `max` is how many fields one mass edit changes. */
    addFieldFull: (max: number) => `Uma edição em massa altera até ${max} campos`,
    remove: "Remover este campo",
    /** Hover text of Remove on the only row. */
    removeLast: "Uma edição em massa precisa de pelo menos um campo",

    // The preview
    preview: "Antevisão",
    previewing: "A gerar antevisão…",
    /** Beside Preview while it cannot be pressed. */
    previewBlocked: "Preencha todos os campos com um valor válido para ver a antevisão",
    /** "312 changes for 140 of 237 players · 97 already have these values · 12 values left alone". */
    summary: (entity: Entity, preview: MassPreview) =>
      [
        preview.changes === 0
          ? "Nenhuma alteração"
          : `${changeCount(preview.changes)} para ${format(preview.targets - preview.unchanged)} de ` +
            entityCount[entity](preview.targets),
        preview.unchanged > 0 &&
          (preview.unchanged === 1
            ? "1 já tem estes valores"
            : `${format(preview.unchanged)} já têm estes valores`),
        preview.skippedCount > 0 && valuesLeftAlone(preview.skippedCount),
      ]
        .filter(Boolean)
        .join(" · "),
    tableLabel: "Alterações que a edição em massa faria",
    columns: { name: "Nome", field: "Campo", change: "Alteração", reason: "Motivo" },
    /** Under a table or a list that shows only the first rows; `count` is how many more there are. */
    more: (count: number) => `e mais ${format(count)}`,
    /** The line that opens the list of the values left alone. */
    skippedHeading: valuesLeftAlone,
    skippedLabel: "Valores que a edição em massa mantém",

    // Apply and undo
    apply: "Aplicar",
    applying: "A aplicar…",
    /** Hover text of Apply; `changes` is how many values it writes. */
    applyTitle: (changes: number) => `Grava no jogo: ${changeCount(changes)}`,
    applyFirst: "Veja antes a antevisão da edição em massa",
    applyNothing: "A antevisão não tem alterações para gravar",
    /** Nothing changes in the game until Apply. */
    hint: "Nada muda no jogo até aplicar.",
    applied: (count: number) => (count === 0 ? "Nenhuma alteração foi gravada" : `Aplicado: ${changeCount(count)}`),
    /** A change the game refused: who, which field (see `fieldLabel`) and the game's answer. */
    failure: (name: string, label: string, reason: string) => `${name} · ${label}: ${reason}`,
    undo: "Desfazer esta edição em massa",
    undoing: "A desfazer…",
    undoTitle: "Grava de volta no jogo os valores antigos desta edição em massa",
    undone: (count: number) => (count === 0 ? "Nada foi desfeito" : `Desfeito: ${changeCount(count)}`),
    /** A change an undo could not take back: `who` names the person and the field, or the change by its number. */
    undoFailure: (who: string, reason: string) => `${who}: ${reason}`,
    changeNumber: (id: number) => `Alteração ${id}`,
    close: "Fechar",
  },

  /** Comparing players: the button in a player's profile, the tray under the player list and the dialog. */
  comparison: {
    /** The button in the header of a player's profile. */
    compare: "Comparar",
    /** Hover text of that button while the player is not in the comparison, and while they are. */
    add: "Adicionar à comparação",
    remove: "Remover da comparação",
    /** Hover text of the button while the comparison is full and cannot take this player; `max` is its size. */
    full: (max: number) => `Uma comparação aceita até ${max} jogadores. Remova um para adicionar este jogador.`,

    // The tray under the player list
    trayLabel: "Jogadores para comparar",
    /** The name and hover text of the × on a player's chip. */
    removePlayer: (name: string) => `Remover da comparação: ${name}`,
    clear: "Limpar",
    /** The button that opens the dialog; `count` is how many players are picked. */
    open: (count: number) => `Comparar (${count})`,

    // The dialog
    title: "Comparação",
    /** Under the title: what the highlight in the table means. */
    hint: "O melhor valor de cada linha fica destacado: o mais alto, ou o mais baixo onde menor é melhor.",
    /** What the dialog says when fewer than two players are picked. */
    tooFew: "Adicione pelo menos dois jogadores para compará-los.",
    pick: "Escolha com quem comparar",
    pickHint: (max) => `Procure um jogador e escolha-o. Até ${max} jogadores são comparados lado a lado.`,
    loading: "A carregar os jogadores…",
    tableLabel: "Valores dos jogadores comparados",
    /** Said after the highlighted value of a row, for assistive technology. */
    highest: "mais alto",
    lowest: "mais baixo",
    /** The heading of the rows with the positions, height, reputation and contract. */
    profile: "Perfil",
    close: "Fechar",
  },

  /**
   * Moving a player to another club, or swapping him with a player of another club: the button in his profile and the
   * dialog it opens.
   */
  move: {
    button: "Transferir",
    buttonTitle: "Transfere este jogador para outro clube no jogo, com valor, se quiser",

    // The dialog
    title: "Transferir",
    from: "De",
    to: "Para",

    modeLabel: "Transferir, emprestar, mover agora ou trocar",
    modeArrange: "Transferir",
    modeMove: "Mover agora",
    modeSwap: "Trocar com um jogador",
    arrangeNote:
      "O jogo faz a transferência no dia seguinte, como faz as dele: o histórico do jogador mantém os jogos desta época " +
      "pelo clube antigo, lista o novo clube com o valor, e o jogo paga o valor.",
    moveNote:
      "O editor move-o de imediato. O histórico do jogo não regista isso: esta época aparece no novo clube, " +
      "sem valor.",
    arrangeUnavailable:
      "Esta versão do jogo, ou este sistema, não deixa o editor agendar uma transferência para o jogo fazer: " +
      "“Mover agora” move-o de imediato.",

    // A transfer the game makes the next day
    arrangeChecking: "A verificar a transferência… à primeira vez, encontrar as transferências do jogo demora alguns segundos.",
    movesOn: (date: string) => `O jogo faz a transferência em ${date}`,
    sellOn: "Percentagem da Próxima Transferência",
    sellOnTip: "O clube que o vende recebe esta parte da verba quando o jogador voltar a ser vendido.",
    sellOnSummary: (percent: number) => `${percent}% da próxima transferência`,
    sellOnInvalid: "Introduza uma percentagem entre 1 e 50.",
    profitShare: "Percentagem do Lucro da Próxima Transferência",
    profitShareTip: "Se a próxima transferência render mais do que a atual, o clube vendedor recebe esta parte da diferença.",
    profitShareSummary: (percent: number) => `${percent}% do lucro da próxima transferência`,
    profitShareInvalid: "Introduza uma percentagem do lucro entre 1 e 50.",
    oneShare: "O jogo paga apenas uma das duas percentagens: esvazie a outra para usar esta.",
    arrangeFee: (amount: string) => `Valor ${amount}, pago pelo jogo no dia`,
    arrangeContract: (wage: string, expires: string) => `Contrato: ${wage}, até ${expires}`,
    arrangeDoes: [
      "Combinado agora: o jogo faz a transferência quando chegar ao dia seguinte",
      "O histórico dele mantém os jogos desta época pelo clube antigo e lista o novo clube com o valor",
      "O jogo paga o valor no dia, como paga as próprias transferências",
      "Contrato com o novo clube a partir desse dia; salário e fim do contrato só mudam se definir novos",
      "Listado em Alterações, onde um desfazer cancela a transferência até ao dia",
    ],
    arrangeButton: "Agendar transferência",

    // A loan the game makes the next day
    modeLoan: "Empréstimo",
    loanNote: "O jogo faz o empréstimo no dia seguinte, como faz os dele; depois dele, o jogador regressa ao seu clube.",
    loanChecking: "A verificar o empréstimo…",
    loanOn: (date: string) => `O jogo faz o empréstimo em ${date}`,
    loanUntil: (date: string) => `O empréstimo dura até ${date}`,
    loanWage: (money: string, share: number) => `O clube paga ${money} (${format(share)}% do salário dele)`,
    loanMonthlyFee: (money: string) => `Taxa mensal ${money}`,
    loanOption: (money: string) => `Opção de compra por ${money}`,
    loanThirdClub: (club: string, date: string) =>
      `Saiu do ${club} a ${date}. Se jogou por eles nesta época, o jogo pode cancelar numa janela um empréstimo a um terceiro clube; o regresso ao ${club} é aceite.`,
    loanDoes: [
      "Combinado agora: o jogo faz o empréstimo quando chegar ao dia seguinte",
      "O histórico dele lista o empréstimo, e ele regressa ao próprio clube no dia a seguir ao último dia",
      "O clube paga a parte dele no salário e a taxa mensal, se definir uma",
      "Com opção, o clube que o recebe pode contratá-lo pelo valor dela quando o empréstimo terminar",
    ],
    loanDoesHeading: "O que o empréstimo faz",
    loanHint: "Nada muda no jogo até clicar em Agendar empréstimo.",
    loanButton: "Agendar empréstimo",
    loanLastDay: "Último dia do empréstimo",
    loanLastDayHint: "No dia seguinte ele regressa ao próprio clube",
    loanShare: "Parte do salário paga",
    loanShareHint: "O que o clube que o recebe paga; o clube dele paga o resto",
    loanShareInvalid: "Introduza um número inteiro de 0 a 100",
    loanMonthly: "Taxa mensal",
    loanOptionFee: "Opção de compra",
    loanOptionFeeHint: "O clube que o recebe pode contratá-lo por este valor quando o empréstimo terminar; vazio para nenhuma",

    // Choosing the club
    searchLabel: "Pesquisar o clube para onde transferir",
    resultsLabel: "Clubes encontrados",
    searching: "A pesquisar clubes…",
    searchFailed: (reason: string) => `Não foi possível pesquisar os clubes: ${reason}`,
    more: (count: number) => `e mais ${format(count)}; escreva para refinar a pesquisa`,
    change: "Escolher outro clube",

    // The fee
    feeHeading: "Valor",
    fee: "Valor da transferência",
    feeHint: "Deixe vazio para uma transferência gratuita",
    feeInvalid: (max: string) => `Introduza um valor inteiro, de 0 a ${max}`,
    pays: (club: string, fee: string, balance: string, budget: string | null) =>
      `${club} paga ${fee}: saldo ${balance}${budget === null ? "" : `, orçamento de transferências ${budget}`}`,
    receives: (club: string, fee: string, balance: string) => `${club} recebe ${fee}: saldo ${balance}`,
    noFinances: (club: string) => `${club} não tem finanças no jogo: o dinheiro dele continua como está`,

    // The contract
    wageInvalid: "Introduza um valor inteiro, 0 ou mais",
    expiresInvalid: "Introduza uma data",

    // What the dialog says about the move itself
    chooseClub: "Escolha o clube para onde transferir o jogador.",
    fixTerms: "Corrija antes o valor ou os dados do contrato.",
    checking: "A verificar a transferência…",
    route: (from: string, to: string) => `${from} → ${to}`,
    doesHeading: "O que a transferência faz",
    does: [
      "Entra na equipa principal do novo clube",
      "Contrato a partir da data do jogo; número da camisola removido",
      "Sai das listas de transferências e de empréstimos",
      "Salário e fim do contrato só mudam se você definir novos",
      "O valor sai do saldo e do orçamento de transferências do clube comprador e entra no saldo do clube vendedor",
      "Qualquer braçadeira de capitão no clube antigo fica vaga",
      "O histórico de transferências do jogo ainda não a regista",
      "Listado em Alterações, onde um desfazer cancela a transferência e o valor",
    ],

    // A club whose squad list is full
    noRoom: (club: string) => `${club} não tem vaga no plantel.`,
    noRoomInfoLabel: "Porquê?",
    noRoomInfo:
      "O editor aumenta uma lista de plantel cheia quando consegue, mas não consegue aumentar esta: um jogador tem de " +
      "sair para abrir vaga.",
    noRoomNeed: (player: string, club: string) => `Para ${player} entrar, um jogador tem de sair de ${club}.`,
    releaseChoice: "Dispensar:",
    releasePickLabel: "Jogador a dispensar",
    releaseOutcome: "→ fica sem clube",
    injuredTag: "lesionado",
    captainTag: "capitão",
    swapChoice: "Fazer uma troca:",
    swapChoiceOutcome: (club: string) => `este jogador vai para ${club}`,
    moveAndRelease: (name: string) => `Transferir e dispensar ${name}`,
    makeRoomDoes: [
      "Entra na equipa principal do novo clube, no lugar do jogador dispensado",
      "O jogador dispensado sai de todas as equipas desse clube e o contrato dele termina: fica sem clube",
      "Contrato a partir da data do jogo; número da camisola removido",
      "Sai das listas de transferências e de empréstimos",
      "Salário e fim do contrato só mudam se você definir novos",
      "O valor sai do saldo e do orçamento de transferências do clube comprador e entra no saldo do clube vendedor",
      "Qualquer braçadeira de capitão que um deles tinha no clube que deixa fica vaga",
      "O histórico de transferências do jogo ainda não a regista",
      "Listado em Alterações como uma única alteração, onde um desfazer cancela a transferência, a dispensa e o valor",
    ],

    // Swapping with a player of the club instead
    swapTitle: "Trocar com um jogador",
    swapWith: "Trocar com",
    playerSearchLabel: "Pesquisar o jogador para trocar",
    playerSearch: "Pesquisar jogadores deste clube pelo nome",
    playersLabel: "Jogadores encontrados",
    playersSearching: "A pesquisar jogadores…",
    playersSearchFailed: (reason: string) => `Não foi possível pesquisar os jogadores: ${reason}`,
    playersEmpty: (query: string) =>
      query === "" ? "Este clube não tem jogadores." : `Nenhum jogador deste clube corresponde a “${query}”.`,
    changePlayer: "Escolher outro jogador",

    // What the dialog says about the swap
    swapContract: "Cada jogador mantém o próprio contrato; salários e fins de contrato não mudam.",
    // Moving a member of staff
    staffButtonTitle: "Move este funcionário para outro clube no jogo",
    staffChooseClub: "Escolha o clube para onde mover este funcionário.",
    staffContract: "Mantém a função, o salário e o fim do contrato; o contrato começa na data do jogo.",
    staffJob: "Função",
    staffJobChoose: "Escolha uma função…",
    staffJobKept: (job: string) => `${job} (mantém)`,
    staffNewJob: "Assume a nova função e mantém o salário e o fim do contrato; o contrato começa na data do jogo.",
    staffDoes: [
      "Entra no novo clube onde fica a função: no departamento médico, de treino ou de observação, ou como diretor " +
        "desportivo ou treinador, o que um clube que já tem um não aceita",
      "Mesmo salário e fim de contrato; o contrato começa na data do jogo",
      "Um treinador que deixa uma equipa deixa a vaga aberta, para o clube preencher; a direção fica a cargo do jogo",
      "Listado em Alterações, onde pode ser desfeito",
    ],
    // Signing a member of staff who has no club
    staffSignButtonTitle: "Contrata este funcionário, que está sem clube, para um clube no jogo",
    staffSignTitle: "Contratar um funcionário",
    staffSignChooseClub: "Escolha o clube para o qual contratá-lo.",
    staffSignChooseJob: "Escolha a função que a pessoa assume no clube.",
    staffSignTerms:
      "Deixe vazio para usar o salário do funcionário do clube cuja função é mais parecida com a dela e um contrato até " +
      "o fim da próxima época.",
    staffSignRoute: (to: string) => `Sem clube → ${to}`,
    staffSignContract: (wage: string, expires: string) => `Novo contrato: ${wage} até ${expires}`,
    staffSignDoes: [
      "Entra no clube onde fica a função: no departamento, que é ampliado se estiver cheio, ou como diretor desportivo ou " +
        "treinador, quando não há um",
      "Um novo contrato a partir da data do jogo, num dos espaços livres de contrato do próprio jogo, como o jogo faz",
      "Modelado no contrato do funcionário do clube com a mesma função (senão do mesmo departamento, senão qualquer um) " +
        "mais próximo da capacidade dela",
      "O salário e o fim de contrato que definir, ou o salário daquele contrato e o fim da próxima época; sem cláusulas nem bónus",
      "Listado em Alterações, onde um desfazer cancela tudo",
    ],
    swapChooseClub: "Escolha o clube do jogador para trocar.",
    swapChoosePlayer: "Escolha o jogador para trocar.",
    swapChecking: "A verificar a troca…",
    swapRoute: (player: string, from: string, to: string, other: string) =>
      `${player}: ${from} → ${to}\n${other}: ${to} → ${from}`,
    swapDoesHeading: "O que a troca faz",
    swapDoes: [
      "Cada um entra na equipa principal do clube do outro",
      "Contratos a partir da data do jogo; números de camisola removidos",
      "Ambos saem das listas de transferências e de empréstimos",
      "Qualquer braçadeira de capitão nos clubes antigos fica vaga",
      "Nenhum valor é pago; o histórico de carreira não é atualizado",
      "Listado em Alterações como uma única alteração, que desfaz as duas transferências",
    ],

    // Signing a free agent
    signButtonTitle: "Contrata este jogador, que está sem clube, para um clube no jogo",
    signTitle: "Contratar um jogador sem clube",
    signChooseClub: "Escolha o clube para o qual contratar o jogador.",
    signChecking: "A verificar a contratação…",
    signTerms:
      "Deixe vazio para usar o salário do jogador do clube mais próximo da capacidade dele e um contrato até o fim da " +
      "próxima época.",
    signRoute: (to: string) => `Sem clube → ${to}`,
    signContract: (wage: string, expires: string, status: string) =>
      `Novo contrato: ${wage} até ${expires}, ${status}`,
    signDoesHeading: "O que a contratação faz",
    signDoes: [
      "Entra na equipa principal do clube; uma lista de plantel cheia é ampliada",
      "Um novo contrato a partir da data do jogo, num dos espaços livres de contrato do próprio jogo, como o jogo faz",
      "Modelado no contrato do jogador do clube mais próximo da capacidade dele: o mesmo tipo de contrato e estatuto no plantel",
      "O salário e o fim de contrato que definir, ou o salário daquele jogador e o fim da próxima época",
      "Sem número de camisola, bónus de lealdade, cláusulas ou bónus",
      "O histórico de transferências do jogo ainda não a regista",
      "Listado em Alterações, onde um desfazer cancela tudo",
    ],
    signHint: "Nada muda no jogo até clicar em Contratar.",
    sign: "Contratar",
    signing: "A contratar…",

    // The foot
    hint: "Nada muda no jogo até clicar em Transferir.",
    arrangeHint: "Nada muda no jogo até clicar em Agendar transferência.",
    moveNowHint: "Nada muda no jogo até clicar em Mover agora.",
    move: "Transferir",
    moving: "A transferir…",
    cancel: "Cancelar",
    swapHint: "Nada muda no jogo até clicar em Trocar.",
    swap: "Trocar",
    swapping: "A trocar…",
  },

  /**
   * A player's ties to nations and clubs: their secondary nationalities, and the nations and clubs they were trained
   * in, which decide whether they count as homegrown under a competition's rules. The group in the profile and its
   * dialog.
   */
  ties: {
    heading: "Nacionalidade e formação no país",
    nationalities: "Nacionalidades secundárias",
    trainedInNation: "Formado no país",
    trainedAtClub: "Formado no clube",
    workPermit: "Sem necessidade de permissão de trabalho em",
    none: "Nenhuma",
    rules: {
      1: "Formado no país 15-21",
      2: "Formado no país 0-21",
      5: "Formado no país 15-21 (exceto empréstimos)",
      10: "Formado no país 0-19 (1 ano)",
    } as Readonly<Record<number, string>>,
    rule: (code: number) => `Regra de formação ${format(code)}`,

    change: "Alterar",
    changeTitle: "Altera as nacionalidades secundárias e a condição de formado no país deste jogador, no jogo",
    title: "Nacionalidade e formação no país",
    hint: "Cada alteração é gravada no jogo de imediato e listada em Alterações, onde pode ser desfeita.",
    full:
      "O jogo deixou a lista deste jogador do tamanho exato do que ela guarda: uma nacionalidade ou uma formação pode ser " +
      "alterada ou removida, mas não adicionada.",
    nationOf: (name: string) => `País no lugar de ${name}`,
    ruleOf: (name: string) => `Regra de formação para ${name}`,
    remove: "Remover",
    removeTitle: (name: string) => `Remover ${name}`,
    addNationality: "Adicionar uma nacionalidade…",
    addNation: "Adicionar um país…",
    addPermit: "Adicionar um país sem necessidade de permissão…",
    daysLeft: (days: number) => `${format(days)} dias restantes`,
    permitInfoLabel: "O que isso faz?",
    permitInfo:
      "O jogo deixa jogadores da União Europeia que estavam na Inglaterra ou na Escócia antes do Brexit jogarem lá sem " +
      "permissão de trabalho, por um número de dias. Um jogador com isso também não precisa de permissão para jogar nesse país, " +
      "pelo número de dias que os dados dele ainda têm (dez anos onde ninguém no jogo gravado tem).",
    newRule: "Regra de formação do novo país",
    add: "Adicionar",
    changeClub: "Trocar clube",
    changeClubTitle: (name: string) => `Faz com que seja formado noutro clube em vez de ${name}`,
    clubInsteadOf: (name: string) => `Clube no lugar de ${name}`,
    addClub: "Adicionar um clube…",
    addClubTitle: "Faz com que seja formado em mais um clube",
    newClub: "Novo clube",
    pickAnother: "Escolher outro",
    newClubRule: "Regra de formação do novo clube",
    cancel: "Cancelar",
    working: "A gravar no jogo…",
    close: "Fechar",
  },

  /** Changing a contract's bonuses and clauses: the button under them in the profile, and the dialog it opens. */
  clauses: {
    change: "Alterar",
    changeTitle: "Altera os bónus e as cláusulas deste jogador, no jogo",
    title: "Bónus e cláusulas",
    hint: "Cada alteração é gravada no jogo de imediato e listada em Alterações, onde pode ser desfeita.",
    full:
      "O jogo deixou a lista deste contrato do tamanho exato do que ela guarda: um bónus ou uma cláusula pode ser alterado ou " +
      "removido, mas uma cláusula de rescisão não pode ser adicionada.",
    amountOf: (name: string) => `Valor de ${name}`,
    conditionOf: (name: string) => `Condição de ${name}`,
    save: "Guardar",
    remove: "Remover",
    removeTitle: (name: string) => `Remover ${name}`,
    addRelease: "Adicionar uma cláusula de rescisão",
    releaseAmount: "Valor da nova cláusula de rescisão",
    add: "Adicionar",
    outOfRange: (max: string) => `Introduza um número inteiro de 0 a ${max}.`,
    working: "A gravar no jogo…",
    close: "Fechar",
  },

  /** Releasing a player from their club, which leaves them a free agent: the button beside Transfer and its dialog. */
  release: {
    button: "Dispensar",
    buttonTitle: "Dispensa este jogador do clube no jogo: ele fica sem clube",
    staffButtonTitle: "Dispensa este funcionário do clube no jogo: ele fica sem clube",

    title: "Dispensar",
    from: "Sai de",
    checking: "A verificar a dispensa…",
    ready: (club: string) => `${club} → sem clube`,
    staffReady: (club: string) => `${club} → desempregado`,
    doesHeading: "O que a dispensa faz",
    does: [
      "Sai de todas as equipas do clube e o contrato termina: um jogador sem clube que qualquer clube pode contratar",
      "Ninguém recebe nenhum pagamento",
      "Qualquer braçadeira de capitão no clube fica vaga",
      "O histórico de transferências do jogo não a regista",
      "Listado em Alterações, onde um desfazer traz o jogador de volta com o mesmo contrato",
    ],
    staffDoes: [
      "Sai do quadro de funcionários do clube de imediato e o contrato termina: desempregado, como os funcionários sem clube do próprio jogo",
      "Ninguém recebe nenhum pagamento",
      "A vaga de treinador ou de diretor desportivo fica vazia, para o clube preencher",
      "Listado em Alterações, onde um desfazer traz a pessoa de volta com o mesmo contrato",
    ],

    hint: "Nada muda no jogo até clicar em Dispensar.",
    release: "Dispensar",
    releasing: "A dispensar…",
    cancel: "Cancelar",
  },

  /** Changing a player's or a member of staff's names: the button beside Release and its dialog. */
  rename: {
    button: "Renomear",
    buttonTitle: "Altera os nomes desta pessoa no jogo",

    title: "Renomear",
    loading: "A ler os nomes…",
    first: "Nome",
    last: "Apelido",
    common: "Nome popular",
    commonHint:
      "O nome que o jogo mostra no lugar do nome e do apelido, como em Pedri ou Vinícius Júnior. Deixe vazio para nenhum",
    full: "Nome completo",
    fullHint: "O nome por extenso, como o perfil o mostra. Deixe vazio para nenhum",
    none: "Nenhum",
    required: "Não pode ficar vazio",
    tooLong: (max: number) => `Demasiado longo: no máximo ${max} bytes`,
    noRoom:
      "O jogo não tem espaço para mais um nome novo deste tipo agora: grave o jogo, carregue o jogo gravado de novo e tente outra vez",
    unavailable: "O editor não consegue alterar nomes nesta versão do jogo",
    doesHeading: "O que isso faz",
    does: [
      "O jogo mostra o novo nome depois de clicar em Continuar nele",
      "O nome permanece quando grava o jogo",
      "Um novo nome, apelido ou nome popular entra nas tabelas de nomes do jogo, onde o jogo o usa só para esta pessoa",
      "Listado em Alterações, uma linha por nome, onde Desfazer recoloca o nome antigo",
    ],

    hint: "Nada muda no jogo até clicar em Renomear.",
    rename: "Renomear",
    renaming: "A renomear…",
    cancel: "Cancelar",
  },

  /** Making a player's loan permanent: the dialog the Make permanent button of the Loan part of his profile opens. */
  permanent: {
    title: "Tornar o empréstimo definitivo",
    stays: "Fica em",
    leaves: "Sai de",
    checking: "A verificar…",
    doesHeading: "O que isso faz",
    does: [
      "Ele fica onde joga, agora com contrato com esse clube a partir de hoje, nas condições acima",
      "Ele mantém o número da camisola e o estatuto no plantel que tem lá",
      "Ele sai de todas as equipas do próprio clube, e o empréstimo termina",
      "O histórico de transferências do jogo não a regista",
      "Listado em Alterações como uma transferência, onde um desfazer recoloca o empréstimo",
    ],
    optionFee: (money: string) => `Preenchido a partir da opção de compra do empréstimo: ${money}`,
    hint: "Nada muda no jogo até clicar em Tornar definitivo.",
    confirm: "Tornar definitivo",
    confirming: "A tornar definitivo…",
    cancel: "Cancelar",
  },

  /** Recalling a player from his loan: the dialog the Recall button of the Loan part of his profile opens. */
  recall: {
    title: "Chamar de volta do empréstimo",
    from: "Emprestado a",
    to: "Regressa a",
    doesHeading: "O que o regresso faz",
    does: (parent: string) => [
      "Hoje passa a ser o último dia do empréstimo: quando o dia acabar, o próprio jogo encerra o empréstimo",
      `Avance um dia no jogo e ele regressa a ${parent}`,
      "Até lá fica listado em Alterações, onde um desfazer recoloca o fim antigo do empréstimo",
    ],
    termsHeading: "No jogo",
    notRecallable: (parent: string) => `O empréstimo não deixa ${parent} chamá-lo de volta`,
    notTerminable: "O empréstimo não pode ser encerrado antes",
    worksAnyway: "O regresso aqui funciona da mesma forma: ele não passa pelo regresso do jogo, apenas move o último dia do empréstimo",
    dropsOption: (club: string, amount: string) =>
      `A opção de compra de ${club} por ${amount} é removida: senão, quando o empréstimo terminar, o jogo pode vendê-lo a ${club}`,
    hint: "Nada muda no jogo até clicar em Chamar de volta.",
    confirm: "Chamar de volta",
    confirming: "A chamar de volta…",
    cancel: "Cancelar",
  },

  /** Batch traits: the dialog of a club's Squad tab that adds or removes traits for every player of a team. */
  batchTraits: {
    title: "Traços em lote da equipa",
    addMode: "+ Adicionar ao plantel",
    removeMode: "- Remover do plantel",
    addHint: "Aplica os traços selecionados aos jogadores desta equipa que não os têm. Os traços existentes são mantidos.",
    removeHint: "Remove os traços selecionados dos jogadores desta equipa que os têm. Os outros traços não são tocados.",
    noneSelected: "Nenhum traço selecionado neste modo",
    selectedCount: (count: number) => (count === 1 ? "1 traço selecionado" : `${format(count)} traços selecionados`),
    deselectAll: "Desmarcar todos",
    oppositeModeNote: "Selecionado no modo oposto",
    applyNote: (players: number) => `Vale para ${format(players)} jogadores · Pode ser desfeito com 1 clique`,
    emptySquad: (players: number) => `Plantel de ${format(players)} jogadores`,
    cancel: "Cancelar",
    apply: "Aplicar",
    applying: "A aplicar…",
  },

  /**
   * A club's squad: the tab of the club profile that lists the players of each of its teams, with the actions on a
   * whole team and the captains.
   */
  squad: {
    // The switch between the club's teams
    teamsLabel: "Equipa",
    teams: {
      first: "Equipa principal",
      b: "Equipa B",
      age: (limit: number) => `Sub-${limit}`,
      other: (place: number) => `Equipa ${place}`,
    },
    noTeams: "Este clube não tem equipas.",
    loading: "A ler o plantel…",
    empty: "Nenhum jogador nesta equipa.",

    // Above the table
    players: (count: number) => (count === 1 ? "1 jogador" : `${format(count)} jogadores`),
    averageAge: (age: string) => `idade média ${age}`,
    averageEnergy: (value: string) => `energia média ${value}`,
    averageMorale: (value: string) => `moral média ${value}`,
    captains: (captain: string, viceCaptain: string) => `Capitão: ${captain} · Subcapitão: ${viceCaptain}`,

    // The actions on the whole team
    actionsLabel: "Ações sobre a equipa toda",
    healAll: (injured: number) => (injured === 0 ? "Curar todos" : `Curar todos (${format(injured)} lesionados)`),
    healAllTitle: "Cura todas as lesões de todos os jogadores desta equipa",
    healNone: "Ninguém nesta equipa está lesionado",
    liftAll: (banned: number) => (banned === 0 ? "Cancelar suspensões" : `Cancelar suspensões (${format(banned)} suspensos)`),
    liftAllTitle: "Cancela todas as suspensões de todos os jogadores desta equipa",
    liftNone: "Ninguém nesta equipa está suspenso",
    inspireAll: "Motivar todos",
    inspireAllTitle: "Coloca a moral de todos os jogadores em 20, o máximo, e remove os motivos de insatisfação deles",
    maxCohesion: "Coesão máxima",
    maxCohesionTitle:
      "Coloca a coesão de todos os jogadores com o clube em 100, o máximo; o jogo mostra-a depois de avançar",
    cohesionNone: "Não é possível ler: esta versão do jogo não foi verificada para isso, ou nenhum jogador tem registo no clube",
    cohesionWithout: (count: number) =>
      count === 1
        ? "1 jogador ainda não tem coesão com o clube"
        : `${format(count)} jogadores ainda não têm coesão com o clube`,
    maxTactics: "Táticas no máximo",
    maxTacticsTitle:
      "Faz todos os jogadores conhecerem a tática da equipa no nível máximo; isso diminui em cerca de seis semanas, como o treino",
    customTactics: "Definir táticas",
    customTacticsTitle:
      "Define em que percentagem do máximo cada jogador desta equipa conhece a tática que ele joga, nas oito áreas do ecrã de Eficácia Tática",
    tacticsDialog: {
      title: "Definir familiaridade tática",
      description: "Define em que medida cada jogador desta equipa conhece a tática que ele joga, nas oito áreas táticas.",
      percentage: "Familiaridade",
      range: "Um número inteiro de 10 a 100",
      presets: "Valores comuns",
      hint:
        "De 10%, o mínimo que o ecrã mostra para uma opção, a 100%. Os atributos não mudam. As áreas voltam a cair à medida que o treino envelhece, após umas seis semanas, e outra tática exige outro clique. O jogo mostra-as quando avança: clique em Continuar no jogo",
      apply: "Definir",
      applying: "A definir…",
      cancel: "Cancelar",
    },
    tacticsNone: "Não é possível ler: esta versão do jogo não foi verificada para isso, ou a equipa não joga com uma tática escolhida por si",
    tacticsUntrained: (count: number) =>
      count === 1
        ? "1 jogador não treina (como quando lesionado): o histórico de treino dele fica como está"
        : `${format(count)} jogadores não treinam (como quando lesionados): o histórico de treino deles fica como está`,
    refreshAll: "Recuperar todos",
    refreshAllTitle: "Coloca a energia e o ritmo de jogo de todos os jogadores em 100% e descansa-os totalmente (cansaço acumulado -500)",
    batchTraits: "Traços em lote",
    batchTraitsTitle: "Adiciona ou remove movimentos preferidos dos jogadores desta equipa",
    maxAll: "Maximizar atributos",
    maxAllTitle: "Coloca todos os atributos de todos os jogadores no máximo: 20, e 1 para propensão a lesões e jogo sujo",
    atItsBest: "Equipa no auge",
    atItsBestTitle:
      "Curar todos, Motivar todos, Recuperar todos, Coesão máxima e Táticas no máximo com um clique; um Desfazer reverte tudo",
    atItsBestSkipped: (step: string, reason: string) => `${step} ignorado: ${reason}`,
    destroy: "Destruir",
    destroyTitle: "Leva a moral, a forma física, a coesão e o conhecimento tático de todos os jogadores ao pior nível; pede confirmação antes",
    destroySteps: {
      demoralize: "Moral e felicidade",
      exhaust: "Energia e ritmo de jogo",
      minCohesion: "Coesão",
      minTactics: "Táticas",
    },
    moreActions: "Mais ações",
    moreActionsTitle: "As ações sobre a equipa toda, uma de cada vez",
    chooseButtons: "Escolher botões…",
    chooseButtonsTitle: "Que ações ficam como botões na linha",
    buttonsDialog: {
      title: "Botões da linha",
      note: "Uma ação marcada é um botão; as outras ficam em Mais ações.",
      reset: "Repor",
      close: "Fechar",
    },
    destroyDialog: {
      title: "Destruir esta equipa?",
      doesHeading: "Para todos os jogadores da lista, inclusive os emprestados",
      does: [
        "Moral em 1, o mínimo; felicidade e felicidade com o tempo de jogo em -100",
        "Energia em 0%, ritmo de jogo em 35% e cansaço acumulado em 1000",
        "Coesão com o clube em 1, para quem a tem",
        "O conhecimento da tática no mínimo, onde escolhe a tática da equipa",
      ],
      keeps: "Nenhum valor é melhorado. Atributos, lesões e suspensões ficam como estão.",
      ownClub: "Esta é uma equipa do seu próprio clube.",
      hint: "Um Desfazer reverte tudo, antes de o jogo avançar.",
      cancel: "Cancelar",
    },
    hint: "As ações valem para todos os jogadores da lista, inclusive os emprestados. Também é possível desfazer no ecrã Alterações.",

    // Freezing the whole team, under the actions
    freezeLabel: "Congelar a equipa toda",
    freezeAttributes: "Congelar atributos",
    freezeAttributesTitle:
      "Os atributos de todos os jogadores desta equipa não pioram enquanto a app está aberta e ligada",
    freezeFitness: "Congelar energia e ritmo de jogo",
    freezeFitnessTitle:
      "A energia e o ritmo de jogo de todos os jogadores continuam altos enquanto a app está ligada; use Recuperar todos antes para 100%",
    freezePositions: "Congelar posições",
    freezePositionsTitle:
      "As avaliações de posição de todos os jogadores desta equipa ficam como estão enquanto a app está aberta e ligada",
    frozenCount: (frozen: number, total: number) => `${format(frozen)} de ${format(total)}`,
    freezeHint:
      "Congelar vale para todos os jogadores da lista e acompanha cada um para onde ele for. A app memoriza isto para " +
      "este jogo gravado.",
    frozeAttributes: (count: number) =>
      count === 0 ? "Os atributos deles já estavam congelados" : `Atributos congelados: ${playerCount(count)}`,
    unfrozeAttributes: (count: number) => `Atributos descongelados: ${playerCount(count)}`,
    frozeFitness: (count: number) =>
      count === 0
        ? "A energia e o ritmo de jogo deles já estavam congelados"
        : `Energia e ritmo de jogo congelados: ${playerCount(count)}`,
    unfrozeFitness: (count: number) => `Energia e ritmo de jogo descongelados: ${playerCount(count)}`,
    frozePositions: (count: number) =>
      count === 0 ? "As posições deles já estavam congeladas" : `Posições congeladas: ${playerCount(count)}`,
    unfrozePositions: (count: number) => `Posições descongeladas: ${playerCount(count)}`,
    boost: "Reforçar para o jogo",
    boostTitle: "Todos os atributos no máximo até o dia mudar no jogo, depois voltam ao que eram; mantenha a app aberta",
    boostLooking: "A procurar o jogo de hoje da equipa…",
    boostNoMatch: (next: string | null) =>
      next === null
        ? "Só em dia de jogo, e o calendário não marca nenhum para esta equipa"
        : `Só em dia de jogo: o próximo jogo desta equipa é em ${next}`,
    boostDone: (count: number) =>
      count === 0 ? "Eles já estavam reforçados" : `Atributos reforçados até o dia mudar: ${playerCount(count)}`,
    boostPutBack: (count: number) => `Atributos de volta ao que eram: ${playerCount(count)}`,

    // What an action did, under the buttons
    written: (count: number) => `Gravado: ${changeCount(count)}`,
    refused: (name: string, reason: string) => `${name}: ${reason}`,
    undo: "Desfazer",
    undoTitle: "Grava de volta no jogo os valores antigos destas alterações",

    // Captains
    captainShort: "C",
    viceCaptainShort: "SC",
    menuLabel: (name: string) => `Capitania de ${name}`,
    menuTitle: "Capitania",
    makeCaptain: "Tornar capitão",
    makeViceCaptain: "Tornar subcapitão",
    nowCaptain: (name: string) => `${name} agora é o capitão`,
    nowViceCaptain: (name: string) => `${name} agora é o subcapitão`,
    noCaptain: "Ninguém é capitão agora",
    noViceCaptain: "Ninguém é subcapitão agora",

    // The table
    tableLabel: (team: string) => `Jogadores de ${team}`,
    openProfile: "Abrir o perfil do jogador",
    columns: {
      name: "Nome",
      position: "Pos",
      age: "Idade",
      currentAbility: "CA",
      potentialAbility: "POT",
      condition: "Energia",
      matchSharpness: "Ritmo",
      jadedness: "Cansaço",
      morale: "Moral",
      cohesion: "Coesão",
      tactics: "Táticas",
      actions: "Capitania",
    } satisfies Record<SquadSort | "actions", string>,
    sortBy: (by: string) => `Ordenar por ${by}`,
    sortNames: {
      name: "nome",
      position: "posição",
      age: "idade",
      currentAbility: "capacidade atual",
      potentialAbility: "potencial",
      condition: "energia",
      matchSharpness: "ritmo de jogo",
      jadedness: "cansaço acumulado",
      morale: "moral",
      cohesion: "coesão",
      tactics: "familiaridade tática",
    } satisfies Record<SquadSort, string>,

    // The tags after a name, with what each means as hover text
    injured: "Lesionado",
    injuredTitle: (count: number) => (count === 1 ? "1 lesão" : `${format(count)} lesões`),
    banned: "Suspenso",
    bannedTitle: (count: number) => (count === 1 ? "1 suspensão" : `${format(count)} suspensões`),
    unrest: "Insatisfação",
    unrestTitle: (count: number) =>
      count === 1
        ? "1 companheiro está insatisfeito com ele; “Remover todos”, no perfil dele, resolve depois de o jogo avançar"
        : `${format(count)} companheiros estão insatisfeitos com ele; “Remover todos”, no perfil dele, resolve depois de o jogo avançar`,
    onLoan: "Emprestado",
    onLoanTitle: "Emprestado a outro clube",
    loanee: "Por empréstimo",
    loaneeTitle: "Está aqui por empréstimo de outro clube",
    elsewhere: "Noutra equipa",
    elsewhereTitle: "Joga em outra equipa do clube",
    boostedTag: "Reforçado",
    boostedTagTitle: "Os atributos dele estão no máximo até o dia mudar no jogo",
    frozen: "Congelado",
    frozenTitle: (attributes: boolean, fitness: boolean, positions: boolean): string => {
      const frozen = [
        ...(attributes ? ["atributos"] : []),
        ...(fitness ? ["energia", "ritmo de jogo"] : []),
        ...(positions ? ["posições"] : []),
      ];
      const last = frozen.pop() ?? "";
      const listed = frozen.length > 0 ? `${frozen.join(", ")} e ${last}` : last;
      return `Congelados: ${listed}`;
    },
  },

  /** The game, as `describeGame` in `format.ts` names it. */
  game: {
    name: "Football Manager",
    storefronts: {
      gamePass: "Game Pass",
      steam: "Steam",
      epic: "Epic Games",
      unknown: "Loja desconhecida",
    } satisfies Record<Storefront, string>,
    steamBuild: (id: string) => `build ${id}`,
  },

  /** The Scouting tab: an assistant scout who advises on signings, the squad's depth and who could go. */
  scouting: {
    nav: "Observação",
    reading: "A ler o seu clube…",
    refresh: "Atualizar",
    refreshTitle: "Lê o clube do jogo de novo",
    searching: "A pesquisar…",
    none: "—",
    perPeriod: {
      weekly: "/sem",
      monthly: "/mês",
      yearly: "/ano",
    },
    openProfile: "Abrir o perfil",
    freeAgent: "Sem clube",
    loan: "Empréstimo",
    header: {
      transferBudget: "Orçamento de transferências",
      wageRoom: "Margem salarial",
      wageBudget: "Orçamento salarial",
      squad: "Plantel",
      averageAge: "Idade média",
      players: (count: number) => (count === 1 ? "1 jogador" : `${format(count)} jogadores`),
    },
    tabs: {
      label: "Secções da observação",
      recommend: "Conselho de contratação",
      opportunities: "Oportunidades",
      similar: "Jogadores parecidos",
      depth: "Profundidade do plantel",
      departures: "Jogadores a dispensar",
      youth: "Revelações da formação",
    },
    status: {
      missing: "Em falta",
      thin: "Curto",
      fine: "Bom",
      crowded: "Cheio",
    },
    lines: {
      goalkeeper: "Guarda-redes",
      centreBack: "Defesa-central",
      fullBack: "Lateral",
      wingBack: "Ala",
      defensiveMidfield: "Médio defensivo",
      centralMidfield: "Médio central",
      attackingMidfield: "Médio ofensivo",
      wide: "Extremo",
      striker: "Avançado",
    },
    depthLines: {
      gk: "Guarda-redes",
      dc: "Defesas-centrais",
      rightBack: "Laterais direitos",
      leftBack: "Laterais esquerdos",
      dm: "Médios defensivos",
      mc: "Médios centrais",
      rightWing: "Extremos direitos",
      leftWing: "Extremos esquerdos",
      amc: "Médios ofensivos",
      st: "Avançados",
    } as Record<string, string>,
    positionTip: (line: string, count: number, target: number, status: string) =>
      `${line}: ${format(count)} no plantel (normalmente ${format(target)}) — ${status}`,
    brief: {
      heading: "O que procura?",
      pitch: "Posição",
      legend: "Os pontos mostram como o plantel está em cada linha.",
      inPossession: "Com a bola",
      outOfPossession: "Sem a bola",
      anyRole: "Qualquer — melhor função para cada jogador",
      purpose: "Para",
      filters: "Filtros",
      minAge: "Idade mín.",
      maxAge: "Idade máx.",
      maxFee: "Valor máx.",
      minProbability: "Probabilidade",
      anyProbability: "Qualquer",
      noFreeAgents: "Sem jogadores sem clube",
    },
    purposes: {
      firstTeam: "Equipa principal",
      rotation: "Rotação",
      future: "Futuro",
      any: "Todos",
    },
    purposeTips: {
      firstTeam: "Melhor que o seu melhor jogador nesta posição",
      rotation: "Tão bom como a sua segunda opção, por um preço razoável",
      future: "21 anos ou menos, com espaço para crescer",
      any: "Todos os que se encaixam",
    },
    ask: {
      before: "Conselho para ",
      after: "",
      anyRole: "melhor função por jogador",
    },
    own: {
      heading: "No seu plantel",
      empty: "Ninguém do seu plantel joga aqui.",
      position: "Posição",
    },
    summary: (candidates: number, eligible: number, shown: number, purpose: string) =>
      `${format(candidates)} jogadores podem jogar aqui · ${format(eligible)} cumprem “${purpose}” · ${format(shown)} recomendados`,
    how: {
      label: "Como esta lista é feita?",
      note: (rule: string, count: string) =>
        `Jogadores avaliados com 10 ou mais nesta posição (que não sejam seus nem de outros treinadores humanos) que ${rule}. Os ${count} melhores aparecem por encaixe (70%) e probabilidade (30%); “Rotação” pesa os dois igualmente e “Futuro” conta também o potencial. Clique no título de uma coluna para ordenar.`,
    },
    purposeRules: {
      firstTeam: "se encaixam na posição melhor que o seu melhor jogador ali",
      rotation: "se encaixam pelo menos tão bem como a sua segunda opção",
      future: "têm 21 anos ou menos e espaço para crescer (potencial pelo menos 15 acima da capacidade)",
      any: "se encaixam de alguma forma",
    },
    sortBy: (by: string) => `Ordenar por ${by}`,
    sortNames: {
      rank: "a ordem do olheiro",
      name: "nome",
      age: "idade",
      ca: "capacidade atual",
      pa: "potencial",
      fit: "encaixe",
      probability: "probabilidade",
      fee: "valor",
      similarity: "semelhança",
      gain: "ganho",
    },
    backToScoutOrder: "Voltar à ordem do olheiro",
    showMore: (count: number) => `Mostrar mais ${format(count)}`,
    playsFor: (club: string) => `joga em ${club}`,
    empty: "Nenhum conselho para esta posição com estas definições. Tente o objetivo “Todos” ou filtros menos restritivos.",
    columns: {
      rank: "#",
      ca: "CA",
      pa: "POT",
      player: "Jogador",
      age: "Idade",
      fit: "Encaixe",
      role: "Função",
      probability: "Probabilidade",
      fee: "Valor est.",
      wage: "Salário",
      note: "Nota do olheiro",
      money: "Valor",
      gain: "Ganho",
      value: "Valor de mercado",
    },
    probabilityInfo:
      "Qual é a hipótese de o jogador chegar ao seu clube — uma estimativa a partir do valor, do contrato, do clube e da reputação dele.",
    probabilityInfoLabel: "O que é a probabilidade?",
    /** The hover of the Gain column. */
    gainTitle: "Quantos pontos o encaixe total do melhor onze subiria com ele",
    fitTitle: (inPossession: string | null, outOfPossession: string | null, position: string) =>
      [
        inPossession !== null && `Com a bola: ${inPossession}`,
        outOfPossession !== null && `Sem a bola: ${outOfPossession}`,
        `Posição: ${position}`,
      ]
        .filter(Boolean)
        .join("\n"),
    note: "O encaixe usa os pesos de atributos do próprio editor para cada função; valores, salários e probabilidades são estimativas.",
    depth: {
      summary: (size: number, age: string | null, level: string) =>
        `${format(size)} jogadores${age === null ? "" : ` · idade média ${age}`} · capacidade média dos onze melhores ${level}`,
      weak: "Abaixo do nível do plantel",
      ageing: "A envelhecer",
      cover: (names: string) => `Também podem jogar aqui: ${names}`,
      advice: "Pedir conselho",
      adviceTitle: "Conselho de contratação para esta linha",
      empty: "Ninguém",
      ability: "Capacidade atual",
      more: (count: number) => `+${format(count)}`,
      columns: {
        line: "Linha",
        status: "Estado",
        count: "Jogadores",
        players: "Melhores primeiro (capacidade)",
        cover: "Também podem jogar aqui",
        age: "Idade média",
      },
      countTitle: (count: number, target: number) =>
        `${format(count)} jogadores cuja melhor posição é nesta linha; um plantel costuma ter ${format(target)}`,
      statusHelp: {
        missing: "Ninguém joga aqui.",
        thin: "Menos do que um plantel costuma ter; jogadores que podem cobrir contam como meio.",
        fine: "Mais ou menos o que um plantel costuma ter.",
        crowded: "Dois ou mais jogadores além do que um plantel costuma ter.",
      },
      attention: "Merece atenção:",
      allFine: "Todas as linhas parecem equilibradas.",
      views: { label: "Mostrar o plantel como", pitch: "Campo", table: "Tabela", eleven: "Melhor onze" },
      /** The Best XI view: the best eleven for the first team's tactic, with the second choices. */
      eleven: {
        nobody: "ninguém",
        total: (n: string) => `Encaixe total ${n}`,
        leftOut: (names: string) => `De fora: ${names}`,
        withUnavailable: "Contar também lesionados e suspensos",
      },
      pitchLabel: "O plantel no campo, linha por linha",
      coverCount: (count: number) => `${format(count)} podem cobrir`,
      adviceFor: (position: string) => `Conselho de contratação para ${position}`,
    },
    departures: {
      intro: "Jogadores que o seu olheiro dispensaria, os mais urgentes primeiro.",
      filter: "Conselho",
      all: "Todos",
      empty: "O seu olheiro não dispensaria ninguém agora.",
      sortNames: {
        rank: "a ordem do olheiro",
        name: "nome",
        age: "idade",
        ca: "capacidade atual",
        pa: "potencial",
        value: "valor",
        wage: "salário",
        contract: "fim do contrato",
      },
      columns: {
        player: "Jogador",
        age: "Idade",
        ability: "Capacidade",
        value: "Valor",
        wage: "Salário",
        contract: "Contrato até",
        advice: "Conselho",
        reasons: "Motivos",
      },
      actions: { sell: "Vender", loan: "Emprestar", release: "Dispensar" },
      rank: (line: string, rank: number) => `${line} · ${rank}º`,
    },
    actions: {
      column: "Ações",
      compare: "Comparar com o seu plantel",
      compareLabel: (name: string) => `Comparar ${name} com o seu plantel`,
      similar: "Encontrar jogadores parecidos",
      similarLabel: (name: string) => `Encontrar jogadores parecidos com ${name}`,
      report: "Relatório do olheiro",
      reportLabel: (name: string) => `Relatório do olheiro sobre ${name}`,
      replacement: "Encontrar um substituto",
      replacementLabel: (name: string) => `Encontrar um substituto para ${name}`,
      replacementTitle: "Jogadores parecidos com ele, que poderiam ocupar o lugar dele",
    },
    why: {
      freeAgent: () => "Sem clube",
      expiring: (value: string) => `Contrato termina em ${value} dias`,
      releaseClause: (value: string, against: string | null) =>
        against === null ? `Cláusula de rescisão ${value}` : `Cláusula de rescisão ${value} (valor ${against})`,
      unhappy: (value: string) => (value === "1" ? "Insatisfeito no clube" : `Insatisfeito no clube (${value} motivos)`),
      inTheRed: (value: string) => `O clube dele está no vermelho (${value})`,
      listed: () => "Na lista de transferências",
      loanListed: () => "Disponível para empréstimo",
      wonderkid: (value: string) => `Potencial ${value}`,
    } as Record<string, (value: string, against: string | null) => string>,
    verdicts: {
      better: "Melhor que o seu nº 1",
      close: "Perto do seu nº 1",
      below: "Abaixo do seu nº 1",
      none: "Ninguém do seu plantel joga aqui",
    },
    chances: { likely: "Provável que chegue", possible: "Poderia chegar", hard: "Difícil de contratar" },
    opportunities: {
      kindsLabel: "Listas de oportunidades",
      kinds: {
        bosman: "Bosman",
        releaseClause: "Cláusulas de rescisão",
        unhappy: "Insatisfeitos",
        inTheRed: "Clubes no vermelho",
        listed: "Lista de transferências",
        loanListed: "Lista de empréstimos",
        wonderkid: "Prodígios",
      } satisfies Record<OpportunityKind, string>,
      hints: {
        bosman: "Jogadores sem clube e contratos que terminam nos próximos seis meses",
        releaseClause: "Uma cláusula de rescisão abaixo do valor dele",
        unhappy: "Insatisfeito no clube",
        inTheRed: "O clube dele precisa do dinheiro",
        listed: "O clube dele aceitaria vendê-lo",
        loanListed: "O clube dele aceitaria emprestá-lo",
        wonderkid: "19 anos ou menos, com um grande futuro",
      } satisfies Record<OpportunityKind, string>,
      countLabel: "Jogadores nesta lista",
      count: (count: number, more: boolean) => (more ? `${format(count)}+` : format(count)),
      position: "Posição",
      anyPosition: "Qualquer posição",
      maxAge: "Idade máx.",
      maxFee: "Valor máx.",
      betterOnly: "Melhor que o meu nº 1",
      betterOnlyTitle: "Só jogadores que se encaixam na posição melhor que o seu melhor jogador ali",
      summary: (kind: string, lowest: string, highest: string, pool: string) =>
        `${kind} · jogadores de capacidade ${lowest}–${highest}, perto do nível do seu plantel · ${pool} analisados`,
      how: {
        label: "Como estas listas são feitas?",
        note: "Jogadores perto do nível dos seus onze melhores (de 30 abaixo a 45 acima), que não sejam seus nem de outros treinadores humanos, cada um medido na melhor posição dele ou na que escolher. Cada lista é ordenada por encaixe e probabilidade juntos.",
      },
      empty: "Ninguém nesta lista com estes filtros.",
      emptyWonderkids: "Nenhum prodígio com estes filtros.",
      better: "Melhor que o seu nº 1 aqui",
      columns: { position: "Pos", why: "Porquê" },
    },
    similar: {
      intro: "Escolha um jogador para encontrar outros parecidos: os atributos são comparados onde a posição dele os exige.",
      search: "Jogador para comparar",
      searchPlaceholder: "Pesquisar um jogador pelo nome…",
      noMatch: "Nenhum jogador com esse nome.",
      quickPicks: "Ou comece por um dos seus jogadores:",
      change: "Escolher outro jogador",
      reference: "Jogadores parecidos com",
      position: "Comparar como",
      cheaper: "Mais baratos",
      cheaperTitle: "Só jogadores que valem menos do que ele",
      younger: "Mais jovens",
      youngerTitle: "Só jogadores mais jovens que ele",
      maxFee: "Valor máx.",
      value: "Valor",
      notForSale: "Não está à venda",
      doesNotPlay: (position: string) => `Ele não joga como ${position}: só os atributos são comparados.`,
      summary: (candidates: string, shown: string, position: string) =>
        `${candidates} jogadores atuam como ${position} · os ${shown} mais parecidos`,
      how: {
        label: "Como a semelhança é medida?",
        note: "O olheiro compara os atributos de que as funções da posição dependem, principalmente os principais. Onde o jogador é forte e onde é fraco pesa mais do que o nível dele, por isso um jogador mais barato ou mais jovem ainda pode ser muito parecido.",
      },
      empty: "Ninguém parecido com estas definições.",
      columns: { similarity: "Semelhança", value: "Valor" },
      similarityTitle: (value: number) => `${format(value)}% parecido`,
    },
    compare: {
      title: "Comparar com o seu plantel",
      hint: (position: string, name: string) =>
        `Em relação a ${name}, o seu melhor jogador como ${position}. Os atributos principais da função vêm primeiro.`,
      noStarter: "Ninguém do seu plantel joga nesta posição.",
      starter: "Seu nº 1",
      candidate: "Candidato",
      inPossession: "Com a bola",
      outOfPossession: "Sem a bola",
      add: "Adicionar um jogador",
      addNone: "Escolha na lista…",
      remove: (name: string) => `Tirar ${name} da comparação`,
      removeShort: "Remover",
      scoutView: "Visão do olheiro",
      rows: {
        fit: "Encaixe",
        position: (position: string) => `Como ${position}`,
        roleRating: (role: string) => `Como ${role}`,
        probability: "Probabilidade",
        fee: "Valor est.",
        wage: "Salário",
        contract: "Contrato até",
        verdict: "Veredito",
      },
      ownPlayer: "Seu jogador",
      roleAttributes: (roles: string) => `Atributos da função: ${roles}`,
      keyAttribute: "Um atributo principal da função",
      versus: (difference: string) => `${difference} em relação ao seu nº 1`,
      best: "o melhor",
      age: (age: number) => `${format(age)} anos`,
      allAttributes: "Todos os atributos",
      loading: "A ler os jogadores…",
      close: "Fechar",
    },
    report: {
      title: (name: string) => `Relatório do olheiro: ${name}`,
      hint: "Guarde como imagem ou copie para partilhar.",
      making: "A escrever o relatório…",
      failed: (reason: string) => `Não foi possível criar o relatório: ${reason}`,
      alt: (name: string) => `O relatório do olheiro sobre ${name}`,
      save: "Guardar como imagem",
      savePdf: "Guardar como PDF",
      saving: "A guardar…",
      copy: "Copiar imagem",
      copied: "Copiado para a área de transferência.",
      copyFailed: (reason: string) => `Não foi possível copiar a imagem: ${reason}`,
      similar: "Encontrar jogadores parecidos",
      saved: (file: string) => `Guardado como ${file}.`,
      open: "Abrir",
      show: "Mostrar na pasta",
      close: "Fechar",
      heading: "Relatório do olheiro",
      age: (age: number) => `${format(age)} anos`,
      freeAgent: "Sem clube",
      contract: "contrato até",
      fit: "Encaixe",
      probability: "Probabilidade",
      fee: "Valor est.",
      abilities: "CA / POT",
      value: "Valor",
      role: "Função",
      strengths: "Pontos fortes",
      weaknesses: "Pontos fracos",
      profile: "Perfil",
      note: "Nota do olheiro",
      similarity: (value: number) => `${format(value)}% parecido`,
      footer: "Relatório do olheiro do FMLibreEditor · valores, salários e probabilidades são estimativas",
      traits: {
        consistent: "Regular",
        inconsistent: "Irregular",
        bigGames: "Decide em jogos grandes",
        nervous: "Nervoso em jogos grandes",
        injuryProne: "Propenso a lesões",
        robust: "Raramente se lesiona",
        versatile: "Versátil",
        professional: "Profissional exemplar",
        ambitious: "Ambicioso",
        loyal: "Leal",
        hotHeaded: "Esquentado",
      },
    },
    youth: {
      intro: "Os jogadores que o jogo criou nas revelações da formação do clube e que ainda estão lá, pelo dia em que entraram.",
      otherClub: "Ver outro clube",
      searchLabel: "Clube a ver",
      mine: "Voltar ao meu clube",
      intakesLabel: "Revelações da base",
      noDay: "Dia desconhecido",
      summary: (count: number, average: string, best: string) =>
        `${count === 1 ? "1 jogador" : `${format(count)} jogadores`} · potencial médio ${average} · melhor: ${best}`,
      lent: (count: number) => (count === 1 ? "1 emprestado" : `${format(count)} emprestados`),
      how: {
        label: "Como esta lista é feita?",
        note: "Jogadores criados pelo jogo que entraram neste clube com 17 anos ou menos e não se formaram em nenhum outro clube, pelo dia em que entraram. Os emprestados aparecem; os vendidos ou dispensados, não.",
      },
      unmarked:
        "O editor não sabe como esta versão do jogo marca os jogadores que cria: os jovens do próprio clube vindos da base de dados do jogo também aparecem na lista.",
      empty: (club: string) => `${club} não tem jogadores de revelação da formação de momento.`,
      emptyHint: "Os jogadores de uma revelação aparecem aqui enquanto estão no clube. Veja outro clube para conhecer a base dele.",
      columns: {
        player: "Jogador",
        position: "Pos",
        born: "Nascimento",
        nation: "Nacionalidade",
        city: "Cidade de nascimento",
        ca: "CA",
        pa: "POT",
        actions: "Editar",
      },
      age: (age: number) => `${format(age)} anos`,
      joinedAt: (age: number) => `entrou com ${format(age)}`,
      onLoan: (club: string) => `Emprestado a ${club}`,
      youthContract: "Contrato de formação",
      edit: (name: string) => `Editar ${name}`,
      editor: {
        label: (name: string) => `A editar ${name}`,
        reading: "A ler os valores dele…",
        dateOfBirth: "Data de nascimento",
        nation: "Nacionalidade",
        city: "Cidade de nascimento",
        noCity: "Nenhuma no jogo",
        cityHint: "Cidades em que nasceram pessoas deste jogo gravado",
        ca: "Capacidade atual",
        pa: "Potencial",
        save: "Guardar",
        saving: "A guardar…",
        cancel: "Cancelar",
        profile: "Perfil completo",
        profileTitle: "Posições, atributos e o resto, no perfil do jogador",
        nothing: "Nada a guardar: nenhum valor foi alterado.",
        saved: (count: number) => (count === 1 ? "1 alteração guardada." : `${format(count)} alterações guardadas.`),
        failed: (field: string, reason: string) => `${field}: ${reason}`,
        invalid: (field: string) => `${field}: não é um valor que ele aceita.`,
      },
      loading: "A ler as revelações da formação…",
      failed: (reason: string) => `Não foi possível ler as revelações da formação: ${reason}`,
    },
    roles: {
      bgk: "Guarda-redes de Construção",
      ngk: "Guarda-redes Pragmático",
      sk: "Guarda-redes Líbero",
      lhk: "Guarda-redes de Linha",
      cb: "Defesa Central",
      bcb: "Central de Construção",
      ncb: "Central Pragmático",
      acb: "Central Projetado",
      ocb: "Central de Projeção Ofensiva",
      scb: "Central de Antecipação",
      ccb: "Central de Cobertura",
      wcb: "Central Aberto",
      fb: "Defesa Lateral",
      ifb: "Lateral Invertido",
      pfb: "Lateral Trabalhador",
      hfb: "Lateral de Contenção",
      wb: "Ala",
      iwb: "Ala Invertido",
      pwb: "Ala de Construção",
      awb: "Ala Projetado",
      hwb: "Ala de Contenção",
      dm: "Médio Defensivo",
      hb: "Pivô Defensivo",
      ddm: "Médio Defensivo Recuado",
      pdm: "Médio Defensivo Trabalhador",
      wdm: "Médio Defensivo de Cobertura Lateral",
      bbm: "Médio Área-a-Área",
      bbp: "Construtor de Jogo Área-a-Área",
      dlp: "Construtor de Jogo Recuado",
      cm: "Médio Centro",
      pcm: "Médio Trabalhador",
      scm: "Médio de Proteção",
      chm: "Médio Entrelinhas",
      wcm: "Médio Centro Aberto",
      ap: "Construtor de Jogo Avançado",
      am: "Médio Ofensivo",
      oam: "Médio Ofensivo de Transições Interiores",
      w: "Extremo",
      if: "Avançado Interior",
      iw: "Extremo de Apoio Interior",
      pw: "Construtor de Jogo Aberto",
      wfd: "Avançado Aberto",
      tw: "Extremo Esforçado",
      iow: "Extremo Invertido de Transição",
      wow: "Extremo de Transição",
      cfd: "Avançado",
      dlf: "Avançado Recuado",
      chf: "Avançado Ataca-Espaços",
      p: "Avançado de Área",
      tcf: "Avançado Esforçado",
      ocf: "Avançado de Ligação",
      gk: "Guarda-redes",
      wm: "Médio Ala",
      tf: "Avançado de Referência",
      fn: "Falso Nove",
      ss: "Segundo Avançado",
      fr: "Criador Livre",
      mp: "Médio de Construção",
      twm: "Médio Ala Esforçado",
      wowm: "Médio Ala de Transição",
      wccm: "Médio de Cobertura Lateral",
      sdm: "Médio Defensivo de Proteção",
      socf: "Avançado de Desmarcação",
      tam: "Médio Ofensivo Esforçado",
      prwb: "Ala Trabalhador",
      swcb: "Central Aberto de Antecipação",
      cwcb: "Central Aberto de Cobertura",
    } as Record<string, string>,
    reasons: {
      listed: () => "Na lista de transferências",
      freeAgent: () => "Sem clube",
      expiring: (value: string) => `Contrato termina em ${value} dias`,
      releaseClause: (value: string) => `Cláusula de rescisão ${value}`,
      fringe: () => "Não é titular no clube dele",
      keyPlayer: () => "Jogador-chave no clube dele",
      unwanted: () => "Fora dos planos no clube dele",
      overBudget: (value: string) => `${value} acima do seu orçamento`,
      stretch: (value: string) => `Um pouco acima do orçamento (+${value})`,
      wageHigh: (value: string) => `Salário ${value} acima da sua margem`,
      biggerClub: () => "Joga num clube maior",
      smallerClub: () => "Joga num clube menor",
      reputationGap: () => "Nome demasiado grande para o seu clube",
      ambitious: () => "Ambicioso: aceitaria bem o passo adiante",
      notForSale: () => "Não está à venda",
    } as Record<string, (value: string) => string>,
    departureReasons: {
      surplus: (value: string) => `Linha cheia (${value} jogadores)`,
      belowLevel: () => "Abaixo do nível do plantel",
      ageing: (value: string) => `A envelhecer (${value})`,
      expiring: (value: string) => `Contrato termina em ${value} dias`,
      highWage: (value: string) => `Salário alto para a função (${value})`,
      unhappy: () => "Insatisfeito",
      lowMorale: () => "Moral baixa",
      blocked: () => "Precisa de jogos para crescer",
      unwanted: () => "Estatuto no plantel: excedentário",
      listed: () => "Já está na lista de transferências",
    } as Record<string, (value: string) => string>,
  },

  /** "My club" (`MyClub`): the page the app opens on, about the club the user manages in the save. */
  home: {
    nav: "O meu clube",
    loading: "A procurar o seu clube…",
    failed: (reason: string) => `Não foi possível procurar o seu clube: ${reason}`,
    manager: (name: string) => `Treinador: ${name}`,
    following: "Um clube que acompanha",
    nextMatch: (date: string) => `Próximo jogo: ${date}`,
    atHome: "C",
    away: "F",
    atHomeTitle: "Em casa",
    awayTitle: "Fora",
    opponentTitle: "Abrir o perfil deste clube",
    clubsLabel: "Os seus clubes",
    openProfile: "Perfil do clube",
    openProfileTitle: "Abre este clube no separador Clubes: instalações, finanças, estádio e mais",
    noClubTitle: "Não treina nenhum clube neste jogo gravado",
    noClubText: "Escolha aqui um clube para acompanhar: o plantel, quem merece atenção e as ações sobre a equipa toda.",
    chooseAnother: "Escolher outro clube",
    searchLabel: "Clube a acompanhar",
    squad: "Plantel",
    cards: {
      label: "Quem merece atenção",
      lowMorale: "Moral baixa",
      tired: "Cansados",
      contracts: "Contratos a terminar",
      injuredHint: "Jogadores com uma lesão",
      bannedHint: "Jogadores com uma suspensão",
      lowMoraleHint: (below: string) => `Jogadores com moral abaixo de ${below}`,
      tiredHint: (below: string) => `Jogadores com energia abaixo de ${below}`,
      contractsHint: (months: number) => `Jogadores cujos contratos terminam nos próximos ${months} meses`,
      development: "Evolução",
      developmentHint: "Capacidade atual comparada com a de há um mês, pelos registos semanais da aplicação",
      more: (count: number) => `e mais ${format(count)}`,
      listed: (title: string, count: number) => `${title}: ${count === 1 ? "1 jogador" : `${format(count)} jogadores`}`,
      showAll: "Mostrar todos",
      lowSharpness: "Ritmo baixo",
      lowCohesion: "Coesão baixa",
      lowTactics: "Familiaridade baixa",
      growth: "Margem de evolução",
      lowSharpnessHint: (below: string) => `Jogadores com ritmo de jogo abaixo de ${below}`,
      lowCohesionHint: (below: string) => `Jogadores com coesão com o clube abaixo de ${below}`,
      lowTacticsHint: (below: string) => `Jogadores com familiaridade tática abaixo de ${below}`,
      unrestHint: "Jogadores com quem alguns companheiros estão insatisfeitos",
      growthHint: (points: number) => `Jogadores cujo potencial supera a capacidade atual em pelo menos ${points}`,
      none: "Ninguém",
      choose: "Escolher painéis",
      chooseNote: "Um painel marcado é mostrado; as setas mudam a ordem.",
      moveUp: (card: string) => `Mover ${card} para cima`,
      moveDown: (card: string) => `Mover ${card} para baixo`,
    },
  },

  /**
   * Recipes (`RecipeMenu`): ready-made sets of changes to one player or one club. The Recipes button opens a menu of
   * them; the dialog of the one picked lists what it would write, like the preview of a mass edit, whose words for
   * Apply, the columns and the outcome it shares.
   */
  recipes: {
    button: "Receitas",
    buttonTitle: "Conjuntos prontos de alterações, com antevisão antes",
    names: {
      wonderkid: "Criar um prodígio",
      injuryProof: "À prova de lesões",
      longCareer: "Estender a carreira",
      richClub: "Deixar o clube rico",
      topFacilities: "Instalações de ponta",
    },
    notes: {
      wonderkid:
        "21 anos ou menos: potencial de pelo menos 180, capacidade e atributos de acordo com a idade. Valores " +
        "mais altos permanecem.",
      injuryProof: "Propensão a lesões 1, aptidão física 20, resistência de pelo menos 15, lesões curadas.",
      longCareer:
        "Sem reforma planeada, mais três anos de contrato, aptidão física 20, profissionalismo de pelo menos 18.",
      richClub: "Saldo, orçamento de transferências e orçamento salarial até o nível dos clubes mais ricos.",
      topFacilities: "As cinco instalações em 20.",
    },
    tooOld: (oldest: number) => `Para jogadores de ${oldest} anos ou menos`,
    command: (recipe: string) => `Receita: ${recipe}`,
    working: "A calcular as alterações…",
    summary: (changes: number, kept: number, left: number) =>
      [
        changeCount(changes),
        kept > 0 && (kept === 1 ? "1 valor já é igual ou melhor" : `${format(kept)} valores já são iguais ou melhores`),
        left > 0 && valuesLeftAlone(left),
      ]
        .filter(Boolean)
        .join(" · "),
    tableLabel: "Alterações que a receita faria",
    keptHeading: (count: number) =>
      count === 1 ? "1 valor permanece como está: já é igual ou melhor" : `${format(count)} valores permanecem como estão: já são iguais ou melhores`,
    keptLabel: "Valores que já são iguais ou melhores",
    valueColumn: "Valor",
    leftLabel: "O que a receita mantém",
    undo: "Desfazer esta receita",
    undoTitle: "Grava de volta no jogo tudo o que esta receita alterou",
    templates: "Modelos",
    template: "Modelo",
    templateValues: (count: number) => (count === 1 ? "1 valor" : `${format(count)} valores`),
    templateNow: "Agora",
    templateAfter: "Depois",
    templateTable: "Valores que o modelo escreveria",
    templateNothing: "Nada a escrever: os valores já são os mesmos.",
    deleteTemplate: "Apagar modelo",
    cancel: "Cancelar",
    templateApplied: (written: number, refused: number) => `${written === 1 ? "1 valor escrito" : `${format(written)} valores escritos`}, ${format(refused)} recusado${refused === 1 ? "" : "s"}`,
  },

  /**
   * A player's development, from the records the app keeps of a career (`PlayerProgress`): the Development tab of his
   * profile, the note under his abilities in its header, and the change beside an ability in a squad's table.
   */
  progress: {
    tabsLabel: "Secções do perfil do jogador",
    openTab: "Abrir o separador Evolução",
    loading: "A ler os registos…",
    failed: (reason: string) => `Não foi possível ler os registos: ${reason}`,
    since: (date: string) => `desde ${date}`,
    change: (from: string, to: string, date: string) => `${from} → ${to} desde ${date}`,
    rangeLabel: "Período",
    ranges: { quarter: "3 meses", year: "1 ano", all: "Tudo" },
    recorded: (count: number, first: string) => `Registos: ${count} · o primeiro em ${first}`,
    abilityTitle: "Capacidade",
    valueTitle: "Valor",
    attributesTitle: "Atributos que mudaram",
    noAttributeChanges: (date: string) => `Nenhum atributo mudou desde ${date}.`,
    gameGave: "Jogo",
    editorGave: "Editor",
    shares: (game: string, editor: string) => `Jogo ${game} · editor ${editor}`,
    emptyTitle: "Nada para comparar ainda",
    emptyText:
      "Enquanto a app está aberta, anota as capacidades, o valor e os atributos de cada jogador uma vez por semana do tempo do jogo. Continue a jogar com a app aberta e a evolução deste jogador aparece aqui.",
    offTitle: "Sem registos para este jogo gravado",
    offText:
      "A app guarda registos de um jogo gravado com um treinador seu, numa versão do jogo cujos dados passam nas verificações dela.",
  },

  /**
   * The command palette (`CommandPalette`): one box that finds players, staff, clubs and the app's commands. The
   * keyboard shortcuts (`shortcuts.ts`) take their key names from here.
   */
  /** Development speed (see en.ts). */
  development: {
    label: "Velocidade de evolução",
    normal: "Normal",
    perMonth: (amount: string) => `+${amount} por mês`,
    mixed: "Misto",
    title: "A CA mínima que ganha por mês, até à POT, com a app aberta",
    info: {
      label: "Como funciona a velocidade de evolução?",
      note: "Ganha pelo menos esta capacidade atual por mês; o que o jogo dá conta para isso. Não passa do potencial dele.",
    },
    set: (count: number, amount: string) => `Evolução +${amount} por mês para ${playerCount(count)}`,
    normalAgain: (count: number) => `Evolução normal para ${playerCount(count)}`,
    tagTitle: (amount: string) => `Ganha pelo menos ${amount} de capacidade atual por mês com a app aberta`,
    nationLabel: "Velocidade de evolução dos jogadores",
    nationTitle: (count: number) => `Vale para ${playerCount(count)} da nação no jogo, onde quer que joguem`,
    target: {
      label: "Objetivo",
      ability: "Capacidade atual a atingir",
      date: "Data para a atingir",
      set: "Definir",
      title: "Define a velocidade que o leva a esta capacidade atual até esta data",
    },
  },

  palette: {
    button: "Pesquisar",
    title: "Pesquisar ou executar um comando",
    placeholder: "Pesquisar jogadores, funcionários, clubes e comandos",
    placeholderCommands: "Pesquisar comandos",
    commands: "Comandos",
    recent: "Abertos recentemente",
    favourites: "Favoritos",
    goTo: (list: string) => `Ir para ${list}`,
    searchList: "Pesquisar nesta lista",
    editProfile: "Editar este perfil",
    doneEditing: "Concluir a edição deste perfil",
    applyChanges: "Aplicar as alterações a este perfil",
    showAll: (count: number, list: string) => `Mostrar todos os ${format(count)} em ${list}`,
    searching: "A pesquisar…",
    empty: (query: string) => `Nada corresponde a “${query}”.`,
    notConnected: "Ligue-se ao jogo para pesquisar jogadores, funcionários e clubes dele.",
    failed: (reason: string) => `A pesquisa falhou: ${reason}`,
    hintMove: "Mover",
    hintOpen: "Abrir",
    hintClose: "Fechar",
    undoLast: "Desfazer a última alteração",
    redo: "Refazer",
    keys: { ctrl: "Ctrl", shift: "Shift", enter: "Enter", escape: "Esc" },
    shortcuts: {
      menu: "Atalhos de teclado…",
      title: "Atalhos de teclado",
      action: "Ação",
      keys: "Teclas",
      press: "Prima as novas teclas",
      reset: "Repor",
      resetAll: "Repor tudo",
      taken: (keys, action) => `${keys} já está atribuído a ${action}`,
      reserved: (keys) => `${keys} é um atalho do sistema`,
    },
  },

  /**
   * What's new (`WhatsNewDialog`): what a version brings. It opens by itself the first time the app starts after an
   * update, and from the foot of the window or the palette when asked.
   */
  whatsNew: {
    title: (version: string) => `Novidades da ${version}`,
    updated: "O FMLibreEditor foi atualizado.",
    version: (version: string) => `Versão ${version}`,
    thanks: (names: string) => `Obrigado a ${names}.`,
    allChanges: "Todas as alterações",
    allChangesTitle: "Abre as notas completas desta versão no GitHub",
    close: "Entendi",
    link: "Novidades",
    command: "Novidades desta versão",
    versions: {
      "0.6.1": [
        {
          title: "FM 27.2.1.",
          text: "A atualização de 15 de dezembro é reconhecida no Game Pass, no Steam e no Mac, e tudo funciona nela como antes.",
        },
      ],
      "0.6.0": [
        {
          title: "Mais rápido e sem bloqueios.",
          text: "A janela já não para enquanto o editor lê o jogo: a paragem mais longa passou de 3,5 segundos para um cinquentésimo de segundo. Uma pesquisa responde em cerca de 60 ms em vez de 220, um perfil abre em 60 em vez de 170, e a aplicação carrega cerca de um sétimo do que carregava ao arrancar.",
        },
        {
          title: "Tabelas.",
          text: "As listas mostram todas as linhas, e não só as primeiras centenas. Mova, redimensione, oculte e adicione colunas, ordene por várias e guarde esquemas com um nome. Selecione várias linhas, clique com o botão direito numa linha para abrir o menu dela e faça duplo clique numa célula para editar o valor ali mesmo.",
        },
        {
          title: "Perfis.",
          text: "Um perfil fica em separadores sob um cabeçalho que se mantém no lugar e pode ocupar a janela inteira. Mantenha vários abertos como separadores, fixe-os, recue e avance ou ponha dois lado a lado. Pouse o ponteiro num nome para ver um perfil pequeno e marque os seus favoritos com uma estrela.",
        },
        {
          title: "Carreiras separadas.",
          text: "O que congela, as velocidades de evolução, o histórico de alterações e os registos semanais passam a acompanhar o ficheiro do jogo gravado, por isso uma cópia de uma carreira gravada com outro nome começa com os seus próprios.",
        },
        {
          title: "Velocidade de evolução.",
          text: "+1, +2, +3 ou +5 de capacidade atual por mês, ou uma capacidade-alvo até uma data, em vez de ×2 a ×10: o que o jogo dá conta para isso, por isso um mês traz o que a velocidade indica.",
        },
        {
          title: "Alterações.",
          text: "Logo depois de uma gravação, um aviso oferece Desfazer. No ecrã Alterações, dê uma nota a uma alteração, desfaça várias de uma vez, escreva de novo uma que foi desfeita, coloque marcas no histórico e guarde valores como modelo para os escrever noutra pessoa.",
        },
        {
          title: "O meu clube e Observação.",
          text: "O meu clube mostra o próximo jogo, as médias da equipa e quem evoluiu ultimamente, e é você quem escolhe que ações da equipa são botões. A Observação tem o Melhor onze para a tática que usa e o que uma contratação lhe acrescentaria; o separador Tática de um jogador lista o encaixe dele em cada função.",
        },
        {
          title: "Mais novidades.",
          text: "Definições de Aspeto (escala, altura das linhas, cores dos atributos, uma cor de destaque do seu clube, mais três temas), atalhos de teclado que pode alterar, mais filtros de jogadores e as ações da equipa e os congelamentos para uma seleção.",
        },
        {
          title: "Correções.",
          text: "Um jogador de uma equipa B já não é confundido com um jogador emprestado: a transferência dele pode ser agendada para o dia seguinte.",
        },
      ],
      "0.5.7": [
        {
          title: "FM 27.2.0.",
          text: "A atualização de 9 de dezembro é reconhecida no Game Pass, no Steam e no Mac, e tudo funciona nela como antes.",
        },
        {
          title: "Velocidade de evolução.",
          text: "Escolha ×2, ×3, ×5 ou ×10 para um jogador no separador Evolução, para uma equipa no separador Plantel ou para os jogadores de um país no perfil da sua seleção: enquanto a aplicação estiver aberta, cada subida da habilidade deles conta esse número de vezes.",
        },
        {
          title: "Cláusulas de venda.",
          text: "O contrato de um jogador mostra as percentagens da próxima transferência devidas a outros clubes, e as finanças de um clube as que tem a receber e as que os seus jogadores têm. Ao preparar uma transferência, pode dar ao clube vendedor uma percentagem da próxima transferência ou do lucro.",
        },
        {
          title: "Detalhes do clube.",
          text: "O perfil de um clube mostra a assistência, que pode alterar, as rivalidades e as receitas e despesas rubrica a rubrica.",
        },
        {
          title: "Equipa técnica.",
          text: "Impeça a reforma que o jogo planeia para um membro da equipa técnica, dê-lhe um cargo numa das equipas de formação do clube ou altere a data de nascimento. Os nomes no separador Equipa técnica de um clube abrem o perfil, e a Edição em massa aí abrange toda a equipa técnica.",
        },
        {
          title: "Lista de jogadores.",
          text: "Um filtro pronto de Prodígios, um filtro de jogadores gerados, o valor como coluna para ordenar e filtrar e um filtro de país que também pode procurar a segunda nacionalidade. O perfil de um jogador mostra a personalidade que o jogo lhe dá.",
        },
        {
          title: "Mais novidades.",
          text: "Altere a regra de substituições de uma liga no separador Competições, veja o ranking mundial e os capitães das seleções e use a aplicação em português europeu. A Observação conhece todas as funções do ecrã de táticas.",
        },
        {
          title: "Correções.",
          text: "A margem salarial da Observação é o orçamento salarial que resta ao clube no jogo, as avaliações usam o separador decimal do seu idioma e a janela de transferência avisa quando um empréstimo levaria um jogador ao terceiro clube da época, o que o jogo cancela.",
        },
      ],
      "0.5.6": [
        {
          title: "Imune a despedimento.",
          text: "Torne o seu treinador imune a despedimento: marque Imune a despedimento no perfil dele enquanto o edita.",
        },
        {
          title: "As imagens do próprio jogo.",
          text: "Escudos dos clubes, rostos, bandeiras e logos das competições vêm do próprio jogo quando os seus pacotes gráficos não os têm.",
        },
        {
          title: "Reforçar para o jogo.",
          text: "No dia em que uma equipa joga, Reforçar para o jogo no separador Plantel leva os atributos de todos os jogadores ao máximo, e a app devolve-os no dia seguinte.",
        },
        {
          title: "CA recomendada.",
          text: "Enquanto edita um jogador, a CA que combina com os atributos e as posições dele aparece ao lado da CA dele, e um clique aplica-a.",
        },
        {
          title: "Seleções.",
          text: "O perfil de uma seleção mostra os dados do país, e a avaliação das camadas jovens e as definições do país podem ser alteradas.",
        },
        {
          title: "Mais novidades.",
          text: "Renomeie funcionários, defina a familiaridade tática de uma equipa em qualquer percentagem, escolha um tema claro ou escuro e use a app em português do Brasil. A Observação conhece mais cinco funções, e o separador Evolução regista cada semana de jogo enquanto a app está aberta.",
        },
        {
          title: "Correções.",
          text: "O dinheiro de um clube volta a poder ser alterado nos jogos gravados em que toda alteração era recusada, os erros dizem o que correu mal e as competições sem regras de plantel aparecem no separador Competições. Depois de o jogo carregar um jogo gravado, Recarregar dados lista as alterações anteriores como as de sessões passadas.",
        },
      ],
      "0.5.5": [
        {
          title: "FM 27.1.1.",
          text: "A atualização de 24 de novembro é reconhecida no Game Pass, na Steam e no Mac, e tudo funciona nela como antes. Quando sair uma atualização futura, a app continua a ler as finanças dos clubes e a tática em uso até chegar uma versão que a reconheça.",
        },
        {
          title: "Separador Competições.",
          text: "Veja e altere as regras de plantel de cada competição, como quantos jogadores estrangeiros um plantel pode inscrever, para esta época e a próxima separadamente.",
        },
        {
          title: "Empréstimos.",
          text: "O novo Empréstimo da janela Transferir agenda um empréstimo para o dia seguinte do jogo, dentro ou fora de uma janela de transferências. Define o último dia, a parte do salário que o outro clube paga, uma taxa mensal e, se quiser, uma opção de compra.",
        },
        {
          title: "Receitas.",
          text: "Conjuntos prontos de alterações para um jogador ou um clube: Criar um prodígio, À prova de lesões, Estender a carreira, Deixar o clube rico e Instalações de ponta. Cada uma mostra o que vai mudar antes de gravar qualquer coisa, e um Desfazer reverte tudo.",
        },
        {
          title: "Evolução.",
          text: "A app guarda um registo semanal de cada jogador à medida que lê o jogo, e o perfil do jogador mostra-o num novo separador Evolução: capacidade, potencial, valor e atributos ao longo da sua carreira.",
        },
        {
          title: "Equipas B.",
          text: "O separador Plantel de um clube mostra as equipas B depois das equipas principais, como o Castilla do Real Madrid, e as ações de equipa funcionam nelas também.",
        },
        {
          title: "Avisos mais curtos.",
          text: "As notas dos botões têm uma linha cada, numa caixa pequena em vez de uma faixa longa na janela.",
        },
      ],
      "0.5.4": [
        {
          title: "Transferências no histórico do jogador.",
          text: "Transferir, agora a primeira opção ao mover um jogador, agenda a transferência para o dia seguinte do jogo. O jogo faz a transferência como uma das dele: paga o valor e guarda a transferência no histórico de carreira, com os jogos desta época no clube antigo numa linha própria. “Mover agora” continua a mover o jogador de imediato.",
        },
        {
          title: "Equipa no auge e Destruir.",
          text: "No separador Plantel de um clube, um clique cura, motiva e recupera toda a equipa e leva a coesão e a tática ao máximo; Destruir, depois de uma pergunta, faz o oposto. Um Desfazer reverte qualquer um dos dois, e as ações individuais estão em Mais ações.",
        },
        {
          title: "Traços em lote.",
          text: "Em Mais ações, no separador Plantel de um clube, Traços em lote dá a todos os jogadores da equipa os traços que escolher, ou os remove, e deixa os outros traços como estão. Um Desfazer reverte tudo.",
        },
        {
          title: "Mover todos os funcionários.",
          text: "O separador Equipa técnica de um clube move todos os funcionários para outro clube de uma vez, cada um na mesma função, e um Desfazer traz todos de volta.",
        },
        {
          title: "Seleções.",
          text: "O plantel principal de uma seleção ganha Curar todos, Motivar todos e Recuperar todos, e a tabela mostra energia, ritmo de jogo e moral.",
        },
        {
          title: "Contratos de patrocínio.",
          text: "As finanças de um clube listam os contratos de patrocínio, só de leitura: quanto cada um paga por época e no total, a duração e o que uma despromoção muda.",
        },
        {
          title: "Correção.",
          text: "Em algumas carreiras a verificação dos funcionários falhava mesmo com a leitura certa, o que deixava os funcionários só de leitura e recusava Curar, Coesão máxima e Táticas no máximo. Agora passa.",
        },
      ],
      "0.5.3": [
        {
          title: "A atualização do FM27 de 17 de novembro.",
          text: "No Windows e no macOS, o Game Pass 0.9.2524.0 e a build 26620374 da Steam são versões reconhecidas, e as finanças dos clubes e a tática que a sua equipa joga voltam a ser lidas onde a atualização as moveu.",
        },
        {
          title: "Seleções.",
          text: "O seletor acima da lista de clubes mostra as seleções masculina e feminina de cada país: o plantel de uma seleção, os escalões jovens (Sub-21, Sub-20 e outros) com os respetivos plantéis, e a reputação de cada uma, que pode editar.",
        },
        {
          title: "Prémios das ligas.",
          text: "A visão geral de um clube mostra o que a liga dele paga nesta época, por posição final e por jogo, e os valores podem ser alterados para todos os clubes da liga até ao fim da época.",
        },
        {
          title: "Correção.",
          text: "Um jogo gravado cujos jogadores das camadas jovens nasceram depois de 2020 já não falha na verificação que o editor faz antes de gravar.",
        },
      ],
      "0.5.2": [
        {
          title: "O meu clube.",
          text: "A app abre no clube que treina: quem merece atenção, o dinheiro e as ações do plantel, num só lugar. Sem um clube seu, pode acompanhar um.",
        },
        {
          title: "Paleta de comandos.",
          text: "Ctrl+K (⌘K no Mac) encontra um jogador, um funcionário, um clube ou um comando, e atalhos movem entre os separadores.",
        },
        {
          title: "Observação.",
          text: "Oportunidades no mercado, jogadores parecidos com um que dispensaria, uma comparação com o seu nº 1 na posição dele, relatórios do olheiro para guardar como imagem ou PDF, o plantel num campo e as revelações da formação.",
        },
        {
          title: "Renomear um jogador.",
          text: "Nome, apelido, nome popular e nome completo. O jogo guarda o novo nome nos jogos gravados.",
        },
        {
          title: "Contratos e funcionários.",
          text: "Estenda um contrato por cinco anos com um clique, ou some anos a vários numa edição em massa. Dispense um funcionário, ou todos os de um clube, e traga-os de volta com um Desfazer.",
        },
        {
          title: "Táticas no máximo.",
          text: "No separador Plantel de um clube, leva a familiaridade tática da equipa ao máximo. Os motivos de insatisfação agora usam as palavras do próprio jogo.",
        },
        {
          title: "As suas alterações, guardadas.",
          text: "As alterações de cada carreira ficam no separador Alterações depois de reiniciar, e pode pesquisá-las, filtrá-las e exportá-las.",
        },
        {
          title: "Filtros de clubes.",
          text: "País, liga e reputação; Edição em massa e Exportar usam os clubes que a lista mostra.",
        },
        {
          title: "Russo e japonês.",
          text: "Mais dois idiomas. A atualização da Steam de 12 de novembro também é uma versão reconhecida.",
        },
      ],
    } as Record<string, { title: string; text: string }[]>,
  },

  career: {
    heldBack: "A app não sabe que ficheiro de jogo gravado é este, por isso ainda nada está congelado ou acelerado.",
    heldLast: (frozen, development) => {
      const parts = [
        frozen > 0 && (frozen === 1 ? "1 congelamento" : `${format(frozen)} congelamentos`),
        development > 0 &&
          (development === 1 ? "1 velocidade de evolução" : `${format(development)} velocidades de evolução`),
      ].filter(Boolean);
      if (parts.length === 0) {
        return "Da última vez, algo ficou em espera.";
      }
      const one = parts.length === 1 && frozen + development === 1;
      return `Da última vez, ${parts.join(" e ")} ${one ? "estava ativo" : "estavam ativos"}.`;
    },
    turnOn: "Ativar",
    notNow: "Agora não",
    unseen: "A app nunca viu este ficheiro de jogo gravado, por isso nada está congelado ou acelerado nele.",
    continueHint: "Se for uma carreira que a app conhece, continue-a aqui.",
    continueNamed: (name) => `Continuar “${name}”`,
    continueEarlier: "Continuar os jogos gravados anteriores",
    brings: (frozen, development, count) =>
      [
        frozen > 0 && (frozen === 1 ? "1 congelamento" : `${format(frozen)} congelamentos`),
        development > 0 &&
          (development === 1 ? "1 velocidade de evolução" : `${format(development)} velocidades de evolução`),
        count > 0 && changeCount(count),
      ]
        .filter(Boolean)
        .join(", "),
    newSave: "É um jogo gravado novo",
    test: "Teste",
    menu: "Carreira…",
    title: "Carreira",
    name: "Nome",
    save: "Guardar",
    noFile: "A app não consegue identificar o ficheiro deste jogo gravado, por isso não distingue a carreira de uma cópia dela.",
    testSave: "Jogo gravado de teste",
    testNote: "Um jogo gravado para experimentar coisas. Marcado na linha de estado.",
    frozen: (count) => `Congelados: ${format(count)}`,
    development: (count) => `Velocidades de evolução: ${format(count)}`,
    unfreezeAll: "Descongelar tudo",
    allToNormal: "Tudo ao normal",
    unfrozen: (count) => `${format(count)} descongelados`,
    normalAgain: (count) => `${format(count)} de volta ao ritmo do jogo`,
    close: "Fechar",
    allSpeedsNormal: "Todas as velocidades ao normal",
  },

  tableColumns: {
    menu: "Colunas",
    general: "Geral",
    reset: "Repor colunas",
    resize: (name: string) => `Redimensionar ${name}`,
    sortKey: (place: number) => `Chave de ordenação ${place}`,
    layout: "Esquema",
    layoutDefault: "Predefinido",
    layoutCustom: "Personalizado",
    saveLayout: "Guardar esquema como…",
    layoutName: "Nome do esquema",
    layoutPlaceholder: "Nome do esquema",
    deleteLayout: "Apagar esquema",
    replaceLayout: (name: string) => `Já existe um esquema chamado “${name}”. Substituir?`,
    layoutsFull: (max: number) => `É possível guardar até ${max} esquemas. Apague um primeiro, ou substitua um pelo nome.`,
    ready: {
      wonderkids: "Procura de prodígios",
      contracts: "Controlo de contratos",
      hidden: "Atributos ocultos",
      transfers: "Lista de transferências",
      goalkeepers: "Análise de guarda-redes",
      physical: "Desempenho físico",
    },
  },

  listRows: {
    picked: (count) => count === 1 ? "1 selecionada" : `${format(count)} selecionadas`,
    cut: (max) => `Shift+clique seleciona até ${format(max)} linhas`,
    clear: "Limpar",
    menu: "Ações da linha",
    open: "Abrir perfil",
    favourite: "Adicionar aos favoritos",
    unfavourite: "Remover dos favoritos",
    copyUid: "Copiar UID",
    copyName: "Copiar nome",
    massEdit: "Edição em massa…",
    cellChanges: "Alterações na lista",
    cellProblem: (name: string, problem: string) => `${name}: ${problem}`,
  },

  appearance: {
    menu: "Aspeto…",
    title: "Aspeto",
    scale: "Escala da interface",
    density: "Densidade das tabelas",
    compact: "Compacta",
    normal: "Normal",
    comfortable: "Confortável",
    bands: "Cores dos atributos",
    bandColour: (from: number, to: number) => `Cor de ${from}–${to}`,
    limit: (band: number) => `Valor mais alto do escalão ${band}`,
    reset: "Repor",
    clubAccent: "Cor de destaque do meu clube",
    clubAccentNote: "Usa a cor do emblema do seu clube.",
    clubTheme: "Tema dinâmico do clube",
    clubThemeNote: "Mostra as cores do clube no seu perfil e nos dos seus jogadores.",
    close: "Fechar",
  },

  profileTabs: {
    tabs: {
      overview: "Visão geral",
      attributes: "Atributos",
      tactics: "Tática",
      contract: "Contrato",
      health: "Saúde",
      personal: "Pessoal",
      progress: "Evolução",
      history: "Histórico",
    },
    staffTabsLabel: "Secções do perfil do funcionário",
    hasChanges: "tem alterações",
    fullWindow: "Janela inteira",
    besideList: "Ao lado da lista",
    none: "Nenhuma",
    frozen: "Congelado",
    frozenParts: { attributes: "Atributos", fitness: "Energia e ritmo de jogo", positions: "Posições" },
    noHistory: "Ainda nada foi alterado aqui com o editor",
    roleFit: {
      title: "Encaixe na função",
      showAll: (n: number) => `Mostrar tudo (${format(n)})`,
      showFewer: "Mostrar menos",
      lowestNote: "Subir os atributos principais mais baixos é o que mais sobe o encaixe.",
    },
  },

  openProfiles: {
    label: "Perfis abertos",
    notApplied: "alterações não aplicadas",
    close: "Fechar separador",
    pin: "Fixar separador",
    unpin: "Desafixar separador",
    menu: "Ações do separador",
    closeOne: "Fechar",
    closeOthers: "Fechar os outros",
    back: "Recuar",
    forward: "Avançar",
    noBack: "Nenhum perfil antes",
    noForward: "Nenhum perfil depois",
    pair: "Dois perfis lado a lado",
    single: "Um perfil",
    openInTab: "Abrir num novo separador",
    reopen: "Reabrir o perfil fechado",
  },

  errors,
};

