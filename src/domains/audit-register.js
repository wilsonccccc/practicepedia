// PracticePedia's register of audit standards and rules: numbers, titles,
// licences and effective dates. Effective dates are recorded only where we
// read them on the issuer's page or an issuer release (source_url given);
// everything else says "check the live page". Checked 2026-12-05.

export const CHECKED_ON = '2026-12-05';

// ---------- PCAOB (quotable, unmodified, with attribution) ----------

export const PCAOB_INDEX_URL = 'https://pcaobus.org/oversight/standards/auditing-standards';
const QC_RELEASE = 'https://pcaobus.org/news-events/news-releases/news-release-detail/pcaob-postpones-effective-date-of-qc-1000-and-related-standards--rules--and-forms';
const AS1105_PAGE = 'https://pcaobus.org/oversight/standards/auditing-standards/details/AS1105';
const AS2310_PAGE = 'https://pcaobus.org/oversight/standards/auditing-standards/details/AS2310';

const QC_2026 = { text: 'Amended by the QC 1000 package; amendments effective December 15, 2026 (postponed from December 15, 2025).', source_url: QC_RELEASE, effective: '2026-12-15', basis: 'on' };

/** AS number -> { title, notes[] }. Series follow the PCAOB's reorganized numbering. */
export const PCAOB_AS = {
  1000: { title: 'General Responsibilities of the Auditor in Conducting an Audit' },
  1101: { title: 'Audit Risk' },
  1105: { title: 'Audit Evidence', notes: [
    { text: 'Paragraph .18 amendment effective for audits of fiscal years ending on or after June 15, 2025.', source_url: AS1105_PAGE, effective: '2025-06-15', basis: 'fy_ending' },
    { text: 'Paragraph .B2 amendment effective for fiscal years beginning on or after December 15, 2024.', source_url: AS1105_PAGE, effective: '2024-12-15', basis: 'fy_beginning' },
    { text: 'Amendments to .07, .08, .10, .13, .14, .15, .19, .A8 and new .10A effective for fiscal years beginning on or after December 15, 2025.', source_url: AS1105_PAGE, effective: '2025-12-15', basis: 'fy_beginning' },
  ] },
  1201: { title: 'Supervision of the Audit Engagement' },
  1206: { title: 'Dividing Responsibility for the Audit with Another Accounting Firm' },
  1210: { title: 'Using the Work of an Auditor-Engaged Specialist' },
  1215: { title: 'Audit Documentation', notes: [QC_2026] },
  1220: { title: 'Engagement Quality Review', notes: [QC_2026] },
  1301: { title: 'Communications with Audit Committees' },
  1305: { title: 'Communications About Control Deficiencies in an Audit of Financial Statements' },
  1310: { title: 'Notification of Termination of the Auditor-Issuer Relationship', notes: [{ ...QC_2026, text: 'New standard, effective December 15, 2026.' }] },
  2101: { title: 'Audit Planning', notes: [QC_2026] },
  2105: { title: 'Consideration of Materiality in Planning and Performing an Audit' },
  2110: { title: 'Identifying and Assessing Risks of Material Misstatement', notes: [QC_2026] },
  2201: { title: 'An Audit of Internal Control Over Financial Reporting That Is Integrated with An Audit of Financial Statements', notes: [QC_2026] },
  2301: { title: "The Auditor's Responses to the Risks of Material Misstatement" },
  2305: { title: 'Substantive Analytical Procedures' },
  2310: { title: "The Auditor's Use of Confirmation", notes: [
    { text: 'Current AS 2310 applies to audits of financial statements for fiscal years ending on or after June 15, 2025.', source_url: AS2310_PAGE, effective: '2025-06-15', basis: 'fy_ending' },
  ] },
  2315: { title: 'Audit Sampling', notes: [QC_2026] },
  2401: { title: 'Consideration of Fraud in a Financial Statement Audit' },
  2405: { title: 'Illegal Acts by Clients' },
  2410: { title: 'Related Parties' },
  2415: { title: "Consideration of an Entity's Ability to Continue as a Going Concern" },
  2501: { title: 'Auditing Accounting Estimates, Including Fair Value Measurements' },
  2503: { title: 'Auditing Derivative Instruments, Hedging Activities, and Investments in Securities' },
  2505: { title: "Inquiry of a Client's Lawyer Concerning Litigation, Claims, and Assessments" },
  2510: { title: 'Auditing Inventories' },
  2601: { title: "Consideration of an Entity's Use of a Service Organization" },
  2605: { title: 'Consideration of the Internal Audit Function' },
  2610: { title: 'Initial Audits—Communications Between Predecessor and Successor Auditors' },
  2701: { title: 'Auditing Supplemental Information Accompanying Audited Financial Statements' },
  2705: { title: 'Required Supplementary Information' },
  2710: { title: 'Other Information in Documents Containing Audited Financial Statements' },
  2801: { title: 'Subsequent Events' },
  2805: { title: 'Management Representations' },
  2810: { title: 'Evaluating Audit Results' },
  2815: { title: 'The Meaning of "Present Fairly in Conformity with Generally Accepted Accounting Principles"' },
  2820: { title: 'Evaluating Consistency of Financial Statements' },
  2905: { title: 'Subsequent Discovery of Facts Existing at the Date of the Auditor\'s Report' },
  2901: { title: 'Consideration of Omitted Procedures After the Report Date', notes: [{ ...QC_2026, text: 'Amended and retitled "Responding to Engagement Deficiencies After Issuance of the Auditor\'s Report", effective December 15, 2026.' }] },
  3101: { title: "The Auditor's Report on an Audit of Financial Statements When the Auditor Expresses an Unqualified Opinion" },
  3105: { title: 'Departures from Unqualified Opinions and Other Reporting Circumstances' },
  3110: { title: "Dating of the Independent Auditor's Report" },
  3305: { title: 'Special Reports' },
  3310: { title: 'Special Reports on Regulated Companies' },
  3315: { title: 'Reporting on Condensed Financial Statements and Selected Financial Data' },
  3320: { title: 'Association with Financial Statements' },
  4101: { title: 'Responsibilities Regarding Filings Under Federal Securities Statutes' },
  4105: { title: 'Reviews of Interim Financial Information', notes: [QC_2026] },
  6101: { title: 'Letters for Underwriters and Certain Other Requesting Parties' },
  6105: { title: 'Reports on the Application of Accounting Principles' },
  6110: { title: 'Compliance Auditing Considerations in Audits of Recipients of Governmental Financial Assistance' },
  6115: { title: 'Reporting on Whether a Previously Reported Material Weakness Continues to Exist' },
};

