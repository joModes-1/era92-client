import 'react-native-gesture-handler';
import React from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { useFonts, Poppins_900Black_Italic } from '@expo-google-fonts/poppins';
import {
  PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { StatusBar } from 'expo-status-bar';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createDrawerNavigator } from '@react-navigation/drawer';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from './src/api/AuthContext';
import { AppAlertProvider, useAppAlert } from './src/components/AppAlert';
import BranchQrScreen from './src/screens/shared/BranchQrScreen';
import { installPhoneFrame } from './src/web/phoneFrame';

// On a wide browser window, show the app inside a phone-sized frame.
installPhoneFrame();
import { useOtaUpdate } from './src/hooks/useOtaUpdate';
import { usePushNotifications } from './src/hooks/usePushNotifications';

// Without this the native splash hides itself the instant the JS bundle
// finishes loading, which is before React has mounted anything — a visible
// flash of blank white between the splash and the first screen. Holding it
// here and releasing it in `Root` once session restore has settled means the
// splash hands straight over to a painted screen. Must run at module load,
// before the first render.
SplashScreen.preventAutoHideAsync().catch(() => {});
SplashScreen.setOptions({ fade: true, duration: 250 });
import WelcomeScreen from './src/screens/WelcomeScreen';
import BrandSplash from './src/components/BrandSplash';
import ErrorBoundary from './src/components/ErrorBoundary';
import RegisterScreen from './src/screens/RegisterScreen';
import ProfileScreen from './src/screens/shared/ProfileScreen';
import ReportIssueScreen from './src/screens/shared/ReportIssueScreen';
import AppDrawerContent from './src/components/AppDrawerContent';

import WorkerHome from './src/screens/worker/WorkerHome';
import AccountScreen from './src/screens/worker/AccountScreen';
import WorkerPointsScreen from './src/screens/worker/PointsScreen';
import LeaderboardScreen from './src/screens/worker/LeaderboardScreen';

import DailyReportScreen from './src/screens/manager/DailyReportScreen';
import WorkersReportScreen from './src/screens/manager/WorkersReportScreen';
import VarianceReportScreen from './src/screens/manager/VarianceReportScreen';
import StaleReportScreen from './src/screens/manager/StaleReportScreen';
import ExceptionsReportScreen from './src/screens/manager/ExceptionsReportScreen';
import StaffScreen from './src/screens/manager/StaffScreen';
import CashHandoverScreen from './src/screens/manager/CashHandoverScreen';
import ManagerDashboardScreen from './src/screens/manager/ManagerDashboardScreen';

import PlatformOverviewScreen from './src/screens/sysadmin/PlatformOverviewScreen';
import OrganizationsScreen from './src/screens/sysadmin/OrganizationsScreen';
import PlatformAdminsScreen from './src/screens/sysadmin/PlatformAdminsScreen';
import BillingScreen from './src/screens/sysadmin/BillingScreen';
import OrgDetailScreen from './src/screens/sysadmin/OrgDetailScreen';
import UseWebConsoleScreen from './src/screens/sysadmin/UseWebConsoleScreen';

import OrgDashboardScreen from './src/screens/orgadmin/DashboardScreen';
import LiveJobsScreen from './src/screens/orgadmin/LiveJobsScreen';
import OrgCashScreen from './src/screens/orgadmin/CashScreen';
import OrgAlertsScreen from './src/screens/orgadmin/AlertsScreen';
import OrgReportsScreen from './src/screens/orgadmin/ReportsScreen';
import OrgBranchesScreen from './src/screens/orgadmin/BranchesScreen';
import OrgCatalogueScreen from './src/screens/orgadmin/CatalogueScreen';
import OrgPricesScreen from './src/screens/orgadmin/OrgPricesScreen';
import PointsSettingsScreen from './src/screens/orgadmin/PointsSettingsScreen';
import CustomersScreen from './src/screens/orgadmin/CustomersScreen';

import ClientHome from './src/screens/client/ClientHome';
import HistoryScreen from './src/screens/client/HistoryScreen';
import LoyaltyScreen from './src/screens/client/LoyaltyScreen';
import BranchScanScreen from './src/screens/client/BranchScanScreen';
import BookWashScreen from './src/screens/client/BookWashScreen';
import PaymentMethodScreen from './src/screens/client/PaymentMethodScreen';
import PaymentSuccessScreen from './src/screens/client/PaymentSuccessScreen';
import CompletePaymentScreen from './src/screens/client/CompletePaymentScreen';

