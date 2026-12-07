// =====================================================================
// HomeDrive — app entry: providers, login gate, navigation, notifications
// =====================================================================
import React, { useEffect, useRef } from 'react';
import { View, Text, Pressable, LogBox } from 'react-native';
import { NavigationContainer, DefaultTheme, DarkTheme, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import { useFonts } from 'expo-font';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { NotoNastaliqUrdu_400Regular, NotoNastaliqUrdu_700Bold } from '@expo-google-fonts/noto-nastaliq-urdu';

import { FIREBASE_NOT_CONFIGURED } from './src/firebase';
import { usePrefs, useTheme } from './src/theme';
import { useT } from './src/i18n';
import { useSession, startSession, registerPush, updateState, openStore, isAdminEmail } from './src/services';
import { UiHost, OfflineBanner, Loading, Txt, Btn, Icon, Screen, Gap } from './src/components';

import {
  LanguageScreen,
  IntroScreen,
  LoginScreen,
  SignupScreen,
  ForgotScreen,
  VerifyEmailScreen,
  CompleteProfileScreen,
  BlockedScreen,
} from './src/screens/AuthScreens';
import { MapPickerScreen } from './src/screens/MapPicker';
import { ClientHomeScreen, CreateJobScreen, FavoritesScreen, AddressesScreen } from './src/screens/ClientScreens';
import {
  WorkerHomeScreen,
  VerificationScreen,
  EarningsScreen,
  SubscriptionScreen,
  WorkerProfileScreen,
  WorkerJobWatcher,
} from './src/screens/WorkerScreens';
import { JobScreen, MyJobsScreen, ChatScreen, PaymentScreen, RateScreen } from './src/screens/JobScreens';
import {
  AccountScreen,
  EditProfileScreen,
  AppearanceScreen,
  EmergencyContactsScreen,
  ChangePasswordScreen,
  HelpScreen,
  TicketsScreen,
  TicketScreen,
  InboxScreen,
  DeleteAccountScreen,
  BlockedUsersScreen,
} from './src/screens/SettingsScreens';
import {
  AdminRequestsScreen,
  AdminMapScreen,
  AdminUsersScreen,
  AdminUserScreen,
  AdminJobsScreen,
  AdminJobScreen,
  AdminMoneyScreen,
  AdminSettingsScreen,
  AdminBroadcastScreen,
  AdminTicketScreen,
  AdminMoreScreen,
} from './src/screens/AdminScreens';

LogBox.ignoreLogs(['AsyncStorage has been extracted', 'Setting a timer']);
SplashScreen.preventAutoHideAsync().catch(() => {});

export const navRef = createNavigationContainerRef();
const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

// Foreground notification behaviour. New-job alerts are handled by the
// in-app loud alarm (WorkerJobWatcher), so the system sound is skipped there.
Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    const isJob = n?.request?.content?.data?.type === 'new_job';
    return { shouldShowBanner: !isJob, shouldShowList: true, shouldPlaySound: !isJob, shouldSetBadge: false };
  },
});

// ---------------------------------------------------------------------
// Error boundary: a crash in one screen never closes the whole app
// ---------------------------------------------------------------------
class Boundary extends React.Component {
  constructor(p) {
    super(p);
    this.state = { err: null };
  }
  static getDerivedStateFromError(err) {
    return { err };
  }
  componentDidCatch(err, info) {
    if (__DEV__) console.warn('Screen error', err, info?.componentStack);
  }
  render() {
    if (!this.state.err) return this.props.children;
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, backgroundColor: '#F5F7FA' }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: '#0F172A', marginBottom: 8 }}>Something went wrong</Text>
        <Text style={{ fontSize: 14, color: '#475569', textAlign: 'center', marginBottom: 20 }}>Please try again.</Text>
        <Pressable onPress={() => this.setState({ err: null })} style={{ backgroundColor: '#0E7C7B', paddingHorizontal: 24, paddingVertical: 12, borderRadius: 12 }}>
          <Text style={{ color: '#fff', fontWeight: '700' }}>Retry</Text>
        </Pressable>
      </View>
    );
  }
}

