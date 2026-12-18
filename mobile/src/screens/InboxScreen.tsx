import { useEffect, useState } from "react";
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text,
  TextInput, View,
} from "react-native";

import { getInbox, suggest, type InboxItem, type Suggestion } from "../api";
import TopicTag from "../components/TopicTag";
import { useAppState } from "../state";
import { COLORS, EMOTION_STYLE } from "../theme";

// Agent inbox: real customer tweets; tap one to get a reply draft that matches the customer's emotion and topic.
// "Send" is a demo: it only marks the message as replied in the app.
export default function InboxScreen() {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [replied, setReplied] = useState<Record<string, string>>({});
  const [open, setOpen] = useState<InboxItem | null>(null);
  const { notify, record, settings } = useAppState();

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const data = await getInbox();
      setItems(data);
      const urgent = data.filter((i) => i.emotion === "anger" || i.emotion === "fear").length;
      if (urgent > 0) notify("urgent_inbox", `${urgent} urgent messages waiting`, "Angry or worried customers are waiting for a reply in the inbox.");
    } catch {
      setError("Could not reach the server. Is the backend running?");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { load(); }, []);

  const waiting = items.filter((i) => !replied[i.id]).length;

  return (
    <View style={styles.flex}>
      <View style={styles.bar}>
        <Text style={styles.barText}>{waiting} waiting · {items.length - waiting} replied</Text>
        <Pressable onPress={load} hitSlop={8}><Text style={styles.link}>Refresh</Text></Pressable>
      </View>
      {loading && <ActivityIndicator style={styles.loader} color={COLORS.primary} />}
      {error && <Text style={styles.error}>{error}</Text>}
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        contentContainerStyle={styles.list}
        renderItem={({ item }) => (
          <InboxRow item={item} replied={!!replied[item.id]} showTopic={settings.showTopics} onPress={() => setOpen(item)} />
        )}
      />
      {open && (
        <ReplySheet
          item={open}
          sentText={replied[open.id]}
          onClose={() => setOpen(null)}
          useLlm={settings.useLlm}
          showTopic={settings.showTopics}
          onSend={(text) => { setReplied((r) => ({ ...r, [open.id]: text })); record({ inboxReplies: 1 }); setOpen(null); }}
        />
      )}
    </View>
  );
}

function InboxRow({ item, replied, showTopic, onPress }: {
  item: InboxItem; replied: boolean; showTopic: boolean; onPress: () => void;
}) {
  const style = EMOTION_STYLE[item.emotion];
  return (
    <Pressable style={({ pressed }) => [styles.row, replied && styles.rowDone, pressed && styles.pressed]} onPress={onPress}>
      <View style={[styles.stripe, { backgroundColor: style.color }]} />
      <View style={styles.rowBody}>
        <View style={styles.rowHead}>
          <Text style={styles.airline}>{item.airline}</Text>
          {replied ? <Text style={styles.done}>✓ Replied</Text> : <Text style={styles.emo}>{style.emoji} {style.label}</Text>}
        </View>
        <Text style={styles.rowText} numberOfLines={2}>{item.text}</Text>
        {showTopic && item.topic && <TopicTag topic={item.topic} small />}
      </View>
    </Pressable>
  );
}

