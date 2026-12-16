import nodemailer from "nodemailer";

export type OutboundMail = {
  to: string;
  subject: string;
  text: string;
  idempotencyKey: string;
};

export type MailDelivery = {
  ok: boolean;
  attempts: number;
  skipped: "unconfigured" | "invalid-recipient" | "duplicate" | null;
};

type MailSender = (message: { from: string; to: string; subject: string; text: string }) => Promise<void>;

const sentKeys = new Set<string>();
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export function gmailFromAddress(): { from: string; user: string } | null {
  const user = process.env.GMAIL_SMTP_USER?.trim().toLowerCase() ?? "";
  const pass = readAppPassword();
  const fromName = (process.env.GMAIL_FROM_NAME?.trim() || "孔版印務社").replace(/[<>\r\n]/g, "");
  if (!user.includes("@") || pass.length < 16 || !fromName) return null;
  return { from: `${fromName} <${user}>`, user };
}

export function readAppPassword(): string {
  let value = (process.env.GMAIL_APP_PASSWORD ?? "").trim();
  if (
    (value.startsWith('"') && value.endsWith('"')) ||
    (value.startsWith("'") && value.endsWith("'"))
  ) {
    value = value.slice(1, -1).trim();
  }
  return value.replace(/\s/g, "");
}

export function isDeliverableMailbox(address: string): boolean {
  const email = address.trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && !email.endsWith(".local");
}

function isAuthFailure(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; responseCode?: unknown; message?: unknown };
  if (record.code === "EAUTH" || record.responseCode === 535) return true;
  const message = typeof record.message === "string" ? record.message : "";
  return message.includes("Invalid login") || message.includes("Username and Password not accepted");
}

export async function deliverMail(
  message: OutboundMail,
  options?: {
    send?: MailSender;
    sent?: Set<string>;
    sleep?: (ms: number) => Promise<void>;
    attempts?: number;
  },
): Promise<MailDelivery> {
  const recipient = message.to.trim().toLowerCase();
  if (!isDeliverableMailbox(recipient)) {
    return { ok: false, attempts: 0, skipped: "invalid-recipient" };
  }
  const identity = gmailFromAddress();
  if (!identity) {
    return { ok: false, attempts: 0, skipped: "unconfigured" };
  }
  const sent = options?.sent ?? sentKeys;
  if (sent.has(message.idempotencyKey)) {
    return { ok: true, attempts: 0, skipped: "duplicate" };
  }
  const send = options?.send ?? ((payload) => sendWithGmail(payload));
  const sleep = options?.sleep ?? defaultSleep;
  const attempts = options?.attempts ?? 3;
  let lastError: unknown;
  let usedAttempts = 0;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    usedAttempts = attempt;
    try {
      await send({ from: identity.from, to: recipient, subject: message.subject, text: message.text });
      sent.add(message.idempotencyKey);
      return { ok: true, attempts: attempt, skipped: null };
    } catch (error) {
      lastError = error;
      if (isAuthFailure(error) || attempt === attempts) break;
      await sleep(200 * attempt);
    }
  }
  const pass = readAppPassword();
  const rawDetail = lastError instanceof Error ? lastError.message : "unknown";
  const detail = pass ? rawDetail.replaceAll(pass, "[redacted]") : rawDetail;
  console.error("gmail send failed", { key: message.idempotencyKey, attempts: usedAttempts, detail });
  return { ok: false, attempts: usedAttempts, skipped: null };
}

async function sendWithGmail(message: { from: string; to: string; subject: string; text: string }): Promise<void> {
  const user = process.env.GMAIL_SMTP_USER?.trim().toLowerCase() ?? "";
  const pass = readAppPassword();
  const transport = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user, pass },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
  });
  await transport.sendMail(message);
}
