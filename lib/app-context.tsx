import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { supabase } from './supabase';
import { useAuth } from './auth-context';
import {
  ensureNotificationPermission,
  showLocalHelpNotification,
} from './notifications';

export interface HelpEvent {
  id: string;
  caller_id: string;
  situation: string;
  lat: number;
  lng: number;
  status: 'active' | 'resolved' | 'cancelled';
  created_at: string;
}

interface AppContextType {
  currentHelp: HelpEvent | null;
  helpLoading: boolean;
  triggerHelp: (situation: string, lat: number, lng: number) => Promise<HelpEvent | null>;
  cancelHelp: () => Promise<void>;
  resolveHelp: () => Promise<void>;
  setActiveIncidentId: (id: string | null) => Promise<void>;
  activeIncidentId: string | null;
}

const AppContext = createContext<AppContextType | null>(null);

const LS_HELP_KEY = 'active_help_event_id';
const LS_INCIDENT_KEY = 'active_incident_id';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const { authUser } = useAuth();
  const [currentHelp, setCurrentHelp] = useState<HelpEvent | null>(null);
  const [helpLoading, setHelpLoading] = useState(false);
  const [activeIncidentId, setActiveIncidentIdState] = useState<string | null>(
    null,
  );

  const persistHelp = useCallback(async (h: HelpEvent | null) => {
    setCurrentHelp(h);
    if (h) await AsyncStorage.setItem(LS_HELP_KEY, h.id);
    else await AsyncStorage.removeItem(LS_HELP_KEY);
  }, []);

  const setActiveIncidentId = useCallback(async (id: string | null) => {
    setActiveIncidentIdState(id);
    if (id) await AsyncStorage.setItem(LS_INCIDENT_KEY, id);
    else await AsyncStorage.removeItem(LS_INCIDENT_KEY);
  }, []);

  // Global notification listener: trigger local notification on incoming HELP
  useEffect(() => {
    if (!authUser) return;
    ensureNotificationPermission();
    const channelName = `global-inbox-${authUser.id}-${Date.now()}`;
    const channel = supabase.channel(channelName);
    channel
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'responders',
          filter: `user_id=eq.${authUser.id}`,
        },
        async (payload: any) => {
          try {
            const helpEventId = payload.new?.help_event_id;
            if (!helpEventId) return;
            const { data } = await supabase
              .from('help_events')
              .select('situation, status')
              .eq('id', helpEventId)
              .maybeSingle();
            if (data?.status === 'active') {
              showLocalHelpNotification(data.situation ?? '');
            }
          } catch {
            showLocalHelpNotification('');
          }
        },
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [authUser]);

  // Restore on auth change
  useEffect(() => {
    if (!authUser) {
      setCurrentHelp(null);
      setActiveIncidentIdState(null);
      return;
    }
    (async () => {
      const helpId = await AsyncStorage.getItem(LS_HELP_KEY);
      if (helpId) {
        const { data } = await supabase
          .from('help_events')
          .select('*')
          .eq('id', helpId)
          .eq('status', 'active')
          .maybeSingle();
        if (data) setCurrentHelp(data as HelpEvent);
        else await AsyncStorage.removeItem(LS_HELP_KEY);
      }
      const incidentId = await AsyncStorage.getItem(LS_INCIDENT_KEY);
      if (incidentId) setActiveIncidentIdState(incidentId);
    })();
  }, [authUser]);

  const triggerHelp = useCallback(
    async (situation: string, lat: number, lng: number) => {
      if (!authUser) return null;
      setHelpLoading(true);
      try {
        const { data: event, error } = await supabase
          .from('help_events')
          .insert({
            caller_id: authUser.id,
            situation,
            lat,
            lng,
            status: 'active',
          })
          .select()
          .single();

        if (error || !event) {
          Alert.alert(
            'HELP発信失敗',
            error?.message ?? '不明なエラーが発生しました',
          );
          return null;
        }

        const helpEvent = event as HelpEvent;
        await persistHelp(helpEvent);

        // Find nearby available rescuers (~1km box)
        const { data: nearby } = await supabase
          .from('users')
          .select('id')
          .eq('role', 'rescuer')
          .eq('available', true)
          .neq('id', authUser.id)
          .not('lat', 'is', null)
          .not('lng', 'is', null)
          .gte('lat', lat - 0.009)
          .lte('lat', lat + 0.009)
          .gte('lng', lng - 0.011)
          .lte('lng', lng + 0.011);

        if (nearby && nearby.length > 0) {
          await supabase.from('responders').insert(
            nearby.map((u: { id: string }) => ({
              help_event_id: helpEvent.id,
              user_id: u.id,
              status: 'notified',
            })),
          );
        }
        return helpEvent;
      } catch (e: any) {
        Alert.alert('エラー', e?.message ?? 'HELP発信中にエラーが発生しました');
        return null;
      } finally {
        setHelpLoading(false);
      }
    },
    [authUser, persistHelp],
  );

  const cancelHelp = useCallback(async () => {
    if (!currentHelp) return;
    await supabase
      .from('help_events')
      .update({ status: 'cancelled' })
      .eq('id', currentHelp.id);
    await persistHelp(null);
  }, [currentHelp, persistHelp]);

  const resolveHelp = useCallback(async () => {
    if (!currentHelp) return;
    await supabase
      .from('help_events')
      .update({ status: 'resolved' })
      .eq('id', currentHelp.id);
    await persistHelp(null);
    await setActiveIncidentId(null);
  }, [currentHelp, persistHelp, setActiveIncidentId]);

  return (
    <AppContext.Provider
      value={{
        currentHelp,
        helpLoading,
        triggerHelp,
        cancelHelp,
        resolveHelp,
        activeIncidentId,
        setActiveIncidentId,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
