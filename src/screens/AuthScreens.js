// =====================================================================
// Language, intro, login, signup, forgot password, email verification,
// complete profile and blocked-account screens.
// =====================================================================
import React, { useEffect, useRef, useState } from 'react';
import { View, FlatList, Pressable, useWindowDimensions, Linking, Image } from 'react-native';
import { useTheme, usePrefs } from '../theme';
import { useT, LANGS } from '../i18n';
import { APP } from '../config';
import { auth } from '../firebase';
import {
  useSession,
  signUp,
  logIn,
  logOut,
  resetPassword,
  resendVerification,
  refreshEmailVerified,
  createAccountDocs,
  friendlyError,
  isEmail,
  isAdminEmail,
} from '../services';
import { Screen, Txt, Btn, Input, Checkbox, Card, Row, Gap, Icon, toast, Banner } from '../components';

// ---------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------
function Logo({ size = 84 }) {
  const th = useTheme();
  return (
    <View style={{ alignItems: 'center' }}>
      <View
        style={{
          width: size,
          height: size,
          borderRadius: size * 0.28,
          backgroundColor: th.colors.primary,
          alignItems: 'center',
          justifyContent: 'center',
          elevation: 4,
          shadowColor: th.colors.primary,
          shadowOpacity: 0.3,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
        }}
      >
        <Image source={require('../../assets/splash-icon.png')} style={{ width: size * 0.78, height: size * 0.78 }} resizeMode="contain" />
      </View>
    </View>
  );
}

function LangToggle() {
  const th = useTheme();
  const lang = usePrefs((s) => s.lang);
  const setPref = usePrefs((s) => s.setPref);
  return (
    <Pressable
      onPress={() => setPref({ lang: lang === 'ur' ? 'en' : 'ur' })}
      hitSlop={10}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 20, backgroundColor: th.colors.card2, alignSelf: 'flex-end' }}
    >
      <Icon name="translate" size={16} color={th.colors.primary} />
      <Txt size="s" semi color={th.colors.primary}>
        {lang === 'ur' ? 'English' : 'اردو'}
      </Txt>
    </Pressable>
  );
}

