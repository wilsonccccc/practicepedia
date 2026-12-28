// PracticePedia: Accounting, United States. A register of recent FASB
// Accounting Standards Updates and their effective dates, so an agent can
// tell whether an ASU is required for a fiscal year. The ASU text, like the
// Codification, is © Financial Accounting Foundation: only the number, title,
// topic and dates are kept here, with a link to fasb.org.
//
// Source: KPMG's ASU effective-date table (March 2026) and its 2026 ASU list.
// That is a SECONDARY source (a firm's summary). Confirm each date in the ASU
// itself on fasb.org before relying on it.

export const CHECKED_ON = '2026-12-05';

export const ASU_SOURCES = {
  secondary: [
    { name: 'KPMG, ASU effective dates (March 2026)', url: 'https://kpmg.com/kpmg-us/content/dam/kpmg/frv/pdf/2026/asu-effective-dates.pdf', primary: false },
    { name: 'KPMG, 2026 ASUs', url: 'https://kpmg.com/us/en/frv/reference-library/asu/asu-2026.html', primary: false },
  ],
  confirm_at: { name: 'FASB, Accounting Standards Updates', url: 'https://www.fasb.org/standards/accounting-standards-updates', primary: true },
};

/**
 * dates.pbe / dates.other: fiscal years beginning after this date (annual).
 * interim: when interim periods start, where it differs and is recorded.
 * null for an entity type means the ASU does not apply to it.
 * rule: 'fiscal_years_beginning_after' (default), 'on_issuance',
 *       'formation_on_or_after' or 'contingent'.
 */
export const ASUS = [
  { asu: '2026-03', title: 'Fair value of equity securities with sale restrictions held by investment companies', asc: [820, 946], dates: { pbe: '2027-12-15', other: '2027-12-15' } },
  { asu: '2026-02', title: 'Environmental credits', asc: [818], dates: { pbe: '2027-12-15', other: '2028-12-15' } },
  { asu: '2026-01', title: 'Paid-in-kind dividends on preferred stock', asc: [505], dates: { pbe: '2026-12-15', other: '2026-12-15' } },
  { asu: '2025-12', title: 'Codification improvements', asc: [], dates: { pbe: '2026-12-15', other: '2026-12-15' } },
  { asu: '2025-11', title: 'Interim reporting: narrow-scope improvements', asc: [270], dates: { pbe: '2027-12-15', other: '2028-12-15' }, note: 'Applies to interim periods only; the dates are for interim periods within fiscal years beginning after the date shown.' },
  { asu: '2025-10', title: 'Accounting for government grants received by business entities', asc: [832], dates: { pbe: '2028-12-15', other: '2029-12-15' } },
  { asu: '2025-09', title: 'Hedge accounting improvements', asc: [815], dates: { pbe: '2026-12-15', other: '2027-12-15' } },
  { asu: '2025-08', title: 'Purchased loans', asc: [326, 310], dates: { pbe: '2026-12-15', other: '2026-12-15' } },
  { asu: '2025-07', title: 'Derivatives scope refinements and share-based noncash consideration from a customer', asc: [815, 606], dates: { pbe: '2026-12-15', other: '2026-12-15' } },
  { asu: '2025-06', title: 'Internal-use software: targeted improvements', asc: [350], keywords: ['software', 'cloud', 'internal-use', 'internal use', 'hosting', 'saas', 'implementation cost', 'website'], dates: { pbe: '2027-12-15', other: '2027-12-15' } },
  { asu: '2025-05', title: 'Credit losses on current accounts receivable and contract assets (practical expedient)', asc: [326, 310], dates: { pbe: '2025-12-15', other: '2025-12-15' } },
  { asu: '2025-04', title: 'Share-based consideration payable to a customer', asc: [606, 718], dates: { pbe: '2026-12-15', other: '2026-12-15' } },
  { asu: '2025-03', title: 'Determining the accounting acquirer when the acquiree is a variable interest entity', asc: [805, 810], dates: { pbe: '2026-12-15', other: '2026-12-15' } },
  { asu: '2025-02', title: 'Removal of SEC paragraphs following SAB 122', asc: [405], rule: 'on_issuance', effective_on: '2025-03-18', dates: { pbe: null, other: null } },
  { asu: '2025-01', title: 'Clarifying the effective date of ASU 2024-03', asc: [220], dates: { pbe: '2026-12-15', other: null }, interim: { pbe: '2027-12-15' } },
  { asu: '2024-04', title: 'Induced conversions of convertible debt', asc: [470], dates: { pbe: '2025-12-15', other: '2025-12-15' } },
  { asu: '2024-03', title: 'Disaggregation of income statement expenses (DISE)', asc: [220], dates: { pbe: '2026-12-15', other: null }, interim: { pbe: '2027-12-15' }, note: 'Public business entities only.' },
  { asu: '2024-02', title: 'Removing references to the Concepts Statements', asc: [], dates: { pbe: '2024-12-15', other: '2025-12-15' } },
  { asu: '2024-01', title: 'Profits interest and similar awards', asc: [718], dates: { pbe: '2024-12-15', other: '2025-12-15' } },
  { asu: '2023-09', title: 'Income tax disclosures', asc: [740], dates: { pbe: '2024-12-15', other: '2025-12-15' }, note: 'Annual disclosures.' },
  { asu: '2023-08', title: 'Crypto assets', asc: [350], keywords: ['crypto', 'digital asset', 'bitcoin', 'ether', 'token', 'stablecoin'], dates: { pbe: '2024-12-15', other: '2024-12-15' } },
  { asu: '2023-07', title: 'Segment reporting improvements', asc: [280], dates: { pbe: '2023-12-15', other: null }, interim: { pbe: '2024-12-15' }, note: 'Public entities (ASC 280 scope) only.' },
  { asu: '2023-06', title: 'Disclosure improvements (SEC disclosure update and simplification)', asc: [], rule: 'contingent', dates: { pbe: null, other: null }, note: 'Each amendment is effective when the SEC removes the related disclosure from Regulation S-X or S-K; an amendment lapses if the SEC has not done so by June 30, 2027.' },
  { asu: '2023-05', title: 'Joint venture formations', asc: [805, 323], rule: 'formation_on_or_after', effective_on: '2025-01-01', dates: { pbe: null, other: null }, note: 'Prospective, for joint ventures formed on or after January 1, 2025.' },
];

