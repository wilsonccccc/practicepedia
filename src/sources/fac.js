// Federal Audit Clearinghouse (FAC, run by GSA): the public record of every
// Single Audit filed since 2016. Public data under fac.gov's API terms. The
// API needs a free api.data.gov key, which the customer brings (FAC_API_KEY);
// PracticePedia never ships a shared key.
//
// Endpoints and fields used here were read from fac.gov/api/examples and
// fac.gov/api/dictionary on 2026-12-05. Queries use PostgREST filters
// (eq., ilike., gte.).

import { getJson } from '../core/http.js';
import { FAC } from '../domains/audit-register.js';

export const enabled = () => Boolean(process.env.FAC_API_KEY);

const headers = () => ({ 'X-Api-Key': process.env.FAC_API_KEY });

function q(endpoint, params) {
  const u = new URL(`${FAC.api}/${endpoint}`);
  for (const [k, v] of params) u.searchParams.append(k, v);
  return u.toString();
}

const ATTR = 'Federal Audit Clearinghouse (GSA), public Single Audit data. Data as reported by auditees and auditors; see fac.gov/data-reliability.';

/** Find filed Single Audits by auditee name, UEI, audit year or report id. */
export async function searchAudits({ name, uei, audit_year, report_id, limit = 10 } = {}) {
  if (!enabled()) throw new Error('Federal Audit Clearinghouse search is off. Set FAC_API_KEY to your own free api.data.gov key (sign up at fac.gov/api).');
  const p = [['limit', String(Math.min(limit, 50))], ['order', 'audit_year.desc']];
  if (report_id) p.push(['report_id', `eq.${report_id}`]);
  if (uei) p.push(['auditee_uei', `eq.${uei.trim().toUpperCase()}`]);
  if (audit_year) p.push(['audit_year', `eq.${audit_year}`]);
  if (name) p.push(['auditee_name', `ilike.*${name.replace(/[*,()]/g, ' ').trim()}*`]);
  if (p.length === 2) throw new Error('Give at least one of name, uei, audit_year or report_id.');
  const rows = await getJson(q('general', p), { headers: headers() });
  return {
    source: 'Federal Audit Clearinghouse',
    attribution: ATTR,
    count: rows.length,
    audits: rows.map((r) => ({
      report_id: r.report_id,
      auditee_name: r.auditee_name,
      auditee_uei: r.auditee_uei,
      audit_year: r.audit_year,
      submitted_date: r.submitted_date ?? null,
      cognizant_agency: r.cognizant_agency ?? null,
      fields: r,
      url: `https://app.fac.gov/dissemination/summary/${r.report_id}`,
    })),
  };
}

/** Findings, finding text and federal awards for one report. */
export async function reportDetail(report_id) {
  if (!enabled()) throw new Error('Federal Audit Clearinghouse search is off. Set FAC_API_KEY to your own free api.data.gov key (sign up at fac.gov/api).');
  const id = [['report_id', `eq.${report_id}`]];
  const [findings, texts, awards] = await Promise.all([
    getJson(q('findings', id), { headers: headers() }),
    getJson(q('findings_text', id), { headers: headers() }),
    getJson(q('federal_awards', id), { headers: headers() }),
  ]);
  const textFor = (ref) => texts.find((t) => t.finding_ref_number === ref)?.finding_text || null;
  return {
    source: 'Federal Audit Clearinghouse',
    attribution: ATTR,
    report_id,
    url: `https://app.fac.gov/dissemination/summary/${report_id}`,
    findings: findings.map((f) => ({
      reference_number: f.reference_number,
      type_requirement: f.type_requirement,
      award_reference: f.award_reference,
      material_weakness: f.is_material_weakness,
      significant_deficiency: f.is_significant_deficiency,
      questioned_costs: f.is_questioned_costs,
      modified_opinion: f.is_modified_opinion,
      repeat_finding: f.is_repeat_finding,
      prior_finding_refs: f.prior_finding_ref_numbers || null,
      text: textFor(f.reference_number),
    })),
    federal_awards: awards.map((a) => ({
      award_reference: a.award_reference,
      assistance_listing: a.federal_agency_prefix && a.federal_award_extension ? `${a.federal_agency_prefix}.${a.federal_award_extension}` : null,
      program: a.federal_program_name,
      amount_expended: a.amount_expended,
      major_program: a.is_major,
      cluster: a.cluster_name || null,
      direct: a.is_direct,
      findings_count: a.findings_count ?? null,
    })),
  };
}
