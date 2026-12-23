// The Italian text of the UI: the same shape as `en.ts` (a missing or extra key fails the build), in the Italian of
// Italy, whose conventions the dates and numbers follow too (see `index.ts`). It speaks to the player as "tu", as FM's
// Italian does ("Vuoi davvero…"). The comments in `en.ts` say what each string is for.
//
// The football words are the game's own: FM27 keeps every language in `languages.fmf`, and matching its English and
// Italian strings by key names attributes, positions, traits, clauses, squad statuses and jobs as the Italian game
// does ("Finalizzazione", "Abilità attuale", "Forma partita", "Svincolato"). The editor's own text is translated here.
//
// Italian puts the plural after every number but 1 ("0 modifiche", "1 modifica"), and the words after a count agree
// with its noun in gender and number ("1 modifica applicata", "3 modifiche applicate"; "1 giocatore escluso", "3
// giocatori esclusi"), so the sentences with a count are written out for one and for many.

import type { Concern, Entity, OpportunityKind } from "../types";
import type { ErrorTexts, Strings } from "./en";
import { fieldName } from "./fieldNames";
import { reasonText } from "./reasons";
import { REASONS_IT } from "./reasons/it";

const numbers = new Intl.NumberFormat("it-IT");
const percents = new Intl.NumberFormat("it-IT", { maximumFractionDigits: 1 });

/** A count or an amount with the thousands separators of the language: "12.345". */
const format = (value: number) => numbers.format(value);

/** "0 modifiche", "1 modifica", "12.345 modifiche". A change is feminine: "modifica applicata". */
const changes = (count: number) => (count === 1 ? "1 modifica" : `${format(count)} modifiche`);

/** For the places that say how many changes there are, which may be none: "Nessuna modifica", "3 modifiche". */
const changeCount = (count: number) => (count === 0 ? "Nessuna modifica" : changes(count));

/** "1 giocatore", "12 giocatori". */
const playerCount = (count: number) => (count === 1 ? "1 giocatore" : `${format(count)} giocatori`);

/** "1 valore lasciato invariato", "12 valori lasciati invariati". */
const valuesLeftAlone = (count: number) =>
  count === 1 ? "1 valore lasciato invariato" : `${format(count)} valori lasciati invariati`;

/**
 * What each list holds, for one and for many, and whether the words around it are feminine. A club is a "società", as
 * the Italian game calls it: feminine, and the same in the plural.
 */
const nouns: Record<Entity, { one: string; many: string; feminine: boolean }> = {
  player: { one: "giocatore", many: "giocatori", feminine: false },
  staff: { one: "membro dello staff", many: "membri dello staff", feminine: false },
  club: { one: "società", many: "società", feminine: true },
};

/** "237 giocatori", "1 membro dello staff", "12 società". */
const entityCount = (entity: Entity, count: number) =>
  `${format(count)} ${count === 1 ? nouns[entity].one : nouns[entity].many}`;

/** The ending of a masculine word after a count: "1 giocatore escluso", "3 giocatori esclusi". */
const masculine = (count: number) => (count === 1 ? "o" : "i");

/** The same for a feminine word: "1 modifica annullata", "3 modifiche annullate". */
const feminine = (count: number) => (count === 1 ? "a" : "e");

/** The ending of a word that agrees with what a list holds: "3 giocatori mostrati", "3 società mostrate". */
const agreeing = (entity: Entity, count: number) => (nouns[entity].feminine ? feminine(count) : masculine(count));

/** Squad statuses, by the codes contracts hold them as (see `en.ts`); named as the game's Italian text names them. */
const SQUAD_STATUSES: Partial<Record<number, string>> = {
  1: "Stella",
  2: "Giocatore importante",
  3: "Titolare fisso",
  4: "Elemento della rosa",
  5: "Riserva di lusso",
  7: "Giocatore marginale",
  9: "Riserva d'emergenza",
  10: "Potenziale campione",
  11: "Promessa",
  13: "Giovane",
  14: "Titolare della squadra B",
  15: "Portiere titolare",
  16: "Portiere di coppa",
  17: "Portiere per le coppe nazionali",
  20: "Riserva",
  21: "Riserva d'emergenza (portiere)",
  22: "In esubero",
};

/** The kinds of contract (see `en.ts`). */
const CONTRACT_TYPES: Partial<Record<number, string>> = {
  0: "Contratto part-time",
  1: "Contratto a tempo pieno",
  2: "Contratto dilettantistico",
  3: "Contratto giovanile",
  4: "Senza contratto",
  8: "Contratto senior",
  10: "Contratto senior a salario minimo",
  11: "Contratto senior",
};

/** The name of the field a failure names. */
const field = (key: string | undefined) => fieldName(it, key ?? "");

/** A day the commands name as "20280131", written out in the language's own way. */
const dayText = (value: string | undefined) => {
  const [y, m, d] = [Number(value?.slice(0, 4)), Number(value?.slice(4, 6)), Number(value?.slice(6, 8))];
  return new Date(y, m - 1, d).toLocaleDateString("it-IT", { day: "numeric", month: "long", year: "numeric" });
};

/** The noun of the kind of record a failure names, or "record" when it names none. */
const recordNoun = (entity: string | undefined) =>
  entity === "player" || entity === "staff" || entity === "club" ? nouns[entity].one : "record";

/** Whether that noun is feminine, as "società" is. */
const recordFeminine = (entity: string | undefined) =>
  entity === "player" || entity === "staff" || entity === "club" ? nouns[entity].feminine : false;

/** The reasons the Rust side gives for a field that cannot be changed some way. */
const UNSUPPORTED: Partial<Record<string, string>> = {
  "a date can only be set or moved by years": "una data si può solo impostare o spostare di anni",
  "only a date can be moved by years": "solo una data si può spostare di anni",
  "it is changed one person at a time": "si cambia una persona alla volta",
  "the new value is not one of the game's own records of that kind":
    "il nuovo valore non è uno dei record del gioco di quel tipo",
  "the in-game date is not known": "la data del gioco non è nota",
};

const reload = "ricarica i dati e riprova";

/** The lists of a club's staff, as `staff.noRoom` names them. */
const STAFF_DEPARTMENTS: Partial<Record<string, string>> = {
  medical: "dello staff medico",
  coaching: "dello staff tecnico",
  scouting: "degli osservatori",
};

/**
 * The kinds of contract clauses and bonuses, by the codes contracts hold them as (see `en.ts`); named as the game's
 * Italian contract screen names them where it has the kind.
 */
const CLAUSE_NAMES_IT: Partial<Record<number, string>> = {
  0: "Clausola di rescissione",
  1: "Rescissione in caso di retrocessione",
  2: "Rescissione per mancata promozione",
  3: "Aumento annuale di stipendio",
  4: "Aumento stipendio in caso di promozione",
  5: "Riduzione stipendio per retrocessione",
  6: "Rescissione per offerte di lavoro come staff",
  8: "Percentuale del valore della cessione",
  9: "Percentuale del guadagno della cessione",
  10: "Bonus per numero minimo di gol a stagione",
  11: "Proroga di un anno dopo presenze in campionato (ultima stagione)",
  12: "Clausola adeguamento all'ingaggio migliore",
  13: "Stipendio dopo un numero minimo di partite di campionato con la squadra",
  14: "Aumento di stipendio in caso di promozione in una serie maggiore",
  15: "Riduzione stipendio per retrocessione da una serie maggiore",
  16: "Clausola di rescissione (società straniere)",
  17: "Clausola di rescissione (società nazionali di serie superiore)",
  18: "Clausola di rescissione (società nazionali)",
  19: "Ingaggio dopo aver raggiunto il tetto di presenze in Nazionale",
  20: "Percentuale degli stipendi coperta dagli sponsor",
  21: "Percentuale dell'incasso dovuta al giocatore",
  22: "Opzione per il club di prolungare il contratto",
  23: "Rinuncia del club all'indennizzo per un ruolo da allenatore",
  25: "Proroga di un anno dopo presenze in campionato (promozione nell'ultima stagione)",
  26: "Proroga di un anno dopo presenze in campionato (salvezza nell'ultima stagione)",
  27: "Clausola di rescissione (società in UEFA Champions League)",
  28: "Clausola di contratto garantito MLS",
  29: "Prolungamento contratto dopo promozione",
  30: "Clausola rescissoria infortunio",
  31: "Clausola di rescissione (società in una competizione continentale)",
  32: "Premio presenza",
  33: "Bonus per gol segnato",
  34: "Bonus per porta inviolata",
  37: "Bonus presenza in Nazionale",
  38: "Bonus per presenza in panchina",
  39: "Bonus per gli assist",
  40: "Bonus per numero minimo di assist a stagione",
  41: "Bonus per numero minimo complessivo di gol e assist a stagione",
  54: "Non mostrata nel gioco (54)",
  55: "Rescissione in caso di retrocessione attivata",
  56: "Rescissione per mancata promozione attivata",
  58: "Non mostrata nel gioco (58)",
  63: "Non mostrata nel gioco (63)",
};

/** Players' traits (preferred moves), by their bit in the game's mask (see `en.ts`); the game's Italian names. */
const TRAIT_NAMES_IT: readonly (string | undefined)[] = [
  "Corre con la palla verso sinistra",
  "Corre con la palla verso destra",
  "Corre con la palla per vie centrali",
  "Entra nell'area avversaria",
  "Si muove negli spazi",
  "Va avanti appena possibile",
  "Fa passaggi corti e semplici",
  "Prova spesso il passaggio decisivo",
  "Tira dalla distanza",
  "Tira con potenza",
  "Tira piazzando la palla",
  "Calcia ad effetto",
  "Ama scartare il portiere",
  "Gioca sul filo del fuorigioco",
  "Usa l'esterno del piede",
  "Marca in maniera asfissiante l'avversario",
  "Cerca di infastidire gli avversari",
  "Si lamenta con l'arbitro",
  "Gioca spalle alla porta",
  "Torna a prendere il pallone",
  "Abile negli uno-due",
  "Ama fare i pallonetti al portiere",
  "Detta i tempi",
  "Tenta le rovesciate",
  "Cerca il passaggio più della conclusione personale",
  "Non gioca palloni in profondità",
  "Cerca di addormentare il gioco",
  "Allunga per superare l'avversario",
  "Mette la palla sul destro prima di dribblare",
  "Mette la palla sul sinistro prima di dribblare",
  "Gestisce il pallone",
  "Arriva tardi nell'area avversaria",
  "Rischia il possesso invece di spazzare",
  "Sta sempre in difesa",
  "Evita di usare il piede debole",
  "Prova finte e giocate per scartare l'avversario",
  "Prova le punizioni dalla lunga distanza",
  "Entra deciso nei contrasti",
  "Temporeggia nei contrasti",
  "Si accentra",
  "Gioca sulle fasce",
  "Chiede il sostegno dei tifosi",
  "Tenta i tiri di prima",
  "Prova i passaggi lunghi",
  "Ama ricevere la palla sui piedi",
  "Calcia le punizioni con potenza",
  "Ama continuare a scartare l'avversario",
  "Ama cambiare gioco sull'altra fascia",
  "Si ritirerà all'apice",
  "Giocherà a calcio finché possibile",
  "Sa sparare fucilate",
  "Corre spesso con la palla",
  "Corre raramente con la palla",
  "Cerca di migliorare il piede debole",
  "Punta di riferimento statica",
  "Usa rimesse lunghe per far partire il contropiede",
  "Non tira da lontano",
  "Si accentra dalla fascia sinistra palla al piede",
  "Si accentra dalla fascia destra palla al piede",
  "Cross anticipati",
  "Esce palla al piede dalla difesa",
  // Bits 61 and 62: the game shows no trait for them.
  undefined,
  undefined,
  "Gioca la palla con i piedi",
];

/** What a check is about, from the key a failure gives, with a capital. */
const checkName = (key: string | undefined) => {
  const name = (it.checks as Partial<Record<string, string>>)[key ?? ""] ?? key ?? "";
  return name.charAt(0).toUpperCase() + name.slice(1);
};

/** The name of a job code a failure gives, as `jobs` below has it. */
const jobName = (code: string | undefined) => (it.jobs as Partial<Record<number, string>>)[Number(code)] ?? code;

const errors: ErrorTexts = {
  "subs.notInLayout": () => "Le regole sulle sostituzioni non sono disponibili.",
  "subs.notOffered": () => "Questa regola sulle sostituzioni non è selezionabile.",
  "subs.noSettings": () => "Nessuna fase iniziata della competizione prevede regole sulle sostituzioni.",
  "team.nobodyInjured": () => "Nessuno in questa squadra è infortunato.",
  "development.targetDate": () => "Scegli una data successiva a quella del gioco.",
  "development.targetLow": (p) =>
    p.ability ? `Ha già un'abilità attuale di ${p.ability}: scegli un valore più alto.` : "Ha già questa abilità attuale.",
  "development.targetHigh": (p) =>
    p.potential ? `È sopra il suo potenziale di ${p.potential}.` : "È sopra il suo potenziale.",
  "development.targetFast": () => "Servirebbe più di +20 al mese: scegli una data più lontana o un obiettivo più basso.",
  "team.noCohesion": () =>
    "L'editor non riesce a leggere l'affiatamento di questa squadra: questa versione del gioco non è stata verificata, oppure nessuno dei suoi giocatori ha affiatamento con la società.",
  "boost.noDate": () =>
    "L'editor non riesce a leggere la data del gioco, quindi non sa quando finisce il giorno della partita.",
  "boost.noMatch": (p) =>
    p.next
      ? "Questa squadra oggi non gioca: il potenziamento vale solo per un giorno di partita. " +
        `La sua prossima partita è il ${dayText(p.next)}.`
      : "Questa squadra oggi non gioca: il potenziamento vale solo per un giorno di partita.",
  "boost.noFixtures": () =>
    "L'editor non riesce a leggere le partite in questa versione del gioco, quindi non sa quando c'è un giorno di partita.",
  "template.name": () => "Dai un nome al modello.",
  "template.empty": () => "Nessuna delle modifiche selezionate è un valore che un modello può contenere.",
  "template.mixed": () => "Un modello contiene valori di un solo tipo. Seleziona solo modifiche di giocatori, di staff o di club.",
  "template.full": () => "Non c'è posto per un altro modello. Eliminane prima uno.",
  "team.noTactics": () =>
    "L'editor non riesce a leggere quanto questa squadra conosce la sua tattica: questa versione del gioco non è stata verificata, oppure la squadra non gioca una tattica scelta da te.",
  "guard.unknownBuild": () =>
    "FMLibreEditor non è stato verificato con questa versione del gioco, quindi non vi scrive. «Modifica comunque», " +
    "nell'avviso in alto, attiva la modifica.",
  "guard.failed": (p) =>
    `${checkName(p.check)}: non hanno superato i controlli in questa versione del gioco, quindi FMLibreEditor non ` +
    "li cambia.",
  "guard.saveChanged": () =>
    "Il gioco ha caricato un salvataggio, o è tornato al menu principale, da quando FMLibreEditor lo ha letto, quindi " +
    "non cambia nulla finché non ricarichi i dati.",
  "edit.unknownField": (p) => `Qui non c'è nessun campo modificabile chiamato «${p.field}».`,
  "edit.outOfRange": (p) => `${p.value} non è un valore valido per ${field(p.field)}: accetta da ${p.min} a ${p.max}.`,
  "edit.notADate": (p) => `${p.value} non è una data valida per ${field(p.field)}.`,
  "edit.notAChoice": (p) => `${p.value} non è uno dei valori che ${field(p.field)} accetta.`,
  "edit.taken": (p) =>
    `Il numero di maglia ${p.value} è già occupato: lo indossa ${p.name ?? `il giocatore con UID ${p.uid}`}.`,
  "edit.unsupported": (p) => `${field(p.field)} non si può cambiare così: ${UNSUPPORTED[p.reason] ?? p.reason}.`,
  "edit.moved": (p) => `${recordFeminine(p.entity) ? "Questa" : "Questo"} ${recordNoun(p.entity)} si è spostat${recordFeminine(p.entity) ? "a" : "o"} ` +
    `nella memoria del gioco; ${reload}.`,
  "edit.noRecord": (p) =>
    `${field(p.field)} non si può cambiare qui: il suo record manca o non supera il controllo.`,
  "edit.unset": (p) => `${field(p.field)} non è impostato nel gioco, quindi non è stato toccato.`,
  "edit.implausible": (p) =>
    `${field(p.field)} vale ${p.value}, un valore che non può avere; per sicurezza non è stato toccato.`,
  "edit.notApplied": (p) => `${field(p.field)}: è stato scritto ${p.wrote}, ma rileggendolo vale ${p.read}.`,
  "edit.conflict": (p) =>
    `${field(p.field)} ora vale ${p.found}, non ${p.expected}: il gioco l'ha cambiato nel frattempo.`,
  "move.moved": () => `Il giocatore si è spostato nella memoria del gioco; ${reload}.`,
  "move.notAClub": () => "Questa società non ha una prima squadra in cui il giocatore possa entrare.",
  "move.freeAgent": () => "Il giocatore è svincolato: non ha una società da lasciare né con cui fare uno scambio.",
  "move.sameClub": () => "Il giocatore è già in questa società.",
  "move.onLoan": () =>
    "Il giocatore è in prestito: richiamalo prima o rendi definitivo il prestito, nella parte Prestito del suo profilo.",
  "move.bTeam": () =>
    "Gioca nella squadra B del suo club, che il gioco tratta come una società a sé. Organizza il trasferimento per il giorno dopo: lo farà il gioco stesso.",
  "move.notOnLoan": () => "Il giocatore non è in prestito.",
  "move.playerCoach": () =>
    "I giocatori-allenatori non si possono trasferire: lavorano anche come membri dello staff.",
  "move.unusualContract": () => "Il contratto del giocatore non è un normale contratto da giocatore.",
  "move.humanClub": () =>
    "Il giocatore è in una società gestita da un allenatore umano. In questa versione del gioco l'editor non trova ancora " +
    "le formazioni della società, quindi può lasciare la società solo dal gioco stesso.",
  "move.menAndWomen": () => "Una delle società è maschile e l'altra femminile.",
  "move.notListed": () => "Le liste della rosa non hanno il giocatore dove dovrebbero.",
  "move.noRoom": (p) =>
    `La lista della rosa della società non ha posto per un altro giocatore (ora ${p.players}) e l'editor non può ` +
    "ingrandirla su questo sistema.",
  "sign.noPool": () =>
    "L'editor non trova dove il gioco tiene i suoi contratti in questa versione, quindi non può darne uno a uno " +
    "svincolato.",
  "sign.poolFull": () =>
    "Il gioco non ha posto per un altro contratto finché non ne crea uno lui, come fa con il passare dei giorni: " +
    "continua di un giorno nel gioco e riprova.",
  "arrange.unknown": () => "L'editor non trova dove il gioco tiene i suoi trasferimenti in questa versione del gioco.",
  "arrange.underWay": () => "Il giocatore ha già uno spostamento concordato, o un'offerta ancora senza risposta.",
  "arrange.noMemory": () =>
    "L'editor non ha potuto prendere memoria nel gioco per questo: il sistema non gli ha lasciato eseguire al suo posto " +
    "le funzioni del gioco.",
  "arrange.made": () =>
    "Il gioco ha già fatto questo trasferimento, o ha cambiato ciò che la preparazione aveva scritto: non si può " +
    "annullare.",
  "sign.noModel": () =>
    "La società non ha in prima squadra nessun giocatore con un contratto normale su cui modellare quello nuovo.",
  "sign.noDate": () => "L'editor non riesce a leggere la data del gioco, da cui parte il nuovo contratto.",
  "loan.end": (p) => `Il prestito deve finire dopo il suo arrivo e non oltre il suo contratto: tra il ${dayText(p.earliest)} e il ${dayText(p.latest)}.`,
  "loan.noModel": () => "Il gioco non ha un prestito proprio in corso su cui modellare questo. Riprova dopo un giorno di gioco.",
  "move.sellOn": () => "Inserisci una percentuale da 1 a 50.",
  "move.sellOnLayout": () => "Questa versione del gioco non supporta la percentuale sulla prossima cessione.",
  "move.profitShare": () => "Inserisci una percentuale sul guadagno da 1 a 50.",
  "move.profitShareLayout": () => "Questa versione del gioco non supporta la quota sul guadagno della prossima cessione.",
  "move.bothShares": () => "Il gioco paga una sola percentuale sulla prossima cessione: indica quella sul totale o quella sul guadagno, non entrambe.",
  "move.outOfRange": (p) => `${p.value} non è un valore valido per ${field(p.field)}: accetta da ${p.min} a ${p.max}.`,
  "move.changed": () => `Il gioco ha cambiato quella memoria nel frattempo; ${reload}.`,
  "move.notApplied": () => "La memoria è stata scritta, ma rileggendola contiene altro.",
  "retirement.unknown": () => "L'editor non trova i ritiri previsti in questa versione del gioco.",
  "retirement.none": () =>
    "Il gioco non ha previsto il ritiro di questo giocatore, che vuole già continuare a giocare.",
  "clause.noContract": () => "Il giocatore non ha un contratto.",
  "clause.missing": () => `Questa clausola non è più nel contratto; ${reload}.`,
  "clause.notInClause": (p) =>
    `Questa clausola non ha ${p.field === "clause.amount" ? "un importo" : "una condizione"} da cambiare.`,
  "clause.same": () => "Il contratto ha già questo.",
  "clause.noRoom": () =>
    "La lista delle clausole del contratto non ha posto e l'editor non può ingrandirla; cambia invece una clausola.",
  "heal.notInjured": () => "Il giocatore non ha nessun infortunio da guarire.",
  "ban.notBanned": () => "Il giocatore non ha nessuna squalifica da revocare.",
  "relation.missing": () => `Quella nazionalità o formazione non è più nella lista del giocatore; ${reload}.`,
  "relation.noRoom": () =>
    "La lista del giocatore non ha posto e l'editor non può ingrandirla; cambia invece una delle sue voci.",
  "relation.target": () => "Non è una nazione né una società del gioco del tipo che questa voce accetta.",
  "relation.same": () => "Il giocatore ha già questo.",
  "relation.rule": (p) => `La regola dei cresciuti nel vivaio ${p.rule} non è tra quelle che l'editor scrive.`,
  "staff.you": () => "Sei tu, l'allenatore che controlli.",
  "staff.unemployed": () => "Questo membro dello staff non ha una società.",
  "staff.role": () =>
    "La società o una delle sue squadre punta direttamente a questo membro dello staff (come a un allenatore che è anche " +
    "il suo direttore sportivo, o a un presidente che guida la squadra); a spostarlo ci pensa il gioco stesso.",
  "staff.notListed": () => "Le liste dello staff della società non lo hanno dove dovrebbero.",
  "staff.noRoom": (p) =>
    `La lista ${STAFF_DEPARTMENTS[p.department] ?? `di ${p.department}`} della società non ha posto per nessun altro ` +
    `(ora ${p.staff}) e l'editor qui non può ingrandirla.`,
  "names.unknown": () =>
    "L'editor non trova dove il gioco tiene i nomi delle persone in questa versione, quindi non può cambiarli.",
  "names.noRoom": (p) =>
    `Al momento il gioco non ha posto per un altro nuovo ${({ first: "nome", last: "cognome", common: "nome comune" } as Record<string, string>)[p.table] ?? "nome"}. ` +
    "Ne fa da solo man mano che arrivano nuovi giocatori e staff; oppure salva la partita, ricarica il salvataggio e riprova.",
  "names.same": () => "È già questo il nome.",
  "names.bad": (p) =>
    `Un nome o un cognome non può essere vuoto, e nessun nome può iniziare o finire con uno spazio, contenere caratteri di controllo o superare ${p.max} byte.`,
  "stadium.none": () => "Non si riesce a leggere lo stadio in cui gioca la prima squadra della società.",
  "stadium.shared": (p) =>
    `${p.holders} elementi del gioco condividono questo nome; non si può cambiare solo per lo stadio.`,
  "stadium.nameLength": (p) =>
    `Il nuovo nome di questo stadio deve occupare da ${p.min} a ${p.max} byte per stare dove il gioco lo tiene; ` +
    `questo ne occupa ${p.bytes}.`,
  "stadium.badName": () =>
    "Il nome di uno stadio non può essere vuoto, iniziare o finire con uno spazio né contenere caratteri di controllo.",
  "staff.job": (p) => `L'editor non sposta ancora lo staff con il ruolo di ${jobName(p.job)} né assegna quel ruolo.`,
  "staff.directorTaken": (p) =>
    `La società ha già un direttore sportivo: ${p.name ?? "un'altra persona"}. Dai a questo membro dello staff un altro ` +
    `ruolo lì, oppure sposta prima ${p.name ?? "quella persona"}.`,
  "staff.team": () => "Scegli una squadra di questa società.",
  "staff.teamJob": () => "Questo ruolo è disponibile solo in prima squadra.",
  "staff.managerTaken": (p) =>
    `La squadra ha già un allenatore: ${p.name ?? "un'altra persona"}. Dai a questo membro dello staff un altro ruolo ` +
    `lì, oppure sposta prima ${p.name ?? "quella persona"}.`,
  "staff.yourClub": () =>
    "Questa società la gestisci tu. Dai a questo membro dello staff un altro ruolo lì: FMLibreEditor non prende mai il " +
    "tuo posto.",
  "staff.noJob": () => "Scegli il ruolo che avrà nella società.",
  "staff.noModel": (p) =>
    p.staff === "0"
      ? "Questa società non ha staff: il gioco non ne tiene nelle società dei campionati che non sono giocabili in questo " +
        "salvataggio."
      : "Nessuno dello staff di questa società ha un contratto completo suo su cui modellarne uno nuovo.",
  "squad.noTeam": () => `La società non ha quella squadra o non supera il controllo; ${reload}.`,
  "captain.notInTeam": () =>
    "Il giocatore non gioca in questa squadra; il capitano può essere solo uno dei giocatori della squadra stessa.",
  "captain.unchanged": () => "Il giocatore ha già quel ruolo.",
  "session.notRunning": () =>
    "Football Manager 27 non è in esecuzione. Avvia il gioco, carica un salvataggio e riprova.",
  "session.noSuchProcess": (p) => `Non c'è nessun ${p.exe ?? "fm.exe"} con il PID ${p.pid}.`,
  "session.severalRunning": (p) =>
    `Ci sono ${p.count} copie di ${p.exe ?? "fm.exe"} in esecuzione (${p.pids}); scegline una.`,
  "session.pluginNotLoaded": () =>
    "I dati del gioco non sono ancora stati caricati; attendi il menu principale e riprova.",
  "session.unsupportedEdition": (p) => `FM${p.edition} non è ancora supportato.`,
  "session.unknownEdition": () => "Non si riesce a capire quale Football Manager sia questo.",
  "session.playersNotFound": () =>
    "La lista dei giocatori non è stata trovata; carica un salvataggio (il menu principale non basta) e riprova.",
  "memory.win32": (p) => `Windows ha rifiutato un'operazione (${p.operation}, errore ${p.code}).`,
  "memory.read": (p) => `Non è stato possibile leggere la memoria del gioco (errore di sistema ${p.code}).`,
  "memory.write": (p) => `Non è stato possibile scrivere nella memoria del gioco (errore di sistema ${p.code}).`,
  "memory.readOnly": () => "Il gioco è stato aperto in sola lettura; Windows non ha permesso di scrivere.",
  "memory.notWritable": () =>
    "Quell'indirizzo non è nella memoria dati modificabile del gioco, quindi non è stato scritto.",
  "memory.invalidPe": () => "Non è stato possibile leggere il modulo del gioco.",
  "memory.invalidMachO": () => "Non è stato possibile leggere il modulo del gioco.",
  "memory.mach": (p) => `macOS ha rifiutato un'operazione (${p.operation}, errore ${p.code}).`,
  "memory.posix": (p) => `macOS ha rifiutato un'operazione (${p.operation}, errno ${p.code}).`,
  "memory.noBridge": () =>
    "macOS non lascia entrare FMLibreEditor nel gioco: il gioco è stato avviato senza il bridge di FMLibreEditor. " +
    "Installa il bridge, poi avvia di nuovo il gioco da Steam.",
  "memory.bridge": (p) => `Il bridge di FMLibreEditor nel gioco non ha consegnato la memoria (${p.reason}).`,
  "scout.noClub": () => "In questo salvataggio non gestisci nessuna società, quindi non c'è nessuno per cui osservare.",
  "scout.noTactic": (p) => `Non è stato possibile leggere dal gioco la tattica di ${p.club}.`,
  "scout.notPlaced": () => "Il giocatore non occupa nessuna posizione della tattica.",
  "scouting.noTactic": () => "Il gioco non ha una tattica per questa squadra.",
  "scout.unknownRole": (p) => `L'editor non conosce il ruolo ${p.role}.`,
  "setup.steamRunning": () =>
    "Steam è aperto, quindi le opzioni di avvio di FM27 non sono state toccate; il bridge in sé è installato. Chiudi " +
    "Steam e riprova, oppure inserisci tu l'opzione di avvio in Steam.",
  "setup.noSteamAccount": () =>
    "Non è stato trovato nessun account Steam su questo Mac; apri Steam e accedi almeno una volta.",
  "setup.noLibrary": (p) => `Nell'app manca un file del bridge: ${p.path}`,
  "setup.unknownConfig": (p) => `${p.path} non ha un formato che FMLibreEditor conosca, quindi non è stato toccato.`,
  "setup.io": (p) => `${p.path}: ${p.error}`,
  "app.internal": () => "Si è verificato un errore imprevisto nell'app.",
  "app.notConnected": () => "Non c'è connessione con il gioco.",
  "app.notFound": (p) =>
    `Nelle liste non c'è ${recordFeminine(p.entity) ? "nessuna" : "nessun"} ${recordNoun(p.entity)} con l'ID ${p.uid}; ricarica i dati.`,
  "app.dataChanged": () => `Questi dati sono cambiati nel gioco; ${reload}.`,
  "app.noChange": (p) => `La modifica ${p.id} non esiste.`,
  "app.alreadyUndone": () => "Questa modifica è già stata annullata.",
  "app.historyOnly": () => "Questa modifica è stata fatta prima dell'ultima connessione dell'app e per annullarla serviva la memoria del gioco com'era allora: rimettila a mano.",
  "app.history": (p) => `Impossibile cancellare la cronologia: ${p.reason}`,
  "export.failed": (p) => `Non è stato possibile scrivere il file: ${p.reason}`,
  "export.notAllowed": (p) =>
    `FMLibreEditor non può scrivere in ${p.folder}. Se macOS ha chiesto se può usare la tua cartella Documenti, ` +
    "consentilo in Impostazioni di Sistema › Privacy e sicurezza › File e cartelle, poi esporta di nuovo.",
  "export.noFolder": () => "Non c'è nessuna cartella in cui esportare.",
  "export.notExported": () => "Questo non è un file esportato da FMLibreEditor.",
  "export.openFailed": (p) => `Non è stato possibile aprirlo: ${p.reason}`,
  "mass.noOperations": () => "Scegli almeno un campo da cambiare.",
  "mass.tooMany": (p) =>
    `Ci sono ${p.count} risultati. Per una modifica multipla, restringi la ricerca o i filtri a ${p.limit} al massimo.`,
  "recipe.tooOld": (p) =>
    `Il giocatore ha ${p.age} anni: questa ricetta è per giocatori di ${p.oldest} anni o meno.`,
  "recipe.ageUnknown": () => "L'età del giocatore non è nota, e questa ricetta dipende da essa.",
  "recipe.outOfDate": () => "Questa anteprima non è più aggiornata. Apri di nuovo la ricetta.",
  "mass.outOfDate": () => "Questa anteprima non è più aggiornata. Genera di nuovo l'anteprima della modifica multipla.",
};

