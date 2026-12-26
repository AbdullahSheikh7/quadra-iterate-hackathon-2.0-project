import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import nodemailer, { type Transporter } from 'nodemailer';
import { env, isProduction } from '../config/env.js';
import { logger } from './logger.js';

export interface SentMail {
  to: string;
  subject: string;
  text: string;
  html: string;
  sentAt: Date;
  previewPath?: string;
}

const mailSink: SentMail[] = [];
let transporter: Transporter | undefined;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function getTransporter(): Transporter {
  if (transporter) return transporter;
  if (env.MAIL_TRANSPORT === 'smtp') {
    if (!env.SMTP_HOST && isProduction) {
      throw new Error('SMTP_HOST is required when MAIL_TRANSPORT=smtp in production');
    }
    transporter = nodemailer.createTransport({
      host: env.SMTP_HOST ?? 'localhost',
      port: env.SMTP_PORT,
      secure: false,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    });
    return transporter;
  }
  transporter = nodemailer.createTransport({
    streamTransport: true,
    newline: 'unix',
    buffer: true,
  });
  return transporter;
}

async function writeStreamMail(mail: SentMail, buffer: Buffer): Promise<string | undefined> {
  const directory = path.resolve(process.cwd(), '.mail');
  await mkdir(directory, { recursive: true });
  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.eml`;
  const filePath = path.join(directory, fileName);
  await writeFile(filePath, buffer);
  return filePath;
}

export async function sendMail(input: {
  to: string;
  subject: string;
  text: string;
  html: string;
}): Promise<SentMail> {
  const mail: SentMail = { ...input, sentAt: new Date() };
  const result = await getTransporter().sendMail({
    from: env.MAIL_FROM,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
  });
  if (Buffer.isBuffer(result.message)) {
    mail.previewPath = await writeStreamMail(mail, result.message);
  }
  mailSink.unshift(mail);
  if (mailSink.length > 50) mailSink.pop();
  logger.info(
    { to: input.to, subject: input.subject, previewPath: mail.previewPath },
    'email sent to development mail sink',
  );
  if (!isProduction && mail.previewPath) {
    logger.info({ previewPath: mail.previewPath }, 'email preview written');
  }
  return mail;
}

export function getMailSink(): SentMail[] {
  return [...mailSink];
}

export async function sendVerificationEmail(to: string, displayName: string, token: string) {
  const link = `${env.APP_URL}/verify-email?token=${encodeURIComponent(token)}`;
  logger.info({ to, link }, 'university email verification link (development only)');
  return sendMail({
    to,
    subject: 'Verify your QUADRA university email',
    text: `Hi ${displayName},\n\nVerify your university email to activate your QUADRA account:\n${link}\n\nThis link expires in 24 hours.`,
    html: `<p>Hi ${escapeHtml(displayName)},</p><p>Verify your university email to activate your QUADRA account:</p><p><a href="${escapeHtml(link)}">Verify email</a></p><p>This link expires in 24 hours.</p>`,
  });
}

export async function sendPasswordResetEmail(to: string, displayName: string, token: string) {
  const link = `${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
  logger.info({ to, link }, 'password reset link (development only)');
  return sendMail({
    to,
    subject: 'Reset your QUADRA password',
    text: `Hi ${displayName},\n\nReset your password here:\n${link}\n\nThis link expires in 30 minutes. If you did not request this, ignore this email.`,
    html: `<p>Hi ${escapeHtml(displayName)},</p><p>Reset your password here:</p><p><a href="${escapeHtml(link)}">Reset password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>`,
  });
}
