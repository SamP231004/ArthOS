import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import { router, type Href } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Image, Linking, Pressable, Switch, Text, View } from 'react-native';

import { FingerprintIcon } from '@/components/lock-screen';
import { Logo } from '@/components/logo';
import { SavingsRuleField } from '@/components/savings-rule';
import { confirm } from '@/components/confirm';
import { Screen } from '@/components/screen';
import { Button, Card, Chip, ErrorNote, Input, T } from '@/components/ui';
import { api, API_URL } from '@/lib/api';
import { LOCK_AFTER_OPTIONS, lockSupport, useAppLock } from '@/lib/app-lock';
import { useAuth } from '@/lib/auth-store';
import { currentMonth, money } from '@/lib/format';
import { pinAlertsEnabled, setPinAlerts, syncAlertNotifications } from '@/lib/notify';
import { useSummary, useUpdateProfile } from '@/lib/queries';
import type { SavingsMode } from '@/lib/savings';
import type { Insights } from '@/lib/types';
import { alpha, F, palettes, R, S, useTheme, type Mode } from '@/theme';

const CURRENCIES = ['INR', 'USD', 'EUR', 'GBP', 'AED', 'SGD'];

function initials(name: string) {
  return name.split(' ').map((p) => p[0]).slice(0, 2).join('').toUpperCase();
}

