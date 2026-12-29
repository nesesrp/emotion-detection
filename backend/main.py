"""EmoLens API: the backend of the emotion-aware airline assistant.

- POST /chat     the assistant's reply, the customer's emotion and topic, one-tap actions, handover to a human agent
- POST /predict  one message: emotion probabilities, topic, word-level explanation, priority score
- GET  /health   server and LLM status

Run:  .venv-bert/bin/uvicorn main:app --app-dir backend --host 0.0.0.0 --port 8000 --reload
Docs: http://localhost:8000/docs
"""
from typing import Literal, Optional

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

import chatbot
import priority
import topics
from emolens_model import EmoLens

# Create the web server. CORS allows the app to call it from another address (open to all, fine for a demo).
app = FastAPI(title="EmoLens API", version="1.0")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

# Load the emotion and sentiment models once, when the server starts.
model = EmoLens()


# Input of /predict. Pydantic checks it: empty or too long texts are rejected automatically.
class PredictIn(BaseModel):
    text: str = Field(..., min_length=1, max_length=1000, examples=["My flight got cancelled again!"])
    explain: bool = True  # word importance (occlusion); see EmoLens.explain


# Output of /predict: everything the Analyze screen shows.
class PredictOut(BaseModel):
    text: str
    emotion: str
    sentiment: str
    emotion_scores: dict[str, float]
    sentiment_scores: dict[str, float]
    rule: str
    topic: Optional[dict]
    explanation: Optional[dict] = None
    priority: dict


# Is the server running, and is Gemini available? Used in the Settings screen.
@app.get("/health")
def health():
    return {"status": "ok", "llm": chatbot.GEMINI_MODEL if chatbot.llm_available() else None}


# Analyses one message: emotion + sentiment, word explanation, topic, priority score.
@app.post("/predict", response_model=PredictOut)
def predict(body: PredictIn):
    text = body.text.strip()
    if not text:
        raise HTTPException(422, "text is empty")
    pred = model.predict(text)
    explanation = model.explain(text, pred) if body.explain else None
    topic = topics.predict_topic(text, pred["sentiment"])
    return {"text": text, **pred, "topic": topic, "explanation": explanation, "priority": priority.priority(pred, topic)}


# One message of the conversation; the role says who wrote it.
class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(..., min_length=1, max_length=1000)


# The human agent (simulated in the demo) who took over the chat.
class AgentIn(BaseModel):
    name: str = Field(..., min_length=1, max_length=60)
    department: str = Field(..., min_length=1, max_length=60)


# Input of /chat: the app sends the whole conversation every time, the server stores nothing.
class ChatIn(BaseModel):
    messages: list[ChatMessage] = Field(..., min_length=1, max_length=30, examples=[[
        {"role": "user", "text": "My bag did not arrive and nobody is answering!"}]])
    handoff_after: int = Field(chatbot.ANGER_HANDOFF, ge=1, le=5, description="angry messages in a row before handover")
    use_llm: bool = Field(True, description="False: always use template replies")
    agent: Optional[AgentIn] = Field(None, description="set after a handover: a human agent answers instead of the bot")
    customer_name: Optional[str] = Field(None, max_length=80, description="from the passenger's profile, optional")


# Output of /chat: the reply and everything the chat screen needs.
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
    actions: list[str]


def conversation_topic(user_topics: list[Optional[dict]]) -> Optional[dict]:
    """Topic of the conversation: the most confident specific topic over the customer's messages, so a side remark
    ("my booking reference is X", "nobody answers") does not overwrite the real problem. Falls back to the last
    message's topic."""
    specific = [t for t in user_topics if t and t["topic"] != "other"]
    return max(specific, key=lambda t: t["confidence"]) if specific else user_topics[-1]


# Main endpoint of the assistant: detect emotion and topic, decide on a handover, write the reply.
@app.post("/chat", response_model=ChatOut)
def chat(body: ChatIn):
    messages = [{"role": m.role, "text": m.text.strip()} for m in body.messages]
    if messages[-1]["role"] != "user" or not messages[-1]["text"]:
        raise HTTPException(422, "last message must be a non-empty user message")
    # Only the customer's messages are analysed, not the bot's replies.
    user_texts = [m["text"] for m in messages if m["role"] == "user"]
    predictions = model.predict_batch(user_texts)
    user_emotions = [p["emotion"] for p in predictions]
    user_topics = topics.predict_topics(user_texts, [p["sentiment"] for p in predictions])
    # The reply style follows the emotion of the last message.
    last = predictions[-1]
    topic = conversation_topic(user_topics)
    agent = body.agent.model_dump() if body.agent else None
    # Once a human agent has the chat, there is no second handover.
    handoff = agent is None and chatbot.should_handoff(predictions, body.handoff_after)
    name = (body.customer_name or "").strip() or None
    # Write the reply; source says whether Gemini or a template wrote it.
    text, source = chatbot.reply(messages, last["emotion"], topic, handoff, body.use_llm, agent, name)
    # Only when the chat is handed over: a short note for the human agent.
    summary = chatbot.agent_summary(messages, user_emotions, topic, body.use_llm, name) if handoff else None
    return {"reply": text, "source": source, "emotion": last["emotion"], "sentiment": last["sentiment"],
            "emotion_scores": last["emotion_scores"], "rule": last["rule"], "topic": topic, "handoff": handoff,
            "agent_summary": summary, "user_emotions": user_emotions,
            "actions": chatbot.actions_for(last["emotion"], topic, handoff or agent is not None)}