// ---------------------------------------------------------------------
// Simple full-screen states
// ---------------------------------------------------------------------
function SetupScreen() {
  return (
    <Screen>
      <Gap h={60} />
      <Icon name="cog-outline" size={64} color="#0E7C7B" style={{ alignSelf: 'center' }} />
      <Gap h={16} />
      <Txt size="xl" bold center>
        Setup needed
      </Txt>
      <Gap h={8} />
      <Txt sub center>
        Add your Firebase keys in src/config.js, then rebuild the app.
      </Txt>
    </Screen>
  );
}

function MaintenanceScreen() {
  const { t, pick } = useT();
  const msg = useSession((s) => s.settings.maintenanceMessage);
  return (
    <Screen>
      <Gap h={80} />
      <Icon name="tools" size={64} color="#D97706" style={{ alignSelf: 'center' }} />
      <Gap h={16} />
      <Txt size="xl" bold center>
        {t('Under maintenance')}
      </Txt>
      <Gap h={8} />
      <Txt sub center>
        {msg ? pick(msg) : t('We will be back shortly.')}
      </Txt>
    </Screen>
  );
}

function ForceUpdateScreen() {
  const { t, pick } = useT();
  const msg = useSession((s) => s.settings.updateMessage);
  return (
    <Screen>
      <Gap h={80} />
      <Icon name="cellphone-arrow-down" size={64} color="#0E7C7B" style={{ alignSelf: 'center' }} />
      <Gap h={16} />
      <Txt size="xl" bold center>
        {t('Update required')}
      </Txt>
      <Gap h={8} />
      <Txt sub center>
        {msg ? pick(msg) : t('A new version of HomeDrive is available.')}
      </Txt>
      <Gap h={24} />
      <Btn title={t('Update now')} icon="google-play" onPress={openStore} />
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Tabs per role
// ---------------------------------------------------------------------
function useTabOptions() {
  const th = useTheme();
  const { t } = useT();
  return (icons) =>
    ({ route }) => ({
      headerShown: false,
      tabBarActiveTintColor: th.colors.primary,
      tabBarInactiveTintColor: th.colors.muted,
      tabBarStyle: { backgroundColor: th.colors.card, borderTopColor: th.colors.border, height: 64, paddingBottom: 8, paddingTop: 6 },
      tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      tabBarLabel: t(icons[route.name][1]),
      tabBarIcon: ({ color, focused }) => <MaterialCommunityIcons name={focused ? icons[route.name][0] : `${icons[route.name][0]}-outline`} size={24} color={color} />,
    });
}

const CLIENT_TABS = { CHome: ['home', 'Home'], CJobs: ['clipboard-text', 'My jobs'], CInbox: ['bell', 'Inbox'], CAccount: ['account-circle', 'Account'] };
function ClientTabs() {
  const opts = useTabOptions();
  return (
    <Tab.Navigator screenOptions={opts(CLIENT_TABS)}>
      <Tab.Screen name="CHome" component={ClientHomeScreen} />
      <Tab.Screen name="CJobs" component={MyJobsScreen} />
      <Tab.Screen name="CInbox" component={InboxScreen} />
      <Tab.Screen name="CAccount" component={AccountScreen} />
    </Tab.Navigator>
  );
}

const WORKER_TABS = { WHome: ['briefcase', 'Jobs'], WJobs: ['clipboard-text', 'My jobs'], WEarnings: ['wallet', 'Earnings'], WAccount: ['account-circle', 'Account'] };
function WorkerTabs() {
  const opts = useTabOptions();
  return (
    <Tab.Navigator screenOptions={opts(WORKER_TABS)}>
      <Tab.Screen name="WHome" component={WorkerHomeScreen} />
      <Tab.Screen name="WJobs" component={MyJobsScreen} />
      <Tab.Screen name="WEarnings" component={EarningsScreen} />
      <Tab.Screen name="WAccount" component={AccountScreen} />
    </Tab.Navigator>
  );
}

const ADMIN_TABS = { ARequests: ['inbox-full', 'Requests'], AMap: ['map', 'Live map'], AUsers: ['account-group', 'Users'], AMoney: ['cash-multiple', 'Money'], AMore: ['cog', 'Settings'] };
function AdminTabs() {
  const opts = useTabOptions();
  return (
    <Tab.Navigator screenOptions={opts(ADMIN_TABS)}>
      <Tab.Screen name="ARequests" component={AdminRequestsScreen} />
      <Tab.Screen name="AMap" component={AdminMapScreen} />
      <Tab.Screen name="AUsers" component={AdminUsersScreen} />
      <Tab.Screen name="AMoney" component={AdminMoneyScreen} />
      <Tab.Screen name="AMore" component={AdminMoreScreen} />
    </Tab.Navigator>
  );
}

// Screens available to every logged-in role
function sharedScreens() {
  return [
    <Stack.Screen key="Job" name="Job" component={JobScreen} />,
    <Stack.Screen key="Chat" name="Chat" component={ChatScreen} />,
    <Stack.Screen key="Payment" name="Payment" component={PaymentScreen} />,
    <Stack.Screen key="Rate" name="Rate" component={RateScreen} />,
    <Stack.Screen key="MapPicker" name="MapPicker" component={MapPickerScreen} />,
    <Stack.Screen key="WorkerProfile" name="WorkerProfile" component={WorkerProfileScreen} />,
    <Stack.Screen key="EditProfile" name="EditProfile" component={EditProfileScreen} />,
    <Stack.Screen key="Appearance" name="Appearance" component={AppearanceScreen} />,
    <Stack.Screen key="EmergencyContacts" name="EmergencyContacts" component={EmergencyContactsScreen} />,
    <Stack.Screen key="ChangePassword" name="ChangePassword" component={ChangePasswordScreen} />,
    <Stack.Screen key="Help" name="Help" component={HelpScreen} />,
    <Stack.Screen key="Tickets" name="Tickets" component={TicketsScreen} />,
    <Stack.Screen key="Ticket" name="Ticket" component={TicketScreen} />,
    <Stack.Screen key="Inbox" name="Inbox" component={InboxScreen} />,
    <Stack.Screen key="DeleteAccount" name="DeleteAccount" component={DeleteAccountScreen} />,
    <Stack.Screen key="BlockedUsers" name="BlockedUsers" component={BlockedUsersScreen} />,
  ];
}

// ---------------------------------------------------------------------
// Root navigator: decides what the user sees
// ---------------------------------------------------------------------
function RootNavigator() {
  const prefs = usePrefs();
  const ready = useSession((s) => s.ready);
  const authUser = useSession((s) => s.authUser);
  const emailVerified = useSession((s) => s.emailVerified);
  const me = useSession((s) => s.me);
  const settings = useSession((s) => s.settings);
  const settingsLoaded = useSession((s) => s.settingsLoaded);

  if (!ready || !prefs.loaded) return <Loading />;

  const role = me?.role;
  const isAdmin = role === 'admin' && isAdminEmail(authUser?.email);
  if (settingsLoaded && updateState(settings) === 'force' && !isAdmin) return <ForceUpdateScreen />;
  if (settingsLoaded && settings.maintenance && !isAdmin) return <MaintenanceScreen />;

  const screenOpts = { headerShown: false, animation: 'slide_from_right' };

  if (!authUser) {
    return (
      <Stack.Navigator screenOptions={screenOpts}>
        {!prefs.langChosen ? <Stack.Screen name="Language" component={LanguageScreen} /> : null}
        {!prefs.introSeen ? <Stack.Screen name="Intro" component={IntroScreen} /> : null}
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Signup" component={SignupScreen} />
        <Stack.Screen name="Forgot" component={ForgotScreen} />
      </Stack.Navigator>
    );
  }
  if (!emailVerified) {
    return (
      <Stack.Navigator screenOptions={screenOpts}>
        <Stack.Screen name="VerifyEmail" component={VerifyEmailScreen} />
      </Stack.Navigator>
    );
  }
  if (!me) {
    return (
      <Stack.Navigator screenOptions={screenOpts}>
        <Stack.Screen name="CompleteProfile" component={CompleteProfileScreen} />
      </Stack.Navigator>
    );
  }
  if (me.status && me.status !== 'active') {
    return (
      <Stack.Navigator screenOptions={screenOpts}>
        <Stack.Screen name="Blocked" component={BlockedScreen} />
      </Stack.Navigator>
    );
  }
  if (isAdmin) {
    return (
      <Stack.Navigator screenOptions={screenOpts}>
        <Stack.Screen name="AdminTabs" component={AdminTabs} />
        <Stack.Screen name="AdminUser" component={AdminUserScreen} />
        <Stack.Screen name="AdminJobs" component={AdminJobsScreen} />
        <Stack.Screen name="AdminJob" component={AdminJobScreen} />
        <Stack.Screen name="AdminSettings" component={AdminSettingsScreen} />
        <Stack.Screen name="AdminBroadcast" component={AdminBroadcastScreen} />
        <Stack.Screen name="AdminTicket" component={AdminTicketScreen} />
        {sharedScreens()}
      </Stack.Navigator>
    );
  }
  if (role === 'worker') {
    return (
      <Stack.Navigator screenOptions={screenOpts}>
        <Stack.Screen name="WorkerTabs" component={WorkerTabs} />
        <Stack.Screen name="Verification" component={VerificationScreen} />
        <Stack.Screen name="Subscription" component={SubscriptionScreen} />
        {sharedScreens()}
      </Stack.Navigator>
    );
  }
  return (
    <Stack.Navigator screenOptions={screenOpts}>
      <Stack.Screen name="ClientTabs" component={ClientTabs} />
      <Stack.Screen name="CreateJob" component={CreateJobScreen} />
      <Stack.Screen name="Favorites" component={FavoritesScreen} />
      <Stack.Screen name="Addresses" component={AddressesScreen} />
      {sharedScreens()}
    </Stack.Navigator>
  );
}

// ---------------------------------------------------------------------
// Background helpers: push registration + tapping a notification
// ---------------------------------------------------------------------
function SessionEffects() {
  const uid = useSession((s) => s.authUser?.uid);
  const verified = useSession((s) => s.emailVerified);
  const hasMe = useSession((s) => !!s.me);
  const role = useSession((s) => s.me?.role);
  const lastHandled = useRef(null);

  useEffect(() => {
    if (uid && verified && hasMe) registerPush();
  }, [uid, verified, hasMe]);

  useEffect(() => {
    const open = (resp) => {
      const id = resp?.notification?.request?.identifier;
      if (!id || lastHandled.current === id) return;
      lastHandled.current = id;
      const data = resp?.notification?.request?.content?.data || {};
      const go = () => {
        if (!navRef.isReady()) return setTimeout(go, 300);
        if (data.jobId) navRef.navigate('Job', { id: data.jobId, tab: data.tab });
        else if (data.screen === 'AdminRequests' && role === 'admin') navRef.navigate('AdminTabs', { screen: 'ARequests' });
      };
      go();
    };
    const sub = Notifications.addNotificationResponseReceivedListener(open);
    const last = Notifications.getLastNotificationResponse?.();
    if (last) open(last);
    return () => sub.remove();
  }, [role]);
  return null;
}

function ThemedApp() {
  const th = useTheme();
  const role = useSession((s) => s.me?.role);
  const status = useSession((s) => s.me?.status);
  const navTheme = {
    ...(th.dark ? DarkTheme : DefaultTheme),
    colors: {
      ...(th.dark ? DarkTheme.colors : DefaultTheme.colors),
      primary: th.colors.primary,
      background: th.colors.bg,
      card: th.colors.card,
      text: th.colors.text,
      border: th.colors.border,
    },
  };
  return (
    <NavigationContainer ref={navRef} theme={navTheme}>
      <Boundary>
        <RootNavigator />
      </Boundary>
      {role === 'worker' && status === 'active' ? <WorkerJobWatcher navRef={navRef} /> : null}
      <SessionEffects />
      <OfflineBanner />
      <UiHost />
    </NavigationContainer>
  );
}

export default function App() {
  const loadPrefs = usePrefs((s) => s.load);
  const prefsLoaded = usePrefs((s) => s.loaded);
  const ready = useSession((s) => s.ready);
  const [fontsLoaded, fontError] = useFonts({
    Urdu: NotoNastaliqUrdu_400Regular,
    UrduBold: NotoNastaliqUrdu_700Bold,
    ...MaterialCommunityIcons.font,
  });

  useEffect(() => {
    loadPrefs();
    const stop = startSession();
    return stop;
  }, [loadPrefs]);

  const appReady = (fontsLoaded || !!fontError) && prefsLoaded && (ready || FIREBASE_NOT_CONFIGURED);
  useEffect(() => {
    if (appReady) SplashScreen.hideAsync().catch(() => {});
  }, [appReady]);

  if (!appReady) return null;
  return (
    <SafeAreaProvider>
      <Boundary>{FIREBASE_NOT_CONFIGURED ? <SetupScreen /> : <ThemedApp />}</Boundary>
    </SafeAreaProvider>
  );
}