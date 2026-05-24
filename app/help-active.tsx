import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useApp } from '@/lib/app-context';
import { colors, radii } from '@/lib/theme';

interface ResponderInfo {
  id: string;
  status: string;
  user_name: string;
  qualification: string;
}

export default function HelpActive() {
  const { currentHelp, cancelHelp, resolveHelp } = useApp();
  const [showDisclaimer, setShowDisclaimer] = useState(true);
  const [cancelTime, setCancelTime] = useState(5);
  const [responders, setResponders] = useState<ResponderInfo[]>([]);

  const fetchResponders = useCallback(async () => {
    if (!currentHelp) return;
    const { data } = await supabase
      .from('responders')
      .select(
        'id, status, user_id, users(name, qualification_type)',
      )
      .eq('help_event_id', currentHelp.id)
      .in('status', ['heading', 'arrived']);

    if (data) {
      setResponders(
        data.map((r: any) => ({
          id: r.id,
          status: r.status,
          user_name: r.users?.name ?? '不明',
          qualification: r.users?.qualification_type ?? '',
        })),
      );
    }
  }, [currentHelp]);

  useEffect(() => {
    if (!currentHelp) {
      router.replace('/(tabs)/home');
      return;
    }
    fetchResponders();
  }, [currentHelp, fetchResponders]);

  // Cancel countdown
  useEffect(() => {
    if (cancelTime <= 0) return;
    const t = setTimeout(() => setCancelTime((p) => p - 1), 1000);
    return () => clearTimeout(t);
  }, [cancelTime]);

  // Realtime
  useEffect(() => {
    if (!currentHelp) return;
    const channelName = `help-active-${currentHelp.id}-${Date.now()}`;
    const channel = supabase.channel(channelName);
    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'responders',
          filter: `help_event_id=eq.${currentHelp.id}`,
        },
        () => fetchResponders(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentHelp, fetchResponders]);

  if (!currentHelp) return null;

  const onCallEmergency = () => {
    Linking.openURL('tel:119').catch(() =>
      Alert.alert('発信失敗', '電話アプリを開けませんでした'),
    );
  };

  const onCancel = async () => {
    await cancelHelp();
    router.replace('/(tabs)/home');
  };

  const onResolve = () => {
    Alert.alert('解決済みにしますか？', '', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: '解決済み',
        style: 'destructive',
        onPress: async () => {
          await resolveHelp();
          router.replace('/(tabs)/home');
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.safe} edges={['bottom']}>
      <Modal visible={showDisclaimer} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <Text style={styles.modalIcon}>🛡️</Text>
            <Text style={styles.modalTitle}>重要</Text>
            <Text style={styles.modalBody}>
              このアプリは応急救護の支援ツールです。{'\n'}
              <Text style={{ fontWeight: '800' }}>119番通報を最優先</Text>
              してください。
            </Text>
            <Pressable
              style={styles.modalBtn}
              onPress={() => setShowDisclaimer(false)}
            >
              <Text style={styles.modalBtnLabel}>理解しました</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <View style={styles.banner}>
        <Text style={styles.bannerSmall}>HELP発信中</Text>
        <Text style={styles.bannerBig}>{currentHelp.situation}</Text>
      </View>

      <ScrollView contentContainerStyle={styles.container}>
        <Pressable style={styles.callBtn} onPress={onCallEmergency}>
          <Text style={styles.callLabel}>📞 今すぐ119へ</Text>
        </Pressable>

        {cancelTime > 0 && (
          <Pressable style={styles.cancelBtn} onPress={onCancel}>
            <Text style={styles.cancelLabel}>
              ✕ キャンセル（{cancelTime}秒）
            </Text>
          </Pressable>
        )}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>近隣への通知</Text>
          <Text style={styles.cardSub}>
            半径約1km以内の救助者へ送信済み
          </Text>
          <View style={styles.statusRow}>
            <View
              style={[
                styles.dot,
                {
                  backgroundColor:
                    responders.length > 0 ? colors.safe : colors.warning,
                },
              ]}
            />
            <Text style={styles.statusText}>
              {responders.length > 0
                ? `${responders.length}人が向かっています`
                : '救助者を探しています…'}
            </Text>
          </View>
        </View>

        {responders.map((r) => (
          <View key={r.id} style={styles.responder}>
            <View style={{ flex: 1 }}>
              <Text style={styles.responderName}>{r.user_name}</Text>
              <Text style={styles.responderQual}>
                {r.qualification || '救助者'}
              </Text>
            </View>
            <Text style={styles.responderStatus}>
              {r.status === 'arrived' ? '✅ 到着' : '🏃 向かっています'}
            </Text>
          </View>
        ))}

        <View style={styles.row}>
          <Pressable
            style={styles.subBtn}
            onPress={() => router.push(`/incident/${currentHelp.id}`)}
          >
            <Text style={styles.subBtnLabel}>📍 現場マップ</Text>
          </Pressable>
          <Pressable
            style={styles.subBtn}
            onPress={() => router.push('/guide')}
          >
            <Text style={styles.subBtnLabel}>📖 手順ガイド</Text>
          </Pressable>
        </View>

        {cancelTime <= 0 && (
          <Pressable style={styles.resolveBtn} onPress={onResolve}>
            <Text style={styles.resolveLabel}>解決済み</Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  banner: {
    backgroundColor: colors.emergency,
    paddingTop: 56,
    paddingBottom: 16,
    alignItems: 'center',
  },
  bannerSmall: {
    color: colors.emergencyForeground,
    fontSize: 13,
    opacity: 0.9,
  },
  bannerBig: {
    color: colors.emergencyForeground,
    fontSize: 24,
    fontWeight: '900',
    marginTop: 4,
  },
  container: { padding: 20, gap: 12 },
  callBtn: {
    height: 64,
    borderRadius: radii.lg,
    backgroundColor: colors.emergency,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callLabel: {
    color: colors.emergencyForeground,
    fontSize: 20,
    fontWeight: '800',
  },
  cancelBtn: {
    height: 52,
    borderRadius: radii.lg,
    borderColor: colors.border,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelLabel: { color: colors.foreground, fontWeight: '700' },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: 16,
    gap: 6,
  },
  cardTitle: { fontWeight: '800', color: colors.foreground, fontSize: 15 },
  cardSub: { color: colors.mutedForeground, fontSize: 12 },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  dot: { width: 12, height: 12, borderRadius: 6 },
  statusText: { color: colors.foreground, fontWeight: '600' },
  responder: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.md,
    padding: 12,
  },
  responderName: { color: colors.foreground, fontWeight: '700' },
  responderQual: { color: colors.mutedForeground, fontSize: 12 },
  responderStatus: { color: colors.safe, fontWeight: '700', fontSize: 12 },
  row: { flexDirection: 'row', gap: 8 },
  subBtn: {
    flex: 1,
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  subBtnLabel: { color: colors.foreground, fontWeight: '600' },
  resolveBtn: {
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.safe,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  resolveLabel: { color: colors.safeForeground, fontWeight: '800' },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: 24,
    width: '100%',
    maxWidth: 360,
    alignItems: 'center',
    gap: 8,
  },
  modalIcon: { fontSize: 40 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: colors.foreground },
  modalBody: {
    color: colors.mutedForeground,
    textAlign: 'center',
    lineHeight: 22,
    marginVertical: 8,
  },
  modalBtn: {
    height: 48,
    width: '100%',
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  modalBtnLabel: { color: colors.primaryForeground, fontWeight: '800' },
});
