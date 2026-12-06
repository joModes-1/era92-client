import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import { api } from '../../api';
import { colors, font, spacing, weight } from '../../theme';
import Icon from '../../components/Icon';
import GradientButton from '../../components/GradientButton';
import ScreenHeader from '../../components/ScreenHeader';
import { Surface } from '../../components/ui';
import { openPaymentPage } from '../../utils/paymentBrowser';

/**
 * "Complete payment" — the page a client lands on right after tapping Pay with MTN or Airtel.
 *
 * It is a real page, not a pop-up: the summary of what is being paid for, a "Check your phone" card, and a back
 * arrow, so nobody is ever trapped on it. The server sends the prompt to the phone; this page asks the server
 * every 3 seconds (the server asks Flutterwave itself, nothing here is trusted) and, the moment it is confirmed,
 * replaces itself with the receipt page. If the payment fails it says so and offers to go back and try again.
 *
 * Params: { wash, paymentId, url (null: approve on the phone), method, phone (local digits), receipt }.
 */
export default function CompletePaymentScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { wash, paymentId, url, method, phone, receipt } = route.params || {};

  const [failed, setFailed] = useState(false);
  const [reason, setReason] = useState('');
  // No answer from the network after two minutes. MTN requests in particular can stay "pending" for a very long
  // time when nobody approves them, so the page must not look frozen: it says so and offers a way out, while still
  // watching the payment in case it is approved late.
  const [timedOut, setTimedOut] = useState(false);
  const [pageError, setPageError] = useState('');
  const finished = useRef(false);
  const inFlight = useRef(false);
  const network = method === 'airtel' ? 'Airtel Money' : 'MTN MoMo';
  const amountDue = wash?.amount_due_ugx != null ? Number(wash.amount_due_ugx) : Number(wash?.quoted_amount_ugx || 0);

  const check = async () => {
    // One check at a time: a slow answer must not make requests pile up behind it.
    if (finished.current || !paymentId || inFlight.current) return;
    inFlight.current = true;
    try {
      const p: any = await api.getPayment(paymentId);
      if (p?.status === 'succeeded') {
        finished.current = true;
        navigation.replace('PaymentSuccess', {
          wash: { ...wash, receipt_no: receipt || wash?.receipt_no },
          method, paid: true, paidWith: p?.paid_with,
        });
      } else if (p?.status === 'failed') {
        finished.current = true;
        setReason(friendlyReason(p?.failure_reason));
        setFailed(true);
      }
    } catch { /* keep waiting; the next check retries */ }
    inFlight.current = false;
  };

  // Ask the server every few seconds while the customer approves on their phone.
  useEffect(() => {
    if (failed) return;
    const first = setTimeout(check, 1500);
    const t = setInterval(check, 3000);
    return () => { clearTimeout(first); clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [failed, paymentId]);

  useEffect(() => {
    const t = setTimeout(() => setTimedOut(true), 120_000);
    return () => clearTimeout(t);
  }, []);

  // Flutterwave sometimes asks for a page instead of a phone prompt: open it, and check at once on return.
  const openPage = () => {
    if (!url) return;
    openPaymentPage(url)
      .then((how) => { if (how !== 'opened') check(); })
      .catch(() => setPageError('Could not open the payment page. Tap "Open payment page" to try again.'));
  };
  useEffect(() => { if (url) openPage(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  // The spinning ring around the phone.
  const spin = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (failed || timedOut) return;
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 1100, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [failed, timedOut, spin]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  return (
    <View style={s.root}>
      <ScreenHeader title="Complete payment" back />
      <ScrollView contentContainerStyle={s.body} showsVerticalScrollIndicator={false}>
        {/* What is being paid for. */}
        <Surface>
          <View style={s.summaryRow}>
            <View style={{ flex: 1 }}>
              <Text style={s.summaryTitle}>{wash?.service_name || 'Car wash'}</Text>
              <Text style={s.summarySub}>
                {[wash?.plate, wash?.vehicle_class_name].filter(Boolean).join(' · ') || 'Your wash'}
              </Text>
            </View>
            <Text style={s.amount}>UGX {amountDue.toLocaleString()}</Text>
          </View>
        </Surface>

        {/* The wait, or the failure. */}
        <Surface style={s.statusCard} padded="lg">
          {failed ? (
            <>
              <View style={[s.iconWrap, { borderColor: colors.errorSoft }]}>
                <Icon name="times" size={28} color={colors.error} />
              </View>
              <Text style={s.statusTitle}>Payment did not go through</Text>
              <Text style={s.statusText}>
                {reason ? `${reason} ` : ''}You have not been charged. Go back and try again, or choose another way to pay.
              </Text>
              {phone ? <Text style={s.waiting}>Number used: {phone}</Text> : null}
              <GradientButton size="action" full title="Try again" onPress={() => navigation.goBack()} style={{ marginTop: spacing.lg }} />
            </>
          ) : timedOut ? (
            <>
              <View style={[s.iconWrap, { borderColor: colors.warningSoft }]}>
                <Icon name="clock" size={28} color={colors.warning} />
              </View>
              <Text style={s.statusTitle}>No response from {network} yet</Text>
              <Text style={s.statusText}>
                The prompt may not have reached {phone || 'your phone'}. Check that the number is right and has enough
                balance, then try again. If you approve it now, this page still moves on by itself.
              </Text>
              <GradientButton size="action" full title="Try again" onPress={() => navigation.goBack()} style={{ marginTop: spacing.lg }} />
            </>
          ) : (
            <>
              <View style={s.iconWrap}>
                <Animated.View style={[s.ring, { transform: [{ rotate }] }]} />
                <Icon name="mobile-alt" size={26} color={colors.primary} />
              </View>
              <Text style={s.statusTitle}>Check your phone</Text>
              <Text style={s.statusText}>
                {url
                  ? 'Finish the payment on the payment page. This page moves on by itself when it is done.'
                  : `Check the prompt on your phone (${phone || 'your number'}) and enter your ${network} PIN to authorise this payment.`}
              </Text>
              <Text style={s.waiting}>Waiting for confirmation…</Text>
              {pageError ? <Text style={s.err}>{pageError}</Text> : null}
              {url ? (
                <TouchableOpacity onPress={openPage} hitSlop={10} activeOpacity={0.6} style={{ marginTop: spacing.md }}>
                  <Text style={s.link}>Open payment page</Text>
                </TouchableOpacity>
              ) : null}
            </>
          )}
        </Surface>
      </ScrollView>
    </View>
  );
}

const RING = 84;

/** The network's own words, turned into something a customer can act on. */
function friendlyReason(raw?: string | null): string {
  const t = String(raw || '').trim();
  if (!t || /^(failed|pending)$/i.test(t)) return '';
  if (/insufficient|exceeded|limit/i.test(t)) return 'Your mobile money balance is too low, or you have reached the limit on this number.';
  if (/pin|incorrect|invalid/i.test(t)) return 'The PIN was wrong or the request was not accepted.';
  if (/timeout|expired|no response|not approved|cancel/i.test(t)) return 'The request was not approved in time.';
  return `The network said: ${t}.`;
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { padding: spacing.lg, gap: spacing.lg },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  summaryTitle: { fontSize: font.regular, fontWeight: weight.bold, color: colors.text },
  summarySub: { fontSize: font.xs, color: colors.textSecondary, marginTop: 2 },
  amount: { fontSize: font.lg, fontWeight: weight.bold, color: colors.text },

  statusCard: { alignItems: 'center' },
  iconWrap: {
    width: RING, height: RING, borderRadius: RING / 2, alignItems: 'center', justifyContent: 'center',
    borderWidth: 3, borderColor: colors.primarySoft, marginBottom: spacing.lg, marginTop: spacing.sm,
  },
  // A transparent circle with one coloured edge: turning it makes the arc chase round the phone.
  ring: {
    position: 'absolute', top: -3, left: -3, width: RING, height: RING, borderRadius: RING / 2,
    borderWidth: 3, borderColor: 'transparent', borderTopColor: colors.primary, borderRightColor: colors.primary,
  },
  statusTitle: { fontSize: font.lg, fontWeight: weight.bold, color: colors.text, textAlign: 'center' },
  statusText: {
    fontSize: font.sm, color: colors.textSecondary, textAlign: 'center', lineHeight: 20,
    marginTop: spacing.sm, maxWidth: 320,
  },
  waiting: { fontSize: font.xs, color: colors.textSecondary, marginTop: spacing.lg },
  slow: { fontSize: font.xs, color: colors.textSecondary, textAlign: 'center', lineHeight: 18, marginTop: spacing.sm, maxWidth: 320 },
  err: { fontSize: font.xs, color: colors.error, textAlign: 'center', marginTop: spacing.sm },
  link: { fontSize: font.sm, fontWeight: weight.semibold, color: colors.primary },
});