// ---------------------------------------------------------------------
// Language (first launch)
// ---------------------------------------------------------------------
export function LanguageScreen() {
  const th = useTheme();
  const setPref = usePrefs((s) => s.setPref);
  const [sel, setSel] = useState(usePrefs.getState().lang || 'en');
  return (
    <Screen>
      <Gap h={50} />
      <Logo />
      <Gap h={20} />
      <Txt size="xxl" bold center>
        HomeDrive
      </Txt>
      <Gap h={4} />
      <Txt sub center>
        Choose your language • اپنی زبان منتخب کریں
      </Txt>
      <Gap h={36} />
      {LANGS.map((l) => {
        const on = sel === l.id;
        return (
          <Pressable
            key={l.id}
            onPress={() => {
              setSel(l.id);
              setPref({ lang: l.id });
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              padding: 18,
              borderRadius: th.radius.l,
              marginBottom: 12,
              borderWidth: 2,
              borderColor: on ? th.colors.primary : th.colors.border,
              backgroundColor: on ? th.colors.primarySoft : th.colors.card,
            }}
          >
            <Icon name={on ? 'radiobox-marked' : 'radiobox-blank'} size={24} color={on ? th.colors.primary : th.colors.muted} />
            <Txt size="l" bold style={{ flex: 1 }}>
              {l.name}
            </Txt>
          </Pressable>
        );
      })}
      <Gap h={20} />
      <Btn title={sel === 'ur' ? 'جاری رکھیں' : 'Continue'} onPress={() => setPref({ lang: sel, langChosen: true })} />
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Intro slides
// ---------------------------------------------------------------------
const SLIDES = [
  { icon: 'hand-coin-outline', title: 'Name your price', text: 'Post what you need with photos and offer your own price.' },
  { icon: 'account-check-outline', title: 'Choose the best offer', text: 'Verified workers near you send offers. Compare rating, distance and price.' },
  { icon: 'shield-check-outline', title: 'Safe and tracked', text: 'Live tracking, in-app chat, SOS and guarantee on every job.' },
];

export function IntroScreen() {
  const th = useTheme();
  const { t } = useT();
  const { width } = useWindowDimensions();
  const setPref = usePrefs((s) => s.setPref);
  const [i, setI] = useState(0);
  const list = useRef(null);
  const finish = () => setPref({ introSeen: true });
  const next = () => {
    if (i >= SLIDES.length - 1) return finish();
    list.current?.scrollToIndex({ index: i + 1, animated: true });
    setI(i + 1);
  };
  return (
    <Screen scroll={false} padded={false}>
      <Row between style={{ padding: 16 }}>
        <LangToggle />
        <Txt semi color={th.colors.primary} onPress={finish}>
          {t('Skip')}
        </Txt>
      </Row>
      <FlatList
        ref={list}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.title}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        renderItem={({ item }) => (
          <View style={{ width, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
            <View style={{ width: 180, height: 180, borderRadius: 90, backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 36 }}>
              <Icon name={item.icon} size={92} color={th.colors.primary} />
            </View>
            <Txt size="xxl" bold center>
              {t(item.title)}
            </Txt>
            <Gap h={12} />
            <Txt sub center size="l">
              {t(item.text)}
            </Txt>
          </View>
        )}
      />
      <View style={{ padding: 24 }}>
        <Row style={{ justifyContent: 'center', marginBottom: 24 }} gap={8}>
          {SLIDES.map((_, k) => (
            <View key={k} style={{ width: k === i ? 26 : 8, height: 8, borderRadius: 4, backgroundColor: k === i ? th.colors.primary : th.colors.border }} />
          ))}
        </Row>
        <Btn title={i === SLIDES.length - 1 ? t('Get started') : t('Next')} onPress={next} />
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Login
// ---------------------------------------------------------------------
export function LoginScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [err, setErr] = useState({});
  const pwRef = useRef(null);
  const submit = async () => {
    const e = {};
    if (!isEmail(email)) e.email = 'Enter a valid email';
    if (!pw) e.pw = 'Required';
    setErr(e);
    if (Object.keys(e).length) return;
    try {
      await logIn(email, pw);
    } catch (x) {
      toast(friendlyError(x), 'error');
    }
  };
  return (
    <Screen>
      <LangToggle />
      <Gap h={24} />
      <Logo />
      <Gap h={18} />
      <Txt size="xxl" bold center>
        {t('Welcome back')}
      </Txt>
      <Txt sub center>
        {t('Log in to continue')}
      </Txt>
      <Gap h={28} />
      <Input
        label={t('Email')}
        value={email}
        onChangeText={setEmail}
        icon="email-outline"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        error={err.email}
        returnKeyType="next"
        onSubmitEditing={() => pwRef.current?.focus()}
      />
      <Input ref={pwRef} label={t('Password')} value={pw} onChangeText={setPw} icon="lock-outline" secure autoCapitalize="none" error={err.pw} returnKeyType="done" onSubmitEditing={submit} />
      <Txt semi color={th.colors.primary} style={{ alignSelf: 'flex-end', marginBottom: 20 }} onPress={() => navigation.navigate('Forgot', { email })}>
        {t('Forgot password?')}
      </Txt>
      <Btn title={t('Log in')} onPress={submit} icon="login" />
      <Gap h={22} />
      <Row style={{ justifyContent: 'center' }} gap={6}>
        <Txt sub>{t("Don't have an account?")}</Txt>
        <Txt bold color={th.colors.primary} onPress={() => navigation.navigate('Signup')}>
          {t('Sign up')}
        </Txt>
      </Row>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Signup
// ---------------------------------------------------------------------
function RoleCard({ icon, title, text, selected, onPress }) {
  const th = useTheme();
  return (
    <Pressable
      onPress={onPress}
      style={{
        flex: 1,
        padding: 14,
        borderRadius: th.radius.l,
        borderWidth: 2,
        borderColor: selected ? th.colors.primary : th.colors.border,
        backgroundColor: selected ? th.colors.primarySoft : th.colors.card,
        alignItems: 'center',
        gap: 6,
      }}
    >
      <Icon name={icon} size={34} color={selected ? th.colors.primary : th.colors.sub} />
      <Txt bold center>
        {title}
      </Txt>
      {text ? (
        <Txt size="xs" sub center>
          {text}
        </Txt>
      ) : null}
    </Pressable>
  );
}

function ConsentText() {
  const th = useTheme();
  const { t } = useT();
  return (
    <View>
      <Txt size="s">{t('I agree to the Terms and Privacy Policy, and I understand that HomeDrive may review chats for safety and dispute resolution.')}</Txt>
      <Row gap={14} style={{ marginTop: 4 }}>
        <Txt size="s" bold color={th.colors.primary} onPress={() => Linking.openURL(APP.termsUrl)}>
          {t('Terms')}
        </Txt>
        <Txt size="s" bold color={th.colors.primary} onPress={() => Linking.openURL(APP.privacyUrl)}>
          {t('Privacy Policy')}
        </Txt>
      </Row>
    </View>
  );
}

export function SignupScreen({ navigation }) {
  const th = useTheme();
  const { t, lang } = useT();
  const [role, setRole] = useState('client');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const [agree, setAgree] = useState(false);
  const [err, setErr] = useState({});
  const adminEmail = isAdminEmail(email);
  const submit = async () => {
    const e = {};
    if (!name.trim()) e.name = 'Enter your name';
    if (!isEmail(email)) e.email = 'Enter a valid email';
    if (pw.length < 8) e.pw = 'Password must be at least 8 characters';
    if (pw !== pw2) e.pw2 = 'Passwords do not match';
    setErr(e);
    if (Object.keys(e).length) return;
    if (!agree) return toast('Please accept the terms to continue', 'error');
    try {
      await signUp({ email, password: pw, name, role, lang });
    } catch (x) {
      toast(friendlyError(x), 'error');
    }
  };
  return (
    <Screen>
      <Row between>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <Icon name="arrow-left" size={26} color={th.colors.text} />
        </Pressable>
        <LangToggle />
      </Row>
      <Gap h={10} />
      <Txt size="xxl" bold>
        {t('Create account')}
      </Txt>
      <Gap h={4} />
      <Banner icon="gift-outline" color={th.colors.success} text={t('Signup is free. No registration fee for clients or workers.')} />
      <Gap h={18} />
      {!adminEmail ? (
        <Row gap={12}>
          <RoleCard icon="home-account" title={t('I need a service')} selected={role === 'client'} onPress={() => setRole('client')} />
          <RoleCard icon="account-hard-hat" title={t('I am a worker')} selected={role === 'worker'} onPress={() => setRole('worker')} />
        </Row>
      ) : (
        <Banner icon="shield-crown-outline" text={t('Admin')} />
      )}
      <Gap h={18} />
      <Input label={t('Full name')} value={name} onChangeText={setName} icon="account-outline" autoCapitalize="words" error={err.name} maxLength={60} />
      <Input label={t('Email')} value={email} onChangeText={setEmail} icon="email-outline" keyboardType="email-address" autoCapitalize="none" autoComplete="email" error={err.email} />
      <Input label={t('Password')} value={pw} onChangeText={setPw} icon="lock-outline" secure autoCapitalize="none" error={err.pw} hint={t('Password must be at least 8 characters')} />
      <Input label={t('Confirm password')} value={pw2} onChangeText={setPw2} icon="lock-check-outline" secure autoCapitalize="none" error={err.pw2} />
      <Checkbox checked={agree} onChange={setAgree}>
        <ConsentText />
      </Checkbox>
      <Gap h={18} />
      <Btn title={t('Sign up')} onPress={submit} icon="account-plus" disabled={!agree} />
      <Gap h={20} />
      <Row style={{ justifyContent: 'center' }} gap={6}>
        <Txt sub>{t('Already have an account?')}</Txt>
        <Txt bold color={th.colors.primary} onPress={() => navigation.navigate('Login')}>
          {t('Log in')}
        </Txt>
      </Row>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Forgot password
// ---------------------------------------------------------------------
export function ForgotScreen({ navigation, route }) {
  const th = useTheme();
  const { t } = useT();
  const [email, setEmail] = useState(route?.params?.email || '');
  const [sent, setSent] = useState(false);
  const submit = async () => {
    if (!isEmail(email)) return toast('Enter a valid email', 'error');
    try {
      await resetPassword(email);
      setSent(true);
    } catch (x) {
      // Never reveal whether an email exists; show the same success message.
      if (String(x?.code || '').includes('user-not-found')) setSent(true);
      else toast(friendlyError(x), 'error');
    }
  };
  return (
    <Screen>
      <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
        <Icon name="arrow-left" size={26} color={th.colors.text} />
      </Pressable>
      <Gap h={30} />
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="lock-reset" size={48} color={th.colors.primary} />
        </View>
      </View>
      <Gap h={18} />
      <Txt size="xxl" bold center>
        {t('Reset password')}
      </Txt>
      <Gap h={6} />
      <Txt sub center>
        {t('Enter your account email. We will send a reset link.')}
      </Txt>
      <Gap h={26} />
      {sent ? (
        <>
          <Banner icon="email-check-outline" color={th.colors.success} text={t('Reset link sent. Check your inbox and spam folder.')} />
          <Gap h={20} />
          <Btn title={t('Log in')} onPress={() => navigation.navigate('Login')} />
        </>
      ) : (
        <>
          <Input label={t('Email')} value={email} onChangeText={setEmail} icon="email-outline" keyboardType="email-address" autoCapitalize="none" />
          <Btn title={t('Send reset link')} onPress={submit} icon="send" />
        </>
      )}
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Email verification
// ---------------------------------------------------------------------
export function VerifyEmailScreen() {
  const th = useTheme();
  const { t } = useT();
  const email = useSession((s) => s.authUser?.email);
  const [cool, setCool] = useState(0);
  useEffect(() => {
    // Quietly check every 6 s so the app moves on as soon as the link is opened
    const id = setInterval(() => {
      refreshEmailVerified().catch(() => {});
    }, 6000);
    return () => clearInterval(id);
  }, []);
  useEffect(() => {
    if (cool <= 0) return;
    const id = setTimeout(() => setCool((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cool]);
  const check = async () => {
    try {
      const ok = await refreshEmailVerified();
      if (!ok) toast('Email not verified yet. Please open the link in your inbox.', 'error');
    } catch (x) {
      toast(friendlyError(x), 'error');
    }
  };
  const resend = async () => {
    try {
      await resendVerification();
      setCool(60);
      toast('Verification email sent. Check your inbox and spam folder.', 'success');
    } catch (x) {
      toast(friendlyError(x), 'error');
    }
  };
  return (
    <Screen>
      <LangToggle />
      <Gap h={40} />
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 110, height: 110, borderRadius: 55, backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="email-fast-outline" size={56} color={th.colors.primary} />
        </View>
      </View>
      <Gap h={22} />
      <Txt size="xxl" bold center>
        {t('Verify your email')}
      </Txt>
      <Gap h={10} />
      <Txt sub center>
        {t('We sent a verification link to {email}. Open it, then tap the button below.', { email: email || '' })}
      </Txt>
      <Gap h={30} />
      <Btn title={t('I have verified')} onPress={check} icon="check-circle-outline" />
      <Gap h={10} />
      <Btn title={cool > 0 ? `${t('Resend email')} (${cool})` : t('Resend email')} variant="secondary" disabled={cool > 0} onPress={resend} icon="email-sync-outline" />
      <Gap h={10} />
      <Btn title={t('Use a different email')} variant="ghost" onPress={logOut} />
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Complete profile (only if account documents are missing)
// ---------------------------------------------------------------------
export function CompleteProfileScreen() {
  const { t, lang } = useT();
  const user = auth.currentUser;
  const admin = isAdminEmail(user?.email);
  const [role, setRole] = useState('client');
  const [name, setName] = useState(user?.displayName || '');
  const [agree, setAgree] = useState(false);
  const save = async () => {
    if (!name.trim()) return toast('Enter your name', 'error');
    if (!agree) return toast('Please accept the terms to continue', 'error');
    try {
      await createAccountDocs(user, { name, role, lang });
    } catch (x) {
      toast(friendlyError(x), 'error');
    }
  };
  return (
    <Screen>
      <LangToggle />
      <Gap h={24} />
      <Txt size="xxl" bold>
        {t('Create account')}
      </Txt>
      <Txt sub>{user?.email}</Txt>
      <Gap h={20} />
      {!admin ? (
        <Row gap={12}>
          <RoleCard icon="home-account" title={t('I need a service')} selected={role === 'client'} onPress={() => setRole('client')} />
          <RoleCard icon="account-hard-hat" title={t('I am a worker')} selected={role === 'worker'} onPress={() => setRole('worker')} />
        </Row>
      ) : null}
      <Gap h={18} />
      <Input label={t('Full name')} value={name} onChangeText={setName} icon="account-outline" autoCapitalize="words" maxLength={60} />
      <Checkbox checked={agree} onChange={setAgree}>
        <ConsentText />
      </Checkbox>
      <Gap h={18} />
      <Btn title={t('Continue')} onPress={save} disabled={!agree} />
      <Gap h={10} />
      <Btn title={t('Log out')} variant="ghost" onPress={logOut} />
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Blocked / deleted account
// ---------------------------------------------------------------------
export function BlockedScreen() {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const deleted = me?.status === 'deleted';
  return (
    <Screen>
      <Gap h={80} />
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 110, height: 110, borderRadius: 55, backgroundColor: `${th.colors.danger}18`, alignItems: 'center', justifyContent: 'center' }}>
          <Icon name={deleted ? 'account-remove-outline' : 'account-cancel-outline'} size={56} color={th.colors.danger} />
        </View>
      </View>
      <Gap h={20} />
      <Txt size="xl" bold center>
        {t(deleted ? 'This account was deleted.' : 'Your account is blocked. Contact support.')}
      </Txt>
      {me?.statusReason ? (
        <Txt sub center style={{ marginTop: 8 }}>
          {me.statusReason}
        </Txt>
      ) : null}
      <Gap h={28} />
      {!deleted ? (
        <Btn title={t('Contact support')} icon="email-outline" variant="secondary" onPress={() => Linking.openURL(`mailto:${APP.supportEmail}?subject=HomeDrive%20account%20${encodeURIComponent(me?.email || '')}`)} />
      ) : null}
      <Gap h={10} />
      <Btn title={t('Log out')} onPress={logOut} icon="logout" />
      <Card style={{ marginTop: 30 }} elevated={false}>
        <Txt size="xs" muted center>
          {APP.supportEmail}
        </Txt>
      </Card>
    </Screen>
  );
}