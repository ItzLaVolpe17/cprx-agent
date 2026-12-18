# cprx-agent — note per chi lavora su questo modulo

Modulo Foundry VTT che aggiunge un Agent giocabile al sistema Cyberpunk RED:
contatti, lavori, note, una vetrina per comprare oggetti dai compendi e un
App Store per le App di Black Chrome.

Ogni Agent ha un **numero**. Da quello passano messaggi, chiamate e le App
che richiedono due persone: si scrive il numero di un altro personaggio e i
due Agent si parlano. Le App comprate non sono piu' schede da leggere, ognuna
ha una sua schermata che fa qualcosa.

La corrispondenza sta **solo dentro l'Agent**: in chat non compare niente e
non resta niente. Come ci arriva, se un giocatore non puo' scrivere sulla
scheda di un altro, e' spiegato in "L'ufficio postale".

## Ambiente verificato

- Foundry VTT **v12** (`compatibility.maximum` è fissato a 12 di proposito).
- Sistema `cyberpunk-red-core`.
- 63 compendi presenti nell'installazione di riferimento, tutti sotto
  l'identificativo `cyberpunk-red-core.*`.

## Struttura

```
module.json            manifest
scripts/agent.js       l'ingresso: impostazioni, hook, il tasto, l'API
scripts/comune.js      costanti e cataloghi: App, temi, sfondi, suoni
scripts/<dominio>.js   un file per dominio, trentasei: la rete (rete, png,
                       banca, copertura, ora, gruppi, archivio, postino,
                       traffico, zpost, chiamate, ncpd, carte), il
                       personaggio (personaggio, setup, backup, oggetto,
                       casa, qg, mese, corp, reputazione, tempo,
                       incarichi, sessione) e le meccaniche (effetti,
                       arena, blackchrome, dlc, roach, elflines, garden,
                       sentinel, braindance, catalogo, dati). L'elenco in
                       ordine sta in verifica-sorgente.cjs
scripts/finestra.js    la classe Agent: ciclo di vita, smistamento delle viste
scripts/finestra/      i metodi dell'Agent, un file per vista, montati
                       sulla classe con mescola()
scripts/master.js      la classe AgentMaster: ciclo di vita, linguette
scripts/master/        i metodi della console, un file per linguetta
scripts/compat.js      i quattro hook che cambiano in v13, dietro una funzione
templates/agent.hbs    la scocca del telefono; ogni vista e' un parziale
templates/agent/       un parziale per vista, il suo blocco {{#if}} intero
templates/master.hbs   la console del master, quattordici schede
templates/master/      un parziale per linguetta della console
styles/NN-*.css        temi e presentazione, diciotto fogli: il numero
                       davanti e' l'ordine della cascata
lang/it.json           testi italiani
lang/en.json           testi inglesi
verifica.cjs           rende ogni vista fuori da Foundry, non viene caricato
verifica-tempo.cjs     prova l'aritmetica del calendario, sempre fuori
verifica-soldi.cjs     prova il giro dei soldi, sempre fuori
verifica-roach.cjs     prova il motore di Roach Race, sempre fuori
verifica-garden.cjs    prova la bacheca di Garden, sempre fuori
verifica-elflines.cjs  prova le regole di Elflines Online, sempre fuori
verifica-png.cjs       prova i PNG del master e dove va la loro posta
verifica-qg.cjs        prova le regole del Quartier Generale
verifica-note.cjs      prova la formattazione delle note
verifica-backup.cjs    prova cosa viaggia in un Agent esportato e chi lo importa
verifica-sessione.cjs  prova il riepilogo della sessione
verifica-dlc.cjs       prova HusTool, Alex, Big IAAA e le coperture di 4Tify
verifica-code.cjs      prova le code, la guardia sul doppio clic, l'ora del server e i ridisegni raccolti
verifica-compat.mjs    prova le quattro funzioni di compat.js con le forme di Foundry
verifica-sorgente.cjs  rimette in fila i pezzi per le verifiche qui sopra
verifica-moduli.mjs    carica il modulo vero con globali finti
verifica-import.cjs    ogni pezzo importa quello che usa (ESLint, no-undef)
package.json           solo strumenti di prova: Foundry non lo legge
test/tutto.mjs         tutte le verifiche in fila: `npm test`
test/banco/giro.mjs    il contesto di ogni vista, reso e confrontato
test/istantanee/       le fotografie dell'HTML di verifica.cjs
test/banco/            il banco visivo: Foundry finto, scene, giro
test/visivo/           riferimenti del banco: HTML e screenshot
docs/plan.md           il piano del refactor, della traduzione e del restyling
assets/sfondi/         gli sfondi: un elenco chiuso, niente FilePicker
```

### I pezzi di `agent.js`

Fino alla 0.17.0 il codice stava in un file solo da quasi diciassettemila
righe. Nella 0.17 è diventato sette **moduli ES**; nella fase 1a del piano
(`docs/plan.md`) i tre pezzi di dominio — `rete.js`, `personaggio.js`,
`meccaniche.js`, quasi duemila righe l'uno — sono diventati trentasei file,
uno per dominio, e le due finestre si sono divise per vista (vedi
`scripts/finestra/` e `scripts/master/`). Tutte e due le volte è stata una
divisione meccanica: ogni istruzione di primo livello è rimasta identica,
byte per byte, e sono cambiati solo gli `import` in testa e gli `export`
davanti a quello che serve altrove.

Le regole:

- **nel manifest c'è solo `agent.js`**: gli altri li carica lui con gli
  `import`. Un pezzo nuovo non va in `esmodules`, va importato — e va
  aggiunto all'elenco di `verifica-sorgente.cjs`, che si rifiuta di partire
  se in `scripts/` c'è un file che non conosce. L'ordine di quell'elenco
  conta per le prove: i `verifica-*.cjs` eseguono i pezzi in fila, e una
  costante deve venire prima di chi la usa al primo livello;
- **gli import fra pezzi sono circolari**, ed è normale: `postino.js` chiama
  funzioni di `effetti.js` e viceversa. Funziona perché le funzioni sono
  pronte prima che qualunque pezzo giri. Le **costanti no**: una costante
  di primo livello calcolata chiamando un altro pezzo (`const X =
  funzioneDiAltrove()`) può trovare quel pezzo non ancora caricato. Si
  calcola dentro una funzione, o si mette nel pezzo che la usa. È il caso
  che `verifica-moduli.mjs` prende;
- **un import si legge e basta**: un `let` di primo livello si riassegna
  solo nel suo file (`CATALOGO` in `catalogo.js`). Da fuori si passa da
  una funzione, come `api.svuotaCatalogo()`;
- **un file per dominio, non per tipo**: una funzione nuova va nel file del
  dominio che tocca (la banca in `banca.js`, il QG in `qg.js`), non in un
  file di aiutanti. Un dominio che supera le mille righe si divide ancora.

## Chi apre cosa

**Senza l'Agent in inventario il tasto non compare.** L'Agent è un oggetto:
`haOggettoAgent()` cerca fra le cose dell'attore un oggetto il cui nome
contiene `agent`, e `puoAvereAgent()` decide chi passa. Sono filtrati tutti e
quattro gli ingressi — tasto flottante, barra dei token, intestazione della
scheda, menu contestuale della rubrica — più una guardia in `Agent.apri()`,
perché da macro ci si arriva comunque.

Il master non è mai vincolato: gli serve poter guardare dentro il telefono di
chiunque, anche di un NPC a cui non ha mai messo l'oggetto in tasca.
L'impostazione di mondo `richiediOggetto` è **di serie accesa**; spenta,
toglie del tutto il vincolo per i tavoli che l'Agent lo danno per scontato.

Il confronto sul nome è **volutamente largo** (`/agent/i`, non `\bagent\b`).
Il sistema traduce i compendi con babele, e nelle sue tabelle l'oggetto si
chiama `Agent`, `Agente`, `Agent Interno`, `Agente interno`,
`Internal Agent`, `Interner Agent`, `Agent wewnętrzny`: un confine di parola
avrebbe fatto sparire il tasto a ogni tavolo che gioca in italiano.
`haAgentInterno()` usa la stessa costante più `intern|impiant|wewn`.

**Il tasto di serie è una bolla da trascinare** (`posizioneTasto:
"flottante"`): tonda, 48 pixel, si sposta dove dà meno fastidio e resta lì.
La posizione sta nell'impostazione client `puntoTasto` in **frazioni dello
schermo**, non in pixel — chi passa dal portatile al monitor grande la
ritrova nello stesso angolo — e `piazzaTasto()` la tiene sempre dentro i
bordi, anche quando la finestra si stringe. Premere e trascinare sono lo
stesso gesto finché il puntatore non si sposta di cinque pixel
(`agganciaBolla()`): sotto è un clic e apre l'Agent, sopra è uno
spostamento e non apre niente. Il punto si salva al rilascio. Chi la perde
la rimette con `api.rimettiTasto()`. La vecchia targhetta accanto alle scene
resta come scelta (`navigazione`), per chi la preferiva.

Il tasto flottante dipende da chi hai selezionato e da cosa ha in tasca,
quindi si rifà su `controlToken` e su `createItem`/`deleteItem` di un oggetto
Agent: senza quegli hook resterebbe appeso allo stato di quando è comparso.

`apriAgentGiusto()` decide. Con un token selezionato (o un personaggio
assegnato all'utente) si apre l'Agent di quell'attore. Senza, un GM ottiene
la **console del master** — `AgentMaster`, template suo (`master.hbs`).
Un giocatore senza token riceve l'avviso di sempre: per lui non c'è niente da
aprire.

### La console non è un Agent

Prima era «un Agent anche lei»: stessa scocca tonda, barra di stato con ora,
`GM` e numero, testata di marca, e la marca che cambiava con la linguetta —
la banca verde, l'NCPD blu, l'arena arancione. L'idea era che il master non
dovesse chiedersi quale finestra avesse in mano. In pratica la console
sembrava il telefono di qualcuno, e dieci schermate di dieci colori erano il
primo motivo per cui sembrava confusa.

Adesso è **un pannello di lavoro**, ed è voluto:

- **niente barra di stato**: niente ora, niente `GM`, niente numero. L'ora
  del gioco sta nella scheda Tempo, i PNG del master nella scheda Posta;
- **niente scocca da telefono**: angoli vivi, niente filo rosso, niente
  vetro, spazzata, tacche e batteria;
- **niente testata di marca**: sopra il contenuto c'è un titolo semplice
  (`titoloScheda`) e la riga di guida, come in qualunque finestra di lavoro;
- **le voci in una colonna a sinistra, scritte**: icona e parola, divise in
  due gruppi — «Al tavolo» e «Archivi» (`gruppi` nel contesto,
  `.agent-console-lato`). Prima erano dieci icone in due file con una sigla
  sotto, e per trovare la scheda giusta bisognava riconoscere un disegno.
  Ogni voce è una **griglia a due colonne fisse** — icona, scritta — tutte
  agganciate a sinistra: vedi la trappola 43;
- **il carattere di Foundry**, non quelli dell'Agent: la scocca ridefinisce
  `--agent-mono` e `--agent-titoli` su `var(--font-primary)`, e le etichette
  perdono maiuscole e spaziatura. Il monospaziato maiuscolo è la voce del
  telefono, e qui faceva sembrare il banco un'altra App;
- **un colore solo**, un bianco appena caldo, per tutte le voci. La
  scocca porta sempre `app-console` e la regola
  `.agent-scocca.agent-console.app-console` ridefinisce la tinta;
- **i titoli di sezione senza parentesi quadre**: sono la forma dei titoli
  dell'Agent, e qui non servono;
- **il titolo della finestra è «Console del master»**, non «Agent — …».

La classe `agent-scocca` resta sull'elemento radice solo perché le regole
sui bottoni e sui campi passano da lì (trappola 4): toglierla voleva dire
riscriverle tutte. Quello che la fa sembrare un telefono lo annulla
`.agent-scocca.agent-console`.

A distinguerla dall'Agent di un giocatore bastano il titolo della finestra,
la cornice di Foundry (l'Agent non ce l'ha), la colonna delle voci e il
carattere. La finestra è larga 720: due colonne non ci stavano nei 460 di
prima.

Quattordici voci, **nell'ordine in cui servono**: tavolo, posta, incarichi, banca,
QG, tempo, effetti attivi, arena, sessione — poi gli archivi: NCPD, Database Urbano, Corp
Link, libreria braindance e Garden. Prima gli strumenti di tutti i giorni,
poi quello che si compila a sessione ferma. Il tavolo sta in testa perché quasi tutto
il resto ne dipende: banca, posta, arena, effetti, badge e riepilogo girano sui
personaggi del tavolo (`AgentMaster.SERVE_TAVOLO`). Finché il tavolo è vuoto
la console **si apre lì**, e su quelle sei linguette compare un avviso col
tasto che ci porta, invece di sei schermate vuote senza spiegazione.

Sotto il titolo c'è **una riga che dice a cosa serve la scheda aperta**
(`CPRX.Guida.<scheda>`, una chiave per linguetta). Non è un manuale: è la
frase che un master al primo giro non sa e che nessuna icona gli dice.

Le righe della **Banca** sono una per personaggio, chiuse (`<details>`
dentro `.agent-conto-riga`): nome, soldi, dove vive e quanto paga si leggono
senza aprire niente. Aperta, la riga ha soldi e **casa e vitto**. Il QG
non sta qui: ha una scheda sua (vedi «Il Quartier Generale»). Casa e vitto sono due tendine che si scrivono al cambio
(`select[data-casa]`, ascoltate in `_onRender`, `_casaCambia`): il master
trasloca un personaggio quando la storia lo trasloca, senza chiedere al
giocatore di aprire House. Le righe aperte restano aperte dopo un
ridisegno (`stato.contiAperti`), altrimenti ogni pagamento le richiuderebbe.

La scheda **Tempo** ha la stessa griglia del mese dell'App Calendario
(`grigliaMese()`, `calMese`, `calGiorno`): si tocca un giorno, sotto
compaiono i suoi eventi, e «nuovo evento» nasce su quel giorno. La data a
mano resta nel modulo per chi sposta un evento, ma non si batte più per
crearlo. «Metti la data» sta piegata: si fa a inizio campagna.

I tasti della console **portano la scritta**, non solo l'icona: Accredita,
Addebita, Ripara, Spegni, Salva badge. Un'icona da sola va bene sul telefono,
dove i gesti sono quelli di ogni telefono; su un banco di quattordici schede ogni
riga ha i suoi, e indovinare cosa fa un dischetto accanto a una tendina è il
modo di sbagliare scheda. Le tabelle che si toccano una volta — alloggi e
vitto, il modulo di un PNG, la chat di gruppo — stanno piegate in un
`<details>` (`.agent-console-piega`): ci sono, ma non stanno fra il master e
quello che fa a ogni sessione.

NCPD, Ziggurat, l'archivio aziendale e la
libreria degli shard sono i quattro archivi condivisi — impostazioni di
mondo, scritte solo da qui, lette da chiunque abbia l'App. La scheda Corp Link
governa **tutta** l'App: archivio, badge del tavolo e installazione, perché nel
telefono di un giocatore non c'è niente di tutto questo. L'arena mostra chi ha
un gladiatore collegato, come sta andando, e rimette in funzione un Agent
bruciato senza far pagare niente.

**Nessuno degli effetti delle App si spegne da solo in modo affidabile**, ed è
il motivo per cui la scheda «effetti attivi» esiste. Il consulto MedScan muore
quando `game.time.worldTime` supera la sua ora: se il tavolo non fa avanzare
l'orologio del mondo — e con `avanzaTempo` spento non avanza mai — quel `+1`
resta acceso per sempre. La marcatura 4Tify aspetta che si spenda il dado, e
la città di Ziggurat non scade affatto. Da lì il master li vede tutti, sa
quali sono già scaduti ma ancora scritti sulla scheda, e li spegne con un
tasto: possiede ogni scheda, quindi scrive diretto senza buste né client
eletti. Chi aggiunge un'App con uno stato persistente la aggiunga a
`_contestoStati()` e all'elenco bianco di `_onRevocaStato()`.

La stessa scheda ha due tasti che non spengono niente. **WatchBox si fa
scattare da qui** («Fai scattare», con una nota facoltativa — «passi nel
corridoio»): è il master a sapere se qualcuno è entrato nella stanza e se
ha superato la Furtività, e senza questo tasto l'antifurto non suonava mai.
`scattaWatchbox()` scrive l'allarme nel registro della stanza e manda al
proprietario un avviso che squilla. E **i guai di HusTool** stanno qui
finché il master non li segna «Fatto»: con un 10 il manuale lo manda alla
tabella degli incontri, e la carta in chat da sola si perdeva. Al postino
arriva anche una finestrella nell'istante in cui succede (`GUAI_VISTI` in
`agent.js`, come `PROPOSTE_VISTE`), e il riepilogo della sessione li conta
fra le cose da sistemare.

La console non è il telefono di nessuno. Per scrivere *come* qualcuno il
master ha due strade: **impersonare** un attore (apre il suo Agent vero, con
il suo numero — nessuna macchina nuova sotto) oppure uno dei suoi **PNG**,
che non hanno una scheda dietro. Il destinatario si sceglie dall'elenco del
tavolo — il master non deve ricordarsi i numeri dei suoi giocatori — e il
campo libero resta per chi nel tavolo non c'è. I PNG vivono nell'impostazione
di mondo `identitaMaster`, ognuno col suo archivio: `_rotta()` li riconosce e
restituisce `attoreAltro: null, aMaster: true`, e il postino scrive una copia
nell'archivio del PNG toccato oltre che sulla scheda di chi riceve. Sono gli
unici capi di corrispondenza senza attore, e gli unici che scrivano in
un'impostazione invece che in un flag. Vedi «I PNG del master».

«Numero libero», nel resto di questo file e nei commenti, è il nome di
prima: vuol dire un PNG del master.

### Il riepilogo della sessione

La scheda **Sessione** dice cosa è successo al tavolo da quando la sessione è
cominciata: per ogni personaggio i soldi e la REP guadagnati o persi, i
movimenti della banca, quanti messaggi, mail e chiamate; la posta arrivata ai
PNG; quanto tempo di gioco è passato; e **cosa resta da sistemare** —
richieste di soldi ai PNG, proposte del QG, dichiarazioni di tempo morto
aperte, effetti scaduti ancora sulla scheda — ognuna col tasto che porta alla
sua scheda. «Copia il riepilogo» lo mette negli appunti in testo semplice,
per il diario della campagna.

**Non tiene un registro suo.** Legge quelli che ci sono già — il registro
della banca, il `filo`, i ledger del sistema — e li taglia sull'ora d'inizio.
L'unica cosa scritta è l'impostazione di mondo `sessione`:

```js
{ inizio, mondo, eddies: { idAttore: n }, rep: { idAttore: n } }
```

`inizio` è l'ora vera (`adesso()`, l'ora del server), e su quella si taglia tutto: la
sessione è una serata al tavolo, e in una serata il master può far passare un
mese di gioco o nemmeno un minuto. `mondo` serve solo a dire quanto tempo di
gioco è passato. Le due fotografie servono perché **il ledger della
reputazione non ha date**: senza sapere quanta REP c'era a inizio serata,
«+1 stasera» non si potrebbe dire. Chi entra nel tavolo a sessione iniziata
non ha fotografia, e la sua differenza resta vuota invece di essere inventata.

**Una sessione nuova comincia da sola** al primo avvio del postino, se
l'ultima è cominciata più di dodici ore prima (`SESSIONE_SCADE`): un master
che si scorda di premere non deve trovarsi il riepilogo di tre serate
insieme. Il tasto «Nuova sessione» c'è comunque.

I conti sono di `riassuntoSessione()`, pura, che `verifica-sessione.cjs`
prova: una chiamata conta una volta anche se nel filo è una catena di
squillo, risposta e chiusura, e una voce passata due volte dalla giacenza
conta una volta sola (`idVoce`).

## La prima accensione

Un Agent appena tirato fuori dalla scatola non è il telefono di nessuno, e
prima di lasciarti entrare fa quello che fa un telefono vero: chiede. Cinque
passi (`SETUP_PASSI`) — chi sei, che faccia ha, dove vivi, com'è fatto il
dispositivo — e alla fine si apre già sbloccato: hai appena finito di averlo
in mano.

**Non chiede niente di nuovo.** Ogni passo è un pezzo di una schermata che
esiste già — Impostazioni e Casa — chiesto una volta invece che lasciato da
cercare. I tasti dei temi e degli sfondi sono quelli veri (`scegliTema`,
`sfondo`): scrivono subito, e il setup li mostra e basta.

L'unica aggiunta sono i **sei nomi di strada** sotto il campo dell'handle
(`HANDLE_SUGGERITI`, `handleSuggeriti()`), per chi al passo dell'identità
resta a guardare un campo vuoto. Sono un elenco chiuso spedito col modulo,
come gli sfondi, e non si traducono: un nome di strada è un nome proprio.
Sono sempre gli stessi per quel personaggio — nascono dal suo
identificativo, come il seriale — perché sei nomi che cambiano a ogni
ridisegno sarebbero una slot machine, non un suggerimento. La pillola
riempie il campo e **non ridisegna**: un `render()` lì butterebbe via il
valore appena messo, e a salvare ci pensa il passo.

Le due metà stanno in due posti diversi, e non è un dettaglio: il passo dove
sei è `this._setupPasso`, sull'istanza come `_pagina`, e muore con la
finestra; **le risposte vanno sulla scheda a ogni passo**, quindi chi chiude
a metà ritrova il setup dove l'aveva lasciato invece di ricominciare.

Il segno che è stato fatto è il flag `setup`, una chiave sola e non un conto
dei passi: mezzo setup non esiste. **Un Agent già in uso non lo rivede**: il
setup è arrivato dopo, e senza un controllo su questo il primo aggiornamento
avrebbe messo la schermata di benvenuto davanti a chi gioca con quel telefono
da mesi. Basta un segno di vita — un handle, una voce in rubrica, un
messaggio in archivio.

Quel controllo però vale **solo finché il flag non c'è**: appena il setup
comincia, decide il flag. Senza quel ramo il primo passo si sabotava da solo
— scrivi l'handle, l'euristica vede un telefono «già usato» e ti butta fuori
a metà giro. Sta **dopo** la chiamata in arrivo e prima
del vetro di blocco — un telefono che squilla si risponde comunque, ma un
telefono nuovo non ha un vetro da alzare finché non sa di chi è. Chi non
possiede la scheda non lo vede: non avrebbe modo di rispondere.

### Il ripristino

In fondo alle impostazioni, e riporta l'Agent alla prima accensione.
Cancella quello che sta **sul dispositivo** — identità, preferenze, rubrica,
note, incarichi, archivio, registro della banca, stato delle App —
l'elenco è `CHIAVI_RIPRISTINO`.

Non tocca due cose, per due ragioni diverse: eurodollari e reputazione stanno
sulla **scheda** e non sul telefono, e le App comprate sono **pagate** — un
ripristino non ripresenta il conto. Si riscaricano da sole, come dopo un
Agent bruciato. Nemmeno il numero se ne va: è la scheda SIM, non i dati.

La conferma non è cerimonia: rubrica, note e archivio non tornano — a meno
di averli esportati prima.

### Esportare e importare

Sopra il ripristino, nelle impostazioni: l'Agent va in un file JSON e torna
da un file JSON. Serve a un personaggio che cambia mondo, a un backup prima
della sessione che finirà male, al telefono di un PNG da riusare.

Il file **si scarica dal browser** (un `Blob` e un collegamento creato al
volo) e **si legge dal disco di chi gioca** (un `input[type=file]` creato al
volo, mai nel template). Nessuno dei due passa dal server: non è un
`FilePicker` e non carica niente nel mondo, quindi la trappola 1 resta in
piedi.

Il file è testo, e chiunque lo può scrivere a mano: per questo **chi importa
non decide tutto**. Le chiavi stanno in tre elenchi in `backup.js`.

**È una guardia contro gli errori, non contro chi bara.** Un giocatore
possiede la propria scheda, e con una riga di macro
(`actor.setFlag("cprx-agent", "appPossedute", …)`) si scrive da solo le
chiavi che qui gli sono negate — App comprate, badge, oro di Elflines —
senza passare dall'import. Lo stesso vale per soldi e reputazione, che
stanno sulla scheda. Quello che gli elenchi impediscono è che un file
vecchio o di un altro mondo, importato in buona fede, riscriva le
decisioni del master. Chiuderlo davvero vorrebbe dire spostare tutte
quelle chiavi in impostazioni di mondo, che scrive solo il GM: un lavoro
grosso per un problema che a un tavolo di fiducia non c'è.



| elenco | chi lo importa | cosa c'è |
|---|---|---|
| `CHIAVI_BACKUP_PERSONALI` | il proprietario della scheda | identità, preferenze, rubrica, note, incarichi, archivio, registro della banca, statistiche di Roach Race, HusTool, bozze di Patch Pro, Braindance, ricerche di Alex, storico di 4Tify |
| `CHIAVI_BACKUP_MASTER` | solo un GM | App comprate e installate, badge della Corp, casa e arretrati, tempo morto, WatchBox, Brainwasher, Elflines, Sentinel, arena, Agent bruciato, `corporativo`, `traumaExec`, il gladiatore (se l'attore c'è in questo mondo) |
| nessuno | — | il numero (è la SIM di questo mondo), le proposte del QG, e gli stati legati a un effetto sulla scheda: MedScan, Ziggurat, Big IAAA, 4Tify |

