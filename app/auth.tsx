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

type Mode = 'signin' | 'signup' | 'reset';

export default function Auth() {
  const { signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<Mode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const onSubmit = async () => {
    if (!email) return Alert.alert('入力エラー', 'メールアドレスを入力してください');
    if (mode !== 'reset' && password.length < 6) {
      return Alert.alert('入力エラー', 'パスワードは6文字以上で入力してください');
    }
    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const { error } = await signIn(email, password);
        if (error) return Alert.alert('ログイン失敗', error);
        router.replace('/');
      } else if (mode === 'signup') {
        const { error } = await signUp(email, password);
        if (error) return Alert.alert('登録失敗', error);
        Alert.alert(
          '登録完了',
          'メールを確認のうえログインしてください。\n（メール確認OFF設定の場合はそのままログインできます）',
        );
        setMode('signin');
      } else {
        const { error } = await resetPassword(email);
        if (error) return Alert.alert('送信失敗', error);
        Alert.alert('送信しました', 'パスワード再設定リンクを送信しました');
        setMode('signin');
      }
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
          <Text style={styles.title}>Golden Minutes Hero</Text>
          <Text style={styles.subtitle}>
            救急車到着までの「命」を市民同士でつなぐ
          </Text>

          <View style={styles.tabs}>
            {(['signin', 'signup'] as const).map((m) => (
              <Pressable
                key={m}
                onPress={() => setMode(m)}
                style={[styles.tab, mode === m && styles.tabActive]}
              >
                <Text
                  style={[
                    styles.tabLabel,
                    mode === m && styles.tabLabelActive,
                  ]}
                >
                  {m === 'signin' ? 'ログイン' : '新規登録'}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.label}>メールアドレス</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            autoComplete="email"
            placeholder="you@example.com"
            placeholderTextColor={colors.mutedForeground}
          />

          {mode !== 'reset' && (
            <>
              <Text style={styles.label}>パスワード</Text>
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                placeholder="6文字以上"
                placeholderTextColor={colors.mutedForeground}
              />
            </>
          )}

          <Pressable
            style={[styles.submit, submitting && styles.submitDisabled]}
            onPress={onSubmit}
            disabled={submitting}
          >
            <Text style={styles.submitLabel}>
              {submitting
                ? '処理中…'
                : mode === 'signin'
                  ? 'ログイン'
                  : mode === 'signup'
                    ? '登録'
                    : 'リセットメール送信'}
            </Text>
          </Pressable>

          {mode === 'signin' && (
            <Pressable onPress={() => setMode('reset')}>
              <Text style={styles.link}>パスワードをお忘れですか？</Text>
            </Pressable>
          )}
          {mode === 'reset' && (
            <Pressable onPress={() => setMode('signin')}>
              <Text style={styles.link}>ログインに戻る</Text>
            </Pressable>
          )}

          <Text style={styles.notice}>
            ※ このアプリは119通報の代替ではありません。{'\n'}
            緊急時は必ず119番へ通報してください。
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  container: { padding: 24, gap: 12 },
  title: {
    fontSize: 26,
    fontWeight: '900',
    color: colors.foreground,
    textAlign: 'center',
    marginTop: 16,
  },
  subtitle: {
    fontSize: 13,
    color: colors.mutedForeground,
    textAlign: 'center',
    marginBottom: 24,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: colors.muted,
    borderRadius: radii.md,
    padding: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.sm,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.background },
  tabLabel: { fontSize: 14, color: colors.mutedForeground, fontWeight: '600' },
  tabLabelActive: { color: colors.foreground },
  label: {
    fontSize: 13,
    color: colors.mutedForeground,
    marginTop: 6,
    marginBottom: 4,
  },
  input: {
    height: 48,
    paddingHorizontal: 14,
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: radii.md,
    fontSize: 16,
    color: colors.foreground,
  },
  submit: {
    height: 52,
    borderRadius: radii.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 16,
  },
  submitDisabled: { opacity: 0.6 },
  submitLabel: {
    color: colors.primaryForeground,
    fontSize: 16,
    fontWeight: '700',
  },
  link: {
    textAlign: 'center',
    color: colors.primary,
    fontSize: 13,
    marginTop: 16,
  },
  notice: {
    marginTop: 32,
    textAlign: 'center',
    color: colors.mutedForeground,
    fontSize: 11,
    lineHeight: 16,
  },
});
