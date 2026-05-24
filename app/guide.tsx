import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import * as Speech from 'expo-speech';
import { colors, radii } from '@/lib/theme';

const STEPS = [
  {
    n: '1',
    title: '安全確認 + 119通報',
    body:
      '車・電源など二次被害の危険を確認し、まず119へ通報。スピーカー通話で指示を受けながら対応する。',
  },
  {
    n: '2',
    title: '反応の確認',
    body:
      '肩を軽く叩いて大声で呼びかける。反応がなく、呼吸がない/普段通りでなければ心停止を疑う。',
  },
  {
    n: '3',
    title: '胸骨圧迫(CPR)',
    body:
      '胸の中央を約5cm沈むまで強く、1分間に100〜120回のテンポで圧迫を続ける。下のメトロノームを使うとペースが取りやすい。',
  },
  {
    n: '4',
    title: 'AEDの準備・装着',
    body:
      '近くのAEDを取りに行ける人がいれば指示する。電源を入れて音声に従い、パッドを胸に貼る。',
  },
  {
    n: '5',
    title: '電気ショック / 圧迫継続',
    body:
      'AEDの指示で必要ならショック。ショック後は直ちに胸骨圧迫を再開する。救急隊到着まで継続。',
  },
];

const BPM = 110;
const INTERVAL_MS = Math.round(60000 / BPM); // ~545ms

