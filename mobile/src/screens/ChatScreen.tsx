import { useEffect, useRef, useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import {
  ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from "react-native";

import { actionReply } from "../actions";
import { chat, type Emotion, type Topic } from "../api";
import { EmotionStrip, MessageBubble } from "../components/ChatParts";
import { moodOutcome } from "../mood";
import { useAppState, type Bubble, type Conversation } from "../state";
import { BRAND, COLORS } from "../theme";

// First bubble of every chat; its text is filled in when it is shown.
const WELCOME: Bubble = { id: 0, role: "assistant", text: "" };
// The greeting uses the first name from the profile when there is one.
const welcomeText = (firstName: string) =>
  `Hi${firstName ? ` ${firstName}` : ""}! I'm the ${BRAND.name} virtual assistant. How can I help you with your trip today?`;

// The same problem in four moods: the replies show how the assistant adapts to the emotion.
const SUGGESTIONS = [
  "You lost my bag AGAIN, worst airline ever!",
  "My bag didn't arrive and I'm really scared, my medication is inside",
  "My flight was cancelled and I'm going to miss my best friend's wedding",
  "The crew was wonderful today, thank you!",
];

// The human agent is simulated: a random name joins 2.5 seconds after the handover.
const AGENT_NAMES = ["Alex", "Maya", "Sam", "Deniz"];
const AGENT_DELAY_MS = 2500;
// Unique id for each conversation (time + random letters).
const newId = () => `c-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

// The app's main screen: a chat with an assistant that changes how it answers with the customer's emotion.
export default function ChatScreen() {
  // State: messages on the screen, text being typed, waiting for the server, error, and the agent after a handover.
  const [bubbles, setBubbles] = useState<Bubble[]>([WELCOME]);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [agent, setAgent] = useState<{ name: string; department: string } | null>(null);
  // Refs keep values between renders without redrawing the screen: chat id, next bubble id, notification already sent.
  const conv = useRef({ id: newId(), startedAt: Date.now() });
  const nextId = useRef(1);
  const lowNotified = useRef(false);
  const list = useRef<FlatList<Bubble>>(null);
  const { settings, notify, saveConversation, profile, fullName } = useAppState();
  const firstName = profile.firstName.trim();
  // The welcome line always shows the current first name from the profile.
  const shown = bubbles.map((b) => (b.id === WELCOME.id ? { ...b, text: welcomeText(firstName) } : b));
  const demo = settings.demoMode;

  // Customer messages the model analysed (taps on action buttons are not messages).
  const customer = bubbles.filter((b) => b.role === "user" && !b.action);
  const emotions = customer.filter((b) => b.emotion).map((b) => b.emotion as Emotion);
  // Same rule as the backend: the most confident specific topic is the conversation's topic.
  const topic = customer.map((b) => b.topic).filter((t) => t && t.topic !== "other")
    .reduce<Topic | null>((best, t) => (!best || t!.confidence > best.confidence ? t! : best), null)
    ?? [...customer].reverse().find((b) => b.topic)?.topic ?? null;
  // Action buttons are only shown under the newest reply.
  const lastWithActions = [...bubbles].reverse().find((b) => b.role !== "user")?.id;

  // Keep the history up to date while chatting.
  useEffect(() => {
    if (!customer.length || loading) return;
    const c: Conversation = {
      id: conv.current.id, startedAt: conv.current.startedAt, updatedAt: Date.now(),
      bubbles: shown, topic, emotions, agent,
    };
    saveConversation(c);
  }, [bubbles, agent, loading]);

  // Adds one bubble to the chat.
  const add = (b: Omit<Bubble, "id">) => {
    const bubble = { ...b, id: nextId.current++ };
    setBubbles((prev) => [...prev, bubble]);
    return bubble;
  };

  // Sends the customer's message to the backend and shows the reply.
  async function send(input = text) {
    const message = input.trim();
    if (!message || loading) return;
    // Show the customer's message at once, before the server answers.
    const userBubble: Bubble = { id: nextId.current++, role: "user", text: message };
    const history = [...bubbles, userBubble];
    setBubbles(history);
    setText("");
    setLoading(true);
    setError(null);
    try {
      // The welcome line and action taps are UI only; the backend gets the real conversation.
      const conversation = history
        .filter((b) => b.id !== WELCOME.id && !b.action && !b.demo && !b.summary)
        .map((b) => ({ role: b.role === "user" ? "user" as const : "assistant" as const, text: b.text }));
      // POST /chat: the server returns the reply, emotion, topic, buttons and the handover decision.
      const res = await chat(conversation, {
        handoffAfter: settings.handoffAfter, useLlm: settings.useLlm, agent: agent ?? undefined, customerName: fullName,
      });
      // Add the detected emotion to the customer's bubble, then add the reply as a new bubble.
      setBubbles((prev) => [
        ...prev.map((b) => (b.id === userBubble.id ? { ...b, emotion: res.emotion, topic: res.topic } : b)),
        {
          id: nextId.current++, role: agent ? "agent" : "assistant", agentName: agent?.name, text: res.reply,
          template: res.source === "template", actions: res.actions, summary: res.agent_summary,
        },
      ]);
      // Handover: choose an agent, send a notification and let the agent greet the customer after a short delay.
      if (res.handoff && res.agent_summary) {
        const joined = { name: AGENT_NAMES[Math.floor(Math.random() * AGENT_NAMES.length)], department: res.agent_summary.department };
        setAgent(joined);
        notify("handoff", `${joined.name} from ${joined.department} is joining`, res.agent_summary.text);
        const ref = res.agent_summary.booking_reference;
        setTimeout(() => add({
          role: "agent", agentName: joined.name,
          text: `Hi${firstName ? ` ${firstName}` : ""}, I'm ${joined.name} from ${joined.department}. I've read your conversation${ref ? ` about booking ${ref}` : ""}. `
            + "I'm sorry for the trouble, I'll take it from here.",
        }), AGENT_DELAY_MS);
      }
      // Estimated satisfaction of 2 or less: send one warning per chat.
      const outcome = moodOutcome(res.user_emotions);
      if (outcome && outcome.score <= 2 && !lowNotified.current) {
        lowNotified.current = true;
        notify("low_satisfaction", `Low satisfaction: ${outcome.title}`, `Estimated ${outcome.score}/5. ${outcome.detail}`);
      }
    // Server not reachable: show an error and put the text back into the input box.
    } catch {
      setError("Could not reach the server. Is the backend running?");
      setBubbles((prev) => prev.filter((b) => b.id !== userBubble.id));
      setText(message);
    } finally {
      setLoading(false);
    }
  }

  // A tapped action: shown as the customer's choice, answered with a (demo) confirmation.
  function runAction(action: string) {
    add({ role: "user", text: action, action: true });
    const { text: reply } = actionReply(action, customer.map((b) => b.text));
    setTimeout(() => add({ role: agent ? "agent" : "assistant", agentName: agent?.name, text: reply, demo: true }), 500);
  }

  // Starts an empty chat; the old one stays in the history.
  function newChat() {
    conv.current = { id: newId(), startedAt: Date.now() };
    lowNotified.current = false;
    setAgent(null);
    setBubbles([WELCOME]);
    setError(null);
    setText("");
  }

  return (
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 100 : 0}>
      {/* Top line: mood strip in demo mode, otherwise who the customer is chatting with, plus the "New" button. */}
      <View style={styles.top}>
        {demo ? <View style={styles.flex}><EmotionStrip emotions={emotions} /></View> : (
          <Text style={styles.topText}>
            {agent ? `Chatting with ${agent.name} · ${agent.department}` : "Virtual assistant · replies in seconds"}
          </Text>
        )}
        <Pressable onPress={newChat} hitSlop={8} style={styles.newBtn}>
          <Ionicons name="create-outline" size={18} color={COLORS.primary} />
          <Text style={styles.newText}>New</Text>
        </Pressable>
      </View>

      {/* List of the messages; it scrolls to the end when a new one arrives. Example messages are shown in an empty chat. */}
      <FlatList
        ref={list}
        style={styles.flex}
        data={shown}
        keyExtractor={(b) => String(b.id)}
        contentContainerStyle={styles.list}
        onContentSizeChange={() => list.current?.scrollToEnd({ animated: true })}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <MessageBubble bubble={item} demo={demo} showActions={item.id === lastWithActions && !loading} onAction={runAction} />
        )}
        ListFooterComponent={
          <View style={styles.footer}>
            {loading && <ActivityIndicator color={COLORS.primary} />}
            {error && <Text style={styles.error}>{error}</Text>}
            {!customer.length && !loading && settings.showSuggestions && (
              <>
                <Text style={styles.tryLabel}>Try one of these</Text>
                {SUGGESTIONS.map((s) => (
                  <Pressable key={s} style={({ pressed }) => [styles.chip, pressed && styles.pressed]} onPress={() => send(s)}>
                    <Text style={styles.chipText}>{s}</Text>
                  </Pressable>
                ))}
              </>
            )}
          </View>
        }
      />

      {/* Input box and send button; the button is off while waiting or when the box is empty. */}
      <View style={styles.inputRow}>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder={agent ? `Message ${agent.name}` : "Type a message"}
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

// Colours, sizes and spacing of this screen (appearance only, no logic).
const styles = StyleSheet.create({
  flex: { flex: 1 },
  top: {
    flexDirection: "row", alignItems: "center", backgroundColor: COLORS.card,
    borderBottomWidth: 1, borderBottomColor: COLORS.border, paddingRight: 12,
  },
  topText: { flex: 1, fontSize: 13, color: COLORS.muted, paddingHorizontal: 16, paddingVertical: 10 },
  newBtn: { flexDirection: "row", alignItems: "center", gap: 3 },
  newText: { fontSize: 13, color: COLORS.primary, fontWeight: "700" },
  list: { padding: 16, gap: 12 },
  footer: { gap: 8 },
  tryLabel: { alignSelf: "flex-end", fontSize: 12, color: COLORS.muted, fontWeight: "600" },
  chip: {
    alignSelf: "flex-end", maxWidth: "88%", backgroundColor: COLORS.card, borderRadius: 16, borderWidth: 1,
    borderColor: COLORS.border, paddingVertical: 8, paddingHorizontal: 12,
  },
  chipText: { fontSize: 13, color: COLORS.primary },
  pressed: { opacity: 0.6 },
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
