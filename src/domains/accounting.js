// PracticePedia: Accounting, the third part of the PracticePedia line:
// US GAAP and SEC reporting sources for AI agents. Country-specific like
// Audit; only the United States is built. US GAAP is given by ASC citation
// only (the Codification is © Financial Accounting Foundation and is not
// served); SEC Regulation S-X is public and quoted from the eCFR; EDGAR shows
// how public companies disclose a topic and XBRL what they report.
// accounting-register.js adds recent ASUs and their effective dates.

import { PRODUCT_NAME } from './country.js';

export const PART = 'Accounting';

export const ASC = {
  205: 'Presentation of Financial Statements (incl. 205-40 Going Concern)', 230: 'Statement of Cash Flows',
  220: 'Income Statement: Reporting Comprehensive Income (220-40 expense disaggregation)',
  250: 'Accounting Changes and Error Corrections', 260: 'Earnings Per Share', 270: 'Interim Reporting', 280: 'Segment Reporting',
  310: 'Receivables', 326: 'Financial Instruments: Credit Losses', 330: 'Inventory', 340: 'Other Assets and Deferred Costs (340-40 contract costs)',
  350: 'Intangibles: Goodwill and Other (350-40 internal-use software)', 360: 'Property, Plant, and Equipment',
  323: 'Investments: Equity Method and Joint Ventures',
  405: 'Liabilities', 460: 'Guarantees', 410: 'Asset Retirement and Environmental Obligations', 450: 'Contingencies', 470: 'Debt',
  480: 'Distinguishing Liabilities from Equity', 505: 'Equity', 606: 'Revenue from Contracts with Customers',
  710: 'Compensation: General', 718: 'Compensation: Stock Compensation', 740: 'Income Taxes',
  805: 'Business Combinations (805-60 joint venture formations)', 810: 'Consolidation', 815: 'Derivatives and Hedging', 820: 'Fair Value Measurement',
  818: 'Environmental Credits', 830: 'Foreign Currency Matters', 832: 'Government Assistance', 842: 'Leases', 850: 'Related Party Disclosures', 855: 'Subsequent Events',
  946: 'Financial Services: Investment Companies', 958: 'Not-for-Profit Entities', 985: 'Software',
};

export const ASC_LINK = 'https://asc.fasb.org/';

export const SAB = {
  99: { topic: 'Topic 1.M', title: 'Materiality' },
  108: { topic: 'Topic 1.N', title: 'Considering the Effects of Prior Year Misstatements when Quantifying Misstatements in Current Year Financial Statements' },
  74: { topic: 'Topic 11.M', title: 'Disclosure of the Impact That Recently Issued Accounting Standards Will Have on the Financial Statements' },
};
export const SAB_LINK = 'https://www.sec.gov/rules-regulations/staff-guidance/staff-accounting-bulletins';

