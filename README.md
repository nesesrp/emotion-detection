# EmoLens: Emotion and Sentiment Analysis of Airline Customer Tweets for Customer Support

EmoLens detects the emotion of a customer message sent to an airline (**anger, sadness, fear, joy, neutral**) and uses it
to change how a customer assistant behaves. DistilBERT models run in a FastAPI backend; the assistant is a
React Native (Expo) mobile app for a fictional airline, EmoLens Air.

## The app

One job: an airline assistant that answers according to the customer's emotion.

- **Chat**: the same problem gets a different reply in a different mood. Anger: one short apology and a hand-over to a
  human agent at once. Fear: calm, step-by-step. Sadness: empathy and the option to request compensation. Joy: a short
  thank-you. A strip over the chat shows the emotion of each message and an estimated satisfaction (1-5 stars).
  The topic model adds one-tap actions under the reply ("Track my bag", "Rebook flight", "Request refund"...).
  With demo mode on, tapping "why?" under a message shows the words behind its emotion.
- **Analyze**: one message in detail: the probability of each emotion, topic and confidence, word highlighting and a
  priority score.
- **History**: past chats with topic, first and last emotion, hand-over and estimated satisfaction; ships with 5 sample chats.
- **Settings**: name (used in greetings), reply mode (Gemini or templates), hand-over threshold, demo mode, notifications,
  model results.

Replies are written by Gemini (`gemini-3.5-flash-lite`, free tier) with an emotion- and topic-specific instruction;
without an API key, or when the call fails, fixed templates are used. Emotion, topic and priority always come from our
own models.

## Datasets

| Dataset | Used for | Train | Validation | Test | Labels |
|---|---|---|---|---|---|
| GoEmotions, Ekman version (Reddit) | emotion model | 39,555 | 4,946 | 4,968 | 7 emotions |
| SemEval-2018 Task 1 E-c, English (tweets) | emotion model | 5,716 | 729 | 2,687 | 11 emotions, mapped to 7 |
| Twitter US Airline Sentiment | sentiment model + evaluation | 10,248 | 2,196 | 2,196 | negative / neutral / positive |

Splits, label mapping and download links are in `data/README.md`.

## Models

| Model | Training data | Classes | Role |
|---|---|---|---|
| Baseline: TF-IDF + Logistic Regression | GoEmotions | 7 emotions | reference point |
| A: DistilBERT | GoEmotions | 7 emotions | first model, shows the domain shift |
| **B: DistilBERT** | GoEmotions + SemEval-2018 (45,271) | 7 emotions | **emotion model used in the app** |
| **Sentiment: DistilBERT** | airline tweets | negative / neutral / positive | **sentiment check used in the app** |

All three DistilBERT models use the same settings:
- base model `distilbert-base-uncased`, trained on Kaggle (GPU T4)
- 3 epochs, learning rate 2e-5, batch size 32 (eval 64), max length 64, weight decay 0.01, fp16, seed 42
- class-weighted cross-entropy, because the classes are imbalanced (fear and disgust are about 1.4% of GoEmotions)
- the best epoch is chosen by validation Macro F1
- @mentions and links are removed from tweets

| Model | Best epoch | Validation Macro F1 | Training time |
|---|---|---|---|
| A | 2 (0.568 → 0.598 → 0.584) | 0.598 | 307 s |
| B | 3 | 0.572 | 365 s |
| Sentiment | – | – | 90 s |

## Results

### 1. Emotion model on labelled test sets (7 classes, Macro F1)

| Model | GoEmotions test (Reddit) | SemEval-2018 test (tweets) |
|---|---|---|
| Baseline (TF-IDF + LR) | 0.551 | – |
| A: GoEmotions only | 0.600 (Accuracy 0.652) | 0.325 |
| **B: + SemEval-2018** | 0.597 | **0.427** |

Model A drops from 0.600 to 0.325 on tweets: it learned Reddit language (domain shift).
Adding SemEval tweets keeps the Reddit score and raises the tweet score.
On SemEval tweets, anger F1 goes from 0.458 (A) to 0.654 (B).

