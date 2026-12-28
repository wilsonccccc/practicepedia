// PracticePedia: Tax, United States. A dated register of federal tax law
// changes and yearly amounts, so an agent can tell whether a rule applies to
// the tax year in front of it. Every entry names its source and whether that
// source is primary (statute, IRS, Treasury, Federal Register) or secondary
// (a firm's summary). Secondary entries say so and point to the primary text
// to confirm. Checked on CHECKED_ON; laws and IRS guidance change.

export const CHECKED_ON = '2026-12-05';

/** Public Law 119-21. The IRS now calls it the Working Families Tax Cuts. */
export const ACT = {
  citation: 'Pub. L. 119-21, 139 Stat. 72',
  enacted: '2025-07-04',
  names: ['One Big Beautiful Bill Act (OBBBA)', 'Working Families Tax Cuts (IRS name)'],
  url: 'https://www.irs.gov/newsroom/working-families-tax-cuts',
};

export const IRS = {
  overview: { name: 'IRS: Working Families Tax Cuts', url: 'https://www.irs.gov/newsroom/working-families-tax-cuts', primary: true },
  business: { name: 'IRS: Working Families Tax Cuts, businesses', url: 'https://www.irs.gov/newsroom/working-families-tax-cuts-businesses', primary: true },
  individuals: { name: 'IRS: Working Families Tax Cuts, individuals and workers', url: 'https://www.irs.gov/newsroom/working-families-tax-cuts-individuals-and-workers', primary: true },
  bonus: { name: 'IRS: guidance on the additional first-year depreciation deduction (IR-2026-06)', url: 'https://www.irs.gov/newsroom/treasury-irs-issue-guidance-on-the-additional-first-year-depreciation-deduction-amended-as-part-of-the-one-big-beautiful-bill', primary: true },
  rp2528: { name: 'Rev. Proc. 2025-28 (section 174A)', url: 'https://www.irs.gov/pub/irs-drop/rp-25-28.pdf', primary: true },
  rp2532: { name: 'Rev. Proc. 2025-32 (2026 inflation adjustments)', url: 'https://www.irs.gov/pub/irs-drop/rp-25-32.pdf', primary: true },
  ir2026: { name: 'IRS: tax inflation adjustments for tax year 2026', url: 'https://www.irs.gov/newsroom/irs-releases-tax-inflation-adjustments-for-tax-year-2026-including-amendments-from-the-one-big-beautiful-bill', primary: true },
  rp2440: { name: 'Rev. Proc. 2024-40 (2025 inflation adjustments)', url: 'https://www.irs.gov/pub/irs-drop/rp-24-40.pdf', primary: true },
  fr1099: { name: 'Federal Register, proposed regulations: information reporting threshold (FR Doc. 2026-07519, Apr. 17, 2026)', url: 'https://www.federalregister.gov/documents/2026/04/17/2026-07519/increase-in-threshold-for-requiring-information-reporting-with-respect-to-certain-payees-extension', primary: true },
};
const BDO = { name: 'BDO, Table of Key Tax Provisions in OBBBA (secondary: a firm summary)', url: 'https://www.bdo.com/insights/tax/tracking-key-provisions-in-reconciliation-tax-bill', primary: false };
const USC274 = { name: 'IRC § 274(o), U.S. Code 2024 edition (GovInfo), with the note on Pub. L. 115-97 § 13304(e)(2)', url: 'https://www.govinfo.gov/content/pkg/USCODE-2024-title26/html/USCODE-2024-title26-subtitleA-chap1-subchapB-partIX-sec274.htm', primary: true };
const P15B = { name: 'IRS Publication 15-B (2026), What\'s New: employer\'s meal deduction', url: 'https://www.irs.gov/publications/p15b', primary: true };
const BDO_MEALS = { name: 'BDO, Meals deduction changes for 2026 (secondary: a firm summary)', url: 'https://www.bdo.com/insights/tax/meals-deduction-changes-for-2026-might-require-employer-action', primary: false };