import { View, Platform } from 'react-native';
import { colors, soft } from './src/theme';

const Stack = createNativeStackNavigator();
const Drawer = createDrawerNavigator();

/**
 * Android draws the app edge to edge, so without this every screen's last
 * row and bottom button sat under the system navigation bar. Padding the
 * scene once here keeps all drawer screens clear of it; the strip it leaves
 * is the page colour every screen already uses. A screen with its own
 * bottom dock (the worker's slide-to-finish) handles the inset itself.
 */
function useDrawerScreenOptions() {
  const insets = useSafeAreaInsets();
  return {
    headerShown: false,
    drawerActiveTintColor: colors.primary,
    drawerType: 'front' as const,
    sceneStyle: { paddingBottom: insets.bottom, backgroundColor: colors.bg },
  };
}

// The worker home owns its bottom inset (its docked slide) and, like the
// client home, is white top to bottom.
const ownsBottomInset = { sceneStyle: { backgroundColor: soft.page } };

function WorkerDrawer() {
  const drawerScreenOptions = useDrawerScreenOptions();
  return (
    <Drawer.Navigator screenOptions={drawerScreenOptions} drawerContent={(p) => <AppDrawerContent {...p} />}>
      <Drawer.Screen name="Current Car" component={WorkerHome} options={ownsBottomInset} />
      <Drawer.Screen name="My Account" component={AccountScreen} />
      <Drawer.Screen name="My Points" component={WorkerPointsScreen} />
      <Drawer.Screen name="Leaderboard" component={LeaderboardScreen} />
      <Drawer.Screen name="Branch QR" component={BranchQrScreen} />
      <Drawer.Screen name="Report a problem" component={ReportIssueScreen} />
      <Drawer.Screen name="Profile" component={ProfileScreen} />
    </Drawer.Navigator>
  );
}

function ManagerDrawer() {
  const drawerScreenOptions = useDrawerScreenOptions();
  return (
    <Drawer.Navigator screenOptions={drawerScreenOptions} drawerContent={(p) => <AppDrawerContent {...p} />}>
      <Drawer.Screen name="Home" component={ManagerDashboardScreen} />
      <Drawer.Screen name="Cash Handover" component={CashHandoverScreen} />
      <Drawer.Screen name="Daily Report" component={DailyReportScreen} />
      <Drawer.Screen name="Performance" component={WorkersReportScreen} />
      <Drawer.Screen name="Cash Variance" component={VarianceReportScreen} />
      <Drawer.Screen name="Stale Alerts" component={StaleReportScreen} />
      <Drawer.Screen name="Exceptions" component={ExceptionsReportScreen} />
      <Drawer.Screen name="Staff" component={StaffScreen} />
      <Drawer.Screen name="Catalogue" component={OrgCatalogueScreen} />
      <Drawer.Screen name="Prices" component={OrgPricesScreen} />
      <Drawer.Screen name="Branch QR" component={BranchQrScreen} />
      <Drawer.Screen name="Report a problem" component={ReportIssueScreen} />
      <Drawer.Screen name="Profile" component={ProfileScreen} />
    </Drawer.Navigator>
  );
}

function OrgadminDrawer() {
  const drawerScreenOptions = useDrawerScreenOptions();
  return (
    <Drawer.Navigator screenOptions={drawerScreenOptions} drawerContent={(p) => <AppDrawerContent {...p} />}>
      <Drawer.Screen name="Home" component={OrgDashboardScreen} />
      <Drawer.Screen name="Live Jobs" component={LiveJobsScreen} />
      <Drawer.Screen name="Cash" component={OrgCashScreen} />
      <Drawer.Screen name="Reports" component={OrgReportsScreen} />
      <Drawer.Screen name="Branches" component={OrgBranchesScreen} />
      <Drawer.Screen name="Staff" component={StaffScreen} />
      <Drawer.Screen name="Catalogue" component={OrgCatalogueScreen} />
      <Drawer.Screen name="Prices" component={OrgPricesScreen} />
      <Drawer.Screen name="Points Settings" component={PointsSettingsScreen} />
      <Drawer.Screen name="Customers" component={CustomersScreen} />
      <Drawer.Screen name="Performance" component={WorkersReportScreen} />
      <Drawer.Screen name="Cash Variance" component={VarianceReportScreen} />
      <Drawer.Screen name="Stale Alerts" component={StaleReportScreen} />
      <Drawer.Screen name="Exceptions" component={ExceptionsReportScreen} />
      {/* Reached from Home's bell and "See all alerts" — see HIDDEN_ROUTES. */}
      <Drawer.Screen name="Alerts" component={OrgAlertsScreen} />
      <Drawer.Screen name="Branch QR" component={BranchQrScreen} />
      <Drawer.Screen name="Report a problem" component={ReportIssueScreen} />
      <Drawer.Screen name="Profile" component={ProfileScreen} />
    </Drawer.Navigator>
  );
}

