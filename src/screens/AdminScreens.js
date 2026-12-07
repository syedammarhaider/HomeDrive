// =====================================================================
// Admin panel (only for the verified ADMIN_EMAIL):
// requests inbox, live map, users, jobs + chats, money, settings,
// broadcast, support tickets.
// =====================================================================
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { View, Pressable, Linking, Switch } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTheme } from '../theme';
import { useT } from '../i18n';
import { DEFAULT_CATEGORIES } from '../config';
import {
  useSession,
  admin,
  saveSettings,
  subscribeJob,
  subscribeOffers,
  subscribeMessages,
  loadOlderMessages,
  sendMessage,
  notifyUser,
  getJobMedia,
  logOut,
  findCategory,
  findSub,
  workerAccess,
  mergeSettings,
  statusLabel,
  avgRating,
  money,
  fmtDate,
  timeAgo,
  toNum,
  normalizeTid,
  friendlyError,
  appVersion,
  ACTIVE_STATUSES,
  DAY,
  rid,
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
  KV,
  Divider,
  Segmented,
  SkeletonList,
  Loading,
  ListItem,
  B64Image,
  ImageViewer,
  VoicePlayer,
  Sheet,
  toast,
  confirm,
  prompt,
  choose,
  useNow,
} from '../components';
import { PointsMap } from './MapPicker';
import { TicketThread, SettingsLinks } from './SettingsScreens';
import { Timeline } from './JobScreens';

const copy = async (v) => {
  await Clipboard.setStringAsync(String(v || ''));
  toast('Copied', 'success');
};

async function run(fn, ok = 'Saved') {
  try {
    const r = await fn();
    if (ok) toast(ok, 'success');
    return r;
  } catch (e) {
    toast(friendlyError(e), 'error');
    return undefined;
  }
}

// ---------------------------------------------------------------------
// Requests inbox
// ---------------------------------------------------------------------
const TABS = [
  ['payments', 'Payment', 'cash-check'],
  ['ids', 'Verification', 'card-account-details-outline'],
  ['payouts', 'Payout pending', 'bank-transfer-out'],
  ['disputes', 'Disputed', 'scale-balance'],
  ['sos', 'SOS', 'alarm-light-outline'],
  ['reports', 'Report user', 'flag-outline'],
  ['tickets', 'Support tickets', 'ticket-outline'],
];

export function AdminRequestsScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const [tab, setTab] = useState('payments');
  const [data, setData] = useState({});
  useEffect(() => {
    const set = (k) => (v) => setData((d) => ({ ...d, [k]: v }));
    const u = [
      admin.pendingPayments(set('payments')),
      admin.pendingVerifications(set('ids')),
      admin.pendingPayouts(set('payouts')),
      admin.openDisputes(set('disputes')),
      admin.openSOS(set('sos')),
      admin.openReports(set('reports')),
      admin.openTickets(set('tickets')),
    ];
    return () => u.forEach((f) => f && f());
  }, []);
  const list = data[tab];
  const total = TABS.reduce((a, [k]) => a + (data[k]?.length || 0), 0);

  return (
    <Screen edges={['top']}>
      <Row between>
        <View>
          <Txt size="xxl" bold>
            {t('Requests')}
          </Txt>
          <Txt sub size="s">
            {total} {t('Payment pending').split(' ')[0]}
          </Txt>
        </View>
        <IconBtn name="bullhorn-outline" onPress={() => navigation.navigate('AdminBroadcast')} />
      </Row>
      <Gap h={12} />
      <Row wrap gap={8}>
        {TABS.map(([k, label, icon]) => (
          <Chip
            key={k}
            small
            icon={icon}
            label={`${t(label)} ${data[k]?.length ? `(${data[k].length})` : ''}`}
            selected={tab === k}
            color={k === 'sos' && data.sos?.length ? th.colors.danger : undefined}
            onPress={() => setTab(k)}
          />
        ))}
      </Row>
      <Gap h={14} />
      {list === undefined ? (
        <SkeletonList n={2} />
      ) : !list.length ? (
        <Empty icon="check-all" />
      ) : (
        list.map((item) => {
          if (tab === 'payments') return <PaymentReq key={item.id} p={item} navigation={navigation} />;
          if (tab === 'ids') return <VerificationReq key={item.id} u={item} navigation={navigation} />;
          if (tab === 'payouts') return <PayoutReq key={item.id} job={item} navigation={navigation} />;
          if (tab === 'disputes') return <DisputeReq key={item.id} job={item} navigation={navigation} />;
          if (tab === 'sos') return <SosReq key={item.id} s={item} navigation={navigation} />;
          if (tab === 'reports') return <ReportReq key={item.id} r={item} navigation={navigation} />;
          return (
            <Card key={item.id} style={{ marginBottom: 10 }} onPress={() => navigation.navigate('AdminTicket', { id: item.id })}>
              <Txt semi>{item.subject}</Txt>
              <Txt size="xs" sub>
                {item.name} • {item.email} • {timeAgo(item.lastAt, Date.now(), t)} • {item.lastBy}
              </Txt>
            </Card>
          );
        })
      )}
    </Screen>
  );
}

function PaymentReq({ p, navigation }) {
  const th = useTheme();
  const { t } = useT();
  const [shot, setShot] = useState(null);
  return (
    <Card style={{ marginBottom: 12, borderLeftWidth: 4, borderLeftColor: p.kind === 'job' ? th.colors.primary : th.colors.accent }}>
      <Row between>
        <Tag label={p.kind === 'job' ? t('Jobs') : t('Subscription')} icon={p.kind === 'job' ? 'briefcase-outline' : 'crown-outline'} />
        <Txt size="xs" muted>
          {timeAgo(p.createdAt, Date.now(), t)}
        </Txt>
      </Row>
      <Gap h={8} />
      <Txt size="xxl" bold>
        Rs {money(p.amount)}
      </Txt>
      <KV k={t('Method')} v={p.method} />
      <Row between>
        <KV k={t('Transaction ID')} v={p.tid} bold />
        <IconBtn name="content-copy" onPress={() => copy(p.tid)} />
      </Row>
      <KV k={t('Client')} v={`${p.userName} • ${p.userEmail}`} />
      {p.kind === 'subscription' ? <KV k={t('Subscription')} v={`${p.months || 1} ×`} /> : null}
      {p.shot ? <Btn small variant="ghost" icon="image-outline" title={t('Payment screenshot')} onPress={() => setShot(p.shot)} /> : null}
      {p.jobId ? <Btn small variant="ghost" icon="open-in-new" title={t('Details')} onPress={() => navigation.navigate('AdminJob', { id: p.jobId })} /> : null}
      <Gap h={8} />
      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <Btn
            small
            variant="outline"
            color={th.colors.danger}
            title={t('Rejected')}
            onPress={async () => {
              const note = await prompt('Payment rejected', 'Tell us the problem', '');
              if (note !== null) run(() => admin.rejectPayment(p, note));
            }}
          />
        </View>
        <View style={{ flex: 1.4 }}>
          <Btn
            small
            variant="success"
            icon="check"
            title={t('Confirm')}
            onPress={async () => {
              if (!(await confirm(`Rs ${money(p.amount)} • ${p.method}`, `${t('Transaction ID')}: ${p.tid}`))) return;
              const r = await run(() => admin.approvePayment(p), null);
              if (r?.kind === 'job') toast(`${t('Commission')}: Rs ${money(r.split.commission)} • ${t('Your share')}: Rs ${money(r.split.workerShare)}`, 'success');
              else if (r) toast(`${t('Active until {date}', { date: fmtDate(r.until) })}`, 'success');
            }}
          />
        </View>
      </Row>
      <ImageViewer data={shot} onClose={() => setShot(null)} />
    </Card>
  );
}