/** AS numbers that were real but have been superseded: verify says valid, with a note. */
export const PCAOB_RETIRED = {
  1205: { title: 'Part of the Audit Performed by Other Independent Auditors', note: 'Superseded by AS 1206 for audits of fiscal years ending on or after December 15, 2024.' },
  2502: { title: 'Auditing Fair Value Measurements and Disclosures', note: 'Superseded by AS 2501 (as amended) for audits of fiscal years ending on or after December 15, 2020.' },
};

/** Other PCAOB standards and rules, by citation. */
export const PCAOB_OTHER = {
  'QC 1000': { title: "A Firm's System of Quality Control", notes: [{ ...QC_2026, text: 'Effective December 15, 2026 (postponed one year). Until then the interim QC sections 20, 30 and 40 remain in effect.' }] },
  'EI 1000': { title: 'Integrity and Objectivity', notes: [{ ...QC_2026, text: 'Effective December 15, 2026.' }] },
  'Rule 3520': { title: 'Auditor Independence' },
  'Rule 3521': { title: 'Contingent Fees' },
  'Rule 3522': { title: 'Tax Transactions' },
  'Rule 3523': { title: 'Tax Services for Persons in Financial Reporting Oversight Roles' },
  'Rule 3524': { title: 'Audit Committee Pre-approval of Certain Tax Services' },
  'Rule 3525': { title: 'Audit Committee Pre-approval of Non-audit Services Related to Internal Control Over Financial Reporting' },
  'Rule 3526': { title: 'Communication with Audit Committees Concerning Independence' },
};

// ---------- AICPA (citation only) ----------

export const AICPA_SAS_URL = 'https://www.aicpa-cima.com/resources/download/aicpa-statements-on-auditing-standards-currently-effective';
const SAS_SOURCE = 'https://www.criadv.com/insight/aicpa-sas-141-149-audit-updates/';

