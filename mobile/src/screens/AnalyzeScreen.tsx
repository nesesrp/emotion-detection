import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";

import { predict, type Prediction } from "../api";
import EmotionBars from "../components/EmotionBars";
import WordHighlight from "../components/WordHighlight";
import { COLORS, EMOTION_STYLE, RULE_TEXT } from "../theme";

// One-tap examples: one message per emotion, without emotion words ("angry", "scared"...): the emotion comes from
// the situation. Each is recognised by the emotion model itself (confidence 0.90-0.98).
const EXAMPLES: { text: string; note?: string }[] = [
  { text: "You cancelled my flight with no warning and now want me to pay for a new ticket? Ridiculous." },
  { text: "There was smoke in the cabin and the crew looked panicked" },
  { text: "My flight was cancelled and I missed my best friend's wedding" },
  { text: "Thank you for upgrading us on our anniversary, what a lovely gesture" },
  { text: "Is there Wi-Fi on the flight to London?" },
];

// Name and colours of the priority levels.
const LEVEL = {
  high: { label: "High", color: "#C62828", bg: "#FDECEA" },
  medium: { label: "Medium", color: "#B26A00", bg: "#FFF1DC" },
  low: { label: "Low", color: "#2E7D32", bg: "#E6F4E8" },
};
// 0.87 -> "87%".
const pct = (v: number) => `${Math.round(v * 100)}%`;