function VerificationReq({ u, navigation }) {
  const th = useTheme();
  const { t, pick } = useT();
  const settings = useSession((s) => s.settings);
  const [docs, setDocs] = useState(null);
  const [view, setView] = useState(null);
  const load = async () => setDocs((await run(() => admin.getVerification(u.id), null)) || {});
  const cat = findCategory(settings, docs?.cat);
  return (
    <Card style={{ marginBottom: 12 }}>
      <Row gap={12}>
        <Avatar name={u.name} />
        <View style={{ flex: 1 }}>
          <Txt bold>{u.name}</Txt>
          <Txt size="xs" sub>
            {u.email} • {u.phone || u.payoutNumber}
          </Txt>
        </View>
        <IconBtn name="account-details-outline" onPress={() => navigation.navigate('AdminUser', { id: u.id })} />
      </Row>
      <Gap h={10} />
      {!docs ? (
        <Btn small variant="secondary" icon="eye-outline" title={t('View')} onPress={load} />
      ) : (
        <>
          <Txt size="s" semi>
            {pick(cat)} • {t('Payout wallet number')}: {u.payoutMethod} {u.payoutNumber}
          </Txt>
          <Gap h={8} />
          <Row gap={8}>
            {['front', 'back', 'selfie'].map((k) =>
              docs[k] ? <B64Image key={k} data={docs[k]} style={{ width: 96, height: 96, borderRadius: 10 }} onPress={() => setView(docs[k])} /> : null,
            )}
          </Row>
        </>
      )}
      <Gap h={10} />
      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <Btn
            small
            variant="outline"
            color={th.colors.danger}
            title={t('Rejected')}
            onPress={async () => {
              const note = await prompt('Rejected', 'Tell us the problem', '');
              if (note !== null) run(() => admin.rejectVerification(u.id, note));
            }}
          />
        </View>
        <View style={{ flex: 1.4 }}>
          <Btn small variant="success" icon="check-decagram" title={t('Verified')} onPress={() => run(() => admin.approveVerification(u.id))} />
        </View>
      </Row>
      <ImageViewer data={view} onClose={() => setView(null)} />
    </Card>
  );
}

function PayoutReq({ job, navigation }) {
  const th = useTheme();
  const { t } = useT();
  const po = job.payout || {};
  return (
    <Card style={{ marginBottom: 12 }}>
      <Row between>
        <Txt bold>{job.workerName}</Txt>
        <Txt size="xs" muted>
          #{job.id.slice(-6).toUpperCase()}
        </Txt>
      </Row>
      <Gap h={6} />
      <Txt size="xxl" bold color={th.colors.success}>
        Rs {money(job.workerShare)}
      </Txt>
      <KV k={t('Total')} v={`Rs ${money(job.total)}`} />
      <KV k={`${t('Commission')} (${job.commissionPct || 0}%)`} v={`Rs ${money(job.commission)}`} />
      <Row between>
        <KV k={t('Payout wallet number')} v={`${po.method || ''} ${po.number || '—'}`} bold />
        {po.number ? <IconBtn name="content-copy" onPress={() => copy(po.number)} /> : null}
      </Row>
      <Gap h={8} />
      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <Btn small variant="ghost" title={t('Details')} onPress={() => navigation.navigate('AdminJob', { id: job.id })} />
        </View>
        <View style={{ flex: 1.4 }}>
          <Btn
            small
            variant="success"
            icon="bank-transfer-out"
            title={t('Paid out')}
            onPress={async () => {
              const tid = await prompt('Paid out', `${t('Transaction ID')} (${po.method || ''} ${po.number || ''})`, '');
              if (tid === null) return;
              if (normalizeTid(tid).length < 4) return toast('Enter transaction ID', 'error');
              run(() => admin.markPayoutPaid(job, tid));
            }}
          />
        </View>
      </Row>
    </Card>
  );
}

function DisputeReq({ job, navigation }) {
  const th = useTheme();
  const { t } = useT();
  const resolve = async () => {
    const outcome = await choose('Disputed', [
      { label: 'Completed', value: 'complete', icon: 'check-circle-outline' },
      { label: 'Cancelled', value: 'cancel', icon: 'close-circle-outline' },
      { label: 'Open', value: 'reopen', icon: 'restore' },
    ]);
    if (!outcome) return;
    const note = await prompt('Details', '', '');
    if (note === null) return;
    run(() => admin.resolveDispute(job, { outcome, note }));
  };
  return (
    <Card style={{ marginBottom: 12, borderLeftWidth: 4, borderLeftColor: th.colors.danger }}>
      <Row between>
        <Tag label={job.dispute?.kind === 'guarantee' ? t('Guarantee claim') : t('Disputed')} color={th.colors.danger} />
        <Txt size="xs" muted>
          {timeAgo(job.dispute?.at, Date.now(), t)}
        </Txt>
      </Row>
      <Gap h={6} />
      <Txt>{job.dispute?.text}</Txt>
      <KV k={t('Client')} v={job.clientName} />
      <KV k={t('Worker')} v={job.workerName || '—'} />
      <KV k={t('Total')} v={`Rs ${money((job.price || 0) + (job.partsTotal || 0))}`} />
      <Gap h={8} />
      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <Btn small variant="secondary" icon="chat-outline" title={t('Chat')} onPress={() => navigation.navigate('AdminJob', { id: job.id })} />
        </View>
        <View style={{ flex: 1 }}>
          <Btn small title={t('Confirm')} onPress={resolve} />
        </View>
      </Row>
    </Card>
  );
}

function SosReq({ s, navigation }) {
  const th = useTheme();
  const { t } = useT();
  return (
    <Card style={{ marginBottom: 12, borderWidth: 2, borderColor: th.colors.danger }}>
      <Row gap={10}>
        <Icon name="alarm-light" size={28} color={th.colors.danger} />
        <View style={{ flex: 1 }}>
          <Txt bold>
            {s.name} ({t(s.role === 'worker' ? 'Worker' : 'Client')})
          </Txt>
          <Txt size="xs" sub>
            {fmtDate(s.at, true)} • {timeAgo(s.at, Date.now(), t)}
          </Txt>
        </View>
      </Row>
      <Gap h={10} />
      <Row gap={8} wrap>
        {s.phone ? <Btn small full={false} icon="phone" variant="danger" title={s.phone} onPress={() => Linking.openURL(`tel:${s.phone}`)} /> : null}
        {Number.isFinite(s.lat) ? (
          <Btn small full={false} icon="map-marker" variant="outline" title={t('Live map')} onPress={() => Linking.openURL(`https://maps.google.com/?q=${s.lat},${s.lng}`)} />
        ) : null}
        {s.jobId ? <Btn small full={false} variant="ghost" title={t('Details')} onPress={() => navigation.navigate('AdminJob', { id: s.jobId })} /> : null}
      </Row>
      <Gap h={8} />
      <Btn small variant="success" title={t('Done')} onPress={() => run(() => admin.resolveItem('sos', s.id))} />
    </Card>
  );
}