/**
 * from/until: { date, basis }. basis is one of
 *   tax_years_beginning_after  - the whole tax year is in or out
 *   events_after / events_on_or_after - depends on when property was acquired,
 *     placed in service, paid or spent, so part of a tax year may qualify
 *   retroactive - applies to every open year
 */
export const LAW_CHANGES = [
  { id: 'bonus_depreciation', topic: 'depreciation', irc: ['168'], act_section: '70301',
    title: '100% bonus depreciation restored and made permanent',
    rule: '100% additional first-year depreciation for qualified property acquired after January 19, 2025. Notice 2026-11 lets a taxpayer elect 40% (60% for longer-production property and certain aircraft) for property placed in service in the first tax year ending after January 19, 2025.',
    from: { date: '2025-01-19', basis: 'events_after', event: 'property acquired' },
    guidance: ['Notice 2026-11'], sources: [IRS.bonus, IRS.business] },
  { id: 'section_179', topic: 'depreciation', irc: ['179'], act_section: '70306',
    title: 'Section 179 limit raised',
    rule: 'Expensing limit $2,500,000, phase-out from $4,000,000 of qualifying property, indexed for inflation after 2025 (2026 amounts from taxpayer with tax_year 2026).',
    from: { date: '2024-12-31', basis: 'tax_years_beginning_after', event: 'section 179 property placed in service' },
    sources: [IRS.business, IRS.rp2532, BDO], secondary_note: 'The 2025 base amounts ($2,500,000 and $4,000,000) come from a secondary summary; confirm in IRC § 179(b) as amended. The 2026 amounts ($2,560,000 and $4,090,000) are from Rev. Proc. 2025-32 § 4.24.' },
  { id: 'section_174a', topic: 'research_credit', irc: ['174A', '174', '280C'], act_section: '70302',
    title: 'Domestic research and experimental costs expensed again (new § 174A)',
    rule: 'Domestic research or experimental expenditures are deductible when paid or incurred. Foreign research stays capitalized over 15 years under § 174. Small businesses (average gross receipts up to $31 million) may elect to apply the change retroactively; others may deduct unamortized 2022 to 2024 domestic costs over one or two years. Procedures are in Rev. Proc. 2025-28.',
    from: { date: '2024-12-31', basis: 'tax_years_beginning_after' },
    guidance: ['Rev. Proc. 2025-28'], sources: [IRS.rp2528, IRS.business, BDO], secondary_note: 'The $31 million test and the transition choices are from a secondary summary; confirm in Rev. Proc. 2025-28.' },
  { id: 'section_163j', topic: 'interest_limitation', irc: ['163'], act_section: null,
    title: 'Business interest limit: depreciation and amortization added back again',
    rule: 'Adjusted taxable income is again computed before depreciation, amortization and depletion (an EBITDA-style base).',
    from: { date: '2024-12-31', basis: 'tax_years_beginning_after' },
    sources: [BDO], secondary_note: 'From a secondary summary; confirm in IRC § 163(j)(8) as amended.' },
  { id: 'section_199a', topic: 'qbi', irc: ['199A'], act_section: null,
    title: 'Qualified business income deduction made permanent',
    rule: 'The 20% deduction no longer ends after 2025, and a minimum deduction of $400 is added for taxpayers with at least $1,000 of qualified business income from active businesses.',
    from: { date: '2025-12-31', basis: 'tax_years_beginning_after' },
    sources: [IRS.business, BDO], secondary_note: 'The $400 and $1,000 figures are from a secondary summary; confirm in IRC § 199A as amended.' },
  { id: 'qualified_production_property', topic: 'depreciation', irc: ['168'], act_section: null,
    title: 'New 100% deduction for qualified production property (§ 168(n))',
    rule: 'Nonresidential real property used in manufacturing, production or refining, with construction begun after January 19, 2025 and before January 1, 2029, and placed in service before 2031.',
    from: { date: '2025-01-19', basis: 'events_after', event: 'construction begun' },
    until: { date: '2028-12-31', basis: 'events_on_or_before', event: 'construction begun' },
    sources: [BDO], secondary_note: 'From a secondary summary; confirm in IRC § 168(n).' },
  { id: 'information_reporting_threshold', topic: 'worker_classification', irc: ['6041', '6041A', '3406'], act_section: '70433',
    title: '1099-NEC and 1099-MISC threshold raised to $2,000',
    rule: 'The reporting threshold for payments for services and certain other payments rises from $600 to $2,000 for payments made after December 31, 2025, indexed for inflation after 2026. Backup withholding follows the same threshold. Proposed regulations were published April 17, 2026.',
    from: { date: '2026-01-01', basis: 'events_on_or_after', event: 'payment made' },
    sources: [IRS.fr1099, IRS.business] },
  { id: 'form_1099k_threshold', topic: 'worker_classification', irc: ['6050W'], act_section: '70432',
    title: 'Form 1099-K threshold back to $20,000 and 200 transactions',
    rule: 'Third-party settlement organizations report only when payments exceed $20,000 and 200 transactions, as before 2021. The change is retroactive, replacing the $600 threshold that had been phasing in.',
    from: { basis: 'retroactive' },
    sources: [IRS.business] },
  { id: 'corporate_charitable_floor', topic: 'charitable_nonprofit', irc: ['170'], act_section: null,
    title: 'Corporate charitable deductions allowed only above 1% of taxable income',
    rule: 'A corporation deducts charitable contributions only to the extent they exceed 1% of taxable income (the 10% ceiling stays).',
    from: { date: '2025-12-31', basis: 'tax_years_beginning_after' },
    sources: [BDO], secondary_note: 'From a secondary summary; confirm in IRC § 170(b)(2).' },
  { id: 'individual_charitable', topic: 'charitable_nonprofit', irc: ['170'], act_section: '70424',
    title: 'Charitable deduction for non-itemizers; 0.5% floor for itemizers',
    rule: 'From tax year 2026, individuals who do not itemize may deduct cash gifts to charities ($1,000, or $2,000 on a joint return). Itemizers deduct gifts only above 0.5% of their contribution base.',
    from: { date: '2025-12-31', basis: 'tax_years_beginning_after' },
    sources: [IRS.individuals, BDO], secondary_note: 'The $1,000 and $2,000 amounts and the 0.5% floor are from a secondary summary.' },
  { id: 'salt_cap', topic: 'individual_deductions', irc: ['164'], act_section: null,
    title: 'State and local tax deduction cap raised to $40,000 through 2029',
    rule: 'The SALT cap is $40,000 for 2025, reduced for income over $500,000; both amounts rise 1% a year through 2029, and the cap returns to $10,000 in 2030. Computed for 2026: $40,400 and $505,000.',
    from: { date: '2024-12-31', basis: 'tax_years_beginning_after' },
    until: { date: '2029-12-31', basis: 'tax_years_beginning_on_or_before' },
    sources: [BDO], secondary_note: 'From a secondary summary; the 2026 figures are computed from it. Confirm in IRC § 164(b)(7).' },
  { id: 'section_274o', topic: 'meals_travel', irc: ['274', '119', '132'], act_section: null,
    law: 'Pub. L. 115-97, § 13304(d) (2017), taking effect in 2026; exceptions added by Pub. L. 119-21',
    title: 'No deduction for employer-provided meals on the premises from 2026 (§ 274(o))',
    rule: 'For amounts paid or incurred after December 31, 2025, an employer cannot deduct the cost of running an employer-operated eating facility (§ 132(e)(2)), food and beverages associated with it, or meals furnished for the employer\'s convenience (§ 119(a)). Through 2025 these were 50% deductible. Pub. L. 119-21 added exceptions, among them meals on certain fishing vessels and at fish processing facilities, and meals sold for adequate and full consideration.',
    warn: 'From 2026, meals an employer provides on its premises (an employee eating facility, or meals for the employer\'s convenience under § 119(a)) are not deductible at all under § 274(o); the 50% rule no longer covers them. Business meals with clients are not affected.',
    from: { date: '2025-12-31', basis: 'events_after', event: 'amounts paid or incurred' },
    sources: [USC274, P15B, BDO_MEALS], secondary_note: 'The exceptions added by Pub. L. 119-21 are from a secondary summary; confirm in IRC § 274(o) as amended.' },
  { id: 'no_tax_on_tips', topic: 'individual_deductions', irc: ['224'], act_section: '70201',
    title: 'Deduction for qualified tips (2025 to 2028)',
    rule: 'Up to $25,000 of qualified tips a year, reduced when modified AGI exceeds $150,000 ($300,000 joint).',
    from: { date: '2024-12-31', basis: 'tax_years_beginning_after' }, until: { date: '2028-12-31', basis: 'tax_years_beginning_on_or_before' },
    sources: [IRS.individuals] },
  { id: 'no_tax_on_overtime', topic: 'individual_deductions', irc: ['225'], act_section: '70202',
    title: 'Deduction for qualified overtime pay (2025 to 2028)',
    rule: 'Up to $12,500 ($25,000 joint) of qualified overtime compensation, reduced when modified AGI exceeds $150,000 ($300,000 joint).',
    from: { date: '2024-12-31', basis: 'tax_years_beginning_after' }, until: { date: '2028-12-31', basis: 'tax_years_beginning_on_or_before' },
    sources: [IRS.individuals] },
  { id: 'car_loan_interest', topic: 'individual_deductions', irc: ['163'], act_section: '70203',
    title: 'Deduction for interest on a new personal-use car loan (2025 to 2028)',
    rule: 'Up to $10,000 of interest a year, reduced when modified AGI exceeds $100,000 ($200,000 joint).',
    from: { date: '2024-12-31', basis: 'tax_years_beginning_after' }, until: { date: '2028-12-31', basis: 'tax_years_beginning_on_or_before' },
    sources: [IRS.individuals] },
  { id: 'senior_deduction', topic: 'individual_deductions', irc: ['151'], act_section: '70103',
    title: 'Extra deduction for people 65 and older (2025 to 2028)',
    rule: '$6,000 per qualifying person, reduced when modified AGI exceeds $75,000 ($150,000 joint).',
    from: { date: '2024-12-31', basis: 'tax_years_beginning_after' }, until: { date: '2028-12-31', basis: 'tax_years_beginning_on_or_before' },
    sources: [IRS.individuals] },
  { id: 'educational_assistance', topic: 'worker_classification', irc: ['127'], act_section: '70412',
    title: 'Employer student-loan repayments under § 127 made permanent',
    rule: 'Employer payments of an employee\'s student loans stay within the tax-free educational assistance limit ($5,250 for 2026), and the limit is indexed for inflation.',
    from: { date: '2025-12-31', basis: 'tax_years_beginning_after' },
    sources: [IRS.individuals] },
  { id: 'wagering_losses', topic: 'individual_deductions', irc: ['165'], act_section: null,
    title: 'Wagering losses limited to 90%',
    rule: 'Wagering losses (with related expenses) are deductible up to 90% of the amount, and only against wagering gains.',
    from: { date: '2025-12-31', basis: 'tax_years_beginning_after' },
    sources: [IRS.individuals], secondary_note: 'Confirm the wording in IRC § 165(d) as amended.' },
  { id: 'rural_opportunity_zones', topic: 'capital_gains', irc: ['1400Z-1', '1400Z-2'], act_section: '70421',
    title: 'Opportunity zones made permanent; rural zones get a 50% improvement test',
    rule: 'For rural opportunity zones, substantial improvement requires adding 50% of basis (not 100%) from July 4, 2025. The permanent program with new zone rounds applies to investments made after 2026.',
    from: { date: '2025-07-04', basis: 'events_on_or_after', event: 'improvement measured' },
    sources: [IRS.business, BDO], secondary_note: 'The post-2026 investment rules are from a secondary summary.' },
  { id: 'clean_vehicle_credits_end', topic: 'clean_energy', irc: ['30D', '25E', '45W'], act_section: null,
    title: 'Clean vehicle credits end for vehicles acquired after September 30, 2025',
    rule: 'No new, used or commercial clean vehicle credit for a vehicle acquired after September 30, 2025.',
    until: { date: '2025-09-30', basis: 'events_on_or_before', event: 'vehicle acquired' },
    sources: [IRS.individuals, IRS.business] },
  { id: 'home_energy_credits_end', topic: 'clean_energy', irc: ['25C', '25D'], act_section: null,
    title: 'Home energy credits end after 2025',
    rule: 'The energy efficient home improvement credit (§ 25C) ends for property placed in service after December 31, 2025, and the residential clean energy credit (§ 25D) for expenditures after that date.',
    until: { date: '2025-12-31', basis: 'events_on_or_before', event: 'property placed in service or expenditure made' },
    sources: [IRS.individuals] },
  { id: 'excess_business_loss', topic: 'accounting_methods', irc: ['461'], act_section: null,
    title: 'Excess business loss limit (§ 461(l)) made permanent',
    rule: 'The limit on noncorporate excess business losses no longer expires. 2026 threshold: $256,000 ($512,000 joint).',
    from: { basis: 'retroactive' },
    sources: [BDO, IRS.rp2532], secondary_note: 'Permanence is from a secondary summary; the 2026 threshold is from Rev. Proc. 2025-32.' },
];

