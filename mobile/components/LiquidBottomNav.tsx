import type { ComponentProps } from 'react';
import { useEffect, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { Tabs, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useAuth } from '@/lib/auth';
import { openSubscriptionGate } from '@/lib/gate-store';
import {
  BookIcon,
  CodeIcon,
  HomeIcon,
  LibraryIcon,
  UserIcon,
  WrenchIcon,
} from './StoreIcons';

type TabBarProps = Parameters<NonNullable<ComponentProps<typeof Tabs>['tabBar']>>[0];

const VISIBLE_ORDER = ['index', 'library', 'tutorial', 'tools', 'developer', 'profile'] as const;
const PAID_TABS = new Set(['tutorial', 'tools', 'developer']);
const SMOOTH_EASE = Easing.bezier(0.22, 1, 0.36, 1);

function renderTabIcon(name: string, color: string) {
  switch (name) {
    case 'library':
      return <LibraryIcon size={18} color={color} strokeWidth={1.8} />;
    case 'tutorial':
      return <BookIcon size={18} color={color} strokeWidth={1.8} />;
    case 'tools':
      return <WrenchIcon size={18} color={color} strokeWidth={1.8} />;
    case 'developer':
      return <CodeIcon size={18} color={color} strokeWidth={1.8} />;
    case 'profile':
      return <UserIcon size={18} color={color} strokeWidth={1.8} />;
    default:
      return <HomeIcon size={18} color={color} strokeWidth={1.8} />;
  }
}

export function LiquidBottomNav({ state, descriptors }: TabBarProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { bootstrap } = useAuth();
  const hasPaidSub = Boolean(bootstrap?.customer?.reseller.active);
  const [barWidth, setBarWidth] = useState(0);

  const visibleRoutes = VISIBLE_ORDER.map((name) => state.routes.find((r) => r.name === name)).filter(
    (r): r is NonNullable<typeof r> => Boolean(r),
  );
  const currentRouteName = state.routes[state.index]?.name ?? 'index';
  const visibleIdx = visibleRoutes.findIndex((r) => r.name === currentRouteName);

  const padding = 4;
  const count = visibleRoutes.length || 6;
  const slotWidth = barWidth > 0 ? (barWidth - padding * 2) / count : 0;

  const pillX = useSharedValue(padding);
  const pillOpacity = useSharedValue(visibleIdx >= 0 ? 1 : 0);

  useEffect(() => {
    if (slotWidth <= 0) return;
    if (visibleIdx >= 0) {
      pillOpacity.value = withTiming(1, { duration: 160, easing: SMOOTH_EASE });
      pillX.value = withTiming(padding + visibleIdx * slotWidth, {
        duration: 240,
        easing: SMOOTH_EASE,
      });
    } else {
      pillOpacity.value = withTiming(0, { duration: 160 });
    }
  }, [visibleIdx, slotWidth, pillX, pillOpacity]);

  const pillStyle = useAnimatedStyle(() => ({
    opacity: pillOpacity.value,
    transform: [{ translateX: pillX.value }],
  }));

  function onLayout(e: LayoutChangeEvent) {
    setBarWidth(e.nativeEvent.layout.width);
  }

  return (
    <View
      pointerEvents="box-none"
      style={[styles.outer, { bottom: Math.max(16, insets.bottom + 14) }]}>
      <View onLayout={onLayout} style={styles.dockShell}>
        <BlurView intensity={48} tint="dark" style={styles.fill} />
        <LinearGradient
          colors={['rgba(36, 39, 46, 0.72)', 'rgba(16, 18, 22, 0.86)']}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={styles.fill}
        />

        {slotWidth > 0 ? (
          <Animated.View
            pointerEvents="none"
            style={[styles.glassPill, { width: slotWidth }, pillStyle]}>
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.22)', 'rgba(255, 255, 255, 0.06)']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={styles.fill}
            />
          </Animated.View>
        ) : null}

        {visibleRoutes.map((route) => {
          const focused = route.name === currentRouteName;
          const { options } = descriptors[route.key];
          const label =
            typeof options.tabBarLabel === 'string'
              ? options.tabBarLabel
              : typeof options.title === 'string'
                ? options.title
                : route.name;

          function onPress() {
            if (PAID_TABS.has(route.name) && !hasPaidSub) {
              openSubscriptionGate();
              return;
            }
            if (!focused) {
              const target = route.name === 'index' ? '/(tabs)' : `/(tabs)/${route.name}`;
              router.navigate(target as never);
            }
          }

          const tint = focused ? '#FFFFFF' : '#8A9395';

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityState={focused ? { selected: true } : {}}
              onPress={onPress}
              style={({ pressed }) => [styles.tabBtn, pressed && { opacity: 0.75 }]}>
              {renderTabIcon(route.name, tint)}
              <Text numberOfLines={1} style={[styles.label, { color: tint }]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outer: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 40,
  },
  dockShell: {
    width: '94%',
    maxWidth: 420,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.56,
    shadowRadius: 28,
    elevation: 18,
  },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  glassPill: {
    position: 'absolute',
    top: 4,
    bottom: 4,
    left: 0,
    borderRadius: 999,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.22)',
  },
  tabBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    paddingHorizontal: 2,
    gap: 2,
    zIndex: 2,
  },
  label: {
    fontSize: 9.5,
    fontWeight: '600',
  },
});
