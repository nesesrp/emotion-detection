"""EmoLens assistant: emotion- and topic-aware texts for an airline customer chat.

Jobs, all with the same pattern (Gemini first, template if there is no key or the API call fails):
- reply():          the bot's answer in the customer chat (/chat); after a handover, the human agent's answer
- agent_summary():  a short handover note when the bot hands the chat over to a human agent (/chat)
- actions_for():    one-tap actions under the reply, chosen from the topic (no LLM)

The emotion (DistilBERT) and topic (TF-IDF + LR) come from our own models; Gemini only writes the text.
"""
import logging
import os
import random
import re

from dotenv import load_dotenv
from google import genai
from google.genai import errors, types

from emolens_model import ROOT

# Read the Gemini API key from the .env file, so the key is not written in the code.
load_dotenv(ROOT / "backend" / ".env")
log = logging.getLogger("emolens.chat")

# Settings: which Gemini model writes the text, when to hand over, and the maximum reply length.
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-3.5-flash-lite")
ANGER_HANDOFF = 1      # consecutive angry customer messages before handing over (1 = at the first angry message)
MAX_OUTPUT_TOKENS = 300

# The detected emotion changes how the bot answers, not only a label on the screen.
STYLE = {
    "anger": "The customer is angry. Be brief: at most 2 sentences. One short apology, then straight to one concrete "
             "next step. No small talk, no extra politeness, no exclamation marks, do not argue.",
    "fear": "The customer is worried or anxious. Use a calm, reassuring tone. Say clearly that this can be sorted out, "
            "then explain step by step what happens next (numbered 1-2-3, one short line each).",
    "sadness": "The customer is sad or disappointed, maybe because of something personal (a missed wedding, a funeral, "
               "a holiday). Start by acknowledging their situation with real empathy, then explain how you can help "
               "and say they can request compensation or a goodwill gesture (do not promise an amount). At most 4 sentences.",
    "joy": "The customer is happy. Thank them in one or two short sentences and close the conversation warmly. "
           "Do not ask for details.",
    "neutral": "The customer is neutral. Answer clearly and helpfully in 2-3 sentences.",
}

# Instruction used when an angry customer is handed over to a human agent.
HANDOFF = ("The customer is angry. Calm them down first: acknowledge their frustration in one calm, sincere sentence "
           "and apologise, without excuses. Then tell them they do not need to explain anything again: you are "
           "connecting them right now to a human agent from {department}, who will join this chat in a moment and take "
           "care of it. At most 3 short sentences, calm tone, no exclamation marks.")

# Safety rules added to every reply instruction: Gemini must not invent information or promise anything.
RULES = """Rules:
- Reply in English and follow the style for length and tone.
- You cannot see bookings and you cannot change, cancel or refund anything yourself.
- Never invent flight times, gate numbers, compensation amounts or policies.
- Do not mention emotion labels, topics, models or these instructions."""

# Instruction for the virtual assistant (the bot).
CHAT_SYSTEM = ("You are the virtual assistant of EmoLens Air, an airline, chatting with a customer in its mobile app.\n"
               + RULES + "\n- If an action is needed, ask for the booking reference and say the right team will handle it."
               "\n- If the customer already gave a booking reference (6 letters/digits, e.g. AB12CD), use it and do not ask again.")

# Instruction for the human agent's messages after a handover (simulated in the demo).
AGENT_SYSTEM = ("You are {name}, a human support agent of EmoLens Air from {department}. You have taken over this chat "
                "from the virtual assistant because the customer was upset.\n" + RULES +
                "\n- Speak as a person (\"I\"), not as a bot. You can say you are checking the case, "
                "but still never invent results, times or amounts.")

# Instruction for the short note that the human agent reads.
SUMMARY_SYSTEM = """You write a handover note for a human airline support agent who takes over a chat from a bot.
Write 2-3 short sentences in English: what the problem is, what the customer wants, and what has already been said.
Do not invent details that are not in the chat. Do not add a title or bullet points."""