// Analyze one message: all emotion probabilities, topic, the words behind the decision and a priority score.
export default function AnalyzeScreen() {
  // State: typed text, analysis result, example note, waiting for the server, error.
  const [text, setText] = useState("");
  const [result, setResult] = useState<Prediction | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0); // ignores answers for a text that was edited meanwhile

  // A new text hides the old result: results only come from the Analyze button.
  function edit(value: string, exampleNote: string | null = null) {
    setText(value);
    setNote(exampleNote);
    setResult(null);
    setError(null);
    setLoading(false);
    request.current++;
  }

  // Sends the text to POST /predict and shows the result.
  async function analyze() {
    const input = text.trim();
    if (!input) return;
    const id = ++request.current;
    setLoading(true);
    setError(null);
    try {
      const res = await predict(input);
      if (id === request.current) setResult(res);
    } catch {
      if (id === request.current) setError("Could not reach the server. Is the backend running?");
    } finally {
      if (id === request.current) setLoading(false);
    }
  }

  // Colours for the detected emotion and for the priority level.
  const style = result ? EMOTION_STYLE[result.emotion] : null;
  const level = result?.priority ? LEVEL[result.priority.level] : null; // older backend: no priority

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Text style={styles.title}>Analyze a message</Text>
      <Text style={styles.subtitle}>What the models see in one customer message.</Text>

      <TextInput style={styles.input} value={text} onChangeText={(v) => edit(v)} multiline maxLength={1000}
        placeholder="e.g. They lost my luggage and nobody helps me" placeholderTextColor={COLORS.muted} />
      <Pressable style={({ pressed }) => [styles.button, (pressed || loading || !text.trim()) && styles.dim]}
        onPress={analyze} disabled={loading || !text.trim()}>
        {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Analyze</Text>}
      </Pressable>

      {/* Example messages: a tap copies the text into the input box. */}
      <View style={styles.examples}>
        {EXAMPLES.map((ex) => (
          <Pressable key={ex.text} style={({ pressed }) => [styles.chip, pressed && styles.pressed]} onPress={() => edit(ex.text, ex.note ?? null)}>
            <Text style={styles.chipText} numberOfLines={1}>{ex.text}</Text>
          </Pressable>
        ))}
      </View>

      {note && <Text style={styles.note}>💡 {note}</Text>}
      {error && <Text style={styles.error}>{error}</Text>}

      {result && style && (
        <>
          {/* Card 1: detected emotion, all probabilities and the rule that made the decision. */}
          <View style={styles.card}>
            <View style={styles.headRow}>
              <View style={[styles.badge, { backgroundColor: style.color }]}>
                <Text style={styles.badgeText}>{style.emoji} {style.label}</Text>
              </View>
              <Text style={styles.meta}>sentiment: <Text style={styles.strong}>{result.sentiment}</Text></Text>
            </View>
            <Text style={styles.cardTitle}>All emotions</Text>
            <EmotionBars scores={result.emotion_scores} />
            <Text style={styles.rule}>{RULE_TEXT[result.rule] ?? result.rule}</Text>
          </View>

          {/* Card 2: complaint topic, department and confidence. */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Topic</Text>
            {result.topic ? (
              <View style={styles.topicRow}>
                <Text style={styles.topicText}>{result.topic.emoji} {result.topic.label}  →  {result.topic.department}</Text>
                <Text style={styles.meta}>confidence <Text style={styles.strong}>{pct(result.topic.confidence)}</Text></Text>
              </View>
            ) : <Text style={styles.meta}>No complaint topic: the message reads as positive.</Text>}
          </View>

          {/* Card 3: the words behind the decision. */}
          {result.explanation && result.explanation.words.length > 0 && (
            <View style={styles.card}>
              <WordHighlight explanation={result.explanation} emotion={result.emotion} />
            </View>
          )}

          {/* Card 4: priority score and how it was calculated. */}
          {level && result.priority && <View style={styles.card}>
            <View style={styles.headRow}>
              <Text style={styles.cardTitle}>Priority</Text>
              <View style={[styles.level, { backgroundColor: level.bg }]}>
                <Text style={[styles.levelText, { color: level.color }]}>{level.label} · {result.priority.score}/100</Text>
              </View>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${result.priority.score}%`, backgroundColor: level.color }]} />
            </View>
            <Text style={styles.meta}>
              0.6 × negativity {pct(result.priority.negativity)}
              {" "}({result.priority.negativity_source === "sentiment_model" ? "sentiment model" : "emotion model"})
              {"  +  "}0.4 × topic urgency {pct(result.priority.topic_urgency)}
            </Text>
            <Text style={styles.rule}>How urgent this message would be in a real support queue. A fixed rule, not a trained model.</Text>
          </View>}
        </>
      )}
    </ScrollView>
  );
}

// Colours, sizes and spacing of this screen (appearance only, no logic).
const styles = StyleSheet.create({
  page: { padding: 20, gap: 12, paddingBottom: 40 },
  title: { fontSize: 22, fontWeight: "800", color: COLORS.text },
  subtitle: { fontSize: 14, color: COLORS.muted, marginTop: -6 },
  input: {
    minHeight: 90, backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border,
    padding: 12, fontSize: 15, color: COLORS.text, textAlignVertical: "top",
  },
  button: { backgroundColor: COLORS.primary, borderRadius: 12, paddingVertical: 14, alignItems: "center" },
  dim: { opacity: 0.55 },
  buttonText: { color: "#fff", fontSize: 16, fontWeight: "700" },
  examples: { gap: 6 },
  chip: {
    flexDirection: "row", alignItems: "center", gap: 8, backgroundColor: COLORS.card, borderRadius: 999,
    borderWidth: 1, borderColor: COLORS.border, paddingVertical: 7, paddingHorizontal: 10,
  },
  pressed: { opacity: 0.6 },
  chipText: { flex: 1, fontSize: 13, color: COLORS.primary },
  note: { fontSize: 13, color: COLORS.text, backgroundColor: COLORS.accentLight, borderRadius: 10, padding: 10 },
  error: { color: "#B42318", fontSize: 14 },
  card: { backgroundColor: COLORS.card, borderRadius: 16, padding: 14, gap: 10, borderWidth: 1, borderColor: COLORS.border },
  headRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  badge: { borderRadius: 999, paddingVertical: 6, paddingHorizontal: 14 },
  badgeText: { color: "#fff", fontSize: 17, fontWeight: "800" },
  cardTitle: { fontSize: 14, fontWeight: "700", color: COLORS.text },
  meta: { fontSize: 13, color: COLORS.muted },
  strong: { color: COLORS.text, fontWeight: "700" },
  rule: { fontSize: 12, color: COLORS.muted, fontStyle: "italic" },
  topicRow: { gap: 4 },
  topicText: { fontSize: 15, color: COLORS.text, fontWeight: "600" },
  level: { borderRadius: 999, paddingVertical: 4, paddingHorizontal: 10 },
  levelText: { fontSize: 13, fontWeight: "800" },
  track: { height: 10, borderRadius: 5, backgroundColor: COLORS.bg, overflow: "hidden" },
  fill: { height: 10, borderRadius: 5 },
});
