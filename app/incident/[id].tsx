import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView, { Circle as MapCircle, Marker, PROVIDER_DEFAULT } from 'react-native-maps';
import { useLocalSearchParams, router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { useApp } from '@/lib/app-context';
import { useLocation } from '@/lib/use-location';
import { colors, radii } from '@/lib/theme';

interface HelpEventData {
  id: string;
  situation: string;
  lat: number;
  lng: number;
  status: string;
  caller_id: string;
}

interface ResponderRow {
  id: string;
  user_id: string;
  status: string;
  name: string;
  qualification: string;
  lat: number | null;
  lng: number | null;
}

export default function Incident() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { authUser, dbUser, updateDbUser } = useAuth();
  const { setActiveIncidentId } = useApp();
  const { position } = useLocation(true);

  const [event, setEvent] = useState<HelpEventData | null>(null);
  const [responders, setResponders] = useState<ResponderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [myResponderId, setMyResponderId] = useState<string | null>(null);
  const [myStatus, setMyStatus] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    if (!id) return;
    const { data: ev } = await supabase
      .from('help_events')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    if (ev) setEvent(ev as HelpEventData);

    const { data: rData } = await supabase
      .from('responders')
      .select(
        'id, user_id, status, users(name, qualification_type, lat, lng)',
      )
      .eq('help_event_id', id);

    if (rData) {
      const rows: ResponderRow[] = rData.map((r: any) => ({
        id: r.id,
        user_id: r.user_id,
        status: r.status,
        name: r.users?.name ?? '不明',
        qualification: r.users?.qualification_type ?? '',
        lat: r.users?.lat ?? null,
        lng: r.users?.lng ?? null,
      }));
      setResponders(rows);
      const mine = rows.find((r) => r.user_id === authUser?.id);
      if (mine) {
        setMyResponderId(mine.id);
        setMyStatus(mine.status);
      } else {
        setMyResponderId(null);
        setMyStatus(null);
      }
    }
    setLoading(false);
  }, [id, authUser?.id]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Push my latest position into users table so caller sees me on the map
  useEffect(() => {
    if (!position || !authUser) return;
    updateDbUser({
      lat: position.latitude,
      lng: position.longitude,
      last_location_updated_at: new Date(position.timestamp).toISOString(),
    });
  }, [position, authUser, updateDbUser]);

  // Realtime
  useEffect(() => {
    if (!id) return;
    const channelName = `incident-${id}-${Date.now()}`;
    const channel = supabase.channel(channelName);
    channel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'responders',
          filter: `help_event_id=eq.${id}`,
        },
        () => fetchData(),
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'help_events',
          filter: `id=eq.${id}`,
        },
        () => fetchData(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [id, fetchData]);

  const visibleResponders = useMemo(
    () =>
      responders.filter(
        (r) =>
          (r.status === 'heading' || r.status === 'arrived') &&
          r.lat != null &&
          r.lng != null,
      ),
    [responders],
  );

  const region = useMemo(() => {
    if (event?.lat && event?.lng) {
      return {
        latitude: event.lat,
        longitude: event.lng,
        latitudeDelta: 0.01,
        longitudeDelta: 0.01,
      };
    }
    if (position) {
      return {
        latitude: position.latitude,
        longitude: position.longitude,
        latitudeDelta: 0.02,
        longitudeDelta: 0.02,
      };
    }
    return {
      latitude: 35.6812,
      longitude: 139.7671,
      latitudeDelta: 0.05,
      longitudeDelta: 0.05,
    };
  }, [event, position]);

  const updateMyStatus = async (next: 'arrived' | 'declined') => {
    if (!myResponderId) return;
    const { error } = await supabase
      .from('responders')
      .update({ status: next })
      .eq('id', myResponderId);
    if (error) return Alert.alert('更新失敗', error.message);
    if (next === 'declined') {
      await setActiveIncidentId(null);
      router.replace('/(tabs)/inbox');
    } else {
      fetchData();
    }
  };

  const onCallEmergency = () => {
    Linking.openURL('tel:119').catch(() =>
      Alert.alert('発信失敗', '電話アプリを開けませんでした'),
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.dim}>現場情報取得中…</Text>
        </View>
      </SafeAreaView>
    );
  }

  if (!event) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.center}>
          <Text>現場情報を取得できませんでした</Text>
          <Pressable style={styles.retry} onPress={fetchData}>
            <Text style={styles.retryLabel}>再試行</Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  const isCaller = event.caller_id === authUser?.id;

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
        <View style={{ flex: 1 }}>
          <Text style={styles.title}>現場マップ</Text>
          <Text style={styles.subtitle}>
            {event.situation}・救助者{visibleResponders.length}名
          </Text>
        </View>
      </View>

      <MapView
        provider={PROVIDER_DEFAULT}
        style={styles.map}
        initialRegion={region}
      >
        {/* 1km radius circle around patient (matches HELP notification range) */}
        <MapCircle
          center={{ latitude: event.lat, longitude: event.lng }}
          radius={1000}
          strokeColor="rgba(220, 38, 38, 0.55)"
          fillColor="rgba(220, 38, 38, 0.08)"
          strokeWidth={2}
        />
        <Marker
          coordinate={{ latitude: event.lat, longitude: event.lng }}
          pinColor="red"
          title="要救護者"
          description={event.situation}
        />
        {visibleResponders.map((r) => (
          <Marker
            key={r.id}
            coordinate={{ latitude: r.lat as number, longitude: r.lng as number }}
            pinColor="blue"
            title={r.name}
            description={
              r.status === 'arrived' ? '到着' : '向かっています'
            }
          />
        ))}
        {position && !isCaller && (
          <Marker
            coordinate={{
              latitude: position.latitude,
              longitude: position.longitude,
            }}
            pinColor="green"
            title="あなた"
          />
        )}
      </MapView>

      {(event.status === 'resolved' || event.status === 'cancelled') && (
        <View style={styles.resolvedOverlay} pointerEvents="box-none">
          <View style={styles.resolvedCard}>
            <Text style={styles.resolvedIcon}>
              {event.status === 'resolved' ? '✅' : '⛔'}
            </Text>
            <Text style={styles.resolvedTitle}>
              {event.status === 'resolved'
                ? '解決済みになりました'
                : 'キャンセルされました'}
            </Text>
            <Text style={styles.resolvedBody}>
              発信者がこの要請を{event.status === 'resolved' ? '解決' : 'キャンセル'}
              しました。お疲れ様でした。
            </Text>
            <Pressable
              style={styles.resolvedBtn}
              onPress={async () => {
                await setActiveIncidentId(null);
                router.replace('/(tabs)/inbox');
              }}
            >
              <Text style={styles.resolvedBtnLabel}>受信箱に戻る</Text>
            </Pressable>
          </View>
        </View>
      )}

      <View style={styles.footer}>
        <View style={styles.legendRow}>
          <Legend color="#dc2626" label="要救護者" />
          <Legend color="#2563eb" label="救助者" />
          {!isCaller && <Legend color="#16a34a" label="あなた" />}
        </View>

        <View style={styles.actions}>
          <Pressable style={styles.callBtn} onPress={onCallEmergency}>
            <Text style={styles.callLabel}>📞 119</Text>
          </Pressable>

          {!isCaller && myStatus === 'heading' && (
            <Pressable
              style={[styles.actionBtn, { backgroundColor: colors.safe }]}
              onPress={() => updateMyStatus('arrived')}
            >
              <Text style={[styles.actionLabel, { color: colors.safeForeground }]}>
                ✅ 到着しました
              </Text>
            </Pressable>
          )}
          {!isCaller && myStatus === 'arrived' && (
            <View
              style={[styles.actionBtn, { backgroundColor: colors.muted }]}
            >
              <Text style={[styles.actionLabel, { color: colors.foreground }]}>
                到着済み
              </Text>
            </View>
          )}
          {!isCaller && myStatus && myStatus !== 'declined' && (
            <Pressable
              style={[styles.actionBtn, { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }]}
              onPress={() => updateMyStatus('declined')}
            >
              <Text style={[styles.actionLabel, { color: colors.foreground }]}>
                辞退
              </Text>
            </Pressable>
          )}
        </View>

        <Text style={styles.debug}>
          自分: {dbUser?.available ? 'ON' : 'OFF'} ・ lat:{' '}
          {dbUser?.lat?.toFixed(4) ?? '未'} ・ lng:{' '}
          {dbUser?.lng?.toFixed(4) ?? '未'}
        </Text>
      </View>
    </SafeAreaView>
  );
}

