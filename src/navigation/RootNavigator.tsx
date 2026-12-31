import { AboutScreen } from '../screens/settings/AboutScreen';
import { TrackingSettingsScreen } from '../screens/settings/TrackingSettingsScreen';
import React, { useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  I18nManager,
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
import { DownloadsScreen } from '../screens/downloads/DownloadsScreen';
import { LibraryDataScreen } from '../screens/settings/LibraryDataScreen';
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

const barHeight = 64;

function BottomSlideTabBar({
  state,
  navigation,
  descriptors,
  insets,
}: BottomTabBarProps) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const position = useRef(new Animated.Value(state.index)).current;
  const [reduceMotion, setReduceMotion] = useState(true);
  useEffect(() => {
    let pending = true;
    const update = (enabled: boolean) => {
      pending = false;
      setReduceMotion(enabled);
    };
    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      update,
    );
    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (pending) update(enabled);
      })
      .catch(() => {});
    return () => {
      pending = false;
      subscription.remove();
    };
  }, []);
  useEffect(() => {
    if (reduceMotion) {
      position.setValue(state.index);
      return;
    }
    const animation = Animated.timing(position, {
      toValue: state.index,
      duration: 220,
      isInteraction: false,
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [position, reduceMotion, state.index]);

  const slot = width / state.routes.length;
  return (
    <View
      style={[
        styles.bottomBar,
        {
          bottom: insets.bottom + 8,
          left: insets.left + 16,
          right: insets.right + 16,
          backgroundColor: colors.surface,
          borderColor: colors.outline,
        },
      ]}
    >
      <View
        style={styles.tabRow}
        onLayout={event => setWidth(event.nativeEvent.layout.width)}
      >
        {slot > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.indicatorSlot,
              {
                width: slot,
                transform: [
                  {
                    translateX: Animated.multiply(
                      position,
                      I18nManager.isRTL ? -slot : slot,
                    ),
                  },
                ],
              },
            ]}
          >
            <View
              style={[
                styles.indicator,
                { backgroundColor: colors.onSurfaceVariant },
              ]}
            />
          </Animated.View>
        ) : null}
        {state.routes.map((route, index) => {
          const selected = state.index === index;
          const { options } = descriptors[route.key];
          return (
            <Pressable
              key={route.key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              accessibilityLabel={options.tabBarAccessibilityLabel}
              testID={options.tabBarButtonTestID}
              style={styles.tab}
              onPress={() => {
                const event = navigation.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!selected && !event.defaultPrevented)
                  navigation.navigate(route.name, route.params);
              }}
              onLongPress={() =>
                navigation.emit({ type: 'tabLongPress', target: route.key })
              }
            >
              <TabIcon
                name={route.name as keyof MainTabParamList}
                focused={false}
              />
              <Text style={[styles.label, { color: colors.onSurfaceVariant }]}>
                {options.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function renderBottomSlide(props: BottomTabBarProps) {
  return <BottomSlideTabBar {...props} />;
}

function MainTabs() {
  const { t } = useTranslation();
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_BREAKPOINT_WIDTH;

  const barBottom = bottom + 8;

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        title: t(labels[route.name]),
        headerShown: false,
        headerShadowVisible: false,
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.onSurface,
        sceneStyle: isTablet
          ? { paddingLeft: 80 }
          : {
              paddingBottom: barHeight + barBottom + 6,
              backgroundColor: colors.surface,
            },
      })}
      tabBar={isTablet ? renderSideRail : renderBottomSlide}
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
        name="LibraryData"
        component={LibraryDataScreen}
        options={{ title: t('mira_backup_and_sync') }}
      />
      <Stack.Screen
        name="Downloads"
        component={DownloadsScreen}
        options={{ title: t('downloads') }}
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
  bottomBar: {
    position: 'absolute',
    height: barHeight,
    borderRadius: barHeight / 2,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 6,
  },
  tabRow: { flex: 1, flexDirection: 'row' },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingBottom: 4,
  },
  indicatorSlot: {
    position: 'absolute',
    start: 0,
    bottom: 6,
    alignItems: 'center',
  },
  indicator: { width: 24, height: 2, borderRadius: 1 },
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
