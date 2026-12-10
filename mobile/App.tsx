import { StatusBar } from "expo-status-bar";
import { StyleSheet, Text, View } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";

import AnalyzeScreen from "./src/screens/AnalyzeScreen";
import { COLORS } from "./src/theme";

export default function App() {
  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={["top", "bottom"]}>
        <StatusBar style="dark" />
        <View style={styles.header}>
          <Text style={styles.brand}>EmoLens</Text>
          <Text style={styles.tagline}>Emotion-aware airline support</Text>
        </View>
        <View style={styles.body}>
          <AnalyzeScreen />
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
});
