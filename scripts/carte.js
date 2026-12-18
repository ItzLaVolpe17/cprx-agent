/**
 * La carta che finisce in chat.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  TIPO, esc
} from "./comune.js";

/* --- la carta che finisce in chat ------------------------------------ */

export function cartaChat(f) {
  const T = (chiave, dati = {}) => game.i18n.format(chiave, dati);

  const testata = (icona, titolo, riga) => `
    <header class="cprx-carta-testata">
      <i class="${icona}"></i>
      <span class="cprx-carta-titolo">${esc(titolo)}</span>
      ${riga ? `<span class="cprx-carta-riga">${esc(riga)}</span>` : ""}
    </header>`;

  // Il mittente coperto resta coperto anche qui dentro: la busta e' nascosta
  // e viene cancellata, ma finche' esiste il suo contenuto sta sui client di
  // tutti, e scriverci il numero sarebbe stato darlo via.
  const mittente = f.anonimo ? T("CPRX.Sconosciuto") : (f.daNome || f.da);
  // In un gruppo il capo dall'altra parte non e' un numero ma un elenco: la
  // scia dice il nome del gruppo e quanti sono.
  const capo = f.idGruppo
    ? `${f.nomeGruppo || T("CPRX.GruppoTitolo")} (${(f.membri ?? []).length})`
    : (f.a ?? T("CPRX.Servizio"));
  const scia = `${f.anonimo ? T("CPRX.Sconosciuto") : (f.da ?? "?")} → ${capo}`;

  switch (f.tipo) {
    case TIPO.SMS:
      return `<div class="cprx-carta cprx-carta--sms">
        ${testata(f.idGruppo ? "fa-solid fa-users" : "fa-solid fa-comment-sms", mittente, scia)}
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    case TIPO.CHIAMATA: {
      const chiavi = {
        squilla: "CPRX.CartaChiamataSquilla",
        risposta: "CPRX.CartaChiamataRisposta",
        rifiuto: "CPRX.CartaChiamataRifiuto",
        chiusa: "CPRX.CartaChiamataChiusa",
        persa: "CPRX.CartaChiamataPersa"
      };
      const testo = T(chiavi[f.stato] ?? chiavi.squilla, {
        da: mittente, a: f.aNome || f.a, durata: f.durata ?? "—"
      });
      return `<div class="cprx-carta cprx-carta--chiamata">
        ${testata("fa-solid fa-phone", mittente, scia)}
        <p class="cprx-carta-testo">${esc(testo)}</p>
      </div>`;
    }

    case TIPO.EMAIL:
      return `<div class="cprx-carta cprx-carta--email">
        ${testata("fa-solid fa-envelope", mittente, scia)}
        <p class="cprx-carta-riga">${esc(f.oggetto || T("CPRX.ZpostSenzaOggetto"))}</p>
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    case TIPO.GARDEN:
      return `<div class="cprx-carta cprx-carta--garden">
        ${testata("fa-solid fa-seedling", T("CPRX.AppGardenTitolo"), mittente)}
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    case TIPO.SFIDA:
      return `<div class="cprx-carta cprx-carta--sfida">
        ${testata("fa-solid fa-gamepad", T("CPRX.CartaSfidaTitolo"), scia)}
        <p class="cprx-carta-testo">${esc(T(
          f.stato === "invito" ? "CPRX.CartaSfidaInvito" : "CPRX.CartaSfidaRifiuto",
          { da: mittente, a: f.aNome || f.a }))}</p>
      </div>`;

    case TIPO.ESITO:
      return `<div class="cprx-carta cprx-carta--esito">
        ${testata("fa-solid fa-gamepad", T("CPRX.CartaDuelloTitolo"), scia)}
        <p class="cprx-carta-testo">${esc(f.riassunto)}</p>
        ${f.conseguenza ? `<p class="cprx-carta-nota">${esc(f.conseguenza)}</p>` : ""}
      </div>`;

    case TIPO.SERVIZIO:
      return `<div class="cprx-carta cprx-carta--servizio">
        ${testata("fa-solid fa-tower-broadcast", f.titolo ?? T("CPRX.Servizio"), scia)}
        <p class="cprx-carta-testo">${esc(f.testo)}</p>
      </div>`;

    default:
      return `<div class="cprx-carta"><p class="cprx-carta-testo">${esc(f.testo ?? "")}</p></div>`;
  }
}

