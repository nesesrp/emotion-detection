import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";

// App-wide state: agent profile, settings, today's stats and notifications. Everything is saved on the phone.

export type AgentStatus = "online" | "away" | "offline";
export type Profile = { name: string; role: string; department: string; status: AgentStatus };

export type Settings = {
  systemNotifications: boolean;   // phone banners, not only the in-app list
  notifyHandoff: boolean;
  notifyLowSatisfaction: boolean;
  notifyUrgentInbox: boolean;
  handoffAfter: number;           // angry customer messages in a row before the bot hands over
  useLlm: boolean;                // Gemini replies; off = template replies
  showScores: boolean;            // emotion bars on the Analyze screen
  showTopics: boolean;            // topic / department tags
};

export type Stats = { chats: number; handoffs: number; inboxReplies: number; satisfaction: number[] };

export type NotificationKind = "handoff" | "low_satisfaction" | "urgent_inbox" | "test";
export type AppNotification = { id: string; kind: NotificationKind; title: string; body: string; time: number; read: boolean };

const DEFAULTS = {
  profile: { name: "Support Agent", role: "Customer Care Agent", department: "Customer Relations", status: "online" } as Profile,
  settings: {
    systemNotifications: true, notifyHandoff: true, notifyLowSatisfaction: true, notifyUrgentInbox: true,
    handoffAfter: 2, useLlm: true, showScores: true, showTopics: true,
  } as Settings,
  stats: { chats: 0, handoffs: 0, inboxReplies: 0, satisfaction: [] } as Stats,
  notifications: [] as AppNotification[],
};
type Saved = typeof DEFAULTS;
const KEY = "emolens-state-v1";

const KIND_SETTING: Record<NotificationKind, keyof Settings | null> = {
  handoff: "notifyHandoff", low_satisfaction: "notifyLowSatisfaction", urgent_inbox: "notifyUrgentInbox", test: null,
};

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

type Ctx = Saved & {
  updateProfile: (p: Partial<Profile>) => void;
  updateSettings: (s: Partial<Settings>) => void;
  record: (s: Partial<Record<"chats" | "handoffs" | "inboxReplies", number>> & { satisfaction?: number }) => void;
  resetStats: () => void;
  notify: (kind: NotificationKind, title: string, body: string) => void;
  markAllRead: () => void;
  clearNotifications: () => void;
  unread: number;
};

const AppStateContext = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<Saved>(DEFAULTS);
  const loaded = useRef(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY).then((raw) => {
      if (raw) {
        const saved = JSON.parse(raw) as Partial<Saved>;
        setState({
          profile: { ...DEFAULTS.profile, ...saved.profile },
          settings: { ...DEFAULTS.settings, ...saved.settings },
          stats: { ...DEFAULTS.stats, ...saved.stats },
          notifications: saved.notifications ?? [],
        });
      }
      loaded.current = true;
    });
  }, []);

  useEffect(() => {
    if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(state));
  }, [state]);

  // Ask for permission once, when phone banners are on.
  useEffect(() => {
    if (state.settings.systemNotifications) Notifications.requestPermissionsAsync().catch(() => {});
  }, [state.settings.systemNotifications]);

  const ctx: Ctx = {
    ...state,
    unread: state.notifications.filter((n) => !n.read).length,
    updateProfile: (p) => setState((s) => ({ ...s, profile: { ...s.profile, ...p } })),
    updateSettings: (p) => setState((s) => ({ ...s, settings: { ...s.settings, ...p } })),
    record: ({ satisfaction, ...counts }) =>
      setState((s) => ({
        ...s,
        stats: {
          chats: s.stats.chats + (counts.chats ?? 0),
          handoffs: s.stats.handoffs + (counts.handoffs ?? 0),
          inboxReplies: s.stats.inboxReplies + (counts.inboxReplies ?? 0),
          satisfaction: satisfaction ? [...s.stats.satisfaction, satisfaction] : s.stats.satisfaction,
        },
      })),
    resetStats: () => setState((s) => ({ ...s, stats: DEFAULTS.stats })),
    notify: (kind, title, body) => {
      const setting = KIND_SETTING[kind];
      if (setting && !state.settings[setting]) return;
      const item: AppNotification = { id: `${Date.now()}-${Math.random()}`, kind, title, body, time: Date.now(), read: false };
      setState((s) => ({ ...s, notifications: [item, ...s.notifications].slice(0, 50) }));
      if (state.settings.systemNotifications) {
        Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: null }).catch(() => {});
      }
    },
    markAllRead: () => setState((s) => ({ ...s, notifications: s.notifications.map((n) => ({ ...n, read: true })) })),
    clearNotifications: () => setState((s) => ({ ...s, notifications: [] })),
  };

  return <AppStateContext.Provider value={ctx}>{children}</AppStateContext.Provider>;
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error("useAppState must be used inside AppStateProvider");
  return ctx;
}
