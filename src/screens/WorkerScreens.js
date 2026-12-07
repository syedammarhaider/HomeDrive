// =====================================================================
// Worker: home (online + nearby jobs), loud new-job alert, ID
// verification, earnings, subscription and public worker profile.
// =====================================================================
import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { View, Pressable, AppState, Linking, FlatList, Switch } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '../theme';
import { useT } from '../i18n';
import {
  useSession,
  workerAccess,
  setWorkerOnline,
  setWorkerBusy,
  updateWorkerPosition,
  getPreciseLocation,
  watchPosition,
  subscribeOpenJobsNear,
  subscribeMyJobs,
  subscribeMyPayments,
  submitVerification,
  submitSubscriptionPayment,
  payWithGateway,
  subscribeProfile,
  subscribeGallery,
  addGalleryPhoto,
  removeGalleryPhoto,
  subscribeReviews,
  toggleFavorite,
  toggleBlock,
  reportUser,
  updateMe,
  thumbFromBase64,
  pickImage,
  findCategory,
  findSub,
  money,
  fmtDate,
  fmtCountdown,
  timeAgo,
  avgRating,
  badgesFor,
  normalizeTid,
  friendlyError,
  DAY,
} from '../services';
import {
  Screen,
  Header,
  Txt,
  Btn,
  Input,
  Card,
  Row,
  Gap,
  Icon,
  IconBtn,
  Chip,
  Avatar,
  Tag,
  Banner,
  Empty,
  SectionTitle,
  StatusPill,
  Stars,
  RatingBadge,
  ImageSlot,
  B64Image,
  ImageViewer,
  KV,
  Divider,
  Segmented,
  SkeletonList,
  toast,
  confirm,
  prompt,
  choose,
  useNow,
  startAlarm,
  stopAlarm,
} from '../components';

// ---------------------------------------------------------------------
// Shared: subscription / trial / commission status line
// ---------------------------------------------------------------------
export function useWorkerAccess() {
  const me = useSession((s) => s.me);
  const settings = useSession((s) => s.settings);
  const nowT = useNow(60000);
  return useMemo(() => workerAccess(me, settings, nowT), [me, settings, nowT]);
}

