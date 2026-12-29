"""Complaint topic + routing: which department should handle a customer message.

The topic model (train_topic_model.py) was trained on negative airline tweets only, so it is used for
messages that are not positive. Positive messages get no topic. Low-confidence predictions go to general support.
"""
import joblib

from emolens_model import ROOT
from train_topic_model import prepare

# If the best topic has a probability below 0.35, the model is not sure: the message goes to general support ("other").
MIN_CONFIDENCE = 0.35

# For each topic: the name and emoji shown in the app, and the department that handles it (routing).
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

# Load the trained topic model once, when the server starts (not for every message).
_model = joblib.load(ROOT / "models" / "emolens-topic" / "topic_model.joblib")


# Predicts the topic of several messages at once.
def predict_topics(texts: list[str], sentiments: list[str]) -> list[dict | None]:
    # One row per message, one probability per topic. prepare() is the same cleaning as in training.
    probs = _model.predict_proba([prepare(t) for t in texts])
    out = []
    for p, sentiment in zip(probs, sentiments):
        # The model only learned complaints, so happy messages get no topic.
        if sentiment == "positive":
            out.append(None)
            continue
        # Index of the most likely topic; it is only used if the model is confident enough.
        i = int(p.argmax())
        topic = _model.classes_[i] if p[i] >= MIN_CONFIDENCE else "other"
        out.append({"topic": topic, "confidence": round(float(p[i]), 4), **TOPICS[topic]})
    return out


# Shortcut for a single message.
def predict_topic(text: str, sentiment: str) -> dict | None:
    return predict_topics([text], [sentiment])[0]
