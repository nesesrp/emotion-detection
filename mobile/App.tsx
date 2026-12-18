import { useState } from "react";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import AnalyzeScreen from "./src/screens/AnalyzeScreen";
import ChatScreen from "./src/screens/ChatScreen";
import InboxScreen from "./src/screens/InboxScreen";
import NotificationsScreen from "./src/screens/NotificationsScreen";
import ProfileScreen from "./src/screens/ProfileScreen";
import { AppStateProvider, useAppState } from "./src/state";
import { BRAND, COLORS } from "./src/theme";

const TABS = [
  { key: "analyze", label: "Analyze", icon: "analytics", title: "Message analysis" },
  { key: "chat", label: "Assistant", icon: "chatbubbles", title: "Virtual assistant" },
  { key: "inbox", label: "Inbox", icon: "mail-unread", title: "Agent inbox" },
  { key: "profile", label: "Profile", icon: "person-circle", title: "Profile & settings" },
] as const;
type Tab = (typeof TABS)[number]["key"];

export default function App() {
  return (
    <AppStateProvider>
      <Shell />
    </AppStateProvider>
  );
}

function Shell() {
  const [tab, setTab] = useState<Tab>("analyze");
  const [showNotifications, setShowNotifications] = useState(false);
  const { unread, profile } = useAppState();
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
          <Pressable onPress={() => setShowNotifications(true)} hitSlop={8} style={styles.bell}>
            <Ionicons name={unread ? "notifications" : "notifications-outline"} size={24} color="#fff" />
            {unread > 0 && (
              <View style={styles.count}><Text style={styles.countText}>{unread > 9 ? "9+" : unread}</Text></View>
            )}
          </Pressable>
          <Pressable onPress={() => setTab("profile")} hitSlop={8}
            style={[styles.me, profile.status === "online" ? styles.meOnline : profile.status === "away" ? styles.meAway : styles.meOff]}>
            <Text style={styles.meText}>
              {profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?"}
            </Text>
          </Pressable>
        </View>
        <View style={styles.stripe} />
      </SafeAreaView>

      <View style={styles.root}>
        {/* All screens stay mounted so the chat and inbox keep their state when switching tabs. */}
        <View style={[styles.body, tab !== "analyze" && styles.hidden]}><AnalyzeScreen /></View>
        <View style={[styles.body, tab !== "chat" && styles.hidden]}><ChatScreen /></View>
        <View style={[styles.body, tab !== "inbox" && styles.hidden]}><InboxScreen /></View>
        <View style={[styles.body, tab !== "profile" && styles.hidden]}><ProfileScreen /></View>
      </View>
      {showNotifications && <NotificationsScreen onClose={() => setShowNotifications(false)} />}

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
  bell: { padding: 2 },
  count: {
    position: "absolute", top: -4, right: -6, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: COLORS.accent, alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: COLORS.primary,
  },
  countText: { color: "#fff", fontSize: 10, fontWeight: "800" },
  me: {
    width: 34, height: 34, borderRadius: 17, backgroundColor: "#2A4A7F", alignItems: "center", justifyContent: "center",
    borderWidth: 2,
  },
  meOnline: { borderColor: "#4CAF50" },
  meAway: { borderColor: "#F2A900" },
  meOff: { borderColor: "#8A94A6" },
  meText: { color: "#fff", fontSize: 13, fontWeight: "800" },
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