export const AU_C = {
  200: 'Overall Objectives of the Independent Auditor and the Conduct of an Audit in Accordance With GAAS',
  210: 'Terms of Engagement',
  220: 'Quality Management for an Engagement Conducted in Accordance With GAAS',
  230: 'Audit Documentation',
  240: 'Consideration of Fraud in a Financial Statement Audit',
  250: 'Consideration of Laws and Regulations in an Audit of Financial Statements',
  260: "The Auditor's Communication With Those Charged With Governance",
  265: 'Communicating Internal Control Related Matters Identified in an Audit',
  300: 'Planning an Audit',
  315: 'Understanding the Entity and Its Environment and Assessing the Risks of Material Misstatement',
  320: 'Materiality in Planning and Performing an Audit',
  330: 'Performing Audit Procedures in Response to Assessed Risks and Evaluating the Audit Evidence Obtained',
  402: 'Audit Considerations Relating to an Entity Using a Service Organization',
  450: 'Evaluation of Misstatements Identified During the Audit',
  500: 'Audit Evidence',
  501: 'Audit Evidence: Specific Considerations for Selected Items',
  505: 'External Confirmations',
  510: 'Opening Balances: Initial Audit Engagements, Including Reaudit Engagements',
  520: 'Analytical Procedures',
  530: 'Audit Sampling',
  540: 'Auditing Accounting Estimates and Related Disclosures',
  550: 'Related Parties',
  560: 'Subsequent Events and Subsequently Discovered Facts',
  570: "The Auditor's Consideration of an Entity's Ability to Continue as a Going Concern",
  580: 'Written Representations',
  600: 'Special Considerations: Audits of Group Financial Statements',
  610: 'Using the Work of Internal Auditors',
  620: "Using the Work of an Auditor's Specialist",
  700: 'Forming an Opinion and Reporting on Financial Statements',
  701: "Communicating Key Audit Matters in the Independent Auditor's Report",
  705: "Modifications to the Opinion in the Independent Auditor's Report",
  706: "Emphasis-of-Matter Paragraphs and Other-Matter Paragraphs in the Independent Auditor's Report",
  720: "The Auditor's Responsibilities Relating to Other Information Included in Annual Reports",
  725: 'Supplementary Information in Relation to the Financial Statements as a Whole',
  730: 'Required Supplementary Information',
  800: 'Special Considerations: Audits of Financial Statements Prepared in Accordance With Special Purpose Frameworks',
  805: 'Special Considerations: Audits of Single Financial Statements and Specific Elements, Accounts, or Items of a Financial Statement',
  810: 'Engagements to Report on Summary Financial Statements',
  935: 'Compliance Audits',
};

/** Recent SASs: what they changed and when (as reported; confirm at the AICPA). */
export const SAS_EFFECTIVE = [
  { sas: 142, subject: 'Audit Evidence', auc: [500], effective: 'Periods ending on or after December 15, 2022', date: '2022-12-15', basis: 'period_ending' },
  { sas: 143, subject: 'Auditing Accounting Estimates and Related Disclosures', auc: [540], effective: 'Periods ending on or after December 15, 2023', date: '2023-12-15', basis: 'period_ending' },
  { sas: 144, subject: 'Use of Specialists and Pricing Information', auc: [501, 620], effective: 'Periods ending on or after December 15, 2023', date: '2023-12-15', basis: 'period_ending' },
  { sas: 145, subject: 'Understanding the Entity and Assessing the Risks of Material Misstatement', auc: [315], effective: 'Periods ending on or after December 15, 2023', date: '2023-12-15', basis: 'period_ending' },
  { sas: 146, subject: 'Quality Management for an Engagement', auc: [220], effective: 'Periods beginning on or after December 15, 2025', date: '2025-12-15', basis: 'period_beginning' },
  { sas: 147, subject: 'Inquiries of the Predecessor Auditor Regarding Fraud and Noncompliance', auc: [210], effective: 'Periods beginning on or after June 30, 2023', date: '2023-06-30', basis: 'period_beginning' },
  { sas: 148, subject: 'Amendment to Compliance Audits standard', auc: [935], effective: 'In line with SAS 142 and 145', date: null, basis: null },
  { sas: 149, subject: 'Audits of Group Financial Statements', auc: [600], effective: 'Periods ending on or after December 15, 2026', date: '2026-12-15', basis: 'period_ending' },
  { sas: 150, subject: 'External Confirmations', auc: [505], effective: 'Check the AICPA', date: null, basis: null },
].map((s) => ({ ...s, source_url: SAS_SOURCE }));

