"""Figures for the report (EDA + results). Run: .venv-bert/bin/python report/make_figures.py
Writes PNGs to report/figures/ and prints the numbers behind them."""
import sys
from pathlib import Path

import matplotlib
# Draw to files, without opening a window.
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
import pandas as pd
from sklearn.metrics import classification_report, confusion_matrix, f1_score

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))
OUT = ROOT / "report" / "figures"
OUT.mkdir(exist_ok=True)
D = ROOT / "data"

# Class names, and one fixed colour per class so all figures look the same.
EMO7 = ["anger", "disgust", "fear", "joy", "neutral", "sadness", "surprise"]
EMO5 = ["anger", "fear", "joy", "neutral", "sadness"]
COL = {"anger": "#D64545", "disgust": "#8E5A9B", "fear": "#7B61C9", "joy": "#F2A93B", "neutral": "#9AA5B1",
       "sadness": "#3C7DD9", "surprise": "#3BB3A6", "negative": "#D64545", "neutral_s": "#9AA5B1", "positive": "#4CAF6A"}
plt.rcParams.update({"font.size": 10, "axes.spines.top": False, "axes.spines.right": False, "figure.dpi": 160})


# Saves a figure as PNG and closes it.
def save(fig, name):
    fig.tight_layout()
    fig.savefig(OUT / name, bbox_inches="tight")
    plt.close(fig)
    print("saved", name)


# Load the training sets and the airline tweets without duplicates.
go = pd.read_csv(D / "train/goemotions_train.csv")
se = pd.read_csv(D / "train/semeval_train.csv")
tw = pd.read_csv(D / "Tweets.csv").drop_duplicates("tweet_id")

# 1. class distributions
fig, ax = plt.subplots(1, 3, figsize=(12, 3.4))
# Bar chart of the emotion classes for the two emotion datasets, with percentages on the bars.
for a, (df, title) in zip(ax[:2], [(go, "GoEmotions train (Reddit)"), (se, "SemEval-2018 train (tweets)")]):
    c = df["label_name"].value_counts().reindex(EMO7, fill_value=0)
    a.bar(c.index, c.values, color=[COL[e] for e in c.index])
    a.set_title(title); a.tick_params(axis="x", rotation=40)
    for i, v in enumerate(c.values):
        a.text(i, v, f"{v/c.sum():.0%}", ha="center", va="bottom", fontsize=8)
    print(title, c.to_dict())
# Third chart: sentiment classes of the airline tweets.
c = tw["airline_sentiment"].value_counts().reindex(["negative", "neutral", "positive"])
ax[2].bar(c.index, c.values, color=[COL["negative"], COL["neutral_s"], COL["positive"]])
ax[2].set_title("Airline tweets: sentiment")
for i, v in enumerate(c.values):
    ax[2].text(i, v, f"{v/c.sum():.0%}", ha="center", va="bottom", fontsize=8)
print("airline sentiment", c.to_dict(), len(tw))
ax[0].set_ylabel("count")
save(fig, "fig1_class_distribution.png")

# 2. text length (words)
lens = {"GoEmotions (Reddit)": go["text"].str.split().str.len(),
        "SemEval (tweets)": se["text"].str.split().str.len(),
        "Airline tweets": tw["text"].str.split().str.len()}
fig, a = plt.subplots(figsize=(6.5, 3.2))
# Box plot: compares the number of words in the three datasets (outliers hidden).
a.boxplot(list(lens.values()), tick_labels=list(lens.keys()), showfliers=False)
a.set_ylabel("words per text")
for k, v in lens.items():
    print(f"length {k}: median {v.median():.0f}, mean {v.mean():.1f}, 95th pct {v.quantile(.95):.0f}")
save(fig, "fig2_text_length.png")

# 3. airlines and complaint reasons
fig, ax = plt.subplots(1, 2, figsize=(12, 3.8))
# Left: stacked bars, tweets of each airline by sentiment.
ct = pd.crosstab(tw["airline"], tw["airline_sentiment"]).reindex(columns=["negative", "neutral", "positive"])
ct = ct.loc[ct.sum(1).sort_values().index]
left = np.zeros(len(ct))
for s, col in zip(ct.columns, [COL["negative"], COL["neutral_s"], COL["positive"]]):
    ax[0].barh(ct.index, ct[s], left=left, color=col, label=s); left += ct[s].values
