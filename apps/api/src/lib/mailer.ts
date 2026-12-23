import nodemailer, { type Transporter } from "nodemailer";
import { env, features, isTest } from "../config/env";
import { logger } from "../config/logger";

export interface MailMessage {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Messages "sent" while SMTP is not configured (tests and local development). */
export const outbox: MailMessage[] = [];

let transporter: Transporter | null = null;

function getTransport(): Transporter | null {
  if (!features.smtp) return null;
  transporter ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE || env.SMTP_PORT === 465,
    auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD } : undefined,
  });
  return transporter;
}

export async function sendMail(message: MailMessage): Promise<void> {
  const transport = getTransport();
  if (!transport) {
    outbox.push(message);
    if (outbox.length > 100) outbox.shift();
    if (!isTest) {
      logger.info({ to: message.to, subject: message.subject, text: message.text }, "email (SMTP not configured — logged instead of sent)");
    }
    return;
  }
  await transport.sendMail({ from: env.SMTP_FROM, ...message });
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Branded, inline-styled HTML email. */
export function renderEmail(opts: { heading: string; paragraphs: string[]; action?: { label: string; url: string }; code?: string; footer?: string }) {
  const body = opts.paragraphs.map((p) => `<p style="margin:0 0 14px;color:#3b3b55;font-size:15px;line-height:22px">${escape(p)}</p>`).join("");
  const code = opts.code
    ? `<p style="margin:18px 0;font-size:30px;letter-spacing:8px;font-weight:700;color:#15152b;text-align:center">${escape(opts.code)}</p>`
    : "";
  const action = opts.action
    ? `<p style="margin:24px 0;text-align:center"><a href="${escape(opts.action.url)}" style="display:inline-block;background:#6c5ce7;color:#ffffff;text-decoration:none;font-weight:600;padding:12px 24px;border-radius:10px">${escape(opts.action.label)}</a></p>`
    : "";
  const html = `<!doctype html><html><body style="margin:0;background:#f8f8ff;font-family:Inter,Segoe UI,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 12px"><tr><td align="center">
<table role="presentation" width="100%" style="max-width:520px;background:#ffffff;border-radius:16px;border:1px solid #eeeef6;overflow:hidden">
<tr><td style="background:linear-gradient(135deg,#8b7cf6,#6c5ce7 48%,#5146e5);padding:20px 28px;color:#ffffff;font-size:20px;font-weight:700">🎓 Learnova</td></tr>
<tr><td style="padding:28px">
<h1 style="margin:0 0 16px;font-size:20px;color:#15152b">${escape(opts.heading)}</h1>${body}${code}${action}
<p style="margin:20px 0 0;color:#858598;font-size:12px;line-height:18px">${escape(opts.footer ?? "If you did not expect this email, you can ignore it.")}</p>
</td></tr></table></td></tr></table></body></html>`;
  const text = [opts.heading, "", ...opts.paragraphs, opts.code ? `Code: ${opts.code}` : "", opts.action ? `${opts.action.label}: ${opts.action.url}` : ""]
    .filter((l) => l !== undefined)
    .join("\n");
  return { html, text };
}
