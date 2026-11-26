import { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { Logo } from '@/components/logo';
import { Button, T } from '@/components/ui';
import { useAppLock } from '@/lib/app-lock';
import { useAuth } from '@/lib/auth-store';
import { alpha, F, S, useTheme } from '@/theme';

/** Lucide's fingerprint (ISC). */
const FINGERPRINT = [
  'M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4',
  'M14 13.12c0 2.38 0 6.38-1 8.88',
  'M17.29 21.02c.12-.6.43-2.3.5-3.02',
  'M2 12a10 10 0 0 1 18-6',
  'M2 16h.01',
  'M21.8 16c.2-2 .131-5.354 0-6',
  'M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2',
  'M8.65 22c.21-.66.45-1.32.57-2',
  'M9 6.8a6 6 0 0 1 9 5.2v2',
];

export function FingerprintIcon({ size = 24, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round">
      {FINGERPRINT.map((d) => (
        <Path key={d} d={d} />
      ))}
    </Svg>
  );
}

/**
 * Covers the whole app while it's locked. The app keeps running underneath, so a screenshot shared from Google Pay
 * is already waiting on the Scan screen once the user unlocks.
 */
export function LockScreen() {
  const { c } = useTheme();
  const unlock = useAppLock((s) => s.unlock);
  const disable = useAppLock((s) => s.disable);
  const signOut = useAuth((s) => s.signOut);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);

  const tryUnlock = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    const r = await unlock();
    setBusy(false);
    if (!r.ok && r.error) setError(r.error);
  };

  // show the fingerprint prompt straight away, once; after a cancel the button asks again
  useEffect(() => {
    if (asked.current) return;
    asked.current = true;
    const t = setTimeout(tryUnlock, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: c.bg, zIndex: 1000, elevation: 1000, alignItems: 'center', justifyContent: 'center', padding: S.xl }]} accessibilityViewIsModal>
      <View style={{ alignItems: 'center', gap: S.lg, width: '100%', maxWidth: 340 }}>
        <Logo size={30} />
        <Pressable
          onPress={tryUnlock}
          accessibilityRole="button"
          accessibilityLabel="Unlock with fingerprint or screen lock"
          style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: alpha(c.brand, 0.12), borderWidth: 1, borderColor: alpha(c.brand, 0.3), alignItems: 'center', justifyContent: 'center', marginTop: S.lg }}
        >
          <FingerprintIcon size={46} color={c.brand} />
        </Pressable>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <T variant="h2">ArthOS is locked</T>
          <T variant="muted" style={{ textAlign: 'center' }}>Use your fingerprint, face or phone screen lock to continue.</T>
        </View>
        {error && <Text style={{ color: c.expense, fontFamily: F.uiMedium, fontSize: 13, textAlign: 'center' }}>{error}</Text>}
        <View style={{ width: '100%', marginTop: S.sm }}>
          <Button title="Unlock" loading={busy} onPress={tryUnlock} />
        </View>
        <Pressable
          onPress={() => {
            disable();
            signOut();
          }}
          accessibilityRole="button"
          style={{ paddingVertical: S.sm }}
        >
          <Text style={{ color: c.subtle, fontFamily: F.uiMedium, fontSize: 13, textDecorationLine: 'underline' }}>Sign out instead</Text>
        </Pressable>
      </View>
    </View>
  );
}
