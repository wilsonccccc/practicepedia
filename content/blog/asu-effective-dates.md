---
title: "How to read an ASU effective date for a fiscal year"
description: "PracticePedia's ASU register, from ASU 2023-05 through 2026-03, is a secondary date list. How the server applies a date, and where to confirm it at FASB."
date: 2026-12-09
order: "5"
slug: asu-effective-dates
---

The FASB Accounting Standards Codification is licensed. PracticePedia cites a topic and links [asc.fasb.org](https://asc.fasb.org/). It does not quote the Codification. ASU text is licensed the same way. What the server can tell you is whether an ASU in its register looks required for a fiscal year, and it will tell you that the dates are secondary.

## Where the dates come from

Checked 2026-12-05. Two secondary sources, both KPMG:

- [ASU effective dates (March 2026)](https://kpmg.com/kpmg-us/content/dam/kpmg/frv/pdf/2026/asu-effective-dates.pdf)
- [2026 ASUs](https://kpmg.com/us/en/frv/reference-library/asu/asu-2026.html)

Confirm every date in the ASU itself at [fasb.org/standards/accounting-standards-updates](https://www.fasb.org/standards/accounting-standards-updates) before you rely on it. If the ASU and this list disagree, the ASU wins.

The register runs from ASU 2023-05 through ASU 2026-03. It is not a list of every ASU FASB has ever issued.

## How a date is applied

For an ordinary ASU the register stores the date after which fiscal years beginning are in the new guidance. The comparison is strict. A fiscal year that **starts on** the date is not yet required. A fiscal year that starts later is.

`pbe` means a public business entity (SEC filers and other public business entities). `other` means all other entities: private companies, most not-for-profits, employee benefit plans. A missing date means the ASU does not apply to that group. Early adoption may be permitted; the server says to check the ASU.

Three ASUs are not on that rule:

- **ASU 2025-02**, removal of SEC paragraphs following SAB 122, is effective on issuance (2025-03-18).
- **ASU 2023-05**, joint venture formations, is prospective for joint ventures formed on or after January 1, 2025.
- **ASU 2023-06**, disclosure improvements, is contingent. Each amendment is effective when the SEC removes the related disclosure from Regulation S-X or S-K. An amendment lapses if the SEC has not done so by June 30, 2027.

## One worked example

**ASU 2024-03**, disaggregation of income statement expenses (DISE), Topic 220. The register's note says public business entities only.

- Public business entities: fiscal years beginning after December 15, 2026. Interim periods in fiscal years beginning after December 15, 2027.
- Other entities: does not apply.

So a public business entity with a fiscal year beginning January 1, 2027 is in the first year the register calls required. A fiscal year beginning December 15, 2026 is not yet required, because the year does not begin *after* that date. A private company is out of the ASU's scope in this register.

Ask it on [https://practicepedia.ai/accounting/mcp](https://practicepedia.ai/accounting/mcp). On the combined server the name is `accounting_status`.

Ask `status` for ASU 2024-03, a public business entity, and a fiscal year beginning 2027-01-01.

`entity_type` is `pbe` or `other`. Leave `asu_or_topic` out and pass both `entity_type` and `fiscal_year_begin` to list every recent ASU the register sorts into required this year, already required, or still to come. That list is meant for a SAB 74 disclosure and a close checklist, and every row still says the dates are secondary.

`reporting_basis` is the step before that, when you do not yet know whether the entity is a public business entity. Governments (GASB) and IFRS reporters are flagged as not covered.

## The register, in short

Dates are "fiscal years beginning after," unless the note above says otherwise. "Annual" and "interim" are the register's own notes.

- **2026-03** Fair value of equity securities with sale restrictions held by investment companies (820, 946). PBE and other: after December 15, 2027.
- **2026-02** Environmental credits (818). PBE: after December 15, 2027. Other: after December 15, 2028.
- **2026-01** Paid-in-kind dividends on preferred stock (505). PBE and other: after December 15, 2026.
- **2025-12** Codification improvements. PBE and other: after December 15, 2026.
- **2025-11** Interim reporting: narrow-scope improvements (270). Applies to interim periods only. PBE: after December 15, 2027. Other: after December 15, 2028.
- **2025-10** Government grants received by business entities (832). PBE: after December 15, 2028. Other: after December 15, 2029.
- **2025-09** Hedge accounting improvements (815). PBE: after December 15, 2026. Other: after December 15, 2027.
- **2025-08** Purchased loans (326, 310). PBE and other: after December 15, 2026.
- **2025-07** Derivatives scope refinements and share-based noncash consideration from a customer (815, 606). PBE and other: after December 15, 2026.
- **2025-06** Internal-use software: targeted improvements (350). PBE and other: after December 15, 2027.
- **2025-05** Credit losses on current accounts receivable and contract assets, a practical expedient (326, 310). PBE and other: after December 15, 2025.
- **2025-04** Share-based consideration payable to a customer (606, 718). PBE and other: after December 15, 2026.
- **2025-03** Determining the accounting acquirer when the acquiree is a variable interest entity (805, 810). PBE and other: after December 15, 2026.
- **2025-01** Clarifying the effective date of ASU 2024-03 (220). PBE: annual periods after December 15, 2026, and interim periods in fiscal years beginning after December 15, 2027. Does not apply to other entities.
- **2024-04** Induced conversions of convertible debt (470). PBE and other: after December 15, 2025.
- **2024-03** Disaggregation of income statement expenses (220). Public business entities only. See the example above.
- **2024-02** Removing references to the Concepts Statements. PBE: after December 15, 2024. Other: after December 15, 2025.
- **2024-01** Profits interest and similar awards (718). PBE: after December 15, 2024. Other: after December 15, 2025.
- **2023-09** Income tax disclosures (740). Annual disclosures. PBE: after December 15, 2024. Other: after December 15, 2025.
- **2023-08** Crypto assets (350). PBE and other: after December 15, 2024.
- **2023-07** Segment reporting improvements (280). Public entities in the scope of ASC 280 only. Annual: after December 15, 2023. Interim periods in fiscal years beginning after December 15, 2024. Does not apply to other entities.

ASU 2025-02, 2023-06, and 2023-05 are the three special cases above, not "beginning after" dates.

A public business entity with a fiscal year beginning January 1, 2026 is past December 15, 2024, so ASU 2023-09 is already required for that year in this register, not in its first year. Confirm the disclosure requirements in the ASU. The server will not quote them.
