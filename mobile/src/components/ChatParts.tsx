import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

import { ACTION_ICON } from "../actions";
import { predict, type AgentSummary, type Emotion, type Prediction, type Topic } from "../api";
import { moodOutcome } from "../mood";
import type { Bubble } from "../state";
import { BRAND, COLORS, EMOTION_STYLE } from "../theme";
import TopicTag from "./TopicTag";
import WordHighlight from "./WordHighlight";

// Thin strip over the chat: one coloured segment per customer message, plus the estimated satisfaction.
export function EmotionStrip({ emotions }: { emotions: Emotion[] }) {
  const outcome = moodOutcome(emotions);
  return (
    <View style={styles.strip}>
      <Text style={styles.stripLabel}>Mood</Text>
      <View style={styles.stripBar}>
        {emotions.length === 0
          ? <View style={[styles.segment, { backgroundColor: COLORS.border }]} />
          : emotions.map((e, i) => <View key={i} style={[styles.segment, { backgroundColor: EMOTION_STYLE[e].color }]} />)}
      </View>
      <Text style={styles.stripEmoji}>{emotions.length ? EMOTION_STYLE[emotions[emotions.length - 1]].emoji : "–"}</Text>
      {outcome && <Stars score={outcome.score} />}
    </View>
  );
}

// Estimated satisfaction as 1-5 stars.
export function Stars({ score, size = 13 }: { score: number; size?: number }) {
  return (
    <Text style={{ fontSize: size, color: "#F2A900" }}>
      {"★".repeat(score)}<Text style={{ color: COLORS.border }}>{"★".repeat(5 - score)}</Text>
    </Text>
  );
}

