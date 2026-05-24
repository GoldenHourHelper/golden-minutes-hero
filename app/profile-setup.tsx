import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { router } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '@/lib/auth-context';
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

export default function ProfileSetup() {
  const { dbUser, updateDbUser, refreshDbUser } = useAuth();
  const [name, setName] = useState(dbUser?.name ?? '');
  const [role, setRole] = useState<'general' | 'rescuer'>(
    dbUser?.role ?? 'general',
  );
  const [qual, setQual] = useState<string>(dbUser?.qualification_type ?? '');
  const [submitting, setSubmitting] = useState(false);

  const onSave = async () => {
    if (!name.trim()) {
      return Alert.alert('入力エラー', '名前を入力してください');
    }
    setSubmitting(true);
    try {
      await updateDbUser({
        name: name.trim(),
        role,
        qualification_type: qual || null,
      });
      await refreshDbUser();
      router.replace('/(tabs)/home');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={styles.title}>プロフィール設定</Text>
          <Text style={styles.subtitle}>あなたについて教えてください</Text>

          <Text style={styles.label}>名前 / ニックネーム</Text>
          <TextInput
            value={name}
            onChangeText={setName}
            style={styles.input}
            placeholder="例: 山田 太郎"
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
                style={[
                  styles.choice,
                  role === opt.v && styles.choiceActive,
                ]}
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
                    style={[
                      styles.chip,
                      qual === q && styles.chipActive,
                    ]}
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
            style={[styles.submit, submitting && { opacity: 0.6 }]}
            onPress={onSave}
            disabled={submitting}
          >
            <Text style={styles.submitLabel}>
              {submitting ? '保存中…' : '保存して開始'}
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { padding: 24, gap: 8 },
  title: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.foreground,
    marginTop: 8,
  },
  subtitle: {
    fontSize: 13,
    color: colors.mutedForeground,
    marginBottom: 16,
  },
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
    height: 56,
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
    marginTop: 32,
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  submitLabel: {
    color: colors.primaryForeground,
    fontWeight: '700',
    fontSize: 16,
  },
});
