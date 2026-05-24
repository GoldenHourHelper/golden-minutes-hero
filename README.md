# Golden Minutes Hero (Expo Go版)

LovableのWebアプリ版を Expo Go で動作する React Native アプリに移植。
バックエンド (Supabase: Auth / DB / Realtime) は元プロジェクトをそのまま再利用。

## セットアップ

```bash
cd "/Users/yuri_hmhm/Desktop/Claude Code/golden_minutes_hero"
rm -rf node_modules package-lock.json .expo
npm install --legacy-peer-deps
npx expo install --fix
npx expo start -c
```

QR コードを Expo Go (iPhone標準カメラ / AndroidのExpoGoアプリ) でスキャン。

## ⚠ 必須: SupabaseでDBマイグレーション

新しいプッシュ通知機能のため、Supabase の SQL エディタで一度実行してください:

```sql
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS push_token TEXT;
```

## 機能マップ

| 画面                   | ファイル                              |
| ---------------------- | ------------------------------------- |
| 認証                   | `app/auth.tsx`                        |
| プロフィール初期設定   | `app/profile-setup.tsx`               |
| ホーム (HELP発信)      | `app/(tabs)/home.tsx`                 |
| 受信箱                 | `app/(tabs)/inbox.tsx`                |
| プロフィール           | `app/(tabs)/profile.tsx`              |
| 設定                   | `app/(tabs)/settings.tsx`             |
| HELP発信中             | `app/help-active.tsx`                 |
| 現場マップ (1km円)     | `app/incident/[id].tsx`               |
| 救命ガイド+メトロノーム | `app/guide.tsx`                       |

## 主な機能

### Home (日の丸風UI)
- 画面中央に大きなHELPボタン（押しやすい配置）
- 3秒長押しで発信。`react-native-svg` で iOSタイマー風の円形カウントダウンリング
- 状況選択(7パターン)を画面下部のチップで

### 現場マップ (Incident)
- `react-native-maps` で要救助者・救助者・自分をリアルタイム表示
- **要救助者を中心とした半径1kmの円**を描画(通知範囲を可視化)
- 発信者が「解決済み」「キャンセル」を押すと、現場画面に半透明オーバーレイで通知 → 受信箱へ戻れる

### 受信箱 (Inbox)
- 進行中 / 完了・キャンセル の2セクション分割
- バッジで「未対応 / 向かっています / 到着 / ✅解決済み / ⛔キャンセル」を即時表示
- `responders` と `help_events` 両方の Realtime を購読。発信者の解決操作が即時反映

### CPRメトロノーム (Guide)
- 110 BPM の視覚パルス + ハプティック + 「ポッ」音声(`expo-speech`)
- 圧迫回数カウント表示
- 音/振動それぞれON/OFFトグル

### 通知 (ローカル通知)
- 救助要請が届くと `expo-notifications` でローカル通知を発火（フォアグラウンド/短時間バックグラウンド）
- アプリ起動時にプッシュトークンを取得して `users.push_token` に保存

## 🚧 Expo Go の制約と「アプリ閉鎖時通知」

**Expo Go SDK 53+ は remote push 非対応**になりました。
そのため Expo Go では「アプリを完全に閉じている時の通知」は届きません。

本番で「アプリ閉鎖時にも通知」を実現する手順:

1. **開発ビルドに切り替え**:

   ```bash
   npx expo run:ios   # iOS シミュレータで native build
   # or
   eas build --profile development --platform ios
   ```

2. **Supabase Edge Function** で `responders` INSERT 時に Expo Push API を叩く:

   ```ts
   // supabase/functions/notify-responder/index.ts
   import { serve } from 'https://deno.land/std@0.192.0/http/server.ts';
   import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

   serve(async (req) => {
     const { record } = await req.json(); // responders row
     const sb = createClient(
       Deno.env.get('SUPABASE_URL')!,
       Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
     );
     const { data: user } = await sb
       .from('users')
       .select('push_token')
       .eq('id', record.user_id)
       .single();
     if (!user?.push_token) return new Response('no token');

     const { data: event } = await sb
       .from('help_events')
       .select('situation')
       .eq('id', record.help_event_id)
       .single();

     await fetch('https://exp.host/--/api/v2/push/send', {
       method: 'POST',
       headers: { 'Content-Type': 'application/json' },
       body: JSON.stringify({
         to: user.push_token,
         sound: 'default',
         title: '🆘 救助要請',
         body: `${event?.situation ?? ''} - 受信箱を確認してください`,
         priority: 'high',
       }),
     });
     return new Response('ok');
   });
   ```

3. Supabase Database Webhook で `responders` の INSERT を上記関数に飛ばす設定をする(GUIで設定可)

これで開発ビルド版の場合、アプリが閉じていてもAPNs/FCM経由でプッシュが届きます。

## 動作確認シナリオ

1. 端末A: 「救助者」プロフィール作成、設定で「対応可能」ON
2. 端末B: 「一般」プロフィールで HELP発信(状況選択 → 3秒長押し)
3. 端末A の受信箱に「未対応」バッジで即時通知 + ローカル通知音
4. 端末A 「向かいます」 → 現場マップが開く(1km円が見える)
5. 端末B 「解決済み」 → 端末A の現場画面にオーバーレイ表示 + 受信箱でも「✅解決済み」に切替

## 今後追加予定（未実装）

- 救命資格証明書アップロード + 厳格な本人確認プロセス（管理者承認 → `qualification_status='approved'` 表示）
- AED位置のマップ表示（`aed_locations` テーブルを追加 → IncidentMap に Marker 追加）
- 救助者ETA(到着予測時間) - Google Directions API連携
- 通報ログ分析ダッシュボード（管理画面側）
