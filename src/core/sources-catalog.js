// What each server reads, and on what terms. Shown by verify_citation with no citation.

const PD = 'public-domain';
export const SOURCES = {
  // PracticePedia: Tax, United States.
  tax: [
    { name: 'Internal Revenue Code (26 U.S.C.)', via: 'House OLRC (uscode.house.gov), GovInfo as fallback', license: PD, kind: 'primary', freshness: 'OLRC shows the "current through" public law; the GovInfo annual edition can lag new laws.' },
    { name: 'Treasury Regulations (26 CFR)', via: 'eCFR API', license: PD, kind: 'primary', freshness: 'Daily; eCFR is unofficial.' },
    { name: 'IRS publications and form instructions', via: 'irs.gov pages', license: PD, kind: 'primary (official guidance, not law)', freshness: 'As posted by the IRS.' },
    { name: 'Rev. Procs, Rev. Ruls, Notices', via: 'irs.gov/pub/irs-drop', license: PD, kind: 'primary', freshness: 'Existence and link only in v0.1 (PDF text not parsed).' },
    { name: 'Federal Register (IRS and Treasury rulemaking)', via: 'federalregister.gov API', license: PD, kind: 'primary', freshness: 'Daily.' },
    { name: 'Law-change register: Pub. L. 119-21 (July 4, 2025) and later IRS guidance', via: 'PracticePedia register (status)', license: PD, kind: 'mixed: each entry names its sources and marks secondary ones', freshness: 'Checked 2026-12-05. Effective dates mostly from IRS pages; some amounts from a BDO summary (secondary).' },
    { name: 'Yearly amounts for 2025 and 2026', via: 'PracticePedia register (taxpayer, with tax_year)', license: PD, kind: 'mostly primary (Rev. Proc. 2025-32, Rev. Proc. 2024-40); secondary items are marked', freshness: 'Checked 2026-12-05.' },
    { name: 'US Tax Court and federal tax cases', via: 'CourtListener API, customer-supplied token', license: PD, kind: 'primary', freshness: 'Off unless COURTLISTENER_TOKEN is set; CourtListener requires an agreement for paid products.' },
    { name: 'US state taxes', via: 'Pointer only', license: 'link-only', kind: 'pointer', freshness: 'Not ingested yet.' },
  ],
  // PracticePedia, United States edition.
  audit: [
    { name: 'PCAOB Auditing Standards (AS 1000 to 6115)', via: 'pcaobus.org pages', license: 'reuse-with-conditions', freshness: 'Read live; quoted unmodified with PCAOB attribution. Effective-date changes recorded for AS 1105, 2310 and the QC 1000 package.' },
    { name: 'PCAOB QC 1000, EI 1000 and independence rules 3520 to 3526', via: 'Number, title, effective date and link', license: 'reuse-with-conditions', freshness: 'QC 1000 and EI 1000 effective December 15, 2026 (postponed).' },
    { name: 'SEC Regulation S-X Rule 2-01 (auditor independence)', via: 'eCFR API (17 CFR 210.2-01)', license: PD, freshness: 'Daily; eCFR is unofficial.' },
    { name: 'AICPA AU-C sections and recent SASs (142 to 150)', via: 'Number, title and effective date', license: 'citation-only', freshness: 'Text not served: AICPA terms object to AI use without a licence. SAS dates as reported by a CPA firm summary; confirm with the AICPA.' },
    { name: 'GAO Yellow Book, 2024 revision (GAGAS)', via: 'Chapter references and PDF link', license: PD, freshness: 'Effective for engagements beginning on or after December 15, 2025. Paragraph text not extracted yet.' },
    { name: 'GAO Green Book (GAO-25-107721)', via: 'Reference and link', license: PD, freshness: 'Effective for fiscal year 2026.' },
    { name: 'Uniform Guidance (2 CFR 200), Subpart F Single Audit', via: 'eCFR API', license: PD, freshness: 'Daily; 2024 revision thresholds recorded ($1,000,000 for fiscal years beginning on or after October 1, 2024).' },
    { name: 'OMB Compliance Supplement', via: 'Link', license: PD, freshness: 'Link only.' },
    { name: 'Federal Audit Clearinghouse (filed Single Audits, findings, federal awards)', via: 'api.fac.gov, customer-supplied key', license: PD, freshness: 'Off unless FAC_API_KEY (free api.data.gov key) is set.' },
  ],
  // PracticePedia: Accounting, United States.
  accounting: [
    { name: 'FASB Accounting Standards Codification', via: 'Topic map and link', license: 'citation-only', kind: 'primary (cited, not served)', freshness: 'Text not served: © Financial Accounting Foundation. Read free at asc.fasb.org.' },
    { name: 'FASB Accounting Standards Updates (2023-05 to 2026-03)', via: 'PracticePedia register (status)', license: 'citation-only', kind: 'secondary for dates: KPMG ASU effective-date table (March 2026); confirm in the ASU at fasb.org', freshness: 'Checked 2026-12-05.' },
    { name: 'SEC Regulation S-X (17 CFR 210)', via: 'eCFR API', license: PD, kind: 'primary', freshness: 'Daily; eCFR is unofficial.' },
    { name: 'SEC Staff Accounting Bulletins', via: 'Link', license: PD, kind: 'primary (staff views)', freshness: 'Link only in v0.1.' },
    { name: 'EDGAR full-text search', via: 'efts.sec.gov', license: PD, kind: 'practice examples, not authority', freshness: 'Filings from 2001 on.' },
    { name: 'XBRL company facts', via: 'data.sec.gov', license: PD, kind: 'as filed', freshness: 'As filed.' },
    { name: 'GASB standards and IFRS', via: 'Not covered', license: 'citation-only', kind: 'out of scope', freshness: 'PracticePedia: Accounting is US GAAP and SEC only.' },
  ],
};
