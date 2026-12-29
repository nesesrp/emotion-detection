import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

import type { AgentSummary, Emotion, Topic } from "./api";
import SAMPLES from "./samples.json";

// App-wide state, saved on the phone: the passenger's profile, settings and the conversation history.

export type Profile = { firstName: string; lastName: string };

export type Settings = {
  useLlm: boolean;                // Gemini replies; off = fixed template replies
  handoffAfter: number;           // angry customer messages in a row before a human agent joins (1-5; 1 = at once)
  demoMode: boolean;              // show emotion strip, emotion tags, stars and word highlighting
  showSuggestions: boolean;       // ready-made example messages in an empty chat
  notifyHandoff: boolean;
  notifyLowSatisfaction: boolean;
};

// One chat bubble. Customer messages carry the emotion the model detected.
export type Bubble = {
  id: number;
  role: "user" | "assistant" | "agent";
  text: string;
  emotion?: Emotion | null;
  topic?: Topic | null;
  template?: boolean;             // written from a template, not by Gemini
  actions?: string[];             // one-tap actions offered under a reply
  action?: boolean;               // a user bubble created by tapping an action
  demo?: boolean;                 // simulated result of an action (no real airline system behind it)
  summary?: AgentSummary | null;  // handover card: a human agent is joining
  agentName?: string;
};

export type Conversation = {
  id: string;
  startedAt: number;
  updatedAt: number;
  bubbles: Bubble[];
  topic: Topic | null;
  emotions: Emotion[];
  agent: { name: string; department: string } | null;
  sample?: boolean;               // shipped example, not a real chat
};

// Values used when the app is opened for the first time.
const DEFAULT_SETTINGS: Settings = {
  useLlm: true, handoffAfter: 1, demoMode: true, showSuggestions: true, notifyHandoff: true, notifyLowSatisfaction: true,
};
const EMPTY_PROFILE: Profile = { firstName: "", lastName: "" };
const SAMPLE_CHATS = SAMPLES as unknown as Conversation[];
// Name under which the data is saved on the phone.
const KEY = "emolens-chat-v2";

// Show notifications also while the app is open.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

// The part of the state that is saved on the phone.
type Saved = { profile: Profile; settings: Settings; history: Conversation[]; samplesSeeded: boolean; handoffV2?: boolean };

// Everything the screens can read or call: the saved data plus the update functions.
type Ctx = Saved & {
  ready: boolean;
  updateSettings: (s: Partial<Settings>) => void;
  updateProfile: (p: Partial<Profile>) => void;
  fullName: string;               // "" when not set
  saveConversation: (c: Conversation) => void;   // add or update by id
  clearHistory: () => void;
  loadSamples: () => void;
  notify: (kind: "handoff" | "low_satisfaction", title: string, body: string) => void;
};

// React Context: shares the state with all screens without passing it through every component.
const AppStateContext = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  // First start: the history comes with sample chats, so the History tab is not empty in a demo.
  const [state, setState] = useState<Saved>({
    profile: EMPTY_PROFILE, settings: DEFAULT_SETTINGS, history: SAMPLE_CHATS, samplesSeeded: true,
  });
  // ready = saved data is loaded; loaded stops the app from overwriting the saved data before that.
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  // Runs once at the start: read the saved data from the phone.
  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => {
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Saved>;
        // Samples are added once; after "Reset data" they only come back with "Load sample chats".
        const history = saved.history ?? [];
        setState({
          profile: { ...EMPTY_PROFILE, ...saved.profile },
          // v2: the default became "hand over at the first angry message"; older phones still had 2.
          settings: { ...DEFAULT_SETTINGS, ...saved.settings, ...(saved.handoffV2 ? {} : { handoffAfter: 1 }) },
          handoffV2: true,
          history: saved.samplesSeeded ? history : [...history.filter((h) => !h.sample), ...SAMPLE_CHATS],
          samplesSeeded: true,
        });
      }
      loaded.current = true;
      setReady(true);
    });
  }, []);

  // Runs after every change: save the new state on the phone.
  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);

  // Ask for notification permission only if a notification setting is on.
  const anyNotifications = state.settings.notifyHandoff || state.settings.notifyLowSatisfaction;
  useEffect(() => {
    if (anyNotifications) Notifications.requestPermissionsAsync().catch(() => {});
  }, [anyNotifications]);

  // The functions that the screens use to change the state.
  const ctx: Ctx = {
    ...state,
    ready,
    updateSettings: (p) => setState((s) => ({ ...s, settings: { ...s.settings, ...p } })),
    updateProfile: (p) => setState((s) => ({ ...s, profile: { ...s.profile, ...p } })),
    fullName: `${state.profile.firstName.trim()} ${state.profile.lastName.trim()}`.trim(),
    saveConversation: (c) => setState((s) => ({ ...s, history: [c, ...s.history.filter((h) => h.id !== c.id)] })),
    clearHistory: () => setState((s) => ({ ...s, history: [] })),
    loadSamples: () => setState((s) => ({
      ...s, history: [...s.history.filter((h) => !h.sample), ...SAMPLE_CHATS],
    })),
    notify: (kind, title, body) => {
      const on = kind === "handoff" ? state.settings.notifyHandoff : state.settings.notifyLowSatisfaction;
      if (on) Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {});
    },
  };

  return <AppStateContext.Provider value={ctx}>{children}</AppStateContext.Provider>;
}

// Shortcut for the screens to reach the shared state.
export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useAppState must be used inside AppStateProvider");
  return ctx;
}
