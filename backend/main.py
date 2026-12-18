"""EmoLens API.

Run:  .venv-bert/bin/uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000
Docs: http://localhost:8000/docs
"""
from typing import Literal, Optional

import pandas as pd
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import chatbot
import topics
from train_topic_model import undo_artifact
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
    topic: Optional[dict]


def distribution(series: pd.Series) -> dict[str, float]:
    share = series.value_counts(normalize=True)
    return {e: round(float(share.get(e, 0.0)), 3) for e in LABELS5}


@app.get("/health")
def health():
    return {"status": "ok", "tweets": len(tweets), "llm": chatbot.GEMINI_MODEL if chatbot.llm_available() else None}


@app.post("/predict", response_model=PredictOut)
def predict(body: PredictIn):
    text = body.text.strip()
    if not text:
        raise HTTPException(422, "text is empty")
    pred = model.predict(text)
    return {"text": text, **pred, "topic": topics.predict_topic(text, pred["sentiment"])}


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


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(..., min_length=1, max_length=1000)


class ChatIn(BaseModel):
    messages: list[ChatMessage] = Field(..., min_length=1, max_length=30, examples=[[
        {"role": "user", "text": "My bag did not arrive and nobody is answering!"}]])
    handoff_after: int = Field(chatbot.ANGER_HANDOFF, ge=2, le=5, description="angry messages in a row before handover")
    use_llm: bool = Field(True, description="False: always use template replies")


class ChatOut(BaseModel):
    reply: str
    source: Literal["gemini", "template"]
    emotion: str
    sentiment: str
    emotion_scores: dict[str, float]
    rule: str
    topic: Optional[dict]
    handoff: bool
    agent_summary: Optional[dict]
    user_emotions: list[str]


def conversation_topic(user_topics: list[Optional[dict]]) -> Optional[dict]:
    """Topic of the conversation: the most recent specific topic; a later vague message ("this is unacceptable")
    does not overwrite it. Falls back to the last message's topic."""
    for t in reversed(user_topics):
        if t and t["topic"] != "other":
            return t
    return user_topics[-1]


@app.post("/chat", response_model=ChatOut)
def chat(body: ChatIn):
    messages = [{"role": m.role, "text": m.text.strip()} for m in body.messages]
    if messages[-1]["role"] != "user" or not messages[-1]["text"]:
        raise HTTPException(422, "last message must be a non-empty user message")
    user_texts = [m["text"] for m in messages if m["role"] == "user"]
    predictions = model.predict_batch(user_texts)
    user_emotions = [p["emotion"] for p in predictions]
    user_topics = topics.predict_topics(user_texts, [p["sentiment"] for p in predictions])
    last = predictions[-1]
    topic = conversation_topic(user_topics)
    handoff = chatbot.should_handoff(user_emotions, body.handoff_after)
    text, source = chatbot.reply(messages, last["emotion"], topic, handoff, body.use_llm)
    summary = chatbot.agent_summary(messages, user_emotions, topic, body.use_llm) if handoff else None
    return {"reply": text, "source": source, "emotion": last["emotion"], "sentiment": last["sentiment"],
            "emotion_scores": last["emotion_scores"], "rule": last["rule"], "topic": topic, "handoff": handoff,
            "agent_summary": summary, "user_emotions": user_emotions}


# --- Agent inbox: real customer tweets from the held-out test split, never seen in training -----------------
INBOX_SIZE = 40
_test = pd.read_csv(ROOT / "data" / "test" / "airline_test.csv")
_train_ids = set(pd.read_csv(ROOT / "data" / "train" / "airline_train.csv")["tweet_id"])
_test = _test[~_test["tweet_id"].isin(_train_ids)].drop_duplicates("tweet_id")
# Realistic mix for a support inbox: mostly complaints, some questions and some thanks.
_inbox_df = pd.concat([
    _test[_test["airline_sentiment"] == "negative"].sample(26, random_state=7),
    _test[_test["airline_sentiment"] == "neutral"].sample(8, random_state=7),
    _test[_test["airline_sentiment"] == "positive"].sample(6, random_state=7),
]).sample(frac=1, random_state=7).reset_index(drop=True)
_inbox_df["text"] = _inbox_df["text"].map(undo_artifact)  # show "cancelled", not the dataset's "Cancelled Flightled"
_inbox_preds = model.predict_batch(_inbox_df["text"].tolist())
_inbox_topics = topics.predict_topics(_inbox_df["text"].tolist(), [p["sentiment"] for p in _inbox_preds])
INBOX = [{"id": str(r.tweet_id), "airline": r.airline, "text": r.text, "emotion": p["emotion"],
          "sentiment": p["sentiment"], "topic": t}
         for r, p, t in zip(_inbox_df.itertuples(), _inbox_preds, _inbox_topics)]


@app.get("/inbox")
def inbox():
    return INBOX


class SuggestIn(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000, examples=["@united my bag is lost since Monday, nobody calls back"])
    use_llm: bool = True


@app.post("/suggest")
def suggest(body: SuggestIn):
    text = body.text.strip()
    if not text:
        raise HTTPException(422, "text is empty")
    pred = model.predict(text)
    topic = topics.predict_topic(text, pred["sentiment"])
    draft, source = chatbot.draft_reply(text, pred["emotion"], topic, body.use_llm)
    return {"draft": draft, "source": source, "emotion": pred["emotion"], "sentiment": pred["sentiment"], "topic": topic}