export default function SettingsScreen() {
  const { c, mode, setMode } = useTheme();
  const { user, signOut } = useAuth();
  const update = useUpdateProfile();
  const qc = useQueryClient();
  const [name, setName] = useState(user?.name ?? '');
  const [currency, setCurrency] = useState(user?.currency ?? 'INR');
  const [savingsMode, setSavingsMode] = useState<SavingsMode>(user?.savingsMode ?? 'PERCENT');
  const [savingsValue, setSavingsValue] = useState(String(user?.savingsValue ?? 20));
  const [startingBalance, setStartingBalance] = useState(String(user?.savingsStartingBalance ?? 0));
  const [pinned, setPinned] = useState(true);
  const [avatarFailed, setAvatarFailed] = useState(false);
  // the Save button is for the form fields; a switch (like gold funds) saves itself and shouldn't bring it up
  const [formSave, setFormSave] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  useEffect(() => {
    pinAlertsEnabled().then(setPinned);
  }, []);

  if (!user) return null;
  const dirty =
    name !== user.name ||
    currency !== user.currency ||
    savingsMode !== (user.savingsMode ?? 'PERCENT') ||
    savingsValue !== String(user.savingsValue ?? 20) ||
    startingBalance !== String(user.savingsStartingBalance ?? 0);

  return (
    <Screen edges={['bottom']}>
      {/* profile */}
      <Card glow style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
        {user.avatarUrl && !avatarFailed ? (
          <Image source={{ uri: user.avatarUrl }} onError={() => setAvatarFailed(true)} accessibilityIgnoresInvertColors style={{ width: 56, height: 56, borderRadius: 18, borderWidth: 1, borderColor: c.lineStrong }} />
        ) : (
          <LinearGradient colors={['#c43a35', '#a31c1b']} style={{ width: 56, height: 56, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: '#fff7f3', fontFamily: F.uiSemibold, fontSize: 20 }}>{initials(user.name)}</Text>
          </LinearGradient>
        )}
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="h2" numberOfLines={1}>{user.name}</T>
          <T variant="small" numberOfLines={1}>{user.email}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
            {user.demo && <Badge text="Demo · resets in 24h" color={c.brand} />}
            <Badge text={`${user.currency} · ${user.timezone}`} color={c.muted} />
          </View>
        </View>
      </Card>

      {/* appearance */}
      <Card style={{ gap: S.md }}>
        <T variant="label">Appearance</T>
        <View style={{ flexDirection: 'row', gap: S.sm }}>
          {(['dark', 'light'] as Mode[]).map((m) => {
            const p = palettes[m];
            const on = mode === m;
            return (
              <Pressable
                key={m}
                onPress={() => setMode(m)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={{ flex: 1, borderRadius: R.md, borderWidth: on ? 2 : 1, borderColor: on ? c.brand : c.line, overflow: 'hidden' }}
              >
                <View style={{ height: 56, backgroundColor: p.bg, padding: 10, gap: 6 }}>
                  <View style={{ width: 44, height: 6, borderRadius: 3, backgroundColor: p.fg, opacity: 0.85 }} />
                  <View style={{ width: 28, height: 6, borderRadius: 3, backgroundColor: m === 'dark' ? '#a31c1b' : p.brand }} />
                </View>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 10, paddingVertical: 8 }}>
                  <Text style={{ color: c.fg, fontFamily: F.uiSemibold, fontSize: 13.5 }}>{m === 'dark' ? 'Forest' : 'Ivory'}</Text>
                  <T variant="small">{m === 'dark' ? 'Dark' : 'Light'}</T>
                </View>
              </Pressable>
            );
          })}
        </View>
      </Card>

      {/* notifications */}
      <Card style={{ gap: S.md }}>
        <T variant="label">Notifications</T>
        <SettingRow
          title="Pin money alerts"
          desc="Keep your most urgent alert in the notification shade."
          right={
            <Switch
              value={pinned}
              onValueChange={(v) => {
                setPinned(v);
                setPinAlerts(v).then(() => {
                  const data = qc.getQueryData<Insights>(['insights', currentMonth()]);
                  if (data) syncAlertNotifications(data).catch(() => {});
                });
              }}
              trackColor={{ true: alpha(c.brand, 0.45), false: c.lineStrong }}
              thumbColor={pinned ? c.brand : c.subtle}
              accessibilityLabel="Pin money alerts"
            />
          }
        />
        <Points items={[{ icon: '⚠️', text: 'For example, being over budget' }, { icon: '📌', text: 'Stays until it’s resolved, even after “Clear all”' }]} />
      </Card>

      <SecurityCard />

      {/* categories */}
      <Pressable onPress={() => router.push('/categories' as Href)} accessibilityRole="button">
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: alpha(c.brand, 0.12), alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 17 }}>🏷️</Text>
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 15 }}>Categories</T>
            <T variant="small">Keep the ones you use, rename them, or add your own.</T>
          </View>
          <Text style={{ color: c.subtle, fontSize: 20 }}>›</Text>
        </Card>
      </Pressable>

      {/* investments */}
      <Card style={{ gap: S.md }}>
        <T variant="label">Investments</T>
        <SettingRow
          title="Count gold funds as Gold"
          desc="Gold mutual funds and ETFs show under Gold."
          right={
            <Switch
              value={user.goldFundsAsGold ?? true}
              disabled={update.isPending}
              onValueChange={(v) => update.mutate({ goldFundsAsGold: v })}
              trackColor={{ true: alpha(c.brand, 0.45), false: c.lineStrong }}
              thumbColor={(user.goldFundsAsGold ?? true) ? c.brand : c.subtle}
              accessibilityLabel="Count gold funds as Gold"
            />
          }
        />
        <Points
          items={[
            { icon: '🪙', text: 'For example, SBI Gold Fund or GOLDBEES' },
            { icon: '📈', text: 'Value still comes from the NAV or market price' },
            { icon: '✋', text: 'Move one holding by hand: open it → “Counts as”' },
          ]}
        />
      </Card>

      {/* save first */}
      <Card style={{ gap: S.md }}>
        <T variant="label">Save first</T>
        <T variant="muted">Set aside the moment income arrives. Budgets and “left to spend” use what remains.</T>
        <SavingsRuleField
          mode={savingsMode}
          value={savingsValue}
          currency={currency}
          onChange={(m, v) => {
            setSavingsMode(m);
            setSavingsValue(v);
          }}
        />
        <SaveFirstPreview mode={savingsMode} value={Number(savingsValue) || 0} currency={currency} />
        <Input
          label="Savings you already had"
          keyboardType="decimal-pad"
          value={startingBalance}
          onChangeText={(t) => setStartingBalance(t.replace(/[^0-9.]/g, ''))}
          hint="Opens your savings account; each month's saved-first amount is added and carried forward."
        />
      </Card>

      {/* profile + money */}
      <Card style={{ gap: S.md }}>
        <T variant="label">Profile & money</T>
        <Input label="Full name" value={name} onChangeText={setName} maxLength={80} />
        <Input label="Email" value={user.email} editable={false} style={{ opacity: 0.6 }} hint={user.demo ? 'Demo accounts use a generated address' : undefined} />
        <View style={{ gap: S.sm }}>
          <T variant="label">Currency</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {CURRENCIES.map((x) => (
              <Chip key={x} label={x} active={currency === x} onPress={() => setCurrency(x)} />
            ))}
          </View>
        </View>
        <T variant="small">Timezone: {user.timezone} (change it on the website)</T>
      </Card>

      {/* tour */}
      <Pressable onPress={() => router.push('/walkthrough')} accessibilityRole="button">
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: alpha(c.mark, 0.12), alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: c.mark, fontSize: 16 }}>✦</Text>
          </View>
          <View style={{ flex: 1 }}>
            <T style={{ fontSize: 15 }}>Take the tour</T>
            <T variant="small">Everything ArthOS can do, in eight screens.</T>
          </View>
          <Text style={{ color: c.subtle, fontSize: 20 }}>›</Text>
        </Card>
      </Pressable>

      {/* widgets */}
      <Card style={{ gap: S.md }}>
        <T variant="label">Home-screen widgets</T>
        <Points
          numbered
          items={[
            { text: 'Long-press your home screen → Widgets → ArthOS' },
            { text: 'Tap the eye on a widget to hide or show amounts' },
            { text: 'Long-press a widget → Settings to change its theme' },
          ]}
        />
      </Card>

      {(dirty || justSaved || (formSave && update.error)) && (
        <View style={{ gap: S.sm }}>
          <ErrorNote message={formSave ? update.error?.message : undefined} />
          <Button
            title={dirty ? 'Save changes' : 'Saved ✓'}
            loading={update.isPending}
            disabled={!dirty}
            onPress={() => {
              setFormSave(true);
              update.mutate(
                { name: name.trim() || user.name, currency, savingsMode, savingsValue: Number(savingsValue) || 0, savingsStartingBalance: Number(startingBalance) || 0 },
                {
                  onSuccess: () => {
                    setJustSaved(true);
                    setTimeout(() => setJustSaved(false), 2500);
                  },
                },
              );
            }}
          />
        </View>
      )}

      <Button
        title="Sign out"
        variant="danger"
        onPress={() =>
          confirm({ title: 'Sign out?', body: 'Your data stays safe in your account — sign back in anytime, on the app or the web.', confirmText: 'Sign out', tone: 'danger', icon: 'log-out' }).then(
            (ok) => ok && signOut(),
          )
        }
      />
      <Pressable
        onPress={async () => {
          const ok = await confirm({
            title: 'Delete your account?',
            body: 'This permanently erases your account and everything in it — income, expenses, budgets, investments and settings — on the app and the web. It can’t be undone.',
            confirmText: 'Delete forever',
            tone: 'danger',
            icon: 'trash',
          });
          if (!ok) return;
          try {
            await api('/api/users/me', { method: 'DELETE' });
            signOut();
          } catch (e) {
            confirm({ title: 'Couldn’t delete', body: e instanceof Error ? e.message : 'Please try again.', confirmText: 'OK' });
          }
        }}
        accessibilityRole="button"
        style={{ alignItems: 'center', paddingVertical: S.sm }}
      >
        <Text style={{ color: c.subtle, fontFamily: F.uiMedium, fontSize: 13, textDecorationLine: 'underline' }}>Delete account</Text>
      </Pressable>
      <View style={{ alignItems: 'center', gap: S.sm, marginTop: S.lg }}>
        <Logo size={26} />
        <T variant="small">Take control of your अर्थ · {API_URL.replace(/^https?:\/\//, '')}</T>
        <Text onPress={() => Linking.openURL('https://os-arth.vercel.app/privacy')} style={{ color: c.subtle, fontFamily: F.ui, fontSize: 12, textDecorationLine: 'underline' }}>
          Privacy policy
        </Text>
      </View>
    </Screen>
  );
}

