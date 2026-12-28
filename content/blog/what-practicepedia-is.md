---
title: "What PracticePedia is, and how to connect it"
description: "How to add PracticePedia, a free MCP server, to Claude, Cursor, or ChatGPT, and what each endpoint returns."
date: 2026-12-09
order: "1"
slug: what-practicepedia-is
---

PracticePedia answers US audit, tax, and accounting questions with passages and citations from authoritative sources. It is a remote MCP server. There is no account and no API key. It does not write the conclusion. It hands the agent the text, the link, the licence, and, where it has one, the effective date.

The canonical site is [https://practicepedia.ai](https://practicepedia.ai). Connect at [https://practicepedia.ai/mcp](https://practicepedia.ai/mcp).

## The four URLs

Use one.

- All three parts: [https://practicepedia.ai/mcp](https://practicepedia.ai/mcp). Tool names start with `audit_`, `tax_`, or `accounting_`. There are 17 tools.
- Audit only: [https://practicepedia.ai/audit/mcp](https://practicepedia.ai/audit/mcp)
- Tax only: [https://practicepedia.ai/tax/mcp](https://practicepedia.ai/tax/mcp)
- Accounting only: [https://practicepedia.ai/accounting/mcp](https://practicepedia.ai/accounting/mcp)

The transport is Streamable HTTP. Send MCP requests with POST. A browser opening the site gets this page; a client that does not ask for HTML gets a short JSON description at `/`.

## Connect

Add `https://practicepedia.ai/mcp` as a custom connector in your AI assistant. No account and no API key.

In Claude, on a Free, Pro, Max, or Ultra plan, open the connectors page, select Add, then Add custom connector, enter that URL, choose No sign-in, and click Add. On Team or Enterprise, an Owner adds it under Organization settings, then Connectors.

In ChatGPT, custom MCP servers are available for Business and Enterprise/Edu on the web. Open Plugins, select the plus button, then Add custom MCP server, and enter the same URL. Developer mode is not required.

Other assistants that can add a custom connector use the same URL.

## What the tools are

Every part has the same four shared tools:

- `research` answers a question with ranked passages (verbatim where the licence allows) and citation-only references for licensed standards.
- `get_source` opens one citation.
- `verify_citation` checks that a citation exists. With no citation, it lists the sources, how fresh they are, and what may be quoted.
- `status` says whether a standard or a recorded law change is in effect for a period you name.

Audit also has `framework` (which standards apply, and Single Audit thresholds) and `single_audits` (Federal Audit Clearinghouse search, which needs your own free api.data.gov key). Tax has `taxpayer`. Accounting has `reporting_basis` and `filings` (EDGAR and XBRL).

On the combined server the same tools are prefixed. A QC 1000 effective-date check on the audit server is `status`. On the combined server it is `audit_status`, with the citation QC 1000.

## What it will not do

It covers the United States. A question about IFRS, ISA, or another country's tax law comes back as out of scope, not as a guessed foreign rule.

FASB Codification text and AICPA AU-C text are cited, not quoted. The Codification is read at [asc.fasb.org](https://asc.fasb.org/). PCAOB standards are quoted unmodified, with attribution, from [pcaobus.org](https://pcaobus.org/oversight/standards/auditing-standards).

It is a research aid, not audit, tax, or accounting advice. The default limit is 60 requests a minute from one address. `/health` is not limited.

Further notes: [why a citation from a model still needs a check](/blog/check-an-ai-citation), [QC 1000's effective date](/blog/qc-1000-effective-date), [the Single Audit threshold](/blog/single-audit-threshold), and [how to read an ASU effective date](/blog/asu-effective-dates).
