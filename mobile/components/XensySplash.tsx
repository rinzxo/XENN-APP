import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { XENSY_COLORS } from '@/lib/theme';

const logoImg = require('../assets/images/xensyisme-logo.png');
const rinzLogoImg = require('../assets/images/rinz-group-logo.png');
const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);

/** Pixel-for-pixel port of #wzSplash from src/customer/app.html */
export function XensySplash() {
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(true);

  const overlayOpacity = useSharedValue(1);
  const logoScale = useSharedValue(0.3);
  const logoRotate = useSharedValue(-20);
  const logoOpacity = useSharedValue(0);
  const boxScale = useSharedValue(1);
  const boxOpacity = useSharedValue(1);
  const boxHeight = useSharedValue(64);

  const titleOpacity = useSharedValue(0);
  const titleY = useSharedValue(14);
  const dashOffset = useSharedValue(180);
  const dotOpacity = useSharedValue(0);
  const tagOpacity = useSharedValue(0);
  const tagY = useSharedValue(14);
  const spinDeg = useSharedValue(0);

  useEffect(() => {
    // 0-1.3s: logo pop + rotate inside mint bracket frame
    logoScale.value = withSpring(1, { damping: 11, stiffness: 160 });
    logoRotate.value = withTiming(0, { duration: 600, easing: Easing.out(Easing.back(1.4)) });
    logoOpacity.value = withTiming(1, { duration: 420 });

    // 1.3-1.6s: box shrinks & collapses
    boxScale.value = withDelay(1300, withTiming(0.6, { duration: 420 }));
    boxOpacity.value = withDelay(1300, withTiming(0, { duration: 420 }));
    boxHeight.value = withDelay(1350, withTiming(0, { duration: 380 }));

    // 1.6s: XENSYISME slides up
    titleOpacity.value = withDelay(1600, withTiming(1, { duration: 600 }));
    titleY.value = withDelay(1600, withTiming(0, { duration: 600, easing: Easing.out(Easing.cubic) }));

    // 1.9s: curved SVG swoosh draws from left to right (strokeDashoffset 180 -> 0)
    dashOffset.value = withDelay(1900, withTiming(0, { duration: 900, easing: Easing.inOut(Easing.ease) }));
    dotOpacity.value = withDelay(2600, withTiming(1, { duration: 300 }));

    // 2.1s: tagline slides up
    tagOpacity.value = withDelay(2100, withTiming(1, { duration: 500 }));
    tagY.value = withDelay(2100, withTiming(0, { duration: 500, easing: Easing.out(Easing.cubic) }));

    // Continuous 20px rotating mint ring spinner
    spinDeg.value = withRepeat(
      withSequence(withTiming(360, { duration: 800, easing: Easing.linear })),
      -1,
      false,
    );

    // 3.0s: fade out
    overlayOpacity.value = withDelay(3000, withTiming(0, { duration: 500 }));
    const timer = setTimeout(() => setVisible(false), 3550);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const overlayStyle = useAnimatedStyle(() => ({ opacity: overlayOpacity.value }));
  const boxStyle = useAnimatedStyle(() => ({
    opacity: boxOpacity.value,
    height: boxHeight.value,
    transform: [{ scale: boxScale.value }],
  }));
  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }, { rotate: `${logoRotate.value}deg` }],
  }));
  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleY.value }],
  }));
  const tagStyle = useAnimatedStyle(() => ({
    opacity: tagOpacity.value,
    transform: [{ translateY: tagY.value }],
  }));
  const spinnerStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spinDeg.value}deg` }],
  }));

  const pathProps = useAnimatedProps(() => ({
    strokeDashoffset: dashOffset.value,
  }));
  const circleProps = useAnimatedProps(() => ({
    opacity: dotOpacity.value,
  }));

  if (!visible) return null;

  return (
    <Animated.View style={[styles.overlay, overlayStyle]} pointerEvents="none">
      <Animated.View style={[styles.frame, boxStyle]}>
        <View style={[styles.corner, styles.tl]} />
        <View style={[styles.corner, styles.tr]} />
        <View style={[styles.corner, styles.bl]} />
        <View style={[styles.corner, styles.br]} />
        <Animated.Image source={logoImg} style={[styles.logo, logoStyle]} />
      </Animated.View>

      <Animated.View style={[styles.titleWrap, titleStyle]}>
        <Text style={styles.title}>
          XENSY<Text style={{ color: XENSY_COLORS.primary }}>I</Text>SME
        </Text>
        <Svg width={150} height={40} viewBox="0 0 150 40" style={styles.swoosh}>
          <Defs>
            <LinearGradient id="wzg" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#3DBE9A" stopOpacity="0" />
              <Stop offset="1" stopColor="#3DBE9A" stopOpacity="1" />
            </LinearGradient>
          </Defs>
          <AnimatedPath
            d="M2 30 Q80 0 140 22"
            fill="none"
            stroke="url(#wzg)"
            strokeWidth={4}
            strokeLinecap="round"
            strokeDasharray={180}
            animatedProps={pathProps}
          />
          <AnimatedCircle cx={140} cy={22} r={3} fill="#ffffff" animatedProps={circleProps} />
        </Svg>
      </Animated.View>

      <Animated.Text style={[styles.tag, tagStyle]}>Pulsa · Kuota · Top Up Game</Animated.Text>

      <Animated.View
        style={[
          styles.spinner,
          { bottom: Math.max(92, insets.bottom + 82) },
          spinnerStyle,
        ]}
      />

      <View style={[styles.devFooter, { bottom: Math.max(24, insets.bottom + 18) }]}>
        <Text style={styles.devLabel}>DEVELOPED BY</Text>
        <View style={styles.devBrandRow}>
          <View style={styles.rinzBadge}>
            <Image source={rinzLogoImg} style={styles.rinzLogo} resizeMode="contain" />
          </View>
          <Text style={styles.rinzName}>RINZ GROUP</Text>
        </View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 9999,
    backgroundColor: '#121212',
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    width: 64,
    height: 64,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  corner: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderColor: XENSY_COLORS.primary,
  },
  tl: { top: 0, left: 0, borderTopWidth: 3, borderLeftWidth: 3 },
  tr: { top: 0, right: 0, borderTopWidth: 3, borderRightWidth: 3 },
  bl: { bottom: 0, left: 0, borderBottomWidth: 3, borderLeftWidth: 3 },
  br: { bottom: 0, right: 0, borderBottomWidth: 3, borderRightWidth: 3 },
  logo: { width: 40, height: 40, borderRadius: 10 },
  titleWrap: {
    alignItems: 'center',
    position: 'relative',
  },
  swoosh: {
    position: 'absolute',
    right: -18,
    top: -26,
    overflow: 'visible',
  },
  title: {
    fontSize: 34,
    fontWeight: '800',
    letterSpacing: 0.7,
    color: '#E8E8E8',
  },
  tag: {
    marginTop: 10,
    fontSize: 12,
    color: '#8A8C90',
  },
  spinner: {
    position: 'absolute',
    bottom: 92,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: 'rgba(61, 190, 154, 0.25)',
    borderTopColor: XENSY_COLORS.primary,
  },
  devFooter: {
    position: 'absolute',
    alignItems: 'center',
    gap: 6,
  },
  devLabel: {
    color: '#6E7278',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 2,
  },
  devBrandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  rinzBadge: {
    width: 22,
    height: 22,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    padding: 2,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rinzLogo: {
    width: '100%',
    height: '100%',
  },
  rinzName: {
    color: '#E5E7EB',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 2.2,
  },
});
