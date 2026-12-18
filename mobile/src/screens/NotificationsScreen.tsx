import { useEffect } from "react";
import { Ionicons } from "@expo/vector-icons";
import { FlatList, Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";

import { useAppState, type NotificationKind } from "../state";
import { COLORS } from "../theme";

const KIND: Record<NotificationKind, { icon: keyof typeof Ionicons.glyphMap; color: string }> = {
  handoff: { icon: "people", color: "#1565C0" },
  low_satisfaction: { icon: "trending-down", color: "#C62828" },
  urgent_inbox: { icon: "alert-circle", color: "#E65100" },
  test: { icon: "notifications", color: COLORS.muted },
};

function timeAgo(t: number) {
  const s = Math.floor((Date.now() - t) / 1000);
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
}

export default function NotificationsScreen({ onClose }: { onClose: () => void }) {
  const { notifications, markAllRead, clearNotifications } = useAppState();

  // Opening the list counts as reading it; unread items keep their highlight until the sheet closes.
  useEffect(() => () => markAllRead(), []);

  return (
    <Modal animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaView style={styles.flex} edges={["bottom"]}>
        <View style={styles.head}>
          <Pressable onPress={onClose} hitSlop={8}><Text style={styles.link}>Close</Text></Pressable>
          <Text style={styles.title}>Notifications</Text>
          <Pressable onPress={clearNotifications} hitSlop={8} disabled={!notifications.length}>
            <Text style={[styles.link, !notifications.length && styles.dim]}>Clear</Text>
          </Pressable>
        </View>
        <FlatList
          data={notifications}
          keyExtractor={(n) => n.id}
          contentContainerStyle={notifications.length ? styles.list : styles.emptyWrap}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="notifications-off-outline" size={40} color={COLORS.border} />
              <Text style={styles.emptyText}>No notifications yet</Text>
              <Text style={styles.emptyHint}>Handovers, low satisfaction and urgent inbox messages will appear here.</Text>
            </View>
          }
          renderItem={({ item }) => {
            const k = KIND[item.kind];
            return (
              <View style={[styles.item, !item.read && styles.unread]}>
                <View style={[styles.icon, { backgroundColor: k.color }]}>
                  <Ionicons name={k.icon} size={16} color="#fff" />
                </View>
                <View style={styles.flex}>
                  <View style={styles.itemHead}>
                    <Text style={styles.itemTitle} numberOfLines={1}>{item.title}</Text>
                    <Text style={styles.time}>{timeAgo(item.time)}</Text>
                  </View>
                  <Text style={styles.body} numberOfLines={3}>{item.body}</Text>
                </View>
              </View>
            );
          }}
        />
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, backgroundColor: COLORS.bg },
  head: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between", padding: 16,
    backgroundColor: COLORS.card, borderBottomWidth: 1, borderBottomColor: COLORS.border,
  },
  title: { fontSize: 16, fontWeight: "700", color: COLORS.text },
  link: { fontSize: 14, color: COLORS.primary, fontWeight: "600" },
  dim: { opacity: 0.4 },
  list: { padding: 12, gap: 8 },
  emptyWrap: { flexGrow: 1, justifyContent: "center" },
  empty: { alignItems: "center", gap: 6, padding: 32 },
  emptyText: { fontSize: 16, fontWeight: "600", color: COLORS.text },
  emptyHint: { fontSize: 13, color: COLORS.muted, textAlign: "center" },
  item: {
    flexDirection: "row", gap: 12, padding: 12, borderRadius: 12, backgroundColor: COLORS.card,
    borderWidth: 1, borderColor: COLORS.border,
  },
  unread: { borderColor: COLORS.accent, backgroundColor: "#FFFAF4" },
  icon: { width: 32, height: 32, borderRadius: 16, alignItems: "center", justifyContent: "center" },
  itemHead: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  itemTitle: { flex: 1, fontSize: 14, fontWeight: "700", color: COLORS.text },
  time: { fontSize: 11, color: COLORS.muted },
  body: { fontSize: 13, color: COLORS.text, marginTop: 2 },
});
