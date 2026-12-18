/**
 * La carta che finisce in chat.
 * Fino alla 0.20 stava in rete.js.
 */

import {
  TIPO, esc
} from "./common.js";

/* --- la carta che finisce in chat ------------------------------------ */

export function cartaChat(f) {
  const T = (chiave, dati = {}) => game.i18n.format(chiave, dati);

  const testata = (icona, titolo, riga) => `
    <header class="cprx-card-header">
      <i class="${icona}"></i>
      <span class="cprx-card-title">${esc(titolo)}</span>
      ${riga ? `<span class="cprx-card-row">${esc(riga)}</span>` : ""}
    </header>`;

  // Il mittente coperto resta coperto anche qui dentro: la busta e' nascosta
  // e viene cancellata, ma finche' esiste il suo contenuto sta sui client di
  // tutti, e scriverci il numero sarebbe stato darlo via.
  const mittente = f.anonimo ? T("CPRX.Unknown") : (f.daNome || f.da);
  // In un gruppo il capo dall'altra parte non e' un numero ma un elenco: la
  // scia dice il nome del gruppo e quanti sono.
  const capo = f.idGruppo
    ? `${f.nomeGruppo || T("CPRX.GroupTitle")} (${(f.membri ?? []).length})`
    : (f.a ?? T("CPRX.Service"));
  const scia = `${f.anonimo ? T("CPRX.Unknown") : (f.da ?? "?")} → ${capo}`;

  switch (f.tipo) {
    case TIPO.SMS:
      return `<div class="cprx-card cprx-card--sms">
        ${testata(f.idGruppo ? "fa-solid fa-users" : "fa-solid fa-comment-sms", mittente, scia)}
        <p class="cprx-card-text">${esc(f.testo)}</p>
      </div>`;

    case TIPO.CHIAMATA: {
      const chiavi = {
        squilla: "CPRX.CardCallRing",
        risposta: "CPRX.CardCallAnswer",
        rifiuto: "CPRX.CardCallDeclined",
        chiusa: "CPRX.CardCallClosed",
        persa: "CPRX.CardCallMissed"
      };
      const testo = T(chiavi[f.stato] ?? chiavi.squilla, {
        da: mittente, a: f.aNome || f.a, durata: f.durata ?? "—"
      });
      return `<div class="cprx-card cprx-card--call">
        ${testata("fa-solid fa-phone", mittente, scia)}
        <p class="cprx-card-text">${esc(testo)}</p>
      </div>`;
    }

    case TIPO.EMAIL:
      return `<div class="cprx-card cprx-card--email">
        ${testata("fa-solid fa-envelope", mittente, scia)}
        <p class="cprx-card-row">${esc(f.oggetto || T("CPRX.ZpostWithoutSubject"))}</p>
        <p class="cprx-card-text">${esc(f.testo)}</p>
      </div>`;

    case TIPO.GARDEN:
      return `<div class="cprx-card cprx-card--garden">
        ${testata("fa-solid fa-seedling", T("CPRX.AppGardenTitle"), mittente)}
        <p class="cprx-card-text">${esc(f.testo)}</p>
      </div>`;

    case TIPO.SFIDA:
      return `<div class="cprx-card cprx-card--challenge">
        ${testata("fa-solid fa-gamepad", T("CPRX.CardChallengeTitle"), scia)}
        <p class="cprx-card-text">${esc(T(
          f.stato === "invito" ? "CPRX.CardChallengeInvite" : "CPRX.CardChallengeDeclined",
          { da: mittente, a: f.aNome || f.a }))}</p>
      </div>`;

    case TIPO.ESITO:
      return `<div class="cprx-card cprx-card--outcome">
        ${testata("fa-solid fa-gamepad", T("CPRX.CardDuelTitle"), scia)}
        <p class="cprx-card-text">${esc(f.riassunto)}</p>
        ${f.conseguenza ? `<p class="cprx-card-note">${esc(f.conseguenza)}</p>` : ""}
      </div>`;

    case TIPO.SERVIZIO:
      return `<div class="cprx-card cprx-card--service">
        ${testata("fa-solid fa-tower-broadcast", f.titolo ?? T("CPRX.Service"), scia)}
        <p class="cprx-card-text">${esc(f.testo)}</p>
      </div>`;

    default:
      return `<div class="cprx-card"><p class="cprx-card-text">${esc(f.testo ?? "")}</p></div>`;
  }
}

