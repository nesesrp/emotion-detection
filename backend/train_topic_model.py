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

# Folder where the trained model and its results are saved.
OUT = ROOT / "models" / "emolens-topic"

# The data has 10 complaint reasons. I made 9 topics from them (lost + damaged luggage = baggage).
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


# In the data, the answer was written inside some texts. This function puts the original words back.
def undo_artifact(text: str) -> str:
    text = re.sub(r"Cancelled Flight", "cancel", text)
    text = re.sub(r"Late Flight", "late", text)
    return text


# Prepare the text: fix the words, remove names and links, use small letters.
def prepare(text: str) -> str:
    return clean(undo_artifact(text)).lower()


# Read the data and keep only negative tweets. Only negative tweets have a complaint reason.
def load(split: str) -> pd.DataFrame:
    name = {"train": "train/airline_train", "validation": "validation/airline_validation", "test": "test/airline_test"}[split]
    df = pd.read_csv(ROOT / "data" / f"{name}.csv")
    df = df[df["airline_sentiment"] == "negative"].copy()
    # y = topic (label), x = cleaned text (input).
    df["topic"] = df["negativereason"].map(TOPIC_OF_REASON)
    df["x"] = df["text"].map(prepare)
    return df


# Make the model. TF-IDF changes text into numbers. Logistic regression finds the topic.
# c: a small number makes a simpler model. char: use letter groups too (True or False).
def build(c: float, char: bool) -> Pipeline:
    # Use single words and word pairs. They must be in at least 2 tweets.
    # sublinear_tf: if a word is repeated many times, it does not become too important.
    feats = [("word", TfidfVectorizer(ngram_range=(1, 2), min_df=2, sublinear_tf=True))]
    # Use groups of 3 to 5 letters. This helps with spelling mistakes and similar words (delay, delayed).
    if char:
        feats.append(("char", TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=2, sublinear_tf=True)))
    # class_weight="balanced": some topics have few examples, so they get more weight.
    return Pipeline([("tfidf", FeatureUnion(feats)),
                     ("lr", LogisticRegression(C=c, max_iter=3000, class_weight="balanced"))])


def main():
    train, val, test = load("train"), load("validation"), load("test")
    # Same leakage check as for the sentiment model: drop test tweets whose id also appears in train.
    test = test[~test["tweet_id"].isin(train["tweet_id"])]
    print(f"negative tweets  train {len(train)}  validation {len(val)}  test {len(test)}")

    # Try 10 different settings and compare them on the validation data. The test data is not used here.
    results = []
    for char in (False, True):
        for c in (0.5, 1, 2, 5, 10):
            m = build(c, char).fit(train["x"], train["topic"])
            f1 = f1_score(val["topic"], m.predict(val["x"]), average="macro")
            results.append((f1, c, char))
            print(f"validation  char={char!s:5}  C={c:<4}  macro F1 {f1:.3f}")
    # Take the setting with the best Macro F1.
    best_f1, best_c, best_char = max(results)
    print(f"best on validation: C={best_c}, char={best_char} (macro F1 {best_f1:.3f})")

    # Final model: train + validation, evaluated once on test.
    full = pd.concat([train, val])
    model = build(best_c, best_char).fit(full["x"], full["topic"])
    pred = model.predict(test["x"])
    # Accuracy: how many answers are correct. Macro F1: average F1 of all topics, every topic is equal.
    labels = sorted(full["topic"].unique())
    acc, mf1 = accuracy_score(test["topic"], pred), f1_score(test["topic"], pred, average="macro")
    # "other" is not a clear topic, so I also check the score without it.
    mf1_known = f1_score(test["topic"], pred, average="macro", labels=[t for t in labels if t != "other"])
    print(f"\nTEST  accuracy {acc:.3f}  macro F1 {mf1:.3f}  macro F1 without 'other' {mf1_known:.3f}")
    # Precision, recall and F1 for each topic.
    print(classification_report(test["topic"], pred, digits=3, zero_division=0))
    # Confusion matrix: rows are the true topics, columns are the predicted topics.
    cm = pd.DataFrame(confusion_matrix(test["topic"], pred, labels=labels), index=labels, columns=labels)
    print(cm)

    # Save the model for the backend (topics.py loads it) and the results for the report.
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