/** Yearly amounts. Each value names its source and whether it is primary. */
const A = (value, cite, source) => ({ value, cite, source });
export const YEAR_AMOUNTS = {
  2026: {
    standard_deduction_single: A(16100, 'IRC § 63(c); Rev. Proc. 2025-32', IRS.rp2532),
    standard_deduction_joint: A(32200, 'IRC § 63(c); Rev. Proc. 2025-32', IRS.rp2532),
    standard_deduction_head_of_household: A(24150, 'IRC § 63(c); Rev. Proc. 2025-32', IRS.rp2532),
    top_rate_37_single_over: A(640600, 'IRC § 1; Rev. Proc. 2025-32', IRS.rp2532),
    top_rate_37_joint_over: A(768700, 'IRC § 1; Rev. Proc. 2025-32', IRS.rp2532),
    section_179_limit: A(2560000, 'IRC § 179(b)(1); Rev. Proc. 2025-32 § 4.24', IRS.rp2532),
    section_179_phaseout_threshold: A(4090000, 'IRC § 179(b)(2); Rev. Proc. 2025-32 § 4.24', IRS.rp2532),
    section_179_suv_limit: A(32000, 'IRC § 179(b)(5); Rev. Proc. 2025-32 § 4.24', IRS.rp2532),
    small_business_gross_receipts_448c: A(32000000, 'IRC § 448(c); Rev. Proc. 2025-32', IRS.rp2532),
    qbi_threshold_joint: A({ from: 403500, to: 553500 }, 'IRC § 199A(e)(2); Rev. Proc. 2025-32', IRS.rp2532),
    qbi_threshold_separate: A({ from: 201775, to: 276775 }, 'IRC § 199A(e)(2); Rev. Proc. 2025-32', IRS.rp2532),
    qbi_threshold_other: A({ from: 201750, to: 276750 }, 'IRC § 199A(e)(2); Rev. Proc. 2025-32', IRS.rp2532),
    excess_business_loss_limit: A({ single: 256000, joint: 512000 }, 'IRC § 461(l); Rev. Proc. 2025-32', IRS.rp2532),
    amt_exemption_single: A({ exemption: 90100, phaseout_from: 500000 }, 'IRC § 55(d); Rev. Proc. 2025-32', IRS.rp2532),
    amt_exemption_joint: A({ exemption: 140200, phaseout_from: 1000000 }, 'IRC § 55(d); Rev. Proc. 2025-32', IRS.rp2532),
    estate_basic_exclusion: A(15000000, 'IRC § 2010(c); Rev. Proc. 2025-32', IRS.rp2532),
    gift_annual_exclusion: A(19000, 'IRC § 2503(b); Rev. Proc. 2025-32', IRS.rp2532),
    gift_to_noncitizen_spouse: A(194000, 'IRC § 2523(i); Rev. Proc. 2025-32', IRS.rp2532),
    transportation_fringe_monthly: A(340, 'IRC § 132(f); Rev. Proc. 2025-32', IRS.rp2532),
    health_fsa_limit: A({ contribution: 3400, carryover: 680 }, 'IRC § 125(i); Rev. Proc. 2025-32', IRS.rp2532),
    eitc_maximum: A(8231, 'IRC § 32; Rev. Proc. 2025-32 (three or more children)', IRS.rp2532),
    foreign_earned_income_exclusion: A(132900, 'IRC § 911; Rev. Proc. 2025-32', IRS.rp2532),
    adoption_credit: A({ maximum: 17670, refundable: 5120 }, 'IRC § 23; Rev. Proc. 2025-32', IRS.rp2532),
    employer_childcare_credit_max: A({ general: 500000, small_business: 600000 }, 'IRC § 45F; Rev. Proc. 2025-32', IRS.rp2532),
    information_return_penalty_6721: A(340, 'IRC §§ 6721, 6722; Rev. Proc. 2025-32 (per return, not corrected in time)', IRS.rp2532),
    partnership_s_corp_late_filing_penalty: A(260, 'IRC §§ 6698, 6699; Rev. Proc. 2025-32 (per partner or shareholder, per month)', IRS.rp2532),
    educational_assistance_limit: A(5250, 'IRC § 127', IRS.individuals),
    salt_cap: A({ cap: 40400, reduced_above: 505000 }, 'IRC § 164(b)(7) (computed: $40,000 and $500,000 plus 1%)', BDO),
    form_1099_nec_misc_threshold: A(2000, 'IRC §§ 6041, 6041A as amended (payments after 2025)', IRS.fr1099),
  },
  2025: {
    standard_deduction_single: A(15750, 'IRC § 63(c) as amended by Pub. L. 119-21', IRS.individuals),
    standard_deduction_joint: A(31500, 'IRC § 63(c) as amended by Pub. L. 119-21', IRS.individuals),
    standard_deduction_head_of_household: A(23625, 'IRC § 63(c) as amended by Pub. L. 119-21', IRS.individuals),
    section_179_limit: A(2500000, 'IRC § 179(b)(1) as amended by Pub. L. 119-21 § 70306', BDO),
    section_179_phaseout_threshold: A(4000000, 'IRC § 179(b)(2) as amended by Pub. L. 119-21 § 70306', BDO),
    small_business_gross_receipts_448c: A(31000000, 'IRC § 448(c); Rev. Proc. 2024-40', IRS.rp2440),
    estate_basic_exclusion: A(13990000, 'IRC § 2010(c); Rev. Proc. 2024-40', IRS.rp2440),
    salt_cap: A({ cap: 40000, reduced_above: 500000 }, 'IRC § 164(b)(7) as amended', BDO),
    form_1099_nec_misc_threshold: A(600, 'IRC §§ 6041, 6041A (before the 2026 change)', IRS.fr1099),
  },
};

