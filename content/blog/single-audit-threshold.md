---
title: "When a Single Audit is required under 2 CFR 200.501"
description: "The Single Audit and Type A thresholds PracticePedia records for fiscal years beginning on or after October 1, 2024, and where to read 2 CFR 200.501."
date: 2026-12-09
order: "4"
slug: single-audit-threshold
---

A Single Audit is the audit of a non-federal entity that spends federal awards, under Subpart F of the Uniform Guidance, 2 CFR part 200. PracticePedia's register titles 2 CFR 200.501 "Audit requirements" and 2 CFR 200.518 "Major program determination."

The current text is on the eCFR:

- [2 CFR 200.501](https://www.ecfr.gov/current/title-2/section-200.501)
- [2 CFR 200.518](https://www.ecfr.gov/current/title-2/section-200.518)

The eCFR is the text to quote. The figures below are not a substitute for it.

## What the register records

Checked 2026-12-05, the register describes the 2024 revision of the Uniform Guidance as 89 FR 30046, April 22, 2024. The threshold figures are taken from the [Ohio Auditor of State's September 2024 summary of that revision](https://ohioauditor.gov/resources/docs/2024_UG_Update_Summary_Sept2024.pdf). That summary is a secondary source. The server's own check on a threshold answer is: quote 2 CFR 200.501 and 200.518 with `get_source` to confirm the current text.

The register's before-and-after figures are:

- **Single Audit threshold (2 CFR 200.501):** $750,000 before, $1,000,000 after.
- **Minimum Type A threshold (2 CFR 200.518):** $750,000 before, $1,000,000 after.
- **De minimis indirect cost rate (2 CFR 200.414(f)):** 10% of MTDC before, 15% of MTDC after.
- **Equipment threshold (2 CFR 200.1):** $5,000 before, $10,000 after.

The register states when the revision applies, in these words: "Applies to fiscal years beginning on or after October 1, 2024 (first year ends September 30, 2025)."

The server applies that line as a date comparison. A fiscal year beginning on 2024-10-01 is the revised rules, so the Single Audit threshold it reports is $1,000,000. A fiscal year beginning on 2024-09-30 is the earlier rules, so the threshold it reports is $750,000.

For a year on the new threshold, the explanation it returns is: a non-federal entity that expends $1,000,000 or more in federal awards in the fiscal year must have a Single Audit or, where allowed, a program-specific audit (2 CFR 200.501). "Where allowed" is the register's phrase. 2 CFR 200.507 is titled "Program-specific audits" in the same list. Read that section before you treat a program-specific audit as available.

## Ask for the year in front of you

On [https://practicepedia.ai/audit/mcp](https://practicepedia.ai/audit/mcp), `framework` takes `fiscal_year_begin` for the thresholds and can take a short description of the auditee. On the combined server the tool is `audit_framework`.

Ask `framework` with a short description of the auditee and the fiscal year begin date.

July 1, 2025 is after October 1, 2024, so this year is on the $1,000,000 side of the register. Then open the section:

Then open `get_source` for 2 CFR 200.501.

`get_source` reads the eCFR. If the quoted words and the register's dollar figure ever disagree, the eCFR passage is the one to follow, and the register is due for an update.

Filed Single Audits are a different tool, `single_audits`, against the Federal Audit Clearinghouse at [api.fac.gov](https://api.fac.gov). It stays off until `FAC_API_KEY` is set to your own free api.data.gov key. How to get one is documented at [fac.gov/api](https://fac.gov/api). PracticePedia does not ship a shared key.

The OMB Compliance Supplement is linked, not ingested: [whitehouse.gov/omb/information-resources/guidance/compliance-supplement](https://www.whitehouse.gov/omb/information-resources/guidance/compliance-supplement).