export const it: Strings = {
  attributes: {
    // Tecnica
    corners: "Calci d'angolo",
    crossing: "Cross",
    dribbling: "Dribbling",
    finishing: "Finalizzazione",
    first_touch: "Controllo di palla",
    free_kicks: "Calci di punizione",
    heading: "Colpi di testa",
    long_shots: "Tiri da fuori",
    long_throws: "Rimesse lunghe",
    marking: "Marcatura",
    passing: "Passaggi",
    penalty_taking: "Rigori",
    tackling: "Contrasti",
    technique: "Tecnica",
    // Psicologia
    aggression: "Aggressività",
    anticipation: "Intuito",
    bravery: "Coraggio",
    composure: "Freddezza",
    concentration: "Concentrazione",
    decisions: "Decisioni",
    determination: "Determinazione",
    flair: "Fantasia",
    leadership: "Carisma",
    off_the_ball: "Senza palla",
    positioning: "Piazzamento",
    teamwork: "Gioco di squadra",
    vision: "Visione di gioco",
    work_rate: "Impegno",
    // Fisico
    acceleration: "Accelerazione",
    agility: "Agilità",
    balance: "Equilibrio",
    jumping_reach: "Massima elevazione",
    natural_fitness: "Integrità fisica",
    pace: "Velocità",
    stamina: "Resistenza",
    strength: "Forza",
    // Parate (il controllo di palla e i passaggi sono quelli della Tecnica)
    aerial_reach: "Palle alte",
    command_of_area: "Autorità in area",
    communication: "Comunicazione",
    eccentricity: "Eccentricità",
    handling: "Presa",
    kicking: "Rinvii",
    one_on_ones: "Uno contro uno",
    punching: "Respinte di pugno (tendenza)",
    reflexes: "Riflessi",
    rushing_out: "Uscite (tendenza)",
    throwing: "Lancio lungo",
    // Nascosti
    consistency: "Continuità",
    dirtiness: "Fallosità",
    important_matches: "Partite importanti",
    injury_proneness: "Propensione agli infortuni",
    versatility: "Versatilità",
    // Piedi
    left_foot: "Piede sinistro",
    right_foot: "Piede destro",
  },

  staffAttributes: {
    // Allenamento
    attacking: "Attacco",
    defending: "Difesa",
    fitness: "Condizione fisica",
    goalkeeping: "Portieri",
    possession: "Possesso",
    set_pieces: "Calci piazzati",
    tactical: "Tattica",
    technical: "Tecnica",
    working_with_youngsters: "Lavoro con i giovani",
    // Psicologia
    authority: "Autorità",
    determination: "Determinazione",
    motivating: "Motivazione",
    people_management: "Gestione del personale",
    // Conoscenze
    data_analysis: "Analisi dei dati",
    judging_ability: "Giudizio abilità",
    judging_potential: "Giudizio potenziale",
    judging_staff: "Giudizio dell'abilità dello staff",
    negotiating: "Negoziazione",
    tactical_knowledge: "Conoscenze tattiche",
    // Area medica
    physiotherapy: "Fisioterapia",
    sports_science: "Medicina sportiva",
  },

  personality: {
    adaptability: "Adattabilità",
    ambition: "Ambizione",
    loyalty: "Lealtà",
    pressure: "Pressione",
    professionalism: "Professionalità",
    sportsmanship: "Sportività",
    temperament: "Temperamento",
    controversy: "Controversia",
  },

  personalityTypes: {
    modelCitizen: "Cittadino modello",
    perfectionist: "Perfezionista",
    temperamental: "Imprevedibile",
    bornLeader: "Leader nato",
    charismaticLeader: "Leader carismatico",
    leader: "Leader",
    modelProfessional: "Professionista modello",
    professional: "Professionale",
    slack: "Molle",
    casual: "Disinvolto",
    driven: "Motivato",
    mercenary: "Mercenario",
    fickle: "Incostante",
    veryAmbitious: "Molto ambizioso",
    ambitious: "Ambizioso",
    determined: "Determinato",
    unambitious: "Senza ambizioni",
    unsporting: "Antisportivo",
    realist: "Realista",
    honest: "Onesto",
    sporting: "Sportivo",
    easilyDiscouraged: "Facilmente demoralizzabile",
    lowDetermination: "Poca determinazione",
    devoted: "Gioca col cuore",
    veryLoyal: "Molto leale",
    loyal: "Leale",
    spineless: "Senza grinta",
    lowSelfBelief: "Poca fiducia in sé stesso",
    ironWilled: "Tenace e determinato",
    resilient: "Forte",
    lightHearted: "Spensierato",
    spirited: "Energico",
    resolute: "Risoluto",
    jovial: "Gioviale",
    fairlyDetermined: "Abbastanza determinato",
    fairlyProfessional: "Abbastanza professionale",
    fairlyAmbitious: "Abbastanza ambizioso",
    fairlyLoyal: "Abbastanza leale",
    fairlySporting: "Abbastanza sportivo",
    balanced: "Equilibrato",
  },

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
    training: "Allenamento",
    youth_facilities: "Strutture giovanili",
    youth_coaching: "Allenamento giovanili",
    youth_recruitment: "Ricerca dei giovani",
    corporate: "Aziendali",
  },

  supporterTraits: {
    loyalty: "Lealtà",
    passion: "Passione",
    patience: "Pazienza",
    affluence: "Affluenza",
    temperament: "Temperamento",
    expectations: "Aspettative",
  },

  supporterMix: {
    hardcore: "Sfegatati",
    core: "Appassionati",
    family: "Famiglia",
    fair_weather: "Occasionali",
    corporate: "Investitori",
    casual: "Casuali",
  },

  jobs: {
    1: "Giocatore",
    2: "Preparatore",
    4: "Presidente",
    6: "Dirigente",
    10: "Direttore sportivo",
    12: "Fisioterapista",
    14: "Osservatore",
    16: "Allenatore",
    20: "Allenatore in seconda",
    22: "Preparatore dei calci piazzati",
    26: "Preparatore atletico",
    34: "Allenatore dei portieri",
    // Named as the game's Italian text names them.
    38: "Capo medico",
    40: "Responsabile recupero infortunati",
    44: "Capo osservatore",
    46: "Medico sociale",
    48: "Preparatore recupero infortunati",
    50: "Capo fisioterapista",
    58: "Analista del reclutamento",
    60: "Analista delle performance",
    62: "Capo analista delle performance",
    64: "Responsabile settore giovanile",
    66: "Proprietario",
    70: "Presidente della società",
    86: "Gestore prestiti",
    88: "Direttore tecnico",
  },

  fields: {
    current_ability: "Abilità attuale",
    potential_ability: "Abilità potenziale",
    height: "Altezza (cm)",
    date_of_birth: "Data di nascita",
    asking_price: "Prezzo richiesto",
    nation: "Nazionalità",
    city_of_birth: "Città di nascita",
    "reputation.home": "Reputazione casalinga",
    "reputation.current": "Reputazione attuale",
    "reputation.world": "Reputazione mondiale",
    "international.caps": "Presenze in Nazionale",
    "international.goals": "Gol in Nazionale",
    "international.u21_caps": "Presenze U21",
    "international.u21_goals": "Gol U21",
    condition: "Energia",
    match_sharpness: "Forma partita",
    jadedness: "Stanchezza",
    morale: "Morale",
    "contract.wage": "Stipendio settimanale",
    wageShare: "quota di stipendio",
    monthlyFee: "canone mensile",
    optionFee: "opzione d'acquisto",
    "contract.loyalty_bonus": "Bonus fedeltà settimanale",
    "contract.happiness": "Felicità",
    "contract.playing_time_happiness": "Felicità per il minutaggio",
    "contract.unhappiness": "Motivi di scontento",
    "contract.expires": "Scadenza contratto",
    "contract.squad_number": "Numero di maglia",
    "contract.squad_status": "Stato in rosa",
    "contract.transfer_listed": "In lista trasferimenti",
    "contract.loan_listed": "In lista prestiti",
    unsackable: "Non licenziabile",
    "loan.expires": "Fine del prestito",
    "loan.option_fee": "Diritto di riscatto",
    "contract.job": "Ruolo",
    "tie.nationality": "Seconda nazionalità",
    "tie.trainedInNation": "Vivaio nazionale",
    "tie.trainedAtClub": "Vivaio del club",
    "tie.workPermit": "Senza permesso di lavoro in",
    club: "Società",
    injuries: "Infortuni",
    cohesion: "Affiatamento",
    tactics: "Familiarità tattica",
    bans: "Squalifiche",
    retirement: "Ritiro",
    clause: "Clausola del contratto",
    "clause.amount": "Importo della clausola",
    "clause.condition": "Condizione della clausola",
    captain: "Capitano",
    vice_captain: "Vice capitano",
    reputation: "Reputazione",
    "facilities.training": "Strutture di allenamento",
    "facilities.youth_facilities": "Strutture giovanili",
    "facilities.youth_coaching": "Allenamento giovanili",
    "facilities.youth_recruitment": "Ricerca dei giovani",
    "facilities.corporate": "Strutture aziendali",
    youth_rating: "Valutazione giovanile",
    game_importance: "Importanza del calcio",
    fa_financial_power: "Potenza finanziaria della federazione",
    fa_patience: "Pazienza della federazione",
    attendance: "Spettatori",
    min_attendance: "Spettatori minimi",
    max_attendance: "Spettatori massimi",
    economic_factor: "Fattore economico",
    state_of_development: "Stato di sviluppo",
    "finance.balance": "Saldo",
    "finance.transfer_budget": "Budget trasferimenti",
    "finance.wage_budget": "Budget stipendi (spesa)",
    "finance.total_wage_budget": "Budget stipendi complessivo",
    "stadium.capacity": "Capienza dello stadio",
    "stadium.name": "Nome dello stadio",
    "name.first": "Nome",
    "name.last": "Cognome",
    "name.common": "Nome comune",
    "name.full": "Nome completo",
    "stadium.seating": "Posti a sedere",
    "stadium.used": "Capienza utilizzata",
    "stadium.expansion": "Capienza massima ampliabile",
    "prize.win": "Premio del campionato per la vittoria",
    "prize.draw": "Premio del campionato per il pareggio",
    "prize.loss": "Premio del campionato per la sconfitta",
  },

  profile: {
    close: "Chiudi profilo",
    addFavourite: "Aggiungi ai preferiti",
    removeFavourite: "Rimuovi dai preferiti",
    loading: "Caricamento del profilo…",
    resize: "Ridimensiona il pannello del profilo",
    resizeHint: "Trascina per allargare o restringere il pannello; fai doppio clic per riportarlo com'era",
    none: "—",

    // Intestazione
    freeAgent: "Svincolato",
    born: "Nato il",
    height: (cm) => `${cm} cm`,
    heightUnit: "cm",
    uid: "UID",
    currentAbility: "Abilità attuale",
    currentAbilityShort: "AA",
    potentialAbility: "Abilità potenziale",
    potentialAbilityShort: "AP",
    potentialRange: "Potenziale impostato come intervallo",
    recommendedAbility: "Consigliata",
    recommendedAbilityTip: "L'AA che mantiene questi attributi. Il gioco riporta gli attributi verso l'AA.",
    abilityOverMost: (fitted: number) => `Gli attributi valgono ${fitted}`,
    abilityOverMostTip: (most: number) => `L'AA arriva fino a ${most}.`,
    abilityAbovePotential: "Sopra l'AP",

    // Attributi
    technical: "Tecnica",
    goalkeeping: "Parate",
    mental: "Psicologia",
    physical: "Fisico",
    hidden: "Nascosti",
    feet: "Piedi",
    personality: "Personalità",
    personalityType: "La personalità che il gioco dà a questi valori",
    raw: (raw, scale = 100) => `valore interno ${raw} / ${scale}`,
    lowerIsBetter: "più è basso, meglio è",
    age: (age) => `${age} anni`,

    // Ruoli
    positions: "Ruoli",
    positionsSummary: (best) => `Valutazioni per ruolo: ${best}`,
    positionRatings: "Valutazioni per ruolo",
    positionTiers: {
      natural: "Naturale",
      accomplished: "Abile",
      competent: "Competente",
      unconvincing: "Poco convincente",
      ineffective: "Fuori ruolo",
    },
    positionTooltip: (position, rating, tier) => `${position} · ${rating} · ${tier}`,

    // Contratto
    contract: "Contratto",
    wage: {
      weekly: "Stipendio settimanale",
      monthly: "Stipendio mensile",
      yearly: "Stipendio annuale",
    },
    wageNote: (converted, scaled) =>
      converted && scaled
        ? "il gioco tiene le sterline a settimana; mostrato al tasso di cambio di FM e su 52 settimane all'anno"
        : converted
          ? "il gioco tiene le sterline; mostrato al tasso di cambio di FM"
          : scaled
            ? "il gioco tiene le sterline a settimana; mostrato su 52 settimane all'anno"
            : "il gioco tiene le sterline a settimana; puoi scegliere valuta e periodo nelle impostazioni",
    signed: "Firmato",
    expires: "Scadenza",
    joined: "Arrivo",
    extendContract: (years: number) => `Prolunga di ${years} anni`,
    extendingContract: "In corso…",
    extendContractTitle: (years: number, until: string) => `Il contratto dura ${years} anni in più, fino al ${until}`,
    squadStatus: "Stato in rosa",
    squadStatusName: (status) => SQUAD_STATUSES[status] ?? `Stato ${status}`,
    contractType: "Tipo di contratto",
    contractTypeName: (code) => CONTRACT_TYPES[code] ?? `Tipo ${code}`,
    squadNumber: "Numero di maglia",
    transferListed: "In lista trasferimenti",
    loanListed: "In lista prestiti",

    // Carriera
    career: "Carriera",
    internationalCaps: "Presenze in Nazionale",
    internationalGoals: "Gol in Nazionale",
    u21Caps: "Presenze U21",
    u21Goals: "Gol U21",
    askingPrice: "Prezzo richiesto",
    notSet: "Non impostato",
    reputation: "Reputazione",
    reputationHome: "Casalinga",
    reputationCurrent: "Attuale",
    reputationWorld: "Mondiale",
    retirement: "Ritiro",
    retires: "Pensa di ritirarsi",
    noRetirement: "Il gioco non ha previsto il suo ritiro",
    keepPlaying: "Evita il ritiro",
    keepingPlaying: "In corso…",
    keepWorkingTitle: "Annulla il suo ritiro previsto. Il gioco può prevederne un altro più avanti.",
    keepPlayingTitle: "Annulla il suo ritiro previsto e gli dà la caratteristica «Giocherà a calcio finché possibile»",

    // Area medica
    morale: (value) => `${value} / 20`,
    traits: "Caratteristiche",
    noTraits: "Nessuna caratteristica",
    traitName: (bit) => TRAIT_NAMES_IT[bit] ?? `Caratteristica ${bit}`,
    unhappiness: "Scontento",
    noUnhappiness: "Niente lo rende scontento",
    removeUnhappiness: "Rimuovi tutto",
    removingUnhappiness: "Rimozione…",
    removeUnhappinessTitle: "Toglie dalla sua lista ogni motivo di scontento",
    removeUnhappinessFollows:
      "I motivi dei compagni su di lui finiscono quando il gioco va avanti: premi Continua nel gioco",
    concernSince: (date) => `dal ${date}`,
    concernAbout: (name) => `riguarda ${name}`,
    concernKind: (kind) => (kind === 1 ? "Preoccupato" : kind === 2 ? "Interno" : `Tipo ${kind}`),
    concernMotive: (concern: Concern) => reasonText(REASONS_IT, concern) ?? `Motivo ${concern.motive}`,
    clauses: "Bonus e clausole",
    noClauses: "Nessun bonus o clausola",
    loyaltyBonus: "Bonus fedeltà",
    happiness: "Felicità",
    playingTimeHappiness: "Felicità per il minutaggio",
    moodTitle: "Come lo mostra FMRTE, da -100 a 100; il gioco lo mostra a parole",
    clauseName: (kind) => CLAUSE_NAMES_IT[kind] ?? `Clausola ${kind}`,
    loan: "Prestito",
    loanAt: "In prestito presso",
    loanParent: "Di proprietà di",
    loanFrom: "Dal",
    loanUntil: "Fino al",
    loanNumber: "Numero lì",
    recall: "Richiama dal prestito",
    recallTitle: "Lo riporta oggi alla sua società; prima chiede conferma",
    recallAgain: "Richiama di nuovo",
    makePermanent: "Rendi definitivo",
    makePermanentTitle:
      "Lo tiene nella società in cui è in prestito, sotto contratto con quella; prima chiede conferma",
    recalledWaiting: "Richiamato · rientro in attesa",
    endsTodayWaiting: "Finisce oggi · rientro in attesa",
    pendingTitle:
      (parent) => `Il prestito finisce oggi: continua di un giorno nel gioco e tornerà alla sua società, ${parent}`,
    endPassed: (date) =>
      `Il prestito doveva finire il ${date}, ma il gioco non l'ha riportato indietro. Richiamalo di nuovo, poi ` +
      "continua di un giorno.",
    loanCanRecall: "Richiamabile",
    loanCanRecallTitle:
      "Se la sua società può richiamarlo nel gioco. Richiama dal prestito, qui, funziona in entrambi i casi",
    loanCanTerminate: "Può finire in anticipo",
    loanCupMatches: "Gioca le partite di coppa",
    loanAgainstClub: "Gioca contro la sua società",
    loanOptionFee: "Diritto di riscatto",
    loanOptionFeeTitle: "La cifra con cui la società in cui è in prestito può tesserarlo a titolo definitivo",
    loanMonthlyFee: "Rata mensile se gioca",
    loanMonthlyFeeTitle: "Quanto la società in cui è in prestito paga alla sua società per ogni mese in cui gioca",
    loanUnusedFee: "Rata mensile se non gioca",
    loanUnusedFeeTitle: "Quanto la società in cui è in prestito paga alla sua società per ogni mese in cui non viene impiegato",
    clauseCondition: (kind, value) => {
      switch (kind) {
        case 10:
          return value === 1 ? "1 gol" : `${format(value)} gol`;
        case 40:
          return value === 1 ? "1 assist" : `${format(value)} assist`;
        case 41:
          return `${format(value)} tra gol e assist`;
        case 19:
          return value === 1 ? "1 presenza in Nazionale" : `${format(value)} presenze in Nazionale`;
        case 11:
        case 13:
        case 25:
        case 26:
          return value === 1 ? "1 partita di campionato" : `${format(value)} partite di campionato`;
        case 22:
        case 29:
          return value === 1 ? "1 anno" : `${format(value)} anni`;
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
    clauseExpires: (date) => `scade il ${date}`,
    clauseExpiresAfter: (days) =>
      days === 1 ? "scade 1 giorno dopo la firma" : `scade ${format(days)} giorni dopo la firma`,
    clauseProfitShare: (percent, amount) => `${percent} del guadagno oltre ${amount}`,
    clauseWage: {
      weekly: (amount) => `${amount} a settimana`,
      monthly: (amount) => `${amount} al mese`,
      yearly: (amount) => `${amount} all'anno`,
    },
    saleShareTitle: (club) => `Spetta a ${club} al suo prossimo trasferimento`,
    moraleTitle:
      "La felicità complessiva nel gioco: soddisfatto a 10, abbastanza felice a 11, estremamente felice a 15 e 20",
    jadednessTitle:
      "Quanto è logorato dalle partite: -500 è del tutto riposato e, più è alto, più ha bisogno di riposo",
    noInjuries: "Nessun infortunio",
    unknownInjury: "Infortunio sconosciuto",
    injuryStarted: (date) => `Dal ${date}`,
    injuryBack: (dates) => `Rientro previsto: ${dates}`,
    heal: "Guarisci",
    healTitle: "Guarisce ogni infortunio di questo giocatore nel gioco",
    noBans: "Nessuna squalifica",
    banMatches: (matches) => (matches === 1 ? "1 giornata" : `${format(matches)} giornate`),
    banStarted: (date) => `Dal ${date}`,
    liftBans: "Revoca",
    liftBansTitle: "Revoca ogni squalifica di questo giocatore nel gioco",

    // Sopra gli attributi, mentre il profilo si legge
    maxAttributes: "Attributi al massimo",
    maxAttributesTitle: "Porta ogni attributo al suo meglio: 20, e 1 per propensione agli infortuni e fallosità",
    maxAttributesDone: (count) =>
      count === 0
        ? "Ogni attributo è già al suo meglio"
        : `${changes(count)} scritt${feminine(count)}`,
    maxAttributesUndone: (count) =>
      count === 0 ? "Non è stato annullato nulla" : `${changes(count)} annullat${feminine(count)}`,
    undoMax: "Ripristina",
    undoMaxTitle: "Riscrive nel gioco i suoi attributi di prima",
    freezeAttributes: "Congela gli attributi",
    freezeAttributesNote:
      "I suoi attributi non peggiorano finché l'app è aperta e connessa; i miglioramenti contano lo stesso",
    maxStaffAttributesTitle: "Porta ogni attributo di questo membro dello staff al suo meglio: 20",
    undoMaxStaffTitle: "Riscrive nel gioco gli attributi di prima",
    freezeStaffAttributesNote:
      "I suoi attributi non peggiorano finché l'app è aperta e connessa; i miglioramenti contano lo stesso",
    freezeFitness: "Congela energia e forma",
    freezeFitnessNote:
      "La sua energia e la sua forma partita non calano finché l'app è aperta e connessa; i guadagni contano lo stesso",
    freezePositions: "Congela",
    freezePositionsInfo: "Cosa fa il congelamento dei ruoli?",
    freezePositionsNote:
      "Finché l'app è aperta e connessa, le sue valutazioni per ruolo restano come sono: non impara un nuovo ruolo e " +
      "le sue valutazioni non salgono né scendono. L'app se lo ricorda per questo salvataggio.",

    // Staff
    you: "Tu",
    youTitle: "L'allenatore che controlli in questo salvataggio",
    unsackableTitle: "«Nessun licenziamento» del gioco: non verrai mai esonerato.",
    id: "ID",
    job: "Ruolo",
    changeJob: "Cambia ruolo",
    changeJobTitle: "Dà a questo membro dello staff un altro ruolo nella sua società, nel gioco",
    staffTeam: "Squadra",
    newJob: "Nuovo ruolo",
    applyJob: "Applica",
    cancelJob: "Annulla",
    unemployed: "Disoccupato",
    coaching: "Allenamento",
    knowledge: "Conoscenze",
    medical: "Area medica",
    playerCoach: (job) => `${job} (giocatore-allenatore)`,
    unknownJob: (code) => `Ruolo ${code}`,
  },

  playerList: {
    nav: "Giocatori",
    count: (total) => `${format(total)} giocatori`,
    search: "Cerca giocatori per nome o UID",
    summary: (total, sorted) => {
      const count = `${format(total)} giocatori`;
      return sorted === null
        ? `${count} · ordinati per abilità attuale`
        : `${count} · ordinati per ${sorted.by}, in ordine ${sorted.ascending ? "crescente" : "decrescente"}`;
    },
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "Nessun giocatore corrisponde a questi filtri." : "Nessun giocatore trovato.";
      }
      return filtered
        ? `Nessun giocatore corrisponde a «${query}» con questi filtri.`
        : `Nessun giocatore corrisponde a «${query}».`;
    },
    columns: {
      name: "Nome",
      age: "Età",
      positions: "Ruoli",
      nation: "Nazione",
      club: "Società",
      contractExpires: "Contratto",
      born: "Nato il",
      currentAbility: "AA",
      potentialAbility: "AP",
      value: "Valore",
      uid: "UID",
    },
    sortBy: (by) => `Ordina per ${by}`,
    sortNames: {
      currentAbility: "abilità attuale",
      potentialAbility: "abilità potenziale",
      age: "età",
      name: "nome",
      nation: "nazione",
      club: "società",
      contractExpires: "scadenza del contratto",
      value: "valore",
    },
    notForSale: "Non in vendita",
    filters: {
      toggle: "Filtri",
      toggleActive: (count) => `Filtri, ${count} attiv${masculine(count)}`,
      nationSecondary: "Considera anche la seconda nazionalità",
      nationSecondaryActive: "Seconda nazionalità inclusa",
      more: "Altri filtri",
      fewer: "Meno filtri",
      chips: "Filtri attivi",
      removeChip: (label) => `Rimuovi il filtro: ${label}`,
      chipValue: (label, value) => `${label}: ${value}`,
      noMatch: "Nessuna corrispondenza",
      clear: "Azzera",
      any: "Qualsiasi",
      position: "Ruolo",
      show: "Mostra",
      everyone: "Tutti",
      favourites: "Preferiti",
      recent: "Aperti di recente",
      gender: "Sesso",
      men: "Uomini",
      women: "Donne",
      age: "Età",
      minAge: "Età minima",
      maxAge: "Età massima",
      minPlaceholder: "Min",
      maxPlaceholder: "Max",
      currentAbility: "AA",
      currentAbilityTitle: "Abilità attuale",
      potentialAbility: "AP",
      potentialAbilityTitle: "Abilità potenziale",
      height: "Altezza",
      minHeight: "Altezza minima",
      maxHeight: "Altezza massima",
      wage: "Stipendio",
      homegrownNation: "Vivaio nazionale",
      homegrownClub: "Vivaio del club",
      hideOwnClub: "Nascondi il mio club",
      strongFoot: "Piede preferito",
      footLeft: "Sinistro",
      footRight: "Destro",
      injured: "Infortunato",
      injuredOnly: "Solo infortunati",
      notInjuredOnly: "Solo non infortunati",
      banned: "Squalificato",
      bannedOnly: "Solo squalificati",
      notBannedOnly: "Solo non squalificati",
      traits: "Caratteristiche",
      traitsTitle: "Azioni preferite: giocatori con almeno una di quelle scelte",
      traitsPick: "Caratteristica",
      traitsAdd: "Aggiungi caratteristica",
      traitsRemove: (name: string) => (name ? `Rimuovi ${name}` : "Rimuovi questa riga"),
      nation: "Nazione",
      club: "Società",
      freeAgentsOnly: "Solo svincolati",
      contractEndsBy: "Contratto in scadenza entro",
      transferListedOnly: "Solo in lista trasferimenti",
      loanListedOnly: "Solo in lista prestiti",
      newgens: "Giocatori generati",
      newgensTitle: "Giocatori creati dal gioco stesso",
      newgensOnly: "Solo loro",
      newgensExcluded: "Esclusi",
      attributes: {
        heading: "Attributi",
        attribute: "Attributo",
        pick: "Scegli un attributo",
        min: (name) => (name ? `${name}: minimo` : "Minimo"),
        max: (name) => (name ? `${name}: massimo` : "Massimo"),
        add: "Aggiungi attributo",
        remove: (name) => (name ? `Rimuovi ${name}` : "Rimuovi questa riga"),
      },
      saved: {
        save: "Salva",
        saveTitle: "Salva con un nome i filtri e l'ordinamento in uso",
        name: "Nome del filtro salvato",
        namePlaceholder: "Nome del filtro",
        ok: "OK",
        cancel: "Annulla",
        select: "Filtri salvati",
        delete: "Elimina",
        deleteTitle: (name) => `Elimina il filtro salvato: ${name}`,
        replaceQuestion: (name) => `Esiste già un filtro salvato con il nome «${name}». Vuoi sostituirlo?`,
        replace: "Sostituisci",
        full: (max) =>
          `Si possono salvare fino a ${max} filtri. Eliminane prima uno, oppure usa il nome di un filtro salvato per ` +
          "sostituirlo.",
        readyGroup: "Predefiniti",
        savedGroup: "Salvati",
      },
      ready: {
        wonderkids: "Wonderkid",
      },
    },
  },

  staffList: {
    nav: "Staff",
    count: (total) => `${format(total)} membri dello staff`,
    search: "Cerca lo staff per nome o ID",
    summary: (total, sorted) => {
      const count = `${format(total)} membri dello staff`;
      return sorted === null
        ? `${count} · ordinati per abilità attuale`
        : `${count} · ordinati per ${sorted.by}, in ordine ${sorted.ascending ? "crescente" : "decrescente"}`;
    },
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "Nessun membro dello staff corrisponde a questi filtri." : "Nessun membro dello staff trovato.";
      }
      return filtered
        ? `Nessun membro dello staff corrisponde a «${query}» con questi filtri.`
        : `Nessun membro dello staff corrisponde a «${query}».`;
    },
    columns: {
      name: "Nome",
      age: "Età",
      job: "Ruolo",
      club: "Società",
      nation: "Nazione",
      born: "Nato il",
      currentAbility: "AA",
      potentialAbility: "AP",
      id: "ID",
    },
    sortBy: (by) => `Ordina per ${by}`,
    sortNames: {
      currentAbility: "abilità attuale",
      potentialAbility: "abilità potenziale",
      age: "età",
      name: "nome",
      nation: "nazione",
      club: "società",
    },
    filters: {
      job: "Ruolo",
      anyJob: "Qualsiasi",
      unemployedOnly: "Solo disoccupati",
    },
  },

  clubProfile: {
    // Intestazione
    womensClub: "Club femminile",
    founded: (year) => `Fondato nel ${year}`,
    reputationShort: "REP",
    reputationTitle: "Reputazione",

    tabsLabel: "Sezioni della società",
    tabs: { overview: "Panoramica", squad: "Rosa", staff: "Staff", stadium: "Stadio" },
    squadLocked: "Termina la modifica per aprire la rosa",
    staffLocked: "Termina la modifica per aprire lo staff",

    facilities: "Strutture",

    // Tifosi
    supporters: "Tifosi",
    supporterMix: "Tipo di tifosi",
    percent: (value) => `${percents.format(value)}%`,
    mixTooltip: (kind, percent) => `${kind} · ${percent}`,

    // Finanze
    finances: "Finanze",
    balance: "Saldo",
    transferBudget: "Budget trasferimenti",
    wageBudget: "Budget stipendi (spesa)",
    totalWageBudget: "Budget stipendi complessivo",
    ticketPrice: "Prezzo medio del biglietto",
    perPeriod: {
      weekly: "a settimana",
      monthly: "al mese",
      yearly: "all'anno",
    },
    noFinances: "FM tiene le finanze solo per le società dei campionati in gioco.",
    freeze: "Congela il denaro",
    freezeNote: "Il saldo non cala finché l'app è aperta e connessa; le entrate contano lo stesso",
    sellOnClauses: "Percentuali sulla prossima cessione",
    sellOnOwed: "Spettano al club",
    sellOnCarried: "Spettano ad altri club",

    // Stadio
    stadium: "Stadio",
    capacity: "Capienza",
    seating: "Posti a sedere",
    used: "In uso",
    usedAll: "Tutta",
    usedTitle: "La parte della capienza che il gioco fa entrare quando la limita; 0 vuol dire tutta",
    expansion: "Ampliabile fino a",
    noStadium: "Non è stato possibile leggere lo stadio di questa società.",
    stadiumName: "Nome",
    rename: "Rinomina",
    renameTitle: "Dà un altro nome allo stadio; viene scritto subito",
    renameInfoLabel: "Come funziona la rinomina?",
    renameInfo:
      "Il gioco non tiene i nomi degli stadi nei salvataggi: li prende dal suo database ogni volta che carica un " +
      "salvataggio. Per questo FMLibreEditor si ricorda il nuovo nome per questo salvataggio e lo rimette entro pochi " +
      "secondi ogni volta che il gioco lo carica, finché l'app è aperta e connessa. Se il gioco carica il salvataggio " +
      "mentre l'app è chiusa, mostra il suo nome finché l'app non si connette di nuovo. Per tornare al vecchio nome, " +
      "annulla la rinomina in Modifiche oppure rinomina di nuovo lo stadio.",
    saveName: "Salva",
    renaming: "Salvataggio…",
    cancelRename: "Annulla",
    nameLength: (bytes, min, max) =>
      min <= 1
        ? `${bytes} di al massimo ${max} caratteri (una lettera accentata conta come due)`
        : `${bytes} caratteri: da ${min} a ${max}, per stare dove il gioco tiene il nome (una lettera accentata conta ` +
          "come due)",
    nameShared: (holders) =>
      `${holders} elementi del gioco condividono questo nome, quindi non si può cambiare solo per lo stadio`,

    // Info societarie
    info: "Info societarie",
    seasonTickets: "Abbonamenti",
    socialMedia: "Follower sui social media",

    // Rivals, attendance, and the club's income and expenditure by period (the names are the game's own)
    /** Hover text of the attendance rows on the Stadium tab. */
    attendanceTitle: "Quanti vengono alle sue partite; il gioco li tiene tra il minimo e il massimo.",
    /** The heading of the rivals, the tags of a rivalry the game calls fierce and one it does not, and the hover texts. */
    rivals: "Rivalità",
    rivalFierce: "Acerrimi rivali",
    rivalOther: "Altro",
    rivalsTitle: "Intensità della rivalità, da 1 a 100; il gioco elenca da 50 in su.",
    rivalHiddenTitle: "Il gioco non elenca questa rivalità.",
    /** The group of a club's income and expenditure, over the period picked. */
    incomeAndSpend: "Incassi e spese",
    periodsLabel: "Periodo",
    periods: { thisMonth: "Questo mese", lastMonth: "Mese scorso", thisSeason: "Questa stagione", lastSeason: "Stagione scorsa" },
    income: "Incassi",
    expenditure: "Spese",
    total: "Totale",
    /** What the editor keeps where no row of the game is known yet. */
    unnamedItems: "Altre voci",
    /** The rows of the income and expenditure, by the key of `FinanceItem`. */
    financeItems: {
      gate_receipts: "Incassi botteghino",
      season_tickets: "Abbonamenti stagionali",
      tv_revenue: "Diritti TV",
      merchandising: "Merchandising",
      players_sold: "Giocatori ceduti",
      prize_money: "Premi in denaro",
      interest: "Interessi",
      sponsorship: "Sponsorizzazioni",
      match_day_income: "Incassi giorno partita",
      corporate_facilities: "Strutture aziendali",
      grants: "Sovvenzioni",
      solidarity_payments: "Contributo di solidarietà",
      loan_income: "Incassi per prestiti",
      other_income: "Altro",
      player_wages: "Stipendi giocatori",
      staff_wages: "Stipendi staff",
      bonuses: "Bonus",
      loyalty_bonuses: "Bonus fedeltà",
      transfer_expenditure: "Spese trasferimenti",
      tax: "Tasse",
      ground_maintenance: "Manutenzione campo",
      match_day_expenses: "Costi giorno partita",
      director_emoluments: "Compensi dirigenti",
      non_football_costs: "Costi extra-calcio",
      agent_fees: "Commissioni agenti e intermediari",
      youth_setup: "Settore giovanile",
      scouting_costs: "Costi osservatori",
      travel_costs: "Costi trasferte",
      insurance: "Assicurazione",
      loan_fees: "Costo prestiti",
      other_expenditure: "Altro",
    },
  },

  clubStaff: {
    loading: "Lettura dello staff…",
    empty: "Il gioco non tiene staff per questa società: le società dei campionati non giocati in questa partita non ne hanno.",
    count: (total, staying) => {
      const all = total === 1 ? "1 membro dello staff" : `${format(total)} membri dello staff`;
      return staying === 0 ? all : `${all} · ${format(staying)} ${staying === 1 ? "resta" : "restano"} se gli altri vengono svincolati`;
    },

    actionsLabel: "Azioni su tutto lo staff",
    massEditTitle: "Cambia i valori di tutto lo staff, prima con un'anteprima",
    releaseAll: (count) => (count === 0 ? "Svincola tutto lo staff" : `Svincola tutto lo staff (${format(count)})`),
    releaseAllTitle: "Svincola tutto lo staff della società, tranne te e la dirigenza; prima chiede conferma",
    releaseNone: "Nessuno dello staff di questa società può essere svincolato",
    hint: "Tutti tranne te e la dirigenza lasciano subito la società. Il ripristino è anche nella vista Modifiche.",
    released: (count) => (count === 1 ? "1 membro dello staff svincolato" : `${format(count)} membri dello staff svincolati`),
    refused: (name, reason) => `${name}: ${reason}`,
    undo: "Ripristina",
    undoTitle: "Riporta alla società lo staff svincolato, con i suoi contratti",

    tableLabel: "Lo staff della società",
    openProfile: "Apri il profilo",
    staysColumn: "Resta",
    stays: {
      you: "Tu",
      board: "La dirigenza",
      player: "Anche giocatore",
      held: "Tenuto dalla società",
      other: "Non svincolabile",
    },

    title: "Svincola tutto lo staff",
    from: "Società",
    leaving: (count) => (count === 1 ? "1 lascia la società" : `${format(count)} lasciano la società`),
    staying: (count) => (count === 1 ? "1 resta" : `${format(count)} restano`),
    more: (count) => `e altri ${format(count)}`,
    doesHeading: "Cosa fa",
    does: [
      "Ognuno lascia subito lo staff della società e il suo contratto finisce: disoccupato, come lo staff senza società del gioco",
      "Nessuno viene pagato",
      "Un posto da allenatore o da direttore sportivo resta vuoto, che la società riempirà",
      "Restano tu, la dirigenza e chi l'editor non può svincolare",
      "Compare in Modifiche, dove un solo annullamento li riporta tutti con gli stessi contratti",
    ],
    dialogHint: "Nel gioco non cambia nulla finché non premi Svincola tutti.",
    release: "Svincola tutti",
    releasing: "Svincolo…",
    cancel: "Annulla",

    moveAll: "Trasferisci tutto lo staff",
    moveAllTitle:
      "Trasferisce tutto lo staff della società in un'altra società, tranne te e la dirigenza; prima chiede conferma",
    moveNone: "Nessuno dello staff di questa società può essere trasferito",
    moved: (count, club) =>
      count === 1
        ? `1 membro dello staff trasferito alla società ${club}`
        : `${format(count)} membri dello staff trasferiti alla società ${club}`,
    undoMoveTitle: "Riporta a questa società lo staff trasferito, con i suoi contratti",
    moveTitle: "Trasferisci tutto lo staff",
    moveSearch: "Cerca la società in cui trasferire lo staff",
    movePick: "Scegli la società in cui viene trasferito lo staff.",
    movePlanning: "Verifica di chi può essere trasferito…",
    movePlan: (count, club) =>
      count === 1
        ? `1 membro dello staff passa alla società ${club}`
        : `${format(count)} membri dello staff passano alla società ${club}`,
    moveNobody: (club) => `Nessuno dello staff di questa società può passare alla società ${club}.`,
    moveStays: {
      managerTaken: (club) => `La società ${club} ha già un allenatore`,
      directorTaken: (club) => `La società ${club} ha già un direttore sportivo`,
      yourClub: (club) => `Guidi la società ${club}`,
      other: "Non trasferibile",
    },
    moveDoes: [
      "Ognuno entra nella nuova società dove c'è il suo ruolo: nello staff medico, tecnico o degli osservatori",
      "Stesso stipendio e stessa scadenza; ogni contratto è datato dalla data del gioco",
      "Un allenatore o un direttore sportivo entra solo dove il posto nella nuova società è libero; un posto lasciato " +
        "qui resta vuoto, che la società riempirà",
      "Restano tu, la dirigenza e chi l'editor non può trasferire",
      "Compare in Modifiche, dove un solo annullamento li riporta tutti in questa società",
    ],
    moveHint: "Nel gioco non cambia nulla finché non premi Trasferisci tutti.",
    move: "Trasferisci tutti",
    moving: "Trasferimento…",
  },

  clubList: {
    nav: "Società",
    count: (total) => `${format(total)} società`,
    search: "Cerca società per nome o UID",
    summary: (total) => `${format(total)} società · ordinate per reputazione`,
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "Nessuna società corrisponde a questo filtro." : "Nessuna società trovata.";
      }
      return filtered
        ? `Nessuna società corrisponde a «${query}» con questo filtro.`
        : `Nessuna società corrisponde a «${query}».`;
    },
    women: "Donne",
    columns: {
      name: "Nome",
      nation: "Nazione",
      league: "Campionato",
      reputation: "Reputazione",
      founded: "Fondazione",
      uid: "UID",
    },
    filters: {
      kind: "Società da mostrare",
      all: "Tutte le società",
      men: "Club maschili",
      women: "Club femminili",
      nation: "Nazione",
      league: "Campionato",
      anyLeague: "Qualsiasi campionato",
      leagueTitle: "Il campionato in cui gioca la prima squadra in questa stagione",
      reputation: "Reputazione",
      reputationTitle: "Da 0 a 10.000, come la conserva il gioco",
      minReputation: "Reputazione minima",
      maxReputation: "Reputazione massima",
    },
  },
  /** The Clubs tab's national teams: each nation's men's and women's team, its senior team's squad and reputation. */
  national: {
    /** The button of the Clubs tab's switch that lists them, and the palette's command to go there. */
    nav: "Nazionali",
    switchLabel: "Società o nazionali",
    search: "Cerca nazionali per nome, sigla o UID",
    summary: (total) => `Nazionali: ${format(total)} · ordinate per reputazione`,
    /** The message under an empty table; `filtered` is whether a filter is in effect. */
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "Nessuna nazionale corrisponde a questo filtro." : "Nessuna nazionale trovata.";
      }
      return filtered ? `Nessuna nazionale corrisponde a «${query}» con questo filtro.` : `Nessuna nazionale corrisponde a «${query}».`;
    },
    /** The small tag on a women's team. */
    women: "Donne",
    columns: {
      name: "Nazione",
      code: "Sigla",
      reputation: "Reputazione",
      players: "Giocatori",
      uid: "UID",
    },
    filters: {
      /** The label of the select of which teams to show. */
      kind: "Nazionali da mostrare",
      all: "Tutte le nazionali",
      men: "Nazionali maschili",
      women: "Nazionali femminili",
    },
    /** In the header of a profile, by the name. */
    womensTeam: "Nazionale femminile",
    mensTeam: "Nazionale maschile",
    reputationShort: "REP",
    reputationTitle: "Reputazione della prima squadra, da 0 a 10.000",
    settings: {
      heading: "Nazione",
      note: "Letto dal gioco. Il fattore economico e lo stato di sviluppo appartengono alla nazione, quindi la nazionale maschile e quella femminile li condividono.",
      gameImportance: {
        0: "Non impostato",
        1: "Molto importante",
        2: "Importante",
        3: "Poco importante",
        4: "Non importante",
      } as Partial<Record<number, string>>,
      stateOfDevelopment: {
        0: "Non impostato",
        1: "Paese sviluppato",
        2: "Paese in via di sviluppo",
        3: "Paese meno sviluppato",
      } as Partial<Record<number, string>>,
    },
    teamKinds: { 0: "Prima squadra", 9: "Under 23", 10: "Under 21", 18: "Under 20", 11: "Under 19", 12: "Under 18" },
    teamType: (kind) => `Tipo ${kind}`,
    teamsLabel: "Squadre di questa nazionale",
    teamReputation: (team) => `Reputazione (${team})`,
    teamReputationTitle: "Reputazione di questa squadra, da 0 a 10.000",
    squadHeading: (team, count) => `${team}: ${format(count)} ${count === 1 ? "giocatore" : "giocatori"}`,
    squadLabel: (team) => `Giocatori della nazionale: ${team}`,
    squadNote: "I giocatori che il gioco elenca per questa squadra, nel suo ordine. Convocazioni, capitani e contratto del CT non si modificano qui.",
    details: {
      nation: "Nazione",
      founded: "Federazione Fondata nel",
      continent: "Continente",
      ranking: "Classifica mondiale",
      rankingValue: (rank: number, points: string) => `${rank}° · ${points} pt`,
      staff: (count) => `Staff della federazione (${format(count)})`,
      noStaff: "Nessun membro dello staff della federazione trovato.",
      job: "Incarico in Nazionale",
      team: "Squadra",
      staffNote: "Letti dal gioco; qui non si modificano. L’incarico è quello di ognuno in Nazionale, non quello in un club.",
    },
    actionsHint: "Le azioni riguardano tutti i giocatori che questa squadra elenca. Il ripristino è anche nella vista Modifiche.",
    atItsBestTitle: "Guarisce, motiva e rigenera tutti con un clic; un solo Ripristina annulla",
    noTeams: "Il gioco non ha squadre per questa nazionale: non c'è una rosa né una reputazione da mostrare.",
    reading: "Lettura della rosa…",
    noPlayers: "Il gioco non elenca giocatori per questa squadra.",
    /** Where the tab cannot show national teams: why, for a version of the game the editor has not been checked with. */
    unavailableTitle: "Le nazionali non sono disponibili su questa versione del gioco",
    unavailableBuild: "Nessuno ha ancora trovato dove questa versione del gioco tiene le nazionali, quindi l'editor non ne mostra invece di leggere la memoria sbagliata.",
    unavailableUnreadable: "L'editor ha guardato dove si aspetta le nazionali su questa versione del gioco, ma ciò che ha trovato non sembra del gioco, quindi non ne mostra.",
  },

  leaguePrizes: {
    title: "Montepremi del campionato",
    league: (league) => `Cosa paga ${league} in questa stagione`,
    reading: "Lettura dei premi del campionato dal gioco… La prima volta può volerci mezzo minuto o più.",
    readAgain: "Rileggi",
    readAgainTitle: "Rileggi gli importi dal gioco: una fase iniziata nel frattempo potrebbe pagare anche lei",
    paysNothing: "Il campionato della società non paga premi per posizione finale né per partita in questa stagione.",
    stageStarted: "Fase in corso",
    stageFuture: "Fase non ancora iniziata",
    alike: (count) => `Gli stessi importi in ${format(count)} gironi o fasi`,
    byPosition: "Per posizione finale",
    place: (place) => `${format(place)}º`,
    perMatch: "Per partita",
    win: "Premio per la vittoria",
    draw: "Premio per il pareggio",
    loss: "Premio per la sconfitta",
    noList: "Nulla per posizione finale.",
    noPerMatch: "Nulla per partita.",
    note: "I premi dei turni a eliminazione diretta, come quelli di una finale, e la partecipazione monetaria non sono ancora letti.",
    unavailableBuild: "Nessuno ha ancora verificato dove questa versione del gioco tiene i premi in denaro, quindi l'editor non ne mostra piuttosto che leggere la memoria sbagliata.",
    unavailableUnreadable: "L'editor ha cercato i premi in denaro dove li aspetta in questa versione del gioco, ma ciò che ha trovato non si legge come quelli del gioco, quindi non ne mostra.",
    edit: "Modifica importi",
    editTitle: "Modifica quanto paga questa fase del campionato, a tutte le società che vi giocano",
    save: "Salva importi",
    saving: "Salvataggio…",
    cancel: "Annulla",
    everyClub: (league) =>
      `Cambia quanto ${league} paga a tutte le società che vi giocano, non solo a questa. Il gioco lo tiene nel salvataggio, ma solo per questa stagione: la prossima la imposta di nuovo con i suoi importi. Ripristina in Modifiche rimette gli importi di prima.`,
    infoLabel: "Quanto dura una modifica del montepremi",
    invalid: (most) => `Inserisci un importo intero da 0 a ${most}.`,
    allNothing: "Una fase che non paga nulla non viene più elencata: lascia almeno un importo sopra lo zero.",
    placeField: (place) => `Premio del campionato per il ${format(place)}º posto`,
    changedIn: (league, groups) =>
      groups > 1 ? `Per tutte le società di ${league}, in ${format(groups)} gironi` : `Per tutte le società di ${league}`,
  },

  sponsorships: {
    title: "Sponsorizzazioni",
    reading: "Lettura delle sponsorizzazioni della società…",
    none: "La società non ha sponsorizzazioni.",
    perSeason: "Per stagione",
    total: "Valore totale",
    term: "Durata",
    years: (count) => (count === 1 ? "1 anno" : `${format(count)} anni`),
    unnamed: (kind) => `Tipo ${format(kind)}`,
    unnamedTitle: "Questo tipo di accordo non è ancora stato associato a un nome nella schermata del gioco",
    ended: "Terminato",
    endedTitle: "Terminato prima della data del gioco: la schermata Sponsorizzazioni del gioco non lo mostra più",
    falls: (percent) => `Cala del ${format(percent)}% in caso di retrocessione`,
    rises: (percent) => `Aumenta del ${format(percent)}% in caso di promozione in massima divisione`,
    note: "Sola lettura. Sono gli importi che il gioco conserva per ogni accordo. La sua schermata Sponsorizzazioni mostra gli accordi non ancora terminati.",
    unavailableBuild: "Nessuno ha ancora verificato dove questa versione del gioco tenga le sponsorizzazioni, quindi l'editor non le mostra per non leggere la memoria sbagliata.",
    unavailableUnreadable: "L'editor ha cercato le sponsorizzazioni dove se le aspetta in questa versione del gioco, ma ciò che ha trovato non sembra quello del gioco, quindi non le mostra.",
  },

  competitions: {
    substitutes: "A disposizione",
    substitutesNote: "La regola vale da subito per le partite di campionato. La fase della prossima stagione viene impostata dai file del gioco.",
    substitutesUnavailable: "Le regole sulle sostituzioni non sono disponibili.",
    substitutesMixed: "Le fasi hanno regole diverse.",
    substitutesCounts: (n: string, u: string) => `${n} in panchina, ${u} cambi`,
    substitutesWindows: (w: string) => `, in ${w} finestre`,
    substitutesExtraTime: (e: string) => `, ${e} in più nei supplementari`,
    nav: "Competizioni",
    search: "Cerca competizioni per nome, nazione o UID",
    summary: (total, shown) =>
      total > shown ? `${format(shown)} di ${format(total)} competizioni` : `${format(total)} competizioni`,
    empty: (query, filtered) => {
      if (query === "") {
        return filtered ? "Nessuna competizione di questa nazione ha regole di rosa." : "Nessuna competizione con regole di rosa trovata.";
      }
      return filtered ? `Nessuna competizione di questa nazione corrisponde a «${query}».` : `Nessuna competizione corrisponde a «${query}».`;
    },
    reading: "Lettura delle regole di rosa delle competizioni dal gioco… Ci vogliono alcuni secondi.",
    readAgain: "Rileggi",
    readAgainTitle: "Rileggi le regole dal gioco",
    listNote: "Sono elencate solo le competizioni che il gioco fa disputare in questo salvataggio.",
    unavailableTitle: "Nessuna regola di rosa da mostrare",
    unavailableBuild: "Nessuno ha ancora verificato dove questa versione del gioco tenga le regole di rosa delle competizioni, quindi l'editor non ne mostra per non leggere la memoria sbagliata.",
    unavailableUnreadable: "L'editor ha cercato le regole di rosa dove se le aspetta in questa versione del gioco, ma ciò che ha trovato non sembra quello del gioco, quindi non ne mostra.",
    columns: {
      name: "Competizione",
      nation: "Nazione",
      level: "Livello",
      rules: "Regole",
      uid: "UID",
    },
    level: (level) => format(level),
    rulesCount: (current, next) =>
      next === null || next === current ? format(current) : `${format(current)} · ${format(next)}`,
    rulesCountTitle: "Regole di rosa in questa stagione e, se il numero è diverso, nella prossima",
    international: "Internazionale",
    filters: {
      nation: "Nazione",
      allNations: "Tutte le nazioni",
    },
    title: "Regole di rosa",
    intro: "Quanti giocatori di un tipo una rosa può registrare, o una squadra schierare per una partita, in questa competizione. Chi conta come straniero o formato in casa lo decide il gioco stesso.",
    seasons: { current: "Questa stagione", next: "Prossima stagione" },
    began: (year) => `iniziata nel ${year}`,
    begins: (year) => `inizia nel ${year}`,
    noRules: "Nessuna regola di rosa.",
    noNext: "Il gioco non ha regole per la prossima stagione.",
    noneGiven: "Il gioco non dà a questa competizione alcuna regola di rosa, quindi qui non c'è nulla da cambiare.",
    ruleColumns: {
      rule: "Regola",
      where: "Conteggio in",
      limit: "Limite",
      value: "Giocatori",
    },
    atMost: "Al massimo",
    atLeast: "Almeno",
    scopes: {
      squad: "Rosa",
      matchSquad: "Lista gara",
      eleven: "Undici in campo",
      startingEleven: "Formazione titolare",
      bench: "Panchina",
    },
    who: {
      squadSize: "Giocatori in rosa",
      foreign: "Giocatori stranieri",
      foreignExceptAsian: "Giocatori stranieri, esclusi gli asiatici",
      foreignGoalkeepers: "Portieri stranieri",
      nonEu: "Giocatori non UE",
      domestic: "Giocatori nazionali",
      domesticGoalkeepers: "Portieri nazionali",
      goalkeepers: "Portieri",
      outfield: "Giocatori di movimento",
      nonHomegrown: "Giocatori non formati in casa",
      youthContract: "Giocatori con contratto giovanile",
      fullTime: "Giocatori con contratto a tempo pieno",
      amateur: "Giocatori dilettanti",
      youthOrAmateur: "Giocatori giovani o dilettanti",
      trialists: "Giocatori in prova",
      loans: "Giocatori in prestito",
      internationals: "Giocatori internazionali",
      otherTeam: "Giocatori registrati per un'altra squadra",
      firstTeam: "Giocatori registrati per la prima squadra",
      over: (age) => `Giocatori sopra i ${format(age)} anni`,
      under: (age) => `Giocatori sotto i ${format(age)} anni`,
      domesticUnder: (age) => `Giocatori nazionali sotto i ${format(age)} anni`,
      foreignOver: (age) => `Giocatori stranieri sopra i ${format(age)} anni`,
      goalkeepersOver: (age) => `Portieri sopra i ${format(age)} anni`,
      outfieldOver: (age) => `Giocatori di movimento sopra i ${format(age)} anni`,
      homegrown: (from, fromAge, toAge) => {
        const ages = `formati tra i ${format(fromAge)} e i ${format(toAge)} anni`;
        if (from === "club") {
          return `Formati nel club (${ages})`;
        }
        return from === "nation" ? `Formati nella nazione (${ages})` : `Formati nel club o nella nazione (${ages})`;
      },
      homegrownUnder: (age, fromAge, toAge) =>
        `Giocatori sotto i ${format(age)} anni formati nella nazione (formati tra i ${format(fromAge)} e i ${format(toAge)} anni)`,
    },
    unnamedKind: (kind) => `Regola di tipo ${format(kind)}`,
    gameKey: (key) => `Nome di questa regola nel gioco: ${key}`,
    teamsFrom: (competition) => `Squadre di ${competition}`,
    teamsFromUnknown: "Squadre di un'altra divisione",
    condition: (code) => `Condizionale (${code})`,
    conditionTitle: "Il gioco applica questa regola a una condizione sua, che l'editor non spiega ancora.",
    years: (from, to) => {
      if (from !== null && to !== null) {
        return from === to ? `${from}` : `${from}–${to}`;
      }
      return from !== null ? `dal ${from}` : `fino al ${to}`;
    },
    yearsTitle: "Le stagioni per cui le regole della nazione prevedono questa regola, per anno in cui inizia la stagione",
    leftAlone: "Lasciata stare",
    notSavedTitle:
      "Il salvataggio non contiene questa regola, una modifica sparirebbe al caricamento: l'editor la lascia stare",
    notACountTitle: "Una somma di denaro, non un numero di giocatori: l'editor la lascia stare.",
    noneChangeable: "Queste regole non si possono ancora modificare, in nessuna data: l'editor modifica una regola solo se la trova anche nelle regole che il salvataggio conserva, così la modifica c'è ancora quando il salvataggio viene caricato, e quelle di questa competizione non le ha trovate lì. Per ora vale per i campionati femminili, la Major League Soccer e alcune coppe.",
    unsavedNote: "Il gioco non conserva le regole di questa competizione in nessun salvataggio: le crea da sé ogni volta che ne carica uno, e di nuovo a ogni stagione. Per questo l'editor mantiene una modifica qui: la scrive nel gioco in corso, la ricorda per questa carriera e la riscrive ogni volta che si connette o rilegge i dati. Dopo aver caricato un salvataggio, connetti l'editor (o premi Ricarica i dati) una volta perché la modifica torni. Ripristina in Modifiche la rilascia.",
    heldTag: "Mantenuta",
    heldTitle: (original) =>
      `L'editor mantiene questo numero e lo riscrive ogni volta che legge il gioco; quello del gioco è ${format(original)}`,
    savedDiffers: (value) => `Le regole del salvataggio hanno ${format(value)}`,
    savedDiffersTitle:
      "Il gioco segue la lista e la ricrea dal salvataggio quando lo carica; una modifica qui imposta entrambe",
    edit: "Modifica regole",
    editTitle: "Modifica i numeri delle regole di rosa di questa competizione",
    save: "Salva regole",
    saving: "Salvataggio…",
    cancel: "Annulla",
    invalid: (most) => `Inserisci un numero intero da 0 a ${format(most)}.`,
    shared: (names) => `Queste regole sono anche quelle di ${names}: una modifica vale anche per loro.`,
    currentNote: (turn) =>
      `Una modifica qui vale per il resto di questa stagione${turn === null ? "" : `, che cambia il ${turn}`}. Il gioco conta subito le rose con la modifica; le sue schermate la mostrano quando è passato un giorno.`,
    nextNote: (turn) =>
      `Una modifica qui diventa la regola di questa stagione al cambio di stagione${turn === null ? "" : ` (il ${turn})`} e resta per le stagioni successive, a meno che il gioco non abbia regole proprie per una stagione più avanti. La pagina Prossima stagione del gioco la mostra subito.`,
    lasts: "Una modifica viene scritta nella lista che il gioco segue e nelle regole della nazione che il salvataggio conserva, quindi c'è ancora quando il salvataggio viene caricato. Una modifica a una regola di questa stagione finisce al cambio di stagione: le regole della prossima prendono il suo posto. Ripristina in Modifiche rimette il vecchio numero.",
    infoLabel: "Quanto dura la modifica di una regola di rosa",
    ruleField: (season, rule) => `Regola di rosa, ${season.toLowerCase()}: ${rule}`,
    alsoFor: (count) =>
      count === 1 ? "Anche per 1 altra competizione con le stesse regole" : `Anche per ${format(count)} altre competizioni con le stesse regole`,
  },
  app: {
    stage: "beta",
    settingsLabel: "Impostazioni",
    languageLabel: "Lingua",
    currencyLabel: "Valuta",
    wagesLabel: "Stipendi",
    wagePeriods: {
      weekly: "Settimanale",
      monthly: "Mensile",
      yearly: "Annuale",
    },
    themeLabel: "Tema",
    themeSystem: "Sistema",
    themeLight: "Chiaro",
    themeDark: "Scuro",
    themeNavy: "Blu notte",
    themeBlack: "Nero",
    themeContrast: "Contrasto elevato",
    settingsBack: "Indietro",

    noteEditable: "Le modifiche arrivano al gioco solo quando le applichi. Fai prima un backup del salvataggio.",
    noteReadOnly: "Sola lettura: Windows non ha permesso a FMLibreEditor di scrivere nel gioco.",
    noteUnknownBuild: "Sola lettura: questa versione del gioco è nuova per FMLibreEditor.",
    noteNotConnected: "Nel gioco non cambia nulla finché non modifichi e applichi.",

    notConnected: "Non connesso",
    connected: "Connesso",
    previewTag: "anteprima nel browser · dati di esempio",
    noDate: "Nessuna data di gioco",
    noDateTitle:
      "Impossibile leggere la data del gioco: niente età, e i filtri per età non trovano nessuno. Controlla gli aggiornamenti.",
    reload: "Ricarica i dati",
    currentPerson: "Profilo attuale",
    noCurrentPerson: "Profilo non identificato. Apri il profilo di un giocatore o di un membro dello staff in FM27 e riprova senza chiuderlo.",
    refresh: "Aggiorna",
    detecting: "Ricerca di Football Manager…",
    connecting: "Lettura di giocatori, staff e società…",
    reloading: "Nuova lettura di giocatori, staff e società…",

    saveChanged: {
      title: "Il salvataggio del gioco è cambiato",
      text:
        "Il gioco ha caricato un salvataggio, o è tornato al menu principale, da quando FMLibreEditor lo ha letto. " +
        "Finché non ricarichi i dati, non cambia nulla nel gioco e non mantiene nulla di congelato: ciò che mostra " +
        "potrebbe appartenere a un altro salvataggio.",
    },

    refrozen: {
      title: "Congelato di nuovo dall'ultima volta",
      waitingTitle: "Ciò che era congelato per ora resta in attesa",
      players: (names) => `Attributi: ${names}`,
      staff: (names) => `Attributi dello staff: ${names}`,
      clubs: (names) => `Denaro: ${names}`,
      fitness: (names) => `Energia e forma: ${names}`,
      positions: (names) => `Ruoli: ${names}`,
      stadiums: (names) => `Nomi degli stadi: ${names}`,
      boosted: (names) => `Potenziati per la partita: ${names}`,
      putBack: (names) => `Potenziamento finito: ${names}`,
      development: (names) => `Ritmo di sviluppo: ${names}`,
      putBackTitle: "Attributi tornati com'erano",
      more: (count) => `e altri ${format(count)}`,
      waiting: (count) =>
        `${count === 1 ? "1 elemento è ricordato" : `${format(count)} elementi sono ricordati`} ma ora non ` +
        `${count === 1 ? "congelato" : "congelati"}: FMLibreEditor non può ancora scrivere in questa versione del gioco.`,
      dismiss: "Chiudi",
    },

    boostInfo: {
      label: "Come funziona il potenziamento per la partita?",
      note:
        "Per un giorno di partita: spuntata in un giorno in cui la squadra gioca, ogni attributo resta al massimo finché " +
        "il giorno nel gioco non cambia, poi torna com'era. Tieni l'app aperta fino ad allora.",
    },

    freezeInfo: {
      label: "Come funziona il congelamento?",
      note:
        "Congelare non cambia il gioco per sempre: ogni 2 secondi FMLibreEditor rimette ciò che il gioco ha tolto. " +
        "Quindi funziona solo finché l'app è aperta e connessa; se la chiudi, il gioco torna a cambiare quei valori. " +
        "L'app si ricorda cosa è congelato in questo salvataggio e lo congela di nuovo la prossima volta che vi si " +
        "connette.",
    },
    moreInfo: "Maggiori informazioni",

    connect: {
      title: "Connettiti a Football Manager 27",
      intro:
        "FMLibreEditor legge la memoria del gioco mentre è in esecuzione. Avvia il gioco e carica un salvataggio, poi " +
        "connettiti.",
      notRunning: "Football Manager 27 non è in esecuzione.",
      openFailed: (error) => `Non è stato possibile aprire il gioco: ${error}`,
      game: "Gioco",
      gameData: "Dati del gioco",
      loaded: "Caricati",
      stillLoading: "Ancora in caricamento; attendi il menu principale",
      process: "Processo",
      pid: (pid) => `pid ${pid}`,
      several: "Sono in esecuzione più copie del gioco; viene usata la prima.",
      button: "Connettiti e leggi giocatori, staff e società",

      bridge: {
        title: "Il bridge (macOS)",
        intro:
          "macOS non lascia entrare nessuna app nella memoria di un'altra, quindi è FM27 a dover consegnare la propria " +
          "memoria. Lo fa quando carica il bridge di FMLibreEditor: una piccola libreria che non intercetta e non " +
          "cambia nulla nel gioco e dà la sua memoria solo a questa app. Un'opzione di avvio in Steam fa sì che FM27 " +
          "la carichi.",
        library: "Bridge",
        installed: "Installato",
        missing: "Non installato",
        launchOption: "Opzione di avvio",
        set: "Impostata in Steam",
        notSet: "Non impostata",
        ready:
          "Pronto. Avvia FM27 da Steam (chiudilo e riavvialo se è aperto), carica un salvataggio, poi connettiti.",
        steamRunning:
          "Steam è aperto e, finché lo è, si tiene le opzioni di avvio. Chiudi Steam per far impostare l'opzione di " +
          "avvio all'app, oppure inseriscila tu in Steam.",
        setUp: "Installa il bridge",
        remove: "Rimuovi il bridge",
        manual:
          "Oppure, in Steam, fai clic destro su Football Manager 27 › Proprietà › Generali › Opzioni di avvio e inserisci:",
        copy: "Copia",
        copied: "Copiato",
      },
    },
  },

  graphics: {
    reading: "Lettura dei pacchetti grafici…",
    summary: ({ clubLogos, flags, faces }) =>
      `Grafica: ${format(clubLogos)} ${clubLogos === 1 ? "logo" : "loghi"} di società · ` +
      `${format(flags)} ${flags === 1 ? "bandiera" : "bandiere"} · ${format(faces)} ${faces === 1 ? "volto" : "volti"}`,
    none: "Nessun pacchetto grafico trovato",
    noneHint: "I pacchetti di loghi e volti vanno nella cartella graphics di FM27.",
    game: ({ clubLogos, flags, faces }) =>
      `Dal gioco: ${format(clubLogos)} ${clubLogos === 1 ? "logo" : "loghi"} di società · ` +
      `${format(flags)} ${flags === 1 ? "bandiera" : "bandiere"} · ${format(faces)} ${faces === 1 ? "volto" : "volti"}`,
    gameHint: "Dove un pacchetto non ha l'immagine, si vede quella del gioco. Il gioco le ha solo per i campionati su licenza.",
  },

  compatibility: {
    unknownBuild: (game) => `FMLibreEditor non è ancora stato verificato con ${game}`,
    unknownBuildText:
      "Probabilmente il gioco è stato aggiornato. FMLibreEditor ha trovato i dati del gioco e li ha controllati, ma non " +
      "scrive in una versione con cui non è stato provato finché non lo consenti tu. Di solito un nuovo FMLibreEditor " +
      "arriva entro pochi giorni.",
    failedTitle: "Alcuni dati del gioco non hanno superato i controlli",
    reloadHint: "Se un salvataggio era ancora in caricamento, Ricarica i dati controlla di nuovo.",
    noDate: "La data del gioco non ha superato i controlli, quindi le età non sono mostrate.",
    failed: (names) => `In sola lettura: ${names}.`,
    failedCheck: (name, fit, sampled) => `${name} (${format(fit)} su ${format(sampled)} in regola)`,
    join: (names) =>
      names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} e ${names[names.length - 1]}`,
    allow: "Modifica comunque",
    allowTitle:
      "Attiva la modifica finché l'app non viene chiusa o non si connette di nuovo. Fai prima un backup del salvataggio.",
  },

  diagnostics: {
    copy: "Copia diagnostica",
    copyTitle:
      "Copia quello che l'app ha trovato nel gioco, per una segnalazione di bug; non contiene nomi né percorsi",
    copied: "Copiato",
    failed: (reason) => `Non è stato possibile copiare la diagnostica: ${reason}`,
  },

  checks: {
    gameDate: "la data del gioco",
    players: "i dati dei giocatori",
    positions: "i ruoli",
    attributes: "gli attributi",
    personality: "la personalità",
    liveValues: "energia, forma partita, stanchezza e morale",
    contracts: "i contratti",
    teams: "le squadre",
    staff: "lo staff",
    clubs: "le società",
    cohesion: "l'affiatamento con le società",
    tactics: "la familiarità tattica",
  },

  update: {
    available: (version) => `È disponibile FMLibreEditor ${version}`,
    youHave: (version) => `Hai la versione ${version}.`,
    download: "Scarica",
    install: "Aggiorna",
    installTitle: "Scarica e installa la nuova versione; l'app si chiude e si riapre con quella",
    preparing: "Preparazione…",
    downloading: (percent) => (percent === null ? "Download…" : `Download… ${percent}%`),
    installing: "Installazione: FMLibreEditor si chiude e si riapre con la nuova versione.",
    installFailed: (reason) => `Non è stato possibile aggiornare: ${reason}. Scaricala invece dalla sua pagina.`,
    notInstallable: "Questa versione non si può installare da qui. Scaricala invece dalla sua pagina.",
    later: "Più tardi",
    check: "Controlla aggiornamenti",
    checking: "Controllo degli aggiornamenti…",
    upToDate: "Hai l'ultima versione.",
    failed: "Non è stato possibile controllare gli aggiornamenti.",
  },

  star: {
    title: "Ti piace FMLibreEditor?",
    text: "Una stella su GitHub lo aiuta a raggiungere più giocatori e a crescere più in fretta.",
    star: "Metti una stella su GitHub",
    dismiss: "No, grazie",
  },

  edit: {
    unknownNation: "Nazione sconosciuta",
    unknownCity: "Città sconosciuta",
    edit: "Modifica",
    editTitle: "Cambia i valori di questo profilo nel gioco",
    startFailed: (reason) => `Non è stato possibile iniziare la modifica: ${reason}`,
    positionRating: (position) => `Valutazione ${position}`,
    was: (value) => `era ${value}`,
    invalid: (min, max) => `Inserisci un numero intero da ${min} a ${max}`,
    invalidDate: (from, to) => `Inserisci una data dal ${from} al ${to}`,
    invalidMoney: (from, to) => `Inserisci un importo intero da ${from} a ${to}`,
    invalidPercentage: (from, to) => `Inserisci una percentuale intera da ${from} a ${to}`,
    percent: "%",
    yes: "Sì",
    no: "No",
    none: "nessuno",

    // Il piè di pagina
    footer: "Modifica in corso",
    changes: changeCount,
    invalidCount: (count) => `${count} non valid${masculine(count)}`,
    review: "Rivedi",
    reviewList: "Modifiche da applicare",
    discard: "Scarta",
    apply: "Applica",
    applying: "Applicazione…",
    applyBlocked: "Correggi prima i valori non validi",
    done: "Fatto",
    confirmDiscard: (count) => `Scartare ${changes(count)}?`,
    keepEditing: "Continua a modificare",

    // Dopo Applica
    applied: (count) => `${changes(count)} applicat${feminine(count)}`,
    nothingToChange: "Niente da cambiare: il gioco ha già questi valori.",
    refused: (label, reason) => `${label}: ${reason}`,
    rereadFailed: (reason) => `Non è stato possibile rileggere i valori: ${reason}`,
    dismiss: "Chiudi",
  },

  changes: {
    nav: "Modifiche",
    title: "Modifiche",
    hint:
      "Dalla più recente. L'app conserva le modifiche di ogni carriera, quindi vengono elencate di nuovo dopo un riavvio. Una modifica si può annullare solo finché il gioco ha ancora il valore che ha scritto.",
    /** Under the hint, when the list holds changes from earlier sessions: how many, and how many of them the game did not hold. */
    earlierNote: (count, missing) =>
      `${changeCount(count)} di sessioni precedenti` + (missing > 0 ? `, ${format(missing)} di queste non erano nel gioco quando sono stati letti i dati` : "") + ". Trasferimenti, cure, vincoli, clausole e nomi restano come cronologia, senza Ripristina.",
    /** The small tag after the name of an earlier change, and its hover text. */
    earlierTag: "Precedente",
    earlierTitle: "Scritta prima dell'ultima connessione dell'app e conservata nella cronologia di questa carriera",
    /** Under the status of an earlier change: whether the game held its value when the data was last read. */
    inGame: "Nel gioco",
    inGameTitle: "Il gioco aveva questo valore quando i dati sono stati letti l'ultima volta",
    notInGame: "Non nel gioco",
    notInGameTitle:
      "Non era nel gioco all'ultima lettura: non salvato dopo la modifica, oppure cambiato dal gioco da allora",
    /** In the place of Undo for an earlier change that cannot be undone from here, and its hover text. */
    historyOnly: "Cronologia",
    historyOnlyTitle: "Fatta prima dell'ultima connessione dell'app: per annullarla serviva la memoria del gioco com'era allora",
    /** Under a mass edit: how many of its earlier changes the game did not hold. */
    batchNotInGame: (count) => `${format(count)} non nel gioco`,
    /** Empties the list and the history of the career; the question that asks first, and its two answers. */
    clearHistory: "Cancella cronologia",
    clearHistoryTitle:
      "Svuota questo elenco e dimentica la cronologia di questa carriera; le modifiche restano nel gioco",
    confirmClear: "Cancellare la cronologia di questa carriera? Le modifiche restano nel gioco, ma da qui non si potranno più annullare.",
    keepHistory: "Mantieni",
    clearConfirm: "Cancella",
    continueHint: "Il gioco mostra una modifica quando va avanti: premi Continua nel gioco.",
    swappedWith: (name) => `Scambiato con ${name}`,
    released: (name) => `${name} svincolato`,
    fee: (amount) => `Costo ${amount}`,
    arranged: (date) => `Il gioco fa lo spostamento il ${date}`,
    arrangedLoan: (day, until) => `Il gioco fa il prestito il ${day}, fino al ${until}`,
    optionRemoved: (amount) => `Diritto di riscatto (${amount}) tolto`,
    healed: (count) => (count === 1 ? "1 infortunio guarito" : `${format(count)} infortuni guariti`),
    lifted: (count) => (count === 1 ? "1 squalifica revocata" : `${format(count)} squalifiche revocate`),
    keptPlaying: (date) => (date === null ? "Continuerà a giocare" : `Ritiro del ${date} evitato`),
    count: (total, undone) => {
      const count = changeCount(total);
      return undone === 0 ? count : `${count} · ${format(undone)} annullat${feminine(undone)}`;
    },
    empty:
      "Ancora nessuna modifica. Apri un giocatore, un membro dello staff o una società e scegli Modifica, oppure usa " +
      "Modifica multipla in un elenco.",
    columns: {
      time: "Ora",
      name: "Nome",
      field: "Campo",
      before: "Prima",
      after: "Dopo",
      lasts: "Durata",
      status: "Stato",
    },
    kinds: { player: "Giocatore", staff: "Staff", club: "Società", nationalTeam: "Nazionale", competition: "Competizione" },
    stored: (change) => `valore interno ${change}`,
    undone: (time) => `Annullata alle ${time}`,
    undo: "Ripristina",
    undoTitle: (label) => `Riscrive nel gioco il vecchio valore di ${label}`,
    batch: "Modifica multipla",
    batchCount: (total, remaining) =>
      remaining === 0
        ? `${changeCount(total)} · ${total === 1 ? "annullata" : "tutte annullate"}`
        : `${changeCount(total)} · ${format(remaining)} non annullat${feminine(remaining)}`,
    showChanges: "Mostra le modifiche",
    hideChanges: "Nascondi le modifiche",
    undoBatch: "Ripristina i valori di prima",
    undoBatchTitle: (remaining) =>
      `Riscrive nel gioco i vecchi valori di questa modifica multipla (${format(remaining)} ancora in vigore)`,

    pages: "Pagine dell'elenco",
    batchPages: "Pagine delle modifiche di questa modifica multipla",
    previous: "Precedente",
    next: "Successiva",
    range: (first, last, total) => `${format(first)}–${format(last)} di ${format(total)}`,

    // Search and filters
    /** The search box: what it looks through. Its name for assistive technology is the same. */
    searchPlaceholder: "Cerca modifiche per nome, UID, campo, società o nota",
    /** The name of the three buttons that choose which sessions' changes are listed, for assistive technology. */
    sessionGroup: "Sessione",
    sessions: { all: "Tutte", this: "Questa sessione", earlier: "Sessioni precedenti" },
    /** The check boxes: only changes still in place, and only earlier ones the game did not hold; their hover text. */
    notUndone: "Non annullate",
    notUndoneTitle: "Solo le modifiche ancora in vigore",
    notInGameFilterTitle: "Solo le modifiche precedenti che il gioco non aveva all'ultima lettura dei dati",
    /** Takes the search text and every choice away. */
    clearFilter: "Azzera filtro",
    /** The line beside the title while a search or a filter is on: `matching` of the `total` changes, `undone` of those undone. */
    filteredCount: (matching, total, undone) => {
      const count = `${format(matching)} di ${changeCount(total)}`;
      return undone === 0 ? count : `${count} · ${format(undone)} annullat${feminine(undone)}`;
    },
    /** Under a mass edit while a search or a filter is on: how many of its changes they leave. */
    batchMatching: (matching, total) => `${format(matching)} su ${format(total)} ${matching === 1 ? "corrisponde" : "corrispondono"}`,
    /** In the place of the list when the search and the filters leave no change. */
    noMatches: "Nessuna modifica corrisponde alla ricerca e ai filtri.",

    lasting: { save: "Nel salvataggio", season: "Questa stagione", open: "Ad app aperta" },
    lastingTitle: {
      save: "Resta quando il gioco salva.",
      season: "Finché il gioco non prepara la stagione successiva.",
      open: "Il gioco rimette il proprio valore quando carica il salvataggio; l'app lo riscrive finché è collegata.",
    },
    addNote: "Aggiungi una nota",
    editNote: "Modifica la nota",
    pickAll: "Seleziona tutte le modifiche mostrate",
    pickChange: "Seleziona questa modifica",
    picked: (count: number) => (count === 1 ? "1 selezionata" : `${format(count)} selezionate`),
    undoPicked: "Ripristina le selezionate",
    clearPicked: "Deseleziona",
    redo: "Ripeti",
    redoTitle: "Riscrive il valore, come nuova modifica.",
    mark: "Segnalibro",
    markPlaceholder: "Nome del segnalibro",
    addMark: "Aggiungi",
    saveTemplate: "Salva come modello",
    saveTemplateTitle: (menu: string) => `Conserva questi valori per scriverli su altri, da ${menu} in un profilo.`,
    templatePlaceholder: "Nome del modello",
    saveTemplateButton: "Salva",
    templateSaved: (name: string) => `Salvato come «${name}»`,
    markSince: (count: number) => `${changeCount(count)} da allora`,
    undoSince: "Ripristina da qui",
    undoSinceTitle: "Ripristina ciò che l'editor ha scritto da questo segnalibro. Ciò che il gioco ha fatto da allora resta.",
    removeMark: "Rimuovi il segnalibro",
    undoUntilLoad: "Il ripristino funziona finché il gioco non carica un salvataggio o l'app non si chiude.",
    undoUntilMove: "Si può ripristinare finché il gioco non esegue l'operazione, il giorno dopo.",
  },

  export: {
    button: "Esporta",
    buttonTitle: {
      player: "Scrive in un file CSV o JSON i giocatori mostrati dall'elenco",
      staff: "Scrive in un file CSV o JSON i membri dello staff mostrati dall'elenco",
      club: "Scrive in un file CSV o JSON le società mostrate dall'elenco",
    },
    title: { player: "Esporta giocatori", staff: "Esporta staff", club: "Esporta società" },
    scope: (entity, count) =>
      count === 0
        ? `${nouns[entity].feminine ? "Nessuna" : "Nessun"} ${nouns[entity].one} corrisponde alla ricerca e ai filtri.`
        : `${entityCount(entity, count)}: ciò che selezionano la ricerca e i filtri dell'elenco, nel suo ordine.`,
    formatLabel: "Formato",
    formats: {
      csv: "CSV, separato da virgole",
      csvSemicolon: "CSV, separato da punti e virgola",
      json: "JSON",
    },
    formatHints: {
      csv: "Per la maggior parte dei fogli di calcolo e degli script",
      csvSemicolon: "Per Excel dove i decimali si scrivono con la virgola: in italiano, spagnolo o tedesco, per esempio",
      json: {
        player: "Per gli script: ruoli, attributi e personalità come oggetti a sé",
        staff: "Per gli script: attributi, personalità e contratto come oggetti a sé",
        club: "Per gli script: tifosi, strutture, stadio e finanze come oggetti a sé",
      },
    },
    contents: {
      player:
        "Per ogni giocatore: abilità, ruoli e valutazioni per ruolo, attributi sulla scala 1–20 (anche quelli " +
        "nascosti), personalità, reputazione, presenze e contratto con le sue clausole, con la data del gioco. Il " +
        "denaro è in sterline, come lo tiene il gioco. Inoltre il club e il suo UID, se si tratta di una giocatrice " +
        "o di un giocatore generato e, per chi è in prestito, il club proprietario e l'ultimo giorno del prestito. " +
        "Nel gioco non cambia nulla.",
      staff:
        "Per ogni membro dello staff: ruolo e società, abilità, attributi sulla scala 1–20, personalità, reputazione e " +
        "contratto (stipendio e date), con la data del gioco. Il denaro è in sterline, come lo tiene il gioco. Nel gioco " +
        "non cambia nulla.",
      club:
        "Per ogni società: nazione, campionato, reputazione, anno di fondazione, abbonamenti, follower sui social media, composizione e " +
        "caratteristiche dei tifosi, strutture, stadio e finanze (saldo, budget trasferimenti, spesa e budget " +
        "settimanali per gli stipendi, prezzo del biglietto), con la data del gioco. FM tiene le finanze solo per le " +
        "società dei campionati in gioco. Il denaro è in sterline, come lo tiene il gioco. Nel gioco non cambia nulla.",
    },
    export: "Esporta",
    exporting: "Esportazione…",
    done: (entity, count, file) => `Esportat${agreeing(entity, count)} ${entityCount(entity, count)} in ${file}`,
    folder: (folder) => `in ${folder}`,
    skipped: (entity, count) => {
      const end = agreeing(entity, count);
      return count === 1
        ? `${entityCount(entity, count)} è cambiat${end} nel gioco mentre veniva lett${end} ed è stat${end} esclus${end}.`
        : `${entityCount(entity, count)} sono cambiat${end} nel gioco mentre venivano lett${end} e sono stat${end} ` +
            `esclus${end}.`;
    },
    open: "Apri",
    openTitle: "Apre il file con l'app con cui il sistema lo apre",
    show: "Mostra nella cartella",
    showTitle: "Mostra il file nella sua cartella",
    close: "Chiudi",

    /** The export of "My club": the players of the shown team, or of all of the club's teams. */
    squad: {
      buttonTitle: "Scrive in un file CSV o JSON i giocatori della società",
      choiceLabel: "Squadre",
      allTeams: "Tutte le squadre della società",
      teamScope: (count: number) =>
        count === 0
          ? "Questa squadra non ha giocatori."
          : `${entityCount("player", count)}: tutti quelli della squadra mostrata, i migliori per primi.`,
      allScope: (count: number) =>
        count === 0
          ? "Le squadre della società non hanno giocatori."
          : `${entityCount("player", count)}: tutti quelli delle squadre della società, ognuno una volta, i ` +
            "migliori per primi.",
    },

    /** The export of the Changes view: a CSV file of the changes its search and filters show. */
    changes: {
      buttonTitle: "Scrivi le modifiche mostrate dall'elenco in un file CSV",
      title: "Esporta modifiche",
      /** What the export covers: everything the list's search and filters select, or, with none on, the whole history. */
      scope: (count, filtering) =>
        count === 0
          ? "Nessuna modifica corrisponde alla ricerca e ai filtri."
          : filtering
            ? `${changeCount(count)}: ciò che selezionano la ricerca e i filtri, dalla più recente.`
            : `${changeCount(count)}: l'intera cronologia di questa carriera, dalla più recente.`,
      contents:
        "Per ogni modifica: l'ora (locale, con il suo scarto da UTC), il nome e l'UID, il campo, il valore " +
        "precedente e quello nuovo come li conserva il gioco e come sono mostrati qui, le note che l'elenco " +
        "riporta sotto, la modifica multipla di cui faceva parte, quando è stata annullata e se risale a una " +
        "sessione precedente ed è nel gioco. Nel gioco non cambia nulla.",
      done: (count, file) => `Esportat${feminine(count)} ${changes(count)} in ${file}`,
    },
  },

  massEdit: {
    button: "Modifica multipla",
    buttonTitle: "Cambia i valori di tutto ciò che l'elenco mostra, prima con un'anteprima",
    title: {
      player: "Modifica multipla dei giocatori",
      staff: "Modifica multipla dello staff",
      club: "Modifica multipla delle società",
    },

    // A cosa si applica
    scope: (entity, total) =>
      `${entityCount(entity, total)} mostrat${agreeing(entity, total)} ora dall'elenco (ricerca e filtri)`,
    scopeAll: (shown) => `Cioè tutti i risultati, non solo le prime ${format(shown)} righe sullo schermo.`,
    scopeClub: (entity, total, club) =>
      total === 1
        ? `${nouns[entity].feminine ? "L'unica" : "L'unico"} ${nouns[entity].one} della società ${club}`
        : `${nouns[entity].feminine ? "Le" : "I"} ${entityCount(entity, total)} della società ${club}`,
    scopeNone: (entity) =>
      `${nouns[entity].feminine ? "Nessuna" : "Nessun"} ${nouns[entity].one} corrisponde alla ricerca e ai filtri, quindi non c'è nulla da cambiare.`,
    scopeTooMany: (entity, total, limit) =>
      `${nouns[entity].feminine ? "Le" : "I"} ${entityCount(entity, total)} mostrat${agreeing(entity, total)} dall'elenco sono più di quanti ne accetti una modifica multipla ` +
      `(${format(limit)}). Restringi prima la ricerca o i filtri.`,
    loadingFields: "Lettura dei campi…",
    fieldsFailed: (reason) => `Non è stato possibile leggere i campi: ${reason}`,
    applyTo: "Applica a",
    targetPicked: (count) => `Le righe selezionate (${format(count)})`,
    targetView: (count) => `Le righe visibili (${format(count)})`,
    targetAll: (count) => `Tutti i risultati (${format(count)})`,
    scopePicked: (entity, total) => `Selezionati nell'elenco: ${entityCount(entity, total)}`,
    scopeView: (entity, total) => `Visibili nell'elenco: ${entityCount(entity, total)}`,

    // I campi da cambiare
    groups: {
      ability: "Abilità",
      technical: "Attributi tecnici",
      mental: "Attributi mentali",
      physical: "Attributi fisici",
      goalkeeping: "Attributi da portiere",
      hidden: "Attributi nascosti",
      feet: "Piedi",
      coaching: "Attributi di allenamento",
      knowledge: "Attributi di conoscenza",
      medical: "Attributi medici",
      positions: "Ruoli",
      personality: "Personalità",
      reputation: "Reputazione",
      international: "Nazionale",
      contract: "Contratto",
      facilities: "Strutture",
      finances: "Finanze",
      stadium: "Stadio",
      traits: "Caratteristiche",
      health: "Area medica",
      other: "Altro",
    },
    fieldsLabel: "Campi da cambiare",
    row: (position) => `Modifica ${position}`,
    field: "Campo",
    operation: "Operazione",
    operations: { set: "Imposta a", add: "Aggiungi", scale: "Porta a %", addYears: "Aggiungi anni" },
    values: { set: "Valore", add: "Quantità", scale: "Percentuale", addYears: "Anni" },
    addTitle: "Si aggiunge a ogni valore così come è mostrato; un numero negativo toglie",
    addPointsTitle: "Punti percentuali aggiunti a ogni valore (70% più 10 fa 80%); un numero negativo toglie",
    rangeHint: (min, max) => `${format(min)}–${format(max)}`,
    amountHint: (max) => `±${format(max)}`,
    ofCurrent: "% dell'attuale",
    percentTitle: "Una percentuale del valore attuale: 100 lo lascia com'è, 110 lo alza di un decimo, 50 lo dimezza",
    addYearsTitle:
      "Anni aggiunti a ogni data; un numero negativo la sposta indietro, e il 29 febbraio può diventare 28",
    years: "anni",
    invalidAdd: (min, max) => `Inserisci un numero intero da ${format(min)} a ${format(max)}`,
    invalidPercent: (min, max) => `Inserisci una percentuale intera da ${min} a ${max}`,
    invalidYears: (min: number, max: number) => `Inserisci un numero intero di anni da ${format(min)} a ${format(max)}`,
    dateSetOnly: "Una data si può solo impostare o spostare di anni",
    yearsDateOnly: "Solo una data si può spostare di anni",
    addField: "Aggiungi un campo",
    addFieldFull: (max) => `Una modifica multipla cambia al massimo ${max} campi`,
    remove: "Rimuovi questo campo",
    removeLast: "Una modifica multipla ha bisogno di almeno un campo",

    // L'anteprima
    preview: "Anteprima",
    previewing: "Anteprima in corso…",
    previewBlocked: "Compila ogni campo con un valore valido per vedere l'anteprima",
    summary: (entity, preview) =>
      [
        preview.changes === 0
          ? "Nessuna modifica"
          : `${changeCount(preview.changes)} per ${format(preview.targets - preview.unchanged)} su ` +
            entityCount(entity, preview.targets),
        preview.unchanged > 0 &&
          (preview.unchanged === 1
            ? "1 ha già questi valori"
            : `${format(preview.unchanged)} hanno già questi valori`),
        preview.skippedCount > 0 && valuesLeftAlone(preview.skippedCount),
      ]
        .filter(Boolean)
        .join(" · "),
    tableLabel: "Modifiche che farebbe la modifica multipla",
    columns: { name: "Nome", field: "Campo", change: "Modifica", reason: "Motivo" },
    more: (count) => `e altri ${format(count)}`,
    skippedHeading: valuesLeftAlone,
    skippedLabel: "Valori che la modifica multipla lascia invariati",

    // Applica e annulla
    apply: "Applica",
    applying: "Applicazione…",
    applyTitle: (count) => `Scrive ${changeCount(count).toLowerCase()} nel gioco`,
    applyFirst: "Prima guarda l'anteprima della modifica multipla",
    applyNothing: "L'anteprima non ha modifiche da scrivere",
    hint: "Nel gioco non cambia nulla finché non applichi.",
    applied: (count) =>
      count === 0 ? "Non è stata scritta nessuna modifica" : `${changes(count)} applicat${feminine(count)}`,
    failure: (name, label, reason) => `${name} · ${label}: ${reason}`,
    undo: "Ripristina i valori di prima",
    undoing: "Ripristino…",
    undoTitle: "Riscrive nel gioco i vecchi valori di questa modifica multipla",
    undone: (count) =>
      count === 0 ? "Non è stato annullato nulla" : `${changes(count)} annullat${feminine(count)}`,
    undoFailure: (who, reason) => `${who}: ${reason}`,
    changeNumber: (id) => `Modifica ${id}`,
    close: "Chiudi",
  },

  comparison: {
    compare: "Confronta",
    add: "Aggiungi al confronto",
    remove: "Togli dal confronto",
    full: (max) => `Un confronto contiene al massimo ${max} giocatori. Togline uno per aggiungere questo giocatore.`,

    trayLabel: "Giocatori da confrontare",
    removePlayer: (name) => `Togli dal confronto: ${name}`,
    clear: "Azzera",
    open: (count) => `Confronta (${count})`,

    title: "Confronto",
    hint: "In ogni riga è evidenziato il valore migliore: il più alto, o il più basso dove più basso è meglio.",
    tooFew: "Aggiungi almeno due giocatori per confrontarli.",
    pick: "Scegli con chi confrontare",
    pickHint: (max) => `Cerca un giocatore e sceglilo. Si confrontano fino a ${max} giocatori, fianco a fianco.`,
    loading: "Caricamento dei giocatori…",
    tableLabel: "Valori dei giocatori a confronto",
    highest: "il più alto",
    lowest: "il più basso",
    profile: "Profilo",
    close: "Chiudi",
  },

  move: {
    button: "Trasferisci",
    buttonTitle: "Trasferisce questo giocatore in un'altra società nel gioco, anche a pagamento se vuoi",

    // La finestra
    title: "Trasferimento",
    from: "Da",
    to: "A",

    modeLabel: "Trasferimento, prestito, sposta subito o scambio",
    modeMove: "Sposta subito",
    modeSwap: "Scambia con un giocatore",
    modeArrange: "Trasferimento",
    arrangeNote:
      "Il gioco fa il trasferimento al giorno successivo, come fa con i suoi: la cronologia del giocatore conserva le " +
      "partite di questa stagione con la vecchia società, riporta la nuova società con il costo, e il gioco paga il " +
      "costo.",
    moveNote:
      "L'editor lo sposta subito. La cronologia del gioco non lo riporta: questa stagione appare sotto la nuova " +
      "società, senza costo.",
    arrangeUnavailable:
      "Questa versione del gioco, o questo sistema, non permette all'editor di preparare un trasferimento che farà il " +
      "gioco: Sposta subito lo sposta subito.",
    arrangeChecking: "Controllo del trasferimento… la prima volta, trovare i trasferimenti del gioco richiede qualche secondo.",
    movesOn: (date) => `Il gioco fa lo spostamento il ${date}`,
    sellOn: "Percentuale su totale prossima cessione",
    sellOnTip: "Alla prossima cessione, il club cedente riceve questa quota del prezzo.",
    sellOnSummary: (percent: number) => `${percent}% della prossima cessione`,
    sellOnInvalid: "Inserisci una percentuale da 1 a 50.",
    profitShare: "Percentuale sul guadagno della prossima cessione",
    profitShareTip: "Se il prossimo prezzo supera quello attuale, il club cedente riceve questa quota della differenza.",
    profitShareSummary: (percent: number) => `${percent}% del guadagno sulla prossima cessione`,
    profitShareInvalid: "Inserisci una percentuale sul guadagno da 1 a 50.",
    oneShare: "Il gioco paga solo una delle due percentuali: svuota l'altra per usare questa.",
    arrangeFee: (amount) => `Costo ${amount}, pagato dal gioco quel giorno`,
    arrangeContract: (wage, expires) => `Contratto: ${wage} fino al ${expires}`,
    arrangeDoes: [
      "Concordato ora: il gioco fa lo spostamento quando arriva al giorno successivo",
      "La sua cronologia conserva le partite di questa stagione con la vecchia società e riporta la nuova società con il costo",
      "Il gioco paga il costo quel giorno, come per i suoi trasferimenti",
      "Contratto con la nuova società da quel giorno; stipendio e scadenza cambiano solo se ne imposti di nuovi",
      "Riportato in Modifiche, dove un solo ripristino lo annulla fino a quel giorno",
    ],
    arrangeButton: "Prepara trasferimento",

    modeLoan: "Prestito",
    loanNote: "Il gioco fa il prestito al suo giorno successivo, come i suoi; poi torna al suo club.",
    loanChecking: "Controllo del prestito…",
    loanOn: (date: string) => `Il gioco fa il prestito il ${date}`,
    loanUntil: (date: string) => `Il prestito dura fino al ${date}`,
    loanWage: (money: string, share: number) => `Il club paga ${money} (${format(share)}% del suo stipendio)`,
    loanMonthlyFee: (money: string) => `Canone mensile ${money}`,
    loanOption: (money: string) => `Opzione d'acquisto a ${money}`,
    loanThirdClub: (club: string, date: string) =>
      `Ha lasciato ${club} il ${date}. Se ci ha giocato in questa stagione, il gioco può annullare in una finestra di mercato un prestito a un terzo club; uno di ritorno al ${club} va.`,
    loanDoes: [
      "Concordato ora: il gioco fa il prestito quando arriva al giorno successivo",
      "La sua storia riporta il prestito, e il giorno dopo l'ultimo torna al suo club",
      "Il club paga la sua parte di stipendio e il canone mensile, se lo imposti",
      "Con un'opzione, a fine prestito il club che lo accoglie può riscattarlo a quell'importo",
    ],
    loanDoesHeading: "Cosa fa il prestito",
    loanHint: "Nel gioco non cambia nulla finché non premi Prepara prestito.",
    loanButton: "Prepara prestito",
    loanLastDay: "Ultimo giorno del prestito",
    loanLastDayHint: "Il giorno dopo torna al suo club",
    loanShare: "Quota di stipendio pagata",
    loanShareHint: "La paga il club che lo accoglie; il resto il suo club",
    loanShareInvalid: "Inserisci un numero intero da 0 a 100",
    loanMonthly: "Canone mensile",
    loanOptionFee: "Opzione d'acquisto",
    loanOptionFeeHint: "A fine prestito il club che lo accoglie può riscattarlo a questo importo; vuoto: nessuna",

    // La scelta del club
    searchLabel: "Cerca la società in cui trasferirlo",
    resultsLabel: "Società trovate",
    searching: "Ricerca delle società…",
    searchFailed: (reason) => `Non è stato possibile cercare le società: ${reason}`,
    more: (count) => `e altri ${format(count)}; scrivi per restringere la ricerca`,
    change: "Scegli un'altra società",

    // Il costo
    feeHeading: "Costo",
    fee: "Costo del trasferimento",
    feeHint: "Lascialo vuoto per un trasferimento a parametro zero",
    feeInvalid: (max) => `Inserisci un importo intero, da 0 a ${max}`,
    pays: (club, fee, balance, budget) =>
      `${club} paga ${fee}: saldo ${balance}${budget === null ? "" : `, budget trasferimenti ${budget}`}`,
    receives: (club, fee, balance) => `${club} incassa ${fee}: saldo ${balance}`,
    noFinances: (club) => `${club} non ha finanze nel gioco: il suo denaro resta com'è`,

    // Il contratto
    wageInvalid: "Inserisci un importo intero, 0 o più",
    expiresInvalid: "Inserisci una data",

    // Cosa dice la finestra del trasferimento
    chooseClub: "Scegli la società in cui trasferire il giocatore.",
    fixTerms: "Correggi prima il costo o i valori del contratto.",
    checking: "Verifica del trasferimento…",
    route: (from, to) => `${from} → ${to}`,
    doesHeading: "Cosa fa il trasferimento",
    does: [
      "Entra nella prima squadra della nuova società",
      "Contratto datato dalla data del gioco; numero di maglia azzerato",
      "Esce dalle liste dei trasferimenti e dei prestiti",
      "Stipendio e scadenza del contratto cambiano solo se ne imposti di nuovi",
      "Il costo esce dal saldo e dal budget trasferimenti della società che compra ed entra nel saldo della società che vende",
      "Una fascia di capitano nella vecchia società resta vuota",
      "La cronologia dei trasferimenti del gioco non lo riporta ancora",
      "Compare in Modifiche, dove un solo annullamento toglie il trasferimento e il costo",
    ],

    // Un club con la lista della rosa piena
    noRoom: (club) => `${club} non ha posto nella rosa.`,
    noRoomInfoLabel: "Perché?",
    noRoomInfo:
      "L'editor ingrandisce una lista della rosa piena dove può, ma questa non può ingrandirla: un giocatore deve " +
      "andarsene per fare posto.",
    noRoomNeed: (player, club) => `Perché ${player} possa arrivare, un giocatore deve lasciare ${club}.`,
    releaseChoice: "Svincola:",
    releasePickLabel: "Giocatore da svincolare",
    releaseOutcome: "→ diventa svincolato",
    injuredTag: "infortunato",
    captainTag: "capitano",
    swapChoice: "Fanne uno scambio:",
    swapChoiceOutcome: (club) => `questo giocatore va a ${club}`,
    moveAndRelease: (name) => `Trasferisci e svincola ${name}`,
    makeRoomDoes: [
      "Entra nella prima squadra della nuova società, al posto del giocatore svincolato",
      "Il giocatore svincolato lascia ogni squadra di quella società e il suo contratto finisce: diventa svincolato",
      "Contratto datato dalla data del gioco; numero di maglia azzerato",
      "Esce dalle liste dei trasferimenti e dei prestiti",
      "Stipendio e scadenza del contratto cambiano solo se ne imposti di nuovi",
      "Il costo esce dal saldo e dal budget trasferimenti della società che compra ed entra nel saldo della società che vende",
      "Una fascia di capitano che uno dei due aveva nella società che lascia resta vuota",
      "La cronologia dei trasferimenti del gioco non lo riporta ancora",
      "Compare in Modifiche come una sola modifica, dove un solo annullamento toglie il trasferimento, lo svincolo e " +
        "il costo",
    ],

    // Lo scambio con un giocatore del club
    swapTitle: "Scambio con un giocatore",
    swapWith: "Scambia con",
    playerSearchLabel: "Cerca il giocatore con cui scambiarlo",
    playerSearch: "Cerca i giocatori di questa società per nome",
    playersLabel: "Giocatori trovati",
    playersSearching: "Ricerca dei giocatori…",
    playersSearchFailed: (reason) => `Non è stato possibile cercare i giocatori: ${reason}`,
    playersEmpty: (query) =>
      query === "" ? "Questa società non ha giocatori." : `Nessun giocatore di questa società corrisponde a «${query}».`,
    changePlayer: "Scegli un altro giocatore",

    // Cosa dice la finestra dello scambio
    swapContract: "Ogni giocatore tiene il suo contratto; stipendi e scadenze non cambiano.",
    staffButtonTitle: "Sposta questo membro dello staff in un'altra società nel gioco",
    staffChooseClub: "Scegli la società in cui spostare questo membro dello staff.",
    staffContract: "Mantiene ruolo, stipendio e scadenza del contratto; il contratto è datato dalla data del gioco.",
    staffJob: "Ruolo",
    staffJobChoose: "Scegli un ruolo…",
    staffJobKept: (job) => `${job} (lo mantiene)`,
    staffNewJob:
      "Prende il nuovo ruolo e mantiene stipendio e scadenza del contratto; il contratto è datato dalla data del gioco.",
    staffDoes: [
      "Entra nella nuova società dove c'è il ruolo: nello staff medico, tecnico o degli osservatori, oppure come " +
        "direttore sportivo o allenatore, che una società che ne ha già uno non accetta",
      "Stesso stipendio e stessa scadenza; il contratto è datato dalla data del gioco",
      "Un allenatore che lascia una squadra ne lascia vuoto il posto, che la società riempirà; la dirigenza è lasciata " +
        "al gioco",
      "Compare in Modifiche, dove si può annullare",
    ],
    staffSignButtonTitle: "Tessera per una società nel gioco questo membro dello staff, che non ha una società",
    staffSignTitle: "Tessera un membro dello staff",
    staffSignChooseClub: "Scegli la società per cui tesserarlo.",
    staffSignChooseJob: "Scegli il ruolo che avrà nella società.",
    staffSignTerms:
      "Lasciali vuoti per lo stipendio del membro dello staff della società con il ruolo più simile al suo e un contratto " +
      "fino alla fine della prossima stagione.",
    staffSignRoute: (to) => `Senza società → ${to}`,
    staffSignContract: (wage, expires) => `Nuovo contratto: ${wage} fino al ${expires}`,
    staffSignDoes: [
      "Entra nella società dove c'è il ruolo: nel suo reparto, ingrandito se è pieno, oppure come direttore sportivo o " +
        "allenatore, se non ne ha uno",
      "Un nuovo contratto dalla data del gioco, in uno degli spazi liberi per i contratti del gioco stesso, come lo " +
        "crea il gioco",
      "Modellato sul contratto del membro dello staff della società con lo stesso ruolo (altrimenti dello stesso reparto, " +
        "altrimenti di chiunque) più vicino alla sua abilità",
      "Il tuo stipendio e la tua scadenza, oppure lo stipendio di quel contratto e la fine della prossima stagione; " +
        "nessuna clausola o bonus",
      "Compare in Modifiche, dove un solo annullamento toglie tutto",
    ],
    swapChooseClub: "Scegli la società del giocatore con cui scambiarlo.",
    swapChoosePlayer: "Scegli il giocatore con cui scambiarlo.",
    swapChecking: "Verifica dello scambio…",
    swapRoute: (player, from, to, other) => `${player}: ${from} → ${to}\n${other}: ${to} → ${from}`,
    swapDoesHeading: "Cosa fa lo scambio",
    swapDoes: [
      "Ognuno entra nella prima squadra della società dell'altro",
      "Contratti datati dalla data del gioco; numeri di maglia azzerati",
      "Entrambi escono dalle liste dei trasferimenti e dei prestiti",
      "Una fascia di capitano nelle vecchie società resta vuota",
      "Non si paga nessun costo; la cronologia della carriera non viene aggiornata",
      "Compare in Modifiche come una sola modifica, che annulla entrambi gli spostamenti",
    ],

    // Il tesseramento di uno svincolato
    signButtonTitle: "Tessera questo svincolato per una società nel gioco",
    signTitle: "Tessera uno svincolato",
    signChooseClub: "Scegli la società per cui tesserare il giocatore.",
    signChecking: "Verifica del tesseramento…",
    signTerms:
      "Lasciali vuoti per lo stipendio del giocatore della società più vicino alla sua abilità e un contratto fino alla " +
      "fine della prossima stagione.",
    signRoute: (to) => `Svincolato → ${to}`,
    signContract: (wage, expires, status) => `Nuovo contratto: ${wage} fino al ${expires}, ${status}`,
    signDoesHeading: "Cosa fa il tesseramento",
    signDoes: [
      "Entra nella prima squadra della società; una lista della rosa piena viene ingrandita",
      "Un nuovo contratto dalla data del gioco, in uno degli spazi liberi per i contratti del gioco stesso, come lo " +
        "crea il gioco",
      "Modellato sul contratto del giocatore della società più vicino alla sua abilità: stesso tipo di contratto e stesso " +
        "stato in rosa",
      "Il tuo stipendio e la tua scadenza, oppure lo stipendio di quel giocatore e la fine della prossima stagione",
      "Nessun numero di maglia, bonus fedeltà, clausola o bonus",
      "La cronologia dei trasferimenti del gioco non lo riporta ancora",
      "Compare in Modifiche, dove un solo annullamento toglie tutto",
    ],
    signHint: "Nel gioco non cambia nulla finché non premi Tessera.",
    sign: "Tessera",
    signing: "Tesseramento…",

    // Il piè di pagina
    hint: "Nel gioco non cambia nulla finché non premi Trasferisci.",
    arrangeHint: "Nel gioco non cambia nulla finché non premi Prepara trasferimento.",
    moveNowHint: "Nel gioco non cambia nulla finché non premi Sposta subito.",
    move: "Trasferisci",
    moving: "Trasferimento…",
    cancel: "Annulla",
    swapHint: "Nel gioco non cambia nulla finché non premi Scambia.",
    swap: "Scambia",
    swapping: "Scambio…",
  },

  ties: {
    heading: "Nazionalità e vivaio",
    nationalities: "Seconde nazionalità",
    trainedInNation: "Vivaio nazionale",
    trainedAtClub: "Vivaio del club",
    workPermit: "Senza permesso di lavoro in",
    none: "Nessuna",
    rules: {
      1: "Cresciuto nel vivaio 15-21",
      2: "Cresciuto nel vivaio 0-21",
      5: "Cresciuto nel vivaio 15-21 (esclusi i prestiti)",
      10: "Cresciuto nel vivaio 0-19 (1 anno)",
    },
    rule: (code) => `Regola vivaio ${format(code)}`,

    // Il pulsante sotto il gruppo e la finestra che apre
    change: "Cambia",
    changeTitle: "Cambia nel gioco le seconde nazionalità di questo giocatore e il suo stato di cresciuto nel vivaio",
    title: "Nazionalità e vivaio",
    hint: "Ogni modifica viene scritta subito nel gioco e compare in Modifiche, dove si può annullare.",
    full:
      "Il gioco ha fatto la lista di questo giocatore grande quanto basta per ciò che contiene: una nazionalità o una " +
      "formazione si può cambiare o togliere, ma non aggiungere.",
    nationOf: (name) => `Nazione al posto di ${name}`,
    ruleOf: (name) => `Regola vivaio per ${name}`,
    remove: "Togli",
    removeTitle: (name) => `Togli ${name}`,
    addNationality: "Aggiungi una nazionalità…",
    addNation: "Aggiungi una nazione…",
    addPermit: "Aggiungi un paese senza permesso di lavoro…",
    daysLeft: (days) => (days === 1 ? "1 giorno rimasto" : `${format(days)} giorni rimasti`),
    permitInfoLabel: "Cosa fa?",
    permitInfo:
      "Il gioco permette ai giocatori dell'Unione Europea che erano in Inghilterra o in Scozia prima della Brexit di " +
      "giocarci senza permesso di lavoro, per un certo numero di giorni. Un giocatore a cui dai questo non ha bisogno " +
      "del permesso di lavoro per giocare in quel paese, per tanti giorni quanti ne restano ai loro (dieci anni dove " +
      "nessuno nel salvataggio ce l'ha).",
    newRule: "Regola vivaio della nuova nazione",
    add: "Aggiungi",
    changeClub: "Cambia società",
    changeClubTitle: (name) => `Lo fa cresciuto in un'altra società al posto di ${name}`,
    clubInsteadOf: (name) => `Società al posto di ${name}`,
    addClub: "Aggiungi una società…",
    addClubTitle: "Lo fa cresciuto in una società in più",
    newClub: "Nuova società",
    pickAnother: "Scegline un altro",
    newClubRule: "Regola vivaio della nuova società",
    cancel: "Annulla",
    working: "Scrittura nel gioco…",
    close: "Chiudi",
  },

  clauses: {
    change: "Cambia",
    changeTitle: "Cambia nel gioco i bonus e le clausole di questo giocatore",
    title: "Bonus e clausole",
    hint: "Ogni modifica viene scritta subito nel gioco e compare in Modifiche, dove si può annullare.",
    full:
      "Il gioco ha fatto la lista di questo contratto grande quanto basta per ciò che contiene: un bonus o una " +
      "clausola si può cambiare o togliere, ma non si può aggiungere una clausola di rescissione.",
    amountOf: (name) => `Importo di ${name}`,
    conditionOf: (name) => `Condizione di ${name}`,
    save: "Salva",
    remove: "Togli",
    removeTitle: (name) => `Togli ${name}`,
    addRelease: "Aggiungi una clausola di rescissione",
    releaseAmount: "Importo della nuova clausola di rescissione",
    add: "Aggiungi",
    outOfRange: (max) => `Inserisci un numero intero da 0 a ${max}.`,
    working: "Scrittura nel gioco…",
    close: "Chiudi",
  },

  release: {
    button: "Svincola",
    buttonTitle: "Svincola questo giocatore dalla sua società nel gioco: diventa svincolato",
    staffButtonTitle: "Svincola questo membro dello staff dalla sua società nel gioco: resta senza società",

    // La finestra
    title: "Svincolo",
    from: "Lascia",
    checking: "Verifica dello svincolo…",
    ready: (club) => `${club} → svincolato`,
    staffReady: (club) => `${club} → disoccupato`,
    doesHeading: "Cosa fa lo svincolo",
    does: [
      "Lascia ogni squadra della società e il contratto finisce: uno svincolato che qualsiasi società può tesserare",
      "Nessuno viene pagato",
      "Una fascia di capitano nella società resta vuota",
      "La cronologia dei trasferimenti del gioco non lo riporta",
      "Compare in Modifiche, dove un solo annullamento riporta il giocatore con lo stesso contratto",
    ],
    staffDoes: [
      "Lascia subito lo staff della società e il contratto finisce: disoccupato, come lo staff senza società del gioco",
      "Nessuno viene pagato",
      "Un posto da allenatore o da direttore sportivo resta vuoto, che la società riempirà",
      "Compare in Modifiche, dove un solo annullamento lo riporta con lo stesso contratto",
    ],

    // Il piè di pagina
    hint: "Nel gioco non cambia nulla finché non premi Svincola.",
    release: "Svincola",
    releasing: "Svincolo…",
    cancel: "Annulla",
  },

  rename: {
    button: "Rinomina",
    buttonTitle: "Cambia i nomi di questa persona nel gioco",

    // La finestra
    title: "Rinomina",
    loading: "Lettura dei nomi…",
    first: "Nome",
    last: "Cognome",
    common: "Nome comune",
    commonHint:
      "Il nome che il gioco mostra al posto di nome e cognome, come per Pedri o Vinícius Júnior. Lascia vuoto per nessuno",
    full: "Nome completo",
    fullHint: "Il nome per intero, come lo riporta il profilo. Lascia vuoto per nessuno",
    none: "Nessuno",
    required: "Non può essere vuoto",
    tooLong: (max: number) => `Troppo lungo: al massimo ${max} byte`,
    noRoom:
      "Al momento il gioco non ha posto per un altro nome nuovo di questo tipo: salva la partita, ricarica il salvataggio e riprova",
    unavailable: "L'editor non può cambiare i nomi in questa versione del gioco",
    doesHeading: "Cosa fa",
    does: [
      "Il gioco mostra il nuovo nome quando premi Continua nel gioco",
      "Il nome resta quando salvi la partita",
      "Un nuovo nome, cognome o nome comune entra nelle tabelle dei nomi del gioco, dove il gioco lo usa solo per questa persona",
      "Compare in Modifiche, una riga per nome, dove Ripristina rimette il nome precedente",
    ],

    // Il piè di pagina
    hint: "Nel gioco non cambia nulla finché non premi Rinomina.",
    rename: "Rinomina",
    renaming: "Rinomina in corso…",
    cancel: "Annulla",
  },

  permanent: {
    title: "Rendi definitivo il prestito",
    stays: "Resta presso",
    leaves: "Lascia",
    checking: "Verifica…",
    doesHeading: "Cosa fa",
    does: [
      "Resta dove gioca, da oggi sotto contratto con quella società, alle condizioni qui sopra",
      "Mantiene il numero di maglia e lo stato in rosa che ha lì",
      "Lascia ogni squadra della sua società e il prestito finisce",
      "La cronologia dei trasferimenti del gioco non lo riporta",
      "Compare in Modifiche come un trasferimento, dove un solo annullamento ripristina il prestito",
    ],
    optionFee: (money) => `Compilato dal diritto di riscatto del prestito: ${money}`,
    hint: "Nel gioco non cambia nulla finché non premi Rendi definitivo.",
    confirm: "Rendi definitivo",
    confirming: "In corso…",
    cancel: "Annulla",
  },

  recall: {
    title: "Richiama dal prestito",
    from: "In prestito presso",
    to: "Torna a",
    doesHeading: "Cosa fa il richiamo",
    does: (parent) => [
      "Oggi diventa l'ultimo giorno del prestito: a fine giornata il gioco chiude il prestito da solo",
      `Continua di un giorno nel gioco e tornerà alla sua società, ${parent}`,
      "Fino ad allora compare in Modifiche, dove un annullamento rimette la vecchia scadenza del prestito",
    ],
    termsHeading: "Nel gioco",
    notRecallable: (parent) => `Il prestito non permette a ${parent} di richiamarlo`,
    notTerminable: "Il prestito non può finire in anticipo",
    worksAnyway:
      "Il richiamo qui funziona lo stesso: non passa dal richiamo del gioco, sposta l'ultimo giorno del prestito",
    dropsOption: (club, amount) =>
      `Il diritto di riscatto di ${club} per ${amount} viene tolto: altrimenti, alla fine del prestito, il gioco ` +
      `potrebbe cederlo a ${club}`,
    hint: "Nel gioco non cambia nulla finché non premi Richiama.",
    confirm: "Richiama",
    confirming: "Richiamo…",
    cancel: "Annulla",
  },

  batchTraits: {
    title: "Caratteristiche della squadra",
    addMode: "+ Aggiungi alla rosa",
    removeMode: "- Rimuovi dalla rosa",
    addHint: "Applica le caratteristiche selezionate ai giocatori della squadra che non le hanno. Le caratteristiche esistenti rimangono invariate.",
    removeHint: "Rimuove le caratteristiche selezionate dai giocatori della squadra che le hanno. Le altre caratteristiche non vengono toccate.",
    noneSelected: "Nessuna caratteristica selezionata in questa modalità",
    selectedCount: (count: number) => (count === 1 ? "1 caratteristica selezionata" : `${format(count)} caratteristiche selezionate`),
    deselectAll: "Deseleziona tutto",
    oppositeModeNote: "Selezionata nell'altra modalità",
    applyNote: (players: number) => `Si applica a ${format(players)} giocatori · Si può annullare con 1 clic`,
    emptySquad: (players: number) => `Rosa di ${format(players)} giocatori`,
    cancel: "Annulla",
    apply: "Applica",
    applying: "Applicazione in corso…",
  },

  squad: {
    teamsLabel: "Squadra",
    teams: {
      first: "Prima squadra",
      b: "Squadra B",
      age: (limit) => `U${limit}`,
      other: (place) => `Squadra ${place}`,
    },
    noTeams: "Questa società non ha squadre.",
    loading: "Lettura della rosa…",
    empty: "Nessun giocatore in questa squadra.",

    // Sopra la tabella
    players: (count) => playerCount(count),
    averageAge: (age) => `età media ${age}`,
    averageEnergy: (value: string) => `energia media ${value}`,
    averageMorale: (value: string) => `morale medio ${value}`,
    captains: (captain, viceCaptain) => `Capitano: ${captain} · Vice capitano: ${viceCaptain}`,

    // Le azioni su tutta la squadra
    actionsLabel: "Azioni su tutta la squadra",
    healAll: (injured) =>
      injured === 0 ? "Guarisci tutti" : `Guarisci tutti (${format(injured)} infortunat${masculine(injured)})`,
    healAllTitle: "Guarisce ogni infortunio di ogni giocatore di questa squadra",
    healNone: "Nessuno in questa squadra è infortunato",
    liftAll: (banned) =>
      banned === 0 ? "Revoca squalifiche" : `Revoca squalifiche (${format(banned)} squalificat${masculine(banned)})`,
    liftAllTitle: "Revoca ogni squalifica di ogni giocatore di questa squadra",
    liftNone: "Nessuno in questa squadra è squalificato",
    inspireAll: "Motiva tutti",
    inspireAllTitle: "Porta a 20, il massimo, il morale di ogni giocatore e toglie i suoi motivi di scontento",
    cohesionWithout: (count: number) =>
      count === 1
        ? "1 giocatore non ha ancora affiatamento con la società"
        : `${format(count)} giocatori non hanno ancora affiatamento con la società`,
    maxCohesion: "Massimo affiatamento",
    maxCohesionTitle:
      "Porta a 100, il massimo, l'affiatamento con la società di ogni giocatore; il gioco lo mostra quando va avanti",
    cohesionNone:
      "Non leggibile: questa versione del gioco non è stata verificata, oppure nessun giocatore ha affiatamento con la società",
    maxTactics: "Tattica al massimo",
    customTactics: "Imposta tattica",
    customTacticsTitle:
      "Imposta in percentuale del massimo quanto ogni giocatore di questa squadra conosce la tattica che gioca, nelle otto aree della schermata Efficacia tattica",
    tacticsDialog: {
      title: "Imposta familiarità tattica",
      description:
        "Imposta quanto ogni giocatore di questa squadra conosce la tattica che gioca, nelle otto aree tattiche.",
      percentage: "Familiarità",
      range: "Un numero intero da 10 a 100",
      presets: "Valori comuni",
      hint:
        "Dal 10%, il minimo che la schermata mostra per un'opzione, al 100%. Gli attributi restano come sono. Le aree " +
        "tornano a calare man mano che l'allenamento invecchia, dopo circa sei settimane, e un'altra tattica chiede un " +
        "altro clic. Il gioco le mostra quando va avanti: premi Continua nel gioco",
      apply: "Imposta",
      applying: "Impostazione…",
      cancel: "Annulla",
    },
    maxTacticsTitle:
      "Fa conoscere al meglio a ogni giocatore la tattica della squadra; cala dopo circa sei settimane, come l'allenamento",
    tacticsNone:
      "Non leggibile: questa versione del gioco non è stata verificata, oppure la squadra non gioca una tattica scelta da te",
    tacticsUntrained: (count: number) =>
      count === 1
        ? "1 giocatore non si allena (per esempio perché infortunato): il suo storico di allenamento resta com'è"
        : `${format(count)} giocatori non si allenano (per esempio perché infortunati): il loro storico di allenamento resta com'è`,
    refreshAll: "Rigenera tutti",
    refreshAllTitle:
      "Porta al 100% energia e forma partita di ogni giocatore e lo fa riposare del tutto (stanchezza -500)",
    batchTraits: "Caratteristiche della rosa",
    batchTraitsTitle: "Aggiungi o rimuovi movimenti preferiti per i giocatori di questa squadra",
    maxAll: "Attributi al massimo",
    maxAllTitle:
      "Porta ogni attributo di ogni giocatore al suo meglio: 20, e 1 per propensione agli infortuni e fallosità",
    atItsBest: "Squadra al top",
    atItsBestTitle:
      "Guarisce, motiva e rigenera tutti, massimo affiatamento e tattica al massimo con un clic; un solo Ripristina annulla",
    atItsBestSkipped: (step, reason) => `${step} saltato: ${reason}`,
    destroy: "Squadra a pezzi",
    destroyTitle:
      "Porta al peggio morale, forma, affiatamento e conoscenza della tattica di ogni giocatore; prima chiede conferma",
    destroySteps: {
      demoralize: "Morale e felicità",
      exhaust: "Energia e forma partita",
      minCohesion: "Affiatamento",
      minTactics: "Tattica",
    },
    moreActions: "Altre azioni",
    moreActionsTitle: "Le azioni su tutta la squadra, una alla volta",
    chooseButtons: "Scegli i pulsanti…",
    chooseButtonsTitle: "Scegli quali azioni sono pulsanti nella riga",
    buttonsDialog: {
      title: "Pulsanti nella riga",
      note: "Un'azione spuntata è un pulsante; le altre sono in Altre azioni.",
      reset: "Ripristina",
      close: "Chiudi",
    },
    destroyDialog: {
      title: "Mandare la squadra a pezzi?",
      doesHeading: "Per ogni giocatore dell'elenco, anche quelli in prestito altrove",
      does: [
        "Morale a 1, il minimo; felicità e felicità per il minutaggio a -100",
        "Energia allo 0%, forma partita al 35% e stanchezza a 1000",
        "Affiatamento con la società a 1, per chi ce l'ha",
        "Quanto conosce la tattica al minimo, se scegli tu la tattica della squadra",
      ],
      keeps: "Nessun valore migliora. Attributi, infortuni e squalifiche restano come sono.",
      ownClub: "È una squadra della tua società.",
      hint: "Un solo Ripristina annulla tutto, prima che il gioco vada avanti.",
      cancel: "Annulla",
    },
    hint:
      "Le azioni riguardano ogni giocatore dell'elenco, anche quelli in prestito altrove. Si possono annullare anche " +
      "nella vista Modifiche.",

    // Il congelamento di tutta la squadra
    freezeLabel: "Congela tutta la squadra",
    freezeAttributes: "Congela gli attributi",
    freezeAttributesTitle:
      "Gli attributi di ogni giocatore di questa squadra non peggiorano finché l'app è aperta e connessa",
    freezeFitness: "Congela energia e forma",
    freezeFitnessTitle:
      "Energia e forma partita di ogni giocatore non calano finché l'app è connessa; usa prima Rigenera tutti per il 100%",
    freezePositions: "Congela i ruoli",
    freezePositionsTitle:
      "Le valutazioni per ruolo di ogni giocatore restano come sono finché l'app è aperta e connessa",
    frozenCount: (frozen, total) => `${format(frozen)} su ${format(total)}`,
    freezeHint:
      "Il congelamento riguarda ogni giocatore dell'elenco e lo segue ovunque vada. L'app se lo ricorda per questo " +
      "salvataggio.",
    frozeAttributes: (count) =>
      count === 0 ? "I loro attributi erano già congelati" : `Congelati gli attributi di ${playerCount(count)}`,
    unfrozeAttributes: (count) => `Scongelati gli attributi di ${playerCount(count)}`,
    frozeFitness: (count) =>
      count === 0
        ? "La loro energia e la loro forma erano già congelate"
        : `Congelate energia e forma di ${playerCount(count)}`,
    unfrozeFitness: (count) => `Scongelate energia e forma di ${playerCount(count)}`,
    frozePositions: (count) =>
      count === 0 ? "I loro ruoli erano già congelati" : `Congelati i ruoli di ${playerCount(count)}`,
    unfrozePositions: (count) => `Scongelati i ruoli di ${playerCount(count)}`,
    boost: "Potenzia per la partita",
    boostTitle: "Ogni attributo al massimo finché il giorno nel gioco non cambia, poi torna com'era; tieni l'app aperta",
    boostLooking: "Cerco la partita di oggi della squadra…",
    boostNoMatch: (next) =>
      next === null
        ? "Solo nel giorno di una partita, e il gioco non ha programmato partite per questa squadra"
        : `Solo nel giorno di una partita: la prossima di questa squadra è il ${next}`,
    boostDone: (count) =>
      count === 0 ? "Erano già potenziati" : `Potenziati gli attributi di ${playerCount(count)} fino al cambio di giorno`,
    boostPutBack: (count) => `Attributi di ${playerCount(count)} tornati com'erano`,

    // Cosa ha fatto un'azione, sotto i pulsanti
    written: (count) => `${changes(count)} scritt${feminine(count)}`,
    refused: (name, reason) => `${name}: ${reason}`,
    undo: "Ripristina",
    undoTitle: "Riscrive nel gioco i vecchi valori di queste modifiche",

    // Capitani
    captainShort: "C",
    viceCaptainShort: "VC",
    menuLabel: (name) => `Fascia di capitano di ${name}`,
    menuTitle: "Fascia di capitano",
    makeCaptain: "Nomina capitano",
    makeViceCaptain: "Nomina vice capitano",
    nowCaptain: (name) => `Ora il capitano è ${name}`,
    nowViceCaptain: (name) => `Ora il vice capitano è ${name}`,
    noCaptain: "Ora nessuno è capitano",
    noViceCaptain: "Ora nessuno è vice capitano",

    // La tabella
    tableLabel: (team) => `Giocatori di ${team}`,
    openProfile: "Apri il profilo del giocatore",
    columns: {
      name: "Nome",
      position: "Ruolo",
      age: "Età",
      currentAbility: "AA",
      potentialAbility: "AP",
      condition: "Energia",
      matchSharpness: "Forma",
      jadedness: "Stanch.",
      morale: "Morale",
      cohesion: "Affiat.",
      tactics: "Tattica",
      actions: "Fascia di capitano",
    },
    sortBy: (by) => `Ordina per ${by}`,
    sortNames: {
      name: "nome",
      position: "ruolo",
      age: "età",
      currentAbility: "abilità attuale",
      potentialAbility: "abilità potenziale",
      condition: "energia",
      matchSharpness: "forma partita",
      jadedness: "stanchezza",
      morale: "morale",
      cohesion: "affiatamento",
      tactics: "familiarità tattica",
    },

    // Le etichette dopo un nome, con il loro significato come testo al passaggio del mouse
    injured: "Infortunato",
    injuredTitle: (count) => (count === 1 ? "1 infortunio" : `${format(count)} infortuni`),
    banned: "Squalificato",
    bannedTitle: (count) => (count === 1 ? "1 squalifica" : `${format(count)} squalifiche`),
    unrest: "Malumori",
    unrestTitle: (count) =>
      count === 1
        ? "1 compagno è scontento per causa sua; Rimuovi tutto, nel suo profilo, lo risolve quando il gioco va avanti"
        : `${format(count)} compagni sono scontenti per causa sua; Rimuovi tutto, nel suo profilo, lo risolve quando il gioco va avanti`,
    onLoan: "In prestito",
    onLoanTitle: "In prestito a un'altra società",
    loanee: "In prestito qui",
    loaneeTitle: "Qui in prestito da un'altra società",
    elsewhere: "Altrove",
    elsewhereTitle: "Gioca in un'altra squadra della società",
    boostedTag: "Potenziato",
    boostedTagTitle: "I suoi attributi sono al massimo finché il giorno nel gioco non cambia",
    frozen: "Congelato",
    frozenTitle: (attributes, fitness, positions) => {
      const frozen = [
        ...(attributes ? ["attributi"] : []),
        ...(fitness ? ["energia", "forma partita"] : []),
        ...(positions ? ["ruoli"] : []),
      ];
      const last = frozen.pop() ?? "";
      const listed = frozen.length > 0 ? `${frozen.join(", ")} e ${last}` : last;
      return `Congelati: ${listed}`;
    },
  },

  game: {
    name: "Football Manager",
    storefronts: {
      gamePass: "Game Pass",
      steam: "Steam",
      epic: "Epic Games",
      unknown: "Negozio sconosciuto",
    },
    steamBuild: (id) => `build ${id}`,
  },

  scouting: {
    nav: "Osservatori",
    reading: "Lettura della tua società…",
    refresh: "Aggiorna",
    refreshTitle: "Rilegge la società dal gioco",
    searching: "Ricerca…",
    none: "—",
    perPeriod: {
      weekly: "/sett.",
      monthly: "/mese",
      yearly: "/anno",
    },
    openProfile: "Apri il profilo",
    freeAgent: "Svincolato",
    loan: "Prestito",
    header: {
      transferBudget: "Budget trasferimenti",
      wageRoom: "Margine stipendi",
      wageBudget: "Budget stipendi",
      squad: "Rosa",
      averageAge: "Età media",
      players: (count) => playerCount(count),
    },
    tabs: {
      label: "Sezioni degli osservatori",
      recommend: "Consigli di mercato",
      opportunities: "Occasioni",
      similar: "Giocatori simili",
      depth: "Profondità della rosa",
      departures: "Giocatori da cedere",
      youth: "Nuovi giovani",
    },
    status: {
      missing: "Scoperto",
      thin: "Corto",
      fine: "Adeguato",
      crowded: "Affollato",
    },
    lines: {
      goalkeeper: "Portiere",
      centreBack: "Difensore centrale",
      fullBack: "Terzino",
      wingBack: "Esterno",
      defensiveMidfield: "Centrocampo difensivo",
      centralMidfield: "Centrocampo centrale",
      attackingMidfield: "Centrocampo offensivo",
      wide: "Fascia",
      striker: "Attaccante",
    },
    depthLines: {
      gk: "Portieri",
      dc: "Difensori centrali",
      rightBack: "Terzini destri",
      leftBack: "Terzini sinistri",
      dm: "Centrocampisti difensivi",
      mc: "Centrocampisti centrali",
      rightWing: "Ali destre",
      leftWing: "Ali sinistre",
      amc: "Centrocampisti offensivi",
      st: "Attaccanti",
    },
    positionTip: (line, count, target, status) =>
      `${line}: ${format(count)} in rosa (di solito ${format(target)}) — ${status}`,
    brief: {
      heading: "Che cosa cerchi?",
      pitch: "Ruolo",
      legend: "I punti mostrano com'è messa la rosa in ogni reparto.",
      inPossession: "In possesso",
      outOfPossession: "Non in possesso",
      anyRole: "Qualsiasi — il ruolo migliore per ogni giocatore",
      purpose: "Per",
      filters: "Filtri",
      minAge: "Età min",
      maxAge: "Età max",
      maxFee: "Costo max",
      minProbability: "Probabilità",
      anyProbability: "Qualsiasi",
      noFreeAgents: "Niente svincolati",
    },
    purposes: {
      firstTeam: "Prima squadra",
      rotation: "Turnover",
      future: "Futuro",
      any: "Tutti",
    },
    purposeTips: {
      firstTeam: "Meglio del tuo miglior giocatore in questo ruolo",
      rotation: "Bravo quanto la tua seconda scelta, a un prezzo ragionevole",
      future: "21 anni o meno, con margini di crescita",
      any: "Chiunque sia adatto",
    },
    ask: {
      before: "Consigli per ",
      after: "",
      anyRole: "il ruolo migliore per giocatore",
    },
    own: {
      heading: "Nella tua rosa",
      empty: "Nessuno nella tua rosa gioca qui.",
      position: "Ruolo",
    },
    summary: (candidates, eligible, shown, purpose) =>
      `${format(candidates)} giocatori possono giocare qui · ${format(eligible)} adatti a «${purpose}» · ` +
      `${format(shown)} consigliati`,
    how: {
      label: "Come viene fatto questo elenco?",
      note: (rule, count) =>
        `Giocatori valutati 10 o più in questo ruolo (non della tua società né degli altri allenatori umani) che ${rule}. I migliori ${count} sono mostrati per idoneità (70%) e probabilità (30%); Turnover pesa le due cose allo stesso modo, Futuro conta anche il potenziale. Fai clic sul titolo di una colonna per ordinare.`,
    },
    purposeRules: {
      firstTeam: "sono più adatti al ruolo del tuo miglior giocatore lì",
      rotation: "sono adatti almeno quanto la tua seconda scelta",
      future: "hanno 21 anni o meno e margini di crescita (potenziale di almeno 15 sopra l'abilità)",
      any: "sono comunque adatti",
    },
    sortBy: (by) => `Ordina per ${by}`,
    sortNames: {
      rank: "l'ordine dell'osservatore",
      name: "nome",
      age: "età",
      ca: "abilità attuale",
      pa: "abilità potenziale",
      fit: "idoneità",
      probability: "probabilità",
      fee: "costo",
      similarity: "somiglianza",
      gain: "incremento",
    },
    backToScoutOrder: "Torna all'ordine dell'osservatore",
    showMore: (count) => `Mostra altri ${format(count)}`,
    playsFor: (club) => `gioca per ${club}`,
    empty: "Nessun consiglio per questo ruolo con queste impostazioni. Prova lo scopo Tutti o filtri più larghi.",
    columns: {
      rank: "#",
      ca: "AA",
      pa: "AP",
      player: "Giocatore",
      age: "Età",
      fit: "Idoneità",
      role: "Ruolo",
      probability: "Probabilità",
      fee: "Costo stim.",
      wage: "Stipendio",
      note: "Nota dell'osservatore",
      money: "Costo",
      gain: "Incremento",
      value: "Valore",
    },
    probabilityInfo:
      "Quanto è probabile che il giocatore venga nella tua società: una stima dal suo valore, contratto, società e reputazione.",
    probabilityInfoLabel: "Che cos'è la probabilità?",
    /** The hover of the Gain column. */
    gainTitle: "Di quanti punti salirebbe l'idoneità totale dei Migliori 11 con lui",
    fitTitle: (inPossession, outOfPossession, position) =>
      [
        inPossession !== null && `In possesso: ${inPossession}`,
        outOfPossession !== null && `Non in possesso: ${outOfPossession}`,
        `Ruolo: ${position}`,
      ]
        .filter(Boolean)
        .join("\n"),
    note:
      "L'idoneità usa i pesi degli attributi dell'editor per ogni ruolo; costi, stipendi e probabilità sono stime.",
    depth: {
      summary: (size, age, level) =>
        `${format(size)} giocatori${age === null ? "" : ` · età media ${age}`} · abilità media dei migliori undici ` +
        level,
      weak: "Sotto il livello della rosa",
      ageing: "In là con gli anni",
      cover: (names) => `Possono giocare qui anche: ${names}`,
      advice: "Chiedi consigli",
      adviceTitle: "Consigli di mercato per questo reparto",
      empty: "Nessuno",
      ability: "Abilità attuale",
      more: (count) => `+${format(count)} altri`,
      columns: {
        line: "Reparto",
        status: "Stato",
        count: "Giocatori",
        players: "Prima i migliori (abilità)",
        cover: "Possono giocare qui anche",
        age: "Età media",
      },
      countTitle: (count, target) =>
        `${format(count)} giocatori il cui ruolo migliore è in questo reparto; di solito una rosa ne ha ${format(target)}`,
      statusHelp: {
        missing: "Nessuno gioca qui.",
        thin: "Meno di quanti ne ha di solito una rosa; i giocatori che possono coprire valgono la metà.",
        fine: "Più o meno quanti ne ha di solito una rosa.",
        crowded: "Due o più giocatori oltre quanti ne ha di solito una rosa.",
      },
      attention: "Da guardare:",
      allFine: "Ogni reparto sembra equilibrato.",
      views: { label: "Mostra la rosa come", pitch: "Campo", table: "Tabella", eleven: "Migliori 11" },
      /** The Best XI view: the best eleven for the first team's tactic, with the second choices. */
      eleven: {
        nobody: "nessuno",
        total: (n: string) => `Idoneità totale ${n}`,
        leftOut: (names: string) => `Esclusi: ${names}`,
        withUnavailable: "Conta anche infortunati e squalificati",
      },
      pitchLabel: "La rosa in campo, reparto per reparto",
      coverCount: (count) => `${format(count)} ${count === 1 ? "può" : "possono"} coprire`,
      adviceFor: (position) => `Consigli di mercato per ${position}`,
    },
    departures: {
      intro: "I giocatori che il tuo osservatore lascerebbe andare, prima i più urgenti.",
      filter: "Consiglio",
      all: "Tutti",
      empty: "In questo momento il tuo osservatore non lascerebbe andare nessuno.",
      sortNames: {
        rank: "l'ordine dell'osservatore",
        name: "nome",
        age: "età",
        ca: "abilità attuale",
        pa: "abilità potenziale",
        value: "valore",
        wage: "stipendio",
        contract: "scadenza del contratto",
      },
      columns: {
        player: "Giocatore",
        age: "Età",
        ability: "Abilità",
        value: "Valore",
        wage: "Stipendio",
        contract: "Contratto fino al",
        advice: "Consiglio",
        reasons: "Motivi",
      },
      actions: { sell: "Vendi", loan: "Manda in prestito", release: "Svincola" },
      rank: (line, rank) => `${line} · ${rank}º`,
    },
    actions: {
      column: "Azioni",
      compare: "Confronta con la tua rosa",
      compareLabel: (name) => `Confronta ${name} con la tua rosa`,
      similar: "Trova giocatori simili",
      similarLabel: (name) => `Trova giocatori come ${name}`,
      report: "Rapporto dell'osservatore",
      reportLabel: (name) => `Rapporto dell'osservatore su ${name}`,
      replacement: "Trova un sostituto",
      replacementLabel: (name) => `Trova un sostituto per ${name}`,
      replacementTitle: "Giocatori come lui, che potrebbero prendere il suo posto",
    },
    why: {
      freeAgent: () => "Svincolato",
      expiring: (value) => `Il contratto scade tra ${value} ${value === "1" ? "giorno" : "giorni"}`,
      releaseClause: (value, against) =>
        against === null ? `Clausola di rescissione ${value}` : `Clausola di rescissione ${value} (valore ${against})`,
      unhappy: (value) =>
        value === "1" ? "Scontento nella sua società" : `Scontento nella sua società (${value} motivi)`,
      inTheRed: (value) => `La sua società è in rosso (${value})`,
      listed: () => "In lista trasferimenti",
      loanListed: () => "In lista prestiti",
      wonderkid: (value) => `Potenziale ${value}`,
    },
    verdicts: {
      better: "Meglio del tuo n. 1",
      close: "Vicino al tuo n. 1",
      below: "Peggio del tuo n. 1",
      none: "Nessuno nella tua rosa gioca qui",
    },
    chances: { likely: "Probabile che arrivi", possible: "Potrebbe arrivare", hard: "Difficile da ingaggiare" },
    opportunities: {
      kindsLabel: "Elenchi di occasioni",
      kinds: {
        bosman: "Bosman",
        releaseClause: "Clausole di rescissione",
        unhappy: "Scontenti",
        inTheRed: "Società in rosso",
        listed: "Lista trasferimenti",
        loanListed: "Lista prestiti",
        wonderkid: "Wonderkid",
      } satisfies Record<OpportunityKind, string>,
      hints: {
        bosman: "Svincolati e contratti che scadono entro sei mesi",
        releaseClause: "Clausola di rescissione sotto il suo valore",
        unhappy: "Scontento nella sua società",
        inTheRed: "La sua società ha bisogno di soldi",
        listed: "La sua società lo venderebbe",
        loanListed: "La sua società lo manderebbe in prestito",
        wonderkid: "19 anni o meno, con un grande futuro",
      } satisfies Record<OpportunityKind, string>,
      countLabel: "Giocatori in questo elenco",
      count: (count, more) => (more ? `${format(count)}+` : format(count)),
      position: "Ruolo",
      anyPosition: "Qualsiasi ruolo",
      maxAge: "Età max",
      maxFee: "Costo max",
      betterOnly: "Meglio del mio n. 1",
      betterOnlyTitle: "Solo giocatori più adatti al ruolo del tuo miglior giocatore lì",
      summary: (kind, lowest, highest, pool) =>
        `${kind} · giocatori con abilità ${lowest}–${highest}, intorno al livello della tua rosa · ${pool} esaminati`,
      how: {
        label: "Come sono fatti questi elenchi?",
        note: "Giocatori vicini al livello dei tuoi migliori undici (da 30 sotto a 45 sopra), non della tua società né degli altri allenatori umani, ognuno valutato nel ruolo in cui rende meglio o in quello che scegli tu. Ogni elenco è ordinato per idoneità e probabilità insieme.",
      },
      empty: "Nessuno in questo elenco con questi filtri.",
      emptyWonderkids: "Nessun wonderkid con questi filtri.",
      better: "Meglio del tuo n. 1 qui",
      columns: { position: "Ruolo", why: "Perché" },
    },
    similar: {
      intro:
        "Scegli un giocatore per trovarne altri come lui: si confrontano gli attributi dove ne ha bisogno il suo ruolo.",
      search: "Giocatore da confrontare",
      searchPlaceholder: "Cerca un giocatore per nome…",
      noMatch: "Nessun giocatore con questo nome.",
      quickPicks: "Oppure parti da uno dei tuoi giocatori:",
      change: "Scegli un altro giocatore",
      reference: "Giocatori come",
      position: "Confronta come",
      cheaper: "Più economici",
      cheaperTitle: "Solo giocatori che valgono meno di lui",
      younger: "Più giovani",
      youngerTitle: "Solo giocatori più giovani di lui",
      maxFee: "Costo max",
      value: "Valore",
      notForSale: "Non in vendita",
      doesNotPlay: (position) => `Non gioca come ${position}: si confrontano solo i suoi attributi.`,
      summary: (candidates, shown, position) => `${candidates} giocatori giocano come ${position} · i ${shown} più simili`,
      how: {
        label: "Come si misura la somiglianza?",
        note: "L'osservatore confronta gli attributi su cui si basano i ruoli della posizione, quelli chiave di più. Dove un giocatore è forte e dove è debole conta più del suo livello, quindi anche uno più economico o più giovane può essere molto simile.",
      },
      empty: "Nessuno di simile con queste impostazioni.",
      columns: { similarity: "Simile", value: "Valore" },
      similarityTitle: (value) => `${format(value)}% simile`,
    },
    compare: {
      title: "Confronta con la tua rosa",
      hint: (position, name) =>
        `Contro ${name}, il tuo miglior giocatore come ${position}. Prima gli attributi chiave del ruolo.`,
      noStarter: "Nessuno nella tua rosa gioca in questo ruolo.",
      starter: "Il tuo n. 1",
      candidate: "Candidato",
      inPossession: "In possesso",
      outOfPossession: "Non in possesso",
      add: "Aggiungi un giocatore",
      addNone: "Scegli dall'elenco…",
      remove: (name) => `Togli ${name} dal confronto`,
      removeShort: "Togli",
      scoutView: "Il parere dell'osservatore",
      rows: {
        fit: "Idoneità",
        position: (position) => `Come ${position}`,
        roleRating: (role) => `Come ${role}`,
        probability: "Probabilità",
        fee: "Costo stim.",
        wage: "Stipendio",
        contract: "Contratto fino al",
        verdict: "Verdetto",
      },
      ownPlayer: "Il tuo giocatore",
      roleAttributes: (roles) => `Gli attributi del ruolo: ${roles}`,
      keyAttribute: "Un attributo chiave del ruolo",
      versus: (difference) => `${difference} rispetto al tuo n. 1`,
      best: "il migliore",
      age: (age) => `${format(age)} anni`,
      allAttributes: "Tutti gli attributi",
      loading: "Lettura dei giocatori…",
      close: "Chiudi",
    },
    report: {
      title: (name) => `Rapporto dell'osservatore: ${name}`,
      hint: "Salvalo come immagine o copialo per condividerlo.",
      making: "Stesura del rapporto…",
      failed: (reason) => `Impossibile creare il rapporto: ${reason}`,
      alt: (name) => `Il rapporto dell'osservatore su ${name}`,
      save: "Salva come immagine",
      savePdf: "Salva come PDF",
      saving: "Salvataggio…",
      copy: "Copia l'immagine",
      copied: "Copiato negli appunti.",
      copyFailed: (reason) => `Impossibile copiare l'immagine: ${reason}`,
      similar: "Trova giocatori simili",
      saved: (file) => `Salvato come ${file}.`,
      open: "Apri",
      show: "Mostra nella cartella",
      close: "Chiudi",
      heading: "Rapporto dell'osservatore",
      age: (age) => `${format(age)} anni`,
      freeAgent: "Svincolato",
      contract: "contratto fino al",
      fit: "Idoneità",
      probability: "Probabilità",
      fee: "Costo stim.",
      abilities: "AA / AP",
      value: "Valore",
      role: "Ruolo",
      strengths: "Punti di forza",
      weaknesses: "Punti deboli",
      profile: "Carattere",
      note: "Nota dell'osservatore",
      similarity: (value) => `${format(value)}% simile`,
      footer: "Rapporto dell'osservatore FMLibreEditor · costi, stipendi e probabilità sono stime",
      traits: {
        consistent: "Costante",
        inconsistent: "Incostante",
        bigGames: "Giocatore da grandi partite",
        nervous: "Teso nelle grandi partite",
        injuryProne: "Soggetto a infortuni",
        robust: "Raramente infortunato",
        versatile: "Duttile",
        professional: "Professionista esemplare",
        ambitious: "Ambizioso",
        loyal: "Leale",
        hotHeaded: "Irascibile",
      },
    },
    /** "Nuovi giovani": i giocatori che il gioco ha creato nei nuovi giovani di una società, per giorno di arrivo, e le loro modifiche. */
    youth: {
      intro: "I giocatori che il gioco ha creato nei nuovi giovani della società e che sono ancora lì, per giorno di arrivo.",
      otherClub: "Guarda un'altra società",
      searchLabel: "Società da guardare",
      mine: "Torna alla mia società",
      intakesLabel: "Nuovi giovani",
      /** A day nothing says. */
      noDay: "Giorno sconosciuto",
      /** `best` is a name and the potential in brackets. */
      summary: (count, average, best) =>
        `${count === 1 ? "1 giocatore" : `${format(count)} giocatori`} · potenziale medio ${average} · migliore: ${best}`,
      lent: (count) => (count === 1 ? "1 in prestito" : `${format(count)} in prestito`),
      how: {
        label: "Come viene creato questo elenco?",
        note: "Giocatori creati dal gioco, arrivati in questa società a 17 anni o meno e non cresciuti in nessun'altra società, per giorno di arrivo. Quelli in prestito sono elencati; quelli venduti o lasciati andare no.",
      },
      unmarked:
        "L'editor non sa come questa versione del gioco segna i giocatori che crea: vengono elencati anche i giovani della società presi dal database del gioco.",
      empty: (club) => `${club} al momento non ha giocatori dei nuovi giovani.`,
      emptyHint: "I giocatori dei nuovi giovani compaiono qui finché sono in società. Guarda un'altra società per vedere i suoi nuovi giovani.",
      columns: {
        player: "Giocatore",
        position: "Ruolo",
        born: "Nato il",
        nation: "Nazionalità",
        city: "Città di nascita",
        ca: "AA",
        pa: "AP",
        actions: "Modifica",
      },
      age: (age) => `${format(age)} anni`,
      joinedAt: (age) => `arrivato a ${format(age)} anni`,
      onLoan: (club) => `In prestito presso ${club}`,
      youthContract: "Contratto giovanile",
      edit: (name) => `Modifica ${name}`,
      editor: {
        label: (name) => `Modifica di ${name}`,
        reading: "Lettura dei suoi valori…",
        dateOfBirth: "Data di nascita",
        nation: "Nazionalità",
        city: "Città di nascita",
        /** The city select of a player without a city: the game keeps none for him, and the editor sets none. */
        noCity: "Nessuna nel gioco",
        /** Above the cities of the nation picked: they are the ones people of the save were born in. */
        cityHint: "Città in cui sono nate persone di questo salvataggio",
        ca: "Abilità attuale",
        pa: "Abilità potenziale",
        save: "Salva",
        saving: "Salvataggio…",
        cancel: "Annulla",
        profile: "Profilo completo",
        profileTitle: "Ruoli, attributi e il resto, nel profilo del giocatore",
        nothing: "Niente da salvare: nessun valore è stato modificato.",
        saved: (count) => (count === 1 ? "1 modifica salvata." : `${format(count)} modifiche salvate.`),
        failed: (field, reason) => `${field}: ${reason}`,
        invalid: (field) => `${field}: non è un valore valido.`,
      },
      loading: "Lettura dei nuovi giovani…",
      failed: (reason) => `Impossibile leggere i nuovi giovani: ${reason}`,
    },
    roles: {
      bgk: "Portiere di costruzione",
      ngk: "Portiere senza rischi",
      sk: "Portiere libero",
      lhk: "Portiere bloccato",
      cb: "Difensore centrale",
      bcb: "Difensore centrale di costruzione",
      ncb: "Difensore centrale senza rischi",
      acb: "Difensore centrale avanzato",
      ocb: "Difensore centrale di inserimento",
      scb: "Difensore centrale di anticipo",
      ccb: "Difensore centrale di copertura",
      wcb: "Braccetto di difesa",
      fb: "Terzino",
      ifb: "Difensore centrale aggiunto",
      pfb: "Terzino di gamba",
      hfb: "Terzino bloccato",
      wb: "Esterno",
      iwb: "Mediano aggiunto",
      pwb: "Esterno di regia",
      awb: "Esterno offensivo",
      hwb: "Esterno bloccato",
      dm: "Centrocampista difensivo",
      hb: "Centrale aggiunto in costruzione",
      ddm: "Centrale aggiunto in difesa",
      pdm: "Mediano di quantità",
      wdm: "Mediano di copertura in fascia",
      bbm: "Tuttocampista",
      bbp: "Regista mobile",
      dlp: "Regista arretrato",
      cm: "Centrocampista centrale",
      pcm: "Centrocampista di quantità",
      scm: "Centrocampista di interdizione",
      chm: "Centrocampista d'inserimento",
      wcm: "Centrocampista centrale largo",
      ap: "Regista avanzato",
      am: "Centrocampista offensivo",
      oam: "Trequartista centrale avanzato",
      w: "Ala",
      if: "Attaccante che si accentra",
      iw: "Ala che si accentra",
      pw: "Regista largo",
      wfd: "Attaccante laterale",
      tw: "Ala tornante",
      iow: "Ala invertita d'attacco",
      wow: "Ala alta",
      cfd: "Centravanti",
      dlf: "Attaccante di manovra",
      chf: "Attaccante di movimento",
      p: "Attaccante d'area",
      tcf: "Centravanti di copertura",
      ocf: "Riferimento offensivo",
      gk: "Portiere",
      wm: "Esterno di centrocampo",
      tf: "Fulcro del gioco",
      fn: "Falso nove",
      ss: "Sottopunta",
      fr: "Fantasista",
      mp: "Regista di centrocampo",
      twm: "Interno di copertura",
      wowm: "Mezzala di supporto",
      wccm: "Interno di copertura in fascia",
      sdm: "Mediano di interdizione",
      socf: "Centravanti di movimento",
      tam: "Trequartista di copertura",
      prwb: "Esterno di gamba",
      swcb: "Braccetto di anticipo",
      cwcb: "Braccetto di copertura",
    },
    reasons: {
      listed: () => "In lista trasferimenti",
      freeAgent: () => "Svincolato",
      expiring: (value) => `Il contratto scade tra ${value} giorni`,
      releaseClause: (value) => `Clausola di rescissione ${value}`,
      fringe: () => "Non è un titolare nella sua società",
      keyPlayer: () => "Giocatore chiave nella sua società",
      unwanted: () => "In esubero nella sua società",
      overBudget: (value) => `${value} oltre il tuo budget`,
      stretch: (value) => `Appena oltre il budget (+${value})`,
      wageHigh: (value) => `Stipendio di ${value} oltre il tuo margine`,
      biggerClub: () => "Gioca in una società più grande",
      smallerClub: () => "Gioca in una società più piccola",
      reputationGap: () => "Un nome troppo grande per la tua società",
      ambitious: () => "Ambizioso: accetterebbe volentieri il salto",
      notForSale: () => "Non in vendita",
    },
    departureReasons: {
      surplus: (value) => `Reparto affollato (${value} giocatori)`,
      belowLevel: () => "Sotto il livello della rosa",
      ageing: (value) => `In là con gli anni (${value})`,
      expiring: (value) => `Il contratto scade tra ${value} giorni`,
      highWage: (value) => `Stipendio alto per il suo ruolo (${value})`,
      unhappy: () => "Scontento",
      lowMorale: () => "Morale basso",
      blocked: () => "Ha bisogno di giocare per crescere",
      unwanted: () => "Stato in rosa: in esubero",
      listed: () => "Già in lista trasferimenti",
    },
  },

  /** Recipes (`RecipeMenu`): see `en.ts`. */
  recipes: {
    button: "Ricette",
    buttonTitle: "Insiemi di modifiche già pronti, con anteprima",
    names: {
      wonderkid: "Crea un wonderkid",
      injuryProof: "A prova di infortuni",
      longCareer: "Allunga la carriera",
      richClub: "Rendi ricca la società",
      topFacilities: "Strutture al massimo",
    },
    notes: {
      wonderkid:
        "Fino a 21 anni: abilità potenziale almeno a 180, abilità attuale e attributi adatti all'età. I valori più " +
        "alti restano.",
      injuryProof: "Propensione agli infortuni a 1, integrità fisica a 20, resistenza almeno a 15, infortuni guariti.",
      longCareer:
        "Nessun ritiro previsto, contratto per almeno altri tre anni, integrità fisica a 20, professionalità " +
        "almeno a 18.",
      richClub: "Saldo, budget trasferimenti e budget stipendi al livello delle società più ricche.",
      topFacilities: "Tutte e cinque le strutture a 20.",
    },
    tooOld: (oldest: number) => `Per giocatori di ${oldest} anni o meno`,
    command: (recipe: string) => `Ricetta: ${recipe}`,
    working: "Calcolo delle modifiche…",
    summary: (changes: number, kept: number, left: number) =>
      [
        changeCount(changes),
        kept > 0 &&
          (kept === 1 ? "1 valore è già altrettanto buono" : `${format(kept)} valori sono già altrettanto buoni`),
        left > 0 && valuesLeftAlone(left),
      ]
        .filter(Boolean)
        .join(" · "),
    tableLabel: "Modifiche che farebbe la ricetta",
    keptHeading: (count: number) =>
      count === 1
        ? "1 valore resta com'è: è già altrettanto buono"
        : `${format(count)} valori restano come sono: sono già altrettanto buoni`,
    keptLabel: "Valori già altrettanto buoni",
    valueColumn: "Valore",
    leftLabel: "Ciò che la ricetta lascia invariato",
    undo: "Annulla questa ricetta",
    undoTitle: "Riscrive nel gioco tutto ciò che questa ricetta ha modificato",
    templates: "Modelli",
    template: "Modello",
    templateValues: (count: number) => (count === 1 ? "1 valore" : `${format(count)} valori`),
    templateNow: "Ora",
    templateAfter: "Dopo",
    templateTable: "Valori che il modello scriverebbe",
    templateNothing: "Niente da scrivere: i valori sono già gli stessi.",
    deleteTemplate: "Elimina modello",
    cancel: "Annulla",
    templateApplied: (written: number, refused: number) => `${written === 1 ? "1 valore scritto" : `${format(written)} valori scritti`}, ${format(refused)} rifiutat${refused === 1 ? "o" : "i"}`,
  },

  /** A player's development: the Development tab of his profile, the note under his abilities, the squad's arrows (see en.ts). */
  progress: {
    tabsLabel: "Sezioni del profilo del giocatore",
    openTab: "Apri la scheda Sviluppo",
    loading: "Lettura delle registrazioni…",
    failed: (reason: string) => `Impossibile leggere le registrazioni: ${reason}`,
    since: (date: string) => `dal ${date}`,
    change: (from: string, to: string, date: string) => `${from} → ${to} dal ${date}`,
    rangeLabel: "Periodo",
    ranges: { quarter: "3 mesi", year: "1 anno", all: "Tutto" },
    recorded: (count: number, first: string) => `Registrazioni: ${count} · la prima il ${first}`,
    abilityTitle: "Abilità",
    valueTitle: "Valore",
    attributesTitle: "Attributi cambiati",
    noAttributeChanges: (date: string) => `Nessun attributo è cambiato dal ${date}.`,
    gameGave: "Gioco",
    editorGave: "Editor",
    shares: (game: string, editor: string) => `Gioco ${game} · editor ${editor}`,
    emptyTitle: "Ancora niente con cui confrontare",
    emptyText:
      "Finché l'app è aperta, annota abilità, valore e attributi di tutti i giocatori una volta alla settimana del gioco. Continua a giocare con l'app aperta e qui vedrai come si sviluppa questo giocatore.",
    offTitle: "Nessuna registrazione per questo salvataggio",
    offText:
      "L'app tiene le registrazioni per un salvataggio in cui controlli un allenatore, su una versione del gioco i cui dati superano i suoi controlli.",
  },

  /** Development speed (see en.ts). */
  development: {
    label: "Ritmo di sviluppo",
    normal: "Normale",
    perMonth: (amount) => `+${amount} al mese`,
    mixed: "Misto",
    title: "L'abilità attuale minima che guadagna ogni mese, fino ad AP, con l'app aperta",
    info: {
      label: "Come funziona il ritmo di sviluppo?",
      note: "Guadagna almeno questa abilità attuale al mese; ciò che dà il gioco rientra nel conto. Si ferma al suo potenziale.",
    },
    set: (count, amount) => `Sviluppo +${amount} al mese per ${playerCount(count)}`,
    normalAgain: (count) => `Sviluppo normale per ${playerCount(count)}`,
    tagTitle: (amount) => `Guadagna almeno ${amount} di abilità attuale al mese con l'app aperta`,
    nationLabel: "Ritmo di sviluppo dei suoi giocatori",
    nationTitle: (count) => `Riguarda ${playerCount(count)} della nazione nel gioco, ovunque giochino`,
    target: {
      label: "Obiettivo",
      ability: "Abilità attuale da raggiungere",
      date: "Data entro cui raggiungerla",
      set: "Imposta",
      title: "Imposta il ritmo che lo porta a questa abilità attuale entro questa data",
    },
  },

  /** The command palette and the names of the keys in the keyboard shortcuts (see en.ts). */
  palette: {
    button: "Cerca",
    title: "Cerca o esegui un comando",
    placeholder: "Cerca giocatori, staff, società e comandi",
    placeholderCommands: "Cerca comandi",
    commands: "Comandi",
    recent: "Aperti di recente",
    favourites: "Preferiti",
    goTo: (list: string) => `Vai a ${list}`,
    searchList: "Cerca in questo elenco",
    editProfile: "Modifica questo profilo",
    doneEditing: "Termina la modifica di questo profilo",
    applyChanges: "Applica le modifiche a questo profilo",
    showAll: (count: number, list: string) => `Mostra tutti i ${format(count)} risultati in ${list}`,
    searching: "Ricerca…",
    empty: (query: string) => `Nessun risultato per “${query}”.`,
    notConnected: "Connettiti al gioco per cercare giocatori, staff e società.",
    failed: (reason: string) => `La ricerca non è riuscita: ${reason}`,
    hintMove: "Spostati",
    hintOpen: "Apri",
    hintClose: "Chiudi",
    undoLast: "Ripristina l'ultima modifica",
    redo: "Ripeti",
    keys: { ctrl: "Ctrl", shift: "Maiusc", enter: "Invio", escape: "Esc" },
    shortcuts: {
      menu: "Scorciatoie da tastiera…",
      title: "Scorciatoie da tastiera",
      action: "Azione",
      keys: "Tasti",
      press: "Premi i nuovi tasti",
      reset: "Ripristina",
      resetAll: "Ripristina tutto",
      taken: (keys, action) => `${keys} è già usato per ${action}`,
      reserved: (keys) => `${keys} è una scorciatoia di sistema`,
    },
  },

  /** "My club", the page the app opens on (see en.ts). */
  home: {
    nav: "La mia società",
    loading: "Ricerca della tua società…",
    failed: (reason: string) => `Non è stato possibile cercare la tua società: ${reason}`,
    manager: (name: string) => `Allenatore: ${name}`,
    following: "Una società che segui",
    nextMatch: (date: string) => `Prossima partita: ${date}`,
    atHome: "C",
    away: "T",
    atHomeTitle: "In casa",
    awayTitle: "In trasferta",
    opponentTitle: "Apri il profilo di questa società",
    clubsLabel: "Le tue società",
    openProfile: "Profilo della società",
    openProfileTitle: "Apri questa società nella scheda Società: strutture, finanze, stadio e altro",
    noClubTitle: "Non alleni nessuna società in questo salvataggio",
    noClubText:
      "Scegli invece una società da seguire qui: la sua rosa, chi ha bisogno di attenzione e le azioni su tutta la " +
      "squadra.",
    chooseAnother: "Scegli un'altra società",
    searchLabel: "Società da seguire",
    squad: "Rosa",
    cards: {
      label: "Chi ha bisogno di attenzione",
      lowMorale: "Morale basso",
      tired: "Stanchi",
      contracts: "Contratti in scadenza",
      injuredHint: "Giocatori con un infortunio",
      bannedHint: "Giocatori con una squalifica",
      lowMoraleHint: (below: string) => `Giocatori con il morale sotto ${below}`,
      tiredHint: (below: string) => `Giocatori con l'energia sotto ${below}`,
      contractsHint: (months: number) => `Giocatori il cui contratto scade entro ${months} mesi`,
      development: "Sviluppo",
      developmentHint: "Abilità attuale rispetto a un mese fa, dalle registrazioni settimanali dell'app",
      more: (count: number) => `e altri ${format(count)}`,
      listed: (title: string, count: number) =>
        `${title}: ${count === 1 ? "1 giocatore" : `${format(count)} giocatori`}`,
      showAll: "Mostra tutti",
      lowSharpness: "Forma bassa",
      lowCohesion: "Affiatamento basso",
      lowTactics: "Familiarità bassa",
      growth: "Margine di crescita",
      lowSharpnessHint: (below: string) => `Giocatori con la forma partita sotto ${below}`,
      lowCohesionHint: (below: string) => `Giocatori con l'affiatamento con la società sotto ${below}`,
      lowTacticsHint: (below: string) => `Giocatori con la familiarità tattica sotto ${below}`,
      unrestHint: "Giocatori di cui alcuni compagni sono scontenti",
      growthHint: (points: number) => `Giocatori con l'abilità potenziale almeno ${points} sopra quella attuale`,
      none: "Nessuno",
      choose: "Scegli le schede",
      chooseNote: "Una scheda spuntata è mostrata; le frecce cambiano l'ordine.",
      moveUp: (card: string) => `Sposta su ${card}`,
      moveDown: (card: string) => `Sposta giù ${card}`,
    },
  },

  /** What's new: what a version brings (see en.ts). */
  whatsNew: {
    title: (version: string) => `Novità della versione ${version}`,
    updated: "FMLibreEditor è stato aggiornato.",
    version: (version: string) => `Versione ${version}`,
    thanks: (names: string) => `Grazie a ${names}.`,
    allChanges: "Tutte le modifiche",
    allChangesTitle: "Apri su GitHub le note complete di questa versione",
    close: "Ho capito",
    link: "Novità",
    command: "Novità di questa versione",
    versions: {
      "0.6.1": [
        {
          title: "FM 27.2.1.",
          text: "L'aggiornamento del 15 dicembre è riconosciuto su Game Pass, Steam e Mac, e tutto funziona come prima.",
        },
      ],
      "0.6.0": [
        {
          title: "Più veloce, e niente più blocchi.",
          text: "La finestra non si ferma più mentre l'editor legge il gioco: la pausa più lunga è passata da 3,5 secondi a un cinquantesimo di secondo. Una ricerca risponde in circa 60 ms invece di 220, un profilo si apre in 60 invece di 170, e all'avvio l'app carica circa un settimo di quanto caricava prima.",
        },
        {
          title: "Tabelle.",
          text: "Gli elenchi mostrano tutte le righe, non solo le prime centinaia. Sposta, ridimensiona, nascondi e aggiungi colonne, ordina per più colonne e salva i layout con un nome. Seleziona più righe, fai clic destro su una riga per il suo menu e fai doppio clic su una cella per modificarne il valore lì stesso.",
        },
        {
          title: "Profili.",
          text: "Un profilo è diviso in schede sotto un'intestazione che resta ferma, e può occupare la finestra intera. Tienine aperti diversi come schede, bloccali, vai indietro e avanti o affiancane due. Passa il puntatore su un nome per un profilo ridotto e segna con una stella i tuoi preferiti.",
        },
        {
          title: "Carriere separate.",
          text: "Ciò che congeli, i ritmi di sviluppo, la cronologia delle modifiche e le registrazioni settimanali ora seguono il file di salvataggio, quindi la copia di una carriera salvata con un altro nome parte con i propri.",
        },
        {
          title: "Ritmo di sviluppo.",
          text: "+1, +2, +3 o +5 di abilità attuale al mese, oppure un'abilità da raggiungere entro una data, al posto dei valori da ×2 a ×10: ciò che dà il gioco rientra nel conto, quindi un mese porta ciò che dice il ritmo.",
        },
        {
          title: "Modifiche.",
          text: "Subito dopo una scrittura, un avviso offre Ripristina. Nella vista Modifiche puoi aggiungere una nota a una modifica, annullarne diverse insieme, riscrivere una modifica annullata, mettere segnalibri nella cronologia e salvare dei valori come modello da scrivere su qualcun altro.",
        },
        {
          title: "La mia società e Osservatori.",
          text: "La mia società mostra la prossima partita, le medie della squadra e chi si è sviluppato di recente, e scegli tu quali azioni sulla squadra diventano pulsanti. Osservatori ha i Migliori 11 per la tattica che usi e quanto li migliorerebbe un acquisto; la scheda Tattica di un giocatore elenca la sua idoneità per ogni ruolo.",
        },
        {
          title: "Altre novità.",
          text: "Impostazioni di Aspetto (scala, altezza delle righe, colori degli attributi, un colore d'accento dalla tua società, tre temi in più), scorciatoie da tastiera personalizzabili, più filtri per i giocatori, e le azioni sulla squadra e i congelamenti per una nazionale.",
        },
        {
          title: "Correzioni.",
          text: "Un giocatore di una squadra B non viene più scambiato per un giocatore in prestito: il suo trasferimento può essere organizzato per il giorno dopo.",
        },
      ],
      "0.5.7": [
        {
          title: "FM 27.2.0.",
          text: "L'aggiornamento del 9 dicembre è riconosciuto su Game Pass, Steam e Mac, e tutto funziona come prima.",
        },
        {
          title: "Ritmo di sviluppo.",
          text: "Scegli ×2, ×3, ×5 o ×10 per un giocatore nella sua scheda Sviluppo, per una squadra nella scheda Rosa o per i giocatori di una nazione nel profilo della sua nazionale: finché l'app è aperta, ogni aumento della loro abilità conta altrettante volte.",
        },
        {
          title: "Percentuali sulla prossima cessione.",
          text: "Il contratto di un giocatore mostra le percentuali della sua prossima cessione dovute ad altri club, e le finanze di un club quelle che gli spettano e quelle che portano i suoi giocatori. Quando organizzi un trasferimento, puoi dare al club che vende una percentuale sulla prossima cessione o sul guadagno.",
        },
        {
          title: "Dettagli del club.",
          text: "Il profilo di un club mostra gli spettatori, che puoi modificare, le rivalità e gli incassi e le spese voce per voce.",
        },
        {
          title: "Staff.",
          text: "Evita il ritiro che il gioco prevede per un membro dello staff, dagli un incarico in una delle squadre giovanili del suo club o cambia la sua data di nascita. I nomi nella scheda Staff di un club aprono il profilo, e la Modifica multipla da lì riguarda tutto lo staff.",
        },
        {
          title: "Lista giocatori.",
          text: "Un filtro Wonderkid pronto, un filtro dei giocatori generati, il valore come colonna da ordinare e filtrare e un filtro per nazione che può includere la seconda nazionalità. Il profilo di un giocatore mostra la personalità che gli dà il gioco.",
        },
        {
          title: "Altre novità.",
          text: "Cambia la regola delle sostituzioni di un campionato nella scheda Competizioni, guarda la classifica mondiale e i capitani delle nazionali e usa l'app in portoghese europeo. Gli osservatori conoscono tutti i ruoli della schermata tattica.",
        },
        {
          title: "Correzioni.",
          text: "Il margine stipendi degli Osservatori è il budget stipendi che resta al club nel gioco, le valutazioni usano il separatore decimale della tua lingua, e la finestra di trasferimento avvisa quando un prestito porterebbe un giocatore al terzo club della stagione, cosa che il gioco annulla.",
        },
      ],
      "0.5.6": [
        {
          title: "Non licenziabile.",
          text: "Rendi il tuo allenatore non licenziabile spuntando Non licenziabile nel suo profilo mentre lo modifichi.",
        },
        {
          title: "Le immagini del gioco.",
          text: "Loghi delle società, volti, bandiere e loghi delle competizioni arrivano dal gioco stesso quando i tuoi pacchetti grafici non li hanno.",
        },
        {
          title: "Potenzia per la partita.",
          text: "Nel giorno in cui una squadra gioca, Potenzia per la partita nella scheda Rosa porta al massimo gli attributi di tutti i giocatori, e l'app li rimette com'erano il giorno dopo.",
        },
        {
          title: "AA consigliata.",
          text: "Mentre modifichi un giocatore, accanto alla sua AA compare l'AA adatta ai suoi attributi e alle sue posizioni, e un clic la inserisce.",
        },
        {
          title: "Nazionali.",
          text: "Il profilo di una nazionale mostra i dati della sua nazione, e si possono cambiare la valutazione giovanile e le impostazioni della nazione.",
        },
        {
          title: "Altre novità.",
          text: "Rinomina i membri dello staff, imposta la familiarità tattica di una squadra a qualsiasi percentuale, scegli un tema chiaro o scuro e usa l'app in portoghese brasiliano. La scheda Osservatori conosce cinque ruoli in più, e la scheda Sviluppo aggiunge una registrazione ogni settimana di gioco finché l'app è aperta.",
        },
        {
          title: "Correzioni.",
          text: "Il denaro di una società si può di nuovo cambiare nei salvataggi in cui ogni modifica veniva rifiutata, gli errori dicono cosa è andato storto e le competizioni senza regole sulla rosa compaiono nella scheda Competizioni. Dopo che il gioco ha caricato un salvataggio, Ricarica i dati elenca le modifiche precedenti come quelle delle sessioni passate.",
        },
      ],
      "0.5.5": [
        {
          title: "FM 27.1.1.",
          text: "L'aggiornamento del 24 novembre è riconosciuto su Game Pass, Steam e Mac, e tutto funziona come prima. Quando uscirà un aggiornamento futuro, l'app continuerà a leggere le finanze delle società e la tattica in uso finché non arriverà una versione che lo conosce.",
        },
        {
          title: "Scheda Competizioni.",
          text: "Vedi e modifica le regole sulla rosa di ogni competizione, come quanti giocatori stranieri può registrare una rosa, per questa stagione e la prossima separatamente.",
        },
        {
          title: "Prestiti.",
          text: "La nuova opzione Prestito della finestra Trasferimento prepara un prestito per il giorno dopo nel gioco, durante una sessione di mercato o fuori. Scegli tu l'ultimo giorno, la quota dello stipendio pagata dall'altra società, un compenso mensile e, se vuoi, un'opzione d'acquisto.",
        },
        {
          title: "Ricette.",
          text: "Insiemi di modifiche già pronti per un giocatore o una società: Crea un wonderkid, A prova di infortuni, Allunga la carriera, Rendi ricca la società e Strutture al massimo. Ognuna mostra cosa cambierà prima di scrivere qualsiasi cosa, e un solo Ripristina la annulla.",
        },
        {
          title: "Sviluppo.",
          text: "L'app registra ogni giocatore una volta per settimana di gioco quando legge il gioco, e il profilo del giocatore lo mostra nella nuova scheda Sviluppo: abilità, potenziale, valore e attributi lungo la tua carriera.",
        },
        {
          title: "Squadre B.",
          text: "La scheda Rosa di una società mostra le sue squadre B dopo le proprie squadre, come il Castilla per il Real Madrid, e le azioni di squadra funzionano anche su di esse.",
        },
        {
          title: "Note più brevi.",
          text: "Le note dei pulsanti occupano una riga ciascuna, in un piccolo riquadro invece che in una lunga striscia attraverso la finestra.",
        },
      ],
      "0.5.4": [
        {
          title: "I trasferimenti nella carriera del giocatore.",
          text: "Trasferimento, ora la prima scelta quando sposti un giocatore, prepara il trasferimento per il giorno dopo nel gioco. Il gioco lo esegue come uno dei suoi: paga il costo del cartellino e registra il trasferimento nella storia della sua carriera, con le partite di questa stagione nella vecchia società in una riga a parte. Sposta subito lo sposta ancora all'istante.",
        },
        {
          title: "Squadra al top, e a pezzi.",
          text: "Nella scheda Rosa di una società, un solo clic guarisce, motiva e rigenera tutta la squadra e porta affiatamento e tattica al massimo; Squadra a pezzi, dopo una domanda, fa il contrario. Un solo Ripristina annulla l'una o l'altra, e le singole azioni sono in Altre azioni.",
        },
        {
          title: "Caratteristiche della rosa.",
          text: "Nella scheda Rosa di una società, sotto Altre azioni, Caratteristiche della rosa dà a tutti i giocatori della squadra le caratteristiche che scegli, o gliele toglie, e lascia le altre come sono. Un solo Ripristina lo annulla.",
        },
        {
          title: "Trasferisci tutto lo staff.",
          text: "La scheda Staff di una società trasferisce tutto il suo staff a un'altra società in una volta, ognuno nello stesso ruolo, e un solo Ripristina li riporta tutti indietro.",
        },
        {
          title: "Nazionali.",
          text: "La rosa della prima squadra di una nazionale ha Guarisci tutti, Motiva tutti e Rigenera tutti, e la sua tabella mostra energia, forma partita e morale.",
        },
        {
          title: "Sponsorizzazioni.",
          text: "Le finanze di una società elencano le sue sponsorizzazioni, in sola lettura: quanto paga ciascuna a stagione e in totale, la durata e cosa cambia con una retrocessione.",
        },
        {
          title: "Correzione.",
          text: "In alcune carriere il controllo dello staff falliva anche se lo staff era letto bene, lasciandolo in sola lettura e rifiutando guarigioni, Massimo affiatamento e Tattica al massimo. Ora passa.",
        },
      ],
      "0.5.3": [
        {
          title: "L'aggiornamento di FM27 del 17 novembre.",
          text: "Su Windows e macOS, Game Pass 0.9.2524.0 e la build Steam 26620374 sono versioni conosciute, e le finanze delle società e la tattica della tua squadra si leggono di nuovo dove l'aggiornamento le ha spostate.",
        },
        {
          title: "Nazionali.",
          text: "Il selettore sopra l'elenco delle società mostra le nazionali maschili e femminili di ogni paese: la rosa di una nazionale, le sue giovanili (Under 21, Under 20 e le altre) con le loro rose, e la reputazione di ciascuna, che puoi modificare.",
        },
        {
          title: "Montepremi del campionato.",
          text: "La panoramica di una società mostra quanto paga il suo campionato in questa stagione, per piazzamento finale e per partita, e gli importi si possono cambiare per tutte le società del campionato fino alla fine della stagione.",
        },
        {
          title: "Correzione.",
          text: "Un salvataggio con giovani nati dopo il 2020 non fallisce più il controllo che l'editor fa prima di scrivere.",
        },
      ],
      "0.5.2": [
        {
          title: "La mia società.",
          text: "L'app si apre sulla società che alleni: chi merita un'occhiata, il suo denaro e le azioni sulla rosa, tutto in un posto. Se non hai una società tua, puoi seguirne una.",
        },
        {
          title: "Tavolozza dei comandi.",
          text: "Ctrl+K (⌘K su Mac) trova un giocatore, un membro dello staff, una società o un comando, e con le scorciatoie ti sposti tra le schede.",
        },
        {
          title: "Osservatori.",
          text: "Occasioni sul mercato, giocatori simili a uno che lasceresti partire, un confronto con il tuo numero 1 nel suo ruolo, rapporti dell'osservatore da salvare come immagine o PDF, la rosa in campo e i nuovi giovani.",
        },
        {
          title: "Rinomina un giocatore.",
          text: "Nome, cognome, nome comune e nome completo. Il gioco tiene il nuovo nome nei suoi salvataggi.",
        },
        {
          title: "Contratti e staff.",
          text: "Prolunga un contratto di cinque anni con un clic, oppure aggiungi anni a molti con una modifica multipla. Svincola un membro dello staff, o tutto lo staff di una società, e riportali indietro con un solo Ripristina.",
        },
        {
          title: "Tattica al massimo.",
          text: "Nella scheda Rosa di una società, porta la familiarità tattica della squadra al massimo. I motivi di scontento ora sono scritti come li scrive il gioco.",
        },
        {
          title: "Le tue modifiche restano.",
          text: "Le modifiche di ogni carriera restano nella scheda Modifiche dopo un riavvio, e puoi cercarle, filtrarle ed esportarle.",
        },
        {
          title: "Filtri delle società.",
          text: "Nazione, campionato e reputazione. Modifica multipla ed Esporta prendono le società che l'elenco mostra.",
        },
        {
          title: "Russo e giapponese.",
          text: "Altre due lingue. Anche l'aggiornamento di Steam del 12 novembre è ora una build conosciuta.",
        },
      ],
    } as Record<string, { title: string; text: string }[]>,
  },

  career: {
    heldBack: "L'app non sa quale file di salvataggio sia, quindi per ora nulla è congelato o accelerato.",
    heldLast: (frozen, development) => {
      const parts = [
        frozen > 0 && (frozen === 1 ? "1 congelamento" : `${format(frozen)} congelamenti`),
        development > 0 && (development === 1 ? "1 ritmo di sviluppo" : `${format(development)} ritmi di sviluppo`),
      ].filter(Boolean);
      if (parts.length === 0) {
        return "L'ultima volta qualcosa era in attesa.";
      }
      const one = parts.length === 1 && frozen + development === 1;
      return `L'ultima volta ${one ? "era attivo" : "erano attivi"} ${parts.join(" e ")}.`;
    },
    turnOn: "Attiva",
    notNow: "Non ora",
    unseen: "L'app non ha mai visto questo file di salvataggio, quindi qui nulla è congelato o accelerato.",
    continueHint: "Se è una carriera che l'app conosce, continuala qui.",
    continueNamed: (name) => `Continua «${name}»`,
    continueEarlier: "Continua i salvataggi precedenti",
    brings: (frozen, development, count) =>
      [
        frozen > 0 && (frozen === 1 ? "1 congelamento" : `${format(frozen)} congelamenti`),
        development > 0 && (development === 1 ? "1 ritmo di sviluppo" : `${format(development)} ritmi di sviluppo`),
        count > 0 && changes(count),
      ]
        .filter(Boolean)
        .join(", "),
    newSave: "È un salvataggio nuovo",
    test: "Prova",
    menu: "Carriera…",
    title: "Carriera",
    name: "Nome",
    save: "Salva",
    noFile: "L'app non riesce a identificare il file di questo salvataggio, quindi non distingue la carriera da una sua copia.",
    testSave: "Salvataggio di prova",
    testNote: "Un salvataggio per fare prove. Indicato nella barra di stato.",
    frozen: (count) => `Congelati: ${format(count)}`,
    development: (count) => `Ritmi di sviluppo: ${format(count)}`,
    unfreezeAll: "Scongela tutto",
    allToNormal: "Tutti a Normale",
    unfrozen: (count) => `${format(count)} scongelati`,
    normalAgain: (count) => `${format(count)} tornati al ritmo del gioco`,
    close: "Chiudi",
    allSpeedsNormal: "Tutti i ritmi a Normale",
  },

  tableColumns: {
    menu: "Colonne",
    general: "Generale",
    reset: "Ripristina colonne",
    resize: (name: string) => `Ridimensiona ${name}`,
    sortKey: (place: number) => `Chiave di ordinamento ${place}`,
    layout: "Layout",
    layoutDefault: "Predefinito",
    layoutCustom: "Personalizzato",
    saveLayout: "Salva layout come…",
    layoutName: "Nome del layout",
    layoutPlaceholder: "Nome del layout",
    deleteLayout: "Elimina layout",
    replaceLayout: (name: string) => `Esiste già un layout con il nome «${name}». Vuoi sostituirlo?`,
    layoutsFull: (max: number) =>
      `Si possono salvare fino a ${max} layout. Eliminane prima uno, oppure sostituiscine uno con il suo nome.`,
    ready: {
      wonderkids: "Ricerca wonderkid",
      contracts: "Controllo contratti",
      hidden: "Attributi nascosti",
      transfers: "Lista trasferimenti",
      goalkeepers: "Analisi portieri",
      physical: "Rendimento fisico",
    },
  },

  listRows: {
    picked: (count) => count === 1 ? "1 selezionata" : `${format(count)} selezionate`,
    cut: (max) => `Maiusc+clic seleziona fino a ${format(max)} righe`,
    clear: "Deseleziona",
    menu: "Azioni della riga",
    open: "Apri profilo",
    favourite: "Aggiungi ai preferiti",
    unfavourite: "Rimuovi dai preferiti",
    copyUid: "Copia UID",
    copyName: "Copia nome",
    massEdit: "Modifica multipla…",
    cellChanges: "Modifiche nell'elenco",
    cellProblem: (name, problem) => `${name}: ${problem}`,
  },

  appearance: {
    menu: "Aspetto…",
    title: "Aspetto",
    scale: "Scala dell'interfaccia",
    density: "Densità delle tabelle",
    compact: "Compatta",
    normal: "Normale",
    comfortable: "Ampia",
    bands: "Colori degli attributi",
    bandColour: (from: number, to: number) => `Colore di ${from}–${to}`,
    limit: (band: number) => `Valore più alto della fascia ${band}`,
    reset: "Ripristina",
    clubAccent: "Colore d'accento dal mio club",
    clubAccentNote: "Prende il colore dallo stemma del tuo club.",
    clubTheme: "Tema dinamico del club",
    clubThemeNote: "Mostra i colori del club nel suo profilo e in quelli dei suoi giocatori.",
    close: "Chiudi",
  },

  profileTabs: {
    tabs: {
      overview: "Panoramica",
      attributes: "Attributi",
      tactics: "Tattica",
      contract: "Contratto",
      health: "Salute",
      personal: "Personale",
      progress: "Sviluppo",
      history: "Cronologia",
    },
    staffTabsLabel: "Sezioni del profilo dello staff",
    hasChanges: "ha modifiche",
    fullWindow: "Finestra intera",
    besideList: "Accanto all'elenco",
    none: "Nessuno",
    frozen: "Congelato",
    frozenParts: { attributes: "Attributi", fitness: "Energia e forma", positions: "Ruoli" },
    noHistory: "Qui non è ancora stato cambiato nulla con l'editor",
    roleFit: {
      title: "Idoneità al ruolo",
      showAll: (n: number) => `Mostra tutti (${format(n)})`,
      showFewer: "Mostra meno",
      lowestNote: "Alzare gli attributi chiave più bassi è ciò che alza di più l'idoneità.",
    },
  },

  openProfiles: {
    label: "Profili aperti",
    notApplied: "modifiche non applicate",
    close: "Chiudi scheda",
    pin: "Blocca scheda",
    unpin: "Sblocca scheda",
    menu: "Azioni della scheda",
    closeOne: "Chiudi",
    closeOthers: "Chiudi le altre",
    back: "Indietro",
    forward: "Avanti",
    noBack: "Nessun profilo precedente",
    noForward: "Nessun profilo successivo",
    pair: "Due profili affiancati",
    single: "Un profilo",
    openInTab: "Apri in una nuova scheda",
    reopen: "Riapri il profilo chiuso",
  },

  errors,
};