function SysadminDrawer() {
  const drawerScreenOptions = useDrawerScreenOptions();
  return (
    <Drawer.Navigator screenOptions={drawerScreenOptions} drawerContent={(p) => <AppDrawerContent {...p} />}>
      <Drawer.Screen name="Overview" component={PlatformOverviewScreen} />
      <Drawer.Screen name="Organizations" component={OrganizationsScreen} />
      <Drawer.Screen name="Billing" component={BillingScreen} />
      <Drawer.Screen name="Platform Admins" component={PlatformAdminsScreen} />
      <Drawer.Screen name="Report a problem" component={ReportIssueScreen} />
      <Drawer.Screen name="Profile" component={ProfileScreen} />
      {/* Reached by tapping an org, not from the menu — see HIDDEN_ROUTES. */}
      <Drawer.Screen name="Org Detail" component={OrgDetailScreen} />
    </Drawer.Navigator>
  );
}

function ClientDrawer() {
  const drawerScreenOptions = useDrawerScreenOptions();
  return (
    <Drawer.Navigator screenOptions={drawerScreenOptions} drawerContent={(p) => <AppDrawerContent {...p} />}>
      {/* Every role's first page is its Home — the page the header's back
          arrow and Android's back button return to. */}
      {/* White under the phone's bottom bar too, matching the white Home. */}
      <Drawer.Screen
        name="Home"
        component={ClientHome}
        options={{ sceneStyle: { ...drawerScreenOptions.sceneStyle, backgroundColor: soft.page } }}
      />
      <Drawer.Screen name="History" component={HistoryScreen} options={{ drawerLabel: 'My washes' }} />
      {/* Balance, redeem, and the history behind the balance on one page —
          it used to be two (Loyalty and Points History). */}
      <Drawer.Screen name="Points" component={LoyaltyScreen} />
      <Drawer.Screen name="Report a problem" component={ReportIssueScreen} />
      <Drawer.Screen name="Profile" component={ProfileScreen} />
    </Drawer.Navigator>
  );
}

// Minimum time the branded splash stays up, so it reads as a deliberate
// screen rather than a flicker. It also waits for session restore.
const BRAND_SPLASH_MIN_MS = 1600;

/**
 * Two splashes that read as one.
 *
 * Android's splash is drawn by the OS before any JavaScript, and can only be
 * a solid colour plus one centred icon. It uses the design's navy so it
 * blends into `BrandSplash` — the full Figma splash (gradient, lockup,
 * "Product of era92") — which takes over as soon as the native one is
 * dismissed. The navigator renders underneath it, so when BrandSplash fades
 * out there is a real screen behind it, never a blank frame. It stays only
 * until session restore has settled and the minimum time has passed.
 */
function Root() {
  const { loading } = useAuth();
  const [minElapsed, setMinElapsed] = React.useState(false);
  const [brandMounted, setBrandMounted] = React.useState(true);

  // Hand over from the native splash straight away: BrandSplash is already
  // painted underneath it, so there is nothing to wait for.
  React.useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    const t = setTimeout(() => setMinElapsed(true), BRAND_SPLASH_MIN_MS);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <RootNavigator />
      {brandMounted ? (
        <BrandSplash visible={loading || !minElapsed} onHidden={() => setBrandMounted(false)} />
      ) : null}
    </View>
  );
}

