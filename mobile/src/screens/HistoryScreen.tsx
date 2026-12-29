import { useState } from "react";
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";

import { ConversationSummary, MessageBubble, Stars } from "../components/ChatParts";
import { moodOutcome } from "../mood";
import { useAppState, type Conversation } from "../state";
import { COLORS, EMOTION_STYLE } from "../theme";

// Formats a time as day, month, hour and minute.
const date = (t: number) =>
  new Date(t).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

// Past chats: did the assistant calm customers down? One row per chat, tap to read it again.
export default function HistoryScreen() {
  const { history, settings } = useAppState();
  // The chat that is opened for reading (null = only the list is shown).
  const [open, setOpen] = useState<Conversation | null>(null);
  // Newest chat first.
  const sorted = [...history].sort((a, b) => b.updatedAt - a.updatedAt);
  // For the line at the top: satisfaction scores (chats with 2+ messages) and number of chats where the mood improved.
  const scored = sorted.map((c) => moodOutcome(c.emotions)?.score).filter((s): s is number => s !== undefined);
  const calmed = sorted.filter((c) => moodOutcome(c.emotions)?.kind === "improved").length;

  return (
    <View style={styles.flex}>
      <View style={styles.bar}>
        <Text style={styles.barText}>
          {sorted.length} chats · {calmed} calmed down · avg {scored.length ? (scored.reduce((a, b) => a + b, 0) / scored.length).toFixed(1) : "–"} ★
        </Text>
      </View>
      <FlatList
        data={sorted}
        keyExtractor={(c) => c.id}
        contentContainerStyle={styles.list}
        ListEmptyComponent={<Text style={styles.empty}>No chats yet. Your conversations with the assistant appear here.</Text>}
        renderItem={({ item }) => <Row c={item} onPress={() => setOpen(item)} />}
      />
      {/* The opened chat: all messages and the summary at the end. */}
      {open && (
        <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(null)}>
          <View style={styles.sheetHead}>
            <Text style={styles.sheetTitle}>{open.topic ? `${open.topic.emoji} ${open.topic.label}` : "Chat"} · {date(open.startedAt)}</Text>
            <Pressable onPress={() => setOpen(null)} hitSlop={8}><Text style={styles.link}>Done</Text></Pressable>
          </View>
          <ScrollView style={styles.flex} contentContainerStyle={styles.sheet}>
            {open.sample && <Text style={styles.sampleNote}>Sample chat shipped with the app for the demo (replies made by the real assistant).</Text>}
            {open.bubbles.map((b) => <MessageBubble key={b.id} bubble={b} demo={settings.demoMode} />)}
            <ConversationSummary topic={open.topic} emotions={open.emotions} handedOver={!!open.agent} />
          </ScrollView>
        </Modal>
      )}
    </View>
  );
}

// One chat in the list: topic, date, first message, first -> last emotion and stars.
function Row({ c, onPress }: { c: Conversation; onPress: () => void }) {
  const outcome = moodOutcome(c.emotions);
  const first = c.emotions[0];
  const last = c.emotions[c.emotions.length - 1];
  const firstText = c.bubbles.find((b) => b.role === "user" && !b.action)?.text ?? "";
  return (
    <Pressable style={({ pressed }) => [styles.row, pressed && styles.pressed]} onPress={onPress}>
      <View style={[styles.stripe, { backgroundColor: last ? EMOTION_STYLE[last].color : COLORS.border }]} />
      <View style={styles.rowBody}>
        <View style={styles.rowHead}>
          <Text style={styles.topic}>{c.topic ? `${c.topic.emoji} ${c.topic.label}` : "💬 General"}</Text>
          <Text style={styles.date}>{date(c.updatedAt)}</Text>
        </View>
        <Text style={styles.preview} numberOfLines={1}>{firstText}</Text>
        <View style={styles.rowFoot}>
          <Text style={styles.mood}>
            {first ? `${EMOTION_STYLE[first].emoji} → ${EMOTION_STYLE[last].emoji}` : "–"}
            {c.agent ? "   · 👤 agent" : ""}
          </Text>
          {c.sample && <Text style={styles.sample}>Sample</Text>}
          {outcome && <Stars score={outcome.score} />}
        </View>
      </View>
    </Pressable>
  );
}

// Colours, sizes and spacing of this screen (appearance only, no logic).
const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.bg },
  bar: { paddingHorizontal: 16, paddingVertical: 10, backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  barText: { fontSize: 13, color: COLORS.muted },
  list: { padding: 12, gap: 8 },
  empty: { textAlign: "center", color: COLORS.muted, marginTop: 40, paddingHorizontal: 30 },
  row: { flexDirection: "row", backgroundColor: COLORS.card, borderRadius: 12, overflow: "hidden", borderWidth: 1, borderColor: COLORS.border },
  pressed: { opacity: 0.7 },
  stripe: { width: 5 },
  rowBody: { flex: 1, padding: 12, gap: 5 },
  rowHead: { flexDirection: "row", justifyContent: "space-between" },
  topic: { fontSize: 14, fontWeight: "700", color: COLORS.text },
  date: { fontSize: 12, color: COLORS.muted },
  preview: { fontSize: 13, color: COLORS.muted },
  rowFoot: { flexDirection: "row", alignItems: "center", gap: 8 },
  mood: { flex: 1, fontSize: 15 },
  sample: {
    fontSize: 10, fontWeight: "700", color: COLORS.primary, backgroundColor: COLORS.primaryLight,
    borderRadius: 999, paddingVertical: 2, paddingHorizontal: 7, overflow: "hidden",
  },
  sheetHead: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16,
    backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  sheetTitle: { fontSize: 15, fontWeight: "700", color: COLORS.text, flexShrink: 1 },
  link: { fontSize: 15, color: COLORS.primary, fontWeight: "700" },
  sheet: { padding: 16, gap: 12 },
  sampleNote: { fontSize: 12, color: COLORS.muted, fontStyle: "italic", textAlign: "center" },
});
