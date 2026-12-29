import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import AnalyzeScreen from "./src/screens/AnalyzeScreen";
import ChatScreen from "./src/screens/ChatScreen";
import HistoryScreen from "./src/screens/HistoryScreen";
import SettingsScreen from "./src/screens/SettingsScreen";
import { AppStateProvider, useAppState } from "./src/state";
import { BRAND, COLORS } from "./src/theme";

// The four tabs at the bottom: name, icon and page title.
const TABS = [
  { key: "chat", label: "Chat", icon: "chatbubbles", title: "Help & support" },
  { key: "analyze", label: "Analyze", icon: "analytics", title: "Message analysis" },
  { key: "history", label: "History", icon: "time", title: "Past chats" },
  { key: "settings", label: "Settings", icon: "settings", title: "Settings" },
] as const;
type Tab = (typeof TABS)[number]["key"];

// Starting point of the app. AppStateProvider shares settings, profile and history with all screens.
export default function App() {
  return (
    <SafeAreaProvider>
      <AppStateProvider>
        <StatusBar style="light" />
        <Shell />
      </AppStateProvider>
    </SafeAreaProvider>
  );
}

// The frame around every screen: header at the top, active screen in the middle, tab bar at the bottom.
function Shell() {
  // The tab that is open now.
  const [tab, setTab] = useState<Tab>("chat");
  const { ready, settings, updateSettings } = useAppState();
  const current = TABS.find((t) => t.key === tab)!;
  // Wait with an empty screen until the saved data is loaded from the phone.
  if (!ready) return <View style={styles.splash} />;
  return (
    <View style={styles.flex}>
      {/* Top safe area takes the header colour so the light status bar is readable. */}
      <SafeAreaView style={styles.top} edges={["top"]}>
        <View style={styles.header}>
          <View style={styles.logo}>
            <Ionicons name="airplane" size={20} color={COLORS.primary} style={styles.plane} />
          </View>
          <View style={styles.headerText}>
            <Text style={styles.brand}>{BRAND.name}</Text>
            <Text style={styles.tagline}>{current.title}</Text>
          </View>
          {/* Demo mode: show what the AI detects (emotion strip, tags, stars, "why?"). */}
          <Pressable onPress={() => updateSettings({ demoMode: !settings.demoMode })} hitSlop={8}
            style={[styles.eye, settings.demoMode && styles.eyeOn]}>
            <Ionicons name={settings.demoMode ? "eye" : "eye-off"} size={20} color="#fff" />
          </Pressable>
        </View>
        <View style={styles.stripe} />
      </SafeAreaView>

      <View style={styles.root}>
        {/* All screens stay mounted so the chat keeps its state when switching tabs. */}
        <View style={[styles.flex, tab !== "chat" && styles.hidden]}><ChatScreen /></View>
        <View style={[styles.flex, tab !== "analyze" && styles.hidden]}><AnalyzeScreen /></View>
        <View style={[styles.flex, tab !== "history" && styles.hidden]}><HistoryScreen /></View>
        <View style={[styles.flex, tab !== "settings" && styles.hidden]}><SettingsScreen /></View>
      </View>

      {/* Bottom tab bar: the active tab is highlighted. */}
      <SafeAreaView style={styles.tabSafe} edges={["bottom"]}>
        <View style={styles.tabBar}>
          {TABS.map((t) => {
            const active = t.key === tab;
            return (
              <Pressable key={t.key} style={styles.tab} onPress={() => setTab(t.key)}>
                <View style={[styles.tabPill, active && styles.tabPillActive]}>
                  <Ionicons name={active ? t.icon : (`${t.icon}-outline` as const)} size={22}
                    color={active ? COLORS.accent : COLORS.muted} />
                </View>
                <Text style={[styles.tabLabel, active && styles.tabActive]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </SafeAreaView>
    </View>
  );
}

// Colours, sizes and spacing of this screen (appearance only, no logic).
const styles = StyleSheet.create({
  flex: { flex: 1 },
  splash: { flex: 1, backgroundColor: COLORS.primary },
  top: { backgroundColor: COLORS.primary },
  header: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 18, paddingTop: 6, paddingBottom: 14 },
  logo: { width: 38, height: 38, borderRadius: 19, backgroundColor: COLORS.accent, alignItems: "center", justifyContent: "center" },
  plane: { transform: [{ rotate: "-45deg" }] },
  headerText: { flex: 1 },
  brand: { color: "#fff", fontSize: 20, fontWeight: "800", letterSpacing: 0.3 },
  tagline: { color: "#B9C6DE", fontSize: 12, marginTop: 1 },
  eye: { width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", borderWidth: 1.5, borderColor: "#4A6593" },
  eyeOn: { backgroundColor: COLORS.accent, borderColor: COLORS.accent },
  stripe: { height: 3, backgroundColor: COLORS.accent },
  root: { flex: 1, backgroundColor: COLORS.bg },
  hidden: { display: "none" },
  tabSafe: { backgroundColor: COLORS.card, borderTopWidth: 1, borderTopColor: COLORS.border },
  tabBar: { flexDirection: "row", paddingTop: 6 },
  tab: { flex: 1, alignItems: "center", paddingBottom: 4, gap: 2 },
  tabPill: { paddingHorizontal: 16, paddingVertical: 3, borderRadius: 999 },
  tabPillActive: { backgroundColor: COLORS.accentLight },
  tabLabel: { fontSize: 11, color: COLORS.muted, fontWeight: "600" },
  tabActive: { color: COLORS.primary },
});
