import React, { Component, ReactNode } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Platform } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import * as Updates from 'expo-updates';

/**
 * Catches a rendering error anywhere below it.
 *
 * Without this, one bad value in one screen unmounted the whole tree and
 * left a blank white screen with no way out but force-quitting — exactly
 * what store review files as a crash. Now the person sees a plain message
 * and a button that reloads the app. Kept free of the theme and navigation
 * on purpose: those may be what broke.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.error('[ErrorBoundary]', error);
    // If it broke before the first screen showed, the native splash is
    // still up and would hide this message.
    SplashScreen.hideAsync().catch(() => {});
  }

  restart = async () => {
    if (Platform.OS === 'web') {
      window.location.reload();
      return;
    }
    try {
      await Updates.reloadAsync();
    } catch {
      // Dev client / Expo Go can't reload this way; re-render instead.
      this.setState({ failed: false });
    }
  };

  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <View style={s.root}>
        <Text style={s.title}>Something went wrong</Text>
        <Text style={s.msg}>Sorry about that. Restart the app to carry on — your account and bookings are safe.</Text>
        <TouchableOpacity style={s.btn} onPress={this.restart} accessibilityRole="button">
          <Text style={s.btnText}>Restart</Text>
        </TouchableOpacity>
      </View>
    );
  }
}

const s = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, backgroundColor: '#FFFFFF' },
  title: { fontSize: 22, fontWeight: '700', color: '#121628', textAlign: 'center', marginBottom: 8 },
  msg: { fontSize: 15, lineHeight: 22, color: '#5D6580', textAlign: 'center', marginBottom: 24 },
  btn: { backgroundColor: '#6B1FC9', borderRadius: 14, paddingVertical: 14, paddingHorizontal: 40 },
  btnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
});
