import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput, Platform,
  KeyboardAvoidingView, ScrollView, Image, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { api, setTokens, setActor } from '../api';
import { useAuth } from '../api/AuthContext';
import { colors, radii, font, spacing, weight, tracking, noFocusRing } from '../theme';
import GradientButton from '../components/GradientButton';
import Icon from '../components/Icon';
import UgandaFlag from '../components/UgandaFlag';
import { ugLocalDigits } from '../utils/phone';
import { Sheet, Field } from '../components/ui';

/**
 * Customer sign-in: a phone number and a code, nothing else.
 *
 * Deliberately not built on AuthShell. That shell is a white card floating
 * on a dark brand field, which suits a staff login; this flow is plain
 * white and full-bleed, so the number and the keypad are the only things
 * competing for attention.
 *
 * Signing up and signing in are the same two screens — whether the number
 * is already known is the server's problem, not something to make the
 * customer declare up front. A new number is never asked for a name either:
 * the server looks it up from the SIM's mobile-money registration
 * (server/src/modules/nameLookup — a placeholder name until the MTN /
 * Airtel keys are configured). A brand-new account then gets one extra
 * step: the "Accounts" sheet shows the name it was given, and the customer
 * taps it to go in, or "Add account" to use a different number.
 */

const CODE_LENGTH = 4;
const RESEND_SECONDS = 60;

type Step = 'phone' | 'code';

