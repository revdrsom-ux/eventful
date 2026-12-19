/**
 * Email sending.
 *
 * If SMTP settings are present in the environment (SMTP_HOST, SMTP_PORT, SMTP_USER,
 * SMTP_PASS), real emails are sent through that service.
 * If not, a free Ethereal test inbox is created and a preview link is printed in the
 * server log, so reminders can be tested without a real email account.
 */
import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

// The connection to the email service. It is created once and then reused.
let transporter: Transporter | undefined;

/**
 * Create the connection the first time it is needed, and reuse it afterwards.
 */
async function getTransporter(): Promise<Transporter> {
  if (transporter) return transporter;

  if (process.env.SMTP_HOST) {
    // A real email service has been configured.
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  } else {
    // No email service: create a free temporary test account.
    const account = await nodemailer.createTestAccount();
    transporter = nodemailer.createTransport({
      host: account.smtp.host,
      port: account.smtp.port,
      secure: account.smtp.secure,
      auth: { user: account.user, pass: account.pass },
    });
  }
  return transporter;
}

/**
 * Send one plain-text email. This is the only function the rest of the app calls.
 */
export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const mail = await getTransporter();
  const info = await mail.sendMail({
    from: process.env.MAIL_FROM || 'Eventful <no-reply@eventful.test>',
    to,
    subject,
    text,
  });

  // For test inboxes this gives a link where the email can be read. For real
  // emails it returns false, so nothing is printed.
  const preview = nodemailer.getTestMessageUrl(info);
  if (preview) console.log(`Email preview: ${preview}`);
}