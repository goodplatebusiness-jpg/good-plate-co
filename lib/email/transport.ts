import nodemailer from "nodemailer";
import {
  assertEmailServerOnly,
  type EnabledBusinessEmailConfig,
} from "./config.ts";

export interface BusinessEmailMessage {
  from: string;
  to: readonly string[];
  subject: string;
  text: string;
  html: string;
}

export interface BusinessEmailSendResult {
  messageId: string | null;
}

export interface BusinessEmailTransport {
  sendMail(message: BusinessEmailMessage): Promise<BusinessEmailSendResult>;
}

/**
 * Creates a Nodemailer SMTP transport from validated server-side email configuration.
 * Enforces explicit socket/connection/greeting timeouts so hung relays fail cleanly.
 */
export function createNodemailerTransport(
  config: EnabledBusinessEmailConfig
): BusinessEmailTransport {
  assertEmailServerOnly();

  const transporter = nodemailer.createTransport({
    host: config.smtpHost,
    port: config.smtpPort,
    secure: config.smtpSecure,
    auth: {
      user: config.smtpUser,
      pass: config.smtpPassword,
    },
    connectionTimeout: config.timeoutMs,
    greetingTimeout: config.timeoutMs,
    socketTimeout: config.timeoutMs,
  });

  return {
    async sendMail(message: BusinessEmailMessage): Promise<BusinessEmailSendResult> {
      const info = await transporter.sendMail({
        from: message.from,
        to: message.to.join(", "),
        subject: message.subject,
        text: message.text,
        html: message.html,
      });

      const rawId =
        info && typeof info.messageId === "string" ? info.messageId.trim() : "";
      return {
        messageId: rawId.length > 0 ? rawId : null,
      };
    },
  };
}
