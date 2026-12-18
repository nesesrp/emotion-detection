import { useEffect, useState, type ReactNode } from "react";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";

import { API_URL, getHealth, type Health } from "../api";
import { useAppState, type AgentStatus } from "../state";
import { BRAND, COLORS } from "../theme";

const STATUS: Record<AgentStatus, { label: string; color: string }> = {
  online: { label: "Online", color: "#2E7D32" },
  away: { label: "Away", color: "#F2A900" },
  offline: { label: "Offline", color: "#8A94A6" },
};

const DEPARTMENTS = ["Customer Relations", "Baggage Services", "Rebooking Desk", "Reservations", "In-flight Services"];

// Profile tab: the agent's card, today's numbers and all settings (saved on the phone).
export default function ProfileScreen() {
  const { profile, settings, stats, updateProfile, updateSettings, resetStats, notify } = useAppState();
  const [editing, setEditing] = useState(false);
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState(false);

  async function checkServer() {
    setHealthError(false);
    try {
      setHealth(await getHealth());
    } catch {
      setHealth(null);
      setHealthError(true);
    }
  }

  useEffect(() => { checkServer(); }, []);

  const initials = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?";
  const avgSat = stats.satisfaction.length
    ? (stats.satisfaction.reduce((a, b) => a + b, 0) / stats.satisfaction.length).toFixed(1)
    : "–";

  return (
    <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
      {/* Agent card */}
      <View style={styles.profileCard}>
        <View style={styles.avatar}><Text style={styles.avatarText}>{initials}</Text></View>
        <View style={styles.flex}>
          {editing ? (
            <>
              <TextInput style={styles.input} value={profile.name} onChangeText={(name) => updateProfile({ name })} placeholder="Name" />
              <TextInput style={styles.input} value={profile.role} onChangeText={(role) => updateProfile({ role })} placeholder="Role" />
            </>
          ) : (
            <>
              <Text style={styles.name}>{profile.name}</Text>
              <Text style={styles.role}>{profile.role} · {BRAND.name}</Text>
            </>
          )}
          <View style={styles.statusRow}>
            {(Object.keys(STATUS) as AgentStatus[]).map((s) => (
              <Pressable key={s} onPress={() => updateProfile({ status: s })}
                style={[styles.statusChip, profile.status === s && { borderColor: STATUS[s].color, backgroundColor: COLORS.card }]}>
                <View style={[styles.dot, { backgroundColor: STATUS[s].color }]} />
                <Text style={[styles.statusText, profile.status === s && styles.statusActive]}>{STATUS[s].label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
        <Pressable onPress={() => setEditing((e) => !e)} hitSlop={8}>
          <Ionicons name={editing ? "checkmark-circle" : "create-outline"} size={24} color={COLORS.primary} />
        </Pressable>
      </View>

      {editing && (
        <Section title="Department">
          <View style={styles.chips}>
            {DEPARTMENTS.map((d) => (
              <Pressable key={d} onPress={() => updateProfile({ department: d })}
                style={[styles.chip, profile.department === d && styles.chipActive]}>
                <Text style={[styles.chipText, profile.department === d && styles.chipTextActive]}>{d}</Text>
              </Pressable>
            ))}
          </View>
        </Section>
      )}
      {!editing && <Text style={styles.dept}><Ionicons name="business-outline" size={13} /> {profile.department}</Text>}

      {/* Today */}
      <Section title="Today" right={<Pressable onPress={resetStats} hitSlop={8}><Text style={styles.link}>Reset</Text></Pressable>}>
        <View style={styles.stats}>
          <Stat icon="chatbubbles-outline" value={String(stats.chats)} label="Chats" />
          <Stat icon="people-outline" value={String(stats.handoffs)} label="Handovers" />
          <Stat icon="mail-outline" value={String(stats.inboxReplies)} label="Replies" />
          <Stat icon="star-outline" value={avgSat} label="Avg. satisfaction" />
        </View>
        <Text style={styles.hint}>Satisfaction is saved when you start a new chat in the Assistant tab.</Text>
      </Section>

      {/* Notifications */}
      <Section title="Notifications">
        <Toggle icon="phone-portrait-outline" label="Phone notifications" detail="Show banners, not only the in-app list"
          value={settings.systemNotifications} onChange={(v) => updateSettings({ systemNotifications: v })} />
        <Toggle icon="people-outline" label="Chat handed over" detail="When the assistant passes a chat to an agent"
          value={settings.notifyHandoff} onChange={(v) => updateSettings({ notifyHandoff: v })} />
        <Toggle icon="trending-down-outline" label="Low satisfaction" detail="Estimated satisfaction 2/5 or lower"
          value={settings.notifyLowSatisfaction} onChange={(v) => updateSettings({ notifyLowSatisfaction: v })} />
        <Toggle icon="alert-circle-outline" label="Urgent inbox messages" detail="Angry or worried customers waiting"
          value={settings.notifyUrgentInbox} onChange={(v) => updateSettings({ notifyUrgentInbox: v })} last />
        <Pressable style={styles.button} onPress={() => notify("test", "Test notification", "Notifications are working.")}>
          <Ionicons name="notifications-outline" size={16} color={COLORS.primary} />
          <Text style={styles.buttonText}>Send a test notification</Text>
        </Pressable>
      </Section>

      {/* Assistant */}
      <Section title="Assistant">
        <View style={styles.row}>
          <Ionicons name="hand-left-outline" size={20} color={COLORS.primary} />
          <View style={styles.flex}>
            <Text style={styles.rowLabel}>Hand over after</Text>
            <Text style={styles.rowDetail}>Angry customer messages in a row</Text>
          </View>
          <View style={styles.stepper}>
            <Pressable onPress={() => updateSettings({ handoffAfter: Math.max(2, settings.handoffAfter - 1) })} hitSlop={6}>
              <Ionicons name="remove-circle-outline" size={26} color={COLORS.primary} />
            </Pressable>
            <Text style={styles.stepValue}>{settings.handoffAfter}</Text>
            <Pressable onPress={() => updateSettings({ handoffAfter: Math.min(5, settings.handoffAfter + 1) })} hitSlop={6}>
              <Ionicons name="add-circle-outline" size={26} color={COLORS.primary} />
            </Pressable>
          </View>
        </View>
        <Toggle icon="sparkles-outline" label="AI-written replies (Gemini)" detail="Off: fixed template replies"
          value={settings.useLlm} onChange={(v) => updateSettings({ useLlm: v })} last />
      </Section>

      {/* Display */}
      <Section title="Display">
        <Toggle icon="bar-chart-outline" label="Emotion scores" detail="Bars on the Analyze screen"
          value={settings.showScores} onChange={(v) => updateSettings({ showScores: v })} />
        <Toggle icon="pricetags-outline" label="Topic and department tags" detail="On messages, chats and the inbox"
          value={settings.showTopics} onChange={(v) => updateSettings({ showTopics: v })} last />
      </Section>

      {/* Server */}
      <Section title="Server" right={<Pressable onPress={checkServer} hitSlop={8}><Text style={styles.link}>Check</Text></Pressable>}>
        <Info label="Address" value={API_URL} />
        <Info label="Status" value={health ? "Connected" : healthError ? "Not reachable" : "Checking…"}
          color={health ? "#2E7D32" : healthError ? "#C62828" : COLORS.muted} />
        <Info label="AI model" value={health ? (health.llm ?? "none (template replies)") : "–"} last />
      </Section>

      {/* About */}
      <Section title="About">
        <Info label="App" value="EmoLens 1.0" />
        <Info label="Emotion model" value="DistilBERT, 5 emotions" />
        <Info label="Topic model" value="TF-IDF + logistic regression, 9 topics" />
        <Info label="Data" value="GoEmotions, SemEval-2018, Twitter US Airline" last />
        <Text style={styles.hint}>
          {BRAND.name} is a fictional airline for this demo. Messages are analysed on the server and are not stored.
          Satisfaction is estimated from the customer's mood, not from a survey.
        </Text>
      </Section>
    </ScrollView>
  );
}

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

function Toggle({ icon, label, detail, value, onChange, last }: {
  icon: keyof typeof Ionicons.glyphMap; label: string; detail: string; value: boolean; onChange: (v: boolean) => void; last?: boolean;
}) {
  return (
    <View style={[styles.row, !last && styles.rowBorder]}>
      <Ionicons name={icon} size={20} color={COLORS.primary} />
      <View style={styles.flex}>
        <Text style={styles.rowLabel}>{label}</Text>
        <Text style={styles.rowDetail}>{detail}</Text>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: COLORS.accent, false: COLORS.border }} />
    </View>
  );
}

function Stat({ icon, value, label }: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Ionicons name={icon} size={18} color={COLORS.accent} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function Info({ label, value, color, last }: { label: string; value: string; color?: string; last?: boolean }) {
  return (
    <View style={[styles.info, !last && styles.rowBorder]}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={[styles.infoValue, color ? { color } : null]} numberOfLines={1}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { padding: 16, gap: 14, paddingBottom: 32 },
  flex: { flex: 1 },
  profileCard: {
    flexDirection: "row", gap: 14, alignItems: "flex-start", backgroundColor: COLORS.primaryLight,
    borderRadius: 16, padding: 16,
  },
  avatar: {
    width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.primary, alignItems: "center", justifyContent: "center",
    borderWidth: 3, borderColor: COLORS.accent,
  },
  avatarText: { color: "#fff", fontSize: 20, fontWeight: "800" },
  name: { fontSize: 19, fontWeight: "800", color: COLORS.text },
  role: { fontSize: 13, color: COLORS.muted, marginTop: 2 },
  input: {
    backgroundColor: COLORS.card, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border,
    paddingHorizontal: 10, paddingVertical: 6, fontSize: 15, color: COLORS.text, marginBottom: 6,
  },
  statusRow: { flexDirection: "row", gap: 6, marginTop: 10, flexWrap: "wrap" },
  statusChip: {
    flexDirection: "row", alignItems: "center", gap: 5, borderRadius: 999, borderWidth: 1, borderColor: "transparent",
    paddingVertical: 3, paddingHorizontal: 8,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 12, color: COLORS.muted },
  statusActive: { color: COLORS.text, fontWeight: "700" },
  dept: { fontSize: 13, color: COLORS.muted, marginTop: -6, marginLeft: 4 },
  section: { gap: 6 },
  sectionHead: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", paddingHorizontal: 4 },
  sectionTitle: { fontSize: 13, fontWeight: "700", color: COLORS.muted, textTransform: "uppercase", letterSpacing: 0.6 },
  link: { fontSize: 13, color: COLORS.primary, fontWeight: "600" },
  card: { backgroundColor: COLORS.card, borderRadius: 14, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 14 },
  row: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12 },
  rowBorder: { borderBottomWidth: 1, borderBottomColor: COLORS.border },
  rowLabel: { fontSize: 15, color: COLORS.text, fontWeight: "500" },
  rowDetail: { fontSize: 12, color: COLORS.muted, marginTop: 1 },
  stepper: { flexDirection: "row", alignItems: "center", gap: 8 },
  stepValue: { fontSize: 17, fontWeight: "700", color: COLORS.text, minWidth: 16, textAlign: "center" },
  button: {
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, marginVertical: 12,
    borderRadius: 10, borderWidth: 1, borderColor: COLORS.primary, paddingVertical: 10,
  },
  buttonText: { color: COLORS.primary, fontSize: 14, fontWeight: "600" },
  stats: { flexDirection: "row", paddingVertical: 14 },
  stat: { flex: 1, alignItems: "center", gap: 2 },
  statValue: { fontSize: 20, fontWeight: "800", color: COLORS.text },
  statLabel: { fontSize: 11, color: COLORS.muted, textAlign: "center" },
  hint: { fontSize: 12, color: COLORS.muted, paddingBottom: 12, lineHeight: 17 },
  info: { flexDirection: "row", justifyContent: "space-between", gap: 12, paddingVertical: 12 },
  infoLabel: { fontSize: 14, color: COLORS.muted },
  infoValue: { flexShrink: 1, fontSize: 14, color: COLORS.text, fontWeight: "500", textAlign: "right" },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 6, paddingVertical: 12 },
  chip: { borderRadius: 999, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 6, paddingHorizontal: 10 },
  chipActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  chipText: { fontSize: 13, color: COLORS.text },
  chipTextActive: { color: "#fff", fontWeight: "600" },
});
