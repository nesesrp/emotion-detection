import { useEffect, useState, type ReactNode } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";

import { API_URL, getHealth, type Health } from "../api";
import { useAppState } from "../state";
import { BRAND, COLORS } from "../theme";

// Model results on held-out test data (see the project report).
const RESULTS: [string, string][] = [
  ["Emotion model", "DistilBERT, 5 emotions"],
  ["Trained on", "GoEmotions (Reddit) + SemEval-2018 (tweets)"],
  ["Macro F1, GoEmotions test", "0.670"],
  ["Macro F1, SemEval tweet test", "0.550"],
  ["Airline tweets, sentiment agreement", "0.687 Macro F1"],
  ["Sentiment check model", "0.782 Macro F1"],
  ["Topic model (9 topics)", "0.585 Macro F1"],
];

// Settings: profile, reply mode, handover limit, demo mode, notifications, data, model results, server status.
export default function SettingsScreen() {
  const { settings, updateSettings, clearHistory, loadSamples, history, profile, updateProfile, fullName } = useAppState();
  const [editing, setEditing] = useState(false);
  // First letters of the name, shown in the profile circle.
  const initials = [profile.firstName, profile.lastName].map((w) => w.trim()[0]?.toUpperCase() ?? "").join("");
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState(false);

  // Calls GET /health to see if the backend is running; also runs once when the screen loads.
  async function checkServer() {
    setHealthError(false);
    try { setHealth(await getHealth()); } catch { setHealth(null); setHealthError(true); }
  }
  useEffect(() => { checkServer(); }, []);

  // Asks for confirmation before the chat history is deleted.
  function reset() {
    Alert.alert("Reset data?", `This deletes all ${history.length} chats from this phone. Settings are kept.`, [
      { text: "Cancel", style: "cancel" },
      { text: "Delete chats", style: "destructive", onPress: clearHistory },
    ]);
  }

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      <Section title="Profile" right={
        <Pressable onPress={() => setEditing(!editing)} hitSlop={8}><Text style={styles.link}>{editing ? "Done" : "Edit"}</Text></Pressable>
      }>
        <View style={styles.profile}>
          <View style={styles.avatar}>
            {initials ? <Text style={styles.avatarText}>{initials}</Text> : <Ionicons name="person" size={26} color="#fff" />}
          </View>
          {editing ? (
            <View style={styles.flex}>
              <TextInput style={styles.input} value={profile.firstName} onChangeText={(firstName) => updateProfile({ firstName })}
                placeholder="First name" placeholderTextColor={COLORS.muted} autoCapitalize="words" maxLength={40} />
              <TextInput style={styles.input} value={profile.lastName} onChangeText={(lastName) => updateProfile({ lastName })}
                placeholder="Last name" placeholderTextColor={COLORS.muted} autoCapitalize="words" maxLength={40}
                onSubmitEditing={() => setEditing(false)} />
            </View>
          ) : (
            <Pressable style={styles.flex} onPress={() => setEditing(true)}>
              <Text style={styles.name}>{fullName || "Add your name"}</Text>
              <Text style={styles.detail}>
                {fullName ? `The assistant and agents greet you as ${profile.firstName.trim() || fullName}` : "So the assistant and agents can greet you by name"}
              </Text>
            </Pressable>
          )}
        </View>
      </Section>

      {/* Gemini or template replies, and the number of angry messages before a handover (1-5). */}
      <Section title="Replies">
        <View style={[styles.row, styles.rowBorder]}>
          <Ionicons name="sparkles-outline" size={20} color={COLORS.primary} />
          <View style={styles.flex}>
            <Text style={styles.label}>Reply mode</Text>
            <Text style={styles.detail}>Gemini writes the text; templates work offline</Text>
          </View>
          <View style={styles.segment}>
            {([["Gemini", true], ["Template", false]] as const).map(([label, value]) => (
              <Pressable key={label} onPress={() => updateSettings({ useLlm: value })}
                style={[styles.segBtn, settings.useLlm === value && styles.segOn]}>
                <Text style={[styles.segText, settings.useLlm === value && styles.segTextOn]}>{label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <View style={styles.row}>
          <Ionicons name="people-outline" size={20} color={COLORS.primary} />
          <View style={styles.flex}>
            <Text style={styles.label}>Hand over after</Text>
            <Text style={styles.detail}>Angry messages in a row before a human agent joins (1 = at once)</Text>
          </View>
          <View style={styles.stepper}>
            <Pressable onPress={() => updateSettings({ handoffAfter: Math.max(1, settings.handoffAfter - 1) })} hitSlop={6}>
              <Ionicons name="remove-circle-outline" size={26} color={COLORS.primary} />
            </Pressable>
            <Text style={styles.stepValue}>{settings.handoffAfter}</Text>
            <Pressable onPress={() => updateSettings({ handoffAfter: Math.min(5, settings.handoffAfter + 1) })} hitSlop={6}>
              <Ionicons name="add-circle-outline" size={26} color={COLORS.primary} />
            </Pressable>
          </View>
        </View>
      </Section>

      <Section title="Demo">
        <Toggle icon="eye-outline" label="Demo mode" detail="Emotion strip, emotion tags, stars and word highlighting (same as the eye icon)"
          value={settings.demoMode} onChange={(v) => updateSettings({ demoMode: v })} />
        <Toggle icon="chatbubble-ellipses-outline" label="Example messages" detail="Ready-made messages in an empty chat"
          value={settings.showSuggestions} onChange={(v) => updateSettings({ showSuggestions: v })} last />
      </Section>

      <Section title="Notifications">
        <Toggle icon="people-outline" label="Agent joins" detail="When the chat is handed over"
          value={settings.notifyHandoff} onChange={(v) => updateSettings({ notifyHandoff: v })} />
        <Toggle icon="sad-outline" label="Low satisfaction" detail="When the estimate drops to 2 stars or less"
          value={settings.notifyLowSatisfaction} onChange={(v) => updateSettings({ notifyLowSatisfaction: v })} last />
      </Section>

      <Section title="Data">
        <Pressable style={[styles.row, styles.rowBorder]} onPress={loadSamples}>
          <Ionicons name="albums-outline" size={20} color={COLORS.primary} />
          <Text style={[styles.label, styles.flex]}>Load sample chats</Text>
        </Pressable>
        <Pressable style={styles.row} onPress={reset}>
          <Ionicons name="trash-outline" size={20} color="#C62828" />
          <Text style={[styles.label, styles.flex, { color: "#C62828" }]}>Reset data (delete chat history)</Text>
        </Pressable>
      </Section>

      {/* Test results of the models (same numbers as in the report). */}
      <Section title="About">
        {RESULTS.map(([k, v], i) => <Info key={k} label={k} value={v} last={i === RESULTS.length - 1} />)}
        <Text style={styles.hint}>
          Macro F1 on held-out test sets. The assistant's tone follows the detected emotion; tap "why?" under a message
          in demo mode to see the words behind it.
        </Text>
      </Section>

      <Section title="Server" right={<Pressable onPress={checkServer} hitSlop={8}><Text style={styles.link}>Check</Text></Pressable>}>
        <Info label="Address" value={API_URL} />
        <Info label="Status" value={health ? "Connected" : healthError ? "Not reachable" : "Checking…"}
          color={health ? "#2E7D32" : healthError ? "#C62828" : COLORS.muted} />
        <Info label="AI model" value={health ? (health.llm ?? "none (template replies)") : "–"} last />
      </Section>

      <Text style={styles.footer}>
        {BRAND.name} is a fictional airline. CEN419 Data Science and Analytics final project, December 2026.
        Messages are analysed on the server and not stored there; the chat history stays on this phone.
      </Text>
    </ScrollView>
  );
}

// A titled group of settings.
function Section({ title, right, children }: { title: string; right?: ReactNode; children: ReactNode }) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {right}
      </View>
      <View style={styles.card}>{children}</View>
    </View>
  );
}

// One setting with an on/off switch.
function Toggle({ icon, label, detail, value, onChange, last }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; detail: string; value: boolean; onChange: (v: boolean) => void; last?: boolean;
}) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <Ionicons name={icon} size={20} color={COLORS.primary} />
      <View style={styles.flex}>
        <Text style={styles.label}>{label}</Text>
        <Text style={styles.detail}>{detail}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: COLORS.accent, false: COLORS.border }} />
    </View>
  );
}