export default function Guide() {
  const [running, setRunning] = useState(false);
  const [count, setCount] = useState(0);
  const [audioOn, setAudioOn] = useState(true);
  const [hapticsOn, setHapticsOn] = useState(true);
  const pulse = useRef(new Animated.Value(0)).current;
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const tick = () => {
    setCount((c) => c + 1);
    pulse.setValue(1);
    Animated.timing(pulse, {
      toValue: 0,
      duration: INTERVAL_MS - 60,
      easing: Easing.out(Easing.quad),
      useNativeDriver: true,
    }).start();
    if (hapticsOn) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(() => {});
    }
    if (audioOn) {
      // Short Japanese syllable approximating "ポッ"
      Speech.speak('ポッ', {
        language: 'ja-JP',
        rate: 1.6,
        pitch: 1.4,
        volume: 1.0,
      });
    }
  };

  const start = () => {
    if (intervalRef.current) return;
    setCount(0);
    tick();
    intervalRef.current = setInterval(tick, INTERVAL_MS);
    setRunning(true);
  };

  const stop = () => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    Speech.stop();
    setRunning(false);
  };

  useEffect(() => {
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
      Speech.stop();
    };
  }, []);

  const pulseScale = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.25],
  });
  const pulseOpacity = pulse.interpolate({
    inputRange: [0, 1],
    outputRange: [0.4, 1],
  });

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={12}
        >
          <Text style={styles.backLabel}>← 戻る</Text>
        </Pressable>
        <Text style={styles.title}>救命手順ガイド</Text>
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <Pressable
          style={styles.callBtn}
          onPress={() => Linking.openURL('tel:119')}
        >
          <Text style={styles.callLabel}>📞 今すぐ119へ</Text>
        </Pressable>

        {/* CPR metronome */}
        <View style={styles.metroCard}>
          <Text style={styles.metroTitle}>🫀 CPRメトロノーム</Text>
          <Text style={styles.metroSub}>
            {BPM} BPM (1分間に{BPM}回)
          </Text>

          <View style={styles.metroVisual}>
            <Animated.View
              style={[
                styles.metroPulse,
                {
                  transform: [{ scale: pulseScale }],
                  opacity: pulseOpacity,
                },
              ]}
            />
            <View style={styles.metroCenter}>
              <Text style={styles.metroCount}>{count}</Text>
              <Text style={styles.metroCountLabel}>圧迫回数</Text>
            </View>
          </View>

          <View style={styles.toggleRow}>
            <Pressable
              onPress={() => setAudioOn((v) => !v)}
              style={[styles.toggle, audioOn && styles.toggleOn]}
            >
              <Text style={[styles.toggleLabel, audioOn && styles.toggleLabelOn]}>
                🔊 音 {audioOn ? 'ON' : 'OFF'}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setHapticsOn((v) => !v)}
              style={[styles.toggle, hapticsOn && styles.toggleOn]}
            >
              <Text
                style={[styles.toggleLabel, hapticsOn && styles.toggleLabelOn]}
              >
                📳 振動 {hapticsOn ? 'ON' : 'OFF'}
              </Text>
            </Pressable>
          </View>

          <Pressable
            style={[styles.metroBtn, running && styles.metroBtnStop]}
            onPress={running ? stop : start}
          >
            <Text style={styles.metroBtnLabel}>
              {running ? '■ 停止' : '▶ テンポ開始'}
            </Text>
          </Pressable>
          <Text style={styles.metroHint}>
            「ポッ」の音と振動に合わせて圧迫してください
          </Text>
        </View>

        {STEPS.map((s) => (
          <View key={s.n} style={styles.card}>
            <View style={styles.numberBadge}>
              <Text style={styles.numberLabel}>{s.n}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.cardTitle}>{s.title}</Text>
              <Text style={styles.cardBody}>{s.body}</Text>
            </View>
          </View>
        ))}

        <Text style={styles.notice}>
          ※ 本ガイドは概要です。地域の救命講習(BLS / 上級救命) の受講を強く推奨します。
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 12,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  backBtn: { padding: 4 },
  backLabel: { color: colors.primary, fontWeight: '600' },
  title: { fontSize: 18, fontWeight: '800', color: colors.foreground },
  container: { padding: 20, gap: 12 },
  callBtn: {
    height: 56,
    borderRadius: radii.lg,
    backgroundColor: colors.emergency,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  callLabel: {
    color: colors.emergencyForeground,
    fontSize: 18,
    fontWeight: '800',
  },
  metroCard: {
    backgroundColor: '#fef2f2',
    borderColor: '#fecaca',
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: 20,
    alignItems: 'center',
    gap: 12,
  },
  metroTitle: { fontWeight: '800', color: colors.foreground, fontSize: 16 },
  metroSub: { color: colors.mutedForeground, fontSize: 12 },
  metroVisual: {
    width: 160,
    height: 160,
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 8,
  },
  metroPulse: {
    position: 'absolute',
    width: 140,
    height: 140,
    borderRadius: 70,
    backgroundColor: colors.emergency,
  },
  metroCenter: { alignItems: 'center', justifyContent: 'center' },
  metroCount: {
    color: colors.emergencyForeground,
    fontSize: 38,
    fontWeight: '900',
  },
  metroCountLabel: {
    color: colors.emergencyForeground,
    fontSize: 11,
    opacity: 0.85,
    marginTop: 2,
  },
  toggleRow: { flexDirection: 'row', gap: 8 },
  toggle: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radii.pill,
    backgroundColor: colors.muted,
  },
  toggleOn: { backgroundColor: colors.foreground },
  toggleLabel: { fontSize: 12, color: colors.mutedForeground, fontWeight: '600' },
  toggleLabelOn: { color: colors.background },
  metroBtn: {
    height: 48,
    paddingHorizontal: 32,
    minWidth: 200,
    borderRadius: radii.md,
    backgroundColor: colors.emergency,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metroBtnStop: { backgroundColor: colors.foreground },
  metroBtnLabel: {
    color: colors.emergencyForeground,
    fontSize: 16,
    fontWeight: '800',
  },
  metroHint: {
    color: colors.mutedForeground,
    fontSize: 11,
    textAlign: 'center',
  },
  card: {
    flexDirection: 'row',
    gap: 12,
    padding: 16,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.lg,
  },
  numberBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  numberLabel: {
    color: colors.primaryForeground,
    fontWeight: '900',
    fontSize: 16,
  },
  cardTitle: { fontWeight: '800', color: colors.foreground, fontSize: 15 },
  cardBody: {
    color: colors.mutedForeground,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 4,
  },
  notice: {
    fontSize: 11,
    color: colors.mutedForeground,
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 16,
  },
});
