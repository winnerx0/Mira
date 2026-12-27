import { AboutScreen } from '../screens/settings/AboutScreen';
import { TrackingSettingsScreen } from '../screens/settings/TrackingSettingsScreen';
import React from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { TabIcon } from './TabIcon';
import { ReaderScreen } from '../reader/ReaderScreen';
import { BrowseScreen } from '../screens/browse/BrowseScreen';
import { CategoriesScreen } from '../screens/category/CategoriesScreen';
import { FeedScreen } from '../screens/feed/FeedScreen';
import { LibraryScreen } from '../screens/library/LibraryScreen';
import { MangaDetailScreen } from '../screens/manga/MangaDetailScreen';
import { SettingsScreen } from '../screens/settings/SettingsScreen';
import { TABLET_BREAKPOINT_WIDTH, useTheme } from '../theme/ThemeContext';
import { Size } from '../theme/tokens';
import type { MainTabParamList, RootStackParamList } from './types';

const Tab = createBottomTabNavigator<MainTabParamList>();
const Stack = createNativeStackNavigator<RootStackParamList>();

const labels = {
  Library: 'library',
  Feed: 'recents',
  Browse: 'browse',
} as const;

function SideRailTabBar({ state, navigation }: BottomTabBarProps) {
  const { t } = useTranslation();
  const { colors } = useTheme();
  return (
    <View
      style={[
        styles.rail,
        {
          backgroundColor: colors.surface,
          borderRightColor: colors.outline,
        },
      ]}
    >
      {state.routes.map((route, index) => {
        const focused = state.index === index;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            onPress={() => navigation.navigate(route.name)}
            style={[
              styles.railItem,
              focused && { backgroundColor: colors.surfaceVariant },
            ]}
          >
            <TabIcon
              name={route.name as keyof MainTabParamList}
              focused={focused}
            />
            <Text
              style={[
                styles.railText,
                {
                  color: focused ? colors.primary : colors.onSurfaceVariant,
                },
              ]}
            >
              {t(labels[route.name as keyof MainTabParamList])}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function renderSideRail(props: BottomTabBarProps) {
  return <SideRailTabBar {...props} />;
}

function iconFor(name: keyof MainTabParamList) {
  return function renderIcon({ focused }: { focused: boolean }) {
    return <TabIcon name={name} focused={focused} />;
  };
}
const tabIcons = {
  Library: iconFor('Library'),
  Feed: iconFor('Feed'),
  Browse: iconFor('Browse'),
};

function MainTabs() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { bottom, left, right } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT_WIDTH;

  const barBottom = bottom + 8;
  const barHeight = 64;

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        title: t(labels[route.name]),
        headerShown: false,
        headerShadowVisible: false,
        tabBarIcon: tabIcons[route.name],
        tabBarLabelStyle: styles.label,
        tabBarIconStyle: styles.icon,
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.onSurface,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.onSurfaceVariant,
        sceneStyle: isTablet
          ? { paddingLeft: 80 }
          : {
              paddingBottom: barHeight + barBottom + 6,
              backgroundColor: colors.surface,
            },
        tabBarStyle: isTablet
          ? { display: 'none' }
          : {
              backgroundColor: colors.surface,
              borderTopWidth: StyleSheet.hairlineWidth,
              position: 'absolute',
              left: left + 16,
              right: right + 16,
              bottom: barBottom,
              height: barHeight,
              borderRadius: barHeight / 2,
              borderWidth: StyleSheet.hairlineWidth,
              borderColor: colors.outline,
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 3 },
              shadowOpacity: 0.18,
              shadowRadius: 6,
              elevation: 5,
              paddingTop: 6,
              paddingBottom: 6,
            },
      })}
      tabBar={isTablet ? renderSideRail : undefined}
    >
      <Tab.Screen name="Library" component={LibraryScreen} />
      <Tab.Screen name="Feed" component={FeedScreen} />
      <Tab.Screen name="Browse" component={BrowseScreen} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { t } = useTranslation();
  const { colors } = useTheme();

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.onSurface,
        contentStyle: { backgroundColor: colors.surface },
      }}
    >
      <Stack.Screen
        name="MainTabs"
        component={MainTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="MangaDetail"
        component={MangaDetailScreen}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="Categories"
        component={CategoriesScreen}
        options={{ title: t('categories') }}
      />
      <Stack.Screen
        name="Settings"
        component={SettingsScreen}
        options={{ title: t('settings') }}
      />
      <Stack.Screen
        name="About"
        component={AboutScreen}
        options={{ title: t('about') }}
      />
      <Stack.Screen
        name="TrackingSettings"
        component={TrackingSettingsScreen}
        options={{ title: t('tracking') }}
      />
      <Stack.Screen
        name="Reader"
        component={ReaderScreen}
        options={{ headerShown: false }}
      />
    </Stack.Navigator>
  );
}

const styles = StyleSheet.create({
  icon: { width: 64, height: 34 },
  label: { fontSize: 12, fontWeight: '500' },
  rail: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 80,
    borderRightWidth: StyleSheet.hairlineWidth,
    paddingTop: Size.large,
    alignItems: 'center',
    gap: Size.small,
  },
  railItem: {
    paddingVertical: Size.small,
    paddingHorizontal: Size.extraSmall,
    borderRadius: Size.small,
    width: 68,
    alignItems: 'center',
  },
  railText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
