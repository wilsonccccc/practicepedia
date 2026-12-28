# Digest curation

Issues live in `content/digest/` as one JSON file each (`issue-001.json`, `issue-002.json`, ...). Adding an issue is a pull request that adds the file. Tests load every file and reject it if the shape is wrong.

A later job may open those pull requests. It should follow this guide. A person merges.

## File

```json
{
  "number": 2,
  "title": "Short issue title",
  "published": "2026-12-16",
  "intro": "Two to four sentences on why this week hangs together.",
  "items": [
    {
      "id": "kebab-case-id",
      "title": "The title as published",
      "url": "https://example.com/the-piece",
      "source": "Publisher name",
      "author": "Name or handle as published",
      "published": "2026-12-14",
      "tags": ["audit"],
      "summary": "Two to four sentences in our voice."
    }
  ]
}
```

`tags` are only `audit`, `tax`, `accounting`, and `ai`. An item needs at least one. `id` is lowercase letters, digits, and hyphens, unique inside the issue. Issue `number` is unique in the folder. Dates are `YYYY-MM-DD`. Links are `https`.

## Voice

The summary is ours. Say why a practitioner should care, in two to four sentences, with a little personality. Do not paste the source's paragraphs. A short quote is allowed when it is actually on the page, in quotation marks, and no longer than a sentence.

## What gets in

- Prefer primary sources: PCAOB, FASB, AICPA, IRS, SEC, and the statute or release itself. A firm or Journal of Accountancy piece can carry a primary item when it is the thing practitioners will actually read. Link that piece, and name the release it depends on.
- Credit the author or handle printed on the piece. A release with no byline is credited to the institution (`PCAOB`, `Internal Revenue Service`).
- The item should be recent, about the last 60 days, unless the issue is explicitly a look back.
- Skip anything you cannot open. A link that does not resolve does not ship. Do not invent titles, dates, authors, quotes, or numbers. If a figure is in the summary, it is a figure you read on the linked page.
- No AI tag unless the piece is actually about AI in practice and you read it.

## Check before the PR

Open every URL. Confirm the title, the date, and the author on the page. Read the summary out loud and delete any sentence you could not point at. `npm test` must pass.
