import { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/lib/auth-context';
import { useApp } from '@/lib/app-context';
import { colors, radii } from '@/lib/theme';

interface InboxItem {
  id: string;
  help_event_id: string;
  status: string;
  event_status: 'active' | 'resolved' | 'cancelled';
  situation: string;
  caller_name: string;
  lat: number;
  lng: number;
  created_at: string;
}

export default function Inbox() {
  const { authUser, dbUser } = useAuth();
  const { setActiveIncidentId } = useApp();
  const [items, setItems] = useState<InboxItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchItems = useCallback(async () => {
    if (!authUser) return;
    try {
      const { data, error } = await supabase
        .from('responders')
        .select(
          'id, help_event_id, status, created_at, help_events(situation, lat, lng, status, caller_id, users!help_events_caller_id_fkey(name))',
        )
        .eq('user_id', authUser.id)
        .order('created_at', { ascending: false })
        .limit(30);

      if (error) {
        console.warn('Inbox fetch error:', error);
        return;
      }
      const mapped: InboxItem[] = (data ?? [])
        .map((r: any) => ({
          id: r.id,
          help_event_id: r.help_event_id,
          status: r.status,
          event_status:
            (r.help_events?.status as InboxItem['event_status']) ?? 'active',
          situation: r.help_events?.situation ?? '',
          caller_name: r.help_events?.users?.name ?? '不明',
          lat: r.help_events?.lat ?? 0,
          lng: r.help_events?.lng ?? 0,
          created_at: r.created_at,
        }))
        // Hide responder rows that this user has explicitly declined
        .filter((it) => it.status !== 'declined');
      setItems(mapped);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [authUser]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  // Realtime: own responders + any help_events updates (caller resolves)
  useEffect(() => {
    if (!authUser) return;
    const ts = Date.now();
    const respChannel = supabase.channel(`inbox-resp-${authUser.id}-${ts}`);
    respChannel
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'responders',
          filter: `user_id=eq.${authUser.id}`,
        },
        () => fetchItems(),
      )
      .subscribe();

    const eventChannel = supabase.channel(`inbox-events-${authUser.id}-${ts}`);
    eventChannel
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'help_events',
        },
        () => fetchItems(),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(respChannel);
      supabase.removeChannel(eventChannel);
    };
  }, [authUser, fetchItems]);

  const respond = async (
    id: string,
    helpEventId: string,
    accept: boolean,
  ) => {
    const { error } = await supabase
      .from('responders')
      .update({ status: accept ? 'heading' : 'declined' })
      .eq('id', id);
    if (error) {
      Alert.alert('エラー', error.message);
      return;
    }
    if (accept) {
      await setActiveIncidentId(helpEventId);
      router.push(`/incident/${helpEventId}`);
    }
    fetchItems();
  };

  const getEventBadge = (item: InboxItem) => {
    if (item.event_status === 'resolved')
      return { bg: '#dcfce7', color: colors.safe, label: '✅ 解決済み' };
    if (item.event_status === 'cancelled')
      return { bg: '#fee2e2', color: colors.emergency, label: '⛔ キャンセル' };
    if (item.status === 'heading')
      return { bg: '#dcfce7', color: colors.safe, label: '向かっています' };
    if (item.status === 'arrived')
      return { bg: '#dcfce7', color: colors.safe, label: '到着' };
    return { bg: '#fef3c7', color: colors.warning, label: '未対応' };
  };

  const liveItems = items.filter((i) => i.event_status === 'active');
  const closedItems = items.filter((i) => i.event_status !== 'active');

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>📬 受信箱</Text>
      </View>
      <ScrollView
        contentContainerStyle={styles.container}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchItems();
            }}
          />
        }
      >
        {loading ? (
          <Text style={styles.empty}>読み込み中…</Text>
        ) : items.length === 0 ? (
          <View style={styles.emptyBox}>
            <Text style={styles.emptyEmoji}>🔔</Text>
            <Text style={styles.empty}>通知はありません</Text>
            {dbUser?.role !== 'rescuer' && (
              <Text style={styles.emptySub}>
                救助者として通知を受けるには、プロフィールで「救助者」を選択し、設定で「対応可能」をONにしてください。
              </Text>
            )}
            {dbUser?.role === 'rescuer' && !dbUser?.available && (
              <Text style={styles.emptySub}>
                ⚠ 現在「対応不可」です。設定からONにすると通知を受け取れます。
              </Text>
            )}
          </View>
        ) : (
          <>
            {liveItems.length > 0 && (
              <Text style={styles.sectionLabel}>進行中</Text>
            )}
            {liveItems.map((item) => {
              const badge = getEventBadge(item);
              return (
                <View key={item.id} style={styles.card}>
                  <View style={styles.cardHead}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.cardSituation}>{item.situation}</Text>
                      <Text style={styles.cardSub}>
                        {item.caller_name}さんからの救護要請
                      </Text>
                    </View>
                    <View
                      style={[styles.badge, { backgroundColor: badge.bg }]}
                    >
                      <Text
                        style={[styles.badgeLabel, { color: badge.color }]}
                      >
                        {badge.label}
                      </Text>
                    </View>
                  </View>

                  <Text style={styles.meta}>
                    🕒{' '}
                    {new Date(item.created_at).toLocaleTimeString('ja-JP', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                    {'  📍 '}
                    {item.lat.toFixed(4)}, {item.lng.toFixed(4)}
                  </Text>

                  {item.status === 'notified' ? (
                    <View style={styles.actions}>
                      <Pressable
                        style={[styles.btn, styles.btnPrimary]}
                        onPress={() =>
                          respond(item.id, item.help_event_id, true)
                        }
                      >
                        <Text style={styles.btnPrimaryLabel}>
                          🚀 向かいます
                        </Text>
                      </Pressable>
                      <Pressable
                        style={[styles.btn, styles.btnGhost]}
                        onPress={() =>
                          respond(item.id, item.help_event_id, false)
                        }
                      >
                        <Text style={styles.btnGhostLabel}>辞退</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <Pressable
                      style={[styles.btn, styles.btnPrimary]}
                      onPress={async () => {
                        await setActiveIncidentId(item.help_event_id);
                        router.push(`/incident/${item.help_event_id}`);
                      }}
                    >
                      <Text style={styles.btnPrimaryLabel}>
                        📍 現場マップを開く
                      </Text>
                    </Pressable>
                  )}
                </View>
              );
            })}

            {closedItems.length > 0 && (
              <Text style={styles.sectionLabel}>完了 / キャンセル</Text>
            )}
            {closedItems.map((item) => {
              const badge = getEventBadge(item);
              return (
                <View key={item.id} style={[styles.card, styles.cardMuted]}>
                  <View style={styles.cardHead}>
                    <View style={{ flex: 1 }}>
                      <Text
                        style={[styles.cardSituation, { color: colors.mutedForeground }]}
                      >
                        {item.situation}
                      </Text>
                      <Text style={styles.cardSub}>
                        {item.caller_name}さんの要請
                      </Text>
                    </View>
                    <View
                      style={[styles.badge, { backgroundColor: badge.bg }]}
                    >
                      <Text
                        style={[styles.badgeLabel, { color: badge.color }]}
                      >
                        {badge.label}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.meta}>
                    🕒{' '}
                    {new Date(item.created_at).toLocaleTimeString('ja-JP', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </Text>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  header: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 12,
    borderBottomColor: colors.border,
    borderBottomWidth: 1,
  },
  title: { fontSize: 20, fontWeight: '800', color: colors.foreground },
  container: { padding: 16, gap: 12 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.mutedForeground,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginTop: 4,
  },
  empty: { textAlign: 'center', color: colors.mutedForeground, marginTop: 24 },
  emptyBox: { alignItems: 'center', padding: 24, gap: 8 },
  emptyEmoji: { fontSize: 36 },
  emptySub: {
    color: colors.mutedForeground,
    fontSize: 12,
    textAlign: 'center',
    paddingHorizontal: 16,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: 16,
    gap: 12,
  },
  cardMuted: { backgroundColor: colors.muted, opacity: 0.85 },
  cardHead: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  cardSituation: { fontSize: 16, fontWeight: '800', color: colors.foreground },
  cardSub: { fontSize: 12, color: colors.mutedForeground, marginTop: 2 },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.pill,
  },
  badgeLabel: { fontSize: 11, fontWeight: '700' },
  meta: { color: colors.mutedForeground, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 8 },
  btn: {
    flex: 1,
    height: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnPrimary: { backgroundColor: colors.safe },
  btnPrimaryLabel: { color: colors.safeForeground, fontWeight: '700' },
  btnGhost: {
    flex: 0,
    paddingHorizontal: 16,
    borderColor: colors.border,
    borderWidth: 1,
  },
  btnGhostLabel: { color: colors.foreground, fontWeight: '600' },
});