export const accounting = {
  id: 'accounting',
  name: `${PRODUCT_NAME}: ${PART}`,
  serverName: 'practicepedia-accounting',
  instructions: 'PracticePedia: cited answers for US audit, tax, and accounting. This server is the Accounting part: US GAAP by citation and SEC reporting rules. FASB Codification text is not quoted. It returns passages and citations. Research aid, not accounting advice.',
  titlePrefix: `${PRODUCT_NAME} ${PART}`,
  label: 'US GAAP and SEC financial reporting',
  country: 'US',
  coverage: 'GAAP and SEC sources',
  defaultJurisdiction: 'US',
  examples: '"ASC 842", "ASC 606-10-25-1", "ASU 2024-03", "Rule 5-02 of Regulation S-X", "17 CFR 210.4-08", "SAB 99"',
  scopeHint: ' Say whether the entity is a public business entity, a private company or a not-for-profit, and the fiscal year, so ASU effective dates can be checked. FASB Codification text is cited, never quoted.',
  disclaimer: 'Research aid, not accounting advice. ASC and ASU text is licensed and not served: read it at asc.fasb.org. Confirm the standard and effective date for the period reported.',
  topics: [
    { id: 'revenue', edgar: 'performance obligations', label: 'Revenue recognition', keywords: ['revenue', '606', 'performance obligation', 'contract with customer', 'variable consideration', 'principal versus agent', 'principal vs agent', 'deferred revenue', 'contract asset'], asc: [606, 340], sx: ['210.5-03'], xbrl: ['RevenueFromContractWithCustomerExcludingAssessedTax'] },
    { id: 'leases', edgar: 'right-of-use asset', label: 'Leases', keywords: ['lease', '842', 'right-of-use', 'rou asset', 'operating lease', 'finance lease'], asc: [842], sx: [], xbrl: ['OperatingLeaseLiability', 'OperatingLeaseRightOfUseAsset'] },
    { id: 'credit_losses', edgar: 'current expected credit loss', label: 'Credit losses and receivables (CECL)', keywords: ['cecl', 'credit loss', 'allowance for doubtful', 'bad debt', 'expected credit', 'receivable'], asc: [326, 310], sx: ['210.5-02'], xbrl: ['AccountsReceivableNetCurrent'] },
    { id: 'goodwill_intangibles', edgar: 'goodwill impairment', label: 'Goodwill, intangibles and impairment', keywords: ['goodwill', 'intangible', 'impairment', 'amortiz'], asc: [350, 360], sx: [], xbrl: ['Goodwill', 'GoodwillImpairmentLoss'] },
    { id: 'business_combinations', edgar: 'purchase price allocation', label: 'Business combinations and acquisitions', keywords: ['business combination', 'acquisition', 'purchase price allocation', 'bargain purchase', 'earnout', 'acquired business'], asc: [805], sx: ['210.3-05', '210.11-01'], xbrl: ['BusinessAcquisitionCostOfAcquiredEntityTransactionCosts'] },
    { id: 'income_taxes', edgar: 'valuation allowance', label: 'Income taxes (ASC 740)', keywords: ['income tax', 'tax footnote', 'income tax provision', 'deferred tax', 'valuation allowance', 'uncertain tax', 'asc 740', 'effective tax rate', 'tax provision'], asc: [740], sx: ['210.4-08'], xbrl: ['IncomeTaxExpenseBenefit', 'DeferredTaxAssetsValuationAllowance'] },
    { id: 'fair_value', edgar: 'Level 3', label: 'Fair value measurement', keywords: ['fair value', 'level 3', 'level 2', 'valuation technique', 'observable input'], asc: [820], sx: [], xbrl: [] },
    { id: 'stock_comp', edgar: 'share-based compensation', label: 'Stock-based compensation', keywords: ['stock compensation', 'stock-based', 'share-based', 'option', 'rsu', 'restricted stock', '718'], asc: [718], sx: [], xbrl: ['ShareBasedCompensation'] },
    { id: 'contingencies', edgar: 'loss contingency', label: 'Contingencies and commitments', keywords: ['contingenc', 'litigation', 'loss contingency', 'probable', 'commitment', 'guarantee', 'warranty'], asc: [450, 460], sx: ['210.4-08'], xbrl: [] },
    { id: 'ppe_inventory', edgar: 'net realizable value', label: 'Property, equipment and inventory', keywords: ['property, plant', 'pp&e', 'fixed asset', 'capitaliz', 'inventory', 'lower of cost', 'net realizable value', 'useful life'], asc: [360, 330], sx: ['210.5-02'], xbrl: ['PropertyPlantAndEquipmentNet', 'InventoryNet'] },
    { id: 'cash_flows', edgar: 'restricted cash', label: 'Cash flow statement and presentation', keywords: ['cash flow', 'statement of cash flows', 'operating activities', 'investing activities', 'financing activities', 'restricted cash'], asc: [230, 205], sx: ['210.5-02'], xbrl: ['NetCashProvidedByUsedInOperatingActivities'] },
    { id: 'consolidation', edgar: 'variable interest entity', label: 'Consolidation and variable interest entities', keywords: ['consolidat', 'variable interest', 'vie', 'noncontrolling interest', 'primary beneficiary', 'common control'], asc: [810], sx: ['210.3A-02'], xbrl: [] },
    { id: 'debt_equity', edgar: 'debt extinguishment', label: 'Debt, equity and EPS', keywords: ['debt', 'convertible', 'modification', 'extinguishment', 'covenant', 'equity', 'earnings per share', 'eps', 'warrant'], asc: [470, 480, 505, 260], sx: [], xbrl: ['LongTermDebt', 'EarningsPerShareDiluted'] },
    { id: 'errors_changes', edgar: 'revision of prior period', label: 'Error corrections, accounting changes and materiality', keywords: ['error correction', 'restatement', 'prior period', 'accounting change', 'change in estimate', 'materiality', 'little r', 'big r'], asc: [250], sx: [], sab: [99, 108], xbrl: [] },
    { id: 'nonprofit', edgar: 'donor restrictions', label: 'Not-for-profit accounting', keywords: ['not-for-profit', 'nonprofit', 'non-profit', 'net assets', 'donor restriction', 'contribution', 'grant revenue'], asc: [958], sx: [], xbrl: [] },
    { id: 'software_costs', edgar: 'capitalized software', label: 'Software costs: internal-use software, cloud computing and software for sale', keywords: ['software development', 'internal-use software', 'cloud computing arrangement', 'implementation cost', 'saas', 'capitalized software', '350-40', '985-20'], asc: [350, 985], sx: [], xbrl: ['CapitalizedComputerSoftwareNet'] },
    { id: 'segments', edgar: 'chief operating decision maker', label: 'Segment reporting', keywords: ['segment', 'codm', 'chief operating decision maker', 'reportable segment', '280'], asc: [280], sx: [], xbrl: ['SegmentReportingInformationRevenue'] },
    { id: 'expense_disaggregation', edgar: 'disaggregation of expenses', label: 'Income statement expense disaggregation (DISE)', keywords: ['disaggregation', 'dise', 'expense caption', 'relevant expense caption', '220-40', 'income statement expense'], asc: [220], sx: ['210.5-03'], xbrl: [] },
    { id: 'crypto', edgar: 'crypto assets', label: 'Crypto assets', keywords: ['crypto', 'bitcoin', 'digital asset', 'ether', 'stablecoin', '350-60'], asc: [350], sx: [], xbrl: ['CryptoAssetFairValueNoncurrent'] },
    { id: 'hedging', edgar: 'cash flow hedge', label: 'Derivatives and hedge accounting', keywords: ['derivative', 'hedge', 'hedging', 'swap', 'embedded derivative', '815'], asc: [815], sx: [], xbrl: [] },
    { id: 'government_grants', edgar: 'government grant', label: 'Government grants and assistance to business entities', keywords: ['government grant', 'government assistance', 'grant received', 'subsidy', '832', 'employee retention credit'], asc: [832], sx: [], xbrl: [] },
    { id: 'environmental_credits', edgar: 'environmental credits', label: 'Environmental credits (emission allowances, renewable energy credits)', keywords: ['environmental credit', 'emission allowance', 'carbon credit', 'renewable energy credit', 'rec ', 'cap-and-trade', '818'], asc: [818], sx: [], xbrl: [] },
    { id: 'joint_ventures', edgar: 'joint venture formation', label: 'Equity method and joint venture formations', keywords: ['joint venture', 'equity method', 'jv formation', '323', '805-60'], asc: [323, 805], sx: ['210.3-09'], xbrl: [] },
    { id: 'interim', edgar: 'interim period', label: 'Interim reporting', keywords: ['interim', 'quarterly', '10-q', '270'], asc: [270], sx: ['210.10-01'], xbrl: [] },
    { id: 'subsequent_events_rp', edgar: 'related party transactions', label: 'Subsequent events and related parties', keywords: ['subsequent event', 'related part'], asc: [855, 850], sx: [], xbrl: [] },
  ],
  citationTypes: ['asc', 'asu', 'cfr', 'sab'],
};

