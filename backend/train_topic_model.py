"""Complaint topic model: which department should handle a negative airline message.

Data: negative tweets of Twitter US Airline Sentiment (same train/validation/test split as the sentiment model),
label = negativereason, merged into 9 topics. Model: TF-IDF (word + character n-grams) + logistic regression.
The setting is chosen on validation; test is used once at the end.

Dataset artifact fixed before training: in the original texts the word "cancel" was replaced by
"Cancelled Flight" and "late" by "Late Flight" (e.g. "Cancelled Flightled", "Late Flightr"),
which leaks the label into the text. Real messages do not contain this, so it is undone first.

Run: .venv-bert/bin/python backend/train_topic_model.py
"""
import json
import re

import joblib
import pandas as pd
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, classification_report, confusion_matrix, f1_score
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.feature_extraction.text import TfidfVectorizer

from emolens_model import ROOT, clean

OUT = ROOT / "models" / "emolens-topic"

TOPIC_OF_REASON = {
    "Customer Service Issue": "customer_service",
    "Late Flight": "delay",
    "Cancelled Flight": "cancellation",
    "Lost Luggage": "baggage",
    "Damaged Luggage": "baggage",
    "Bad Flight": "flight_experience",
    "Flight Booking Problems": "booking",
    "Flight Attendant Complaints": "crew",
    "longlines": "airport",
    "Can't Tell": "other",
}


def undo_artifact(text: str) -> str:
    text = re.sub(r"Cancelled Flight", "cancel", text)
    text = re.sub(r"Late Flight", "late", text)
    return text


def prepare(text: str) -> str:
    return clean(undo_artifact(text)).lower()


def load(split: str) -> pd.DataFrame:
    name = {"train": "train/airline_train", "validation": "validation/airline_validation", "test": "test/airline_test"}[split]
    df = pd.read_csv(ROOT / "data" / f"{name}.csv")
    df = df[df["airline_sentiment"] == "negative"].copy()
    df["topic"] = df["negativereason"].map(TOPIC_OF_REASON)
    df["x"] = df["text"].map(prepare)
    return df


def build(c: float, char: bool) -> Pipeline:
    feats = [("word", TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True))]
    if char:
        feats.append(("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=2, sublinear_tf=True)))
    return Pipeline([("tfidf", FeatureUnion(feats)),
                     ("lr", LogisticRegression(C=c, max_iter=3000, class_weight="balanced"))])


def main():
    train, val, test = load("train"), load("validation"), load("test")
    # Same leakage check as for the sentiment model: drop test tweets whose id also appears in train.
    test = test[~test["tweet_id"].isin(train["tweet_id"])]
    print(f"negative tweets  train {len(train)}  validation {len(val)}  test {len(test)}")

    results = []
    for char in (False, True):
        for c in (0.5, 1, 2, 5, 10):
            m = build(c, char).fit(train["x"], train["topic"])
            f1 = f1_score(val["topic"], m.predict(val["x"]), average="macro")
            results.append((f1, c, char))
            print(f"validation  char={char!s:5}  C={c:<4}  macro F1 {f1:.3f}")
    best_f1, best_c, best_char = max(results)
    print(f"best on validation: C={best_c}, char={best_char} (macro F1 {best_f1:.3f})")

    # Final model: train + validation, evaluated once on test.
    full = pd.concat([train, val])
    model = build(best_c, best_char).fit(full["x"], full["topic"])
    pred = model.predict(test["x"])
    labels = sorted(full["topic"].unique())
    acc, mf1 = accuracy_score(test["topic"], pred), f1_score(test["topic"], pred, average="macro")
    mf1_known = f1_score(test["topic"], pred, average="macro", labels=[t for t in labels if t != "other"])
    print(f"\nTEST  accuracy {acc:.3f}  macro F1 {mf1:.3f}  macro F1 without 'other' {mf1_known:.3f}")
    print(classification_report(test["topic"], pred, digits=3, zero_division=0))
    cm = pd.DataFrame(confusion_matrix(test["topic"], pred, labels=labels), index=labels, columns=labels)
    print(cm)

    OUT.mkdir(parents=True, exist_ok=True)
    joblib.dump(model, OUT / "topic_model.joblib")
    cm.to_csv(OUT / "confusion_matrix_test.csv")
    (OUT / "results.json").write_text(json.dumps({
        "chosen": {"C": best_c, "char_ngrams": best_char, "validation_macro_f1": round(best_f1, 4)},
        "test": {"n": int(len(test)), "accuracy": round(acc, 4), "macro_f1": round(mf1, 4),
                 "macro_f1_without_other": round(mf1_known, 4)},
        "per_class_f1": {t: round(f, 4) for t, f in zip(labels, f1_score(test["topic"], pred, average=None, labels=labels))},
        "validation_grid": [{"C": c, "char_ngrams": ch, "macro_f1": round(f, 4)} for f, c, ch in results],
    }, indent=2))
    print(f"\nsaved to {OUT}")


if __name__ == "__main__":
    main()
