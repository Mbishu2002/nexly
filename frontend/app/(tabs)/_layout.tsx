import { Tabs } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useI18n } from "@/lib/i18n";
import { colors, type as t, fonts, spacing } from "@/lib/theme";
import { api, useQuery } from "@/hooks/useApi";
import { ResponsiveTabBar, useCentered, useWide } from "@/components/ResponsiveTabBar";

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const { t: tr } = useI18n();
  // Wide web windows: tabs move to a top bar with an avatar + menu button.
  const wide = useWide();
  const centered = useCentered();
  const who = useQuery((o) => (wide ? api.getStudent(o) : Promise.resolve(undefined)), [wide]);

  return (
    <Tabs
      tabBar={(props) => <ResponsiveTabBar {...props} who={who.data ? { name: who.data.name } : undefined} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? "top" : "bottom",
        sceneStyle: [{ backgroundColor: colors.background }, centered],
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        tabBarStyle: {
          backgroundColor: colors.surfaceContainerLowest,
          borderTopColor: colors.outlineVariant,
          // Android 16 makes edge-to-edge mandatory, so the gesture bar draws
          // over the tab bar unless we grow it by the bottom inset. On devices
          // with 3-button nav this inset is taller; on none it is 0.
          height: 62 + insets.bottom,
          paddingTop: spacing.sm,
          paddingBottom: spacing.sm + insets.bottom,
        },
        tabBarLabelStyle: { ...t.micro, fontFamily: fonts["600"] },
        tabBarBadgeStyle: {
          backgroundColor: colors.error,
          color: colors.onError,
          fontSize: 10,
          fontWeight: "700",
          fontFamily: fonts["700"],
        },
      }}
    >
      <Tabs.Screen
        name="discover"
        options={{
          title: tr("tabs", "discover"),
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="explore" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="lessons"
        options={{
          title: tr("tabs", "lessons"),
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="calendar-month" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: tr("tabs", "messages"),
          tabBarBadge: 2,
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="chat-bubble" size={size} color={color} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: tr("tabs", "profile"),
          tabBarIcon: ({ color, size }) => (
            <MaterialIcons name="account-circle" size={size} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
