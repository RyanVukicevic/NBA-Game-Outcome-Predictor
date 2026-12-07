"""Cached NBA standings for display; independent of forecasts and Odds API usage."""
from __future__ import annotations

import logging
import os
from pathlib import Path
import tempfile

import pandas as pd
from nba_api.stats.static.teams import get_teams

from config import RAW_DIR
from production import current_nba_season_start, nba_season_label
from provenance import cutoff_timestamp


def _season(now):
    return nba_season_label(current_nba_season_start(now.tz_convert('America/New_York').date()))


def _path(directory, season, kind='standings'):
    return Path(directory) / f'{kind}_{season.replace("-", "_")}.csv'


def _refresh_day(stamp):
    # Refresh after overnight games, rather than freezing standings at midnight.
    return (stamp.tz_convert('America/New_York').tz_localize(None) - pd.Timedelta(hours=4)).date()


def _write(frame, path):
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=path.parent, suffix='.tmp', delete=False) as stream:
        temporary = Path(stream.name)
    try:
        frame.to_csv(temporary, index=False)
        os.replace(temporary, path)
    finally:
        temporary.unlink(missing_ok=True)


def normalize_standings(frame, season, observed):
    """Reject incomplete snapshots instead of publishing misleading zero records."""
    mapping = {team['id']: team['abbreviation'] for team in get_teams()}
    result = frame.rename(columns={'TeamID': 'team_id', 'Conference': 'conference',
        'PlayoffRank': 'conference_rank', 'WINS': 'wins', 'LOSSES': 'losses',
        'WinPCT': 'win_pct'}).copy()
    result['team'] = pd.to_numeric(result.team_id, errors='raise').map(mapping)
    for field in ('conference_rank', 'wins', 'losses'):
        values = pd.to_numeric(result[field], errors='raise')
        if values.isna().any() or (values < 0).any() or (values % 1 != 0).any():
            raise ValueError('Invalid NBA standings counts or ranks.')
        result[field] = values.astype(int)
    if len(result) != 30 or result.team.isna().any() or result.team.nunique() != 30:
        raise ValueError('NBA standings must contain all 30 teams exactly once.')
    if set(result.conference) != {'East', 'West'}:
        raise ValueError('Invalid NBA conferences.')
    for _, group in result.groupby('conference'):
        if len(group) != 15 or set(group.conference_rank) != set(range(1, 16)):
            raise ValueError('Incomplete NBA conference rankings.')
    if 'SeasonID' in result and not result.SeasonID.astype(str).str.endswith(season[:4]).all():
        raise ValueError('NBA standings returned the wrong season.')
    played = result.wins + result.losses
    result['win_pct'] = result.wins.div(played.where(played > 0)).fillna(0.)
    result['season'], result['observed'] = season, cutoff_timestamp(observed).isoformat()
    return result[['team', 'conference', 'conference_rank', 'wins', 'losses', 'win_pct', 'season', 'observed']]


def refresh_standings(now=None, directory=RAW_DIR, fetcher=None):
    """One best-effort request per day starting at 4 AM Eastern, even on failure."""
    now = cutoff_timestamp(now)
    season = _season(now)
    attempt = _path(directory, season, 'standings_attempt')
    try:
        if attempt.exists():
            previous = pd.read_csv(attempt).iloc[0]['observed']
            if _refresh_day(cutoff_timestamp(previous)) == _refresh_day(now):
                return False
        _write(pd.DataFrame([{'observed': now.isoformat()}]), attempt)
        if fetcher is None:
            from nba_api.stats.endpoints.leaguestandingsv3 import LeagueStandingsV3
            frame = LeagueStandingsV3(league_id='00', season=season,
                season_type='Regular Season', timeout=10).get_data_frames()[0]
        else:
            frame = fetcher(season)
        _write(normalize_standings(frame, season, now), _path(directory, season))
        return True
    except Exception as exc:
        # Standings are optional presentation data; failures cannot stop betting.
        logging.getLogger(__name__).warning('NBA standings refresh failed (%s); retaining prior snapshot.', type(exc).__name__)
        return False


def read_standings(now=None, directory=RAW_DIR):
    """Read only: a page load never makes a network request."""
    now = cutoff_timestamp(now)
    season = _season(now)
    output = dict(season=season, source='NBA / LeagueStandingsV3', observed=None,
                  stale=True, available=False, teams={})
    path = _path(directory, season)
    if not path.exists():
        return output
    try:
        frame = pd.read_csv(path)
        # Revalidate local snapshots too; damaged files must not invent standings.
        mapping = {team['abbreviation']: team['id'] for team in get_teams()}
        source = frame.assign(team_id=frame.team.map(mapping))
        observed = cutoff_timestamp(frame.observed.iloc[0])
        normalized = normalize_standings(source, season, observed)
        if (observed > now or frame.observed.nunique() != 1 or not frame.season.eq(season).all()):
            return output
        output.update(available=True, observed=observed.isoformat(),
                      stale=now - observed > pd.Timedelta(hours=36),
                      teams=normalized.drop(columns=['season', 'observed']).set_index('team').to_dict('index'))
    except (OSError, ValueError, KeyError, IndexError, AttributeError, TypeError):
        return output
    return output
