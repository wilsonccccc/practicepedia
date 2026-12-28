// A fake network for tests. Response shapes follow each API's documented
// format (checked against live responses on 2026-12-05); the legal text is
// short placeholder wording, not real statute text.

export const calls = [];

const json = (o) => ({ status: 200, body: JSON.stringify(o) });
const html = (s) => ({ status: 200, body: s });

// Sections whose page carries the source credit and editorial notes after the
// statute text, the way real U.S. Code pages do. The notes repeat the words of
// a typical question, so an excerpt taken from them would look on point.
const USC_NOTES = {
  168: '<p>(Aug. 16, 1954, ch. 736, 68A Stat. 51; Pub. L. 99-514, title II, Oct. 22, 1986.)</p><p>Editorial Notes</p><p>Amendments</p><p>1986—Placeholder transition note: section 179 expensing limit for a C corporation in tax year 2026, placeholder.</p>',
  11: '<p>(Aug. 16, 1954, ch. 736, 68A Stat. 9.)</p><p>Amendments</p><p>2017—Placeholder amendment note: section 179 expensing limit for a C corporation in tax year 2026, placeholder.</p>',
};
const USC_BODY = {
  // Long enough to split into windows, like the real section: a general rule,
  // an off-topic part that shares only generic words with a § 179 question
  // (the live case: tax-exempt and foreign users, biofuel plant property),
  // and the bonus depreciation part.
  168: [
    '<p>(a) General rule. Placeholder text on the deduction for tangible property placed in service, determined by the applicable method, recovery period and convention.</p>',
    '<p>(b) Applicable depreciation method. ' + 'Placeholder method text on declining balance and straight line methods for classes of property. '.repeat(9) + '</p>',
    '<p>(h) Tax-exempt use property. Placeholder text: in the case of property used by a tax-exempt entity or a foreign person, including a foreign corporation, the recovery period under this section for any taxable year beginning in 2026 is the longer class life. ' + 'Placeholder text on second generation biofuel plant property and leases to tax-exempt users. '.repeat(7) + '</p>',
    '<p>(k) Special allowance for certain property. Placeholder text: bonus depreciation, an additional first year depreciation deduction for qualified property, including used equipment acquired by purchase. ' + 'Placeholder text on the applicable percentage of bonus depreciation for qualified property placed in service. '.repeat(7) + '</p>',
  ].join(''),
  11: '<p>(a) Placeholder text on the rate imposed on taxable income of every corporation.</p>',
};

// EDGAR full-text search hits, in the index's relevance order. The route
// keeps only hits inside the request's startdt/enddt, as the real index does.
const EFTS_HITS = [
  { _id: '0001193125-10-072854:R10.xml', _source: { ciks: ['0000794367'], display_names: ["Macy's, Inc.  (M)  (CIK 0000794367)"], form: '10-K', file_date: '2010-03-31', period_ending: '2010-01-30', file_description: 'Placeholder lease note' } },
  { _id: '0000950170-25-021234:R12.htm', _source: { ciks: ['0000111111'], display_names: ['Placeholder Older Corp  (OLD)  (CIK 0000111111)'], form: '10-K', file_date: '2025-02-20', period_ending: '2024-12-31', file_description: 'Placeholder goodwill note 2025' } },
  { _id: '0000950170-26-019876:R9.htm', _source: { ciks: ['0000222222'], display_names: ['Placeholder Newer Inc  (NEW)  (CIK 0000222222)'], form: '10-K', file_date: '2026-02-10', period_ending: '2025-12-31', file_description: 'Placeholder goodwill note 2026' } },
];