export default function RegisterScreen() {
  const navigation = useNavigation<any>();
  const { refreshActor, logout } = useAuth();

  const [step, setStep] = useState<Step>('phone');
  const [phone, setPhone] = useState('');
  const [phoneDisplay, setPhoneDisplay] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [devCode, setDevCode] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [focused, setFocused] = useState(false);
  // Set once a brand-new client account exists: the "Accounts" sheet shows
  // it, and the app is only entered when they pick it.
  const [newAccount, setNewAccount] = useState<{ name: string; phone: string; nameNeeded?: boolean } | null>(null);
  // Typed on the new-account sheet when no registered name was found.
  const [typedName, setTypedName] = useState('');
  const [entering, setEntering] = useState(false);

  const codeInput = useRef<TextInput>(null);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const onPhoneChange = (t: string) => {
    // After the fixed 256: the 9-digit number only (a typed 0 or pasted 256 is dropped).
    setPhone(ugLocalDigits(t));
    if (error) setError('');
  };

  const canSend = phone.replace(/\D/g, '').length >= 9 && !loading;
  // The same guard now covers both the code step's button and verify() —
  // there is nothing left to gate on beyond having a full code, since a new
  // number's name is resolved server-side rather than asked for here.
  const canVerify = code.length === CODE_LENGTH && !loading;

  const sendCode = async () => {
    if (!canSend) return;
    setLoading(true);
    setError('');
    try {
      const data = await api.phoneStart(phone);
      setPhoneDisplay(data.phone_display || phone);
      setDevCode(data.otp_code || '');
      setResendIn(RESEND_SECONDS);
      setStep('code');
      // data.otp_code only ever arrives from the backend in TEST_MODE (a
      // real SMS send never echoes the code back) — safe to auto-fill the
      // boxes with it since this can never happen against a real/production
      // backend, only a local/test one.
      if (data.otp_code) {
        setCode(data.otp_code);
      } else {
        setTimeout(() => codeInput.current?.focus(), 350);
      }
      // In test mode the code is already filled in, and the sandbox SMS
      // gateway never delivers — "could not send" would only mislead.
      if (data.sent === false && !data.otp_code) {
        setError('We could not send the code by SMS. Check the number, or try again.');
      }
    } catch (e: any) {
      setError(e.message || 'Could not send the code. Try again.');
    }
    setLoading(false);
  };

  const verify = async () => {
    if (!canVerify) return;
    setLoading(true);
    setError('');
    try {
      // No full_name sent for a new number any more — the server resolves
      // one itself (a name-lookup provider if configured, else 'Customer'),
      // so there is nothing left to ask for here.
      const data = await api.phoneVerify(phone, code);
      await setTokens(data.access_token, data.refresh_token);
      const me = await api.getMe();

      // A number that already belongs to staff or the platform logs that
      // person in as themselves — same actor shape each username/password
      // path already builds, so every screen downstream (role-based
      // drawer, branch scoping) treats it identically regardless of which
      // door they came in by.
      if (data.account_type === 'platform') {
        await setActor({ type: 'platform', role: 'sysadmin', must_change_password: false });
      } else if (data.account_type === 'staff') {
        await setActor({
          ...me, type: 'staff', role: data.role,
          org_id: me.org_id, branch_id: me.branch_id,
          must_change_password: false,
        });
      } else {
        await setActor({ ...me, type: 'client', role: 'client', must_change_password: false });
        // A number the server has just made an account for: show the name
        // it was given before going in. A returning client goes straight in.
        if (data.is_new) {
          setNewAccount({
            name: me.full_name || data.full_name || 'Customer',
            phone: me.phone || data.phone || '',
            nameNeeded: !!data.name_needed,
          });
          setTypedName('');
          setLoading(false);
          return;
        }
      }
      await refreshActor();
    } catch (e: any) {
      setError(e.message || 'That code did not work.');
      setCode('');
    }
    setLoading(false);
  };

  /** "That's me" — into the app as the new account. */
  const enterAsNewAccount = async () => {
    setEntering(true);
    try {
      // No registered name was found: save the one they typed first.
      if (newAccount?.nameNeeded) {
        await api.updateMe({ full_name: typedName.trim() });
      }
      // Publishing the actor is what swaps the sign-in stack for the app.
      await refreshActor();
    } catch (e: any) {
      setEntering(false);
      setNewAccount(null);
      setError(e.message || 'Could not open your account. Try again.');
    }
  };

  /**
   * "Add account" — use a different number instead. The account just made
   * is kept (it is that number's, and signing in with it later finds it);
   * this session is signed out and the flow starts again at the number.
   */
  const addAnotherAccount = async () => {
    setNewAccount(null);
    await logout().catch(() => {});
    setStep('phone');
    setPhone('');
    setCode('');
    setError('');
  };

  const Header = ({ title, onBack }: { title: string; onBack: () => void }) => (
    <View style={styles.header}>
      <TouchableOpacity onPress={onBack} hitSlop={12} style={styles.backBtn} activeOpacity={0.6}>
        <Icon name="chevron-left" size={17} color={colors.text} />
      </TouchableOpacity>
      <Text style={styles.headerTitle}>{title}</Text>
      {/* Balances the back button so the title sits truly centred. */}
      <View style={styles.backBtn} />
    </View>
  );

  // ── Step 2: the code ──────────────────────────────────────────────
  if (step === 'code') {
    return (
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <Header title="Verify OTP" onBack={() => { setStep('phone'); setCode(''); setError(''); }} />

        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="always"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.centerLead}>
              Enter the OTP which has been sent to your{'\n'}number ending with{' '}
              <Text style={styles.leadStrong}>
                ****{phone.slice(-4)}
              </Text>
            </Text>

            <TouchableOpacity
              activeOpacity={1}
              onPress={() => codeInput.current?.focus()}
              style={styles.codeRow}
            >
              {Array.from({ length: CODE_LENGTH }).map((_, i) => (
                <View key={i} style={styles.codeSlot}>
                  <Text style={styles.codeChar}>{code[i] ?? ''}</Text>
                  <View style={[styles.codeRule, (i === code.length || !!code[i]) && styles.codeRuleActive]} />
                </View>
              ))}
              {/* One real input behind the slots: the OS autofills an SMS
                  code into a single field, and six separate inputs break
                  that entirely. */}
              <TextInput
                ref={codeInput}
                value={code}
                onChangeText={(t) => {
                  setCode(t.replace(/[^\d]/g, '').slice(0, CODE_LENGTH));
                  if (error) setError('');
                }}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete={Platform.OS === 'android' ? 'sms-otp' : 'one-time-code'}
                maxLength={CODE_LENGTH}
                style={styles.hiddenInput}
                autoFocus
              />
            </TouchableOpacity>

            <Text style={styles.sentNote}>A code has been sent to your phone</Text>
            <TouchableOpacity
              onPress={resendIn > 0 ? undefined : sendCode}
              disabled={resendIn > 0}
              hitSlop={8}
            >
              <Text style={[styles.resend, resendIn > 0 && styles.resendWaiting]}>
                {resendIn > 0
                  ? `Resend in 00:${String(resendIn).padStart(2, '0')}`
                  : 'Resend code'}
              </Text>
            </TouchableOpacity>

            {/* A wrong or expired code used to clear the boxes and say
                nothing — the error was set but only the number step drew it. */}
            {error ? (
              <View style={styles.errorBox}>
                <Icon name="exclamation-circle" size={12} color={colors.error} />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer} onStartShouldSetResponder={() => true}>
            <GradientButton size="action" full
              title="Confirm"
              onPress={verify}
              disabled={!canVerify}
              loading={loading}

            />
          </View>
        </KeyboardAvoidingView>

        {/* ── New account: the name it was given, before going in ──
            Not dismissable by tapping outside: the account exists and
            signed in, so the only ways on are into it or onto another. */}
        <Sheet visible={!!newAccount} onClose={addAnotherAccount} dismissable={false}>
          <Text style={styles.sheetTitle}>Accounts</Text>
          {newAccount?.nameNeeded ? (
            // MTN / Airtel had no name for this number, so ask — rather than
            // greet a new customer as "user123" or a stranger's name.
            <View style={{ gap: spacing.md, marginTop: spacing.md }}>
              <Text style={styles.sheetSub}>What should we call you?</Text>
              <Field
                label="Your name"
                value={typedName}
                onChangeText={setTypedName}
                placeholder="e.g. Sarah Nakato"
                autoCapitalize="words"
                autoFocus
                maxLength={60}
                returnKeyType="done"
                onSubmitEditing={() => { if (typedName.trim().length >= 2) enterAsNewAccount(); }}
                style={{ marginBottom: 0 }}
              />
              <GradientButton size="action" full title="Continue" onPress={enterAsNewAccount}
                loading={entering} disabled={typedName.trim().length < 2} />
            </View>
          ) : (<>
          <Text style={styles.sheetSub}>Choose account</Text>

          <TouchableOpacity
            style={styles.accountRow}
            onPress={enterAsNewAccount}
            disabled={entering}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel={`Continue as ${newAccount?.name}`}
          >
            <View style={styles.accountArt}>
              <Image
                source={require('../../assets/services/full-car-wash.png')}
                style={styles.accountArtImage}
                resizeMode="contain"
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.accountName} numberOfLines={1}>{newAccount?.name}</Text>
              <Text style={styles.accountPhone} numberOfLines={1}>{newAccount?.phone}</Text>
            </View>
            {entering ? <ActivityIndicator size="small" color={colors.primary} /> : null}
          </TouchableOpacity>
          </>)}

          <TouchableOpacity
            style={styles.addAccount}
            onPress={addAnotherAccount}
            disabled={entering}
            activeOpacity={0.75}
            accessibilityRole="button"
          >
            <Text style={styles.addAccountText}>Add account</Text>
          </TouchableOpacity>
        </Sheet>
      </SafeAreaView>
    );
  }

  // ── Step 1: the number ────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <Header title="Enter number" onBack={() => navigation.goBack()} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="always"
          showsVerticalScrollIndicator={false}
        >
          <View style={[styles.phoneField, focused && styles.phoneFieldFocus]}>
            <UgandaFlag width={20} height={14} />
            <Text style={styles.dial}>256</Text>
            <TextInput
              value={phone}
              onChangeText={onPhoneChange}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              placeholder=""
              keyboardType="phone-pad"
              // react-native-web maps keyboardType="phone-pad" to
              // <input type="tel">, which does not reliably bring up a
              // numeric virtual keyboard on every browser/OS — inputMode
              // takes priority over keyboardType there and "numeric" does.
              // Native (iOS/Android) ignores this prop entirely and keeps
              // using keyboardType as normal.
              inputMode="numeric"
              textContentType="telephoneNumber"
              autoComplete="tel"
              style={styles.phoneInput}
              returnKeyType="go"
              onSubmitEditing={sendCode}
              autoFocus
            />
          </View>
          <Text style={styles.fieldNote}>Enter mobile number</Text>

          {error ? (
            <View style={styles.errorBox}>
              <Icon name="exclamation-circle" size={12} color={colors.error} />
              <Text style={styles.errorText}>{error}</Text>
            </View>
          ) : null}
        </ScrollView>

        {/* The footer sits outside the ScrollView, so it does not inherit
            its `keyboardShouldPersistTaps`. Without this the first tap on
            Continue was swallowed dismissing the keyboard and the button
            only fired on the second — `onStartShouldSetResponder` claims
            the touch before the keyboard-dismiss gesture can take it. */}
        <View
          style={styles.footer}
          onStartShouldSetResponder={() => true}
        >
          <GradientButton size="action" full
            title="Continue"
            onPress={sendCode}
            disabled={!canSend}
            loading={loading}
            
          />
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgCard },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.md,
  },
  backBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  headerTitle: {
    fontSize: font.lg,
    fontWeight: weight.bold,
    color: colors.text,
    letterSpacing: tracking.tight,
  },

  // 16px gutter, matching the design's frame padding. Centred vertically
  // rather than pinned under the header — the Figma frame has the field
  // sitting in the middle of the free space above the footer, not pushed
  // up against the top.
  body: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
  },

  // ── Phone step ──
  // 56px tall, 12px padding and gap, and a 1px rule on the bottom edge
  // only — not a box outline. The rule is what the focus state colours, so
  // focusing cannot change the field's height by a sub-pixel and nudge the
  // layout. Radius corrected to 8px: 16 read far rounder than the design's
  // field, which is only lightly softened, not a pill.
  phoneField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.bgField,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.md,
    height: 56,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  phoneFieldFocus: { borderBottomColor: colors.primary },
  dial: { fontSize: font.lg, fontWeight: weight.semibold, color: colors.textSecondary },
  phoneInput: {
    flex: 1,
    // The row is a fixed 56px and centres its children, so vertical
    // padding here would only fight that.
    height: '100%',
    fontSize: font.lg,
    fontWeight: weight.semibold,
    color: colors.text,
    letterSpacing: 0.4,
    ...noFocusRing,
  },
  fieldNote: { fontSize: font.xs, color: colors.textMuted, marginTop: spacing.sm },

  // ── Code step ──
  centerLead: {
    fontSize: font.regular,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 21,
  },
  leadStrong: { color: colors.accent, fontWeight: weight.heavy },

  // Centred as a group, not stretched across the full width. With
  // `flex: 1` slots the six underlines spanned edge to edge and the digits
  // drifted apart from each other — the mockup has a tight, centred
  // cluster sitting under the lead text, so the slots are a fixed width
  // and the row centres them.
  codeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignSelf: 'center',
    gap: spacing.md,
    marginTop: spacing.xxl,
    marginBottom: spacing.xl,
  },
  // An underline per digit rather than a filled box — matches the mockup
  // and keeps the screen feeling light.
  codeSlot: { width: 38, alignItems: 'center' },
  codeChar: {
    fontSize: font.xxl,
    fontWeight: weight.bold,
    color: colors.text,
    height: 32,
    textAlign: 'center',
  },
  codeRule: {
    height: 2,
    alignSelf: 'stretch',
    borderRadius: 1,
    backgroundColor: colors.border,
  },
  codeRuleActive: { backgroundColor: colors.text },
  hiddenInput: {
    position: 'absolute',
    top: 0, left: 0, right: 0, bottom: 0,
    opacity: 0,
    ...noFocusRing,
  },

  sentNote: {
    fontSize: font.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    marginBottom: 6,
  },
  resend: {
    fontSize: font.sm,
    fontWeight: weight.bold,
    color: colors.error,
    textAlign: 'center',
  },
  resendWaiting: { color: colors.error },


  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: colors.errorSoft,
    borderRadius: radii.sm,
    paddingVertical: 10,
    paddingHorizontal: spacing.md,
    marginTop: spacing.lg,
  },
  errorText: { flex: 1, fontSize: font.sm, color: colors.error, fontWeight: weight.semibold },

  // ── Accounts sheet (new account) ──
  // Centred heading over light, borderless rows — the mockup's account
  // chooser, with the same field grey as the phone input above.
  sheetTitle: { fontSize: font.regular, fontWeight: weight.semibold, color: colors.text, textAlign: 'center' },
  sheetSub: { fontSize: font.xs, color: colors.textMuted, textAlign: 'center', marginTop: 2, marginBottom: spacing.xl },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.bgField,
    borderRadius: radii.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
  },
  accountArt: {
    width: 36, height: 36, borderRadius: radii.full,
    backgroundColor: colors.bgCard,
    alignItems: 'center', justifyContent: 'center',
  },
  accountArtImage: { width: 30, height: 24 },
  accountName: { fontSize: font.regular, fontWeight: weight.semibold, color: colors.text },
  accountPhone: { fontSize: font.xs, color: colors.textMuted, marginTop: 2 },
  addAccount: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bgField,
    borderRadius: radii.md,
    height: 44,
    marginTop: spacing.lg,
  },
  addAccountText: { fontSize: font.sm, fontWeight: weight.semibold, color: colors.text },

  // Pinned to the bottom, above the keyboard — the mockup's primary action
  // sits there rather than inline with the fields.
  footer: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    paddingTop: spacing.md,
    gap: spacing.sm,
  },
});
