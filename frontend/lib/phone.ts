/** A Cameroonian mobile number as nine digits, or null when it is not one.
 *  Spaces and the 237 country code are accepted. */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("237")) digits = digits.slice(3);
  return /^6\d{8}$/.test(digits) ? digits : null;
}
