import Constants from "expo-constants";

// In development the phone reaches the backend on the same computer that runs Expo:
// take that computer's address from Expo and use the backend port (8000).
const host = Constants.expoConfig?.hostUri?.split(":")[0] ?? "localhost";
export const API_URL = `http://${host}:8000`;

export type Emotion = "anger" | "fear" | "joy" | "neutral" | "sadness";
export type Scores = Record<Emotion, number>;

export type Prediction = {
  text: string;
  emotion: Emotion;
  sentiment: "negative" | "neutral" | "positive";
  emotion_scores: Scores;
  sentiment_scores: Record<string, number>;
  rule: string;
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
  handoff: boolean;
  user_emotions: Emotion[];
};

// The backend is stateless: send the whole conversation, get the reply and the emotion of the last message.
export const chat = (messages: ChatMessage[]) =>
  request<ChatReply>("/chat", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages }),
  });
