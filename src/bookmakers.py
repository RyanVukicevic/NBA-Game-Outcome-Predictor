"""Separate observed market feeds from accounts eligible for price comparisons."""
import json
from pathlib import Path
import re

from config import PROJECT_ROOT

CONFIG_PATH = PROJECT_ROOT / 'bookmaker_config.json'
BOOKMAKER_NAMES = {'draftkings':'DraftKings', 'fanduel':'FanDuel', 'betmgm':'BetMGM',
    'betrivers':'BetRivers', 'williamhill_us':'Caesars', 'fanatics':'Fanatics',
    'espnbet':'theScore Bet', 'hardrockbet':'Hard Rock Bet', 'ballybet':'Bally Bet'}


def load_bookmakers(path=CONFIG_PATH):
    data=json.loads(Path(path).read_text(encoding='utf-8'))
    tracked,bettable=data['tracked'],data['bettable']
    for values in (tracked,bettable):
        if not isinstance(values,list) or not values:
            raise ValueError('Bookmaker lists must be nonempty and unique.')
        if any(not isinstance(value,str) or not re.fullmatch(r'[a-z0-9_]+',value) for value in values):
            raise ValueError('Invalid bookmaker key.')
        if len(set(values))!=len(values):
            raise ValueError('Bookmaker lists must be nonempty and unique.')
    if len(tracked)>10 or not set(bettable).issubset(tracked):
        raise ValueError('Track up to ten books; bettable accounts must be tracked.')
    return dict(tracked=tuple(tracked),bettable=tuple(bettable))