Le chiavi personali sono le stesse che il ripristino cancella: scriverle a
mano non dà niente che il giocatore non possa già scriversi. Quelle del
master valgono soldi (App pagate, oro di Elflines comprato con eb veri) o
decisioni del tavolo (il badge, gli arretrati, l'esito del tempo morto).
Gli stati con un effetto restano fuori perché l'effetto sta fra gli
ActiveEffect e non nel file: il flag senza l'effetto direbbe una cosa che la
scheda non fa. Soldi e reputazione stanno sulla scheda, come per il
ripristino.

Il controllo della forma (`FORMA_BACKUP`) deve conoscere le liste: una
chiave che non sta in nessun elenco si aspetta un oggetto. `hustool` è una
lista e fino alla 0.18 non c'era, quindi lo storico dei lavoretti si
scartava a ogni import senza che nessuno se ne accorgesse.

Importare **sostituisce**: le chiavi che l'importatore può toccare e che il
file non ha si tolgono. Un giocatore non tocca le chiavi del master nemmeno
per toglierle. Una chiave con la forma sbagliata (una lista che non è una
lista) si salta e resta com'era, e la conferma elenca tutto quello che è
stato saltato. Il nome nel file si sfugge prima di finire nella conferma, che
è HTML.

`preparaBackup()` è pura e decide tutto; `importaAgent()` scrive in due
aggiornamenti — prima toglie, poi scrive — perché in uno solo Foundry fonde
gli oggetti, e una `casa` importata si sarebbe mescolata con quella di
prima. Il file porta `formato` e `versione`: un file di una versione più
nuova del modulo si rifiuta invece di indovinare. `verifica-backup.cjs`
prova tutti questi casi.

## La schermata di blocco

L'Agent si apre bloccato: ora, data, chi sei, e l'impronta in fondo. Non è una
password — i permessi di Foundry già decidono chi può aprire cosa. È il gesto.
`this._sbloccato` sta sull'istanza e torna a `false` alla chiusura: mettere via
il telefono lo riblocca.

**Una chiamata che squilla scavalca il blocco.** Sta prima nel giro di
`_prepareContext`, perché un telefono che suona lo rispondi senza sbloccarlo.

## La banca

I soldi restano dove sono sempre stati: `system.wealth.value` sulla scheda,
attraverso `trovaEddies()`. La Banca **non tiene un secondo saldo** — sarebbe
una seconda verità destinata a divergere. Tiene il registro, nel flag `banca`.

`accredita(attore, importo, motivo)` muove il denaro: positivo accredita,
negativo addebita, e non scende mai sotto zero. Sul percorso del sistema
(`system.wealth.value`) passa da `deltaLedgerProperty("wealth", …)`, come la
reputazione: così ogni movimento dell'Agent compare anche nello storico degli
eurodollari della scheda, con il motivo. Fuori da quel percorso — un percorso
forzato a mano, un sistema senza l'API — scrive il valore e basta.

`paga()` è un suo caso particolare e **il segno lo mette lei**
(`-Math.abs`): `paga(attore, -prezzo)` addebita lo stesso. Un rimborso si
fa con `accredita()` col segno più — la Vetrina rimborsava con `paga(-prezzo)`
e addebitava il prezzo una seconda volta.

**Ogni movimento lascia una riga nel registro**, compresi Vetrina, App Store e
Agent nuovo: prima quei tre toglievano i soldi senza traccia nella Banca.

Due strade, per lo stesso motivo di sempre — sulla scheda di un altro non
puoi scrivere:

- **Master → giocatore:** il master possiede ogni scheda, quindi scrive
  diretto. Nessuna busta.
- **Giocatore → giocatore:** il mittente si addebita da solo; l'accredito
  viaggia come `accredito: { su, importo, causale, controparte }` sulla busta,
  e lo applica il client eletto da `toccaAMe()`. Stessa strada di MedScan.

L'eletto si sceglie **quando la busta nasce**. Se in quel momento non c'è
nessuno — nessun GM e nessun proprietario del beneficiario collegati — la busta
resta in giacenza con l'accredito addosso, e il mittente ha già pagato. Per
questo `consegnaArretrati()` applica accrediti ed effetti (`applicaAccredito()`,
`applicaRemoto()`) **prima** di consegnare: `consegna()` li toglie dalla copia
archiviata, e prima i soldi sparivano lì. Le due funzioni guardano se la cosa è
già fatta — la riga di registro porta l'id della busta — quindi chiamarle due
volte non paga due volte.

L'addebito viene prima: se fallisce non parte niente. Resta il buco già noto
degli acquisti — soldi tolti e messaggio mai partito — che senza transazioni
non si chiude.

### I quattro tasti sotto la carta

**Invia, Richiedi, Richieste, Scadenze.** Prima il terzo era «Carta», che
apriva un pannello con intestatario, numero dell'Agent e seriale — tre
cose già scritte altrove, e al tavolo sembrava un tasto che non faceva
niente — e il quarto «Componi», che apriva il tastierino del telefono.
In una banca nessuno dei due voleva dire niente. L'intestatario adesso è
stampato sulla carta, sotto il numero, come su una carta vera.

**Le richieste viaggiano come SMS**, ma l'SMS porta anche `richiesta: {
importo, causale }`. Chi la riceve la trova in due posti: nella bolla del
messaggio, col tasto «Paga N eb», e nel pannello Richieste della Banca, con
«Paga» e «Ignora». Pagare apre il bonifico **già compilato** — a chi,
quanto, perché — e resta da confermare: per questo una richiesta falsa
creata da macro non toglie niente a nessuno. Il bonifico chiude la
richiesta solo se va a chi l'ha fatta (`stato.richiestaDa`): cambiato il
destinatario, resta aperta. Le chiuse stanno in `richiesteChiuse`, un
elenco di `idVoce` potato come `zpostLette`. Il numero di quelle aperte sta
sul tasto, sull'icona della Banca e sulla tessera del dock
(`richiesteAperte()`).

**Le richieste ai PNG le paga il master dalla console.** Un PNG non ha
una scheda e quindi un portafogli: «Paga» — nella bolla del filo e in cima
alla scheda Banca — accredita direttamente chi ha chiesto, come ogni
pagamento del master, scrive la riga nel suo registro e gli risponde nel
filo **dal PNG a cui l'aveva chiesta** («Ti ho mandato 300 eb»), anche se
in quel momento il master sta parlando come un altro: così il giocatore sa
che è arrivato e da chi. «Rifiuta» chiude e basta. La Banca mostra le
richieste di **tutti** i PNG, con scritto per chi («per Sgt. Ortega») quando
i PNG sono più d'uno: `richiesteAlMaster()` senza argomenti le prende
tutte, e ogni voce porta `_identita`. Le chiuse stanno nel
`richiesteChiuse` del PNG; il numero delle aperte sta accanto alla voce
Banca della console.

**Le scadenze sono il conto del primo del mese letto prima che arrivi**:
casa e vitto, le App a canone installate, l'abbonamento a Elflines (a zero
se il vitto lo comprende). `scadenzeDelMese()` rifà gli stessi conti di
`riscuotiMese()` e `rinnovaAbbonamenti()` senza scrivere niente — chi
cambia una di quelle due cambia anche questa, e `verifica-soldi.cjs`
controlla che la cifra annunciata sia quella addebitata. Il pannello dice
se i soldi non bastano, se c'è un arretrato (col tasto per House), se il
master riscuote a mano (`mesiAuto` spento) o se il personaggio non è nel
tavolo — e allora non lo tocca nessuno. Ogni riga apre la sua App.

## La schermata principale

Viene dal progetto Claude Design **"Agent Phone Cyberpunk"**
(`Agent Phone.dc.html`). Tre pagine affiancate dentro una pista che scorre in
orizzontale, dentro `vistaHome`:

| pagina | cosa c'e' |
|---|---|
| 0 · quadro | data, orologio grande, blocco identita', tre cifre (rubrica, lavori aperti, street cred), **notifiche** — **non scorre**: quello che non ci sta viene tagliato |
| 1 · applicazioni | la griglia, App di serie e App comprate |
| 2 · rete e sistema | numero, riempimento dell'archivio, stato del dispositivo, registro del traffico |

Si cambia pagina in due modi: i trattini sotto la pista (`data-action="pagina"`)
e il trascinamento. **Le frecce no**: in Foundry muovono il token
selezionato — che è proprio quello di cui hai aperto il telefono — e le
prende prima dell'Agent, come il Tab (trappola 54). Fino alla 0.19.0 una
freccia cambiava pagina *e* faceva fare un passo al personaggio, e con
l'Agent aperto ma la mappa in mano la pagina girava da sola. Il trascinamento scrive la
trasformazione **direttamente sul nodo** e ridisegna una volta sola quando si
lascia: un render per movimento del dito rileggerebbe tutto il filo e
perderebbe il gesto a meta'.

La pagina sta in `this._pagina`, sull'istanza e non in `this.stato`: entrare in
un'App e tornare indietro deve riportarti dov'eri, e `_vai()` azzera `stato`.

### Le notifiche

`_contestoNotifiche()` mette insieme quattro sorgenti e ordina per data: il
filo (messaggi, squilli, sfide, mail — **solo in arrivo**), il registro della
banca, gli avvisi del flag `calendario` (vedi «Le notifiche del tempo») e le
voci `daMaster` di contatti, lavori e note. Ne restano otto.

Ogni riga dice *cos'è successo*, non cosa c'è scritto: `Chiamata persa`,
`Accreditati 2400 eb`. Una chiamata è persa se nella sua catena non compare
mai `risposta`. Il bordo a sinistra codifica il genere — giallo la
corrispondenza, cyan i soldi in entrata e il master, rosso quello che è andato
storto — e `nuovo` marca il non letto con un punto d'accento.

Toccare una notifica porta **dove è successa la cosa**: con un numero apre
quel filo (`apriConversazione`), senza apre l'App (`apriApp`). L'azione sta
nel contesto, non nel template.

**La copertura vale anche qui:** il mittente passa da `_coperto()` come in
ogni altra vista, e un numero coperto resta `???` anche in notifica.

### La striscia

Le notifiche del quadro lasciavano un buco: dentro un'App non c'era **niente**
che dicesse che ti hanno scritto, e il quadro lo vedevi solo tornando
indietro. La striscia (`.agent-banner`, `_contestoBanner()`) lo chiude —
scende dall'alto, sta sopra allo schermo, e si vede in qualunque App.

Mostra **una riga sola**, la più recente non letta. Non è un secondo elenco:
un telefono che impila cinque strisce non fa leggere niente, e le altre stanno
già nelle notifiche del quadro, che è il posto dove si guarda cos'è successo.

Non sta in `base`, e non è una svista: si mette dopo il vetro di blocco, dove
le quattro viste che coprono tutto lo schermo — guasto, chiamata, setup,
blocco — sono già uscite. Il dock invece in `base` ci sta davvero, e per
spegnerlo su quelle viste deve passare `dock: null`.

Due regole ereditate: **il numero coperto resta `???`** (passa da
`_coperto()` come ogni altra vista), e sul filo che stai già leggendo la
striscia non compare — ti annuncerebbe una cosa che hai sotto gli occhi.

**La striscia si vede una volta sola.** Prima la chiusura stava solo
sull'istanza e tornava a zero chiudendo la finestra: a ogni riapertura
dell'Agent la stessa striscia riscendeva, e sembrava che i messaggi
arrivassero due o tre volte. Adesso quello che è stato visto sta nel flag
`bannerVisto` — l'ora della riga più recente già annunciata — e
`_contestoBanner()` prende il massimo fra quel flag e `this._bannerChiuso`.

La striscia si chiude da sola dopo `STRISCIA_DURATA` (sei secondi), con la
×, o toccandola; in tutti e tre i casi passa da `_segnaStrisciaVista()`. Il
flag lo scrive solo chi possiede la scheda, e **mai il GM che guarda dentro
l'Agent di un giocatore**: lo segnerebbe visto al posto suo. In quel caso
resta il valore sull'istanza. La regola sta in `segnoPerConto()` e vale per
**tutti** i segni di «già visto» — i letti dei messaggi, le mail aperte di
ZPost, le chiamate perse guardate: fino alla 0.19.0 valeva solo qui, e un
master che curiosava in un filo spegneva il pallino al giocatore. L'animazione d'ingresso parte una volta per
riga (`_strisciaAnimata`): un ridisegno qualsiasi non la fa riscendere.

Nessuna di queste strade segna niente per letto: il pallino nell'elenco
resta, e il quadro continua a portare la riga.

**Il quadro non scorre.** È una schermata, non una lista: `.agent-pagina.quadro`
è `overflow: hidden` e l'elenco delle notifiche prende lo spazio che avanza
(`flex: 1 1 auto; min-height: 0`) nascondendo quello che eccede, con una
sfumatura sull'ultima riga perché una riga mozzata a metà è peggio di una
riga in meno. Il `min-height: 0` non è decorativo: senza, un figlio flex non
si stringe sotto il proprio contenuto e la pagina cresce lo stesso.

Del mockup **non** sono state portate la scocca del telefono, la tacca e i
tasti laterali: la finestra di Foundry e' gia' il telefono, e disegnarne un
altro dentro voleva dire due cornici. Non sono stati portati nemmeno segnale,
batteria e i tre interruttori della pagina di sistema, che nel mockup erano
numeri inventati: al loro posto ci sono le uniche cose che l'Agent sa
davvero di se' — numero, archivio, dispositivo impiantato, e il registro e' il
filo vero. Le tacche di segnale nella barra di stato sono rimaste, ma sono
`aria-hidden`: sono decorazione dichiarata, non una misura. Con loro stanno
le sbarrette, il `5G` e la sagoma della batteria — tutti `aria-hidden`, per
lo stesso motivo. Quello che **non** è stato portato dalla barra del
prototipo è la **percentuale di carica**: `68` accanto alla batteria è un
numero, e un numero finto accanto all'ora vera fa dubitare anche dell'ora.
La rete invece dice `CITINET`, che è il nome che ha in gioco, non una
misura.

`style-hover` nel `.dc.html` **non fa niente**: il runtime del formato non lo
implementa (in `support.js` la parola "hover" non compare). E' l'annotazione
del progettista, e diventa una regola `:hover` vera qui.

## La forma delle App

Il progetto di design ha cambiato lingua, e adesso è **una sola**: spigoli
vivi ovunque, fuori come dentro le App. Le schede tonde non ci sono più.

Al loro posto c'è il **pannello**: un vetro appena più scuro dello schermo
(`--agent-vetro`), una **barra d'accento sul filo sinistro** e un capello
bianco tutt'intorno (`--agent-orlo-pannello`). Da solo il vetro non si
vedrebbe — a farlo leggere sono quei due segni. Le righe dentro sono
separate da un **tratteggio** che prende la tinta dell'App
(`--agent-separatore`): una linea piena disegnava un reticolo, e in un
pannello senza cornice il tratteggio dice «continua» invece di «finisce
qui».

Restano tonde tre cose sole, e ognuna perché è un cerchio vero o quasi: il
tondo delle iniziali, la tessera accesa delle linguette in fondo a Phone
(12px, per staccarla dalla barra squadrata che la contiene) e le **bolle di
un messaggio** — 14px con l'angolo dalla parte di chi parla squadrato, che è
quello che fa la coda. Un filo di messaggi tutto a spigolo vivo non somiglia
più a una conversazione.

Il motivo che ricorre è invece l'**angolo tagliato** (`--agent-taglio`), in
alto a destra e in basso a sinistra: ce l'hanno la mattonella della griglia e
il blocco d'apertura di ogni App. Si fa con `clip-path`, non con un raggio, e
le misure vanno in percentuale — il blocco si allarga con lo schermo, e un
taglio in pixel su un blocco largo diventa una scheggia.

**Attenzione a una trappola del CSS:** una variabile che ne contiene
un'altra si risolve **dove è dichiarata**, non dove la si usa.
`--agent-separatore` e `--agent-orlo-pannello` contengono
`var(--agent-accento)`: dichiarate solo sulla radice si congelavano
sull'accento del tema, e dentro Messaggi il filo del pannello restava giallo
acido invece di diventare ciano. Sono ridichiarate **sulla scocca** — lo
stesso elemento che porta `app-<chiave>`, e quindi la tinta dell'App.

I caratteri sono due, come nel progetto: **Rajdhani** per il testo che si
legge, il monospaziato per etichette, sigle e cifre. La regola sta su
`.agent-scocca`, ma va rimessa a mano su quello che è dentro un `<button>` —
una riga d'elenco spesso lo è, e la regola generica sui bottoni li porta
tutti al monospaziato.

**Nessun testo sotto i 10 pixel** (`0.625rem`). Etichette e sigle in
monospaziato maiuscolo scendevano fino a 6: su un monitor da 1080p non si
leggevano, e su un Mac sembravano a posto (trappola 56). Lo controlla
`verifica.cjs`, quindi una misura nuova più piccola non passa.

Otto pezzi ricorrono ovunque e stanno in un posto solo, sotto «i pezzi che
ricorrono in ogni App»:

| classe | cos'è |
|---|---|
| `.agent-pillola` (e `.agent-linguetta`) | il filtro tondo. Acceso si **tinge**, non si riempie |
| `.agent-cerca` | la barra di ricerca a pillola; il campo dentro perde bordo e fondo |
| `.agent-eroe` / `.agent-sfida` | la scheda d'apertura, con la tinta dell'App in sfumatura |
| `.agent-tondo-iniziali` | il tondo con le iniziali — per i contatti non ci sono ritratti |
| `.agent-cta` | il tasto pieno in fondo. **Uno solo per vista** |
| `.agent-tasto-lungo` | la pillola scarica che chiude un elenco: «+ nuovo messaggio», «+ nuova nota» |
| `.agent-punto` | il pallino del non letto |
| `.agent-sezione-riga` | il titolo di sezione: etichetta, filetto, e a volte una cifra a destra |

### I moduli a passi

Un modulo che chiede più di una cosa si scrive **a passi numerati**, come
la posta della console: un tondo col numero e una parola — «A chi»,
«Quanto», «Perché» — e il passo dopo compare solo quando hai fatto quello
prima. Fatto, il passo si richiude in una riga sola (chi hai scelto, e
«Cambia»); quello che non tocca ancora resta scritto ma spento, così si
vede dove si arriva. Il tasto in fondo dice tutta la frase: «Invia 200 eb
a Rogue», «Collega per Kiwi · Chirurgia · 500 eb».

Prima BangMe apriva con un importo enorme e la rubrica sotto, la Banca
aveva tre campi senza nome, e MedScan un campo «per quale Agent» sopra un
listino con un tasto su ogni voce: si capiva cosa c'era, non in che
ordine andava fatto.

| classe | cos'è |
|---|---|
| `.agent-passo` | il titolo del passo; `.fatto` riempie il tondo, `.spento` lo abbassa |
| `.agent-passo-scelta` | il passo fatto, chiuso in una riga con «Cambia» |
| `.agent-passo-riga` | una riga della rubrica da toccare |
| `.agent-passo-testa` | «← Conto» più il titolo, quando i passi hanno una schermata loro |

Dove ci sono: BangMe e i due pannelli della Banca (mandare e chiedere, che
adesso coprono carta e movimenti finché non hai finito), MedScan, il
Gladiator, il gruppo nuovo dei Messaggi e la mail di ZPost.

**Scegliere a chi è un pezzo solo.** `_contestoTrasferimento()` dà la
rubrica, chi è scelto, gli importi e la frase del tasto; le azioni sono
`trasfA` (tocchi una riga, o «Cambia» col numero vuoto), `trasfNumero` (il
numero scritto a mano) e `trasfImporto`. Lo usano anche MedScan e il
Gladiator, che di soldi non ne mandano ma un destinatario lo scelgono:
il numero sta in `stato.bersaglio`, e `_vai()` lo azzera cambiando App. Un
numero coperto resta `???` e il numero va solo in `data-numero`.

Mandare soldi è una funzione sola, `_eseguiTrasferimento(app)`, per BangMe
e per la Banca — prima erano due copie dello stesso giro. Il campo
dell'importo aggiorna la frase del tasto e il saldo che resta scrivendo sul
DOM (`_scriviImporto()`), non ridisegnando: un `render()` a ogni cifra
toglierebbe il fuoco dal campo. A un PNG del master non si mandano soldi:
non ha una scheda dove accreditarli (una richiesta di un giocatore a un PNG la
paga il master dalla console, vedi «La banca»), e prima la Banca ci provava e si
rompeva a metà.

Il titolo di sezione porta le **parentesi quadre** del prototipo, e le porta
dal CSS (`::before` / `::after` sull'etichetta che apre la riga) e non dal
testo: non sono una parola, sono la forma del titolo, e nei file di lingua
sarebbero finite dentro duecento chiavi. Le prende solo l'etichetta con il
filetto accanto — quelle sciolte dentro un'App (`FILTRI SENSORIALI`,
`LIBRERIA`) nel prototipo non le hanno, e metterle a tutte avrebbe fatto
sembrare tutto un titolo.

Il pieno è riservato al `.agent-cta`, ed è la ragione per cui i filtri
restano tinti: se se lo prendessero anche loro non si capirebbe più qual è il
comando della schermata. Il `.agent-tasto-lungo` non gli fa concorrenza
perché non è un comando: in fondo a un elenco di conversazioni non c'è niente
da confermare, c'è la cosa che si fa dopo aver letto.

**Il non letto è un punto, non un contatore.** Quante righe non hai letto non
cambia niente, che ce ne siano lo cambia — e un numero dentro una pastiglia
rossa in mezzo a un elenco tirava l'occhio più del nome di chi ha scritto.
`.agent-conta` resta per il dock e per l'icona, dove il numero invece serve.

`.agent-elenco` **è** il pannello: niente `gap`, niente riquadri impilati. Chi
scrive un elenco nuovo non deve fare niente, e chi vuole un filo colorato a
sinistra (lo stato di un lavoro, una riga NCPD) usa
`box-shadow: inset 3px 0 0` e non `border-left` — un bordo vero rientrerebbe
il contenuto solo sulle righe che ce l'hanno, e l'elenco sembrerebbe storto.

La testata porta la tinta in sfumatura diagonale, il marchio sotto il titolo
e una **spia di marca in basso a destra**. Il filo lungo tutto il bordo alto
è stato tolto: sotto la tacca del telefono era una seconda riga orizzontale a
due millimetri dalla barra di stato. La spia sta in basso e non a metà
altezza perché lì finirebbe sotto i tasti che diverse testate hanno a destra.

## Lo sfondo

Si vede in due posti — la home e il **vetro di blocco** — e in nessun altro:
dentro un'App c'è un'applicazione a schermo pieno, e una foto sotto un
estratto conto è rumore. Il controllo sta nel contesto (`sfondoVisibile`,
messo da `_contestoHome()` e `_contestoBlocco()`) e **non** nel CSS: diverse
App si ridisegnano il fondo dello schermo per conto loro, e ognuna
vincerebbe su una regola generica.

Sopra l'immagine c'è un velo a gradiente che si chiude verso il basso. Non è
decorazione: le foto sono immagini vere, e senza velo il testo bianco su un
cielo chiaro non si legge.

**Le immagini sono un elenco chiuso**, in `assets/sfondi/`, dichiarato in
`SFONDI`. Aggiungerne uno è il file più una riga. Lo sfondo scelto sta nel
flag `sfondo` dell'attore — non è un'impostazione client come il tema: il
tema è il gusto di chi ha il monitor davanti, lo sfondo è il telefono di un
personaggio, e due personaggi dello stesso giocatore ne hanno due.

Questo **non** riapre la porta chiusa dalla trappola 1: qui non si carica
niente. Non c'è nessun `FilePicker` nell'Agent e continua a non essercene.

## La griglia delle App

Quattro colonne, e la mattonella non è più un riquadro: è un **quadrato
tondo** con dentro l'icona, e il nome sta **fuori**, sotto. Sopra uno sfondo
il nome dentro la casella non si leggerebbe, e per questo si porta dietro la
propria ombra.

**Lo spigolo è tagliato, non tondo.** In alto a destra e in basso a sinistra,
con `clip-path: polygon(...)` e le misure in percentuale — la mattonella si
stringe con la colonna, e un taglio in pixel su una casella più piccola
diventa uno smusso da mezzo lato. Il `clip-path` taglia anche le ombre:
quella interna segue il profilo, ed è quello che si vuole; quella esterna
sparisce, quindi l'alone del passaggio del mouse passa da `filter:
drop-shadow()` e non da `box-shadow`.

La tinta la prende da `app-<chiave>`, che il template mette sulla mattonella
**e** che la scocca porta quando l'App si apre: i due selettori stanno nello
stesso blocco, quindi il colore di un'App è scritto in un posto solo. Chi
aggiunge un'App di marca non deve fare niente in più.

### Cosa c'è già e cosa si scarica

Un Agent nuovo ha undici App: **Telefono, Messaggi, ZPost, Ask Alex Anything,
Garden, Note, Incarichi, Banca, Negozio, Impostazioni e App Store**. Tutto il
resto si compra da lì dentro — anche le App gratuite del DLC che non sono in
questo elenco.

Le tre della Ziggurat — Alex, ZPost, Garden — sono gratuite nel manuale e
stanno **in `APP_ACQUISTABILI` come tutte le altre**, con `diSerie: true`.
Non sono un secondo elenco: un'App definita in due posti è un'App che prima o
poi diverge. La regola vive in un punto solo, `appPossedute()` e
`appInstallate()`, che le riportano sempre — quindi la griglia, il dock e lo
Store le vedono senza sapere niente di tutto questo. In catalogo compaiono
con la scritta «di serie» e nessun tasto: non c'è niente da comprare e niente
da togliere, e `_onDisinstallaApp()` rifiuta comunque, perché da macro ci si
arriva.

Casa, QG e Calendario non sono in quell'elenco e restano lo stesso sulla
griglia: non sono App di Black Chrome, sono meccaniche del modulo — l'affitto,
la base della squadra e il tempo morto — e non hanno un prezzo da mettere in
vetrina. Il QG è l'unica che si spegne: con l'impostazione `qg` spenta
dalla console, `appDiSerieVisibile()` la toglie dalla griglia.

## Il quadro

Sotto l'identità ci sono **tre cifre** — rubrica, lavori aperti, street cred —
e non più la scheda del dispositivo. Modello e seriale non cambiano mai e si
leggono comunque nella pagina di sistema: nel quadro rubavano righe alle
notifiche, che sono la cosa che si guarda davvero. La reputazione non è una
copia: `trovaReputazione()` legge il ledger del sistema, come StreetWire.

La pagina di sistema ha in più due scorciatoie che su un telefono ci sono
sempre — le impostazioni per intero e il blocco (`data-action="blocca"`, che
rimette `_sbloccato` a `false` e torna alla prima pagina) — e la scheda del
dispositivo che veniva dal quadro. Il blocco sta **anche** in fondo alle
impostazioni, dov'è nel prototipo: è lo stesso `data-action`, non un secondo
meccanismo.

## Messaggi

L'elenco è quello del prototipo: tondo con le iniziali, nome e ora sulla
prima riga, anteprima e pallino del non letto sulla seconda. L'ora è
`etichettaQuando()` — l'orario se è di oggi, la data corta se è di prima, e
«oggi» è quello **del calendario di gioco** (vedi «Le date si leggono in
gioco»): un orario secco su una riga di tre settimane fa non dice niente, e
una data completa su una riga di stamattina ruba lo spazio al nome.

**Il campo del numero nuovo non è sempre aperto.** Lo apre la pillola in
fondo (`data-action="compositore"`), e lo stato sta in `this._compositore`
sull'istanza come `_pagina`: entrare in un filo e tornare indietro non deve
lasciarlo aperto, e `_vai()` lo azzera. Prima era una riga di modulo — campo,
due bottoni — in mezzo a un elenco di conversazioni, e la cosa che si fa
entrando nei messaggi è leggere quelli che ci sono, non scriverne uno nuovo.

La barra di scrittura di un filo ha il campo a pillola e l'invio in un tondo
pieno con la tinta dell'App: era l'ultimo spigolo rimasto sotto un filo di
bolle tonde.

## Phone

**Una sola App.** Contatti non ha più un'icona sua: `APP.contatti` porta
`dentro: "telefono"`, che la toglie dalla griglia della home e dice dove
tornare dopo aver salvato una voce (`_tornaDentro()`). Su un telefono la
rubrica non è un'applicazione a parte, ed era l'unica ragione per cui qui ce
n'erano due.

Dentro, quattro linguette in basso — `stato.telefonoScheda`, di serie
`tastierino`:

| linguetta | cosa c'è |
|---|---|
| preferiti | la stessa rubrica filtrata su `preferito` |
| recenti | lo storico delle chiamate, con l'esito |
| contatti | la rubrica, con la ricerca, chiama e il tasto per aggiungerne |
| tastierino | display, dodici tasti tondi con le lettere sotto le cifre, tasto verde |

I preferiti **non sono una seconda lista**: sono il campo `preferito` su una
voce di rubrica, e `_contestoRubrica(soloPreferiti)` è la stessa funzione.
Una lista di numeri a parte sarebbe stata una seconda verità da tenere
allineata alla prima.

### La scheda di un contatto

Sopra le quattro linguette ce n'è una quinta che non è una linguetta:
`stato.contattoNumero`. Prende tutto lo schermo, la barra delle linguette
resta, e toccarne una chiude la scheda — restare aperti su un contatto mentre
in fondo si accende «recenti» non vorrebbe dire niente.

**Si apre da un numero, non da un identificativo di rubrica.** Così funziona
anche per chi in rubrica non c'è: se la voce esiste si prendono ruolo, handle
e note, altrimenti resta il numero e il tasto «salva in rubrica».

La copertura vale qui come ovunque: di un numero coperto non si scrive la
cifra, non si offre di salvarlo e non compare la stella. Chiamare e scrivere
funzionano lo stesso, perché il collegamento passa da `data-numero`, che non
si legge.

**Le ricerche non guardano mai il numero** — né in rubrica, né nei messaggi,
né negli elenchi generici. Cercare per numero farebbe emergere un numero
coperto da quale riga resta in elenco: la copertura si perderebbe senza che
la cifra compaia mai da nessuna parte.

Il modulo dei contatti è quello generico di sempre: `nuovo` e `modifica`
accettano un `data-app`, e da lì aprono il modulo di un'altra App senza che
serva un elenco da cui partire.

**Lo storico delle chiamate sta qui, non nei messaggi.** `chiamateRecenti()`
accorpa per `idChiamata` e ricava l'esito dalla catena — persa se non c'è mai
stata una risposta. Il pallino sull'icona conta le perse non ancora guardate
(`chiamatePerse()`, flag `chiamateViste`).

**`conversazioni()` continua a leggere anche le chiamate**, e non è una
dimenticanza: è lì che si conta la copertura, e uno squillo anonimo è una
presentazione (`vocePresenta()`). Toglierle da quella funzione aprirebbe un
filo coperto. Si filtra dove si mostra, in `conversazioniSms()`.

### Chiamate a più capi

Una chiamata di gruppo è la stessa voce `TIPO.CHIAMATA` con dentro `membri` e
`aAttori` — le stesse due chiavi dei messaggi di gruppo, già gestite da
`consegna()` e `giacenza()`. Nessun registro nuovo: i partecipanti sono i
`membri` dell'ultima voce che li porta, e chi si aggiunge in corsa manda una
voce con l'elenco allargato.

Lo stato di ognuno si legge dalle sue voci: chi ha risposto, chi ha
rifiutato, chi ha riagganciato. Chi non compare sta ancora squillando, e chi
ha aperto la chiamata è in linea dal primo squillo. **`connesso` non è
`mioStato`**: chi chiama è «in linea» per definizione, ma finché non risponde
nessuno la sua schermata deve dire *sto chiamando* — e da `connesso` dipende
anche il permesso di mandare la chiamata in secondo piano.

`persa` vale per tutta la chiamata, non per un capo solo: la scrive chi
annulla uno squillo a cui non ha risposto nessuno, e da lì la telefonata è
finita per tutti. Senza quel controllo, una chiamata annullata di ieri
tornava a squillare all'apertura dell'Agent.

Chi riaggancia in un gruppo esce solo lui: gli altri restano, e la chiamata
finisce quando non ne resta nessuno. Chi è uscito sparisce dall'elenco dei
partecipanti, e il nome «Gruppo · N» conta chi c'è adesso.

### La chiamata in secondo piano

`this._chiamataSfondo` sta sull'istanza e non in `stato`, come `_pagina`:
`_vai()` azzera `stato`, e girare fra le App non deve far ripartire la
schermata a schermo intero. Ci va **solo una chiamata già risposta** — uno
squillo in arrivo prende sempre lo schermo.

Ne resta la striscia in cima, che sta in `base` perché si rende fuori dalle
viste. `_avviaCronometro()` scrive con `querySelectorAll("[data-durata]")`:
è la stessa trappola degli orologi.

## La scocca e il dock

La finestra dell'Agent **non ha cornice** (`window.frame: false`): il telefono
è disegnato dentro — guscio, tacca, tasti laterali, barretta — e due cornici
una dentro l'altra erano il motivo per cui il corpo del telefono non era mai
stato portato dal mockup.

Il prezzo è che trascinamento e chiusura non li dà più Foundry:

- il **manico** è la targhetta sopra il telefono (`data-manico`,
  `_agganciaTrascinamento()`), che scrive con `setPosition()` — funziona anche
  senza cornice;
- la **chiusura** è il suo tasto, con l'azione `close` di ApplicationV2, che
  vale anche a finestra senza cornice;
- gli ascoltatori del trascinamento stanno su `window` e vanno staccati alla
  chiusura, come quelli delle frecce;
- niente `resizable`: la maniglia sta sulla cornice, e un telefono ha la sua
  misura.

Il **dock** è l'altro pezzo del mockup che mancava: quattro tessere fisse
sotto lo schermo — Phone, Messaggi, Banca, Incarichi. Sta in `base`, come la
barra di stato. La rubrica non ci va: sta dentro Phone, a un tocco.

**Sul vetro di blocco, nella prima accensione, dentro una chiamata e su un
Agent bruciato il dock non c'è**: quelle quattro viste coprono tutto lo schermo, e ci si arriva passando
`dock: null` nel loro contesto — è l'unico modo per spegnere una cosa che
sta in `base`.

Il telefono disegnato ha cambiato due dettagli che prima avevano senso: la
barra di stato non ha più fondo né riga sotto (su un telefono sta *sullo*
schermo, non sopra), e il filo d'accento in cima alla scocca è sparito —
era una cornice dentro un'altra. Il dock segue gli angoli smussati dello
schermo e non ha reticolo fra le tessere.

La console del master resta **con la cornice**: è un banco, non un telefono in
tasca.

## La Vetrina

Le righe sono quelle del prototipo: riquadro dell'immagine a sinistra, nome e
provenienza in mezzo, prezzo e disponibilità incolonnati a destra. Il
riquadro è **sempre quadrato e sempre della stessa misura**, anche quando
l'oggetto non ha un'immagine: un elenco dove le righe con l'icona rientrano e
le altre no sembra storto. Chi non ce l'ha mostra il tratteggio e la scritta
`IMG`, come nel mockup.

Resta invece la struttura a due schermate — banco delle categorie, poi la
merce con la briciola per tornare — che il prototipo non ha. Lì le categorie
sono una fila di pillole, e con sessanta compendi indicizzati quella fila
sarebbe stata sei righe di pillole prima di vedere il primo oggetto.

«Solo abbordabili» è diventato due pillole invece di un interruttore a icona:
`_onAbbordabili()` legge `data-tutti` per sapere quale delle due ha premuto.

**Il catalogo non si aspetta dentro il ridisegno.** Prima `_contestoNegozio()`
faceva `await catalogo()`, e la finestra restava ferma per i secondi
dell'indicizzazione senza dire niente. Adesso legge `catalogoPronto()`: se il
catalogo non c'è ancora, la Vetrina mostra una barra coi compendi letti
(`avanzamentoCatalogo()`, scritta sul DOM da un timer come gli orologi) e si
ridisegna con `aggiorna()` quando ha finito. Il timer si ferma alla
chiusura, come quello di Roach Race.

**La precarica** fa il lavoro prima che serva: cinque secondi dopo `ready`,
`precaricaCatalogo()` costruisce il catalogo in sottofondo — solo per un GM o
per chi possiede un personaggio che può avere l'Agent, e solo con
l'impostazione client `precaricaVetrina` accesa (di serie sì). Precarica e
Vetrina aperta nello stesso momento ricevono la stessa promessa: non si
indicizza due volte. Se la costruzione fallisce tutta, il catalogo torna a
niente e la prossima richiesta riprova — una promessa rifiutata tenuta in
memoria avrebbe chiuso la Vetrina per la sessione.

## Casa e vitto

L'App **House** tiene dove vivi e quanto ti costa: alloggio (cubicolo, conapt,
conapt corporativo, villa, per strada) e vitto (kibble, generico, buono). Il
totale è il canone mensile.

Il **Corporativo** non paga: casa e vitto glieli dà l'azienda. Si riconosce
dal ruolo sulla scheda (`type === "role"` col nome che contiene
`corporate|corporativo|corpo`), e l'impostazione `corpGratis` spegne
l'automatismo per chi preferisce assegnare a mano. Un Corporativo non può
nemmeno cambiare alloggio dall'App: non è casa sua.

**Il canone scatta col calendario, e c'è voluto il calendario per farlo.**
Prima lo faceva partire solo il tasto del master, di proposito: appenderlo
all'orologio del mondo era lo stesso meccanismo che teneva il consulto MedScan
acceso all'infinito — se il tempo non avanza, non succede mai. Adesso il tempo
lo fa avanzare la console, quindi l'automatismo ha su cosa appoggiarsi.
`riscuotiMese()` sta fuori dalla console perché ha due chiamanti: il tasto e
l'hook del tempo. Chi non ha i soldi **non va sotto zero**: gli si segna un
mese di arretrato, e cosa succede a chi non paga l'affitto a Night City lo
decide il master. L'impostazione `mesiAuto`, di serie accesa, spegne
l'automatismo; il tasto resta in tutti e due i casi, e con l'automatismo
spento lo dicono tutte e due le parti — una riga sotto la levetta nella
console e una nota dentro House, perché una levetta da sola non dice in che
stato sei.

### Alloggi e vitto homebrew

`ALLOGGI` e `VITTO` restano le tabelle del manuale, ma non sono più l'unica
verità: l'impostazione di mondo `casaExtra` tiene le voci aggiunte dal master
e gli scostamenti sui canoni di serie.

```js
{ alloggi: [{ chiave, nome, canone }], vitti: [...], canoni: { conapt: 1200 } }
```

**Nessuno legge più `ALLOGGI` e `VITTO` direttamente.** Si passa da
`alloggi()` e `vitti()`, altrimenti un canone cambiato dal master vale in una
schermata e non nell'altra. Una voce del manuale porta `etichetta` (chiave di
lingua), una homebrew porta `nome` (testo scritto dal master):
`etichettaCasa()` risolve i due casi e nessun chiamante deve sapere quale ha
in mano.

Si scrive dalla console, scheda **Banca**: le righe del manuale hanno il
canone modificabile col prezzo di serie scritto accanto, le homebrew si
aggiungono in fondo. Il tasto di ripristino toglie una voce homebrew o rimette
il prezzo di serie — su una riga mai toccata non compare.

### Pagare il mese da soli

Il tasto `casaPaga` scala il totale e scrive la riga nel registro, con la
stessa strada della Banca: `accredita()` col segno meno più `segnaMovimento()`.
Serve in due casi — con `mesiAuto` spento è l'unico modo, e con l'automatismo
acceso salda un arretrato. Se un arretrato c'è, paga quello: chi deve un mese
non sta pagando in anticipo il prossimo.

**Lo storico dei pagamenti non è archiviato.** Sono le righe della banca che
portano la causale del canone, filtrate. Un secondo registro sarebbe una
seconda verità, la stessa ragione per cui la Banca non tiene un saldo suo.

Alloggio e vitto sono **pillole** e non più due menu a tendina: sono quattro
voci per uno, e una tendina per quattro voci nasconde la scelta dietro un clic
in più. Si premono e basta (`casaScegli`), come i temi — il tasto «salva» non
c'è più e con lui è sparito `#onCasaSalva`.

