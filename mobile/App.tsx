import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import AnalyzeScreen from "./src/screens/AnalyzeScreen";
import ChatScreen from "./src/screens/ChatScreen";
import InboxScreen from "./src/screens/InboxScreen";
import { BRAND, COLORS } from "./src/theme";

const TABS = [
  { key: "analyze", label: "Analyze", icon: "analytics", title: "Message analysis" },
  { key: "chat", label: "Assistant", icon: "chatbubbles", title: "Virtual assistant" },
  { key: "inbox", label: "Inbox", icon: "mail-unread", title: "Agent inbox" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function App() {
  const [tab, setTab] = useState<Tab>("analyze");
  const current = TABS.find((t) => t.key === tab)!;
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      {/* Top safe area takes the header colour so the light status bar is readable. */}
      <SafeAreaView style={styles.top} edges={["top"]}>
        <View style={styles.header}>
          <View style={styles.logo}>
            <Ionicons name="airplane" size={20} color={COLORS.primary} style={styles.plane} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.brand}>{BRAND.name}</Text>
            <Text style={styles.tagline}>{BRAND.team} · {current.title}</Text>
          </View>
          <View style={styles.badge}>
            <Text style={styles.badgeText}>EmoLens AI</Text>
          </View>
        </View>
        <View style={styles.stripe} />
      </SafeAreaView>

      <View style={styles.root}>
        {/* All screens stay mounted so the chat and inbox keep their state when switching tabs. */}
        <View style={[styles.body, tab !== "analyze" && styles.hidden]}><AnalyzeScreen /></View>
        <View style={[styles.body, tab !== "chat" && styles.hidden]}><ChatScreen /></View>
        <View style={[styles.body, tab !== "inbox" && styles.hidden]}><InboxScreen /></View>
      </View>

      <SafeAreaView style={styles.tabSafe} edges={["bottom"]}>
        <View style={styles.tabBar}>
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <Pressable key={t.key} style={styles.tab} onPress={() => setTab(t.key)}>
                <View style={[styles.tabPill, active && styles.tabPillActive]}>
                  <Ionicons
                    name={active ? t.icon : (`${t.icon}-outline` as const)}
                    size={22}
                    color={active ? COLORS.accent : COLORS.muted}
                  />
                </View>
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
  top: { backgroundColor: COLORS.primary },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingTop: 6, paddingBottom: 14 },
  logo: {
    width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.accent, alignItems: "center", justifyContent: "center",
  },
  plane: { transform: [{ rotate: "-45deg" }] },
  headerText: { flex: 1 },
  brand: { color: "#fff", fontSize: 20, fontWeight: "800", letterSpacing: 0.3 },
  tagline: { color: "#B9C6DE", fontSize: 12, marginTop: 1 },
  badge: { borderRadius: 999, borderWidth: 1, borderColor: "#3D5A8A", paddingVertical: 3, paddingHorizontal: 8 },
  badgeText: { color: "#B9C6DE", fontSize: 10, fontWeight: "700", letterSpacing: 0.5 },
  stripe: { height: 3, backgroundColor: COLORS.accent },
  root: { flex: 1, backgroundColor: COLORS.bg },
  body: { flex: 1 },
  hidden: { display: "none" },
  tabSafe: { backgroundColor: COLORS.card, borderTopWidth: 1, borderTopColor: COLORS.border },
  tabBar: { flexDirection: "row", paddingTop: 6 },
  tab: { flex: 1, alignItems: "center", paddingBottom: 4, gap: 2 },
  tabPill: { paddingHorizontal: 16, paddingVertical: 3, borderRadius: 999 },
  tabPillActive: { backgroundColor: COLORS.accentLight },
  tabLabel: { fontSize: 11, color: COLORS.muted, fontWeight: "600" },
  tabActive: { color: COLORS.primary },
});
