import React, { useEffect, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Image, Animated, Easing } from 'react-native';
import { colors, soft, tint, jk, offer as O, staffType } from '../../theme';
import Icon from '../../components/admin/LineIcon';
import CssGradient from '../../components/CssGradient';
import { Segmented } from '../../components/ui';
import { artFor } from '../client/serviceArt';
import GradientButton from '../../components/GradientButton';

/**
 * The worker home's building blocks, in the client home's visual language —
 * a white page, one bold brand-gradient card, grey "art" blocks with the car
 * standing in them, and quiet lists — so the two apps read as one brand.
 */

const ugx = (n: any) => Number(n || 0).toLocaleString();

// Text and icons on the brand gradient.
const ON_BRAND = colors.bgCard;
const cars = (n: number) => `${n} ${n === 1 ? 'car' : 'cars'}`;

// ───────────────────────── Today ─────────────────────────

/** GET /washes/mine/earnings — what this worker earned, by day/week/month. */
export type Earnings = {
  commission_pct: number;
  today: { earned_ugx: number; washes: number };
  week: { earned_ugx: number; washes: number };
  daily: { washes: number }[];
} | null;

/**
 * The page's hero: what the worker has done and earned today, and how close
 * they are to their best day — the reason they're here, first (Bolt and
 * SafeBoda drivers open on today's money the same way). The duty switch
 * rides in its corner. While a car is on, it folds to one line so the car
 * keeps the middle of the screen.
 *
 * Until the business sets a commission rate, money earned would read 0, so
 * the figure leads with cars washed instead.
 */
export function TodayCard({
  earnings, doneCount, compact, dutyOn, onToggleDuty, onPress,
}: {
  earnings: Earnings;
  /** Fallback count before /mine/earnings has loaded. */
  doneCount: number;
  compact: boolean;
  dutyOn: boolean;
  onToggleDuty: () => void;
  onPress: () => void;
}) {
  const washes = earnings ? Number(earnings.today.washes) : doneCount;
  const earned = Number(earnings?.today.earned_ugx || 0);
  const paysCommission = Number(earnings?.commission_pct || 0) > 0;
  const big = paysCommission ? `UGX ${ugx(earned)}` : cars(washes);

  if (compact) {
    return (
      <TouchableOpacity onPress={onPress} activeOpacity={0.85} accessibilityRole="button" accessibilityLabel={`Today: ${cars(washes)}${paysCommission ? `, UGX ${ugx(earned)} earned` : ''}`}>
        <CssGradient colors={colors.gradient} angle={120} style={s.strip}>
          <Text style={s.stripLabel}>Today</Text>
          <Text style={s.stripValue} numberOfLines={1}>
            {cars(washes)}{paysCommission ? `  ·  UGX ${ugx(earned)}` : ''}
          </Text>
          <Icon name="chevron-right" size={13} color={ON_BRAND} />
        </CssGradient>
      </TouchableOpacity>
    );
  }

  // The bar aims at a reachable goal first — their usual day (the average
  // of the days they worked in the last two weeks) — and only then at their
  // best day. Leading with the best day turned a quiet morning into "67 cars
  // to go". `daily` lists only days with cars, oldest first, so when today
  // has any it is the last row.
  const rows = (earnings?.daily || []).map((d) => Number(d.washes) || 0);
  const past = washes > 0 ? rows.slice(0, -1) : rows;
  const usual = past.length ? Math.max(1, Math.round(past.reduce((a, b) => a + b, 0) / past.length)) : 0;
  const best = Math.max(0, ...past);
  const goal = washes === 0
    ? { fill: 0, text: usual > 0 ? `Your first car starts the count. A usual day is ${cars(usual)}.` : 'Your first car starts the count.' }
    : usual === 0 || washes > best
      ? { fill: 1, text: usual === 0 ? 'Good start — keep going.' : 'Your best day in two weeks — keep going.' }
      : washes < usual
        ? { fill: washes / usual, text: `${cars(usual - washes)} more to reach your usual day (${usual}).` }
        : { fill: washes / (best + 1), text: `Past your usual day. ${cars(best - washes + 1)} more beats your best (${best}).` };
  const week = earnings?.week;

  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.9} accessibilityRole="button" accessibilityLabel={`Today: ${big}. ${goal.text} Opens My Account.`}>
      <CssGradient colors={colors.gradient} angle={135} style={s.hero}>
        <View style={s.heroHead}>
          <Text style={s.heroLabel}>Today</Text>
          <TouchableOpacity
            onPress={onToggleDuty}
            activeOpacity={0.85}
            style={s.dutyPill}
            accessibilityRole="switch"
            accessibilityState={{ checked: dutyOn }}
            accessibilityLabel="On duty"
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            {dutyOn ? <LiveDot color={O.duty} /> : <View style={[s.liveDot, { backgroundColor: colors.textMuted }]} />}
            <Text style={s.dutyPillText}>{dutyOn ? 'On duty' : 'Off duty'}</Text>
            <View style={[s.dutyTrack, dutyOn && s.dutyTrackOn]}>
              <View style={[s.dutyKnob, dutyOn && s.dutyKnobOn]} />
            </View>
          </TouchableOpacity>
        </View>

        <Text style={s.heroValue} numberOfLines={1} adjustsFontSizeToFit>{big}</Text>
        <Text style={s.heroSub}>{paysCommission ? `earned · ${cars(washes)} washed` : 'washed today'}</Text>

        <View style={s.goalTrack}>
          <View style={[s.goalFill, { width: `${Math.round(goal.fill * 100)}%` }]} />
        </View>
        <View style={s.heroFoot}>
          <Text style={s.heroGoal} numberOfLines={2}>{goal.text}</Text>
          <Icon name="chevron-right" size={13} color={ON_BRAND} />
        </View>
        {week && Number(week.washes) > 0 ? (
          <Text style={s.heroWeek}>
            This week · {cars(Number(week.washes))}{paysCommission ? ` · UGX ${ugx(week.earned_ugx)}` : ''}
          </Text>
        ) : null}
      </CssGradient>
    </TouchableOpacity>
  );
}