// ---------- evaluation ----------

function yearRange(tax_year, tax_year_begin) {
  if (tax_year_begin) {
    const b = new Date(`${tax_year_begin}T00:00:00Z`);
    const e = new Date(b);
    e.setUTCFullYear(e.getUTCFullYear() + 1);
    e.setUTCDate(e.getUTCDate() - 1);
    return { begin: tax_year_begin, end: e.toISOString().slice(0, 10) };
  }
  return { begin: `${tax_year}-01-01`, end: `${tax_year}-12-31` };
}

/** Does one change apply to a tax year? Dates are compared as YYYY-MM-DD strings. */
export function evaluateChange(change, { tax_year, tax_year_begin }) {
  if (!tax_year && !tax_year_begin) return { status: 'give_a_tax_year' };
  const { begin, end } = yearRange(tax_year, tax_year_begin);
  const f = change.from;
  const u = change.until;
  let status = 'applies';
  let why = [];
  if (f && f.basis !== 'retroactive') {
    if (f.basis === 'tax_years_beginning_after') {
      if (!(begin > f.date)) { status = 'does_not_apply'; why.push(`only for tax years beginning after ${f.date}`); }
    } else {
      const after = f.basis === 'events_after';
      if (after ? end <= f.date : end < f.date) { status = 'does_not_apply'; why.push(`only for ${f.event || 'events'} ${after ? 'after' : 'on or after'} ${f.date}`); }
      else if (after ? begin <= f.date : begin < f.date) { status = 'partly'; why.push(`only for ${f.event || 'events'} ${after ? 'after' : 'on or after'} ${f.date}, which falls inside this tax year`); }
    }
  }
  if (u && status !== 'does_not_apply') {
    if (u.basis === 'tax_years_beginning_on_or_before') {
      if (begin > u.date) { status = 'does_not_apply'; why.push(`ends for tax years beginning after ${u.date}`); }
    } else if (begin > u.date) { status = 'does_not_apply'; why.push(`only for ${u.event || 'events'} on or before ${u.date}`); }
    else if (end > u.date) { status = 'partly'; why.push(`only for ${u.event || 'events'} on or before ${u.date}, which falls inside this tax year`); }
  }
  if (f?.basis === 'retroactive' && !why.length) why.push('applies to every open year');
  return { status, tax_year: { begin, end }, why: why.join('; ') || null };
}