function RootNavigator() {
  const { actor, loading } = useAuth();
  // Registers this device's push token once an actor is known. The server
  // has always sent a real push on "car ready" and similar events — this is
  // what actually delivers it, by giving it a token to send to.
  usePushNotifications(actor?.id);

  // Session restore is still in flight — nothing can be routed yet. The
  // splash is covering this, so it only has to hold the frame, not fill it.
  if (loading) {
    return <View style={{ flex: 1, backgroundColor: colors.gradientSplash[1] }} />;
  }

  if (!actor) {
    return (
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
      </Stack.Navigator>
    );
  }

  // Route by role — a real, persistent sidebar shell per role
  const role = actor.role || actor.type;
  const roleDrawers: Record<string, React.ComponentType<any>> = {
    worker: WorkerDrawer,
    manager: ManagerDrawer,
    orgadmin: OrgadminDrawer,
    sysadmin: SysadminDrawer,
    platform: SysadminDrawer,
    client: ClientDrawer,
  };

  // The platform console stays on the website — the store app shows a
  // "use the web console" page instead (store review + exposure, see
  // UseWebConsoleScreen).
  if (Platform.OS !== 'web') {
    roleDrawers.sysadmin = UseWebConsoleScreen;
    roleDrawers.platform = UseWebConsoleScreen;
  }

  const RoleDrawer = roleDrawers[role] || ClientDrawer;

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="App" component={RoleDrawer} />
      {/* A client at the bay without the app: the worker fills in the same
          booking form the customers use (BookWashScreen, walkIn mode). */}
      {role === 'worker' && (
        <Stack.Screen name="BookWash" component={BookWashScreen} options={{ presentation: 'fullScreenModal' }} />
      )}
      {role === 'client' && (
        <>
          {/* Scanning the branch's wall QR — matches ScannerSheet's own
              full-bleed dark UI, so it isn't boxed into a smaller card. */}
          <Stack.Screen name="BranchScan" component={BranchScanScreen} options={{ presentation: 'fullScreenModal' }} />
          {/* A full-screen multi-field form, not a light sheet. */}
          <Stack.Screen name="BookWash" component={BookWashScreen} options={{ presentation: 'fullScreenModal' }} />
          {/* No separate progress screen — the 3-stage tracker lives on
              ClientHome itself now, so booking pops straight back there. */}
          <Stack.Screen name="PaymentMethod" component={PaymentMethodScreen} options={{ presentation: 'modal' }} />
          {/* Right after Pay with MTN/Airtel: waits for the phone approval, then goes to the receipt. */}
          <Stack.Screen name="CompletePayment" component={CompletePaymentScreen} />
          {/* Matches PaymentReceipt's own internal full-screen Modal. */}
          <Stack.Screen name="PaymentSuccess" component={PaymentSuccessScreen} options={{ presentation: 'fullScreenModal' }} />
        </>
      )}
    </Stack.Navigator>
  );
}

/**
 * Prompts once a background OTA update has finished downloading. Lives
 * inside all the providers so it can raise the same alert used everywhere
 * else, and so a reload here also re-runs AuthProvider's boot check.
 */
function OtaUpdatePrompt() {
  const { ready, apply } = useOtaUpdate();
  const alert = useAppAlert();
  const [asked, setAsked] = React.useState(false);

  React.useEffect(() => {
    if (!ready || asked) return;
    setAsked(true);
    alert(
      'Update ready',
      'A new version has downloaded. Restart now to use it, or keep going and it applies next time you open the app.',
      [
        { text: 'Later', style: 'cancel' },
        { text: 'Restart now', onPress: apply },
      ]
    );
  }, [ready, asked, alert, apply]);

  return null;
}

export default function App() {
  // The native splash is already held by preventAutoHideAsync() above, so
  // there is nothing extra to gate here — returning null for these few
  // frames just leaves the native splash up a moment longer, rather than
  // letting text flash in the system font and re-flow once the real faces
  // arrive.
  const [fontsLoaded] = useFonts({
    Poppins_900Black_Italic,
    PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold,
  });
  if (!fontsLoaded) return null;

  // SafeAreaProvider must sit above everything: React Navigation reads its
  // context, and without it insets resolve to zero or get applied twice.
  return (
    <SafeAreaProvider>
      {/* Every screen now opens on a white or light header, so the clock and
          battery icons are dark. The dark screens (splash, QR scanner) set
          their own light bar while they are up. */}
      <StatusBar style="dark" />
      <ErrorBoundary>
        <AppAlertProvider>
          <AuthProvider>
            <NavigationContainer>
              <Root />
            </NavigationContainer>
            <OtaUpdatePrompt />
          </AuthProvider>
        </AppAlertProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
