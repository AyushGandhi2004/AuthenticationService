const sgMail = require("@sendgrid/mail");
const { env } = require("../config/env");

if (env.sendgridApiKey) {
  sgMail.setApiKey(env.sendgridApiKey);
}

async function sendEmail({ to, subject, html, text }) {
  if (!env.sendgridApiKey) {
    console.warn("SendGrid is not configured. Email skipped for:", to, subject);
    return;
  }

  await sgMail.send({
    to,
    from: env.emailFrom,
    subject,
    text,
    html
  });
}

async function sendVerificationEmail(email, token) {
  const url = `${env.frontendBaseUrl}/verify-email?token=${encodeURIComponent(token)}`;
  await sendEmail({
    to: email,
    subject: "Verify your account",
    text: `Verify your account by opening: ${url}`,
    html: `<p>Click to verify your account:</p><p><a href="${url}">${url}</a></p><p>This link expires in 10 minutes.</p>`
  });
}

async function sendPasswordResetEmail(email, token) {
  const url = `${env.frontendBaseUrl}/reset-password?token=${encodeURIComponent(token)}`;
  await sendEmail({
    to: email,
    subject: "Reset your password",
    text: `Reset your password: ${url}`,
    html: `<p>Reset your password here:</p><p><a href="${url}">${url}</a></p><p>This link expires in 10 minutes.</p>`
  });
}

async function sendSecurityAlert(email, message) {
  await sendEmail({
    to: email,
    subject: "Security alert",
    text: message,
    html: `<p>${message}</p>`
  });
}

module.exports = {
  sendVerificationEmail,
  sendPasswordResetEmail,
  sendSecurityAlert
};
