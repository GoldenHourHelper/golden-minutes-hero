import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Animated,
  Easing,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { useAuth } from '@/lib/auth-context';
import { useApp } from '@/lib/app-context';
import { useLocation } from '@/lib/use-location';
import { colors, radii } from '@/lib/theme';

const SITUATIONS = [
  '意識なし',
  '呼吸が弱い・ない',
  '胸痛',
  '転倒・骨折疑い',
  '大出血',
  'けいれん',
  'その他',
];

const PRESS_DURATION = 3000;

const RING_SIZE = 260;
const RING_RADIUS = 120;
const RING_STROKE = 8;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const BUTTON_SIZE = 200;

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

export default function Home() {
  const { dbUser } = useAuth();
  const { triggerHelp, currentHelp } = useApp();
  const { getCurrentPosition } = useLocation();

  const [situation, setSituation] = useState<string | null>(null);
  const [pressing, setPressing] = useState(false);
  const progress = useRef(new Animated.Value(0)).current;
  const animRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    if (currentHelp) router.replace('/help-active');
  }, [currentHelp]);

  const onPressIn = () => {
    if (!situation) {
      Alert.alert('状況を選択', '発信前に下から状況を選んでください');
      return;
    }
    setPressing(true);
    progress.setValue(0);
    animRef.current = Animated.timing(progress, {
      toValue: 1,
      duration: PRESS_DURATION,
      easing: Easing.linear,
      useNativeDriver: false,
    });
    animRef.current.start(async ({ finished }) => {
      setPressing(false);
      progress.setValue(0);
      if (!finished) return;
      await fireHelp();
    });
  };

  const onPressOut = () => {
    if (animRef.current) {
      animRef.current.stop();
      animRef.current = null;
    }
    setPressing(false);
    progress.setValue(0);
  };

  const fireHelp = async () => {
    if (!situation) return;
    const pos = await getCurrentPosition();
    const lat = pos?.latitude ?? dbUser?.lat ?? 35.6812;
    const lng = pos?.longitude ?? dbUser?.lng ?? 139.7671;
    const evt = await triggerHelp(situation, lat, lng);
    if (evt) router.replace('/help-active');
  };

  // iOS Timer style: ring fills counter-clockwise from top
  const dashOffset = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, RING_CIRCUMFERENCE],
  });

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.statusRow}>
        <View
          style={[
            styles.statusDot,
            {
              backgroundColor:
                dbUser?.role === 'rescuer' && dbUser?.available
                  ? colors.safe
                  : colors.mutedForeground,
            },
          ]}
        />
        <Text style={styles.statusLabel}>
          {dbUser?.role === 'rescuer'
            ? dbUser?.available
              ? '救助可能 (ON)'
              : '救助不可 (OFF)'
            : '一般ユーザー'}
        </Text>
      </View>

      <View style={styles.center}>
        <View style={styles.ringWrap}>
          <Svg
            width={RING_SIZE}
            height={RING_SIZE}
            style={StyleSheet.absoluteFill}
          >
            {/* base track */}
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={colors.border}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            {/* countdown progress (rotated -90deg so it starts from top) */}
            <AnimatedCircle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={RING_RADIUS}
              stroke={colors.emergency}
              strokeWidth={RING_STROKE + 2}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${RING_CIRCUMFERENCE},${RING_CIRCUMFERENCE}`}
              strokeDashoffset={dashOffset as unknown as number}
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>

          <Pressable
            onPressIn={onPressIn}
            onPressOut={onPressOut}
            style={({ pressed }) => [
              styles.helpButton,
              pressed && {
                opacity: 0.95,
                transform: [{ scale: 0.97 }],
              },
            ]}
          >
            <Text style={styles.helpLabel}>HELP</Text>
            <Text style={styles.helpHint}>
              {pressing ? '長押し中…' : '3秒長押し'}
            </Text>
          </Pressable>
        </View>

        <Text style={styles.situationLine}>
          {situation ? `状況: ${situation}` : '↓ 下から状況を選択'}
        </Text>
      </View>

      <View style={styles.bottom}>
        <View style={styles.chipWrap}>
          {SITUATIONS.map((s) => (
            <Pressable
              key={s}
              onPress={() => setSituation(s)}
              style={[styles.chip, situation === s && styles.chipActive]}
            >
              <Text
                style={[
                  styles.chipLabel,
                  situation === s && styles.chipLabelActive,
                ]}
              >
                {s}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={styles.notice}>
          ※ 119通報の代替ではありません。緊急時は必ず119へ。
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 24,
    paddingTop: 8,
  },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  statusLabel: { fontSize: 13, color: colors.mutedForeground },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  ringWrap: {
    width: RING_SIZE,
    height: RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  helpButton: {
    width: BUTTON_SIZE,
    height: BUTTON_SIZE,
    borderRadius: BUTTON_SIZE / 2,
    backgroundColor: colors.emergency,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: colors.emergency,
    shadowOpacity: 0.45,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  },
  helpLabel: {
    color: colors.emergencyForeground,
    fontSize: 44,
    fontWeight: '900',
    letterSpacing: 4,
  },
  helpHint: {
    color: colors.emergencyForeground,
    fontSize: 12,
    opacity: 0.85,
    marginTop: 4,
  },
  situationLine: {
    fontSize: 14,
    color: colors.mutedForeground,
    marginTop: 24,
    fontWeight: '600',
  },
  bottom: { paddingHorizontal: 24, paddingBottom: 16, gap: 12 },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radii.pill,
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.background,
  },
  chipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  chipLabel: { color: colors.foreground, fontSize: 13 },
  chipLabelActive: { color: colors.primaryForeground },
  notice: {
    color: colors.mutedForeground,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 4,
  },
});
