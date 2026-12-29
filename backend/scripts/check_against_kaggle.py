"""Runs the local pipeline on the airline test split; numbers should match Kaggle (SUMMARY_D2)."""
import sys
from pathlib import Path

import pandas as pd
from sklearn.metrics import f1_score

# Let this script import emolens_model from the backend folder.
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from emolens_model import EmoLens, ROOT  # noqa: E402

# Run the full system on the airline test tweets.
df = pd.read_csv(ROOT / "data" / "test" / "airline_test.csv")
preds = EmoLens().predict_batch(df["text"].tolist())
emo = pd.Series([p["emotion"] for p in preds])
# True for the tweets that are really negative.
neg = df["airline_sentiment"].eq("negative")
# Compare our emotions (as sentiment) with the real labels, and count the negative tweets that were missed.
print("sentiment Macro F1:", round(f1_score(df["airline_sentiment"], [p["sentiment"] for p in preds], average="macro"), 3),
      "(Kaggle 0.687)")
print("negatives called joy:", round(emo[neg].eq("joy").mean(), 3), "(Kaggle 0.044)")
print("negatives called neutral:", round(emo[neg].eq("neutral").mean(), 3), "(Kaggle 0.224)")
