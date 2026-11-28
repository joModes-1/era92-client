import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { api } from '../../api';
import { colors, font, spacing, weight, tracking } from '../../theme';
import Badge from '../../components/Badge';
import { washStatusLabel, isUnpaidOutcome, shortDate, localMonthKey } from '../../utils/washStatus';
import { ReportScreen } from './reportHelpers';
import { Surface, SectionHeader, EmptyState, ListRow, MetricStrip } from '../../components/ui';

const ugx = (n: any) => Number(n || 0).toLocaleString();

/** Group visits by month so a long history stays scannable. */
function groupByMonth(rows: any[]) {
  const map = new Map<string, any[]>();
  rows.forEach((w) => {
    const key = localMonthKey(w.started_at);
    if (!map.has(key)) map.set(key, []);
    map.get(key)!.push(w);
  });
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1));
}

function monthLabel(key: string) {
  if (key === 'unknown') return 'Undated';
  const now = localMonthKey(new Date().toISOString());
  if (key === now) return 'This month';
  return new Date(key + '-01T00:00:00').toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

export default function HistoryScreen() {
  return (
    <ReportScreen
      title="My washes"
      subtitle="Every car you have booked"
      load={() => api.clientHistory()}
      render={(data) => {
        if (!Array.isArray(data)) return null;
        if (data.length === 0) {
          return (
            <Surface elevation="sm" padded="lg">
              <EmptyState icon="history" title="No washes yet" message="Once you visit a bay, your history appears here." />
            </Surface>
          );
        }

        // Cancelled and refunded washes cost nothing, so they don't count
        // toward what the customer has spent (or the average).
        const paidFor = data.filter((w: any) => !isUnpaidOutcome(w.status));
        const spend = paidFor.reduce((s: number, w: any) => s + Number(w.quoted_amount_ugx || 0), 0);
        const months = groupByMonth(data);

        return (
          <View style={{ gap: spacing.lg }}>
            {/* Lifetime summary up top */}
            <Surface elevation="sm">
              <MetricStrip
                items={[
                  { label: 'Visits', value: paidFor.length, tone: 'primary' },
                  { label: 'Total UGX', value: ugx(spend) },
                  { label: 'Avg UGX', value: ugx(paidFor.length ? Math.round(spend / paidFor.length) : 0) },
                ]}
              />
            </Surface>

            {months.map(([key, rows]) => (
              <View key={key}>
                <SectionHeader title={monthLabel(key)} count={rows.length} />
                <Surface elevation="sm" padded="sm">
                  {rows.map((w: any, i: number) => (
                    <ListRow
                      key={i}
                      leading="car"
                      leadingTone={w.status === 'settled' ? 'success' : 'neutral'}
                      title={`#${w.job_no}`}
                      subtitle={`${w.vehicle_class_name} · ${w.service_name}`}
                      meta={shortDate(w.started_at)}
                      value={ugx(w.quoted_amount_ugx)}
                      valueSub="UGX"
                      last={i === rows.length - 1}
                      trailing={
                        w.status !== 'settled'
                          ? <Badge label={washStatusLabel(w.status)} tone="neutral" small />
                          : undefined
                      }
                    />
                  ))}
                </Surface>
              </View>
            ))}
          </View>
        );
      }}
    />
  );
}
