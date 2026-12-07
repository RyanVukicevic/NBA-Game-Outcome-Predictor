"""Persist refreshed prediction inputs without fitting or changing model identity."""
import json
import os
from pathlib import Path
import tempfile

import joblib


def persist_prediction_state(result, model_path):
    path = Path(model_path)
    path.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=path.parent) as directory:
        staged = Path(directory) / path.name
        joblib.dump(result, staged)
        manifest = staged.with_suffix('.json')
        manifest.write_text(json.dumps(result.metadata, indent=2), encoding='utf-8')
        os.replace(staged, path)
        os.replace(manifest, path.with_suffix('.json'))
