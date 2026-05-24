import { useCallback, useEffect, useRef, useState } from 'react';
import * as Location from 'expo-location';

export interface Position {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timestamp: number;
}

export function useLocation(watch = false) {
  const [position, setPosition] = useState<Position | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [permission, setPermission] = useState<
    Location.PermissionStatus | null
  >(null);
  const subRef = useRef<Location.LocationSubscription | null>(null);

  const ensurePermission = useCallback(async () => {
    const { status } = await Location.requestForegroundPermissionsAsync();
    setPermission(status);
    if (status !== 'granted') {
      setError('位置情報の使用が許可されていません');
      return false;
    }
    return true;
  }, []);

  const getCurrentPosition = useCallback(async (): Promise<Position | null> => {
    try {
      const ok = await ensurePermission();
      if (!ok) return null;
      const loc = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.High,
      });
      const pos: Position = {
        latitude: loc.coords.latitude,
        longitude: loc.coords.longitude,
        accuracy: loc.coords.accuracy ?? null,
        timestamp: loc.timestamp,
      };
      setPosition(pos);
      setError(null);
      return pos;
    } catch (e: any) {
      setError(e?.message ?? '位置情報取得に失敗しました');
      return null;
    }
  }, [ensurePermission]);

  useEffect(() => {
    if (!watch) return;
    let active = true;
    (async () => {
      const ok = await ensurePermission();
      if (!ok || !active) return;
      try {
        subRef.current = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 10000,
            distanceInterval: 20,
          },
          (loc) => {
            setPosition({
              latitude: loc.coords.latitude,
              longitude: loc.coords.longitude,
              accuracy: loc.coords.accuracy ?? null,
              timestamp: loc.timestamp,
            });
          },
        );
      } catch (e: any) {
        setError(e?.message ?? '位置情報の監視に失敗しました');
      }
    })();
    return () => {
      active = false;
      subRef.current?.remove();
      subRef.current = null;
    };
  }, [watch, ensurePermission]);

  return { position, error, permission, getCurrentPosition };
}
