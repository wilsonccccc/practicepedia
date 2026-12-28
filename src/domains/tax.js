// PracticePedia: Tax, the second part of the PracticePedia line: cited US
// federal tax sources for AI agents. Country-specific like Audit; only the
// United States is built. Each topic lists the primary sources a careful
// preparer opens first (Code, regulations, IRS publications and forms); the
// research tool reads them live, and tax-register.js adds dated law changes.

import { PRODUCT_NAME } from './country.js';

export const PART = 'Tax';

export const tax = {
  id: 'tax',
  name: `${PRODUCT_NAME}: ${PART}`,
  serverName: 'practicepedia-tax',
  instructions: 'PracticePedia: cited answers for US audit, tax, and accounting. This server is the Tax part: the Internal Revenue Code, Treasury regulations, and IRS guidance. United States federal tax only. It returns passages and citations. Research aid, not tax advice.',
  titlePrefix: `${PRODUCT_NAME} ${PART}`,
  label: 'US federal tax',
  country: 'US',
  coverage: 'federal tax sources',
  defaultJurisdiction: 'us_federal',
  keepJurisdictions: ['us_state'],
  examples: '"IRC 179", "Treas. Reg. 1.274-12", "Rev. Proc. 2025-32", "Notice 2026-11", "Publication 946", "Form 4562"',
  scopeHint: ' Say who the taxpayer is (individual, sole proprietor, partnership, S corporation, C corporation, exempt organization, trust) and the tax year: many 2025 law changes turn on dates.',
  disclaimer: 'Research aid, not tax advice. Confirm the law and amounts in force for the tax year in question; federal tax law changed substantially in 2025.',
  topics: [
    { id: 'depreciation', label: 'Depreciation, bonus depreciation and section 179',
      keywords: ['depreciat', 'section 179', 'bonus', 'macrs', 'cost recovery', 'fixed asset', 'expensing', 'de minimis safe harbor', 'capitaliz', 'qualified production property', '168(k)', '168(n)'],
      irc: ['179', '168', '167'], regs: ['1.168(k)-1', '1.263(a)-1'], pubs: ['946'], forms: ['4562'] },
    { id: 'meals_travel', label: 'Meals, entertainment, travel and vehicle expenses',
      keywords: ['meal', 'entertainment', 'travel', 'per diem', 'mileage', 'vehicle', 'car ', 'automobile', 'lodging'],
      irc: ['274', '162', '280F'], regs: ['1.274-12', '1.274-11'], pubs: ['463'], forms: [] },
    { id: 'home_office', label: 'Home office deduction',
      keywords: ['home office', 'business use of home', 'spare bedroom', 'workspace in the home'],
      irc: ['280A'], regs: [], pubs: ['587'], forms: ['8829'] },
    { id: 'qbi', label: 'Qualified business income deduction (199A)',
      keywords: ['199a', 'qbi', 'qualified business income', 'pass-through deduction', 'sstb', 'specified service'],
      irc: ['199A'], regs: ['1.199A-1', '1.199A-5'], pubs: [], forms: ['8995', '8995-A'] },
    { id: 'research_credit', label: 'Research credit and research expenses (sections 41, 174 and 174A)',
      keywords: ['r&d', 'research credit', 'research and development', 'section 174', '174a', 'research expenditure', 'experimental', 'qualified research'],
      irc: ['41', '174'], regs: ['1.41-4'], pubs: [], forms: ['6765'] },
    { id: 's_corp', label: 'S corporations, shareholder basis and reasonable compensation',
      keywords: ['s corp', 's-corp', 's corporation', '1120-s', '1120s', 'reasonable compensation', 'shareholder basis', 'k-1', 'distributions'],
      irc: ['1366', '1367', '1368', '1361'], regs: ['1.1367-1', '1.1368-1'], pubs: [], forms: ['1120-S', '7203'] },
    { id: 'partnership', label: 'Partnerships and LLCs taxed as partnerships',
      keywords: ['partnership', 'llc', '1065', 'partner', 'capital account', 'guaranteed payment', 'section 704', 'section 754'],
      irc: ['704', '707', '752', '754'], regs: ['1.704-1', '1.752-1'], pubs: ['541'], forms: ['1065'] },
    { id: 'c_corp', label: 'C corporations: corporate tax, dividends and charitable limits',
      keywords: ['c corp', 'c-corp', '1120 ', 'corporate tax', 'corporate rate', 'dividends received', 'accumulated earnings', 'personal holding'],
      irc: ['11', '243', '531'], regs: [], pubs: ['542'], forms: ['1120'] },
    { id: 'worker_classification', label: 'Payroll taxes, worker classification and 1099 reporting',
      keywords: ['1099', 'contractor', 'employee or', 'worker classification', 'payroll tax', 'withholding', 'fica', 'futa', 'w-2', 'backup withholding', 'information return', 'educational assistance'],
      irc: ['3121', '3401', '6041', '6041A', '6050W'], regs: ['31.3121(d)-1', '1.6041-1'], pubs: ['15', '15-A', '1779'], forms: ['1099-NEC', 'SS-8'] },
    { id: 'penalties', label: 'Estimated tax, penalties and interest',
      keywords: ['penalty', 'penalties', 'estimated tax', 'underpayment', 'late filing', 'late payment', 'first-time abatement', 'reasonable cause', 'interest on'],
      irc: ['6651', '6654', '6655', '6662'], regs: ['301.6651-1'], pubs: ['505'], forms: ['2210', '2220'] },
    { id: 'capital_gains', label: 'Capital gains, sales of business property, like-kind exchanges and opportunity zones',
      keywords: ['capital gain', 'capital loss', 'section 1231', '1031', 'like-kind', 'sale of business', 'recapture', 'holding period', 'basis', 'opportunity zone', 'qof'],
      irc: ['1001', '1221', '1231', '1245', '1031'], regs: ['1.1031(a)-1'], pubs: ['544', '550'], forms: ['4797', '8824', '8949'] },
    { id: 'accounting_methods', label: 'Tax accounting methods, inventory, changes in method and business losses',
      keywords: ['accounting method', 'cash method', 'accrual method', 'form 3115', 'change in method', 'inventory', '263a', 'unicap', 'small business taxpayer', 'gross receipts test', 'excess business loss', '461(l)'],
      irc: ['446', '448', '471', '263A', '481', '461'], regs: ['1.446-1', '1.471-1'], pubs: ['538'], forms: ['3115'] },
    { id: 'interest_limitation', label: 'Business interest limitation (163(j))',
      keywords: ['163(j)', 'business interest', 'interest expense limitation', 'adjusted taxable income'],
      irc: ['163'], regs: ['1.163(j)-2'], pubs: [], forms: ['8990'] },
    { id: 'charitable_nonprofit', label: 'Charitable contributions and exempt organizations',
      keywords: ['charitable', 'donation', 'nonprofit', 'non-profit', '501(c)', 'exempt organization', 'form 990', 'ubti', 'unrelated business'],
      irc: ['170', '501', '511', '512'], regs: ['1.170A-13'], pubs: ['526', '557'], forms: ['990'] },
    { id: 'individual_deductions', label: 'Individual deductions: standard deduction, SALT, tips, overtime, car loan interest and seniors',
      keywords: ['standard deduction', 'itemiz', 'salt', 'state and local tax', 'tips', 'overtime', 'car loan', 'auto loan', 'senior deduction', '65 or older', 'age 65', 'gambling', 'wagering'],
      irc: ['63', '164'], regs: [], pubs: ['17', '501'], forms: ['1040'] },
    { id: 'clean_energy', label: 'Clean vehicle and home energy credits',
      keywords: ['electric vehicle', 'ev credit', 'clean vehicle', '30d', 'home energy', 'solar', 'heat pump', '25c', '25d', 'energy credit'],
      irc: ['30D', '25C', '25D', '45W'], regs: [], pubs: [], forms: ['8936', '5695'] },
    { id: 'estate_gift', label: 'Estate and gift tax',
      keywords: ['estate tax', 'gift tax', 'annual exclusion', 'lifetime exemption', 'basic exclusion', 'form 709', 'form 706', 'portability'],
      irc: ['2010', '2503', '2001'], regs: [], pubs: ['559'], forms: ['709', '706'] },
    { id: 'sales_tax_us', label: 'US state sales and use tax (pointer only)',
      keywords: ['sales tax', 'use tax', 'nexus', 'wayfair', 'marketplace facilitator', 'resale certificate', 'exemption certificate'],
      irc: [], regs: [], pubs: [], forms: [], state: true },
  ],
  // Citation types this server can open with get_source.
  citationTypes: ['irc', 'cfr', 'irs_guidance', 'irs_pub', 'irs_form'],
};