// One message. With demo mode on, a customer message shows its emotion and can be tapped to see why.
export function MessageBubble({ bubble, demo, showActions, onAction }: {
  bubble: Bubble; demo: boolean; showActions?: boolean; onAction?: (action: string) => void;
}) {
  // The explanation is only loaded when the customer message is tapped.
  const [why, setWhy] = useState<Prediction | null>(null);
  const [loading, setLoading] = useState(false);
  // Who wrote the message decides its side, colour and icon.
  const mine = bubble.role === "user";
  const agent = bubble.role === "agent";
  const style = demo && bubble.emotion ? EMOTION_STYLE[bubble.emotion] : null;
  const canExplain = demo && mine && !bubble.action;

  // Loads the word explanation from POST /predict; a second tap hides it.
  async function explain() {
    if (!canExplain) return;
    if (why) { setWhy(null); return; }
    setLoading(true);
    try { setWhy(await predict(bubble.text)); } catch { /* server not reachable: nothing to show */ }
    setLoading(false);
  }

  return (
    <View style={[styles.wrap, mine ? styles.right : styles.left]}>
      {agent && <Text style={styles.agentName}>{bubble.agentName ?? "Agent"} · {BRAND.team}</Text>}
      <View style={styles.line}>
        {!mine && (
          <View style={[styles.avatar, agent && styles.agentAvatar]}>
            {agent ? <Ionicons name="person" size={13} color="#fff" />
              : <Ionicons name="airplane" size={14} color="#fff" style={styles.plane} />}
          </View>
        )}
        <Pressable onPress={explain} disabled={!canExplain}
          style={[styles.bubble, mine ? (bubble.action ? styles.actionMine : styles.mine) : agent ? styles.agent : styles.theirs]}>
          {bubble.action && <Ionicons name="flash" size={12} color="#fff" />}
          <Text style={mine ? styles.mineText : styles.theirsText}>{bubble.text}</Text>
        </Pressable>
      </View>
      {bubble.demo && <Text style={styles.note}>Demo: no real booking system behind this answer</Text>}
      {(style || (demo && bubble.topic)) && (
        <View style={styles.tags}>
          {style && (
            <Pressable onPress={explain} style={[styles.tag, { backgroundColor: style.color }]}>
              <Text style={styles.tagText}>{style.emoji} {style.label}</Text>
            </Pressable>
          )}
          {demo && bubble.topic && <TopicTag topic={bubble.topic} small />}
          {canExplain && <Text style={styles.why} onPress={explain}>{why ? "hide" : "why?"}</Text>}
        </View>
      )}
      {loading && <ActivityIndicator size="small" color={COLORS.primary} />}
      {why?.explanation && (
        <View style={styles.whyBox}><WordHighlight explanation={why.explanation} emotion={why.emotion} /></View>
      )}
      {demo && bubble.template && <Text style={styles.note}>Template reply (Gemini off or unavailable)</Text>}
      {bubble.summary && <HandoffCard summary={bubble.summary} />}
      {showActions && !!bubble.actions?.length && (
        <View style={styles.actions}>
          {bubble.actions.map((a) => (
            <Pressable key={a} style={({ pressed }) => [styles.action, pressed && styles.pressed]} onPress={() => onAction?.(a)}>
              <Ionicons name={(ACTION_ICON[a] ?? "flash-outline") as keyof typeof Ionicons.glyphMap} size={14} color={COLORS.primary} />
              <Text style={styles.actionText}>{a}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

// Shown in the chat when the bot hands over: who joins, and the short note the agent receives.
export function HandoffCard({ summary }: { summary: AgentSummary }) {
  const mood = summary.emotion_trail.length ? EMOTION_STYLE[summary.emotion_trail[summary.emotion_trail.length - 1]].label : null;
  // Short facts for the agent: last emotion, topic and booking reference (empty ones are left out).
  const facts = [mood, summary.topic, summary.booking_reference ? `booking ${summary.booking_reference}` : null].filter(Boolean);
  return (
    <View style={styles.handoff}>
      <View style={styles.handoffHead}>
        <Ionicons name="people" size={16} color="#B26A00" />
        <Text style={styles.handoffTitle}>A human agent from {summary.department} is joining…</Text>
      </View>
      {facts.length > 0 && <Text style={styles.handoffFacts}>{facts.join(" · ")}</Text>}
      <Text style={styles.handoffText}>{summary.text}</Text>
    </View>
  );
}

// End-of-chat summary in the history: topic, emotion change, handover, estimated satisfaction.
export function ConversationSummary({ topic, emotions, handedOver }: { topic: Topic | null; emotions: Emotion[]; handedOver: boolean }) {
  const outcome = moodOutcome(emotions);
  const first = emotions[0];
  const last = emotions[emotions.length - 1];
  return (
    <View style={styles.summary}>
      <Text style={styles.summaryTitle}>Chat summary</Text>
      <Row label="Topic" value={topic ? `${topic.emoji} ${topic.label}` : "General"} />
      <Row label="Emotion" value={first ? `${EMOTION_STYLE[first].emoji} ${EMOTION_STYLE[first].label} → ${EMOTION_STYLE[last].emoji} ${EMOTION_STYLE[last].label}` : "–"} />
      <Row label="Handed over" value={handedOver ? "Yes, to a human agent" : "No, solved by the assistant"} />
      <View style={styles.row}>
        <Text style={styles.rowLabel}>Satisfaction</Text>
        {outcome ? <Text style={styles.rowValue}><Stars score={outcome.score} size={15} />  {outcome.title}</Text>
          : <Text style={styles.rowValue}>needs 2+ messages</Text>}
      </View>
      <Text style={styles.note}>Estimated from the customer's mood, not from a survey.</Text>
    </View>
  );
}

// One line of the summary: name on the left, value on the right.
function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <Text style={styles.rowLabel}>{label}</Text>
      <Text style={styles.rowValue}>{value}</Text>
    </View>
  );
}

// Colours, sizes and spacing of these parts (appearance only, no logic).
const styles = StyleSheet.create({
  strip: {
    flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 8,
    backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  stripLabel: { fontSize: 12, color: COLORS.muted, fontWeight: "600" },
  stripBar: { flex: 1, flexDirection: "row", gap: 3, height: 8 },
  segment: { flex: 1, borderRadius: 4 },
  stripEmoji: { fontSize: 15 },
  wrap: { maxWidth: "84%", gap: 4 },
  left: { alignSelf: "flex-start", alignItems: "flex-start" },
  right: { alignSelf: "flex-end", alignItems: "flex-end" },
  line: { flexDirection: "row", alignItems: "flex-end", gap: 6 },
  avatar: { width: 26, height: 26, borderRadius: 13, backgroundColor: COLORS.accent, alignItems: "center", justifyContent: "center" },
  agentAvatar: { backgroundColor: "#2E7D32" },
  plane: { transform: [{ rotate: "-45deg" }] },
  agentName: { fontSize: 11, color: COLORS.muted, fontWeight: "600", marginLeft: 32 },
  bubble: { flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 },
  mine: { backgroundColor: COLORS.primary, borderBottomRightRadius: 4 },
  actionMine: { backgroundColor: COLORS.accent, borderBottomRightRadius: 4 },
  theirs: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderBottomLeftRadius: 4 },
  agent: { backgroundColor: "#EAF5EC", borderWidth: 1, borderColor: "#B7DDBF", borderBottomLeftRadius: 4 },
  mineText: { color: "#fff", fontSize: 15, flexShrink: 1 },
  theirsText: { color: COLORS.text, fontSize: 15, flexShrink: 1 },
  tags: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6, justifyContent: "flex-end" },
  tag: { borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8 },
  tagText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  why: { fontSize: 12, color: COLORS.primary, fontWeight: "700" },
  whyBox: { backgroundColor: COLORS.card, borderRadius: 12, padding: 10, borderWidth: 1, borderColor: COLORS.border, alignSelf: "stretch" },
  note: { fontSize: 11, color: COLORS.muted, fontStyle: "italic" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginLeft: 32 },
  action: {
    flexDirection: "row", alignItems: "center", gap: 5, backgroundColor: COLORS.primaryLight, borderRadius: 999,
    paddingVertical: 7, paddingHorizontal: 12, borderWidth: 1, borderColor: "#C9D5EA",
  },
  actionText: { fontSize: 13, color: COLORS.primary, fontWeight: "600" },
  pressed: { opacity: 0.6 },
  handoff: { gap: 6, padding: 12, borderRadius: 12, backgroundColor: "#FFF7E6", borderWidth: 1, borderColor: "#F2C46D", alignSelf: "stretch" },
  handoffHead: { flexDirection: "row", alignItems: "center", gap: 6 },
  handoffTitle: { flex: 1, fontSize: 13, fontWeight: "700", color: COLORS.text },
  handoffFacts: { fontSize: 12, fontWeight: "700", color: "#B26A00" },
  handoffText: { fontSize: 13, color: COLORS.text },
  summary: { gap: 8, padding: 14, borderRadius: 14, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  summaryTitle: { fontSize: 15, fontWeight: "700", color: COLORS.text },
  row: { flexDirection: "row", justifyContent: "space-between", gap: 10 },
  rowLabel: { fontSize: 13, color: COLORS.muted },
  rowValue: { flexShrink: 1, fontSize: 13, color: COLORS.text, fontWeight: "600", textAlign: "right" },
});
