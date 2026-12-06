import React, { useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet, TouchableOpacity, TextInput, Linking } from 'react-native';
import { api } from '../../api';
import { colors, radii, font, spacing, weight, noFocusRing } from '../../theme';
import GradientButton from '../../components/GradientButton';
import Icon from '../../components/Icon';
import UgandaFlag from '../../components/UgandaFlag';
import { ugLocalDigits } from '../../utils/phone';
import { useOnlinePayments } from './useOnlinePayments';
import { canReturnToApp, PAYMENT_RETURN_URL } from '../../utils/paymentBrowser';
import { Sheet } from '../../components/ui';

type Method = 'mtn' | 'airtel' | 'cash';

/**
 * Two-step sheet shown once the worker has marked the wash done: "Pay UGX X" prompt, then the
 * payment-method picker.
 *
 * Cash only records the client's declared method (POST /payment-intent) — a
 * worker collects it at the bay. MTN and Airtel are charged through
 * Flutterwave: the server sends a payment prompt to the client's phone, they
 * approve it with their mobile-money PIN, and this sheet waits for the server
 * to confirm it (the server asks Flutterwave itself). Now and then
 * Flutterwave asks for a page instead; then the sheet opens it.
 */
export default function PaymentPromptSheet({
  visible, wash, onClose, onDone, onStarted,
}: {
  visible: boolean;
  wash: any;
  onClose: () => void;
  /** paidWith: the network Flutterwave says was charged. */
  onDone: (method: Method, receiptNo?: string, paid?: boolean, paidWith?: string | null) => void;
  /**
   * A mobile-money charge has started. The screen takes the customer to the "Complete payment" page,
   * which waits for the phone approval and then goes on to the receipt.
   */
  onStarted: (p: { paymentId: string; url: string | null; method: 'mtn' | 'airtel'; phone: string; receipt?: string }) => void;
}) {
  const [step, setStep] = useState<'prompt' | 'method'>('prompt');
  const online = useOnlinePayments();
  const [method, setMethod] = useState<Method>('mtn');
  // Online payment turned out to be off: fall back to cash.
  useEffect(() => { if (!online) setMethod('cash'); }, [online]);
  const [phone, setPhone] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (visible) { setStep('prompt'); setError(''); }
  }, [visible]);

  const close = () => onClose();

  // What is still owed after any points spent at booking.
  const amount = Number(wash?.amount_due_ugx ?? wash?.quoted_amount_ugx ?? 0).toLocaleString();
  const needsPhone = method !== 'cash';
  const canPay = !needsPhone || phone.replace(/\D/g, '').length >= 9;

  const pay = async () => {
    if (!canPay || !wash) return;
    setSubmitting(true);
    setError('');
    try {
      const res: any = await api.declarePaymentIntent(wash.id, {
        method,
        phone: needsPhone ? `+256${phone.replace(/\D/g, '').replace(/^0/, '')}` : undefined,
      });
      if (needsPhone) {
        const local = phone.replace(/\D/g, '').replace(/^0/, '');
        const p = await api.startPayment(wash.id, `0${local}`, method as 'mtn' | 'airtel', canReturnToApp() ? PAYMENT_RETURN_URL : undefined);
        // Approved before we even asked (rare): done.
        if (p.status === 'succeeded') { onDone(method, res?.receipt_no, true, null); return; }
        // Otherwise the "Complete payment" page waits for the phone approval and goes on to the receipt.
        onStarted({
          paymentId: p.payment_id,
          url: p.next_action === 'redirect_url' ? p.redirect_url : null,
          method: method as 'mtn' | 'airtel',
          phone: `0${local}`,
          receipt: res?.receipt_no,
        });
        setSubmitting(false);
        return;
      }
      onDone(method, res?.receipt_no);
    } catch (e: any) {
      setError(e.message || 'Could not record your payment method. Try again.');
    }
    setSubmitting(false);
  };

  return (
    <Sheet visible={visible} onClose={close}>
      <TouchableOpacity onPress={close} hitSlop={12} style={s.close} activeOpacity={0.6}>
        <Text style={s.closeText}>Close</Text>
      </TouchableOpacity>

      {step === 'prompt' ? (
        <View style={s.center}>
          <Image source={require('../../../assets/shield.png')} style={s.shield} resizeMode="contain" />
          <Text style={s.amountTitle}>Pay UGX {amount}</Text>
          <Text style={s.sub}>Your car is washed and ready.{'\n'}Choose how you'd like to pay.</Text>
          <GradientButton variant="sweep" size="action" full title="Make a payment" onPress={() => setStep('method')} />
        </View>
      ) : (
        <View>
          <Text style={s.methodTitle}>Choose Payment Method</Text>

          {online ? <View style={s.row}>
            <MethodOption selected={method === 'mtn'} onPress={() => setMethod('mtn')} label="MTN" logo={<MtnLogo />} />
            <MethodOption selected={method === 'airtel'} onPress={() => setMethod('airtel')} label="Airtel" logo={<AirtelLogo />} />
          </View> : null}
          <MethodOption
            selected={method === 'cash'}
            onPress={() => setMethod('cash')}
            label="Cash"
            logo={<Icon name="money-bill-alt" size={14} color={colors.text} />}
            wide
          />

          {needsPhone ? (
            <View style={s.phoneField}>
              <UgandaFlag width={18} height={12} />
              <Text style={s.dial}>+256</Text>
              <TextInput
                value={phone}
                onChangeText={(t) => setPhone(ugLocalDigits(t))}
                placeholder="7XX XXX XXX"
                placeholderTextColor={colors.textMuted}
                keyboardType="phone-pad"
                inputMode="numeric"
                style={s.phoneInput}
              />
              <Icon name="address-book" size={15} color={colors.primary} />
            </View>
          ) : null}

          {error ? <Text style={s.error}>{error}</Text> : null}

          <GradientButton variant="sweep" size="action" full
            title={needsPhone ? `Pay UGX ${amount} with ${method === 'airtel' ? 'Airtel' : 'MTN'}` : `Pay UGX ${amount}`}
            onPress={pay}
            loading={submitting}
            disabled={!canPay}
            style={{ marginTop: spacing.lg }}
          />
        </View>
      )}

    </Sheet>
  );
}

