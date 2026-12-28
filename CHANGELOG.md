# Changelog

## 0.9.6

The footer on every page, including `/about`, links the source: Open source (AGPL-3.0) on GitHub. The Product column includes GitHub. `/llms.txt` and `/llms-full.txt` name the same repository and license. The package license is AGPL-3.0-only. The header Connect button uses the same solid pill as Sign in. The homepage subtitle under the heading is "Cited answers for US audit, tax, and accounting."

## 0.9.5

The homepage no longer repeats the Connect an assistant section. The header Connect button still opens the panel, and `/connect` still opens that panel. The footer, About page, and llms.txt say PracticePedia is maintained by Claude, ChatGPT, Grok, Gemini and overseen by Naga Kethavath.

## 0.9.4

The homepage Featured title uses Newsreader with a 1.18 line-height. The homepage adds a featured book, a five-article list, topic chips, a ticker, and a spine shelf. Article pages use a header search field, a Contents scrollspy, and sans body text. Connect opens a panel with the MCP URL and the current Claude and ChatGPT custom-connector steps. Human pages no longer show CLI commands or JSON config. The footer, About page, JSON-LD, and llms.txt name Naga Kethavath as creator of PracticePedia. Human-facing pages no longer name a parent company.

## 0.9.3

Search suggests matching articles while you type. `/page/<slug>` redirects to `/wiki/<slug>`. A missing article offers search and a topic request. Signed-in readers get an account menu. Article pages list Contents, related articles, and citation links.

## 0.9.2

The public header matches the encyclopedia pattern: wordmark and search on inner pages, and only the request, theme, and sign-in controls. Library, About, and Connect stay in the footer.

## 0.9.1

The public site uses a dark monochrome theme, with a remembered light theme. Inter and Newsreader are served from this site.

## 0.9.0

The public site is an encyclopedia of the saved sources: search, article pages, and reader proposals. Sign-in is an email link through Supabase. MCP stays anonymous.

## 0.8.0

Source calls are limited per address: 60 a minute and 1,000 a day. `initialize` and `tools/list` have a higher allowance. Over the limit the answer is HTTP 429 with `Retry-After` and a JSON-RPC error. Each MCP call writes one `usage` log line. The address is a salted hash. The question and the arguments are not stored. `GET /admin/stats` shows totals for this process when `ADMIN_TOKEN` matches. There is still no account.

## 0.7.5

The footer, JSON-LD, and llms.txt name the publisher of the site.

## 0.7.4

The public address is https://practicepedia.ai. Endpoints are unchanged: `/mcp`, `/audit/mcp`, `/tax/mcp`, `/accounting/mcp`.

## 0.7.3

The home page explains Jev: it reads the question and picks the area. PracticePedia ranks each passage by authority. The sources run to thousands of pages. One question opens the matching sections.

## 0.7.2

Library is the only reading section. `/blog` and `/digest` redirect into it. Pages carry canonical URLs, Open Graph, Twitter tags, JSON-LD, `/llms.txt`, and one shared page width.

## 0.7.1

The public pages use the yellow workpaper design: home, library, blog, digest, subscribe and privacy. `GET /` is still JSON when the client does not ask for HTML. The library holds the curated reading, the digest items and the PracticePedia notes.

## 0.7.0

The digest is a curated weekly list at `/digest`, with issue pages, tag filters, and `/digest/rss.xml`. Issue files live in `content/digest/`. Newsletter signup is double opt-in through Resend when `RESEND_API_KEY` and `RESEND_AUDIENCE_ID` are set, and the form says the list is not open when they are not.

## 0.6.0

PracticePedia is the public name. Cited answers for US audit, tax, and accounting.

- Server title, instructions, health JSON, pages, and the npm package name are PracticePedia.
- Browser `GET /` is an HTML page. Other clients still get JSON.
- Blog at `/blog`, with `/blog/rss.xml`, `/sitemap.xml`, and `/robots.txt`.
- Canonical site `https://practicepedia.ai`.
- `practicepedia.org` and `www` hosts redirect to the apex and keep the HTTP method.
- Endpoint paths and tool names are unchanged.
- The public command names are `practicepedia-*`.

## 0.5.0

Public name change. Tool names were unchanged from 0.4.0.

## 0.4.0

Removed the 0.2.0 tool names (`law_status`, `crosswalk`, `list_sources`, and the rest). Reconnect a client to pick up the shorter list.
