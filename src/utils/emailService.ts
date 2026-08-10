import * as brevo from "@getbrevo/brevo";
import { env } from "../config/env.js";
import { logger } from "./logger.js";
import { renderEmailTemplate } from "./emailTemplates.js";

const apiInstance = new brevo.TransactionalEmailsApi();
if (env.brevoApiKey) {
  apiInstance.setApiKey(brevo.TransactionalEmailsApiApiKeys.apiKey, env.brevoApiKey);
}

/** Best-effort send — never throws, so auth flows never break on a mail-provider hiccup. */
async function send(to: string, subject: string, html: string) {
  if (!env.brevoApiKey) {
    logger.warn({ to, subject }, "BREVO_API_KEY not set — skipping email send");
    return;
  }
  try {
    const email = new brevo.SendSmtpEmail();
    email.subject = subject;
    email.htmlContent = html;
    email.sender = { name: env.brevoSenderName, email: env.brevoSenderEmail };
    email.to = [{ email: to }];
    await apiInstance.sendTransacEmail(email);
  } catch (err) {
    logger.warn({ err, to }, "Failed to send email");
  }
}

export const emailService = {
  sendVerificationEmail(to: string, token: string) {
    const link = `${env.frontendUrl}/verify-email?token=${encodeURIComponent(token)}`;
    const html = renderEmailTemplate({
      preheader: "Verify your email to finish setting up your SchoolSync account.",
      heading: "Verify your email address",
      bodyHtml: "Welcome to SchoolSync! Confirm this is your email address to activate your account.",
      ctaLabel: "Verify email",
      ctaUrl: link,
      footnote: "This link expires in 24 hours. If you didn't create a SchoolSync account, you can ignore this email.",
    });
    return send(to, "Verify your SchoolSync email", html);
  },
  sendPasswordResetEmail(to: string, token: string) {
    const link = `${env.frontendUrl}/reset-password?token=${encodeURIComponent(token)}`;
    const html = renderEmailTemplate({
      preheader: "Reset your SchoolSync password.",
      heading: "Reset your password",
      bodyHtml: "We received a request to reset your SchoolSync password. Click below to choose a new one.",
      ctaLabel: "Reset password",
      ctaUrl: link,
      footnote: "This link expires in 1 hour. If you didn't request a password reset, you can ignore this email.",
    });
    return send(to, "Reset your SchoolSync password", html);
  },
};