### Il Quartier Generale

Ha un'App sua, **QG** (`APP.qg`, tinta ocra `#e8a33d`), e una scheda sua
nella console. House non ne sa più niente se non lo sconto, che compare
nel conto del mese.

**La prima versione era inventata**, ed è stata buttata: punti per
personaggio, quattro migliorie di cui una — l'orto idroponico — che il
manuale non ha, uno sconto d'affitto «di un terzo» che il manuale non dice,
e smontare rimborsava. Adesso segue il DLC «Non c'è Posto Come Casa» (il
PDF non sta nel repository, come i manuali di Elflines):

- i **PMQG sono della squadra**: il master li dà insieme ai PM della colonna
  Gruppo, nella stessa quantità. Stanno nell'impostazione di mondo `qg`,
  non sulle schede;
- **dodici migliorie** (`QG_MIGLIORIE`), 40 PMQG l'una (`QG_COSTO`), e
  ognuna si compra una volta e prende **un potenziamento** da 40. La
  Riduzione dell'Affitto ne prende uno per letto fino a raddoppiare i
  `letti` del QG; il Sostegno Morale fino a dieci, con la tabella dei
  livelli dove il 4 rimpiazza l'1, il 9 il 4 e l'8 il 6
  (`bonusSostegno()`);
- **i punti non tornano**. Togliere una miglioria dalla console è
  perderla, e chiede conferma;
- **la spesa è una decisione della squadra**: dal telefono si **propone**
  (flag `qgProposte` sulla propria scheda, l'unica cosa che un giocatore
  può scrivere), il tavolo vede tutte le proposte, e il master **approva**
  o rifiuta. Il master può anche comprare direttamente;
- la **Postazione di Lavoro** persa va ricostruita prima di spendere in
  altro, o il membro della squadra se ne va. Il modulo non blocca — il
  manuale dà la scelta — ma `opQg()` torna `avviso: "postazione"` e il
  registro lo scrive;
- senza **accesso** al QG (un tasto nella console) i benefici non valgono.

**Il modulo fa i conti solo di due migliorie**, perché sono le due che
toccano soldi che il modulo tiene già:

| miglioria | conto | per chi |
|---|---|---|
| Riduzione dell'Affitto | l'affitto della categoria più bassa (`canoneRidotto()`): il canone più alto fra quelli più bassi del tuo, saltando gli alloggi della Corp; dal più economico si scende a 100 eb | chi ha `casa.nelQg`, che si accende dall'App o dalla console |
| Sostegno Morale | 50 eb in meno di vitto (`QG_SCONTO_SOSTEGNO`) | tutti |

Il resto — bonus alle prove, guarigione, progetti, Umanità a inizio mese,
FORTUNA — sta scritto nell'App e lo applica il tavolo. È la scelta del
tempo morto: i percorsi sulla scheda li decide il sistema, e indovinarli
voleva dire rompere in silenzio.

Con la tabella degli alloggi del modulo la categoria più bassa è un salto
grosso (il conapt da 1000 scende al cubicolo da 200): il manuale ragiona
sulla sua tabella delle proprietà, che ha più righe. Chi vuole salti più
corti aggiunge alloggi homebrew, e `canoneRidotto()` li usa.

Ogni cambiamento è un ordine e passa da una funzione pura sola,
`opQg(qg, ordine)`, che torna `{ qg }` o `{ errore }` — come `opGarden()`.
La usano la console (`_eseguiQg()`, che scrive e avvisa il tavolo) e
l'App, a secco, per non far partire una proposta che non passerebbe.
`verifica-qg.cjs` la prova.

Gli avvisi passano da `segnaAvviso()` con `app: "qg"`: punti arrivati e
migliorie nuove squillano a tutto il tavolo, una proposta rifiutata lo
dice solo a chi l'ha fatta, e al master arriva una finestrella quando le
proposte di qualcuno crescono (`PROPOSTE_VISTE`).

**Il QG della prima versione si converte da solo.** Alla prima apertura
un GM (il postino) raccoglie i punti di tutte le schede nel conto della
squadra (`migraQgVecchio()`); riduzione, infermeria e salotto restano
costruite, i doppioni e l'orto tornano in punti, e chi aveva la riduzione
risulta vivere nel QG. Lo fa una volta: il segno è `versione` sul QG.

## La reputazione

`cyberpunk-red-core` ce l'ha già, e messa bene: `system.reputation` è un
**ledger**, stessa forma di `wealth` — `value` più `transactions`, coppie
`[frase, motivo]`. E c'è l'API per muoverla:
`attore.deltaLedgerProperty("reputation", ±n, motivo)` aggiorna il valore
**e** scrive la riga, con la frase già tradotta nella lingua del tavolo.

Quindi l'Agent **non tiene niente**. Nessun secondo numero, nessun secondo
registro: sarebbero due verità destinate a divergere, la stessa ragione per
cui la Banca non tiene un saldo suo. L'App è una lente — se il master cambia
la REP dalla scheda, in StreetWire si vede subito, e viceversa. Provato: il
tasto della console scrive, e la scheda del personaggio dice lo stesso numero.

Il percorso non è indovinato: sta in
`modules/datamodels/actor/mixins/common-schema.js` e lo usa
`_createFacedownRoll()` per tirare COOL + REP.

**Chi non ce l'ha non rompe niente.** `trovaReputazione()` torna
`{valore: null}` su un attore che non ha quel campo — un `blackIce`, per dire
— e l'App mostra un avviso invece della schermata. Nella console quella riga
perde i tasti.

`LIVELLI_REP` è la tabella del manuale e sta in codice: chi gioca con numeri
diversi cambia quelle righe. La soglia oltre la quale «il nome gira da solo»
è invece l'impostazione `repPubblica` (di serie 5), perché lì è il tavolo che
decide quanto pesa la fama.

**Il motivo non è un optional.** Nel registro del sistema la colonna c'è, e
una riga senza motivo fra sei mesi non dice niente a nessuno. Il campo sta
accanto ai tasti nella scheda «Tavolo» della console — una riga per persona,
non una linguetta intera per un `+1`.

Quello che StreetWire **non** fa è cercare la reputazione degli altri: la
scelta è stata di tenere l'App sulla propria, e la soglia serve a dire quanto
lontano arriva il tuo nome, non a filtrare una ricerca che non c'è. Se un
giorno la ricerca si aggiunge, la regola è già scritta: sopra soglia ti trova
chiunque, sotto solo chi ti ha in rubrica.

## Il calendario e il tempo morto

`worldTime` è un contatore di secondi senza data: Foundry v12 non ha un
calendario. La data la fa il modulo (`istante()`), mettendo quello zero su un giorno vero —
l'impostazione **`dataZero`**, di serie `2045-01-01`.

I conti si fanno **in UTC**, e non è pignoleria: con l'ora locale un mondo
giocato a cavallo del cambio dell'ora legale sposta la mezzanotte di
sessanta minuti e i giorni cominciano a scivolare. `Date.UTC` più i `getUTC*`
tengono i giorni larghi esattamente 86400 secondi. Quanti giorni ha febbraio,
i bisestili, che giorno della settimana era: lo sa già `Date`. **Non c'è
nessuna aritmetica di calendario scritta a mano**, ed è voluto — è il genere
di codice che sembra giusto per anni e poi sbaglia un anno su quattro.

**Se `worldTime` non parte da zero, `dataZero` va spostato.** Basta che un
modulo di calendario sia passato di lì una volta e `worldTime` vale miliardi:
con lo zero al 2045 la data letta finisce nel 2150. Nel mondo di prova
`worldTime` era un timestamp Unix, e `dataZero: "1970-01-01"` rimette la data
sul 2075.

Detto questo, **`dataZero` non è il modo di scegliere l'ambientazione**: per
quello c'è «metti la data» nella console, che scrive dove vuoi stare e ci va.
`dataZero` è solo l'ancora fra il contatore di Foundry e il calendario, e la
si tocca una volta o mai.

### Mettere la data a mano

`tempoDaData()` è l'inverso di `istante()`: da una data e un'ora scritte
torna il `worldTime` corrispondente. Se la data non sta in piedi torna
`null` invece di ripiegare — un ripiego silenzioso qui vorrebbe dire spostare
la campagna a un anno che nessuno ha chiesto.

**Il salto non fa scattare niente**, e senza quello non funzionerebbe:
spostare la campagna dal 2075 al 2045 sono trent'anni, e l'hook conterebbe
trecentosessanta primi del mese scalando dodici canoni a gente che non ha
ancora giocato un turno. Impostare la data è configurazione, non tempo che
passa.

Il modo è la costante `SALTO_MANUALE`, passata nelle opzioni di
`game.time.advance(secondi, opzioni)`. Foundry le porta fino all'hook su
**tutti** i client: `ClientSettings#setWorld` le gira a `Setting#update`, e
`Setting._onUpdate` chiama `onChange(value, options, userId)` — che per
`core.time` è `GameTime#onUpdateWorldTime`, che a sua volta le passa come
terzo argomento di `updateWorldTime`. Verificato leggendo i sorgenti, non
supposto.

Indietro si torna, con una conferma: quello che è già successo resta
successo, e riavanzando il mese riscatta.

**I numeri di settimana sono due, e per lo stesso motivo.**
`settimanaDiGioco()` conta le settimane dallo zero dell'orologio ed è la
**chiave** con cui una dichiarazione di downtime si aggancia alla sua
settimana: stabile, mai mostrata. `settimanaDellAnno()` è la settimana ISO
dell'anno, sta sempre fra 1 e 53, e **è quella che si mostra** — in un mondo
con l'orologio già avanti la chiave vale cinquemila, e «settimana 5492» non
dice niente a nessuno. `etichettaSettimana()` traduce una chiave archiviata
nel numero da mostrare. Chi ordina una lista di settimane ordina per chiave,
mai per etichetta: due settimane di anni diversi hanno lo stesso numero.

### Chi fa scattare le conseguenze

L'hook è **`updateWorldTime`**, non i tasti della console: così le conseguenze
scattano anche quando l'orologio lo muove qualcos'altro — la barra di Foundry,
una macro, un altro modulo. `tempoAvanzato()` fa passare **un GM solo**, lo
stesso eletto che fa il postino (`sonoIlPostino()`): con tre GM collegati
l'affitto si pagherebbe tre volte.

**Solo in avanti.** Se il master riporta indietro l'orologio non succede
niente, e riavanzando il mese **riscatta**. Rimettere indietro il tempo è una
correzione, e correggere non deve svuotare i portafogli.

Quanti canoni: `mesiScavalcati()` conta i primi del mese attraversati, con un
tetto di dodici (`MESI_MASSIMI_IN_UN_COLPO`). Il tasto «al mese prossimo» non
salta trenta giorni fissi ma calcola i secondi che mancano davvero
(`secondiAlMeseProssimo()`): trenta giorni fissi fanno scivolare la data di
qualche giorno all'anno, e dopo un po' il primo del mese non cade più il primo
del mese.

### Le date si leggono in gioco

**Ogni data e ogni ora che l'Agent mostra è quella del calendario di
gioco**, non quella del computer di chi gioca: le bolle dei messaggi, le
notifiche, i recenti del telefono, il registro della banca, le righe delle
App, gli orologi della barra di stato. Un messaggio scritto alle 23 di
martedì sera al tavolo è arrivato quando dice la campagna.

Per questo ogni voce nuova porta **due** istanti:

| chiave | cos'è | serve a |
|---|---|---|
| `quando` | `adesso()`, millisecondi veri **del server** | scadenze (squilli, inviti, chiamate), ordinamento, deduplicazione |
| `mondo` | `oraMondo()`, secondi di `worldTime` | tutto quello che si **mostra** |

`quando` resta perché le scadenze vanno misurate in tempo vero: uno squillo
dura 45 secondi anche se il master non tocca l'orologio per tre ore.

Le funzioni sono `momento(voce)` (i millisecondi del calendario, o `null`),
`oraDi()`, `giornoDi()`, `momentoTesto()`, `oggiGioco()` ed
`etichettaQuando()`. Tutte in UTC, come il resto del calendario. **Una voce
vecchia senza `mondo` mostra `—`**: indovinare la sua data di gioco
dall'ora vera vorrebbe dire inventarla.

E una conseguenza da sapere: **se il master non fa avanzare il tempo,
l'orologio dell'Agent è fermo**, e una giornata intera di messaggi porta
la stessa ora. È giusto — in gioco è passato zero — ma al tavolo va detto.

### Le notifiche del tempo

Gli avvisi «nuova settimana» e «nuovo mese» non passano dal filo — non sono
corrispondenza, non hanno un mittente e non si risponde — quindi stanno nel
flag `calendario` dell'attore, che è la **quarta sorgente** di
`_contestoNotifiche()`. Il genere è sempre `master`: l'addebito del canone la
sua riga ce l'ha già dal registro della banca, e ripeterla la raddoppierebbe.

`calendario` e `casa` sono nell'elenco delle chiavi zitte di `updateActor`:
quando il tempo avanza il modulo scrive su tutte le schede del tavolo in un
colpo, e senza quello un mese che scatta seppellisce il tavolo di finestrelle.

### Il tempo morto

Le attività (`ATTIVITA`) sono **etichette, non meccaniche**. Il giocatore
dichiara cosa fa della settimana, il master legge, decide, scrive l'esito e
chiude. Il modulo non tira niente e non tocca la scheda.

È deliberato. Automatizzare la cura, gli IP o la paga voleva dire indovinare
dove stanno sulla scheda — la trappola già pagata con gli effetti, dove un
campo rinominato rompe tutto senza dirlo. Qui non c'è niente che possa
rompersi in silenzio, perché non c'è niente di automatico.

Una dichiarazione per settimana, nel flag `downtime` dell'attore. Finché il
master non l'ha chiusa resta modificabile dal giocatore; chiusa, non si tocca
più. La coda della console gira su **tutti** gli attori, non sulla rubrica:
chi ha dichiarato ha diritto a una risposta anche se dal tavolo l'hanno tolto.

Il calendario condiviso (`calendario`, impostazione di mondo) lo compila il
master dalla console: titolo, giorno, testo. È l'unica cosa del calendario che
non sta sui flag, come l'NCPD e Ziggurat.

**Un evento nasce privato.** Spesso è un appunto del master — la retata che
arriva giovedì, il fixer che tradirà — e un appunto finito per sbaglio sul
telefono di tutti non si ritira. La tendina «Chi lo vede» ha due voci:
«solo io» (`privato: true`, di serie) e «il tavolo». L'App Calendario legge
solo `calendarioPubblico()`; la console li mostra tutti, col lucchetto sui
privati. Quando un evento diventa pubblico — nuovo, o un privato passato al
tavolo — ogni giocatore riceve un avviso col suono (`segnaAvviso()` con
`squilla: true`); modificarne uno già pubblico non suona di nuovo.

Gli avvisi del flag `calendario` adesso portano anche `app` e `icona`, così
li usano altre App (Garden), e chi ha `squilla` fa suonare il telefono:
`suonaAvvisi()`, dall'hook `updateActor`, suona una volta sola per avviso e
mai per quelli più vecchi dell'avvio del client.

## Le note

Una nota resta **testo semplice sulla scheda**, e si scrive con una manciata
di segni che si leggono anche crudi: `**grassetto**`, `*corsivo*`,
`~~barrato~~`, `` `codice` ``, `# titolo`, `- elenco`, `1. numerato`, `---`
per una riga, e `- [ ] da fare` / `- [x] fatto` per le caselle. Un editor
vero (ProseMirror) triplicava il codice, e una nota scritta con quello
sarebbe stata HTML illeggibile fuori dall'Agent. Sotto il campo c'è la riga
che ricorda i segni (`aiuto` sul campo, `CPRX.NotaAiuto`).

L'elenco mostra l'anteprima **senza segni** (`testoNota()`) — tre righe
tagliate a metà di un `**` si leggono peggio del testo — e il conto delle
caselle. Toccare una scheda apre la nota (`stato.notaAperta`), formattata da
`formattaNota()`; la matita porta al modulo, e salvando si torna alla nota
aperta. Le caselle si spuntano toccandole (`notaSpunta`): portano il numero
della loro riga, e `spuntaNota()` cambia solo quella riga e solo se è ancora
una casella — una nota cambiata nel frattempo non prende una `[x]` nel posto
sbagliato.

**La regola che non si tocca: si sfugge prima e si formatta dopo.**
`formattaNota()` passa ogni riga da `esc()` e solo dopo aggiunge i suoi tag,
quindi nessun segno scritto dal giocatore arriva al DOM come marcatura. È
l'unico posto dove il template usa la triplice graffa su un testo di un
giocatore (vedi la trappola 52). Le regole stanno in `comune.js` accanto a
`esc()`, e `verifica-note.cjs` prova anche i tag scritti a mano.

`formatta: true` sulla voce di `APP` accende tutto questo: un'altra App a
elenco che lo volesse lo aggiunge lì.

## Gli incarichi

L'App Incarichi (`lavori`) ha due sorgenti, e non si confondono:

| cosa | dove | chi lo scrive |
|---|---|---|
| gli appunti di un giocatore | flag `lavori` della sua scheda | lui, dall'App |
| gli incarichi del master | impostazione di mondo `incarichi` | il master, dalla console |

Un incarico del master porta `per`: `"*"` è **tutto il tavolo**, un id è
**un personaggio solo**. Il modulo della console lo chiede per primo, in
una tendina — «Tutto il tavolo — lo vedono tutti» o «Solo per Kiwi» — perché
è la domanda che decide tutto il resto: un incarico personale sul telefono
degli altri non compare affatto.

