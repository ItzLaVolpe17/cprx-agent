/**
 * The card that ends up in chat.
 * Until 0.20 it lived in rete.js.
 */

import {
  TYPE, esc
} from "./common.js";

/* --- the card that ends up in chat ------------------------------------ */

export function cardChat(f) {
  const T = (key, data = {}) => game.i18n.format(key, data);

  const header = (icon, title, row) => `
    <header class="cprx-card-header">
      <i class="${icon}"></i>
      <span class="cprx-card-title">${esc(title)}</span>
      ${row ? `<span class="cprx-card-row">${esc(row)}</span>` : ""}
    </header>`;

  // A hidden sender stays hidden in here too: the envelope is hidden and
  // gets deleted, but while it exists its content is on everyone's
  // clients, and writing the number in it would have given it away.
  const sender = f.anonymous ? T("CPRX.Unknown") : (f.fromName || f.from);
  // In a group the other party is not a number but a list: the trail says
  // the group's name and how many they are.
  const head = f.idGroup
    ? `${f.nameGroup || T("CPRX.GroupTitle")} (${(f.members ?? []).length})`
    : (f.to ?? T("CPRX.Service"));
  const trail = `${f.anonymous ? T("CPRX.Unknown") : (f.from ?? "?")} → ${head}`;

  switch (f.type) {
    case TYPE.SMS:
      return `<div class="cprx-card cprx-card--sms">
        ${header(f.idGroup ? "fa-solid fa-users" : "fa-solid fa-comment-sms", sender, trail)}
        <p class="cprx-card-text">${esc(f.text)}</p>
      </div>`;

    case TYPE.CALL: {
      const keys = {
        ring: "CPRX.CardCallRing",
        answer: "CPRX.CardCallAnswer",
        declined: "CPRX.CardCallDeclined",
        closed: "CPRX.CardCallClosed",
        missed: "CPRX.CardCallMissed"
      };
      const text = T(keys[f.status] ?? keys.ring, {
        from: sender, to: f.toName || f.to, duration: f.duration ?? "—"
      });
      return `<div class="cprx-card cprx-card--call">
        ${header("fa-solid fa-phone", sender, trail)}
        <p class="cprx-card-text">${esc(text)}</p>
      </div>`;
    }

    case TYPE.EMAIL:
      return `<div class="cprx-card cprx-card--email">
        ${header("fa-solid fa-envelope", sender, trail)}
        <p class="cprx-card-row">${esc(f.subject || T("CPRX.ZpostWithoutSubject"))}</p>
        <p class="cprx-card-text">${esc(f.text)}</p>
      </div>`;

    case TYPE.GARDEN:
      return `<div class="cprx-card cprx-card--garden">
        ${header("fa-solid fa-seedling", T("CPRX.AppGardenTitle"), sender)}
        <p class="cprx-card-text">${esc(f.text)}</p>
      </div>`;

    case TYPE.CHALLENGE:
      return `<div class="cprx-card cprx-card--challenge">
        ${header("fa-solid fa-gamepad", T("CPRX.CardChallengeTitle"), trail)}
        <p class="cprx-card-text">${esc(T(
          {
            invite: "CPRX.CardChallengeInvite", accepted: "CPRX.CardChallengeAccepted"
          }[f.status] ?? "CPRX.CardChallengeDeclined",
          { from: sender, to: f.toName || f.to }))}</p>
      </div>`;

    case TYPE.OUTCOME:
      return `<div class="cprx-card cprx-card--outcome">
        ${header("fa-solid fa-gamepad", T("CPRX.CardDuelTitle"), trail)}
        <p class="cprx-card-text">${esc(f.summary)}</p>
        ${f.consequence ? `<p class="cprx-card-note">${esc(f.consequence)}</p>` : ""}
      </div>`;

    case TYPE.SERVICE:
      return `<div class="cprx-card cprx-card--service">
        ${header("fa-solid fa-tower-broadcast", f.title ?? T("CPRX.Service"), trail)}
        <p class="cprx-card-text">${esc(f.text)}</p>
      </div>`;

    default:
      return `<div class="cprx-card"><p class="cprx-card-text">${esc(f.text ?? "")}</p></div>`;
  }
}

