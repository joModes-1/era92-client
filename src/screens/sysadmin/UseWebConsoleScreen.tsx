import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAuth } from '../../api/AuthContext';
import { colors, spacing, weight } from '../../theme';
import GradientButton from '../../components/GradientButton';
import Icon from '../../components/Icon';
import { LINKS, openLink } from '../../utils/links';

/**
 * What a platform (system admin) account sees in the store app.
 *
 * The platform console — every organisation, billing, creating admins —
 * isn't a customer feature, and shipping it in the public phone app is both
 * a review problem (Apple 2.1 / 3.2: an internal tool inside a consumer app)
 * and needless exposure. It stays on the website, where it was built to be
 * used; the phone app just points there.
 */
export default function UseWebConsoleScreen() {
  const { logout } = useAuth();
  return (
    <SafeAreaView style={s.root} edges={['top', 'bottom']}>
      <View style={s.body}>
        <View style={s.badge}>
          <Icon name="desktop" size={26} color={colors.primary} />
        </View>
        <Text style={s.title}>Use the web console</Text>
        <Text style={s.msg}>
          The platform console runs on the website, not in the phone app. Sign in there with this same number.
        </Text>
      </View>
      <View style={s.footer}>
        <GradientButton size="action" full title="Open the web console" onPress={() => openLink(LINKS.console)} />
        <GradientButton size="action" full variant="secondary" title="Log out" onPress={logout} />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgCard },
  body: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.xl, gap: spacing.md },
  badge: {
    width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.primarySoft,
  },
  title: { fontSize: 22, fontWeight: weight.bold, color: colors.text, textAlign: 'center' },
  msg: { fontSize: 15, lineHeight: 22, color: colors.textMuted, textAlign: 'center' },
  footer: { paddingHorizontal: spacing.lg, paddingBottom: spacing.lg, gap: spacing.md },
});
