import Constants from "expo-constants";

// In development the phone reaches the backend on the same computer that runs Expo:
// take that computer's address from Expo and use the backend port (8000).
const host = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
export const API_URL = `http://${host}:8000`;

export type Emotion = "anger" | "fear" | "joy" | "neutral" | "sadness";
export type Scores = Record<Emotion, number>;

export type Topic = {
  topic: string;
  confidence: number;
  label: string;
  emoji: string;
  department: string;
};

export type Prediction = {
  text: string;
  emotion: Emotion;
  sentiment: "negative" | "neutral" | "positive";
  emotion_scores: Scores;
  sentiment_scores: Record<string, number>;
  rule: string;
  topic: Topic | null;
};

export type Stats = {
  airline: string;
  tweets: number;
  emotions: Scores;
  negative_tweet_emotions: Scores;
  top_complaints: { reason: string; count: number; emotions: Scores }[];
  by_airline: Record<string, Scores> | null;
};

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, init);
  if (!res.ok) throw new Error(`Server error ${res.status}`);
  return res.json();
}

export const predict = (text: string) =>
  request<Prediction>("/predict", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });

export const getAirlines = () => request<string[]>("/airlines");

export const getStats = (airline?: string) =>
  request<Stats>(airline ? `/stats?airline=${encodeURIComponent(airline)}` : "/stats");

export type ChatMessage = { role: "user" | "assistant"; text: string };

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
};

// Handover note for the human agent, filled when the bot hands the chat over.
export type AgentSummary = {
  text: string;
  source: "gemini" | "template";
  topic: string | null;
  department: string;
  emotion_trail: Emotion[];
  booking_reference: string | null;
  customer_messages: number;
};

// The backend is stateless: send the whole conversation, get the reply and the emotion of the last message.
export const chat = (messages: ChatMessage[], opts: { handoffAfter: number; useLlm: boolean }) =>
  request<ChatReply>("/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, handoff_after: opts.handoffAfter, use_llm: opts.useLlm }),
  });

// Agent inbox: real customer tweets (held-out test split) with emotion and topic.
export type InboxItem = {
  id: string;
  airline: string;
  text: string;
  emotion: Emotion;
  sentiment: "negative" | "neutral" | "positive";
  topic: Topic | null;
};

export type Suggestion = {
  draft: string;
  source: "gemini" | "template";
  emotion: Emotion;
  sentiment: "negative" | "neutral" | "positive";
  topic: Topic | null;
};

export const getInbox = () => request<InboxItem[]>("/inbox");

export const suggest = (text: string, useLlm: boolean) =>
  request<Suggestion>("/suggest", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, use_llm: useLlm }),
  });

export type Health = { status: string; tweets: number; llm: string | null };

export const getHealth = () => request<Health>("/health");
