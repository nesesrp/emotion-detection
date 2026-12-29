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

# Project folder and the folders of the two fine-tuned DistilBERT models.
ROOT = Path(__file__).resolve().parent.parent
EMOTION_DIR = ROOT / "models" / "emolens-distilbert-semeval"
SENTIMENT_DIR = ROOT / "models" / "emolens-sentiment-airline"

# The final 5 emotions, and how 7 emotions become 5.
LABELS5 = ["anger", "fear", "joy", "neutral", "sadness"]
MERGE = {"anger": "anger", "disgust": "anger", "fear": "fear", "joy": "joy",
         "neutral": "neutral", "surprise": "neutral", "sadness": "sadness"}
# The negative emotions.
NEGATIVE = ["anger", "fear", "sadness"]
# The sentiment of each emotion. I also use this to test the system.
EMOTION_TO_SENTIMENT = {"anger": "negative", "fear": "negative", "sadness": "negative",
                        "joy": "positive", "neutral": "neutral"}
# The limit of the rule. I chose 0.3 with the validation data.
THRESHOLD = 0.3
# Use at most 64 tokens (word pieces). Longer texts are cut.
MAX_LEN = 64


def clean(text: str) -> str:
    """Same cleaning as in training: drop @mentions and links."""
    return re.sub(r"http\S+", "", re.sub(r"@\w+", "", text)).strip()


# Main class: it loads the two models and makes the predictions.
class EmoLens:
    def __init__(self):
        # We are not training here, so this makes the model faster.
        torch.set_grad_enabled(False)
        # Load the emotion model (Model B). The tokenizer cuts the text into small pieces.
        # eval() means: use the model, do not train it.
        self.emo_tok = AutoTokenizer.from_pretrained(EMOTION_DIR)
        self.emo = AutoModelForSequenceClassification.from_pretrained(EMOTION_DIR).eval()
        # Sentiment model (negative / neutral / positive), trained on airline tweets.
        self.sent_tok = AutoTokenizer.from_pretrained(SENTIMENT_DIR)
        self.sent = AutoModelForSequenceClassification.from_pretrained(SENTIMENT_DIR).eval()
        # Names of the classes, in the same order as in the model.
        self.emo_labels = [self.emo.config.id2label[i] for i in range(self.emo.config.num_labels)]
        self.sent_labels = [self.sent.config.id2label[i] for i in range(self.sent.config.num_labels)]

    # Text -> tokens -> model -> probabilities. Softmax makes the numbers add up to 1.
    def _probs(self, model, tok, texts):
        x = tok(texts, truncation=True, max_length=MAX_LEN, padding=True,
                return_tensors="pt", return_token_type_ids=False)
        return torch.softmax(model(**x).logits, -1)

    # Predicts many texts in groups of 64, which is faster than one by one.
    def predict_batch(self, texts, batch_size=64):
        out = []
        for i in range(0, len(texts), batch_size):
            # Clean the texts, run both models on them, then apply the decision rule to each text.
            chunk = [clean(t) for t in texts[i:i + batch_size]]
            pe = self._probs(self.emo, self.emo_tok, chunk)
            ps = self._probs(self.sent, self.sent_tok, chunk)
            out += [self._decide(e, s) for e, s in zip(pe.tolist(), ps.tolist())]
        return out

    # Prediction for one text.
    def predict(self, text):
        return self.predict_batch([text])[0]

    def explain(self, text, pred, max_words=60):
        """Word importance by occlusion: drop one word at a time and measure how much the
        probability behind the final decision falls. weight > 0: the word supports the decision.

        The explained probability follows the decision rule: for rule "model" it is the emotion
        model's 5-class probability of the predicted emotion; when the sentiment model decided
        (surprise resolution, sentiment check) it is the sentiment model's probability of that sentiment.
        """
        # Split the message into words and remember their positions (at most 60 words).
        spans = [m for m in re.finditer(r"\S+", text)][:max_words]
        words = [m.group() for m in spans]
        # Names and links are not used, so their weight is 0.
        skip = [w.startswith("@") or w.startswith("http") for w in words]
        # Which model made the decision? Explain that one.
        by_sentiment = pred["rule"] != "model"
        if by_sentiment:
            model, tok, labels = self.sent, self.sent_tok, self.sent_labels
            target = pred["sentiment"]
        else:
            model, tok, labels = self.emo, self.emo_tok, self.emo_labels
            target = pred["emotion"]

        # Get the probability of the result for each text. If the text is empty, use ".".
        # Merged emotions are added together (anger = anger + disgust).
        def score(batch):
            probs = self._probs(model, tok, [clean(t) or "." for t in batch]).tolist()
            out = []
            for row in probs:
                p = dict(zip(labels, row))
                out.append(p[target] if by_sentiment else sum(v for k, v in p.items() if MERGE[k] == target))
            return out

        # Make a list: the full message, and then the message without word 1, without word 2, ...
        variants = [text] + [text[:m.start()] + text[m.end():] for m, s in zip(spans, skip) if not s]
        scores = []
        for i in range(0, len(variants), 64):
            scores += score(variants[i:i + 64])
        # Weight of a word = result with the word - result without the word.
        # Plus: the word supports the result. Minus: the word is against the result.
        base, rest = scores[0], iter(scores[1:])
        weights = [0.0 if s else round(base - next(rest), 4) for s in skip]
        return {
            "words": [{"word": w, "weight": wt} for w, wt in zip(words, weights)],
            "target": target,
            "source": "sentiment_model" if by_sentiment else "emotion_model",
            "base_probability": round(base, 4),
        }

    # The decision rule. p7: 7 emotion probabilities, ps: 3 sentiment probabilities.
    def _decide(self, p7, ps):
        p7 = dict(zip(self.emo_labels, p7))
        ps = dict(zip(self.sent_labels, ps))
        # Make 5 emotions from 7. Add the probabilities.
        p5 = {e: 0.0 for e in LABELS5}
        for e, p in p7.items():
            p5[MERGE[e]] += p
        # Find the top emotion of 7, the top emotion of 5, and the top negative emotion.
        top7 = max(p7, key=p7.get)
        emotion = max(p5, key=p5.get)
        top_negative = max(NEGATIVE, key=p5.get)
        # First, the emotion model decides. "rule" shows which step gave the result.
        rule = "model"
        # Surprise can be good or bad, so here the sentiment model decides.
        if top7 == "surprise":
            if ps["negative"] >= THRESHOLD:
                emotion, rule = top_negative, "surprise_resolved_negative"
            elif ps["positive"] >= THRESHOLD:
                emotion, rule = "joy", "surprise_resolved_positive"
            else:
                emotion, rule = "neutral", "surprise_resolved_neutral"
        # Check joy: if the message is negative, change joy to a negative emotion.
        if emotion == "joy" and ps["negative"] >= THRESHOLD:
            emotion, rule = top_negative, "sentiment_check"
        return {
            "emotion": emotion,
            "sentiment": EMOTION_TO_SENTIMENT[emotion],
            "emotion_scores": {e: round(p, 4) for e, p in p5.items()},
            "sentiment_scores": {s: round(p, 4) for s, p in ps.items()},
            "rule": rule,
        }
