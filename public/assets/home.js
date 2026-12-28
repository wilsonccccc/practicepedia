/* PracticePedia home page: demo and parts */
{
/* real responses, trimmed */
const tk='<svg class="tick" viewBox="0 0 18 14" aria-hidden="true"><path d="M2 7l4 4 10-9"/></svg>';
const D=[
 {k:'tax',tab:'Tax',ask:'Section 179 expensing limit for a C corporation, tax year 2026',tool:'tax_research',
  list:[['IRC § 179','Statute'],['26 CFR § 1.168(k)-1','Regulation'],['IRS Publication 946','Official guidance']],open:0,
  cite:'IRC § 179(b)',title:'Election to expense certain depreciable business assets',rank:1,rlabel:'Statute',
  text:[['(1)','Dollar limitation. The aggregate cost which may be taken into account under subsection (a) for any taxable year shall not exceed <mark>$2,500,000</mark>'+tk+'.'],['(2)','Reduction in limitation. The limitation under paragraph (1) for any taxable year shall be reduced (but not below zero) by the amount by which the cost of section 179 property placed in service during such taxable year exceeds <mark>$4,000,000</mark>'+tk+'.']],
  extra:['Law change that applies to 2026: Pub. L. 119-21 § 70306. The 2026 amounts, $2,560,000 and $4,090,000, are from Rev. Proc. 2025-32 § 4.24.','Also flagged: one base figure was also found in a firm summary, so the result marks that part secondary and says to confirm it in § 179(b).'],
  meta:['Public domain, quote allowed','Saved copy current through Pub. L. 119-149'],link:['uscode.house.gov','https://uscode.house.gov/view.xhtml?req=granuleid:USC-prelim-title26-section179&num=0&edition=prelim']},
 {k:'audit',tab:'Audit',ask:'Single Audit threshold for a nonprofit federal award recipient',tool:'audit_research',
  list:[['2 CFR § 200.518','Regulation'],['2 CFR § 200.501','Regulation'],['GAGAS ch. 6 (2024)','Standard'],['OMB Compliance Supplement','Guidance'],['AU-C 935','Citation only']],open:1,
  cite:'2 CFR § 200.501(a)',title:'Uniform Guidance: audit requirements',rank:2,rlabel:'Regulation',
  text:[['(a)','Audit required. A non-Federal entity that expends <mark>$1,000,000 or more</mark>'+tk+' during the non-Federal entity’s fiscal year in Federal awards must have a single or program-specific audit conducted for that year in accordance with the provisions of this part.']],
  extra:['Framework found: Single Audit, performed under GAGAS, which incorporates AICPA GAAS.','AU-C 935, Compliance Audits, comes back as a citation and link only, because AICPA text is licensed.'],
  meta:['Public domain, quote allowed','eCFR text as of Dec 4, 2026'],link:['ecfr.gov','https://www.ecfr.gov/current/title-2/section-200.501']},
 {k:'acct',tab:'Accounting',ask:'Does ASU 2024-03 apply to a private company for the year beginning January 1, 2027?',tool:'accounting_status',
  list:[['ASU 2024-03','Citation only'],['KPMG effective dates','Secondary'],['FASB, ASUs','Confirm here']],open:0,
  cite:'ASU 2024-03',title:'Disaggregation of income statement expenses (DISE)',rank:6,rlabel:'Citation only',
  status:['Not applicable','to all other entities'],
  text:[['','Applies to <mark>public business entities only</mark>'+tk+'. No ASU text is served: it is © Financial Accounting Foundation, free to read at fasb.org.']],
  extra:['Effective dates come from KPMG’s table (March 2026), a secondary source. The result says so and points to fasb.org to confirm.'],
  meta:['Citation only, quote not allowed','Checked Dec 5, 2026'],link:['fasb.org','https://www.fasb.org/standards/accounting-standards-updates']}
];
$('crew').innerHTML=D.map(d=>chr(d.k)).join('');
const crew=[...$('crew').children];
$('tabs').innerHTML=D.map((d,i)=>`<button role="tab" id="t${i}" aria-selected="false" aria-controls="card">${d.tab}</button>`).join('');
let cur=-1,timer=null,typing=null,auto=true;
function show(i){
 cur=i;const d=D[i];
 [...$('tabs').children].forEach((b,j)=>b.setAttribute('aria-selected',j===i));
 crew.forEach((c,j)=>{c.classList.remove('hop','point');if(j===i){void c.getBoundingClientRect();c.classList.add('hop','point');setTimeout(()=>c.classList.remove('hop'),800)}});
 $('call').innerHTML=`<b>${d.tool}</b> on PracticePedia: ${d.tab}`;
 $('ranked').innerHTML=d.list.map((r,j)=>`<li class="${j===d.open?'open':''}"><span class="n">${j+1}</span><span>${r[0]}</span><span class="k">${r[1]}</span></li>`).join('');
 const card=$('card');card.classList.remove('show');
 card.innerHTML=`<div class="chead"><div><h3>${d.cite}</h3><div class="ctitle">${d.title}</div></div><div class="rank" title="Authority rank ${d.rank} of 6"><i>${[1,2,3,4,5,6].map(r=>`<b class="${r<=d.rank?'on':''}"></b>`).join('')}</i>${d.rlabel}</div></div>`+
  (d.status?`<div class="status">${d.status[0]}<small>${d.status[1]}, fiscal year from 2027-01-01</small></div>`:'')+
  `<div class="text">${d.text.map(t=>`<p>${t[0]?`<span class="no">${t[0]}</span> `:''}${t[1]}</p>`).join('')}</div>`+
  `<div class="extra">${d.extra.map(x=>`<p>${x}</p>`).join('')}</div>`+
  `<div class="meta">${d.meta.map(m=>`<span>${m}</span>`).join('')}<a href="${d.link[1]}" target="_blank" rel="noopener">${d.link[0]} ↗</a></div>`;
 const lis=[...$('ranked').children];
 const ask=$('ask');clearInterval(typing);
 const reveal=()=>{lis.forEach((li,j)=>setTimeout(()=>li.classList.add('in'),RM?0:j*140));setTimeout(()=>card.classList.add('show'),RM?0:lis.length*140+150)};
 if(RM){ask.textContent=d.ask;reveal();return}
 let p=0;ask.innerHTML='<span class="cur"></span>';
 typing=setInterval(()=>{p+=2;ask.innerHTML=d.ask.slice(0,p).replace(/&/g,'&amp;').replace(/</g,'&lt;')+'<span class="cur"></span>';if(p>=d.ask.length){clearInterval(typing);ask.textContent=d.ask;reveal()}},24);
}
function loop(){clearTimeout(timer);if(auto&&!RM)timer=setTimeout(()=>{show((cur+1)%D.length);loop()},10000)}
$('tabs').addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;auto=false;clearTimeout(timer);show(+b.id.slice(1))});
$('tabs').addEventListener('keydown',e=>{if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;e.preventDefault();auto=false;clearTimeout(timer);const i=(cur+(e.key==='ArrowRight'?1:D.length-1))%D.length;show(i);$('t'+i).focus()});
show(0);loop();