// ───────────────────────── Status ─────────────────────────

/** A dot that breathes, so "waiting" reads as live, not frozen. */
function LiveDot({ color }: { color: string }) {
  const pulse = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(pulse, { toValue: 1, duration: 1600, easing: Easing.out(Easing.ease), useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [pulse]);
  return (
    <View style={s.liveWrap}>
      <Animated.View style={[s.liveRing, { backgroundColor: color, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 2.6] }) }] }]} />
      <View style={[s.liveDot, { backgroundColor: color }]} />
    </View>
  );
}

/**
 * "Your next car" with no car on: where the worker stands in the line, and
 * the one thing they can do right now — add a walk-in — as a real button,
 * not a hint. Off duty, it says so and offers the way back on.
 */
export function NextCarCard({
  dutyOn, waiting, canAccept, online, onGoOnDuty, onWalkIn,
}: {
  dutyOn: boolean;
  /** Cars waiting that this worker can see (0 = none). */
  waiting: number;
  /** False when another worker with fewer cars gets the next one first. */
  canAccept: boolean;
  /** Workers on duty at the branch, this one included. */
  online: number;
  onGoOnDuty: () => void;
  onWalkIn: () => void;
}) {
  const art = artFor('Full car wash');
  const others = Math.max(0, online - 1);
  const title = !dutyOn ? "You're off duty"
    : waiting > 0 && canAccept ? 'A car is waiting for you'
    : waiting > 0 ? 'Others go first'
    : "You're ready for the next car";
  const sub = !dutyOn ? "You won't be offered cars from the app until you're back on."
    : waiting > 0 && canAccept ? 'Take it below before the timer runs out.'
    : waiting > 0 ? 'A worker with fewer cars gets the waiting one. Add a walk-in meanwhile.'
    : 'App bookings come straight to you.';
  const live = waiting > 0 ? `${cars(waiting)} waiting`
    : others === 0 ? "Waiting for bookings · you're the only one on site"
    : `Waiting for bookings · you + ${others} on site`;

  return (
    <View style={s.next}>
      <View style={s.nextTop}>
        <View style={s.statusArtBlock}>
          <Image
            source={art.image}
            style={[s.statusArt, !dutyOn && { opacity: 0.45 }, art.flip && { transform: [{ scaleX: -1 }] }]}
            resizeMode="contain"
            accessibilityIgnoresInvertColors
          />
        </View>
        <View style={s.statusCopy}>
          <Text style={s.statusTitle}>{title}</Text>
          <Text style={s.statusSub}>{sub}</Text>
          {dutyOn ? (
            <View style={s.live}>
              <LiveDot color={O.duty} />
              <Text style={s.liveText} numberOfLines={2}>{live}</Text>
            </View>
          ) : null}
        </View>
      </View>
      {dutyOn ? (
        <GradientButton size="action" full icon="plus" title="Add a walk-in car" onPress={onWalkIn} />
      ) : (
        <GradientButton size="action" full variant="success" icon="bolt" title="Go on duty" onPress={onGoOnDuty} />
      )}
      {dutyOn ? <Text style={s.nextHint}>Client without the app? Enter their car yourself.</Text> : null}
    </View>
  );
}

