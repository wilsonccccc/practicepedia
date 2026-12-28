// Pull explicit citations out of a question, so "what does Treas. Reg.
// 1.274-12 say" goes straight to that section instead of a keyword search.

const RX = {
  usc: /\b26\s*U\.?\s*S\.?\s*C\.?\s*(?:§+\s*)?(\d{1,4}[A-Z]?)((?:\([a-zA-Z0-9]+\))*)/g,
  irc: /\b(?:IRC|I\.R\.C\.|Code|Internal Revenue Code)\s*(?:section|sec\.|§+)?\s*(\d{1,4}[A-Z]?)((?:\([a-zA-Z0-9]+\))*)/g,
  section: /(?:§+|\bsection|\bsec\.)\s*(\d{1,4}[A-Z]?)((?:\([a-zA-Z0-9]+\))*)(?![.\d]*-\d)/gi,
  treasReg: /\b(1|20|25|26|31|301|300|601)\.(\d{2,4}[A-Z]?(?:\([a-zA-Z0-9]+\))*-\d{1,3}[A-Z]?T?)\b/g,
  cfr: /\b(\d{1,2})\s*C\.?\s*F\.?\s*R\.?\s*(?:§+|part|section|sec\.)?\s*(\d{1,4}(?:\.[\dA-Za-z()\-]+)?)/gi,
  guidance: /\b(Rev\.?\s*Proc\.?|Rev\.?\s*Rul\.?|Notice)\s*(\d{4})-(\d{1,3})\b/gi,
  pub: /\b(?:Pub\.?|Publication)\s*(\d{1,4}(?:-?[A-Z](?![a-z]))?)\b/gi,
  form: /\bForm\s*(\d{3,4}(?:-[A-Z]{1,4})?[A-Z]?)\b/gi,
  pcaob: /\bAS\s*(\d{4})(?:\s*\.(\d{2}))?\b/g,
  auc: /\bAU-?C\s*(?:section\s*)?(\d{3})\b/gi,
  isa: /\bISA\s*(\d{3})\b/g,
  asc: /\b(?:ASC|Topic|Subtopic)\s*(\d{3})(?:-(\d{2}))?(?:-(\d{2}))?(?:-(\d{1,3}[A-Z]?))?\b/gi,
  ita: /\b(?:ITA|Income Tax Act)\b[^.;]{0,15}?(?:s\.|ss\.|section|subsection|paragraph)?\s*(\d{1,3}(?:\.\d{1,2})?)((?:\(\d+(?:\.\d+)?\))?(?:\([a-z](?:\.\d)?\))?)/gi,
  eta: /\b(?:ETA|Excise Tax Act)\b[^.;]{0,15}?(?:s\.|section|subsection)?\s*(\d{1,3}(?:\.\d{1,2})?)((?:\(\d+(?:\.\d+)?\))?)/gi,
  regsx: /\bRule\s*(\d{1,2}-\d{2})\s*(?:of\s*)?Reg(?:ulation)?\.?\s*S-X\b/gi,
  asu: /\bASU\s*(?:No\.?\s*)?(20\d{2})-(\d{1,2})\b/gi,
  sab: /\bSAB\s*(?:No\.?\s*)?(\d{2,3})\b/gi,
  pcaobOther: /\b(QC|EI)\s*(1000)\b|\b(?:PCAOB\s+)?Rule\s*(35\d\d)\b/gi,
  gagas: /\b(?:GAGAS|Yellow\s*Book|Government\s+Auditing\s+Standards)\s*(?:\(2024\)\s*)?(?:para(?:graph)?\.?\s*|§\s*|chapter\s*)?(\d{1,2})(?:\.(\d{1,3}))?\b/gi,
  sas: /\bSAS\s*(?:No\.?\s*)?(1[0-9]{2})\b/gi,
};

function all(rx, s) {
  rx.lastIndex = 0;
  return [...s.matchAll(rx)];
}

