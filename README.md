# cprx-agent

Modulo Foundry VTT che aggiunge un Agent giocabile al sistema Cyberpunk RED:
rubrica, messaggi, chiamate e mail fra personaggi, la banca, incarichi e note,
una vetrina per comprare oggetti dai compendi, un App Store con le App di
Black Chrome e del DLC «Tutto sugli Agent», il Quartier Generale della
squadra — e una console per il master.

- Foundry VTT **v12** (`compatibility.maximum` è fissato a 12 di proposito)
- Sistema `cyberpunk-red-core`

Le note di progetto — com'è fatto, perché è fatto così, e le trappole già
pagate — stanno in [CLAUDE.md](CLAUDE.md). È il posto da leggere prima di
toccare qualcosa.

## Installarlo

Dentro Foundry, **Moduli aggiuntivi → Installa modulo**, e in fondo alla
finestra si incolla il manifest:

```
https://github.com/ItzLaVolpe17/cprx-agent/releases/latest/download/module.json
```

L'indirizzo non cambia fra una versione e l'altra: gli aggiornamenti arrivano
dallo stesso posto. Poi si attiva dalle impostazioni del mondo. Non c'è niente
da compilare e nessuna dipendenza da installare.

Per lavorarci sopra, si clona il repository nella cartella dei moduli, con il
nome della cartella uguale all'`id` del manifest:

```bash
cd <Foundry Data>/Data/modules
git clone <url del repository> cprx-agent
```

## Verifiche prima di consegnare una modifica

L'elenco completo, e cosa prova ognuna, sta in CLAUDE.md alla sezione
«Verifiche prima di consegnare una modifica». Lo stesso giro lo fa il
workflow di release: una versione che non passa non esce.

`verifica.cjs` ha bisogno di Handlebars e `verifica-import.cjs` di ESLint.
Nessuno dei due sta nel repository: si installano fuori
(`npm install --prefix <cartella> handlebars@4.7.8 eslint@9.17.0`) e si
passano con `NODE_PATH=<cartella>/node_modules`. Su Windows Handlebars lo
prende anche dall'installazione di Foundry.

I due file di lingua devono avere le stesse chiavi:

```bash
node -e "const f=require('fs'),a=Object.keys(JSON.parse(f.readFileSync('lang/it.json'))),b=Object.keys(JSON.parse(f.readFileSync('lang/en.json')));console.log(a.length,b.length,a.filter(k=>!b.includes(k)))"
```

## Diagnostica dentro Foundry

```js
game.modules.get("cprx-agent").api.diagnostica()
```