**Non si copia sulle schede.** Un incarico «per tutti» è uno: il master lo
chiude e si chiude per tutti, e chi arriva al tavolo dopo lo trova. Sei
copie sarebbero sei incarichi da tenere allineati — la stessa ragione per
cui il calendario sta in un'impostazione. `incarichiPer(attore)` filtra, e
la usano l'App e il conto dei lavori aperti nel quadro.

Sul telefono quelli del master stanno in cima, con una targhetta che dice
a chi sono dati («Per tutta la squadra» tinta, «Solo per te» tenue) e
**senza** i tasti di modifica: lo stato lo cambia il master. Nella console
ogni riga ha la tendina dello stato, che scrive al cambio (`data-gig-stato`,
ascoltata in `_onRender` come casa e vitto).

Gli avvisi passano da `segnaAvviso()` con `app: "lavori"`: un incarico
nuovo **squilla**, un cambio di stato lascia solo la riga nel quadro.
Riassegnare un incarico a qualcuno che non l'aveva lo avvisa come nuovo;
gli altri sentono solo il cambio di stato, se c'è stato. Un incarico «per
tutti» avvisa il tavolo (`elencoGiocatori()`): con il tavolo vuoto non
arriva a nessuno, e la console lo dice.

## Gli effetti sulla scheda

MedScan, Ziggurat e Big IAAA creano un **ActiveEffect** vero, con icona e durata: si
vede sul token e nella lista effetti, non solo dentro l'App.

**Il `+1` si somma davvero**, e i percorsi non sono indovinati:
`cyberpunk-red-core` espone le abilità agli ActiveEffect come
`bonuses.<abilità>`, con `mode: 2` (ADD). Le chiavi usate qui vengono dai
sorgenti del sistema (`grep -roh 'bonuses\.[a-zA-Z]*'`), e la forma è la
stessa degli effetti scritti a mano che già girano nel mondo di prova:

```json
{"key": "bonuses.paramedic", "value": "1", "mode": 2, "priority": null}
```

| Effetto | Chiavi |
|---|---|
| MedScan 100 E$ | `bonuses.firstAid`, `bonuses.paramedic` |
| MedScan 500 E$ | `bonuses.surgery`, `bonuses.medicalTechSkill` |
| Ziggurat | `bonuses.localExpert` (+1, Black Chrome p. 14) |
| Big IAAA | `bonuses.librarySearch` (+1: la differenza fra il +2 di serie e il +3 dell'App) |

**Un `change` senza il flag del sistema fa sparire l'effetto dalla scheda.**
`CPRMod` (in `rolls/cpr-modifiers.js`) legge:

```js
this.category = effect.flags[game.system.id].changes.cats?.[index];
```

L'optional chaining è su `.cats?.`, **non** su `flags[...]?.changes`: un effetto
con dei `changes` ma senza `flags["cyberpunk-red-core"].changes` lancia un
`TypeError` dentro `getAllModifiers()`, e quello porta giù l'intera lista degli
effetti della scheda. Non "appare sbagliato": sparisce tutto, e sembra che
l'effetto non venga più creato. `situational` va riempito per **ogni** indice,
perché lì il chaining si ferma prima di `.isSituational`.

`flagCambiamentiCpr()` costruisce il flag nella forma che usano gli effetti
scritti a mano nel sistema:

```json
{"cats": {"0": "skill"},
 "situational": {"0": {"isSituational": false, "onByDefault": false}}}
```

Nota di contorno: un effetto con `changes: []` finisce comunque fra i
Permanent (c'è un ramo apposta nella scheda), ed è il motivo per cui prima —
quando gli effetti non avevano modificatori — si vedevano lo stesso.

**L'effetto si costruisce sempre nel codice.** Non c'è nessun Item-modello da
cui copiare e nessun compendio: `accendiEffetto()` mette insieme icona, nome,
durata e `changes` e li scrive sulla scheda. Chi deve cambiare un bonus cambia
`MEDSCAN_LIVELLI` (`blackchrome.js`) o `EFFETTI[chiave].modifiche()` (`effetti.js`), e basta.

C'era una strada dei modelli — un Item del mondo per effetto, i `changes`
scritti dal master, un tasto nella console — nata quando il modulo non sapeva
dove stava il bonus sulla scheda. Ora lo sa: le chiavi `bonuses.*` sono
verificate contro i sorgenti del sistema e funzionano. Il modello era un
secondo posto da tenere allineato per un problema che non c'è più, quindi è
stato tolto — codice, impostazione `modelliEffetti`, template e chiavi di
lingua. Chi ha ancora gli Item-modello nel mondo li può cancellare a mano:
non li legge più nessuno.

**Resta il rischio del rinominamento.** Se un aggiornamento del sistema
cambiasse una di quelle chiavi, l'effetto smetterebbe di sommare **senza dire
niente** — è il modo peggiore in cui una cosa si rompe. Il segnale è la
scheda: se un effetto compare fra i Permanent ma nel tiro il `+1` non c'è, la
chiave è morta. Si riscrive qui.

| Effetto | Durata | Si spegne dalla console? |
|---|---|---|
| MedScan | 1 o 4 ore di mondo | Sì |
| Ziggurat | nessuna | **No** — è l'App comprata, non un buff |
| Big IAAA | nessuna | **No** — come Ziggurat |

`EFFETTI[chiave].revocabile` è il posto unico dove sta questa regola, e
`spegniEffetto()` la rispetta senza che il chiamante debba saperla.

## L'identità delle App

Ogni App ha il suo colore, e sono quelli del progetto Claude Design — **le
App di sistema comprese**. Prima Telefono, Messaggi, Incarichi, Note e
Impostazioni seguivano l'accento del tema; adesso no, e la ragione è la
stessa per cui il marchio non cambia col tema: su un telefono vero il verde
è la cornetta e l'azzurro sono i messaggi, e quel colore è dell'App, non
del gusto di chi ha il monitor davanti. L'accento del tema resta per quello
che App non è — home, vetro di blocco, chiamata.

La chiave dell'App aperta finisce **sulla scocca** (`app-<chiave>`, da
`appCorrente` in `base`): tutto quello che sta sotto eredita, quindi bastano
le variabili — non c'è una regola per ogni elemento di ogni App.

| App | Tinta | Marchio |
|---|---|---|
| Telefono | verde `#5ef2a0` | LINEA VOCALE |
| Messaggi | ciano `#35d0e0` | CANALE CIFRATO |
| Incarichi | ambra `#ffc93a` | GIG BOARD |
| Note | ghiaccio `#e0e6f0` | ARCHIVIO LOCALE |
| Impostazioni | grigio `#c9d1de` | CONFIGURAZIONE DISPOSITIVO |
| Banca | acido `#d9f43a` | NIGHT CITY TRUST |
| NCPD | blu `#2e8bff` | NCPD · RECORDS DIVISION |
| MedScan | rosa `#ff2e6e` | TRAUMA TEAM · TRIAGE |
| Digital Gladiator | arancione `#ff7a1a` | SEGOTARI ARENA |
| 4Tify | verdeacqua `#4ad9b5` | SECSYSTEMS 4TIFY |
| Ziggurat | ardesia `#8fa8c8` | ZIGGURAT · CITY GRID |
| StreetWire | magenta `#ff4f9a` | NIGHT CITY WIRE |
| Negozio | fucsia `#e04ba0` | STREETWARE |
| House | azzurro `#8ec5ff` | ALLOGGIO E SPESE |
| QG | ocra `#e8a33d` | QUARTIER GENERALE |
| Calendario | rosso corallo `#ff6b6b` | AGENDA E SCADENZE |
| Corp Link | rosso corp `#e03b3b` | PORTALE DIPENDENTI |
| App Store | viola `#9b6cff` | BLACK CHROME |
| Netwatch Sentinel | viola `#9b6cff` | NETWATCH · DIFESA DI RETE |
| Patch Pro | verde `#6ee7a8` | ZIGGURAT · STUDIO CREATORI |
| Braindance Player | viola `#b06cff` | ZETATECH · RIPRODUTTORE BD |
| Console GM | rosso `#ff3b52` | NIGHT CITY CONTROL · GM |

L'ultima riga è rimasta nel foglio di stile ma **non si vede**: la console
non è più un Agent, e `.agent-scocca.agent-console.app-console` la ridipinge
di un bianco appena caldo senza marchio (vedi «La console non è un Agent»).

Le dieci App del DLC hanno le loro, e sono quelle del prototipo: Alex
`#5ad1ff`, ZPost `#c98cff`, Garden `#6ee7a8`, BangMe! `#ffb02e`, HusTool
`#ff8a3d`, Roach Race `#ff5f9e`, WatchBox `#4ad9b5`, Brainwasher `#a0b6ff`,
Elftracker `#8ef0d0`, Big IAAA `#ffe45e`.

App Store e Sentinel hanno **lo stesso viola**, e viene dal prototipo: sono
due cose diverse ma non si vedono mai nella stessa schermata.

Un'App di marca ridefinisce `--agent-accento` per tutto il proprio schermo,
così bottoni, icone, bordi e cifre la seguono senza altre regole. Il marchio
sta in `content: var(--app-marchio)` su `::after` della testata: chi non ce
l'ha rende la stringa vuota, e il template non sa niente di tutto questo.

**La testata arriva a filo dei bordi** con margini negativi che annullano il
padding di `.agent-schermo` (`1.15rem` in alto, `0.75rem` ai lati). Se quel
padding cambia, vanno cambiati anche quelli — e con loro il `top` della
testata, che è lo stesso numero col segno meno.

**E la testata non scorre.** È `position: sticky` in cima allo schermo, con
un fondo pieno (`var(--agent-fondo)`) sotto la sfumatura della tinta. Prima
scorreva via col contenuto, e con lei il tasto indietro: il dock non ha una
home, quindi chi scendeva in un elenco lungo restava senza un modo di
uscire. Il fondo pieno serve perché sotto una testata trasparente il testo
che scorre si legge attraverso il titolo. Un'App che ridipinge la testata
(MedScan) rimette `var(--agent-fondo)` come ultimo strato. Vedi la trappola
53.

Oltre alla tinta, alcune App hanno una forma propria: la Banca è un estratto
conto (righe zebrate, cifre tabellari, nessuna cornice), l'NCPD è un terminale
di polizia (tutto monospaziato, fascicolo a righe diagonali), il Gladiator ha
l'alone dell'arena, 4Tify una griglia tattica di fondo. Le tre App di elenco
perdono le cornici e diventano righe con separatore, e un lavoro mostra lo
stato nel filo colorato a sinistra.

## Architettura

La finestra è una `ApplicationV2` con `HandlebarsApplicationMixin`, una sola
PART. La navigazione è tenuta in `this.stato`, che di base è
`{ app, modifica }`: ogni App ci aggiunge le chiavi sue (`telefonoScheda`,
`conversazione`, `zpostScrivi`, `gardenFeed`, `bancaModulo`, `bersaglio`…), e
`_vai()` le azzera tutte cambiando App. Quello che deve sopravvivere al cambio
di App sta sull'istanza con il trattino basso (`_pagina`, `_sbloccato`,
`_setupPasso`, `_chiamataSfondo`, `_compositore`).

`_prepareContext` smista su `this.stato.app` e ogni vista ha il suo metodo
`_contestoQualcosa()`. Il template accende un solo blocco per volta.

**Una vista, tre file.** I metodi di una vista stanno in
`scripts/finestra/<vista>.js` (della console, `scripts/master/<scheda>.js`),
che esporta due oggetti: `metodi` (dell'istanza: i `_contesto…()` e i loro
aiutanti) e `azioni` (statici: i gestori di `data-action`). La classe li
monta con `mescola()` in un blocco `static` che sta **prima** di
`DEFAULT_OPTIONS`, così `actions: { x: Agent._onX }` li trova già montati;
`mescola()` si rifiuta se un nome c'è già, nella classe o ereditato da Foundry: chi sostituisce un metodo di ApplicationV2 lo scrive nella classe. Il blocco `{{#if vistaX}}` sta in
`templates/agent/<vista>.hbs` (trappola 60). Fino alla 0.20 erano membri
privati (`#nome`) di due classi da ottomila e tremila righe: il trattino
basso al posto del cancelletto è il prezzo della divisione, e la privacy
proteggeva un file che nessuno riusciva a leggere.

Quattro viste scavalcano tutto, in quest'ordine, prima ancora di guardare
`this.stato.app`:

1. **Agent distrutto** — un duello perso brucia il dispositivo e non resta
   niente da usare.
2. **Chiamata in corso** — un telefono che squilla ha la precedenza su
   qualunque cosa tu stessi facendo. Una chiamata già risposta e mandata in
   secondo piano non scavalca: resta la striscia in cima.
3. **Prima accensione** — solo per chi possiede la scheda (vedi «La prima
   accensione»).
4. **Vetro di blocco** — finché `_sbloccato` è falso.

Le azioni sono dichiarate in `DEFAULT_OPTIONS.actions` e agganciate nel
template con `data-action`. I valori dei moduli si leggono direttamente dal
DOM con `querySelector('[name="..."]')`: la gestione form di ApplicationV2 non
è usata, di proposito, per avere una cosa in meno che si rompe negli
aggiornamenti.

## Dove stanno i dati

Tutto nei flag dell'attore, sotto `flags["cprx-agent"]`:

| chiave | contenuto |
|---|---|
| `contatti`, `lavori`, `note` | array di voci, ognuna con `id` e `creato` |
| `handle`, `nomeVero` | le due identita'; `saluto` sceglie quale usa l'Agent |
| `banca` | registro dei movimenti — **non** il saldo, che sta sulla scheda |
| `gps` | tracciamento acceso, spia nella barra di stato |
| `numero` | numero di rete, `555-0142` |
| `posta` | l'archivio: messaggi, chiamate, sfide e servizi di questo Agent, **una voce per chiave** (`{ idVoce: voce }`). Fino alla 0.19.2 era `filo`, un elenco: la lettura capisce ancora quella forma, e `migraFilo()` la converte. Nel testo «il filo» resta il nome dell'archivio; si legge sempre con `filo(attore)` |
| `letti` | `{ chiaveFilo: quando }` — un numero, o `g:<id>` per un gruppo; serve solo ai pallini dei non letti |
| `zpostLette` | `[idVoce]` — le mail di ZPost già aperte, una per una; potato sulle mail che l'archivio ha ancora |
| `richiesteChiuse` | `[idVoce]` — le richieste di soldi pagate o ignorate; potato come `zpostLette` |
| `chiamateViste` | quando hai aperto i recenti l'ultima volta: spegne il pallino delle perse |
| `appPossedute` | `[chiave]` — App comprate, per sempre |
| `appInstallate` | `[chiave]` — App attualmente sulla schermata |
| `agentDistrutto` | `true` dopo un duello perso |
| `agentInterno` | l'Agent è impiantato, non tascabile |
| `fortify`, `medscan`, `ziggurat` | stato delle App corrispondenti; `fortify` porta anche `id` e i `pf` della copertura, se scelta dall'elenco |
| `fortifyStorico` | `[{ id, bersaglio, pf, quando, mondo, esito, dado }]` — le marcature di 4Tify, le ultime venti |
| `alex` | `{ recenti: [{ testo, mondo }], ultimo: { totale, dado, modificatore, bonus, cerca, quando, mondo } }` — le ricerche di Alex e l'ultimo tiro |
| `watchbox`, `brainwasher`, `bigiaaa` | stato delle App del DLC; `watchbox.allarmi` è il registro della stanza, scritto dal master |
| `hustool`, `elflines` | storico dei lavoretti (`{ id, esito, paga, lavoro, gestito }` — `gestito` lo mette il master sui guai); l'account dell'elfo (`{ versione: 2, nome, elfline, aspira, campo, stat, abilita, progressi, oro, pf, malattia, zaino, abbonamento, magia }`) — vedi «Elflines Online» |
| `roachrace` | `{ corse, vinte, contate }` — le corse di Roach Race su cui hai puntato |
| `bannerVisto` | l'ora dell'ultima striscia già annunciata: non riscende riaprendo l'Agent |
| `downtime` | le settimane dichiarate, con l'esito scritto dal master |
| `casa` | alloggio, vitto, arretrati, e `nelQg` se vive nel Quartier Generale |
| `qgProposte` | `[{ id, chiave, tipo, quando, mondo }]` — le spese del QG proposte da questo personaggio, finché il master non le approva o rifiuta |
| `sentinel`, `patchpro` | qualità del dispositivo e controscansioni, bozze della Patch |
| `sfondo` | quale sfondo, fra quelli che il modulo si porta dietro |
| `calendario` | `{ avvisi }` — settimane e mesi passati, per le notifiche |
| `setup` | `{ fatto, quando }` — la prima accensione è stata fatta |
| `corp` | per chi lavori: Corporazione, livello del badge, sospensione |
| `braindance` | shard scelto, filtri sensoriali, quali hai già guardato |
| `gladiatore`, `arena` | l'id dell'attore gladiatore collegato; il curriculum dei duelli |
| `corporativo`, `traumaExec` | scritti a mano dal master, nessuna schermata: il primo fa trattare il personaggio da Corporativo anche senza il ruolo sulla scheda e anche con `corpGratis` spento, il secondo lo rende abbonato Trauma Team Executive (MedScan gratis) anche senza l'oggetto dell'abbonamento in inventario |

Un flag del modulo sta anche sugli **ActiveEffect** che crea: `origine` dice
da quale App viene l'effetto (`medscan`, `ziggurat`, `bigiaaa`…), ed è così
che `spegniEffetto()` ritrova il suo e non tocca quelli scritti a mano.

Una voce di `contatti` porta anche `nascosto`: verso quella persona, e solo
verso quella, il proprio numero esce coperto.

Scelta deliberata: i flag sull'attore danno gratis i permessi (il giocatore
possiede il proprio personaggio, il GM possiede tutto) e la propagazione a
tutti i client, senza socket. Il prezzo è che un array dentro un flag va
riscritto per intero a ogni modifica — irrilevante sotto le centinaia di voci,
tranne che per l'archivio della posta, che cambia a ogni messaggio e per
questo è un oggetto con una chiave per voce (vedi «Prestazioni»). L'archivio
è capato dall'impostazione `limiteFilo`, di serie 300 voci.

Fuori dai flag stanno gli archivi che non appartengono a nessun personaggio:
il casellario dell'NCPD (`ncpdSchedario`), il Database Urbano di Ziggurat, la
archivio aziendale di Corp Link (`corpArchivio`), la libreria degli shard
braindance (`bdArchivio`), il calendario del tavolo (`calendario`), gli
incarichi del master (`incarichi`), la
bacheca di Garden (`gardenPatch`), le corse di Roach Race (`roachCorse`) e il
Quartier Generale della squadra (`qg`). Con loro stanno quattro impostazioni che
non sono archivi ma configurazione del tavolo: i PNG del master
(`identitaMaster`), il tavolo stesso (`elencoGiocatori`), alloggi e vitto
homebrew (`casaExtra`) e l'inizio della sessione con la sua fotografia
(`sessione`).
Sono impostazioni di mondo. Su quasi tutte scrive solo il GM; su Garden e
Roach Race scrive chiunque abbia l'App, ma non direttamente — il post o la
puntata passa dalla busta e lo deposita il postino, che è un GM.

## Le impostazioni

### Dentro l'Agent

L'App Impostazioni è **un elenco di sezioni**, come su un telefono vero
(`stato.impSezione`): in cima la scheda del profilo, poi tre gruppi —
Personalizza (aspetto, suoni e notifiche), Rete (numero e privacy, App
installate), Dispositivo (info, backup e ripristino) — e il blocco in
fondo. Prima era una colonna sola con tutto dentro, e sembrava un modulo.

- **Suoni e notifiche** sono le impostazioni client del modulo (`suoni`,
  `apriSuChiamata`, `avvisaModifiche`; `scanlines` sta in Aspetto). Erano
  solo nel menu di Foundry, e qui si trovano dove le cerca chi ha il
  telefono in mano. Valgono per il computer, non per il personaggio, e la
  sezione lo dice. Le cambia chiunque, anche senza possedere la scheda.
- **Numero e privacy** mette insieme, con un interruttore ciascuno, i
  contatti verso cui il numero esce coperto. Il segno resta sulla voce di
  rubrica (`nascosto`): non è un elenco nuovo.
- **App installate** sono le comprate, con «Disinstalla»; quelle di serie
  non ci stanno, e Corp Link un dipendente non se la toglie.
- **Info dispositivo** dice solo cose vere: modello, seriale, numero,
  archivio su `limiteFilo`, quante App, la versione del modulo.

**Niente interruttori finti**: Bluetooth, batteria, aggiornamenti di
sistema. Un dato inventato accanto a quelli veri fa dubitare anche di
quelli, la stessa ragione per cui la barra di stato non ha la percentuale.

`_onSalvaPreferenze()` **scrive solo i campi che ci sono**. Con le
sezioni un campo assente valeva «vuoto» o «spento»: salvare l'accento
spegneva l'Agent interno.

### In Foundry

Quelle che compaiono nelle impostazioni di Foundry. Le altre — gli archivi,
il QG, i PNG, il tavolo, la sessione, la posizione della bolla (`puntoTasto`) — non hanno
una riga lì: si scrivono dalla console o dal gesto, e stanno descritte dove
servono.

| chiave | ambito | di serie | cosa fa |
|---|---|---|---|
| `tema`, `accento` | client | `notte`, vuoto | tema dell'Agent e colore d'accento personale |
| `scanlines` | client | sì | le righe di scansione sullo schermo |
| `posizioneTasto` | client | `flottante` | la bolla da trascinare o la targhetta accanto alle scene |
| `tastoBarra` | client | no | il tasto anche nella barra degli strumenti |
| `precaricaVetrina` | client | sì | il catalogo della Vetrina si costruisce in sottofondo poco dopo l'avvio |
| `suoni` | client | sì | suoni di messaggi, chiamate e avvisi |
| `apriSuChiamata` | client | sì | l'Agent si apre da solo quando squilla |
| `avvisaModifiche` | client | sì | la finestrella «Agent aggiornato» (le chiavi zitte restano zitte) |
| `richiediOggetto` | mondo | sì | serve l'oggetto Agent in inventario per aprirlo |
| `prefissoNumeri` | mondo | `555` | il prefisso dei numeri assegnati |
| `prezzoAgent` | mondo | 100 | quanto costa un Agent nuovo dopo uno bruciato |
| `percorsoEddies` | mondo | vuoto | forza il percorso degli eurodollari sulla scheda (`trovaEddies()`) |
| `compendiNegozio` | mondo | vuoto | quali compendi indicizza la Vetrina; scritta, vince sempre |
| `avanzaTempo` | mondo | sì | le App che durano (4Tify, HusTool, WatchBox, il riavvio di Sentinel, Braindance) muovono l'orologio, se a premere è un GM |
| `gmVedeCoperti` | mondo | no | il GM vede i numeri coperti nell'Agent |
| `limiteFilo` | mondo | 300 | quante voci tiene l'archivio di un Agent |
| `repPubblica` | mondo | 5 | la REP oltre la quale il nome gira da solo |
| `dataZero` | mondo | `2045-01-01` | il giorno a cui corrisponde `worldTime` zero |
| `mesiAuto` | mondo | sì | il canone scatta da solo al primo del mese |
| `corpGratis` | mondo | sì | il Corporativo, riconosciuto dal ruolo, non paga casa e vitto |
| `dannoArena` | mondo | `2d6` | il danno di un colpo nel duello dei gladiatori |

## L'ufficio postale

Il `filo` è l'archivio, ma un giocatore non può scrivere sulla scheda di un
altro: il messaggio ha bisogno di un mezzo per attraversare il tavolo. Quel
mezzo è un `ChatMessage` nascosto — una **busta** — che vive il tempo di
essere consegnata:

1. chi scrive crea la busta (`invia()`), sussurrata ai coinvolti e ai GM;
2. il **postino** — un GM solo, il primo collegato in ordine di id — la
   raccoglie, ne scrive una copia nel `filo` di tutti e due gli Agent (il GM
   possiede ogni scheda) e poi **la cancella**;
3. la finestra si aggiorna da sola, perché `updateActor` propaga il flag.

In chat non compare mai niente: la busta è nascosta dal foglio di stile e
dall'hook su `renderChatMessage`, e comunque dopo un istante non esiste più.

Se nessun GM è collegato la busta resta **in giacenza**, invisibile, finché
non ne arriva uno: `consegnaArretrati()` gira su `ready` e su `userConnected`.
Nel frattempo `traffico()` legge il `filo` e la giacenza insieme, senza
doppioni (`idVoce`), quindi il giro funziona lo stesso — cambia solo che la
posta non è ancora stata archiviata.

**Una busta cancellata da qualcun altro si consegna lo stesso.** «Svuota
chat» del master, un modulo che pota la chat, una macro: non sanno niente
delle buste e se le portavano via prima della consegna — un messaggio
spariva, un bonifico già addebitato a chi lo mandava non arrivava mai.
L'hook `deleteChatMessage` porta ancora il documento coi suoi flag, e
`salvaBustaCancellata()` lo consegna. Le buste che cancella il postino
stesso stanno in `CONSEGNATE` e non si salvano due volte; e se una busta
era già passata non cambia niente, perché accredito, effetto, archivio,
Garden e Roach Race guardano tutti se la cosa è già fatta.

