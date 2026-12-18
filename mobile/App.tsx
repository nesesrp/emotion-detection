import { useState } from "react";
import { StatusBar } from "expo-status-bar";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import AnalyzeScreen from "./src/screens/AnalyzeScreen";
import ChatScreen from "./src/screens/ChatScreen";
import InboxScreen from "./src/screens/InboxScreen";
import { COLORS } from "./src/theme";

const TABS = [
  { key: "analyze", label: "Analyze", icon: "🔍" },
  { key: "chat", label: "Chat", icon: "💬" },
  { key: "inbox", label: "Inbox", icon: "📥" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function App() {
  const [tab, setTab] = useState<Tab>("analyze");
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <Text style={styles.brand}>EmoLens</Text>
          <Text style={styles.tagline}>Emotion-aware airline support</Text>
        </View>
        {/* Both screens stay mounted so the chat keeps its history when switching tabs. */}
        <View style={[styles.body, tab !== "analyze" && styles.hidden]}><AnalyzeScreen /></View>
        <View style={[styles.body, tab !== "chat" && styles.hidden]}><ChatScreen /></View>
        <View style={[styles.body, tab !== "inbox" && styles.hidden]}><InboxScreen /></View>
        <View style={styles.tabBar}>
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <Pressable key={t.key} style={styles.tab} onPress={() => setTab(t.key)}>
                <Text style={styles.tabIcon}>{t.icon}</Text>
                <Text style={[styles.tabLabel, active && styles.tabActive]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: COLORS.bg },
  header: { paddingHorizontal: 20, paddingVertical: 12, backgroundColor: COLORS.primary },
  brand: { color: "#fff", fontSize: 20, fontWeight: "800" },
  tagline: { color: "#C9D6F0", fontSize: 12 },
  body: { flex: 1 },
  hidden: { display: "none" },
  tabBar: { flexDirection: "row", backgroundColor: COLORS.card, borderTopWidth: 1, borderTopColor: COLORS.border },
  tab: { flex: 1, alignItems: "center", paddingVertical: 8, gap: 2 },
  tabIcon: { fontSize: 18 },
  tabLabel: { fontSize: 12, color: COLORS.muted, fontWeight: "600" },
  tabActive: { color: COLORS.primary },
});
