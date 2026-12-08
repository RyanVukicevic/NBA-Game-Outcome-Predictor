import json
import os
from pathlib import Path
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock,patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'src'))
from bookmakers import load_bookmakers
from line_shopping import best_prices
from tracking import Ledger,utc
from budget import configure
from odds import collect_odds

NOW=utc('2026-12-07T23:00:00Z')
TIP=utc('2026-12-08T00:00:00Z')
GAME=dict(id='g',home='BOS',away='NYK',status='scheduled',tipoff=TIP)


def quote(book,home,away,**kwargs):
    return dict(id=book,game_id='g',bookmaker=book,status='quoted',received=NOW,
                updated=NOW,tipoff=TIP,home=home,away=away,**kwargs)


class LineShoppingTests(unittest.TestCase):
    def test_best_price_per_side_uses_confirmed_accounts_and_keeps_quote_identity(self):
        rows=[quote('draftkings',1.8,2.1),quote('fanduel',1.75,2.2),quote('betmgm',2.,2.5)]
        result=best_prices(rows,GAME,NOW,('draftkings','fanduel'))
        self.assertEqual(result['home']['bookmaker'],'draftkings')
        self.assertEqual(result['away']['bookmaker'],'fanduel')
        self.assertEqual(result['away']['quote_id'],'fanduel')
        self.assertEqual(result['away']['american_odds'],120)

    def test_latest_unavailable_does_not_fall_back_to_an_older_price(self):
        old=quote('draftkings',1.8,2.1)
        old.update(received=utc('2026-12-07T22:59:00Z'))
        closed=quote('draftkings',None,None)
        closed.update(status='unavailable',id='withdrawn')
        self.assertEqual(best_prices([old,closed],GAME,NOW,('draftkings',)),{'home':None,'away':None})

    def test_freshness_schedule_started_and_point_in_time_guards(self):
        for changes in [dict(updated=utc('2026-12-07T22:49:00Z')),
                        dict(updated=utc('2026-12-07T23:01:00Z')),
                        dict(received=utc('2026-12-07T23:01:00Z')),
                        dict(tipoff=utc('2026-12-08T01:00:00Z'))]:
            with self.subTest(changes=changes):
                row=quote('draftkings',1.8,2.1);row.update(changes)
                self.assertIsNone(best_prices([row],GAME,NOW,('draftkings',))['home'])
        self.assertIsNone(best_prices([quote('draftkings',1.8,2.1)],{**GAME,'status':'started'},NOW,('draftkings',))['home'])

    def test_default_four_book_bulk_request_still_reserves_one_credit(self):
        with TemporaryDirectory() as directory,Ledger(Path(directory)/'ledger.sqlite3') as ledger:
            configure(ledger,'2027-01-01T00:00:00Z',0,NOW,calendar_monthly=True)
            session=Mock()
            session.get.return_value.status_code=200
            session.get.return_value.headers={'x-requests-last':'1'}
            session.get.return_value.json.return_value=[]
            with patch.dict(os.environ,{'ODDS_API_KEY':'test-only'}),patch('budget.utc',side_effect=lambda v=None:utc(v or NOW)):
                collect_odds(ledger,session=session)
            self.assertEqual(session.get.call_count,1)
            self.assertEqual(session.get.call_args.kwargs['params']['bookmakers'],'draftkings,fanduel,betmgm,betrivers')
            self.assertEqual(ledger.rows('SELECT cost FROM api_requests')[0]['cost'],1)

    def test_account_list_cannot_silently_expand_to_untracked_books(self):
        with TemporaryDirectory() as directory:
            path=Path(directory)/'books.json'
            path.write_text(json.dumps(dict(tracked=['draftkings'],bettable=['fanduel'])))
            with self.assertRaises(ValueError):load_bookmakers(path)


if __name__=='__main__':unittest.main()
