"""Emotions in the Twitter US Airline tweets (final EmoLens labels), for the report.

Prints: overall emotion mix, each complaint reason with its emotion mix (sorted by anger share),
and each airline's share of negative emotions (anger + fear + sadness).
Run: .venv-bert/bin/python backend/scripts/emotion_by_complaint.py
"""
from pathlib import Path

import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
EMOTIONS = ["anger", "fear", "joy", "neutral", "sadness"]
NEGATIVE = ["anger", "fear", "sadness"]

# All unique airline tweets with the emotion predicted by the final system.
tweets = pd.read_csv(ROOT / "data" / "predictions" / "tweets_with_emotion_final.csv")


# Share of each emotion in a group of tweets (0-1).
def mix(series: pd.Series) -> pd.Series:
    return series.value_counts(normalize=True).reindex(EMOTIONS, fill_value=0).round(3)


print(f"Tweets: {len(tweets)}")
print("Overall:", mix(tweets["emotion"]).to_dict())

# Only negative tweets have a complaint reason: one row per reason, one column per emotion.
neg = tweets[tweets["airline_sentiment"] == "negative"]
by_reason = pd.DataFrame({r: mix(g["emotion"]) for r, g in neg.groupby("negativereason")}).T
by_reason.insert(0, "count", neg["negativereason"].value_counts())
print("\nNegative tweets by complaint reason (sorted by anger share):")
print(by_reason.sort_values("anger", ascending=False).to_string())

# For each airline: number of tweets and share of tweets with a negative emotion.
by_airline = tweets.groupby("airline").agg(
    tweets=("emotion", "size"), negative_share=("emotion", lambda e: round(e.isin(NEGATIVE).mean(), 3)))
print("\nAirlines, share of negative emotions:")
print(by_airline.sort_values("negative_share", ascending=False).to_string())
