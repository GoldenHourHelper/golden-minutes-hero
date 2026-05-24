import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useAuth } from '@/lib/auth-context';
import { useApp } from '@/lib/app-context';
import { colors } from '@/lib/theme';

export default function Index() {
  const { loading, authUser, profileComplete } = useAuth();
  const { currentHelp, activeIncidentId } = useApp();

  useEffect(() => {
    if (loading) return;
    if (!authUser) {
      router.replace('/auth');
      return;
    }
    if (!profileComplete) {
      router.replace('/profile-setup');
      return;
    }
    if (currentHelp) {
      router.replace('/help-active');
      return;
    }
    if (activeIncidentId) {
      router.replace(`/incident/${activeIncidentId}`);
      return;
    }
    router.replace('/(tabs)/home');
  }, [loading, authUser, profileComplete, currentHelp, activeIncidentId]);

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.label}>起動中…</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    gap: 12,
  },
  label: { color: colors.mutedForeground, fontSize: 14 },
});
