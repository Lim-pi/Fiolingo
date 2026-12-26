import nodemailer, { type Transporter } from "nodemailer";

/*
 * Outgoing mail over plain SMTP, so any provider works (Brevo, Gmail app password, Resend SMTP, ...).
 * Configure: SMTP_HOST, SMTP_PORT (default 587), SMTP_USER, SMTP_PASS and MAIL_FROM ("Fiolingo <you@example.com>").
 */
export const mailConfigured = () => !!(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.MAIL_FROM);

let transport: Transporter | null = null;
export async function sendMail(msg: { to: string; subject: string; text: string; html: string; unsubscribeUrl?: string }): Promise<void> {
  if (!mailConfigured()) throw new Error("Email is not configured.");
  transport ??= nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT ?? 587) === 465,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
  });
  await transport.sendMail({
    from: process.env.MAIL_FROM,
    to: msg.to,
    subject: msg.subject,
    text: msg.text,
    html: msg.html,
    headers: msg.unsubscribeUrl ? { "List-Unsubscribe": `<${msg.unsubscribeUrl}>` } : undefined,
  });
}
