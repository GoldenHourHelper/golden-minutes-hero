import { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth-context';
import { useLocation } from '@/lib/use-location';
import { colors, radii } from '@/lib/theme';

const QUALIFICATIONS = [
  '無資格',
  'BLS講習修了',
  '上級救命講習',
  '看護師',
  '医師',
  '救急救命士',
  '消防団員',
  'その他',
];

export default function Profile() {
  const { dbUser, authUser, updateDbUser } = useAuth();
  const { getCurrentPosition } = useLocation();
  const [name, setName] = useState(dbUser?.name ?? '');
  const [role, setRole] = useState<'general' | 'rescuer'>(
    dbUser?.role ?? 'general',
  );
  const [qual, setQual] = useState<string>(dbUser?.qualification_type ?? '');
  const [saving, setSaving] = useState(false);

  const onSave = async () => {
    if (!name.trim()) return Alert.alert('入力エラー', '名前は必須です');
    setSaving(true);
    try {
      await updateDbUser({
        name: name.trim(),
        role,
        qualification_type: qual || null,
      });
      Alert.alert('保存しました');
    } finally {
      setSaving(false);
    }
  };

  const onRefreshLocation = async () => {
    const pos = await getCurrentPosition();
    if (!pos) return Alert.alert('取得失敗', '位置情報を取得できませんでした');
    await updateDbUser({
      lat: pos.latitude,
      lng: pos.longitude,
      last_location_updated_at: new Date(pos.timestamp).toISOString(),
    });
    Alert.alert('更新しました', `${pos.latitude.toFixed(5)}, ${pos.longitude.toFixed(5)}`);
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>👤 プロフィール</Text>
        <Text style={styles.email}>{authUser?.email}</Text>

        <Text style={styles.label}>名前</Text>
        <TextInput
          value={name}
          onChangeText={setName}
          style={styles.input}
          placeholder="名前"
          placeholderTextColor={colors.mutedForeground}
        />

        <Text style={styles.label}>役割</Text>
        <View style={styles.row}>
          {(
            [
              { v: 'general', label: '一般ユーザー' },
              { v: 'rescuer', label: '救助者' },
            ] as const
          ).map((opt) => (
            <Pressable
              key={opt.v}
              onPress={() => setRole(opt.v)}
              style={[styles.choice, role === opt.v && styles.choiceActive]}
            >
              <Text
                style={[
                  styles.choiceLabel,
                  role === opt.v && styles.choiceLabelActive,
                ]}
              >
                {opt.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {role === 'rescuer' && (
          <>
            <Text style={styles.label}>救命資格 / 経験</Text>
            <View style={styles.wrap}>
              {QUALIFICATIONS.map((q) => (
                <Pressable
                  key={q}
                  onPress={() => setQual(q)}
                  style={[styles.chip, qual === q && styles.chipActive]}
                >
                  <Text
                    style={[
                      styles.chipLabel,
                      qual === q && styles.chipLabelActive,
                    ]}
                  >
                    {q}
                  </Text>
                </Pressable>
              ))}
            </View>
          </>
        )}

        <Pressable
          style={[styles.submit, saving && { opacity: 0.6 }]}
          onPress={onSave}
          disabled={saving}
        >
          <Text style={styles.submitLabel}>
            {saving ? '保存中…' : '保存'}
          </Text>
        </Pressable>

        <View style={styles.divider} />

        <Text style={styles.label}>現在地</Text>
        <Text style={styles.locText}>
          {dbUser?.lat != null && dbUser?.lng != null
            ? `${dbUser.lat.toFixed(5)}, ${dbUser.lng.toFixed(5)}`
            : '未設定'}
        </Text>
        <Pressable style={styles.secondary} onPress={onRefreshLocation}>
          <Text style={styles.secondaryLabel}>📍 現在地を更新</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { padding: 24, gap: 8 },
  title: { fontSize: 22, fontWeight: '800', color: colors.foreground },
  email: { color: colors.mutedForeground, fontSize: 13, marginBottom: 12 },
  label: {
    fontSize: 13,
    color: colors.mutedForeground,
    marginTop: 12,
    marginBottom: 6,
  },
  input: {
    height: 48,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.foreground,
  },
  row: { flexDirection: 'row', gap: 8 },
  choice: {
    flex: 1,
    height: 52,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.md,
    borderColor: colors.border,
    borderWidth: 1,
    backgroundColor: colors.background,
  },
  choiceActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  choiceLabel: { color: colors.foreground, fontWeight: '600' },
  choiceLabelActive: { color: colors.primaryForeground },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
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
  submit: {
    marginTop: 16,
    height: 48,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitLabel: { color: colors.primaryForeground, fontWeight: '700' },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: 24,
  },
  locText: { fontSize: 16, color: colors.foreground, marginBottom: 12 },
  secondary: {
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.muted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryLabel: { color: colors.foreground, fontWeight: '600' },
});