ax[0].legend(frameon=False, fontsize=8); ax[0].set_title("Tweets per airline by sentiment"); ax[0].set_xlabel("count")
# Right: number of negative tweets for each complaint reason.
r = tw["negativereason"].value_counts().sort_values()
ax[1].barh(r.index, r.values, color="#D64545"); ax[1].set_title("Complaint reasons (negative tweets)"); ax[1].set_xlabel("count")
print("airline x sentiment\n", ct); print("reasons", r.sort_values(ascending=False).to_dict())
save(fig, "fig3_airlines_reasons.png")

# 4-5. model B on SemEval test, 5 classes (no airline rules), confusion matrix + per-class F1
from emolens_model import MERGE, EmoLens, clean
# Emotion probabilities of model B only: the airline decision rule is not used here.
m = EmoLens()
st = pd.read_csv(D / "test/semeval_test.csv")
probs = []
for i in range(0, len(st), 64):
    probs += m._probs(m.emo, m.emo_tok, [clean(t) for t in st["text"].iloc[i:i + 64]]).tolist()
# Merge 7 classes into 5 by adding probabilities, then take the largest.
pred5 = []
for p in probs:
    s = dict.fromkeys(EMO5, 0.0)
    for lab, v in zip(m.emo_labels, p):
        s[MERGE[lab]] += v
    pred5.append(max(s, key=s.get))
# The true labels are merged in the same way.
gold5 = st["label_name"].map(MERGE)
print("SemEval test 5-class macro F1 (model B):", round(f1_score(gold5, pred5, average="macro"), 3))
print(classification_report(gold5, pred5, digits=3))
cm = confusion_matrix(gold5, pred5, labels=EMO5)
# Divide each row by its total, so every cell shows the share of that true class.
cmn = cm / cm.sum(1, keepdims=True)
fig, a = plt.subplots(figsize=(4.8, 4.2))
a.imshow(cmn, cmap="Blues", vmin=0, vmax=1)
a.set_xticks(range(5), EMO5, rotation=40); a.set_yticks(range(5), EMO5)
a.set_xlabel("predicted"); a.set_ylabel("true")
for i in range(5):
    for j in range(5):
        a.text(j, i, f"{cmn[i, j]:.2f}\n({cm[i, j]})", ha="center", va="center", fontsize=7.5,
               color="white" if cmn[i, j] > .55 else "black")
a.set_title("Model B, SemEval test (5 classes)")
save(fig, "fig4_confusion_semeval.png")

# F1 score of each class separately.
f1 = f1_score(gold5, pred5, average=None, labels=EMO5)
fig, a = plt.subplots(figsize=(5.5, 3))
a.bar(EMO5, f1, color=[COL[e] for e in EMO5]); a.set_ylim(0, 1); a.set_ylabel("F1")
for i, v in enumerate(f1):
    a.text(i, v + .02, f"{v:.2f}", ha="center", fontsize=8)
a.set_title("Per-class F1, model B, SemEval test (5 classes)")
save(fig, "fig5_f1_per_class.png")

# 6. decision rule steps (numbers from the Kaggle experiments, see README section 4)
steps = ["B, 7 classes", "+ sentiment\ncheck", "5 classes,\nsurprise→neutral", "5 classes,\nsurprise resolved\n(final)"]
vals = [0.611, 0.651, 0.623, 0.687]
fig, a = plt.subplots(figsize=(6.5, 3.2))
a.bar(steps, vals, color=["#9AA5B1"] * 3 + ["#1F3864"]); a.set_ylim(0.5, 0.72); a.set_ylabel("sentiment Macro F1")
for i, v in enumerate(vals):
    a.text(i, v + .004, f"{v:.3f}", ha="center", fontsize=8)
a.set_title("Airline test: effect of each decision-rule step")
save(fig, "fig6_rule_steps.png")

# 7. topic model confusion matrix (airline test, negative tweets)
import joblib
from train_topic_model import load
tm = joblib.load(ROOT / "models/emolens-topic/topic_model.joblib")
tr, te = load("train"), load("test")
# Remove test tweets that also appear in the training set (duplicates).
te = te[~te["tweet_id"].isin(tr["tweet_id"])]
tp = tm.predict(te["x"])
T = ["baggage", "delay", "cancellation", "customer_service", "booking", "other", "flight_experience", "crew", "airport"]
print("topic test n", len(te), "macro F1", round(f1_score(te["topic"], tp, average="macro"), 3))
cm = confusion_matrix(te["topic"], tp, labels=T); cmn = cm / cm.sum(1, keepdims=True)
fig, a = plt.subplots(figsize=(6, 5.2))
a.imshow(cmn, cmap="Blues", vmin=0, vmax=1)
a.set_xticks(range(len(T)), T, rotation=50, ha="right"); a.set_yticks(range(len(T)), T)
for i in range(len(T)):
    for j in range(len(T)):
        if cm[i, j]:
            a.text(j, i, f"{cmn[i, j]:.2f}", ha="center", va="center", fontsize=7, color="white" if cmn[i, j] > .55 else "black")
