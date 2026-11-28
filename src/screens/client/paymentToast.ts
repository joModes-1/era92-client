// One-shot flag from the payment receipt to the home screen: the receipt
// sets it on Continue, and the home screen consumes it on focus to show the
// toast once. It carries whether money actually went through online, so a
// paid customer isn't told to "pay the attendant" — an invitation to pay
// twice.
let pending: { paid: boolean } | null = null;

export function markPaymentDone(paid = false) {
  pending = { paid };
}

export function consumePaymentDone(): { paid: boolean } | null {
  const was = pending;
  pending = null;
  return was;
}
