// Resend client singleton. Server-only.

import { Resend } from "resend";

let _client: Resend | null = null;

export function getResend(): Resend {
  if (!_client) {
    const key = process.env.RESEND_PUBLIC_KEY;
    if (!key) throw new Error("RESEND_PUBLIC_KEY is not set");
    _client = new Resend(key);
  }
  return _client;
}

export const FROM_ADDRESS = "hello@language.informededucation.com";
export const ADMIN_EMAIL = process.env.ADMIN_EMAIL ?? FROM_ADDRESS;
