import Constants from "expo-constants";

// In development the phone reaches the backend on the same computer that runs Expo:
// take that computer's address from Expo and use the backend port (8000).
const host = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
export const API_URL = `http://${host}:8000`;

// The 5 emotion classes, and one probability for each of them.
export type Emotion = "anger" | "fear" | "joy" | "neutral" | "sadness";
export type Scores = Record<Emotion, number>;

// Complaint topic predicted by the topic model, and its department.
export type Topic = {
  topic: string;
  confidence: number;
  label: string;
  emoji: string;
  department: string;
};

// Word importance by occlusion: weight > 0 means the word supports the decision.
export type Explanation = {
  words: { word: string; weight: number }[];
  target: string;
  source: "emotion_model" | "sentiment_model";
  base_probability: number;
};

// Answer of POST /predict (same fields as PredictOut in backend/main.py).
export type Prediction = {
  text: string;
  emotion: Emotion;
  sentiment: "negative" | "neutral" | "positive";
  emotion_scores: Scores;
  sentiment_scores: Record<string, number>;
  rule: string;
  topic: Topic | null;
  explanation?: Explanation | null;
  priority?: Priority;
};

// Rule-based urgency (0-100): 0.6 x negativity + 0.4 x topic urgency (see backend/priority.py).
export type Priority = {
  score: number;
  level: "high" | "medium" | "low";
  negativity: number;
  negativity_source: "emotion_model" | "sentiment_model";
  topic_urgency: number;
};

// Sends a request to the backend and returns the JSON answer; throws an error if the server reports a problem.
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, init);
  if (!res.ok) throw new Error(`Server error ${res.status}`);
  return res.json();
}

// Prepares a POST request with a JSON body.
const post = (body: unknown): RequestInit => ({
  method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
});

// Emotion, topic and word-level explanation of one message.
export const predict = (text: string) => request<Prediction>("/predict", post({ text, explain: true }));

// One message of the conversation that is sent to the backend.
export type ChatMessage = { role: "user" | "assistant"; text: string };

// Handover note, filled when the bot hands the chat over to a human agent.
export type AgentSummary = {
  text: string;
  source: "gemini" | "template";
  topic: string | null;
  department: string;
  emotion_trail: Emotion[];
  booking_reference: string | null;
  customer_messages: number;
};

// Answer of POST /chat (same fields as ChatOut in backend/main.py).
export type ChatReply = {
  reply: string;
  source: "gemini" | "template";
  emotion: Emotion;
  sentiment: "negative" | "neutral" | "positive";
  emotion_scores: Scores;
  rule: string;
  topic: Topic | null;
  handoff: boolean;
  agent_summary: AgentSummary | null;
  user_emotions: Emotion[];
  actions: string[];
};

// Send the whole conversation, get the reply, the emotion of the last message and one-tap actions.
// After a handover, `agent` makes the reply come from the human agent instead of the bot.
export const chat = (
  messages: ChatMessage[],
  opts: { handoffAfter: number; useLlm: boolean; agent?: { name: string; department: string }; customerName?: string },
) => request<ChatReply>("/chat", post({
  messages, handoff_after: opts.handoffAfter, use_llm: opts.useLlm, agent: opts.agent,
  customer_name: opts.customerName || undefined,
}));

// Server status, shown in the Settings screen; llm is null when Gemini is not available.
export type Health = { status: string; llm: string | null };

export const getHealth = () => request<Health>("/health");
