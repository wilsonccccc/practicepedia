// PracticePedia is country-specific by design. Every part (Audit, Tax,
// Accounting) reads the same setting, PRACTICEPEDIA_COUNTRY, and only the
// United States is built so far.

export const PRODUCT_NAME = 'PracticePedia';
export const TAGLINE = 'PracticePedia: cited answers for US audit, tax, and accounting';
export const CANONICAL_ORIGIN = 'https://practicepedia.ai';
/** A mailbox that is read today. Source sites (the SEC in particular) require a contact. */
export const CONTACT_EMAIL = 'hello@practicepedia.ai';
export const SOURCE_USER_AGENT = `PracticePedia (${CONTACT_EMAIL}; +${CANONICAL_ORIGIN})`;
export const SUPPORTED_COUNTRIES = ['US'];

/** Country from PRACTICEPEDIA_COUNTRY (default US). Throws for a country not built yet. */
export function countryFor(part) {
  const c = (process.env.PRACTICEPEDIA_COUNTRY || 'US').toUpperCase();
  if (!SUPPORTED_COUNTRIES.includes(c)) {
    throw new Error(`${PRODUCT_NAME}: ${part} supports these countries: ${SUPPORTED_COUNTRIES.join(', ')}. Got "${c}".`);
  }
  return c;
}

/** Words that show a question is about another country's law or standards. */
export const FOREIGN_HINT = /\b(ISA \d{3}|IAASB|IFRS|IAS \d{1,2}|CAS \d{3}|canad\w*|CRA|GST\/HST|HST|Income Tax Act|Excise Tax Act|ASPE|ASNPO|HMRC|united kingdom|\buk\b|australia\w*|european|\beu\b|VAT)\b/i;
