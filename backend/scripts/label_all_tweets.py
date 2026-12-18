"""Labels all airline tweets once with the final rule; the dashboard (/stats) reads this file."""
import sys
from pathlib import Path

import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from emolens_model import EmoLens, ROOT  # noqa: E402

OUT = ROOT / "data" / "predictions" / "tweets_with_emotion_final.csv"

tw = pd.read_csv(ROOT / "data" / "Tweets.csv")
tw = tw.drop_duplicates(["tweet_id", "text"]).reset_index(drop=True)
preds = EmoLens().predict_batch(tw["text"].tolist())
tw["emotion"] = [p["emotion"] for p in preds]
tw["emotion_sentiment"] = [p["sentiment"] for p in preds]
tw["rule"] = [p["rule"] for p in preds]
cols = ["tweet_id", "tweet_created", "airline", "airline_sentiment", "negativereason", "text",
        "emotion", "emotion_sentiment", "rule"]
tw[cols].to_csv(OUT, index=False)
print(len(tw), "tweets ->", OUT.relative_to(ROOT))
print(tw["emotion"].value_counts(normalize=True).round(3).to_dict())
print(tw["rule"].value_counts().to_dict())