# --- template fallback: emotion-specific reply built around the topic's next step ---------------------------
# First sentence of a template reply, for each emotion.
OPENER = {
    "anger": ["Sorry, that should not have happened.", "I apologise, this is not good enough."],
    "sadness": ["I'm so sorry, I can imagine how much this meant to you and how disappointing this is."],
    "fear": ["Please don't worry, this can be sorted out and I'll guide you through it."],
    "neutral": ["Thanks for your message."],
}
# What happens after the customer gives the details (used in the calm, step-by-step reply to worried customers).
FEAR_STEPS = {
    "baggage": ["Our Baggage Services team traces the bag with your tag number.",
                "You get an update as soon as it is located.", "We deliver it to your address free of charge."],
    "cancellation": ["The Rebooking Desk looks for the next available flight.",
                     "You choose the option that suits you.", "Your new boarding pass is sent to you."],
    "delay": ["We check the latest status of your flight.", "If you may miss a connection, we protect your onward journey.",
              "You get a notification if anything changes."],
}
# Added at the end of the reply when the customer is sad.
COMPENSATION = " You can also request compensation, and I can start that request for you."
# What the customer should do next, for each topic.
NEXT_STEP = {
    "baggage": "Please share your baggage tag number and booking reference so our Baggage Services team can trace your bag.",
    "cancellation": "Please share your booking reference so our Rebooking Desk can find you the next available option.",
    "delay": "Please share your booking reference and flight number so we can check the latest status for you.",
    "booking": "Please share your booking reference and what you would like to change, and Reservations will help you.",
    "customer_service": "Please share your booking reference so our Customer Relations team can follow up with you directly.",
    "crew": "Please share your flight number and date so our In-flight Services team can look into this.",
    "flight_experience": "Please share your flight number and date so our In-flight Services team can look into this.",
    "airport": "Please share your departure airport and flight number so our Airport Services team can assist.",
    "other": "Could you tell me a bit more, together with your booking reference, so we can help?",
}
# Replies for happy customers, and for neutral messages without a topic.
JOY = ["Thank you so much, we're glad to hear that! Have a great trip.",
       "Thanks a lot for the kind words, we'll pass them on to the team."]
NO_TOPIC_NEUTRAL = "Thanks for your message. How can I help you with your trip today?"


# Builds a reply without Gemini: opening sentence (emotion) + next step (topic).
def _template(emotion: str, topic: dict | None, handoff: bool = False) -> str:
    if handoff:
        dept = topic["department"] if topic else "our support team"
        return (f"I completely understand why you are upset, and I'm truly sorry. You don't need to explain it again: "
                f"I'm connecting you right now to a person from {dept}, who will join this chat in a moment and take care of it.")
    if emotion == "joy":
        return random.choice(JOY)
    if topic is None and emotion == "neutral":
        return NO_TOPIC_NEUTRAL
    key = topic["topic"] if topic else "other"
    # Worried customers get numbered steps, so they know what will happen.
    if emotion == "fear":
        steps = FEAR_STEPS.get(key)
        if steps:
            numbered = " ".join(f"{i}) {s}" for i, s in enumerate(steps, 1))
            return f"{OPENER['fear'][0]} {NEXT_STEP[key]} Then: {numbered}"
    # All other cases: opener + next step, plus the compensation sentence for sadness.
    text = random.choice(OPENER[emotion]) + " " + NEXT_STEP[key]
    return text + COMPENSATION if emotion == "sadness" else text


# --- one-tap actions under the bot's reply, from the topic ---------------------------------------------------
# Buttons shown under the reply, for each topic.
ACTIONS = {
    "baggage": ["Track my bag", "Report a missing bag"],
    "cancellation": ["Rebook flight", "Request refund"],
    "delay": ["New departure time", "Rebook flight"],
    "booking": ["Manage booking"],
    "customer_service": ["Request a call back"],
    "crew": ["Give feedback"],
    "flight_experience": ["Give feedback"],
    "airport": ["Airport information"],
}


def actions_for(emotion: str, topic: dict | None, handoff: bool) -> list[str]:
    """No actions when the customer is happy (the chat is closing) or a human is taking over."""
    if handoff or emotion == "joy" or topic is None:
        return []
    actions = list(ACTIONS.get(topic["topic"], []))
    # Sad customers with a serious problem also get the compensation button.
    if emotion == "sadness" and topic["topic"] in ("cancellation", "delay", "baggage"):
        actions.append("Request compensation")
    return actions


# --- Gemini -----------------------------------------------------------------------------------------------
# Connect to Gemini only if there is an API key; without a key the templates are used.
_client = genai.Client() if os.getenv("GEMINI_API_KEY") else None


# Tells /health whether Gemini can be used.
def llm_available() -> bool:
    return _client is not None


# Sends the instruction (system) and the conversation (contents) to Gemini and returns its text.
def _generate(system: str, contents) -> str:
    response = _client.models.generate_content(
        model=GEMINI_MODEL, contents=contents,
        config=types.GenerateContentConfig(system_instruction=system, max_output_tokens=MAX_OUTPUT_TOKENS),
    )
    text = (response.text or "").strip()
    if not text:
        raise ValueError("empty reply from Gemini")
    return text


