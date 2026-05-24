import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth-context';
import { useLocation } from '@/lib/use-location';
import { colors, radii } from '@/lib/theme';

export default function Settings() {
  const { dbUser, authUser, updateDbUser, signOut } = useAuth();
  const { getCurrentPosition } = useLocation();
  const [updatingLoc, setUpdatingLoc] = useState(false);

  const onToggleAvailable = async (v: boolean) => {
    if (v) {
      // turning ON also refreshes location
      const pos = await getCurrentPosition();
      if (!pos) {
        Alert.alert(
          '位置情報必須',
          '対応可能をONにするには位置情報の許可が必要です',
        );
        return;
      }
      await updateDbUser({
        available: true,
        lat: pos.latitude,
        lng: pos.longitude,
        last_location_updated_at: new Date(pos.timestamp).toISOString(),
      });
    } else {
      await updateDbUser({ available: false });
    }
  };

  const onRefreshLocation = async () => {
    setUpdatingLoc(true);
    try {
      const pos = await getCurrentPosition();
      if (!pos)
        return Alert.alert('取得失敗', '位置情報を取得できませんでした');
      await updateDbUser({
        lat: pos.latitude,
        lng: pos.longitude,
        last_location_updated_at: new Date(pos.timestamp).toISOString(),
      });
      Alert.alert(
        '更新しました',
        `${pos.latitude.toFixed(5)}, ${pos.longitude.toFixed(5)}`,
      );
    } finally {
      setUpdatingLoc(false);
    }
  };

  const onSignOut = () => {
    Alert.alert('ログアウトしますか？', '', [
      { text: 'キャンセル', style: 'cancel' },
      {
        text: 'ログアウト',
        style: 'destructive',
        onPress: async () => {
          await signOut();
          router.replace('/auth');
        },
      },
    ]);
  };

  const isRescuer = dbUser?.role === 'rescuer';

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>⚙️ 設定</Text>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>救助者設定</Text>
          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>対応可能</Text>
              <Text style={styles.rowSub}>
                {isRescuer
                  ? 'ONの間、近隣のHELP通知を受け取ります'
                  : 'プロフィールで「救助者」に設定すると有効化できます'}
              </Text>
            </View>
            <Switch
              value={!!dbUser?.available && isRescuer}
              onValueChange={onToggleAvailable}
              disabled={!isRescuer}
              trackColor={{ false: colors.border, true: colors.safe }}
            />
          </View>

          <View style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowLabel}>通知音</Text>
              <Text style={styles.rowSub}>HELP受信時の音</Text>
            </View>
            <Switch
              value={!!dbUser?.notification_sound}
              onValueChange={(v) => updateDbUser({ notification_sound: v })}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>位置情報</Text>
          <Text style={styles.rowSub}>
            {dbUser?.lat != null && dbUser?.lng != null
              ? `${dbUser.lat.toFixed(5)}, ${dbUser.lng.toFixed(5)}`
              : '未設定'}
          </Text>
          <Pressable
            style={[styles.btn, updatingLoc && { opacity: 0.6 }]}
            onPress={onRefreshLocation}
            disabled={updatingLoc}
          >
            <Text style={styles.btnLabel}>
              {updatingLoc ? '取得中…' : '📍 現在地を更新'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>その他</Text>
          <Pressable
            style={styles.btn}
            onPress={() => router.push('/guide')}
          >
            <Text style={styles.btnLabel}>📖 救命手順ガイド</Text>
          </Pressable>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionLabel}>アカウント</Text>
          <Text style={styles.rowSub}>{authUser?.email}</Text>
          <Pressable style={styles.btnDanger} onPress={onSignOut}>
            <Text style={styles.btnDangerLabel}>ログアウト</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { padding: 24, gap: 16 },
  title: {
    fontSize: 22,
    fontWeight: '800',
    color: colors.foreground,
    marginBottom: 8,
  },
  section: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: 16,
    gap: 12,
  },
  sectionLabel: {
    fontSize: 12,
    color: colors.mutedForeground,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rowLabel: { fontSize: 15, color: colors.foreground, fontWeight: '600' },
  rowSub: { fontSize: 12, color: colors.mutedForeground, marginTop: 2 },
  btn: {
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnLabel: { color: colors.foreground, fontWeight: '600' },
  btnDanger: {
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.emergency,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnDangerLabel: { color: colors.emergencyForeground, fontWeight: '700' },
});
