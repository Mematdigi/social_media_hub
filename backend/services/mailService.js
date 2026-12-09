// services/mailService.js — 🆕 sends emails with Nodemailer (SMTP)
//
// .env
//   SMTP_HOST=smtp.gmail.com          (Google Workspace / Gmail; Zoho: smtp.zoho.in; Brevo: smtp-relay.brevo.com)
//   SMTP_PORT=465                     (465 = SSL, 587 = STARTTLS)
//   SMTP_SECURE=true                  (optional — defaults to true for port 465, false otherwise)
//   SMTP_USER=no-reply@mematdigi.com
//   SMTP_PASS=app-password            (Gmail/Google Workspace: create an "App password", not your login password)
//   MAIL_FROM="SocialHub <no-reply@mematdigi.com>"
//
// Without SMTP settings (local development only) the email is printed to the server log instead.

const nodemailer = require('nodemailer');
const logger = require('../utils/logger');

let transporter = null;

const isConfigured = () => Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
const isProduction = () => process.env.NODE_ENV === 'production';

const getTransporter = () => {
  if (transporter) return transporter;
  const port = Number(process.env.SMTP_PORT) || 465;
  const secure = process.env.SMTP_SECURE !== undefined ? process.env.SMTP_SECURE === 'true' : port === 465;
  transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port,
    secure,
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    pool: true,
    maxConnections: 3,
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 20000,
  });
  return transporter;
};

const fromAddress = () => process.env.MAIL_FROM || `SocialHub <${process.env.SMTP_USER}>`;

/**
 * Send an email. Throws when SMTP fails (or is missing in production).
 * @returns {{ delivered: boolean, preview?: boolean }}
 */
const sendMail = async ({ to, subject, text, html }) => {
  if (!isConfigured()) {
    if (isProduction()) {
      const err = new Error('Email is not configured on the server (SMTP_HOST / SMTP_USER / SMTP_PASS)');
      err.code = 'MAIL_NOT_CONFIGURED';
      throw err;
    }
    logger.info('📧', `[DEV — SMTP not configured] Email to ${to}: ${subject}\n${text}`);
    return { delivered: false, preview: true };
  }
  await getTransporter().sendMail({ from: fromAddress(), to, subject, text, html });
  return { delivered: true };
};

/** Check the SMTP login once at startup (logs only, never throws) */
const verifyConnection = async () => {
  if (!isConfigured()) {
    logger.info('⚠️', isProduction()
      ? 'Email (SMTP) is NOT configured — sign-up and login codes cannot be sent. Set SMTP_* in .env'
      : 'Email (SMTP) not configured — verification codes will be printed in this log (development only)');
    return false;
  }
  try {
    await getTransporter().verify();
    logger.info('📧', `Email ready — ${process.env.SMTP_HOST} as ${process.env.SMTP_USER}`);
    return true;
  } catch (err) {
    logger.error('Email (SMTP) login failed — check SMTP_* in .env', err.message);
    return false;
  }
};

// ── Templates ────────────────────────────────────────────────
const escapeHtml = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const otpEmail = ({ name, code, purpose, minutes, ip, userAgent }) => {
  const action = purpose === 'register' ? 'finish creating your SocialHub account' : 'sign in to SocialHub';
  const subject = purpose === 'register'
    ? `${code} is your SocialHub verification code`
    : `${code} is your SocialHub login code`;
  const hello = name ? `Hi ${name},` : 'Hi,';
  const device = [userAgent && `Device: ${userAgent}`, ip && `IP address: ${ip}`].filter(Boolean).join('\n');

  const text = `${hello}

Use this code to ${action}:

    ${code}

The code expires in ${minutes} minutes. Don't share it with anyone — SocialHub will never ask you for it.
${purpose === 'login' && device ? `\nThis sign-in was requested from:\n${device}\n` : ''}
If you didn't request this, you can ignore this email.${purpose === 'login' ? ' Someone may know your password — please change it.' : ''}

— SocialHub`;

  const digits = String(code).split('').map((d) => `<td style="width:44px;height:54px;background:#F3F2FF;border:1px solid #DDD6FE;border-radius:12px;text-align:center;font:700 26px/54px -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#1E1B4B;">${d}</td><td style="width:8px"></td>`).join('');

  const html = `<!doctype html>
<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(subject)}</title></head>
<body style="margin:0;padding:0;background:#F6F5FB;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;">Your code is ${code}. It expires in ${minutes} minutes.</div>
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F6F5FB;padding:32px 12px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:480px;background:#FFFFFF;border-radius:20px;border:1px solid #ECEAF5;overflow:hidden;">
        <tr><td style="background:linear-gradient(135deg,#6366F1,#A855F7 55%,#EC4899);padding:22px 28px;">
          <span style="font:700 20px/1 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#FFFFFF;">✦ SocialHub</span>
        </td></tr>
        <tr><td style="padding:28px;font:400 15px/1.6 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#3F3A56;">
          <p style="margin:0 0 6px;">${escapeHtml(hello)}</p>
          <p style="margin:0 0 20px;">Use this code to ${action}:</p>
          <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 20px;"><tr>${digits}</tr></table>
          <p style="margin:0 0 16px;color:#6B6585;font-size:14px;">The code expires in <b>${minutes} minutes</b>. Don't share it with anyone — SocialHub will never ask you for it.</p>
          ${purpose === 'login' && device ? `<p style="margin:0 0 16px;padding:12px 14px;background:#F8F7FC;border-radius:12px;color:#6B6585;font-size:13px;white-space:pre-line;">This sign-in was requested from:\n${escapeHtml(device)}</p>` : ''}
          <p style="margin:0;color:#8A84A3;font-size:13px;">If you didn't request this, you can ignore this email.${purpose === 'login' ? ' Someone may know your password — please change it.' : ''}</p>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font:400 12px/1.5 -apple-system,Segoe UI,Roboto,Arial,sans-serif;color:#A19CB8;">SocialHub by Memat Digi</p>
    </td></tr>
  </table>
</body></html>`;

  return { subject, text, html };
};

module.exports = { sendMail, verifyConnection, isConfigured, otpEmail };
