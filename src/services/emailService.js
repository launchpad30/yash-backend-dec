// src/services/emailService.js
// Automated Gmail SMTP email service using Nodemailer for Launchpad 30.
// Sends service-specific confirmation emails from launchpadstartup30@gmail.com.

import nodemailer from 'nodemailer';

export const DEFAULT_SENDER_EMAIL = 'launchpadstartup30@gmail.com';
export const DEFAULT_SENDER_NAME = 'Launchpad 30';

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatAmount(amount, currency = 'INR') {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return null;
  if (currency.toUpperCase() === 'INR') {
    return `₹${num.toLocaleString('en-IN')}`;
  }
  return `${currency.toUpperCase()} ${num.toLocaleString('en-US')}`;
}

/**
 * Returns Gmail SMTP configuration from environment variables.
 */
export function getEmailConfig() {
  const user = (process.env.SMTP_USER || DEFAULT_SENDER_EMAIL).trim();
  const pass = (process.env.SMTP_PASS || process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '').trim();
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE !== undefined
    ? process.env.SMTP_SECURE === 'true'
    : port === 465;
  const fromEmail = (process.env.SMTP_FROM_EMAIL || user || DEFAULT_SENDER_EMAIL).trim();
  const fromName = (process.env.SMTP_FROM_NAME || DEFAULT_SENDER_NAME).trim();

  return {
    host,
    port,
    secure,
    user,
    pass,
    fromEmail,
    fromName,
    isConfigured: Boolean(user && pass),
  };
}

let cachedTransporter = null;
let cachedConfigKey = '';

function getTransporter() {
  const cfg = getEmailConfig();
  if (!cfg.isConfigured) {
    return { transporter: null, config: cfg };
  }

  const key = `${cfg.host}:${cfg.port}:${cfg.secure}:${cfg.user}:${cfg.pass.length}`;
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

  return { transporter: cachedTransporter, config: cfg };
}

/**
 * Builds subject, HTML, and plain-text email content tailored to the chosen services.
 */
