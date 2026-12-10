# EmoLens: Data

## Folder structure

```
data/
├── EmoLens_dataset_ekman.csv     original GoEmotions (Ekman) file, all splits in one file
├── Tweets.csv                    original Twitter US Airline Sentiment file
├── train/
│   ├── goemotions_train.csv      39,555 Reddit comments
│   └── semeval_train.csv          5,716 tweets
├── validation/
│   ├── goemotions_validation.csv  4,946 Reddit comments
│   └── semeval_validation.csv       729 tweets
├── test/
│   ├── goemotions_test.csv        4,968 Reddit comments
│   └── semeval_test.csv           2,687 tweets
└── predictions/
    ├── tweets_with_emotion_distilbert.csv          airline tweets + emotion, model A
    ├── tweets_with_emotion_distilbert_semeval.csv  airline tweets + emotion, model B
    └── tweets_with_emotion_final.csv               airline tweets + final 5-class emotion (used by /stats)
```

## Datasets

| Dataset | Role | Size | Labels |
|---|---|---|---|
| GoEmotions, Ekman version (Google) | train / validation / test | 49,469 Reddit comments | 7 emotions |
| SemEval-2018 Task 1 E-c, English | train / validation / test | 9,132 tweets (after mapping) | 11 emotions, mapped to 7 |
| Twitter US Airline Sentiment | apply the model (no emotion labels) | 14,640 tweets | sentiment + complaint reason |

- **Train:** used to fit the model.
- **Validation:** used to pick the best epoch (Macro F1 after each epoch).
- **Test:** used once at the end for the final results.
- **Airline tweets** are not in any split: they have no emotion labels. The model is applied to them, and their sentiment labels are used as an indirect check.

GoEmotions splits are the official ones. SemEval splits are the official train / dev / test.

## SemEval-2018 → Ekman mapping

- anger → anger, disgust → disgust, fear → fear, surprise → surprise
- joy, love, optimism → joy
- sadness, pessimism → sadness
- No emotion at all (and no anticipation / trust) → neutral
- More than one emotion: the dominant negative one is kept, in this order: anger > disgust > sadness > fear > surprise
- Positive and negative at the same time (e.g. joy + anger): dropped as ambiguous
- Tweets with only anticipation / trust: dropped (no Ekman class)

Kept: train 6,838 → 5,716 · validation 886 → 729 · test 3,259 → 2,687.
The `semeval_*.csv` files also keep the original 11 labels (0/1) next to `label_name`.

## Cleaning
@mentions and links are removed from tweets (SemEval and airline). They carry no emotion.

## Models (`../models/`)
- `emolens-distilbert/`: model A, trained on GoEmotions only
- `emolens-distilbert-semeval/`: model B, trained on GoEmotions + SemEval (used in the app)
- `emolens-sentiment-airline/`: airline sentiment model (used for the surprise and sentiment check rules)

## Airline splits (for the sentiment check model)
- `train/airline_train.csv` 10,248 · `validation/airline_validation.csv` 2,196 · `test/airline_test.csv` 2,196 (from Tweets.csv, stratified by airline_sentiment, seed 42)
- Model: `../models/emolens-sentiment-airline/` (DistilBERT, 3 classes negative/neutral/positive; test Macro F1 0.782, Accuracy 0.818)
- Tweets.csv has duplicate rows, so 34 test tweets also appear in train; removing them leaves the results unchanged.

## Not in this repository
The CSV files and the trained models are not committed (dataset licences and file size).
- GoEmotions: https://github.com/google-research/google-research/tree/master/goemotions
- SemEval-2018 Task 1: https://huggingface.co/datasets/SemEvalWorkshop/sem_eval_2018_task_1
- Twitter US Airline Sentiment: https://www.kaggle.com/datasets/crowdflower/twitter-airline-sentiment
- Models: train them with `notebooks/02_emolens_training_kaggle.ipynb` and put the saved folders in `models/`.
