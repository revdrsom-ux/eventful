import nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';

let transporter: Transporter | undefined;

async function getTransporter(): Promise<Transporter> {
  if (transporter) return transporter;
  if (process.env.SMTP_HOST) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT) || 587,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  } else {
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

export async function sendEmail(to: string, subject: string, text: string): Promise<void> {
  const mail = await getTransporter();
  const info = await mail.sendMail({
    from: process.env.MAIL_FROM || 'Eventful <no-reply@eventful.test>',
    to,
    subject,
    text,
  });
  const preview = nodemailer.getTestMessageUrl(info);
  if (preview) console.log(`Email preview: ${preview}`);
}