export function buildServicePurchaseEmailContent({
  userName,
  userEmail,
  purchaseId,
  services = [],
  totalAmount = 0,
  currency = 'INR',
  status = 'confirmed',
  notes = '',
}) {
  const recipientName = (userName || 'Founder').trim();
  const serviceNames = services.map((s) => s.name).filter(Boolean);
  const formattedTotal = formatAmount(totalAmount, currency);

  const subjectServices =
    serviceNames.length === 1
      ? serviceNames[0]
      : serviceNames.length === 2
        ? `${serviceNames[0]} & ${serviceNames[1]}`
        : `${serviceNames.length} Selected Services`;

  const subject = `Launchpad 30 — Your Selected Services Confirmed: ${subjectServices}`;

  // ── Plain Text Version ─────────────────────────────────────────────────────
  const textLines = [
    `Hi ${recipientName},`,
    '',
    `Your Launchpad 30 service selection has been confirmed (${status.toUpperCase()}).`,
    `Reference ID: ${purchaseId || 'N/A'}`,
    `Selected Services (${serviceNames.length}): ${serviceNames.join(', ')}`,
  ];

  if (formattedTotal) {
    textLines.push(`Total Amount: ${formattedTotal}`);
  }

  textLines.push('', '--- DETAILS OF YOUR CHOSEN SERVICES ---', '');

  services.forEach((svc, idx) => {
    const svcPrice = formatAmount(svc.price, svc.currency || currency);
    textLines.push(`${idx + 1}. ${svc.name}${svcPrice ? ` (${svcPrice})` : ''}`);
    if (svc.emailSummary) textLines.push(`   ${svc.emailSummary}`);
    if (Array.isArray(svc.deliverables) && svc.deliverables.length > 0) {
      textLines.push('   What is included:');
      svc.deliverables.forEach((item) => textLines.push(`   - ${item}`));
    }
    if (svc.turnaround) textLines.push(`   Timeline: ${svc.turnaround}`);
    if (svc.nextSteps) textLines.push(`   Next Steps: ${svc.nextSteps}`);
    textLines.push('');
  });

  if (notes && notes.trim()) {
    textLines.push('--- NOTE FROM LAUNCHPAD TEAM ---', notes.trim(), '');
  }

  textLines.push(
    'If you have any questions, simply reply to this email or write to launchpadstartup30@gmail.com.',
    '',
    'Best regards,',
    'Launchpad 30 Team',
    DEFAULT_SENDER_EMAIL
  );

  const text = textLines.join('\n');

  // ── HTML Version ───────────────────────────────────────────────────────────
  const serviceCardsHtml = services
    .map((svc, idx) => {
      const svcPrice = formatAmount(svc.price, svc.currency || currency);
      const deliverablesHtml =
        Array.isArray(svc.deliverables) && svc.deliverables.length > 0
          ? `<ul style="margin:8px 0 10px 18px;padding:0;color:#334155;font-size:14px;line-height:1.55;">
              ${svc.deliverables.map((d) => `<li style="margin-bottom:4px;">${escapeHtml(d)}</li>`).join('')}
            </ul>`
          : '';

      return `
        <div style="border:1px solid #e2e8f0;border-radius:10px;padding:16px 18px;margin-bottom:14px;background-color:#f8fafc;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:0.06em;color:#4f46e5;">
              Service ${idx + 1}${svc.category ? ` • ${escapeHtml(svc.category)}` : ''}
            </span>
            ${svcPrice ? `<span style="font-size:13px;font-weight:700;color:#0f172a;">${escapeHtml(svcPrice)}</span>` : ''}
          </div>
          <h3 style="margin:0 0 8px 0;font-size:16px;color:#0f172a;">${escapeHtml(svc.name)}</h3>
          ${svc.emailSummary ? `<p style="margin:0 0 10px 0;font-size:14px;line-height:1.55;color:#334155;">${escapeHtml(svc.emailSummary)}</p>` : ''}
          ${deliverablesHtml ? `<div style="font-size:13px;font-weight:600;color:#0f172a;margin-top:8px;">What's Included:</div>${deliverablesHtml}` : ''}
          ${svc.turnaround ? `<p style="margin:6px 0 4px 0;font-size:13px;color:#475569;"><strong>Timeline:</strong> ${escapeHtml(svc.turnaround)}</p>` : ''}
          ${svc.nextSteps ? `<p style="margin:6px 0 0 0;font-size:13px;color:#1e293b;background:#eef2ff;border-left:3px solid #4f46e5;padding:8px 10px;border-radius:4px;"><strong>Next Steps:</strong> ${escapeHtml(svc.nextSteps)}</p>` : ''}
        </div>
      `;
    })
    .join('');

  const notesHtml =
    notes && notes.trim()
      ? `
        <div style="margin:18px 0;padding:14px 16px;border-radius:8px;background-color:#fffbeb;border:1px solid #fde68a;">
          <div style="font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#92400e;margin-bottom:4px;">
            Note from Launchpad Admin
          </div>
          <p style="margin:0;font-size:14px;line-height:1.55;color:#78350f;">${escapeHtml(notes.trim())}</p>
        </div>
      `
      : '';

  const html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(subject)}</title>
</head>
<body style="margin:0;padding:0;background-color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#f1f5f9;padding:24px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:620px;background-color:#ffffff;border-radius:14px;overflow:hidden;border:1px solid #e2e8f0;">
          <tr>
            <td style="background:linear-gradient(135deg,#0f172a 0%,#312e81 100%);padding:26px 28px;color:#ffffff;">
              <div style="font-size:12px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:#a5b4fc;margin-bottom:6px;">
                Launchpad 30 • Service Confirmation
              </div>
              <h1 style="margin:0;font-size:22px;font-weight:700;line-height:1.3;">
                Your Selected Services Are Confirmed
              </h1>
            </td>
          </tr>
          <tr>
            <td style="padding:26px 28px;">
              <p style="margin:0 0 14px 0;font-size:15px;line-height:1.6;color:#1e293b;">
                Hi <strong>${escapeHtml(recipientName)}</strong>,
              </p>
              <p style="margin:0 0 18px 0;font-size:15px;line-height:1.6;color:#334155;">
                Thank you for choosing Launchpad 30! Your purchased service selection has been confirmed for <strong>${escapeHtml(userEmail)}</strong>. Below are the exact details and next steps for the services you selected:
              </p>

              <div style="background-color:#f8fafc;border:1px solid #e2e8f0;border-radius:8px;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#334155;">
                <div><strong>Reference ID:</strong> ${escapeHtml(purchaseId || 'Pending')}</div>
                <div style="margin-top:4px;"><strong>Status:</strong> <span style="text-transform:capitalize;font-weight:600;color:#047857;">${escapeHtml(status)}</span></div>
                <div style="margin-top:4px;"><strong>Selected Services (${serviceNames.length}):</strong> ${escapeHtml(serviceNames.join(', '))}</div>
                ${formattedTotal ? `<div style="margin-top:4px;"><strong>Total Amount:</strong> ${escapeHtml(formattedTotal)}</div>` : ''}
              </div>

              <h2 style="margin:0 0 12px 0;font-size:16px;color:#0f172a;">Your Chosen Services</h2>
              ${serviceCardsHtml}
              ${notesHtml}

              <p style="margin:20px 0 0 0;font-size:14px;line-height:1.6;color:#475569;">
                Need help or want to share files before kickoff? Reply directly to this email (<a href="mailto:${DEFAULT_SENDER_EMAIL}" style="color:#4f46e5;text-decoration:none;">${DEFAULT_SENDER_EMAIL}</a>) and our team will assist you right away.
              </p>
            </td>
          </tr>
          <tr>
            <td style="background-color:#f8fafc;border-top:1px solid #e2e8f0;padding:16px 28px;font-size:12px;color:#64748b;">
              Sent from <strong>Launchpad 30</strong> (${DEFAULT_SENDER_EMAIL})
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();

  return { subject, text, html };
}

/**
 * Sends an automated service purchase confirmation email to the user
 * from launchpadstartup30@gmail.com.
 */
export async function sendServicePurchaseEmail(payload) {
  const { userEmail, services = [] } = payload;

  if (!userEmail || !String(userEmail).includes('@')) {
    return {
      sent: false,
      error: 'A valid recipient userEmail is required to send confirmation mail.',
    };
  }

  if (!Array.isArray(services) || services.length === 0) {
    return {
      sent: false,
      error: 'At least one selected service is required to send confirmation mail.',
    };
  }

  const { transporter, config } = getTransporter();
  if (!transporter) {
    const msg =
      'Gmail SMTP credentials are not configured. Set GMAIL_APP_PASSWORD (or SMTP_PASS) for launchpadstartup30@gmail.com in .env.';
    console.warn(`[EmailService] ${msg}`);
    return {
      sent: false,
      from: config.fromEmail,
      to: userEmail,
      error: msg,
    };
  }

  const { subject, text, html } = buildServicePurchaseEmailContent(payload);

  try {
    const info = await transporter.sendMail({
      from: `"${config.fromName}" <${config.fromEmail}>`,
      to: userEmail,
      replyTo: config.fromEmail,
      subject,
      text,
      html,
    });

    console.log(
      `[EmailService] Sent service confirmation email from ${config.fromEmail} to ${userEmail} (messageId: ${info.messageId})`
    );

    return {
      sent: true,
      from: config.fromEmail,
      to: userEmail,
      subject,
      messageId: info.messageId || '',
      sentAt: new Date().toISOString(),
    };
  } catch (err) {
    console.error(`[EmailService] Failed to send email to ${userEmail}:`, err.message);
    return {
      sent: false,
      from: config.fromEmail,
      to: userEmail,
      subject,
      error: err.message,
    };
  }
}
