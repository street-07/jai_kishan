import nodemailer from 'nodemailer';

let cachedEtherealAccount = null;

async function getTransporter() {
  const user = String(process.env.SMTP_USER || '').trim();
  const pass = String(process.env.SMTP_PASS || '').replace(/\s+/g, '').trim();
  const host = String(
    process.env.SMTP_HOST || (user.toLowerCase().endsWith('@gmail.com') ? 'smtp.gmail.com' : '')
  ).trim();

  if (host && user && pass) {
    const port = Number(process.env.SMTP_PORT || 465);
    const secure = process.env.SMTP_SECURE !== undefined ? process.env.SMTP_SECURE === 'true' : port === 465;
    return {
      transporter: nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
      }),
      isTest: false,
    };
  }

  // Fallback to Nodemailer's built-in Ethereal SMTP sandbox when live SMTP credentials are not yet set
  if (!cachedEtherealAccount) {
    cachedEtherealAccount = await nodemailer.createTestAccount();
  }
  return {
    transporter: nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: {
        user: cachedEtherealAccount.user,
        pass: cachedEtherealAccount.pass,
      },
    }),
    isTest: true,
  };
}

export async function sendAdminOtpEmail({ to, name, otp }) {
  const { transporter, isTest } = await getTransporter();
  const from = process.env.SMTP_FROM || process.env.SMTP_USER || 'Jai Kishan Traders Security <no-reply@jaikishantraders.in>';

  const info = await transporter.sendMail({
    from,
    to,
    subject: 'Jai Kishan Traders — Admin Password Reset OTP',
    text: `Namaste ${name || 'Admin'},\n\nYour One-Time Password (OTP) to reset your Jai Kishan Traders Admin account password is: ${otp}\n\nThis OTP is valid for 10 minutes. Do not share it with anyone.\n`,
    html: `
      <div style="font-family:Segoe UI,Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:16px;background:#ffffff;">
        <h2 style="margin:0 0 8px;color:#065f46;">Jai Kishan Traders · Admin Security</h2>
        <p style="margin:0 0 16px;color:#334155;font-size:14px;">Namaste <strong>${name || 'Owner'}</strong>,</p>
        <p style="margin:0 0 16px;color:#334155;font-size:14px;">Use the verification OTP below to reset your Admin login password:</p>
        <div style="text-align:center;margin:20px 0;padding:16px;border-radius:12px;background:#ecfdf5;border:1px solid #a7f3d0;">
          <span style="font-size:30px;font-weight:800;letter-spacing:8px;color:#047857;font-family:monospace;">${otp}</span>
        </div>
        <p style="margin:0;color:#64748b;font-size:12px;">Valid for 10 minutes. If you did not request this reset, please ignore this email.</p>
      </div>
    `,
  });

  const previewUrl = isTest ? nodemailer.getTestMessageUrl(info) : null;
  if (previewUrl) {
    console.log(`[Mailer] Nodemailer Ethereal Preview URL (${to}): ${previewUrl}`);
  }
  return { messageId: info.messageId, previewUrl, isTest };
}
