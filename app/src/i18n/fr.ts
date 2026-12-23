// The French text of the UI: the same shape as `en.ts` (a missing or extra key fails the build), in the French of
// France, whose conventions the dates and numbers follow too (see `index.ts`). It speaks to the player as "vous", as
// FM's French does ("Voulez-vous vraiment quitter ?", "Cliquez pour voir"). The comments in `en.ts` say what each
// string is for.
//
// The football words are the game's own: FM27 keeps every language in `languages.fmf`, and matching its English and
// French strings by key names attributes, positions, traits, roles, clauses, squad statuses and jobs as the French game
// does ("Finition", "Niveau actuel", "Forme physique", "Libre de tout contrat"). The editor's own text is translated
// here: freezing is "bloquer", as the game's "Bloquer attributs" has it, and a mass edit a "modification groupée".
//
// French puts the singular after 0 and 1 and the plural after the rest ("0 joueur", "1 joueur", "2 joueurs"), and the
// words after a count agree with its noun ("1 modification appliquée", "3 modifications appliquées"). A player, a
// member of staff and a club are all masculine nouns here. French typography wants a no-break space before : ; ? ! and
// %, and inside « » ("\u00a0" below).

import type { Concern, Entity, OpportunityKind } from "../types";
import type { ErrorTexts, Strings } from "./en";
import { fieldName } from "./fieldNames";
import { reasonText } from "./reasons";
import { placeNameFR, REASONS_FR } from "./reasons/fr";

const numbers = new Intl.NumberFormat("fr-FR");
const percents = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** A count or an amount with the thousands separators of the language: "12 345". */
const format = (value: number) => numbers.format(value);

/** Whether a count takes the plural: French puts the singular after 0 and 1 ("0 joueur", "1 joueur", "2 joueurs"). */
const plural = (count: number) => Math.abs(count) >= 2;

/** The same for a count the caller has as text already ("45", "1 234"). */
const pluralText = (value: string) => plural(Number(value.replace(/[^\d.-]/g, "")));

/** A count and its noun, singular or plural: "0 joueur", "1 joueur", "12 345 joueurs". */
const counted = (count: number, one: string, many: string) => `${format(count)} ${plural(count) ? many : one}`;

/** The "s" of a word that agrees with a count: "1 modification appliquée", "3 modifications appliquées". */
const agree = (count: number) => (plural(count) ? "s" : "");

/** "0 modification", "1 modification", "12 345 modifications". A change is feminine: "modification appliquée". */
const changes = (count: number) => counted(count, "modification", "modifications");

/** For the places that say how many changes there are, which may be none: "Aucune modification", "3 modifications". */
const changeCount = (count: number) => (count === 0 ? "Aucune modification" : changes(count));

/** "1 joueur", "12 joueurs". */
const playerCount = (count: number) => counted(count, "joueur", "joueurs");

/** "1 valeur laissée telle quelle", "12 valeurs laissées telles quelles". */
const valuesLeftAlone = (count: number) =>
  plural(count) ? `${format(count)} valeurs laissées telles quelles` : `${format(count)} valeur laissée telle quelle`;

/** "jour" or "jours" after a count the caller has as text. */
const days = (value: string) => (pluralText(value) ? "jours" : "jour");

/** What each list holds, for one and for many; all three nouns are masculine, so the words around them are too. */
const nouns: Record<Entity, { one: string; many: string }> = {
  player: { one: "joueur", many: "joueurs" },
  staff: { one: "membre du staff", many: "membres du staff" },
  club: { one: "club", many: "clubs" },
};

/** "237 joueurs", "1 membre du staff", "12 clubs". */
const entityCount = (entity: Entity, count: number) => counted(count, nouns[entity].one, nouns[entity].many);

/** "de" before a name, elided before a vowel: "de Lyon", "d'Arsenal". */
const de = (name: string) => (/^[aeiouàâäæéèêëîïôöœùûü]/i.test(name) ? `d'${name}` : `de ${name}`);

/** A text with a capital: "Ce joueur". */
const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Squad statuses, by the codes contracts hold them as (see `en.ts`); named as the game's French text names them (14,
 * which it has no name for, after its "Titulaire régulier" and "Équipe B").
 */
const SQUAD_STATUSES: Partial<Record<number, string>> = {
  1: "Joueur vedette",
  2: "Joueur important",
  3: "Titulaire régulier",
  4: "Joueur de rotation",
  5: "Super sub",
  7: "Joueur secondaire",
  9: "Remplaçant en cas de crise",
  10: "Jeune espoir sur le point de percer",
  11: "Jeune prometteur",
  13: "Jeune",
  14: "Titulaire régulier en équipe B",
  15: "Gardien titulaire",
  16: "Gardien en coupe",
  17: "Gardien en coupe nationale",
  20: "Remplaçant",
  21: "Remplaçant en cas de crise (gardien)",
  22: "Pas utile à l'équipe",
};

/** The kinds of contract (see `en.ts`). */
const CONTRACT_TYPES: Partial<Record<number, string>> = {
  0: "Contrat à temps partiel",
  1: "Contrat à temps plein",
  2: "Contrat amateur",
  3: "Contrat jeune",
  4: "Sans contrat",
  8: "Contrat senior",
  10: "Contrat salaire minimum senior",
  11: "Contrat senior",
};

/** The name of the field a failure names. */
const field = (key: string | undefined) => fieldName(fr, key ?? "");

/** A day the commands name as "20280131", written out in the language's own way. */
const dayText = (value: string | undefined) => {
  const [y, m, d] = [Number(value?.slice(0, 4)), Number(value?.slice(4, 6)), Number(value?.slice(6, 8))];
  return new Date(y, m - 1, d).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
};

/** The same in quotes, for the middle of a sentence: « Finition ». */
const quoted = (key: string | undefined) => `«\u00a0${field(key)}\u00a0»`;

/** The noun of the kind of record a failure names, or "enregistrement" when it names none; all are masculine. */
const recordNoun = (entity: string | undefined) =>
  entity === "player" || entity === "staff" || entity === "club" ? nouns[entity].one : "enregistrement";

/** That noun after "ce", which takes a t before a vowel: "ce joueur", "cet enregistrement". */
const thisRecord = (entity: string | undefined) => {
  const noun = recordNoun(entity);
  return /^[aeiouéè]/i.test(noun) ? `cet ${noun}` : `ce ${noun}`;
};

/** The reasons the Rust side gives for a field that cannot be changed some way. */
const UNSUPPORTED: Partial<Record<string, string>> = {
  "a date can only be set or moved by years": "une date peut seulement être fixée ou décalée d'années",
  "only a date can be moved by years": "seule une date peut être décalée d'années",
  "it is changed one person at a time": "il se modifie une personne à la fois",
  "the new value is not one of the game's own records of that kind":
    "la nouvelle valeur ne fait pas partie des enregistrements du jeu de ce type",
  "the in-game date is not known": "la date du jeu n'est pas connue",
};

const reload = "rechargez les données et réessayez";

/** The lists of a club's staff, as `staff.noRoom` names them. */
const STAFF_DEPARTMENTS: Partial<Record<string, string>> = {
  medical: "du staff médical",
  coaching: "des préparateurs",
  scouting: "des recruteurs",
};

/**
 * The kinds of contract clauses and bonuses, by the codes contracts hold them as (see `en.ts`); named as the game's
 * French contract screen names them, the release clauses after its "Clause libératoire (clubs étrangers)".
 */
const CLAUSE_NAMES_FR: Partial<Record<number, string>> = {
  0: "Clause libératoire minimum",
  1: "Clause de départ en cas de relégation",
  2: "Clause de départ si le club ne monte pas",
  3: "Augmentation annuelle du salaire",
  4: "Augmentation de salaire en cas de montée",
  5: "Baisse de salaire en cas de relégation",
  6: "Clause de départ en cas d'offre de poste dans un staff",
  8: "Pourcentage sur la revente",
  9: "Pourcentage sur bénéfice de la revente",
  10: "Prime de buts inscrits (saison)",
  11: "Prolongation d'un an après matchs de championnat (dernière saison)",
  12: "Clause pour égaler le plus gros salaire",
  13: "Salaire après nombre d'apparitions en championnat",
  14: "Augmentation de salaire en cas de montée dans l'élite",
  15: "Baisse de salaire en cas de relégation de division d'élite",
  16: "Clause libératoire (clubs étrangers)",
  17: "Clause libératoire (clubs nationaux de division supérieure)",
  18: "Clause libératoire (clubs nationaux)",
  19: "Salaire après sélections internationales",
  20: "Pourcentage du salaire pris en charge par le sponsor",
  21: "Pourcentage des recettes guichet reversé au joueur",
  22: "Option de prolongation de contrat par le club",
  23: "Renoncement à la compensation (club) en cas d'offre de poste à responsabilités",
  25: "Prolongation d'un an après matchs de championnat (dernière saison et promotion)",
  26: "Prolongation d'un an après matchs de championnat (dernière saison et relégation évitée)",
  27: "Clause libératoire (clubs en Ligue des champions de l'UEFA)",
  28: "Clause de contrat garanti en MLS",
  29: "Prolongation de contrat en cas de montée",
  30: "Clause libératoire en cas de blessure",
  31: "Clause libératoire (clubs en compétition continentale)",
  32: "Prime de match",
  33: "Prime de but",
  34: "Prime de cages inviolées",
  37: "Prime de sélection",
  38: "Prime de remplaçant non utilisé",
  39: "Prime de passe décisive",
  40: "Prime de passes décisives (saison)",
  41: "Prime de buts et de passes décisives combinés (saison)",
  54: "Non affichée dans le jeu (54)",
  55: "Clause de départ active de relégation",
  56: "Clause de départ active de non-promotion",
  58: "Non affichée dans le jeu (58)",
  63: "Non affichée dans le jeu (63)",
};

/**
 * Players' traits (preferred moves), by their bit in the game's mask (see `en.ts`); the game's French names, and for
 * the few it has none for (48, 49, 53, 54) a name in its words.
 */
const TRAIT_NAMES_FR: readonly (string | undefined)[] = [
  "Court avec le ballon sur le flanc gauche",
  "Court avec le ballon sur le flanc droit",
  "Court avec le ballon dans l'axe",
  "Rentre dans la surface adverse",
  "Prend les espaces",
  "Se projette vers l'avant dès que possible",
  "Joue court et simple",
  "Tente souvent des ouvertures dans le dos de la défense",
  "Tire de loin",
  "Tire avec puissance",
  "Place ses frappes",
  "Brosse le ballon",
  "Aime crocheter le gardien",
  "Aime jouer à la limite du hors-jeu",
  "Utilise son extérieur du pied",
  "Marque de près son adversaire",
  "Resserre ses adversaires",
  "S'en prend aux arbitres",
  "Joue dos au but",
  "Décroche pour récupérer le ballon",
  "Joue en une-deux",
  "Aime lober le gardien",
  "Dicte son rythme",
  "Tente des retournés",
  "Cherche à faire une passe plutôt que de marquer",
  "Ne joue pas en profondeur",
  "Ralentit le jeu",
  "Déborde son adversaire",
  "Met le ballon sur son pied droit pour dribbler",
  "Met le ballon sur son pied gauche pour dribbler",
  "Conserve la balle",
  "Arrive tard dans la surface adverse",
  "Ne dégage pas sous pression",
  "Reste toujours en défense",
  "Évite de jouer sur son pied faible",
  "Tente des gestes techniques",
  "Tente des coups francs lointains",
  "Se jette pour tacler",
  "Ne se jette pas pour tacler",
  "Repique dans l'axe depuis les ailes",
  "Joue le long de la ligne de touche",
  "Sait jouer avec le public",
  "Tente des tirs instantanés",
  "Tente des passes de loin",
  "Aime recevoir le ballon dans les pieds",
  "Joue les coups francs avec puissance",
  "Aime dribbler ses adversaires plusieurs fois",
  "Tente d'orienter le jeu sur les ailes",
  "Prendra sa retraite au sommet",
  "Jouera au football le plus longtemps possible",
  "Peut effectuer de longues touches",
  "Court souvent avec le ballon",
  "Court rarement avec le ballon",
  "Tente d'améliorer son mauvais pied",
  "Pivot statique",
  "Effectue des touches longues pour lancer des contre-attaques",
  "Se retient de tirer de loin",
  "Repique dans l'axe depuis l'aile gauche",
  "Repique dans l'axe depuis l'aile droite",
  "Centre rapidement",
  "Sort de la défense balle au pied",
  // Bits 61 and 62: the game shows no trait for them.
  undefined,
  undefined,
  "Joue au pied",
];

/** What a check is about, from the key a failure gives, with a capital. */
const checkName = (key: string | undefined) => {
  const name = (fr.checks as Partial<Record<string, string>>)[key ?? ""] ?? key ?? "";
  return capital(name);
};

/** The name of a job code a failure gives, as `jobs` below has it. */
const jobName = (code: string | undefined) => (fr.jobs as Partial<Record<number, string>>)[Number(code)] ?? code;

const errors: ErrorTexts = {
  "subs.notInLayout": () => "Les règles de remplacement sont indisponibles.",
  "subs.notOffered": () => "Cette règle de remplacement ne peut pas être sélectionnée.",
  "subs.noSettings": () => "Aucune phase commencée de cette compétition ne définit de règle de remplacement.",
  "team.nobodyInjured": () => "Personne n'est blessé dans cette équipe.",
  "development.targetDate": () => "Choisissez une date après celle du jeu.",
  "development.targetLow": (p) =>
    p.ability
      ? `Il a déjà ${p.ability} de niveau actuel\u00a0: choisissez une valeur plus haute.`
      : "Il a déjà autant de niveau actuel.",
  "development.targetHigh": (p) =>
    p.potential ? `C'est au-dessus de son potentiel de ${p.potential}.` : "C'est au-dessus de son potentiel.",
  "development.targetFast": () =>
    "Il faudrait plus de +20 par mois\u00a0: choisissez une date plus tardive ou un objectif plus bas.",
  "team.noCohesion": () =>
    "L'éditeur ne peut pas lire la cohésion de cette équipe\u00a0: cette version du jeu n'a pas été vérifiée pour " +
    "cela, ou aucun de ses joueurs n'a d'entrée pour le club.",
  "boost.noDate": () =>
    "L'éditeur ne peut pas lire la date du jeu et ne sait donc pas quand la journée du match se termine.",
  "boost.noMatch": (p) =>
    p.next
      ? "Cette équipe ne joue pas aujourd'hui\u00a0: le boost ne vaut que pour un jour de match. " +
        `Son prochain match est le ${dayText(p.next)}.`
      : "Cette équipe ne joue pas aujourd'hui\u00a0: le boost ne vaut que pour un jour de match.",
  "boost.noFixtures": () =>
    "L'éditeur ne peut pas lire les matchs dans cette version du jeu et ne sait donc pas quand il y a un jour de match.",
  "template.name": () => "Donnez un nom au modèle.",
  "template.empty": () => "Aucune des modifications choisies n'est une valeur qu'un modèle peut garder.",
  "template.mixed": () => "Un modèle garde des valeurs d'un seul type. Choisissez seulement des modifications de joueurs, de staff ou de clubs.",
  "template.full": () => "Il n'y a plus de place pour un modèle. Supprimez-en un d'abord.",
  "team.noTactics": () =>
    "L'éditeur ne peut pas lire à quel point cette équipe connaît sa tactique\u00a0: cette version du jeu n'a pas " +
    "été vérifiée pour cela, ou l'équipe ne joue pas une tactique que vous choisissez.",
  "guard.unknownBuild": () =>
    "FMLibreEditor n'a pas été vérifié avec cette version du jeu\u00a0; il n'y écrit donc pas. «\u00a0Modifier quand " +
    "même\u00a0», dans l'avis en haut, active la modification.",
  "guard.failed": (p) =>
    `${checkName(p.check)}\u00a0: échec des vérifications dans cette version du jeu\u00a0; FMLibreEditor n'y touche ` +
    "donc pas.",
  "edit.unknownField": (p) => `Il n'y a ici aucun champ modifiable nommé «\u00a0${p.field}\u00a0».`,
  "edit.outOfRange": (p) =>
    `${p.value} n'est pas une valeur valide pour ${quoted(p.field)}\u00a0: ce champ accepte de ${p.min} à ${p.max}.`,
  "edit.notADate": (p) => `${p.value} n'est pas une date valide pour ${quoted(p.field)}.`,
  "edit.notAChoice": (p) => `${p.value} ne fait pas partie des valeurs que ${quoted(p.field)} accepte.`,
  "edit.taken": (p) =>
    `Le numéro de maillot ${p.value} est déjà pris\u00a0: ${p.name ?? `le joueur avec l'UID ${p.uid}`} le porte.`,
  "edit.unsupported": (p) =>
    `Le champ ${quoted(p.field)} ne peut pas être modifié ainsi\u00a0: ${UNSUPPORTED[p.reason] ?? p.reason}.`,
  "edit.moved": (p) => `${capital(thisRecord(p.entity))} a changé de place dans la mémoire du jeu\u00a0; ${reload}.`,
  "edit.noRecord": (p) =>
    `Le champ ${quoted(p.field)} ne peut pas être modifié ici\u00a0: son enregistrement manque ou ne passe pas les ` +
    "vérifications.",
  "edit.unset": (p) => `Le champ ${quoted(p.field)} n'a pas de valeur dans le jeu\u00a0; il n'a donc pas été touché.`,
  "edit.implausible": (p) =>
    `Le champ ${quoted(p.field)} vaut ${p.value}, une valeur qu'il ne peut pas avoir\u00a0; par sécurité, il n'a pas ` +
    "été touché.",
  "edit.notApplied": (p) => `Champ ${quoted(p.field)}\u00a0: ${p.wrote} a été écrit, mais la relecture donne ${p.read}.`,
  "edit.conflict": (p) =>
    `Le champ ${quoted(p.field)} vaut maintenant ${p.found}, et non ${p.expected}\u00a0: le jeu l'a modifié entre-temps.`,
  "move.moved": () => `Le joueur a changé de place dans la mémoire du jeu\u00a0; ${reload}.`,
  "move.notAClub": () => "Ce club n'a pas d'équipe première que le joueur puisse rejoindre.",
  "move.freeAgent": () =>
    "Le joueur est libre de tout contrat\u00a0: il n'a pas de club à quitter, ni avec lequel faire un échange.",
  "move.sameClub": () => "Le joueur est déjà dans ce club.",
  "move.onLoan": () =>
    "Le joueur est en prêt\u00a0: rappelez-le d'abord de son prêt, ou rendez le prêt définitif, dans la partie Prêt de " +
    "son profil.",
  "move.bTeam": () =>
    "Il joue dans l'équipe réserve de son club, que le jeu tient pour un club à part. Arrangez le transfert pour le lendemain\u00a0: le jeu le fera lui-même.",
  "move.notOnLoan": () => "Le joueur n'est pas en prêt.",
  "move.playerCoach": () =>
    "Les joueurs-entraîneurs ne peuvent pas être transférés\u00a0: ils font aussi partie du staff.",
  "move.unusualContract": () => "Le contrat du joueur n'est pas un simple contrat de joueur.",
  "move.humanClub": () =>
    "Le joueur est dans un club dirigé par un entraîneur humain, et l'éditeur ne trouve pas encore les compositions " +
    "d'équipe de ce club dans cette version du jeu pour l'en retirer\u00a0; il ne peut quitter ce club que dans le jeu " +
    "lui-même.",
  "move.menAndWomen": () => "L'un des clubs est un club masculin et l'autre un club féminin.",
  "move.notListed": () => "Les listes de l'effectif ne contiennent pas le joueur là où elles le devraient.",
  "move.noRoom": (p) =>
    `La liste de l'effectif du club n'a plus de place pour un autre joueur (${p.players} actuellement), et l'éditeur ` +
    "ne peut pas l'agrandir ici.",
  "sign.noPool": () =>
    "L'éditeur ne trouve pas où le jeu garde ses contrats dans cette version\u00a0; il ne peut donc pas en donner un à " +
    "un joueur libre.",
  "sign.poolFull": () =>
    "Le jeu n'a plus de place pour un autre contrat tant qu'il n'en crée pas un lui-même, comme il le fait au fil des " +
    "jours\u00a0: avancez d'un jour dans le jeu, puis réessayez.",
  "arrange.unknown": () => "L'éditeur ne trouve pas où le jeu garde ses transferts dans cette version du jeu.",
  "arrange.underWay": () => "Le joueur a déjà un déplacement convenu, ou une offre qui n'a pas encore de réponse.",
  "arrange.noMemory": () =>
    "L'éditeur n'a pas pu réserver de mémoire dans le jeu pour cela\u00a0: le système ne l'a pas laissé exécuter pour " +
    "lui les fonctions propres au jeu.",
  "arrange.made": () =>
    "Le jeu a déjà effectué ce transfert, ou a modifié ce que sa préparation avait écrit\u00a0: il ne peut pas être " +
    "annulé.",
  "sign.noModel": () =>
    "Le club n'a aucun joueur sous simple contrat avec son équipe première sur lequel calquer le nouveau contrat.",
  "sign.noDate": () => "L'éditeur ne parvient pas à lire la date du jeu, à laquelle commence le nouveau contrat.",
  "loan.end": (p) => `Le prêt doit se terminer après son arrivée et au plus tard avec son contrat\u00a0: entre le ${dayText(p.earliest)} et le ${dayText(p.latest)}.`,
  "loan.noModel": () => "Le jeu n'a pas de prêt à lui en cours sur lequel modeler celui-ci. Réessayez après un jour de jeu.",
  "move.sellOn": () => "Saisissez un pourcentage de 1 à 50.",
  "move.sellOnLayout": () => "Cette version du jeu ne gère pas la clause de revente.",
  "move.profitShare": () => "Saisissez une part du profit de 1 à 50 %.",
  "move.profitShareLayout": () => "Cette version du jeu ne gère pas le partage du profit de la revente.",
  "move.bothShares": () => "Le jeu ne verse qu'un seul pourcentage sur la prochaine vente. Indiquez celui de la vente ou celui du profit, pas les deux.",
  "move.outOfRange": (p) =>
    `${p.value} n'est pas une valeur valide pour ${quoted(p.field)}\u00a0: ce champ accepte de ${p.min} à ${p.max}.`,
  "move.changed": () => `Le jeu a modifié cette mémoire entre-temps\u00a0; ${reload}.`,
  "move.notApplied": () => "La mémoire a été écrite, mais la relecture donne autre chose.",
  "retirement.unknown": () =>
    "L'éditeur ne trouve pas les départs à la retraite prévus dans cette version du jeu.",
  "retirement.none": () =>
    "Le jeu n'a pas prévu le départ à la retraite de ce joueur, qui compte déjà continuer à jouer.",
  "clause.noContract": () => "Le joueur n'a pas de contrat.",
  "clause.missing": () => `Cette clause n'est plus dans le contrat\u00a0; ${reload}.`,
  "clause.notInClause": (p) =>
    `Cette clause n'a pas ${p.field === "clause.amount" ? "de montant" : "de condition"} à modifier.`,
  "clause.same": () => "Le contrat contient déjà cela.",
  "clause.noRoom": () =>
    "La liste des clauses du contrat n'a plus de place, et l'éditeur ne peut pas l'agrandir\u00a0; modifiez plutôt " +
    "une clause existante.",
  "heal.notInjured": () => "Le joueur n'a aucune blessure à soigner.",
  "ban.notBanned": () => "Le joueur n'a aucune suspension à lever.",
  "relation.missing": () =>
    `Cette nationalité ou cette formation n'est plus dans la liste du joueur\u00a0; ${reload}.`,
  "relation.noRoom": () =>
    "La liste du joueur n'a plus de place, et l'éditeur ne peut pas l'agrandir ici\u00a0; modifiez plutôt l'une de " +
    "ses entrées.",
  "relation.target": () => "Ce n'est pas un pays ou un club du jeu du type que cette entrée accepte.",
  "relation.same": () => "Le joueur a déjà cela.",
  "relation.rule": (p) => `La règle de formation ${p.rule} ne fait pas partie de celles que l'éditeur écrit.`,
  "staff.you": () => "C'est vous, l'entraîneur que vous contrôlez.",
  "staff.unemployed": () => "Ce membre du staff n'a pas de club.",
  "staff.role": () =>
    "Le club ou l'une de ses équipes désigne directement ce membre du staff (comme un club désigne un entraîneur qui " +
    "est aussi son directeur sportif)\u00a0; c'est le jeu lui-même qui le déplace.",
  "staff.notListed": () => "Les listes du staff du club ne le contiennent pas là où elles le devraient.",
  "staff.noRoom": (p) =>
    `La liste ${STAFF_DEPARTMENTS[p.department] ?? `«\u00a0${p.department}\u00a0»`} du club n'a plus de place pour ` +
    `quelqu'un d'autre (${p.staff} actuellement), et l'éditeur ne peut pas l'agrandir ici.`,
  "names.unknown": () =>
    "L'éditeur ne trouve pas où le jeu range les noms des personnes dans cette version du jeu, et ne peut donc pas " +
    "les modifier.",
  "names.noRoom": (p) =>
    `Le jeu n'a pas de place pour un autre nouveau ${({ first: "prénom", last: "nom de famille", common: "nom utilisé communément" } as Record<string, string>)[p.table] ?? "nom"} pour le moment. ` +
    "Il en fait lui-même à mesure que de nouveaux joueurs et membres du staff arrivent ; ou sauvegardez la " +
    "partie, rechargez la sauvegarde et réessayez.",
  "names.same": () => "C'est déjà ce nom.",
  "names.bad": (p) =>
    `Un prénom ou un nom de famille ne peut pas être vide, et aucun nom ne peut commencer ou finir par une espace, contenir de caractères de contrôle ni dépasser ${p.max} octets.`,
  "stadium.none": () => "Impossible de lire le stade où joue l'équipe première du club.",
  "stadium.shared": (p) =>
    `${p.holders} éléments du jeu portent le même nom que ce stade\u00a0; il ne peut pas être changé pour le stade seul.`,
  "stadium.nameLength": (p) =>
    `Le nouveau nom de ce stade doit occuper de ${p.min} à ${p.max} octets pour tenir là où le jeu le garde\u00a0; ` +
    `celui-ci en occupe ${p.bytes}.`,
  "stadium.badName": () =>
    "Le nom d'un stade ne peut pas être vide, commencer ou finir par une espace, ni contenir de caractères de contrôle.",
  "staff.job": (p) =>
    `L'éditeur ne déplace pas encore les membres du staff dont la fonction est «\u00a0${jobName(p.job)}\u00a0», et ne ` +
    "donne pas cette fonction.",
  "staff.directorTaken": (p) =>
    `Le club a déjà un directeur sportif\u00a0: ${p.name ?? "une autre personne"}. Donnez une autre fonction à ce ` +
    `membre du staff dans ce club, ou déplacez d'abord ${p.name ?? "cette personne"}.`,
  "staff.team": () => "Choisissez une équipe de ce club.",
  "staff.teamJob": () => "Cette fonction est réservée à l’équipe première.",
  "staff.managerTaken": (p) =>
    `L’équipe a déjà un entraîneur\u00a0: ${p.name ?? "une autre personne"}. Donnez une autre fonction à ce membre du ` +
    `staff dans ce club, ou déplacez d'abord ${p.name ?? "cette personne"}.`,
  "staff.yourClub": () =>
    "Vous dirigez ce club. Donnez une autre fonction à ce membre du staff dans ce club\u00a0: FMLibreEditor ne prend " +
    "jamais votre place.",
  "staff.noJob": () => "Choisissez la fonction qu'il occupera dans le club.",
  "staff.noModel": (p) =>
    p.staff === "0"
      ? "Ce club n'a aucun staff\u00a0: le jeu n'en garde pas dans les clubs des championnats qui ne sont pas jouables " +
        "dans cette partie."
      : "Aucun membre du staff de ce club n'a de contrat complet à lui sur lequel calquer un nouveau contrat.",
  "squad.noTeam": () => `Le club n'a pas cette équipe, ou elle ne passe pas les vérifications\u00a0; ${reload}.`,
  "captain.notInTeam": () =>
    "Le joueur ne joue pas dans cette équipe\u00a0; seul un joueur de l'équipe elle-même peut en être capitaine.",
  "captain.unchanged": () => "Le joueur a déjà ce rôle.",
  "session.notRunning": () =>
    "Football Manager 27 n'est pas lancé. Lancez le jeu, chargez une partie et réessayez.",
  "session.noSuchProcess": (p) => `Il n'y a aucun ${p.exe ?? "fm.exe"} avec le PID ${p.pid}.`,
  "session.severalRunning": (p) =>
    `${p.count} copies de ${p.exe ?? "fm.exe"} sont lancées (${p.pids})\u00a0; choisissez-en une.`,
  "session.pluginNotLoaded": () =>
    "Les données du jeu ne sont pas encore chargées\u00a0; attendez le menu principal et réessayez.",
  "session.unsupportedEdition": (p) => `FM${p.edition} n'est pas encore pris en charge.`,
  "session.unknownEdition": () => "Impossible de déterminer de quel Football Manager il s'agit.",
  "session.playersNotFound": () =>
    "La liste des joueurs est introuvable\u00a0; chargez une partie (le menu principal ne suffit pas) et réessayez.",
  "memory.win32": (p) => `Windows a refusé une opération (${p.operation}, erreur ${p.code}).`,
  "memory.read": (p) => `Impossible de lire la mémoire du jeu (erreur système ${p.code}).`,
  "memory.write": (p) => `Impossible d'écrire dans la mémoire du jeu (erreur système ${p.code}).`,
  "memory.readOnly": () => "Le jeu a été ouvert en lecture seule\u00a0; Windows n'a pas autorisé l'écriture.",
  "memory.notWritable": () =>
    "Cette adresse ne fait pas partie de la mémoire de données modifiable du jeu\u00a0; rien n'y a été écrit.",
  "memory.invalidPe": () => "Impossible de lire le module du jeu.",
  "memory.invalidMachO": () => "Impossible de lire le module du jeu.",
  "memory.mach": (p) => `macOS a refusé une opération (${p.operation}, erreur ${p.code}).`,
  "memory.posix": (p) => `macOS a refusé une opération (${p.operation}, errno ${p.code}).`,
  "guard.saveChanged": () =>
    "Le jeu a chargé une partie, ou est revenu à son menu principal, depuis que FMLibreEditor l'a lu\u00a0: rien n'est " +
    "modifié tant que vous ne rechargez pas les données.",
  "memory.noBridge": () =>
    "macOS ne laisse pas FMLibreEditor accéder au jeu\u00a0: le jeu a été lancé sans le bridge de FMLibreEditor. " +
    "Installez le bridge, puis relancez le jeu depuis Steam.",
  "memory.bridge": (p) => `Le bridge de FMLibreEditor dans le jeu n'a pas transmis la mémoire (${p.reason}).`,
  "scout.noClub": () =>
    "Vous ne dirigez aucun club dans cette partie\u00a0: il n'y a personne pour qui recruter.",
  "scout.noTactic": (p) => `Impossible de lire dans le jeu la tactique ${de(p.club ?? "")}.`,
  "scout.notPlaced": () => "Le joueur n'occupe aucun poste de la tactique.",
  "scouting.noTactic": () => "Le jeu n'a pas de tactique pour cette équipe.",
  "scout.unknownRole": (p) => `L'éditeur ne connaît pas le rôle ${p.role}.`,
  "setup.steamRunning": () =>
    "Steam est ouvert\u00a0: les options de lancement de FM27 n'ont donc pas été touchées\u00a0; le bridge lui-même est " +
    "installé. Quittez Steam et réessayez, ou saisissez vous-même l'option de lancement dans Steam.",
  "setup.noSteamAccount": () =>
    "Aucun compte Steam n'a été trouvé sur ce Mac\u00a0; ouvrez Steam et connectez-vous au moins une fois.",
  "setup.noLibrary": (p) => `Il manque un fichier du bridge dans l'application\u00a0: ${p.path}`,
  "setup.unknownConfig": (p) =>
    `${p.path} n'a pas un format que FMLibreEditor connaît\u00a0; il n'a donc pas été touché.`,
  "setup.io": (p) => `${p.path}\u00a0: ${p.error}`,
  "app.internal": () => "Une erreur inattendue s'est produite dans l'application.",
  "app.notConnected": () => "Pas de connexion au jeu.",
  "app.notFound": (p) =>
    `Aucun ${recordNoun(p.entity)} avec l'ID ${p.uid} dans les listes\u00a0; rechargez les données.`,
  "app.dataChanged": () => `Ces données ont changé dans le jeu\u00a0; ${reload}.`,
  "app.noChange": (p) => `La modification ${p.id} n'existe pas.`,
  "app.alreadyUndone": () => "Cette modification a déjà été annulée.",
  "app.historyOnly": () => "Cette modification a été faite avant la dernière connexion de l'application et l'annuler demandait la mémoire du jeu telle qu'elle était alors\u00a0: remettez-la à la main.",
  "app.history": (p) => `L'historique n'a pas pu être effacé\u00a0: ${p.reason}`,
  "export.failed": (p) => `Impossible d'écrire le fichier\u00a0: ${p.reason}`,
  "export.notAllowed": (p) =>
    `FMLibreEditor ne peut pas écrire dans ${p.folder}. Si macOS a demandé s'il pouvait utiliser votre dossier ` +
    "Documents, autorisez-le dans Réglages Système › Confidentialité et sécurité › Fichiers et dossiers, puis exportez " +
    "à nouveau.",
  "export.noFolder": () => "Il n'y a aucun dossier où exporter.",
  "export.notExported": () => "Ce n'est pas un fichier exporté par FMLibreEditor.",
  "export.openFailed": (p) => `Impossible de l'ouvrir\u00a0: ${p.reason}`,
  "mass.noOperations": () => "Choisissez au moins un champ à modifier.",
  "mass.tooMany": (p) =>
    `Il y a ${p.count} résultats. Pour une modification groupée, réduisez la recherche ou les filtres à ${p.limit} ` +
    "au maximum.",
  "recipe.tooOld": (p) =>
    `Le joueur a ${p.age} ans\u00a0: cette recette est destinée aux joueurs de ${p.oldest} ans ou moins.`,
  "recipe.ageUnknown": () => "L'âge du joueur n'est pas connu, et cette recette en dépend.",
  "recipe.outOfDate": () => "Cet aperçu n'est plus à jour. Rouvrez la recette.",
  "mass.outOfDate": () => "Cet aperçu n'est plus à jour. Relancez l'aperçu de la modification groupée.",
};

