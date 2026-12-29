import type { Emotion } from "./api";

// Order of the emotions on the screen.
export const EMOTIONS: Emotion[] = ["anger", "sadness", "fear", "neutral", "joy"];

// Colour, emoji and name of each emotion, the same in every screen.
export const EMOTION_STYLE: Record<Emotion, { color: string; emoji: string; label: string }> = {
  anger: { color: "#D64545", emoji: "😠", label: "Anger" },
  sadness: { color: "#3B7DD8", emoji: "😢", label: "Sadness" },
  fear: { color: "#8E5BC9", emoji: "😨", label: "Fear" },
  neutral: { color: "#8A94A6", emoji: "😐", label: "Neutral" },
  joy: { color: "#E9A23B", emoji: "😊", label: "Joy" },
};

// EmoLens Air: a fictional airline used for the demo (navy + sunset orange).
export const BRAND = { name: "EmoLens Air", team: "Customer Care" };

// Colour palette of the app.
export const COLORS = {
  bg: "#F2F4F8",
  card: "#FFFFFF",
  text: "#14213D",
  muted: "#6B7385",
  primary: "#0B2A5B",
  primaryLight: "#E7EDF7",
  accent: "#F28C28",
  accentLight: "#FDEBD8",
  border: "#E1E5EE",
};

// Explains in plain words which rule produced the result (shown under the prediction).
export const RULE_TEXT: Record<string, string> = {
  model: "Predicted directly by the emotion model.",
  sentiment_check: "The emotion model said joy, but the sentiment model found the message negative.",
  surprise_resolved_negative: "Surprise in a negative message: mapped to the most likely negative emotion.",
  surprise_resolved_positive: "Surprise in a positive message: mapped to joy.",
  surprise_resolved_neutral: "Surprise without a clear sentiment: mapped to neutral.",
};