/**
 * @param {string} q question text
 * @param {{canada?: boolean}} ctx
 */
export function extractCitations(q, ctx = {}) {
  const out = [];
  const push = (c) => {
    const key = JSON.stringify(c);
    if (!out.some((o) => JSON.stringify(o) === key)) out.push(c);
  };

  for (const m of all(RX.treasReg, q)) push({ type: 'cfr', title: 26, section: `${m[1]}.${m[2]}` });
  for (const m of all(RX.cfr, q)) push({ type: 'cfr', title: Number(m[1]), section: m[2] });
  for (const m of all(RX.guidance, q)) {
    const kind = /proc/i.test(m[1]) ? 'Rev. Proc.' : /rul/i.test(m[1]) ? 'Rev. Rul.' : 'Notice';
    push({ type: 'irs_guidance', kind, year: Number(m[2]), num: Number(m[3]) });
  }
  for (const m of all(RX.pub, q)) push({ type: 'irs_pub', num: m[1] });
  for (const m of all(RX.form, q)) push({ type: 'irs_form', form: m[1] });
  for (const m of all(RX.pcaob, q)) push({ type: 'pcaob', num: m[1], paragraph: m[2] ? `.${m[2]}` : undefined });
  for (const m of all(RX.auc, q)) push({ type: 'auc', num: m[1] });
  for (const m of all(RX.isa, q)) push({ type: 'isa', num: m[1] });
  for (const m of all(RX.asc, q)) push({ type: 'asc', topic: m[1], subtopic: m[2], section: m[3], paragraph: m[4] });
  for (const m of all(RX.asu, q)) push({ type: 'asu', year: Number(m[1]), num: Number(m[2]) });
  for (const m of all(RX.regsx, q)) push({ type: 'cfr', title: 17, section: `210.${m[1]}` });
  if (/S-X/i.test(q)) for (const m of all(/\bRule\s*(\d{1,2}[A-Z]?-\d{2})\b/gi, q)) push({ type: 'cfr', title: 17, section: `210.${m[1]}` });
  for (const m of all(RX.sab, q)) push({ type: 'sab', num: m[1] });
  for (const m of all(RX.pcaobOther, q)) push({ type: 'pcaob_other', key: m[1] ? `${m[1].toUpperCase()} ${m[2]}` : `Rule ${m[3]}` });
  for (const m of all(RX.gagas, q)) push({ type: 'gagas', chapter: Number(m[1]), paragraph: m[2] ? `${m[1]}.${m[2]}` : undefined });
  for (const m of all(RX.sas, q)) push({ type: 'sas', num: Number(m[1]) });

  const ita = all(RX.ita, q);
  const eta = all(RX.eta, q);
  for (const m of ita) push({ type: 'ca_act', act: 'ITA', section: m[1], subsection: m[2] || undefined });
  for (const m of eta) push({ type: 'ca_act', act: 'ETA', section: m[1], subsection: m[2] || undefined });

  for (const m of all(RX.usc, q)) push({ type: 'irc', section: m[1], subsection: m[2] || undefined });
  for (const m of all(RX.irc, q)) push({ type: 'irc', section: m[1], subsection: m[2] || undefined });
  // A bare "section 179" means the IRC for US tax, the ITA for Canadian tax.
  if (!ita.length && !eta.length) {
    for (const m of all(RX.section, q)) {
      if (ctx.canada) push({ type: 'ca_act', act: 'ITA', section: m[1], subsection: m[2] || undefined });
      else if (ctx.domain === 'tax') push({ type: 'irc', section: m[1], subsection: m[2] || undefined });
    }
  }
  // Drop IRC hits that are really part of a reg cite (e.g. "1.168(k)-1").
  return out.filter((c) => !(c.type === 'irc' && out.some((o) => o.type === 'cfr' && o.title === 26 && o.section.includes(`.${c.section}`))));
}
