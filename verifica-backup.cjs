/**
 * Prova l'esportazione e l'importazione di un Agent fuori da Foundry: cosa
 * finisce nel file, cosa un giocatore puo' rimettere e cosa no, che un file
 * scritto a mano non porti sulla scheda niente di storto.
 *
 * Come le altre verifiche **non ricopia niente**: le funzioni si estraggono
 * dal modulo (`verifica-sorgente.cjs`) e si esegue quelle.
 *
 *     node verifica-backup.cjs
 */

const vm = require("vm");

const sorgente = require("./verifica-sorgente.cjs");

function estrai(nome) {
  const m = new RegExp(`^(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-backup: ${nome}() non c'e' piu' nel modulo`);
  const fine = sorgente.indexOf("\n}\n", m.index);
  if (fine < 0) throw new Error(`verifica-backup: ${nome}() non si chiude`);
  return sorgente.slice(m.index, fine + 3);
}

function costante(nome) {
  const m = new RegExp(`^const ${nome} = [^;]+;`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-backup: la costante ${nome} non c'e' piu'`);
  return m[0];
}

const contesto = {};
vm.runInNewContext(
  [
    ...["FORMATO_BACKUP", "VERSIONE_BACKUP", "CHIAVI_BACKUP_PERSONALI", "CHIAVI_BACKUP_MASTER",
      "FORMA_BACKUP"].map(costante),
    ...["formaBackupGiusta", "datiBackup", "preparaBackup",
      "chiaveVoce", "vociFilo", "postaDaVoci", "cambiPerArchiviare"].map(estrai)
  ].join("\n") + "\nthis.esporta = { datiBackup, preparaBackup, VERSIONE_BACKUP, chiaveVoce, vociFilo, postaDaVoci, cambiPerArchiviare };",
  contesto);
const { datiBackup, preparaBackup, VERSIONE_BACKUP, chiaveVoce, vociFilo, postaDaVoci, cambiPerArchiviare } = contesto.esporta;

let falliti = 0;
let fatti = 0;
function prova(nome, condizione) {
  fatti += 1;
  if (condizione) return;
  falliti += 1;
  console.error(`FALLITO  ${nome}`);
}

const flag = {
  numero: "555-0142", handle: "Zero", gps: true, contatti: [{ id: "c1", nome: "Rogue" }],
  note: [], filo: [1, 2, 3, 4, 5].map(n => ({ idVoce: `v${n}`, quando: n })), appPossedute: ["ncpd"], appInstallate: ["ncpd"],
  casa: { alloggio: "conapt", arretrati: 2 }, qgProposte: [{ id: "q" }],
  medscan: { fino: 9 }, ziggurat: { citta: "Night City" }, sconosciuta: 1
};

/* --- il file ------------------------------------------------------------- */

const file = datiBackup(flag, { nome: "Zero", versioneModulo: "0.18.0", quando: 1000 });
prova("il file dice cos'e'", file.formato === "cprx-agent" && file.versione === VERSIONE_BACKUP);
prova("il numero non si esporta", !("numero" in file.dati));
prova("gli stati legati a un effetto non si esportano",
  !("medscan" in file.dati) && !("ziggurat" in file.dati));
prova("le proposte del QG e le chiavi sconosciute non si esportano",
  !("qgProposte" in file.dati) && !("sconosciuta" in file.dati));
prova("il resto si esporta", file.dati.handle === "Zero" && file.dati.casa.arretrati === 2
  && file.dati.appPossedute[0] === "ncpd");

// Il file passa da JSON, come nella realta': niente riferimenti condivisi.
const letto = JSON.parse(JSON.stringify(file));

/* --- il giocatore -------------------------------------------------------- */

const giocatore = preparaBackup(letto, { master: false });
prova("il giocatore rimette i dati personali",
  giocatore.scrivi.handle === "Zero" && giocatore.scrivi.contatti.length === 1 && giocatore.scrivi.gps === true);
prova("ma non le App comprate", !("appPossedute" in giocatore.scrivi) && giocatore.saltate.includes("appPossedute"));
prova("ne' casa e arretrati", !("casa" in giocatore.scrivi) && giocatore.saltate.includes("casa"));
prova("e non le toglie nemmeno", !giocatore.togli.includes("appPossedute") && !giocatore.togli.includes("casa"));
prova("importare sostituisce: quello che il file non ha si toglie",
  giocatore.togli.includes("lavori") && giocatore.togli.includes("nomeVero"));

/* --- il master ----------------------------------------------------------- */

const master = preparaBackup(letto, { master: true, limiteFilo: 3 });
prova("il master rimette anche le App e la casa",
  master.scrivi.appPossedute?.[0] === "ncpd" && master.scrivi.casa?.arretrati === 2);
prova("l'archivio si taglia al limite, tenendo le piu' recenti",
  master.scrivi.filo.map(v => v.idVoce).join() === "v3,v4,v5");
prova("nessuno importa il numero",
  !("numero" in preparaBackup({ ...letto, dati: { ...letto.dati, numero: "555-9999" } }, { master: true }).scrivi));

const gladiatore = { ...letto, dati: { ...letto.dati, gladiatore: "attoreCheNonCe" } };
prova("un gladiatore che in questo mondo non c'e' si salta",
  preparaBackup(gladiatore, { master: true, gladiatoreValido: () => false }).saltate.includes("gladiatore"));

/* --- i file storti ------------------------------------------------------- */

// HusTool e lo storico di 4Tify sono liste: prima la forma si aspettava
// un oggetto e lo storico dei lavoretti si scartava sempre.
const liste = { ...letto, dati: { ...letto.dati,
  hustool: [{ id: "h1", esito: "bene", paga: 10 }],
  fortifyStorico: [{ id: "f1", bersaglio: "muretto" }],
  alex: { recenti: [{ testo: "afterlife" }] } } };
const conListe = preparaBackup(liste, { master: false });
prova("lo storico di HusTool si importa", Array.isArray(conListe.scrivi.hustool) && !conListe.saltate.includes("hustool"));
prova("lo storico di 4Tify si importa", Array.isArray(conListe.scrivi.fortifyStorico));
prova("le ricerche di Alex si importano", !!conListe.scrivi.alex);
prova("un HusTool scritto storto si salta",
  preparaBackup({ ...letto, dati: { ...letto.dati, hustool: { a: 1 } } }, { master: false }).saltate.includes("hustool"));

prova("un file che non e' un Agent", preparaBackup({ a: 1 }).errore === "CPRX.BackupNonValido");
prova("niente file", preparaBackup(null).errore === "CPRX.BackupNonValido");
prova("un file di una versione futura",
  preparaBackup({ ...letto, versione: VERSIONE_BACKUP + 1 }).errore === "CPRX.BackupTroppoNuovo");
prova("dati che non sono un oggetto", preparaBackup({ ...letto, dati: [1] }).errore === "CPRX.BackupNonValido");

const storto = preparaBackup({ ...letto, dati: {
  contatti: "non una lista", handle: 42, gps: "si", casa: [1], chiamateViste: "ieri", note: []
} }, { master: true });
prova("una chiave con la forma sbagliata si salta",
  ["contatti", "handle", "gps", "casa", "chiamateViste"].every(k => storto.saltate.includes(k) && !(k in storto.scrivi)));
prova("e quelle giuste passano", Array.isArray(storto.scrivi.note));
prova("una chiave saltata per forma non si toglie", !storto.togli.includes("contatti"));

/* --- l'archivio: una voce per chiave ------------------------------------ */

const vecchia = (n) => ({ idVoce: `v${n}`, quando: n * 10 });

prova("la forma vecchia si legge com'era",
  vociFilo({ filo: [vecchia(2), vecchia(1)] }).map(v => v.idVoce).join() === "v1,v2");
prova("la forma nuova si legge in ordine di tempo, non di chiave",
  vociFilo({ posta: { z: vecchia(1), a: vecchia(3), m: vecchia(2) } }).map(v => v.idVoce).join() === "v1,v2,v3");
prova("le due forme insieme non fanno doppioni",
  vociFilo({ filo: [vecchia(1), vecchia(2)], posta: { v2: vecchia(2), v3: vecchia(3) } }).length === 3);
prova("una voce rotta non entra", vociFilo({ filo: [null, 4, vecchia(1)], posta: { x: "testo" } }).length === 1);
prova("la chiave non porta punti, che Foundry leggerebbe come percorso",
  chiaveVoce({ idVoce: "a.b.c" }) === "abc" && chiaveVoce({ quando: 5 }, 2) === "v5_2");

const posta = postaDaVoci([1, 2, 3, 4, 5].map(vecchia), 3);
prova("convertire tiene le piu' recenti", Object.keys(posta).join() === "v3,v4,v5");

const cambi = cambiPerArchiviare(posta, vecchia(6), 3);
prova("archiviare manda solo la voce nuova e toglie la piu' vecchia",
  JSON.stringify(Object.keys(cambi).sort()) === JSON.stringify(["-=v3", "v6"]) && cambi["-=v3"] === null);
prova("una voce gia' archiviata non si riscrive", cambiPerArchiviare(posta, vecchia(4), 3) === null);
prova("una voce piu' vecchia di tutte, ad archivio pieno, non entra",
  cambiPerArchiviare(posta, vecchia(0), 3) === null);
prova("senza limite non si toglie niente",
  Object.keys(cambiPerArchiviare(posta, vecchia(9), 0)).join() === "v9");
prova("ad archivio vuoto si scrive e basta", Object.keys(cambiPerArchiviare(undefined, vecchia(1), 3)).join() === "v1");

const nuovo = datiBackup({ posta: { v2: vecchia(2), v1: vecchia(1) } });
prova("nel file l'archivio resta un elenco, anche dalla forma nuova",
  Array.isArray(nuovo.dati.filo) && nuovo.dati.filo.map(v => v.idVoce).join() === "v1,v2");

console.log(falliti
  ? `verifica-backup: ${falliti} su ${fatti} falliti`
  : `verifica-backup: tutto a posto (${fatti})`);
process.exit(falliti ? 1 : 0);