export const fr: Strings = {
  attributes: {
    // Technique
    corners: "Corners",
    crossing: "Centres",
    dribbling: "Dribbles",
    finishing: "Finition",
    first_touch: "Contrôle de balle",
    free_kicks: "Coups francs",
    heading: "Jeu de tête",
    long_shots: "Tirs de loin",
    long_throws: "Touches longues",
    marking: "Marquage",
    passing: "Passes",
    penalty_taking: "Penalties",
    tackling: "Tacles",
    technique: "Technique",
    // Mental
    aggression: "Agressivité",
    anticipation: "Anticipation",
    bravery: "Courage",
    composure: "Sang-froid",
    concentration: "Concentration",
    decisions: "Décisions",
    determination: "Détermination",
    flair: "Inspiration",
    leadership: "Leadership",
    off_the_ball: "Appels de balle",
    positioning: "Placement",
    teamwork: "Jeu collectif",
    vision: "Vision du jeu",
    work_rate: "Volume de jeu",
    // Physique
    acceleration: "Accélération",
    agility: "Agilité",
    balance: "Équilibre",
    jumping_reach: "Détente verticale",
    natural_fitness: "Qualités physiques naturelles",
    pace: "Vitesse",
    stamina: "Endurance",
    strength: "Puissance",
    // Gardien de but (le contrôle de balle et les passes sont ceux de la Technique)
    aerial_reach: "Détente",
    command_of_area: "Autorité dans la surface",
    communication: "Communication",
    eccentricity: "Excentricité",
    handling: "Prise de balle",
    kicking: "Dégagements au pied",
    one_on_ones: "Un contre un",
    punching: "Dégagement au poing (tendance)",
    reflexes: "Réflexes",
    rushing_out: "Sorties dans les pieds (tendance)",
    throwing: "Relances à la main",
    // Cachés
    consistency: "Régularité",
    dirtiness: "Violence",
    important_matches: "Matchs importants",
    injury_proneness: "Tendance à se blesser",
    versatility: "Polyvalence",
    // Pieds
    left_foot: "Pied gauche",
    right_foot: "Pied droit",
  },

  staffAttributes: {
    // Entraînement
    attacking: "Offensif",
    defending: "Défensif",
    fitness: "Condition physique",
    goalkeeping: "Gardiens",
    possession: "Possession",
    set_pieces: "Coups de pied arrêtés",
    tactical: "Tactique",
    technical: "Technique",
    working_with_youngsters: "Entraînement des jeunes",
    // Mental
    authority: "Autorité",
    determination: "Détermination",
    motivating: "Capacité à motiver",
    people_management: "Gestion des personnes",
    // Connaissances
    data_analysis: "Analyse de données",
    judging_ability: "Évaluation des joueurs",
    judging_potential: "Évaluation du potentiel",
    judging_staff: "Évaluation du niveau du staff",
    negotiating: "Négociation",
    tactical_knowledge: "Notions tactiques",
    // Médical
    physiotherapy: "Kiné",
    sports_science: "Sciences du sport",
  },

  personality: {
    adaptability: "Adaptabilité",
    ambition: "Ambition",
    loyalty: "Fidélité",
    pressure: "Pression",
    professionalism: "Professionnalisme",
    sportsmanship: "Fair-play",
    temperament: "Tempérament",
    controversy: "Polémique",
  },

  personalityTypes: {
    modelCitizen: "Citoyen modèle",
    perfectionist: "Perfectionniste",
    temperamental: "Forte personnalité",
    bornLeader: "Leader né",
    charismaticLeader: "Leader charismatique",
    leader: "Leader",
    modelProfessional: "Modèle de professionnalisme",
    professional: "Professionnel",
    slack: "Indolent",
    casual: "Désinvolte",
    driven: "Motivé",
    mercenary: "Mercenaire",
    fickle: "Versatile",
    veryAmbitious: "Très ambitieux",
    ambitious: "Ambitieux",
    determined: "Déterminé",
    unambitious: "Sans ambition",
    unsporting: "Déloyal",
    realist: "Réaliste",
    honest: "Honnête",
    sporting: "Fair play",
    easilyDiscouraged: "Facilement découragé",
    lowDetermination: "Faible détermination",
    devoted: "Dévoué",
    veryLoyal: "Très loyal",
    loyal: "Loyal",
    spineless: "Sans caractère",
    lowSelfBelief: "Faible confiance en soi",
    ironWilled: "Volonté de fer",
    resilient: "Résistant",
    lightHearted: "Enjoué",
    spirited: "Enthousiaste",
    resolute: "Résolu",
    jovial: "Jovial",
    fairlyDetermined: "Assez déterminé",
    fairlyProfessional: "Assez professionnel",
    fairlyAmbitious: "Assez ambitieux",
    fairlyLoyal: "Assez loyal",
    fairlySporting: "Assez fair-play",
    balanced: "Équilibré",
  },

  // The game's French abbreviations, from the table its position screens use. That table gives the defensive and the
  // right midfielder the same "MD", so the defensive midfielder is "MDC" here; it has none for the sweeper ("LIB").
  positions: {
    gk: "GB",
    sw: "LIB",
    dl: "DG",
    dc: "DC",
    dr: "DD",
    dm: "MDC",
    ml: "MG",
    mc: "MC",
    mr: "MD",
    aml: "MOG",
    amc: "MOC",
    amr: "MOD",
    st: "BT",
    wbl: "ALG",
    wbr: "ALD",
  },

  clubFacilities: {
    training: "Centre d'entraînement",
    youth_facilities: "Structures de formation",
    youth_coaching: "Encadrement des jeunes",
    youth_recruitment: "Recrutement des jeunes",
    corporate: "Loges VIP",
  },

  supporterTraits: {
    loyalty: "Fidélité",
    passion: "Passion",
    patience: "Patience",
    affluence: "Richesse",
    temperament: "Tempérament",
    expectations: "Attentes",
  },

  supporterMix: {
    hardcore: "Inconditionnels",
    core: "Réguliers",
    family: "Familiaux",
    fair_weather: "Footix",
    corporate: "VIP",
    casual: "Occasionnels",
  },

  jobs: {
    1: "Joueur",
    2: "Préparateur",
    4: "Président(e)",
    6: "Administrateur",
    10: "Directeur sportif",
    12: "Kiné",
    14: "Recruteur",
    16: "Entraîneur",
    20: "Entraîneur adjoint",
    22: "Préparateur aux coups de pied arrêtés",
    26: "Préparateur physique",
    34: "Entraîneur des gardiens",
    38: "Médecin chef",
    40: "Responsable sciences du sport",
    44: "Responsable du recrutement",
    46: "Médecin",
    48: "Chercheur en sciences du sport",
    50: "Responsable des kinés",
    58: "Analyste du recrutement",
    60: "Analyste des performances",
    62: "Responsable des analystes des performances",
    64: "Responsable de la formation des jeunes",
    66: "Propriétaire",
    70: "Président du club",
    86: "Responsable des prêts",
    88: "Directeur technique",
  },

  fields: {
    current_ability: "Niveau actuel",
    potential_ability: "Niveau potentiel",
    height: "Taille (cm)",
    date_of_birth: "Date de naissance",
    asking_price: "Prix demandé",
    nation: "Nationalité",
    city_of_birth: "Ville de naissance",
    "reputation.home": "Réputation à domicile",
    "reputation.current": "Réputation actuelle",
    "reputation.world": "Réputation mondiale",
    "international.caps": "Sélections",
    "international.goals": "Buts en équipe nationale",
    "international.u21_caps": "Sélections U21",
    "international.u21_goals": "Buts en U21",
    condition: "Énergie",
    match_sharpness: "Forme physique",
    jadedness: "Fatigue",
    morale: "Moral",
    "contract.wage": "Salaire hebdomadaire",
    wageShare: "part du salaire",
    monthlyFee: "frais mensuels",
    optionFee: "option d'achat",
    "contract.loyalty_bonus": "Prime de fidélité hebdomadaire",
    "contract.happiness": "État d'esprit",
    "contract.playing_time_happiness": "Satisfaction temps de jeu",
    "contract.unhappiness": "Motifs de mécontentement",
    "contract.expires": "Fin du contrat",
    "contract.squad_number": "Numéro de maillot",
    "contract.squad_status": "Statut effectif",
    "contract.transfer_listed": "Sur liste des transferts",
    "contract.loan_listed": "Disponible en prêt",
    unsackable: "Aucun licenciement",
    "loan.expires": "Fin du prêt",
    "loan.option_fee": "Option d'achat",
    "contract.job": "Fonction",
    "tie.nationality": "Deuxième nationalité",
    "tie.trainedInNation": "Formé au pays",
    "tie.trainedAtClub": "Formé au club",
    "tie.workPermit": "Pays sans permis de travail requis",
    club: "Club",
    injuries: "Blessures",
    cohesion: "Cohésion",
    tactics: "Familiarité tactique",
    bans: "Suspensions",
    retirement: "Départ à la retraite",
    clause: "Clause du contrat",
    "clause.amount": "Montant de la clause",
    "clause.condition": "Condition de la clause",
    captain: "Capitaine",
    vice_captain: "Vice-capitaine",
    reputation: "Réputation",
    "facilities.training": "Centre d'entraînement",
    "facilities.youth_facilities": "Structures de formation",
    "facilities.youth_coaching": "Encadrement des jeunes",
    "facilities.youth_recruitment": "Recrutement des jeunes",
    "facilities.corporate": "Loges VIP",
    youth_rating: "Note de formation",
    game_importance: "Importance du football",
    fa_financial_power: "Puissance financière de la fédération",
    fa_patience: "Patience de la fédération",
    attendance: "Affluence",
    min_attendance: "Affluence minimale",
    max_attendance: "Affluence maximale",
    economic_factor: "Facteur économique",
    state_of_development: "État de développement",
    "finance.balance": "Solde",
    "finance.transfer_budget": "Budget transferts",
    "finance.wage_budget": "Budget salarial (dépenses)",
    "finance.total_wage_budget": "Budget salarial total",
    "stadium.capacity": "Capacité du stade",
    "stadium.name": "Nom du stade",
    "name.first": "Prénom",
    "name.last": "Nom de famille",
    "name.common": "Nom utilisé communément",
    "name.full": "Nom complet",
    "stadium.seating": "Places assises",
    "stadium.used": "Capacité utilisée",
    "stadium.expansion": "Agrandissement du stade",
    "prize.win": "Prime du championnat par victoire",
    "prize.draw": "Prime du championnat par nul",
    "prize.loss": "Prime du championnat par défaite",
  },

  profile: {
    close: "Fermer le profil",
    addFavourite: "Ajouter aux favoris",
    removeFavourite: "Retirer des favoris",
    loading: "Chargement du profil…",
    resize: "Redimensionner le panneau du profil",
    resizeHint: "Faites glisser pour élargir ou rétrécir le panneau\u00a0; double-cliquez pour le réinitialiser",
    none: "—",

    // En-tête
    freeAgent: "Libre de tout contrat",
    born: "Né le",
    height: (cm) => `${cm}\u00a0cm`,
    heightUnit: "cm",
    uid: "UID",
    currentAbility: "Niveau actuel",
    currentAbilityShort: "CA",
    potentialAbility: "Niveau potentiel",
    potentialAbilityShort: "PA",
    potentialRange: "Potentiel défini comme une plage",
    recommendedAbility: "Recommandée",
    recommendedAbilityTip: "La CA qui garde ces attributs. Le jeu ramène les attributs vers la CA.",
    abilityOverMost: (fitted: number) => `Attributs valant ${fitted}`,
    abilityOverMostTip: (most: number) => `La CA va jusqu'à ${most}.`,
    abilityAbovePotential: "Au-dessus du PA",

    // Attributs
    technical: "Technique",
    goalkeeping: "Gardien de but",
    mental: "Mental",
    physical: "Physique",
    hidden: "Cachés",
    feet: "Pieds",
    personality: "Personnalité",
    personalityType: "La personnalité que le jeu donne à ces valeurs",
    raw: (raw, scale = 100) => `valeur brute ${raw} / ${scale}`,
    lowerIsBetter: "plus c'est bas, mieux c'est",
    age: (age) => `${age}\u00a0${plural(age) ? "ans" : "an"}`,

    // Postes
    positions: "Postes",
    positionsSummary: (best) => `Notes par poste\u00a0: ${best}`,
    positionRatings: "Notes par poste",
    positionTiers: {
      natural: "Naturel",
      accomplished: "Accompli",
      competent: "Convenable",
      unconvincing: "Médiocre",
      ineffective: "Inefficace",
    },
    positionTooltip: (position, rating, tier) => `${position} · ${rating} · ${tier}`,

    // Contrat
    contract: "Contrat",
    wage: {
      weekly: "Salaire hebdomadaire",
      monthly: "Salaire mensuel",
      yearly: "Salaire annuel",
    },
    wageNote: (converted, scaled) =>
      converted && scaled
        ? "le jeu compte en livres par semaine\u00a0; affiché au taux de change de FM et sur 52 semaines par an"
        : converted
          ? "le jeu compte en livres\u00a0; affiché au taux de change de FM"
          : scaled
            ? "le jeu compte en livres par semaine\u00a0; affiché sur 52 semaines par an"
            : "le jeu compte en livres par semaine\u00a0; la devise et la période peuvent être choisies dans les paramètres",
    signed: "Signature",
    expires: "Expire le",
    joined: "Arrivée",
    extendContract: (years: number) => `Prolonger de ${years}\u00a0ans`,
    extendingContract: "Prolongation…",
    extendContractTitle:
      (years: number, until: string) => `Le contrat court ${years}\u00a0ans de plus, jusqu'au ${until}`,
    squadStatus: "Statut effectif",
    squadStatusName: (status) => SQUAD_STATUSES[status] ?? `Statut ${status}`,
    contractType: "Type de contrat",
    contractTypeName: (code) => CONTRACT_TYPES[code] ?? `Type ${code}`,
    squadNumber: "Numéro de maillot",
    transferListed: "Sur liste des transferts",
    loanListed: "Disponible en prêt",

    // Carrière
    career: "Carrière",
    internationalCaps: "Sélections",
    internationalGoals: "Buts en équipe nationale",
    u21Caps: "Sélections U21",
    u21Goals: "Buts en U21",
    askingPrice: "Prix demandé",
    notSet: "Non défini",
    reputation: "Réputation",
    reputationHome: "À domicile",
    reputationCurrent: "Actuelle",
    reputationWorld: "Mondiale",
    retirement: "Départ à la retraite",
    retires: "Retraite prévue",
    noRetirement: "Le jeu n'a pas prévu son départ à la retraite",
    keepPlaying: "Empêcher la retraite",
    keepingPlaying: "En cours…",
    keepWorkingTitle: "Annule sa retraite prévue. Le jeu peut en prévoir une autre plus tard.",
    keepPlayingTitle:
      "Annuler sa retraite prévue et lui donner la caractéristique «\u00a0Jouera au football le plus longtemps possible\u00a0»",

    // Médical
    morale: (value) => `${value} / 20`,
    traits: "Caractéristiques",
    noTraits: "Aucune caractéristique",
    traitName: (bit) => TRAIT_NAMES_FR[bit] ?? `Caractéristique ${bit}`,
    unhappiness: "Mécontentement",
    noUnhappiness: "Rien ne le rend mécontent",
    removeUnhappiness: "Tout retirer",
    removingUnhappiness: "Retrait…",
    removeUnhappinessTitle: "Retirer de sa liste tous les motifs de mécontentement",
    removeUnhappinessFollows:
      "Ceux de ses coéquipiers à son sujet prennent fin une fois que le jeu avance\u00a0: appuyez sur Continuer dans le jeu",
    concernSince: (date) => `depuis le ${date}`,
    concernAbout: (name) => `à propos de ${name}`,
    concernKind: (kind) => (kind === 1 ? "Préoccupé" : kind === 2 ? "Interne" : `Type ${kind}`),
    concernMotive: (concern: Concern) => reasonText(REASONS_FR, concern, placeNameFR) ?? `Motif ${concern.motive}`,
    clauses: "Primes et clauses",
    noClauses: "Aucune prime ni clause",
    loyaltyBonus: "Prime de fidélité",
    happiness: "État d'esprit",
    playingTimeHappiness: "Satisfaction temps de jeu",
    moodTitle: "Tel que FMRTE l'affiche, de -100 à 100\u00a0; le jeu l'affiche en mots",
    clauseName: (kind) => CLAUSE_NAMES_FR[kind] ?? `Clause ${kind}`,
    loan: "Prêt",
    loanAt: "En prêt à",
    loanParent: "Appartient à",
    loanFrom: "Début",
    loanUntil: "Fin",
    loanNumber: "Numéro au club d'accueil",
    recall: "Rappeler de prêt",
    recallTitle: "Le faire revenir dans son club aujourd'hui\u00a0; demande confirmation avant",
    recallAgain: "Rappeler à nouveau",
    makePermanent: "Rendre définitif",
    makePermanentTitle:
      "Le garder dans le club où il est prêté, sous contrat avec ce club\u00a0; demande confirmation avant",
    recalledWaiting: "Rappelé · retour en attente",
    endsTodayWaiting: "Se termine aujourd'hui · retour en attente",
    pendingTitle:
      (parent) => `Le prêt se termine aujourd'hui\u00a0: avancez d'un jour dans le jeu et il sera de retour à ${parent}`,
    endPassed: (date) =>
      `Le prêt devait se terminer le ${date}, mais le jeu ne l'a pas fait revenir. Rappelez-le à nouveau, puis ` +
      "avancez d'un jour.",
    loanCanRecall: "Peut être rappelé",
    loanCanRecallTitle:
      "Si son club peut le rappeler dans le jeu. «\u00a0Rappeler de prêt\u00a0», ici, fonctionne dans tous les cas",
    loanCanTerminate: "Peut être écourté",
    loanCupMatches: "Peut jouer en coupe",
    loanAgainstClub: "Peut jouer contre son club",
    loanOptionFee: "Option d'achat",
    loanOptionFeeTitle: "Le montant pour lequel le club qui l'accueille en prêt peut le recruter définitivement",
    loanMonthlyFee: "Indemnité mensuelle",
    loanMonthlyFeeTitle: "Ce que le club qui l'accueille en prêt verse à son club pour chaque mois où il joue",
    loanUnusedFee: "Indemnité mensuelle joueur non utilisé",
    loanUnusedFeeTitle:
      "Ce que le club qui l'accueille en prêt verse à son club pour chaque mois où il n'est pas utilisé",
    clauseCondition: (kind, value) => {
      switch (kind) {
        case 10:
          return counted(value, "but", "buts");
        case 40:
          return counted(value, "passe décisive", "passes décisives");
        case 41:
          return counted(value, "but ou passe décisive", "buts et passes décisives");
        case 19:
          return counted(value, "sélection en équipe nationale", "sélections en équipe nationale");
        case 11:
        case 13:
        case 25:
        case 26:
          return counted(value, "match de championnat", "matchs de championnat");
        case 22:
        case 29:
          return counted(value, "an", "ans");
        case 3:
        case 4:
        case 5:
        case 8:
        case 9:
        case 14:
        case 15:
        case 20:
        case 21:
          return `${value}\u00a0%`;
        default:
          return String(value);
      }
    },
    clauseExpires: (date) => `expire le ${date}`,
    clauseExpiresAfter: (count) => `expire ${counted(count, "jour", "jours")} après la signature`,
    clauseProfitShare: (percent, amount) => `${percent} du bénéfice au-delà de ${amount}`,
    clauseWage: {
      weekly: (amount) => `${amount} par semaine`,
      monthly: (amount) => `${amount} par mois`,
      yearly: (amount) => `${amount} par an`,
    },
    saleShareTitle: (club) => `Dû à ${club} lors de son prochain transfert`,
    moraleTitle:
      "L'état d'esprit général dans le jeu\u00a0: satisfait à 10, plutôt heureux à 11, extrêmement heureux à 15 et 20",
    jadednessTitle:
      "À quel point il est usé par les matchs\u00a0: -500 signifie complètement reposé, et plus c'est élevé, plus il a besoin de repos",
    noInjuries: "Aucune blessure",
    unknownInjury: "Blessure inconnue",
    injuryStarted: (date) => `Depuis le ${date}`,
    injuryBack: (dates) => `Retour prévu\u00a0: ${dates}`,
    heal: "Soigner",
    healTitle: "Soigner toutes les blessures de ce joueur dans le jeu",
    noBans: "Aucune suspension",
    banMatches: (matches) => counted(matches, "match", "matchs"),
    banStarted: (date) => `Depuis le ${date}`,
    liftBans: "Lever",
    liftBansTitle: "Lever toutes les suspensions de ce joueur dans le jeu",

    // Au-dessus des attributs, pendant la lecture du profil
    maxAttributes: "Attributs au maximum",
    maxAttributesTitle:
      "Porter chaque attribut à son meilleur niveau\u00a0: 20, et 1 pour la tendance à se blesser et la violence",
    maxAttributesDone: (count) =>
      count === 0 ? "Tous les attributs sont déjà au maximum" : `${changes(count)} écrite${agree(count)}`,
    maxAttributesUndone: (count) =>
      count === 0 ? "Rien n'a été annulé" : `${changes(count)} annulée${agree(count)}`,
    undoMax: "Annuler",
    undoMaxTitle: "Réécrire ses anciens attributs dans le jeu",
    freezeAttributes: "Bloquer les attributs",
    freezeAttributesNote:
      "Ses attributs ne baissent pas tant que l'application est ouverte et connectée\u00a0; les progrès comptent toujours",
    maxStaffAttributesTitle: "Porter chaque attribut de ce membre du staff à son meilleur niveau\u00a0: 20",
    undoMaxStaffTitle: "Réécrire les anciens attributs dans le jeu",
    freezeStaffAttributesNote:
      "Ses attributs ne baissent pas tant que l'application est ouverte et connectée\u00a0; les progrès comptent toujours",
    freezeFitness: "Bloquer l'énergie et la forme physique",
    freezeFitnessNote:
      "Son énergie et sa forme physique ne baissent pas tant que l'application est connectée\u00a0; les gains comptent toujours",
    freezePositions: "Bloquer",
    freezePositionsInfo: "Que fait le blocage des postes\u00a0?",
    freezePositionsNote:
      "Tant que l'application est ouverte et connectée, ses notes par poste restent telles quelles\u00a0: il n'apprend " +
      "pas de nouveau poste, et ses notes ne montent ni ne baissent. L'application s'en souvient pour cette partie.",

    // Staff
    you: "Vous",
    youTitle: "L'entraîneur que vous contrôlez dans cette partie",
    unsackableTitle: "Le jeu ne vous licenciera jamais (Pas de licenciement).",
    id: "ID",
    job: "Fonction",
    changeJob: "Changer de fonction",
    changeJobTitle: "Donner à ce membre du staff une autre fonction dans son club, dans le jeu",
    staffTeam: "Équipe",
    newJob: "Nouvelle fonction",
    applyJob: "Appliquer",
    cancelJob: "Annuler",
    unemployed: "Sans emploi",
    coaching: "Entraînement",
    knowledge: "Connaissances",
    medical: "Médical",
    playerCoach: (job) => `${job} (joueur-entraîneur)`,
    unknownJob: (code) => `Fonction ${code}`,
  },

  playerList: {
    nav: "Joueurs",
    count: (total) => playerCount(total),
    search: "Rechercher des joueurs par nom ou UID",
    summary: (total, sorted) => {
      const count = playerCount(total);
      return sorted === null
        ? `${count} · triés par niveau actuel`
        : `${count} · triés par ${sorted.by}, ordre ${sorted.ascending ? "croissant" : "décroissant"}`;
    },
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "Aucun joueur ne correspond à ces filtres." : "Aucun joueur trouvé.";
      }
      return filtered
        ? `Aucun joueur ne correspond à «\u00a0${query}\u00a0» avec ces filtres.`
        : `Aucun joueur ne correspond à «\u00a0${query}\u00a0».`;
    },
    columns: {
      name: "Nom",
      age: "Âge",
      positions: "Postes",
      nation: "Pays",
      club: "Club",
      contractExpires: "Contrat",
      born: "Né le",
      currentAbility: "CA",
      potentialAbility: "PA",
      value: "Valeur",
      uid: "UID",
    },
    sortBy: (by) => `Trier par ${by}`,
    sortNames: {
      currentAbility: "niveau actuel",
      potentialAbility: "niveau potentiel",
      age: "âge",
      name: "nom",
      nation: "pays",
      club: "club",
      contractExpires: "fin du contrat",
      value: "valeur",
    },
    notForSale: "Pas à vendre",
    filters: {
      toggle: "Filtres",
      toggleActive: (count) => `Filtres, ${count} actif${agree(count)}`,
      nationSecondary: "Inclure aussi la nationalité secondaire",
      nationSecondaryActive: "Nationalité secondaire incluse",
      more: "Plus de filtres",
      fewer: "Moins de filtres",
      chips: "Filtres actifs",
      removeChip: (label) => `Retirer le filtre\u00a0: ${label}`,
      chipValue: (label, value) => `${label}\u00a0: ${value}`,
      noMatch: "Aucune correspondance",
      clear: "Effacer",
      any: "Tous",
      position: "Poste",
      show: "Afficher",
      everyone: "Tout le monde",
      favourites: "Favoris",
      recent: "Ouverts récemment",
      gender: "Sexe",
      men: "Hommes",
      women: "Femmes",
      age: "Âge",
      minAge: "Âge minimum",
      maxAge: "Âge maximum",
      minPlaceholder: "Min",
      maxPlaceholder: "Max",
      currentAbility: "CA",
      currentAbilityTitle: "Niveau actuel",
      potentialAbility: "PA",
      potentialAbilityTitle: "Niveau potentiel",
      height: "Taille",
      minHeight: "Taille minimale",
      maxHeight: "Taille maximale",
      wage: "Salaire",
      homegrownNation: "Formé au pays",
      homegrownClub: "Formé au club",
      hideOwnClub: "Masquer mon club",
      strongFoot: "Pied fort",
      footLeft: "Gauche",
      footRight: "Droit",
      injured: "Blessé",
      injuredOnly: "Blessés uniquement",
      notInjuredOnly: "Non blessés uniquement",
      banned: "Suspendu",
      bannedOnly: "Suspendus uniquement",
      notBannedOnly: "Non suspendus uniquement",
      traits: "Caractéristiques",
      traitsTitle: "Caractéristiques\u00a0: joueurs ayant au moins l'une de celles choisies",
      traitsPick: "Caractéristique",
      traitsAdd: "Ajouter une caractéristique",
      traitsRemove: (name: string) => (name ? `Retirer ${name}` : "Retirer cette ligne"),
      nation: "Pays",
      club: "Club",
      freeAgentsOnly: "Joueurs libres uniquement",
      contractEndsBy: "Fin de contrat au plus tard le",
      transferListedOnly: "Sur liste des transferts uniquement",
      loanListedOnly: "Disponibles en prêt uniquement",
      newgens: "Joueurs générés",
      newgensTitle: "Joueurs créés par le jeu lui-même",
      newgensOnly: "Uniquement",
      newgensExcluded: "Exclus",
      attributes: {
        heading: "Attributs",
        attribute: "Attribut",
        pick: "Choisissez un attribut",
        min: (name) => (name ? `${name}\u00a0: minimum` : "Minimum"),
        max: (name) => (name ? `${name}\u00a0: maximum` : "Maximum"),
        add: "Ajouter un attribut",
        remove: (name) => (name ? `Retirer ${name}` : "Retirer cette ligne"),
      },
      saved: {
        save: "Enregistrer",
        saveTitle: "Enregistrer sous un nom les filtres et le tri en cours",
        name: "Nom du filtre enregistré",
        namePlaceholder: "Nom du filtre",
        ok: "OK",
        cancel: "Annuler",
        select: "Filtres enregistrés",
        delete: "Supprimer",
        deleteTitle: (name) => `Supprimer le filtre enregistré\u00a0: ${name}`,
        replaceQuestion: (name) => `Un filtre enregistré nommé «\u00a0${name}\u00a0» existe déjà. Le remplacer\u00a0?`,
        replace: "Remplacer",
        full: (max) =>
          `Vous pouvez enregistrer jusqu'à ${max} filtres. Supprimez-en d'abord un, ou utilisez le nom d'un filtre ` +
          "enregistré pour le remplacer.",
        readyGroup: "Prédéfinis",
        savedGroup: "Enregistrés",
      },
      ready: {
        wonderkids: "Jeunes pépites",
      },
    },
  },

  staffList: {
    nav: "Staff",
    count: (total) => counted(total, "membre du staff", "membres du staff"),
    search: "Rechercher le staff par nom ou ID",
    summary: (total, sorted) => {
      const count = counted(total, "membre du staff", "membres du staff");
      return sorted === null
        ? `${count} · triés par niveau actuel`
        : `${count} · triés par ${sorted.by}, ordre ${sorted.ascending ? "croissant" : "décroissant"}`;
    },
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "Aucun membre du staff ne correspond à ces filtres." : "Aucun membre du staff trouvé.";
      }
      return filtered
        ? `Aucun membre du staff ne correspond à «\u00a0${query}\u00a0» avec ces filtres.`
        : `Aucun membre du staff ne correspond à «\u00a0${query}\u00a0».`;
    },
    columns: {
      name: "Nom",
      age: "Âge",
      job: "Fonction",
      club: "Club",
      nation: "Pays",
      born: "Né le",
      currentAbility: "CA",
      potentialAbility: "PA",
      id: "ID",
    },
    sortBy: (by) => `Trier par ${by}`,
    sortNames: {
      currentAbility: "niveau actuel",
      potentialAbility: "niveau potentiel",
      age: "âge",
      name: "nom",
      nation: "pays",
      club: "club",
    },
    filters: {
      job: "Fonction",
      anyJob: "Toutes",
      unemployedOnly: "Sans emploi uniquement",
    },
  },

  clubProfile: {
    // En-tête
    womensClub: "Club féminin",
    founded: (year) => `Établi en ${year}`,
    reputationShort: "RÉP",
    reputationTitle: "Réputation",

    tabsLabel: "Sections du club",
    tabs: { overview: "Vue d'ensemble", squad: "Effectif", staff: "Staff", stadium: "Stade" },
    squadLocked: "Terminez la modification pour ouvrir l'effectif",
    staffLocked: "Terminez la modification pour ouvrir le staff",

    facilities: "Infrastructures",

    // Supporters
    supporters: "Supporters",
    supporterMix: "Profil des supporters",
    percent: (value) => `${percents.format(value)}\u00a0%`,
    mixTooltip: (kind, percent) => `${kind} · ${percent}`,

    // Finances
    finances: "Finances",
    balance: "Solde",
    transferBudget: "Budget transferts",
    wageBudget: "Budget salarial (dépenses)",
    totalWageBudget: "Budget salarial total",
    ticketPrice: "Prix moyen des places",
    perPeriod: {
      weekly: "par semaine",
      monthly: "par mois",
      yearly: "par an",
    },
    noFinances: "FM ne garde les finances que pour les clubs des championnats joués.",
    freeze: "Bloquer l'argent",
    freezeNote:
      "Le solde ne baisse pas tant que l'application est ouverte et connectée\u00a0; les revenus comptent toujours",
    sellOnClauses: "Clauses de revente",
    sellOnOwed: "Dus au club",
    sellOnCarried: "Dus à d'autres clubs",

    // Stade
    stadium: "Stade",
    capacity: "Capacité",
    seating: "Places assises",
    used: "Utilisée",
    usedAll: "Totale",
    usedTitle: "La part de la capacité que le jeu laisse entrer quand il la limite\u00a0; 0 signifie la totalité",
    expansion: "Agrandissement possible jusqu'à",
    noStadium: "Impossible de lire le stade de ce club.",
    stadiumName: "Nom",
    rename: "Renommer",
    renameTitle: "Donner un autre nom au stade\u00a0; il est écrit aussitôt",
    renameInfoLabel: "Comment fonctionne le renommage\u00a0?",
    renameInfo:
      "Le jeu ne garde aucun nom de stade dans ses sauvegardes\u00a0: il les reprend de sa base de données chaque fois " +
      "qu'il charge une partie. FMLibreEditor retient donc le nouveau nom pour cette partie, et le remet en quelques " +
      "secondes chaque fois que le jeu la charge, tant que l'application est ouverte et connectée. Si le jeu charge la " +
      "partie alors que l'application est fermée, il affiche son propre nom jusqu'à ce que l'application se reconnecte. " +
      "Pour revenir à l'ancien nom, annulez le renommage dans Modifications, ou renommez à nouveau le stade.",
    saveName: "Enregistrer",
    renaming: "Enregistrement…",
    cancelRename: "Annuler",
    nameLength: (bytes, min, max) =>
      min <= 1
        ? `${counted(bytes, "caractère", "caractères")} sur ${max} au maximum (une lettre accentuée compte pour deux)`
        : `${counted(bytes, "caractère", "caractères")}\u00a0: de ${min} à ${max}, pour tenir là où le jeu garde le ` +
          "nom (une lettre accentuée compte pour deux)",
    nameShared: (holders) =>
      `${counted(holders, "élément du jeu porte", "éléments du jeu portent")} ce nom\u00a0: il ne peut donc pas être ` +
      "changé pour le stade seul",

    // Infos club
    info: "Infos club",
    seasonTickets: "Abonnements",
    socialMedia: "Followers sur les réseaux sociaux",

    // Rivals, attendance, and the club's income and expenditure by period (the names are the game's own)
    /** Hover text of the attendance rows on the Stadium tab. */
    attendanceTitle: "Le nombre de spectateurs de ses matchs ; le jeu le garde entre le minimum et le maximum.",
    /** The heading of the rivals, the tags of a rivalry the game calls fierce and one it does not, and the hover texts. */
    rivals: "Rivalités",
    rivalFierce: "Ennemis jurés",
    rivalOther: "Autre",
    rivalsTitle: "Intensité de la rivalité, de 1 à 100 ; le jeu liste à partir de 50.",
    rivalHiddenTitle: "Le jeu ne liste pas cette rivalité.",
    /** The group of a club's income and expenditure, over the period picked. */
    incomeAndSpend: "Revenus et dépenses",
    periodsLabel: "Période",
    periods: { thisMonth: "Ce mois-ci", lastMonth: "Mois dern.", thisSeason: "Cette saison", lastSeason: "Saison précédente" },
    income: "Revenus",
    expenditure: "Dépenses",
    total: "Total",
    /** What the editor keeps where no row of the game is known yet. */
    unnamedItems: "Autres éléments",
    /** The rows of the income and expenditure, by the key of `FinanceItem`. */
    financeItems: {
      gate_receipts: "Recettes billetterie",
      season_tickets: "Abonnements",
      tv_revenue: "Revenus TV",
      merchandising: "Merchandising",
      players_sold: "Joueurs vendus",
      prize_money: "Primes",
      interest: "Intérêts",
      sponsorship: "Sponsors",
      match_day_income: "Recettes de match",
      corporate_facilities: "Revenu loges VIP",
      grants: "Subventions",
      solidarity_payments: "Contributions de solidarité",
      loan_income: "Revenus de prêts",
      other_income: "Autres",
      player_wages: "Salaires des joueurs",
      staff_wages: "Salaires du staff",
      bonuses: "Primes",
      loyalty_bonuses: "Primes de fidélité",
      transfer_expenditure: "Dépenses de transferts",
      tax: "Impôts",
      ground_maintenance: "Entretien du terrain",
      match_day_expenses: "Dépenses les jours de match",
      director_emoluments: "Rémunération des dirigeants",
      non_football_costs: "Coûts non liés au football",
      agent_fees: "Frais d'agents et d'intermédiaires",
      youth_setup: "Équipe de jeunes",
      scouting_costs: "Frais de recrutement",
      travel_costs: "Frais de déplacement",
      insurance: "Assurance",
      loan_fees: "Frais de prêt",
      other_expenditure: "Autres",
    },
  },

  clubStaff: {
    loading: "Lecture du staff…",
    empty: "Le jeu ne garde aucun staff pour ce club\u00a0: les clubs des championnats qui ne sont pas joués dans cette partie n'en ont pas.",
    count: (total, staying) => {
      const all = counted(total, "membre du staff", "membres du staff");
      return staying === 0 ? all : `${all} · ${format(staying)} ${plural(staying) ? "restent" : "reste"} si les autres sont libérés`;
    },

    actionsLabel: "Actions sur tout le staff",
    massEditTitle: "Modifier les valeurs de tout le staff, avec d'abord un aperçu",
    releaseAll: (count) => (count === 0 ? "Libérer tout le staff" : `Libérer tout le staff (${format(count)})`),
    releaseAllTitle: "Libérer tout le staff du club, sauf vous et les dirigeants\u00a0; demande confirmation avant",
    releaseNone: "Personne dans le staff de ce club ne peut être libéré",
    hint: "Tous quittent aussitôt le club, sauf vous et les dirigeants. L'annulation est aussi dans la vue Modifications.",
    released: (count) => counted(count, "membre du staff libéré", "membres du staff libérés"),
    refused: (name, reason) => `${name}\u00a0: ${reason}`,
    undo: "Annuler",
    undoTitle: "Faire revenir au club le staff libéré, avec ses contrats",

    tableLabel: "Le staff du club",
    openProfile: "Ouvrir le profil",
    staysColumn: "Reste",
    stays: {
      you: "Vous",
      board: "Les dirigeants",
      player: "Aussi joueur",
      held: "Retenu par le club",
      other: "Ne peut être libéré",
    },

    title: "Libérer tout le staff",
    from: "Club",
    leaving: (count) => `${format(count)} ${plural(count) ? "quittent" : "quitte"} le club`,
    staying: (count) => `${format(count)} ${plural(count) ? "restent" : "reste"}`,
    more: (count) => `et ${format(count)} de plus`,
    doesHeading: "Ce que cela fait",
    does: [
      "Chacun quitte aussitôt le staff du club, et son contrat prend fin\u00a0: sans emploi, comme le staff sans club du jeu",
      "Personne n'est payé",
      "Un poste d'entraîneur ou de directeur sportif reste vacant, que le club pourvoira",
      "Restent au club\u00a0: vous, les dirigeants et ceux que l'éditeur ne peut pas libérer",
      "Apparaît dans Modifications, où une seule annulation les fait tous revenir avec les mêmes contrats",
    ],
    dialogHint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Tout libérer.",
    release: "Tout libérer",
    releasing: "Libération…",
    cancel: "Annuler",

    moveAll: "Transférer tout le staff",
    moveAllTitle:
      "Transférer tout le staff du club vers un autre club, sauf vous et les dirigeants\u00a0; demande confirmation avant",
    moveNone: "Personne dans le staff de ce club ne peut être transféré",
    moved: (count, club) => `${counted(count, "membre du staff transféré", "membres du staff transférés")} vers ${club}`,
    undoMoveTitle: "Faire revenir à ce club le staff transféré, avec ses contrats",
    moveTitle: "Transférer tout le staff",
    moveSearch: "Rechercher le club où transférer le staff",
    movePick: "Choisissez le club où le staff est transféré.",
    movePlanning: "Recherche de ceux qui peuvent être transférés…",
    movePlan: (count, club) =>
      `${counted(count, "membre du staff est transféré", "membres du staff sont transférés")} vers ${club}`,
    moveNobody: (club) => `Personne dans le staff de ce club ne peut être transféré vers ${club}.`,
    moveStays: {
      managerTaken: (club) => `${club} a déjà un entraîneur`,
      directorTaken: (club) => `${club} a déjà un directeur sportif`,
      yourClub: (club) => `Vous dirigez ${club}`,
      other: "Ne peut être transféré",
    },
    moveDoes: [
      "Chacun rejoint le nouveau club là où se trouve sa fonction\u00a0: son staff médical, ses préparateurs ou ses " +
        "recruteurs",
      "Même salaire et même fin de contrat\u00a0; chaque contrat est daté de la date du jeu",
      "Un entraîneur ou un directeur sportif ne rejoint le club que si la place y est libre\u00a0; une place laissée ici " +
        "reste vacante, que le club pourvoira",
      "Restent au club\u00a0: vous, les dirigeants et ceux que l'éditeur ne peut pas transférer",
      "Apparaît dans Modifications, où une seule annulation les fait tous revenir dans ce club",
    ],
    moveHint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Tout transférer.",
    move: "Tout transférer",
    moving: "Transfert…",
  },

  clubList: {
    nav: "Clubs",
    count: (total) => counted(total, "club", "clubs"),
    search: "Rechercher des clubs par nom ou UID",
    summary: (total) => `${counted(total, "club", "clubs")} · triés par réputation`,
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "Aucun club ne correspond à ce filtre." : "Aucun club trouvé.";
      }
      return filtered
        ? `Aucun club ne correspond à «\u00a0${query}\u00a0» avec ce filtre.`
        : `Aucun club ne correspond à «\u00a0${query}\u00a0».`;
    },
    women: "Féminin",
    columns: {
      name: "Nom",
      nation: "Pays",
      league: "Championnat",
      reputation: "Réputation",
      founded: "Établi en",
      uid: "UID",
    },
    filters: {
      kind: "Clubs à afficher",
      all: "Tous les clubs",
      men: "Clubs masculins",
      women: "Clubs féminins",
      nation: "Pays",
      league: "Championnat",
      anyLeague: "Tous les championnats",
      leagueTitle: "Le championnat que joue l’équipe première cette saison",
      reputation: "Réputation",
      reputationTitle: "De 0 à 10 000, comme le jeu la conserve",
      minReputation: "Réputation minimale",
      maxReputation: "Réputation maximale",
    },
  },
  /** The Clubs tab's national teams: each nation's men's and women's team, its senior team's squad and reputation. */
  national: {
    /** The button of the Clubs tab's switch that lists them, and the palette's command to go there. */
    nav: "Sélections",
    switchLabel: "Clubs ou sélections",
    search: "Rechercher des sélections par nom, code ou UID",
    summary: (total) => `Sélections\u00a0: ${format(total)} · triées par réputation`,
    /** The message under an empty table; `filtered` is whether a filter is in effect. */
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "Aucune sélection ne correspond à ce filtre." : "Aucune sélection trouvée.";
      }
      return filtered ? `Aucune sélection ne correspond à «\u00a0${query}\u00a0» avec ce filtre.` : `Aucune sélection ne correspond à «\u00a0${query}\u00a0».`;
    },
    /** The small tag on a women's team. */
    women: "Féminin",
    columns: {
      name: "Nation",
      code: "Code",
      reputation: "Réputation",
      players: "Joueurs",
      uid: "UID",
    },
    filters: {
      /** The label of the select of which teams to show. */
      kind: "Sélections à afficher",
      all: "Toutes les sélections",
      men: "Sélections masculines",
      women: "Sélections féminines",
    },
    /** In the header of a profile, by the name. */
    womensTeam: "Sélection féminine",
    mensTeam: "Sélection masculine",
    reputationShort: "RÉP",
    reputationTitle: "Réputation de l'équipe première, de 0 à 10\u00a0000",
    settings: {
      heading: "Nation",
      note: "Lu dans le jeu. Le facteur économique et l'état de développement appartiennent à la nation\u00a0: les sélections masculine et féminine les partagent.",
      gameImportance: {
        0: "Non défini",
        1: "Très important",
        2: "Important",
        3: "Plutôt peu important",
        4: "Sans importance",
      } as Partial<Record<number, string>>,
      stateOfDevelopment: {
        0: "Non défini",
        1: "Pays développé",
        2: "Pays en développement",
        3: "Pays moins développé",
      } as Partial<Record<number, string>>,
    },
    teamKinds: { 0: "Équipe première", 9: "Moins de 23 ans", 10: "Moins de 21 ans", 18: "Moins de 20 ans", 11: "Moins de 19 ans", 12: "Moins de 18 ans" },
    teamType: (kind) => `Type ${kind}`,
    teamsLabel: "Équipes de cette sélection",
    teamReputation: (team) => `Réputation (${team})`,
    teamReputationTitle: "Réputation de cette équipe, de 0 à 10\u00a0000",
    squadHeading: (team, count) => `${team} : ${format(count)} ${count === 1 ? "joueur" : "joueurs"}`,
    squadLabel: (team) => `Joueurs de la sélection : ${team}`,
    squadNote: "Les joueurs que le jeu liste pour cette équipe, dans son ordre. Les convocations, les capitaines et le contrat du sélectionneur ne se modifient pas ici.",
    details: {
      nation: "Nation",
      founded: "Fédération fondée en",
      continent: "Continent",
      ranking: "Classement mondial",
      rankingValue: (rank: number, points: string) => `${rank === 1 ? "1er" : `${rank}e`} · ${points} pts`,
      staff: (count) => `Staff de la fédération (${format(count)})`,
      noStaff: "Aucun membre du staff de la fédération trouvé.",
      job: "Poste en sélection",
      team: "Équipe",
      staffNote: "Lu dans le jeu ; non modifié ici. Le poste est celui de chacun en sélection, pas celui dans un club.",
    },
    actionsHint: "Les actions portent sur tous les joueurs que liste cette équipe. L'annulation est aussi dans la vue Modifications.",
    atItsBestTitle: "Soigner, inspirer et régénérer tout le monde en un clic\u00a0; «\u00a0Annuler\u00a0» défait tout",
    noTeams: "Le jeu ne tient pas d'équipe pour cette sélection : il n'y a ni effectif ni réputation à montrer.",
    reading: "Lecture de l'effectif…",
    noPlayers: "Le jeu ne liste aucun joueur pour cette équipe.",
    /** Where the tab cannot show national teams: why, for a version of the game the editor has not been checked with. */
    unavailableTitle: "Les sélections ne sont pas disponibles dans cette version du jeu",
    unavailableBuild: "Personne n'a encore trouvé où cette version du jeu garde ses sélections : l'éditeur n'en montre donc aucune plutôt que de lire la mauvaise mémoire.",
    unavailableUnreadable: "L'éditeur a regardé là où il attend les sélections dans cette version du jeu, mais ce qu'il a trouvé ne ressemble pas aux données du jeu : il n'en montre donc aucune.",
  },

  leaguePrizes: {
    title: "Primes du championnat",
    league: (league) => `Ce que verse ${league} cette saison`,
    reading: "Lecture des primes du championnat dans le jeu… La première fois, cela peut prendre une demi-minute ou plus.",
    readAgain: "Relire",
    readAgainTitle: "Relire les montants dans le jeu : une phase commencée depuis peut verser des primes aussi",
    paysNothing: "Le championnat du club ne verse aucune prime selon le classement final ni par match cette saison.",
    stageStarted: "Phase en cours",
    stageFuture: "Phase pas encore commencée",
    alike: (count) => `Les mêmes montants dans ${format(count)} groupes ou phases`,
    byPosition: "Par classement final",
    place: (place) => `${format(place)}e`,
    perMatch: "Par match",
    win: "Par victoire",
    draw: "Par nul",
    loss: "Par défaite",
    noList: "Rien selon le classement final.",
    noPerMatch: "Rien par match.",
    note: "Ce que versent les tours à élimination directe, comme le vainqueur et le perdant d'une finale, et la prime de participation ne sont pas encore lus.",
    unavailableBuild: "Personne n'a encore vérifié où cette version du jeu garde les primes, donc l'éditeur n'en montre aucune plutôt que de lire la mauvaise mémoire.",
    unavailableUnreadable: "L'éditeur a cherché les primes là où il les attend dans cette version du jeu, mais ce qu'il a trouvé ne se lit pas comme celles du jeu, donc il n'en montre aucune.",
    edit: "Changer les montants",
    editTitle: "Changer ce que verse cette phase du championnat, à chacun de ses clubs",
    save: "Enregistrer les montants",
    saving: "Enregistrement…",
    cancel: "Annuler",
    everyClub: (league) =>
      `Cela change ce que ${league} verse à chacun de ses clubs, pas à celui-ci seulement. Le jeu le garde dans la sauvegarde, mais pour cette saison seulement : il prépare la suivante avec ses propres montants. Annuler dans Modifications remet les anciens montants.`,
    infoLabel: "Combien de temps dure un changement des primes",
    invalid: (most) => `Saisissez un montant entier de 0 à ${most}.`,
    allNothing: "Une phase qui ne verse rien n'est plus listée : laissez au moins un montant au-dessus de zéro.",
    placeField: (place) => `Prime du championnat pour la ${format(place)}e place`,
    changedIn: (league, groups) =>
      groups > 1 ? `Pour chaque club de ${league}, dans ${format(groups)} groupes` : `Pour chaque club de ${league}`,
  },

  sponsorships: {
    title: "Contrats de sponsoring",
    reading: "Lecture des contrats de sponsoring du club…",
    none: "Le club n'a aucun contrat de sponsoring.",
    perSeason: "Par saison",
    total: "Valeur totale",
    term: "Durée",
    years: (count) => `${format(count)} ${plural(count) ? "ans" : "an"}`,
    unnamed: (kind) => `Type ${format(kind)}`,
    unnamedTitle: "Ce type de contrat n'a pas encore été associé à un nom de l'écran du jeu",
    ended: "Terminé",
    endedTitle: "Terminé avant la date du jeu\u00a0: l'écran Sponsoring du jeu ne l'affiche plus",
    falls: (percent) => `Baisse de ${format(percent)} % en cas de relégation`,
    rises: (percent) => `Hausse de ${format(percent)} % en cas de promotion dans l'élite`,
    note: "Lecture seule. Ce sont les montants que le jeu conserve pour chaque contrat. Son écran Sponsoring affiche les contrats qui ne sont pas terminés.",
    unavailableBuild: "Personne n'a encore vérifié où cette version du jeu garde les contrats de sponsoring ; l'éditeur n'en montre donc aucun plutôt que de lire la mauvaise mémoire.",
    unavailableUnreadable: "L'éditeur a cherché les contrats de sponsoring là où il les attend dans cette version du jeu, mais ce qu'il a trouvé ne ressemble pas aux données du jeu ; il n'en montre donc aucun.",
  },

  competitions: {
    substitutes: "Remplaçants",
    substitutesNote: "La règle s’applique dès maintenant aux matchs de championnat. La saison suivante est configurée à partir des fichiers du jeu.",
    substitutesUnavailable: "Les règles de remplacement sont indisponibles.",
    substitutesMixed: "Les phases ont des règles différentes.",
    substitutesCounts: (n: string, u: string) => `${n} sur le banc, ${u} changements`,
    substitutesWindows: (w: string) => `, en ${w} fenêtres`,
    substitutesExtraTime: (e: string) => `, ${e} de plus en prolongation`,
    nav: "Compétitions",
    search: "Rechercher des compétitions par nom, pays ou UID",
    summary: (total, shown) =>
      total > shown ? `${format(shown)} compétitions sur ${format(total)}` : `${format(total)} compétitions`,
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "Aucune compétition de ce pays n'a de règles d'effectif." : "Aucune compétition avec des règles d'effectif trouvée.";
      }
      return filtered ? `Aucune compétition de ce pays ne correspond à « ${query} ».` : `Aucune compétition ne correspond à « ${query} ».`;
    },
    reading: "Lecture des règles d'effectif des compétitions dans le jeu… Cela prend quelques secondes.",
    readAgain: "Relire",
    readAgainTitle: "Relire les règles dans le jeu",
    listNote: "Seules les compétitions que le jeu fait jouer dans cette sauvegarde sont listées.",
    unavailableTitle: "Aucune règle d'effectif à afficher",
    unavailableBuild: "Personne n'a encore vérifié où cette version du jeu garde les règles d'effectif des compétitions : l'éditeur n'en montre donc aucune plutôt que de lire la mauvaise mémoire.",
    unavailableUnreadable: "L'éditeur a cherché les règles d'effectif là où il les attend dans cette version du jeu, mais ce qu'il a trouvé ne ressemble pas aux données du jeu : il n'en montre donc aucune.",
    columns: {
      name: "Compétition",
      nation: "Pays",
      level: "Niveau",
      rules: "Règles",
      uid: "UID",
    },
    level: (level) => format(level),
    rulesCount: (current, next) =>
      next === null || next === current ? format(current) : `${format(current)} · ${format(next)}`,
    rulesCountTitle: "Règles d'effectif cette saison, et la saison prochaine si leur nombre diffère",
    international: "International",
    filters: {
      nation: "Pays",
      allNations: "Tous les pays",
    },
    title: "Règles d'effectif",
    intro: "Combien de joueurs d'un type un effectif peut inscrire, ou une équipe aligner pour un match, dans cette compétition. Qui compte comme étranger ou comme formé localement, c'est le jeu qui en décide.",
    seasons: { current: "Cette saison", next: "Saison prochaine" },
    began: (year) => `a commencé en ${year}`,
    begins: (year) => `commence en ${year}`,
    noRules: "Aucune règle d'effectif.",
    noNext: "Le jeu ne contient aucune règle pour la saison prochaine.",
    noneGiven: "Le jeu ne donne aucune règle d'effectif à cette compétition, il n'y a donc rien à changer ici.",
    ruleColumns: {
      rule: "Règle",
      where: "Compté dans",
      limit: "Limite",
      value: "Joueurs",
    },
    atMost: "Au plus",
    atLeast: "Au moins",
    scopes: {
      squad: "Effectif",
      matchSquad: "Groupe du match",
      eleven: "Onze",
      startingEleven: "Onze de départ",
      bench: "Banc",
    },
    who: {
      squadSize: "Joueurs dans l'effectif",
      foreign: "Joueurs étrangers",
      foreignExceptAsian: "Joueurs étrangers, hors Asiatiques",
      foreignGoalkeepers: "Gardiens de but étrangers",
      nonEu: "Joueurs hors UE",
      domestic: "Joueurs nationaux",
      domesticGoalkeepers: "Gardiens de but nationaux",
      goalkeepers: "Gardiens de but",
      outfield: "Joueurs de champ",
      nonHomegrown: "Joueurs non formés localement",
      youthContract: "Joueurs sous contrat jeune",
      fullTime: "Joueurs sous contrat à plein temps",
      amateur: "Joueurs amateurs",
      youthOrAmateur: "Joueurs jeunes ou amateurs",
      trialists: "Joueurs à l'essai",
      loans: "Joueurs prêtés",
      internationals: "Joueurs internationaux",
      otherTeam: "Joueurs inscrits dans une autre équipe",
      firstTeam: "Joueurs inscrits dans l'équipe première",
      over: (age) => `Joueurs de plus de ${format(age)} ans`,
      under: (age) => `Joueurs de moins de ${format(age)} ans`,
      domesticUnder: (age) => `Joueurs nationaux de moins de ${format(age)} ans`,
      foreignOver: (age) => `Joueurs étrangers de plus de ${format(age)} ans`,
      goalkeepersOver: (age) => `Gardiens de but de plus de ${format(age)} ans`,
      outfieldOver: (age) => `Joueurs de champ de plus de ${format(age)} ans`,
      homegrown: (from, fromAge, toAge) => {
        const ages = `formés entre ${format(fromAge)} et ${format(toAge)} ans`;
        if (from === "club") {
          return `Formés au club (${ages})`;
        }
        return from === "nation" ? `Formés dans le pays (${ages})` : `Formés au club ou dans le pays (${ages})`;
      },
      homegrownUnder: (age, fromAge, toAge) =>
        `Joueurs de moins de ${format(age)} ans formés dans le pays (formés entre ${format(fromAge)} et ${format(toAge)} ans)`,
    },
    unnamedKind: (kind) => `Règle de type ${format(kind)}`,
    gameKey: (key) => `Nom de cette règle dans le jeu : ${key}`,
    teamsFrom: (competition) => `Équipes de ${competition}`,
    teamsFromUnknown: "Équipes d'une autre division",
    condition: (code) => `Conditionnelle (${code})`,
    conditionTitle: "Le jeu applique cette règle sous une condition qui lui est propre, que l'éditeur n'explique pas encore.",
    years: (from, to) => {
      if (from !== null && to !== null) {
        return from === to ? `${from}` : `${from}–${to}`;
      }
      return from !== null ? `à partir de ${from}` : `jusqu'en ${to}`;
    },
    yearsTitle: "Les saisons pour lesquelles les règles du pays donnent cette règle, d'après l'année où une saison commence",
    leftAlone: "Laissée telle quelle",
    notSavedTitle:
      "La sauvegarde ne contient pas cette règle, une modification disparaîtrait au chargement\u00a0: l'éditeur la laisse telle quelle",
    notACountTitle: "Un montant d'argent, pas un nombre de joueurs : l'éditeur le laisse tel quel.",
    noneChangeable: "Ces règles ne peuvent pas encore être modifiées, à aucune date\u00a0: l'éditeur ne modifie une règle que s'il la trouve aussi dans les règles que la sauvegarde conserve, pour que la modification soit encore là au chargement de la sauvegarde, et il n'y a pas trouvé celles de cette compétition. Pour l'instant, c'est le cas des championnats féminins, de la Major League Soccer et de quelques coupes.",
    unsavedNote: "Le jeu ne garde les règles de cette compétition dans aucune sauvegarde\u00a0: il les crée lui-même à chaque chargement, et de nouveau à chaque saison. L'éditeur maintient donc une modification ici\u00a0: il l'écrit dans le jeu en cours, la retient pour cette carrière et la réécrit chaque fois qu'il se connecte ou relit les données. Après avoir chargé une sauvegarde, connectez l'éditeur (ou cliquez sur Recharger les données) une fois pour que la modification revienne. Annuler dans Modifications la relâche.",
    heldTag: "Maintenue",
    heldTitle: (original) =>
      `L'éditeur maintient ce nombre et le réécrit chaque fois qu'il lit le jeu\u00a0; celui du jeu est ${format(original)}`,
    savedDiffers: (value) => `Les règles de la sauvegarde indiquent ${format(value)}`,
    savedDiffersTitle:
      "Le jeu suit la liste et la refait à partir de la sauvegarde au chargement\u00a0; une modification ici change les deux",
    edit: "Modifier les règles",
    editTitle: "Modifier les nombres des règles d'effectif de cette compétition",
    save: "Enregistrer les règles",
    saving: "Enregistrement…",
    cancel: "Annuler",
    invalid: (most) => `Saisissez un nombre entier de 0 à ${format(most)}.`,
    shared: (names) => `Ces règles sont aussi celles de ${names} : une modification vaut aussi pour elles.`,
    currentNote: (turn) =>
      `Une modification ici vaut pour le reste de cette saison${turn === null ? "" : `, qui change le ${turn}`}. Le jeu compte les effectifs avec elle tout de suite ; ses propres écrans la montrent une fois un jour passé.`,
    nextNote: (turn) =>
      `Une modification ici devient la règle de cette saison au changement de saison${turn === null ? "" : ` (le ${turn})`} et reste pour les saisons suivantes, sauf si le jeu a ses propres règles pour une saison ultérieure. La page Saison prochaine du jeu la montre tout de suite.`,
    lasts: "Une modification est écrite dans la liste que le jeu suit et dans les règles du pays que la sauvegarde garde ; elle est donc de nouveau là au chargement de la sauvegarde. Une modification d'une règle de cette saison prend fin au changement de saison : les règles de la saison prochaine prennent sa place. Annuler dans Modifications remet l'ancien nombre.",
    infoLabel: "Comment une modification d'une règle d'effectif dure",
    ruleField: (season, rule) => `Règle d'effectif, ${season.toLowerCase()} : ${rule}`,
    alsoFor: (count) =>
      count === 1 ? "Aussi pour 1 autre compétition aux mêmes règles" : `Aussi pour ${format(count)} autres compétitions aux mêmes règles`,
  },
  app: {
    stage: "bêta",
    settingsLabel: "Paramètres",
    languageLabel: "Langue",
    currencyLabel: "Devise",
    wagesLabel: "Salaires",
    wagePeriods: {
      weekly: "Hebdomadaire",
      monthly: "Mensuel",
      yearly: "Annuel",
    },
    themeLabel: "Thème",
    themeSystem: "Système",
    themeLight: "Clair",
    themeDark: "Sombre",
    themeNavy: "Marine",
    themeBlack: "Noir",
    themeContrast: "Contraste élevé",
    settingsBack: "Retour",

    noteEditable:
      "Les modifications n'atteignent le jeu que lorsque vous les appliquez. Faites d'abord une copie de sauvegarde de " +
      "votre partie.",
    noteReadOnly: "Lecture seule\u00a0: Windows n'a pas laissé FMLibreEditor écrire dans le jeu.",
    noteUnknownBuild: "Lecture seule\u00a0: cette version du jeu est nouvelle pour FMLibreEditor.",
    noteNotConnected: "Rien ne change dans le jeu tant que vous n'avez pas modifié puis appliqué.",

    notConnected: "Non connecté",
    connected: "Connecté",
    previewTag: "aperçu dans le navigateur · données d'exemple",
    noDate: "Aucune date de jeu",
    noDateTitle:
      "La date du jeu n'a pas pu être lue\u00a0: pas d'âges, et les filtres d'âge ne trouvent personne. Vérifiez les mises à jour.",
    reload: "Recharger les données",
    currentPerson: "Profil actuel",
    noCurrentPerson: "Profil non identifié. Laissez le profil d’un joueur ou d’un membre du staff ouvert dans FM27 et réessayez.",
    refresh: "Actualiser",
    detecting: "Recherche de Football Manager…",
    connecting: "Lecture des joueurs, du staff et des clubs…",
    reloading: "Relecture des joueurs, du staff et des clubs…",

    /**
     * The notice under the masthead once the game has loaded a save, or gone back to its main menu, since the data was
     * read (`SaveChangedNotice`), beside a Reload data button.
     */
    saveChanged: {
      title: "La partie du jeu a changé",
      text:
        "Le jeu a chargé une partie, ou est revenu à son menu principal, depuis que FMLibreEditor l'a lu. Tant que vous " +
        "ne rechargez pas les données, il ne modifie rien dans le jeu et ne maintient aucun blocage\u00a0: ce qu'il affiche " +
        "peut appartenir à une autre partie.",
    },

    refrozen: {
      title: "De nouveau bloqués, comme la dernière fois",
      waitingTitle: "Ce qui était bloqué attend pour l'instant",
      players: (names) => `Attributs\u00a0: ${names}`,
      staff: (names) => `Attributs du staff\u00a0: ${names}`,
      clubs: (names) => `Argent\u00a0: ${names}`,
      fitness: (names) => `Énergie et forme physique\u00a0: ${names}`,
      positions: (names) => `Postes\u00a0: ${names}`,
      stadiums: (names) => `Noms de stade\u00a0: ${names}`,
      boosted: (names) => `Boost pour le match\u00a0: ${names}`,
      putBack: (names) => `Boost terminé\u00a0: ${names}`,
      development: (names) => `Rythme de progression\u00a0: ${names}`,
      putBackTitle: "Attributs remis comme avant",
      more: (count) => `et ${counted(count, "autre", "autres")}`,
      waiting: (count) =>
        `${plural(count) ? `${format(count)} éléments sont mémorisés` : `${format(count)} élément est mémorisé`} ` +
        `mais pas bloqué${agree(count)} pour l'instant\u00a0: FMLibreEditor ne peut pas encore écrire dans cette ` +
        "version du jeu.",
      dismiss: "Fermer",
    },

    boostInfo: {
      label: "Comment fonctionne le boost pour le match\u00a0?",
      note:
        "Pour un jour de match\u00a0: cochée un jour où l'équipe joue, la case met chaque attribut au maximum jusqu'au " +
        "changement de jour dans le jeu, puis le remet comme avant. Gardez l'app ouverte jusque-là.",
    },

    freezeInfo: {
      label: "Comment fonctionne le blocage\u00a0?",
      note:
        "Le blocage ne modifie pas le jeu définitivement\u00a0: toutes les 2 secondes, FMLibreEditor remet ce que le jeu " +
        "a retiré. Il ne fonctionne donc que tant que l'application est ouverte et connectée\u00a0; fermez-la, et le jeu " +
        "recommence à modifier ces valeurs. L'application se souvient de ce qui est bloqué dans cette partie, et le " +
        "bloque à nouveau la prochaine fois qu'elle s'y connecte.",
    },
    moreInfo: "Plus d'informations",

    connect: {
      title: "Se connecter à Football Manager 27",
      intro:
        "FMLibreEditor lit la mémoire du jeu pendant qu'il tourne. Lancez le jeu et chargez une partie, puis " +
        "connectez-vous.",
      notRunning: "Football Manager 27 n'est pas lancé.",
      openFailed: (error) => `Impossible d'ouvrir le jeu\u00a0: ${error}`,
      game: "Jeu",
      gameData: "Données du jeu",
      loaded: "Chargées",
      stillLoading: "Chargement en cours\u00a0; attendez le menu principal",
      process: "Processus",
      pid: (pid) => `PID ${pid}`,
      several: "Plusieurs copies du jeu sont lancées\u00a0; la première est utilisée.",
      button: "Se connecter et lire les joueurs, le staff et les clubs",

      bridge: {
        title: "Le bridge (macOS)",
        intro:
          "macOS ne laisse aucune application accéder à la mémoire d'une autre\u00a0: FM27 doit donc transmettre sa " +
          "mémoire lui-même. Il le fait dès qu'il charge le bridge de FMLibreEditor\u00a0: une petite bibliothèque qui " +
          "n'intercepte et ne modifie rien dans le jeu, et ne donne sa mémoire qu'à cette application. Une option de " +
          "lancement dans Steam fait charger le bridge par FM27.",
        library: "Bridge",
        installed: "Installé",
        missing: "Non installé",
        launchOption: "Option de lancement",
        set: "Définie dans Steam",
        notSet: "Non définie",
        ready:
          "Prêt. Lancez FM27 depuis Steam (quittez-le et relancez-le s'il est ouvert), chargez une partie, puis " +
          "connectez-vous.",
        steamRunning:
          "Steam est ouvert, et garde les options de lancement tant qu'il l'est. Quittez Steam pour que l'option de " +
          "lancement soit définie pour vous, ou saisissez-la vous-même dans Steam.",
        setUp: "Installer le bridge",
        remove: "Supprimer le bridge",
        manual:
          "Ou, dans Steam, faites un clic droit sur Football Manager 27 › Propriétés › Général › Options de lancement, " +
          "et saisissez\u00a0:",
        copy: "Copier",
        copied: "Copié",
      },
    },
  },

  graphics: {
    reading: "Lecture des packs graphiques…",
    summary: ({ clubLogos, flags, faces }) =>
      `Graphismes\u00a0: ${counted(clubLogos, "logo de club", "logos de club")} · ` +
      `${counted(flags, "drapeau", "drapeaux")} · ${counted(faces, "visage", "visages")}`,
    none: "Aucun pack graphique trouvé",
    noneHint: "Les packs de logos et de visages vont dans le dossier graphics de FM27.",
    game: ({ clubLogos, flags, faces }) =>
      `Du jeu\u00a0: ${counted(clubLogos, "logo de club", "logos de club")} · ` +
      `${counted(flags, "drapeau", "drapeaux")} · ${counted(faces, "visage", "visages")}`,
    gameHint: "Là où un pack n'a pas l'image, celle du jeu est affichée. Le jeu n'en a que pour ses championnats sous licence.",
  },

  compatibility: {
    unknownBuild: (game) => `FMLibreEditor n'a pas encore été vérifié avec ${game}`,
    unknownBuildText:
      "Le jeu a probablement été mis à jour. FMLibreEditor a trouvé les données du jeu et les a vérifiées, mais il " +
      "n'écrit pas dans une version avec laquelle il n'a pas été testé tant que vous ne l'autorisez pas. Un nouveau " +
      "FMLibreEditor suit généralement en quelques jours.",
    failedTitle: "Certaines données du jeu n'ont pas passé les vérifications",
    reloadHint: "Si une partie était encore en cours de chargement, «\u00a0Recharger les données\u00a0» vérifie à nouveau.",
    noDate: "La date du jeu n'a pas passé les vérifications\u00a0: aucun âge n'est donc affiché.",
    failed: (names) => `En lecture seule\u00a0: ${names}.`,
    failedCheck: (name, fit, sampled) =>
      `${name} (${format(fit)} sur ${format(sampled)} conforme${agree(fit)})`,
    join: (names) =>
      names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}`,
    allow: "Modifier quand même",
    allowTitle:
      "Activer la modification jusqu'à ce que l'application soit fermée ou se reconnecte. Faites d'abord une copie de votre partie.",
  },

  diagnostics: {
    copy: "Copier le diagnostic",
    copyTitle:
      "Copier ce que l'application a trouvé dans le jeu, pour un rapport de bug\u00a0; ne contient ni noms ni chemins",
    copied: "Copié",
    failed: (reason) => `Impossible de copier le diagnostic\u00a0: ${reason}`,
  },

  checks: {
    gameDate: "la date du jeu",
    players: "les données des joueurs",
    positions: "les postes",
    attributes: "les attributs",
    personality: "la personnalité",
    liveValues: "l'énergie, la forme physique, la fatigue et le moral",
    contracts: "les contrats",
    teams: "les équipes",
    staff: "le staff",
    clubs: "les clubs",
    cohesion: "la cohésion avec les clubs",
    tactics: "la familiarité tactique",
  },

  update: {
    available: (version) => `FMLibreEditor ${version} est disponible`,
    youHave: (version) => `Vous avez la version ${version}.`,
    download: "Télécharger",
    install: "Mettre à jour",
    installTitle: "Télécharger et installer la nouvelle version\u00a0; l'application se ferme et se rouvre avec elle",
    preparing: "Préparation…",
    downloading: (percent) => (percent === null ? "Téléchargement…" : `Téléchargement… ${percent}\u00a0%`),
    installing: "Installation\u00a0: FMLibreEditor se ferme et se rouvre avec la nouvelle version.",
    installFailed: (reason) => `Mise à jour impossible\u00a0: ${reason}. Téléchargez-la plutôt depuis sa page.`,
    notInstallable: "Cette version ne peut pas être installée d'ici. Téléchargez-la plutôt depuis sa page.",
    later: "Plus tard",
    check: "Rechercher des mises à jour",
    checking: "Recherche de mises à jour…",
    upToDate: "Vous avez la dernière version.",
    failed: "Impossible de rechercher des mises à jour.",
  },

  star: {
    title: "Vous aimez FMLibreEditor\u00a0?",
    text: "Une étoile sur GitHub l'aide à toucher plus de joueurs et à progresser plus vite.",
    star: "Mettre une étoile sur GitHub",
    dismiss: "Non merci",
  },

  edit: {
    unknownNation: "Pays inconnu",
    unknownCity: "Ville inconnue",
    edit: "Modifier",
    editTitle: "Modifier les valeurs de ce profil dans le jeu",
    startFailed: (reason) => `Impossible de commencer la modification\u00a0: ${reason}`,
    positionRating: (position) => `Note au poste ${position}`,
    was: (value) => `avant\u00a0: ${value}`,
    invalid: (min, max) => `Saisissez un nombre entier de ${min} à ${max}`,
    invalidDate: (from, to) => `Saisissez une date du ${from} au ${to}`,
    invalidMoney: (from, to) => `Saisissez un montant entier de ${from} à ${to}`,
    invalidPercentage: (from, to) => `Saisissez un pourcentage entier de ${from} à ${to}`,
    percent: "%",
    yes: "Oui",
    no: "Non",
    none: "aucun",

    // Le pied de page
    footer: "Modification en cours",
    changes: changeCount,
    invalidCount: (count) => `${count} non valide${agree(count)}`,
    review: "Revoir",
    reviewList: "Modifications à appliquer",
    discard: "Abandonner",
    apply: "Appliquer",
    applying: "Application…",
    applyBlocked: "Corrigez d'abord les valeurs non valides",
    done: "Terminé",
    confirmDiscard: (count) => `Abandonner ${changes(count)}\u00a0?`,
    keepEditing: "Continuer à modifier",

    // Après Appliquer
    applied: (count) => `${changes(count)} appliquée${agree(count)}`,
    nothingToChange: "Rien à changer\u00a0: le jeu a déjà ces valeurs.",
    refused: (label, reason) => `${label}\u00a0: ${reason}`,
    rereadFailed: (reason) => `Impossible de relire les valeurs\u00a0: ${reason}`,
    dismiss: "Fermer",
  },

  changes: {
    nav: "Modifications",
    title: "Modifications",
    hint:
      "Les plus récentes d'abord. L'application garde les modifications de chaque carrière, elles sont donc listées de nouveau après un redémarrage. Une modification ne peut être annulée que tant que le jeu garde la valeur qu'elle a écrite.",
    /** Under the hint, when the list holds changes from earlier sessions: how many, and how many of them the game did not hold. */
    earlierNote: (count, missing) =>
      `${changeCount(count)} de sessions précédentes` + (missing > 0 ? `, dont ${format(missing)} absente${agree(missing)} du jeu à la lecture des données` : "") + ". Les transferts, soins, liens, clauses et noms restent dans l'historique, sans Annuler.",
    /** The small tag after the name of an earlier change, and its hover text. */
    earlierTag: "Précédente",
    earlierTitle: "Écrite avant la dernière connexion de l'application et gardée dans l'historique de cette carrière",
    /** Under the status of an earlier change: whether the game held its value when the data was last read. */
    inGame: "Dans le jeu",
    inGameTitle: "Le jeu avait cette valeur à la dernière lecture des données",
    notInGame: "Pas dans le jeu",
    notInGameTitle:
      "Absente du jeu à la dernière lecture\u00a0: pas sauvegardée après la modification, ou changée par le jeu depuis",
    /** In the place of Undo for an earlier change that cannot be undone from here, and its hover text. */
    historyOnly: "Historique",
    historyOnlyTitle: "Faite avant la dernière connexion de l'application\u00a0: l'annuler demandait la mémoire du jeu telle qu'elle était alors",
    /** Under a mass edit: how many of its earlier changes the game did not hold. */
    batchNotInGame: (count) => `${format(count)} absente${agree(count)} du jeu`,
    /** Empties the list and the history of the career; the question that asks first, and its two answers. */
    clearHistory: "Effacer l'historique",
    clearHistoryTitle:
      "Vider cette liste et oublier l'historique de cette carrière\u00a0; les modifications restent dans le jeu",
    confirmClear: "Effacer l'historique de cette carrière\u00a0? Les modifications restent dans le jeu, mais ne pourront plus être annulées d'ici.",
    keepHistory: "Garder",
    clearConfirm: "Effacer",
    continueHint: "Le jeu affiche une modification une fois qu'il avance\u00a0: appuyez sur Continuer dans le jeu.",
    swappedWith: (name) => `Échange avec ${name}`,
    released: (name) => `Libération ${de(name)}`,
    fee: (amount) => `Montant\u00a0: ${amount}`,
    arranged: (date) => `Le jeu effectue le déplacement le ${date}`,
    arrangedLoan: (day, until) => `Le jeu effectue le prêt le ${day}, jusqu’au ${until}`,
    optionRemoved: (amount) => `Option d'achat (${amount}) supprimée`,
    healed: (count) => counted(count, "blessure soignée", "blessures soignées"),
    lifted: (count) => counted(count, "suspension levée", "suspensions levées"),
    keptPlaying: (date) => (date === null ? "Continuera à jouer" : `Retraite prévue le ${date} annulée`),
    count: (total, undone) => {
      const count = changeCount(total);
      return undone === 0 ? count : `${count} · ${format(undone)} annulée${agree(undone)}`;
    },
    empty:
      "Aucune modification pour l'instant. Ouvrez un joueur, un membre du staff ou un club et choisissez Modifier, ou " +
      "utilisez Modification groupée dans une liste.",
    columns: {
      time: "Heure",
      name: "Nom",
      field: "Champ",
      before: "Avant",
      after: "Après",
      lasts: "Durée",
      status: "Statut",
    },
    kinds: { player: "Joueur", staff: "Staff", club: "Club", nationalTeam: "Sélection", competition: "Compétition" },
    stored: (change) => `valeur brute ${change}`,
    undone: (time) => `Annulée à ${time}`,
    undo: "Annuler",
    undoTitle: (label) => `Réécrire dans le jeu l'ancienne valeur de «\u00a0${label}\u00a0»`,
    batch: "Modification groupée",
    batchCount: (total, remaining) =>
      remaining === 0
        ? `${changeCount(total)} · ${plural(total) ? "toutes annulées" : "annulée"}`
        : `${changeCount(total)} · ${format(remaining)} non annulée${agree(remaining)}`,
    showChanges: "Afficher les modifications",
    hideChanges: "Masquer les modifications",
    undoBatch: "Annuler la modification groupée",
    undoBatchTitle: (remaining) =>
      `Réécrire dans le jeu les anciennes valeurs de cette modification groupée (${format(remaining)} encore en place)`,

    pages: "Pages de la liste",
    batchPages: "Pages des modifications de cette modification groupée",
    previous: "Précédent",
    next: "Suivant",
    range: (first, last, total) => `${format(first)}–${format(last)} sur ${format(total)}`,

    // Search and filters
    /** The search box: what it looks through. Its name for assistive technology is the same. */
    searchPlaceholder: "Rechercher des modifications par nom, UID, champ, club ou note",
    /** The name of the three buttons that choose which sessions' changes are listed, for assistive technology. */
    sessionGroup: "Session",
    sessions: { all: "Toutes", this: "Cette session", earlier: "Sessions précédentes" },
    /** The check boxes: only changes still in place, and only earlier ones the game did not hold; their hover text. */
    notUndone: "Non annulées",
    notUndoneTitle: "Seulement les modifications toujours en place",
    notInGameFilterTitle: "Seulement les modifications précédentes que le jeu n'avait pas à la dernière lecture des données",
    /** Takes the search text and every choice away. */
    clearFilter: "Effacer le filtre",
    /** The line beside the title while a search or a filter is on: `matching` of the `total` changes, `undone` of those undone. */
    filteredCount: (matching, total, undone) => {
      const count = `${format(matching)} sur ${changeCount(total)}`;
      return undone === 0 ? count : `${count} · ${format(undone)} annulée${agree(undone)}`;
    },
    /** Under a mass edit while a search or a filter is on: how many of its changes they leave. */
    batchMatching: (matching, total) => `${format(matching)} sur ${format(total)} ${plural(matching) ? "correspondent" : "correspond"}`,
    /** In the place of the list when the search and the filters leave no change. */
    noMatches: "Aucune modification ne correspond à la recherche et aux filtres.",

    lasting: { save: "Dans la partie", season: "Cette saison", open: "App ouverte" },
    lastingTitle: {
      save: "Reste une fois que le jeu sauvegarde.",
      season: "Jusqu'à ce que le jeu prépare la saison suivante.",
      open: "Le jeu remet sa propre valeur en chargeant la partie\u00a0; l'app la réécrit tant qu'elle est connectée.",
    },
    addNote: "Ajouter une note",
    editNote: "Modifier la note",
    pickAll: "Choisir toutes les modifications affichées",
    pickChange: "Choisir cette modification",
    picked: (count: number) => `${format(count)} choisie${plural(count) ? "s" : ""}`,
    undoPicked: "Annuler les choisies",
    clearPicked: "Décocher",
    redo: "Rétablir",
    redoTitle: "Réécrit la valeur, comme une nouvelle modification.",
    mark: "Repère",
    markPlaceholder: "Nom du repère",
    addMark: "Ajouter",
    saveTemplate: "Enregistrer comme modèle",
    saveTemplateTitle: (menu: string) => `Garde ces valeurs pour les écrire à d'autres, depuis ${menu} dans un profil.`,
    templatePlaceholder: "Nom du modèle",
    saveTemplateButton: "Enregistrer",
    templateSaved: (name: string) => `Enregistré sous «\u00a0${name}\u00a0»`,
    markSince: (count: number) => `${changeCount(count)} depuis`,
    undoSince: "Annuler depuis",
    undoSinceTitle: "Annule ce que l'éditeur a écrit depuis ce repère. Ce que le jeu a fait depuis reste.",
    removeMark: "Retirer le repère",
    undoUntilLoad: "L'annulation fonctionne jusqu'à ce que le jeu charge une partie ou que l'app se ferme.",
    undoUntilMove: "Annulable jusqu'à ce que le jeu fasse l'opération, le lendemain.",
  },

  export: {
    button: "Exporter",
    buttonTitle: {
      player: "Écrire les joueurs affichés par la liste dans un fichier CSV ou JSON",
      staff: "Écrire les membres du staff affichés par la liste dans un fichier CSV ou JSON",
      club: "Écrire les clubs affichés par la liste dans un fichier CSV ou JSON",
    },
    title: { player: "Exporter les joueurs", staff: "Exporter le staff", club: "Exporter les clubs" },
    scope: (entity, count) =>
      count === 0
        ? `Aucun ${nouns[entity].one} ne correspond à la recherche et aux filtres.`
        : `${entityCount(entity, count)}\u00a0: ce que sélectionnent la recherche et les filtres de la liste, dans son ` +
          "ordre.",
    formatLabel: "Format",
    formats: {
      csv: "CSV, séparateur virgule",
      csvSemicolon: "CSV, séparateur point-virgule",
      json: "JSON",
    },
    formatHints: {
      csv: "Pour la plupart des tableurs et des scripts",
      csvSemicolon:
        "Pour Excel quand les décimales s'écrivent avec une virgule\u00a0: en français, en espagnol ou en allemand, par " +
        "exemple",
      json: {
        player: "Pour les scripts\u00a0: les postes, les attributs et la personnalité en objets à part",
        staff: "Pour les scripts\u00a0: les attributs, la personnalité et le contrat en objets à part",
        club: "Pour les scripts\u00a0: les supporters, les infrastructures, le stade et les finances en objets à part",
      },
    },
    contents: {
      player:
        "Pour chaque joueur\u00a0: niveaux, postes et notes par poste, attributs sur l'échelle 1–20 (y compris les " +
        "attributs cachés), personnalité, réputation, sélections, et contrat avec ses clauses, avec la date du jeu. " +
        "Aussi le club et son UID, s'il s'agit d'une joueuse ou d'un joueur généré et, pour un joueur prêté, le " +
        "club auquel il appartient et le dernier jour du prêt. " +
        "L'argent est en livres, comme le jeu le garde. Rien ne change dans le jeu.",
      staff:
        "Pour chaque membre du staff\u00a0: fonction et club, niveaux, attributs sur l'\u00e9chelle 1\u201320, personnalit\u00e9, " +
        "r\u00e9putation et contrat (salaire et dates), avec la date du jeu. L'argent est en livres, comme le jeu le garde. " +
        "Rien ne change dans le jeu.",
      club:
        "Pour chaque club\u00a0: pays, championnat, réputation, année de fondation, abonnements, followers sur les réseaux sociaux, profil " +
        "et caractéristiques des supporters, infrastructures, stade et finances (solde, budget transferts, dépenses " +
        "salariales et budget salarial hebdomadaires, prix des places), avec la date du jeu. FM ne garde les finances " +
        "que pour les clubs des championnats joués. L'argent est en livres, comme le jeu le garde. Rien ne change dans " +
        "le jeu.",
    },
    export: "Exporter",
    exporting: "Exportation…",
    done: (entity, count, file) => `${entityCount(entity, count)} exporté${agree(count)} dans ${file}`,
    folder: (folder) => `dans ${folder}`,
    skipped: (entity, count) =>
      plural(count)
        ? `${entityCount(entity, count)} ont changé dans le jeu pendant leur lecture et ont été exclus.`
        : `${entityCount(entity, count)} a changé dans le jeu pendant sa lecture et a été exclu.`,
    open: "Ouvrir",
    openTitle: "Ouvrir le fichier avec l'application que votre système lui associe",
    show: "Afficher dans le dossier",
    showTitle: "Afficher le fichier dans son dossier",
    close: "Fermer",

    /** The export of "My club": the players of the shown team, or of all of the club's teams. */
    squad: {
      buttonTitle: "Écrire les joueurs du club dans un fichier CSV ou JSON",
      choiceLabel: "Équipes",
      allTeams: "Toutes les équipes du club",
      teamScope: (count: number) =>
        count === 0
          ? "Cette équipe n'a aucun joueur."
          : `${entityCount("player", count)}\u00a0: tous ceux de l'équipe affichée, les meilleurs d'abord.`,
      allScope: (count: number) =>
        count === 0
          ? "Les équipes du club n'ont aucun joueur."
          : `${entityCount("player", count)}\u00a0: tous ceux des équipes du club, chacun une fois, les ` +
            "meilleurs d'abord.",
    },

    /** The export of the Changes view: a CSV file of the changes its search and filters show. */
    changes: {
      buttonTitle: "Écrire les modifications affichées par la liste dans un fichier CSV",
      title: "Exporter les modifications",
      /** What the export covers: everything the list's search and filters select, or, with none on, the whole history. */
      scope: (count, filtering) =>
        count === 0
          ? "Aucune modification ne correspond à la recherche et aux filtres."
          : filtering
            ? `${changeCount(count)}\u00a0: ce que sélectionnent la recherche et les filtres, de la plus récente à la plus ancienne.`
            : `${changeCount(count)}\u00a0: tout l'historique de cette carrière, de la plus récente à la plus ancienne.`,
      contents:
        "Pour chaque modification\u00a0: l'heure (locale, avec son décalage par rapport à UTC), le nom et l'UID, le " +
        "champ, l'ancienne et la nouvelle valeur telles que le jeu les garde et telles qu'elles sont affichées ici, " +
        "les notes que la liste met dessous, la modification groupée dont elle faisait partie, le moment où elle a " +
        "été annulée, et si elle date d'une session précédente et se trouve dans le jeu. Rien ne change dans le jeu.",
      done: (count, file) => `${changeCount(count)} exportée${agree(count)} dans ${file}`,
    },
  },

  massEdit: {
    button: "Modification groupée",
    buttonTitle: "Modifier les valeurs de tout ce qu'affiche la liste, avec d'abord un aperçu",
    title: {
      player: "Modification groupée des joueurs",
      staff: "Modification groupée du staff",
      club: "Modification groupée des clubs",
    },

    // Ce à quoi elle s'applique
    scope: (entity, total) =>
      `${entityCount(entity, total)} affiché${agree(total)} actuellement par la liste (recherche et filtres)`,
    scopeAll: (shown) =>
      `C'est-à-dire tous les résultats, pas seulement les ${format(shown)} premières lignes à l'écran.`,
    scopeClub: (entity, total, club) =>
      total === 1
        ? `Le seul ${nouns[entity].one} du club ${club}`
        : `Les ${entityCount(entity, total)} du club ${club}`,
    scopeNone: (entity) =>
      `Aucun ${nouns[entity].one} ne correspond à la recherche et aux filtres\u00a0: il n'y a rien à modifier.`,
    scopeTooMany: (entity, total, limit) =>
      `${entityCount(entity, total)} affiché${agree(total)} par la liste\u00a0: c'est plus qu'une modification groupée ` +
      `n'en accepte (${format(limit)}). Affinez d'abord la recherche ou les filtres.`,
    loadingFields: "Lecture des champs…",
    fieldsFailed: (reason) => `Impossible de lire les champs\u00a0: ${reason}`,
    applyTo: "Appliquer à",
    targetPicked: (count) => `Les lignes sélectionnées (${format(count)})`,
    targetView: (count) => `Les lignes visibles (${format(count)})`,
    targetAll: (count) => `Tous les résultats (${format(count)})`,
    scopePicked: (entity, total) => `Sélectionnés dans la liste\u00a0: ${entityCount(entity, total)}`,
    scopeView: (entity, total) => `Visibles dans la liste\u00a0: ${entityCount(entity, total)}`,

    // Les champs à modifier
    groups: {
      ability: "Niveau",
      technical: "Attributs techniques",
      mental: "Attributs mentaux",
      physical: "Attributs physiques",
      goalkeeping: "Attributs de gardien",
      hidden: "Attributs cachés",
      feet: "Pieds",
      coaching: "Attributs d'entraînement",
      knowledge: "Attributs de connaissances",
      medical: "Attributs médicaux",
      positions: "Postes",
      personality: "Personnalité",
      reputation: "Réputation",
      international: "Sélection nationale",
      contract: "Contrat",
      facilities: "Infrastructures",
      finances: "Finances",
      stadium: "Stade",
      traits: "Caractéristiques",
      health: "Médical",
      other: "Autres",
    },
    fieldsLabel: "Champs à modifier",
    row: (position) => `Modification ${position}`,
    field: "Champ",
    operation: "Opération",
    operations: { set: "Fixer à", add: "Ajouter", scale: "Porter à %", addYears: "Ajouter des années" },
    values: { set: "Valeur", add: "Quantité", scale: "Pourcentage", addYears: "Années" },
    addTitle: "Ajouté à chaque valeur telle qu'elle est affichée\u00a0; un nombre négatif retire",
    addPointsTitle:
      "Points de pourcentage ajoutés à chaque valeur (70\u00a0% plus 10 font 80\u00a0%)\u00a0; un nombre négatif retire",
    rangeHint: (min, max) => `${format(min)}–${format(max)}`,
    amountHint: (max) => `±${format(max)}`,
    ofCurrent: "% de la valeur actuelle",
    percentTitle:
      "Un pourcentage de la valeur actuelle\u00a0: 100 la garde, 110 l'augmente d'un dixième, 50 la divise par deux",
    addYearsTitle:
      "Années ajoutées à chaque date\u00a0; un nombre négatif la recule, et le 29\u00a0février peut devenir le 28",
    years: "ans",
    invalidAdd: (min, max) => `Saisissez un nombre entier de ${format(min)} à ${format(max)}`,
    invalidPercent: (min, max) => `Saisissez un pourcentage entier de ${min} à ${max}`,
    invalidYears: (min: number, max: number) =>
      `Saisissez un nombre entier d'années de ${format(min)} à ${format(max)}`,
    dateSetOnly: "Une date peut seulement être fixée ou décalée d'années",
    yearsDateOnly: "Seule une date peut être décalée d'années",
    addField: "Ajouter un champ",
    addFieldFull: (max) => `Une modification groupée change au plus ${max} champs`,
    remove: "Retirer ce champ",
    removeLast: "Une modification groupée nécessite au moins un champ",

    // L'aperçu
    preview: "Aperçu",
    previewing: "Aperçu en cours…",
    previewBlocked: "Remplissez chaque champ avec une valeur valide pour obtenir un aperçu",
    summary: (entity, preview) =>
      [
        preview.changes === 0
          ? "Aucune modification"
          : `${changeCount(preview.changes)} pour ${format(preview.targets - preview.unchanged)} sur ` +
            entityCount(entity, preview.targets),
        preview.unchanged > 0 &&
          (plural(preview.unchanged)
            ? `${format(preview.unchanged)} ont déjà ces valeurs`
            : `${format(preview.unchanged)} a déjà ces valeurs`),
        preview.skippedCount > 0 && valuesLeftAlone(preview.skippedCount),
      ]
        .filter(Boolean)
        .join(" · "),
    tableLabel: "Modifications que ferait la modification groupée",
    columns: { name: "Nom", field: "Champ", change: "Modification", reason: "Raison" },
    more: (count) => `et ${counted(count, "autre", "autres")}`,
    skippedHeading: valuesLeftAlone,
    skippedLabel: "Valeurs que la modification groupée laisse telles quelles",

    // Appliquer et annuler
    apply: "Appliquer",
    applying: "Application…",
    applyTitle: (count) =>
      count === 0 ? "Aucune modification à écrire dans le jeu" : `Écrire ${changes(count)} dans le jeu`,
    applyFirst: "Faites d'abord l'aperçu de la modification groupée",
    applyNothing: "L'aperçu ne contient aucune modification à écrire",
    hint: "Rien ne change dans le jeu tant que vous n'appliquez pas.",
    applied: (count) =>
      count === 0 ? "Aucune modification n'a été écrite" : `${changes(count)} appliquée${agree(count)}`,
    failure: (name, label, reason) => `${name} · ${label}\u00a0: ${reason}`,
    undo: "Annuler cette modification groupée",
    undoing: "Annulation…",
    undoTitle: "Réécrire dans le jeu les anciennes valeurs de cette modification groupée",
    undone: (count) => (count === 0 ? "Rien n'a été annulé" : `${changes(count)} annulée${agree(count)}`),
    undoFailure: (who, reason) => `${who}\u00a0: ${reason}`,
    changeNumber: (id) => `Modification n°\u00a0${id}`,
    close: "Fermer",
  },

  comparison: {
    compare: "Comparer",
    add: "Ajouter à la comparaison",
    remove: "Retirer de la comparaison",
    full: (max) => `Une comparaison contient au plus ${max} joueurs. Retirez-en un pour ajouter ce joueur.`,

    trayLabel: "Joueurs à comparer",
    removePlayer: (name) => `Retirer de la comparaison\u00a0: ${name}`,
    clear: "Effacer",
    open: (count) => `Comparer (${count})`,

    title: "Comparaison",
    hint:
      "La meilleure valeur de chaque ligne est mise en évidence\u00a0: la plus haute, ou la plus basse là où plus bas " +
      "vaut mieux.",
    tooFew: "Ajoutez au moins deux joueurs pour les comparer.",
    pick: "Choisir avec qui comparer",
    pickHint: (max) => `Cherchez un joueur et choisissez-le. Jusqu'à ${max} joueurs sont comparés côte à côte.`,
    loading: "Chargement des joueurs…",
    tableLabel: "Valeurs des joueurs comparés",
    highest: "la plus haute",
    lowest: "la plus basse",
    profile: "Profil",
    close: "Fermer",
  },

  move: {
    button: "Transférer",
    buttonTitle: "Transférer ce joueur dans un autre club dans le jeu, contre un montant si vous le souhaitez",

    // La fenêtre
    title: "Transfert",
    from: "De",
    to: "Vers",

    modeLabel: "Transfert, prêt, déplacer maintenant ou échange",
    modeMove: "Déplacer maintenant",
    modeSwap: "Échanger avec un joueur",
    modeArrange: "Transfert",
    arrangeNote:
      "Le jeu effectue le transfert à son prochain jour, comme il le fait pour les siens\u00a0: l'historique du " +
      "joueur garde les matchs de cette saison avec son ancien club, indique le nouveau club avec le montant, et le " +
      "jeu paie le montant.",
    moveNote:
      "L'éditeur le déplace aussitôt. L'historique du jeu ne l'indique pas\u00a0: cette saison apparaît sous le " +
      "nouveau club, sans montant.",
    arrangeUnavailable:
      "Cette version du jeu, ou ce système, ne permet pas à l'éditeur de préparer un transfert que le jeu " +
      "effectuera\u00a0: Déplacer maintenant le déplace aussitôt.",
    arrangeChecking: "Vérification du transfert… la première fois, retrouver les transferts du jeu prend quelques secondes.",
    movesOn: (date) => `Le jeu effectue le déplacement le ${date}`,
    sellOn: "Pourcentage sur prochaine vente",
    sellOnTip: "Le club vendeur reçoit cette part de l’indemnité à la prochaine vente.",
    sellOnSummary: (percent: number) => `${percent} % de la prochaine vente`,
    sellOnInvalid: "Saisissez un pourcentage de 1 à 50.",
    profitShare: "Pourcentage du profit de la revente",
    profitShareTip: "Le club vendeur reçoit cette part de la différence si le prix de revente dépasse le prix payé aujourd’hui.",
    profitShareSummary: (percent: number) => `${percent} % du profit de la revente`,
    profitShareInvalid: "Saisissez une part du profit de 1 à 50 %.",
    oneShare: "Le jeu ne verse qu'un des deux pourcentages. Videz l'autre pour utiliser celui-ci.",
    arrangeFee: (amount) => `Montant\u00a0: ${amount}, payé par le jeu ce jour-là`,
    arrangeContract: (wage, expires) => `Contrat\u00a0: ${wage} jusqu'au ${expires}`,
    arrangeDoes: [
      "Convenu maintenant\u00a0: le jeu effectue le déplacement quand il arrive à son prochain jour",
      "Son historique garde les matchs de cette saison avec son ancien club et indique le nouveau club avec le montant",
      "Le jeu paie le montant ce jour-là, comme pour ses propres transferts",
      "Contrat avec le nouveau club à partir de ce jour\u00a0; le salaire et la fin du contrat ne changent que si vous en fixez de nouveaux",
      "Indiqué dans Modifications, où une seule annulation le retire jusqu'à ce jour",
    ],
    arrangeButton: "Préparer le transfert",

    modeLoan: "Prêt",
    loanNote: "Le jeu effectue le prêt à son prochain jour, comme les siens\u00a0; il retourne ensuite à son club.",
    loanChecking: "Vérification du prêt…",
    loanOn: (date: string) => `Le jeu effectue le prêt le ${date}`,
    loanUntil: (date: string) => `Le prêt dure jusqu'au ${date}`,
    loanWage: (money: string, share: number) => `Le club paie ${money} (${format(share)}\u00a0% de son salaire)`,
    loanMonthlyFee: (money: string) => `Frais mensuels ${money}`,
    loanOption: (money: string) => `Option d'achat à ${money}`,
    loanThirdClub: (club: string, date: string) =>
      `Il a quitté ${club} le ${date}. S'il y a joué cette saison, le jeu peut annuler pendant un mercato un prêt vers un troisième club\u00a0; un retour à ${club} passe.`,
    loanDoes: [
      "Convenu maintenant\u00a0: le jeu effectue le prêt à son prochain jour",
      "Son historique indique le prêt, et il retourne à son club le lendemain du dernier jour",
      "Le club paie sa part du salaire, et les frais mensuels si vous en fixez",
      "Avec une option, le club qui l'accueille peut le recruter à ce montant à la fin du prêt",
    ],
    loanDoesHeading: "Ce que fait le prêt",
    loanHint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Préparer le prêt.",
    loanButton: "Préparer le prêt",
    loanLastDay: "Dernier jour du prêt",
    loanLastDayHint: "Il retourne à son club le lendemain",
    loanShare: "Part du salaire payée",
    loanShareHint: "Payée par le club qui l'accueille\u00a0; le reste par son club",
    loanShareInvalid: "Saisissez un nombre entier de 0 à 100",
    loanMonthly: "Frais mensuels",
    loanOptionFee: "Option d'achat",
    loanOptionFeeHint: "À la fin du prêt, le club qui l'accueille peut le recruter à ce montant\u00a0; vide\u00a0: aucune",

    // Le choix du club
    searchLabel: "Rechercher le club où le transférer",
    resultsLabel: "Clubs trouvés",
    searching: "Recherche des clubs…",
    searchFailed: (reason) => `Impossible de rechercher les clubs\u00a0: ${reason}`,
    more: (count) => `et ${counted(count, "autre", "autres")}\u00a0; tapez pour affiner la recherche`,
    change: "Choisir un autre club",

    // Le montant
    feeHeading: "Montant",
    fee: "Montant du transfert",
    feeHint: "Laissez vide pour un transfert libre",
    feeInvalid: (max) => `Saisissez un montant entier, de 0 à ${max}`,
    pays: (club, fee, balance, budget) =>
      `${club} paie ${fee}\u00a0: solde ${balance}${budget === null ? "" : `, budget transferts ${budget}`}`,
    receives: (club, fee, balance) => `${club} reçoit ${fee}\u00a0: solde ${balance}`,
    noFinances: (club) => `${club} n'a pas de finances dans le jeu\u00a0: son argent reste tel quel`,

    // Le contrat
    wageInvalid: "Saisissez un montant entier, 0 ou plus",
    expiresInvalid: "Saisissez une date",

    // Ce que dit la fenêtre du transfert
    chooseClub: "Choisissez le club où transférer le joueur.",
    fixTerms: "Corrigez d'abord le montant ou les valeurs du contrat.",
    checking: "Vérification du transfert…",
    route: (from, to) => `${from} → ${to}`,
    doesHeading: "Ce que fait le transfert",
    does: [
      "Rejoint l'équipe première du nouveau club",
      "Contrat daté de la date du jeu\u00a0; numéro de maillot effacé",
      "Sort de la liste des transferts et de celle des prêts",
      "Le salaire et la fin du contrat ne changent que si vous en fixez de nouveaux",
      "Le montant est retiré du solde et du budget transferts du club acheteur, et versé au solde du club vendeur",
      "Tout capitanat dans l'ancien club reste vacant",
      "L'historique des transferts du jeu ne le mentionne pas encore",
      "Apparaît dans Modifications, où une seule annulation défait le transfert et le montant",
    ],

    // Un club dont la liste de l'effectif est pleine
    noRoom: (club) => `${club} n'a plus de place dans son effectif.`,
    noRoomInfoLabel: "Pourquoi\u00a0?",
    noRoomInfo:
      "L'éditeur agrandit une liste d'effectif pleine quand il le peut, mais il ne peut pas agrandir celle-ci\u00a0: un " +
      "joueur doit partir pour faire de la place.",
    noRoomNeed: (player, club) => `Pour que ${player} puisse arriver, un joueur doit quitter ${club}.`,
    releaseChoice: "Libérer\u00a0:",
    releasePickLabel: "Joueur à libérer",
    releaseOutcome: "→ devient libre de tout contrat",
    injuredTag: "blessé",
    captainTag: "capitaine",
    swapChoice: "En faire un échange\u00a0:",
    swapChoiceOutcome: (club) => `ce joueur rejoint ${club}`,
    moveAndRelease: (name) => `Transférer et libérer ${name}`,
    makeRoomDoes: [
      "Rejoint l'équipe première du nouveau club, à la place du joueur libéré",
      "Le joueur libéré quitte toutes les équipes de ce club, et son contrat prend fin\u00a0: libre de tout contrat",
      "Contrat daté de la date du jeu\u00a0; numéro de maillot effacé",
      "Sort de la liste des transferts et de celle des prêts",
      "Le salaire et la fin du contrat ne changent que si vous en fixez de nouveaux",
      "Le montant est retiré du solde et du budget transferts du club acheteur, et versé au solde du club vendeur",
      "Tout capitanat que l'un ou l'autre avait dans le club qu'il quitte reste vacant",
      "L'historique des transferts du jeu ne le mentionne pas encore",
      "Apparaît dans Modifications comme une seule modification, où une seule annulation défait le transfert, la " +
        "libération et le montant",
    ],

    // L'échange avec un joueur du club
    swapTitle: "Échanger avec un joueur",
    swapWith: "Échanger avec",
    playerSearchLabel: "Rechercher le joueur avec qui l'échanger",
    playerSearch: "Rechercher les joueurs de ce club par nom",
    playersLabel: "Joueurs trouvés",
    playersSearching: "Recherche des joueurs…",
    playersSearchFailed: (reason) => `Impossible de rechercher les joueurs\u00a0: ${reason}`,
    playersEmpty: (query) =>
      query === ""
        ? "Ce club n'a aucun joueur."
        : `Aucun joueur de ce club ne correspond à «\u00a0${query}\u00a0».`,
    changePlayer: "Choisir un autre joueur",

    // Ce que dit la fenêtre de l'échange
    swapContract: "Chaque joueur garde son propre contrat\u00a0; les salaires et les fins de contrat ne changent pas.",
    staffButtonTitle: "Déplacer ce membre du staff dans un autre club dans le jeu",
    staffChooseClub: "Choisissez le club où déplacer ce membre du staff.",
    staffContract: "Garde la fonction, le salaire et la fin du contrat\u00a0; le contrat est daté de la date du jeu.",
    staffJob: "Fonction",
    staffJobChoose: "Choisissez une fonction…",
    staffJobKept: (job) => `${job} (fonction actuelle)`,
    staffNewJob:
      "Prend la nouvelle fonction, et garde le salaire et la fin du contrat\u00a0; le contrat est daté de la date du jeu.",
    staffDoes: [
      "Rejoint le nouveau club là où se trouve la fonction\u00a0: son staff médical, ses préparateurs ou ses " +
        "recruteurs, ou comme directeur sportif ou entraîneur, ce qu'un club qui en a déjà un n'accepte pas",
      "Même salaire et même fin de contrat\u00a0; le contrat est daté de la date du jeu",
      "Un entraîneur qui quitte une équipe y laisse sa place vacante, que le club pourvoira\u00a0; les dirigeants sont " +
        "laissés au jeu",
      "Apparaît dans Modifications, où il peut être annulé",
    ],
    staffSignButtonTitle: "Recruter ce membre du staff, qui n'a pas de club, pour un club dans le jeu",
    staffSignTitle: "Recruter un membre du staff",
    staffSignChooseClub: "Choisissez le club pour lequel le recruter.",
    staffSignChooseJob: "Choisissez la fonction qu'il occupera dans le club.",
    staffSignTerms:
      "Laissez vide pour le salaire du membre du staff du club dont la fonction ressemble le plus à la sienne, et un " +
      "contrat jusqu'à la fin de la saison prochaine.",
    staffSignRoute: (to) => `Sans club → ${to}`,
    staffSignContract: (wage, expires) => `Nouveau contrat\u00a0: ${wage} jusqu'au ${expires}`,
    staffSignDoes: [
      "Rejoint le club là où se trouve la fonction\u00a0: son département, agrandi s'il est plein, ou comme directeur " +
        "sportif ou entraîneur, s'il n'en a pas",
      "Un nouveau contrat à la date du jeu, dans l'un des emplacements de contrat libres du jeu, comme le jeu en crée un",
      "Calqué sur le contrat du membre du staff du club qui a la même fonction (sinon du même département, sinon de " +
        "n'importe qui) et le niveau le plus proche du sien",
      "Votre salaire et votre fin de contrat, ou le salaire de ce contrat et la fin de la saison prochaine\u00a0; ni " +
        "primes ni clauses",
      "Apparaît dans Modifications, où une seule annulation défait tout",
    ],
    swapChooseClub: "Choisissez le club du joueur avec qui l'échanger.",
    swapChoosePlayer: "Choisissez le joueur avec qui l'échanger.",
    swapChecking: "Vérification de l'échange…",
    swapRoute: (player, from, to, other) => `${player}\u00a0: ${from} → ${to}\n${other}\u00a0: ${to} → ${from}`,
    swapDoesHeading: "Ce que fait l'échange",
    swapDoes: [
      "Chacun rejoint l'équipe première du club de l'autre",
      "Contrats datés de la date du jeu\u00a0; numéros de maillot effacés",
      "Les deux sortent de la liste des transferts et de celle des prêts",
      "Tout capitanat dans leurs anciens clubs reste vacant",
      "Aucun montant n'est payé\u00a0; l'historique de carrière n'est pas mis à jour",
      "Apparaît dans Modifications comme une seule modification, qui annule les deux mouvements",
    ],

    // Le recrutement d'un joueur libre
    signButtonTitle: "Recruter ce joueur libre pour un club dans le jeu",
    signTitle: "Recruter un joueur libre",
    signChooseClub: "Choisissez le club pour lequel recruter le joueur.",
    signChecking: "Vérification du recrutement…",
    signTerms:
      "Laissez vide pour le salaire du joueur du club le plus proche de son niveau, et un contrat jusqu'à la fin de la " +
      "saison prochaine.",
    signRoute: (to) => `Libre de tout contrat → ${to}`,
    signContract: (wage, expires, status) =>
      `Nouveau contrat\u00a0: ${wage} jusqu'au ${expires}, ${status}`,
    signDoesHeading: "Ce que fait le recrutement",
    signDoes: [
      "Rejoint l'équipe première du club\u00a0; une liste d'effectif pleine est agrandie",
      "Un nouveau contrat à la date du jeu, dans l'un des emplacements de contrat libres du jeu, comme le jeu en crée un",
      "Calqué sur le contrat du joueur du club le plus proche de son niveau\u00a0: même type de contrat et même statut " +
        "effectif",
      "Votre salaire et votre fin de contrat, ou le salaire de ce joueur et la fin de la saison prochaine",
      "Ni numéro de maillot, ni prime de fidélité, ni clauses, ni primes",
      "L'historique des transferts du jeu ne le mentionne pas encore",
      "Apparaît dans Modifications, où une seule annulation défait tout",
    ],
    signHint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Recruter.",
    sign: "Recruter",
    signing: "Recrutement…",

    // Le pied de la fenêtre
    hint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Transférer.",
    arrangeHint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Préparer le transfert.",
    moveNowHint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Déplacer maintenant.",
    move: "Transférer",
    moving: "Transfert…",
    cancel: "Annuler",
    swapHint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Échanger.",
    swap: "Échanger",
    swapping: "Échange…",
  },

  ties: {
    heading: "Nationalité et formation",
    nationalities: "Deuxièmes nationalités",
    trainedInNation: "Formé au pays",
    trainedAtClub: "Formé au club",
    workPermit: "Pays sans permis de travail requis",
    none: "Néant",
    rules: {
      1: "Formés au pays 15-21",
      2: "Formés au pays 0-21",
      5: "Formés au pays 15-21 (sauf prêts)",
      10: "Formés au pays 0-19 (1 an)",
    },
    rule: (code) => `Règle de formation ${format(code)}`,

    // Le bouton sous le groupe, et la fenêtre qu'il ouvre
    change: "Modifier",
    changeTitle: "Modifier dans le jeu les deuxièmes nationalités et le statut formé au pays de ce joueur",
    title: "Nationalité et formation",
    hint: "Chaque modification est écrite aussitôt dans le jeu et apparaît dans Modifications, où elle peut être annulée.",
    full:
      "Le jeu a fait la liste de ce joueur juste assez grande pour ce qu'elle contient\u00a0: une nationalité ou une " +
      "formation peut être modifiée ou retirée, mais pas ajoutée.",
    nationOf: (name) => `Pays au lieu de\u00a0: ${name}`,
    ruleOf: (name) => `Règle de formation pour\u00a0: ${name}`,
    remove: "Retirer",
    removeTitle: (name) => `Retirer\u00a0: ${name}`,
    addNationality: "Ajouter une nationalité…",
    addNation: "Ajouter un pays…",
    addPermit: "Ajouter un pays sans permis de travail requis…",
    daysLeft: (count) => counted(count, "jour restant", "jours restants"),
    permitInfoLabel: "Qu'est-ce que cela fait\u00a0?",
    permitInfo:
      "Le jeu permet aux joueurs de l'Union européenne qui étaient en Angleterre ou en Écosse avant le Brexit d'y jouer " +
      "sans permis de travail, pendant un certain nombre de jours. Un joueur à qui vous donnez ceci n'a pas non plus " +
      "besoin de permis de travail pour jouer dans ce pays, pendant autant de jours qu'il en reste aux leurs (dix ans " +
      "là où personne dans la partie ne l'a).",
    newRule: "Règle de formation du nouveau pays",
    add: "Ajouter",
    changeClub: "Changer de club",
    changeClubTitle: (name) => `Le déclarer formé dans un autre club à la place ${de(name)}`,
    clubInsteadOf: (name) => `Club au lieu de\u00a0: ${name}`,
    addClub: "Ajouter un club…",
    addClubTitle: "Le déclarer formé dans un club de plus",
    newClub: "Nouveau club",
    pickAnother: "En choisir un autre",
    newClubRule: "Règle de formation du nouveau club",
    cancel: "Annuler",
    working: "Écriture dans le jeu…",
    close: "Fermer",
  },

  clauses: {
    change: "Modifier",
    changeTitle: "Modifier les primes et les clauses de ce joueur dans le jeu",
    title: "Primes et clauses",
    hint: "Chaque modification est écrite aussitôt dans le jeu et apparaît dans Modifications, où elle peut être annulée.",
    full:
      "Le jeu a fait la liste de ce contrat juste assez grande pour ce qu'elle contient\u00a0: une prime ou une clause " +
      "peut être modifiée ou retirée, mais aucune clause libératoire ne peut être ajoutée.",
    amountOf: (name) => `Montant de «\u00a0${name}\u00a0»`,
    conditionOf: (name) => `Condition de «\u00a0${name}\u00a0»`,
    save: "Enregistrer",
    remove: "Retirer",
    removeTitle: (name) => `Retirer «\u00a0${name}\u00a0»`,
    addRelease: "Ajouter une clause libératoire",
    releaseAmount: "Montant de la nouvelle clause libératoire",
    add: "Ajouter",
    outOfRange: (max) => `Saisissez un nombre entier de 0 à ${max}.`,
    working: "Écriture dans le jeu…",
    close: "Fermer",
  },

  release: {
    button: "Libérer",
    buttonTitle: "Libérer ce joueur de son club dans le jeu\u00a0: il devient libre de tout contrat",
    staffButtonTitle: "Libérer ce membre du staff de son club dans le jeu\u00a0: il se retrouve sans club",

    // La fenêtre
    title: "Libération",
    from: "Quitte",
    checking: "Vérification de la libération…",
    ready: (club) => `${club} → libre de tout contrat`,
    staffReady: (club) => `${club} → sans emploi`,
    doesHeading: "Ce que fait la libération",
    does: [
      "Quitte toutes les équipes du club, et le contrat prend fin\u00a0: un joueur libre que n'importe quel club peut " +
        "recruter",
      "Personne n'est payé",
      "Tout capitanat dans le club reste vacant",
      "L'historique des transferts du jeu ne la mentionne pas",
      "Apparaît dans Modifications, où une seule annulation fait revenir le joueur avec le même contrat",
    ],
    staffDoes: [
      "Quitte aussitôt le staff du club, et le contrat prend fin\u00a0: sans emploi, comme le staff sans club du jeu",
      "Personne n'est payé",
      "Un poste d'entraîneur ou de directeur sportif reste vacant, que le club pourvoira",
      "Apparaît dans Modifications, où une seule annulation le fait revenir avec le même contrat",
    ],

    // Le pied de la fenêtre
    hint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Libérer.",
    release: "Libérer",
    releasing: "Libération…",
    cancel: "Annuler",
  },

  rename: {
    button: "Renommer",
    buttonTitle: "Modifier les noms de cette personne dans le jeu",

    // La fenêtre
    title: "Renommer",
    loading: "Lecture des noms…",
    first: "Prénom",
    last: "Nom de famille",
    common: "Nom utilisé communément",
    commonHint:
      "Le nom que le jeu affiche à la place du prénom et du nom de famille, comme pour Pedri ou Vinícius Júnior. " +
      "Laissez vide pour n'en mettre aucun",
    full: "Nom complet",
    fullHint: "Le nom en entier, tel que le donne le profil. Laissez vide pour n'en mettre aucun",
    none: "Aucun",
    required: "Ne peut pas être vide",
    tooLong: (max: number) => `Trop long : ${max} octets au maximum`,
    noRoom:
      "Le jeu n'a pas de place pour un autre nouveau nom de ce type pour le moment : sauvegardez la partie, " +
      "rechargez la sauvegarde et réessayez",
    unavailable: "L'éditeur ne peut pas modifier les noms dans cette version du jeu",
    doesHeading: "Ce que cela fait",
    does: [
      "Le jeu affiche le nouveau nom dès que vous appuyez sur Continuer dans le jeu",
      "Le nom reste quand vous sauvegardez la partie",
      "Un nouveau prénom, nom de famille ou nom utilisé communément entre dans les tables de noms du jeu, où il ne " +
        "sert que pour cette personne",
      "Apparaît dans Modifications, une ligne par nom, où Annuler remet l'ancien nom",
    ],

    // Le pied de la fenêtre
    hint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Renommer.",
    rename: "Renommer",
    renaming: "Renommage…",
    cancel: "Annuler",
  },

  permanent: {
    title: "Rendre le prêt définitif",
    stays: "Reste à",
    leaves: "Quitte",
    checking: "Vérification…",
    doesHeading: "Ce que cela fait",
    does: [
      "Il reste là où il joue, sous contrat avec ce club à partir d'aujourd'hui, aux conditions ci-dessus",
      "Il garde le numéro de maillot et le statut effectif qu'il a là-bas",
      "Il quitte toutes les équipes de son propre club, et le prêt prend fin",
      "L'historique des transferts du jeu ne le mentionne pas",
      "Apparaît dans Modifications comme un transfert, où une seule annulation rétablit le prêt",
    ],
    optionFee: (money) => `Rempli d'après l'option d'achat du prêt\u00a0: ${money}`,
    hint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Rendre définitif.",
    confirm: "Rendre définitif",
    confirming: "En cours…",
    cancel: "Annuler",
  },

  recall: {
    title: "Rappeler de prêt",
    from: "En prêt à",
    to: "Retourne à",
    doesHeading: "Ce que fait le rappel",
    does: (parent) => [
      "Aujourd'hui devient le dernier jour du prêt\u00a0: à la fin de la journée, le jeu met fin au prêt de lui-même",
      `Avancez d'un jour dans le jeu et il sera de retour à ${parent}`,
      "D'ici là, il apparaît dans Modifications, où une annulation rétablit l'ancienne fin du prêt",
    ],
    termsHeading: "Dans le jeu",
    notRecallable: (parent) => `Le prêt ne permet pas à ${parent} de le rappeler`,
    notTerminable: "Le prêt ne peut pas être écourté",
    worksAnyway:
      "Le rappel fonctionne ici quand même\u00a0: il ne passe pas par le rappel du jeu, il déplace le dernier jour du prêt",
    dropsOption: (club, amount) =>
      `L'option d'achat ${de(club)} pour ${amount} est supprimée\u00a0: sinon, à la fin du prêt, le jeu pourrait le ` +
      `vendre à ${club}`,
    hint: "Rien ne change dans le jeu tant que vous n'appuyez pas sur Rappeler.",
    confirm: "Rappeler",
    confirming: "Rappel…",
    cancel: "Annuler",
  },

  batchTraits: {
    title: "Caractéristiques de l'équipe",
    addMode: "+ Ajouter à l'équipe",
    removeMode: "- Retirer de l'équipe",
    addHint: "Applique les caractéristiques sélectionnées aux joueurs de cette équipe qui ne les ont pas. Les caractéristiques existantes sont conservées.",
    removeHint: "Retire les caractéristiques sélectionnées aux joueurs de cette équipe qui les possèdent. Les autres caractéristiques restent inchangées.",
    noneSelected: "Aucune caractéristique sélectionnée dans ce mode",
    selectedCount: (count: number) => (count === 1 ? "1 caractéristique sélectionnée" : `${format(count)} caractéristiques sélectionnées`),
    deselectAll: "Tout désélectionner",
    oppositeModeNote: "Sélectionnée dans l'autre mode",
    applyNote: (players: number) => `S'applique à ${format(players)} joueurs · Peut être annulé en 1 clic`,
    emptySquad: (players: number) => `Effectif de ${format(players)} joueurs`,
    cancel: "Annuler",
    apply: "Appliquer",
    applying: "Application en cours…",
  },

  squad: {
    teamsLabel: "Équipe",
    teams: {
      first: "Équipe première",
      b: "Équipe B",
      age: (limit) => `U${limit}`,
      other: (place) => `Équipe ${place}`,
    },
    noTeams: "Ce club n'a aucune équipe.",
    loading: "Lecture de l'effectif…",
    empty: "Aucun joueur dans cette équipe.",

    // Au-dessus du tableau
    players: (count) => playerCount(count),
    averageAge: (age) => `âge moyen ${age}`,
    averageEnergy: (value: string) => `énergie moyenne ${value}`,
    averageMorale: (value: string) => `moral moyen ${value}`,
    captains: (captain, viceCaptain) => `Capitaine\u00a0: ${captain} · Vice-capitaine\u00a0: ${viceCaptain}`,

    // Les actions sur toute l'équipe
    actionsLabel: "Actions sur toute l'équipe",
    healAll: (injured) =>
      injured === 0 ? "Tout soigner" : `Tout soigner (${format(injured)} blessé${agree(injured)})`,
    healAllTitle: "Soigner toutes les blessures de tous les joueurs de cette équipe",
    healNone: "Personne n'est blessé dans cette équipe",
    liftAll: (banned) =>
      banned === 0 ? "Lever les suspensions" : `Lever les suspensions (${format(banned)} suspendu${agree(banned)})`,
    liftAllTitle: "Lever toutes les suspensions de tous les joueurs de cette équipe",
    liftNone: "Personne n'est suspendu dans cette équipe",
    inspireAll: "Inspirer l'équipe",
    inspireAllTitle: "Porter le moral de chaque joueur à 20, le maximum, et retirer ses motifs de mécontentement",
    maxCohesion: "Cohésion maximale",
    maxCohesionTitle:
      "Porter la cohésion avec le club de chaque joueur à 100, le maximum\u00a0; le jeu l'affiche une fois qu'il avance",
    cohesionNone:
      "Illisible\u00a0: cette version du jeu n'a pas été vérifiée pour cela, ou aucun joueur n'a d'entrée pour le club",
    cohesionWithout: (count: number) =>
      plural(count)
        ? `${format(count)} joueurs n'ont pas encore de cohésion avec le club`
        : `${format(count)} joueur n'a pas encore de cohésion avec le club`,
    maxTactics: "Tactique au maximum",
    customTactics: "Définir la tactique",
    customTacticsTitle:
      "Définir à quel point chaque joueur de cette équipe connaît la tactique qu'elle joue, dans les huit domaines de " +
      "l'écran Efficacité tactique, en pourcentage de son maximum",
    tacticsDialog: {
      title: "Définir la familiarité tactique",
      description:
        "Définir à quel point chaque joueur de cette équipe connaît la tactique qu'elle joue, dans les huit domaines tactiques.",
      percentage: "Familiarité",
      range: "Un nombre entier de 10 à 100",
      presets: "Valeurs courantes",
      hint:
        "De 10 %, le minimum que l'écran affiche pour une option, à 100 %. Les attributs ne changent pas. Les domaines " +
        "baissent de nouveau à mesure que l'entraînement vieillit, au bout de six semaines environ, et une autre tactique " +
        "demande un autre clic. Le jeu les affiche une fois qu'il avance\u00a0: appuyez sur Continuer dans le jeu",
      apply: "Définir",
      applying: "Définition…",
      cancel: "Annuler",
    },
    maxTacticsTitle:
      "Faire connaître au mieux la tactique de l'équipe à chaque joueur\u00a0; cela baisse au bout de six semaines environ",
    tacticsNone:
      "Illisible\u00a0: cette version du jeu n'a pas été vérifiée pour cela, ou l'équipe ne joue pas une tactique que vous choisissez",
    tacticsUntrained: (count: number) =>
      plural(count)
        ? `${format(count)} joueurs ne s'entraînent pas (blessés, par exemple) : leur historique d'entraînement reste tel quel`
        : `${format(count)} joueur ne s'entraîne pas (blessé, par exemple) : son historique d'entraînement reste tel quel`,
    refreshAll: "Tout régénérer",
    refreshAllTitle:
      "Porter l'énergie et la forme physique de chaque joueur à 100\u00a0%, et le reposer complètement (fatigue -500)",
    batchTraits: "Caractéristiques du groupe",
    batchTraitsTitle: "Ajouter ou retirer des gestes préférés pour les joueurs de cette équipe",
    maxAll: "Attributs au maximum",
    maxAllTitle:
      "Porter chaque attribut de chaque joueur à son meilleur niveau\u00a0: 20, et 1 pour la tendance à se blesser et la violence",
    atItsBest: "Équipe au maximum",
    atItsBestTitle:
      "Soigner, inspirer et régénérer tout le monde, cohésion et tactique au maximum en un clic\u00a0; «\u00a0Annuler\u00a0» défait tout",
    atItsBestSkipped: (step, reason) => `Étape «\u00a0${step}\u00a0» sautée\u00a0: ${reason}`,
    destroy: "Équipe au plus bas",
    destroyTitle:
      "Amener au plus bas le moral, la forme, la cohésion et la connaissance tactique de chaque joueur\u00a0; demande confirmation avant",
    destroySteps: {
      demoralize: "Moral et état d'esprit",
      exhaust: "Énergie et forme",
      minCohesion: "Cohésion",
      minTactics: "Tactique",
    },
    moreActions: "Plus d'actions",
    moreActionsTitle: "Les actions sur toute l'équipe, une par une",
    chooseButtons: "Choisir les boutons…",
    chooseButtonsTitle: "Choisir les actions affichées en boutons dans la rangée",
    buttonsDialog: {
      title: "Boutons de la rangée",
      note: "Une action cochée est un bouton\u00a0; les autres sont dans Plus d'actions.",
      reset: "Réinitialiser",
      close: "Fermer",
    },
    destroyDialog: {
      title: "Mettre l'équipe au plus bas\u00a0?",
      doesHeading: "Pour chaque joueur de la liste, y compris ceux prêtés ailleurs",
      does: [
        "Moral à 1, le minimum\u00a0; état d'esprit et satisfaction temps de jeu à -100",
        "Énergie à 0\u00a0%, forme physique à 35\u00a0% et fatigue à 1000",
        "Cohésion avec le club à 1, pour ceux qui en ont une",
        "Connaissance de la tactique au minimum, si vous choisissez la tactique de l'équipe",
      ],
      keeps: "Aucune valeur n'est améliorée. Les attributs, les blessures et les suspensions restent tels quels.",
      ownClub: "C'est une équipe de votre propre club.",
      hint: "Tout se défait d'un seul coup, avant que le jeu n'avance.",
      cancel: "Annuler",
    },
    hint:
      "Les actions concernent chaque joueur de la liste, y compris ceux prêtés ailleurs. L'annulation se trouve aussi " +
      "dans la vue Modifications.",

    // Le blocage de toute l'équipe
    freezeLabel: "Bloquer toute l'équipe",
    freezeAttributes: "Bloquer les attributs",
    freezeAttributesTitle:
      "Les attributs de chaque joueur de cette équipe ne baissent pas tant que l'application est ouverte et connectée",
    freezeFitness: "Bloquer l'énergie et la forme physique",
    freezeFitnessTitle:
      "L'énergie et la forme physique de tous ne baissent pas tant que l'application est connectée\u00a0; d'abord «\u00a0Tout régénérer\u00a0» pour 100\u00a0%",
    freezePositions: "Bloquer les postes",
    freezePositionsTitle:
      "Les notes par poste de chaque joueur restent telles quelles tant que l'application est ouverte et connectée",
    frozenCount: (frozen, total) => `${format(frozen)} sur ${format(total)}`,
    freezeHint:
      "Le blocage concerne chaque joueur de la liste et le suit partout où il va. L'application s'en souvient pour " +
      "cette partie.",
    frozeAttributes: (count) =>
      count === 0 ? "Leurs attributs étaient déjà bloqués" : `Attributs de ${playerCount(count)} bloqués`,
    unfrozeAttributes: (count) => `Attributs de ${playerCount(count)} débloqués`,
    frozeFitness: (count) =>
      count === 0
        ? "Leur énergie et leur forme physique étaient déjà bloquées"
        : `Énergie et forme physique de ${playerCount(count)} bloquées`,
    unfrozeFitness: (count) => `Énergie et forme physique de ${playerCount(count)} débloquées`,
    frozePositions: (count) =>
      count === 0 ? "Leurs postes étaient déjà bloqués" : `Postes de ${playerCount(count)} bloqués`,
    unfrozePositions: (count) => `Postes de ${playerCount(count)} débloqués`,
    boost: "Booster pour le match",
    boostTitle: "Chaque attribut au maximum jusqu'au changement de jour dans le jeu, puis comme avant. Gardez l'app ouverte",
    boostLooking: "Recherche du match du jour de l'équipe…",
    boostNoMatch: (next) =>
      next === null
        ? "Seulement un jour de match, et le jeu n'a prévu aucun match pour cette équipe"
        : `Seulement un jour de match\u00a0: le prochain match de cette équipe est le ${next}`,
    boostDone: (count) =>
      count === 0
        ? "Ils étaient déjà boostés"
        : `Attributs de ${playerCount(count)} boostés jusqu'au changement de jour`,
    boostPutBack: (count) => `Attributs de ${playerCount(count)} remis comme avant`,

    // Ce qu'a fait une action, sous les boutons
    written: (count) => (count === 0 ? "Aucune modification écrite" : `${changes(count)} écrite${agree(count)}`),
    refused: (name, reason) => `${name}\u00a0: ${reason}`,
    undo: "Annuler",
    undoTitle: "Réécrire dans le jeu les anciennes valeurs de ces modifications",

    // Capitaines
    captainShort: "C",
    viceCaptainShort: "VC",
    menuLabel: (name) => `Capitanat ${de(name)}`,
    menuTitle: "Capitanat",
    makeCaptain: "Nommer capitaine",
    makeViceCaptain: "Nommer vice-capitaine",
    nowCaptain: (name) => `${name} est désormais capitaine`,
    nowViceCaptain: (name) => `${name} est désormais vice-capitaine`,
    noCaptain: "Plus personne n'est capitaine",
    noViceCaptain: "Plus personne n'est vice-capitaine",

    // Le tableau
    tableLabel: (team) => `Joueurs\u00a0: ${team}`,
    openProfile: "Ouvrir le profil du joueur",
    columns: {
      name: "Nom",
      position: "Poste",
      age: "Âge",
      currentAbility: "CA",
      potentialAbility: "PA",
      condition: "Énergie",
      matchSharpness: "Forme",
      jadedness: "Fatigue",
      morale: "Moral",
      cohesion: "Cohésion",
      tactics: "Tactique",
      actions: "Capitanat",
    },
    sortBy: (by) => `Trier par ${by}`,
    sortNames: {
      name: "nom",
      position: "poste",
      age: "âge",
      currentAbility: "niveau actuel",
      potentialAbility: "niveau potentiel",
      condition: "énergie",
      matchSharpness: "forme physique",
      jadedness: "fatigue",
      morale: "moral",
      cohesion: "cohésion",
      tactics: "familiarité tactique",
    },

    // Les étiquettes après un nom, avec leur sens au survol
    injured: "Blessé",
    injuredTitle: (count) => counted(count, "blessure", "blessures"),
    banned: "Suspendu",
    bannedTitle: (count) => counted(count, "suspension", "suspensions"),
    unrest: "Tensions",
    unrestTitle: (count) =>
      plural(count)
        ? `${format(count)} coéquipiers sont mécontents à son sujet\u00a0; «\u00a0Tout retirer\u00a0», dans son profil, règle cela une fois que le jeu avance`
        : `${format(count)} coéquipier est mécontent à son sujet\u00a0; «\u00a0Tout retirer\u00a0», dans son profil, règle cela une fois que le jeu avance`,
    onLoan: "Parti en prêt",
    onLoanTitle: "Prêté à un autre club",
    loanee: "Arrivé en prêt",
    loaneeTitle: "Prêté ici par un autre club",
    elsewhere: "Ailleurs",
    elsewhereTitle: "Joue dans une autre équipe du club",
    boostedTag: "Boosté",
    boostedTagTitle: "Ses attributs sont au maximum jusqu'au changement de jour dans le jeu",
    frozen: "Bloqué",
    frozenTitle: (attributes, fitness, positions) => {
      const frozen = [
        ...(attributes ? ["attributs"] : []),
        ...(fitness ? ["énergie", "forme physique"] : []),
        ...(positions ? ["postes"] : []),
      ];
      const last = frozen.pop() ?? "";
      const listed = frozen.length > 0 ? `${frozen.join(", ")} et ${last}` : last;
      return `${attributes || positions ? "Bloqués" : "Bloquées"}\u00a0: ${listed}`;
    },
  },

  game: {
    name: "Football Manager",
    storefronts: {
      gamePass: "Game Pass",
      steam: "Steam",
      epic: "Epic Games",
      unknown: "Boutique inconnue",
    },
    steamBuild: (id) => `build ${id}`,
  },

  scouting: {
    nav: "Recrutement",
    reading: "Lecture de votre club…",
    refresh: "Actualiser",
    refreshTitle: "Relire le club depuis le jeu",
    searching: "Recherche…",
    none: "—",
    perPeriod: {
      weekly: "/sem.",
      monthly: "/mois",
      yearly: "/an",
    },
    openProfile: "Ouvrir le profil",
    freeAgent: "Libre de tout contrat",
    loan: "Prêt",
    header: {
      transferBudget: "Budget transferts",
      wageRoom: "Marge salariale",
      wageBudget: "Budget salarial",
      squad: "Effectif",
      averageAge: "Âge moyen",
      players: (count) => playerCount(count),
    },
    tabs: {
      label: "Sections du recrutement",
      recommend: "Conseils de transfert",
      opportunities: "Opportunités",
      similar: "Joueurs similaires",
      depth: "Profondeur de l'effectif",
      departures: "Départs conseillés",
      youth: "Arrivée des jeunes",
    },
    status: {
      missing: "Manquant",
      thin: "Juste",
      fine: "Correct",
      crowded: "Surchargé",
    },
    lines: {
      goalkeeper: "Gardien de but",
      centreBack: "Défenseur central",
      fullBack: "Arrière latéral",
      wingBack: "Latéral offensif",
      defensiveMidfield: "Milieu défensif",
      centralMidfield: "Milieu axial",
      attackingMidfield: "Milieu offensif",
      wide: "Excentrés",
      striker: "Buteur",
    },
    depthLines: {
      gk: "Gardiens",
      dc: "Défenseurs centraux",
      rightBack: "Arrières droits",
      leftBack: "Arrières gauches",
      dm: "Milieux défensifs",
      mc: "Milieux axiaux",
      rightWing: "Ailiers droits",
      leftWing: "Ailiers gauches",
      amc: "Milieux offensifs",
      st: "Buteurs",
    },
    positionTip: (line, count, target, status) =>
      `${line}\u00a0: ${format(count)} dans l'effectif (en général ${format(target)}) — ${status}`,
    brief: {
      heading: "Que recherchez-vous\u00a0?",
      pitch: "Poste",
      legend: "Les points montrent l'état de l'effectif dans chaque ligne.",
      inPossession: "Avec le ballon",
      outOfPossession: "Sans le ballon",
      anyRole: "Tous — le meilleur rôle de chaque joueur",
      purpose: "Pour",
      filters: "Filtres",
      minAge: "Âge min",
      maxAge: "Âge max",
      maxFee: "Montant max",
      minProbability: "Probabilité",
      anyProbability: "Toutes",
      noFreeAgents: "Sans joueurs libres",
    },
    purposes: {
      firstTeam: "Équipe première",
      rotation: "Rotation",
      future: "Avenir",
      any: "Tous",
    },
    purposeTips: {
      firstTeam: "Meilleur que votre meilleur joueur à ce poste",
      rotation: "Aussi bon que votre deuxième choix, à un prix raisonnable",
      future: "21 ans ou moins, avec une marge de progression",
      any: "Tous ceux qui conviennent",
    },
    ask: {
      before: "Conseils pour ",
      after: "",
      anyRole: "meilleur rôle par joueur",
    },
    own: {
      heading: "Dans votre effectif",
      empty: "Personne dans votre effectif ne joue ici.",
      position: "Poste",
    },
    summary: (candidates, eligible, shown, purpose) =>
      `${counted(candidates, "joueur peut jouer ici", "joueurs peuvent jouer ici")} · ${format(eligible)} ` +
      `adapté${agree(eligible)} à «\u00a0${purpose}\u00a0» · ${format(shown)} recommandé${agree(shown)}`,
    how: {
      label: "Comment cette liste est-elle établie\u00a0?",
      note: (rule, count) =>
        `Joueurs notés 10 ou plus à ce poste (hors ceux de votre club et des autres entraîneurs humains) qui ${rule}. Les ${count} meilleurs sont affichés selon l'adéquation (70\u00a0%) et la probabilité (30\u00a0%)\u00a0; Rotation pèse les deux à égalité, Avenir tient aussi compte du potentiel. Cliquez sur le titre d'une colonne pour trier.`,
    },
    purposeRules: {
      firstTeam: "conviennent mieux au poste que votre meilleur joueur actuel",
      rotation: "conviennent au moins aussi bien que votre deuxième choix",
      future: "ont 21 ans ou moins et une marge de progression (un potentiel supérieur d'au moins 15 à leur niveau)",
      any: "conviennent, même un peu",
    },
    sortBy: (by) => `Trier par ${by}`,
    sortNames: {
      rank: "l'ordre du recruteur",
      name: "nom",
      age: "âge",
      ca: "niveau actuel",
      pa: "niveau potentiel",
      fit: "adéquation",
      probability: "probabilité",
      fee: "montant",
      similarity: "similarité",
      gain: "gain",
    },
    backToScoutOrder: "Revenir à l'ordre du recruteur",
    showMore: (count) => `Afficher ${format(count)} de plus`,
    playsFor: (club) => `joue pour ${club}`,
    empty: "Aucun conseil pour ce poste avec ces réglages. Essayez l'objectif Tous ou des filtres plus larges.",
    columns: {
      rank: "#",
      ca: "CA",
      pa: "PA",
      player: "Joueur",
      age: "Âge",
      fit: "Adéquation",
      role: "Rôle",
      probability: "Probabilité",
      fee: "Montant est.",
      wage: "Salaire",
      note: "Note du recruteur",
      money: "Montant",
      gain: "Gain",
      value: "Valeur",
    },
    probabilityInfo:
      "La probabilité que le joueur rejoigne votre club — une estimation fondée sur sa valeur, son contrat, son club et " +
      "sa réputation.",
    probabilityInfoLabel: "Qu'est-ce que la probabilité\u00a0?",
    /** The hover of the Gain column. */
    gainTitle: "De combien de points l'adéquation totale du meilleur onze augmenterait avec lui",
    fitTitle: (inPossession, outOfPossession, position) =>
      [
        inPossession !== null && `Avec le ballon\u00a0: ${inPossession}`,
        outOfPossession !== null && `Sans le ballon\u00a0: ${outOfPossession}`,
        `Poste\u00a0: ${position}`,
      ]
        .filter(Boolean)
        .join("\n"),
    note:
      "L'adéquation utilise les pondérations d'attributs propres à l'éditeur pour chaque rôle\u00a0; les montants, les " +
      "salaires et les probabilités sont des estimations.",
    depth: {
      summary: (size, age, level) =>
        `${playerCount(size)}${age === null ? "" : ` · âge moyen ${age}`} · niveau moyen du meilleur onze ${level}`,
      weak: "Sous le niveau de l'effectif",
      ageing: "Vieillissant",
      cover: (names) => `Peuvent aussi jouer ici\u00a0: ${names}`,
      advice: "Obtenir des conseils",
      adviceTitle: "Conseils de transfert pour cette ligne",
      empty: "Personne",
      ability: "Niveau actuel",
      more: (count) => `+${format(count)} de plus`,
      columns: {
        line: "Ligne",
        status: "Statut",
        count: "Joueurs",
        players: "Les meilleurs d'abord (niveau)",
        cover: "Peuvent aussi jouer ici",
        age: "Âge moyen",
      },
      countTitle: (count, target) =>
        `${counted(count, "joueur dont le meilleur poste est", "joueurs dont le meilleur poste est")} dans cette ` +
        `ligne\u00a0; un effectif en compte généralement ${format(target)}`,
      statusHelp: {
        missing: "Personne ne joue ici.",
        thin:
          "Moins que ce qu'un effectif compte généralement\u00a0; les joueurs qui peuvent dépanner comptent pour moitié.",
        fine: "À peu près ce qu'un effectif compte généralement.",
        crowded: "Deux joueurs ou plus au-delà de ce qu'un effectif compte généralement.",
      },
      attention: "À examiner\u00a0:",
      allFine: "Chaque ligne semble équilibrée.",
      views: { label: "Afficher l'effectif en", pitch: "Terrain", table: "Tableau", eleven: "Meilleur onze" },
      /** The Best XI view: the best eleven for the first team's tactic, with the second choices. */
      eleven: {
        nobody: "personne",
        total: (n: string) => `Adéquation totale ${n}`,
        leftOut: (names: string) => `Écartés\u00a0: ${names}`,
        withUnavailable: "Compter aussi les blessés et les suspendus",
      },
      pitchLabel: "L'effectif sur le terrain, ligne par ligne",
      coverCount: (count) => counted(count, "peut dépanner", "peuvent dépanner"),
      adviceFor: (position) => `Conseils de transfert pour ${position}`,
    },
    departures: {
      intro: "Les joueurs dont votre recruteur se séparerait, les plus urgents d'abord.",
      filter: "Conseil",
      all: "Tous",
      empty: "Votre recruteur ne se séparerait de personne pour l'instant.",
      sortNames: {
        rank: "l'ordre du recruteur",
        name: "nom",
        age: "âge",
        ca: "niveau actuel",
        pa: "niveau potentiel",
        value: "valeur",
        wage: "salaire",
        contract: "fin du contrat",
      },
      columns: {
        player: "Joueur",
        age: "Âge",
        ability: "Niveau",
        value: "Valeur",
        wage: "Salaire",
        contract: "Contrat jusqu'au",
        advice: "Conseil",
        reasons: "Raisons",
      },
      actions: { sell: "Vendre", loan: "Prêter", release: "Libérer" },
      rank: (line, rank) => `${line} · ${rank === 1 ? "1er" : `${rank}e`}`,
    },
    actions: {
      column: "Actions",
      compare: "Comparer avec votre effectif",
      compareLabel: (name) => `Comparer ${name} avec votre effectif`,
      similar: "Trouver des joueurs similaires",
      similarLabel: (name) => `Trouver des joueurs comme ${name}`,
      report: "Rapport du recruteur",
      reportLabel: (name) => `Rapport du recruteur sur ${name}`,
      replacement: "Trouver un remplaçant",
      replacementLabel: (name) => `Trouver un remplaçant pour ${name}`,
      replacementTitle: "Des joueurs comme lui, qui pourraient prendre sa place",
    },
    why: {
      freeAgent: () => "Libre de tout contrat",
      expiring: (value) => `Fin de contrat dans ${value} ${days(value)}`,
      releaseClause: (value, against) =>
        against === null
          ? `Clause libératoire\u00a0: ${value}`
          : `Clause libératoire\u00a0: ${value} (valeur ${against})`,
      unhappy: (value) => (value === "1" ? "Mécontent dans son club" : `Mécontent dans son club (${value} raisons)`),
      inTheRed: (value) => `Son club est dans le rouge (${value})`,
      listed: () => "Sur liste des transferts",
      loanListed: () => "Sur liste des prêts",
      wonderkid: (value) => `Potentiel ${value}`,
    },
    verdicts: {
      better: "Meilleur que votre n° 1",
      close: "Proche de votre n° 1",
      below: "Moins bon que votre n° 1",
      none: "Personne dans votre effectif ne joue ici",
    },
    chances: {
      likely: "Susceptible de vous rejoindre",
      possible: "Pourrait vous rejoindre",
      hard: "Difficile à recruter",
    },
    opportunities: {
      kindsLabel: "Listes d'opportunités",
      kinds: {
        bosman: "Bosman",
        releaseClause: "Clauses libératoires",
        unhappy: "Mécontents",
        inTheRed: "Clubs dans le rouge",
        listed: "Liste des transferts",
        loanListed: "Liste des prêts",
        wonderkid: "Jeunes pépites",
      } satisfies Record<OpportunityKind, string>,
      hints: {
        bosman: "Joueurs libres et contrats qui se terminent dans les six mois",
        releaseClause: "Clause libératoire inférieure à sa valeur",
        unhappy: "Mécontent dans son club",
        inTheRed: "Son club a besoin d'argent",
        listed: "Son club le vendrait",
        loanListed: "Son club le prêterait",
        wonderkid: "19 ans ou moins, avec un grand avenir",
      } satisfies Record<OpportunityKind, string>,
      countLabel: "Joueurs de cette liste",
      count: (count, more) => (more ? `${format(count)}+` : format(count)),
      position: "Poste",
      anyPosition: "Tous les postes",
      maxAge: "Âge max",
      maxFee: "Montant max",
      betterOnly: "Meilleurs que mon n° 1",
      betterOnlyTitle: "Uniquement les joueurs qui conviennent mieux au poste que votre meilleur joueur actuel",
      summary: (kind, lowest, highest, pool) =>
        `${kind} · joueurs de niveau ${lowest}–${highest}, autour de celui de votre effectif · ${pool} examinés`,
      how: {
        label: "Comment ces listes sont-elles établies\u00a0?",
        note: "Joueurs proches du niveau de votre meilleur onze (de 30 en dessous à 45 au-dessus), hors ceux de votre club et des autres entraîneurs humains, chacun évalué à son meilleur poste ou à celui que vous choisissez. Chaque liste est triée selon l'adéquation et la probabilité réunies.",
      },
      empty: "Personne dans cette liste avec ces filtres.",
      emptyWonderkids: "Aucune jeune pépite avec ces filtres.",
      better: "Meilleur que votre n° 1 ici",
      columns: { position: "Poste", why: "Raison" },
    },
    similar: {
      intro:
        "Choisissez un joueur pour en trouver d'autres comme lui\u00a0: on compare leurs attributs là où son poste en a " +
        "besoin.",
      search: "Joueur à comparer",
      searchPlaceholder: "Rechercher un joueur par son nom…",
      noMatch: "Aucun joueur de ce nom.",
      quickPicks: "Ou partez d'un de vos joueurs\u00a0:",
      change: "Choisir un autre joueur",
      reference: "Joueurs comme",
      position: "Comparer au poste",
      cheaper: "Moins chers",
      cheaperTitle: "Uniquement les joueurs qui valent moins que lui",
      younger: "Plus jeunes",
      youngerTitle: "Uniquement les joueurs plus jeunes que lui",
      maxFee: "Montant max",
      value: "Valeur",
      notForSale: "Pas à vendre",
      doesNotPlay: (position) => `Il ne joue pas au poste ${position}\u00a0: seuls ses attributs sont comparés.`,
      summary: (candidates, shown, position) =>
        `${position}\u00a0: ${candidates} joueurs · les ${shown} plus ressemblants`,
      how: {
        label: "Comment la ressemblance est-elle mesurée\u00a0?",
        note: "Le recruteur compare les attributs sur lesquels s'appuient les rôles du poste, les plus importants comptant le plus. Les points forts et les points faibles d'un joueur comptent plus que son niveau, donc un joueur moins cher ou plus jeune peut rester très semblable.",
      },
      empty: "Personne de ressemblant avec ces réglages.",
      columns: { similarity: "Similaire", value: "Valeur" },
      similarityTitle: (value) => `${format(value)}\u00a0% de ressemblance`,
    },
    compare: {
      title: "Comparer avec votre effectif",
      hint: (position, name) =>
        `Face à ${name}, votre meilleur joueur au poste ${position}. Les attributs clés du rôle viennent en premier.`,
      noStarter: "Personne dans votre effectif ne joue à ce poste.",
      starter: "Votre n° 1",
      candidate: "Candidat",
      inPossession: "Avec le ballon",
      outOfPossession: "Sans le ballon",
      add: "Ajouter un joueur",
      addNone: "Choisir dans la liste…",
      remove: (name) => `Retirer ${name} de la comparaison`,
      removeShort: "Retirer",
      scoutView: "Avis du recruteur",
      rows: {
        fit: "Adéquation",
        position: (position) => `Au poste ${position}`,
        roleRating: (role) => `Comme ${role}`,
        probability: "Probabilité",
        fee: "Montant est.",
        wage: "Salaire",
        contract: "Contrat jusqu'au",
        verdict: "Verdict",
      },
      ownPlayer: "Votre joueur",
      roleAttributes: (roles) => `Les attributs du rôle\u00a0: ${roles}`,
      keyAttribute: "Un attribut clé du rôle",
      versus: (difference) => `${difference} par rapport à votre n° 1`,
      best: "le meilleur",
      age: (age) => `${format(age)} ans`,
      allAttributes: "Tous les attributs",
      loading: "Lecture des joueurs…",
      close: "Fermer",
    },
    report: {
      title: (name) => `Rapport du recruteur\u00a0: ${name}`,
      hint: "Enregistrez-le comme image ou copiez-le pour le partager.",
      making: "Rédaction du rapport…",
      failed: (reason) => `Impossible de créer le rapport\u00a0: ${reason}`,
      alt: (name) => `Le rapport du recruteur sur ${name}`,
      save: "Enregistrer comme image",
      savePdf: "Enregistrer en PDF",
      saving: "Enregistrement…",
      copy: "Copier l'image",
      copied: "Copié dans le presse-papiers.",
      copyFailed: (reason) => `Impossible de copier l'image\u00a0: ${reason}`,
      similar: "Trouver des joueurs similaires",
      saved: (file) => `Enregistré sous ${file}.`,
      open: "Ouvrir",
      show: "Afficher dans le dossier",
      close: "Fermer",
      heading: "Rapport du recruteur",
      age: (age) => `${format(age)} ans`,
      freeAgent: "Libre de tout contrat",
      contract: "contrat jusqu'au",
      fit: "Adéquation",
      probability: "Probabilité",
      fee: "Montant est.",
      abilities: "CA / PA",
      value: "Valeur",
      role: "Rôle",
      strengths: "Points forts",
      weaknesses: "Points faibles",
      profile: "Caractère",
      note: "Note du recruteur",
      similarity: (value) => `${format(value)}\u00a0% de ressemblance`,
      footer: "Rapport du recruteur FMLibreEditor · les montants, salaires et probabilités sont des estimations",
      traits: {
        consistent: "Régulier",
        inconsistent: "Irrégulier",
        bigGames: "Joueur des grands matchs",
        nervous: "Nerveux dans les grands matchs",
        injuryProne: "Fragile",
        robust: "Rarement blessé",
        versatile: "Polyvalent",
        professional: "Professionnel modèle",
        ambitious: "Ambitieux",
        loyal: "Loyal",
        hotHeaded: "Sanguin",
      },
    },
    /** « Arrivée des jeunes » : les joueurs que le jeu a créés lors des arrivées de jeunes d'un club, par jour d'arrivée, et leurs modifications. */
    youth: {
      intro: "Les joueurs que le jeu a créés lors des arrivées de jeunes du club et qui y sont encore, par jour d'arrivée.",
      otherClub: "Voir un autre club",
      searchLabel: "Club à voir",
      mine: "Retour à mon club",
      intakesLabel: "Arrivées de jeunes",
      /** A day nothing says. */
      noDay: "Jour inconnu",
      /** `best` is a name and the potential in brackets. */
      summary: (count, average, best) =>
        `${playerCount(count)} · potentiel moyen ${average} · meilleur : ${best}`,
      lent: (count) => `${counted(count, "prêté", "prêtés")}`,
      how: {
        label: "Comment cette liste est-elle établie ?",
        note: "Joueurs créés par le jeu, arrivés dans ce club à 17 ans ou moins et formés dans aucun autre club, classés par jour d'arrivée. Les prêtés sont listés\u00a0; les vendus ou libérés ne le sont pas.",
      },
      unmarked:
        "L'éditeur ne sait pas comment cette version du jeu marque les joueurs qu'il crée : les jeunes du club issus de la base de données du jeu sont donc listés aussi.",
      empty: (club) => `${club} n'a actuellement aucun joueur issu d'une arrivée de jeunes.`,
      emptyHint: "Les joueurs d'une arrivée de jeunes s'affichent ici tant qu'ils sont au club. Voyez un autre club pour découvrir ses arrivées de jeunes.",
      columns: {
        player: "Joueur",
        position: "Poste",
        born: "Né le",
        nation: "Nationalité",
        city: "Ville de naissance",
        ca: "CA",
        pa: "PA",
        actions: "Modifier",
      },
      age: (age) => `${format(age)} ans`,
      joinedAt: (age) => `arrivé à ${format(age)} ans`,
      onLoan: (club) => `Prêté à ${club}`,
      youthContract: "Contrat jeune",
      edit: (name) => `Modifier ${name}`,
      editor: {
        label: (name) => `Modification de ${name}`,
        reading: "Lecture de ses valeurs…",
        dateOfBirth: "Date de naissance",
        nation: "Nationalité",
        city: "Ville de naissance",
        /** The city select of a player without a city: the game keeps none for him, and the editor sets none. */
        noCity: "Aucune dans le jeu",
        /** Above the cities of the nation picked: they are the ones people of the save were born in. */
        cityHint: "Villes où sont nées des personnes de cette sauvegarde",
        ca: "Niveau actuel",
        pa: "Niveau potentiel",
        save: "Enregistrer",
        saving: "Enregistrement…",
        cancel: "Annuler",
        profile: "Profil complet",
        profileTitle: "Postes, attributs et le reste, dans le profil du joueur",
        nothing: "Rien à enregistrer : aucune valeur n'a été modifiée.",
        saved: (count) => `${counted(count, "modification enregistrée", "modifications enregistrées")}.`,
        failed: (field, reason) => `${field} : ${reason}`,
        invalid: (field) => `${field} : valeur non valide.`,
      },
      loading: "Lecture des arrivées de jeunes…",
      failed: (reason) => `Impossible de lire les arrivées de jeunes : ${reason}`,
    },
    // The game's names, matched through the editor's keys, which are the game's abbreviations (its French ones beside
    // them: GAP, DCP, ALI, LOI, LOM, LOA, AMJ, AtD...). Its AP is the Advanced Playmaker, its OAM and OCF the Central
    // Outlet roles; the few it has no French name for (IWB, PWB, AWB, PW, WFD) are named after those. The box-to-box
    // roles are the "relayeur" of French football: the game's "box to box" reads as English.
    roles: {
      bgk: "Gardien à l'aise au pied",
      ngk: "Gardien pragmatique",
      sk: "Gardien-libéro",
      lhk: "Gardien sur la ligne",
      cb: "Défenseur central",
      bcb: "Défenseur central à l'aise au pied",
      ncb: "Défenseur central strict",
      acb: "Défenseur central avancé",
      ocb: "Défenseur central de dédoublement",
      scb: "Défenseur central stoppeur",
      ccb: "Défenseur central de couverture",
      wcb: "Défenseur central excentré",
      fb: "Arrière latéral",
      ifb: "Arrière latéral intérieur",
      pfb: "Arrière latéral de pressing",
      hfb: "Arrière latéral en retrait",
      wb: "Latéral offensif",
      iwb: "Latéral offensif intérieur",
      pwb: "Latéral offensif meneur de jeu",
      awb: "Latéral offensif avancé",
      hwb: "Latéral offensif en retrait",
      dm: "Milieu défensif",
      hb: "Demi-centre",
      ddm: "Milieu défensif en retrait",
      pdm: "Milieu défensif de pressing",
      wdm: "Milieu défensif de couverture dans la largeur",
      bbm: "Milieu box to box",
      bbp: "Meneur de jeu box to box",
      dlp: "Meneur de jeu en retrait",
      cm: "Milieu axial",
      pcm: "Milieu axial de pressing",
      scm: "Milieu axial de couverture",
      chm: "Milieu de couloir",
      wcm: "Milieu central désaxé",
      ap: "Meneur de jeu avancé",
      am: "Milieu offensif",
      oam: "Milieu de terrain offensif de contre-attaque axiale",
      w: "Ailier",
      if: "Attaquant intérieur",
      iw: "Ailier intérieur",
      pw: "Ailier meneur de jeu",
      wfd: "Attaquant désaxé",
      tw: "Ailier de couverture",
      iow: "Ailier intérieur de contre-attaque",
      wow: "Ailier de contre-attaque",
      cfd: "Attaquant central",
      dlf: "Attaquant en retrait",
      chf: "Attaquant de couloir",
      p: "Renard des surfaces",
      tcf: "Avant-centre de couverture",
      ocf: "Avant-centre point d'appui axial",
      gk: "Gardien de but",
      wm: "Milieu latéral",
      tf: "Attaquant pivot",
      fn: "Faux neuf",
      ss: "Deuxième avant-centre",
      fr: "Rôle libre",
      mp: "Meneur de jeu du milieu",
      twm: "Milieu latéral de couverture",
      wowm: "Milieu latéral de contre-attaque",
      wccm: "Milieu axial de couverture dans la largeur",
      sdm: "Milieu défensif de couverture",
      socf: "Attaquant central de contre-attaque de couloir",
      tam: "Milieu offensif de couverture",
      prwb: "Latéral offensif de pressing",
      swcb: "Défenseur central excentré stoppeur",
      cwcb: "Défenseur central excentré de couverture",
    },
    reasons: {
      listed: () => "Sur liste des transferts",
      freeAgent: () => "Libre de tout contrat",
      expiring: (value) => `Fin de contrat dans ${value} ${days(value)}`,
      releaseClause: (value) => `Clause libératoire\u00a0: ${value}`,
      fringe: () => "Pas titulaire dans son club",
      keyPlayer: () => "Joueur clé dans son club",
      unwanted: () => "Statut «\u00a0Pas utile à l'équipe\u00a0» dans son club",
      overBudget: (value) => `${value} au-dessus de votre budget`,
      stretch: (value) => `Juste au-dessus du budget (+${value})`,
      wageHigh: (value) => `Salaire de ${value} au-delà de votre marge`,
      biggerClub: () => "Joue dans un club plus grand",
      smallerClub: () => "Joue dans un club plus petit",
      reputationGap: () => "Un nom trop grand pour votre club",
      ambitious: () => "Ambitieux\u00a0: accueillerait volontiers ce pas en avant",
      notForSale: () => "Pas à vendre",
    },
    departureReasons: {
      surplus: (value) => `Ligne surchargée (${value} ${pluralText(value) ? "joueurs" : "joueur"})`,
      belowLevel: () => "Sous le niveau de l'effectif",
      ageing: (value) => `Prend de l'âge (${value})`,
      expiring: (value) => `Fin de contrat dans ${value} ${days(value)}`,
      highWage: (value) => `Salaire élevé pour son rôle (${value})`,
      unhappy: () => "Mécontent",
      lowMorale: () => "Moral bas",
      blocked: () => "A besoin de jouer pour progresser",
      unwanted: () => "Statut effectif\u00a0: pas utile à l'équipe",
      listed: () => "Déjà sur liste des transferts",
    },
  },

  /** Recipes (`RecipeMenu`): see `en.ts`. */
  recipes: {
    button: "Recettes",
    buttonTitle: "Des ensembles de modifications tout prêts, avec aperçu",
    names: {
      wonderkid: "En faire une jeune pépite",
      injuryProof: "À l'épreuve des blessures",
      longCareer: "Prolonger sa carrière",
      richClub: "Enrichir le club",
      topFacilities: "Infrastructures au maximum",
    },
    notes: {
      wonderkid:
        "21 ans ou moins\u00a0: niveau potentiel à 180 au moins, niveau actuel et attributs adaptés à son âge. Les " +
        "valeurs plus élevées restent.",
      injuryProof:
        "Tendance à se blesser à 1, qualités physiques naturelles à 20, endurance à 15 au moins, blessures " +
        "soignées.",
      longCareer:
        "Plus de retraite prévue, contrat de trois ans de plus au moins, qualités physiques naturelles à 20, " +
        "professionnalisme à 18 au moins.",
      richClub: "Solde, budget transferts et budget salarial au niveau des clubs les plus riches.",
      topFacilities: "Les cinq infrastructures à 20.",
    },
    tooOld: (oldest: number) => `Pour les joueurs de ${oldest} ans ou moins`,
    command: (recipe: string) => `Recette\u00a0: ${recipe}`,
    working: "Calcul des modifications…",
    summary: (changes: number, kept: number, left: number) =>
      [
        changeCount(changes),
        kept > 0 &&
          (plural(kept) ? `${format(kept)} valeurs déjà aussi bonnes` : `${format(kept)} valeur déjà aussi bonne`),
        left > 0 && valuesLeftAlone(left),
      ]
        .filter(Boolean)
        .join(" · "),
    tableLabel: "Modifications que ferait la recette",
    keptHeading: (count: number) =>
      plural(count)
        ? `${format(count)} valeurs restent telles quelles\u00a0: déjà aussi bonnes`
        : `${format(count)} valeur reste telle quelle\u00a0: déjà aussi bonne`,
    keptLabel: "Valeurs déjà aussi bonnes",
    valueColumn: "Valeur",
    leftLabel: "Ce que la recette laisse tel quel",
    undo: "Annuler cette recette",
    undoTitle: "Réécrire dans le jeu tout ce que cette recette a modifié",
    templates: "Modèles",
    template: "Modèle",
    templateValues: (count: number) => `${format(count)} valeur${plural(count) ? "s" : ""}`,
    templateNow: "Maintenant",
    templateAfter: "Après",
    templateTable: "Valeurs que le modèle écrirait",
    templateNothing: "Rien à écrire\u00a0: les valeurs sont déjà les mêmes.",
    deleteTemplate: "Supprimer le modèle",
    cancel: "Annuler",
    templateApplied: (written: number, refused: number) =>
      `${format(written)} valeur${plural(written) ? "s écrites" : " écrite"}, ${format(refused)} refusée${plural(refused) ? "s" : ""}`,
  },

  /** A player's development: the Development tab of his profile, the note under his abilities, the squad's arrows (see en.ts). */
  progress: {
    tabsLabel: "Sections du profil du joueur",
    openTab: "Ouvrir l'onglet Progression",
    loading: "Lecture des relevés…",
    failed: (reason: string) => `Impossible de lire les relevés\u00a0: ${reason}`,
    since: (date: string) => `depuis le ${date}`,
    change: (from: string, to: string, date: string) => `${from} → ${to} depuis le ${date}`,
    rangeLabel: "Période",
    ranges: { quarter: "3 mois", year: "1 an", all: "Tout" },
    recorded: (count: number, first: string) => `Relevés\u00a0: ${count} · le premier le ${first}`,
    abilityTitle: "Niveau",
    valueTitle: "Valeur",
    attributesTitle: "Attributs qui ont changé",
    noAttributeChanges: (date: string) => `Aucun attribut n'a changé depuis le ${date}.`,
    gameGave: "Jeu",
    editorGave: "Éditeur",
    shares: (game: string, editor: string) => `Jeu ${game} · éditeur ${editor}`,
    emptyTitle: "Rien à comparer pour l'instant",
    emptyText:
      "Tant que l'application est ouverte, elle note le niveau, la valeur et les attributs de tous les joueurs une fois par semaine du jeu. Continuez à jouer avec l'application ouverte, et la progression de ce joueur s'affichera ici.",
    offTitle: "Aucun relevé pour cette sauvegarde",
    offText:
      "L'application tient des relevés pour une sauvegarde où vous dirigez un entraîneur, sur une version du jeu dont les données passent ses contrôles.",
  },

  /** Development speed (see en.ts). */
  development: {
    label: "Rythme de progression",
    normal: "Normal",
    perMonth: (amount) => `+${amount} par mois`,
    mixed: "Mixte",
    title: "Le niveau actuel qu'il gagne au moins chaque mois, jusqu'à PA, appli ouverte",
    info: {
      label: "Comment fonctionne le rythme de progression\u00a0?",
      note: "Il gagne au moins autant de niveau actuel par mois\u00a0; ce que donne le jeu en fait partie. Cela s'arrête à son potentiel.",
    },
    set: (count, amount) => `Progression +${amount} par mois pour ${playerCount(count)}`,
    normalAgain: (count) => `Progression normale pour ${playerCount(count)}`,
    tagTitle: (amount) => `Gagne au moins ${amount} de niveau actuel par mois, application ouverte`,
    nationLabel: "Rythme de progression de ses joueurs",
    nationTitle: (count) => `Couvre ${playerCount(count)} de la nation dans le jeu, où qu'ils jouent`,
    target: {
      label: "Objectif",
      ability: "Niveau actuel à atteindre",
      date: "Date à laquelle l'atteindre",
      set: "Fixer",
      title: "Fixer le rythme qui l'amène à ce niveau actuel à cette date",
    },
  },

  /** The command palette and the names of the keys in the keyboard shortcuts (see en.ts). */
  palette: {
    button: "Rechercher",
    title: "Rechercher ou lancer une commande",
    placeholder: "Rechercher des joueurs, du staff, des clubs ou des commandes",
    placeholderCommands: "Rechercher une commande",
    commands: "Commandes",
    recent: "Ouverts récemment",
    favourites: "Favoris",
    goTo: (list: string) => `Aller à ${list}`,
    searchList: "Rechercher dans cette liste",
    editProfile: "Modifier ce profil",
    doneEditing: "Terminer la modification de ce profil",
    applyChanges: "Appliquer les modifications de ce profil",
    showAll: (count: number, list: string) => `Afficher les ${format(count)} résultats dans ${list}`,
    searching: "Recherche…",
    empty: (query: string) => `Aucun résultat pour «\u00a0${query}\u00a0».`,
    notConnected: "Connectez-vous au jeu pour rechercher ses joueurs, son staff et ses clubs.",
    failed: (reason: string) => `La recherche a échoué\u00a0: ${reason}`,
    hintMove: "Naviguer",
    hintOpen: "Ouvrir",
    hintClose: "Fermer",
    undoLast: "Annuler la dernière modification",
    redo: "Rétablir",
    keys: { ctrl: "Ctrl", shift: "Maj", enter: "Entrée", escape: "Échap" },
    shortcuts: {
      menu: "Raccourcis clavier…",
      title: "Raccourcis clavier",
      action: "Action",
      keys: "Touches",
      press: "Appuyez sur les nouvelles touches",
      reset: "Réinitialiser",
      resetAll: "Tout réinitialiser",
      taken: (keys, action) => `${keys} est déjà utilisé par ${action}`,
      reserved: (keys) => `${keys} est un raccourci du système`,
    },
  },

  /** "My club", the page the app opens on (see en.ts). */
  home: {
    nav: "Mon club",
    loading: "Recherche de votre club…",
    failed: (reason: string) => `Impossible de rechercher votre club\u00a0: ${reason}`,
    manager: (name: string) => `Entraîneur\u00a0: ${name}`,
    following: "Un club que vous suivez",
    nextMatch: (date: string) => `Prochain match\u00a0: ${date}`,
    atHome: "D",
    away: "E",
    atHomeTitle: "À domicile",
    awayTitle: "À l'extérieur",
    opponentTitle: "Ouvrir le profil de ce club",
    clubsLabel: "Vos clubs",
    openProfile: "Profil du club",
    openProfileTitle: "Ouvrir ce club dans l'onglet Clubs\u00a0: installations, finances, stade et plus",
    noClubTitle: "Vous n'entraînez aucun club dans cette partie",
    noClubText:
      "Choisissez plutôt un club à suivre ici\u00a0: son effectif, les joueurs à surveiller et les actions sur toute " +
      "une équipe.",
    chooseAnother: "Choisir un autre club",
    searchLabel: "Club à suivre",
    squad: "Effectif",
    cards: {
      label: "Joueurs à surveiller",
      lowMorale: "Moral bas",
      tired: "Fatigués",
      contracts: "Fins de contrat",
      injuredHint: "Joueurs blessés",
      bannedHint: "Joueurs suspendus",
      lowMoraleHint: (below: string) => `Joueurs dont le moral est inférieur à ${below}`,
      tiredHint: (below: string) => `Joueurs dont l'énergie est inférieure à ${below}`,
      contractsHint: (months: number) => `Joueurs dont le contrat se termine dans les ${months} mois`,
      development: "Progression",
      developmentHint: "Niveau actuel face à il y a un mois, selon les relevés hebdomadaires de l'application",
      more: (count: number) => `et ${format(count)} de plus`,
      listed: (title: string, count: number) =>
        `${title}\u00a0: ${playerCount(count)}`,
      showAll: "Tout afficher",
      lowSharpness: "Manque de forme",
      lowCohesion: "Cohésion faible",
      lowTactics: "Familiarité faible",
      growth: "Marge de progression",
      lowSharpnessHint: (below: string) => `Joueurs dont la forme physique est inférieure à ${below}`,
      lowCohesionHint: (below: string) => `Joueurs dont la cohésion avec le club est inférieure à ${below}`,
      lowTacticsHint: (below: string) => `Joueurs dont la familiarité tactique est inférieure à ${below}`,
      unrestHint: "Joueurs dont certains coéquipiers sont mécontents",
      growthHint: (points: number) => `Joueurs dont le niveau potentiel dépasse le niveau actuel d'au moins ${points}`,
      none: "Personne",
      choose: "Choisir les cartes",
      chooseNote: "Une carte cochée est affichée, et les flèches changent l'ordre.",
      moveUp: (card: string) => `Monter ${card}`,
      moveDown: (card: string) => `Descendre ${card}`,
    },
  },

  /** What's new: what a version brings (see en.ts). */
  whatsNew: {
    title: (version: string) => `Nouveautés de la version ${version}`,
    updated: "FMLibreEditor a été mis à jour.",
    version: (version: string) => `Version ${version}`,
    thanks: (names: string) => `Merci à ${names}.`,
    allChanges: "Tous les changements",
    allChangesTitle: "Ouvrir sur GitHub les notes complètes de cette version",
    close: "Compris",
    link: "Nouveautés",
    command: "Nouveautés de cette version",
    versions: {
      "0.6.1": [
        {
          title: "FM 27.2.1.",
          text: "La mise à jour du 15 décembre est reconnue sur Game Pass, Steam et Mac, et tout y fonctionne comme avant.",
        },
      ],
      "0.6.0": [
        {
          title: "Plus rapide, et plus rien ne se fige.",
          text: "La fenêtre ne s'arrête plus pendant que l'éditeur lit le jeu\u00a0: sa plus longue pause est passée de 3,5 secondes à un cinquantième de seconde. Une recherche répond en 60 ms environ au lieu de 220, un profil s'ouvre en 60 au lieu de 170, et l'application charge environ un septième de ce qu'elle chargeait au démarrage.",
        },
        {
          title: "Tableaux.",
          text: "Les listes affichent toutes les lignes, pas seulement les quelques centaines premières. Déplacez, redimensionnez, masquez et ajoutez des colonnes, triez sur plusieurs, et enregistrez des dispositions sous un nom. Sélectionnez plusieurs lignes, faites un clic droit sur une ligne pour ouvrir son menu, et double-cliquez sur une cellule pour y modifier sa valeur.",
        },
        {
          title: "Profils.",
          text: "Un profil s'affiche en onglets sous un en-tête qui reste en place, et peut occuper la fenêtre entière. Gardez-en plusieurs ouverts en onglets, épinglez-les, revenez en arrière ou en avant, ou affichez-en deux côte à côte. Laissez le pointeur sur un nom pour voir un petit profil, et marquez vos favoris d'une étoile.",
        },
        {
          title: "Carrières séparées.",
          text: "Ce que vous bloquez, les rythmes de progression, l'historique des modifications et les relevés hebdomadaires suivent désormais le fichier de partie\u00a0: une copie d'une carrière enregistrée sous un autre nom démarre avec les siens.",
        },
        {
          title: "Rythme de progression.",
          text: "+1, +2, +3 ou +5 de niveau actuel par mois, ou un niveau actuel à atteindre à une date, au lieu de ×2 à ×10\u00a0: ce que donne le jeu en fait partie, si bien qu'un mois apporte ce que dit le rythme.",
        },
        {
          title: "Modifications.",
          text: "Une notification propose Annuler juste après une écriture. Dans la vue Modifications, ajoutez une note à une modification, annulez-en plusieurs à la fois, réécrivez une modification annulée, placez des repères dans l'historique, et gardez des valeurs comme modèle pour les écrire à quelqu'un d'autre.",
        },
        {
          title: "Mon club et Recrutement.",
          text: "Mon club montre le prochain match, les moyennes de l'équipe et ceux qui ont progressé dernièrement, et vous choisissez quelles actions d'équipe sont des boutons. Recrutement propose le Meilleur onze pour la tactique que vous jouez et ce qu'une recrue y ajouterait\u00a0; l'onglet Tactique d'un joueur liste son adéquation à chaque rôle.",
        },
        {
          title: "Autres nouveautés.",
          text: "Des réglages d'apparence (échelle, hauteur des lignes, couleurs des attributs, un accent tiré de votre club, trois thèmes de plus), des raccourcis clavier modifiables, plus de filtres de joueurs, et les actions d'équipe et les blocages pour une sélection.",
        },
        {
          title: "Corrections.",
          text: "Un joueur d'une équipe B n'est plus pris pour un joueur prêté\u00a0: son transfert peut être préparé pour le lendemain.",
        },
      ],
      "0.5.7": [
        {
          title: "FM 27.2.0.",
          text: "La mise à jour du 9 décembre est reconnue sur Game Pass, Steam et Mac, et tout y fonctionne comme avant.",
        },
        {
          title: "Rythme de progression.",
          text: "Choisissez ×2, ×3, ×5 ou ×10 pour un joueur dans son onglet Progression, pour une équipe dans son onglet Effectif ou pour les joueurs d'une nation dans le profil de sa sélection. Tant que l'application est ouverte, chaque hausse de leur capacité compte autant de fois.",
        },
        {
          title: "Clauses de revente.",
          text: "Le contrat d'un joueur montre les parts de sa prochaine vente dues à des clubs, et les finances d'un club celles qui lui sont dues et celles que portent ses joueurs. En préparant un transfert, vous pouvez donner au club vendeur un pourcentage sur la prochaine vente ou sur son profit.",
        },
        {
          title: "Détails du club.",
          text: "Le profil d'un club montre son affluence, que vous pouvez modifier, ses rivalités, et ses revenus et dépenses poste par poste.",
        },
        {
          title: "Staff.",
          text: "Empêchez la retraite que le jeu prévoit pour un membre du staff, donnez-lui un poste dans l'une des équipes de jeunes de son club ou changez sa date de naissance. Les noms de l'onglet Staff d'un club ouvrent leur profil, et la modification groupée y couvre tout le staff.",
        },
        {
          title: "Liste des joueurs.",
          text: "Un filtre Jeunes pépites prêt à l'emploi, un filtre des joueurs générés, la valeur en colonne pour trier et filtrer, et un filtre de nation qui peut aussi chercher la deuxième nationalité. Le profil d'un joueur montre la personnalité que le jeu lui donne.",
        },
        {
          title: "Autres nouveautés.",
          text: "Changez la règle des remplaçants d'un championnat dans l'onglet Compétitions, voyez le classement mondial et les capitaines des sélections, et utilisez l'application en portugais européen. Le recrutement connaît tous les rôles de l'écran de tactique.",
        },
        {
          title: "Corrections.",
          text: "La marge salariale du recrutement est le budget salarial qu'il reste au club dans le jeu, ses notes suivent le séparateur décimal de votre langue, et la fenêtre de transfert prévient quand un prêt mènerait un joueur à son troisième club de la saison, ce que le jeu annule.",
        },
      ],
      "0.5.6": [
        {
          title: "Aucun licenciement.",
          text: "Votre propre entraîneur ne peut plus être licencié, il suffit de cocher Aucun licenciement dans son profil pendant que vous le modifiez.",
        },
        {
          title: "Les images du jeu.",
          text: "Les logos des clubs, les visages, les drapeaux et les logos des compétitions viennent du jeu lui-même là où vos packs graphiques n'en ont pas.",
        },
        {
          title: "Booster pour le match.",
          text: "Le jour où une équipe joue, Booster pour le match dans son onglet Effectif porte les attributs de tous ses joueurs au maximum, et l'application les remet comme avant le lendemain.",
        },
        {
          title: "CA recommandée.",
          text: "Pendant que vous modifiez un joueur, la CA que justifient ses attributs et ses postes s'affiche à côté de sa CA, et un clic la reporte.",
        },
        {
          title: "Sélections.",
          text: "Le profil d'une sélection montre les informations de sa nation, et sa note de formation ainsi que les réglages de la nation peuvent être modifiés.",
        },
        {
          title: "Autres nouveautés.",
          text: "Renommez les membres du staff, réglez la familiarité tactique d'une équipe à n'importe quel pourcentage, choisissez un thème clair ou sombre et utilisez l'application en portugais du Brésil. Le recrutement connaît cinq rôles de plus, et l'onglet Progression ajoute une trace à chaque semaine de jeu tant que l'application est ouverte.",
        },
        {
          title: "Corrections.",
          text: "L'argent d'un club se modifie de nouveau dans les sauvegardes où chaque changement était refusé, les erreurs disent ce qui n'a pas marché et les compétitions sans règles d'effectif apparaissent dans l'onglet Compétitions. Après le chargement d'une sauvegarde dans le jeu, Recharger les données liste les changements d'avant comme ceux des sessions précédentes.",
        },
      ],
      "0.5.5": [
        {
          title: "FM 27.1.1.",
          text: "La mise à jour du 24 novembre est reconnue sur Game Pass, Steam et Mac, et tout y fonctionne comme avant. À la sortie d'une prochaine mise à jour, l'application continue de lire les finances des clubs et la tactique en cours jusqu'à ce qu'une version qui la connaît suive.",
        },
        {
          title: "Onglet Compétitions.",
          text: "Consultez et modifiez les règles d'effectif de chaque compétition, par exemple combien de joueurs étrangers un effectif peut inscrire, pour cette saison et la suivante séparément.",
        },
        {
          title: "Prêts.",
          text: "Le nouveau choix Prêt de la fenêtre Transfert prépare un prêt pour le lendemain dans le jeu, pendant un mercato ou en dehors. Vous fixez son dernier jour, la part du salaire que paie l'autre club, une redevance mensuelle et, si vous le souhaitez, une option d'achat.",
        },
        {
          title: "Recettes.",
          text: "Des ensembles de changements tout prêts pour un joueur ou un club, à savoir En faire une jeune pépite, À l'épreuve des blessures, Prolonger sa carrière, Enrichir le club et Infrastructures au maximum. Chacune montre ce qu'elle va changer avant d'écrire quoi que ce soit, et un seul Annuler la défait.",
        },
        {
          title: "Progression.",
          text: "L'application garde chaque semaine de jeu une trace de chaque joueur quand elle lit le jeu, et le profil d'un joueur la montre dans le nouvel onglet Progression, avec son niveau, son potentiel, sa valeur et ses attributs au fil de votre carrière.",
        },
        {
          title: "Équipes réserves.",
          text: "L'onglet Effectif d'un club montre ses équipes réserves après ses propres équipes, comme le Castilla pour le Real Madrid, et les actions d'équipe s'y appliquent aussi.",
        },
        {
          title: "Des notes plus courtes.",
          text: "Les notes des boutons tiennent sur une ligne, dans un petit cadre au lieu d'une longue bande en travers de la fenêtre.",
        },
      ],
      "0.5.4": [
        {
          title: "Les transferts dans l'historique du joueur.",
          text: "Transfert, désormais le premier choix quand vous déplacez un joueur, prépare le transfert pour le lendemain dans le jeu. Le jeu le réalise comme l'un des siens, paie l'indemnité et inscrit le transfert dans l'historique de sa carrière, où les matchs de cette saison avec son ancien club gardent leur propre ligne. Déplacer maintenant le déplace toujours sur-le-champ.",
        },
        {
          title: "Équipe au maximum, et au plus bas.",
          text: "Dans l'onglet Effectif d'un club, un seul clic soigne, inspire et régénère toute l'équipe et porte sa cohésion et sa tactique au maximum. Équipe au plus bas, après une question, fait l'inverse. Un seul Annuler défait l'un comme l'autre, et les actions une par une sont dans Plus d'actions.",
        },
        {
          title: "Caractéristiques du groupe.",
          text: "Dans l'onglet Effectif d'un club, sous Plus d'actions, Caractéristiques du groupe donne à tous les joueurs de l'équipe les caractéristiques que vous choisissez, ou les leur retire, et laisse les autres telles quelles. Un seul Annuler revient en arrière.",
        },
        {
          title: "Transférer tout le staff.",
          text: "L'onglet Staff d'un club transfère tout son staff vers un autre club en une fois, chacun au même poste, et un seul Annuler les fait tous revenir.",
        },
        {
          title: "Sélections.",
          text: "L'effectif de l'équipe A d'une sélection gagne Tout soigner, Inspirer l'équipe et Tout régénérer, et son tableau montre l'énergie, la forme physique et le moral.",
        },
        {
          title: "Contrats de sponsoring.",
          text: "Les finances d'un club listent ses contrats de sponsoring, en lecture seule, avec ce que chacun paie par saison et au total, sa durée et ce que change une relégation.",
        },
        {
          title: "Correction.",
          text: "Dans certaines carrières, la vérification du staff échouait alors que le staff était bien lu. Le staff restait alors en lecture seule, et soigner, Cohésion maximale et Tactique au maximum étaient refusés. Elle passe désormais.",
        },
      ],
      "0.5.3": [
        {
          title: "La mise à jour de FM27 du 17 novembre.",
          text: "Sous Windows et macOS, Game Pass 0.9.2524.0 et le build Steam 26620374 sont des versions connues, et les finances des clubs et la tactique de votre équipe sont de nouveau lues là où la mise à jour les a déplacées.",
        },
        {
          title: "Sélections.",
          text: "Le sélecteur au-dessus de la liste des clubs montre les sélections masculines et féminines de chaque pays, avec l'effectif d'une sélection, ses équipes de jeunes (moins de 21 ans, moins de 20 ans et les autres) et leurs effectifs, et la réputation de chacune, que vous pouvez modifier.",
        },
        {
          title: "Primes du championnat.",
          text: "La vue d'ensemble d'un club montre ce que paie son championnat cette saison, selon le classement final et par match, et les montants peuvent être changés pour tous les clubs du championnat jusqu'à la fin de la saison.",
        },
        {
          title: "Correction.",
          text: "Une sauvegarde dont des jeunes joueurs sont nés après 2020 ne bloque plus la vérification que fait l'éditeur avant d'écrire.",
        },
      ],
      "0.5.2": [
        {
          title: "Mon club.",
          text: "L'application s'ouvre sur le club que vous dirigez. Qui demande votre attention, son argent et les actions sur l'effectif, tout au même endroit. Sans club à vous, vous pouvez en suivre un.",
        },
        {
          title: "Palette de commandes.",
          text: "Ctrl+K (⌘K sur un Mac) trouve un joueur, un membre du staff, un club ou une commande, et les raccourcis permettent de passer d'un onglet à l'autre.",
        },
        {
          title: "Recrutement.",
          text: "Des occasions sur le marché, des joueurs proches de celui que vous laisseriez partir, une comparaison avec votre numéro 1 à son poste, des rapports de recruteur à enregistrer en image ou en PDF, l'effectif sur un terrain et les arrivées des jeunes.",
        },
        {
          title: "Renommer un joueur.",
          text: "Prénom, nom, nom utilisé communément et nom complet. Le jeu garde le nouveau nom dans ses sauvegardes.",
        },
        {
          title: "Contrats et staff.",
          text: "Prolongez un contrat de cinq ans en un clic, ou ajoutez des années à beaucoup d'autres avec une modification groupée. Libérez un membre du staff, ou tout le staff d'un club, et récupérez-les d'un seul Annuler.",
        },
        {
          title: "Tactique au maximum.",
          text: "Dans l'onglet Effectif d'un club, ce bouton monte la familiarité tactique de l'équipe au maximum. Les raisons du mécontentement sont maintenant écrites comme le jeu les écrit.",
        },
        {
          title: "Vos modifications restent.",
          text: "Les modifications de chaque carrière restent dans l'onglet Modifications après un redémarrage, et vous pouvez les rechercher, les filtrer et les exporter.",
        },
        {
          title: "Filtres de clubs.",
          text: "Pays, championnat et réputation. Modification groupée et Exporter prennent les clubs que la liste affiche.",
        },
        {
          title: "Russe et japonais.",
          text: "Deux langues de plus. La mise à jour de Steam du 12 novembre est aussi une version connue.",
        },
      ],
    } as Record<string, { title: string; text: string }[]>,
  },

  career: {
    heldBack: "L'application ne sait pas quel fichier de partie c'est, donc rien n'est encore bloqué ni accéléré.",
    heldLast: (frozen, development) => {
      const parts = [
        frozen > 0 && counted(frozen, "blocage", "blocages"),
        development > 0 && counted(development, "rythme de progression", "rythmes de progression"),
      ].filter(Boolean);
      return parts.length === 0
        ? "Quelque chose était en attente la dernière fois."
        : `La dernière fois\u00a0: ${parts.join(" et ")}.`;
    },
    turnOn: "Activer",
    notNow: "Pas maintenant",
    unseen: "L'application n'a jamais vu ce fichier de partie, donc rien n'y est bloqué ni accéléré.",
    continueHint: "Si c'est une carrière que l'application connaît, continuez-la ici.",
    continueNamed: (name) => `Continuer «\u00a0${name}\u00a0»`,
    continueEarlier: "Continuer les parties précédentes",
    brings: (frozen, development, count) =>
      [
        frozen > 0 && counted(frozen, "blocage", "blocages"),
        development > 0 && counted(development, "rythme de progression", "rythmes de progression"),
        count > 0 && changes(count),
      ]
        .filter(Boolean)
        .join(", "),
    newSave: "C'est une nouvelle partie",
    test: "Test",
    menu: "Carrière…",
    title: "Carrière",
    name: "Nom",
    save: "Enregistrer",
    noFile:
      "L'application ne connaît pas le fichier de cette partie, donc elle ne distingue pas la carrière d'une copie.",
    testSave: "Partie de test",
    testNote: "Une partie pour essayer des choses. Signalée dans la ligne d'état.",
    frozen: (count) => `Bloqués\u00a0: ${format(count)}`,
    development: (count) => `Rythmes de progression\u00a0: ${format(count)}`,
    unfreezeAll: "Tout débloquer",
    allToNormal: "Tout en normal",
    unfrozen: (count) => `${format(count)} débloqué${plural(count) ? "s" : ""}`,
    normalAgain: (count) => `${format(count)} au rythme du jeu`,
    close: "Fermer",
    allSpeedsNormal: "Tous les rythmes en normal",
  },

  tableColumns: {
    menu: "Colonnes",
    general: "Général",
    reset: "Réinitialiser les colonnes",
    resize: (name: string) => `Redimensionner ${name}`,
    sortKey: (place: number) => `Clé de tri ${place}`,
    layout: "Disposition",
    layoutDefault: "Par défaut",
    layoutCustom: "Personnalisée",
    saveLayout: "Enregistrer la disposition sous…",
    layoutName: "Nom de la disposition",
    layoutPlaceholder: "Nom de la disposition",
    deleteLayout: "Supprimer la disposition",
    replaceLayout: (name: string) => `Une disposition nommée «\u00a0${name}\u00a0» existe déjà. La remplacer\u00a0?`,
    layoutsFull: (max: number) =>
      `Vous pouvez enregistrer jusqu'à ${max} dispositions. Supprimez-en d'abord une, ou remplacez-en une par son nom.`,
    ready: {
      wonderkids: "Recherche de jeunes pépites",
      contracts: "Suivi des contrats",
      hidden: "Attributs cachés",
      transfers: "Liste des transferts",
      goalkeepers: "Analyse des gardiens",
      physical: "Performance physique",
    },
  },

  listRows: {
    picked: (count) => `${format(count)} sélectionnée${plural(count) ? "s" : ""}`,
    cut: (max) => `Maj+clic sélectionne jusqu'à ${format(max)} lignes`,
    clear: "Effacer",
    menu: "Actions de la ligne",
    open: "Ouvrir le profil",
    favourite: "Ajouter aux favoris",
    unfavourite: "Retirer des favoris",
    copyUid: "Copier l'UID",
    copyName: "Copier le nom",
    massEdit: "Modification groupée…",
    cellChanges: "Modifications dans la liste",
    cellProblem: (name, problem) => `${name}\u00a0: ${problem}`,
  },

  appearance: {
    menu: "Apparence…",
    title: "Apparence",
    scale: "Échelle de l'interface",
    density: "Densité des tableaux",
    compact: "Compacte",
    normal: "Normale",
    comfortable: "Aérée",
    bands: "Couleurs des attributs",
    bandColour: (from: number, to: number) => `Couleur de ${from} à ${to}`,
    limit: (band: number) => `Valeur la plus haute de la tranche ${band}`,
    reset: "Réinitialiser",
    clubAccent: "Accent de mon club",
    clubAccentNote: "Prend la couleur du logo de votre club.",
    clubTheme: "Thème dynamique du club",
    clubThemeNote: "Affiche les couleurs d'un club dans son profil et ceux de ses joueurs.",
    close: "Fermer",
  },

  profileTabs: {
    tabs: {
      overview: "Vue d'ensemble",
      attributes: "Attributs",
      tactics: "Tactique",
      contract: "Contrat",
      health: "Santé",
      personal: "Personnel",
      progress: "Progression",
      history: "Historique",
    },
    staffTabsLabel: "Sections du profil du membre du staff",
    hasChanges: "contient des modifications",
    fullWindow: "Fenêtre entière",
    besideList: "À côté de la liste",
    none: "Aucune",
    frozen: "Bloqué",
    frozenParts: { attributes: "Attributs", fitness: "Énergie et forme physique", positions: "Postes" },
    noHistory: "Rien n'a encore été modifié ici avec l'éditeur",
    roleFit: {
      title: "Adéquation au rôle",
      showAll: (n: number) => `Tout afficher (${format(n)})`,
      showFewer: "Afficher moins",
      lowestNote: "Relever les attributs clés les plus bas améliore le plus l'adéquation.",
    },
  },

  openProfiles: {
    label: "Profils ouverts",
    notApplied: "modifications non appliquées",
    close: "Fermer l'onglet",
    pin: "Épingler l'onglet",
    unpin: "Détacher l'onglet",
    menu: "Actions de l'onglet",
    closeOne: "Fermer",
    closeOthers: "Fermer les autres",
    back: "Précédent",
    forward: "Suivant",
    noBack: "Aucun profil avant",
    noForward: "Aucun profil après",
    pair: "Deux profils côte à côte",
    single: "Un seul profil",
    openInTab: "Ouvrir dans un nouvel onglet",
    reopen: "Rouvrir le profil fermé",
  },

  errors,
};
