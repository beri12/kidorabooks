type Rule = { dial: string; national: RegExp; format: (n: string) => string };

/** Add a country here (and a `countries` row) to accept its numbers. */
const RULES: Record<string, Rule> = {
  // Ethio telecom mobiles start with 9, Safaricom Ethiopia with 7.
  ET: { dial: "251", national: /^[79]\d{8}$/, format: (n) => `${n.slice(0, 2)} ${n.slice(2, 5)} ${n.slice(5)}` },
};

/** Accepts 0911…, 911…, 251911…, +251 91 1…, 00251…. Returns E.164 or null. */
export function normalizePhone(input: string, country = "ET"): string | null {
  const rule = RULES[country];
  if (!rule) return null;
  let d = input.replace(/[\s().-]/g, "").replace(/^\+/, "").replace(/^00/, "");
  if (!/^\d+$/.test(d)) return null;
  if (d.startsWith(rule.dial)) d = d.slice(rule.dial.length);
  d = d.replace(/^0/, "");
  return rule.national.test(d) ? `+${rule.dial}${d}` : null;
}

export function formatPhone(e164: string) {
  for (const r of Object.values(RULES)) {
    if (e164.startsWith(`+${r.dial}`)) return `+${r.dial} ${r.format(e164.slice(r.dial.length + 1))}`;
  }
  return e164;
}