// ───────────────────────── Cash · week ─────────────────────────

function QuickRow({ icon, tone, label, value, last, onPress }: {
  icon: string; tone: 'neutral' | 'primary' | 'success'; label: string; value: string; last?: boolean; onPress: () => void;
}) {
  const t = tint[tone];
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={[s.qRow, last && { borderBottomWidth: 0 }]} accessibilityRole="button" accessibilityLabel={`${label}: ${value}`}>
      <View style={[s.qIcon, { backgroundColor: t.bg }]}><Icon name={icon} size={14} color={t.fg} /></View>
      <Text style={s.qLabel} numberOfLines={1}>{label}</Text>
      <Text style={s.qValue} numberOfLines={2}>{value}</Text>
      <Icon name="chevron-right" size={12} color={colors.textMuted} />
    </TouchableOpacity>
  );
}

/**
 * Cash still to hand in and this week's place on the board, as two quiet
 * rows. Cash is the shift's position, not a penalty, so it stays neutral
 * (staff spec §6); a rank with no points behind it isn't shown as a rank.
 */
export function QuickRows({
  owes, rank, weekPoints, onCash, onBoard,
}: {
  owes: number;
  rank: number | null;
  weekPoints: number;
  onCash: () => void;
  onBoard: () => void;
}) {
  return (
    <View style={s.list}>
      {owes > 0 ? (
        <QuickRow icon="money-bill-wave" tone="neutral" label="Cash to hand in" value={`UGX ${ugx(owes)}`} onPress={onCash} />
      ) : (
        <QuickRow icon="check" tone="success" label="Cash" value="All handed in" onPress={onCash} />
      )}
      <QuickRow
        icon="trophy"
        tone="primary"
        label="This week"
        value={weekPoints > 0 && rank ? `#${rank} · ${ugx(weekPoints)} pts` : 'Wash a car to get on the board'}
        last
        onPress={onBoard}
      />
    </View>
  );
}

// ───────────────────────── Done today ─────────────────────────

const hhmm = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/**
 * The cars finished today, in the client's "Recent washes" style. Each row
 * says what that car paid the worker (their commission) when there is one,
 * so the list reads as their own work, not the till's.
 */