function AccessCard({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const settings = useSession((s) => s.settings);
  const acc = useWorkerAccess();

  if (!acc.verified) {
    const pending = me?.verification === 'pending';
    const rejected = me?.verification === 'rejected';
    return (
      <Card onPress={() => navigation.navigate('Verification')} style={{ borderWidth: 1.5, borderColor: pending ? th.colors.warning : th.colors.danger }}>
        <Row gap={12}>
          <Icon name={pending ? 'timer-sand' : 'card-account-details-outline'} size={30} color={pending ? th.colors.warning : th.colors.danger} />
          <View style={{ flex: 1 }}>
            <Txt bold>{t(pending ? 'Under review' : rejected ? 'Rejected' : 'Verify your identity')}</Txt>
            <Txt size="s" sub>
              {rejected && me?.verifyNote ? me.verifyNote : t('You can send offers after your ID is approved.')}
            </Txt>
          </View>
          {!pending ? <Icon name="chevron-right" size={22} color={th.colors.muted} /> : null}
        </Row>
      </Card>
    );
  }

  let title;
  let sub;
  let color = th.colors.success;
  let icon = 'check-decagram';
  if (acc.subActive) {
    title = t('Subscription');
    sub = t('Active until {date}', { date: fmtDate(me.subUntil) });
  } else if (acc.trialActive) {
    title = t('Free trial');
    sub =
      me?.trialKind === 'orders'
        ? t('{n} free orders left', { n: me.trialOrdersLeft })
        : t('Trial ends {date}', { date: fmtDate(me.trialEndsAt) });
    icon = 'gift-outline';
  } else if (settings.subscriptionOn && !settings.commissionOn) {
    title = t('Buy subscription');
    sub = `Rs ${money(settings.subscriptionPrice)} / ${settings.subscriptionDays} d`;
    color = th.colors.danger;
    icon = 'alert-circle-outline';
  } else if (settings.commissionOn) {
    title = `${t('Commission')}: ${acc.pct}%`;
    sub = settings.subscriptionOn ? `${t('Buy subscription')}: 0% ${t('Commission')}` : '';
    color = th.colors.info;
    icon = 'percent-outline';
  } else {
    title = t('Verified');
    sub = '';
  }
  const canBuy = settings.subscriptionOn;
  return (
    <Card onPress={canBuy ? () => navigation.navigate('Subscription') : undefined}>
      <Row gap={12}>
        <Icon name={icon} size={30} color={color} />
        <View style={{ flex: 1 }}>
          <Txt bold>{title}</Txt>
          {sub ? (
            <Txt size="s" sub>
              {sub}
            </Txt>
          ) : null}
        </View>
        {canBuy ? <Icon name="chevron-right" size={22} color={th.colors.muted} /> : null}
      </Row>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Worker home
// ---------------------------------------------------------------------
export function WorkerHomeScreen({ navigation }) {
  const th = useTheme();
  const { t, pick, row } = useT();
  const me = useSession((s) => s.me);
  const profile = useSession((s) => s.profile);
  const settings = useSession((s) => s.settings);
  const acc = useWorkerAccess();
  const [jobs, setJobs] = useState(null);
  const [busyToggle, setBusyToggle] = useState(false);
  const nowT = useNow(1000, !!profile?.online);
  const cat = findCategory(settings, profile?.cat);

  // Keep my position fresh while online and this screen is open
  useFocusEffect(
    useCallback(() => {
      if (!profile?.online) return undefined;
      let sub;
      let alive = true;
      watchPosition((p) => updateWorkerPosition(p), { distance: 100, interval: 60000 }).then((s) => {
        if (alive) sub = s;
        else s?.remove();
      });
      return () => {
        alive = false;
        sub?.remove();
      };
    }, [profile?.online]),
  );

  // Nearby open jobs
  useEffect(() => {
    if (!profile?.online || !profile?.cat || !Number.isFinite(profile?.lat)) {
      setJobs(null);
      return undefined;
    }
    return subscribeOpenJobsNear({ cat: profile.cat, lat: profile.lat, lng: profile.lng, radiusKm: profile.radiusKm || settings.searchRadiusKm }, setJobs);
  }, [profile?.online, profile?.cat, profile?.gh5, profile?.radiusKm, settings.searchRadiusKm]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggleOnline = async (v) => {
    if (v && !acc.verified) return navigation.navigate('Verification');
    if (v && !profile?.cat) return navigation.navigate('Verification');
    setBusyToggle(true);
    try {
      if (v) {
        const p = await getPreciseLocation();
        await setWorkerOnline(true, p);
        await updateWorkerPosition(p, true);
      } else {
        await setWorkerOnline(false);
      }
    } catch (e) {
      if (e?.code === 'location-denied') {
        const go = await confirm('Permission needed', 'HomeDrive uses your location to set your job address and show nearby workers.', { okText: 'Open settings' });
        if (go) Linking.openSettings();
      } else toast(friendlyError(e), 'error');
    } finally {
      setBusyToggle(false);
    }
  };

  const visible = (jobs || []).filter((j) => j.expiresAt > nowT && j.clientId !== me?.id && !(me?.blocked || []).includes(j.clientId));

  return (
    <Screen edges={['top']}>
      <Row between>
        <Row gap={10} style={{ flex: 1 }}>
          <Avatar base64={profile?.photo} name={me?.name} size={46} />
          <View style={{ flex: 1 }}>
            <Txt size="l" bold numberOfLines={1}>
              {me?.name}
            </Txt>
            <Row gap={6}>
              <RatingBadge profile={profile} />
              {cat ? (
                <Txt size="xs" sub>
                  • {pick(cat)}
                </Txt>
              ) : null}
            </Row>
          </View>
        </Row>
        <IconBtn name="bell-outline" onPress={() => navigation.navigate('Inbox')} label={t('Inbox')} />
      </Row>

      <Gap h={16} />
      <Card style={{ backgroundColor: profile?.online ? th.colors.success : th.colors.card2 }}>
        <Row between>
          <View style={{ flex: 1 }}>
            <Txt size="xl" bold color={profile?.online ? '#fff' : th.colors.text}>
              {t(profile?.online ? (profile?.busy ? 'Busy' : 'Online') : 'Offline')}
            </Txt>
            <Txt size="s" color={profile?.online ? '#ffffffd0' : th.colors.sub}>
              {profile?.online ? `${t('Work area radius (km)')}: ${profile?.radiusKm || settings.searchRadiusKm}` : t('Go online to receive jobs')}
            </Txt>
          </View>
          <Switch
            value={!!profile?.online}
            onValueChange={toggleOnline}
            disabled={busyToggle}
            trackColor={{ true: '#ffffff80', false: th.colors.border }}
            thumbColor={profile?.online ? '#fff' : th.colors.muted}
            style={{ transform: [{ scale: 1.3 }] }}
          />
        </Row>
        {profile?.online ? (
          <Row style={{ marginTop: 12 }} gap={10}>
            <Chip small label={t('Busy')} icon="coffee-outline" selected={!!profile?.busy} color="#0F172A" onPress={() => setWorkerBusy(!profile?.busy)} />
          </Row>
        ) : null}
      </Card>

      <Gap h={12} />
      <AccessCard navigation={navigation} />

      <SectionTitle right={visible.length ? <Tag label={String(visible.length)} /> : null}>{t('New job nearby')}</SectionTitle>
      {!profile?.online ? (
        <Empty icon="power-plug-off-outline" title={t('Offline')} text={t('Go online to receive jobs')} />
      ) : jobs === null ? (
        <SkeletonList n={2} />
      ) : !visible.length ? (
        <Empty icon="radar" title={t('No jobs right now')} text={t('Keep volume up and turn off battery saver for HomeDrive so you never miss a job.')} />
      ) : (
        visible.map((j) => <OpenJobCard key={j.id} job={j} nowT={nowT} onPress={() => navigation.navigate('Job', { id: j.id })} />)
      )}

      <Gap h={16} />
      <Card elevated={false} style={{ backgroundColor: th.colors.card2 }}>
        <Row gap={10} style={{ flexDirection: row }}>
          <Icon name="volume-high" size={22} color={th.colors.primary} />
          <Txt size="s" style={{ flex: 1 }}>
            {t('Keep volume up and turn off battery saver for HomeDrive so you never miss a job.')}
          </Txt>
        </Row>
        <Gap h={10} />
        <Row gap={10}>
          <View style={{ flex: 1 }}>
            <Btn
              small
              variant="secondary"
              icon="bell-ring-outline"
              title={t('Test alert sound')}
              onPress={async () => {
                await startAlarm();
                setTimeout(stopAlarm, 4000);
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <Btn small variant="outline" icon="battery-heart-outline" title={t('Open settings')} onPress={() => Linking.openSettings()} />
          </View>
        </Row>
      </Card>
    </Screen>
  );
}

function OpenJobCard({ job, nowT, onPress }) {
  const th = useTheme();
  const { t, pick } = useT();
  const settings = useSession((s) => s.settings);
  const cat = findCategory(settings, job.cat);
  const sub = findSub(settings, job.cat, job.sub);
  const left = job.expiresAt - nowT;
  return (
    <Card onPress={onPress} style={{ marginBottom: 12, borderWidth: 1, borderColor: th.colors.primarySoft }}>
      <Row between>
        <Row gap={10} style={{ flex: 1 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={cat?.icon || 'tools'} size={24} color={th.colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt bold numberOfLines={1}>
              {pick(sub) || pick(cat)}
            </Txt>
            <Txt size="xs" sub>
              {timeAgo(job.createdAt, nowT, t)} • {job.distKm != null ? `${job.distKm.toFixed(1)} ${t('km')}` : ''}
            </Txt>
          </View>
        </Row>
        <View style={{ alignItems: 'flex-end' }}>
          <Txt size="l" bold color={th.colors.primary}>
            Rs {money(job.offer)}
          </Txt>
          <Txt size="xs" color={left < 60000 ? th.colors.danger : th.colors.sub}>
            ⏱ {fmtCountdown(left)}
          </Txt>
        </View>
      </Row>
      {job.desc ? (
        <Txt size="s" sub numberOfLines={2} style={{ marginTop: 8 }}>
          {job.desc}
        </Txt>
      ) : null}
      <Row gap={8} style={{ marginTop: 8 }} wrap>
        {job.mediaCount ? <Tag icon="image-outline" label={String(job.mediaCount)} /> : null}
        {job.hasVoice ? <Tag icon="microphone" label="Voice" /> : null}
        {job.scheduledAt ? <Tag icon="calendar-clock" label={fmtDate(job.scheduledAt, true)} color={th.colors.warning} /> : <Tag icon="lightning-bolt" label={t('Now')} color={th.colors.danger} />}
      </Row>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Global watcher: loud alarm + full-screen card for every new job
// (mounted once in App.js for workers)
// ---------------------------------------------------------------------
const seenJobs = new Set();

export function WorkerJobWatcher({ navRef }) {
  const th = useTheme();
  const { t, pick } = useT();
  const me = useSession((s) => s.me);
  const profile = useSession((s) => s.profile);
  const settings = useSession((s) => s.settings);
  const acc = workerAccess(me, settings);
  const [alertJob, setAlertJob] = useState(null);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const nowT = useNow(1000, !!alertJob);
  const listening = !!profile?.online && !profile?.busy && acc.canOffer && !!profile?.cat && Number.isFinite(profile?.lat) && appActive;

  useEffect(() => {
    const s = AppState.addEventListener('change', (st) => setAppActive(st === 'active'));
    return () => s.remove();
  }, []);

  const currentId = useRef(null);
  useEffect(() => {
    currentId.current = alertJob?.id || null;
  }, [alertJob]);

  useEffect(() => {
    if (!listening) {
      stopAlarm();
      setAlertJob(null);
      return undefined;
    }
    return subscribeOpenJobsNear({ cat: profile.cat, lat: profile.lat, lng: profile.lng, radiusKm: profile.radiusKm || settings.searchRadiusKm }, (list) => {
      const fresh = list.filter((j) => !seenJobs.has(j.id) && j.clientId !== me?.id && !(me?.blocked || []).includes(j.clientId));
      list.forEach((j) => seenJobs.add(j.id));
      if (fresh.length) {
        setAlertJob(fresh[0]);
        startAlarm();
        return;
      }
      // The job on screen was taken / cancelled / expired -> stop
      if (currentId.current && !list.find((j) => j.id === currentId.current)) {
        stopAlarm();
        setAlertJob(null);
      }
    });
  }, [listening, profile?.cat, profile?.gh5, profile?.radiusKm]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (alertJob && alertJob.expiresAt <= nowT) {
      stopAlarm();
      setAlertJob(null);
    }
  }, [alertJob, nowT]);

  useEffect(() => () => stopAlarm(), []);

  if (!alertJob) return null;
  const cat = findCategory(settings, alertJob.cat);
  const sub = findSub(settings, alertJob.cat, alertJob.sub);
  const close = () => {
    stopAlarm();
    setAlertJob(null);
  };
  const open = () => {
    const id = alertJob.id;
    close();
    if (navRef?.isReady()) navRef.navigate('Job', { id });
  };
  return (
    <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: th.colors.overlay, justifyContent: 'center', padding: 20, zIndex: 9000 }}>
      <View style={{ backgroundColor: th.colors.card, borderRadius: 28, padding: 22, alignItems: 'center' }}>
        <View style={{ width: 86, height: 86, borderRadius: 43, backgroundColor: th.colors.primary, alignItems: 'center', justifyContent: 'center', marginTop: -64, borderWidth: 6, borderColor: th.colors.card }}>
          <Icon name="bell-ring" size={42} color="#fff" />
        </View>
        <Gap h={10} />
        <Txt size="xxl" bold center>
          {t('New job!')}
        </Txt>
        <Txt size="l" semi center>
          {pick(sub) || pick(cat)}
        </Txt>
        <Gap h={8} />
        <Txt size="hero" bold color={th.colors.primary} center>
          Rs {money(alertJob.offer)}
        </Txt>
        <Gap h={6} />
        <Row gap={12} style={{ justifyContent: 'center' }}>
          {alertJob.distKm != null ? <Tag icon="map-marker-distance" label={`${alertJob.distKm.toFixed(1)} ${t('km')}`} /> : null}
          <Tag icon="timer-outline" label={fmtCountdown(alertJob.expiresAt - nowT)} color={th.colors.danger} />
        </Row>
        {alertJob.address ? (
          <Txt size="s" sub center numberOfLines={2} style={{ marginTop: 10 }}>
            {alertJob.address}
          </Txt>
        ) : null}
        <Gap h={18} />
        <View style={{ alignSelf: 'stretch', gap: 10 }}>
          <Btn title={t('View')} icon="eye-outline" onPress={open} />
          <Btn title={t('Skip')} variant="ghost" onPress={close} />
        </View>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------
// ID verification + work details
// ---------------------------------------------------------------------
export function VerificationScreen({ navigation }) {
  const th = useTheme();
  const { t, pick } = useT();
  const me = useSession((s) => s.me);
  const profile = useSession((s) => s.profile);
  const settings = useSession((s) => s.settings);
  const [cat, setCat] = useState(profile?.cat || '');
  const [experience, setExperience] = useState(String(profile?.experience || ''));
  const [radius, setRadius] = useState(profile?.radiusKm || 10);
  const [method, setMethod] = useState(me?.payoutMethod || 'Easypaisa');
  const [payout, setPayout] = useState(me?.payoutNumber || me?.phone || '');
  const [front, setFront] = useState(null);
  const [back, setBack] = useState(null);
  const [selfie, setSelfie] = useState(null);
  const status = me?.verification;

  if (status === 'approved' || status === 'pending') {
    const ok = status === 'approved';
    return (
      <Screen padded={false}>
        <Header title={t('Verification')} onBack={() => navigation.goBack()} />
        <View style={{ padding: 16 }}>
          <Empty
            icon={ok ? 'check-decagram' : 'timer-sand'}
            title={t(ok ? 'Verified' : 'Under review')}
            text={ok ? '' : t('You can send offers after your ID is approved.')}
          />
          {ok ? (
            <WorkDetailsEditor />
          ) : null}
        </View>
      </Screen>
    );
  }

  const submit = async () => {
    if (!cat) return toast('Choose a service', 'error');
    if (!front || !back || !selfie) return toast('Required', 'error');
    try {
      await submitVerification({ front, back, selfie, cat, experience, radiusKm: radius, payoutNumber: payout, payoutMethod: method });
      // Selfie thumbnail becomes the profile photo
      thumbFromBase64(selfie, 200)
        .then((photo) => updateMe({ photo }))
        .catch(() => {});
      toast('Submit for review', 'success');
      navigation.goBack();
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  return (
    <Screen
      padded={false}
      footer={
        <View style={{ padding: 16, borderTopWidth: 0.5, borderColor: th.colors.border, backgroundColor: th.colors.card }}>
          <Btn title={t('Submit for review')} icon="shield-check-outline" onPress={submit} />
        </View>
      }
    >
      <Header title={t('Verify your identity')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        {status === 'rejected' ? <Banner icon="alert-circle-outline" color={th.colors.danger} text={`${t('Rejected')}: ${me?.verifyNote || ''}`} /> : null}
        <SectionTitle>{t('Choose a service')}</SectionTitle>
        <Row wrap gap={8}>
          {(settings.categories || [])
            .filter((c) => c.active !== false)
            .map((c) => (
              <Chip key={c.id} icon={c.icon} label={pick(c)} selected={cat === c.id} onPress={() => setCat(c.id)} />
            ))}
        </Row>
        <Gap h={14} />
        <Input label={t('Experience (years)')} value={experience} onChangeText={setExperience} keyboardType="number-pad" icon="briefcase-clock-outline" maxLength={2} />
        <Txt size="s" semi sub style={{ marginBottom: 8 }}>
          {t('Work area radius (km)')}
        </Txt>
        <Row wrap gap={8}>
          {[3, 5, 10, 15, 20, 30].map((r) => (
            <Chip key={r} small label={`${r} ${t('km')}`} selected={radius === r} onPress={() => setRadius(r)} />
          ))}
        </Row>

        <SectionTitle>{t('Payout wallet number')}</SectionTitle>
        <Row gap={8}>
          {(settings.payTo?.methods || ['Easypaisa', 'JazzCash']).map((m) => (
            <Chip key={m} label={m} selected={method === m} onPress={() => setMethod(m)} />
          ))}
        </Row>
        <Gap h={10} />
        <Input value={payout} onChangeText={setPayout} placeholder="03XXXXXXXXX" keyboardType="phone-pad" icon="wallet-outline" maxLength={14} />

        <SectionTitle>{t('Verification')}</SectionTitle>
        <Row gap={10}>
          <ImageSlot value={front} onChange={setFront} label="CNIC front" />
          <ImageSlot value={back} onChange={setBack} label="CNIC back" />
        </Row>
        <Gap h={10} />
        <ImageSlot value={selfie} onChange={setSelfie} label="Selfie" icon="account-box-outline" />
        <Gap h={10} />
        <Txt size="xs" muted>
          {t('Your ID photos are visible only to HomeDrive admin for verification.')}
        </Txt>
        <Gap h={20} />
      </View>
    </Screen>
  );
}

// Approved workers can still change category, radius and payout number
function WorkDetailsEditor() {
  const { t, pick } = useT();
  const me = useSession((s) => s.me);
  const profile = useSession((s) => s.profile);
  const settings = useSession((s) => s.settings);
  const [radius, setRadius] = useState(profile?.radiusKm || 10);
  const [payout, setPayout] = useState(me?.payoutNumber || '');
  const [method, setMethod] = useState(me?.payoutMethod || 'Easypaisa');
  const [bio, setBio] = useState(profile?.bio || '');
  const cat = findCategory(settings, profile?.cat);
  const save = async () => {
    try {
      await updateMe({ radiusKm: radius, payoutNumber: payout, payoutMethod: method, bio: String(bio).slice(0, 300) });
      toast('Saved', 'success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };
  return (
    <Card>
      <KV k={t('Choose a service')} v={pick(cat)} bold />
      <Divider />
      <Txt size="s" semi sub style={{ marginVertical: 8 }}>
        {t('Work area radius (km)')}
      </Txt>
      <Row wrap gap={8}>
        {[3, 5, 10, 15, 20, 30].map((r) => (
          <Chip key={r} small label={`${r} ${t('km')}`} selected={radius === r} onPress={() => setRadius(r)} />
        ))}
      </Row>
      <Gap h={12} />
      <Row gap={8}>
        {(settings.payTo?.methods || ['Easypaisa', 'JazzCash']).map((m) => (
          <Chip key={m} small label={m} selected={method === m} onPress={() => setMethod(m)} />
        ))}
      </Row>
      <Gap h={10} />
      <Input label={t('Payout wallet number')} value={payout} onChangeText={setPayout} keyboardType="phone-pad" maxLength={14} />
      <Input label={t('About me')} value={bio} onChangeText={setBio} multiline maxLength={300} />
      <Btn title={t('Save')} onPress={save} />
    </Card>
  );
}

// ---------------------------------------------------------------------
// Earnings
// ---------------------------------------------------------------------
export function EarningsScreen({ navigation }) {
  const th = useTheme();
  const { t, pick } = useT();
  const me = useSession((s) => s.me);
  const settings = useSession((s) => s.settings);
  const [jobs, setJobs] = useState(null);
  const [period, setPeriod] = useState('week');
  const [max, setMax] = useState(100);

  useFocusEffect(
    useCallback(() => {
      if (!me?.id) return undefined;
      return subscribeMyJobs('worker', me.id, max, setJobs);
    }, [me?.id, max]),
  );

  const from = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    if (period === 'today') return d.getTime();
    if (period === 'week') return d.getTime() - 6 * DAY;
    if (period === 'month') return d.getTime() - 29 * DAY;
    return 0;
  }, [period]);

  const done = (jobs || []).filter((j) => j.status === 'completed' && (j.completedAt || j.updatedAt || 0) >= from);
  const sum = (arr, f) => arr.reduce((a, j) => a + (Number(f(j)) || 0), 0);
  const earned = sum(done.filter((j) => j.pay?.status === 'paid'), (j) => j.workerShare);
  const commission = sum(done.filter((j) => j.pay?.status === 'paid'), (j) => j.commission);
  const pendingPayout = sum((jobs || []).filter((j) => j.payout?.status === 'pending'), (j) => j.workerShare);
  const paidOut = sum(done.filter((j) => j.payout?.status === 'paid'), (j) => j.workerShare);
  const awaitingClient = done.filter((j) => j.pay?.status !== 'paid').length;

  return (
    <Screen edges={['top']}>
      <Txt size="xxl" bold>
        {t('Earnings')}
      </Txt>
      <Gap h={12} />
      <Segmented
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'today', label: t('Today') },
          { value: 'week', label: t('This week') },
          { value: 'month', label: t('This month') },
          { value: 'all', label: t('All') },
        ]}
      />
      <Gap h={14} />
      <Card style={{ backgroundColor: th.colors.primary }}>
        <Txt color="#ffffffcc" size="s">
          {t('Your share')}
        </Txt>
        <Txt size="hero" bold color="#fff">
          Rs {money(earned)}
        </Txt>
        <Txt color="#ffffffcc" size="s">
          {done.length} {t('jobs done')}
        </Txt>
      </Card>
      <Gap h={12} />
      <Row gap={12}>
        <Card style={{ flex: 1 }}>
          <Txt size="xs" sub>
            {t('Payout pending')}
          </Txt>
          <Txt size="l" bold color={th.colors.warning}>
            Rs {money(pendingPayout)}
          </Txt>
        </Card>
        <Card style={{ flex: 1 }}>
          <Txt size="xs" sub>
            {t('Paid out')}
          </Txt>
          <Txt size="l" bold color={th.colors.success}>
            Rs {money(paidOut)}
          </Txt>
        </Card>
      </Row>
      <Gap h={12} />
      <Card>
        <KV k={t('Commission')} v={`Rs ${money(commission)}`} />
        <KV k={t('Payment pending')} v={String(awaitingClient)} />
        <KV k={t('Payout wallet number')} v={`${me?.payoutMethod || ''} ${me?.payoutNumber || '—'}`} />
      </Card>
      {settings.subscriptionOn ? (
        <>
          <Gap h={12} />
          <Btn variant="secondary" icon="crown-outline" title={t('Subscription')} onPress={() => navigation.navigate('Subscription')} />
        </>
      ) : null}

      <SectionTitle>{t('Jobs')}</SectionTitle>
      {jobs === null ? (
        <SkeletonList n={3} />
      ) : !done.length ? (
        <Empty icon="cash-remove" />
      ) : (
        done.map((j) => {
          const sub = findSub(settings, j.cat, j.sub);
          const cat = findCategory(settings, j.cat);
          return (
            <Card key={j.id} onPress={() => navigation.navigate('Job', { id: j.id })} style={{ marginBottom: 10 }}>
              <Row between>
                <View style={{ flex: 1 }}>
                  <Txt semi numberOfLines={1}>
                    {pick(sub) || pick(cat)}
                  </Txt>
                  <Txt size="xs" sub>
                    {fmtDate(j.completedAt || j.updatedAt, true)}
                  </Txt>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 4 }}>
                  <Txt bold>Rs {money(j.pay?.status === 'paid' ? j.workerShare : j.price)}</Txt>
                  <StatusPill
                    status={j.payout?.status === 'paid' ? 'paid' : j.pay?.status === 'paid' ? 'pending' : 'open'}
                    label={j.payout?.status === 'paid' ? 'Paid out' : j.pay?.status === 'paid' ? 'Payout pending' : 'Payment pending'}
                  />
                </View>
              </Row>
            </Card>
          );
        })
      )}
      {(jobs || []).length >= max ? <Btn variant="ghost" title={t('Load more')} onPress={() => setMax(max + 100)} /> : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Subscription purchase (manual verify; demo gateway until real one)
// ---------------------------------------------------------------------
export function SubscriptionScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const settings = useSession((s) => s.settings);
  const acc = useWorkerAccess();
  const [months, setMonths] = useState(1);
  const [method, setMethod] = useState((settings.payTo?.methods || ['Easypaisa'])[0]);
  const [tid, setTid] = useState('');
  const [shot, setShot] = useState(null);
  const [history, setHistory] = useState([]);
  const amount = settings.subscriptionPrice * months;

  useEffect(() => (me?.id ? subscribeMyPayments(me.id, setHistory) : undefined), [me?.id]);
  const subs = history.filter((p) => p.kind === 'subscription');
  const hasPending = subs.some((p) => p.status === 'pending');

  const submit = async () => {
    if (normalizeTid(tid).length < 6) return toast('Enter transaction ID', 'error');
    try {
      await submitSubscriptionPayment({ method, tid, shot, months });
      setTid('');
      setShot(null);
      toast('Payment submitted. Admin will verify shortly.', 'success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };
  const demo = async () => {
    try {
      await payWithGateway({ kind: 'subscription', months });
      toast('Payment submitted. Admin will verify shortly.', 'success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  return (
    <Screen padded={false}>
      <Header title={t('Subscription')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        <Card style={{ backgroundColor: acc.subActive ? th.colors.success : th.colors.card2 }}>
          <Row gap={12}>
            <Icon name="crown" size={34} color={acc.subActive ? '#fff' : th.colors.warning} />
            <View style={{ flex: 1 }}>
              <Txt bold size="l" color={acc.subActive ? '#fff' : th.colors.text}>
                {acc.subActive ? t('Active until {date}', { date: fmtDate(me.subUntil) }) : acc.trialActive ? t('Free trial') : t('Buy subscription')}
              </Txt>
              <Txt size="s" color={acc.subActive ? '#ffffffd0' : th.colors.sub}>
                Rs {money(settings.subscriptionPrice)} / {settings.subscriptionDays} d
                {settings.commissionOn ? ` • 0% ${t('Commission')}` : ''}
              </Txt>
            </View>
          </Row>
        </Card>

        {!settings.subscriptionOn ? (
          <Empty icon="check-circle-outline" title={t('Subscription is not required right now.')} />
        ) : (
          <>
            <SectionTitle>{acc.subActive ? t('Renew') : t('Buy subscription')}</SectionTitle>
            <Row gap={8}>
              {[1, 3, 6].map((m) => (
                <Chip key={m} label={`${m * settings.subscriptionDays} d`} selected={months === m} onPress={() => setMonths(m)} />
              ))}
            </Row>
            <Gap h={12} />
            <PayToCard amount={amount} method={method} setMethod={setMethod} />
            <Gap h={12} />
            <Input label={t('Transaction ID')} value={tid} onChangeText={setTid} placeholder={t('Enter transaction ID')} autoCapitalize="characters" icon="pound" maxLength={30} />
            <ImageSlot value={shot} onChange={setShot} label="Payment screenshot" icon="image-plus" camera={false} />
            <Gap h={14} />
            <Btn title={`${t('I have paid')} • Rs ${money(amount)}`} icon="check-circle-outline" onPress={submit} disabled={hasPending} />
            {settings.demoGatewayOn ? (
              <>
                <Gap h={8} />
                <Btn title={t('Pay online (demo)')} variant="outline" icon="credit-card-outline" onPress={demo} disabled={hasPending} />
              </>
            ) : null}
            {hasPending ? (
              <>
                <Gap h={10} />
                <Banner icon="timer-sand" color={th.colors.warning} text={t('Payment submitted. Admin will verify shortly.')} />
              </>
            ) : null}
          </>
        )}

        {subs.length ? (
          <>
            <SectionTitle>{t('Payment')}</SectionTitle>
            {subs.map((p) => (
              <Card key={p.id} style={{ marginBottom: 8 }}>
                <Row between>
                  <View>
                    <Txt semi>Rs {money(p.amount)}</Txt>
                    <Txt size="xs" sub>
                      {p.method} • {p.tid} • {fmtDate(p.createdAt, true)}
                    </Txt>
                    {p.note ? (
                      <Txt size="xs" color={th.colors.danger}>
                        {p.note}
                      </Txt>
                    ) : null}
                  </View>
                  <StatusPill status={p.status} />
                </Row>
              </Card>
            ))}
          </>
        ) : null}
        <Gap h={20} />
      </View>
    </Screen>
  );
}

// Shows where to send money (used by subscription and job payment)
export function PayToCard({ amount, method, setMethod }) {
  const th = useTheme();
  const { t } = useT();
  const settings = useSession((s) => s.settings);
  const payTo = settings.payTo || {};
  return (
    <Card>
      <Txt sub size="s">
        {t('Send Rs {amount} to', { amount: money(amount) })}
      </Txt>
      <Gap h={8} />
      <Row between>
        <View style={{ flex: 1 }}>
          <Txt size="xxl" bold selectable>
            {payTo.number}
          </Txt>
          <Txt sub>
            {t('Account name')}: {payTo.name}
          </Txt>
        </View>
        <IconBtn
          name="content-copy"
          onPress={async () => {
            await Clipboard.setStringAsync(String(payTo.number || ''));
            toast('Copied', 'success');
          }}
          label={t('Copy')}
        />
      </Row>
      <Gap h={12} />
      <Txt size="s" semi sub style={{ marginBottom: 8 }}>
        {t('Method')}
      </Txt>
      <Row gap={8} wrap>
        {(payTo.methods || ['Easypaisa', 'JazzCash']).map((m) => (
          <Chip key={m} label={m} selected={method === m} onPress={() => setMethod(m)} color={th.colors.primary} />
        ))}
      </Row>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Public worker profile (clients view it; worker edits own gallery)
// ---------------------------------------------------------------------
export function WorkerProfileScreen({ navigation, route }) {
  const th = useTheme();
  const { t, pick } = useT();
  const id = route?.params?.id;
  const me = useSession((s) => s.me);
  const settings = useSession((s) => s.settings);
  const [p, setP] = useState(undefined);
  const [gallery, setGallery] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [view, setView] = useState(null);
  const mine = me?.id === id;

  useEffect(() => (id ? subscribeProfile(id, setP) : undefined), [id]);
  useEffect(() => (id ? subscribeGallery(id, setGallery) : undefined), [id]);
  useEffect(() => (id ? subscribeReviews(id, 20, setReviews) : undefined), [id]);

  if (p === undefined) {
    return (
      <Screen>
        <SkeletonList n={2} />
      </Screen>
    );
  }
  if (!p) {
    return (
      <Screen padded={false}>
        <Header title="" onBack={() => navigation.goBack()} />
        <Empty icon="account-question-outline" />
      </Screen>
    );
  }
  const cat = findCategory(settings, p.cat);
  const fav = (me?.favorites || []).includes(id);
  const blocked = (me?.blocked || []).includes(id);
  const badges = badgesFor(p);

  const addPhoto = async () => {
    const src = await choose(t('Add photo'), [
      { label: 'Camera', value: 'camera', icon: 'camera-outline' },
      { label: 'Gallery', value: 'library', icon: 'image-outline' },
    ]);
    if (!src) return;
    try {
      const b = await pickImage(src);
      if (b) await addGalleryPhoto(b);
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  const menu = async () => {
    const v = await choose(p.name, [
      { label: 'Report user', value: 'report', icon: 'flag-outline' },
      { label: blocked ? 'Unblock' : 'Block user', value: 'block', icon: 'cancel', danger: !blocked },
    ]);
    if (v === 'report') {
      const reason = await choose('Report user', [
        { label: 'Asked to pay outside the app', value: 'Asked to pay outside the app' },
        { label: 'Rude behaviour', value: 'Rude behaviour' },
        { label: 'Fraud / fake', value: 'Fraud / fake' },
        { label: 'Other', value: 'Other' },
      ]);
      if (!reason) return;
      const text = await prompt('Report user', 'Tell us the problem', '');
      if (text === null) return;
      await reportUser({ target: id, targetName: p.name, reason, text });
      toast('Saved', 'success');
    }
    if (v === 'block') {
      await toggleBlock(id);
    }
  };

  return (
    <Screen padded={false}>
      <Header title="" onBack={() => navigation.goBack()} right={!mine && me?.role === 'client' ? <IconBtn name="dots-vertical" onPress={menu} /> : null} />
      <View style={{ paddingHorizontal: 16 }}>
        <View style={{ alignItems: 'center' }}>
          <Avatar base64={p.photo} name={p.name} size={96} />
          <Gap h={10} />
          <Row gap={6}>
            <Txt size="xl" bold>
              {p.name}
            </Txt>
            {p.verified ? <Icon name="check-decagram" size={20} color={th.colors.info} /> : null}
          </Row>
          <Txt sub>
            {pick(cat)}
            {p.experience ? ` • ${p.experience} ${t('Experience (years)').split(' ')[0]}` : ''}
          </Txt>
          <Gap h={6} />
          <Stars value={avgRating(p)} count={p.ratingCount || 0} size={18} />
          <Gap h={8} />
          <Row gap={6} wrap style={{ justifyContent: 'center' }}>
            {badges.map((b) => (
              <Tag key={b} label={t(b)} icon="medal-outline" color={th.colors.accent} />
            ))}
          </Row>
        </View>
        <Gap h={14} />
        <Row gap={12}>
          <Card style={{ flex: 1, alignItems: 'center' }}>
            <Txt size="xl" bold>
              {p.jobsDone || 0}
            </Txt>
            <Txt size="xs" sub>
              {t('jobs done')}
            </Txt>
          </Card>
          <Card style={{ flex: 1, alignItems: 'center' }}>
            <Txt size="xl" bold>
              {avgRating(p) ? avgRating(p).toFixed(1) : '—'}
            </Txt>
            <Txt size="xs" sub>
              {t('Reviews')}
            </Txt>
          </Card>
        </Row>
        {p.bio ? (
          <>
            <Gap h={12} />
            <Card>
              <Txt>{p.bio}</Txt>
            </Card>
          </>
        ) : null}
        {me?.role === 'client' && !mine ? (
          <>
            <Gap h={12} />
            <Btn variant={fav ? 'outline' : 'secondary'} icon={fav ? 'heart' : 'heart-outline'} title={t('Favorite workers')} onPress={() => toggleFavorite(id)} color={th.colors.danger} />
          </>
        ) : null}

        <SectionTitle right={mine && gallery.length < 12 ? <IconBtn name="plus" onPress={addPhoto} /> : null}>{t('Photos')}</SectionTitle>
        {gallery.length ? (
          <FlatList
            horizontal
            data={gallery}
            keyExtractor={(g) => g.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 10 }}
            renderItem={({ item }) => (
              <Pressable
                onPress={() => setView(item.data)}
                onLongPress={async () => {
                  if (mine && (await confirm('Delete', '', { danger: true, okText: 'Delete' }))) removeGalleryPhoto(item.id);
                }}
              >
                <B64Image data={item.data} style={{ width: 120, height: 120, borderRadius: 14 }} />
              </Pressable>
            )}
          />
        ) : (
          <Txt sub size="s">
            {t('Nothing here yet')}
          </Txt>
        )}

        <SectionTitle>{t('Reviews')}</SectionTitle>
        {reviews.length ? (
          reviews.map((r) => (
            <Card key={r.id} style={{ marginBottom: 10 }}>
              <Row between>
                <Txt semi>{r.raterName || '—'}</Txt>
                <Stars value={r.stars} />
              </Row>
              {(r.tags || []).length ? (
                <Row wrap gap={6} style={{ marginTop: 6 }}>
                  {r.tags.map((tg) => (
                    <Tag key={tg} label={t(tg)} />
                  ))}
                </Row>
              ) : null}
              {r.comment ? (
                <Txt size="s" style={{ marginTop: 6 }}>
                  {r.comment}
                </Txt>
              ) : null}
              <Txt size="xs" muted style={{ marginTop: 4 }}>
                {fmtDate(r.at)}
              </Txt>
            </Card>
          ))
        ) : (
          <Txt sub size="s">
            {t('Nothing here yet')}
          </Txt>
        )}
        <Gap h={24} />
      </View>
      <ImageViewer data={view} onClose={() => setView(null)} />
    </Screen>
  );
}