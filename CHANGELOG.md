# Changelog

## Unreleased

### Added

- Four-book bulk moneyline collection (DraftKings, FanDuel, BetMGM, BetRivers)
  within the existing one-credit request size, with a separate confirmed-account
  list and fresh best-price comparisons on game cards and rows. Existing paper
  cohorts keep their original bookmaker and immutable decisions.

- Official NBA season records and East/West positions on game cards, compact
  rows, matchup/team details, and the Elo leaderboard. Standings refresh daily
  after 4 AM Eastern, show snapshot age, and use no Odds API credits.

- Daily private GCS ledger backups with a 30-day lifecycle and an authenticated
  `/health` endpoint compatible with Cloud Run routing.
- Separate forward-only results for newly introduced exploratory EV thresholds.
- A regression-methods research plan covering time-respecting AIC/BIC selection,
  shrinkage, player availability, and market-aware challengers.

- Google Cloud Storage state with service-account authentication, collector
  leases, stale-write protection, and consistent migration snapshot preparation.

- Console-free Windows task entry points with encrypted-key loading, logs, and
  an auto-starting desktop dashboard shortcut.

- Windows local worker and dashboard launchers, encrypted Odds API key setup,
  and explicit degraded health when odds collection is unconfigured.

- Courtside responsive dashboard, dark default, card/table matchup views, Elo
  comparisons, forecast explanations, prospective performance, and system health.
- Cloudflare Pages static export, PWA manifest/icons, offline shell, and shareable
  matchup routes.
- SQLite schema v4 worker heartbeats and idempotent notification delivery audit.
- Cloud Run worker scaffold with verified R2 state, bounded Pages publication,
  quota-aware scheduling, and optional SMTP/Resend locked-decision alerts.
- Explicit prediction-source identity, architecture/methodology/data/security
  documentation, and automated core test workflow.

### Changed

- Split published game histories into bounded JSON chunks with a versioned
  manifest, retaining old-export compatibility and enforcing Pages asset limits.

- Persist refreshed prediction histories and Elo atomically after scheduler
  refreshes, so the dashboard follows live inputs without refitting weights.
- Cloud runtime checkpoints retain refreshed input state across cold starts.

- Eligibility history uses deduplicated blocker sets, cutting the audited ledger
  from about 127 MB to 67 MB without changing dashboard output.
- Hosted snapshots preserve scheduler health instead of labeling every deployment
  as a local-only dashboard.
- Dashboard reads are bounded to the 90-day product window; indexed eligibility
  lookups and cached direct Elo replay keep local and static exports responsive.

### Boundaries

- Cloud resources and secrets still require one-time owner configuration.
- Player availability and alternative calibration remain research challengers.
- No wager execution is implemented.
