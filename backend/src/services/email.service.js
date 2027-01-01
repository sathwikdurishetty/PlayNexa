import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { logger } from '../utils/logger.js';

let cachedTransporter = null;
let cachedConfigKey = null;
let overrideTransporter = null;

export const setEmailTransporterOverride = (transporter) => {
  overrideTransporter = transporter;
};

const getSmtpConfig = () => {
  const host = (process.env.SMTP_HOST ?? env.SMTP_HOST ?? '').trim();
  const port = Number(process.env.SMTP_PORT ?? env.SMTP_PORT ?? 587);
  const secureEnv = process.env.SMTP_SECURE ?? String(env.SMTP_SECURE);
  const secure = secureEnv === 'true' || port === 465;
  const user = (process.env.SMTP_USER ?? env.SMTP_USER ?? '').trim();
  const pass = (process.env.SMTP_PASS ?? env.SMTP_PASS ?? '').trim();
  const from = (
    process.env.SMTP_FROM ??
    env.SMTP_FROM ??
    process.env.EMAIL_FROM ??
    env.EMAIL_FROM ??
    user
  ).trim();

  return { host, port, secure, user, pass, from };
};

export const isSmtpConfigured = () => {
  if (overrideTransporter) return true;
  const cfg = getSmtpConfig();
  return Boolean(cfg.host && cfg.user && cfg.pass);
};

const getTransporter = () => {
  if (overrideTransporter) return overrideTransporter;

  const cfg = getSmtpConfig();
  if (!cfg.host || !cfg.user || !cfg.pass) {
    return null;
  }

  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}`;
  if (!cachedTransporter || cachedConfigKey !== key) {
    cachedTransporter = nodemailer.createTransport({
      host: cfg.host,
      port: cfg.port,
      secure: cfg.secure,
      auth: {
        user: cfg.user,
        pass: cfg.pass,
      },
    });
    cachedConfigKey = key;
  }

  return cachedTransporter;
};

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

export const verifySmtpConnection = async () => {
  const transporter = getTransporter();
  if (!transporter) {
    return { ok: false, status: 'skipped_unconfigured', error: 'SMTP is not configured' };
  }

  try {
    const verified = await transporter.verify();
    return { ok: Boolean(verified), status: 'connected' };
  } catch (error) {
    logger.error('Nodemailer SMTP verification failed', { error });
    return {
      ok: false,
      status: 'failed',
      error: error?.message || 'SMTP verification failed',
      code: error?.code || null,
      responseCode: error?.responseCode || null,
    };
  }
};

export const sendEmail = async ({ to, subject, text, html, attachments = [] }) => {
  const transporter = getTransporter();
  if (!transporter) {
    logger.info('SMTP not configured; email delivery skipped cleanly', { to, subject });
    return { status: 'skipped_unconfigured' };
  }

  const cfg = getSmtpConfig();
  try {
    const info = await transporter.sendMail({
      from: cfg.from || 'PlayNexa <no-reply@playnexa.com>',
      to,
      subject,
      text,
      html,
      ...(attachments?.length ? { attachments } : {}),
    });
    return {
      status: 'sent',
      messageId: info?.messageId || null,
      response: info?.response || null,
      acceptedCount: Array.isArray(info?.accepted) ? info.accepted.length : 0,
      rejectedCount: Array.isArray(info?.rejected) ? info.rejected.length : 0,
    };
  } catch (error) {
    logger.error('Nodemailer delivery failed', { to, subject, error });
    return {
      status: 'failed',
      error: error?.message || 'SMTP delivery failed',
      code: error?.code || null,
      responseCode: error?.responseCode || null,
    };
  }
};

export const buildOtpEmailTemplate = ({ fullName = 'Player', purpose, code, ttlMinutes = 5 }) => {
  const isVerify = purpose === 'email_verify';
  const eyebrow = isVerify ? 'Account Verification' : 'Security Recovery';
  const heading = isVerify ? 'Verify Your PlayNexa Account' : 'Reset Your PlayNexa Password';
  const intro = isVerify
    ? 'Welcome to PlayNexa. Use the one-time verification code below to activate your account and begin booking verified sports facilities.'
    : 'A password recovery request was initiated for your PlayNexa account. Enter the one-time verification code below to set a new password.';

  return {
    subject: `${heading} — PlayNexa OTP`,
    text: `Hi ${fullName}, your PlayNexa verification code is ${code}. It expires in ${ttlMinutes} minutes. Do not share this code with anyone.`,
    html: `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background-color:#F5F1E9;font-family:Arial,Helvetica,sans-serif;color:#222321;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F5F1E9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="600" cellspacing="0" cellpadding="0" style="max-width:600px;width:100%;background-color:#FFFFFF;border:1px solid #DDD6C9;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background-color:#222321;padding:28px 32px;">
              <div style="font-size:24px;font-weight:700;letter-spacing:-0.02em;color:#FFFFFF;">PlayNexa<span style="color:#A88962;">.</span></div>
              <div style="margin-top:6px;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#A88962;">${eyebrow}</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <h1 style="margin:0 0 12px;font-size:24px;font-weight:600;color:#222321;">${heading}</h1>
              <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#6F6A62;">Hello ${escapeHtml(fullName)}, ${intro}</p>
              <div style="background-color:#EAE3D7;border:1px solid #A88962;border-radius:12px;padding:22px;text-align:center;margin:24px 0;">
                <div style="font-size:11px;letter-spacing:0.16em;text-transform:uppercase;color:#6F6A62;margin-bottom:8px;">One-Time Passcode</div>
                <div style="font-family:monospace;font-size:34px;font-weight:700;letter-spacing:8px;color:#222321;">${escapeHtml(code)}</div>
              </div>
              <p style="margin:0;font-size:13px;line-height:1.5;color:#6F6A62;">
                This code expires in <strong>${ttlMinutes} minutes</strong> and allows at most 5 verification attempts. Never share this code with anyone, including PlayNexa staff.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#F5F1E9;padding:18px 32px;border-top:1px solid #E5DEC9;font-size:12px;color:#6F6A62;">
              PlayNexa Sports Technologies · Where Every Game Finds Its Place.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim(),
  };
};

