# Free-Tier Deployment Runbook

## December 2026 Google Trial Deployment

The configured project is `courtside-nba-ryanv`, with a private Cloud Run service
`courtside-worker` in `us-east1`. Its Odds API key is in Secret Manager, accessed
only by the runtime service identity. The account remains a **free trial**;
deployment does not upgrade it to paid billing. Google stops trial resources
after 90 days or exhaustion of the $300 credit unless the owner manually
upgrades. This is not a permanent free-hosting guarantee.

Project-scoped usage alerts are configured at $0.50, $1, and $5 per month,
excluding credits so underlying consumption is visible. Alerts are not a hard
cap. Review the trial end date and remaining credits in the billing dashboard.

Private state lives in `gs://courtside-nba-ryanv-state/courtside/`. A successful
checkpoint retains one daily ledger backup; `hosted/gcs_lifecycle.json` removes
backups after 30 days. Bucket soft delete is disabled to avoid retaining every
overwritten full-ledger snapshot. The local migration ledger is a rollback copy;
never upload it over an active cloud ledger.

The migration ledger is approximately 1.9 GB uncompressed. The deployment uses
8 GiB memory because Cloud Run temporary files consume memory and a consistent
SQLite backup requires a second copy. Do not assume this workload stays inside
ongoing monthly free allowances. `-Memory` and `-Cpu` are explicit deployment
parameters; compacting repeated archived inputs and reducing idle work are
future cost improvements.

The scheduler is `courtside-five-minute`. Use `-StartPaused` during migration,
verify an actual refresh/checkpoint, then resume it. Keep the PC collector
disabled only after cloud verification. Use `/health` for the authenticated
health check; `/healthz` is retained for local compatibility.

Cloudflare publication is currently disabled (`PUBLISH_PAGES=false`). Cloud
collection and the public Pages snapshot are independent: automatic publication
still needs the Cloudflare account ID and a Pages-scoped token. Local dashboards
also keep reading their local ledger until a cloud download/sync is configured.

**Handoff status:** the December 6 migration test reached the authenticated
worker and restored/checkpointed a valid ledger, but a forced fresh NBA data
request raised `ReadTimeout`. Forecast, odds, result, and decision counts were
unchanged. The cloud scheduler remains **paused**, and `Courtside Predictions`
on Windows was re-enabled. Always-on cloud collection is not yet active. The
next deployment must resolve and test NBA data access from its hosting network;
do not bypass the freshness checks or label a cached-only run as healthy.

Official trial terms: <https://cloud.google.com/free/docs/free-cloud-features>.

## Google-Only Collector (Recommended)

The collector can now keep private state in Google Cloud Storage using its
service identity. Cloudflare credentials are optional for collection. The
existing R2 path below remains supported. Google Cloud requires account sign-in
and linked billing; free allowances are not a hard spending cap.

1. Sign in with `gcloud.cmd auth login`, select/create the Courtside project,
   link billing, and create a project-scoped monthly budget with email alerts.
   Budget alerts do not automatically stop spending.
2. Create a Standard Cloud Storage bucket in `us-east1`, with uniform bucket
   access and public access prevention. Use the same region for Cloud Run.
3. Create Secret Manager secret `courtside-odds-api-key` from the existing local
   encrypted key. Never put its plaintext in a command argument, Git, or a log.
4. Prepare a consistent migration snapshot:

```powershell
.\.venv\Scripts\python.exe -B -m hosted.seed_state --prepare-only reports/cloud-seed
```

5. At the final handoff, disable `Courtside Predictions`, wait for its current
   run to finish, and rerun preparation. Upload `runtime.tar.gz` and
   `predictions.sqlite3.gz` under `gs://BUCKET/courtside/state/`. Keep the local
   ledger as the rollback copy. Do not seed from a running or stale copy after
   cloud collection has started.
6. Deploy without needing any Cloudflare credentials:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File hosted/deploy.ps1 `
  -ProjectId YOUR_PROJECT -GcsBucket YOUR_BUCKET -NoPublish
```

7. Manually invoke the IAM-protected `/run` endpoint once, verify the returned
   model ID via the ledger, successful worker heartbeat, unchanged prior paper
   decisions, valid quota accounting, and a newer GCS ledger generation. Keep
   the local collector disabled once the cloud run is verified. If deployment
   fails before cloud collection starts, resume the Windows task.
