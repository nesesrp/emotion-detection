"""Priority score: how urgent a message would be in a real support queue (0-100).

Rule-based, not learned: there is no "urgent" label in our data. It combines
- negativity: the larger of the emotion model's anger+fear+sadness and the sentiment model's "negative"
  (the second one still catches irony the emotion model misreads), and
- topic urgency: how time-critical the complaint type is for an airline.

score = 100 * (0.6 * negativity + 0.4 * topic urgency); High >= 70, Medium >= 40, else Low.
"""
# I chose these weights by hand. Negativity is more important than the topic.
NEG_WEIGHT, TOPIC_WEIGHT = 0.6, 0.4
# How urgent each topic is (0 to 1). I chose these by hand. A cancelled flight is the most urgent.
TOPIC_URGENCY = {
    "cancellation": 1.0, "delay": 0.9, "baggage": 0.8, "airport": 0.7, "booking": 0.6,
    "customer_service": 0.6, "crew": 0.4, "flight_experience": 0.4, "other": 0.3,
}


# Takes the model results and gives a score, a level and the parts of the score.
def priority(pred: dict, topic: dict | None) -> dict:
    # How negative is the message for the emotion model? Add anger + fear + sadness.
    emo_neg = sum(pred["emotion_scores"][e] for e in ("anger", "fear", "sadness"))
    # How negative is the message for the sentiment model?
    sent_neg = pred["sentiment_scores"]["negative"]
    # Use the bigger number. If one model misses a complaint, the other can still find it.
    negativity = max(emo_neg, sent_neg)
    # Positive messages have no topic, so their topic urgency is 0.
    urgency = TOPIC_URGENCY.get(topic["topic"], 0.3) if topic else 0.0
    # Put the two parts together and make a score from 0 to 100.
    score = round(100 * (NEG_WEIGHT * negativity + TOPIC_WEIGHT * urgency))
    return {
        "score": score,
        # 70 or more is high, 40 or more is medium, the rest is low.
        "level": "high" if score >= 70 else "medium" if score >= 40 else "low",
        "negativity": round(negativity, 3),
        # Which model gave the bigger number?
        "negativity_source": "sentiment_model" if sent_neg > emo_neg else "emotion_model",
        "topic_urgency": urgency,
    }
