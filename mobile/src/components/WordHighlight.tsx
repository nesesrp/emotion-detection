import { StyleSheet, Text, View } from "react-native";

import type { Emotion, Explanation } from "../api";
import { COLORS, EMOTION_STYLE } from "../theme";

// Words below this share of the strongest word are left plain.
const MIN_SHARE = 0.2;
const AGAINST = "#7A8699";

// Hex colour with alpha, e.g. ("#D64545", 0.4) -> "#D6454566".
function tint(hex: string, alpha: number) {
  return hex + Math.round(alpha * 255).toString(16).padStart(2, "0");
}

// Shows the message with the words that drove the decision highlighted (occlusion weights).
export default function WordHighlight({ explanation, emotion }: { explanation: Explanation; emotion: Emotion }) {
  // The strongest word is the reference: every other weight is compared with it.
  const color = EMOTION_STYLE[emotion].color;
  const max = Math.max(...explanation.words.map((w) => Math.abs(w.weight)), 1e-9);
  // The 3 words that support the decision most, shown as "Key words".
  const top = [...explanation.words]
    .filter((w) => w.weight > 0 && w.weight / max >= MIN_SHARE)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, 3);
  const bySentiment = explanation.source === "sentiment_model";

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>Why this emotion?</Text>
      <Text style={styles.text}>
        {explanation.words.map((w, i) => {
          const share = Math.abs(w.weight) / max;
          const marked = share >= MIN_SHARE;
          // Supporting words get the emotion's colour, opposing words grey; a stronger word has a darker background.
          const style = !marked
            ? null
            : w.weight > 0
              ? { backgroundColor: tint(color, 0.2 + 0.55 * share), fontWeight: "600" as const }
              : { backgroundColor: tint(AGAINST, 0.15 + 0.3 * share) };
          return (
            <Text key={i}>
              <Text style={style}>{w.word}</Text>
              {i < explanation.words.length - 1 ? " " : ""}
            </Text>
          );
        })}
      </Text>
      {top.length > 0 && (
        <Text style={styles.note}>
          Key words: <Text style={styles.strong}>{top.map((w) => w.word.replace(/[.,!?;:]+$/, "")).join(", ")}</Text>
        </Text>
      )}
      <View style={styles.legend}>
        <View style={[styles.swatch, { backgroundColor: tint(color, 0.6) }]} />
        <Text style={styles.legendText}>supports</Text>
        <View style={[styles.swatch, { backgroundColor: tint(AGAINST, 0.4) }]} />
        <Text style={styles.legendText}>works against</Text>
      </View>
      <Text style={styles.method}>
        Each word is removed in turn and the change in the {bySentiment ? `sentiment model's "${explanation.target}"` : `"${explanation.target}"`} probability
        ({Math.round(explanation.base_probability * 100)}%) is measured.
      </Text>
    </View>
  );
}

// Colours, sizes and spacing of this part (appearance only, no logic).
const styles = StyleSheet.create({
  wrap: { gap: 8 },
  label: { fontSize: 12, color: COLORS.muted, fontWeight: "600" },
  text: { fontSize: 16, lineHeight: 26, color: COLORS.text },
  note: { fontSize: 13, color: COLORS.muted },
  strong: { color: COLORS.text, fontWeight: "600" },
  legend: { flexDirection: "row", alignItems: "center", gap: 6 },
  swatch: { width: 14, height: 14, borderRadius: 3 },
  legendText: { fontSize: 12, color: COLORS.muted, marginRight: 8 },
  method: { fontSize: 11, color: COLORS.muted, fontStyle: "italic" },
});