/** App lock: off by default, turned on only after a successful fingerprint/screen-lock check. Stored on this phone. */
function SecurityCard() {
  const { c } = useTheme();
  const { enabled, lockAfter, enable, disable, setLockAfter } = useAppLock();
  const [support, setSupport] = useState<'none' | 'secret' | 'biometric' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    lockSupport().then(setSupport);
  }, []);
  const unavailable = support === 'none' && !enabled;

  const toggle = async (v: boolean) => {
    setError(null);
    if (!v) return disable();
    setBusy(true);
    const r = await enable();
    setBusy(false);
    if (!r.ok && r.error) setError(r.error);
  };

  return (
    <Card style={{ gap: S.md }}>
      <T variant="label">Security</T>
      <SettingRow
        icon={<FingerprintIcon size={22} color={c.brand} />}
        title="App lock"
        desc={unavailable ? 'Set up a fingerprint or screen lock on your phone first.' : support === 'secret' ? 'Ask for your phone’s PIN or pattern.' : 'Ask for your fingerprint or phone PIN.'}
        right={
          <Switch
            value={enabled}
            disabled={busy || unavailable}
            onValueChange={toggle}
            trackColor={{ true: alpha(c.brand, 0.45), false: c.lineStrong }}
            thumbColor={enabled ? c.brand : c.subtle}
            accessibilityLabel="App lock"
          />
        }
      />
      {error && <Text style={{ color: c.expense, fontFamily: F.uiMedium, fontSize: 13 }}>{error}</Text>}
      {enabled && (
        <View style={{ gap: S.sm }}>
          <T variant="label">Lock again after</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: S.sm }}>
            {LOCK_AFTER_OPTIONS.map((o) => (
              <Chip key={o.value} label={o.label} active={lockAfter === o.value} onPress={() => setLockAfter(o.value)} />
            ))}
          </View>
          <T variant="small">{lockAfter === 0 ? 'Asks every time you open ArthOS.' : `Asks after ${LOCK_AFTER_OPTIONS.find((o) => o.value === lockAfter)?.label ?? ''} away from ArthOS.`}</T>
        </View>
      )}
      <Points
        items={[
          { icon: '📸', text: 'Covers screenshots shared from Google Pay or PhonePe: unlock once and the screenshot waits on Scan' },
          { icon: '🏠', text: 'Widgets aren’t locked. Use the eye on a widget to hide amounts' },
          { icon: '🔒', text: 'Your fingerprint stays on your phone' },
        ]}
      />
    </Card>
  );
}