function ReportReq({ r, navigation }) {
  const { t } = useT();
  return (
    <Card style={{ marginBottom: 12 }}>
      <Txt bold>{t(r.reason)}</Txt>
      {r.text ? (
        <Txt size="s" style={{ marginTop: 4 }}>
          {r.text}
        </Txt>
      ) : null}
      <KV k="By" v={r.byName} />
      <KV k="Against" v={r.targetName} />
      <Gap h={8} />
      <Row gap={10}>
        <View style={{ flex: 1 }}>
          <Btn small variant="secondary" title={t('View')} onPress={() => navigation.navigate('AdminUser', { id: r.target })} />
        </View>
        {r.jobId ? (
          <View style={{ flex: 1 }}>
            <Btn small variant="ghost" title={t('Jobs')} onPress={() => navigation.navigate('AdminJob', { id: r.jobId })} />
          </View>
        ) : null}
        <View style={{ flex: 1 }}>
          <Btn small title={t('Done')} onPress={() => run(() => admin.resolveItem('reports', r.id))} />
        </View>
      </Row>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Live map
// ---------------------------------------------------------------------
export function AdminMapScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const [workers, setWorkers] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [sos, setSos] = useState([]);
  const [show, setShow] = useState({ worker: true, job: true, active: true, sos: true });
  useEffect(() => {
    const a = admin.onlineWorkers(setWorkers);
    const b = admin.activeJobs(setJobs);
    const c = admin.openSOS(setSos);
    return () => {
      a();
      b();
      c();
    };
  }, []);
  const nowT = useNow(30000);
  const openJobs = jobs.filter((j) => j.status === 'open' && j.expiresAt > nowT);
  const activeJobs = jobs.filter((j) => ACTIVE_STATUSES.includes(j.status));
  const points = [
    ...(show.worker ? workers.map((w) => ({ id: w.id, lat: w.lat, lng: w.lng, kind: 'worker' })) : []),
    ...(show.job ? openJobs.map((j) => ({ id: j.id, lat: j.lat, lng: j.lng, kind: 'job' })) : []),
    ...(show.active ? activeJobs.map((j) => ({ id: j.id, lat: Number.isFinite(j.wLat) ? j.wLat : j.lat, lng: Number.isFinite(j.wLng) ? j.wLng : j.lng, kind: 'active' })) : []),
    ...(show.sos ? sos.map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, kind: 'sos' })) : []),
  ];
  const toggle = (k) => setShow((s) => ({ ...s, [k]: !s[k] }));
  return (
    <Screen edges={['top']}>
      <Txt size="xxl" bold>
        {t('Live map')}
      </Txt>
      <Gap h={10} />
      <Row wrap gap={8}>
        <Chip small icon="account-hard-hat" label={`${t('Online')} ${workers.length}`} selected={show.worker} onPress={() => toggle('worker')} />
        <Chip small icon="home" label={`${t('Open')} ${openJobs.length}`} selected={show.job} color={th.colors.info} onPress={() => toggle('job')} />
        <Chip small icon="progress-wrench" label={`${t('Accepted')} ${activeJobs.length}`} selected={show.active} color={th.colors.warning} onPress={() => toggle('active')} />
        <Chip small icon="alarm-light" label={`SOS ${sos.length}`} selected={show.sos} color={th.colors.danger} onPress={() => toggle('sos')} />
      </Row>
      <Gap h={12} />
      <PointsMap
        points={points}
        height={460}
        onPressPoint={(p) => {
          if (p.kind === 'worker') navigation.navigate('AdminUser', { id: p.id });
          else if (p.kind === 'sos') navigation.navigate('AdminTabs', { screen: 'ARequests' });
          else navigation.navigate('AdminJob', { id: p.id });
        }}
      />
      <Gap h={12} />
      <Btn variant="secondary" icon="format-list-bulleted" title={t('Jobs')} onPress={() => navigation.navigate('AdminJobs')} />
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------
export function AdminUsersScreen({ navigation }) {
  const { t } = useT();
  const [role, setRole] = useState('all');
  const [max, setMax] = useState(30);
  const [list, setList] = useState(null);
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  useEffect(() => admin.recentUsers(role, max, setList), [role, max]);
  const search = async () => {
    if (!q.trim()) return setResults(null);
    setResults((await run(() => admin.searchUsers(q), null)) || []);
  };
  const shown = results || list;
  return (
    <Screen edges={['top']}>
      <Txt size="xxl" bold>
        {t('Users')}
      </Txt>
      <Gap h={10} />
      <Input value={q} onChangeText={setQ} placeholder={`${t('Email')} / ${t('Phone number')} / ${t('Full name')}`} icon="magnify" autoCapitalize="none" onSubmitEditing={search} returnKeyType="search" />
      <Row wrap gap={8}>
        {['all', 'client', 'worker', 'admin'].map((r) => (
          <Chip
            key={r}
            small
            label={t(r === 'all' ? 'All' : r === 'client' ? 'Client' : r === 'worker' ? 'Worker' : 'Admin')}
            selected={role === r && !results}
            onPress={() => {
              setResults(null);
              setRole(r);
            }}
          />
        ))}
      </Row>
      <Gap h={12} />
      {shown === null ? (
        <SkeletonList n={3} />
      ) : !shown.length ? (
        <Empty icon="account-search-outline" />
      ) : (
        shown.map((u) => <UserRow key={u.id} u={u} onPress={() => navigation.navigate('AdminUser', { id: u.id })} />)
      )}
      {!results && (list || []).length >= max ? <Btn variant="ghost" title={t('Load more')} onPress={() => setMax(max + 30)} /> : null}
    </Screen>
  );
}

function UserRow({ u, onPress }) {
  const th = useTheme();
  const { t } = useT();
  return (
    <Card onPress={onPress} style={{ marginBottom: 8 }}>
      <Row gap={12}>
        <Avatar base64={u.photo} name={u.name} />
        <View style={{ flex: 1 }}>
          <Txt semi numberOfLines={1}>
            {u.name}
          </Txt>
          <Txt size="xs" sub numberOfLines={1}>
            {u.email || ''} {u.phone ? `• ${u.phone}` : ''}
          </Txt>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Tag label={t(u.role === 'worker' ? 'Worker' : u.role === 'admin' ? 'Admin' : 'Client')} />
          {u.status && u.status !== 'active' ? <Tag label={u.status} color={th.colors.danger} /> : null}
          {u.verification === 'pending' ? <Tag label={t('Under review')} color={th.colors.warning} /> : null}
        </View>
      </Row>
    </Card>
  );
}

export function AdminUserScreen({ navigation, route }) {
  const th = useTheme();
  const { t, pick } = useT();
  const id = route?.params?.id;
  const settings = useSession((s) => s.settings);
  const [data, setData] = useState(null);
  const [jobs, setJobs] = useState([]);
  const [docs, setDocs] = useState(null);
  const [view, setView] = useState(null);
  const reload = useCallback(async () => setData(await admin.getUser(id).catch(() => ({ user: null, profile: null }))), [id]);
  useEffect(() => {
    reload();
  }, [reload]);
  const role = data?.user?.role;
  useEffect(() => (id && role ? admin.userJobs(id, role, setJobs) : undefined), [id, role]);
  if (!data) return <Loading />;
  const { user: u, profile: p } = data;
  if (!u && !p) {
    return (
      <Screen padded={false}>
        <Header title="" onBack={() => navigation.goBack()} />
        <Empty icon="account-question-outline" />
      </Screen>
    );
  }
  const acc = u ? workerAccess(u, settings) : null;
  const cat = findCategory(settings, p?.cat);
  const act = async (fn, ok) => {
    await run(fn, ok);
    reload();
  };

  const actions = async () => {
    const opts = [
      { label: 'Notifications', value: 'notify', icon: 'bell-plus-outline' },
      { label: 'Edit', value: 'edit', icon: 'pencil-outline' },
    ];
    if (u?.role === 'worker') {
      opts.push({ label: 'Subscription', value: 'sub', icon: 'crown-outline' });
      opts.push({ label: 'Commission', value: 'commission', icon: 'percent-outline' });
      opts.push({ label: 'Free trial', value: 'trial', icon: 'gift-outline' });
      opts.push({ label: 'Verification', value: 'verify', icon: 'card-account-details-outline' });
    }
    if (u?.role !== 'admin') {
      opts.push({ label: u?.role === 'worker' ? 'Client' : 'Worker', value: 'role', icon: 'swap-horizontal' });
      opts.push(u?.status === 'active' ? { label: 'Block user', value: 'block', icon: 'cancel', danger: true } : { label: 'Unblock', value: 'unblock', icon: 'account-check-outline' });
      opts.push({ label: 'Delete', value: 'delete', icon: 'delete-forever', danger: true });
    }
    const v = await choose(u?.name || p?.name, opts);
    if (!v) return;
    if (v === 'notify') {
      const msg = await prompt('Notifications', '', '');
      if (msg) act(() => notifyUser(id, { title: 'HomeDrive', body: msg }), 'Send');
    }
    if (v === 'edit') {
      const field = await choose('Edit', [
        { label: 'Full name', value: 'name' },
        { label: 'Phone number', value: 'phone' },
        { label: 'Payout wallet number', value: 'payoutNumber' },
      ]);
      if (!field) return;
      const val = await prompt('Edit', field, '');
      if (val === null) return;
      const userPatch = { [field]: val.trim() };
      const profPatch = field === 'name' ? { name: val.trim(), nameLower: val.trim().toLowerCase() } : {};
      act(() => admin.updateUser(id, userPatch, profPatch));
    }
    if (v === 'sub') {
      const days = await choose('Subscription', [7, 30, 90, 180, 365].map((d) => ({ label: `+ ${d} d`, value: d })).concat([{ label: 'Remove', value: -1, danger: true }]));
      if (!days) return;
      if (days === -1) act(() => admin.updateUser(id, { subUntil: 0 }));
      else act(() => admin.giveSubscription(id, days));
    }
    if (v === 'commission') {
      const val = await prompt('Commission', `% (empty = ${settings.commissionPct}%)`, '');
      if (val === null) return;
      const pct = val.trim() === '' ? null : Math.max(0, Math.min(100, toNum(val, settings.commissionPct)));
      act(() => admin.updateUser(id, { customCommissionPct: pct }));
    }
    if (v === 'trial') {
      const kind = await choose('Free trial', [
        { label: '+ 2 d', value: 'd2' },
        { label: '+ 7 d', value: 'd7' },
        { label: '+ 30 d', value: 'd30' },
        { label: '1 order', value: 'o1' },
        { label: '3 orders', value: 'o3' },
        { label: 'Remove', value: 'none', danger: true },
      ]);
      if (!kind) return;
      const patch =
        kind === 'none'
          ? { trialKind: 'none', trialEndsAt: 0, trialOrdersLeft: 0 }
          : kind[0] === 'd'
            ? { trialKind: 'days', trialEndsAt: Date.now() + Number(kind.slice(1)) * DAY, trialOrdersLeft: 0, trialGiven: true }
            : { trialKind: 'orders', trialOrdersLeft: Number(kind.slice(1)), trialEndsAt: 0, trialGiven: true };
      act(() => admin.updateUser(id, patch));
    }
    if (v === 'verify') {
      const val = await choose('Verification', [
        { label: 'Verified', value: 'approve', icon: 'check-decagram' },
        { label: 'Rejected', value: 'reject', icon: 'close-octagon-outline', danger: true },
      ]);
      if (val === 'approve') act(() => admin.approveVerification(id));
      if (val === 'reject') {
        const note = await prompt('Rejected', '', '');
        if (note !== null) act(() => admin.rejectVerification(id, note));
      }
    }
    if (v === 'role') {
      const to = u.role === 'worker' ? 'client' : 'worker';
      if (await confirm('Are you sure?', `${u.role} → ${to}`)) act(() => admin.updateUser(id, { role: to, verification: to === 'worker' ? 'none' : 'n/a' }, { role: to, verified: false, online: false }));
    }
    if (v === 'block') {
      const reason = await prompt('Block user', '', '');
      if (reason !== null) act(() => admin.setUserStatus(id, 'blocked', reason));
    }
    if (v === 'unblock') act(() => admin.setUserStatus(id, 'active', ''));
    if (v === 'delete') {
      if (await confirm('Delete', 'This permanently deletes your account and data.', { danger: true, okText: 'Delete' })) act(() => admin.deleteUser(id));
    }
  };

  return (
    <Screen padded={false}>
      <Header title={u?.name || p?.name} subtitle={u?.email} onBack={() => navigation.goBack()} right={<IconBtn name="dots-vertical" onPress={actions} />} />
      <View style={{ paddingHorizontal: 16 }}>
        <Card>
          <Row gap={14}>
            <Avatar base64={p?.photo} name={u?.name} size={64} />
            <View style={{ flex: 1 }}>
              <Row gap={6} wrap>
                <Tag label={t(u?.role === 'worker' ? 'Worker' : u?.role === 'admin' ? 'Admin' : 'Client')} />
                <StatusPill status={u?.status === 'active' ? 'approved' : 'rejected'} label={u?.status} />
                {p?.online ? <Tag label={t('Online')} color={th.colors.success} /> : null}
              </Row>
              <Gap h={4} />
              <Txt size="s" sub>
                ★ {avgRating(p) || '—'} ({p?.ratingCount || 0}) • {p?.jobsDone || 0} {t('jobs done')} • {p?.cancels || 0} ✕
              </Txt>
            </View>
          </Row>
          <Divider />
          <KV k={t('Email')} v={u?.email} />
          <KV k={t('Phone number')} v={u?.phone || '—'} />
          <KV k="Joined" v={fmtDate(u?.createdAt, true)} />
          {u?.statusReason ? <KV k="Reason" v={u.statusReason} /> : null}
          {u?.role === 'worker' ? (
            <>
              <Divider />
              <KV k={t('Choose a service')} v={pick(cat) || '—'} />
              <KV k={t('Verification')} v={u.verification} bold />
              <KV k={t('Payout wallet number')} v={`${u.payoutMethod || ''} ${u.payoutNumber || '—'}`} />
              <KV k={t('Subscription')} v={u.subUntil > Date.now() ? fmtDate(u.subUntil) : '—'} />
              <KV k={t('Free trial')} v={u.trialKind === 'orders' ? `${u.trialOrdersLeft} orders` : u.trialEndsAt > Date.now() ? fmtDate(u.trialEndsAt) : '—'} />
              <KV k={t('Commission')} v={`${acc?.pct}%${u.customCommissionPct !== null && u.customCommissionPct !== undefined ? ' (custom)' : ''}`} bold />
              <KV k={t('Work area radius (km)')} v={String(p?.radiusKm || '—')} />
            </>
          ) : null}
        </Card>
        {u?.role === 'worker' ? (
          <>
            <Gap h={10} />
            {!docs ? (
              <Btn small variant="secondary" icon="card-account-details-outline" title={`${t('View')} CNIC`} onPress={async () => setDocs((await run(() => admin.getVerification(id), null)) || {})} />
            ) : (
              <Row gap={8}>
                {['front', 'back', 'selfie'].map((k) =>
                  docs[k] ? <B64Image key={k} data={docs[k]} style={{ width: 96, height: 96, borderRadius: 10 }} onPress={() => setView(docs[k])} /> : null,
                )}
                {!docs.front ? <Txt sub>—</Txt> : null}
              </Row>
            )}
            <Gap h={8} />
            <Btn small variant="ghost" icon="account-eye-outline" title={t('Reviews')} onPress={() => navigation.navigate('WorkerProfile', { id })} />
          </>
        ) : null}
        <SectionTitle>{t('Jobs')}</SectionTitle>
        {!jobs.length ? (
          <Txt sub>{t('Nothing here yet')}</Txt>
        ) : (
          jobs.map((j) => <AdminJobRow key={j.id} job={j} onPress={() => navigation.navigate('AdminJob', { id: j.id })} />)
        )}
        <Gap h={20} />
      </View>
      <ImageViewer data={view} onClose={() => setView(null)} />
    </Screen>
  );
}

function AdminJobRow({ job, onPress }) {
  const { t, pick } = useT();
  const settings = useSession((s) => s.settings);
  const sub = findSub(settings, job.cat, job.sub);
  const cat = findCategory(settings, job.cat);
  const label = statusLabel(job.status, job);
  return (
    <Card onPress={onPress} style={{ marginBottom: 8 }}>
      <Row between>
        <View style={{ flex: 1 }}>
          <Txt semi numberOfLines={1}>
            {pick(sub) || pick(cat)}
          </Txt>
          <Txt size="xs" sub numberOfLines={1}>
            {job.clientName} → {job.workerName || '—'} • {fmtDate(job.createdAt, true)}
          </Txt>
        </View>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Txt bold>Rs {money(job.price || job.offer)}</Txt>
          <StatusPill status={label === 'Expired' ? 'cancelled' : job.status} label={label} />
          {job.pay?.status && job.pay.status !== 'unpaid' ? <Tag label={t(job.pay.status === 'paid' ? 'Paid' : 'Payment pending')} /> : null}
        </View>
      </Row>
    </Card>
  );
}

// ---------------------------------------------------------------------
// Jobs list + job detail (full access incl. chat)
// ---------------------------------------------------------------------
export function AdminJobsScreen({ navigation }) {
  const { t } = useT();
  const [max, setMax] = useState(30);
  const [list, setList] = useState(null);
  const [filter, setFilter] = useState('all');
  useEffect(() => admin.recentJobs(max, setList), [max]);
  const shown = (list || []).filter((j) => filter === 'all' || (filter === 'active' ? ACTIVE_STATUSES.includes(j.status) : j.status === filter));
  return (
    <Screen padded={false}>
      <Header title={t('Jobs')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        <Row wrap gap={8}>
          {['all', 'open', 'active', 'done', 'completed', 'disputed', 'cancelled'].map((f) => (
            <Chip key={f} small label={t(f === 'all' ? 'All' : f === 'active' ? 'Accepted' : statusLabel(f))} selected={filter === f} onPress={() => setFilter(f)} />
          ))}
        </Row>
        <Gap h={12} />
        {list === null ? <SkeletonList n={3} /> : !shown.length ? <Empty /> : shown.map((j) => <AdminJobRow key={j.id} job={j} onPress={() => navigation.navigate('AdminJob', { id: j.id })} />)}
        {(list || []).length >= max ? <Btn variant="ghost" title={t('Load more')} onPress={() => setMax(max + 30)} /> : null}
      </View>
    </Screen>
  );
}

export function AdminJobScreen({ navigation, route }) {
  const th = useTheme();
  const { t, pick } = useT();
  const id = route?.params?.id;
  const settings = useSession((s) => s.settings);
  const [job, setJob] = useState(undefined);
  const [offers, setOffers] = useState([]);
  const [msgs, setMsgs] = useState([]);
  const [older, setOlder] = useState([]);
  const [media, setMedia] = useState(null);
  const [view, setView] = useState(null);
  const [text, setText] = useState('');
  useEffect(() => (id ? subscribeJob(id, setJob) : undefined), [id]);
  useEffect(() => (id ? subscribeOffers(id, setOffers) : undefined), [id]);
  useEffect(() => (id ? subscribeMessages(id, 100, setMsgs) : undefined), [id]);
  const all = useMemo(() => {
    const seen = new Set();
    return [...msgs, ...older].filter((m) => (seen.has(m.id) ? false : (seen.add(m.id), true))).sort((a, b) => a.at - b.at);
  }, [msgs, older]);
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

  const actions = async () => {
    const v = await choose('Edit', [
      { label: 'Completed', value: 'completed', icon: 'check-circle-outline' },
      { label: 'Cancelled', value: 'cancelled', icon: 'close-circle-outline' },
      { label: 'Open', value: 'open', icon: 'restore' },
      { label: 'Accepted', value: 'price', icon: 'cash-edit' },
      { label: 'Delete', value: 'delete', icon: 'delete-forever', danger: true },
    ]);
    if (!v) return;
    if (v === 'completed') run(() => admin.updateJob(job.id, { status: 'completed', completedAt: job.completedAt || Date.now(), completedBy: 'admin', guaranteeUntil: Date.now() + settings.guaranteeDays * DAY }));
    if (v === 'cancelled') run(() => admin.updateJob(job.id, { status: 'cancelled', cancel: { by: 'admin', reason: 'Admin', at: Date.now() } }));
    if (v === 'open') run(() => admin.updateJob(job.id, { status: 'open', workerId: '', workerName: '', workerPhone: '', price: 0, expiresAt: Date.now() + settings.offerTimeoutSec * 1000 }));
    if (v === 'price') {
      const val = await prompt('Accepted', 'Rs', String(job.price || job.offer));
      if (val !== null && toNum(val) > 0) run(() => admin.updateJob(job.id, { price: Math.round(toNum(val)) }));
    }
    if (v === 'delete' && (await confirm('Delete', 'Are you sure?', { danger: true, okText: 'Delete' }))) {
      await run(() => admin.deleteJob(job.id));
      navigation.goBack();
    }
  };

  return (
    <Screen padded={false}>
      <Header title={pick(sub) || pick(cat)} subtitle={`#${job.id.slice(-6).toUpperCase()}`} onBack={() => navigation.goBack()} right={<IconBtn name="dots-vertical" onPress={actions} />} />
      <View style={{ paddingHorizontal: 16 }}>
        <Card>
          <Row between>
            <StatusPill status={job.status} label={statusLabel(job.status, job)} />
            <Txt size="xs" muted>
              {fmtDate(job.createdAt, true)}
            </Txt>
          </Row>
          <Divider />
          <Pressable onPress={() => navigation.navigate('AdminUser', { id: job.clientId })}>
            <KV k={t('Client')} v={`${job.clientName} • ${job.clientPhone || ''} ›`} />
          </Pressable>
          {job.workerId ? (
            <Pressable onPress={() => navigation.navigate('AdminUser', { id: job.workerId })}>
              <KV k={t('Worker')} v={`${job.workerName} • ${job.workerPhone || ''} ›`} />
            </Pressable>
          ) : null}
          <KV k={t('Address')} v={`${job.address}${job.addressNote ? ` (${job.addressNote})` : ''}`} />
          <KV k={t('Your price')} v={`Rs ${money(job.offer)}`} />
          <KV k={t('Accepted')} v={job.price ? `Rs ${money(job.price)}` : '—'} bold />
          {(job.parts || []).length ? <KV k={t('Parts used')} v={(job.parts || []).map((p) => `${p.name} ${p.cost}`).join(', ') + (job.partsTotal ? ' ✓' : ' ⏳')} /> : null}
          <KV k={t('Payment')} v={job.pay?.status || 'unpaid'} />
          {job.commission !== undefined ? <KV k={`${t('Commission')} (${job.commissionPct || 0}%)`} v={`Rs ${money(job.commission)}`} /> : null}
          {job.workerShare !== undefined ? <KV k={t('Your share')} v={`Rs ${money(job.workerShare)} • ${job.payout?.status || ''}`} /> : null}
          {job.cancel ? <KV k={t('Cancelled')} v={`${job.cancel.by}: ${job.cancel.reason}`} /> : null}
          {job.dispute ? <KV k={t('Disputed')} v={`${job.dispute.text} (${job.dispute.status})`} /> : null}
          <Row gap={8} style={{ marginTop: 8 }} wrap>
            {job.clientPhone ? <Btn small full={false} icon="phone" variant="secondary" title={t('Client')} onPress={() => Linking.openURL(`tel:${job.clientPhone}`)} /> : null}
            {job.workerPhone ? <Btn small full={false} icon="phone" variant="secondary" title={t('Worker')} onPress={() => Linking.openURL(`tel:${job.workerPhone}`)} /> : null}
            <Btn small full={false} icon="map-marker" variant="ghost" title={t('Address')} onPress={() => Linking.openURL(`https://maps.google.com/?q=${job.lat},${job.lng}`)} />
          </Row>
        </Card>
        <Gap h={10} />
        <Card>
          <Txt>{job.desc || '—'}</Txt>
          {media === null ? (
            <Btn small variant="ghost" icon="image-multiple-outline" title={t('Photos')} onPress={async () => setMedia((await run(() => getJobMedia(job.id), null)) || [])} />
          ) : (
            <Row wrap gap={8} style={{ marginTop: 8 }}>
              {media.map((m) =>
                m.kind === 'voice' ? (
                  <View key={m.id} style={{ width: '100%' }}>
                    <VoicePlayer data={m.data} dur={m.dur} id={`adm_${m.id}`} />
                  </View>
                ) : (
                  <B64Image key={m.id} data={m.data} style={{ width: 90, height: 90, borderRadius: 10 }} onPress={() => setView(m.data)} />
                ),
              )}
            </Row>
          )}
        </Card>
        {job.status !== 'open' ? (
          <>
            <Gap h={10} />
            <Card>
              <Timeline job={job} />
            </Card>
          </>
        ) : null}
        {offers.length ? (
          <>
            <SectionTitle>{t('Offers')}</SectionTitle>
            {offers.map((o) => (
              <Card key={o.id} style={{ marginBottom: 8 }}>
                <Row between>
                  <Txt semi>{o.workerName}</Txt>
                  <Txt bold>Rs {money(o.price)}</Txt>
                </Row>
                <Txt size="xs" sub>
                  {o.distKm ?? '—'} km • ETA {o.eta} {t('min')} • {o.note}
                </Txt>
              </Card>
            ))}
          </>
        ) : null}

        <SectionTitle right={<Txt size="xs" muted>{all.length}</Txt>}>{t('Chat')}</SectionTitle>
        {all.length >= 100 && !older.length ? (
          <Btn small variant="ghost" title={t('Load more')} onPress={async () => setOlder((await run(() => loadOlderMessages(job.id, all[0].at, 100), null)) || [])} />
        ) : null}
        {!all.length ? (
          <Txt sub>{t('Nothing here yet')}</Txt>
        ) : (
          all.map((m) => (
            <View key={m.id} style={{ marginBottom: 8, padding: 10, borderRadius: 12, backgroundColor: m.flagged ? `${th.colors.warning}25` : th.colors.card }}>
              <Row between>
                <Txt size="xs" bold color={m.role === 'admin' ? th.colors.warning : m.role === 'worker' ? th.colors.primary : th.colors.info}>
                  {m.role === 'admin' ? 'HomeDrive' : m.role === 'worker' ? job.workerName : job.clientName}
                  {m.flagged ? ' ⚠' : ''}
                </Txt>
                <Txt size="xs" muted>
                  {fmtDate(m.at, true)}
                </Txt>
              </Row>
              {m.type === 'image' ? (
                <B64Image data={m.data} style={{ width: 160, height: 160, borderRadius: 10, marginTop: 4 }} onPress={() => setView(m.data)} />
              ) : m.type === 'voice' ? (
                <VoicePlayer data={m.data} dur={m.dur} id={`adm_${m.id}`} compact />
              ) : (
                <Txt selectable>{m.text}</Txt>
              )}
            </View>
          ))
        )}
        <Input value={text} onChangeText={setText} placeholder={t('Type a message')} multiline maxLength={2000} />
        <Btn
          small
          title={`${t('Send')} (HomeDrive)`}
          icon="send"
          onPress={async () => {
            if (!text.trim()) return;
            const v = text;
            setText('');
            await run(() => sendMessage(job, { type: 'text', text: v }), null);
          }}
        />
        <Gap h={24} />
      </View>
      <ImageViewer data={view} onClose={() => setView(null)} />
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------
export function AdminMoneyScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const [period, setPeriod] = useState('month');
  const [sum, setSum] = useState(null);
  const [counts, setCounts] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [max, setMax] = useState(50);
  const from = useMemo(() => {
    const d = new Date();
    d.setHours(0, 0, 0, 0);
    if (period === 'today') return d.getTime();
    if (period === 'week') return d.getTime() - 6 * DAY;
    if (period === 'month') return d.getTime() - 29 * DAY;
    return 0;
  }, [period]);
  const load = useCallback(async () => {
    setSum(null);
    setSum(await admin.moneySummary(from));
  }, [from]);
  useEffect(() => {
    load();
  }, [load]);
  useEffect(() => {
    admin.counts().then(setCounts);
  }, []);
  useEffect(() => admin.ledger(max, setLedger), [max]);
  const icon = { commission: 'percent', subscription: 'crown', payout: 'bank-transfer-out', collected: 'cash-plus' };
  return (
    <Screen edges={['top']}>
      <Row between>
        <Txt size="xxl" bold>
          {t('Money')}
        </Txt>
        <IconBtn name="refresh" onPress={load} />
      </Row>
      <Gap h={10} />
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
      <Gap h={12} />
      {!sum ? (
        <SkeletonList n={2} />
      ) : (
        <>
          <Card style={{ backgroundColor: th.colors.primary }}>
            <Txt color="#ffffffcc">{t('Earnings')}</Txt>
            <Txt size="hero" bold color="#fff">
              Rs {money(sum.earnings)}
            </Txt>
            <Txt color="#ffffffcc" size="s">
              {t('Commission')} Rs {money(sum.commission.total)} • {t('Subscription')} Rs {money(sum.subscription.total)}
            </Txt>
          </Card>
          <Gap h={12} />
          <Row gap={12}>
            <Card style={{ flex: 1 }}>
              <Txt size="xs" sub>
                {t('Payment')}
              </Txt>
              <Txt size="l" bold>
                Rs {money(sum.collected.total)}
              </Txt>
              <Txt size="xs" muted>
                {sum.collected.n}
              </Txt>
            </Card>
            <Card style={{ flex: 1 }}>
              <Txt size="xs" sub>
                {t('Paid out')}
              </Txt>
              <Txt size="l" bold color={th.colors.success}>
                Rs {money(sum.payout.total)}
              </Txt>
              <Txt size="xs" muted>
                {sum.payout.n}
              </Txt>
            </Card>
          </Row>
          <Gap h={12} />
          <Card style={{ borderWidth: 1.5, borderColor: th.colors.warning }}>
            <Row between>
              <View>
                <Txt size="xs" sub>
                  {t('Payout pending')}
                </Txt>
                <Txt size="xl" bold color={th.colors.warning}>
                  Rs {money(sum.owed.total)}
                </Txt>
              </View>
              <Btn small full={false} title={`${sum.owed.n} ›`} onPress={() => navigation.navigate('AdminTabs', { screen: 'ARequests' })} />
            </Row>
          </Card>
        </>
      )}
      {counts ? (
        <>
          <SectionTitle>{t('Users')}</SectionTitle>
          <Row gap={10} wrap>
            {[
              ['Client', counts.clients, 'account'],
              ['Worker', counts.workers, 'account-hard-hat'],
              ['Online', counts.online, 'access-point'],
              ['Jobs', counts.jobs, 'briefcase'],
              ['Completed', counts.completed, 'check-circle'],
            ].map(([k, v, ic]) => (
              <Card key={k} style={{ width: '31%', alignItems: 'center', paddingHorizontal: 6 }}>
                <Icon name={ic} size={20} color={th.colors.primary} />
                <Txt size="l" bold>
                  {v}
                </Txt>
                <Txt size="xs" sub center>
                  {t(k)}
                </Txt>
              </Card>
            ))}
          </Row>
        </>
      ) : null}
      <SectionTitle>Ledger</SectionTitle>
      {ledger.map((l) => (
        <Card key={l.id} style={{ marginBottom: 8 }} onPress={l.jobId ? () => navigation.navigate('AdminJob', { id: l.jobId }) : l.userId ? () => navigation.navigate('AdminUser', { id: l.userId }) : undefined}>
          <Row between>
            <Row gap={10}>
              <Icon name={icon[l.type] || 'cash'} size={20} color={l.type === 'payout' ? th.colors.danger : th.colors.success} />
              <View>
                <Txt semi>{l.type}</Txt>
                <Txt size="xs" muted>
                  {fmtDate(l.at, true)} {l.tid ? `• ${l.tid}` : ''}
                </Txt>
              </View>
            </Row>
            <Txt bold color={l.type === 'payout' ? th.colors.danger : th.colors.success}>
              {l.type === 'payout' ? '-' : '+'} Rs {money(l.amount)}
            </Txt>
          </Row>
        </Card>
      ))}
      {ledger.length >= max ? <Btn variant="ghost" title={t('Load more')} onPress={() => setMax(max + 50)} /> : null}
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Business & app settings
// ---------------------------------------------------------------------
function NumField({ label, value, onChange, suffix }) {
  return <Input label={label} value={String(value ?? '')} onChangeText={(v) => onChange(v.replace(/[^0-9.]/g, ''))} keyboardType="decimal-pad" right={suffix ? <Txt sub>{suffix}</Txt> : null} />;
}

function SwitchRow({ label, value, onChange, sub }) {
  return (
    <Row between style={{ paddingVertical: 8 }}>
      <View style={{ flex: 1 }}>
        <Txt semi>{label}</Txt>
        {sub ? (
          <Txt size="xs" sub>
            {sub}
          </Txt>
        ) : null}
      </View>
      <Switch value={!!value} onValueChange={onChange} />
    </Row>
  );
}

export function AdminSettingsScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const current = useSession((s) => s.settings);
  const [s, setS] = useState(() => JSON.parse(JSON.stringify(current)));
  const [catEdit, setCatEdit] = useState(null);
  const set = (patch) => setS((x) => ({ ...x, ...patch }));
  const setPay = (patch) => setS((x) => ({ ...x, payTo: { ...x.payTo, ...patch } }));

  const save = async () => {
    const clean = mergeSettings({
      ...s,
      commissionPct: toNum(s.commissionPct, 10),
      subscriptionPrice: toNum(s.subscriptionPrice, 1000),
      subscriptionDays: toNum(s.subscriptionDays, 30),
      trialValue: toNum(s.trialValue, 0),
      offerTimeoutSec: toNum(s.offerTimeoutSec, 180),
      autoConfirmHours: toNum(s.autoConfirmHours, 24),
      guaranteeDays: toNum(s.guaranteeDays, 7),
      searchRadiusKm: toNum(s.searchRadiusKm, 10),
    });
    await run(() => saveSettings(clean));
  };

  return (
    <Screen
      padded={false}
      footer={
        <View style={{ padding: 12, borderTopWidth: 0.5, borderColor: th.colors.border, backgroundColor: th.colors.card }}>
          <Btn title={t('Save')} icon="content-save" onPress={save} />
        </View>
      }
    >
      <Header title={t('Settings')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        <SectionTitle>{t('Commission')} / {t('Subscription')}</SectionTitle>
        <Card>
          <SwitchRow label={t('Commission')} value={s.commissionOn} onChange={(v) => set({ commissionOn: v })} sub="Workers without subscription/trial pay this % of labour" />
          {s.commissionOn ? <NumField label="%" value={s.commissionPct} onChange={(v) => set({ commissionPct: v })} suffix="%" /> : null}
          <Divider />
          <SwitchRow label={t('Subscription')} value={s.subscriptionOn} onChange={(v) => set({ subscriptionOn: v })} sub="Subscribed workers pay 0% commission" />
          {s.subscriptionOn ? (
            <Row gap={10}>
              <View style={{ flex: 1 }}>
                <NumField label="Rs" value={s.subscriptionPrice} onChange={(v) => set({ subscriptionPrice: v })} />
              </View>
              <View style={{ flex: 1 }}>
                <NumField label="Days" value={s.subscriptionDays} onChange={(v) => set({ subscriptionDays: v })} suffix="d" />
              </View>
            </Row>
          ) : null}
          {!s.commissionOn && !s.subscriptionOn ? <Banner icon="information-outline" text="Both OFF = platform is free for workers" /> : null}
        </Card>

        <SectionTitle>{t('Free trial')}</SectionTitle>
        <Card>
          <Segmented
            value={s.trialType}
            onChange={(v) => set({ trialType: v })}
            options={[
              { value: 'none', label: 'None' },
              { value: 'days', label: 'Days' },
              { value: 'orders', label: 'Orders' },
            ]}
          />
          {s.trialType !== 'none' ? (
            <>
              <Gap h={12} />
              <Row wrap gap={8}>
                {(s.trialType === 'days' ? [2, 5, 7, 10, 30] : [1, 2, 3, 5]).map((v) => (
                  <Chip key={v} small label={`${v} ${s.trialType === 'days' ? 'd' : 'orders'}`} selected={Number(s.trialValue) === v} onPress={() => set({ trialValue: v })} />
                ))}
              </Row>
              <Gap h={8} />
              <NumField label="Custom" value={s.trialValue} onChange={(v) => set({ trialValue: v })} />
              <Txt size="xs" muted>
                Given once when a worker's ID is approved.
              </Txt>
            </>
          ) : null}
        </Card>

        <SectionTitle>{t('Jobs')}</SectionTitle>
        <Card>
          <Txt size="s" semi sub>
            Offer timer
          </Txt>
          <Row wrap gap={8} style={{ marginVertical: 8 }}>
            {[60, 120, 180, 300, 600].map((v) => (
              <Chip key={v} small label={`${v / 60} ${t('min')}`} selected={Number(s.offerTimeoutSec) === v} onPress={() => set({ offerTimeoutSec: v })} />
            ))}
          </Row>
          <Row gap={10}>
            <View style={{ flex: 1 }}>
              <NumField label="Auto-complete (h)" value={s.autoConfirmHours} onChange={(v) => set({ autoConfirmHours: v })} />
            </View>
            <View style={{ flex: 1 }}>
              <NumField label="Guarantee (d)" value={s.guaranteeDays} onChange={(v) => set({ guaranteeDays: v })} />
            </View>
          </Row>
          <NumField label={t('Work area radius (km)')} value={s.searchRadiusKm} onChange={(v) => set({ searchRadiusKm: v })} suffix="km" />
        </Card>

        <SectionTitle>{t('Payment')}</SectionTitle>
        <Card>
          <Input label={t('Account name')} value={s.payTo?.name} onChangeText={(v) => setPay({ name: v })} />
          <Input label={t('Phone number')} value={s.payTo?.number} onChangeText={(v) => setPay({ number: v })} keyboardType="phone-pad" />
          <Input label={t('Method')} value={(s.payTo?.methods || []).join(', ')} onChangeText={(v) => setPay({ methods: v.split(',').map((x) => x.trim()).filter(Boolean) })} hint="Easypaisa, JazzCash" />
          <SwitchRow label={t('Pay online (demo)')} value={s.demoGatewayOn} onChange={(v) => set({ demoGatewayOn: v })} />
        </Card>

        <SectionTitle>{t('Check for updates')}</SectionTitle>
        <Card>
          <Txt size="xs" muted>
            This app: {appVersion()}
          </Txt>
          <Row gap={10}>
            <View style={{ flex: 1 }}>
              <Input label="Latest" value={s.latestVersion} onChangeText={(v) => set({ latestVersion: v })} />
            </View>
            <View style={{ flex: 1 }}>
              <Input label="Minimum" value={s.minVersion} onChangeText={(v) => set({ minVersion: v })} />
            </View>
          </Row>
          <SwitchRow label={t('Update required')} value={s.forceUpdate} onChange={(v) => set({ forceUpdate: v })} sub="Users below Latest must update" />
          <Input label="Message (English)" value={s.updateMessage?.en || (typeof s.updateMessage === 'string' ? s.updateMessage : '')} onChangeText={(v) => set({ updateMessage: { ...(typeof s.updateMessage === 'object' ? s.updateMessage : {}), en: v } })} />
          <Input label="Message (اردو)" value={s.updateMessage?.ur || ''} onChangeText={(v) => set({ updateMessage: { ...(typeof s.updateMessage === 'object' ? s.updateMessage : {}), ur: v } })} />
        </Card>

        <SectionTitle>{t('Under maintenance')}</SectionTitle>
        <Card>
          <SwitchRow label={t('Under maintenance')} value={s.maintenance} onChange={(v) => set({ maintenance: v })} sub="Everyone except admin sees the maintenance screen" />
          <Input label="Message (English)" value={s.maintenanceMessage?.en || ''} onChangeText={(v) => set({ maintenanceMessage: { ...(typeof s.maintenanceMessage === 'object' ? s.maintenanceMessage : {}), en: v } })} />
          <Input label="Message (اردو)" value={s.maintenanceMessage?.ur || ''} onChangeText={(v) => set({ maintenanceMessage: { ...(typeof s.maintenanceMessage === 'object' ? s.maintenanceMessage : {}), ur: v } })} />
        </Card>

        <SectionTitle right={<IconBtn name="plus" onPress={() => set({ banners: [...(s.banners || []), { en: '', ur: '' }] })} />}>Banners</SectionTitle>
        {(s.banners || []).map((b, i) => (
          <Card key={i} style={{ marginBottom: 8 }}>
            <Input label="English" value={b.en} onChangeText={(v) => set({ banners: s.banners.map((x, j) => (j === i ? { ...x, en: v } : x)) })} />
            <Input label="اردو" value={b.ur} onChangeText={(v) => set({ banners: s.banners.map((x, j) => (j === i ? { ...x, ur: v } : x)) })} />
            <Btn small variant="ghost" color={th.colors.danger} title={t('Remove')} onPress={() => set({ banners: s.banners.filter((_, j) => j !== i) })} />
          </Card>
        ))}

        <SectionTitle
          right={
            <IconBtn
              name="plus"
              onPress={() => {
                const nc = { id: `c${rid(6).toLowerCase()}`, icon: 'tools', en: 'New service', ur: '', active: true, subs: [{ id: 'other', en: 'Other', ur: '', min: 500, max: 2000 }] };
                set({ categories: [...(s.categories || []), nc] });
                setCatEdit(nc.id);
              }}
            />
          }
        >
          {t('Choose a service')}
        </SectionTitle>
        {(s.categories || []).map((c) => (
          <Card key={c.id} style={{ marginBottom: 8 }} onPress={() => setCatEdit(c.id)}>
            <Row between>
              <Row gap={10}>
                <Icon name={c.icon || 'tools'} size={22} color={c.active === false ? th.colors.muted : th.colors.primary} />
                <Txt semi>
                  {c.en} {c.ur ? `• ${c.ur}` : ''}
                </Txt>
              </Row>
              <Txt size="xs" muted>
                {(c.subs || []).length} • {c.active === false ? 'OFF' : 'ON'}
              </Txt>
            </Row>
          </Card>
        ))}
        <Btn small variant="ghost" icon="restore" title="Reset categories to default" onPress={async () => (await confirm('Are you sure?', '')) && set({ categories: DEFAULT_CATEGORIES })} />
        <Gap h={20} />
      </View>
      <CategoryEditor
        cat={(s.categories || []).find((c) => c.id === catEdit)}
        onClose={() => setCatEdit(null)}
        onChange={(nc) => set({ categories: s.categories.map((c) => (c.id === nc.id ? nc : c)) })}
        onDelete={(cid) => {
          set({ categories: s.categories.filter((c) => c.id !== cid) });
          setCatEdit(null);
        }}
      />
    </Screen>
  );
}

function CategoryEditor({ cat, onClose, onChange, onDelete }) {
  const th = useTheme();
  const { t } = useT();
  if (!cat) return null;
  const upd = (patch) => onChange({ ...cat, ...patch });
  const updSub = (i, patch) => upd({ subs: cat.subs.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  return (
    <Sheet visible={!!cat} onClose={onClose} title="Edit" full>
      <SwitchRow label="Active" value={cat.active !== false} onChange={(v) => upd({ active: v })} />
      <Input label="English" value={cat.en} onChangeText={(v) => upd({ en: v })} />
      <Input label="اردو" value={cat.ur} onChangeText={(v) => upd({ ur: v })} />
      <Input label="Icon (MaterialCommunityIcons name)" value={cat.icon} onChangeText={(v) => upd({ icon: v.trim() })} autoCapitalize="none" right={<Icon name={cat.icon || 'tools'} size={22} color={th.colors.primary} />} />
      <SectionTitle right={<IconBtn name="plus" onPress={() => upd({ subs: [...(cat.subs || []), { id: `s${rid(5).toLowerCase()}`, en: '', ur: '', min: 500, max: 2000 }] })} />}>Problems & rate card</SectionTitle>
      {(cat.subs || []).map((sb, i) => (
        <Card key={sb.id} style={{ marginBottom: 8 }} elevated={false}>
          <Input label="English" value={sb.en} onChangeText={(v) => updSub(i, { en: v })} />
          <Input label="اردو" value={sb.ur} onChangeText={(v) => updSub(i, { ur: v })} />
          <Row gap={10}>
            <View style={{ flex: 1 }}>
              <NumField label="Min Rs" value={sb.min} onChange={(v) => updSub(i, { min: toNum(v, 0) })} />
            </View>
            <View style={{ flex: 1 }}>
              <NumField label="Max Rs" value={sb.max} onChange={(v) => updSub(i, { max: toNum(v, 0) })} />
            </View>
          </Row>
          <Btn small variant="ghost" color={th.colors.danger} title={t('Remove')} onPress={() => upd({ subs: cat.subs.filter((_, j) => j !== i) })} />
        </Card>
      ))}
      <Gap h={10} />
      <Btn title={t('Done')} onPress={onClose} />
      <Gap h={8} />
      <Btn
        title={t('Delete')}
        variant="ghost"
        color={th.colors.danger}
        onPress={async () => {
          if (await confirm('Delete', cat.en, { danger: true, okText: 'Delete' })) onDelete(cat.id);
        }}
      />
      <Txt size="xs" muted center>
        Press Save on the settings screen to publish changes.
      </Txt>
    </Sheet>
  );
}

// ---------------------------------------------------------------------
// Broadcast notification
// ---------------------------------------------------------------------
export function AdminBroadcastScreen({ navigation }) {
  const { t } = useT();
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [role, setRole] = useState('all');
  const send = async () => {
    if (!title.trim()) return toast('Required', 'error');
    if (!(await confirm('Send', `${title}\n${body}`))) return;
    const n = await run(() => admin.broadcast({ title: title.trim(), body: body.trim(), role }), null);
    if (n !== undefined) {
      toast(`${t('Send')}: ${n}`, 'success');
      setTitle('');
      setBody('');
    }
  };
  return (
    <Screen padded={false}>
      <Header title={t('Notifications')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        <Segmented
          value={role}
          onChange={setRole}
          options={[
            { value: 'all', label: t('All') },
            { value: 'client', label: t('Client') },
            { value: 'worker', label: t('Worker') },
          ]}
        />
        <Gap h={14} />
        <Input label="Title" value={title} onChangeText={setTitle} maxLength={80} />
        <Input label={t('Message')} value={body} onChangeText={setBody} multiline maxLength={300} />
        <Btn title={t('Send')} icon="bullhorn" onPress={send} />
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Support ticket (admin side)
// ---------------------------------------------------------------------
export function AdminTicketScreen({ navigation, route }) {
  const id = route?.params?.id;
  return (
    <TicketThread
      navigation={navigation}
      id={id}
      asAdmin
      extraActions={
        <IconBtn
          name="check-all"
          onPress={async () => {
            await run(() => admin.resolveItem('tickets', id));
            navigation.goBack();
          }}
        />
      }
    />
  );
}

// ---------------------------------------------------------------------
// "Settings" tab for admin
// ---------------------------------------------------------------------
export function AdminMoreScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  return (
    <Screen edges={['top']}>
      <Txt size="xxl" bold>
        {t('Settings')}
      </Txt>
      <Txt sub>{me?.email}</Txt>
      <Gap h={14} />
      <Card padded={false} style={{ paddingHorizontal: 16 }}>
        <ListItem icon="tune-variant" title={`${t('Commission')}, ${t('Subscription')}, ${t('Free trial')}`} subtitle={`${t('Payment')} • ${t('Choose a service')} • ${t('Check for updates')}`} onPress={() => navigation.navigate('AdminSettings')} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="briefcase-search-outline" title={t('Jobs')} onPress={() => navigation.navigate('AdminJobs')} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="bullhorn-outline" title={t('Notifications')} subtitle="Broadcast" onPress={() => navigation.navigate('AdminBroadcast')} />
      </Card>
      <SectionTitle>{t('Account')}</SectionTitle>
      <Card padded={false} style={{ paddingHorizontal: 16 }}>
        <SettingsLinks navigation={navigation} />
      </Card>
      <Gap h={18} />
      <Btn title={t('Log out')} icon="logout" variant="outline" color={th.colors.danger} onPress={logOut} />
      <Gap h={10} />
      <Txt size="xs" muted center>
        HomeDrive Admin • v{appVersion()}
      </Txt>
    </Screen>
  );
}