// ---------- Government: GAO and OMB (public domain) ----------

export const YELLOW_BOOK = {
  url: 'https://www.gao.gov/products/gao-24-106786',
  pdf: 'https://www.gao.gov/assets/gao-24-106786.pdf',
  citation: 'GAO, Government Auditing Standards: 2024 Revision (GAO-24-106786)',
  effective: 'Financial audits, attestation engagements, reviews of financial statements and performance audits beginning on or after December 15, 2025.',
  effective_date: '2025-12-15',
  chapters: {
    1: 'Foundation and Principles for the Use and Application of Government Auditing Standards',
    2: 'General Requirements for Complying with Government Auditing Standards',
    3: 'Ethics, Independence, and Professional Judgment',
    4: 'Competence and Continuing Professional Education',
    5: 'Quality Management',
    6: 'Standards for Financial Audits',
    7: 'Standards for Attestation Engagements and Reviews of Financial Statements',
    8: 'Fieldwork Standards for Performance Audits',
    9: 'Reporting Standards for Performance Audits',
  },
};

export const GREEN_BOOK = {
  url: 'https://www.gao.gov/products/gao-25-107721',
  pdf: 'https://www.gao.gov/assets/gao-25-107721.pdf',
  citation: 'GAO, Standards for Internal Control in the Federal Government (GAO-25-107721)',
  published: '2025-05-15',
  effective: 'Fiscal year 2026 and the FMFIA reports covering that year; early implementation permitted.',
  components: ['Control Environment', 'Risk Assessment', 'Control Activities', 'Information and Communication', 'Monitoring'],
  note: '2 CFR 200.303 points non-federal entities to the Green Book or the COSO framework for internal control over federal awards.',
};

export const UG_SUBPART_F = {
  '200.500': 'Purpose',
  '200.501': 'Audit requirements',
  '200.502': 'Basis for determining Federal awards expended',
  '200.503': 'Relation to other audit requirements',
  '200.504': 'Frequency of audits',
  '200.505': 'Sanctions',
  '200.506': 'Audit costs',
  '200.507': 'Program-specific audits',
  '200.508': 'Auditee responsibilities',
  '200.509': 'Auditor selection',
  '200.510': 'Financial statements',
  '200.511': 'Audit findings follow-up',
  '200.512': 'Report submission',
  '200.513': 'Responsibilities',
  '200.514': 'Scope of audit',
  '200.515': 'Audit reporting',
  '200.516': 'Audit findings',
  '200.517': 'Audit documentation',
  '200.518': 'Major program determination',
  '200.519': 'Criteria for Federal program risk',
  '200.520': 'Criteria for a low-risk auditee',
  '200.521': 'Management decision',
};

const UG_SOURCE = 'https://ohioauditor.gov/resources/docs/2024_UG_Update_Summary_Sept2024.pdf';

/** 2024 Uniform Guidance revision (89 FR 30046, April 22, 2024), as summarized by the Ohio Auditor of State. */
export const UG_2024 = {
  source_url: UG_SOURCE,
  awards_effective: '2024-10-01',
  single_audit_change: 'Applies to fiscal years beginning on or after October 1, 2024 (first year ends September 30, 2025).',
  thresholds: [
    { item: 'Single Audit threshold (2 CFR 200.501)', before: 750000, after: 1000000 },
    { item: 'Minimum Type A threshold (2 CFR 200.518)', before: 750000, after: 1000000 },
    { item: 'De minimis indirect cost rate (2 CFR 200.414(f))', before: '10% of MTDC', after: '15% of MTDC' },
    { item: 'Equipment threshold (2 CFR 200.1)', before: 5000, after: 10000 },
  ],
};

export const COMPLIANCE_SUPPLEMENT_URL = 'https://www.whitehouse.gov/omb/information-resources/guidance/compliance-supplement';

// ---------- Federal Audit Clearinghouse (public data, free key) ----------

export const FAC = {
  api: 'https://api.fac.gov',
  docs: 'https://fac.gov/api',
  dictionary: 'https://www.fac.gov/api/dictionary',
  terms: 'https://www.fac.gov/api/terms/',
};
