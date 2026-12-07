// =====================================================================
// Job flow for client & worker: offers, accept, live tracking, chat,
// work done -> client confirm, payment, rating, guarantee, SOS.
// =====================================================================
import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { View, FlatList, Pressable, Linking, TextInput, KeyboardAvoidingView, Platform } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { useT } from '../i18n';
import {
  useSession,
  subscribeJob,
  subscribeMyJobs,
  subscribeOffers,
  subscribeMyOffer,
  subscribeMessages,
  loadOlderMessages,
  getJobMedia,
  sendOffer,
  withdrawOffer,
  declineOffer,
  acceptOffer,
  raiseOffer,
  repostJob,
  cancelJob,
  shareWorkerPhone,
  setJobStatus,
  addParts,
  approveParts,
  markWorkDone,
  completeJob,
  raiseDispute,
  updateJobLocation,
  watchPosition,
  sendMessage,
  submitJobPayment,
  payWithGateway,
  rateJob,
  toggleFavorite,
  triggerSOS,
  reportUser,
  pickImage,
  workerAccess,
  findCategory,
  findSub,
  statusLabel,
  canAutoComplete,
  contactVisible,
  haversineKm,
  estimateEtaMin,
  avgRating,
  money,
  fmtDate,
  fmtCountdown,
  fmtDuration,
  timeAgo,
  looksLikeContactShare,
  normalizeTid,
  friendlyError,
  ACTIVE_STATUSES,
  HOUR,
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
  StarInput,
  Stepper,
  B64Image,
  ImageViewer,
  ImageSlot,
  VoicePlayer,
  VoiceRecorder,
  KV,
  Divider,
  Segmented,
  Sheet,
  SkeletonList,
  Loading,
  toast,
  confirm,
  prompt,
  choose,
  useNow,
} from '../components';
import { JobMap } from './MapPicker';
import { JobMiniCard } from './ClientScreens';
import { PayToCard } from './WorkerScreens';

