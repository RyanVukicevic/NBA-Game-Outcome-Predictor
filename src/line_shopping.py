"""Fresh, observed prices only; no wagers, decision changes, or synthetic fills."""
import pandas as pd

from tracking import american_odds, utc


def best_prices(quotes, game, now, bettable, max_age_minutes=10):
    now=utc(now)
    latest={}
    for quote in quotes:
        if quote['bookmaker'] not in bettable or quote['game_id']!=game['id'] or quote['received']>now:
            continue
        key=quote['bookmaker']
        if key not in latest or (quote['received'],quote['id'])>(latest[key]['received'],latest[key]['id']):
            latest[key]=quote
    output={'home':None,'away':None}
    if game['status']!='scheduled' or game['tipoff']<=now:
        return output
    for quote in latest.values():
        age=pd.Timestamp(now)-pd.Timestamp(quote['updated'])
        if (quote['status']!='quoted' or quote['tipoff']!=game['tipoff']
                or age<pd.Timedelta(0) or age>pd.Timedelta(minutes=max_age_minutes)):
            continue
        for side in output:
            current=output[side]
            if current is None or quote[side]>current['decimal_odds'] or (
                    quote[side]==current['decimal_odds'] and quote['bookmaker']<current['bookmaker']):
                output[side]=dict(bookmaker=quote['bookmaker'],quote_id=quote['id'],
                    decimal_odds=quote[side],american_odds=american_odds(quote[side]),
                    updated=quote['updated'],received=quote['received'])
    return output
