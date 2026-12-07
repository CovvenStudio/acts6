/** Phone numbers are Portuguese for now: +351 and 9 digits, stored as "+351 912 345 678". */
export const PHONE_PREFIX = "+351";

/** The 9 local digits of a stored number (drops +351/00351/351 and anything that is not a digit). */
export function localDigits(phone: string | null | undefined) {
  const digits = (phone ?? "").replace(/\D/g, "").replace(/^(00)?351(?=\d{9}$)/, "");
  return digits.slice(0, 9);
}

/** "912345678" → "912 345 678" (partial input is grouped as typed). */
export function groupDigits(digits: string) {
  return digits.replace(/(\d{3})(?=\d)/g, "$1 ").trim();
}

/** What gets saved: "+351 912 345 678", or "" when nothing was typed. */
export function storedPhone(local: string) {
  const digits = localDigits(local);
  return digits ? `${PHONE_PREFIX} ${groupDigits(digits)}` : "";
}

/** Number for wa.me links: 351 followed by the 9 digits. */
export function whatsappNumber(phone: string | null | undefined) {
  const digits = localDigits(phone);
  return digits ? `351${digits}` : "";
}