/** A setting: optional icon, a title, one short line, and its control on the right. */
function SettingRow({ icon, title, desc, right }: { icon?: ReactNode; title: string; desc: string; right: ReactNode }) {
  const { c } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: S.md }}>
      {icon && <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: alpha(c.brand, 0.12), alignItems: 'center', justifyContent: 'center' }}>{icon}</View>}
      <View style={{ flex: 1, gap: 2 }}>
        <T style={{ fontSize: 15 }}>{title}</T>
        <T variant="small">{desc}</T>
      </View>
      {right}
    </View>
  );
}

/** Short facts or steps under a setting, one per line, instead of a paragraph. */
function Points({ items, numbered }: { items: { icon?: string; text: string }[]; numbered?: boolean }) {
  const { c } = useTheme();
  return (
    <View style={{ backgroundColor: alpha(c.fg, 0.03), borderRadius: R.md, paddingVertical: S.sm + 2, paddingHorizontal: S.md, gap: 8 }}>
      {items.map((it, i) => (
        <View key={it.text} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
          <View style={{ width: 20, alignItems: 'center', paddingTop: 1 }}>
            {numbered ? (
              <Text style={{ color: c.brand, fontFamily: F.uiSemibold, fontSize: 13 }}>{i + 1}</Text>
            ) : (
              <Text style={{ fontSize: 13 }}>{it.icon ?? '•'}</Text>
            )}
          </View>
          <Text style={{ flex: 1, color: c.muted, fontFamily: F.ui, fontSize: 13, lineHeight: 19 }}>{it.text}</Text>
        </View>
      ))}
    </View>
  );
}

function Badge({ text, color }: { text: string; color: string }) {
  return (
    <Text style={{ color, backgroundColor: alpha(color, 0.1), borderRadius: R.pill, overflow: 'hidden', paddingHorizontal: 8, paddingVertical: 2, fontSize: 11, fontFamily: F.uiMedium }}>{text}</Text>
  );
}

/** The rule applied to this month's real income, so the effect of a change is visible before saving. */
function SaveFirstPreview({ mode, value, currency }: { mode: SavingsMode; value: number; currency: string }) {
  const { c } = useTheme();
  const { data: s } = useSummary(currentMonth());
  const income = s?.totalIncome ?? 0;
  if (income <= 0) return null;
  const saved = mode === 'FIXED' ? Math.min(value, income) : (income * Math.min(value, 100)) / 100;
  const fmt = (n: number) => money(Math.round(n), currency);
  return (
    <View style={{ backgroundColor: alpha(c.fg, 0.03), borderRadius: R.md, padding: S.md, gap: 8 }}>
      <View style={{ height: 8, borderRadius: R.pill, backgroundColor: alpha(c.fg, 0.06), overflow: 'hidden' }}>
        <View style={{ width: `${(saved / income) * 100}%`, height: '100%', backgroundColor: c.income }} />
      </View>
      <Text style={{ color: c.muted, fontSize: 12.5, lineHeight: 18, fontFamily: F.ui }}>
        Of this month&apos;s <Text style={{ color: c.fg, fontFamily: F.uiSemibold }}>{fmt(income)}</Text> income:{' '}
        <Text style={{ color: c.income, fontFamily: F.uiSemibold }}>{fmt(saved)}</Text> saved first,{' '}
        <Text style={{ color: c.fg, fontFamily: F.uiSemibold }}>{fmt(income - saved)}</Text> to spend.
      </Text>
    </View>
  );
}
