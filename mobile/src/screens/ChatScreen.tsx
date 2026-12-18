import { useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from "react-native";

import { chat, type AgentSummary, type ChatMessage, type Emotion, type Topic } from "../api";
import TopicTag from "../components/TopicTag";
import { moodOutcome } from "../mood";
import { useAppState } from "../state";
import { BRAND, COLORS, EMOTION_STYLE } from "../theme";

// A chat bubble; customer messages carry the emotion the model detected.
type Bubble = ChatMessage & {
  id: number; emotion?: Emotion; topic?: Topic | null; handoff?: boolean; template?: boolean; summary?: AgentSummary | null;
};

const WELCOME: Bubble = {
  id: 0, role: "assistant", text: `Hi! I'm the ${BRAND.name} virtual assistant. How can I help you with your trip today?`,
};

const SUGGESTIONS = [
  "My bag did not arrive and nobody is answering!",
  "I'm worried I will miss my connecting flight",
  "Thank you, the crew was wonderful today",
];

export default function ChatScreen() {
  const [bubbles, setBubbles] = useState<Bubble[]>([WELCOME]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nextId = useRef(1);
  const list = useRef<FlatList<Bubble>>(null);
  const lowNotified = useRef(false);
  const { settings, notify, record } = useAppState();

  async function send(input = text) {
    const message = input.trim();
    if (!message || loading) return;
    const userBubble: Bubble = { id: nextId.current++, role: "user", text: message };
    const history = [...bubbles, userBubble];
    setBubbles(history);
    setText("");
    setLoading(true);
    setError(null);
    try {
      // The welcome line is UI only; the conversation sent to the backend starts with the customer.
      const res = await chat(
        history.filter((b) => b.id !== WELCOME.id).map(({ role, text }) => ({ role, text })),
        { handoffAfter: settings.handoffAfter, useLlm: settings.useLlm },
      );
      setBubbles((prev) => [
        ...prev.map((b) => (b.id === userBubble.id ? { ...b, emotion: res.emotion, topic: res.topic } : b)),
        {
          id: nextId.current++, role: "assistant", text: res.reply, handoff: res.handoff,
          template: res.source === "template", summary: res.agent_summary,
        },
      ]);
      if (res.user_emotions.length === 1) record({ chats: 1 });
      const alreadyHandedOver = bubbles.some((b) => b.handoff);
      if (res.handoff && !alreadyHandedOver) {
        record({ handoffs: 1 });
        const dept = res.agent_summary?.department ?? "an agent";
        notify("handoff", `Chat handed over to ${dept}`, res.agent_summary?.text ?? "An angry customer needs a human agent.");
      }
      const outcome = moodOutcome(res.user_emotions);
      if (outcome && outcome.score <= 2 && !lowNotified.current) {
        lowNotified.current = true;
        notify("low_satisfaction", `Low satisfaction: ${outcome.title}`, `Estimated ${outcome.score}/5. ${outcome.detail}`);
      }
    } catch {
      setError("Could not reach the server. Is the backend running?");
      setBubbles((prev) => prev.filter((b) => b.id !== userBubble.id));
      setText(message);
    } finally {
      setLoading(false);
    }
  }

  function reset() {
    // The chat ends here: keep its estimated satisfaction for the agent's daily stats.
    const outcome = moodOutcome(userEmotions);
    if (outcome) record({ satisfaction: outcome.score });
    lowNotified.current = false;
    setBubbles([WELCOME]);
    setError(null);
  }

  const userEmotions = bubbles.filter((b) => b.role === "user" && b.emotion).map((b) => b.emotion as Emotion);

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 60 : 0}>
      <View style={styles.trackBar}>
        <Text style={styles.trackLabel}>Customer mood:</Text>
        <View style={styles.trackDots}>
          {userEmotions.length === 0
            ? <Text style={styles.trackEmpty}>no messages yet</Text>
            : userEmotions.map((e, i) => <Text key={i} style={styles.trackDot}>{EMOTION_STYLE[e].emoji}</Text>)}
        </View>
        <Pressable onPress={reset} hitSlop={8}><Text style={styles.reset}>New chat</Text></Pressable>
      </View>

      <FlatList
        ref={list}
        style={styles.flex}
        data={bubbles}
        keyExtractor={(b) => String(b.id)}
        contentContainerStyle={styles.listContent}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => <MessageBubble bubble={item} showTopic={settings.showTopics} />}
        ListFooterComponent={
          <View style={styles.footer}>
            {!loading && <OutcomeCard emotions={userEmotions} />}
            {loading && <ActivityIndicator color={COLORS.primary} />}
            {error && <Text style={styles.error}>{error}</Text>}
            {bubbles.length === 1 && !loading && SUGGESTIONS.map((s) => (
              <Pressable key={s} style={styles.chip} onPress={() => send(s)}>
                <Text style={styles.chipText}>{s}</Text>
              </Pressable>
            ))}
          </View>
        }
      />

      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder="Type a message"
          placeholderTextColor={COLORS.muted}
          multiline
          maxLength={1000}
        />
        <Pressable
          style={({ pressed }) => [styles.send, (pressed || loading || !text.trim()) && styles.dim]}
          onPress={() => send()}
          disabled={loading || !text.trim()}
        >
          <Ionicons name="send" size={18} color="#fff" />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

function MessageBubble({ bubble, showTopic }: { bubble: Bubble; showTopic: boolean }) {
  const mine = bubble.role === "user";
  const style = bubble.emotion ? EMOTION_STYLE[bubble.emotion] : null;
  return (
    <View style={[styles.bubbleWrap, mine ? styles.right : styles.left]}>
      <View style={styles.bubbleLine}>
        {!mine && (
          <View style={styles.avatar}>
            <Ionicons name="airplane" size={14} color="#fff" style={styles.avatarPlane} />
          </View>
        )}
        <View style={[styles.bubble, mine ? styles.mine : styles.theirs]}>
          <Text style={mine ? styles.mineText : styles.theirsText}>{bubble.text}</Text>
        </View>
      </View>
      {(style || (showTopic && bubble.topic)) && (
        <View style={styles.tagRow}>
          {style && (
            <View style={[styles.tag, { backgroundColor: style.color }]}>
              <Text style={styles.tagText}>{style.emoji} {style.label}</Text>
            </View>
          )}
          {showTopic && bubble.topic && <TopicTag topic={bubble.topic} small />}
        </View>
      )}
      {bubble.template && <Text style={styles.note}>Template reply (no LLM)</Text>}
      {bubble.summary && <SummaryCard summary={bubble.summary} />}
    </View>
  );
}

// Estimated conversation outcome (CSAT-like), shown from the second customer message on.
function OutcomeCard({ emotions }: { emotions: Emotion[] }) {
  const outcome = moodOutcome(emotions);
  if (!outcome) return null;
  return (
    <View style={[styles.outcome, { borderColor: outcome.color }]}>
      <View style={styles.outcomeHead}>
        <Text style={[styles.outcomeTitle, { color: outcome.color }]}>{outcome.title}</Text>
        <Text style={styles.outcomeScore}>
          {"★".repeat(outcome.score)}<Text style={styles.outcomeEmpty}>{"★".repeat(5 - outcome.score)}</Text>
        </Text>
      </View>
      <Text style={styles.outcomeTrail}>{emotions.map((e) => EMOTION_STYLE[e].emoji).join("  →  ")}</Text>
      <Text style={styles.outcomeDetail}>{outcome.detail}</Text>
      <Text style={styles.note}>Estimated satisfaction {outcome.score}/5, from the customer's mood (no survey)</Text>
    </View>
  );
}

// What the human agent sees when the chat is handed over.
function SummaryCard({ summary }: { summary: AgentSummary }) {
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryTitle}>🧑‍💼 Handed over to {summary.department}</Text>
      <Text style={styles.summaryText}>{summary.text}</Text>
      <Text style={styles.summaryMeta}>
        Mood: {summary.emotion_trail.map((e) => EMOTION_STYLE[e].emoji).join(" → ")}
        {"   ·   "}Booking ref: {summary.booking_reference ?? "not given"}
      </Text>
      {summary.source === "template" && <Text style={styles.note}>Template summary (no LLM)</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  trackBar: {
    flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 10,
    backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  trackLabel: { fontSize: 13, color: COLORS.muted },
  trackDots: { flex: 1, flexDirection: "row", flexWrap: "wrap", gap: 2 },
  trackDot: { fontSize: 16 },
  trackEmpty: { fontSize: 13, color: COLORS.muted, fontStyle: "italic" },
  reset: { fontSize: 13, color: COLORS.primary, fontWeight: "600" },
  listContent: { padding: 16, gap: 12 },
  bubbleWrap: { maxWidth: "82%", gap: 4 },
  left: { alignSelf: "flex-start", alignItems: "flex-start" },
  right: { alignSelf: "flex-end", alignItems: "flex-end" },
  bubbleLine: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
  avatar: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: COLORS.accent, alignItems: "center", justifyContent: "center",
  },
  avatarPlane: { transform: [{ rotate: "-45deg" }] },
  bubble: { flexShrink: 1, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 },
  mine: { backgroundColor: COLORS.primary, borderBottomRightRadius: 4 },
  theirs: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderBottomLeftRadius: 4 },
  mineText: { color: "#fff", fontSize: 15 },
  theirsText: { color: COLORS.text, fontSize: 15 },
  tag: { borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8 },
  tagText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  outcome: { gap: 4, padding: 12, borderRadius: 12, borderWidth: 1.5, backgroundColor: COLORS.card },
  outcomeHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  outcomeTitle: { fontSize: 15, fontWeight: "700" },
  outcomeScore: { fontSize: 15, color: "#F2A900" },
  outcomeEmpty: { color: COLORS.border },
  outcomeTrail: { fontSize: 18 },
  outcomeDetail: { fontSize: 13, color: COLORS.text },
  tagRow: { flexDirection: "row", flexWrap: "wrap", gap: 4, justifyContent: "flex-end" },
  summary: {
    marginTop: 4, gap: 6, padding: 12, borderRadius: 12, backgroundColor: "#FFF7E6",
    borderWidth: 1, borderColor: "#F2C46D",
  },
  summaryTitle: { fontSize: 13, fontWeight: "700", color: COLORS.text },
  summaryText: { fontSize: 13, color: COLORS.text },
  summaryMeta: { fontSize: 12, color: COLORS.muted },
  note: { fontSize: 11, color: COLORS.muted, fontStyle: "italic" },
  footer: { gap: 8 },
  chip: {
    alignSelf: "flex-end", backgroundColor: COLORS.card, borderRadius: 999, borderWidth: 1, borderColor: COLORS.border,
    paddingVertical: 8, paddingHorizontal: 12,
  },
  chipText: { fontSize: 13, color: COLORS.primary },
  error: { color: "#B42318", fontSize: 14 },
  inputRow: {
    flexDirection: "row", alignItems: "flex-end", gap: 8, padding: 10,
    backgroundColor: COLORS.card, borderTopWidth: 1, borderTopColor: COLORS.border,
  },
  input: {
    flex: 1, maxHeight: 110, backgroundColor: COLORS.bg, borderRadius: 20, paddingHorizontal: 14,
    paddingTop: 10, paddingBottom: 10, fontSize: 15, color: COLORS.text,
  },
  send: { backgroundColor: COLORS.accent, width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  dim: { opacity: 0.5 },
});
