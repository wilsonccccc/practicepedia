// Question routing. A keyword router always runs. If the customer supplies a
// TypeSafe Jev key (TYPESAFE_API_KEY, or JEV_API_KEY, or on the remote server
// the caller's own X-Jev-Key header), Jev's typed "choice"
// and "noul" answers pick the topic, jurisdiction and scope instead, with the
// keyword result as the fallback. Jev only routes: it never writes answers.

import { postJson } from './http.js';
import { extractCitations } from './cite.js';
import { terms } from './text.js';
import { requestJevKey, takeServerJevCall } from './context.js';

const CANADA = /\b(canada|canadian|cra|gst\/hst|hst|qst|pst|t2|t4|t4a|t5|t5013|t1|ontario|quebec|québec|alberta|british columbia|manitoba|saskatchewan|nova scotia|new brunswick|newfoundland|p\.e\.i|yukon|ita|cca|sr&ed|tosi|aspe|asnpo|psas|cas \d{3}|cpa canada)\b/i;
const US_STATE = /\b(sales tax|use tax|nexus|wayfair|state income tax|franchise tax|gross receipts tax|alabama|alaska|arizona|arkansas|california|colorado|connecticut|delaware|florida|georgia|hawaii|idaho|illinois|indiana|iowa|kansas|kentucky|louisiana|maine|maryland|massachusetts|michigan|minnesota|mississippi|missouri|montana|nebraska|nevada|new hampshire|new jersey|new mexico|new york|north carolina|north dakota|ohio|oklahoma|oregon|pennsylvania|rhode island|south carolina|south dakota|tennessee|texas|utah|vermont|virginia|washington|west virginia|wisconsin|wyoming)\b/i;

export function heuristic(question, domain) {
  const q = question.toLowerCase();
  const scored = domain.topics
    .map((t) => {
      let score = 0;
      for (const k of t.keywords) if (q.includes(k)) score += k.includes(' ') ? 2 : 1;
      return { id: t.id, score };
    })
    .filter((t) => t.score > 0)
    .sort((a, b) => b.score - a.score);
  const canada = CANADA.test(question);
  const jurisdiction = canada ? 'canada' : US_STATE.test(question) && domain.id === 'tax' ? 'us_state' : 'us_federal';
  return {
    // Keep a second topic only if it is nearly as strong as the first.
    topics: scored.filter((t, i) => i === 0 || (i === 1 && t.score >= Math.max(2, scored[0].score / 2))).map((t) => t.id),
    jurisdiction,
    in_scope: scored.length > 0 || null,
    method: 'keywords',
  };
}

// Thrown when the server's own key is over its limit, so classify() can say why
// it used keywords. Not an error for the caller: the request still succeeds.
class JevLimited extends Error {}

async function jev(question, domain) {
  // A key the caller brought with this request wins over the server's own and
  // is never limited here.
  const own = requestJevKey();
  const key = own || process.env.TYPESAFE_API_KEY || process.env.JEV_API_KEY;
  if (!key) return null;
  if (!own) {
    const gate = takeServerJevCall();
    if (!gate.ok) throw new JevLimited(gate.reason);
  }
  const base = process.env.JEV_BASE_URL || 'https://api.typesafe.ai/v1/systemone';
  const criteria = Object.fromEntries(domain.topics.map((t) => [t.id, t.label]));
  criteria.other = 'None of these topics';
  const body = {
    model: process.env.JEV_MODEL || 'jev-latest',
    state: question,
    questions: {
      topic: {
        type: 'choice',
        instructions: `Which ${domain.label} topic is this question mainly about?`,
        criteria,
      },
      jurisdiction: {
        type: 'choice',
        instructions: 'Whose law or standards govern the answer?',
        criteria: {
          us_federal: 'United States federal (IRS, FASB, SEC, PCAOB, AICPA, federal awards)',
          us_state: 'A US state or local government (sales tax, state income tax)',
          canada: 'Canada (CRA, Income Tax Act, GST/HST, CPA Canada)',
          international: 'International (IFRS, ISA, another country)',
        },
      },
      in_scope: {
        type: 'noul',
        instructions: `Is this a ${domain.label} question that authoritative ${domain.label} sources could answer?`,
      },
    },
  };
  const res = await postJson(base, body, { headers: { Authorization: `Bearer ${key}` }, timeoutMs: 8000 });
  const a = res.answers || {};
  return {
    topic: a.topic?.choice,
    topic_confidence: a.topic?.confidence,
    jurisdiction: a.jurisdiction?.choice,
    jurisdiction_confidence: a.jurisdiction?.confidence,
    in_scope: typeof a.in_scope?.noul === 'number' ? a.in_scope.noul : null,
    model: res.model,
  };
}

export async function classify(question, domain) {
  const h = heuristic(question, domain);
  let result = { ...h };
  let note = null;
  try {
    const j = await jev(question, domain);
    if (j) {
      const topics = [...h.topics];
      if (j.topic && j.topic !== 'other' && (j.topic_confidence ?? 0) >= 0.5) {
        result.topics = [j.topic, ...topics.filter((t) => t !== j.topic)].slice(0, 2);
      }
      if (j.jurisdiction && (j.jurisdiction_confidence ?? 0) >= 0.6) result.jurisdiction = j.jurisdiction;
      result.in_scope = j.in_scope;
      result.method = `jev (${j.model || 'jev'}) with keyword fallback`;
      result.jev = j;
    }
  } catch (err) {
    note = err instanceof JevLimited
      ? `The shared Jev key's ${err.message === 'ip' ? 'per-address' : 'daily'} limit is reached, so keywords routed this question. Send your own key in the X-Jev-Key header to skip the limit.`
      : `Jev classifier unavailable (${err.message}); used keywords.`;
  }
  const citations = extractCitations(question, { canada: result.jurisdiction === 'canada', domain: domain.id });
  return { ...result, citations, terms: terms(question), note };
}