export const ENTITY_TYPES = {
  pbe: 'Public business entity (SEC filers and other PBEs)',
  other: 'All other entities (private companies, most not-for-profits, employee benefit plans)',
};

function lastYear(d) {
  const [y, m, day] = d.split('-');
  return `${Number(y) - 1}-${m}-${day}`;
}

/** Status of one ASU for an entity type and fiscal year (dates as YYYY-MM-DD). */
export function asuStatus(a, { entity_type, fiscal_year_begin }) {
  const base = { asu: `ASU ${a.asu}`, title: a.title };
  if (a.rule === 'contingent') return { ...base, status: 'contingent', why: a.note };
  if (a.rule === 'on_issuance') return { ...base, status: 'in_effect', why: `effective on issuance (${a.effective_on})` };
  if (a.rule === 'formation_on_or_after') return { ...base, status: 'prospective', why: a.note };
  if (!entity_type) return { ...base, status: 'give_entity_type' };
  const date = a.dates[entity_type];
  if (date === null || date === undefined) return { ...base, status: 'not_applicable', why: `does not apply to ${ENTITY_TYPES[entity_type].toLowerCase()}` };
  if (!fiscal_year_begin) return { ...base, status: 'give_fiscal_year', required_for_fiscal_years_beginning_after: date };
  const required = fiscal_year_begin > date;
  const firstYear = required && !(lastYear(fiscal_year_begin) > date);
  const interim = a.interim?.[entity_type];
  return {
    ...base,
    status: required ? (firstYear ? 'required_first_year' : 'required') : 'not_yet_required',
    required_for_fiscal_years_beginning_after: date,
    ...(interim ? { interim_periods_in_fiscal_years_beginning_after: interim } : {}),
    why: required
      ? `fiscal year beginning ${fiscal_year_begin} begins after ${date}`
      : `required for fiscal years beginning after ${date}; early adoption may be permitted (check the ASU)`,
  };
}

/**
 * ASUs touching the given ASC topics. An ASU about one subject inside a broad
 * topic (crypto assets and internal-use software both sit in ASC 350) is
 * kept only when the question's text names its subject.
 */
export function asusForTopic(ascNums, text) {
  const set = new Set(ascNums.map(Number));
  const lower = text ? String(text).toLowerCase() : null;
  return ASUS.filter((a) => a.asc.some((n) => set.has(n)) && (!lower || !a.keywords || a.keywords.some((k) => lower.includes(k))));
}

export function findAsu(year, num) {
  return ASUS.find((a) => a.asu === `${year}-${String(num).padStart(2, '0')}`);
}

export function sourceBlock() {
  return {
    sources: ASU_SOURCES.secondary.map((s) => ({ name: s.name, url: s.url, kind: 'secondary' })),
    confirm_at: { name: ASU_SOURCES.confirm_at.name, url: ASU_SOURCES.confirm_at.url, kind: 'primary' },
    source_quality: 'secondary: effective dates come from a firm summary; confirm in the ASU on fasb.org',
    checked_on: CHECKED_ON,
  };
}
