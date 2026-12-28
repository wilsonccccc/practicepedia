# Nightly snapshots as a Render cron job (prepared, not created)

Nothing here has been created on Render. Creating the cron job costs money
and waits on the owner's yes.

## The job

| Setting | Value |
|---|---|
| Type | Cron job |
| Name | `practicepedia-snapshot` |
| Repo / branch | `nagax-k/practicepedia`, branch `main` |
| Root directory | repository root |
| Runtime | Node |
| Build command | `npm ci` |
| Command | `npm run snapshot` |
| Schedule | `0 9 * * *` (09:00 UTC, 2 AM Mountain) |
| Plan | Starter (0.5 CPU, 512 MB) |
| Region | same as the PracticePedia web service |
| Env | `PRACTICEPEDIA_SNAPSHOT_DIR=/tmp/cite-snapshots`, plus the storage keys below |

## Cost

Render bills cron jobs by the second while they run. Starter is $0.00016 a
minute, so a nightly run of 10 to 20 minutes is about $0.05 to $0.10 a month.
Every cron job has a minimum charge of $1 a month, so the bill is **$1 a
month**. (Render docs and pricing page, read Dec 5, 2026.)

## Where the snapshots go

A cron job cannot use a persistent disk, and it cannot write to the web
service's disk. The job writes to its own `/tmp` and then has to copy the
result somewhere the web service can read. Two ways, neither built yet:

1. **Supabase Storage** (recommended): a private bucket `cite-snapshots`.
   The job uploads new versions and the manifest; the web service reads the
   manifest at start and fetches a saved copy on a miss. Needs a service key
   on the cron job and a read key on the web service. Free tier is 1 GB.
2. **Commit to the `main` branch** with a GitHub token: simplest to read, but
   every run that changes a document redeploys the web service and the
   Title 26 XML makes the repo heavy.

## Will the job be refused?

Checked from the running PracticePedia service on Dec 5, 2026 (`/health`):
`pcaobus.org` answers 403 and `uscode.house.gov` answers 404 to Render. A
cron job in the same region leaves through the same Render outbound
addresses, so it will very likely get the same answers. That means the two
sources the snapshots are mostly for (PCAOB standards and the current U.S.
Code) would likely still fail from Render; eCFR, IRS, Federal Register,
govinfo and SEC already answer the web service directly.

The OLRC bulk download (`uscode.house.gov/download/...`) is a different path
from the page view and was not tested from Render; it can only be tested by
running the job there.

Running the same command on the Mac mini (free, not on Render's addresses)
avoids both problems, with the same storage step.
