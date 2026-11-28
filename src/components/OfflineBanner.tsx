import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator } from 'react-native';
import { colors, font, spacing, weight, radii } from '../theme';
import Icon from './Icon';

/**
 * "Can't reach the server · Retry", shown when a screen's data didn't load.
 *
 * Without it a failed load looked exactly like an empty account — "No
 * washes yet", 0 points, UGX 0 — on a slow or dropped connection, which
 * is the first thing a reviewer abroad is likely to see.
 */
export default function OfflineBanner({ onRetry }: { onRetry: () => Promise<unknown> | void }) {
  const [busy, setBusy] = useState(false);
  const retry = async () => {
    setBusy(true);
    try { await onRetry(); } finally { setBusy(false); }
  };
  return (
    <View style={s.card} accessibilityRole="alert">
      <Icon name="wifi" size={14} color={colors.warningText} />
      <View style={{ flex: 1 }}>
        <Text style={s.title}>Can't reach the server</Text>
        <Text style={s.body}>Check your connection. What you see may be out of date.</Text>
      </View>
      <TouchableOpacity onPress={retry} disabled={busy} style={s.btn} accessibilityRole="button" activeOpacity={0.7}>
        {busy ? <ActivityIndicator size="small" color={colors.primary} /> : <Text style={s.btnText}>Retry</Text>}
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  card: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.warningSoft, borderRadius: radii.md, borderWidth: 1, borderColor: colors.warning,
    paddingVertical: spacing.md, paddingHorizontal: spacing.lg,
  },
  title: { fontSize: font.sm, fontWeight: weight.bold, color: colors.text },
  body: { fontSize: font.xs, color: colors.textMuted, marginTop: 2 },
  btn: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md, minWidth: 64, alignItems: 'center' },
  btnText: { fontSize: font.sm, fontWeight: weight.bold, color: colors.primary },
});