// One line with a name and a value.
function Info({ label, value, color, last }: { label: string; value: string; color?: string; last?: boolean }) {
  return (
    <View style={[styles.info, !last && styles.rowBorder]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, color ? { color } : null]}>{value}</Text>
    </View>
  );
}

// Colours, sizes and spacing of this screen (appearance only, no logic).
const styles = StyleSheet.create({
  page: { padding: 16, gap: 18, paddingBottom: 40 },
  profile: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center" },
  avatarText: { color: "#fff", fontSize: 19, fontWeight: "800" },
  name: { fontSize: 18, fontWeight: "700", color: COLORS.text },
  input: {
    backgroundColor: COLORS.bg, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 15,
    color: COLORS.text, marginVertical: 3,
  },
  flex: { flex: 1 },
  section: { gap: 6 },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 4 },
  sectionTitle: { fontSize: 13, fontWeight: "700", color: COLORS.muted, textTransform: "uppercase", letterSpacing: 0.5 },
  link: { fontSize: 13, color: COLORS.primary, fontWeight: "700" },
  card: { backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  label: { fontSize: 15, color: COLORS.text, fontWeight: "500" },
  detail: { fontSize: 12, color: COLORS.muted, marginTop: 2 },
  segment: { flexDirection: "row", backgroundColor: COLORS.bg, borderRadius: 999, padding: 3 },
  segBtn: { paddingVertical: 5, paddingHorizontal: 10, borderRadius: 999 },
  segOn: { backgroundColor: COLORS.primary },
  segText: { fontSize: 12, fontWeight: "700", color: COLORS.muted },
  segTextOn: { color: "#fff" },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepValue: { fontSize: 17, fontWeight: "800", color: COLORS.text, minWidth: 16, textAlign: "center" },
  info: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 10 },
  infoLabel: { fontSize: 14, color: COLORS.muted, flexShrink: 1 },
  infoValue: { fontSize: 14, color: COLORS.text, fontWeight: "600", textAlign: "right", flexShrink: 1 },
  hint: { fontSize: 12, color: COLORS.muted, paddingBottom: 12 },
  footer: { fontSize: 12, color: COLORS.muted, textAlign: "center", paddingHorizontal: 10 },
});