8. Connect the Cloudflare token and account ID when ready, and redeploy without
   `-NoPublish` to automatically update the existing `pages.dev` site.

The cloud collector holds a generation-protected storage lease for each run so
two Cloud Run revisions cannot collect simultaneously. Conditional ledger
writes reject stale overwrites. SQLite backup includes committed WAL records.
The five-minute scheduler only makes Odds API requests during registered game
windows and retains the 12-credit daily and 450-credit cycle limits.

One-time owner steps remain mandatory: Google account sign-in, billing setup,
and Cloudflare authorization for automatic website publication. A prepared
container or a public website alone does not mean the collector is deployed.

This design keeps `https://courtside-nba.pages.dev` and does not require a paid
domain. Cloudflare Pages hosts the read-only PWA, Cloudflare R2 stores the private
compressed state, and an authenticated Google Cloud Run service is invoked by
Cloud Scheduler. Free tiers and provider terms can change; enable billing alerts
and verify each dashboard before relying on a $0 monthly total.

## 1. Local Prerequisites

### Local Recovery While Cloud Setup Is Pending

On October 20, 2026, this PC was configured with two Windows Task Scheduler
entries: `Courtside Predictions` runs `hosted/run-local.ps1` every minute, and
`Courtside Dashboard` starts `hosted/run-dashboard.ps1` at login. Both require
the PC to be awake and the Windows user logged in. The local dashboard is at
`http://127.0.0.1:8765`; these tasks do not publish changes to Cloudflare Pages.

As of October 22, the tasks launch `.venv\Scripts\pythonw.exe` with
`-B -m hosted.windows_background worker` or `dashboard`, avoiding console
windows entirely. This launcher decrypts the same Windows-bound key directly
and supplies log streams so HTTP responses work without a terminal. The earlier
PowerShell scripts remain available for manual use.

Double-click **Open Courtside** on the desktop to open the local site. The
shortcut starts the dashboard task if its port is closed. To start it manually:

```powershell
Start-ScheduledTask -TaskName 'Courtside Dashboard'
```

The windowless launcher writes `background-worker.log`,
`background-dashboard.log`, and `background-open.log` under
`%LOCALAPPDATA%\Courtside`, rotating each at 2 MB. Closing a browser tab does
not stop collection. The worker and dashboard are independent tasks.

Configure the Odds API key in a hidden prompt:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\hosted\configure-local-odds.ps1
```

The key is encrypted with Windows DPAPI in
`%LOCALAPPDATA%\Courtside\odds-api-key.dpapi`, bound to the current Windows
account. It is loaded only into the scheduled process. No key goes into Git or
the public site. Until a key is configured, the worker records a degraded
heartbeat and refreshes NBA forecasts without requesting odds or creating paper
decisions. Existing user-level `ODDS_API_KEY` is also supported. Dashboard logs
are written to `%LOCALAPPDATA%\Courtside\dashboard.log`.

These local tasks are a fallback. Finish the cloud setup below for operation
while the PC is off. Disable `Courtside Predictions` when activating a cloud
collector so two independent ledgers do not share one API allowance.

- Install the Google Cloud CLI and authenticate. On Windows, use the `.cmd`
  launcher so a restrictive PowerShell execution policy does not block setup:

```powershell
& "$env:LOCALAPPDATA\Google\Cloud SDK\google-cloud-sdk\bin\gcloud.cmd" auth login
```
- In Cloudflare, create an R2 bucket named `courtside-state`.
- Create an R2 API token restricted to object read/write for that bucket.
- Create a Cloudflare API token with Pages edit access for `courtside-nba`.
- Keep using the existing The Odds API key. Never paste any value into Git.

Install the complete environment:

```powershell
\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
```

Set temporary local environment variables, then seed the current compact ledger,
pinned production artifact, manifest, and cached NBA history:

```powershell
$env:R2_ACCOUNT_ID = "YOUR_CLOUDFLARE_ACCOUNT_ID"
$env:R2_ACCESS_KEY_ID = "YOUR_R2_ACCESS_KEY_ID"
$env:R2_SECRET_ACCESS_KEY = "YOUR_R2_SECRET"
$env:R2_BUCKET = "courtside-state"
\.venv\Scripts\python.exe -B -m hosted.seed_state
```

The command uploads two private objects below `courtside/state/`. It does not
upload `.env`, the Odds API key, email credentials, or the uncompressed ledger.

## 2. Google Secrets

Create these Secret Manager secrets in the chosen Google project:

| Secret | Value |
|---|---|
| `courtside-odds-api-key` | The Odds API key |
| `courtside-r2-access-key-id` | R2 access key ID |
| `courtside-r2-secret-access-key` | R2 secret access key |
| `courtside-cf-api-token` | Cloudflare Pages API token |

Optional free Gmail SMTP alerts use an app password, not the normal account
password. Add `courtside-smtp-user`, `courtside-smtp-password`, and
`courtside-alert-email`; use the same verified Gmail address for `SMTP_FROM`.
Resend is also supported, but general recipients require a verified sending
domain, so Gmail SMTP is the no-domain path.

## 3. Build And Deploy

Run the checked-in helper from PowerShell after the secrets exist:

```powershell
.\hosted\deploy.ps1 `
  -ProjectId "YOUR_GCP_PROJECT" `
  -CloudflareAccountId "YOUR_CLOUDFLARE_ACCOUNT_ID" `
  -R2Bucket "courtside-state"
```

