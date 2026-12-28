# Saved copies of public sources

Made by the nightly job (`npm run snapshot`). PracticePedia reads them when
a source refuses the server, and `get_source` with `as_of` reads the version
in force on a date. Each document has an `index.json` listing its dated
versions; a new version is written only when the text changes.

Runs already saved keep the `user_agent` string that was sent that day. New runs send the PracticePedia agent string.

| Folder | What | From |
| --- | --- | --- |
| `pcaob/` | PCAOB auditing standards | pcaobus.org, one page per standard |
| `usc/` | Internal Revenue Code sections the tax part cites | OLRC bulk USLM XML, current release point |
| `ecfr/` | Cited 2, 17 and 26 CFR sections | GPO eCFR bulk XML (govinfo.gov) |
| `irs/` | IRS publications and instructions the tax part cites | irs.gov pages |

EDGAR, the Federal Register and XBRL are always read live. FASB and AICPA
text is never saved. The job respects robots.txt, sends an honest
User-Agent and pauses between requests to the same site.

Public-domain government text, except PCAOB standards: Source: PCAOB,
pcaobus.org, reproduced without modification; the PCAOB does not endorse
this service.
