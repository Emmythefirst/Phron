import { db } from "./db/db.ts";
import { ATTRIBUTION } from "./attribution.ts";
import { resilientFetch } from "./data/net.ts";

const FROM = () => process.env.EMAIL_FROM ?? "Phron <onboarding@resend.dev>";
export const DISCLAIMER = ATTRIBUTION.disclaimer;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function weeklyEmail(narration: string, appUrl: string, address: string) {
  const subject = "Your Phron weekly check-up";
  const text = `${narration}\n\nOpen your full review: ${appUrl}/?wallet=${address}\n\n${DISCLAIMER}\n${ATTRIBUTION.data.plainText}: ${ATTRIBUTION.data.url}`;
  const html = `<div style="font-family:system-ui,sans-serif;max-width:560px;margin:auto;color:#1c1b19">
<h2 style="margin:0 0 12px">Your weekly check-up</h2><p style="line-height:1.5">${esc(narration)}</p>
<p><a href="${esc(appUrl)}/?wallet=${esc(address)}">Open your full review</a></p>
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

/**
 * Queue (once per wallet, kind and UTC day) and send. Without RESEND_API_KEY the message is kept as 'dry_run'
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
  const key = process.env.RESEND_API_KEY;
  let status: "sent" | "dry_run" | "failed" = "dry_run";
  if (key) {
    try {
      const res = await resilientFetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
        body: JSON.stringify({ from: FROM(), to: [opts.to], subject: opts.subject, text: opts.text, html: opts.html }),
        signal: AbortSignal.timeout(15000),
      });
      status = res.ok ? "sent" : "failed";
    } catch {
      status = "failed";
    }
  }
  await db().query("UPDATE outbox SET status=$2 WHERE id=$1", [id, status]);
  return status;
}
