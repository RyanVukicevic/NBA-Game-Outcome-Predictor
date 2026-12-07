"""Official conference positions are cached separately from the forecast model."""
import sys
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch

import pandas as pd
from nba_api.stats.static.teams import get_teams

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'src'))
from standings import normalize_standings, read_standings, refresh_standings


WEST = {'DAL', 'DEN', 'GSW', 'HOU', 'LAC', 'LAL', 'MEM', 'MIN',
        'NOP', 'OKC', 'PHX', 'POR', 'SAC', 'SAS', 'UTA'}


def fixture():
    rows = []
    ranks = {'West': 0, 'East': 0}
    for team in get_teams():
        conference = 'West' if team['abbreviation'] in WEST else 'East'
        ranks[conference] += 1
        rows.append(dict(TeamID=team['id'], Conference=conference,
                         PlayoffRank=ranks[conference], WINS=12, LOSSES=8,
                         SeasonID='22026', WinPCT=.6))
    return pd.DataFrame(rows)


class StandingsTests(unittest.TestCase):
    def test_official_tie_order_is_preserved_and_reads_never_fetch(self):
        with TemporaryDirectory() as directory:
            fetch = Mock(return_value=fixture())
            self.assertTrue(refresh_standings('2026-12-06T18:00:00Z', directory, fetch))
            self.assertFalse(refresh_standings('2026-12-06T22:00:00Z', directory, fetch))
            fetch.assert_called_once_with('2026-27')
            with patch('nba_api.stats.endpoints.leaguestandingsv3.LeagueStandingsV3', side_effect=AssertionError('Network on page load')):
                data = read_standings('2026-12-06T23:00:00Z', directory)
            self.assertTrue(data['available'])
            self.assertFalse(data['stale'])
            self.assertEqual(len(data['teams']), 30)
            self.assertEqual(data['teams']['BOS']['wins'], 12)
            self.assertEqual(data['teams']['BOS']['conference_rank'], 2)
            self.assertEqual(data['teams']['NYK']['conference_rank'], 8)

    def test_refresh_day_waits_for_overnight_games_and_failed_attempts_do_not_repeat(self):
        with TemporaryDirectory() as directory:
            fetch = Mock(return_value=fixture())
            refresh_standings('2026-12-06T18:00:00Z', directory, fetch)
            self.assertFalse(refresh_standings('2026-12-07T06:00:00Z', directory, fetch))
            fetch.side_effect = TimeoutError('NBA unavailable')
            with self.assertLogs('standings', level='WARNING'):
                self.assertFalse(refresh_standings('2026-12-07T10:00:00Z', directory, fetch))
            self.assertFalse(refresh_standings('2026-12-07T11:00:00Z', directory, fetch))
            self.assertEqual(fetch.call_count, 2)
            data = read_standings('2026-12-08T12:00:00Z', directory)
            self.assertTrue(data['stale'])
            self.assertEqual(data['teams']['BOS']['wins'], 12)

    def test_no_previous_season_or_future_snapshot_leaks(self):
        with TemporaryDirectory() as directory:
            refresh_standings('2026-12-06T18:00:00Z', directory, Mock(return_value=fixture()))
            self.assertFalse(read_standings('2026-12-05T18:00:00Z', directory)['available'])
            self.assertFalse(read_standings('2027-10-20T18:00:00Z', directory)['available'])
            self.assertEqual(read_standings('2027-10-20T18:00:00Z', directory)['teams'], {})

    def test_incomplete_wrong_season_or_invalid_rank_cannot_replace_cache(self):
        for bad in [fixture().iloc[:-1], fixture().assign(SeasonID='22025'),
                    fixture().assign(PlayoffRank=1), fixture().assign(WINS=-1)]:
            with self.subTest(rows=len(bad)), self.assertRaises(ValueError):
                normalize_standings(bad, '2026-27', '2026-12-06T18:00:00Z')
        with TemporaryDirectory() as directory:
            path=Path(directory)/'standings_2026_27.csv'
            path.write_text('damaged\n')
            self.assertFalse(read_standings('2026-12-06T18:00:00Z', directory)['available'])


if __name__ == '__main__':
    unittest.main()