a.set_xlabel("predicted"); a.set_ylabel("true"); a.set_title("Topic model, airline test (negative tweets)")
save(fig, "fig7_confusion_topic.png")

# 8-9. insights on all airline tweets (final labels)
fin = pd.read_csv(D / "predictions/tweets_with_emotion_final.csv")
neg = fin[fin["airline_sentiment"] == "negative"]
# For each complaint reason: the share of each predicted emotion.
mix = pd.crosstab(neg["negativereason"], neg["emotion"], normalize="index").reindex(columns=EMO5, fill_value=0)
mix = mix.sort_values("anger")
fig, a = plt.subplots(figsize=(8, 4))
left = np.zeros(len(mix))
for e in ["anger", "sadness", "fear", "neutral", "joy"]:
    a.barh(mix.index, mix[e], left=left, color=COL[e], label=e); left += mix[e].values
a.set_xlim(0, 1); a.set_xlabel("share of negative tweets"); a.legend(ncol=5, frameon=False, fontsize=8, loc="lower center", bbox_to_anchor=(.5, 1))
save(fig, "fig8_emotion_by_reason.png")
# For each airline: the share of tweets with a negative emotion.
share = fin.groupby("airline")["emotion"].apply(lambda e: e.isin(["anger", "fear", "sadness"]).mean()).sort_values()
fig, a = plt.subplots(figsize=(6, 3))
a.barh(share.index, share.values, color="#D64545"); a.set_xlim(0, 1); a.set_xlabel("share of tweets with a negative emotion")
for i, v in enumerate(share.values):
    a.text(v + .01, i, f"{v:.0%}", va="center", fontsize=8)
save(fig, "fig9_airline_negative_share.png")

# 0. workflow diagram (the course's data science workflow, mapped to this project)
from matplotlib.patches import FancyBboxPatch
with plt.rc_context({"font.family": "serif", "font.serif": ["Times New Roman", "Times", "DejaVu Serif"]}):
    NAVY, EDGE, TEXT, ARROW = "#1F3864", "#1F3864", "#262626", "#8C8C8C"
    steps = [("Data collection", "GoEmotions\nSemEval-2018\nAirline tweets"),
             ("Preprocessing", "Label mapping\nCleaning, duplicates\nLabel-leak fix"),
             ("EDA", "Class balance\nText length\nAirlines, reasons"),
             ("Modelling", "TF-IDF + LR baseline\nDistilBERT A / B\nSentiment, topic"),
             ("Training", "Kaggle T4 GPU\nClass weights\nBest epoch on val."),
             ("Evaluation", "Macro F1, Accuracy\nConfusion matrices\nIndirect airline test"),
             ("Application", "FastAPI backend\nMobile assistant")]
    fig, a = plt.subplots(figsize=(12, 2.4)); a.axis("off"); a.set_xlim(0, len(steps)); a.set_ylim(0, 1)
    W, X0, Y0, H, HB = .84, .08, .06, .88, .26
    # Draw one box per step (title band + details) and an arrow to the next box.
    for i, (t, d) in enumerate(steps):
        x = i + X0
        a.add_patch(FancyBboxPatch((x, Y0), W, H, boxstyle="round,pad=0,rounding_size=0.05", fc="white", ec=EDGE, lw=1.1))
        a.add_patch(FancyBboxPatch((x, Y0 + H - HB), W, HB, boxstyle="round,pad=0,rounding_size=0.05", fc=NAVY, ec=EDGE, lw=1.1))
        a.add_patch(plt.Rectangle((x + .004, Y0 + H - HB), W - .008, .06, fc=NAVY, ec="none"))   # square off the band's lower corners
        a.text(x + W / 2, Y0 + H - HB / 2, f"{i + 1}. {t}", ha="center", va="center", fontsize=9.5, fontweight="bold", color="white")
        a.text(x + W / 2, Y0 + (H - HB) / 2, d, ha="center", va="center", fontsize=8.3, color=TEXT, linespacing=1.45)
        if i < len(steps) - 1:
            a.annotate("", xy=(i + 1 + X0 - .01, Y0 + (H - HB) / 2), xytext=(x + W + .01, Y0 + (H - HB) / 2),
                       arrowprops=dict(arrowstyle="-|>", color=ARROW, lw=1.2, mutation_scale=11))
    save(fig, "fig0_workflow.png")
