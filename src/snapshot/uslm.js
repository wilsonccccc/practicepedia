// The U.S. Code in USLM XML (the OLRC's bulk download): pull out sections
// and turn them into plain text laid out like the printed Code.

const BLOCK = /<\/?(?:subsection|paragraph|subparagraph|clause|subclause|item|subitem|content|chapeau|continuation|heading|p|sourceCredit|table|tr)\b[^>]*>/g;

const decode = (s) =>
  s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');

/** Plain text of one USLM <section> element, without its editorial notes. */
export function uslmText(xml) {
  return decode(
    xml
      .replace(/<notes\b[\s\S]*?<\/notes>/g, '')
      .replace(/<note\b[\s\S]*?<\/note>/g, '')
      .replace(/<num\b[^>]*>([\s\S]*?)<\/num>/g, '$1 ')
      .replace(/<heading\b[^>]*>/g, '')
      .replace(BLOCK, '\n')
      .replace(/<[^>]+>/g, '')
  )
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

/** "Public Law 119-43" from the document's metadata or file name, or null. */
export function releasePoint(xml, fileName = '') {
  const m = xml.slice(0, 5000).match(/<docPublicationName>[^<]*?(\d{2,3})-(\d+)\s*<\/docPublicationName>/) || String(fileName).match(/@(\d{2,3})-(\d+)/);
  return m ? `Public Law ${m[1]}-${m[2]}` : null;
}

/**
 * Sections of a title: [{ num, heading, text }]. With `wanted`, only those
 * section numbers ("179", "199A").
 */
export function sections(xml, { title = 26, wanted } = {}) {
  const want = wanted ? new Set([...wanted].map(String)) : null;
  const out = [];
  const open = new RegExp(`<section\\b[^>]*\\bidentifier="/us/usc/t${title}/s([0-9A-Za-z-]+)"[^>]*>`, 'g');
  let m;
  while ((m = open.exec(xml))) {
    const num = m[1];
    if (want && !want.has(num)) continue;
    const end = closingSection(xml, m.index + m[0].length);
    if (end < 0) break;
    const body = xml.slice(m.index, end);
    const heading = (body.match(/<heading\b[^>]*>([\s\S]*?)<\/heading>/) || [])[1];
    out.push({ num, heading: heading ? decode(heading.replace(/<[^>]+>/g, '')).trim() : null, text: `§${num}. ${uslmText(body).replace(/^§?\s*[0-9A-Za-z-]+\.\s*/, '')}` });
    open.lastIndex = end;
  }
  return out;
}

function closingSection(xml, from) {
  const tag = /<(\/?)section\b[^>]*?(\/?)>/g;
  tag.lastIndex = from;
  let depth = 1;
  let t;
  while ((t = tag.exec(xml))) {
    if (t[2] === '/') continue;
    depth += t[1] ? -1 : 1;
    if (depth === 0) return t.index + t[0].length;
  }
  return -1;
}
