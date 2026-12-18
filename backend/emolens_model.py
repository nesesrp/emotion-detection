"""EmoLens prediction logic: emotion model (B) + airline sentiment model, 5 classes.

Decision rule (chosen on airline validation, see notebooks/02_emolens_training_kaggle.ipynb, section 5):
1. Emotion model gives 7 Ekman probabilities; merge to 5 classes
   (anger+disgust -> anger, neutral+surprise -> neutral).
2. If the 7-class top label is surprise, the sentiment model decides:
   negative >= THR -> most likely negative emotion, positive >= THR -> joy, else neutral.
3. Sentiment check: if the result is joy but sentiment says negative >= THR -> most likely negative emotion.
"""
import re
from pathlib import Path

import torch
from transformers import AutoModelForSequenceClassification, AutoTokenizer

ROOT = Path(__file__).resolve().parent.parent
EMOTION_DIR = ROOT / "models" / "emolens-distilbert-semeval"
SENTIMENT_DIR = ROOT / "models" / "emolens-sentiment-airline"

LABELS5 = ["anger", "fear", "joy", "neutral", "sadness"]
MERGE = {"anger": "anger", "disgust": "anger", "fear": "fear", "joy": "joy",
         "neutral": "neutral", "surprise": "neutral", "sadness": "sadness"}
NEGATIVE = ["anger", "fear", "sadness"]
EMOTION_TO_SENTIMENT = {"anger": "negative", "fear": "negative", "sadness": "negative",
                        "joy": "positive", "neutral": "neutral"}
THRESHOLD = 0.3
MAX_LEN = 64


def clean(text: str) -> str:
    """Same cleaning as in training: drop @mentions and links."""
    return re.sub(r"http\S+", "", re.sub(r"@\w+", "", text)).strip()


class EmoLens:
    def __init__(self):
        torch.set_grad_enabled(False)
        self.emo_tok = AutoTokenizer.from_pretrained(EMOTION_DIR)
        self.emo = AutoModelForSequenceClassification.from_pretrained(EMOTION_DIR).eval()
        self.sent_tok = AutoTokenizer.from_pretrained(SENTIMENT_DIR)
        self.sent = AutoModelForSequenceClassification.from_pretrained(SENTIMENT_DIR).eval()
        self.emo_labels = [self.emo.config.id2label[i] for i in range(self.emo.config.num_labels)]
        self.sent_labels = [self.sent.config.id2label[i] for i in range(self.sent.config.num_labels)]

    def _probs(self, model, tok, texts):
        x = tok(texts, truncation=True, max_length=MAX_LEN, padding=True,
                return_tensors="pt", return_token_type_ids=False)
        return torch.softmax(model(**x).logits, -1)

    def predict_batch(self, texts, batch_size=64):
        out = []
        for i in range(0, len(texts), batch_size):
            chunk = [clean(t) for t in texts[i:i + batch_size]]
            pe = self._probs(self.emo, self.emo_tok, chunk)
            ps = self._probs(self.sent, self.sent_tok, chunk)
            out += [self._decide(e, s) for e, s in zip(pe.tolist(), ps.tolist())]
        return out

    def predict(self, text):
        return self.predict_batch([text])[0]

    def explain(self, text, pred, max_words=60):
        """Word importance by occlusion: drop one word at a time and measure how much the
        probability behind the final decision falls. weight > 0: the word supports the decision.

        The explained probability follows the decision rule: for rule "model" it is the emotion
        model's 5-class probability of the predicted emotion; when the sentiment model decided
        (surprise resolution, sentiment check) it is the sentiment model's probability of that sentiment.
        """
        spans = [m for m in re.finditer(r"\S+", text)][:max_words]
        words = [m.group() for m in spans]
        skip = [w.startswith("@") or w.startswith("http") for w in words]
        by_sentiment = pred["rule"] != "model"
        if by_sentiment:
            model, tok, labels = self.sent, self.sent_tok, self.sent_labels
            target = pred["sentiment"]
        else:
            model, tok, labels = self.emo, self.emo_tok, self.emo_labels
            target = pred["emotion"]

        def score(batch):
            probs = self._probs(model, tok, [clean(t) or "." for t in batch]).tolist()
            out = []
            for row in probs:
                p = dict(zip(labels, row))
                out.append(p[target] if by_sentiment else sum(v for k, v in p.items() if MERGE[k] == target))
            return out

        variants = [text] + [text[:m.start()] + text[m.end():] for m, s in zip(spans, skip) if not s]
        scores = []
        for i in range(0, len(variants), 64):
            scores += score(variants[i:i + 64])
        base, rest = scores[0], iter(scores[1:])
        weights = [0.0 if s else round(base - next(rest), 4) for s in skip]
        return {
            "words": [{"word": w, "weight": wt} for w, wt in zip(words, weights)],
            "target": target,
            "source": "sentiment_model" if by_sentiment else "emotion_model",
            "base_probability": round(base, 4),
        }

    def _decide(self, p7, ps):
        p7 = dict(zip(self.emo_labels, p7))
        ps = dict(zip(self.sent_labels, ps))
        p5 = {e: 0.0 for e in LABELS5}
        for e, p in p7.items():
            p5[MERGE[e]] += p
        top7 = max(p7, key=p7.get)
        emotion = max(p5, key=p5.get)
        top_negative = max(NEGATIVE, key=p5.get)
        rule = "model"
        if top7 == "surprise":
            if ps["negative"] >= THRESHOLD:
                emotion, rule = top_negative, "surprise_resolved_negative"
            elif ps["positive"] >= THRESHOLD:
                emotion, rule = "joy", "surprise_resolved_positive"
            else:
                emotion, rule = "neutral", "surprise_resolved_neutral"
        if emotion == "joy" and ps["negative"] >= THRESHOLD:
            emotion, rule = top_negative, "sentiment_check"
        return {
            "emotion": emotion,
            "sentiment": EMOTION_TO_SENTIMENT[emotion],
            "emotion_scores": {e: round(p, 4) for e, p in p5.items()},
            "sentiment_scores": {s: round(p, 4) for s, p in ps.items()},
            "rule": rule,
        }
