# EmoLens: Emotion Detection for Airline Customer Messages

EmoLens detects the emotion of a customer message sent to an airline (**anger, sadness, fear, joy, neutral**).
It is a DistilBERT model served by a FastAPI backend and used from a React Native (Expo) mobile app.
An emotion-aware customer assistant chatbot is planned as the next step.

## Results

| Step | Airline test sentiment Macro F1 | Negative tweets called joy |
|---|---|---|
| B: DistilBERT trained on GoEmotions + SemEval-2018 (7 classes) | 0.611 | 11.3% |
| + irony check with an airline sentiment model | 0.651 | 5.2% |
| **5 classes + surprise resolved by sentiment + irony check (final)** | **0.687** | **4.4%** |

Emotion Macro F1 (7 classes): GoEmotions test 0.600 (model A, Reddit only) / 0.597 (model B);
SemEval-2018 tweet test 0.325 (A) → 0.427 (B), which shows the Reddit → Twitter domain shift.
With 5 classes, model B reaches 0.550 on SemEval tweets.

The airline tweets have no emotion labels, so the system is checked against their sentiment labels.
Removing 34 duplicated test tweets does not change the results.

## Final decision rule

1. Model B gives probabilities for 7 Ekman emotions. They are merged into 5 classes: anger + disgust → anger, neutral + surprise → neutral.
2. If the top 7-class label is surprise, the airline sentiment model decides. If P(negative) ≥ 0.3, the result is the most likely negative emotion. If P(positive) ≥ 0.3, the result is joy. Otherwise it is neutral.
3. Irony check: if the result is joy but P(negative) ≥ 0.3, the result becomes the most likely negative emotion.

The 0.3 threshold was chosen on the airline validation split. The rule is implemented in `backend/emolens_model.py`.

## Repository layout

```
notebooks/
  01_emolens_eda_baseline.ipynb     data exploration + TF-IDF / Logistic Regression baseline
  02_emolens_training_kaggle.ipynb  DistilBERT training and experiments (Kaggle, GPU T4)
backend/
  emolens_model.py                  loads both models, applies the decision rule
  main.py                           FastAPI app: /predict, /stats, /airlines, /health
  label_all_tweets.py               labels all airline tweets once (used by /stats)
  check_against_kaggle.py           checks that local results match the Kaggle results
mobile/                             Expo (React Native, TypeScript) app: Analyze screen
data/README.md                      datasets, splits and label mapping
```

Training settings: `distilbert-base-uncased`, 3 epochs, learning rate 2e-5, batch size 32, max length 64,
class-weighted cross-entropy. The best epoch is chosen by validation Macro F1.

## Run

Data and trained models are not in the repository. See `data/README.md` for where to get them.

```bash
# backend
python -m venv .venv-bert && .venv-bert/bin/pip install -r backend/requirements.txt
.venv-bert/bin/python backend/label_all_tweets.py
.venv-bert/bin/uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000   # docs: http://localhost:8000/docs

# mobile app (phone and computer on the same Wi-Fi, Expo Go installed on the phone)
cd mobile && npm install && npx expo start    # scan the QR code, or press "i" for the iOS simulator
```

## Limitations

- Obvious irony is still missed sometimes. For example, "Thanks for losing my luggage, great job" is predicted as joy.
- The airline tweets have no emotion labels, so evaluation on them is indirect, through sentiment.
- The surprise and irony rules are tuned for airline messages. On general tweets they cost a little: SemEval 5-class Macro F1 goes from 0.550 to 0.541.
