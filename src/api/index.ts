import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { Platform } from 'react-native';

const API_PORT = 3456;
/** The live API — what a release build talks to when nothing else is set. */
const PRODUCTION_API = 'https://carwashapi.villacode.site/api/v1';

/**
 * Work out where the API lives.
 *
 * On a phone, "localhost" is the phone itself — not this dev machine — so the
 * bundle's own host is the only reliable pointer back to the laptop. Expo
 * exposes that as `hostUri` ("192.168.1.3:8090"), and the API is the same
 * machine on a different port. On web we just reuse the browser's hostname.
 *
 * Set EXPO_PUBLIC_API_URL to override completely (e.g. a staging server).
 */
function resolveApiBase(): string {
  const override = process.env.EXPO_PUBLIC_API_URL;
  if (override) return override.replace(/\/+$/, '');

  // A release build (store app, or an OTA update to one) must never fall
  // through to a plain-http localhost guess: on a customer's phone that is
  // a dead address. Only a dev session goes on to the guesses below.
  if (!__DEV__) return PRODUCTION_API;

  if (Platform.OS === 'web') {
    // Browser: same host that served the page, API port.
    if (typeof window !== 'undefined' && window.location?.hostname) {
      return `http://${window.location.hostname}:${API_PORT}/api/v1`;
    }
    return `http://localhost:${API_PORT}/api/v1`;
  }

  // Device / emulator: derive from the Metro host.
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any).expoGoConfig?.debuggerHost ||
    '';
  const host = hostUri.split(':')[0];
  if (host) return `http://${host}:${API_PORT}/api/v1`;

  return `http://localhost:${API_PORT}/api/v1`;
}

const BASE = resolveApiBase();

// Printed once at startup so a failing device can be diagnosed instantly.
if (__DEV__) console.log(`[api] base URL: ${BASE}`);

let accessToken: string | null = null;
let refreshToken: string | null = null;

export async function loadTokens() {
  accessToken = await AsyncStorage.getItem('access_token');
  refreshToken = await AsyncStorage.getItem('refresh_token');
}

export async function setTokens(access: string, refresh: string) {
  accessToken = access;
  refreshToken = refresh;
  await AsyncStorage.setItem('access_token', access);
  await AsyncStorage.setItem('refresh_token', refresh);
}

export async function clearTokens() {
  accessToken = null;
  refreshToken = null;
  await AsyncStorage.removeItem('access_token');
  await AsyncStorage.removeItem('refresh_token');
  await AsyncStorage.removeItem('actor');
}

export async function getActor(): Promise<any | null> {
  const raw = await AsyncStorage.getItem('actor');
  return raw ? JSON.parse(raw) : null;
}

export async function setActor(actor: any) {
  await AsyncStorage.setItem('actor', JSON.stringify(actor));
}

// Called when the refresh token itself is no longer usable — the app must
// drop back to the login screen. Registered by AuthContext on mount so any
// request, anywhere, can trigger a clean logout instead of a dead error screen.
let onSessionExpired: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null) {
  onSessionExpired = handler;
}

function isTokenExpiredError(message: string): boolean {
  const msg = message.toLowerCase();
  return (
    msg.includes('token has expired') ||
    msg.includes('token expired') ||
    msg.includes('invalid or expired') ||
    msg.includes('jwt expired') ||
    msg.includes('invalid access token') ||
    msg.includes('missing or invalid authorization')
  );
}

// Refreshing is a single in-flight promise so concurrent 401s from several
// requests firing at once all await the same refresh instead of racing to
// rotate the refresh token multiple times (the backend revokes it on use).
let refreshInFlight: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (!refreshToken) return false;
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), REQUEST_TIMEOUT_MS);
      let data: any;
      try {
        const res = await fetch(`${BASE}/auth/platform/refresh`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: refreshToken }),
          signal: ctrl.signal,
        });
        data = await res.json();
      } catch {
        // Couldn't reach the server — that says nothing about whether the
        // session is still good, so don't sign the person out over it.
        const err = new Error('No internet connection.') as Error & { code?: string };
        err.code = 'NETWORK_ERROR';
        throw err;
      } finally {
        clearTimeout(timer);
      }
      if (!data?.ok) return false;
      await setTokens(data.data.access_token, data.data.refresh_token);
      return true;
    })().finally(() => {
      // Cleared only once the new tokens are stored, so a request that
      // starts meanwhile waits on this refresh rather than spending the
      // already-rotated old token.
      refreshInFlight = null;
    });
  }
  return refreshInFlight;
}

