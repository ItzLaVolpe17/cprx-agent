/**
 * Le impostazioni: identita', aspetto, numero, ripristino, esportazione.
 *
 * Metodi della classe `Agent`: si montano sulla classe in
 * `finestra.js` con `mescola()`, quindi `this` e' la finestra come se
 * fossero scritti dentro. `azioni` sono i metodi statici (i gestori di
 * `data-action`), `metodi` quelli dell'istanza.
 */
import {
  APP_ACQUISTABILI, MODULO, SFONDI, TEMI, adesso, esc, percorsoSfondo,
  sfondoDi
} from "../comune.js";
import {
  assegnaNumero, numeroDi
} from "../rete.js";
import {
  iniziali
} from "../copertura.js";
import {
  filo, limiteFilo
} from "../archivio.js";
import {
  salutoCon, serialeDi
} from "../personaggio.js";
import {
  ripristinaAgent
} from "../setup.js";
import {
  datiBackup, importaAgent, preparaBackup
} from "../backup.js";
import {
  nomeAppPer
} from "../corp.js";
import {
  appInstallate, leggiVoci, scriviVoci
} from "../dati.js";
import {
  Agent
} from "../finestra.js";

export const metodi = {

  /**
   * Le impostazioni come su un telefono vero: in cima chi sei, sotto un
   * elenco di sezioni, e ogni sezione una schermata sua
   * (`stato.impSezione`). Prima era tutto in una colonna — tema, sfondo,
   * numero, nomi, accento, backup — e sembrava un modulo da compilare.
   *
   * Nessun interruttore finto: ogni riga e' un dato o un'impostazione che
   * il modulo ha davvero. Le impostazioni client (suoni, apertura sulle
   * chiamate, righe di scansione) erano solo nel menu di Foundry, e qui
   * finalmente si trovano dove le cerca chi ha il telefono in mano.
   */
  _contestoImpostazioni() {
    const temaAttuale = game.settings.get(MODULO, "tema");
    const sezione = this.stato.impSezione ?? null;
    const contatti = leggiVoci(this.attore, "contatti");
    const coperti = contatti.filter(c => c.nascosto).length;
    const comprate = appInstallate(this.attore).filter(k => APP_ACQUISTABILI[k] && !APP_ACQUISTABILI[k].diSerie);
    const limite = Math.max(1, Number(game.settings.get(MODULO, "limiteFilo")) || 300);
    const archivio = filo(this.attore).length;
    const leva = (chiave) => !!game.settings.get(MODULO, chiave);
    const nomeTema = game.i18n.localize(TEMI[temaAttuale] ?? "");

    const voce = (chiave, icona, valore) => ({
      chiave, icona, valore,
      nome: game.i18n.localize(`CPRX.ImpSez_${chiave}`)
    });

    return {
      vistaImpostazioni: true,
      impSezione: sezione,
      impTitolo: sezione ? game.i18n.localize(`CPRX.ImpSez_${sezione}`) : game.i18n.localize("CPRX.Impostazioni"),
      impElenco: !sezione,
      [`imp_${sezione ?? "elenco"}`]: true,

      // L'elenco: tre gruppi, come le impostazioni di un telefono.
      impGruppi: [
        { nome: game.i18n.localize("CPRX.ImpGruppoTuo"), voci: [
          voce("aspetto", "fa-solid fa-palette", nomeTema),
          voce("suoni", "fa-solid fa-bell", leva("suoni") ? game.i18n.localize("CPRX.Acceso") : game.i18n.localize("CPRX.Spento"))
        ] },
        { nome: game.i18n.localize("CPRX.ImpGruppoRete"), voci: [
          voce("privacy", "fa-solid fa-user-secret",
            coperti ? game.i18n.format("CPRX.ImpCoperti", { n: coperti }) : numeroDi(this.attore)),
          voce("app", "fa-solid fa-table-cells", String(comprate.length))
        ] },
        { nome: game.i18n.localize("CPRX.ImpGruppoDispositivo"), voci: [
          voce("dispositivo", "fa-solid fa-microchip", this._modelloAgent()),
          ...(this.puoScrivere ? [voce("backup", "fa-solid fa-box-archive", "")] : [])
        ] }
      ],

      temi: Object.entries(TEMI).map(([chiave, etichetta]) => ({
        chiave,
        etichetta: game.i18n.localize(etichetta),
        attivo: chiave === temaAttuale
      })),
      accento: game.settings.get(MODULO, "accento") ?? "",
      handle: this.attore.getFlag(MODULO, "handle") ?? "",
      nomeVero: this.attore.getFlag(MODULO, "nomeVero") ?? "",
      // Due caselle e un interruttore: l'Agent ti chiama con l'una o con
      // l'altra. Non c'e' piu' un terzo nome da inventare.
      salutoHandle: salutoCon(this.attore) === "handle",
      numero: numeroDi(this.attore),
      // La scheda d'identita' in cima: chi sei e su che linea, come sul
      // telefono vero.
      iniziale: iniziali(this.appellativo),
      identitaNome: this.appellativo,
      identitaRiga: `${this._modelloAgent()} · ${numeroDi(this.attore)}`,
      agentInterno: !!this.attore.getFlag(MODULO, "agentInterno"),
      gps: !!this.attore.getFlag(MODULO, "gps"),

      // Suoni e notifiche: le impostazioni client del modulo. Valgono per
      // chi ha il monitor davanti, non per il personaggio — e la sezione
      // lo dice.
      scanlines: leva("scanlines"),
      impLeve: ["suoni", "apriSuChiamata", "avvisaModifiche"].map(chiave => ({
        chiave, acceso: leva(chiave),
        nome: game.i18n.localize(`CPRX.ImpLeva_${chiave}`),
        nota: game.i18n.localize(`CPRX.ImpLevaNota_${chiave}`)
      })),

      // Privacy: verso chi il numero esce coperto. Il segno sta sulla voce
      // di rubrica, e qui si vede tutto insieme.
      impContatti: contatti.map(c => ({
        id: c.id, nome: c.nome || "—", nascosto: !!c.nascosto
      })),
      impCoperti: coperti,

      // Le App comprate e installate: quelle di serie non si tolgono e
      // non stanno qui.
      impApp: comprate.map(k => ({
        chiave: k,
        nome: nomeAppPer(this.attore, k),
        produttore: APP_ACQUISTABILI[k].produttore ?? "",
        icona: APP_ACQUISTABILI[k].icona,
        mensile: !!APP_ACQUISTABILI[k].mensile,
        fissa: !!APP_ACQUISTABILI[k].soloMaster && !game.user.isGM
      })),

      // Info dispositivo: solo cose che l'Agent sa di se'.
      impInfo: [
        { nome: game.i18n.localize("CPRX.Dispositivo"), valore: this._modelloAgent() },
        { nome: game.i18n.localize("CPRX.NumeroSerie"), valore: serialeDi(this.attore) },
        { nome: game.i18n.localize("CPRX.NumeroAgent"), valore: numeroDi(this.attore) || "—" },
        { nome: game.i18n.localize("CPRX.ImpArchivio"), valore: `${archivio} / ${limite}` },
        { nome: game.i18n.localize("CPRX.ImpAppInstallate"), valore: String(appInstallate(this.attore).length) },
        { nome: game.i18n.localize("CPRX.ImpSistema"), valore: `CPRX OS ${game.modules.get(MODULO)?.version ?? ""}`.trim() }
      ],
      impArchivioPercento: Math.min(100, Math.round((archivio / limite) * 100)),

      // Lo sfondo. La prima tessera e' «nessuno»: senza, l'unico modo di
      // tornare al fondo del tema sarebbe non averne mai scelto uno.
      sfondoScelto: sfondoDi(this.attore),
      sfondoNome: SFONDI.find(s => s.chiave === sfondoDi(this.attore))?.etichetta
        ?? game.i18n.localize("CPRX.SfondoNessuno"),
      sfondi: [
        {
          chiave: "",
          etichetta: game.i18n.localize("CPRX.SfondoNessuno"),
          url: "",
          scelto: sfondoDi(this.attore) === ""
        },
        ...SFONDI.map(s => ({
          chiave: s.chiave,
          etichetta: s.etichetta,
          url: percorsoSfondo(s.chiave),
          scelto: s.chiave === sfondoDi(this.attore)
        }))
      ]
    };
  },
};