Model A per-class F1 on GoEmotions test: joy 0.816, fear 0.627, surprise 0.581, sadness 0.568, neutral 0.547, anger 0.541, disgust 0.518.

### 2. Sentiment model (airline test)

| Accuracy | Macro F1 | negative F1 | neutral F1 | positive F1 |
|---|---|---|---|---|
| 0.818 | 0.782 | 0.883 | 0.671 | 0.790 |

### 3. Five classes

Disgust and surprise do not lead to a different action for an airline, and they work poorly on tweets: SemEval F1 is 0.196 for disgust and 0.085 for surprise.
Their probabilities are merged without retraining: anger + disgust → anger, neutral + surprise → neutral.

| Macro F1 | 7 classes | 5 classes |
|---|---|---|
| GoEmotions test, model A | 0.600 | 0.669 |
| GoEmotions test, model B | 0.597 | 0.670 |
| SemEval test, model A | 0.325 | 0.441 |
| **SemEval test, model B** | 0.427 | **0.550** |

Model B per-class F1 on SemEval test (5 classes): joy 0.869, anger 0.744, sadness 0.475, fear 0.402, neutral 0.260.

Part of this gain comes from the task becoming easier with fewer classes. For that reason the 7-class results are also reported.

### 4. Full system on airline tweets (test split)

The airline tweets have no emotion labels, so each emotion is mapped to a sentiment and compared with the airline sentiment labels.
The mapping is anger, fear, sadness → negative; joy → positive; neutral → neutral.

| Step | Sentiment Macro F1 | Negative tweets called joy | Negative tweets called neutral |
|---|---|---|---|
| B, 7 classes | 0.611 | 11.3% | – |
| + sentiment check | 0.651 | 5.2% | – |
| 5 classes, surprise always neutral + sentiment check | 0.623 | 4.2% | 41.4% |
| **5 classes + surprise resolved by sentiment + sentiment check (final)** | **0.687** | **4.4%** | **22.4%** |

In the final system, negative tweets are labelled as follows:

| anger | neutral | sadness | joy | fear |
|---|---|---|---|---|
| 56% | 22% | 16% | 4% | 1% |

Removing 34 test tweets that also appear in train (Tweets.csv has duplicate rows) leaves all results unchanged.

### 5. Insights from all 14,485 airline tweets

| Airline | Share of tweets labelled anger |
|---|---|
| US Airways | 48% |
| American | 43% |
| United | 42% |
| Southwest | 31% |
| Delta | 30% |
| Virgin America | 26% |

Emotion of negative tweets by complaint reason:

| Complaint reason | anger | sadness | Tweets |
|---|---|---|---|
| Flight Attendant Complaints | 63% | 13% | 475 |
| Customer Service Issue | 61% | 16% | 2,885 |
| Late Flight | 56% | 18% | 1,650 |
| Cancelled Flight | 54% | 24% | 829 |
| Lost Luggage | 49% | 20% | 719 |
| Damaged Luggage | 44% | 29% | 73 |

Complaints about people (flight attendants, customer service) carry the most anger. Luggage and cancellation problems carry the most sadness.

### 6. Complaint topic model

TF-IDF (words 1-2 + characters 3-5) and Logistic Regression (balanced class weights, C = 0.5), trained on the
`negativereason` of negative airline tweets, 9 topics, each mapped to a department (baggage → Baggage Services, ...).
Test (n = 1,357): Accuracy 0.630, Macro F1 0.585. F1: baggage 0.755, delay 0.735, cancellation 0.719,
customer service 0.697, booking 0.517, other 0.503, flight experience 0.493, crew 0.448, airport 0.394.

The dataset text has an artifact: "cancel" and "late" were replaced by the labels "Cancelled Flight" and "Late Flight"
("Cancelled Flightled", "Late Flightr") in 1,471 tweets, which leaks the label into the text. `undo_artifact` restores
the words before the topic model is trained.