The helper enables the required APIs, creates Artifact Registry and least-
privilege service accounts, builds `hosted/Dockerfile`, deploys an authenticated
Cloud Run service with concurrency/max instances set to one, and creates one
five-minute Cloud Scheduler job with OIDC. It does not create secrets or reveal
their values.

The worker runs the existing scheduler policy. It checkpoints the ledger to R2
before Pages publication and republishes only when evidence changes or the site
is six hours old. Each run appears in **System** with status and next wake time.

## 4. Email Alerts

For Gmail SMTP, add these Cloud Run environment variables/secrets after the base
deployment:

```text
ALERT_PROVIDER=smtp
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_FROM=<same Gmail address>
SMTP_USER=<Secret Manager reference>
SMTP_PASSWORD=<Secret Manager reference>
ALERT_EMAIL=<Secret Manager reference>
```

Only an official locked `model_value` selection generates an alert. Refreshes,
previews, favorites, and generic promotions do not. The deterministic delivery
key prevents a successful decision alert from sending twice.

## 5. Private Access Without A Domain

Cloudflare supports Access on the production `pages.dev` hostname. In **Workers
& Pages > courtside-nba > Settings**, enable an Access policy. In Zero Trust,
limit the application to the desired email address and use a one-time PIN or an
enabled identity provider. Cloudflare's current Pages instructions require the
production hostname application to omit the preview wildcard.

This gives the existing site a login gate; it is not a Courtside password
database. Theme, timezone, bookmaker, and layout preferences remain local to the
browser. The collector stays private behind Google IAM independently.

## 6. Verification

1. Run the Cloud Scheduler job manually once.
2. Confirm Cloud Run returns `status: success` and R2 object timestamps advance.
3. Open **System** and verify a successful heartbeat and published timestamp.
4. Confirm The Odds API usage did not change unless a registered slot was due.
5. Download the R2 ledger to a temporary path and run `PRAGMA integrity_check`.
6. Keep a monthly R2 object copy and test a restore before the season starts.

Configure a Google Cloud budget alert and a log-based alert for HTTP 5xx or a
missing successful run. Cloud Scheduler should use no automatic retry: the next
five-minute invocation is safer around an externally billed odds request.

## 7. Updating Code

CI runs on every push. After cloud identity federation is configured, the manual
`Deploy hosted worker` workflow builds and deploys the new revision. Re-seed the
runtime bundle only after intentionally rebuilding/promoting a production model;
ordinary dashboard, ledger, or scheduler changes do not change model identity.

Official references: [Cloud Run scheduled services](https://cloud.google.com/run/docs/triggering/using-scheduler),
[Cloudflare R2 pricing](https://developers.cloudflare.com/r2/pricing/), and
[Cloudflare Pages Access](https://developers.cloudflare.com/pages/platform/known-issues/#enable-access-on-your-pagesdev-domain).
