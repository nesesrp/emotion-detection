"""Complaint topic + routing: which department should handle a customer message.

The topic model (train_topic_model.py) was trained on negative airline tweets only, so it is used for
messages that are not positive. Positive messages get no topic. Low-confidence predictions go to general support.
"""
import joblib

from emolens_model import ROOT
from train_topic_model import prepare

MIN_CONFIDENCE = 0.35

TOPICS = {
    "baggage": {"label": "Baggage", "emoji": "🧳", "department": "Baggage Services"},
    "cancellation": {"label": "Cancellation", "emoji": "❌", "department": "Rebooking Desk"},
    "delay": {"label": "Delay", "emoji": "⏰", "department": "Flight Operations"},
    "booking": {"label": "Booking", "emoji": "🎫", "department": "Reservations"},
    "customer_service": {"label": "Customer service", "emoji": "☎️", "department": "Customer Relations"},
    "crew": {"label": "Crew", "emoji": "🧑‍✈️", "department": "In-flight Services"},
    "flight_experience": {"label": "Flight experience", "emoji": "💺", "department": "In-flight Services"},
    "airport": {"label": "Airport & queues", "emoji": "🛂", "department": "Airport Services"},
    "other": {"label": "Other", "emoji": "💬", "department": "General Support"},
}

_model = joblib.load(ROOT / "models" / "emolens-topic" / "topic_model.joblib")


def predict_topics(texts: list[str], sentiments: list[str]) -> list[dict | None]:
    probs = _model.predict_proba([prepare(t) for t in texts])
    out = []
    for p, sentiment in zip(probs, sentiments):
        if sentiment == "positive":
            out.append(None)
            continue
        i = int(p.argmax())
        topic = _model.classes_[i] if p[i] >= MIN_CONFIDENCE else "other"
        out.append({"topic": topic, "confidence": round(float(p[i]), 4), **TOPICS[topic]})
    return out


def predict_topic(text: str, sentiment: str) -> dict | None:
    return predict_topics([text], [sentiment])[0]
