import React from 'react';
import { useNavigation, useRoute } from '@react-navigation/native';
import PaymentReceipt from './PaymentReceipt';
import { markPaymentDone } from './paymentToast';

/**
 * Confirms the client's declared payment intent was recorded — not that
 * anything was paid. At this point declarePaymentIntent has succeeded and
 * nothing more: the worker still has to physically collect payment and
 * settle the wash at the bay. PaymentReceipt's own default copy
 * ("Payment Successful") would be a lie here, so both are overridden.
 *
 * Reuses PaymentReceipt as-is rather than forking it — it is already a
 * plain presentational full-screen modal with no worker-only coupling, and
 * one canonical receipt layout is better than two near-duplicate files.
 */
export default function PaymentSuccessScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { wash, method, paid, paidWith } = route.params || {};

  // What is still owed after any points the client spent at booking.
  const amountDue = wash?.amount_due_ugx != null ? Number(wash.amount_due_ugx) : Number(wash?.quoted_amount_ugx || 0);
  const methodName = method === 'mtn' ? 'MTN Mobile Money' : method === 'airtel' ? 'Airtel Money' : 'cash';

  // Honest copy: `paid` only when the server confirmed the mobile-money
  // payment with Flutterwave. Otherwise nothing has been charged, and the
  // attendant collects and confirms it in the worker app.
  const title = paid ? 'Payment received' : method === 'cash' ? 'Pay at the bay' : 'Payment method saved';
  const sub = paid
    ? `UGX ${amountDue.toLocaleString()} received by ${methodName}. The attendant has nothing to collect.`
    : amountDue <= 0
    ? 'Nothing more to pay — your points cover this wash.'
    : method === 'cash'
      ? `Hand UGX ${amountDue.toLocaleString()} cash to the attendant when your car is ready. They confirm it in the app.`
      : `Pay UGX ${amountDue.toLocaleString()} with ${methodName} to the attendant at the bay. They confirm it in the app.`;

  // After an online payment, the network Flutterwave says was charged, which
  // is what the receipt should show.
  const picked =
    method === 'mtn' ? 'MTN MoMo'
      : method === 'airtel' ? 'Airtel Money'
        : 'Cash';
  const paymentTypeLabel = paid && paidWith
    ? (/airtel/i.test(paidWith) ? 'Airtel Money' : /mtn|momo/i.test(paidWith) ? 'MTN MoMo' : String(paidWith))
    : picked;

  return (
    <PaymentReceipt
      visible
      onClose={() => { markPaymentDone(!!paid); navigation.popToTop(); }}
      reference={wash?.receipt_no || wash?.job_no || 'Pending'}
      item={wash?.service_name || 'Wash'}
      paymentType={paymentTypeLabel}
      recipient={wash?.branch_name || 'Era92 Carwash'}
      amountUgx={amountDue}
      title={title}
      sub={sub}
      // Points are only earned when the attendant confirms the payment.
      pointsEarned={null}
    />
  );
}