/* parts */
const P=[
 {k:'tax',h:'PracticePedia: Tax',tag:'Federal income tax, with 2025 and 2026 changes dated.',ep:'/tax/mcp',
  src:['Internal Revenue Code, from the House Law Revision Counsel','Treasury Regulations, from the eCFR','IRS publications, form instructions, Rev. Procs, Rev. Ruls and Notices','IRS and Treasury rulemaking in the Federal Register','Tax Court and federal court opinions, with your own CourtListener token','A dated register of recent federal law changes and tax-year amounts'],
  tools:['tax_research','tax_get_source','tax_verify_citation','tax_status','tax_taxpayer']},
 {k:'audit',h:'PracticePedia: Audit',tag:'Picks the framework from who the audit is for.',ep:'/audit/mcp',
  src:['PCAOB auditing standards, QC 1000, EI 1000 and rules','AICPA AU-C sections and SASs, by citation','GAO Yellow Book (2024 revision) and Green Book','Uniform Guidance, 2 CFR 200 Subpart F, and the Compliance Supplement','Federal Audit Clearinghouse Single Audit reports and findings'],
  tools:['audit_research','audit_get_source','audit_verify_citation','audit_status','audit_framework','audit_single_audits']},
 {k:'acct',h:'PracticePedia: Accounting',tag:'US GAAP dates by entity type, SEC rules and real filings.',ep:'/accounting/mcp',
  src:['FASB Codification topics and recent ASUs, by citation, with effective dates for public and other entities','SEC Regulation S-X, quoted from the eCFR','SEC Staff Accounting Bulletins','EDGAR full-text search for how peers disclose','XBRL company facts from SEC filings'],
  tools:['accounting_research','accounting_get_source','accounting_verify_citation','accounting_status','accounting_reporting_basis','accounting_filings']}
];
$('parts').innerHTML=P.map(p=>`<article class="part reveal">${chr(p.k)}<h3>${p.h}</h3><p class="tag">${p.tag}</p><ul>${p.src.map(s=>`<li>${s}</li>`).join('')}</ul><div class="tools">${p.tools.map(t=>`<code>${t}</code>`).join('')}</div><div class="endpt">Endpoint <code>${p.ep}</code></div></article>`).join('');
}
