import type { WeeklySummary } from "./weekly.ts";
import { db } from "./db/db.ts";
import { ATTRIBUTION } from "./attribution.ts";
import { resilientFetch } from "./data/net.ts";

const FROM = () => process.env.EMAIL_FROM ?? "Phron <onboarding@resend.dev>";
export const DISCLAIMER = ATTRIBUTION.disclaimer;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function weeklyEmail(w: WeeklySummary, appUrl: string, address: string) {
  // no amounts in the subject: it shows on a locked phone
  const subject = `Phron: your holdings ${w.direction === "flat" ? "were flat" : `were ${w.direction}`} this week`;
  const link = `${appUrl}/?wallet=${address}`;
  const more = w.more > 0 ? [`And ${w.more} more.`] : [];
  const moved = w.moved.length ? ["What moved it:", ...w.moved.map((l) => `- ${l}`), ""] : [];
  const started = w.started.length ? ["What started this week:", ...w.started.map((l) => `- ${l}`), ...more, ""] : [];
  const text = [w.headline, w.worth, "", ...moved, w.rules, "", ...started, `Open the full review: ${link}`, "", DISCLAIMER, `${ATTRIBUTION.data.plainText}: ${ATTRIBUTION.data.url}`].join("\n");
  const list = (title: string, lines: string[]) =>
    lines.length ? `<p style="margin:16px 0 4px;font-weight:600">${title}</p><ul style="margin:0;padding-left:18px;line-height:1.6">${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul>` : "";
  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#1c1b19">
<h2 style="margin:0 0 8px">${esc(w.headline)}</h2><p style="line-height:1.5;margin:0">${esc(w.worth)}</p>${list("What moved it", w.moved)}
<p style="line-height:1.5;margin:16px 0 0">${esc(w.rules)}</p>${list("What started this week", w.started)}${more.map((m) => `<p style="margin:4px 0 0">${esc(m)}</p>`).join("")}
<p><a href="${esc(link)}">Open the full review</a></p>
<p style="color:#6b6a66;font-size:13px">${esc(DISCLAIMER)} ${esc(ATTRIBUTION.data.prefix)} <a href="${esc(ATTRIBUTION.data.url)}">${esc(ATTRIBUTION.data.label)}</a>.</p></div>`;
  return { subject, text, html };
}

export function alertEmail(lines: string[], appUrl: string, address: string) {
  const subject = "Phron: one of your rules was crossed";
  const body = lines.join("\n");
  const text = `${body}\n\nSee the details: ${appUrl}/?wallet=${address}\n\n${DISCLAIMER}\n${ATTRIBUTION.data.plainText}: ${ATTRIBUTION.data.url}`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#1c1b19"><h2 style="margin:0 0 12px">A rule was crossed</h2>
<ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul><p><a href="${esc(appUrl)}/?wallet=${esc(address)}">See the details</a></p>
<p style="color:#6b6a66;font-size:13px">${esc(DISCLAIMER)} ${esc(ATTRIBUTION.data.prefix)} <a href="${esc(ATTRIBUTION.data.url)}">${esc(ATTRIBUTION.data.label)}</a>.</p></div>`;
  return { subject, text, html };
}

type Message = { to: string; subject: string; text: string; html: string };

const post = (url: string, headers: Record<string, string>, body: unknown) =>
  resilientFetch(url, {
    method: "POST",
    headers: { "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });

/** Sends through the Gmail relay (mail-relay.gs) when it is set up, otherwise through Resend. */
export async function deliver({ to, subject, text, html }: Message): Promise<"sent" | "dry_run" | "failed"> {
  const { MAIL_RELAY_URL: relay, MAIL_RELAY_SECRET: secret, RESEND_API_KEY: key } = process.env;
  try {
    if (relay && secret) {
      // Apps Script answers 200 even when it refuses, so the body says whether it sent
      const res = await post(relay, {}, { secret, to, subject, text, html });
      const out = (await res.json()) as { ok?: boolean; error?: string };
      if (out.ok !== true) console.error("mail relay refused", out.error);
      return out.ok === true ? "sent" : "failed";
    }
    if (!key) return "dry_run";
    const res = await post("https://api.resend.com/emails", { authorization: `Bearer ${key}` }, { from: FROM(), to: [to], subject, text, html });
    return res.ok ? "sent" : "failed";
  } catch (e) {
    console.error("mail send failed", e instanceof Error ? e.message : e);
    return "failed";
  }
}

// A sample goes to whatever address was typed, so cap them: one a day per address, and a ceiling
// that leaves room in the sender's daily quota for the real emails. Kept in memory on purpose:
// deleting a wallet's data must not reset it, and nothing about the address is stored.
const SAMPLES_PER_DAY = 40;
let sampleDay = "";
const sampled = new Set<string>();

export function takeSample(to: string, day: string): boolean {
  if (day !== sampleDay) { sampleDay = day; sampled.clear(); }
  const k = to.toLowerCase();
  if (sampled.has(k) || sampled.size >= SAMPLES_PER_DAY) return false;
  sampled.add(k);
  return true;
}
export const releaseSample = (to: string) => void sampled.delete(to.toLowerCase());

/**
 * Queue (once per wallet, kind and UTC day) and send. With no sender set up the message is kept as 'dry_run'
 * so the flow can be demonstrated and inspected without sending real mail.
 */
export async function queueAndSend(opts: {
  wallet: string; kind: "weekly" | "alert" | "test"; day: string; to: string; subject: string; text: string; html: string;
}): Promise<"sent" | "dry_run" | "failed" | "duplicate"> {
  const ins = await db().query(
    `INSERT INTO outbox(wallet,kind,day,to_email,subject,body) VALUES ($1,$2,$3,$4,$5,$6)
     ON CONFLICT (wallet,kind,day) DO NOTHING RETURNING id`,
    [opts.wallet, opts.kind, opts.day, opts.to, opts.subject, opts.text],
  );
  if (!ins.rows[0]) return "duplicate"; // at most one per kind per day
  const id = ins.rows[0].id;
  const status = await deliver(opts);
  await db().query("UPDATE outbox SET status=$2 WHERE id=$1", [id, status]);
  return status;
}
