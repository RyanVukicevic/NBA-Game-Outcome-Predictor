import tempfile
from pathlib import Path
import unittest
from unittest.mock import patch

import joblib
import numpy as np
import pandas as pd

from test_forecast_foundation import fixture_logs
from modeling import train_model, update_prediction_history
from runtime_state import persist_prediction_state
from dashboard.service import Dashboard


class RuntimeStateTests(unittest.TestCase):
    def test_refresh_survives_restart_and_invalidates_dashboard_without_refitting(self):
        with tempfile.TemporaryDirectory() as directory, patch('modeling.PROCESSED_CACHE_DIR',Path(directory)/'cache'):
            result=train_model(seasons=['2024-25'],rolling_window=3,min_periods=1,use_elo=True,
                               game_logs=self.logs(80),as_of='2025-04-01')
            path=Path(directory)/'production.joblib'
            persist_prediction_state(result,path)
            dashboard=Dashboard(Path(directory)/'missing.sqlite3',path)
            first=dashboard.model_info()
            dashboard.elo(['BOS','NYK'])
            updated=update_prediction_history(result,self.logs(81),'2025-04-02')
            persist_prediction_state(updated,path)
            second=dashboard.model_info()
            self.assertEqual(first['model_id'],second['model_id'])
            self.assertNotEqual(first['metadata']['snapshot_hash'],second['metadata']['snapshot_hash'])
            self.assertNotEqual(first['teams'][0]['last_game'],second['teams'][0]['last_game'])
            loaded=joblib.load(path)
            np.testing.assert_array_equal(loaded.deployment_model.named_steps['logistic'].coef_,
                                          result.deployment_model.named_steps['logistic'].coef_)
            pd.testing.assert_frame_equal(loaded.latest_elos,updated.latest_elos)
            self.assertEqual(dashboard.elo(['BOS'])['series'][0]['points'][-1]['date'],
                             updated.metadata['snapshot_end'])
            self.assertEqual(Dashboard(Path(directory)/'missing.sqlite3',path).model_info()['metadata']['snapshot_end'],
                             updated.metadata['snapshot_end'])

    @staticmethod
    def logs(count):
        logs=fixture_logs(count)
        logs['IS_HOME']=logs.MATCHUP.str.contains(' vs. ',regex=False).astype(int)
        logs['IS_NEUTRAL']=False
        return logs

    def test_failed_write_preserves_original_artifact(self):
        with tempfile.TemporaryDirectory() as directory:
            path=Path(directory)/'model.joblib'
            path.write_bytes(b'original')
            with patch('runtime_state.joblib.dump',side_effect=OSError('disk full')):
                with self.assertRaises(OSError): persist_prediction_state(None,path)
            self.assertEqual(path.read_bytes(),b'original')