const TAX_TYPES = new Set(['irc', 'cfr', 'irs_guidance', 'irs_pub', 'irs_form']);
/** PracticePedia: Tax opens US federal tax citations only (26 and 31 CFR). */
export const taxCitations = (cites) => cites.filter((c) => TAX_TYPES.has(c.type) && (c.type !== 'cfr' || [26, 31].includes(c.title)));

export const STATE_NOTE = {
  citation: 'State revenue department',
  title: 'US state taxes: read the state statute and the revenue department guidance',
  url: 'https://www.streamlinedsalestax.org/',
  note: 'PracticePedia: Tax does not ingest state law yet. Statutes are public, but each state publishes differently and some administrative codes carry terms. The Streamlined Sales Tax site lists member-state rate and boundary files.',
};

const ENTITY = [
  ['exempt_organization', /\b(nonprofit|non-profit|not-for-profit|charity|501\(c\)|exempt organi[sz]ation|foundation|form 990)\b/i, 'Form 990 (990-T for unrelated business income)'],
  ['s_corporation', /\b(s[- ]?corp\w*|1120-?s)\b/i, 'Form 1120-S; shareholders get Schedule K-1'],
  ['partnership', /\b(partnership|multi-member llc|1065|partners)\b/i, 'Form 1065; partners get Schedule K-1'],
  ['trust_or_estate', /\b(trust|estate of|decedent|1041)\b/i, 'Form 1041 (Form 706 or 709 for transfer taxes)'],
  ['c_corporation', /\b(c[- ]?corp\w*|corporation|1120)\b/i, 'Form 1120'],
  ['sole_proprietor', /\b(sole proprietor\w*|schedule c|self-employed|freelanc\w*|single-member llc|independent contractor|gig)\b/i, 'Form 1040 with Schedule C and Schedule SE'],
  ['individual', /\b(individual|employee|wage earner|married|single filer|head of household|retiree|household|1040|my client|taxpayer)\b/i, 'Form 1040'],
];

/** From a short description, which US taxpayer type, return and law changes are in play. */
export function detectTaxpayer(text) {
  const hit = ENTITY.find(([, rx]) => rx.test(text));
  const year = Number((text.match(/\b(20[12]\d)\b/) || [])[1]) || null;
  return {
    entity: hit ? hit[0] : null,
    return_form: hit ? hit[2] : null,
    tax_year: year,
    foreign: /\b(canad\w*|cra|gst\/hst|hst|uk|united kingdom|australia\w*|vat)\b/i.test(text),
    state: /\b(sales tax|use tax|nexus|state income tax|franchise tax)\b/i.test(text),
  };
}
