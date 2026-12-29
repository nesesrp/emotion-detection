import type { Emotion } from "./api";

// Conversation outcome estimated from the customer's emotions, without asking for a survey.
// Valence: negative emotions -1, neutral 0, joy +1. The first and the last customer message are compared.
// Estimated satisfaction (CSAT-like, 1-5): 1 / 3 / 5 for a negative / neutral / happy last message,
// one point up if the mood improved during the chat, one point down if it got worse.

export const VALENCE: Record<Emotion, number> = { anger: -1, sadness: -1, fear: -1, neutral: 0, joy: 1 };

// Result of the comparison: what happened to the mood, the text and colour to show, and the score.
export type Outcome = {
  kind: "improved" | "worsened" | "still_upset" | "steady";
  title: string;
  detail: string;
  color: string;
  score: number; // estimated satisfaction 1-5
};

// Compares the first and the last emotion of the customer; needs at least 2 messages.
export function moodOutcome(emotions: Emotion[]): Outcome | null {
  if (emotions.length < 2) return null;
  const first = VALENCE[emotions[0]];
  const last = VALENCE[emotions[emotions.length - 1]];
  // +1 = mood improved, -1 = got worse, 0 = the same.
  const change = Math.sign(last - first);
  // 3 + 2 x last mood + change, kept between 1 and 5.
  const score = Math.min(5, Math.max(1, 3 + 2 * last + change));

  // Choose the text and colour for the result.
  if (change > 0) {
    return last >= 0
      ? { kind: "improved", title: "Mood improved", detail: "The issue is probably resolved.", color: "#2E7D32", score }
      : { kind: "improved", title: "Calming down", detail: "Better than at the start, but not happy yet.", color: "#7CB342", score };
  }
  if (change < 0) {
    return { kind: "worsened", title: "Mood got worse", detail: "At risk: a follow-up by an agent is recommended.", color: "#C62828", score };
  }
  if (last < 0) {
    return { kind: "still_upset", title: "Still upset", detail: "The issue is not resolved yet.", color: "#E65100", score };
  }
  return { kind: "steady", title: last > 0 ? "Happy customer" : "Neutral conversation", detail: "No sign of a problem.", color: "#1565C0", score };
}