/**
 * A network failure never reaches the server, so there is no envelope to
 * read — fetch() itself throws, with a message written for a developer, not
 * whoever is staring at the login screen: "UnknownHostException: Unable to
 * resolve host ... No address associated with hostname" for dead DNS, or
 * "Network request failed" for no connection at all. This turns either into
 * one plain sentence a user can act on. `err.code` matches the shape callers
 * already read off a real server error (e.g. isTokenExpiredError elsewhere
 * checks e.message, not e.code, so this stays consistent with that).
 */
function isNetworkError(e: any): boolean {
  const msg = String(e?.message || e || '').toLowerCase();
  return (
    msg.includes('network request failed') ||
    msg.includes('unknownhostexception') ||
    msg.includes('no address associated with hostname') ||
    msg.includes('failed to connect') ||
    msg.includes('unable to resolve host') ||
    msg.includes('connection refused') ||
    msg.includes('timed out') ||
    msg.includes('fetch failed')
  );
}

/**
 * The words shown for a server error. Most server messages are already
 * written for people ("That code is not right"); a few generic ones are
 * not — "Request validation failed", "Internal server error" — and
 * reached customers as-is through alert(e.message).
 */
function friendlyMessage(code: string | undefined, message: string | undefined, status: number): string {
  // Only the generic wording is replaced: a specific server message ("Manager
  // and worker must have a branch_id") tells the person what to fix.
  if (code === 'VALIDATION_ERROR' && (!message || /^request validation failed/i.test(message))) {
    return "Some of the details aren't right. Check them and try again.";
  }
  if (code === 'INTERNAL_ERROR' || status >= 500) {
    return message && code && code !== 'INTERNAL_ERROR' ? message : 'Something went wrong on our side. Try again in a moment.';
  }
  if (code === 'RATE_LIMITED' || status === 429) return message || 'Too many tries. Wait a few minutes and try again.';
  return message || 'Something went wrong. Try again.';
}

/**
 * Every request gives up after this long. Without a limit a stalled
 * connection left a spinner turning forever — the one failure a user can't
 * get out of. Generous on purpose: sign-in can wait on an SMS gateway and a
 * name lookup, and mobile data here is often slow.
 */
const REQUEST_TIMEOUT_MS = 20000;

