import type { Emotion } from "./api";

export const EMOTIONS: Emotion[] = ["anger", "sadness", "fear", "neutral", "joy"];

export const EMOTION_STYLE: Record<Emotion, { color: string; emoji: string; label: string }> = {
  anger: { color: "#D64545", emoji: "😠", label: "Anger" },
  sadness: { color: "#3B7DD8", emoji: "😢", label: "Sadness" },
  fear: { color: "#8E5BC9", emoji: "😨", label: "Fear" },
  neutral: { color: "#8A94A6", emoji: "😐", label: "Neutral" },
  joy: { color: "#E9A23B", emoji: "😊", label: "Joy" },
};

export const COLORS = {
  bg: "#F4F6FA",
  card: "#FFFFFF",
  text: "#1B2233",
  muted: "#6B7385",
  primary: "#1E3A6E",
  border: "#E2E6EE",
};

// Explains in plain words which rule produced the result (shown under the prediction).
export const RULE_TEXT: Record<string, string> = {
  model: "Predicted directly by the emotion model.",
  irony_check: "The emotion model said joy, but the sentiment model found the message negative (possible irony).",
  surprise_resolved_negative: "Surprise in a negative message: mapped to the most likely negative emotion.",
  surprise_resolved_positive: "Surprise in a positive message: mapped to joy.",
  surprise_resolved_neutral: "Surprise without a clear sentiment: mapped to neutral.",
};
