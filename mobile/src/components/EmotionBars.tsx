import { StyleSheet, Text, View } from "react-native";

import type { Scores } from "../api";
import { COLORS, EMOTIONS, EMOTION_STYLE } from "../theme";

// One horizontal bar per emotion; values are shares between 0 and 1.
export default function EmotionBars({ scores }: { scores: Scores }) {
  return (
    <View style={styles.wrap}>
      {EMOTIONS.map((e) => {
        // Probability of this emotion; it sets the width of the bar.
        const value = scores[e] ?? 0;
        return (
          <View key={e} style={styles.row}>
            <Text style={styles.label}>
              {EMOTION_STYLE[e].emoji} {EMOTION_STYLE[e].label}
            </Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${value * 100}%`, backgroundColor: EMOTION_STYLE[e].color }]} />
            </View>
            <Text style={styles.value}>{Math.round(value * 100)}%</Text>
          </View>
        );
      })}
    </View>
  );
}

// Colours, sizes and spacing of this part (appearance only, no logic).
const styles = StyleSheet.create({
  wrap: { gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  label: { width: 96, fontSize: 13, color: COLORS.text },
  track: { flex: 1, height: 10, borderRadius: 5, backgroundColor: COLORS.border, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 5 },
  value: { width: 40, textAlign: "right", fontSize: 13, color: COLORS.muted, fontVariant: ["tabular-nums"] },
});