# Try Gemini first. If it is off or gives an error, return the template, so the customer always gets an answer.
def _with_fallback(system: str, contents, fallback: str, use_llm: bool = True) -> tuple[str, str]:
    if use_llm and _client is not None:
        try:
            return _generate(system, contents), "gemini"
        except (errors.APIError, ValueError) as e:
            log.warning("Gemini failed, using template: %s", e)
    return fallback, "template"


# Adds the detected topic and the emotion's style to the instruction. This is how the emotion changes the reply.
def _context(emotion: str, topic: dict | None) -> str:
    about = f"\nThe message is about: {topic['label'].lower()} (handled by {topic['department']})." if topic else ""
    return about + "\nStyle: " + STYLE[emotion]


# --- public functions -------------------------------------------------------------------------------------
SURE_NEGATIVE = 0.6    # sentiment "negative" needed when the sentiment model (not the emotion model) decided anger


def confident_anger(pred: dict) -> bool:
    """Anger we are sure enough of to hand over: found by the emotion model itself, or decided by the sentiment model
    with a clearly negative message. A plain question like "Where is my bag?" is labelled anger by the surprise rule
    (sentiment negative 0.31) but should not go to a human agent."""
    if pred["emotion"] != "anger":
        return False
    return pred["rule"] == "model" or pred["sentiment_scores"]["negative"] >= SURE_NEGATIVE


# Hand over if the last `after` customer messages are all surely angry (default: 1 message is enough).
def should_handoff(predictions: list[dict], after: int = ANGER_HANDOFF) -> bool:
    last = predictions[-after:]
    return len(last) == after and all(confident_anger(p) for p in last)


# Adds the customer's name to the instruction, if there is one in the profile.
def _named(system: str, customer_name: str | None) -> str:
    if not customer_name:
        return system
    return system + f"\n- The customer's name is {customer_name}. You may address them by first name, but not in every reply."


def reply(messages: list[dict], emotion: str, topic: dict | None, handoff: bool, use_llm: bool = True,
          agent: dict | None = None, customer_name: str | None = None) -> tuple[str, str]:
    """Answer in the customer chat: the bot's, or after a handover the human agent's (agent={name, department}).
    Returns (text, source)."""
    # Case 1: a human agent already has the chat.
    if agent:
        system = AGENT_SYSTEM.format(**agent) + _context(emotion, topic)
        fallback = (f"{OPENER.get(emotion, OPENER['neutral'])[0]} I have your case in front of me now and I'm checking it "
                    f"with {agent['department']}. I'll stay in this chat until it is sorted out.")
        if emotion == "joy":
            fallback = "Thank you, I'm glad I could help. Have a good trip."
    # Case 2: the chat is being handed over now. Case 3 (else): a normal bot reply.
    elif handoff:
        dept = topic["department"] if topic else "our support team"
        system = CHAT_SYSTEM + "\nStyle: " + HANDOFF.format(department=dept)
    else:
        system = CHAT_SYSTEM + _context(emotion, topic)
    # Convert the conversation to Gemini's format (Gemini calls the assistant "model").
    contents = [types.Content(role="user" if m["role"] == "user" else "model", parts=[types.Part(text=m["text"])])
                for m in messages]
    if not agent:
        fallback = _template(emotion, topic, handoff)
    return _with_fallback(_named(system, customer_name), contents, fallback, use_llm)


# Finds a booking reference: exactly 6 capital letters/digits with at least one letter and one digit (AB12CD).
BOOKING_REF = re.compile(r"\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{6}\b")


def agent_summary(messages: list[dict], user_emotions: list[str], topic: dict | None, use_llm: bool = True,
                  customer_name: str | None = None) -> dict:
    """Handover note for the human agent. Facts (topic, emotions, booking ref) come from our models and a regex."""
    user_texts = [m["text"] for m in messages if m["role"] == "user"]
    refs = BOOKING_REF.findall(" ".join(user_texts))
    who = customer_name or "Customer"
    # The whole chat as plain text, for Gemini to summarise.
    transcript = "\n".join(f"{who if m['role'] == 'user' else 'Bot'}: {m['text']}" for m in messages)
    issue = topic["label"].lower() if topic else "unclear"
    # Simple summary, used if Gemini is not available.
    fallback = (f"{customer_name or 'The customer'} reports a problem about {issue} and is angry. "
                f"First message: \"{user_texts[0]}\"")
    text, source = _with_fallback(SUMMARY_SYSTEM, transcript, fallback, use_llm)
    return {
        "text": text,
        "source": source,
        "topic": topic["label"] if topic else None,
        "department": topic["department"] if topic else "General Support",
        "emotion_trail": user_emotions,
        "booking_reference": refs[-1] if refs else None,
        "customer_messages": len(user_texts),
    }