export function DoneToday({ rows }: { rows: any[] }) {
  const total = rows.reduce((t: number, r: any) => t + Number(r.amount_ugx || 0), 0);
  const earned = rows.reduce((t: number, r: any) => t + Number(r.worker_commission_ugx || 0), 0);
  return (
    <View style={{ gap: 10 }}>
      <View style={s.sectionRow}>
        <Text style={s.section}>Done today</Text>
        <Text style={s.sectionMeta}>
          {cars(rows.length)} · {earned > 0 ? `you earned UGX ${ugx(earned)}` : `UGX ${ugx(total)}`}
        </Text>
      </View>
      <View style={s.list}>
        {rows.map((r: any, i: number) => {
          const art = artFor(r.service_name || '');
          const pts = Number(r.worker_points_to_award || 0);
          const mine = Number(r.worker_commission_ugx || 0);
          return (
            <View key={r.id} style={[s.row, i === rows.length - 1 && { borderBottomWidth: 0 }]}>
              <View style={s.rowArt}>
                {art.image ? <Image source={art.image} style={s.rowArtImg} resizeMode="contain" /> : <Icon name="car" size={16} color={colors.textSecondary} />}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={s.rowTitle} numberOfLines={1}>{r.plate || r.job_no}</Text>
                <Text style={s.rowSub} numberOfLines={1}>{[r.vehicle_class_name, r.service_name, hhmm(r.settled_at)].filter(Boolean).join(' · ')}</Text>
              </View>
              <View style={{ alignItems: 'flex-end', gap: 3 }}>
                {mine > 0 ? (
                  <Text style={[s.rowAmount, { color: tint.success.text }]}>+UGX {ugx(mine)}</Text>
                ) : (
                  <Text style={s.rowAmount}>UGX {ugx(r.amount_ugx)}</Text>
                )}
                {r.walk_in ? <WalkInTag /> : pts > 0 ? <Text style={s.rowPts}>+{pts} pts</Text> : null}
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// ───────────────────────── Walk-in ─────────────────────────

export type WalkInMethod = 'cash' | 'mtn' | 'airtel';

/** Notes a client is likely to hand over for this amount, smallest first. */
function cashSuggestions(due: number): number[] {
  const out = new Set<number>([due]);
  for (const step of [5000, 10000, 20000, 50000]) out.add(Math.ceil(due / step) * step);
  return [...out].filter((n) => n >= due).sort((a, b) => a - b).slice(0, 3);
}

/**
 * How a walk-in paid. A client booking in the app chose a method there; a
 * walk-in didn't, so the worker records it here before sliding — cash (with
 * the change worked out) or mobile money.
 */
export function WalkInPayment({
  amountDue, method, onMethod,
}: {
  amountDue: number;
  method: WalkInMethod;
  onMethod: (m: WalkInMethod) => void;
}) {
  const [received, setReceived] = useState<number | null>(null);
  useEffect(() => { setReceived(null); }, [amountDue]);
  const isCash = method === 'cash';
  const change = received != null ? Math.max(0, received - amountDue) : null;

  return (
    <View style={{ gap: 10 }}>
      <Text style={s.section}>How did the client pay?</Text>
      <Segmented
        options={[{ value: 'cash', label: 'Cash' }, { value: 'momo', label: 'Mobile money' }]}
        value={isCash ? 'cash' : 'momo'}
        onChange={(v) => onMethod(v === 'cash' ? 'cash' : (method === 'airtel' ? 'airtel' : 'mtn'))}
      />
      {isCash ? (
        <View style={s.payCard}>
          <Text style={s.payLabel}>Cash received</Text>
          <View style={s.chips}>
            {cashSuggestions(amountDue).map((n) => (
              <TouchableOpacity
                key={n}
                onPress={() => setReceived(received === n ? null : n)}
                style={[s.chip, received === n && s.chipOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: received === n }}
              >
                <Text style={[s.chipText, received === n && s.chipTextOn]}>{ugx(n)}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {change != null ? (
            <View style={s.change}>
              <Text style={s.changeLabel}>{change > 0 ? 'Give back change' : 'No change to give'}</Text>
              {change > 0 ? <Text style={s.changeAmount}>UGX {ugx(change)}</Text> : null}
            </View>
          ) : null}
          <Text style={s.payNote}>Saved as a walk-in cash payment. It adds to your cash to hand in.</Text>
        </View>
      ) : (
        <View style={s.payCard}>
          <Text style={s.payLabel}>Which network?</Text>
          <View style={s.chips}>
            {([['mtn', 'MTN MoMo'], ['airtel', 'Airtel Money']] as const).map(([v, label]) => (
              <TouchableOpacity
                key={v}
                onPress={() => onMethod(v)}
                style={[s.chip, method === v && s.chipOn]}
                accessibilityRole="button"
                accessibilityState={{ selected: method === v }}
              >
                <Text style={[s.chipText, method === v && s.chipTextOn]}>{label}</Text>
              </TouchableOpacity>
            ))}
          </View>
          <Text style={s.payNote}>Slide only once the payment message has come through.</Text>
        </View>
      )}
    </View>
  );
}

/** A small "Walk-in" tag for a car a worker typed in. */
export function WalkInTag() {
  return (
    <View style={[s.tag, { backgroundColor: tint.info.bg }]}>
      <Text style={[s.tagText, { color: tint.info.text }]}>Walk-in</Text>
    </View>
  );
}

/** A section heading in the client's style, with an optional count on the right. */
export function SectionTitle({ title, meta }: { title: string; meta?: string }) {
  return (
    <View style={s.sectionRow}>
      <Text style={s.section}>{title}</Text>
      {meta ? <Text style={s.sectionMeta}>{meta}</Text> : null}
    </View>
  );
}

const s = StyleSheet.create({
  // Today (hero) — white type on the brand gradient, white veils for the
  // pill and the bar track so they read on every part of the gradient.
  hero: { borderRadius: 24, padding: 18, paddingTop: 14, gap: 4, overflow: 'hidden' },
  heroHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 },
  heroLabel: { fontSize: 13, ...jk.bold, color: ON_BRAND, opacity: 0.9, letterSpacing: 0.4, textTransform: 'uppercase' },
  heroValue: { fontSize: 36, lineHeight: 42, ...jk.heavy, color: ON_BRAND, ...staffType.tabular },
  heroSub: { fontSize: 13, ...jk.semibold, color: ON_BRAND, opacity: 0.85, marginTop: -2 },
  goalTrack: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.28)', marginTop: 12, overflow: 'hidden' },
  goalFill: { height: 8, borderRadius: 4, backgroundColor: ON_BRAND },
  heroFoot: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8 },
  heroGoal: { flex: 1, fontSize: 13, lineHeight: 18, ...jk.bold, color: ON_BRAND },
  heroWeek: { fontSize: 12, ...jk.medium, color: ON_BRAND, opacity: 0.8, marginTop: 4 },
  strip: { flexDirection: 'row', alignItems: 'center', gap: 10, borderRadius: 18, paddingHorizontal: 16, minHeight: 48, overflow: 'hidden' },
  stripLabel: { fontSize: 12, ...jk.bold, color: ON_BRAND, opacity: 0.85, letterSpacing: 0.4, textTransform: 'uppercase' },
  stripValue: { flex: 1, fontSize: 15, ...jk.heavy, color: ON_BRAND, ...staffType.tabular },

  // Duty switch, in the hero's corner
  dutyPill: {
    flexDirection: 'row', alignItems: 'center', gap: 8, borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.18)', paddingLeft: 12, paddingRight: 4, paddingVertical: 4, minHeight: 36,
  },
  dutyPillText: { fontSize: 13, ...jk.bold, color: ON_BRAND },
  dutyTrack: { width: 44, height: 26, borderRadius: 13, backgroundColor: '#D9DFEC', padding: 3, justifyContent: 'center' },
  dutyTrackOn: { backgroundColor: O.duty },
  dutyKnob: { width: 20, height: 20, borderRadius: 10, backgroundColor: ON_BRAND },
  dutyKnobOn: { alignSelf: 'flex-end' },

  // Your next car
  next: { backgroundColor: colors.bgCard, borderRadius: 24, padding: 14, gap: 14, ...soft.cardShadow },
  nextTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  nextHint: { fontSize: 12, ...jk.medium, color: colors.textSecondary, textAlign: 'center', marginTop: -6 },
  statusArtBlock: { width: 112, height: 96, borderRadius: 18, backgroundColor: colors.bgSunken, alignItems: 'center', justifyContent: 'flex-end', overflow: 'visible' },
  statusArt: { width: 124, height: 92, marginBottom: -6 },
  statusCopy: { flex: 1, gap: 5 },
  statusTitle: { fontSize: 18, ...jk.heavy, color: colors.text },
  statusSub: { fontSize: 12.5, lineHeight: 17, ...jk.medium, color: colors.textSecondary },
  live: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
  liveWrap: { width: 10, height: 10, alignItems: 'center', justifyContent: 'center' },
  liveRing: { position: 'absolute', width: 10, height: 10, borderRadius: 5 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { flexShrink: 1, fontSize: 12, ...jk.bold, color: tint.success.text },

  // Cash · week rows
  qRow: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, borderBottomWidth: 1, borderBottomColor: soft.line },
  qIcon: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  // The label never shrinks; a long value ("Wash a car to get on the board")
  // takes the rest of the row and wraps instead.
  qLabel: { flexShrink: 0, fontSize: 14, ...jk.semibold, color: colors.text },
  qValue: { flex: 1, fontSize: 14, ...jk.heavy, color: colors.text, textAlign: 'right', ...staffType.tabular },

  // Section + list
  sectionRow: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  section: { fontSize: 18, ...jk.heavy, color: colors.text },
  sectionMeta: { fontSize: 12, ...jk.semibold, color: colors.textSecondary },
  list: { backgroundColor: colors.bgCard, borderRadius: 22, paddingHorizontal: 14, paddingVertical: 4, ...soft.cardShadow },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: soft.line },
  rowArt: { width: 48, height: 40, borderRadius: 12, backgroundColor: colors.bgSunken, alignItems: 'center', justifyContent: 'center' },
  rowArtImg: { width: 44, height: 34 },
  rowTitle: { fontSize: 15, ...jk.bold, color: colors.text, letterSpacing: 0.3 },
  rowSub: { fontSize: 12, ...jk.medium, color: colors.textSecondary, marginTop: 2 },
  rowAmount: { fontSize: 14, ...jk.heavy, color: colors.text, ...staffType.tabular },
  rowPts: { fontSize: 11, ...jk.bold, color: tint.success.text },

  // Walk-in
  tag: { borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-end' },
  tagText: { fontSize: 11, ...jk.bold },
  payCard: { backgroundColor: colors.bgCard, borderRadius: 20, padding: 16, gap: 12, ...soft.cardShadow },
  payLabel: { fontSize: 12, ...jk.semibold, color: colors.textSecondary },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    minHeight: 44, paddingHorizontal: 16, borderRadius: 22, borderWidth: 1.5, borderColor: colors.border,
    backgroundColor: colors.bgCard, alignItems: 'center', justifyContent: 'center',
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 14, ...jk.bold, color: colors.text, ...staffType.tabular },
  chipTextOn: { color: colors.bgCard },
  change: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: colors.warningSoft, borderRadius: 14, padding: 14,
  },
  changeLabel: { fontSize: 14, ...jk.bold, color: colors.warningText },
  changeAmount: { fontSize: 22, ...jk.heavy, color: colors.text, ...staffType.tabular },
  payNote: { fontSize: 12, lineHeight: 17, ...jk.medium, color: colors.textSecondary },
});