function MethodOption({
  selected, onPress, label, logo, wide,
}: { selected: boolean; onPress: () => void; label: string; logo: React.ReactNode; wide?: boolean }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      style={[s.option, wide ? s.optionWide : s.optionHalf, selected && s.optionOn]}
    >
      <View style={[s.radio, selected && s.radioOn]}>
        {selected ? <Icon name="check" size={8} color="#fff" /> : null}
      </View>
      <View style={s.logoBox}>{logo}</View>
      <Text style={s.optionLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

function MtnLogo() {
  return (
    <View style={[s.brandLogo, { backgroundColor: '#004F71' }]}>
      <View style={s.mtnOval}><Text style={s.mtnText}>MTN</Text></View>
    </View>
  );
}

function AirtelLogo() {
  return (
    <View style={[s.brandLogo, { backgroundColor: '#E40000' }]}>
      <Text style={s.airtelText}>airtel</Text>
    </View>
  );
}

const s = StyleSheet.create({
  waiting: { fontSize: font.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 18 },
  close: { alignSelf: 'flex-end' },
  closeText: { fontSize: font.sm, fontWeight: weight.semibold, color: colors.text },
  center: { alignItems: 'center' },
  shield: { width: 96, height: 96, marginTop: spacing.sm, marginBottom: spacing.md },
  amountTitle: { fontSize: font.lg, fontWeight: weight.bold, color: colors.primary, marginBottom: spacing.sm },
  sub: {
    fontSize: font.sm,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.xl,
  },

  methodTitle: {
    fontSize: font.regular,
    fontWeight: weight.semibold,
    color: colors.text,
    textAlign: 'center',
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  row: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    height: 48,
  },
  optionHalf: { flex: 1 },
  optionWide: { alignSelf: 'stretch' },
  optionOn: { borderColor: colors.primary },
  radio: {
    width: 18, height: 18, borderRadius: 9,
    borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  radioOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  logoBox: { width: 28, alignItems: 'center' },
  optionLabel: { fontSize: font.sm, fontWeight: weight.semibold, color: colors.text },

  brandLogo: { width: 26, height: 22, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  mtnOval: { backgroundColor: '#FFCC00', borderRadius: 8, paddingHorizontal: 2, paddingVertical: 1 },
  mtnText: { fontSize: 6, fontWeight: weight.black, color: '#004F71' },
  airtelText: { fontSize: 7, fontWeight: weight.bold, color: '#fff' },

  phoneField: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    height: 48,
    marginTop: spacing.sm,
  },
  dial: { fontSize: font.sm, fontWeight: weight.semibold, color: colors.textSecondary },
  phoneInput: { flex: 1, fontSize: font.sm, color: colors.text, ...noFocusRing },
  error: { fontSize: font.xs, color: colors.error, marginTop: spacing.sm, textAlign: 'center' },
});