export const buildBookingConfirmationEmailTemplate = ({
  customerName,
  bookingReference,
  bookingId,
  facilityName,
  venueAddress,
  sportName,
  resourceName,
  bookingDate,
  startTime,
  endTime,
  durationMinutes,
  unitsLabel,
  amountFormatted,
  paymentStatus = 'Paid',
  qrCid = 'booking-qr@playnexa',
}) => {
  const safeName = escapeHtml(customerName);
  const safeRef = escapeHtml(bookingReference);
  const safeFacility = escapeHtml(facilityName);
  const safeAddress = escapeHtml(venueAddress);
  const safeSport = escapeHtml(sportName);
  const safeCourt = escapeHtml(resourceName);
  const safeDate = escapeHtml(bookingDate);
  const safeStart = escapeHtml(startTime);
  const safeEnd = escapeHtml(endTime);
  const safeUnits = escapeHtml(unitsLabel);
  const safeAmount = escapeHtml(amountFormatted);
  const safePayStatus = escapeHtml(paymentStatus);

  return {
    subject: `Booking Confirmed · ${bookingReference} · ${facilityName}`,
    text: `Hi ${customerName}, your PlayNexa booking ${bookingReference} is confirmed! Facility: ${facilityName} (${venueAddress}). Sport: ${sportName} (${resourceName}). Date: ${bookingDate}, ${startTime} - ${endTime} (${durationMinutes} mins, ${unitsLabel}). Total Paid: ${amountFormatted} (${paymentStatus}). Present the attached QR code at venue reception.`,
    html: `
<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width,initial-scale=1" /></head>
<body style="margin:0;padding:0;background-color:#F5F1E9;font-family:Arial,Helvetica,sans-serif;color:#222321;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F5F1E9;padding:32px 16px;">
    <tr>
      <td align="center">
        <table role="presentation" width="640" cellspacing="0" cellpadding="0" style="max-width:640px;width:100%;background-color:#FFFFFF;border:1px solid #DDD6C9;border-radius:16px;overflow:hidden;">
          <tr>
            <td style="background-color:#222321;padding:28px 32px;">
              <div style="font-size:24px;font-weight:700;color:#FFFFFF;">PlayNexa<span style="color:#A88962;">.</span></div>
              <div style="margin-top:6px;font-size:11px;letter-spacing:0.18em;text-transform:uppercase;color:#D6BA93;">Confirmed Court Pass &amp; Receipt</div>
            </td>
          </tr>
          <tr>
            <td style="padding:32px;">
              <p style="margin:0 0 6px;font-size:13px;font-weight:600;text-transform:uppercase;letter-spacing:0.12em;color:#A88962;">Booking Reference · ${safeRef}</p>
              <h1 style="margin:0 0 12px;font-size:26px;font-weight:600;color:#222321;">You’re Booked, ${safeName}</h1>
              <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#6F6A62;">
                Your payment is verified and your court reservation is locked. Present the QR access pass below at reception for seamless venue check-in.
              </p>

              <!-- Venue & Slot Contract Card -->
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F5F1E9;border:1px solid #DDD6C9;border-radius:12px;margin-bottom:24px;">
                <tr>
                  <td style="padding:20px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="6" style="font-size:14px;color:#222321;">
                      <tr><td style="color:#6F6A62;width:40%;">Booking ID</td><td style="font-family:monospace;font-weight:700;">${safeRef} (${escapeHtml(bookingId)})</td></tr>
                      <tr><td style="color:#6F6A62;">Facility</td><td style="font-weight:600;">${safeFacility}</td></tr>
                      <tr><td style="color:#6F6A62;">Venue Address</td><td>${safeAddress}</td></tr>
                      <tr><td style="color:#6F6A62;">Sport &amp; Court</td><td>${safeSport} · ${safeCourt}</td></tr>
                      <tr><td style="color:#6F6A62;">Date</td><td>${safeDate}</td></tr>
                      <tr><td style="color:#6F6A62;">Slot Window</td><td style="font-family:monospace;font-weight:600;">${safeStart} – ${safeEnd} (${durationMinutes} mins)</td></tr>
                      <tr><td style="color:#6F6A62;">Allocation</td><td>${safeUnits}</td></tr>
                      <tr><td style="color:#6F6A62;">Amount Paid</td><td style="font-family:monospace;font-weight:700;color:#222321;">${safeAmount} (${safePayStatus})</td></tr>
                    </table>
                  </td>
                </tr>
              </table>

              <!-- Embedded QR Access Pass -->
              <div style="background-color:#EAE3D7;border:1px solid #A88962;border-radius:12px;padding:24px;text-align:center;">
                <div style="font-size:11px;font-weight:700;letter-spacing:0.16em;text-transform:uppercase;color:#222321;margin-bottom:12px;">Venue Check-In QR Pass</div>
                <img src="cid:${escapeHtml(qrCid)}" alt="PlayNexa Booking QR Code" width="210" height="210" style="display:inline-block;border-radius:10px;border:4px solid #FFFFFF;background:#F5F1E9;" />
                <p style="margin:14px 0 0;font-size:12px;line-height:1.5;color:#6F6A62;">
                  Single-use verification pass valid from 60 minutes before start time until 30 minutes after completion. A copy is also attached to this email and saved under <strong>My Bookings</strong>.
                </p>
              </div>
            </td>
          </tr>
          <tr>
            <td style="background-color:#222321;padding:18px 32px;font-size:12px;color:#A7A198;">
              PlayNexa Sports Marketplace · Hyderabad, India · Single-Use Encrypted QR Verification
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`.trim(),
  };
};
