"""EmoLens API.

Run:  .venv-bert/bin/uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000
Docs: http://localhost:8000/docs
"""
from typing import Optional

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from emolens_model import LABELS5, ROOT, EmoLens

app = FastAPI(title="EmoLens API", version="1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

model = EmoLens()
tweets = pd.read_csv(ROOT / "data" / "predictions" / "tweets_with_emotion_final.csv")


class PredictIn(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000, examples=["My flight got cancelled again!"])


class PredictOut(BaseModel):
    text: str
    emotion: str
    sentiment: str
    emotion_scores: dict[str, float]
    sentiment_scores: dict[str, float]
    rule: str


def distribution(series: pd.Series) -> dict[str, float]:
    share = series.value_counts(normalize=True)
    return {e: round(float(share.get(e, 0.0)), 3) for e in LABELS5}


@app.get("/health")
def health():
    return {"status": "ok", "tweets": len(tweets)}


@app.post("/predict", response_model=PredictOut)
def predict(body: PredictIn):
    text = body.text.strip()
    if not text:
        raise HTTPException(422, "text is empty")
    return {"text": text, **model.predict(text)}


@app.get("/airlines")
def airlines():
    return sorted(tweets["airline"].unique().tolist())


@app.get("/stats")
def stats(airline: Optional[str] = Query(None, description="e.g. United; leave empty for all airlines")):
    df = tweets
    if airline:
        df = tweets[tweets["airline"].str.lower() == airline.lower()]
        if df.empty:
            raise HTTPException(404, f"unknown airline: {airline}")
    neg = df[df["airline_sentiment"] == "negative"]
    reasons = neg["negativereason"].value_counts().head(5)
    return {
        "airline": df["airline"].iloc[0] if airline else "all",
        "tweets": len(df),
        "emotions": distribution(df["emotion"]),
        "negative_tweet_emotions": distribution(neg["emotion"]),
        "top_complaints": [
            {"reason": r, "count": int(n), "emotions": distribution(neg.loc[neg["negativereason"] == r, "emotion"])}
            for r, n in reasons.items()
        ],
        "by_airline": {a: distribution(g["emotion"]) for a, g in tweets.groupby("airline")} if not airline else None,
    }