**Il postino consegna una busta per volta** (`inCoda("postino", …)`
nell'hook, e `consegnaArretrati()` passa dalla stessa coda). Dentro la
consegna ci sono archivi che si leggono, si cambiano e si riscrivono — le
corse di Roach Race, la bacheca di Garden, l'archivio dei PNG — e due
consegne sovrapposte leggevano tutte e due quello di prima: l'ultima a
scrivere cancellava l'altra. Vedi la trappola 57.

Una busta ha due capi, o più: `daAttore` e `aAttore` per la corrispondenza a
due, `aAttori` per un gruppo — il postino scrive una copia su ognuna di quelle
schede. Vedi «I gruppi».

Nel filo finisce solo la corrispondenza — `sms`, `chiamata`, `sfida`
(`TIPI_DA_ARCHIVIARE`). `esito` e `servizio` sono ordini di servizio: portano
una conseguenza, si consumano e spariscono. Un consulto MedScan lascia il suo
segno nel flag `medscan`, non serve anche la ricevuta nel filo.

Gli stati non sono scritti da nessuna parte: si ricavano leggendo la catena di
voci con lo stesso `idChiamata` o `idSfida`. Uno squillo senza risposta scade
da solo dopo 45 secondi, un invito a duello dopo dieci minuti, una chiamata
aperta dopo mezz'ora — senza timer da fermare quando si chiude la finestra.

## I gruppi

Un gruppo **non ha un registro**. Non c'è un'impostazione dei gruppi, non c'è
un flag `gruppi`: esiste nelle voci. Ogni SMS di gruppo porta `idGruppo`,
`nomeGruppo` e `membri` (i numeri), e il filo si ricava leggendoli — la stessa
strada con cui una chiamata ricava il suo stato dalla catena di messaggi.

Nel filo un gruppo si indirizza con una **chiave** `g:<id>` invece che con un
numero. `stato.conversazione` e la mappa `letti` accettano tutte e due le
forme, perché per loro sono solo stringhe; `chiaveGruppo()`, `eChiaveGruppo()`
e `idGruppoDa()` sono l'unico posto dove quella forma è scritta.

**Una busta sola, N copie.** `spedisciAlGruppo()` manda un `ChatMessage` con
`aAttori: [id...]`, e il postino ne scrive una copia sulla scheda di ognuno.
`consegna()` cicla su `[daAttore, aAttore, ...aAttori]` e `giacenza()` guarda
anche lì dentro, quindi un gruppo funziona anche mentre nessun GM è collegato.

L'elenco dei membri è quello dell'**ultima voce**. Da lì viene tutto il resto:
uscire da un gruppo è mandare una riga con l'elenco accorciato
(`_onGruppoEsci`), e da quel momento le voci nuove non ti nominano più e non ti
arrivano. Quelle vecchie restano sulla tua scheda, come in un telefono vero.

**In un gruppo il numero non si copre**, ed è una regola, non una svista:
`invia()` forza `anonimo: false` quando c'è un `idGruppo`. Un `???` in mezzo a
sei persone non sarebbe copertura, sarebbe un buco nell'elenco dei membri. Da
qui discende l'altra metà: chi nasconde il proprio numero verso qualcuno **non
lo può mettere nel gruppo** — i candidati coperti non compaiono nell'elenco, e
`_onGruppoCrea()` rifiuta anche se il numero lo si scrive a mano.

Nel filo di un gruppo non c'è il tasto chiama e non c'è salva-contatto: si
chiama una persona, non sei, e in rubrica ci va un numero, non un elenco. Ogni
bolla porta il nome di chi ha parlato (`agent-bolla-mittente`) — senza, un filo
a sei voci è illeggibile.

### I messaggi del master: tre schermate

La prima versione metteva tutto in una schermata sola — elenco dei
destinatari, campo libero, filo aperto, tre tasti d'invio, la chat di gruppo
piegata sotto — e un master al tavolo non capiva da dove si cominciava.
Adesso la scheda Messaggi ha **una cosa sola per volta**, come il telefono
(`stato.postaVista`):

| schermata | cosa c'è | come ci si arriva |
|---|---|---|
| **elenco** | «Nuovo messaggio» e le conversazioni: tondo, nome, anteprima («Tu: » se l'ultima è tua), ora, pallino del non letto, cestino | di serie, e «Tutte le conversazioni» da un filo |
| **nuovo** (`postaNuovo`) | tre passi numerati: **A chi** (spunte del tavolo `mdest-<numero>` più il campo libero), **Come lo ricevono**, **Cosa scrivi** | il tasto in cima all'elenco |
| **filo** (`apriFilo`) | barra con «Tutte le conversazioni», nome, Chiama e Cancella; le bolle; sotto la risposta | toccare una riga, o inviare a una persona sola |

«Come lo ricevono» è una tendina (`postaComeInvio`) e non due tasti: **ognuno
in privato** — la stessa riga in fili separati, nessuno sa degli altri — o
**una chat di gruppo**, un filo solo col master dentro. A una persona sola la
scelta non conta, e la nota sotto lo dice. `postaNuovoInvia` legge la
tendina; `postaInvia` adesso risponde **solo** nel filo aperto.

Sopra le due linguette c'è **chi stai facendo parlare**: i PNG, uno per
scheda, e «Modifica» sotto per nome e numero di quello scelto. Vedi «I PNG
del master». Senza PNG il modulo per crearne uno è l'unica cosa sulla
scheda.

I non letti del master stanno nei `letti` di ogni PNG, la stessa forma
della mappa `letti` di un attore: aprire un filo lo segna letto
(`_segnaFiloLetto()`). Il filo aperto scorre da solo in fondo
(`data-filo-aperto`), una volta per filo.

### Le chiamate ai PNG

Prima squillavano nel vuoto: il giocatore chiamava il numero libero, la
console non aveva una schermata di chiamata e dopo 45 secondi era «persa».
Adesso sotto il titolo della console, **in qualunque scheda**, compare una
striscia (`.agent-console-chiamata`) con Rispondi e Rifiuta, o Riaggancia e
la durata quando si è in linea. All'arrivo la console si apre da sola, suona
e manda un avviso (`avvisaMaster()`); per SMS e mail l'avviso c'è, la
finestra no.

Non c'è una seconda macchina delle chiamate. Il corpo di `chiamataCorrente()`
è diventato `statoChiamata(voci, mio, opzioni)`, e la console lo chiama sulle
voci di un PNG (`trafficoMaster(id)`: il suo archivio più le buste ancora in
giro che lo toccano, come `traffico()` per un attore) con `copre: false` — il
master vede i numeri, la copertura vale solo dentro un Agent. Dal filo di un
giocatore «Chiama» (`masterChiama`) fa partire una chiamata dal PNG scelto.

`chiamataMaster()` senza argomenti guarda **tutti** i PNG, prima quello
scelto: il fixer squilla anche mentre il master scrive come la poliziotta.
La chiamata porta `identita`, e Rispondi e Riaggancia parlano con la voce del
PNG chiamato, non di quello scelto. Con più PNG la striscia dice per chi è
(«per Sgt. Ortega»), e la scheda del PNG chiamato porta la cornetta.

Un intervallo da un secondo (`_avviaSquillo()`) aggiorna la durata scrivendo
sul DOM e ridisegna solo quando la faccia della chiamata cambia — squilla, in
linea, finita — come gli orologi dell'Agent. Va fermato alla chiusura.

La console adesso ridisegna da fuori con **`aggiorna()`**, come l'Agent
(trappola 41): ogni messaggio in arrivo la ridisegnava e si portava via la
risposta a metà.

### La posta del master

In cima alla scheda Posta ci sono due linguette, **Messaggi** e **Mail**
(`stato.postaModo`). Le mail stanno nello stesso archivio dei messaggi —
`identitaMaster().filo` — ma non si mescolano: sul telefono di chi riceve
finiscono in ZPost e non in Messaggi, e qui hanno la loro linguetta, con
le nuove contate accanto al nome.

Prima la console le **scartava**: `_contestoPosta()` leggeva solo SMS e
chiamate, e una mail di un giocatore al numero libero veniva archiviata e
non la vedeva nessuno. E cancellare una chat si portava via anche le mail
con quel numero: `_onPostaCancella` adesso lascia stare tutto quello che
non è SMS o chiamata.

Una mail nuova va agli spuntati più i numeri scritti a mano, **una a
testa** (`mailInvia`): nessuno vede gli altri destinatari, come «Invia» dei
messaggi. Ha una **firma** (`mailFirma`, di serie il nome del PNG
scelto): è il mittente che il giocatore legge — «Arasaka · Risorse Umane»,
«Night City Trust» — e vince anche sul nome che il giocatore ha dato in
rubrica a quel PNG (`_mittenteMail()`), perché su una mail il mittente
è quello che c'è scritto. Le risposte tornano comunque al numero del PNG.

Le mail aperte dalla console stanno nei `mailLette` del PNG, che
`pulisciIdentita()` deve restituire: `scriviIdentitaMaster()` riscrive il
PNG per intero partendo da lì, e un campo che non restituisce si perde alla
prima scrittura.

### I PNG del master

Il master gioca più PNG, e molti non hanno una scheda: il fixer, la
centralinista di Arasaka, il ricettatore. Prima c'era **un** numero libero,
e tutta la posta finiva in un archivio solo — un giocatore che scriveva al
ricettatore lo vedeva rispondere col nome del fixer. Adesso i PNG sono una
lista, e ognuno ha **il suo archivio**: messaggi, chiamate, mail, letti e
richieste chiuse. Due PNG non si leggono la posta a vicenda, come due
telefoni.

```js
// impostazione di mondo `identitaMaster`
{ identita: [{ id, nome, numero, filo, letti, mailLette, richiesteChiuse }], attiva: id }
```

**La forma vecchia si legge ancora**: un oggetto solo con `nome`, `numero` e
`filo` diventa una lista di un PNG con l'id fisso `libero` (`datiMaster()`),
e la prima scrittura salva la forma nuova. Chi aggiorna non perde la posta.

Due modi di chiedere, e la differenza conta:

| chi | cosa usa | perché |
|---|---|---|
| la console che scrive, segna letto, cancella | `identitaMaster()` — il PNG **scelto** | è quello con cui il master sta parlando |
| chi instrada: postino, `_rotta()`, `invia()`, gli avvisi, il nome sul display di un Agent | `identitaPerNumero()`, `numeriMaster()`, `voceDiIdentita()` — **tutti** | un giocatore scrive al fixer anche mentre il master parla come la poliziotta |

Il postino scrive la copia nell'archivio di **ogni** PNG che la voce tocca
(da lui, a lui, o lui fra i membri di un gruppo) e solo in quello.

Ogni scrittura sull'archivio dei PNG passa da `modificaDatiMaster()`, che legge, cambia e scrive dentro la coda `"png"` (trappola 57): il postino che archivia e il master che segna letto non si cancellano più a vicenda.

`identitaMaster()` senza PNG torna un guscio con `id: null` e `numero: ""`:
chi la legge non deve controllare `null`. `scriviIdentitaMaster()` su un PNG
che non c'è ne crea uno **solo se la scrittura porta un numero** — segnare
letto un filo senza PNG lasciava un PNG senza nome nell'elenco.

**Un numero è di uno solo.** `numeroMasterLibero()` rifiuta il numero di un
attore e quello di un altro PNG, e `assegnaNumero()` non dà mai a un attore
il numero di un PNG: due capi con lo stesso numero vorrebbero dire posta
consegnata a caso. «Numero a caso» riempie il campo e non salva: cambiare
per sbaglio il numero di un PNG in uso vuol dire che i giocatori non lo
trovano più.

Nella console i PNG sono **schede d'identità**, non pillole: tondo con le
iniziali, nome, numero. Messaggi e Mail, subito sotto, sono pillole e
scelgono *cosa guardi*; i PNG scelgono *chi sei*, e con la stessa faccia
sembravano due file dello stesso filtro. Il pallino dice che a quel PNG è
arrivato qualcosa (`nuoviMaster(id)`), e la somma su tutti sta accanto alla
voce Messaggi della console. Cambiare PNG richiude il filo e la mail aperti
(`_azzeraPosta()`): erano la posta di un altro.

Eliminare un PNG si porta via il suo archivio; le conversazioni sui
telefoni dei giocatori restano, ma da quel momento il numero non risponde
più («numero inesistente»).

Gli avvisi dicono a quale PNG è arrivato («Sgt. Ortega · messaggio da
Kiwi»), e un PNG che scrive a un altro PNG non è posta in arrivo:
`_destinatariSpuntati()` li toglie dai destinatari, e `avvisaMaster()` non
suona.

## Numero coperto

Si nasconde **per contatto**, non in blocco: la spunta sta sulla voce della
rubrica (`nascosto`), e vale solo verso quella persona. `nascondoCon()` la
legge al momento dell'invio e marca `anonimo: true` sulla busta. Chi non è in
rubrica riceve il numero in chiaro.

Chi riceve non vede niente: al posto del nome un `???`, nessun recapito,
nessuna informazione, e **il numero non compare da nessuna parte** — né nel
filo, né nella schermata di chiamata, né richiamando indietro. Il collegamento
però resta, e passa dal numero: rispondere e richiamare funzionano lo stesso.

**In rubrica non ci va.** Un numero coperto non si salva fra i contatti: il
tasto non compare e `_onSalvaContatto` rifiuta comunque, perché una voce di
rubrica porta il numero scritto per esteso ed è esattamente quello che la
copertura deve impedire. Chi ha ancora contatti salvati da prima li vede
`???` e non li può aprire in modifica.

Una conversazione è coperta finché **ogni voce che apre un contatto** è
anonima. Sono voci che aprono un contatto solo gli SMS e lo squillo di una
chiamata (`vocePresenta()`): risposta, chiusura e rifiuto sono contabilità,
arrivano anche da me e non scoprono niente. Il conto si fa sulle voci grezze
in `conversazioni()`, **prima** che la catena di una chiamata si accorpi in
una riga sola. Se l'altro si presenta una volta in chiaro, il filo si scopre e
resta scoperto. `numeriCoperti()` riporta la copertura anche nell'elenco dei
contatti e nelle chiamate in uscita: richiamare un filo coperto non scrive il
numero sul display.

Il GM è coperto come tutti gli altri: la posta la smista lo stesso — è codice,
non interfaccia. L'impostazione di mondo `gmVedeCoperti`, **di serie spenta**,
la riapre per chi vuole tenere il tavolo sotto controllo. Il controllo sta in
un posto solo, `vedoInChiaro()`, e lato finestra passa tutto da `_coperto()`.

**È una convenzione da tavolo, non un lucchetto.** Il numero vero resta nella
voce, e la voce sta sulla scheda di chi la riceve: chi apre la console lo
trova. Serve a far giocare «numero sconosciuto», non a reggere contro un
giocatore che vuole barare.

Detto questo, la regola che vale è: **il numero coperto non finisce mai in
qualcosa che l'utente legge.** Nei `data-numero` sì — servono a instradare —
ma mai in un testo reso, e mai dentro un campo di modulo. Per questo i
recenti del telefono aprono il filo invece di riempire il display: scriverci
dentro il numero sarebbe stato mostrarlo. `verifica.cjs` controlla proprio
questo: toglie gli attributi `data-numero` dalla resa e cerca il numero in
quello che resta (`_vietato`).

Vale anche per la busta, che pure dura un istante: con `anonimo` l'alias del
`ChatMessage` è `AGENT` e basta, e `cartaChat()` mette `???` al posto del
mittente. Il contenuto della busta arriva a tutti i client comunque.

## Cancellare una chat

`cancellaChat` toglie dall'archivio (`togliDalFilo()`, una riga `-=` per voce) le voci con quel numero all'altro
capo — o, se la chiave è `g:<id>`, quelle di quel gruppo e solo quelle.
Sparisce solo dalla propria scheda: la copia dell'altro resta dov'è,
come in un telefono vero. Se qualche busta era ancora in giacenza, quelle
righe tornano quando il postino le consegna — è un caso di bordo, capita solo
cancellando mentre nessun GM è collegato.

## Chi applica le conseguenze

Le App applicano gli effetti da sole, ma l'effetto va scritto sulla scheda di
chi lo subisce e solo un suo proprietario può farlo. Il messaggio arriva a
tutti i client, quindi `applicanteDi()` ne elegge uno — il primo giocatore
collegato, altrimenti il primo GM — e `toccaAMe()` fa passare solo quello.
Tutti gli altri client ignorano.

Tre strade, tutte dentro l'hook `createChatMessage`:

- `perdente` sul messaggio di esito → il client eletto per quella scheda
  chiama `bruciaAgent()`, **se `esitoAutentico()` dice sì**.
- `accredito: { su, importo, … }` → soldi sulla scheda di chi riceve,
  **solo con un importo positivo**.
- `applica: { su, flag, valore }` → il client eletto scrive quel flag, **se
  `remotoAmmesso()` lo conosce**. Oggi lo usa solo MedScan, per un consulto
  pagato sull'Agent di un altro.

### Una busta non è una prova

Il client eletto scrive su una scheda che chi manda la busta non possiede,
e una busta la crea chiunque con una riga di macro: `ChatMessage.create()`
coi flag del modulo. Fino alla 0.14.0 il client eletto eseguiva quello che
trovava scritto, e da lì un giocatore poteva:

- **svuotare il conto di un altro** con un accredito negativo, che
  `accredita()` tratta come addebito;
- **bruciargli l'Agent** (e dargli la commozione, se è interno) con un
  esito di duello mai combattuto;
- **sovrascrivergli qualunque flag** — filo, rubrica, App comprate — o
  accendergli un effetto con i `changes` che voleva.

Adesso ogni strada si controlla da sé:

| strada | il controllo |
|---|---|
| `accredito` | `importo > 0`: chi paga si addebita da solo, prima di spedire. Un accredito positivo falso non toglie niente a nessuno — chi lo manda può già scriversi i soldi sulla propria scheda |
| `applica` | il flag sta in un elenco chiuso (`remotoAmmesso()`), e valore ed effetto **si ricostruiscono dal livello** di `MEDSCAN_LIVELLI`. Della busta si legge solo il livello e fino a quando, e la fine non va oltre la durata del livello |
| `perdente` | l'esito l'ha scritto un proprietario dello sfidato; se ha perso lo sfidante, esiste una sua sfida **classificata** scritta da un suo proprietario — ancora in giro come busta, o archiviata col segno `autentica` |

Il segno `autentica` lo mette il **postino**, in `consegna()`, guardando
l'autore del messaggio (`scrittaDa()`); quello eventualmente scritto nella
busta si cancella prima. Una sfida archiviata prima di questa versione non
ce l'ha, e quindi non brucia: le sfide scadono in dieci minuti, il buco è
solo durante l'aggiornamento.

Il GM possiede tutte le schede, quindi per questi controlli può tutto. È
giusto: il master al tavolo è fidato.

Resta privacy da tavolo tutto quello che si **legge** (vedi «Limiti
noti»). Qui si parla di quello che si **scrive** sulla scheda di un altro,
ed è un'altra cosa.

**Eurodollari:** `system.wealth.value` nell'installazione di riferimento.
`trovaEddies()` prova sei percorsi noti, poi ripiega sugli oggetti di tipo
contante. C'è un'impostazione di mondo per forzare il percorso a mano.

## Trappole già pagate — non ripeterle

1. **Non c'è nessun `FilePicker`.** L'Agent non è un canale per mettere
   immagini nel mondo: l'NCPD non ha le foto per questo, e lo sfondo si
   sceglie da un **elenco chiuso** che il modulo si porta dietro — non da un
   percorso che scrivi tu. Le due cose sembrano la stessa e non lo sono: una
   lista non carica niente. Se qualcuno rimette un `FilePicker` sappia che è
   dichiarata con `class` e vive nell'ambiente lessicale globale: va
   referenziata nuda, protetta da `typeof`, perché `globalThis.FilePicker`
   restituisce `undefined`.
2. **`.agent-schermo` è una colonna flessibile.** Un bottone con `flex: 1` non
   si allarga: si allunga in verticale fino a riempire lo schermo.
3. **`:has(> i:only-child)` non fa quello che sembra.** I nodi di testo non
   contano come figli, quindi matcha anche i bottoni con icona *e* scritta. I
   bottoni quadrati sono marcati a mano con `.agent-solo-icona`.
4. **I selettori di Foundry pesano quanto i tuoi.** A parità di specificità
   vince il suo foglio di stile. Le regole sui bottoni passano da
   `.cprx-agent .agent-scocca button` per guadagnare peso; quelle sul tasto
   esterno usano l'identificativo `#cprx-agent-tasto`. Le regole il cui
   selettore pesa **solo** per battere Foundry portano sopra il segno
   `/* v12-peso */`: in v13 il CSS di Foundry passa in un `@layer`, il CSS
   del modulo fuori dai layer vince a qualunque peso, e quei selettori si
   possono alleggerire — si trovano con un `grep`. Il segno non va sulle
   regole che pesano anche per battere un'altra regola del modulo
   (trappole 32, 36, 54), né sulle dichiarazioni che rimettono un valore
   di Foundry (`width: auto`): quelle servono anche in v13. E il CSS del
   modulo **non** va messo in un layer adesso: in v12 perderebbe.
5. **Le classi dei temi valgono sull'elemento radice.** Applicarle a un figlio
   non fa niente: le macchie colorate nelle impostazioni hanno regole proprie
   (`.macchia-notte` e simili). Ci passano tutte e due le finestre, da
   `applicaTemaA()`: una finestra nuova che non la chiama resta col tema di
   serie e si vede subito che è un'altra cosa — è quello che faceva la
   console prima.
6. **`getSceneControlButtons` riceve un array in v12** e un oggetto dalla v13.
   È il primo punto che si romperà aggiornando. Lui e gli altri tre hook
   che in v13 cambiano forma — `renderChatMessage`,
   `getActorDirectoryEntryContext`, `getActorSheetHeaderButtons` — stanno
   in `scripts/compat.js`, ognuno dietro una funzione che passa a chi la usa
   un attore o un elemento nudo. Chi aggancia uno di questi hook passa da
   lì, non da `Hooks.on`: la migrazione deve toccare un file solo.
7. **`getIndex({fields})` accetta percorsi annidati.** Le sottocategorie sono
   ricavate indicizzando sette campi candidati e scegliendo, per ogni
   categoria aperta, quello che produce più gruppi distinti. Non c'è un campo
   fisso: il sistema non lo documenta.
8. **Mai attaccare `rolls` a una busta.** Il getter `visible` di
   `ChatMessage` lascia passare i tiri anche quando c'è un `whisper`: una
   busta in giacenza finirebbe sotto gli occhi di tutto il tavolo. I tiri
   pubblici passano da `annuncia()`, che è un'altra cosa e può usare `rolls`
   perché quelle carte sono pubbliche di proposito.
9. **Le carte in chat vivono fuori da `.cprx-agent`.** Non vedono le variabili
   del tema, che stanno sull'elemento radice della finestra: `.cprx-carta` si
   porta dietro le proprie.
10. **Una chiamata si chiude con un messaggio, e quel messaggio può non
    arrivare mai.** Chi chiude il browser a metà telefonata lascerebbe la
    schermata di chiamata incollata sull'Agent: il tetto di mezz'ora in
    `chiamataCorrente()` è quello che ripulisce da solo. Vale per ogni stato
    che si ricava da una catena di messaggi.
11. **Il tastierino rilegge sempre il campo prima di aggiungere una cifra.**
    Altrimenti un numero scritto a mano viene cancellato dal primo tasto
    premuto, perché `stato.composto` non lo conosce.
12. **Il postino consegna per ultimo.** Nell'hook `createChatMessage` la
    cancellazione della busta viene dopo l'applicazione delle conseguenze e
    dopo l'avviso al destinatario: l'ordine degli eventi è garantito per
    client, ma leggere i dati da `f` — una copia dei flag, non il documento —
    è quello che rende la cosa a prova di corsa.
13. **`updateActor` scatta a ogni messaggio, adesso.** Il postino riscrive il
    archivio di due schede per ogni riga di chat, quindi l'avviso «Agent
    aggiornato» va zittito quando i cambi toccano solo `posta` (o `filo`,
    la forma di prima) e `letti`,
    altrimenti il tavolo annega nelle notifiche doppie.
14. **Il casellario NCPD è un'impostazione di mondo, non un flag.** Ci scrive
    solo il GM: `scriviSchedario()` chiamata da un client giocatore fallisce
    in silenzio. Per questo i tasti di scrittura stanno **solo** nella console
    del master, e l'App NCPD dentro un Agent non ne ha nessuno — nemmeno
    quando è un GM a tenerlo in mano. Un Agent è il telefono di un
    personaggio, e da un telefono non si mette gente nel casellario della
    polizia. In `AgentMaster` la linguetta aperta sta in `stato.scheda` e la
    scheda NCPD in lavorazione in `stato.fascicolo`: due cose diverse, due
    chiavi diverse, e confonderle apre il form ogni volta che cambi tab.
15. **La riga accorpata di una chiamata non dice chi ha chiamato.**
    `conversazioni()` tiene una riga sola per `idChiamata`, quella con lo
    stato più recente — e l'evento più recente spesso è mio (la risposta, la
    chiusura). Quindi `daNome`, `da` e `anonimo` di quella riga sono i miei,
    non di chi ha chiamato. Leggerli lì scopriva il filo a ogni telefonata:
    la copertura si conta sulle voci grezze, e il testo della bolla ricava i
    capi dal numero del filo (`_testoChiamata()`), non dalla voce.
16. **Gli orologi sono due.** Quello della barra di stato e quello grande del
    quadro portano tutti e due `data-orologio`: `_avviaOrologio()` scrive con
    `querySelectorAll`, perche' con `querySelector` il secondo restava fermo
    su `--:--` per sempre. Vale per qualunque cosa si aggiorni nel DOM senza
    ridisegnare.
17. **La home non ha `.agent-schermo`.** Ha `.agent-vetrino` (che non scorre
    mai) e tre `.agent-pagina` (che scorrono per conto loro). Chi cerca il
    contenitore da scorrere deve prendere `.agent-pagina.attiva` e ripiegare
    su `.agent-schermo`, come fa il ripristino dello scorrimento.
18. **Quello che serve alla barra di stato va in `base`.** La barra sta fuori
    da ogni blocco `{{#if vista...}}`, quindi legge solo dal contesto comune:
    `gps` messo nel contesto della pagina di sistema lasciava l'interruttore
    spento per sempre e la spia invisibile, anche col flag acceso. Vale per
    qualunque cosa si renda fuori dalle viste.
    E **la barra deve anche stare sopra**: la scocca ha quattro figli
    posizionati che la coprono — sfondo, velo, riflesso del vetro, spazzata —
    e un elemento statico finisce sotto anche a `z-index: 0`. `.agent-stato`
    porta `position: relative; z-index: 11`. Senza, l'ora e la rete
    sparivano su home e vetro di blocco, le uniche due viste dove lo sfondo
    si vede — e da nessun'altra parte, il che rendeva il difetto illeggibile.
19. **Le frecce non sono dell'Agent.** C'era un ascoltatore su `window` che
    cambiava pagina della home, ma Foundry le frecce le prende prima — muovono
    il token selezionato — e l'Agent resta `ui.activeWindow` anche dopo un
    clic sulla mappa: una freccia faceva tutte e due le cose. È stato tolto.
    Chi vuole scorciatoie da tastiera nell'Agent sappia che ogni tasto che
    Foundry usa (frecce, Tab, WASD, spazio) è già preso.
20. **La regola generica sugli input colpisce anche le checkbox.**
    `.cprx-agent input` dava bordo, fondo e padding a *qualunque* input: la
    checkbox disegnava la sua casella nativa dentro quel riquadro — due
    riquadri annidati, e il padding scentrava quello interno. Le caselle
    adesso sono `appearance: none` e diventano `.agent-leva`, la stessa
    levetta della pagina di sistema. Chi aggiunge un input di tipo nuovo
    (`range`, `color`, `file`) trovera' la stessa trappola.
21. **I nomi dei compendi passano da babele.** I pack del sistema sono in
    inglese, ma al tavolo l'oggetto si chiama come l'ha tradotto babele.
    Qualunque confronto sul nome di un oggetto va provato contro le tabelle
    in `systems/cyberpunk-red-core/babele/`, non contro il pack: `\bagent\b`
    sembrava giusto e non prendeva «Agente».
22. **Le sottocategorie della Vetrina si scelgono per copertura, non per
    numero di gruppi.** Un pugno di cyberware sono anche armi e portano un
    `system.weaponType`: quel campo vale per dieci pezzi su ottanta, ma con
    dieci valori diversi vinceva su `system.type` — e il Cyberware finiva
    diviso in «Lanciagranate» e «Corpo a corpo pesante».
    `assePerCategoria()` guarda prima `CAMPI_PREFERITI`, poi sceglie il
    campo che **copre più articoli**, e scarta chi ne copre meno di metà.
23. **Il selettore di file c'è solo nella console del master.** Il master può
    già caricare file ovunque in Foundry, quindi non gli si sta dando niente
    di nuovo; dall'Agent di un giocatore non si carica niente, e la regola
    del progetto resta in piedi dove conta. Vale sempre la trappola di
    `FilePicker`: dichiarata con `class`, va referenziata nuda e protetta da
    `typeof`, perché `globalThis.FilePicker` è `undefined`.
24. **Un ActiveEffect con `changes` ha bisogno del flag di
    `cyberpunk-red-core`.** Senza, `CPRMod` lancia e la scheda smette di
    mostrare **tutti** gli effetti, non solo il tuo. Passa da
    `flagCambiamentiCpr()`. Vedi «Gli effetti sulla scheda».
25. **Il saluto sta nell'accensione, non nella barra di stato.** Lì veniva
    troncato dopo tre parole. `.agent-avvio` però compare solo alla prima
    apertura della finestra (`_avviato`), non a ogni ridisegno: se serve
    rivederlo, si chiude e si riapre l'Agent.
26. **`worldTime` non parte da zero, e non puoi contarci.** In un mondo dove
    qualcuno ha già toccato l'orologio vale miliardi: il numero di settimana
    contato da lì fa 5492, e con `dataZero` al 2045 la data finisce nel 2150.
    Qualunque numero ricavato da `worldTime` e mostrato all'utente va ancorato
    al **calendario**, non al contatore — vedi i due numeri di settimana.
27. **Le conseguenze del tempo stanno nell'hook, non nei tasti.**
    `updateWorldTime` scatta anche se l'orologio lo muove un altro modulo o
    una macro; un tasto no. E devono passare da un GM solo: con tre GM
    collegati l'affitto si paga tre volte. Chi aggiunge un modo di muovere
    l'orologio che **non** deve avere conseguenze passi `SALTO_MANUALE` nelle
    opzioni, come fa «metti la data».
    Nota per chi prova a mano: `game.time.advance()` è relativo e
    asincrono. Due chiamate sovrapposte si calcolano tutte e due sul
    `worldTime` di partenza e il risultato non è la somma — in una sessione
    di prove è il modo più facile di leggere un bug che non c'è. Si aspetta
    che una finisca prima di lanciare l'altra, o si ricarica la pagina.
28. **Quello che il sistema tiene già, l'Agent lo legge — non lo ricopia.**
    `system.wealth` e `system.reputation` sono ledger suoi, con la loro API
    (`deltaLedgerProperty`). Tenerne una copia nei flag darebbe due verità
    destinate a divergere, e il giorno che divergono nessuno sa quale sia
    quella buona. Vale per qualunque cosa il sistema modelli già.
29. **Senza cornice non c'è più niente di gratis.** Con `window.frame: false`
    Foundry non dà trascinamento, chiusura, `bringToFront()` sul clic né
    `position: absolute`: vanno rifatti tutti e quattro a mano
    (`_agganciaTrascinamento()`, l'azione `close`, la regola
    `.cprx-agent.cprx-agent-telefono`). Il `setPosition()` invece funziona
    lo stesso — non dipende dalla cornice.
30. **La regola generica nasconde ogni checkbox.** `.cprx-agent
    input[type="checkbox"]` la porta a `opacity: 0`, `position: absolute` e
    larghezza zero, perché di serie le caselle qui diventano levette con un
    `.agent-leva` accanto. Una lista da spuntare — i membri di un gruppo, i
    destinatari del master — non è una fila di interruttori: `.agent-scelta
    input[type="checkbox"]` la rimette visibile, e vanno rimessi **anche**
    `position` e `opacity`, non solo le misure.
31. **Una cella di calendario è un bottone, e i bottoni della scocca hanno
    già delle regole.** `.agent-cal-cella` azzera padding e bordo e riparte:
    senza, la griglia diventa una colonna di rettangoli alti. Vale per
    qualunque cosa si disegni con dei bottoni invece che con dei `div`.
32. **Foundry porta i bottoni a larghezza piena, e in un contenitore flex
    quella larghezza diventa la base.** Due pillole affiancate finivano una
    sotto l'altra, larghe quanto lo schermo, e due `.agent-cta` sulla stessa
    riga sbordavano. `flex: 0 0 auto` non basta: va scritto anche
    `width: auto`. La regola che lo rimette deve pesare almeno quanto
    `.cprx-agent .agent-scocca button.<classe>`, altrimenti perde.
33. **`overflow-y: auto` accende anche l'altro asse.** Per le regole del CSS
    `overflow-x` smette di valere `visible` e diventa `auto` lui pure: due
    pixel di troppo bastavano a far comparire una barra di scorrimento
    orizzontale in fondo allo schermo. `.agent-schermo` porta
    `overflow-x: hidden` — un telefono non scorre di lato.
34. **In una colonna flessibile un figlio si stringe sotto il proprio
    contenuto.** È la trappola 2 vista dall'altro verso: lì un bottone si
    allungava, qui la carta della banca si schiacciava e tagliava la cifra a
    metà. Le schede che devono tenere la propria altezza portano
    `flex: 0 0 auto`, e l'elenco sotto «i pezzi che ricorrono in ogni App» è
    il posto dove aggiungerne una nuova.
35. **I margini negativi della barra in fondo non sono quelli della
    testata.** `.agent-schermo` ha `1.15rem` di padding in alto e `0.85rem`
    in basso: `.agent-linguette-basso` con `-1.15rem` sporgeva di cinque
    pixel oltre lo schermo e ci faceva comparire la barra di scorrimento.
36. **`button.attiva` è già presa.** La regola generica riempie di accento
    qualunque bottone con quella classe, ed è giusto per una pillola. Su una
    riga d'elenco larga tutto lo schermo diventa una fascia colorata col
    titolo dentro, illeggibile: la miglioria del Quartier Generale usa
    `costruita`, non `attiva`. Chi marca una riga d'elenco scelga una parola
    sua e la tinga da sé.
37. **Un passo di setup può essere più alto dello schermo.** Quello
    dell'aspetto — sei temi e nove sfondi — lo è: `.agent-setup-fondo` è
    `sticky`, altrimenti «avanti» finisce sotto la piega e per uscire dal
    setup bisogna indovinare che si scorre. Il `bottom` negativo annulla il
    padding basso dello schermo, ed è la stessa misura della trappola 35.
38. **Il tempo del mondo non è un timestamp.** `new Date(worldTime * 1000)`
    finisce nel 1970: la data è il contatore **più** `dataZero`, e l'unico
    modo di ottenerla è `istante()`. È lo stesso errore della trappola 26,
    visto dal lato di chi costruisce una data invece di leggerne una.
39. **`paga()` non restituisce.** Il segno lo mette lei, quindi
    `paga(attore, -prezzo)` è un secondo addebito, non un rimborso. Per
    rimettere soldi si usa `accredita()` col segno più. Vedi «La banca».
40. **La regola larga sul nome dell'Agent prende anche i giochi.** I Compendi
    Extra hanno un «Gioco Segotari Agent» da 20 E$: con il solo `/agent/i`
    averlo in tasca dava il telefono. `eOggettoAgent()` scarta `gioco`/`game`;
    chi trova un altro falso positivo lo aggiunge a `NOMI_NON_AGENT`.
41. **Un ridisegno da fuori non deve cancellare quello che stai scrivendo.**
    `updateActor` scatta a ogni messaggio (trappola 13), e un `render()`
    rifà il DOM da capo: chi stava scrivendo una risposta se la vedeva
    sparire nell'istante in cui l'altro mandava la sua. I ridisegni che non
    nascono da un gesto di chi ha la finestra davanti — hook, impostazioni,
    timer — passano da **`aggiorna()`**, che prima di ridisegnare fotografa
    i campi di testo, il fuoco e il cursore (`_preRender`) e li rimette
    (`_rimettiCampi()`) se la schermata è rimasta la stessa
    (`_chiaveVista`). I gesti dentro la finestra usano ancora `render()`:
    lì cambiare schermata **deve** svuotare il modulo. Chi aggiunge un hook
    che ridisegna usi `aggiorna()`. Vale **anche per la console**, che ha il
    suo `aggiorna()`: lì la fotografia tiene pure le spunte dei destinatari.
    E `aggiorna()` **non ridisegna subito**: aspetta `RITARDO_AGGIORNA`
    (60 millisecondi) e raccoglie le richieste arrivate nel frattempo in
    un ridisegno solo (`ridisegnoRaccolto()`, `comune.js`). Una busta
    faceva scattare quattro hook in fila e la console rifaceva tutto il
    template quattro volte per un messaggio.
42. **`quando` non si mostra.** È l'ora del computer di chi ha scritto, e
    l'Agent mostra quella di gioco: si legge `mondo`, passando da
    `momento()`. Chi aggiunge una voce le metta tutti e due — vedi «Le date
    si leggono in gioco».
43. **Foundry centra il contenuto di ogni bottone.** Un bottone con icona e
    scritta fatto a `flex` si centra per conto suo, e in una colonna di
    voci di lunghezza diversa ogni icona parte da un punto diverso: la
    colonna della console sembrava messa a caso. Le voci sono
    una griglia (`grid-template-columns: 1.25rem 1fr`, `justify-items:
    start`), che non legge `justify-content`. Gli screenshot fuori da
    Foundry non lo mostrano se non si aggiunge a mano la regola di Foundry
    sui bottoni: senza, il difetto non si vede.
44. **La spaziatura fra le lettere sposta anche un'icona.** `letter-spacing`
    si aggiunge *dopo* ogni carattere, glifo dell'icona compreso: la bolla
    ereditava `0.14em` dalla targhetta e l'icona finiva un pixel e mezzo a
    sinistra. Misurare i riquadri non lo vede — il riquadro è al centro, il
    disegno no — si misurano i pixel accesi. Sulla bolla l'icona copre tutto
    il bottone e si centra con una griglia, a spaziatura zero.
45. **Un `<span>` vuoto in mezzo a un testo non ha misura.** `.agent-punto`
    era pensato per una riga flessibile, dove `width` e `height` valgono;
    messo dentro una riga di testo spariva. Porta `display: inline-block`,
    che in una riga flessibile non cambia niente.
46. **`margin: 0 auto` in una colonna flessibile stringe l'elemento sul
    contenuto.** Il tastierino aveva `max-width` e i margini automatici ma
    nessuna larghezza: la griglia si riduceva a 99 pixel e i dodici tasti
    diventavano pallini da 28 ammucchiati in mezzo. Va scritto anche
    `width: 100%`, e i tasti portano la loro larghezza invece di contare su
    quella che Foundry dà ai bottoni. Vale per qualunque blocco centrato
    dentro `.agent-schermo`.
47. **`[name="x"]` su un gruppo di radio restituisce il primo, scelto o
    no.** Si legge con `[name="x"]:checked`. Un radio poi passa dalla
    regola generica sugli input (trappola 20) e va nascosto e acceso a
    mano, con `:has(input:checked)`. Oggi nell'Agent non ce n'è nessuno:
    la prima versione di Elflines li usava per la classe, che il gioco non
    ha.
48. **Uno spaziatore a misura fissa non centra niente.** Sotto il
    tastierino il tasto verde stava fra un vuoto da 2.7rem e il tasto di
    cancellazione, che Foundry porta a 49.6 pixel: tre pixel di differenza
    e la cornetta non stava più sotto il 2. La riga di chiamata adesso è
    la stessa griglia a tre colonne del tastierino
    (`.agent-chiama-riga`), e ogni tasto ha la sua colonna. Si misura il
    centro del tasto verde contro il centro del «2», non a occhio.
49. **Due bottoni pieni affiancati in `.agent-modulo-azioni` escono dallo
    schermo.** È la trappola 32 vista da un'altra parte: `.agent-cta` e
    `.agent-tasto-lungo` sono larghi tutto lo schermo, e in una riga
    flessibile il secondo finisce fuori, a destra, invisibile — il modulo
    di Elflines non aveva il tasto «Crea». Quando ci sono un comando e
    «Annulla», vanno in colonna (`.agent-elo-azioni`), comando sopra.
50. **Il client eletto non deve fidarsi della busta.** Scrive su una scheda
    che il mittente non possiede, quindi tutto quello che legge dalla busta
    — importi, nomi di flag, `changes` di un effetto, chi ha perso — va
    controllato contro le regole dell'App, non eseguito. Vedi «Una busta
    non è una prova».
51. **`node --check` non controlla un modulo ES.** Su un `.js` con `import`
    ed `export` esce con 0 anche con un errore di sintassi dentro (provato
    con Node 22): il controllo di prima, `node --check scripts/agent.js`,
    dopo la divisione non avrebbe più visto niente. Si controlla da stdin
    dicendo che è un modulo, `node --input-type=module --check < file`, e
    lo fanno il giro qui sotto e il workflow di release.
52. **La triplice graffa solo su HTML costruito dal modulo.** `{{{ }}}`
    nel template non sfugge niente: un testo di un giocatore messo lì
    arriva al DOM come marcatura, con i suoi `<script>` e i suoi
    `onerror`. Oggi la usa solo la nota aperta (`{{{nota.html}}}`), e
    quell'HTML esce da `formattaNota()`, che passa ogni riga da `esc()`
    **prima** di aggiungere i suoi tag. Chi formatta un altro testo fa lo
    stesso giro — sfuggire, poi formattare — e mai al contrario:
    formattare prima vuol dire sfuggire anche i tag buoni, o peggio
    lasciar passare quelli cattivi.
53. **`sticky` si ferma dentro il padding del contenitore.** La testata
    con `top: 0` restava diciotto pixel sotto il bordo dello schermo —
    il `1.15rem` di padding alto — e in quella fessura passava il
    contenuto che scorreva. `top` va messo negativo quanto il padding
    (`-1.15rem`), lo stesso numero dei margini negativi.
54. **Il focus va disegnato dentro il bottone.** Con `outline-offset`
    positivo il contorno sta fuori, e lo taglia qualunque contenitore con
    `overflow` o lo copre la voce accanto: nella colonna della console ne
    restava un filo a sinistra, e con Tab non si capiva dove si era. La
    regola è `.cprx-agent.cprx-agent :is(button, summary, a,
    [tabindex]):focus-visible`, con `outline-offset: -2px` e il peso doppio
    per passare sopra le regole dei bottoni di ogni App.
    **La navigazione col Tab però non è un obiettivo**, e non va inseguita:
    in Foundry v12 il Tab è una scorciatoia sua (passa da un token
    all'altro) e la prende prima del browser quando il focus è su un
    bottone. Rubargliela dall'Agent sarebbe peggio del difetto. La regola
    resta perché il focus ci arriva comunque — un campo, un clic — e un
    contorno tagliato è un difetto lo stesso; con il mouse `:focus-visible`
    non si accende. Per lo stesso motivo le frecce non cambiano pagina
    (trappola 19).
55. **`render(true)` non porta la finestra davanti.** Aperto dalla scheda
    del personaggio, l'Agent finiva sotto la scheda, e uno già aperto
    restava dov'era: sembrava che il tasto non facesse niente. Le due
    finestre si aprono con `davanti(finestra.render(true), finestra)`
    (`comune.js`), che aspetta il disegno, la riapre se era ridotta a
    icona e chiama `bringToFront()`.
56. **Sul Retina il testo minuscolo sembra leggibile.** Uno schermo a
    densità doppia disegna nitida anche una scritta da 7 pixel, e una
    revisione fatta guardando un Mac non la segnala. Il minimo è
    **0.625rem (10 pixel)**, e lo controlla `verifica.cjs` sul foglio di
    stile: una regola sotto quella misura fa fallire la verifica. L'unica
    eccezione sono le lettere sotto le cifre del tastierino, che sono
    decorazione.

57. **Leggere, cambiare e riscrivere sono tre passi.** Un archivio in
    un'impostazione di mondo o in un flag si aggiorna leggendolo, facendone
    una copia cambiata e riscrivendola: due giri sovrapposti leggono tutti
    e due la versione di prima, e l'ultimo a scrivere cancella l'altro.
    Succedeva alle puntate di Roach Race piazzate insieme, all'archivio di
    un PNG (il postino archiviava una risposta mentre il master segnava
    letto il filo) e agli avvisi di una scheda. Ogni giro di questo tipo
    passa da `inCoda(chiave, lavoro)` (`comune.js`): `"postino"` per le
    consegne, `"png"` per `modificaDatiMaster()`, `"garden"`, `"roach"`,
    `avvisi:<id>`, `accredito:<id>`. **La lettura va dentro il lavoro in
    coda**, non prima: una copia letta fuori è già vecchia. E un lavoro in
    coda non aspetta mai un altro lavoro della stessa chiave — si
    aspetterebbero per sempre — per questo `consegna()` scrive i PNG con
    `modificaDatiMaster()` e non con `scriviIdentitaMaster()`.
    L'archivio di un attore non ci è mai cascato, ma per caso: `archivia()`
    faceva `push` sull'elenco che `getFlag()` restituisce, che è quello del
    documento. Dalla 0.19.3 non serve più la fortuna: ogni voce è una chiave
    sua (`posta`), e due voci scritte insieme toccano due chiavi diverse —
    il server le fonde. `archivia()` passa comunque dalla coda
    `filo:<id>`, perché il taglio delle più vecchie va contato su
    un archivio aggiornato. La coda vale **per un client solo**: due client che
    scrivono la stessa cosa insieme restano un limite (vedi «Limiti noti»).
58. **Un doppio clic fa due volte quello che il primo clic faceva.**
    ApplicationV2 non spegne il bottone mentre l'azione aspetta il server:
    due clic su «Invia 200 eb» leggevano lo stesso saldo, a chi mandava
    uscivano una volta e a chi riceveva arrivavano due. Tutte le azioni
    delle due finestre passano da `proteggiAzioni()` (un blocco `static`
    sotto `DEFAULT_OPTIONS`): finché un'azione che aspetta non ha finito, i
    clic sulla stessa finestra cadono. Un'azione che non aspetta niente
    non blocca. Restano fuori (`libere`) le azioni che aspettano una
    finestra del sistema che può chiudersi senza dirlo — il selettore di
    file del browser, il FilePicker — perché lì la finestra resterebbe
    occupata per sempre. Chi chiama un gestore da fuori (l'Invio nel filo)
    passa da `this.options.actions.<nome>`, non da `Agent._onQualcosa`,
    così vale la stessa guardia.
59. **L'ora di un client non è l'ora di un altro.** Uno squillo scade dopo
    45 secondi misurati da chi riceve sull'ora scritta da chi chiama: con
    `Date.now()` un computer con l'orologio indietro di un minuto riceveva
    le chiamate già scadute, e non squillavano mai; le puntate di Roach
    Race fuori dai tre secondi di tolleranza si scartavano senza dirlo.
    Ogni ora vera del modulo passa da `adesso()`, che legge
    `game.time.serverTime` (lo scarto col server lo misura Foundry) e
    ripiega su `Date.now()` solo prima che Foundry sia pronto. Le voci
    archiviate prima della 0.19.1 hanno l'ora del computer di chi le ha
    scritte: per ordinarle va bene lo stesso.

60. **Una vista nuova è un parziale, e Foundry non lo trova da solo.** Le
    viste stanno in `templates/agent/` e `templates/master/`, e la scocca le
    chiama con `{{> "modules/cprx-agent/templates/..."}}` a **colonna zero**:
    un parziale chiamato con degli spazi davanti viene rientrato riga per
    riga, e la resa cambia. Foundry non può leggere una cartella, quindi il
    file va anche in `PARZIALI` (`comune.js`): `verifica.cjs` controlla che
    l'elenco e i file coincidano. Le finestre aspettano `caricaParziali()` in
    `_preRender`, così chi apre l'Agent appena caricato il mondo non trova
    un parziale che non è ancora arrivato.

61. **Il foglio di stile è diviso, e l'ordine dei file è la cascata.**
    Fino alla 0.20 era un file solo, `agent.css`; adesso sono diciotto
    pezzi contigui in `styles/`, tagliati sulle sezioni che c'erano, e
    messi in fila tornano il file di prima byte per byte. Foundry li carica
    nell'ordine di `styles` in `module.json`, e a parità di peso vince la
    regola che viene dopo: spostare un blocco da un file a un altro più
    avanti o più indietro può cambiare chi vince (trappole 4, 32, 36). Il
    numero davanti al nome è l'ordine, e `verifica.cjs` controlla che il
    manifest li elenchi tutti e in quell'ordine. Un foglio nuovo prende il
    numero del posto dove deve stare. L'`@import` dei caratteri deve
    restare in cima a `01-base.css`: un `@import` dopo una regola non vale.

## Cosa fanno le App

Le App di Black Chrome e quelle del DLC **«Tutto sugli Agent»** hanno una
schermata propria. Le regole sono quelle del manuale, l'automazione applica
anche le conseguenze.

| App | Cosa fa |
|---|---|
| Digital Gladiator | Colleghi la **scheda del tuo gladiatore** — un attore vero del mondo, il Solitario di Grado 4 del manuale — e sfidi un numero. Due modi: **amichevole**, che non brucia niente, e **classificata**, all'ultimo sangue. Il duello gira a round: iniziativa, colpi, armatura che assorbe, fino a che uno resta a zero. Chi perde una classificata si ritrova l'Agent distrutto, e se è interno anche la commozione cerebrale. Ogni duello lascia una riga nel curriculum. |
| 4Tify | Scandisci una copertura, cinque minuti. Se chi agisce è un GM l'orologio del mondo avanza davvero. La marcatura resta sulla scheda finché non spendi il dado di danno in più, che l'App tira e mette in chat. Sotto il campo ci sono le **coperture del Manuale Base coi loro PF** (`COPERTURE`): toccarne una scrive il nome, e la marcatura porta i PF. Le marcature passate stanno nello storico, con il dado speso. |
| NCPD | Terminale di sola consultazione. Sfogli l'elenco e apri il fascicolo; **schedare qualcuno si fa dalla console del master**, non da qui. Niente ricerche, niente foto, niente richieste: se una faccia non è in elenco, non è schedata. |
| MedScan | Uno specialista Trauma Team in linea. 100 E$ per un'ora: **+1 a Pronto Soccorso e Paramedico** per Stabilizzare o fare un Trattamento Rapido. 500 E$ per quattro ore: **+1 a Chirurgia o Tecnologia Medica**. Un abbonato **Trauma Team Executive** non paga. L'App dice a cosa serve il consulto, non solo quanto dura, e si può attivare sull'Agent di un altro. |
| Ziggurat | Il **Database Urbano**: lo sportello unico della città, dai locali ai concerti ai servizi. Lo compila il master dalla console, chi ha l'App lo sfoglia per categoria e ci cerca dentro. Resta il tasto di consulto, che tira la prova di conoscenza della zona più il bonus della guida. |
| StreetWire | Il tuo nome sulla strada: la REP della scheda, il livello del manuale, quanto lontano arriva il nome, e il registro di come ci sei arrivato — che è quello del sistema, non una copia. La muove il master dalla console, con un motivo scritto. |
| Braindance Player | La libreria degli shard che ti sono arrivati, i cinque filtri sensoriali e il lettore. Riprodurre fa avanzare l'orologio del mondo della durata della registrazione (se a premere è un GM) e, se lo shard ha una soglia, tira **Resistere a Torture/Droghe** e mette il totale accanto al VD. Gli shard li scrive il master dalla console: da un telefono non si decide cosa c'è dentro un BD. |

### Le App del DLC «Tutto sugli Agent»

Dieci App, prezzo e disponibilità dalla tabella del manuale. Sono tutte in
`APP_ACQUISTABILI` come le altre: si comprano dall'App Store e non c'è
niente di diverso nel giro dell'acquisto.

| App | Costo | Cosa fa |
|---|---|---|
| Ask Alex Anything | 0 (gratuita) | «Cerca ed esamina informazioni sulla CitiNet locale.» La CitiNet locale sono **tre archivi pubblici che il modulo ha già**: il Database Urbano di Ziggurat, i post di Garden e gli eventi pubblici del calendario (`cercaCitinet()`). Niente casellario NCPD, niente posta, niente appunti del master. Prima di cercare mostra le categorie del Database con le loro voci e le ricerche recenti. Il riassunto è il conto delle voci e delle fonti — non un testo generato. Il tasto tira una prova di **Archivistica** vera: STAT + abilità + il bonus dell'Agent, e l'ultimo tiro resta scritto accanto alla **scala dei VD del Manuale Base** (`VD_LIVELLI`): il VD lo sceglie il master, l'App dice dove arriva il numero |
| ZPost | 0 | La posta. Corrispondenza come gli SMS — stesso filo, stesso ufficio postale — ma con **oggetto** e testo lungo, e per questo `TIPO.EMAIL` la tiene separata: in Messaggi non compare, e nemmeno il contrario. Si scrive, si risponde, si inoltra e si cancella; arriva col suono, la notifica e la striscia. Vedi «ZPost» qui sotto |
| Garden | 0 | Il Data Pool locale: la bacheca del tavolo. È l'**unico archivio condiviso su cui scrivono anche i giocatori**, quindi i post viaggiano come buste e li deposita il postino. Il cuore è per numero, non un contatore: sta nell'elenco di chi l'ha messo. Sotto ogni post ci sono i commenti, e ognuno cancella i propri post e i propri commenti. Il master modera dalla console. Vedi «Garden» qui sotto |
| BangMe! | 10 E$ | «Trasferire denaro tra due Agent con l'App installata.» I soldi sono quelli della scheda e la strada è quella della Banca — addebito diretto, accredito sulla busta, la stessa funzione. Cambia il gesto: tre passi, a chi (dalla rubrica), quanto (importi pronti), conferma |
| HusTool | 20 E$ | «Voglio il cash»: mezz'ora, dieci eurodollari, un 1d10. Con **1** va male e non prendi niente; con **10** finisce ma ci sono guai e il master tira sulla tabella degli incontri. I soldi si accreditano davvero, il tempo avanza se a premere è un GM. Le **tre offerte** vengono da un elenco chiuso (`HUSTOOL_LAVORETTI`) e sono **titoli e basta**: ognuna dura, paga e si tira allo stesso modo. Cambiano quando ne prendi una (`offerteHustool()` col giro di `giroHustool()`: l'id dell'ultimo lavoretto, perché lo storico si ferma a `HUSTOOL_STORICO` e il suo conto prima bloccava le offerte al sessantesimo), non a ogni ridisegno. Lo storico taglia i più vecchi ma **non i guai aperti** (`aggiungiHustool()`): restano finché il master non li segna «Fatto». L'esito dell'ultimo si legge nell'App, e i guai arrivano al master (vedi «La console non è un Agent») |
| Roach Race | 20 E$ | Una corsa di scarafaggi su cui punta il tavolo. Chi apre la corsa dà un minuto a tutti per scegliere, poi i sei corrono. Ogni scarafaggio ha almeno quattro puntate dalla rete, e si vedono solo i conti, non i nomi. Vedi «Roach Race» qui sotto |
| WatchBox | 50 E$ | Cinque minuti per mappare la stanza, poi l'Agent resta lì e suona. Due limiti veri: **non funziona con un Agent Interno** — va lasciato in mezzo alla stanza — e si elude con **Furtività VD 13**. A suonare lo fa il master dalla console: l'allarme finisce nel registro della stanza e il telefono squilla. La piantina a griglia è disegno (`aria-hidden`): l'ultimo allarme accende una cella scelta dal suo id, non dice dove è entrato qualcuno |
| Brainwasher | 50 E$/mese | Il canone si paga davvero: `mensile: true` in `APP_ACQUISTABILI`, e `rinnovaAbbonamenti()` lo riscuote insieme all'affitto finché l'App è **installata**. Senza soldi l'abbonamento decade e l'App si disinstalla; reinstallarla paga il mese. Un'ora al giorno per una settimana, poi 1d10: **pari**, la terapia dura un giorno di meno; **dispari**, uno di più. Il conto è di **giorni di mondo**: due sessioni nello stesso giorno non contano due volte, altrimenti il ciclo di una settimana si chiude in tre secondi |
| Elflines Elftracker | 50 E$ | L'elfo di Elflines Online fatto con le regole dei manuali R. Talsorian: nove STAT, ventidue abilità, Rango da 0 a 10, titolo, punti ferita, oro, armeria, abbonamento e la Pietra incantata di «Magic Returns». Il modulo non ci tira niente sopra: è la scheda, non un secondo personaggio. Vedi «Elflines Online» qui sotto |
| Big IAAA | 100 E$ | Porta il bonus ad Archivistica da +2 a +3, con un ActiveEffect vero. E manda i dati alla Ziggurat: sta nel manuale, sta nella schermata, **e non si può spegnere**. Il registro «dati inviati» (`telemetriaIaaa()`) è fatto solo di cose che l'Agent ha davvero — le ricerche di Alex, quanti contatti, quante mail uscite, quanti post su Garden, il GPS — e non inventa traffico |

**Le App vuote restano fedeli al manuale.** HusTool *è* un tasto che dà
dieci eurodollari, Big IAAA *è* un +1 passivo. Quello che le riempie sono
dati che il modulo ha già e testi di contorno da elenchi chiusi — mai una
regola nuova: niente tetti di lavoretti, niente modificatori, niente
«dati biometrici» che il manuale non dice. È la lezione della prima
versione di Elflines e del QG, buttate perché inventate.

**BabelChat non c'è**, ed è deliberato: è l'App Messaggi, che l'Agent ha già
di serie. Aggiungerla sarebbe stata una seconda icona per la stessa cosa —
lo stesso errore che Contatti e Telefono facevano prima.

Tre cose da sapere prima di toccarle:

- **Il `+1` di Big IAAA è una differenza, non un totale.** Il +2 di serie ce
  l'ha già chi ha un Agent in mano, e non lo mette questo modulo: sommare 3
  sull'effetto vorrebbe dire +5 al tavolo. La chiave è `bonuses.librarySearch`,
  verificata contro i sorgenti del sistema come le altre.
- **`traffico()` torna le voci grezze**, senza `uscente`: lo calcola chi le
  usa. `conversazioni()` lo fa per gli SMS, `_contestoZpost()` per la posta —
  chi se lo dimentica trova la casella «inviate» sempre vuota.
- **Un post di Garden si firma con l'handle**, non col nome della scheda:
  su una bacheca pubblica ci va il nome di strada. E si firma, punto — chi
  vuole restare coperto non pubblica.

### Elflines Online

La prima versione era **inventata**: stirpi, classi, sei attributi, livello
da 1 a 60. Di vero c'era solo il prezzo. Adesso segue i manuali, che sono
gratuiti sul sito di R. Talsorian (pagina dei download, sezione Elflines):

| manuale | cosa ne viene |
|---|---|
| Elflines Online (core) | la creazione, le abilità, i Ranghi, i titoli, l'armeria, la morte, l'abbonamento |
| Expansion Pack 1 | i personaggi pronti, su cui si provano i conti |
| Daeric Sylar's Guide | i 26 luoghi del mondo, da Elfhold a Heart of Miasma: l'«ultimo campo» si sceglie da lì |
| Magic Returns | la Pietra incantata e i quaranta incantesimi |
| World Map, The TCG | niente: la mappa è un'immagine, il gioco di carte è un altro gioco |

**I PDF e il testo estratto non stanno nel repository**, e non ci devono
finire: sono marcati col nome di chi li ha scaricati.

Le regole, e dove stanno nel codice (`ELO_*` in `elflines.js`):

- **Creazione** come un personaggio di Cyberpunk RED senza Ruolo: 50 punti
  su nove STAT (niente FORTUNA), ognuna fra 3 e 8, e **vanno spesi tutti**;
  60 punti abilità, nessuna sopra 6, le ×2 costano doppio, l'Elfico parte
  da 4 gratis. Si possono lasciare punti abilità: il Wayfarer di Expansion
  Pack 1 ne spende 58. 200 gp per l'armeria, e quello che avanza resta.
  `eloValidaCreazione()` è l'unico posto dove stanno queste regole: la usano
  il contatore dal vivo e il salvataggio.
- **Magia** (INT, ×1) si prende alla creazione solo comprando una Pietra,
  10 eb dal portafogli vero. Dopo, si alza salendo di Rango solo se l'elfo
  è sintonizzato.
- **Rango** da 0 a 10, e non si scrive: è il numero di `progressi`. Ai
  Ranghi 1–3 si alza una STAT di uno; dal 4 al 10 o una ×2 di due, o due
  abilità normali diverse di due ciascuna. Niente va oltre 10. `eloSali()`
  rifiuta tutto il resto, e tornare indietro toglie l'ultimo progresso —
  per questo STAT e abilità della creazione e i progressi stanno separati.
- **Titolo** al Rango 3: la STAT alzata più volte nei primi tre Ranghi.
  Tre STAT diverse fanno Wayfarer. Prima del 3 c'è solo «punta a». I nomi
  dei titoli sono inglesi e non si traducono.
- **Punti ferita** come in Cyberpunk RED: 10 + 5 × (CORPO+VOLONTÀ)/2
  arrotondato in su; ferito grave a metà, Tiro contro la Morte = CORPO.
- **Morte**: si rinasce all'ultimo campo e si pagano 2000 gp di tassa.
  Chi non li ha resta malato (MOVIMENTO 1) finché non paga.
- **Oro**: 1 eb = 100 gp, comprato con soldi veri dalla Banca. Un account
  al Rango 10 vale 500 eb: la scheda lo dice, la vendita la fa il tavolo.
- **Abbonamento**: 20 eb al mese, **compreso dal vitto Generico in su**
  (`eloAbbonamentoIncluso()`, confronta col costo del vitto generico, così
  regge anche le voci homebrew). Altrimenti lo riscuote
  `rinnovaAbbonamenti()` insieme all'affitto; senza soldi si sospende e
  arriva un avviso.
- **La Pietra**: sintonizzarsi consuma una pietra e dà tre incantesimi a
  caso (moneta più d20 sui quaranta). Potenziare e far evolvere ne
  consumano una a testa. La Breccia ne dà una a settimana di gioco
  (`settimanaDiGioco()`). Il nome della pietra sono le sillabe in elfico
  antico, in ordine alfabetico **inverso del nome inglese** — l'esempio del
  manuale, Zazzowavifizz, sta in `verifica-elflines.cjs`. I nomi degli
  incantesimi sono tradotti; l'ordine resta quello inglese, altrimenti la
  stessa pietra avrebbe due nomi.

Gli incantesimi **non si lanciano dall'App**: il tiro è INT + Magia + 1d10
contro il VD della portata, col costo in PF, e lo fa il tavolo. È la stessa
scelta del tempo morto.

**Un account della prima versione non si converte.** Non c'è un modo
onesto di ricavare nove STAT da sei attributi che il gioco non ha:
`statoElflines()` lo riconosce (`versione !== 2`), la scheda dice «account
da rifare», e la creazione riparte col nome e la gilda già scritti.

I nomi italiani delle abilità sono una traduzione del modulo, non quella
di babele — nelle tabelle del sistema queste abilità accorpate non ci sono.

### ZPost

La posta aveva l'archivio e il modulo, e nient'altro: una mail arrivava
senza suono, senza notifica, senza striscia e senza pallino, e chi non
apriva ZPost di sua iniziativa non la vedeva mai. Adesso arriva come un
messaggio — `avvisaDestinatario()` ha il suo `case`, il quadro e la
striscia la mostrano con l'oggetto, l'icona porta il numero delle nuove — e
toccarla apre **quella mail**, non la casella (`data-email`, letto da
`_onApriApp()` e `_onBannerApri()`).

**Il non letto è per mail, non per filo.** La posta non ha fili, e aprire
la casella non vuol dire aver letto tutto: il segno sta in `zpostLette`, un
elenco di `idVoce`, e non nella mappa `letti` dei messaggi.

**Scrivere ha una schermata sua** (`stato.zpostScrivi`): in fondo
all'elenco c'era un modulo sempre aperto, lo stesso errore che i Messaggi
avevano già tolto. Il destinatario si sceglie dalla rubrica — una tendina
che riempie il campo del numero senza ridisegnare, ascoltata in
`_onRender` perché le azioni di ApplicationV2 sono clic — o si scrive.

**Rispondere non scrive il numero da nessuna parte.** Prima il tasto
metteva il numero del mittente nel campo del modulo, e con un mittente
coperto era l'unico punto dell'Agent dove la copertura cadeva. Il numero
adesso sta in `stato.zpostA`, che non si rende: sullo schermo c'è «A: ???».
L'oggetto prende «Re: » una volta sola (`oggettoRisposta()`), e «Inoltra»
porta il testo con un'intestazione che dice da chi veniva — `???` se era
coperto.

«Cancella» toglie la mail dalla propria scheda (`cancellaMail()`), come una
chat: la copia dell'altro resta.

### Garden

**Ha la forma di un social vero**, e non è un dettaglio: una bacheca a
pannelli con un modulo sempre aperto sopra non si legge come un feed. Il
feed è una colonna da bordo a bordo — avatar a sinistra, nome in grassetto
e `@handle` tenue sulla stessa riga, il testo, la barra delle azioni con le
cifre accanto alle icone — con due linguette in cima, «Per te» e «I tuoi
post» (`stato.gardenFeed`). Si scrive dal tasto tondo che galleggia in
basso a destra, in una schermata sua (`stato.gardenScrivi`) col contatore
dei 280 caratteri (`GARDEN_CARATTERI`). Il post si apre toccandone il
testo (`stato.gardenPost`): sopra il post grande con la data e i conti,
sotto le risposte «in risposta a @…», in fondo il campo per rispondere.

L'`@handle` è il nome di strada scritto come un handle (`handleSocial()`),
**non il numero**: su Garden il numero non compare da nessuna parte. Il
colore dell'avatar nasce dal nome (`tintaAvatar()`), così lo stesso autore
ha sempre lo stesso tondo.

Il contatore si aggiorna scrivendo sul DOM, non ridisegnando: un campo con
`data-conta-caratteri="<chiave>"`, il suo anello `data-contatore`, e i
tasti `data-serve-testo` che restano spenti finché il campo è vuoto. Lo
stesso aggancio serve a Patch Pro.

Ogni cambiamento della bacheca — pubblicare, commentare, cancellare, il
cuore — è **un ordine** (`{ azione, id, ... }`) e passa da una funzione
pura sola, `opGarden(voci, ordine)`, che torna le voci nuove o `null` se non
cambia niente. La chiamano solo due mani, perché `gardenPatch` è
un'impostazione di mondo: il postino, dentro `consegna()`, per le buste dei
giocatori (`mandaGarden()` → busta di servizio con `garden: ordine`), e il
master direttamente dalla console (`eseguiGarden()`).

**I permessi stanno in `opGarden()`, non nei tasti**, perché alla busta si
arriva anche da macro. Un giocatore cancella solo quello che porta il suo
numero — post o commento. Il master (`master: true`) cancella tutto, e
`consegna()` lo concede solo a una busta scritta da un GM: il numero di un
ordine è sempre quello di chi ha mandato la busta (`f.da`), non quello
scritto dentro. Cancellare un post si porta via anche i suoi commenti.

**Ogni ordine è idempotente.** Una busta in giacenza può passare due volte
— dall'hook e da `consegnaArretrati()` — quindi il cuore porta lo stato
voluto (`acceso: true|false`) e non «inverti», e un commento o un post con
un id già presente non si raddoppia. Prima il cuore era un «inverti»
eseguito nell'hook: una busta rimasta in giacenza non lo applicava mai, e
una applicata due volte lo toglieva. Le buste vecchie con `gardenCuore` le
traduce `consegna()`.

Un commento ha la stessa forma di un post, senza cuori: `{ id, autore,
numero, testo, quando, mondo, master }`, al massimo
`GARDEN_COMMENTI_MASSIMO` (40) per post, poi cadono i più vecchi. Il campo
per commentare si apre un post alla volta (`stato.gardenCommenta`).

Il master pubblica e commenta **con la firma che sceglie** — di serie il
nome del PNG scelto, altrimenti «Redazione Garden» — perché su una
bacheca pubblica parla un PNG, non «il master». La voce porta `master:
true`: nella console compare la targhetta «tuo», nell'Agent niente, così
nessun giocatore sa quale PNG è il master.

**Un commento avvisa l'autore del post**, col suono e una riga nel quadro
(`avvisaAutoreGarden()`, chiamata dopo un `commenta` riuscito). Non suona a
chi commenta il proprio post, e non c'è avviso sui post del master: un
PNG non ha un telefono da far suonare.

### Roach Race

Era un tiro di dadi con una carta in chat per partita, e il tavolo ne
veniva sommerso. Adesso è una **corsa di cavalli con gli scarafaggi**, e in
chat non va niente.

Chiunque abbia l'App apre una corsa (`roachApri`): parte un minuto
(`ROACH_ATTESA`) in cui chi ha l'App sceglie su chi puntare, e può
cambiare idea fino al via. Ai giocatori arriva una notifica col suono — il
GM no, non punta. Al via corrono sei scarafaggi scelti fra dodici
(`ROACH_STALLA`, nomi propri: non si traducono), e chi arriva primo fa
vincere chi l'ha scelto. Non si punta denaro: si contano corse e vittorie.

**La rete riempie la corsa.** Ogni scarafaggio ha da quattro a dodici
puntate che non vengono dal tavolo (`ROACH_RETE_MIN`, `ROACH_RETE_MAX`): le
prime quattro ci sono dall'apertura, le altre arrivano **durante il minuto
d'attesa**, ognuna al suo istante (`entra`, una frazione dell'attesa). Una
corsa che si riempie mentre la guardi sembra viva; una che parte già piena
sembra un numero scritto.

**Sullo schermo ci sono solo i conti**, mai i nomi: «7 persone hanno puntato
su questo», e un segno sullo scarafaggio che hai scelto tu. I nomi accanto
alle corsie erano rumore — e fra giocatori e rete facevano capire subito chi
era vero. `contaPuntateRoach(corsa, puntate, ora)` somma la rete già entrata
e le puntate del tavolo; il timer la richiama cinque volte al secondo e
scrive i numeri sul DOM (`data-roach-quanti`, `data-roach-tot`). Al via la
rete smette di crescere: `trascorso` è tagliato a 1.

**La corsa si decide tutta dal seme.** `pistaRoach(seme)` ne ricava la
stalla, la rete, la gara passo per passo e l'ordine d'arrivo, e ogni client
la ricalcola da sé: nessuno trasmette la gara, e non c'è un client arbitro
che chiudendo il browser a metà lascerebbe la corsa appesa. Il prezzo è che
chi apre la console può calcolare il vincitore prima del via — è la stessa
privacy da tavolo della copertura.

Dove stanno le cose:

| cosa | dove |
|---|---|
| corse aperte e puntate | impostazione di mondo `roachCorse`, le ultime sei |
| come ci arrivano | busta `TIPO.ROACH`, sussurrata a **tutti**, depositata dal postino (`depositaRoach()`) |
| senza GM | `corseRoach()` legge l'archivio più le buste in giro, come `traffico()` |
| statistiche | flag `roachrace`, scritto dal client di chi gioca la prima volta che vede la corsa finita |

Una puntata conta se è partita prima del via, con `ROACH_TOLLERANZA` (tre
secondi) per gli orologi dei client che non sono allineati. Se due aprono
una corsa nello stesso istante, si mostra la **prima** aperta: le puntate
non si dividono su due piste.

Il conto alla rovescia e le corsie si muovono scrivendo sul DOM
(`_avviaRoach()`, cinque volte al secondo), non ridisegnando; il ridisegno
c'è solo quando cambia la fase — al via e all'arrivo. È lo stesso schema
degli orologi, e l'intervallo va fermato alla chiusura.

`verifica-roach.cjs` prova le funzioni pure: stesso seme stessa corsa, la
gara che finisce sempre fra 10 e 60 secondi, almeno quattro puntate per
scarafaggio dall'apertura, la rete che cresce durante l'attesa e si ferma al
via, le puntate tardive scartate.

WatchBox e Brainwasher lasciano uno stato sulla scheda e quindi stanno in
`_contestoStati()` della console, con il tasto per spegnerli. Big IAAA c'è
anche lui ma **senza tasto**: è l'App comprata, come Ziggurat.

### Le App che il manuale non ha

Vengono dal prototipo, non dal DLC. Non sono state inventate dal niente: per
una le regole ci sono già, per le altre c'era dove appoggiarsi.

**Netwatch Sentinel** (500 E$) è il giro dell'hacking del DLC visto dalla
parte di chi lo subisce. Il manuale dice tutto: si hackera un Agent con un
**Breacher** entro 20 metri e linea di vista, prova di Elettronica e
Sicurezza contro VD **17 / 21 / 24** secondo la qualità del dispositivo —
**15 / 17 / 21** se l'Agent ce l'hai in mano — e chi sospetta tira lui,
contro il risultato dell'hacker. Sentinel mostra quei due VD, tira la
controscansione (Elettronica e Sicurezza vera, STAT + abilità) e mette il
totale in chat: quel numero il modulo non può confrontarlo da solo, perché
il tiro dell'hacker lo sa il master.

I **nodi** non sono un elenco inventato: sono le cose dell'Agent che parlano
davvero verso fuori, e ognuna ci sta per una ragione scritta. L'Agent stesso
è esposto quanto dice il suo VD, ma **se è interno non lo è affatto** — il
Breacher non lo raggiunge, lo dice il manuale. Il GPS acceso manda fuori la
posizione. Big IAAA trasmette in continuazione e non si può spegnere.
WatchBox tiene dei sensori accesi in una stanza. Chi aggiunge un'App che
parla verso l'esterno la aggiunga lì.

Il **riavvio** sono i cinque minuti del manuale: il Breacher si stacca, ogni
comando installato sparisce, e non scopri chi era. Non tocca la scheda —
quello che pulisce sta nella finzione.

**Ziggurat Patch Pro** (100 E$) è lo studio dietro Garden, e non tiene un
archivio suo: le bozze stanno in un flag, tutto il resto lo legge dalla
bacheca filtrando sul proprio numero. Pubblicare una bozza è pubblicare su
Garden — stessa busta, stesso postino. Gli iscritti del prototipo non ci
sono: al loro posto ci sono **quattro numeri veri** — post, cuori, risposte
ricevute, coinvolgimento per post — e un grafico della settimana a due
serie impilate, i propri post e le risposte arrivate, con la colonna più
alta come scala (all'85%, perché sopra ci sta la sua cifra). Le risposte
che contano sono quelle degli altri: rispondersi da soli non è pubblico.

Quattro linguette, con le stesse forme di Garden:

| linguetta | cosa c'è |
|---|---|
| bozze | l'editor col contatore — salva in bozza o pubblica subito — e le bozze, che si riprendono nell'editor (`stato.patchBozza`), si cancellano o si pubblicano |
| pubblicati | i propri post con cuori e risposte |
| migliori | la classifica per cuori più risposte, con la barra relativa al primo |
| risposte | le risposte ricevute, dalla più recente, con il post a cui rispondono |

Tutto quello che è un post si apre **in Garden** (`patchApriGarden`, che
entra in Garden con `gardenPost` già impostato): la conversazione sta lì,
e una seconda schermata del post qui sarebbe stata una seconda copia.

**Braindance Player** (100 E$, Zetatech) è il riproduttore di shard. Il
manuale non gli dà una scheda, ma una regola sui BD ce l'ha, ed è l'unica che
serve: chi si mette in testa una registrazione grezza tira **Resistere a
Torture/Droghe**. Da lì viene tutto il resto.

Uno shard **non è un dato del telefono**: è la quarta impostazione di mondo,
`bdArchivio`, e ci scrive solo il master dalla console. La ragione è la stessa
del casellario NCPD — cosa c'è dentro una registrazione non lo decide chi la
guarda. Una voce va «a chiunque» (`a: "*"`, la stessa forma di `corp: "*"`)
oppure a un numero solo, e la libreria dell'App è l'archivio filtrato su
quello.

Il genere — legale, grezza, illegale — fa tre cose: la tinta della riga,
l'avviso sotto il lettore e la **soglia di serie della prova**. Il campo VD
sulla voce vince se il master l'ha scritto, e a zero vale quella del genere:
un BD nero aggiunto di fretta chiede comunque il tiro. `vdBd()` è il posto
unico dove sta questa regola.

Riprodurre fa tre cose in fila: l'orologio del mondo avanza della durata **se
a premere è un GM** (la solita regola di 4Tify e HusTool), si tira se c'è una
soglia, e la carta in chat dice cosa hai visto. Il tiro non decide niente da
solo — mette il totale accanto al VD, come la controscansione di Sentinel.

**I cinque filtri sensoriali sono etichette, non meccaniche.** È la stessa
scelta del tempo morto, e per la stessa ragione: quanto pesi sentire il
dolore di chi ha registrato è una cosa che il manuale non quantifica, e
inventare un modificatore qui voleva dire scriverlo al posto del master. I
filtri stanno sul flag, finiscono nella carta in chat, e a quel punto è il
tavolo a decidere. Nell'App non c'è **nessun** tasto di scrittura, e i tre
tasti del prototipo cambiano shard: dentro una registrazione non c'è niente
da mandare avanti.

L'onda del lettore nasce dall'identificativo dello shard (`ondaBd()`): la
stessa registrazione ha sempre la stessa forma. Un'onda casuale che cambia a
ogni ridisegno si nota, ed è la stessa ragione per cui il seriale nasce
dall'id dell'attore.

### Corp Link

Il portale dipendenti, e una delle App che il manuale non ha: viene dal
prototipo. Sta in `APP_ACQUISTABILI` come tutte le altre, perché la regola
del tavolo è che di serie ci sono undici App e il resto si scarica — ma è
l'unica con `soloMaster: true`.

**Corp Link si governa tutta dalla console, e nell'App non c'è un solo tasto
di scrittura.** È la stessa regola del casellario NCPD, per la stessa
ragione: da un telefono non ti dai un badge di Arasaka, come non ti metti
nella lista della polizia. Tre cose che il giocatore non fa:

| cosa | chi |
|---|---|
| scaricare l'App | il master (`soloMaster`: niente tasto nello Store, e `_onCompraApp` rifiuta comunque) |
| scegliere la Corporazione e il livello | il master, dalla scheda badge della console |
| scrivere avvisi, accessi, incarichi | il master, nell'archivio aziendale |

Senza badge l'App non è vuota: dice che non risulti dipendente di nessuno, e
al master dice dove si assegna.

**L'App si chiama come la Corporazione.** Sul telefono di un dipendente
Arasaka l'icona dice «Arasaka» e la testata pure — `nomeAppPer()` è il posto
unico dove sta questa regola, e ci passano griglia e testata. In vetrina
resta «Corp Link»: lì stai guardando cosa scarichi, non cosa hai.

Le dieci Corporazioni del manuale stanno in `CORPORAZIONI`, e il master può
scriverne una sua con nome e colore. `statoCorp()` risolve i due casi e
nessun chiamante deve sapere quale ha in mano — la stessa regola di alloggi
e vitti. Nomi propri e cifre stanno in chiaro nella tabella perché non si
traducono; quello che è una frase — settore, uffici, note, quartier generale
— passa da una chiave di lingua, altrimenti un tavolo inglese si ritrova
«SICUREZZA CORPORATIVA» sullo schermo.

**Le quattro linguette:**

| linguetta | da dove viene |
|---|---|
| bacheca | le voci `avviso` dell'archivio aziendale |
| accessi | le voci `accesso`, ognuna con la sua soglia; aperto se il badge ci arriva |
| incarichi | le voci `incarico`, con la loro paga |
| benefit | **non è archiviato**: casa corporativa, abbonamento Trauma Team, livello del badge |

I benefit restano derivati di proposito: quei tre dati stanno già da qualche
parte, e una lista scritta a mano sarebbe stata una seconda verità.

Gli accessi hanno un ripiego: **finché il master non ne ha scritto nessuno
valgono le cinque aree di serie** (`AREE_CORP`). Un'App che si apre vuota non
dice cos'è, e un master che deve scrivere cinque righe prima di far vedere
qualcosa non la usa.

L'archivio è il **terzo archivio condiviso** dopo il casellario NCPD e il
Database Urbano, ed è uno solo per tutti e tre i generi (`corpArchivio`,
campo `tipo`): tre impostazioni separate volevano dire tre volte lo stesso
codice. `livello` lo legge solo un accesso e `importo` solo un incarico —
una chiave in più su una voce che non la usa costa meno di tre archivi da
tenere allineati. Una voce con `corp: "*"` vale per tutte le Corporazioni.

Il **badge sospeso** non apre più niente: è il senso di sospenderlo, e lo fa
l'azienda — che al tavolo è il master.

L'App è l'unica che prende la tinta della testata da un **dato** e non dal
foglio di stile: `--corp-tinta` porta il colore della Corporazione, e di
serie ricade sulla tinta dell'App — un badge senza colore sarebbe stato un
badge grigio, che non è un badge.

### L'arena

Il gladiatore è un **attore del mondo**, non dei campi nell'Agent: il flag
`gladiatore` tiene il suo id e basta. I conti del Pacchetto Completo — 62
punti STAT, 86 di Abilità, 2.550 E$ — li fa la scheda del sistema, che è già
capace; l'App non li valida e non deve.

`risolviDuello()` gira per round: iniziativa su REF, poi ognuno tira REF
contro la REF dell'altro, e chi passa fa danno meno l'armatura. Si ferma
quando uno arriva a zero, o dopo `ARENA_ROUND_MASSIMI` (20) — due gladiatori
corazzati e sfortunati girerebbero all'infinito.

**Non è il combattimento di Cyberpunk RED, ed è deliberato.** Armi e abilità
vere stanno sulla scheda in posti che il sistema decide in codice, e leggerle
a tentativi sarebbe un modo elaborato di sbagliare. `trovaNumero()` prova
qualche percorso per ferite e SP e poi ripiega su 40 e 11. Il danno è
l'impostazione `dannoArena` (di serie `2d6`): è la taratura dello scontro,
non l'arma del gladiatore. Chi vuole il combattimento vero fa combattere i
due al tavolo e usa la console.

**L'amichevole non brucia niente.** La posta è un accordo scritto nella
sfida: l'App la annuncia in chat e la applica il master — non muove né soldi
né oggetti, per la stessa ragione per cui non c'è un `FilePicker`.

Un Agent distrutto non fa più niente. Il GM lo rimette in funzione gratis, il
giocatore ne compra uno nuovo al prezzo dell'impostazione: le App comprate si
riscaricano da sole.

## Prestazioni

Il catalogo della Vetrina indicizza tutti i compendi di oggetti e resta in
memoria per la sessione (`CATALOGO`). Sessanta compendi richiedono qualche
secondo: con `precaricaVetrina` accesa li legge in sottofondo dopo l'avvio,
e se la Vetrina si apre prima mostra a che punto è invece di bloccare la
finestra (vedi «La Vetrina»). `api.svuotaCatalogo()` lo ricostruisce.

**Con i Compendi Extra attivi** (`cprx-compendi`) i compendi del sistema
restano fuori: quel modulo rifà in italiano tutti gli oggetti — il Manuale Base
nei `cprx-base-*`, i DLC per categoria — e tenerli tutti e due voleva dire
ogni pistola due o tre volte in vetrina. La regola sta in
`rifattoDaiCompendiExtra()`, e l'impostazione `compendiNegozio`, se scritta,
vince sempre.

**I ridisegni da fuori si raccolgono** (trappola 41): quattro hook per una
busta fanno un ridisegno solo, sia dell'Agent sia della console. E la
console non si ridisegna quando su una scheda cambiano solo cose che lei
non mostra — i segni di «già visto», lo sfondo (`SOLO_TELEFONO` in
`agent.js`). Chi aggiunge alla console una cosa che legge una di quelle
chiavi la toglie da lì.

**L'archivio della posta viaggia una voce per volta.** Fino alla 0.19.2 era
un elenco dentro un flag (`filo`), e Foundry un elenco cambiato lo rimanda
tutto: con 300 voci erano circa 90 KB per scheda, due schede per messaggio,
a ogni client collegato — un megabyte e mezzo dal server per ogni messaggio
con sette persone al tavolo. Adesso è un oggetto (`posta`) con una chiave
per voce, e un messaggio nuovo è un aggiornamento da trecento byte più,
ad archivio pieno, una riga `-=` per la voce che cade.

Le regole, tutte in `archivio.js`:

- **si legge solo con `filo(attore)`**, che torna l'elenco in ordine di
  tempo e capisce tutte e due le forme (`vociFilo()`). Mai `getFlag("posta")`
  per mostrare qualcosa: l'ordine delle chiavi non è quello del tempo;
- **si scrive solo con `archivia()` e `togliDalFilo()`**, che passano dalla
  coda `filo:<id>`. Un `setFlag(MODULO, "posta", …)` con un oggetto intero
  **non toglie** le chiavi vecchie — Foundry fonde gli oggetti — quindi non
  si usa;
- la chiave è l'`idVoce` ripulito di tutto quello che non è lettera, cifra,
  `-` o `_` (`chiaveVoce()`): un punto la farebbe leggere come un percorso;
- **la forma vecchia si converte da sola**: il postino lo fa all'avvio su
  tutte le schede (`migraFilo()`), e chiunque scriva l'archivio di una
  scheda non ancora convertita la converte prima, in un aggiornamento solo
  che toglie `filo` e scrive `posta`;
- **nel file del backup l'archivio resta l'elenco `filo`**: `datiBackup()`
  lo ricava dalla forma che c'è, e `importaAgent()` lo rimette come
  `posta`. Un file esportato prima si importa dopo, e viceversa.

Dove i conti erano a mano, ora li fa `cambiPerArchiviare()`, pura: cosa
mandare per aggiungere una voce e togliere le più vecchie, o `null` se la
voce c'è già o è lei quella di troppo. La provano `verifica-backup.cjs` e,
con una scheda finta che aggiorna come Foundry, `verifica-code.cjs`.

## Limiti noti

- **Le protezioni del backup non fermano chi bara.** Un giocatore si scrive
  i flag della propria scheda con una macro, import o non import: vedi
  «Esportare e importare».
- **L'acquisto non è atomico.** Scalare i soldi e creare l'oggetto sono due
  operazioni: se la seconda fallisce i soldi tornano indietro, ma un crollo nel
  mezzo esatto li perde. Foundry non ha transazioni.
- Le note hanno una formattazione a segni, non un editor: niente immagini,
  link o tabelle. ProseMirror triplicava il codice.
- Le App sono definite nel codice (`APP_ACQUISTABILI`), non in un compendio.
  Aggiungerne una è una voce nell'oggetto più due chiavi nei file di lingua.
- **Le buste, finché esistono, arrivano a tutti i client.** Foundry filtra
  solo la resa, non la trasmissione. Vivono un istante, ma in quell'istante
  chi ha la console aperta le vede. Vale lo stesso per il numero coperto e per
  il `filo` archiviato: è privacy da tavolo, non da rete.
- **Senza un GM collegato la posta non si archivia.** Funziona lo stesso — la
  giacenza si legge insieme al filo — ma finché non entra un GM le buste
  restano nel mondo, invisibili, e non c'è nessuno che le cancelli.
- **Si può scrivere solo a numeri che esistono.** Il destinatario deve essere
  un attore del mondo con un numero assegnato oppure uno dei PNG del master
  (vedi «I PNG del master»). A un numero che non è di nessuno la posta non
  arriva: «numero inesistente».
- **Le voci vecchie cadono.** Oltre `limiteFilo` (300 di serie) l'archivio
  taglia le più vecchie: non è un registro perpetuo.
- **Le carte in chat si dipingono da sole.** `.cprx-carta` non eredita fondo
  e colore del testo: fuori dalla finestra dell'Agent li decide il tema di
  Foundry, e in scuro finiva testo scuro su fondo scuro.
- **I due caratteri del tema `acido` arrivano da Google Fonts.** Sono l'unica
  cosa che il modulo chiama dalla rete, con un `@import` in cima ad
  `styles/01-base.css`. Senza internet le pile di ripiego reggono: cambia il
  carattere, non l'impaginazione. Togliere quella riga è una modifica
  legittima, ed è il motivo per cui il progetto non dipende da quei font per
  nessuna misura.
- **La copertura è sull'interfaccia, non sui dati.** Il numero vero resta
  nella voce archiviata e la voce sta sulla scheda di chi la riceve: chi apre
  la console lo trova, GM o no. `gmVedeCoperti` cambia solo cosa mostra
  l'Agent.

## Come estendere

- **Nuova app con elenco** (tipo contatti o note): una voce in `APP` (`comune.js`) con i suoi
  `campi`. Elenco, modulo, salvataggio e cancellazione sono generici. I tipi
  di campo sono `text`, `number`, `textarea`, `select` e `check`; un campo con
  `numero: true` viene normalizzato al salvataggio; con `contattabile` la voce
  prende i tasti chiama e scrivi nell'elenco.
- **Identità di una nuova App:** un blocco `.cprx-agent .agent-scocca.app-<chiave>`
  in `styles/06-app.css` con `--app-tinta`, `--app-su-tinta` e `--app-marchio`, più
  la chiave nell'elenco delle App di marca che ridefiniscono `--agent-accento`.
  Senza quel blocco l'App segue il tema, che per un'App di sistema è giusto.
- **Nuova app acquistabile:** una voce in `APP_ACQUISTABILI` (`comune.js`) con nome,
  produttore, prezzo, disponibilità, icona e chiave di descrizione. Se le dai
  anche `vista: "nome"`, servono quattro cose in più: un file
  `scripts/finestra/nome.js` con `_contestoNome()` in `metodi` e i gestori in
  `azioni`, la sua riga in `VISTE` (`finestra.js`), la riga corrispondente
  nello `switch` di `_prepareContext`, e un parziale
  `templates/agent/nome.hbs` col blocco `{{#if vistaNome}}`, chiamato dalla
  scocca e messo in `PARZIALI`. E una voce nel giro (`test/banco/giro.mjs`).
  Senza `vista` l'App mostra solo la sua scheda.
- **Nuovo tipo di traffico:** una voce in `TIPO` (`comune.js`), e la decisione se sta in
  `TIPI_DA_ARCHIVIARE` (resta nel filo) o se è un ordine di servizio che si
  consuma. Poi un `case` in `cartaChat()` (`carte.js`) e la lettura in chi lo consuma. Se
  deve toccare la scheda di un altro, passa da `applica: { su, flag, valore }`
  invece di scrivere direttamente — e il flag va aggiunto a `remotoAmmesso()`,
  che ricostruisce valore ed effetto dalle regole dell'App invece di
  fidarsi della busta. Vedi «Una busta non è una prova».
- **Nuovo tema:** un blocco di variabili in `styles/01-base.css` sotto `.tema-<nome>`,
  una voce in `TEMI` (`comune.js`), una regola `.macchia-<nome>` per il colore nelle
  impostazioni. Le variabili sono otto piu' due: `--agent-secondo` e
  `--agent-critico` servono al quadro della home e stanno di serie nel
  blocco base, quindi un tema le ridefinisce solo se ha motivo. `acido` e'
  l'unico che si porta dietro anche la propria tipografia.
- **Una funzione nuova usata da un altro pezzo:** `export` davanti, e
  l'`import` nel pezzo che la usa. Un export dimenticato lo trova
  `verifica-moduli.mjs`, un import dimenticato `verifica-import.cjs`.

## Verifiche prima di consegnare una modifica

```bash
npm install          # una volta: Handlebars, ESLint, caratteri, Font Awesome
for f in scripts/*.js; do node --input-type=module --check < "$f"; done
node verifica-moduli.mjs
node verifica-import.cjs
python3 -c "import json; [json.load(open(f)) for f in ['module.json','lang/it.json','lang/en.json']]"
node verifica.cjs
node verifica-tempo.cjs
node verifica-soldi.cjs
node verifica-roach.cjs
node verifica-garden.cjs
node verifica-elflines.cjs
node verifica-png.cjs
node verifica-qg.cjs
node verifica-note.cjs
node verifica-backup.cjs
node verifica-sessione.cjs
node verifica-dlc.cjs
node verifica-code.cjs
node verifica-compat.mjs
node test/banco/banco.mjs
```

`npm test` (`test/tutto.mjs`) fa tutto il giro in fila e si ferma alla
prima che fallisce, tranne gli screenshot del banco (`--solo-html`), che
dipendono da Playwright e dalla macchina. È in Node e non in bash perché
deve girare anche su Windows.

Il workflow parte **solo da `main`**, quando cambia `version` in
`module.json`. Fino alla 0.19.3 partiva anche dai rami `claude/**`, e
trentuno versioni sono uscite da un ramo che `main` non ha mai ricevuto: chi
lavorava su `main` lavorava su codice di quattro mesi prima senza saperlo.

Lo stesso `npm test` lo fa il workflow di release prima di pubblicare, con
`npm ci` e **la stessa Node del banco** (`22.23.5`, fissata nel workflow):
le ore passano da `toLocale*`, e una Node con altri dati ICU cambierebbe le
fotografie. Una versione che non passa non esce. Chi aggiunge un file di
prova lo aggiunge all'elenco in `test/tutto.mjs`, altrimenti il workflow non
lo lancia.

`verifica.cjs` compila il template e lo rende una volta per ogni vista: gli
errori di blocchi non chiusi (`{{#unless}}` chiuso con `{{/if}}`) non si vedono
altrimenti fino a runtime. Il suo helper `localize` segna anche le chiavi di
lingua dimenticate. Handlebars arriva da `npm install`; `HANDLEBARS=<percorso>`
punta a un'altra copia, per esempio quella dentro Foundry.

**Ogni caso si confronta con la sua fotografia** in `test/istantanee/`, e una
riga diversa fa fallire la prova. Uno spostamento giusto non cambia la resa;
una modifica voluta al template si accompagna a `node verifica.cjs
--fotografa` nello stesso commit, e la differenza si legge nel diff.

### Il banco di prova visivo

`verifica.cjs` prova i template con contesti scritti a mano: **non vede il
JavaScript** che i contesti li costruisce. Provato: spostare di un minuto
l'ora delle notifiche dentro `_contestoHome()` lo lascia passare.

`test/banco/banco.mjs` chiude quel buco. Fa girare il **vero** `agent.js`
dentro un Foundry finto (`test/banco/foundry-finto.mjs`), con un tavolo di
dati realistici (`test/banco/scene.mjs`: rubrica di otto voci, un filo con
chiamate perse e rifiutate, registro della banca, App comprate), chiede alla
finestra il contesto di ogni schermata principale e lo rende. Poi:

- confronta l'HTML con `test/visivo/<scena>.html` — copre il JavaScript, e
  non dipende dalla macchina;
- scatta lo screenshot a 400×720 e lo confronta pixel per pixel con
  `test/visivo/<scena>-<tema>.png` — copre il CSS. Tutte le scene in
  `notte`, tre (`SCENE_IN_OGNI_TEMA`) anche negli altri cinque temi.

Senza rete: i caratteri di Google arrivano da `@fontsource`, Font Awesome dal
suo pacchetto, e ogni altra richiesta viene bloccata. L'orologio è fermo
(`ADESSO` in `foundry-finto.mjs`), le animazioni sono spente.

**`package.json` dice `"type": "module"`, e non va tolto.** Foundry carica
`agent.js` come modulo ES, quindi in modo strict; senza quella riga Node lo
legge come CommonJS non strict, e un'assegnazione a una variabile mai
dichiarata — il genere di cosa che uno spostamento perde per strada —
passerebbe il banco e romperebbe Foundry al caricamento. Dentro le classi non
cambia niente (il corpo di una classe è sempre strict), fuori sì.

Limiti da sapere:

- **Il foglio di stile di Foundry non c'è**, né le sue regole di base sulla
  pagina (carattere, interlinea, `box-sizing`). Le guerre di specificità
  (trappole 4, 32, 36) si vedono solo dentro Foundry.
- **`_onRender` non gira.** Gli screenshot mostrano la resa prima che il JS
  della finestra la tocchi: il filo non è scorso in fondo, il cronometro è
  fermo, la classe del tema la mette il banco. Per scoprire una regressione
  va bene; come foto di come appare il telefono, no.
- **Gli screenshot di riferimento sono fatti su Linux** con il Chromium del
  container. Su Windows i caratteri si disegnano diversi: lì il confronto
  dei PNG va letto, non creduto. Quello dell'HTML regge fra sistemi diversi,
  ma ore e date passano da `toLocale*`, che dipende dai dati ICU di Node:
  una versione di Node diversa può cambiarne la spaziatura.
- **Playwright non è una dipendenza del progetto.** Per gli screenshot:
  `npm install --no-save playwright` e `npx playwright install chromium`
  (un'installazione globale non basta: `require` non la trova). Senza,
  il banco lo dice e `--solo-html` fa il controllo dell'HTML.

**Ogni voce della scena porta `mondo`.** È l'ora di gioco, ed è quella che
il telefono mostra: una voce senza esce con un trattino al posto dell'ora.
Il banco mette `dataZero` al 1970 e `worldTime` sull'ora del banco, così i
due tempi coincidono e `conOraDelMondo()` in `scene.mjs` ricava `mondo` da
`quando`. Chi aggiunge una sorgente con un altro nome per il tempo la
aggiunge lì.

**Il giro di tutte le viste** (`test/banco/giro.mjs`) usa lo stesso Foundry
finto ma non fa screenshot: chiede il contesto di **ogni** schermata — ogni
App, i moduli delle App con elenco, le linguette di Phone, guasto, setup e
blocco, e ognuna delle quattordici linguette della console — e confronta
l'HTML con `test/visivo/giro/`. Il banco ne fotografa quattordici; il giro
è quello che prende un metodo spostato male in una vista che il banco non
guarda. Una vista che si rompe finisce nel riferimento come `ERRORE ...`:
non si nasconde, e uno spostamento deve romperla allo stesso modo. Chi
aggiunge un'App o una linguetta la aggiunge all'elenco lì dentro.

Il Foundry finto risponde solo alle domande che `agent.js` fa. Se una
funzione nuova tocca un pezzo di `game` che lì non c'è, il banco si ferma
con un errore che lo nomina: si aggiunge al finto, non si aggira.

Le rese correnti e le differenze finiscono in `test/banco/resa/`, che non si
versiona. `--fotografa` riscrive i riferimenti.

### Le prove sulle funzioni pure

Dodici file, e nessuno tiene una copia del codice: **estraggono le funzioni dal
modulo con `vm` ed eseguono quelle** — il testo lo dà `verifica-sorgente.cjs`,
che rimette in fila i pezzi senza import ed `export`. Una copia si sarebbe scollata dal
codice vero al primo ritocco, e una prova che passa mentre il modulo è rotto è
peggio di nessuna prova. Il prezzo è che rinominare una funzione fa fallire
l'estrazione con un errore esplicito — che è il comportamento giusto.

| file | cosa prova |
|---|---|
| `verifica-tempo.cjs` | il calendario: bisestili, mesi a cavallo d'anno, griglie di venticinque mesi di fila, il salto al mese prossimo ripetuto dodici volte, i due numeri di settimana, le date di gioco delle voci. Ottantadue casi |
| `verifica-soldi.cjs` | il giro dei soldi in un mondo finto con un attore e `deltaLedgerProperty()`: addebiti, rimborsi, accrediti sulla busta, abbonamenti, che le scadenze annunciate dalla Banca siano quelle che il mese addebita — e le buste false: un accredito negativo, un `applica` su un flag che non è MedScan o con i `changes` scritti a mano, un esito di duello senza sfida, con una sfida scritta da altri o amichevole |
| `verifica-roach.cjs` | il motore di Roach Race, deterministico dal seme: quattrocento semi di fila, e per ognuno la gara deve finire, l'ordine d'arrivo essere completo e coerente coi tempi, la rete stare nei limiti — almeno quattro per scarafaggio all'apertura, mai più di dodici, ferma dopo il via |
| `verifica-garden.cjs` | `opGarden()`: chi può cancellare cosa (il proprio sì, quello di un altro no, il master tutto), i commenti sotto il post giusto, il tetto dei commenti, e che ogni ordine rifatto due volte torni `null` |
| `verifica-elflines.cjs` | le regole di Elflines contro i personaggi pronti di Expansion Pack 1: la creazione del Sage e del Warmheart con 50 e 60 punti, i punti ferita (40, 30, 50), la salita di Rango che rifiuta tutto quello che il manuale non permette, i titoli, il nome della pietra dell'esempio, e che far evolvere la pietra non ritiri mai un incantesimo che c'era già |
| `verifica-png.cjs` | i PNG del master: la forma vecchia letta e riscritta senza perdere la posta, il PNG nuovo che nasce scelto, i numeri già presi, che una voce vada solo al PNG che tocca — busta in giro compresa — i non letti e le richieste per PNG, e che senza PNG una scrittura senza numero non ne crei uno vuoto |
| `verifica-qg.cjs` | il Quartier Generale contro il DLC: dodici migliorie da 40, una volta sola, un potenziamento (la Riduzione per letto, il Sostegno fino a dieci), i punti che non tornano togliendo, la Postazione di Lavoro persa, l'affitto una categoria più in basso saltando gli alloggi della Corp, i livelli del Sostegno che si rimpiazzano |
| `verifica-note.cjs` | la formattazione delle note: ogni segno, i tag scritti a mano che escono sfuggiti, l'anteprima senza segni, il conto delle caselle, e che spuntare tocchi solo la riga giusta e solo se è ancora una casella |
| `verifica-backup.cjs` | l'esportazione: cosa va nel file e cosa no, chi importa cosa — un giocatore non tocca le chiavi del master nemmeno per toglierle, un GM sì — le chiavi con la forma sbagliata saltate, il file di un altro modulo o di una versione più nuova rifiutato, il gladiatore che nel mondo non c'è, e l'archivio della posta: le due forme lette insieme senza doppioni, la conversione che tiene le più recenti, l'aggiunta che manda solo la voce nuova e toglie la più vecchia, il file che resta un elenco |
| `verifica-sessione.cjs` | `riassuntoSessione()`: il taglio sull'ora d'inizio, entrate e uscite, la differenza di eddies e REP solo con la fotografia, una chiamata contata una volta sola, una voce doppia contata una volta |
| `verifica-dlc.cjs` | le offerte di HusTool (tre, diverse, stabili, che girano e coprono tutto l'elenco, anche oltre il sessantesimo lavoretto), lo storico che si ferma a sessanta tenendo i guai aperti, la CitiNet di Alex sulle tre fonti e il filtro per categoria, le ricerche recenti, il registro di Big IAAA, i PF delle ventidue coperture contro la tabella del manuale, la scala dei VD, e i testi in tutte e due le lingue |
| `verifica-code.cjs` | le code (`inCoda()`: senza, due scritture sovrapposte se ne mangiano una; con, girano in fila, una che fallisce non ferma le altre, chiavi diverse vanno in parallelo), la guardia sul doppio clic (`proteggiAzioni()`: un'azione sola per finestra, le sincrone e le `libere` non bloccano, un errore libera la finestra) `adesso()` con e senza l'ora del server, e i ridisegni raccolti (`ridisegnoRaccolto()`: quattro richieste fanno un ridisegno, una finestra chiusa nel frattempo non si ridisegna), e chi scrive l'archivio della posta, su una scheda finta che aggiorna come Foundry (`-=`, un giro di ritardo): un aggiornamento con la sola voce nuova, il taglio oltre il limite, due voci insieme, la conversione della forma vecchia in un colpo solo, `togliDalFilo()` |

`verifica-moduli.mjs` fa l'opposto: non estrae niente, **carica il modulo
vero** con dei globali finti che rispondono a tutto. Prende quello che le
estrazioni non vedono — un import di un nome che un pezzo non esporta, una
costante usata prima che il suo pezzo sia caricato, un hook che non si
aggancia più. Il controllo di sintassi va fatto come sopra, da stdin e come
modulo: vedi la trappola 51.

Quello che `verifica-moduli.mjs` non può vedere è un **import dimenticato**:
il modulo si carica lo stesso, e il nome manca solo quando gira la funzione
che lo usa. Lo prende `verifica-import.cjs`, che passa ogni pezzo da ESLint
con la sola regola `no-undef`: un nome né dichiarato né importato, e fuori
dall'elenco dei globali di Foundry e del browser che il modulo usa davvero,
è un import che manca. ESLint, come Handlebars, si installa fuori dal
repository (`eslint@9.17.0`) e si passa con `NODE_PATH`. Chi usa un globale
nuovo lo aggiunge a `GLOBALI` lì dentro.

È lì che va messa qualunque cosa si possa provare senza Foundry. Le funzioni
pure stanno fuori dalle finestre apposta: `grigliaMese()` è nata dentro
`_contestoCalendario()` e ne è stata tirata fuori proprio per poterla provare.

### Le schermate: `verifica.cjs`

Compila **tutti e due** i template, `agent.hbs` e `master.hbs`, e li rende una
volta per caso: gli errori di blocchi non chiusi (`{{#unless}}` chiuso con
`{{/if}}`) altrimenti non si vedono fino a runtime. Il suo helper `localize`
segna anche le chiavi di lingua dimenticate. Handlebars lo prende da Foundry
su Windows; altrove (una sessione cloud, la CI) si installa
`handlebars@4.7.8` fuori dal repository e si passa con `NODE_PATH` o
`FOUNDRY_HANDLEBARS`.

In fondo controlla anche il foglio di stile: **nessun testo sotto
0.625rem** (vedi la trappola 56), e **nessuna classe `agent-` che non
compaia in un template o in uno script**. Nella 0.19.1 ne sono state tolte
trentotto, con le loro cinquantanove regole, rimaste da schermate rifatte.
Le classi che nascono da un nome (`app-{{chiave}}`, `tema-`, `genere-`) non
si possono cercare così e restano fuori dal controllo.

Sono duecentoquattro casi: ogni vista, più le varianti che accendono blocchi
diversi. **Aggiungendo una vista, aggiungi la sua voce lì dentro.** Per area:

- **la scocca**: le tre pagine della home, la home senza sfondo, il vetro di
  blocco con e senza avvisi, i cinque passi della prima accensione (con la
  variante del Corporativo, che non sceglie dove vive), le impostazioni
  nell'elenco delle sezioni e in ognuna delle sette — il profilo coi campi,
  l'aspetto col selettore dello sfondo, i suoni, la privacy piena e con la
  rubrica vuota, le App (senza «Disinstalla» su Corp Link), il dispositivo,
  il backup coi tasti per esportare e importare (e nessun `type="file"` nel
  template), la striscia di notifica scoperta e coperta. La
  striscia e il dock si rendono **fuori** dalle viste: il loro caso accende
  una vista qualsiasi e guarda solo loro;
- **Phone e Messaggi**: le quattro linguette, la scheda di un contatto (in
  rubrica e coperta), i preferiti pieni e vuoti, la chiamata in arrivo e in
  linea, i messaggi con e senza il campo del numero nuovo, una conversazione
  coperta e una scoperta, il filo di gruppo, il gruppo nuovo con e senza
  rubrica;
- **i soldi**: la Banca piena e vuota, i tasti Richieste e Scadenze (e
  niente Carta né Componi), le richieste ricevute — una coperta, dove il
  numero non deve comparire — e vuote, le scadenze con l'arretrato, coi
  soldi che non bastano e fuori dal tavolo, la bolla di una richiesta aperta
  e chiusa; i moduli a passi — BangMe al primo passo (nessun tasto d'invio,
  il numero coperto solo in `data-numero`) e all'ultimo, la Banca che manda
  e che chiede, MedScan per un altro Agent, il Gladiator col gladiatore
  collegato e nessuno da sfidare;
- **casa e QG**: House con e senza lo sconto del QG e senza niente del QG
  dentro; l'App QG con proposte di altri e mie, il Sostegno a tre, senza
  accesso, con la Postazione persa e spenta;
- **le note**: l'elenco con l'anteprima senza segni e il conto delle
  caselle, la nota aperta con le caselle da spuntare, quella del master in
  sola lettura, la nota vuota, il modulo con la riga d'aiuto;
- **la Vetrina** mentre il catalogo si costruisce, con la barra;
- **le App**: NCPD in elenco, col fascicolo aperto e vuoto; StreetWire con
  e senza una reputazione leggibile; il calendario nelle sue tre facce;
  gli incarichi del master sul telefono, con la targhetta e senza i tasti di
  modifica; Corp Link senza badge e nelle quattro linguette; il Braindance
  Player pieno, su un BD nero (col VD della prova) e vuoto; Elflines nella
  creazione a tendine, nelle quattro linguette, nella salita di Rango alle
  due fasi, malato dopo la morte, con la magia sintonizzata e no, nel modulo
  di modifica, vuota e della prima versione;
- **le App del DLC**: Alex coi risultati delle tre fonti, all'apertura con
  categorie, recenti e la scala dei VD, e senza database; 4Tify con la
  marcatura e i suoi PF e con l'elenco delle coperture; ZPost in elenco col
  pallino, nella schermata per scrivere, in risposta a un mittente coperto
  — dove il numero non deve comparire, nemmeno in un campo — e con una mail
  aperta; Garden nel feed, col post di un altro, col post aperto e le
  risposte, nel compositore e vuoto; Patch Pro nelle quattro linguette, con
  una bozza ripresa e vuota; HusTool con le offerte e l'ultimo esito, nei
  guai e senza storico; Roach Race a corsa
  aperta, chiusa, in gara, finita e senza corse; WatchBox spento, acceso con un
  allarme nel registro, acceso e tranquillo, e su un Agent interno; Big IAAA
  col registro dei dati inviati; Brainwasher a metà ciclo e completo; Sentinel con e
  senza nodi esposti;
- **la console**: sobria (senza barra di stato, testata né marca); col
  tavolo vuoto e l'avviso che porta al tavolo; la riga della banca aperta
  con casa e vitto e la variante del Corporativo, le richieste ai PNG in
  cima alla Banca e nel filo; la posta nelle tre schermate — elenco, nuovo
  messaggio coi tre passi, filo aperto anche di gruppo — e senza PNG, dove
  c'è solo il modulo; più PNG, col pallino e la cornetta, il modulo di un
  PNG che c'è già e quello del primo; la linguetta Mail col modulo, con una
  mail aperta e vuota; la striscia della chiamata in arrivo e in linea, con
  «per Sgt. Ortega»; il calendario con un giorno pieno, uno vuoto, un evento
  privato e il modulo nato sul giorno toccato; gli incarichi in elenco,
  vuoti, nuovi e in modifica; il casellario NCPD in elenco, in modifica e in
  creazione; la bacheca di Garden piena e vuota; la libreria degli shard in
  elenco, in modifica e vuota; Corp Link con l'archivio in elenco e in
  modifica e i badge; la scheda QG con una proposta che passa e una no, e
  spenta; gli effetti attivi con WatchBox da far scattare e un guaio di
  HusTool da segnare fatto; il riepilogo della sessione pieno e senza una
  sessione cominciata.

Tre chiavi in più su una voce, e non finiscono nel contesto: `_con` sono
pezzi di marcatura che **devono** esserci (la classe di marca di ogni App
sta lì: se qualcuno toglie `app-{{appCorrente}}` dalla scocca, saltano otto
casi in una volta), `_vietato` è l'elenco delle stringhe che non devono
comparire nella resa una volta tolti gli attributi `data-numero` — è così che
si prende un numero coperto sfuggito in un testo — e `_senza` sono pezzi di
marcatura che non devono esserci (il tasto salva-contatto in un filo
coperto, il tasto modifica su un contatto coperto).

### Le prove a mano

Restano fuori da qualunque verifica automatica, e si fanno con **due browser
aperti su due utenti diversi**, un GM e un giocatore:

1. **il tasto**: su un personaggio senza Agent in inventario non c'è in
   nessuno dei quattro posti, e compare nell'istante in cui l'oggetto entra
   nell'inventario — senza ricaricare;
2. **la posta**: un messaggio, una chiamata, una mail fra due giocatori, e
   che in chat non resti niente;
3. **la giacenza**: la stessa cosa **col GM scollegato**, poi il GM entra e
   la posta si archivia; un bonifico fatto in quel momento arriva una volta
   sola;
4. **l'elezione**: con due GM collegati l'affitto del mese si paga una volta;
5. **la copertura**: A nasconde il numero verso B, scrive a B, poi **chiama**
   B e B risponde — la telefonata è il punto dove si rompeva. Sul lato di B:
   nessun numero nel filo, nel display della chiamata e in rubrica, niente
   tasto per salvare il contatto, e il filo resta coperto anche dopo che B ha
   risposto e richiamato.

Diagnostica in console dentro Foundry:

```js
game.modules.get("cprx-agent").api.diagnostica()
```

Stampa anche numero, applicante eletto, messaggi in transito e stato
dell'Agent. Per dare un numero a tutti gli attori in un colpo solo:

```js
game.modules.get("cprx-agent").api.assegnaNumeri()
```
