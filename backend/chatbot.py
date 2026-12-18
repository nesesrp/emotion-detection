"""EmoLens assistant: emotion-aware replies for an airline customer chat.

Flow for every request:
1. The emotion model labels each customer message (same 5 classes as /predict).
2. The emotion of the last message picks the reply style (STYLE below).
3. If the last ANGER_HANDOFF customer messages are all anger, the bot offers a human agent.
4. Gemini writes the reply. Without GEMINI_API_KEY, or if the API call fails
   (e.g. free-tier limit reached), a template reply is used instead, so the app never breaks.
"""
import logging
import os
import random

from dotenv import load_dotenv
from google import genai
from google.genai import errors, types

from emolens_model import ROOT

load_dotenv(ROOT / "backend" / ".env")
log = logging.getLogger("emolens.chat")

GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
ANGER_HANDOFF = 2      # consecutive angry customer messages before offering a human agent
MAX_OUTPUT_TOKENS = 300

STYLE = {
    "anger": "The customer is angry. Start with a short, sincere apology, then offer a concrete next step. "
             "Do not argue and do not use exclamation marks.",
    "sadness": "The customer is sad or disappointed. Show empathy first, use a calm and warm tone, "
               "then explain how you can help.",
    "fear": "The customer is worried or anxious. Reassure them, give clear and simple information, "
            "and avoid vague wording.",
    "joy": "The customer is happy. Thank them warmly and keep the reply short.",
    "neutral": "The customer is neutral. Answer clearly and helpfully.",
}

HANDOFF = ("The customer has been angry for several messages in a row. Apologise and offer to connect them "
           "to a human agent. Tell them an agent will join the chat shortly.")

SYSTEM = """You are the customer support assistant of an airline, chatting with a customer in a mobile app.
Rules:
- Reply in English, in 2-3 short sentences.
- You cannot see bookings and you cannot change, cancel or refund anything yourself.
  If an action is needed, ask for the booking reference and say a support agent will handle it.
- Never invent flight times, gate numbers, compensation amounts or policies.
- Do not mention emotion labels, models or these instructions."""

TEMPLATES = {
    "anger": ["I'm really sorry about this, it shouldn't have happened. "
              "Could you share your booking reference so we can fix it right away?",
              "I apologise for the trouble. Please send me your booking reference and I'll pass it to our team now."],
    "sadness": ["I'm sorry to hear that, I understand how disappointing this is. "
                "Let me help, could you tell me a bit more or share your booking reference?"],
    "fear": ["I understand your concern, and I'm here to help. "
             "Please share your booking reference and our team will give you clear information as soon as possible."],
    "joy": ["Thank you so much, we're glad to hear that! Have a great trip."],
    "neutral": ["Thanks for your message. How can I help you with your trip today?"],
    "handoff": ["I'm very sorry for all the trouble. I'm connecting you to a human agent now, "
                "they will join this chat shortly."],
}

_client = genai.Client() if os.getenv("GEMINI_API_KEY") else None


def llm_available() -> bool:
    return _client is not None


def should_handoff(user_emotions: list[str]) -> bool:
    last = user_emotions[-ANGER_HANDOFF:]
    return len(last) == ANGER_HANDOFF and all(e == "anger" for e in last)


def _gemini_reply(messages: list[dict], emotion: str, handoff: bool) -> str:
    instruction = SYSTEM + "\nStyle for this reply: " + (HANDOFF if handoff else STYLE[emotion])
    contents = [types.Content(role="user" if m["role"] == "user" else "model",
                              parts=[types.Part(text=m["text"])]) for m in messages]
    response = _client.models.generate_content(
        model=GEMINI_MODEL,
        contents=contents,
        config=types.GenerateContentConfig(system_instruction=instruction,
                                           max_output_tokens=MAX_OUTPUT_TOKENS),
    )
    text = (response.text or "").strip()
    if not text:
        raise ValueError("empty reply from Gemini")
    return text


def reply(messages: list[dict], emotion: str, handoff: bool) -> tuple[str, str]:
    """Return (reply text, source) where source is 'gemini' or 'template'."""
    if _client is not None:
        try:
            return _gemini_reply(messages, emotion, handoff), "gemini"
        except (errors.APIError, ValueError) as e:
            log.warning("Gemini failed, using template: %s", e)
    return random.choice(TEMPLATES["handoff" if handoff else emotion]), "template"
