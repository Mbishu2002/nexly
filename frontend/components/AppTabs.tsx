/* The tab bar both spaces use: the learner's four tabs, the teacher's five. */

import { Tabs } from "expo-router";
import { MaterialIcons } from "@expo/vector-icons";
import { ResponsiveTabBar, useCentered, useWide, type Who } from "./ResponsiveTabBar";
import type { IconName } from "./ui";
import { colors } from "@/lib/theme";

export type TabItem = { name: string; title: string; icon: IconName; badge?: number };

export function AppTabs({ tabs, who }: { tabs: TabItem[]; who: Who }) {
  const wide = useWide();
  const centered = useCentered();
  return (
    <Tabs
      tabBar={(props) => <ResponsiveTabBar {...props} who={who} />}
      screenOptions={{
        headerShown: false,
        tabBarPosition: wide ? "top" : "bottom",
        sceneStyle: [{ backgroundColor: colors.background }, centered],
      }}
    >
      {tabs.map((tab) => (
        <Tabs.Screen
          key={tab.name}
          name={tab.name}
          options={{
            title: tab.title,
            tabBarBadge: tab.badge || undefined,
            tabBarIcon: ({ color, size }) => <MaterialIcons name={tab.icon} size={size} color={color} />,
          }}
        />
      ))}
    </Tabs>
  );
}