// ---------------------------------------------------------------------
// My jobs (client & worker tab)
// ---------------------------------------------------------------------
export function MyJobsScreen({ navigation }) {
  const { t } = useT();
  const me = useSession((s) => s.me);
  const [jobs, setJobs] = useState(null);
  const [max, setMax] = useState(25);
  const [tab, setTab] = useState('active');
  const nowT = useNow(30000);
  const role = me?.role === 'worker' ? 'worker' : 'client';

  useFocusEffect(
    useCallback(() => {
      if (!me?.id) return undefined;
      return subscribeMyJobs(role, me.id, max, setJobs);
    }, [me?.id, role, max]),
  );

  const filtered = (jobs || []).filter((j) => {
    const expired = j.status === 'open' && j.expiresAt < nowT;
    if (tab === 'active') return (j.status === 'open' && !expired) || ACTIVE_STATUSES.includes(j.status) || j.status === 'disputed';
    if (tab === 'completed') return j.status === 'completed';
    return j.status === 'cancelled' || expired;
  });

  return (
    <Screen edges={['top']}>
      <Txt size="xxl" bold>
        {t('My jobs')}
      </Txt>
      <Gap h={12} />
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'active', label: t('Open') },
          { value: 'completed', label: t('Completed') },
          { value: 'cancelled', label: t('Cancelled') },
        ]}
      />
      <Gap h={14} />
      {jobs === null ? (
        <SkeletonList n={3} />
      ) : !filtered.length ? (
        <Empty icon="clipboard-text-off-outline" action={role === 'client' ? <Btn title={t('Choose a service')} onPress={() => navigation.navigate('CHome')} /> : null} />
      ) : (
        filtered.map((j) => <JobMiniCard key={j.id} job={j} nowT={nowT} onPress={() => navigation.navigate('Job', { id: j.id })} />)
      )}
      {(jobs || []).length >= max ? <Btn variant="ghost" title={t('Load more')} onPress={() => setMax(max + 25)} /> : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Small pieces
// ---------------------------------------------------------------------
function Timeline({ job }) {
  const th = useTheme();
  const { t, row } = useT();
  const steps = [
    ['Open', job.createdAt],
    ['Accepted', job.acceptedAt],
    ['On the way', job.onwayAt],
    ['Arrived', job.arrivedAt],
    ['Work done', job.doneAt],
    ['Completed', job.completedAt],
  ];
  return (
    <View>
      {steps.map(([label, at], i) => {
        const done = !!at;
        return (
          <View key={label} style={{ flexDirection: row, gap: 12 }}>
            <View style={{ alignItems: 'center' }}>
              <View style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: done ? th.colors.success : th.colors.border, alignItems: 'center', justifyContent: 'center' }}>
                {done ? <Icon name="check" size={12} color="#fff" /> : null}
              </View>
              {i < steps.length - 1 ? <View style={{ width: 2, height: 22, backgroundColor: done ? th.colors.success : th.colors.border }} /> : null}
            </View>
            <View style={{ flex: 1, flexDirection: row, justifyContent: 'space-between' }}>
              <Txt size="s" semi={done} color={done ? th.colors.text : th.colors.muted}>
                {t(label)}
              </Txt>
              {at ? (
                <Txt size="xs" muted>
                  {fmtDate(at, true).split(', ')[1]}
                </Txt>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

function MediaStrip({ jobId, kinds = ['photo', 'voice'], refreshKey }) {
  const [media, setMedia] = useState(null);
  const [view, setView] = useState(null);
  useEffect(() => {
    let alive = true;
    getJobMedia(jobId)
      .then((m) => alive && setMedia(m))
      .catch(() => alive && setMedia([]));
    return () => {
      alive = false;
    };
  }, [jobId, refreshKey]);
  if (!media) return null;
  const photos = media.filter((m) => (m.kind === 'photo' || m.kind === 'after' || m.kind === 'receipt') && kinds.includes(m.kind));
  const voice = kinds.includes('voice') ? media.find((m) => m.kind === 'voice') : null;
  if (!photos.length && !voice) return null;
  return (
    <View style={{ marginTop: 10 }}>
      {photos.length ? (
        <FlatList
          horizontal
          data={photos}
          keyExtractor={(m) => m.id}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8 }}
          renderItem={({ item }) => <B64Image data={item.data} style={{ width: 96, height: 96, borderRadius: 12 }} onPress={() => setView(item.data)} />}
        />
      ) : null}
      {voice ? (
        <View style={{ marginTop: 8 }}>
          <VoicePlayer data={voice.data} dur={voice.dur} id={`${jobId}_v`} />
        </View>
      ) : null}
      <ImageViewer data={view} onClose={() => setView(null)} />
    </View>
  );
}

function OfferCard({ offer, onAccept, onDecline, onProfile }) {
  const th = useTheme();
  const { t } = useT();
  const rating = avgRating(offer);
  return (
    <Card style={{ marginBottom: 12 }}>
      <Row gap={12}>
        <Pressable onPress={onProfile}>
          <Avatar base64={offer.photo} name={offer.workerName} size={52} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Row gap={6}>
            <Txt bold numberOfLines={1} style={{ flexShrink: 1 }}>
              {offer.workerName}
            </Txt>
            {offer.verified ? <Icon name="check-decagram" size={16} color={th.colors.info} /> : null}
          </Row>
          <Row gap={6}>
            <Icon name="star" size={14} color="#F5A623" />
            <Txt size="s" semi>
              {rating ? rating.toFixed(1) : 'New'}
            </Txt>
            <Txt size="xs" sub>
              • {offer.jobsDone || 0} {t('jobs done')}
            </Txt>
          </Row>
          <Txt size="xs" sub>
            {offer.distKm != null ? `${offer.distKm} ${t('km')} ${t('away')} • ` : ''}
            {t('arrives in {n} min', { n: offer.eta })}
          </Txt>
        </View>
        <Txt size="xl" bold color={th.colors.primary}>
          Rs {money(offer.price)}
        </Txt>
      </Row>
      {offer.note ? (
        <Txt size="s" style={{ marginTop: 8 }}>
          “{offer.note}”
        </Txt>
      ) : null}
      <Gap h={12} />
      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <Btn small variant="outline" color={th.colors.danger} title={t('Decline')} onPress={onDecline} />
        </View>
        <View style={{ flex: 2 }}>
          <Btn small title={t('Accept')} icon="check" onPress={onAccept} />
        </View>
      </Row>
    </Card>
  );
}

function PersonCard({ name, photo, phone, subtitle, onChat, onProfile, unread }) {
  const th = useTheme();
  const { t } = useT();
  return (
    <Card>
      <Row gap={12}>
        <Pressable onPress={onProfile} disabled={!onProfile}>
          <Avatar base64={photo} name={name} size={50} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Txt bold numberOfLines={1}>
            {name}
          </Txt>
          {subtitle ? (
            <Txt size="xs" sub numberOfLines={1}>
              {subtitle}
            </Txt>
          ) : null}
        </View>
        {phone ? <IconBtn name="phone" bg={th.colors.success} color="#fff" onPress={() => Linking.openURL(`tel:${phone}`)} label={t('Call')} /> : null}
        {onChat ? <IconBtn name="chat-processing-outline" bg={th.colors.primary} color="#fff" onPress={onChat} badge={unread} label={t('Chat')} /> : null}
      </Row>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Job screen
// ---------------------------------------------------------------------
export function JobScreen({ navigation, route }) {
  const th = useTheme();
  const { t, pick } = useT();
  const id = route?.params?.id;
  const me = useSession((s) => s.me);
  const profile = useSession((s) => s.profile);
  const settings = useSession((s) => s.settings);
  const [job, setJob] = useState(undefined);
  const nowT = useNow(1000);

  useEffect(() => (id ? subscribeJob(id, setJob) : undefined), [id]);

  // Open chat directly when coming from a chat notification
  useEffect(() => {
    if (route?.params?.tab === 'chat' && job) navigation.navigate('Chat', { id });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [route?.params?.tab, !!job]);

  const role = !job ? null : job.clientId === me?.id ? 'client' : job.workerId === me?.id ? 'worker' : me?.role === 'admin' ? 'admin' : me?.role === 'worker' ? 'candidate' : 'viewer';

  // Auto-complete when the client did not answer in time (either side can trigger)
  const autoTried = useRef(false);
  useEffect(() => {
    if (!job || autoTried.current) return;
    if ((role === 'client' || role === 'worker') && canAutoComplete(job, settings, nowT)) {
      autoTried.current = true;
      completeJob(job, 'auto').catch(() => {});
    }
  }, [job, role, settings, nowT]);

  // Worker: share phone after being accepted
  useEffect(() => {
    if (role === 'worker' && job && ACTIVE_STATUSES.includes(job.status) && !job.workerPhone && me?.phone) shareWorkerPhone(job.id).catch(() => {});
  }, [role, job?.status, job?.workerPhone, me?.phone]); // eslint-disable-line react-hooks/exhaustive-deps

  // Worker: live location while heading to / at the job
  useEffect(() => {
    if (role !== 'worker' || !job || !['accepted', 'onway', 'arrived'].includes(job.status)) return undefined;
    let sub;
    let alive = true;
    watchPosition((p) => updateJobLocation(job.id, p), { distance: 20, interval: 10000 }).then((s) => {
      if (alive) sub = s;
      else s?.remove();
    });
    return () => {
      alive = false;
      sub?.remove();
    };
  }, [role, job?.id, job?.status]); // eslint-disable-line react-hooks/exhaustive-deps

  if (job === undefined) return <Loading />;
  if (!job) {
    return (
      <Screen padded={false}>
        <Header title="" onBack={() => navigation.goBack()} />
        <Empty icon="file-question-outline" />
      </Screen>
    );
  }

  const cat = findCategory(settings, job.cat);
  const sub = findSub(settings, job.cat, job.sub);
  const label = statusLabel(job.status, job, nowT);

  const menuItems = [];
  if (role === 'client' && ['open', 'accepted', 'onway'].includes(job.status)) menuItems.push({ label: 'Cancel request', value: 'cancel', icon: 'close-circle-outline', danger: true });
  if (role === 'worker' && ['accepted', 'onway'].includes(job.status)) menuItems.push({ label: 'Cancel', value: 'cancel', icon: 'close-circle-outline', danger: true });
  if ((role === 'client' || role === 'worker') && job.status !== 'open') {
    menuItems.push({ label: 'Report user', value: 'report', icon: 'flag-outline' });
  }
  if (role === 'client' || role === 'worker') menuItems.push({ label: 'SOS', value: 'sos', icon: 'alarm-light-outline', danger: true });

  const openMenu = async () => {
    const v = await choose(pick(sub) || pick(cat), menuItems);
    if (v === 'cancel') doCancel();
    if (v === 'report') doReport();
    if (v === 'sos') doSOS();
  };

  const doCancel = async () => {
    const reason = await choose('Why are you cancelling?', [
      { label: 'Found someone else', value: 'Found someone else' },
      { label: 'Price too high', value: 'Price too high' },
      { label: 'Worker is late', value: 'Worker is late' },
      { label: 'Changed my mind', value: 'Changed my mind' },
      { label: 'Other', value: 'Other' },
    ]);
    if (!reason) return;
    try {
      await cancelJob(job, reason);
      toast('Cancelled', 'success');
      if (role === 'worker') navigation.goBack();
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  const doReport = async () => {
    const reason = await choose('Report user', [
      { label: 'Asked to pay outside the app', value: 'Asked to pay outside the app' },
      { label: 'Rude behaviour', value: 'Rude behaviour' },
      { label: 'Fraud / fake', value: 'Fraud / fake' },
      { label: 'Other', value: 'Other' },
    ]);
    if (!reason) return;
    const text = await prompt('Report user', 'Tell us the problem', '');
    if (text === null) return;
    const target = role === 'client' ? job.workerId : job.clientId;
    const targetName = role === 'client' ? job.workerName : job.clientName;
    try {
      await reportUser({ target, targetName, jobId: job.id, reason, text });
      toast('Saved', 'success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  const doSOS = async () => {
    if (!(await confirm('Send SOS alert?', 'Your live location will be sent to HomeDrive safety team.', { okText: 'SOS', danger: true }))) return;
    let pos = null;
    try {
      pos = await triggerSOS(job);
    } catch (e) {}
    const link = pos ? `https://maps.google.com/?q=${pos.lat},${pos.lng}` : '';
    const opts = [{ label: 'Call police (15)', value: 'police', icon: 'phone-alert' }];
    (me?.emergency || []).forEach((c, i) => opts.push({ label: `${t('Message emergency contact')}: ${c.name}`, value: `c${i}`, icon: 'message-alert-outline' }));
    const v = await choose('SOS sent', opts);
    if (v === 'police') Linking.openURL('tel:15');
    else if (v && v.startsWith('c')) {
      const c = me.emergency[Number(v.slice(1))];
      Linking.openURL(`sms:${c.phone}?body=${encodeURIComponent(`SOS! I need help. ${link}`)}`);
    }
  };

  const workerPos = Number.isFinite(job.wLat) ? { lat: job.wLat, lng: job.wLng } : null;

  return (
    <Screen
      padded={false}
      footer={<JobFooter job={job} role={role} navigation={navigation} nowT={nowT} />}
    >
      <Header
        title={pick(sub) || pick(cat)}
        subtitle={pick(cat)}
        onBack={() => navigation.goBack()}
        right={menuItems.length ? <IconBtn name="dots-vertical" onPress={openMenu} /> : null}
      />
      <View style={{ paddingHorizontal: 16 }}>
        <Row between>
          <StatusPill status={label === 'Expired' ? 'cancelled' : job.status} label={label} />
          <Txt size="xs" muted>
            #{job.id.slice(-6).toUpperCase()} • {fmtDate(job.createdAt, true)}
          </Txt>
        </Row>
        <Gap h={12} />

        {/* ---------- CLIENT ---------- */}
        {role === 'client' ? <ClientPart job={job} navigation={navigation} nowT={nowT} workerPos={workerPos} /> : null}
        {/* ---------- WORKER (accepted on this job) ---------- */}
        {role === 'worker' ? <WorkerPart job={job} navigation={navigation} nowT={nowT} myPos={workerPos || (Number.isFinite(profile?.lat) ? { lat: profile.lat, lng: profile.lng } : null)} /> : null}
        {/* ---------- WORKER looking at an open job ---------- */}
        {role === 'candidate' ? <CandidatePart job={job} navigation={navigation} nowT={nowT} /> : null}
        {/* ---------- ADMIN ---------- */}
        {role === 'admin' ? (
          <Banner icon="shield-account-outline" text={`${t('Admin')}: ${job.clientName} → ${job.workerName || '—'}`} onPress={() => navigation.navigate('AdminJob', { id: job.id })} />
        ) : null}

        <SectionTitle>{t('Details')}</SectionTitle>
        <Card>
          {job.desc ? <Txt>{job.desc}</Txt> : null}
          <MediaStrip jobId={job.id} />
          <Divider />
          <KV k={t('Address')} v={job.address} />
          {job.addressNote && role !== 'candidate' ? <KV k={t('House / flat / street details')} v={job.addressNote} /> : null}
          <KV k={t('When?')} v={job.scheduledAt ? fmtDate(job.scheduledAt, true) : t('Now')} />
          <KV k={t('Your price')} v={`Rs ${money(job.offer)}`} />
          {job.price ? <KV k={t('Accepted')} v={`Rs ${money(job.price)}`} bold /> : null}
          {(job.parts || []).length ? <KV k={t('Parts used')} v={`Rs ${money((job.parts || []).reduce((a, p) => a + p.cost, 0))}${job.partsTotal ? ' ✓' : ''}`} /> : null}
          {job.status === 'done' || job.status === 'completed' ? (
            <>
              <Divider />
              <Txt size="s" semi sub>
                {t('Add after photo')}
              </Txt>
              <MediaStrip jobId={job.id} kinds={['after', 'receipt']} refreshKey={job.doneAt} />
            </>
          ) : null}
        </Card>

        {job.status !== 'open' ? (
          <>
            <SectionTitle>{t('Details')}</SectionTitle>
            <Card>
              <Timeline job={job} />
            </Card>
          </>
        ) : null}

        {job.status === 'disputed' ? (
          <>
            <Gap h={12} />
            <Banner icon="scale-balance" color={th.colors.danger} text={`${t('Disputed')}: ${job.dispute?.text || ''}`} />
          </>
        ) : null}
        {job.status === 'cancelled' ? (
          <>
            <Gap h={12} />
            <Banner icon="close-circle-outline" color={th.colors.muted} text={`${t('Cancelled')}: ${t(job.cancel?.reason || '')}`} />
          </>
        ) : null}
        <Gap h={24} />
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Client part
// ---------------------------------------------------------------------
function ClientPart({ job, navigation, nowT, workerPos }) {
  const th = useTheme();
  const { t } = useT();
  const settings = useSession((s) => s.settings);
  const [offers, setOffers] = useState([]);
  const [eta, setEta] = useState(null);
  const [raiseOpen, setRaiseOpen] = useState(false);
  const [newPrice, setNewPrice] = useState(job.offer);
  const open = job.status === 'open';
  const expired = open && job.expiresAt <= nowT;

  useEffect(() => (open ? subscribeOffers(job.id, setOffers) : undefined), [job.id, open]);

  if (open) {
    const left = job.expiresAt - nowT;
    return (
      <>
        <Card style={{ backgroundColor: expired ? th.colors.card2 : th.colors.primarySoft }}>
          <Row between>
            <View style={{ flex: 1 }}>
              <Txt bold size="l">
                {expired ? t('Request expired') : offers.length ? `${offers.length} ${t('Offers')}` : t('Waiting for offers…')}
              </Txt>
              <Txt size="s" sub>
                {expired ? t('No offers yet. Raise your price or try again.') : t('Nearby workers are being notified.')}
              </Txt>
            </View>
            {!expired ? (
              <View style={{ alignItems: 'center' }}>
                <Icon name="timer-sand" size={22} color={th.colors.primary} />
                <Txt bold color={th.colors.primary}>
                  {fmtCountdown(left)}
                </Txt>
              </View>
            ) : null}
          </Row>
          <Gap h={12} />
          <Row gap={10}>
            <View style={{ flex: 1 }}>
              <Btn
                small
                variant={expired ? 'primary' : 'secondary'}
                icon="arrow-up-bold"
                title={t('Raise price')}
                onPress={() => {
                  setNewPrice(job.offer + 100);
                  setRaiseOpen(true);
                }}
              />
            </View>
            {expired ? (
              <View style={{ flex: 1 }}>
                <Btn small variant="outline" icon="refresh" title={t('Post again')} onPress={() => repostJob(job.id).catch((e) => toast(friendlyError(e), 'error'))} />
              </View>
            ) : null}
          </Row>
        </Card>
        <Gap h={12} />
        {offers.map((o) => (
          <OfferCard
            key={o.id}
            offer={o}
            onProfile={() => navigation.navigate('WorkerProfile', { id: o.workerId })}
            onDecline={() => declineOffer(job.id, o.workerId).catch(() => {})}
            onAccept={async () => {
              if (!(await confirm(t('Accept for Rs {price}', { price: money(o.price) }), o.workerName))) return;
              try {
                await acceptOffer(job, o);
                toast('Accepted', 'success');
              } catch (e) {
                toast(friendlyError(e), 'error');
              }
            }}
          />
        ))}
        <Sheet visible={raiseOpen} onClose={() => setRaiseOpen(false)} title="Raise price">
          <Stepper value={newPrice} onChange={setNewPrice} step={50} min={Math.max(50, job.offer)} />
          <Gap h={20} />
          <Btn
            title={`${t('Raise price')} • Rs ${money(newPrice)}`}
            onPress={async () => {
              try {
                await raiseOffer(job.id, newPrice);
                setRaiseOpen(false);
              } catch (e) {
                toast(friendlyError(e), 'error');
              }
            }}
          />
        </Sheet>
      </>
    );
  }

  const active = ACTIVE_STATUSES.includes(job.status);
  const pendingParts = (job.parts || []).length && !job.partsTotal;
  return (
    <>
      {['accepted', 'onway', 'arrived'].includes(job.status) ? (
        <>
          <JobMap job={job} workerPos={workerPos} onEta={setEta} />
          {eta?.etaMin && job.status !== 'arrived' ? (
            <Txt size="s" semi center style={{ marginTop: 6 }} color={th.colors.primary}>
              {t('arrives in {n} min', { n: eta.etaMin })} • {eta.km} {t('km')}
            </Txt>
          ) : null}
          <Gap h={12} />
        </>
      ) : null}
      {job.workerId ? (
        <PersonCard
          name={job.workerName}
          phone={contactVisible(job) ? job.workerPhone : ''}
          subtitle={t(statusLabel(job.status, job, nowT))}
          onProfile={() => navigation.navigate('WorkerProfile', { id: job.workerId })}
          onChat={job.status !== 'cancelled' ? () => navigation.navigate('Chat', { id: job.id }) : null}
        />
      ) : null}
      {active ? (
        <>
          <Gap h={8} />
          <Txt size="xs" muted center>
            {t('Chats may be reviewed by HomeDrive for safety and disputes.')}
          </Txt>
        </>
      ) : null}

      {pendingParts ? (
        <>
          <SectionTitle>{t('Parts used')}</SectionTitle>
          <Card>
            {(job.parts || []).map((p, i) => (
              <KV key={i} k={p.name} v={`Rs ${money(p.cost)}`} />
            ))}
            <Gap h={10} />
            <Btn title={t('Approve parts')} icon="check-all" onPress={() => approveParts(job).catch((e) => toast(friendlyError(e), 'error'))} />
          </Card>
        </>
      ) : null}

      {job.status === 'done' ? (
        <>
          <SectionTitle>{t('Is the work done?')}</SectionTitle>
          <Card style={{ borderWidth: 2, borderColor: th.colors.warning }}>
            <Btn title={t('Yes, work is done')} icon="check-circle" variant="success" onPress={() => completeJob(job, 'client').catch((e) => toast(friendlyError(e), 'error'))} />
            <Gap h={10} />
            <Btn
              title={t('There is a problem')}
              variant="outline"
              color={th.colors.danger}
              icon="alert-outline"
              onPress={async () => {
                const text = await prompt('Tell us the problem', '', '');
                if (text) raiseDispute(job, text).catch((e) => toast(friendlyError(e), 'error'));
              }}
            />
            {job.doneAt ? (
              <Txt size="xs" muted center style={{ marginTop: 10 }}>
                {t('Job will auto-complete in {t} if you do not respond.', { t: fmtDuration(job.doneAt + settings.autoConfirmHours * HOUR - nowT) })}
              </Txt>
            ) : null}
          </Card>
        </>
      ) : null}

      {job.status === 'completed' ? <CompletedPart job={job} role="client" navigation={navigation} nowT={nowT} /> : null}
    </>
  );
}

// Payment + rating + guarantee after completion
function CompletedPart({ job, role, navigation, nowT }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const pay = job.pay?.status || 'unpaid';
  const total = (job.price || 0) + (job.partsTotal || 0);
  const inGuarantee = role === 'client' && job.guaranteeUntil && job.guaranteeUntil > nowT;
  const fav = (me?.favorites || []).includes(job.workerId);
  return (
    <>
      <SectionTitle>{t('Payment')}</SectionTitle>
      <Card>
        <KV k={t('Accepted')} v={`Rs ${money(job.price)}`} />
        {job.partsTotal ? <KV k={t('Parts used')} v={`Rs ${money(job.partsTotal)}`} /> : null}
        <Divider />
        <KV k={t('Total')} v={`Rs ${money(total)}`} bold />
        {role === 'worker' && pay === 'paid' ? (
          <>
            <KV k={`${t('Commission')} (${job.commissionPct || 0}%)`} v={`- Rs ${money(job.commission)}`} />
            <KV k={t('Your share')} v={`Rs ${money(job.workerShare)}`} bold color={th.colors.success} />
            <KV k={t('Payout pending')} v={t(job.payout?.status === 'paid' ? 'Paid out' : 'Payout pending')} />
          </>
        ) : null}
        <Gap h={10} />
        {pay === 'paid' ? (
          <Banner icon="check-decagram" color={th.colors.success} text={t('Payment verified')} />
        ) : pay === 'submitted' ? (
          <Banner icon="timer-sand" color={th.colors.warning} text={t('Payment submitted. Admin will verify shortly.')} />
        ) : role === 'client' ? (
          <>
            {pay === 'rejected' ? (
              <>
                <Banner icon="alert-circle-outline" color={th.colors.danger} text={`${t('Payment rejected')}: ${job.pay?.note || ''}`} />
                <Gap h={10} />
              </>
            ) : null}
            <Btn title={`${t('Pay now')} • Rs ${money(total)}`} icon="cash-fast" onPress={() => navigation.navigate('Payment', { id: job.id })} />
          </>
        ) : (
          <Banner icon="timer-sand" text={t('Payment pending')} />
        )}
      </Card>

      {!job.rated?.[role] ? (
        <>
          <Gap h={12} />
          <Btn variant="secondary" icon="star-outline" title={t(role === 'client' ? 'Rate your experience' : 'Rate the client')} onPress={() => navigation.navigate('Rate', { id: job.id })} />
        </>
      ) : null}
      {role === 'client' ? (
        <>
          <Gap h={12} />
          <Row gap={10}>
            <View style={{ flex: 1 }}>
              <Btn small variant="outline" icon={fav ? 'heart' : 'heart-outline'} color={th.colors.danger} title={t('Favorite workers')} onPress={() => toggleFavorite(job.workerId)} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn small variant="outline" icon="repeat" title={t('Book again')} onPress={() => navigation.navigate('CreateJob', { cat: job.cat, sub: job.sub })} />
            </View>
          </Row>
        </>
      ) : null}
      {inGuarantee ? (
        <>
          <Gap h={12} />
          <Btn
            variant="ghost"
            icon="shield-refresh-outline"
            title={`${t('Guarantee claim')} • ${t('Problem came back')}`}
            onPress={async () => {
              const text = await prompt('Guarantee claim', 'Tell us the problem', '');
              if (text) raiseDispute(job, text, 'guarantee').catch((e) => toast(friendlyError(e), 'error'));
            }}
          />
        </>
      ) : null}
    </>
  );
}

// ---------------------------------------------------------------------
// Worker part (this worker was accepted)
// ---------------------------------------------------------------------
function WorkerPart({ job, navigation, nowT, myPos }) {
  const th = useTheme();
  const { t } = useT();
  const [partsOpen, setPartsOpen] = useState(false);
  const [parts, setParts] = useState(job.parts?.length ? job.parts : [{ name: '', cost: '' }]);

  const doneWork = async () => {
    const withPhoto = await choose('Mark work done', [
      { label: 'Add after photo', value: 'photo', icon: 'camera-outline' },
      { label: 'Mark work done', value: 'nophoto', icon: 'check' },
    ]);
    if (!withPhoto) return;
    let photo = null;
    if (withPhoto === 'photo') {
      try {
        photo = await pickImage('camera');
      } catch (e) {
        toast(friendlyError(e), 'error');
      }
      if (!photo) return;
    }
    try {
      await markWorkDone(job, photo);
      toast('Work done', 'success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  const savePartsList = async () => {
    try {
      await addParts(job, parts);
      setPartsOpen(false);
      toast('Saved', 'success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  return (
    <>
      {['accepted', 'onway', 'arrived'].includes(job.status) ? (
        <>
          <JobMap job={job} workerPos={myPos} />
          <Gap h={8} />
          <Btn
            small
            variant="outline"
            icon="navigation-variant-outline"
            title={t('Directions')}
            onPress={() => Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${job.lat},${job.lng}`)}
          />
          <Gap h={12} />
        </>
      ) : null}
      <PersonCard
        name={job.clientName}
        phone={contactVisible(job) ? job.clientPhone : ''}
        subtitle={job.address}
        onChat={job.status !== 'cancelled' ? () => navigation.navigate('Chat', { id: job.id }) : null}
      />
      {job.addressNote ? (
        <>
          <Gap h={8} />
          <Banner icon="home-city-outline" text={job.addressNote} />
        </>
      ) : null}
      <Gap h={12} />
      {job.status === 'accepted' ? <Btn title={t('I am on the way')} icon="motorbike" onPress={() => setJobStatus(job, 'onway').catch((e) => toast(friendlyError(e), 'error'))} /> : null}
      {job.status === 'onway' ? <Btn title={t('I have arrived')} icon="map-marker-check" onPress={() => setJobStatus(job, 'arrived').catch((e) => toast(friendlyError(e), 'error'))} /> : null}
      {job.status === 'arrived' ? (
        <>
          <Btn title={t('Mark work done')} icon="check-circle" variant="success" onPress={doneWork} />
          <Gap h={10} />
          <Btn title={t('Parts used')} icon="cog-outline" variant="secondary" onPress={() => setPartsOpen(true)} />
          {(job.parts || []).length ? (
            <Txt size="xs" sub center style={{ marginTop: 6 }}>
              {job.partsTotal ? '✓ ' : '⏳ '}
              {(job.parts || []).map((p) => `${p.name} Rs ${money(p.cost)}`).join(', ')}
            </Txt>
          ) : null}
        </>
      ) : null}
      {job.status === 'done' ? <Banner icon="timer-sand" color={th.colors.warning} text={t('Waiting for client…')} /> : null}
      {job.status === 'completed' ? <CompletedPart job={job} role="worker" navigation={navigation} nowT={nowT} /> : null}

      <Sheet visible={partsOpen} onClose={() => setPartsOpen(false)} title="Parts used">
        {parts.map((p, i) => (
          <Row key={i} gap={8}>
            <View style={{ flex: 2 }}>
              <Input placeholder={t('Part name')} value={p.name} onChangeText={(v) => setParts(parts.map((x, j) => (j === i ? { ...x, name: v } : x)))} maxLength={60} />
            </View>
            <View style={{ flex: 1 }}>
              <Input placeholder={t('Cost (Rs)')} value={String(p.cost)} keyboardType="number-pad" onChangeText={(v) => setParts(parts.map((x, j) => (j === i ? { ...x, cost: v } : x)))} maxLength={7} />
            </View>
            <IconBtn name="delete-outline" color={th.colors.danger} onPress={() => setParts(parts.filter((_, j) => j !== i))} />
          </Row>
        ))}
        {parts.length < 10 ? <Btn variant="ghost" icon="plus" title={t('Add part')} onPress={() => setParts([...parts, { name: '', cost: '' }])} /> : null}
        <Gap h={10} />
        <Btn title={t('Save')} onPress={savePartsList} />
      </Sheet>
    </>
  );
}

// ---------------------------------------------------------------------
// Worker looking at an open job: send offer / counter
// ---------------------------------------------------------------------
const QUICK_NOTES = ['Coming in 10 minutes', 'I have all tools', 'Can come today'];

function CandidatePart({ job, navigation, nowT }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const profile = useSession((s) => s.profile);
  const settings = useSession((s) => s.settings);
  const acc = workerAccess(me, settings, nowT);
  const [myOffer, setMyOffer] = useState(undefined);
  const [price, setPrice] = useState(job.offer);
  const pos = Number.isFinite(profile?.lat) ? { lat: profile.lat, lng: profile.lng } : null;
  const dist = pos ? haversineKm(pos.lat, pos.lng, job.lat, job.lng) : null;
  const [eta, setEta] = useState(estimateEtaMin(dist) || 20);
  const [note, setNote] = useState('');
  const expired = job.status !== 'open' || job.expiresAt <= nowT;

  useEffect(() => (me?.id ? subscribeMyOffer(job.id, me.id, setMyOffer) : undefined), [job.id, me?.id]);

  const send = async (p) => {
    try {
      await sendOffer(job, { price: p, eta, note }, pos);
      toast('Offer sent', 'success');
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  if (job.status !== 'open') {
    return <Banner icon="lock-outline" color={th.colors.muted} text={t('Request expired')} />;
  }

  return (
    <>
      <Card style={{ backgroundColor: th.colors.primarySoft }}>
        <Row between>
          <View>
            <Txt size="s" sub>
              {t('Your price')}
            </Txt>
            <Txt size="xxl" bold color={th.colors.primary}>
              Rs {money(job.offer)}
            </Txt>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            {dist != null ? <Tag icon="map-marker-distance" label={`${dist.toFixed(1)} ${t('km')}`} /> : null}
            <Gap h={4} />
            <Tag icon="timer-outline" label={expired ? t('Expired') : fmtCountdown(job.expiresAt - nowT)} color={th.colors.danger} />
          </View>
        </Row>
        <Txt size="xs" sub style={{ marginTop: 6 }}>
          {job.clientName} • {timeAgo(job.createdAt, nowT, t)}
        </Txt>
      </Card>
      <Gap h={12} />
      <JobMap job={job} workerPos={pos} height={180} showRoute={false} interactive={false} />
      <Gap h={12} />

      {!acc.canOffer ? (
        <Card style={{ borderWidth: 1.5, borderColor: th.colors.warning }}>
          <Txt semi>{t(acc.reason === 'subscription' ? 'Buy subscription' : acc.reason === 'pending' ? 'Under review' : 'You can send offers after your ID is approved.')}</Txt>
          <Gap h={10} />
          <Btn
            small
            title={t(acc.reason === 'subscription' ? 'Buy subscription' : 'Verification')}
            onPress={() => navigation.navigate(acc.reason === 'subscription' ? 'Subscription' : 'Verification')}
          />
        </Card>
      ) : myOffer && myOffer.status === 'pending' ? (
        <Card>
          <Row between>
            <View>
              <Txt bold>{t('Offer sent')}</Txt>
              <Txt size="s" sub>
                Rs {money(myOffer.price)} • {t('arrives in {n} min', { n: myOffer.eta })}
              </Txt>
            </View>
            <Icon name="timer-sand" size={28} color={th.colors.warning} />
          </Row>
          <Gap h={8} />
          <Txt size="s" sub center>
            {t('Waiting for client…')}
          </Txt>
          <Gap h={10} />
          <Btn small variant="ghost" color={th.colors.danger} title={t('Withdraw offer')} onPress={() => withdrawOffer(job.id).catch(() => {})} />
        </Card>
      ) : myOffer && myOffer.status === 'declined' ? (
        <Banner icon="close-circle-outline" color={th.colors.danger} text={t('Declined')} />
      ) : expired ? (
        <Banner icon="timer-off-outline" color={th.colors.muted} text={t('Request expired')} />
      ) : (
        <>
          <Btn title={t('Accept for Rs {price}', { price: money(job.offer) })} icon="check-circle" onPress={() => send(job.offer)} />
          <SectionTitle>{t('Counter')}</SectionTitle>
          <Card>
            <Stepper value={price} onChange={setPrice} step={50} min={50} />
            <Gap h={14} />
            <Txt size="s" semi sub style={{ marginBottom: 8 }}>
              {t('Arrival time (minutes)')}
            </Txt>
            <Row wrap gap={8}>
              {[10, 15, 20, 30, 45, 60].map((m) => (
                <Chip key={m} small label={`${m} ${t('min')}`} selected={eta === m} onPress={() => setEta(m)} />
              ))}
            </Row>
            <Gap h={12} />
            <Row wrap gap={8}>
              {QUICK_NOTES.map((n) => (
                <Chip key={n} small label={t(n)} selected={note === t(n)} onPress={() => setNote(note === t(n) ? '' : t(n))} />
              ))}
            </Row>
            <Gap h={10} />
            <Input placeholder={t('Message to client')} value={note} onChangeText={setNote} maxLength={200} />
            <Btn title={`${t('Send offer')} • Rs ${money(price)}`} variant="dark" icon="send" onPress={() => send(price)} />
          </Card>
        </>
      )}
    </>
  );
}

// Sticky footer with the most important action
function JobFooter({ job, role, navigation }) {
  const th = useTheme();
  const { t } = useT();
  const showChat = (role === 'client' || role === 'worker' || role === 'admin') && job.status !== 'open' && job.status !== 'cancelled';
  if (!showChat) return null;
  return (
    <View style={{ padding: 12, borderTopWidth: 0.5, borderColor: th.colors.border, backgroundColor: th.colors.card }}>
      <Btn title={t('Chat')} icon="chat-processing-outline" variant="secondary" onPress={() => navigation.navigate('Chat', { id: job.id })} />
    </View>
  );
}

// ---------------------------------------------------------------------
// Chat
// ---------------------------------------------------------------------
const WORKER_REPLIES = ['Coming in 10 minutes', 'Please send exact location', 'I am outside your door'];
const CLIENT_REPLIES = ['OK', 'Please call me', 'Gate is open'];

export function ChatScreen({ navigation, route }) {
  const th = useTheme();
  const { t, row } = useT();
  const insets = useSafeAreaInsets();
  const id = route?.params?.id;
  const me = useSession((s) => s.me);
  const [job, setJob] = useState(undefined);
  const [msgs, setMsgs] = useState([]);
  const [older, setOlder] = useState([]);
  const [text, setText] = useState('');
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [voice, setVoice] = useState(null);
  const [view, setView] = useState(null);
  const [sending, setSending] = useState(false);
  const [noMore, setNoMore] = useState(false);

  useEffect(() => (id ? subscribeJob(id, setJob) : undefined), [id]);
  useEffect(() => (id ? subscribeMessages(id, 40, setMsgs) : undefined), [id]);

  const all = useMemo(() => {
    const seen = new Set();
    return [...msgs, ...older].filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true)));
  }, [msgs, older]);

  if (job === undefined) return <Loading />;
  if (!job) return <Loading />;
  const mine = (m) => m.from === me?.id;
  const otherName = me?.id === job.clientId ? job.workerName : job.clientName;
  const canSend = job.status !== 'cancelled' && job.status !== 'open';
  const replies = me?.id === job.workerId ? WORKER_REPLIES : CLIENT_REPLIES;
  const warn = looksLikeContactShare(text);

  const send = async (payload) => {
    if (sending) return;
    setSending(true);
    try {
      await sendMessage(job, payload);
    } catch (e) {
      toast(friendlyError(e), 'error');
    } finally {
      setSending(false);
    }
  };

  const sendText = async () => {
    const s = text.trim();
    if (!s) return;
    setText('');
    await send({ type: 'text', text: s });
  };

  const sendImage = async () => {
    const src = await choose('Add photo', [
      { label: 'Camera', value: 'camera', icon: 'camera-outline' },
      { label: 'Gallery', value: 'library', icon: 'image-outline' },
    ]);
    if (!src) return;
    try {
      const b = await pickImage(src);
      if (b) await send({ type: 'image', data: b });
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  const loadMore = async () => {
    if (noMore || !all.length) return;
    try {
      const last = all[all.length - 1];
      const more = await loadOlderMessages(id, last.at, 40);
      if (!more.length) setNoMore(true);
      setOlder((o) => [...o, ...more]);
    } catch (e) {
      setNoMore(true);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: th.colors.bg, paddingTop: insets.top }}>
      <Header title={otherName || t('Chat')} subtitle={t(statusLabel(job.status, job))} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
        <Txt size="xs" muted center>
          🔒 {t('Chats may be reviewed by HomeDrive for safety and disputes.')}
        </Txt>
      </View>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <FlatList
          inverted
          data={all}
          keyExtractor={(m) => m.id}
          onEndReached={loadMore}
          onEndReachedThreshold={0.3}
          contentContainerStyle={{ padding: 12, gap: 6 }}
          initialNumToRender={20}
          windowSize={9}
          renderItem={({ item: m }) => {
            const own = mine(m);
            const isAdminMsg = m.role === 'admin';
            return (
              <View style={{ alignItems: isAdminMsg ? 'center' : own ? 'flex-end' : 'flex-start' }}>
                <View
                  style={{
                    maxWidth: '82%',
                    backgroundColor: isAdminMsg ? th.colors.warning + '30' : own ? th.colors.primary : th.colors.card,
                    borderRadius: 18,
                    borderBottomRightRadius: own ? 4 : 18,
                    borderBottomLeftRadius: own ? 18 : 4,
                    padding: m.type === 'image' ? 4 : 10,
                    paddingHorizontal: m.type === 'image' ? 4 : 14,
                  }}
                >
                  {isAdminMsg ? (
                    <Txt size="xs" bold color={th.colors.warning}>
                      HomeDrive
                    </Txt>
                  ) : null}
                  {m.type === 'image' ? (
                    <B64Image data={m.data} style={{ width: 220, height: 220, borderRadius: 14 }} onPress={() => setView(m.data)} />
                  ) : m.type === 'voice' ? (
                    <View style={{ width: 220 }}>
                      <VoicePlayer data={m.data} dur={m.dur} id={m.id} compact />
                    </View>
                  ) : (
                    <Txt color={own ? '#fff' : th.colors.text} selectable>
                      {m.text}
                    </Txt>
                  )}
                  <Txt size="xs" color={own ? '#ffffffb0' : th.colors.muted} style={{ alignSelf: 'flex-end', marginTop: 2, marginRight: m.type === 'image' ? 6 : 0 }}>
                    {fmtDate(m.at, true).split(', ')[1]}
                  </Txt>
                </View>
              </View>
            );
          }}
          ListEmptyComponent={
            <View style={{ transform: [{ scaleY: -1 }] }}>
              <Empty icon="chat-outline" />
            </View>
          }
        />
        {canSend ? (
          <View style={{ backgroundColor: th.colors.card, paddingBottom: insets.bottom + 6, paddingTop: 6, borderTopWidth: 0.5, borderColor: th.colors.border }}>
            {warn ? (
              <View style={{ paddingHorizontal: 12, paddingBottom: 6 }}>
                <Banner icon="shield-alert-outline" color={th.colors.warning} text={t('For your safety, keep payments inside HomeDrive.')} />
              </View>
            ) : null}
            <FlatList
              horizontal
              data={replies}
              keyExtractor={(r) => r}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingBottom: 6 }}
              renderItem={({ item }) => <Chip small label={t(item)} onPress={() => send({ type: 'text', text: t(item) })} />}
            />
            <View style={{ flexDirection: row, alignItems: 'flex-end', gap: 8, paddingHorizontal: 10 }}>
              <IconBtn name="image-outline" onPress={sendImage} label={t('Add photo')} />
              <IconBtn name="microphone-outline" onPress={() => setVoiceOpen(true)} label={t('Voice note')} />
              <TextInput
                value={text}
                onChangeText={setText}
                placeholder={t('Type a message')}
                placeholderTextColor={th.colors.muted}
                multiline
                maxLength={2000}
                style={{ flex: 1, maxHeight: 120, minHeight: 42, backgroundColor: th.colors.input, borderRadius: 21, paddingHorizontal: 16, paddingVertical: 10, color: th.colors.text, fontSize: th.font.m }}
              />
              <IconBtn name="send" bg={th.colors.primary} color="#fff" onPress={sendText} label={t('Send')} />
            </View>
          </View>
        ) : null}
      </KeyboardAvoidingView>
      <ImageViewer data={view} onClose={() => setView(null)} />
      <Sheet
        visible={voiceOpen}
        onClose={() => {
          setVoiceOpen(false);
          setVoice(null);
        }}
        title="Voice note"
      >
        <VoiceRecorder value={voice} onChange={setVoice} maxSec={60} />
        <Gap h={16} />
        <Btn
          title={t('Send')}
          icon="send"
          disabled={!voice}
          onPress={async () => {
            const v = voice;
            setVoiceOpen(false);
            setVoice(null);
            if (v) await send({ type: 'voice', data: v.data, dur: v.dur });
          }}
        />
      </Sheet>
    </View>
  );
}

// ---------------------------------------------------------------------
// Payment for a completed job
// ---------------------------------------------------------------------
export function PaymentScreen({ navigation, route }) {
  const th = useTheme();
  const { t } = useT();
  const id = route?.params?.id;
  const settings = useSession((s) => s.settings);
  const [job, setJob] = useState(undefined);
  const [method, setMethod] = useState((settings.payTo?.methods || ['Easypaisa'])[0]);
  const [tid, setTid] = useState('');
  const [shot, setShot] = useState(null);

  useEffect(() => (id ? subscribeJob(id, setJob) : undefined), [id]);
  if (!job) return <Loading />;
  const total = (job.price || 0) + (job.partsTotal || 0);
  const done = job.pay?.status === 'submitted' || job.pay?.status === 'paid';

  const submit = async () => {
    if (normalizeTid(tid).length < 6) return toast('Enter transaction ID', 'error');
    try {
      await submitJobPayment(job, { method, tid, shot });
      toast('Payment submitted. Admin will verify shortly.', 'success');
      navigation.goBack();
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };
  const demo = async () => {
    try {
      await payWithGateway({ kind: 'job', job });
      toast('Payment submitted. Admin will verify shortly.', 'success');
      navigation.goBack();
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  return (
    <Screen padded={false}>
      <Header title={t('Payment')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        <Card style={{ backgroundColor: th.colors.primary }}>
          <Txt color="#ffffffcc">{t('Total')}</Txt>
          <Txt size="hero" bold color="#fff">
            Rs {money(total)}
          </Txt>
          <Txt color="#ffffffcc" size="s">
            {job.workerName}
          </Txt>
        </Card>
        {done ? (
          <>
            <Gap h={12} />
            <Banner icon="check" color={th.colors.success} text={t('Payment submitted. Admin will verify shortly.')} />
          </>
        ) : (
          <>
            <Gap h={12} />
            <PayToCard amount={total} method={method} setMethod={setMethod} />
            <Gap h={12} />
            <Input label={t('Transaction ID')} value={tid} onChangeText={setTid} placeholder={t('Enter transaction ID')} autoCapitalize="characters" icon="pound" maxLength={30} />
            <ImageSlot value={shot} onChange={setShot} label="Payment screenshot" icon="image-plus" camera={false} />
            <Gap h={14} />
            <Btn title={t('I have paid')} icon="check-circle-outline" onPress={submit} />
            {settings.demoGatewayOn ? (
              <>
                <Gap h={8} />
                <Btn title={t('Pay online (demo)')} variant="outline" icon="credit-card-outline" onPress={demo} />
              </>
            ) : null}
            <Gap h={12} />
            <Txt size="xs" muted center>
              {t('For your safety, keep payments inside HomeDrive.')}
            </Txt>
          </>
        )}
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Rating (both directions)
// ---------------------------------------------------------------------
const CLIENT_TAGS_GOOD = ['On time', 'Professional', 'Good quality', 'Fair price', 'Clean work', 'Polite'];
const CLIENT_TAGS_BAD = ['Late', 'Poor quality', 'Rude'];
const WORKER_TAGS_GOOD = ['Clear instructions', 'Paid on time', 'Respectful', 'Polite'];
const WORKER_TAGS_BAD = ['Late', 'Rude'];

export function RateScreen({ navigation, route }) {
  const th = useTheme();
  const { t } = useT();
  const id = route?.params?.id;
  const me = useSession((s) => s.me);
  const [job, setJob] = useState(undefined);
  const [stars, setStars] = useState(5);
  const [tags, setTags] = useState([]);
  const [comment, setComment] = useState('');
  useEffect(() => (id ? subscribeJob(id, setJob) : undefined), [id]);
  if (!job) return <Loading />;
  const role = job.clientId === me?.id ? 'client' : 'worker';
  const good = role === 'client' ? CLIENT_TAGS_GOOD : WORKER_TAGS_GOOD;
  const bad = role === 'client' ? CLIENT_TAGS_BAD : WORKER_TAGS_BAD;
  const list = stars >= 4 ? good : [...bad, ...good];
  const already = job.rated?.[role];

  const submit = async () => {
    try {
      await rateJob(job, { stars, tags, comment });
      toast('Thanks for your rating!', 'success');
      navigation.goBack();
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  return (
    <Screen padded={false}>
      <Header title={t(role === 'client' ? 'Rate your experience' : 'Rate the client')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16, alignItems: 'stretch' }}>
        {already ? (
          <Empty icon="star-check-outline" title={t('Thanks for your rating!')} />
        ) : (
          <>
            <View style={{ alignItems: 'center' }}>
              <Avatar name={role === 'client' ? job.workerName : job.clientName} size={80} />
              <Gap h={8} />
              <Txt size="l" bold>
                {role === 'client' ? job.workerName : job.clientName}
              </Txt>
            </View>
            <Gap h={18} />
            <StarInput value={stars} onChange={setStars} />
            <Gap h={18} />
            <Row wrap gap={8} style={{ justifyContent: 'center' }}>
              {list.map((tg) => (
                <Chip
                  key={tg}
                  small
                  label={t(tg)}
                  selected={tags.includes(tg)}
                  color={bad.includes(tg) ? th.colors.danger : th.colors.primary}
                  onPress={() => setTags(tags.includes(tg) ? tags.filter((x) => x !== tg) : [...tags, tg])}
                />
              ))}
            </Row>
            <Gap h={18} />
            <Input placeholder={t('Write a comment')} value={comment} onChangeText={setComment} multiline maxLength={500} />
            <Btn title={t('Submit')} icon="star" onPress={submit} />
          </>
        )}
      </View>
    </Screen>
  );
}

// re-export used by other screens
export { Timeline };