const ACCOUNTING_TYPES = new Set(['asc', 'asu', 'sab', 'cfr']);
/** PracticePedia: Accounting opens US GAAP and SEC citations only (17 CFR). */
export const accountingCitations = (cites) => cites.filter((c) => ACCOUNTING_TYPES.has(c.type) && (c.type !== 'cfr' || c.title === 17));

const BASIS = [
  ['government', /\b(city|county|township|municipal\w*|school district|state agency|state government|public university|special district|gasb|governmental)\b/i],
  ['ifrs', /\b(ifrs|ias \d+|foreign private issuer)\b/i],
  ['not_for_profit', /\b(nonprofit|non-profit|not-for-profit|charity|foundation|501\(c\)|nfp)\b/i],
  ['public_business_entity', /\b(public business entit\w*|pbes?|public compan\w*|publicly traded|listed|nasdaq|nyse|sec (?:filer|registrant)|registrant|issuer|10-k|10-q|ipo|s-1|conduit debt|broker-dealer)\b/i],
  ['private_company', /\b(private compan\w*|privately held|family-owned|startup|start-up|llc|small business|closely held|pe-backed|private equity)\b/i],
];

/** Which US reporting basis and which ASU effective-date column apply. */
export function detectReportingBasis(text) {
  const hit = BASIS.find(([, rx]) => rx.test(text));
  const fy = text.match(/\b(?:FY|fiscal(?: years?)?)\s*'?(20\d{2})\b/i) || text.match(/\b(20[12]\d)\b/);
  return { basis: hit ? hit[0] : null, fiscal_year: fy ? Number(fy[1]) : null, conduit: /conduit/i.test(text) };
}
