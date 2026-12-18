import { useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { predict, type Prediction } from "../api";
import EmotionBars from "../components/EmotionBars";
import TopicTag from "../components/TopicTag";
import { useAppState } from "../state";
import { COLORS, EMOTION_STYLE, RULE_TEXT } from "../theme";

const EXAMPLES = [
  "My flight got cancelled again and nobody answers the phone!",
  "The crew was amazing, thank you so much!",
  "What time does boarding start for flight 302?",
  "I'm scared, the plane was shaking so much",
];

export default function AnalyzeScreen() {
  const [text, setText] = useState("");
  const [result, setResult] = useState<Prediction | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { settings } = useAppState();

  async function analyze(input = text) {
    if (!input.trim()) return;
    setText(input);
    setLoading(true);
    setError(null);
    try {
      setResult(await predict(input));
    } catch {
      setError("Could not reach the server. Is the backend running?");
    } finally {
      setLoading(false);
    }
  }

  const style = result ? EMOTION_STYLE[result.emotion] : null;

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Analyze a message</Text>
      <Text style={styles.subtitle}>Write a customer message to an airline and see the detected emotion.</Text>

      <TextInput
        style={styles.input}
        value={text}
        onChangeText={setText}
        placeholder="e.g. They lost my luggage and nobody helps me"
        placeholderTextColor={COLORS.muted}
        multiline
        maxLength={1000}
      />
      <Pressable
        style={({ pressed }) => [styles.button, (pressed || loading || !text.trim()) && styles.buttonDim]}
        onPress={() => analyze()}
        disabled={loading || !text.trim()}
      >
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Analyze</Text>}
      </Pressable>

      <View style={styles.examples}>
        {EXAMPLES.map((ex) => (
          <Pressable key={ex} style={styles.chip} onPress={() => analyze(ex)}>
            <Text style={styles.chipText} numberOfLines={1}>{ex}</Text>
          </Pressable>
        ))}
      </View>

      {error && <Text style={styles.error}>{error}</Text>}

      {result && style && (
        <View style={styles.card}>
          <View style={[styles.badge, { backgroundColor: style.color }]}>
            <Text style={styles.badgeText}>{style.emoji} {style.label}</Text>
          </View>
          <Text style={styles.meta}>
            Sentiment: <Text style={styles.metaStrong}>{result.sentiment}</Text>
            {"  ·  "}
            {result.rule === "model"
              ? `confidence ${Math.round(result.emotion_scores[result.emotion] * 100)}%`
              : `sentiment model: ${result.sentiment} ${Math.round(result.sentiment_scores[result.sentiment] * 100)}%`}
          </Text>
          {settings.showTopics && result.topic && (
            <View style={styles.routing}>
              <Text style={styles.routingLabel}>Topic and routing</Text>
              <TopicTag topic={result.topic} />
            </View>
          )}
          {settings.showScores && <EmotionBars scores={result.emotion_scores} />}
          <Text style={styles.rule}>{RULE_TEXT[result.rule] ?? result.rule}</Text>
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, gap: 14 },
  title: { fontSize: 24, fontWeight: "700", color: COLORS.text },
  subtitle: { fontSize: 14, color: COLORS.muted },
  input: {
    minHeight: 100, backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border,
    padding: 12, fontSize: 15, color: COLORS.text, textAlignVertical: "top",
  },
  button: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  buttonDim: { opacity: 0.6 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "600" },
  examples: { gap: 6 },
  chip: { backgroundColor: COLORS.card, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 8, paddingHorizontal: 12 },
  chipText: { fontSize: 13, color: COLORS.primary },
  error: { color: "#B42318", fontSize: 14 },
  card: { backgroundColor: COLORS.card, borderRadius: 16, padding: 16, gap: 12, borderWidth: 1, borderColor: COLORS.border },
  badge: { alignSelf: "flex-start", borderRadius: 999, paddingVertical: 6, paddingHorizontal: 14 },
  badgeText: { color: "#fff", fontSize: 18, fontWeight: "700" },
  meta: { fontSize: 14, color: COLORS.muted },
  metaStrong: { color: COLORS.text, fontWeight: "600" },
  routing: { gap: 6 },
  routingLabel: { fontSize: 12, color: COLORS.muted, fontWeight: "600" },
  rule: { fontSize: 12, color: COLORS.muted, fontStyle: "italic" },
});
