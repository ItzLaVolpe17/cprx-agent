/**
 * Prova i PNG del master fuori da Foundry: la lettura della forma vecchia,
 * crearli, sceglierli, toglierli, e soprattutto che la posta di uno non
 * finisca nell'archivio di un altro.
 *
 * Come `verifica-soldi.cjs`, **non ricopia niente**: le funzioni si
 * estraggono dal modulo (`verifica-sorgente.cjs`) e si eseguono quelle, dentro un mondo finto con
 * un'impostazione `identitaMaster` vera e un paio di attori con un numero.
 *
 *     node verifica-png.cjs
 */

const vm = require("vm");

const sorgente = require("./verifica-sorgente.cjs");

function estrai(nome) {
  const m = new RegExp(`^(async )?function ${nome}\\(`, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-png: ${nome}() non c'e' piu' nel modulo`);
  const riga = sorgente.slice(m.index, sorgente.indexOf("\n", m.index));
  if (riga.trimEnd().endsWith("}")) return riga + "\n";
  const fine = sorgente.indexOf("\n}\n", m.index);
  if (fine < 0) throw new Error(`verifica-png: ${nome}() non si chiude`);
  return sorgente.slice(m.index, fine + 3);
}

function costante(nome) {
  const m = new RegExp(`^const ${nome} = `, "m").exec(sorgente);
  if (!m) throw new Error(`verifica-png: la costante ${nome} non c'e' piu'`);
  const fine = sorgente.indexOf(";\n", m.index);
  return sorgente.slice(m.index, fine + 2);
}

const FUNZIONI = [
  "prefissoNumeri", "normalizzaNumero", "numeroDi", "rubricaNumeri", "attorePerNumero",
  "pulisciIdentita", "datiMaster", "scriviDatiMaster", "modificaDatiMaster", "inCoda",
  "identitaMasterTutte", "identitaMaster",
  "identitaPerNumero", "numeriMaster", "scriviIdentitaMaster", "aggiungiIdentitaMaster",
  "attivaIdentitaMaster", "eliminaIdentitaMaster", "numeroMasterLibero", "numeroMasterProposto",
  "voceDiIdentita", "trafficoMaster", "nuoviMaster", "eRichiesta", "richiesteAlMaster",
  "chiudiRichiestaMaster", "chiaveGruppo"
];
const COSTANTI = ["TIPO", "TIPI_DA_ARCHIVIARE", "PREFISSO_GRUPPO", "CODE_LAVORI", "NON_SCRIVERE"];

/* --- il mondo finto ---------------------------------------------------- */

const MODULO = "cprx-agent";
let contatore = 0;
const impostazioni = new Map();
const attore = (id, numero) => ({
  id, name: id, flags: { [MODULO]: { numero } },
  getFlag(_m, k) { return this.flags[MODULO][k]; }
});
const scatola = {
  structuredClone,
  game: {
    actors: [attore("Zero", "555-0142"), attore("Rogue", "555-0001")],
    messages: [],
    settings: {
      get: (_m, k) => (k === "prefissoNumeri" ? "555" : structuredClone(impostazioni.get(k))),
      set: async (_m, k, v) => { impostazioni.set(k, structuredClone(v)); return v; }
    }
  },
  foundry: { utils: { randomID: () => `id${++contatore}` } }
};
vm.createContext(scatola);

const f = vm.runInContext(`
  const MODULO = "${MODULO}";
  ${COSTANTI.map(costante).join("\n")}
  ${FUNZIONI.map(estrai).join("\n")}
  ({ ${FUNZIONI.join(", ")} });
`, scatola);

/* --- le prove ---------------------------------------------------------- */

let falliti = 0;
let fatti = 0;
async function prova(nome, corpo) {
  fatti += 1;
  try {
    await corpo();
    console.log(`ok   ${nome}`);
  } catch (errore) {
    falliti += 1;
    console.log(`NO   ${nome}\n     ${errore.message}`);
  }
}
function uguale(attuale, atteso, cosa) {
  if (JSON.stringify(attuale) !== JSON.stringify(atteso)) {
    throw new Error(`${cosa}: atteso ${JSON.stringify(atteso)}, trovato ${JSON.stringify(attuale)}`);
  }
}
const sms = (idVoce, da, a, extra = {}) =>
  ({ tipo: "sms", idVoce, da, a, quando: Number(idVoce.replace(/\D/g, "")) || 1, ...extra });

(async () => {
  await prova("senza niente salvato non c'e' nessun PNG, e il guscio ha il numero vuoto", async () => {
    impostazioni.delete("identitaMaster");
    uguale(f.identitaMasterTutte().length, 0, "PNG");
    uguale(f.identitaMaster().numero, "", "numero");
    uguale(f.trafficoMaster().length, 0, "traffico");
  });

  await prova("la forma vecchia diventa il primo PNG, con la sua posta", async () => {
    impostazioni.set("identitaMaster", {
      nome: "Fixer", numero: "555-9000",
      filo: [sms("v1", "555-0142", "555-9000")], mailLette: ["m1"], letti: { "555-0142": 5 }
    });
    const tutte = f.identitaMasterTutte();
    uguale(tutte.length, 1, "PNG");
    uguale([tutte[0].id, tutte[0].nome, tutte[0].numero], ["libero", "Fixer", "555-9000"], "il primo");
    uguale(f.identitaMaster().filo.length, 1, "filo");
    uguale(f.identitaMaster().mailLette, ["m1"], "mail lette");
  });

  await prova("la prima scrittura salva la forma nuova senza perdere la posta", async () => {
    await f.scriviIdentitaMaster({ nome: "Fixer K" });
    const grezzi = impostazioni.get("identitaMaster");
    uguale(Array.isArray(grezzi.identita), true, "forma nuova");
    uguale(grezzi.attiva, "libero", "attiva");
    uguale(grezzi.identita[0].filo.length, 1, "filo intatto");
    uguale(f.identitaMaster().nome, "Fixer K", "nome");
  });

  await prova("un PNG nuovo nasce attivo, e il vecchio resta", async () => {
    const nuovo = await f.aggiungiIdentitaMaster({ nome: "Sgt. Ortega", numero: "5559001" });
    uguale(nuovo.numero, "555-9001", "numero normalizzato");
    uguale(f.identitaMaster().id, nuovo.id, "attivo");
    uguale(f.identitaMasterTutte().map(i => i.nome), ["Fixer K", "Sgt. Ortega"], "elenco");
    uguale([...f.numeriMaster()], ["555-9000", "555-9001"], "numeri");
  });

  await prova("un numero e' libero solo se non e' di un attore ne' di un altro PNG", async () => {
    uguale(f.numeroMasterLibero("555-0142"), false, "di Zero");
    uguale(f.numeroMasterLibero("555-9000"), false, "del Fixer");
    uguale(f.numeroMasterLibero("555-9000", "libero"), true, "del Fixer, per il Fixer");
    uguale(f.numeroMasterLibero("555-7777"), true, "libero");
    uguale(f.numeroMasterLibero(""), false, "vuoto");
    const proposto = f.numeroMasterProposto();
    uguale(f.numeroMasterLibero(proposto), true, "il numero proposto");
  });

  await prova("ogni voce va al PNG che tocca, e a nessun altro", async () => {
    const fixer = f.identitaMaster("libero");
    const ortega = f.identitaPerNumero("555-9001");
    const aOrtega = sms("v2", "555-0142", "555-9001");
    const gruppo = sms("v3", "555-0001", null, { idGruppo: "g1", membri: ["555-0001", "555-9000", "555-0142"] });
    uguale(f.voceDiIdentita(aOrtega, ortega), true, "a Ortega");
    uguale(f.voceDiIdentita(aOrtega, fixer), false, "non al Fixer");
    uguale(f.voceDiIdentita(gruppo, fixer), true, "il Fixer nel gruppo");
    uguale(f.voceDiIdentita(gruppo, ortega), false, "Ortega fuori dal gruppo");
    uguale(f.voceDiIdentita(sms("v4", "555-9001", "555-0142"), ortega), true, "da Ortega");
  });

  await prova("le buste ancora in giro si leggono solo dal PNG giusto", async () => {
    scatola.game.messages = [
      { flags: { [MODULO]: sms("v5", "555-0142", "555-9001", { aMaster: true }) } },
      { flags: { [MODULO]: sms("v6", "555-0001", "555-9000", { aMaster: true }) } },
      // Una busta fra due giocatori non e' di nessun PNG.
      { flags: { [MODULO]: sms("v7", "555-0001", "555-0142") } }
    ];
    const ortega = f.identitaPerNumero("555-9001");
    uguale(f.trafficoMaster(ortega.id).map(v => v.idVoce), ["v5"], "Ortega");
    uguale(f.trafficoMaster("libero").map(v => v.idVoce), ["v1", "v6"], "Fixer");
  });

  await prova("i non letti si contano per PNG", async () => {
    const ortega = f.identitaPerNumero("555-9001");
    uguale(f.nuoviMaster(ortega.id).sms, 1, "Ortega");
    // Il Fixer ha letto il filo di Zero fino a 5: v1 (1) e' letto, v6 no.
    uguale(f.nuoviMaster("libero").sms, 1, "Fixer");
    await f.scriviIdentitaMaster({ letti: { "555-9000": 0, "555-0142": 99 } }, ortega.id);
    uguale(f.nuoviMaster(ortega.id).sms, 0, "Ortega dopo averlo letto");
    uguale(f.nuoviMaster("libero").sms, 1, "il Fixer non cambia");
  });

  await prova("una richiesta di soldi sta sul PNG a cui l'hanno chiesta, e si chiude li'", async () => {
    scatola.game.messages = [
      { flags: { [MODULO]: sms("v8", "555-0142", "555-9001",
        { aMaster: true, richiesta: { importo: 300, causale: "munizioni" } }) } }
    ];
    const ortega = f.identitaPerNumero("555-9001");
    const tutte = f.richiesteAlMaster();
    uguale(tutte.map(v => [v.idVoce, v._identita]), [["v8", ortega.id]], "tutte");
    uguale(f.richiesteAlMaster("libero").length, 0, "il Fixer non ne ha");
    await f.chiudiRichiestaMaster("v8", ortega.id);
    uguale(f.richiesteAlMaster().length, 0, "chiusa");
    uguale(f.identitaMaster("libero").richiesteChiuse, [], "il Fixer intatto");
  });

  await prova("scegliere un PNG cambia quello attivo, e un id inesistente non fa niente", async () => {
    await f.attivaIdentitaMaster("libero");
    uguale(f.identitaMaster().id, "libero", "Fixer");
    await f.attivaIdentitaMaster("nessuno");
    uguale(f.identitaMaster().id, "libero", "ancora il Fixer");
  });

  await prova("togliere il PNG attivo passa al primo che resta", async () => {
    await f.eliminaIdentitaMaster("libero");
    uguale(f.identitaMasterTutte().map(i => i.nome), ["Sgt. Ortega"], "resta Ortega");
    uguale(f.identitaMaster().nome, "Sgt. Ortega", "attivo");
    uguale(f.identitaPerNumero("555-9000"), null, "il numero del Fixer non risponde piu'");
    await f.eliminaIdentitaMaster(f.identitaMaster().id);
    uguale(f.identitaMasterTutte().length, 0, "nessuno");
    uguale(f.identitaMaster().numero, "", "guscio");
  });

  await prova("senza PNG una scrittura senza numero non crea un PNG vuoto", async () => {
    uguale(f.identitaMaster().id, null, "il guscio non ha id");
    await f.scriviIdentitaMaster({ letti: { "555-0142": 1 } });
    await f.chiudiRichiestaMaster("v8");
    uguale(f.identitaMasterTutte().length, 0, "nessuno");
  });

  await prova("senza PNG la prima scrittura con un numero ne crea uno e lo fa attivo", async () => {
    await f.scriviIdentitaMaster({ nome: "Centralino", numero: "555-1000" });
    uguale(f.identitaMasterTutte().length, 1, "uno");
    uguale(f.identitaMaster().nome, "Centralino", "attivo");
  });

  await prova("due scritture sovrapposte sui PNG non si cancellano a vicenda", async () => {
    // Il server risponde dopo 40 ms: senza la coda la seconda scrittura
    // leggeva i PNG di prima e si portava via la prima.
    const set = scatola.game.settings.set;
    scatola.game.settings.set = (m, k, v) =>
      new Promise(r => setTimeout(() => r(set(m, k, v)), 40));
    try {
      const id = f.identitaMaster().id;
      await Promise.all([
        f.scriviIdentitaMaster({ letti: { "555-0142": 7 } }, id),
        f.scriviIdentitaMaster({ filo: [sms("v20", "555-0142", "555-1000")] }, id),
        f.aggiungiIdentitaMaster({ nome: "Ricettatore", numero: "555-2000" })
      ]);
      const centralino = f.identitaMasterTutte().find(i => i.id === id);
      uguale(centralino.letti, { "555-0142": 7 }, "i letti");
      uguale(centralino.filo.map(v => v.idVoce), ["v20"], "il filo");
      uguale(f.identitaMasterTutte().map(i => i.nome), ["Centralino", "Ricettatore"], "il PNG nuovo");
    } finally {
      scatola.game.settings.set = set;
    }
  });

  console.log(falliti ? `\n${falliti} su ${fatti} non passano` : `\nverifica-png: tutto a posto (${fatti})`);
  process.exit(falliti ? 1 : 0);
})();
