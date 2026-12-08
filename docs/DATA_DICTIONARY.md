# Data Dictionary

## Multi-Book Observation and Price Comparison

`bookmaker_config.json` separates `tracked` market feeds from `bettable` confirmed
accounts. Defaults track DraftKings, FanDuel, BetMGM, and BetRivers; confirmed
accounts initially include DraftKings/FanDuel. Adding a tracked source never
implicitly marks it as an available betting account. The current provider lists
Caesars/Fanatics coverage as paid-only, so they are not enabled by default.

The bulk moneyline collector requests all configured books at the same scheduled
times. Up to ten books retain one-region quota cost, with existing daily/cycle
limits. Original per-book observations stay in `odds`; missing books are explicit
unavailable observations. The dashboard's `best_prices` is a read-only comparison,
not a changed official paper decision. It selects the highest decimal price for
each side among fresh, latest, schedule-matched confirmed-account quotes and
retains bookmaker, quote ID, source time, and receipt time. A withdrawn latest
quote blocks fallback to an older price. Equal prices use a stable book-name tie
break. Returned prices are indicative; accepted real execution is not guaranteed.

The official DraftKings paper cohorts remain unchanged. A future best-book policy
must get its own identity and store the chosen quote/book in each locked wager.

Published snapshot format 2 maps each book/game to a JSON chunk in
`data/manifest.json`. Chunks retain complete exported game histories, hold up to
ten games, and are capped at 20 MiB. The exporter rejects any asset over Pages'
25 MiB limit. The browser retains compatibility with the original per-book
aggregate format. Published best-price labels explicitly refer to snapshot time.

The source of truth is `data/tracking/predictions.sqlite3`. It is ignored by Git
and persisted as a compressed private R2 object in the hosted design.

| Table | Grain | Important fields |
|---|---|---|
| `games` | One NBA game ID | home, away |
| `schedules` | One observed schedule revision | tipoff UTC, status, observed UTC, source |
| `models` | One immutable model ID | metadata JSON with source/runtime/snapshot identity |
| `forecasts` | One received probability snapshot | game/model, issue and receipt times, probability, exact inputs |
| `odds` | One bookmaker observation | update/receipt/tipoff UTC, home/away decimal price, provider payload |
| `results` | One observed result revision | status, scores, observation time, source |
| `snapshot_games` | Game membership in a forecast data snapshot | snapshot hash, team, date, points |
| `eligibility` | One changed readiness state | model/game, status, observed time, compact references |
| `eligibility_blocker_sets` | One deduplicated blocker set | content-addressed ID |
| `eligibility_blockers` | One prior-game blocker in a set | team, game, tipoff, status, position |
| `policies` | One immutable paper-policy version | serialized policy settings |
| `decisions` | One policy/game cutoff decision | cutoff, creation time, frozen forecast/quote references, bets |
| `scheduler_slots` | One game/model/horizon attempt | due context, status, reason |
| `api_requests` | One reserved provider request | cost, purpose, status, provider quota headers |
| `quota_cycles` | One provider billing cycle | reset, baseline use, allowance |
| `worker_runs` | One hosted invocation | start/finish, health, version, publish, next wake |
| `notification_deliveries` | One recipient/event/channel | recipient hash, status, provider ID, timestamps |
| `actual_wagers` | One manually imported accepted receipt | selection, accepted price/stake, external reference |
| `actual_settlements` | One manually imported receipt settlement | status, payout, observation time |

All event, issue, update, receipt, cutoff, and observation timestamps are stored
as explicit UTC ISO-8601 values. The UI translates them without discarding UTC.
American odds are a display conversion; decimal odds remain the calculation and
persistence format.

## NBA Standings Display Cache

`data/raw/standings_YYYY_YY.csv` stores all 30 teams' official regular-season
records and conference positions from NBA `LeagueStandingsV3`. Fields are
`team`, `conference`, `conference_rank`, `wins`, `losses`, `win_pct`, `season`,
and UTC `observed`. NBA conference position includes the provider's ordering
for tied records; it is distinct from the model's Elo rank and last-ten record.

The collector attempts one refresh per day, rolling over at 4 AM Eastern so
overnight games can finish. `standings_attempt_YYYY_YY.csv` retains the attempt
time even if the endpoint fails. Both CSVs travel in the private runtime bundle,
including when standings change without new model history. Page loads only
read the cache and never contact the NBA or Odds API. This feed does not use
the Odds API key, requests, or monthly credit allowance.

Incomplete/wrong-season snapshots are rejected. A failed refresh preserves the
last valid cache; snapshots older than 36 hours are visibly stale, and missing
records display `--`. Prior-season records are not reused for a new season.
Standings are presentation context, not additional model inputs.

Endpoint reference: [LeagueStandingsV3](https://github.com/swar/nba_api/blob/master/docs/nba_api/stats/endpoints/leaguestandingsv3.md).
