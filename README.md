# cprx-agent

A Foundry VTT module that adds a playable Agent to the Cyberpunk RED system:
contacts, messages, calls and mail between characters, the bank, gigs and
notes, a shop to buy items from the compendiums, an App Store with the Apps of
Black Chrome and of the DLC "All About Agents", the crew's Headquarters, and a
console for the master.

- Foundry VTT **v12** (`compatibility.maximum` is pinned to 12 on purpose)
- System `cyberpunk-red-core`
- Interface in Italian and English

The project notes (how it is built, why it is built that way, and the traps
already paid for) live in [CLAUDE.md](CLAUDE.md) and in
[docs/architecture/](docs/architecture/). Read them before touching anything.

## Installing

Inside Foundry, **Add-on Modules → Install Module**, and paste the manifest at
the bottom of the window:

```
https://github.com/ItzLaVolpe17/cprx-agent/releases/latest/download/module.json
```

The address does not change between versions: updates come from the same
place. Then enable it from the world's settings. There is nothing to build and
no dependency to install.

To work on it, clone the repository into the modules folder, with the folder
named like the manifest's `id`:

```bash
cd <Foundry Data>/Data/modules
git clone <repository url> cprx-agent
```

## Checks before handing in a change

```bash
npm install
```

```bash
npm test
```

The full list, and what each check proves, is in CLAUDE.md under "Checks
before handing in a change" and in `docs/architecture/testing.md`. The release
workflow runs the same round: a version that does not pass does not ship.

## Diagnostics inside Foundry

```js
game.modules.get("cprx-agent").api.diagnostics()
```