function Legend({ color, label }: { color: string; label: string }) {
  return (
    <View style={styles.legend}>
      <View style={[styles.legendDot, { backgroundColor: color }]} />
      <Text style={styles.legendLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  dim: { color: colors.mutedForeground },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
    gap: 12,
  },
  backBtn: { padding: 4 },
  backLabel: { color: colors.primary, fontWeight: '600' },
  title: { fontWeight: '800', fontSize: 16, color: colors.foreground },
  subtitle: { color: colors.mutedForeground, fontSize: 12, marginTop: 2 },
  map: { flex: 1 },
  footer: {
    padding: 16,
    borderTopColor: colors.border,
    borderTopWidth: 1,
    gap: 12,
  },
  legendRow: { flexDirection: 'row', gap: 16 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 5 },
  legendLabel: { color: colors.mutedForeground, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8 },
  callBtn: {
    flex: 1,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.emergency,
    alignItems: 'center',
    justifyContent: 'center',
  },
  callLabel: {
    color: colors.emergencyForeground,
    fontSize: 16,
    fontWeight: '800',
  },
  actionBtn: {
    flex: 1,
    height: 48,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionLabel: { fontWeight: '700' },
  retry: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
  },
  retryLabel: { color: colors.primaryForeground, fontWeight: '700' },
  debug: { fontSize: 10, color: colors.mutedForeground },
  resolvedOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  resolvedCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: 24,
    alignItems: 'center',
    gap: 8,
  },
  resolvedIcon: { fontSize: 48 },
  resolvedTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.foreground,
    marginTop: 4,
  },
  resolvedBody: {
    fontSize: 13,
    color: colors.mutedForeground,
    textAlign: 'center',
    lineHeight: 19,
    marginVertical: 8,
  },
  resolvedBtn: {
    height: 48,
    width: '100%',
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  resolvedBtnLabel: { color: colors.primaryForeground, fontWeight: '800' },
});