## Final decision rule

1. Model B gives probabilities for 7 Ekman emotions. They are merged into 5 classes: anger + disgust → anger, neutral + surprise → neutral.
2. If the top 7-class label is surprise, the airline sentiment model decides. If P(negative) ≥ 0.3, the result is the most likely negative emotion. If P(positive) ≥ 0.3, the result is joy. Otherwise it is neutral.
3. Sentiment check: if the result is joy but P(negative) ≥ 0.3, the result becomes the most likely negative emotion.

The 0.3 threshold was chosen on the airline validation split. The rule is implemented in `backend/emolens_model.py`.

### In the app

- **Hand-over**: the chat goes to a human agent at the first angry message (1-5 in settings) when the anger is certain:
  found by the emotion model itself, or decided by the sentiment model with P(negative) ≥ 0.6. A plain question such as
  "Where is my bag?" gets anger from the surprise rule with P(negative) 0.31 and is not handed over.
- **Topic of a conversation**: the most confident specific topic over the customer's messages.
- **Explanation**: occlusion. Each word is removed in turn and the drop in the probability behind the decision is its
  weight (emotion model, or sentiment model when that one decided).
- **Priority score** (rule-based, there is no urgency label in the data): 100 × (0.6 × negativity + 0.4 × topic urgency),
  negativity = max(emotion model anger + fear + sadness, sentiment model P(negative)). High ≥ 70, medium ≥ 40.
- **Estimated satisfaction**: valence of the first and last customer message (anger, fear, sadness −1, neutral 0, joy +1);
  score = clamp(3 + 2 × last + sign(last − first), 1, 5).

## Repository layout

```
notebooks/
  01_emolens_eda_baseline.ipynb     data exploration + TF-IDF / Logistic Regression baseline
  02_emolens_training_kaggle.ipynb  DistilBERT training and experiments (Kaggle, GPU T4)
backend/
  main.py                           FastAPI app: /chat, /predict, /health
  emolens_model.py                  loads both models, applies the decision rule, word-level explanation
  chatbot.py                        emotion-specific replies (Gemini or templates), actions, hand-over note
  topics.py, train_topic_model.py   complaint topic model and its training
  priority.py                       priority score
  scripts/label_all_tweets.py       labels all airline tweets once
  scripts/emotion_by_complaint.py   emotion by complaint reason and by airline (section 5)
  scripts/check_against_kaggle.py   checks that local results match the Kaggle results
mobile/                             Expo (React Native, TypeScript) app: Chat, Analyze, History, Settings
data/README.md                      datasets, splits and label mapping
```

## Run

Data and trained models are not in the repository. See `data/README.md` for where to get them.

```bash
# backend
python -m venv .venv-bert && .venv-bert/bin/pip install -r backend/requirements.txt
cp backend/.env.example backend/.env    # optional: add a Gemini API key; without it the assistant uses templates
.venv-bert/bin/python backend/train_topic_model.py
.venv-bert/bin/uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000   # docs: http://localhost:8000/docs

# mobile app (phone and computer on the same Wi-Fi, Expo Go installed on the phone)
cd mobile && npm install && npx expo start    # scan the QR code, or press "i" for the iOS simulator
```

## Limitations

- The airline tweets have no emotion labels, so evaluation on them is indirect, through sentiment.
- The surprise and sentiment check rules are tuned for airline messages. On general tweets they cost a little: SemEval 5-class Macro F1 goes from 0.550 to 0.541.
- The emotion model relies on explicit emotion words. Without them it is less reliable, e.g. "on hold for two hours and
  you hung up on me. Again." is labelled sadness, and irony ("Great, another 5 hour delay, thanks!") is read as joy.
- Mixed feelings are hard to see: the model tends to give one emotion a high probability.
- The priority weights and the hand-over threshold are design choices, not learned from data.
- EmoLens Air is fictional: action buttons only confirm a request, there is no booking system behind them.