export function changesFor({ topic, irc } = {}) {
  return LAW_CHANGES.filter((c) => (topic && c.topic === topic) || (irc && c.irc.includes(String(irc).toUpperCase())));
}

/** A change, shaped for an agent: primary or secondary is stated outright. */
export function presentChange(c, period) {
  const primary = c.sources.some((s) => s.primary);
  const allPrimary = c.sources.every((s) => s.primary);
  return {
    id: c.id,
    title: c.title,
    rule: c.rule,
    ...(c.warn ? { warning: c.warn } : {}),
    law: c.law || `${ACT.citation}${c.act_section ? `, § ${c.act_section}` : ''}`,
    irc: c.irc.map((s) => `IRC § ${s}`),
    effective: { from: c.from || null, until: c.until || null },
    ...(c.guidance ? { guidance: c.guidance } : {}),
    sources: c.sources.map((s) => ({ name: s.name, url: s.url, kind: s.primary ? 'primary' : 'secondary' })),
    source_quality: allPrimary ? 'primary' : primary ? 'mixed: confirm the secondary parts' : 'secondary only: confirm in the statute or IRS guidance',
    ...(c.secondary_note ? { secondary_note: c.secondary_note } : {}),
    ...(period ? { for_period: evaluateChange(c, period) } : {}),
    checked_on: CHECKED_ON,
  };
}

export function amountsFor(tax_year, item) {
  const year = YEAR_AMOUNTS[tax_year];
  if (!year) return null;
  const k = item ? item.toLowerCase().replace(/[^a-z0-9]+/g, '_') : null;
  return Object.entries(year)
    .filter(([name]) => !k || name.includes(k) || k.split('_').filter((w) => w.length > 2).every((w) => name.includes(w)))
    .map(([name, a]) => ({ item: name, value: a.value, cite: a.cite, source: a.source.name, url: a.source.url, kind: a.source.primary ? 'primary' : 'secondary' }));
}
