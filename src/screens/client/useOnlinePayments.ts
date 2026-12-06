import { useEffect, useState } from 'react';
import { api } from '../../api';

/**
 * Whether MTN / Airtel can actually be paid in the app (Flutterwave set up on
 * the server). Offering them and then failing with "not available yet" is a
 * dead end store review flags. Starts true and only turns false on a clear
 * "no" — a server too old to answer keeps the options as before.
 */
export function useOnlinePayments(): boolean {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    let live = true;
    api.paymentsAvailable()
      .then((r) => { if (live && r && r.online === false) setOnline(false); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return online;
}