export const azioni = {

  /**
   * Lo sfondo. Sta sull'attore e non nelle impostazioni client: il tema e'
   * il gusto di chi ha il monitor davanti, lo sfondo e' il telefono di un
   * personaggio — e due personaggi dello stesso giocatore ne hanno due.
   */
  async _onSfondo(event, target) {
    if (!this.puoScrivere) return;
    await this.attore.setFlag(MODULO, "sfondo", target.dataset.sfondo ?? "");
    this.render();
  },

  async _onRigeneraNumero() {
    if (!this.puoScrivere) return;

    const conferma = await Agent._chiediConferma(
      game.i18n.localize("CPRX.RigeneraNumero"),
      game.i18n.localize("CPRX.RigeneraNumeroTesto")
    );
    if (!conferma) return;

    await assegnaNumero(this.attore, { forza: true });
    this.render();
  },

  /* ---------------------------------------------------------------- */
  /* Aspetto e preferenze                                              */
  /* ---------------------------------------------------------------- */

  async _onScegliTema(event, target) {
    await game.settings.set(MODULO, "tema", target.dataset.tema);
    this.render();
  },

  /**
   * Ripristino: il telefono torna come appena comprato e riparte dal setup.
   * Cancella quello che sta sul dispositivo e **non** le App comprate ne' i
   * soldi, che stanno sulla scheda.
   *
   * La conferma non e' cerimonia: qui si perdono rubrica, note, lavori e
   * archivio, e non c'e' modo di rimetterli.
   */
  async _onRipristina() {
    if (!this.puoScrivere) return;

    const ok = await Agent._chiediConferma(
      game.i18n.localize("CPRX.Ripristina"),
      game.i18n.localize("CPRX.RipristinaConferma"));
    if (!ok) return;

    await ripristinaAgent(this.attore);
    this.stato = { app: null, modifica: null };
    this._setupPasso = 0;
    this._sbloccato = false;
    this._pagina = 0;
    this.render();
    ui.notifications.info(game.i18n.localize("CPRX.RipristinoFatto"));
  },

  /**
   * L'Agent in un file. Si scarica dal browser con un collegamento creato al
   * volo: non passa dal server e non tocca la cartella dei dati.
   */
  _onAgentEsporta() {
    if (!this.puoScrivere) return;
    const contenuto = datiBackup(this.attore.flags?.[MODULO] ?? {}, {
      nome: this.attore.name,
      versioneModulo: game.modules.get(MODULO)?.version ?? "",
      quando: adesso()
    });
    const nomeFile = `agent-${(this.attore.name || "senza-nome").toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agent"}.json`;
    const blob = new Blob([JSON.stringify(contenuto, null, 2)], { type: "application/json" });
    const indirizzo = URL.createObjectURL(blob);
    const collegamento = document.createElement("a");
    collegamento.href = indirizzo;
    collegamento.download = nomeFile;
    document.body.appendChild(collegamento);
    collegamento.click();
    collegamento.remove();
    window.setTimeout(() => URL.revokeObjectURL(indirizzo), 1000);
    ui.notifications.info(game.i18n.format("CPRX.BackupEsportato", { file: nomeFile }));
  },

  /**
   * Un file scelto dal disco di chi gioca e letto nel browser: non e' un
   * `FilePicker` e non carica niente nel mondo (trappola 1). Il campo si
   * crea al volo e non sta nel template — un `input[type=file]` passerebbe
   * dalla regola generica sugli input (trappola 20).
   */
  async _onAgentImporta() {
    if (!this.puoScrivere) return;
    const file = await new Promise((risolvi) => {
      const campo = document.createElement("input");
      campo.type = "file";
      campo.accept = "application/json,.json";
      campo.addEventListener("change", () => risolvi(campo.files?.[0] ?? null), { once: true });
      campo.addEventListener("cancel", () => risolvi(null), { once: true });
      campo.click();
    });
    if (!file) return;

    let letto;
    try {
      letto = JSON.parse(await file.text());
    } catch {
      ui.notifications.error(game.i18n.localize("CPRX.BackupNonValido"));
      return;
    }

    const master = game.user.isGM;
    const piano = preparaBackup(letto, {
      master, limiteFilo: limiteFilo(),
      gladiatoreValido: (id) => !!game.actors.get(id)
    });
    if (piano.errore) {
      ui.notifications.error(game.i18n.localize(piano.errore));
      return;
    }

    // Il nome nel file l'ha scritto chiunque: si sfugge prima di metterlo
    // nella finestra di conferma, che e' HTML.
    const righe = [game.i18n.format("CPRX.BackupConferma", {
      nome: esc(piano.nome || "—"),
      data: piano.esportato ? esc(new Date(piano.esportato).toLocaleString(game.i18n.lang)) : "—",
      attore: esc(this.attore.name)
    })];
    if (!master) righe.push(game.i18n.localize("CPRX.BackupSoloPersonali"));
    if (piano.saltate.length) {
      righe.push(game.i18n.format("CPRX.BackupSaltate", { chiavi: esc(piano.saltate.join(", ")) }));
    }
    const ok = await Agent._chiediConferma(game.i18n.localize("CPRX.BackupImporta"), righe.join("</p><p>"));
    if (!ok) return;

    await importaAgent(this.attore, piano);
    this.stato = { app: null, modifica: null };
    this._pagina = 0;
    this.render();
    ui.notifications.info(game.i18n.localize("CPRX.BackupImportato"));
  },

  /**
   * Salva quello che c'e' nella sezione aperta, e solo quello. Prima le
   * impostazioni erano una schermata sola e il tasto leggeva tutto; con le
   * sezioni un campo che non c'e' tornava «vuoto» o «spento» e cancellava
   * il valore — l'Agent interno si spegneva salvando l'accento.
   */
  async _onSalvaPreferenze() {
    const campo = (nome) => this.element.querySelector(`[name="${nome}"]`);

    if (campo("accento")) await game.settings.set(MODULO, "accento", (campo("accento").value ?? "").trim());
    if (!this.puoScrivere) return this.render();

    if (campo("handle")) await this.attore.setFlag(MODULO, "handle", (campo("handle").value ?? "").trim());
    if (campo("nomeVero")) await this.attore.setFlag(MODULO, "nomeVero", (campo("nomeVero").value ?? "").trim());
    if (campo("saluto")) await this.attore.setFlag(MODULO, "saluto", campo("saluto").checked ? "nome" : "handle");
    ui.notifications.info(game.i18n.localize("CPRX.ImpSalvato"));
    this.render();
  },

  /** Entra in una sezione delle impostazioni, o torna all'elenco. */
  _onImpSezione(event, target) {
    this.stato.impSezione = target.dataset.sezione || null;
    this._scorrimento = 0;
    this.render();
  },

  /**
   * Le impostazioni client del modulo, dalle Impostazioni dell'Agent. Sono
   * di chi ha il monitor davanti: le cambia chiunque, anche senza
   * possedere la scheda. L'elenco e' chiuso.
   */
  async _onImpLeva(event, target) {
    const chiave = target.dataset.chiave;
    if (!["suoni", "apriSuChiamata", "avvisaModifiche", "scanlines"].includes(chiave)) return;
    await game.settings.set(MODULO, chiave, !game.settings.get(MODULO, chiave));
    this.render();
  },

  /** Copre o scopre il numero verso un contatto, dalla sezione Privacy. */
  async _onImpNascondi(event, target) {
    if (!this.puoScrivere) return;
    const voci = leggiVoci(this.attore, "contatti")
      .map(c => (c.id === target.dataset.id ? { ...c, nascosto: !c.nascosto } : c));
    await scriviVoci(this.attore, "contatti", voci);
    this.render();
  },
};