async function rawReq(method: string, path: string, body?: any, extraHeaders?: Record<string, string>): Promise<any> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(extraHeaders || {}) };
  if (accessToken) headers['Authorization'] = `Bearer ${accessToken}`;

  const ctrl = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; ctrl.abort(); }, REQUEST_TIMEOUT_MS);

  let res: Response;
  let data: any;
  try {
    res = await fetch(`${BASE}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
      signal: ctrl.signal,
    });
    // Read the body under the same timer — a response can stall mid-body.
    // A proxy error page (502 HTML) isn't JSON; that's a server problem,
    // not something to show the user as a SyntaxError.
    data = await res.json().catch((e) => {
      if (timedOut) throw e;
      return { ok: false, error: { code: 'BAD_RESPONSE', message: 'The server is having trouble. Try again in a moment.' } };
    });
  } catch (e: any) {
    if (timedOut) {
      const err = new Error('This is taking too long. Check your connection and try again.') as Error & { code?: string };
      err.code = 'TIMEOUT';
      throw err;
    }
    if (isNetworkError(e)) {
      const err = new Error('No internet connection.') as Error & { code?: string };
      err.code = 'NETWORK_ERROR';
      throw err;
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }

  if (!data.ok) {
    // Carry the machine-readable parts of the error, not just its prose.
    // Callers were reduced to regex-matching the message to tell one failure
    // from another, and any structured detail the server sent — the name of
    // the worker who started a job, for instance — was thrown away here.
    const err = new Error(friendlyMessage(data.error?.code, data.error?.message, res.status)) as Error & {
      code?: string;
      details?: any;
      status?: number;
    };
    err.code = data.error?.code;
    err.details = data.error?.details;
    err.status = res.status;
    throw err;
  }
  return data.data;
}

async function req(method: string, path: string, body?: any, extraHeaders?: Record<string, string>): Promise<any> {
  try {
    return await rawReq(method, path, body, extraHeaders);
  } catch (e: any) {
    // An expired/invalid access token gets one silent refresh-and-retry.
    // Never do this for the refresh call itself, or we'd loop forever.
    if (path !== '/auth/platform/refresh' && isTokenExpiredError(e?.message || '')) {
      const refreshed = await tryRefresh();
      if (refreshed) {
        return rawReq(method, path, body, extraHeaders);
      }
      // Refresh token is also dead — this session is genuinely over.
      await clearTokens();
      onSessionExpired?.();
      throw new Error('Your session has expired. Please sign in again.');
    }
    throw e;
  }
}

export const api = {
  // Auth — phone + one-time code, the only sign-in the app offers. The
  // password routes still exist on the server for any out-of-band use, but
  // nothing in the app calls them any more.
  //
  // One flow for every role: a number that already belongs to a staff
  // account or an existing client logs that person straight in; only a
  // genuinely new number ever reaches the "your name" step.
  phoneStart: (phone: string) =>
    req('POST', '/auth/phone/start', { phone }),

  phoneVerify: (phone: string, code: string, full_name?: string) =>
    req('POST', '/auth/phone/verify', { phone, code, full_name }),

  deleteClientAccount: () =>
    req('POST', '/auth/client/delete-account', {}),

  registerDevice: (push_token: string, platform: 'ios' | 'android') =>
    req('POST', '/me/device', { push_token, platform }),

  // Worker points — the staff incentive scheme.
  myPoints: () => req('GET', '/worker-points/me'),
  // Standings by points earned this week / month (or all time): ranked rows
  // for the caller's branch, each with `points`, `washes` and `rank`.
  leaderboard: (period: 'week' | 'month' | 'all' = 'week') =>
    req('GET', `/worker-points/leaderboard?period=${period}`),
  pointsLeaderboard: (branchId?: string) =>
    req('GET', `/worker-points/leaderboard${branchId ? `?branch_id=${branchId}` : ''}`),

  // Unified logout endpoint — works for staff/platform/client alike since it
  // revokes whichever refresh token is passed in, keyed off the JWT payload
  // rather than the caller's role.
  logout: () => req('POST', '/auth/platform/logout', { refresh_token: refreshToken }).catch(() => {}),

  // Me
  getMe: () => req('GET', '/me'),
  /** The worker home's "You're on duty" switch. */
  setDuty: (on_duty: boolean) => req('PUT', '/me/duty', { on_duty }),
  updateMe: (data: { full_name?: string; email?: string; phone?: string }) => req('PATCH', '/me', data),

  // Staff
  listStaff: () => req('GET', '/staff'),
  // `phone` is required: staff sign in with it plus a one-time code, so an
  // account created without one could never be signed into.
  createStaff: (data: { full_name: string; username: string; email?: string; phone: string; role: 'orgadmin' | 'manager' | 'worker'; branch_id?: string }) =>
    req('POST', '/staff', data),
  suspendStaff: (id: string) => req('POST', `/staff/${id}/suspend`),
  activateStaff: (id: string) => req('POST', `/staff/${id}/activate`),

  // Branches
  listBranches: () => req('GET', '/branches'),
  createBranch: (data: { name: string; code: string; address?: string; phone?: string; ready_alert_minutes?: number }) =>
    req('POST', '/branches', data),
  getBranch: (id: string) => req('GET', `/branches/${id}`),
  updateBranch: (id: string, data: { name?: string; address?: string; phone?: string; ready_alert_minutes?: number }) =>
    req('PATCH', `/branches/${id}`, data),

  // Catalogue
  //
  // Car types and wash types are either org-wide (branch_id null) or private
  // to one branch. The server decides scope from the caller's role — a
  // manager always gets their own branch and can only write there — so
  // branch_id here is an org-admin convenience, not a security boundary.
  listVehicleClasses: (branchId?: string) =>
    req('GET', `/vehicle-classes${branchId ? '?branch_id=' + branchId : ''}`),
  createVehicleClass: (data: { name: string; sort_order?: number; branch_id?: string | null }) =>
    req('POST', '/vehicle-classes', data),
  updateVehicleClass: (id: string, data: { name?: string; sort_order?: number; active?: boolean }) =>
    req('PATCH', `/vehicle-classes/${id}`, data),
  listServices: (branchId?: string) =>
    req('GET', `/services${branchId ? '?branch_id=' + branchId : ''}`),
  createService: (data: { name: string; description?: string; is_default?: boolean; earns_point?: boolean; branch_id?: string | null }) =>
    req('POST', '/services', data),
  updateService: (id: string, data: { name?: string; description?: string; is_default?: boolean; earns_point?: boolean; active?: boolean }) =>
    req('PATCH', `/services/${id}`, data),

  // Prices
  getEffectivePrices: (branchId: string) => req('GET', `/prices/effective?branch_id=${branchId}`),
  getPriceMatrix: (branchId?: string) => req('GET', `/prices${branchId ? '?branch_id=' + branchId : ''}`),
  setOrgPrice: (data: { service_id: string; vehicle_class_id: string; price_ugx: number }) =>
    req('PUT', '/prices', data),
  // Managers write here instead of setOrgPrice — the backend enforces a
  // manager can only target their own branch_id, so a manager's price change
  // never reaches other branches.
  setBranchPrice: (branchId: string, data: { service_id: string; vehicle_class_id: string; price_ugx: number }) =>
    req('PUT', `/prices/branch/${branchId}`, data),
  deleteBranchPrice: (branchId: string, priceId: string) =>
    req('DELETE', `/prices/branch/${branchId}/${priceId}`),
  bulkSetPrices: (prices: Array<{ service_id: string; vehicle_class_id: string; branch_id?: string; price_ugx: number }>) =>
    req('POST', '/prices/bulk', { prices }),
  getPriceHistory: (serviceId?: string, vehicleClassId?: string) => {
    const params = new URLSearchParams();
    if (serviceId) params.set('service_id', serviceId);
    if (vehicleClassId) params.set('vehicle_class_id', vehicleClassId);
    const qs = params.toString();
    return req('GET', `/prices/history${qs ? '?' + qs : ''}`);
  },

  // Loyalty config
  // Owner settings: both point schemes, per wash type.
  getClientPointsSettings: () => req('GET', '/settings/client-points'),
  updateClientPointsSettings: (data: {
    enabled?: boolean; point_value_ugx?: number;
    services?: Array<{ id: string; earns_point: boolean; client_points_awarded: number }>;
  }) => req('PUT', '/settings/client-points', data),
  // Org admin correcting a client's points in this organisation's scheme.
  adjustClientPoints: (clientId: string, points: number, reason: string) =>
    req('POST', '/settings/client-points/adjust', { client_id: clientId, points, reason }),
  getWorkerPointsSettings: () => req('GET', '/settings/worker-points'),
  updateWorkerPointsSettings: (data: {
    enabled?: boolean; point_value_ugx?: number;
    services?: Array<{ id: string; worker_points_awarded: number }>;
  }) => req('PUT', '/settings/worker-points', data),
  getLoyaltyConfig: () => req('GET', '/loyalty-config'),
  updateLoyaltyConfig: (data: { washes_required: number; min_amount_ugx: number; credit_expiry_days?: number | null }) =>
    req('PUT', '/loyalty-config', data),

  // Clients (orgadmin directory)
  searchClients: (q?: string, limit = 25, offset = 0) => {
    const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
    if (q) params.set('q', q);
    return req('GET', `/clients?${params.toString()}`);
  },
  adjustClientLoyalty: (clientId: string, data: { wash_delta: number; credit_delta: number; reason: string }) =>
    req('POST', `/clients/${clientId}/loyalty/adjust`, data),

  // Audit log
  getAuditLogs: (params?: { action?: string; from?: string; to?: string; limit?: number; offset?: number }) => {
    const qs = new URLSearchParams();
    if (params?.action) qs.set('action', params.action);
    if (params?.from) qs.set('from', params.from);
    if (params?.to) qs.set('to', params.to);
    if (params?.limit) qs.set('limit', String(params.limit));
    if (params?.offset) qs.set('offset', String(params.offset));
    const s = qs.toString();
    return req('GET', `/audit-logs${s ? '?' + s : ''}`);
  },

  // Shifts
  openShift: () => req('POST', '/shifts/open'),
  getCurrentShift: () => req('GET', '/shifts/current'),
  requestCloseShift: (id: string) => req('POST', `/shifts/${id}/request-close`),
  // Clears a stranded pending_close day so the worker can keep working.
  reopenShift: (id: string) => req('POST', `/shifts/${id}/reopen`),
  // Worker wallets: who owes cash, and a manager confirming they received it.
  listWallets: (branchId?: string) => req('GET', `/wallet${branchId ? `?branch_id=${branchId}` : ''}`),
  receiveCash: (staffId: string, amountUgx: number, note?: string) =>
    req('POST', `/wallet/${staffId}/cash-handover`, { amount_ugx: amountUgx, note }),
  myWallet: () => req('GET', '/wallet/me'),
  myEarnings: () => req('GET', '/washes/mine/earnings'),
  closeShift: (id: string, counted: number, notes?: string) =>
    req('POST', `/shifts/${id}/close`, { counted_cash_ugx: counted, notes }),

  // Manager/orgadmin: every worker's day, for tracking cash handovers.
  listShifts: (params?: { from?: string; to?: string; branch_id?: string; worker_id?: string }) => {
    const q = new URLSearchParams();
    if (params?.from) q.set('from', params.from);
    if (params?.to) q.set('to', params.to);
    if (params?.branch_id) q.set('branch_id', params.branch_id);
    if (params?.worker_id) q.set('worker_id', params.worker_id);
    const s = q.toString();
    return req('GET', `/shifts${s ? `?${s}` : ''}`);
  },

  // Washes
  //
  // The worker no longer starts, attaches, cancels, or manually settles a
  // wash — a client books their own (clientBookWash, below) and the server
  // auto-assigns a free worker on the spot (see tryAutoAssign() server-
  // side). What's left for a worker is just finishing the one car they
  // were assigned and confirming payment. startWash/attachClient/
  // applyFreeWash/cancelWash/settleByToken/getMyToday were all part of the
  // old worker-initiates-everything model and had no remaining callers
  // once WorkerHome.tsx was cut down — removed rather than left as dead
  // exports. Their backend routes still exist as a manager/orgadmin-only
  // fallback (see the server's own docs) but nothing in this app calls them.
  getQueue: () => req('GET', '/washes/queue'),
  // Claims a client's self-service booking manually — the fallback for
  // when nobody was free to auto-assign at booking time. Requires an open
  // shift and no wash already in progress; races against other workers
  // safely.
  acceptWash: (id: string) => req('POST', `/washes/${id}/accept`),
  // A walk-in: a client at the bay who doesn't want the app. The worker
  // types the car in; a phone number (optional) puts the wash on that
  // number's account for points and an SMS receipt. The key makes a retry
  // after a dropped connection return the same wash, never a second one.
  startWalkIn: (data: { vehicle_class_id: string; service_id: string; plate?: string; vehicle_color?: string; client_phone?: string }, idempotencyKey: string) =>
    req('POST', '/washes', data, { 'Idempotency-Key': idempotencyKey }),
  washDone: (id: string) => req('POST', `/washes/${id}/wash-done`),
  settle: (id: string, data: any) => req('POST', `/washes/${id}/settle`, data),
  listWashes: (params?: string) => req('GET', `/washes${params ? '?' + params : ''}`),

  // Reports
  daily: (date: string, branch?: string, until?: string) => req('GET', `/reports/daily?date=${date}${branch ? '&branch_id=' + branch : ''}${until ? '&until=' + until : ''}`),
  workers: (from: string, to: string) => req('GET', `/reports/workers?from=${from}&to=${to}`),
  cashVariance: (from: string, to: string) => req('GET', `/reports/cash-variance?from=${from}&to=${to}`),
  handovers: (from: string, to: string) => req('GET', `/reports/handovers?from=${from}&to=${to}`),
  carTypeMix: (from: string, to: string) => req('GET', `/reports/car-type-mix?from=${from}&to=${to}`),
  unverified: (from: string, to: string) => req('GET', `/reports/unverified?from=${from}&to=${to}`),
  cancellations: (from: string, to: string) => req('GET', `/reports/cancellations?from=${from}&to=${to}`),
  durations: (from: string, to: string) => req('GET', `/reports/durations?from=${from}&to=${to}`),
  stale: () => req('GET', '/reports/stale'),
  exceptions: (from: string, to: string) => req('GET', `/reports/exceptions?from=${from}&to=${to}`),
  reviewExceptions: (outcome: 'reviewed' | 'dismissed', items: { wash_id: string; exception_type: string }[]) =>
    req('POST', '/reports/exceptions/review', { outcome, items }),
  branches: (from: string, to: string) => req('GET', `/reports/branches?from=${from}&to=${to}`),

  // Day-by-day series for charting. Every day in the window comes back, zero
  // days included, so a quiet day reads as a gap rather than disappearing.
  trend: (days = 14, branchId?: string) =>
    req('GET', `/reports/trend?days=${days}${branchId ? '&branch_id=' + branchId : ''}`),

  // Who is holding cash right now, org-wide, with how long they have held it.
  cashPosition: (branchId?: string) =>
    req('GET', `/reports/cash-position${branchId ? '?branch_id=' + branchId : ''}`),
  loyalty: (from: string, to: string) => req('GET', `/reports/loyalty?from=${from}&to=${to}`),

  // Platform (sysadmin / SaaS tier)
  platformStats: () => req('GET', '/reports/platform/stats'),
  platformOrgs: () => req('GET', '/platform/orgs'),
  platformOrg: (id: string) => req('GET', `/platform/orgs/${id}`),

  // Creates the org AND its first orgadmin in one transaction. No password
  // is generated or emailed — the admin signs in with phone + one-time code,
  // so admin_phone is the account's real identity and is required.
  createOrg: (data: {
    name: string;
    slug: string;
    phone?: string;
    contact_name?: string;
    admin_name: string;
    admin_email: string;
    admin_phone: string;
  }) => req('POST', '/platform/orgs', data),

  updateOrg: (id: string, data: { name?: string; contact_name?: string; plan?: string }) =>
    req('PATCH', `/platform/orgs/${id}`, data),
  suspendOrg: (id: string, reason: string) => req('POST', `/platform/orgs/${id}/suspend`, { reason }),
  activateOrg: (id: string) => req('POST', `/platform/orgs/${id}/activate`),

  // Add another orgadmin to an existing org. phone is required — it is how
  // they sign in, not just a contact detail.
  addOrgAdmin: (orgId: string, data: { full_name: string; email: string; phone: string }) =>
    req('POST', `/platform/orgs/${orgId}/admins`, data),

  // Fellow platform admins (sysadmins)
  listPlatformAdmins: () => req('GET', '/platform/admins'),
  createPlatformAdmin: (data: { full_name: string; username?: string; email: string; phone: string }) =>
    req('POST', '/platform/admins', data),

  // ── SaaS billing (platform side) ──────────────────────────────
  listPlans: () => req('GET', '/platform/plans'),
  createPlan: (data: {
    code: string; name: string; price_ugx: number;
    billing_cycle?: 'monthly' | 'quarterly' | 'yearly';
    max_branches?: number | null; description?: string; sort_order?: number;
  }) => req('POST', '/platform/plans', data),
  updatePlan: (id: string, data: {
    name?: string; price_ugx?: number;
    billing_cycle?: 'monthly' | 'quarterly' | 'yearly';
    max_branches?: number | null; description?: string; sort_order?: number; active?: boolean;
  }) => req('PATCH', `/platform/plans/${id}`, data),

  setOrgSubscription: (orgId: string, data: {
    plan_id?: string | null;
    billing_status?: 'trial' | 'active' | 'past_due' | 'cancelled';
    trial_ends_at?: string | null;
    next_due_at?: string | null;
    billing_notes?: string | null;
  }) => req('PUT', `/platform/orgs/${orgId}/subscription`, data),

  recordOrgPayment: (orgId: string, data: {
    amount_ugx: number; period_start: string; period_end: string;
    method?: 'cash' | 'mobile_money' | 'bank_transfer' | 'card' | 'other';
    reference?: string; note?: string; advance_due_date?: boolean;
  }) => req('POST', `/platform/orgs/${orgId}/payments`, data),

  billingSummary: () => req('GET', '/platform/billing/summary'),

  // Exceptions
  correctWash: (id: string, data: any) => req('POST', `/washes/${id}/correct`, data),
  reverseWash: (id: string, reason: string) => req('POST', `/washes/${id}/reverse`, { reason }),
  resolveDispute: (id: string, data: any) => req('POST', `/washes/${id}/resolve-dispute`, data),

  // Support — every role can report a problem; who can SEE what is decided
  // server-side (own reports / own org / everything).
  createIssue: (data: {
    category: 'bug' | 'wrong_data' | 'cannot_do_my_job' | 'suggestion' | 'account_access' | 'other';
    severity?: 'low' | 'normal' | 'high' | 'blocking';
    subject: string;
    body: string;
    context?: Record<string, any>;
  }) => req('POST', '/issues', data),
  listIssues: (status?: string) => req('GET', `/issues${status ? '?status=' + status : ''}`),
  // Org admins triage their own organisation's reports; platform admins
  // triage anything. `escalate` hands one the org cannot fix to the platform
  // team — rejected for a platform admin, who has nobody to escalate to.
  updateIssue: (
    id: string,
    data: {
      status: 'open' | 'in_progress' | 'resolved' | 'closed';
      resolution?: string;
      escalate?: boolean;
      escalation_note?: string;
    }
  ) => req('PATCH', `/issues/${id}`, data),

  // Client
  clientLoyalty: () => req('GET', '/me/washes/loyalty'),
  clientHistory: () => req('GET', '/me/washes/history'),
  clientActive: () => req('GET', '/me/washes/active'),
  // Every live car, newest first. A client can have more than one: the two
  // cars of a 2-for-1 booking, or a second car booked while the first is
  // still being washed.
  clientActiveList: () => req('GET', '/me/washes/active-list'),
  // Price list for the client's home screen — view-only, no branch_id on a
  // client's own token, so the server picks one (see the route comment).
  clientPrices: () => req('GET', '/me/washes/prices'),
  // Prices for a SPECIFIC branch — once a client has scanned that branch's
  // QR and is booking there, unlike clientPrices()'s home-screen preview
  // which lets the server pick one.
  clientPricesForBranch: (branchId: string) => req('GET', `/me/washes/prices?branch_id=${branchId}`),
  clientLedger: () => req('GET', '/me/washes/loyalty/ledger'),
  // Client points (replaced the stamp card): balance, what it is worth, and
  // the history behind it. Scoped to the organisation on the client's token.
  clientPoints: () => req('GET', '/me/washes/points'),
  clientPointsLedger: () => req('GET', '/me/washes/points/ledger'),

  // Client self-service booking
  //
  // Resolves a branch's static wall QR (or its short code typed manually).
  // The QR encodes both org_id and code, since code is only unique per-org.
  resolveBranchCode: (code: string, orgId: string) =>
    req('GET', `/me/branches/resolve?code=${encodeURIComponent(code)}&org_id=${encodeURIComponent(orgId)}`),
  // The nearby-branch picker: the org's active branches with coordinates,
  // sorted by distance from the device's current fix, closest first. The
  // fix is used only to compute distance server-side — nothing is stored.
  // lat/lng omitted entirely = no fix available (permission declined, GPS
  // off) — the server then returns an alphabetical list with no distances.
  nearbyBranches: (orgId: string, lat?: number, lng?: number, radiusKm?: number) => {
    const qs = new URLSearchParams({ org_id: orgId });
    if (lat !== undefined && lng !== undefined) {
      qs.set('lat', String(lat));
      qs.set('lng', String(lng));
    }
    if (radiusKm) qs.set('radius_km', String(radiusKm));
    return req('GET', `/me/branches/nearby?${qs.toString()}`);
  },
  // Creates a wash in 'requested' status with no worker attached yet — the
  // client's own booking action, distinct from the worker's startWash().
  clientBookWash: (data: {
    branch_id: string;
    vehicle_class_id: string;
    service_id?: string;
    plate?: string;
    vehicle_color?: string;
    use_free_wash?: boolean;
    // Spend the client's points against this wash; deducted at booking.
    use_points?: boolean;
    declared_payment_method?: 'cash' | 'mtn' | 'airtel';
    declared_payment_phone?: string;
  }) => req('POST', '/me/washes', data),
  // "Wash 2 cars for the price of 1": one booking, two cars at one branch.
  // The server charges the dearer car and makes the other free; points
  // don't combine with it.
  clientBookPromo: (data: {
    branch_id: string;
    cars: Array<{ vehicle_class_id: string; service_id?: string; plate?: string; vehicle_color?: string }>;
    declared_payment_method?: 'cash' | 'mtn' | 'airtel';
    declared_payment_phone?: string;
  }) => req('POST', '/me/washes/promo', data),
  // The home screen's promo card state: available, or used (taken the
  // moment the pair is booked). One-time per client, enforced server-side.
  clientPromo: () => req('GET', '/me/washes/promo'),
  // Declares how the client intends to pay. Does NOT settle the wash and
  // does NOT charge anything — see PaymentMethodScreen.tsx for why.
  declarePaymentIntent: (washId: string, data: { method: 'cash' | 'mtn' | 'airtel'; phone?: string }) =>
    req('POST', `/me/washes/${washId}/payment-intent`, data),
  // Mobile money (Flutterwave): charge the customer's number, then ask where
  // the payment stands. The answer says what the customer does next:
  // next_action 'payment_instruction' — approve the prompt on the phone
  // (instruction holds Flutterwave's wording); 'redirect_url' — open
  // redirect_url and finish there.
  // return_url: the app link the server's return page sends the customer
  // back to after such a page (see utils/paymentBrowser); left out where that
  // can't work.
  startPayment: (washId: string, phone: string, network: 'mtn' | 'airtel', returnUrl?: string) =>
    req('POST', '/me/payments', { wash_id: washId, phone, network, return_url: returnUrl }) as Promise<{
      payment_id: string;
      amount_ugx: number;
      status: 'pending' | 'succeeded';
      next_action: 'payment_instruction' | 'redirect_url' | string | null;
      instruction: string | null;
      redirect_url: string | null;
    }>,
  getPayment: (paymentId: string) => req('GET', `/me/payments/${paymentId}`),
  paymentsAvailable: () => req('GET', '/me/payments/available') as Promise<{ online: boolean }>,
  cancelBookingRequest: (washId: string) => req('POST', `/me/washes/${washId}/cancel-request`),
};
