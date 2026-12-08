"""Dashboard reads production artifacts without creating decisions or spending credits."""
from dataclasses import replace
import hashlib
import json
from pathlib import Path
import sqlite3
import sys
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch
import zipfile

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from dashboard.server import private_bind_host
from dashboard.export_static import build_archive, export_snapshot, write_game_chunks
from dashboard.service import Dashboard, ReadLedger, STRATEGY_DETAILS, ev_strategy_rows, signal, threshold_strategy_rows, forward_strategy_results
from tracking import Ledger, Policy, utc


class DashboardTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.path = Path(self.temp.name) / 'ledger.sqlite3'
        self.now = utc('2026-10-20T20:00:00Z')
        self.tip = utc('2026-10-20T23:00:00Z')
        self.policy = Policy('model')
        self.game = dict(id='0022600001', home='BOS', away='NYK', tipoff=self.tip, status='scheduled')
        self.forecast = dict(issued=self.now, probability=.7, payload=json.dumps({'tipoff_at':self.tip}))
        self.quote = dict(status='quoted', updated=self.now, tipoff=self.tip, home=1.8, away=2.1)

    def tearDown(self):
        self.temp.cleanup()

    def test_server_bind_is_limited_to_specific_private_addresses(self):
        self.assertEqual(private_bind_host('127.0.0.1'), '127.0.0.1')
        self.assertEqual(private_bind_host('192.168.1.208'), '192.168.1.208')
        for value in ['0.0.0.0', '8.8.8.8', 'localhost']:
            with self.subTest(value=value), self.assertRaises(Exception):
                private_bind_host(value)

    def test_static_export_uses_snapshot_adapter_and_excludes_runtime_files(self):
        class FakeService:
            def overview(self, book, now=None):
                return {'as_of': now, 'teams': {'BOS': {}, 'NYK': {}},
                        'games': [{'id': 'g1', 'tipoff': now}],
                        'policies': [{'id': 'p1'}], 'system': {}}
            def game(self, game_id, book, now=None): return {'id': game_id, 'book': book}
            def elo(self, teams): return {'series': [{'team': team, 'points': []} for team in teams]}
            def team(self, team): return {'team': team, 'points': [], 'recent': []}
            def performance(self, policy_id=None, now=None): return {'policy_id': policy_id or 'p0'}
            def research(self): return []
        with TemporaryDirectory() as directory:
            output = Path(directory) / 'site'
            summary = export_snapshot(output, FakeService())
            self.assertEqual(summary['games'], 1)
            self.assertIn('COURTSIDE_STATIC = true', (output / 'deployment.js').read_text())
            self.assertTrue((output / 'favicon.svg').exists())
            self.assertTrue((output / 'icon-192.png').exists())
            self.assertTrue((output / 'icon-512.png').exists())
            self.assertTrue((output / 'apple-touch-icon.png').exists())
            self.assertTrue((output / 'site.webmanifest').exists())
            self.assertTrue((output / 'service-worker.js').exists())
            self.assertEqual(summary['format'],2)
            chunk=summary['game_chunks']['draftkings']['g1']
            games = json.loads((output / 'data/games/draftkings' / chunk).read_text())
            self.assertEqual(games['g1']['book'], 'draftkings')
            self.assertFalse((output / '.env').exists())
            hosted = json.loads((output / 'data/overview/draftkings.json').read_text())
            self.assertIn('published snapshot', hosted['system']['hosting'].lower())
            self.assertEqual(hosted['system']['published_at'], summary['generated_at'])
            archive = build_archive(output, Path(directory) / 'site.zip')
            with zipfile.ZipFile(archive) as bundle:
                names = bundle.namelist()
            self.assertIn('data/games/draftkings/'+chunk, names)
            self.assertFalse(any('\\' in name for name in names))

    def test_game_export_chunks_preserve_all_rows_and_respect_byte_limits(self):
        with TemporaryDirectory() as directory:
            payloads={f'g{i}':{'history':'x'*140,'name':'M?nchen'} for i in range(8)}
            index=write_game_chunks(directory,payloads,max_bytes=400,max_games=3)
            restored={}
            for path in Path(directory).glob('*.json'):
                self.assertLessEqual(path.stat().st_size,400)
                restored.update(json.loads(path.read_text()))
            self.assertEqual(restored,payloads)
            self.assertEqual(set(index),set(payloads))

    def test_unshardable_single_game_fails_instead_of_producing_unhostable_asset(self):
        with TemporaryDirectory() as directory:
            with self.assertRaisesRegex(ValueError,'Single game'):
                write_game_chunks(directory,{'g':{'history':'x'*500}},max_bytes=100)

    def test_fresh_value_qualifies(self):
        s = signal(self.game,self.forecast,self.quote,{'status':'eligible'},self.policy,self.now)
        self.assertEqual(s['status'],'qualifies')
        self.assertEqual(s['selection'],'home')
        self.assertAlmostEqual(s['ev'],.26)

    def test_no_value_is_red_not_pending(self):
        f = {**self.forecast,'probability':.53}
        s = signal(self.game,f,self.quote,{'status':'eligible'},self.policy,self.now)
        self.assertEqual(s['status'],'no_bet')
        self.assertIsNone(s['selection'])

    def test_pending_guards(self):
        cases = [
            ({'status':'waiting'}, self.forecast,self.quote,True,'Waiting'),
            ({'status':'eligible'},self.forecast,{**self.quote,'updated':utc('2026-10-20T19:49:00Z')},True,'stale'),
            ({'status':'eligible'},{**self.forecast,'issued':utc('2026-10-18T20:00:00Z')},self.quote,True,'stale'),
            ({'status':'eligible'},self.forecast,None,True,'unavailable'),
            ({'status':'eligible'},self.forecast,self.quote,False,'verification'),
        ]
        for readiness, f, q, compatible, reason in cases:
            with self.subTest(reason=reason):
                out=signal(self.game,f,q,readiness,self.policy,self.now,compatible)
                self.assertEqual(out['status'],'pending')
                self.assertIn(reason,out['reason'])

    def test_cutoff_never_backfills(self):
        now=utc('2026-10-20T22:01:00Z')
        q={**self.quote,'updated':now}
        out=signal(self.game,self.forecast,q,{'status':'eligible'},self.policy,now)
        self.assertEqual(out['status'],'pending')
        self.assertIn('cutoff',out['reason'])

    def test_closed_never_qualifies(self):
        for status in ['started','final','canceled','postponed']:
            out=signal({**self.game,'status':status},self.forecast,self.quote,{'status':'eligible'},self.policy,self.now)
            self.assertEqual(out['status'],'pending')

    def seed(self):
        with Ledger(self.path) as ledger:
            details=dict(game_id=self.game['id'],home='BOS',away='NYK',model_id='model',
                         issued_at=self.now,tipoff_at=self.tip,home_win_probability=.7,
                         snapshot_hash='snapshot',input_features={})
            ledger.forecast(details,{'model_id':'model'},self.now)
            ledger.quote(self.game['id'],'draftkings',self.now,self.tip,1.8,2.1,self.now)
            with ledger.db:
                for team in ['BOS','NYK']:
                    ledger.db.execute('INSERT INTO snapshot_games VALUES(?,?,?,?,?)',('snapshot','previous',team,'2026-10-18',100))
            # Future quote and forecast must not leak into a point-in-time view.
            later=utc('2026-10-20T21:00:00Z')
            ledger.quote(self.game['id'],'draftkings',later,self.tip,2.5,1.5,later)
            ledger.forecast({**details,'issued_at':later,'home_win_probability':.9},{'model_id':'model'},later)

    def test_read_only_snapshot_and_cutoffs(self):
        self.seed()
        before=hashlib.sha256(self.path.read_bytes()).hexdigest()
        service=Dashboard(self.path,Path(self.temp.name)/'absent.joblib')
        with patch.object(service,'model_info',return_value={'available':True,'compatible':True,'model_id':'model'}):
            data=service.overview(now=self.now)
        game=data['games'][0]
        self.assertEqual(game['signal']['status'],'qualifies')
        self.assertEqual(game['probability'],.7)
        self.assertEqual(game['odds']['home_decimal'],1.8)
        self.assertEqual(service.performance(self.policy.id,self.now)['decisions'],0)
        self.assertEqual(hashlib.sha256(self.path.read_bytes()).hexdigest(),before)
        with ReadLedger(self.path) as ledger:
            with self.assertRaises(sqlite3.OperationalError):
                ledger.db.execute("DELETE FROM odds")

    def test_locked_card_uses_original_odds_and_forecast(self):
        self.seed()
        with Ledger(self.path) as ledger:
            quote=utc('2026-10-20T21:59:00Z')
            ledger.quote(self.game['id'],'draftkings',quote,self.tip,1.8,2.1,quote)
            ledger.decide(self.policy,'2026-10-20T22:00:00Z')
            later=utc('2026-10-20T22:10:00Z')
            ledger.quote(self.game['id'],'draftkings',later,self.tip,1.2,5.0,later)
        service=Dashboard(self.path,Path(self.temp.name)/'absent.joblib')
        with patch.object(service,'model_info',return_value={'available':True,'compatible':True,'model_id':'model'}):
            data=service.overview(now='2026-10-20T22:30:00Z')
        game=data['games'][0]
        self.assertEqual(game['signal']['label'],'Locked / qualifies')
        self.assertEqual(game['odds']['home_decimal'],1.8)
        self.assertEqual(game['probability'],.9)

    def test_line_shopping_is_separate_from_the_selected_book_and_ignores_withdrawn_quotes(self):
        self.seed()
        now=utc('2026-10-20T21:59:00Z')
        with Ledger(self.path) as ledger:
            ledger.quote(self.game['id'],'draftkings',now,self.tip,1.8,2.1,now)
            ledger.quote(self.game['id'],'fanduel',now,self.tip,1.7,2.2,now)
            ledger.quote(self.game['id'],'betmgm',now,self.tip,2.,2.5,now)
        service=Dashboard(self.path,Path(self.temp.name)/'absent.joblib')
        with patch.object(service,'model_info',return_value={'available':True,'compatible':True,'model_id':'model'}):
            game=service.overview(now=now)['games'][0]
        self.assertEqual(game['odds']['bookmaker'],'draftkings')
        self.assertEqual(game['best_prices']['home']['bookmaker'],'draftkings')
        self.assertEqual(game['best_prices']['away']['bookmaker'],'fanduel')
        later=utc('2026-10-20T21:59:30Z')
        with Ledger(self.path) as ledger:
            ledger.quote(self.game['id'],'fanduel',later,self.tip,received=later,status='unavailable')
        with patch.object(service,'model_info',return_value={'available':True,'compatible':True,'model_id':'model'}):
            game=service.overview(now=later)['games'][0]
        self.assertEqual(game['best_prices']['away']['bookmaker'],'draftkings')

    def test_missing_ledger_does_not_create_one(self):
        service=Dashboard(self.path,Path(self.temp.name)/'absent.joblib')
        overview=service.overview(now=self.now)
        self.assertFalse(overview['system']['ledger_available'])
        self.assertFalse(self.path.exists())
        self.assertEqual(overview['games'],[])

    def test_standings_are_independent_of_elo_and_available_without_a_ledger(self):
        standings=dict(available=True,season='2026-27',observed=self.now,stale=False,
                       teams={'BOS':dict(wins=15,losses=8,conference='East',conference_rank=3)})
        service=Dashboard(self.path,Path(self.temp.name)/'absent.joblib')
        with patch('dashboard.service.read_standings',return_value=standings) as read:
            overview=service.overview(now=self.now)
        self.assertEqual(overview['standings'],standings)
        read.assert_called_once_with(self.now)
        self.assertFalse(self.path.exists())

    def test_overview_is_bounded_to_the_product_window(self):
        self.seed()
        with Ledger(self.path) as ledger:
            ledger.game('far-future', 'LAL', 'GSW')
            ledger.schedule('far-future', '2027-03-01T00:00:00Z', self.now)
        service=Dashboard(self.path,Path(self.temp.name)/'absent.joblib')
        with patch.object(service,'model_info',return_value={'available':True,'compatible':True,'model_id':'model'}):
            games=service.overview(now=self.now)['games']
        self.assertEqual([game['id'] for game in games], [self.game['id']])

    def test_overview_reports_hosted_worker_and_notification_health(self):
        self.seed()
        with Ledger(self.path) as ledger:
            run_id = ledger.start_worker_run('build-1', self.now)
            ledger.finish_worker_run(run_id, 'success', published=self.now,
                                     next_wake=self.tip, finished=self.now)
            delivery = ledger.reserve_notification('decision:g1', 'email', 'recipient-hash', self.now)
            ledger.finish_notification(delivery, 'sent', 'message-1', sent=self.now)
        service=Dashboard(self.path,Path(self.temp.name)/'absent.joblib')
        with patch.object(service,'model_info',return_value={'available':True,'compatible':True,'model_id':'model'}):
            overview=service.overview(now=self.now)
        self.assertEqual(overview['system']['latest_worker']['status'],'success')
        self.assertEqual(overview['system']['notifications'][0]['status'],'sent')
        self.assertIn('success',overview['system']['scheduler'])

    def test_settled_performance_uses_frozen_decisions(self):
        self.seed()
        policy=replace(self.policy,version=1)
        with Ledger(self.path) as ledger:
            quote=utc('2026-10-20T21:59:00Z')
            ledger.quote(self.game['id'],'draftkings',quote,self.tip,1.8,2.1,quote)
            ledger.decide(policy,'2026-10-20T22:00:00Z')
            ledger.result(self.game['id'],110,100,observed='2026-10-21T02:00:00Z')
        service=Dashboard(self.path,Path(self.temp.name)/'absent.joblib')
        out=service.performance(policy.id,'2026-10-21T03:00:00Z')
        self.assertEqual(out['decisions'],1)
        value=next(r for r in out['summary'] if r['strategy']=='model_value')
        self.assertAlmostEqual(value['profit'],8)
        self.assertEqual(out['metrics'][0]['games'],1)

    def test_confidence_strategies_are_derived_from_locked_model_winner(self):
        import pandas as pd
        source = pd.DataFrame([dict(
            game_id='g1', strategy='model_winner', home='BOS', away='NYK',
            probability=.67, selection='home', odds=1.8, american_odds=-125,
            stake=10.0, profit=8.0, status='win',
            reason='higher_model_probability', settled_at='2026-10-21T02:00:00Z')])
        derived = threshold_strategy_rows(source)
        sixty = derived.loc[derived.strategy.eq('model_60')].iloc[0]
        seventy = derived.loc[derived.strategy.eq('model_70')].iloc[0]
        self.assertEqual(sixty.selection, 'home')
        self.assertEqual(sixty.stake, 10.0)
        self.assertEqual(seventy.status, 'skipped')
        self.assertEqual(seventy.stake, 0.0)
        self.assertEqual(source.iloc[0].strategy, 'model_winner')

    def test_strategy_metadata_explains_all_confidence_thresholds(self):
        self.assertIn('model_value', STRATEGY_DETAILS)
        for threshold in [55, 60, 65, 70, 75, 80, 85, 95]:
            detail = STRATEGY_DETAILS[f'model_{threshold}']
            self.assertIn(str(threshold), detail['rule'])

    def test_stricter_ev_strategies_reuse_the_locked_value_price(self):
        import pandas as pd
        source = pd.DataFrame([dict(
            game_id='g1', strategy='model_value', probability=.60,
            selection='home', odds=1.78, american_odds=-128,
            stake=10.0, profit=7.8, status='win', settled_at='2026-10-21T02:00:00Z')])
        derived = ev_strategy_rows(source)
        five = derived.loc[derived.strategy.eq('model_ev_5')].iloc[0]
        seven = derived.loc[derived.strategy.eq('model_ev_7')].iloc[0]
        self.assertEqual(five.selection, 'home')
        self.assertEqual(seven.status, 'skipped')
        self.assertEqual(seven.stake, 0.0)

    def test_new_ev_thresholds_are_nested_and_labeled_exploratory(self):
        import pandas as pd
        source=pd.DataFrame([dict(game_id='g',strategy='model_value',probability=.6,
            selection='home',odds=1.9,american_odds=-111,stake=10.,profit=9.,
            status='win',reason=None,settled_at='2026-11-01T00:00:00Z')])
        derived=ev_strategy_rows(source).set_index('strategy')
        for threshold in [9,11,13]:
            self.assertEqual(derived.loc[f'model_ev_{threshold}','stake'],10.)
        for threshold in [15,20]:
            self.assertEqual(derived.loc[f'model_ev_{threshold}','status'],'skipped')
            self.assertEqual(derived.loc[f'model_ev_{threshold}','stake'],0.)
        for threshold in [9,11,13,15,20]:
            self.assertTrue(STRATEGY_DETAILS[f'model_ev_{threshold}']['exploratory'])
        self.assertFalse(STRATEGY_DETAILS['model_ev_7']['exploratory'])
        self.assertEqual(source.iloc[0]['profit'],9.)

    def test_exploratory_forward_results_exclude_pre_introduction_cutoffs(self):
        import pandas as pd
        rows=pd.DataFrame([
            dict(strategy='model_ev_11',cutoff='2026-12-07T01:00:00Z',status='win',stake=10.,profit=100.),
            dict(strategy='model_ev_11',cutoff='2026-12-07T02:00:00Z',status='loss',stake=10.,profit=-10.),
            dict(strategy='model_ev_11',cutoff='2026-12-08T02:00:00Z',status='pending',stake=10.,profit=None)])
        result=forward_strategy_results(rows)['model_ev_11']
        self.assertEqual(result['decisions'],2)
        self.assertEqual(result['settled_bets'],1)
        self.assertEqual(result['profit'],-10.)
        self.assertEqual(result['roi'],-1.)


if __name__=='__main__':
    unittest.main()