const ROUTES = [
  [/ecfr\.gov\/api\/search\/v1\/results/, (u) => {
    const title = new URL(u).searchParams.get('hierarchy[title]');
    const sec = title === '2' ? '200.501' : title === '17' ? '210.4-08' : '1.168(k)-1';
    return json({
      results: [{ starts_on: '2020-01-01', ends_on: null, type: 'Section', score: 20.5, removed: false, reserved: false,
        hierarchy: { title, section: sec }, headings: { section: 'Placeholder heading for ' + sec },
        full_text_excerpt: 'Placeholder <strong>excerpt</strong> about depreciation and audit requirements.' }],
      meta: { total_count: 1 },
    });
  }],
  [/ecfr\.gov\/api\/versioner\/v1\/titles\.json/, () => json({ titles: [2, 17, 26].map((n) => ({ number: n, name: 'T', up_to_date_as_of: '2026-12-03', latest_issue_date: '2026-12-01' })) }),],
  [/ecfr\.gov\/api\/versioner\/v1\/full\/2026-12-03\/title-\d+\.xml\?section=(.+)$/, (u) => {
    const sec = decodeURIComponent(u.split('section=')[1]);
    if (sec === '1.9999-9') return { status: 404, body: 'not found' };
    return html(`<DIV8 N="${sec}" TYPE="SECTION"><HEAD>§ ${sec} Placeholder section heading.</HEAD><P>(a) General rule. Placeholder regulation text about additional first year depreciation for used property acquired by purchase.</P><P>(b) Placeholder paragraph about single audit threshold of federal awards expended.</P></DIV8>`);
  }],
  [/uscode\.house\.gov\/view\.xhtml/, (u) => {
    const sec = u.match(/section([\w.-]+)&/)[1];
    if (sec === '9999' || sec === '168') return { status: 500, body: '' }; // exercise the GPO fallback
    return html(`<html><div>Current through Public Law 119-60 (12/01/2026)</div><h3>§${sec}. Placeholder heading for section ${sec}</h3>${USC_BODY[sec] || '<p>(a) Treatment as expenses. Placeholder statute text: a taxpayer may elect to treat the cost of property as an expense.</p>'}${USC_NOTES[sec] || ''}</html>`);
  }],
  [/govinfo\.gov\/link\/uscode\/26\/(\w+)/, (u) => {
    const sec = u.match(/uscode\/26\/(\w+)/)[1];
    if (sec === '9999') return { status: 404, body: '' };
    return { status: 200, url: `https://www.govinfo.gov/content/pkg/USCODE-2024-title26/html/USCODE-2024-title26-sec${sec}.htm`,
      body: `<html><body><h3>§${sec}. Placeholder heading for section ${sec}</h3>${USC_BODY[sec] || '<p>(a) Treatment as expenses. Placeholder statute text: a taxpayer may elect to treat the cost of property as an expense.</p><p>(b) Limitations. Placeholder dollar limitation text.</p>'}${USC_NOTES[sec] || ''}<p>2024 Edition</p></body></html>` };
  }],
  [/irs\.gov\/publications\/p(\w+)/, (u) => html(`<html><h1>Publication ${u.match(/p(\w+)$/)[1]} placeholder title</h1><p>Placeholder IRS publication text explaining the section 179 deduction and bonus depreciation for used vehicles.</p></html>`)],
  [/irs\.gov\/instructions\/i(\w+)/, () => html('<html><h1>Instructions placeholder</h1><p>Placeholder instructions text.</p></html>')],
  [/irs\.gov\/pub\/irs-drop\/(rp|n|rr)-\d\d-\d+\.pdf/, (u) => (u.includes('-99-') ? { status: 404, body: '' } : { status: 200, body: '%PDF-1.7' })],
  [/federalregister\.gov\/api\/v1\/documents\.json/, () => json({ count: 1, results: [{ title: 'Placeholder additional first year depreciation rule', type: 'Rule', document_number: '2020-21222', html_url: 'https://www.federalregister.gov/documents/2020/11/10/2020-21222/placeholder', publication_date: '2020-11-10', abstract: 'Placeholder abstract on section 179 property and bonus depreciation, the additional first year depreciation deduction for used property acquired by purchase.', citation: '85 FR 71734' }] })],
  [/sec\.gov\/Archives\/edgar\/data\//, () => html('<html><body><p>Placeholder lease note. The right-of-use asset for an operating lease is measured at the lease liability plus initial direct costs. Placeholder goodwill note: goodwill is tested for impairment annually. Placeholder cloud computing arrangement note: implementation costs of a cloud computing arrangement are capitalized.</p></body></html>')],
  [/laws-lois\.justice\.gc\.ca\/eng\/acts\/(I-3\.3|E-15)\/section-([\d.]+)\.html/, (u) => {
    const sec = u.match(/section-([\d.]+)\.html/)[1];
    return html(`<html><p>Act current to 2026-11-12</p><p class="MarginalNote">Placeholder marginal note ${sec}</p><p>\n${sec} (1) Placeholder statute text: an amount paid for food or beverages is deemed to be 50% of the lesser of the amount paid.</p></html>`);
  }],
  [/pcaobus\.org\/oversight\/standards\/auditing-standards\/details\/AS(\d+)/, (u) => {
    const n = u.match(/AS(\d+)/)[1];
    if (n === '9999') return { status: 404, body: '' };
    return html(`<html><h1>AS ${n}: Placeholder standard title</h1><p>\n.01 Placeholder introduction paragraph.</p><p>\n.05 Placeholder requirement: the auditor should send confirmation requests for accounts receivable.</p></html>`);
  }],
  [/efts\.sec\.gov\/LATEST\/search-index/, (u) => {
    const q = new URL(u).searchParams;
    const from = q.get('startdt') || '0000-00-00';
    const to = q.get('enddt') || '9999-99-99';
    return json({ hits: { hits: EFTS_HITS.filter((h) => h._source.file_date >= from && h._source.file_date <= to) } });
  }],
  [/sec\.gov\/files\/company_tickers\.json/, () => json({ 0: { cik_str: 789019, ticker: 'MSFT', title: 'MICROSOFT CORP' } })],
  [/data\.sec\.gov\/api\/xbrl\/companyconcept\/CIK0000789019\/us-gaap\/(\w+)\.json/, () => json({ entityName: 'MICROSOFT CORPORATION', label: 'Operating Lease, Liability', description: 'Placeholder', units: { USD: [{ end: '2025-06-30', val: 100, form: '10-K', fy: 2025, fp: 'FY', filed: '2025-07-30', accn: 'x' }, { end: '2024-06-30', val: 90, form: '10-K', fy: 2024, fp: 'FY', filed: '2024-07-30', accn: 'y' }] } })],
  [/api\.fac\.gov\/(general|findings_text|findings|federal_awards)\?/, (u, init) => {
    if (!init.headers?.['X-Api-Key']) return { status: 403, body: '{"error":"API_KEY_MISSING"}' };
    const ep = u.match(/api\.fac\.gov\/(\w+)\?/)[1];
    if (ep === 'general') return json([{ report_id: '2025-06-GSAFAC-0000123456', auditee_name: 'PLACEHOLDER COUNTY SCHOOL DISTRICT', auditee_uei: 'ABCDEF123456', audit_year: '2025', submitted_date: '2026-03-01', cognizant_agency: '84' }]);
    if (ep === 'findings') return json([{ report_id: '2025-06-GSAFAC-0000123456', reference_number: '2025-001', type_requirement: 'P', award_reference: 'AWARD-0001', is_modified_opinion: 'N', is_other_matters: 'N', is_material_weakness: 'Y', is_significant_deficiency: 'N', is_other_findings: 'N', is_questioned_costs: 'Y', is_repeat_finding: 'N', prior_finding_ref_numbers: '' }]);
    if (ep === 'findings_text') return json([{ report_id: '2025-06-GSAFAC-0000123456', finding_ref_number: '2025-001', finding_text: 'Placeholder finding text about procurement documentation.' }]);
    return json([{ report_id: '2025-06-GSAFAC-0000123456', award_reference: 'AWARD-0001', federal_agency_prefix: '84', federal_award_extension: '010', federal_program_name: 'Placeholder program name', amount_expended: 1250000, is_major: 'Y', cluster_name: 'N/A', is_direct: 'Y', findings_count: 1 }]);
  }],
  [/api\.typesafe\.ai\/v1\/systemone/, (u, init) => {
    const body = JSON.parse(init.body);
    if (body.state.includes('JEVFAIL')) return { status: 529, body: '' };
    return json({ model: 'jev-1.14.0', answers: { topic: { type: 'choice', choice: 'home_office', confidence: 0.91 }, jurisdiction: { type: 'choice', choice: 'us_federal', confidence: 0.95 }, in_scope: { type: 'noul', noul: 0.97 } }, usage: { input_tokens: 120, output_tokens: 0 } });
  }],
];

export async function transport(url, init = {}) {
  calls.push({ url, method: init.method || 'GET', headers: init.headers });
  for (const [rx, fn] of ROUTES) if (rx.test(url)) return { url, ...fn(url, init) };
  return { status: 404, url, body: 'no mock route' };
}
