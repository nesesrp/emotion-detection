import { StyleSheet, Text, View } from "react-native";

import type { Topic } from "../api";
import { COLORS } from "../theme";

// Complaint topic and the department it is routed to, e.g. "🧳 Baggage → Baggage Services".
export default function TopicTag({ topic, small = false }: { topic: Topic; small?: boolean }) {
  return (
    <View style={[styles.tag, small && styles.small]}>
      <Text style={[styles.text, small && styles.smallText]}>
        {topic.emoji} {topic.label} <Text style={styles.arrow}>→</Text> {topic.department}
      </Text>
    </View>
  );
}

// Colours, sizes and spacing of this part (appearance only, no logic).
const styles = StyleSheet.create({
  tag: {
    alignSelf: "flex-start", borderRadius: 999, borderWidth: 1, borderColor: COLORS.primary,
    backgroundColor: "#EAF0FA", paddingVertical: 5, paddingHorizontal: 12,
  },
  small: { paddingVertical: 2, paddingHorizontal: 8 },
  text: { color: COLORS.primary, fontSize: 14, fontWeight: "600" },
  smallText: { fontSize: 11 },
  arrow: { color: COLORS.muted },
});