function ReplySheet({ item, sentText, useLlm, showTopic, onClose, onSend }: {
  item: InboxItem; sentText?: string; useLlm: boolean; showTopic: boolean; onClose: () => void; onSend: (text: string) => void;
}) {
  const [suggestion, setSuggestion] = useState<Suggestion | null>(null);
  const [draft, setDraft] = useState(sentText ?? "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function makeDraft() {
    setLoading(true);
    setError(null);
    try {
      const s = await suggest(item.text, useLlm);
      setSuggestion(s);
      setDraft(s.draft);
    } catch {
      setError("Could not get a draft. Is the backend running?");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => { if (!sentText) makeDraft(); }, []);

  const style = EMOTION_STYLE[item.emotion];
  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.sheetHead}>
          <Pressable onPress={onClose} hitSlop={8}><Text style={styles.link}>Close</Text></Pressable>
          <Text style={styles.sheetTitle}>Reply to customer</Text>
          <View style={styles.headSpacer} />
        </View>
        <ScrollView contentContainerStyle={styles.sheet} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <Text style={styles.airline}>{item.airline}</Text>
            <Text style={styles.message}>{item.text}</Text>
            <View style={styles.tags}>
              <View style={[styles.emoTag, { backgroundColor: style.color }]}>
                <Text style={styles.emoTagText}>{style.emoji} {style.label}</Text>
              </View>
              {showTopic && item.topic && <TopicTag topic={item.topic} small />}
            </View>
          </View>

          <Text style={styles.label}>Suggested reply {sentText ? "(sent)" : "(edit before sending)"}</Text>
          {loading ? <ActivityIndicator color={COLORS.primary} /> : (
            <TextInput
              style={styles.draft}
              value={draft}
              onChangeText={setDraft}
              multiline
              editable={!sentText}
              maxLength={1000}
            />
          )}
          {suggestion?.source === "template" && !sentText && <Text style={styles.note}>Template draft (no LLM)</Text>}
          {error && <Text style={styles.error}>{error}</Text>}

          {!sentText && (
            <View style={styles.actions}>
              <Pressable style={({ pressed }) => [styles.secondary, pressed && styles.pressed]} onPress={makeDraft} disabled={loading}>
                <Text style={styles.secondaryText}>New draft</Text>
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.primary, (pressed || loading || !draft.trim()) && styles.dim]}
                onPress={() => onSend(draft.trim())}
                disabled={loading || !draft.trim()}
              >
                <Text style={styles.primaryText}>Send</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.bg },
  bar: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 16, paddingVertical: 10,
    backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  barText: { fontSize: 13, color: COLORS.muted },
  link: { fontSize: 14, color: COLORS.primary, fontWeight: "600" },
  loader: { marginTop: 20 },
  error: { color: "#B42318", fontSize: 14, padding: 16 },
  list: { padding: 12, gap: 8 },
  row: {
    flexDirection: "row", backgroundColor: COLORS.card, borderRadius: 12, overflow: "hidden",
    borderWidth: 1, borderColor: COLORS.border,
  },
  rowDone: { opacity: 0.55 },
  pressed: { opacity: 0.7 },
  stripe: { width: 5 },
  rowBody: { flex: 1, padding: 12, gap: 6 },
  rowHead: { flexDirection: "row", justifyContent: "space-between" },
  airline: { fontSize: 12, fontWeight: "700", color: COLORS.muted },
  emo: { fontSize: 12, color: COLORS.text },
  done: { fontSize: 12, color: "#2E7D32", fontWeight: "700" },
  rowText: { fontSize: 14, color: COLORS.text },
  sheetHead: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16,
    backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  sheetTitle: { fontSize: 16, fontWeight: "700", color: COLORS.text },
  headSpacer: { width: 40 },
  sheet: { padding: 16, gap: 12 },
  card: { backgroundColor: COLORS.card, borderRadius: 12, padding: 14, gap: 8, borderWidth: 1, borderColor: COLORS.border },
  message: { fontSize: 15, color: COLORS.text },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  emoTag: { borderRadius: 999, paddingVertical: 2, paddingHorizontal: 8 },
  emoTagText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  label: { fontSize: 13, fontWeight: "600", color: COLORS.muted },
  draft: {
    minHeight: 120, backgroundColor: COLORS.card, borderRadius: 12, borderWidth: 1, borderColor: COLORS.border,
    padding: 12, fontSize: 15, color: COLORS.text, textAlignVertical: "top",
  },
  note: { fontSize: 11, color: COLORS.muted, fontStyle: "italic" },
  actions: { flexDirection: "row", gap: 10 },
  secondary: {
    flex: 1, borderRadius: 12, paddingVertical: 13, alignItems: "center", borderWidth: 1, borderColor: COLORS.primary,
  },
  secondaryText: { color: COLORS.primary, fontSize: 15, fontWeight: "600" },
  primary: { flex: 1, borderRadius: 12, paddingVertical: 13, alignItems: "center", backgroundColor: COLORS.primary },
  primaryText: { color: "#fff", fontSize: 15, fontWeight: "600" },
  dim: { opacity: 0.5 },
});
