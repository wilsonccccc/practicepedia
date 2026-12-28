---
title: "Check an AI citation before you repeat it"
description: "A plausible accounting or tax citation from a model is not evidence. How PracticePedia's verify_citation decides, and where to open the source."
date: 2026-12-09
order: "2"
slug: check-an-ai-citation
---

A model can write `ASC 606-10-25-1` or `IRC 179` because those shapes appear in its training, not because it opened the book. The sentence can be fluent and the citation can still be the wrong paragraph, a retired number, or a section that does not say what the sentence claims. You cannot tell from the prose.

PracticePedia's `verify_citation` tool is the check. It does not grade the model's conclusion. It asks whether the citation is one the sources can support.

## What the check actually does

`verify_citation` opens public sources live. For licensed standards it checks the number against a known list. The result is `valid` true, false, or null.

- **true** means the citation was found, or the number is on the list.
- **false** means the source has no such section, or the number is not a real one in the range the list can reject.
- **null** means the list cannot decide. An older SAS, for example, may still be real. The note says so, and names where to look.

With no citation, the same tool lists the sources that server reads, how fresh they are, what may be quoted, and the server version. That list is the contract. If a source is not on it, the server did not read it.

Call it on the part that owns the citation. On the combined server the names are `audit_verify_citation`, `tax_verify_citation`, and `accounting_verify_citation`.

On the combined server, ask `tax_verify_citation` for IRC 179, or `accounting_verify_citation` for ASC 842.

## What each kind of citation can prove

These limits are in the server, not in a style guide.

**Internal Revenue Code.** The text is public. The server reads the House OLRC site ([uscode.house.gov](https://uscode.house.gov/)), with GovInfo as a fallback. A successful check can return the section. The OLRC copy says which public law it is current through. A brand-new section may not be in that edition yet; the tax register still knows some of those, and the check says so.

**Treasury regulations and the eCFR.** Title 26 (tax) and title 17 (SEC Regulation S-X) and title 2 (Uniform Guidance) are read from the eCFR. The eCFR is unofficial and updates daily. The official text is the Federal Register and the Code of Federal Regulations. Start at [ecfr.gov](https://www.ecfr.gov/).

**PCAOB auditing standards.** The AS number is checked against PracticePedia's index of the standards, which follows the PCAOB's reorganized numbering from AS 1000 through AS 6115. A paragraph is checked in the text when the text could be read. The pages are on [pcaobus.org](https://pcaobus.org/oversight/standards/auditing-standards). Standards are quoted unmodified, with attribution.

**AICPA AU-C and SASs.** Citation only. The text is not served. SAS numbers are checked against the list of recent SASs, 142 and later. An older number may still be real. Confirm it on the AICPA's list of currently effective standards.

**FASB ASC.** Only the topic number is checked against PracticePedia's topic list. The subtopic, section, and paragraph are not, because the Codification text is licensed and is not in the server. `ASC 842` can come back as a known topic. `ASC 842-10-25-1` does not prove that paragraph. Read it at [asc.fasb.org](https://asc.fasb.org/) (free account). ASU dates are a separate register, and they are secondary: confirm them at [fasb.org](https://www.fasb.org/standards/accounting-standards-updates).

**A citation from another country, or from the wrong part.** The audit server does not open an IRC section. The accounting server does not treat IFRS as US GAAP. You get a refusal or an out-of-scope note, not a borrowed answer.

## Then open it

`get_source` returns the text where the licence allows, with the canonical link. `research` returns ranked passages for a question in plain language, each with citation, URL, authority, licence, and an as-of date, plus citation-only references for licensed standards.

A useful order:

1. Take the citation the model wrote.
2. `verify_citation`. If `valid` is false, do not repeat it. If it is null, open the issuer's page named in the note.
3. `get_source` for a public citation, and read the passage against the claim.
4. For ASC or AU-C, follow the link and read the licensed text yourself.

IRS guidance (publications, form instructions, revenue procedures) is official guidance, not the statute. The server marks that. A publication can explain a section and still not be the law.

Nothing in this check measures how often models invent citations. It only gives you a way to settle the one in front of you.
