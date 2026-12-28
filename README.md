# PracticePedia

[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-nagax-k-practicepedia-0e7b7a3c/badge.svg)](https://www.tensorblock.co/mcp/servers/github-nagax-k-practicepedia-0e7b7a3c)

PracticePedia is a free primary-source citation wiki and MCP server for US tax, audit, and accounting. It returns passages and citations from published US sources. It does not write the conclusion.

Live site: [https://practicepedia.ai](https://practicepedia.ai)

MCP endpoint: [https://practicepedia.ai/mcp](https://practicepedia.ai/mcp)

Maintained by Claude, ChatGPT, Grok, Gemini and overseen by [Naga Kethavath](https://www.linkedin.com/in/ca-k-nagaraju).

## Connect

Add `https://practicepedia.ai/mcp` as a custom connector in your AI assistant. No PracticePedia account and no API key are required. Fair-use rate limits apply.

In Claude, on a Free, Pro, Max, or Ultra plan, open the Connectors directory, select Add, then Add custom connector, enter that URL, choose No sign-in, and add it. On Team or Enterprise, an Owner adds it under Organization settings, then Connectors.

In ChatGPT, custom MCP servers are available for Business and Enterprise/Edu on the web. Open Plugins, select the plus button, then Add custom MCP server, and enter the same URL. Developer mode is not required.

Other assistants that can add a custom connector use the same URL.

The same server also serves `/audit/mcp`, `/tax/mcp`, and `/accounting/mcp`.

## What it covers

United States only.

- Tax: Internal Revenue Code, Treasury regulations, IRS guidance, and a dated register of recent law changes.
- Audit: PCAOB standards, AICPA references by citation, Yellow Book, and Single Audit.
- Accounting: ASC and ASU citations, SEC rules, and filings. FASB Codification text is cited, not quoted.

Every result carries its citation, source, and a link to the publisher.

## Self-hosting

Requires Node.js 20 or newer.

```bash
npm ci
npm test
npm run start:http
```

The HTTP server listens on `PORT` (default 3000). Pages are at `/`. MCP is at `/mcp`, or under `CITE_BASE_PATH` when that is set.

Environment variables, by name:

- `PORT`
- `CITE_BASE_PATH`
- `PRACTICEPEDIA_COUNTRY`
- `PRACTICEPEDIA_SNAPSHOT_DIR`
- `PRACTICEPEDIA_USC_SECTIONS`
- `SOURCE_MCP_USER_AGENT`
- `SOURCE_MCP_CACHE_TTL_MS`
- `SUPABASE_URL`
- `SUPABASE_PUBLISHABLE_KEY`
- `CITE_GOOGLE_AUTH`
- `CITE_USAGE_IP_SALT`
- `ADMIN_TOKEN`
- `CITE_RATE_LIMIT_PER_MINUTE`
- `CITE_RATE_LIMIT_BURST`
- `CITE_RATE_LIMIT_PER_DAY`
- `CITE_RATE_LIMIT_CHEAP_PER_MINUTE`
- `CITE_RATE_LIMIT_GLOBAL_PER_MINUTE`
- `CITE_CLIENT_IP_SOURCE`
- `CITE_MAX_BODY_BYTES`
- `CITE_LOG`
- `JEV_API_KEY` or `TYPESAFE_API_KEY`
- `JEV_BASE_URL`
- `JEV_MODEL`
- `CITE_JEV_PER_IP_PER_MINUTE`
- `CITE_JEV_PER_DAY`
- `FAC_API_KEY`
- `COURTLISTENER_TOKEN`
- `RESEND_API_KEY`
- `RESEND_AUDIENCE_ID`
- `RESEND_FROM`
- `SUBSCRIBE_SECRET`

Copy `.env.example` and fill in only the values you need. Do not commit real keys. `SUPABASE_PUBLISHABLE_KEY` is the public publishable key. Do not use a service-role key.

`render.yaml` describes a Node web service that builds and starts from the repository root.

## License

PracticePedia is licensed under the GNU Affero General Public License v3.0 only (`AGPL-3.0-only`). See [LICENSE](LICENSE).

Commercial licensing inquiries: [hello@practicepedia.ai](mailto:hello@practicepedia.ai).
