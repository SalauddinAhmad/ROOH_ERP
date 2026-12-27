// Reads what a person types in a money, hours or percent box. Every such box uses these two functions.

/** Keeps digits and one decimal point: "1,500.50" → "1500.50". More decimals than allowed are cut off. */
export function cleanAmount(text: string, options: { decimals?: number; negative?: boolean } = {}) {
  const { decimals = 2, negative = false } = options;
  const sign = negative && text.trim().startsWith("-") ? "-" : "";
  const [digits = "", ...rest] = text.replace(/[^\d.]/g, "").split(".");
  const whole = digits.replace(/^0+(?=\d)/, "");
  if (!rest.length || decimals === 0) return sign + whole;
  return `${sign}${whole}.${rest.join("").slice(0, decimals)}`;
}

/** The number in a cleaned box; an empty or unfinished box counts as 0. */
export const amountOf = (text: string) => Number(text) || 0;

/** Cuts off the tiny errors of adding decimals: 0.1 + 0.2 → 0.3. */
export const roundTaka = (amount: number) => Math.round(amount * 100) / 100;
