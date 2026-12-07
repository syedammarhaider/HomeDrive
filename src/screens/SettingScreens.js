// =====================================================================
// Account & settings: profile, appearance (6 themes, dark mode, text
// size), language, emergency contacts, password, help/FAQ, support
// tickets, inbox, updates, blocked users, delete account.
// =====================================================================
import React, { useEffect, useState, useCallback } from 'react';
import { View, Pressable, Linking, Share, Switch } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme, usePrefs, THEMES, THEME_IDS } from '../theme';
import { useT, LANGS } from '../i18n';
import { APP } from '../config';
import {
  useSession,
  updateMe,
  logOut,
  changePassword,
  resetPassword,
  deleteMyAccount,
  createTicket,
  subscribeMyTickets,
  subscribeTicketMsgs,
  replyTicket,
  subscribeInbox,
  markInboxRead,
  getProfile,
  toggleBlock,
  pickImage,
  thumbFromBase64,
  normalizePkPhone,
  appVersion,
  updateState,
  openStore,
  checkOtaUpdate,
  avgRating,
  timeAgo,
  fmtDate,
  friendlyError,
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
  Avatar,
  Tag,
  Banner,
  Empty,
  SectionTitle,
  StatusPill,
  ListItem,
  Divider,
  Segmented,
  SkeletonList,
  Loading,
  toast,
  confirm,
  choose,
} from '../components';

// ---------------------------------------------------------------------
// Account tab
// ---------------------------------------------------------------------
export function AccountScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const profile = useSession((s) => s.profile);
  const settings = useSession((s) => s.settings);
  const lang = usePrefs((s) => s.lang);
  const setPref = usePrefs((s) => s.setPref);
  const worker = me?.role === 'worker';
  const client = me?.role === 'client';
  const upd = updateState(settings);

  const switchLang = async () => {
    const v = await choose('Language', LANGS.map((l) => ({ label: l.name, value: l.id, icon: lang === l.id ? 'check-circle' : 'circle-outline' })));
    if (v) {
      setPref({ lang: v });
      updateMe({ lang: v }).catch(() => {});
    }
  };

  const shareApp = () => Share.share({ message: `${APP.name} — ${t('Home services at your price')}\n${APP.playStoreUrl}` }).catch(() => {});

  const checkUpdates = async () => {
    if (upd !== 'none') return openStore();
    const r = await checkOtaUpdate();
    if (r === 'latest' || r === 'disabled' || r === 'error') toast('You are on the latest version', 'success');
  };

  return (
    <Screen edges={['top']}>
      <Txt size="xxl" bold>
        {t('Account')}
      </Txt>
      <Gap h={14} />
      <Card onPress={() => navigation.navigate('EditProfile')}>
        <Row gap={14}>
          <Avatar base64={profile?.photo} name={me?.name} size={62} />
          <View style={{ flex: 1 }}>
            <Txt size="l" bold numberOfLines={1}>
              {me?.name}
            </Txt>
            <Txt size="s" sub numberOfLines={1}>
              {me?.email}
            </Txt>
            <Row gap={6} style={{ marginTop: 4 }}>
              <Tag label={t(worker ? 'Worker' : client ? 'Client' : 'Admin')} />
              {worker && profile?.verified ? <Tag icon="check-decagram" label={t('Verified')} color={th.colors.info} /> : null}
              {worker ? <Tag icon="star" label={avgRating(profile) ? avgRating(profile).toFixed(1) : 'New'} color="#D97706" /> : null}
            </Row>
          </View>
          <Icon name="pencil-outline" size={22} color={th.colors.muted} />
        </Row>
      </Card>

      {upd !== 'none' ? (
        <>
          <Gap h={12} />
          <Banner icon="cellphone-arrow-down" color={th.colors.primary} text={t('A new version of HomeDrive is available.')} onPress={openStore} action={<Txt bold color={th.colors.primary}>{t('Update now')}</Txt>} />
        </>
      ) : null}

      <SectionTitle>{t('Account')}</SectionTitle>
      <Card padded={false} style={{ paddingHorizontal: 16 }}>
        <ListItem icon="account-edit-outline" title={t('Profile')} onPress={() => navigation.navigate('EditProfile')} />
        {worker ? (
          <>
            <Divider style={{ marginVertical: 0 }} />
            <ListItem icon="card-account-details-outline" title={t('Verification')} subtitle={t(me?.verification === 'approved' ? 'Verified' : me?.verification === 'pending' ? 'Under review' : me?.verification === 'rejected' ? 'Rejected' : 'Verify your identity')} onPress={() => navigation.navigate('Verification')} />
            {settings.subscriptionOn ? (
              <>
                <Divider style={{ marginVertical: 0 }} />
                <ListItem icon="crown-outline" title={t('Subscription')} onPress={() => navigation.navigate('Subscription')} />
              </>
            ) : null}
            <Divider style={{ marginVertical: 0 }} />
            <ListItem icon="account-eye-outline" title={t('Reviews')} subtitle={`${profile?.ratingCount || 0}`} onPress={() => navigation.navigate('WorkerProfile', { id: me.id })} />
          </>
        ) : null}
        {client ? (
          <>
            <Divider style={{ marginVertical: 0 }} />
            <ListItem icon="map-marker-star-outline" title={t('Saved addresses')} onPress={() => navigation.navigate('Addresses')} />
            <Divider style={{ marginVertical: 0 }} />
            <ListItem icon="heart-outline" title={t('Favorite workers')} onPress={() => navigation.navigate('Favorites')} />
          </>
        ) : null}
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="account-alert-outline" title={t('Emergency contacts')} subtitle={`${(me?.emergency || []).length}/3`} onPress={() => navigation.navigate('EmergencyContacts')} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="lock-reset" title={t('Change password')} onPress={() => navigation.navigate('ChangePassword')} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="account-cancel-outline" title={t('Blocked users')} subtitle={`${(me?.blocked || []).length}`} onPress={() => navigation.navigate('BlockedUsers')} />
      </Card>

      <SectionTitle>{t('Settings')}</SectionTitle>
      <Card padded={false} style={{ paddingHorizontal: 16 }}>
        <ListItem icon="translate" title={t('Language')} subtitle={LANGS.find((l) => l.id === lang)?.name} onPress={switchLang} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="palette-outline" title={t('Appearance')} subtitle={`${THEMES[usePrefs.getState().themeId]?.name || ''}`} onPress={() => navigation.navigate('Appearance')} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="bell-cog-outline" title={t('Notifications')} onPress={() => Linking.openSettings()} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="bell-outline" title={t('Inbox')} onPress={() => navigation.navigate('Inbox')} />
      </Card>

      <SectionTitle>{t('Help center')}</SectionTitle>
      <Card padded={false} style={{ paddingHorizontal: 16 }}>
        <ListItem icon="help-circle-outline" title={t('Help center')} onPress={() => navigation.navigate('Help')} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="ticket-outline" title={t('Support tickets')} onPress={() => navigation.navigate('Tickets')} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="email-outline" title={t('Contact support')} subtitle={APP.supportEmail} onPress={() => Linking.openURL(`mailto:${APP.supportEmail}`)} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="share-variant-outline" title={t('Share app')} onPress={shareApp} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="star-outline" title={t('Rate app')} onPress={openStore} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="file-document-outline" title={t('Terms')} onPress={() => Linking.openURL(APP.termsUrl)} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="shield-lock-outline" title={t('Privacy Policy')} onPress={() => Linking.openURL(APP.privacyUrl)} />
        <Divider style={{ marginVertical: 0 }} />
        <ListItem icon="update" title={t('Check for updates')} subtitle={`${t('Version')} ${appVersion()}`} onPress={checkUpdates} />
      </Card>

      <Gap h={18} />
      <Btn
        title={t('Log out')}
        icon="logout"
        variant="outline"
        onPress={async () => {
          if (await confirm('Log out', 'Are you sure?', { okText: 'Log out' })) await logOut();
        }}
      />
      {me?.role !== 'admin' ? (
        <>
          <Gap h={10} />
          <Btn title={t('Delete account')} icon="delete-outline" variant="ghost" color={th.colors.danger} onPress={() => navigation.navigate('DeleteAccount')} />
        </>
      ) : null}
      <Gap h={10} />
      <Txt size="xs" muted center>
        {APP.name} v{appVersion()}
      </Txt>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Edit profile
// ---------------------------------------------------------------------
export function EditProfileScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const profile = useSession((s) => s.profile);
  const [name, setName] = useState(me?.name || '');
  const [phone, setPhone] = useState(me?.phone || '');
  const [photoBusy, setPhotoBusy] = useState(false);

  const changePhoto = async () => {
    const src = await choose('Add photo', [
      { label: 'Camera', value: 'camera', icon: 'camera-outline' },
      { label: 'Gallery', value: 'library', icon: 'image-outline' },
      ...(profile?.photo ? [{ label: 'Remove', value: 'remove', icon: 'delete-outline', danger: true }] : []),
    ]);
    if (!src) return;
    setPhotoBusy(true);
    try {
      if (src === 'remove') await updateMe({ photo: '' });
      else {
        const b = await pickImage(src);
        if (b) await updateMe({ photo: await thumbFromBase64(b, 240) });
      }
    } catch (e) {
      toast(friendlyError(e), 'error');
    } finally {
      setPhotoBusy(false);
    }
  };

  const save = async () => {
    if (!name.trim()) return toast('Enter your name', 'error');
    if (phone && !normalizePkPhone(phone)) return toast('Enter a valid Pakistani mobile number (03XXXXXXXXX)', 'error');
    try {
      await updateMe({ name, phone: phone ? normalizePkPhone(phone) : '' });
      toast('Saved', 'success');
      navigation.goBack();
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  return (
    <Screen padded={false}>
      <Header title={t('Profile')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        <View style={{ alignItems: 'center' }}>
          <Pressable onPress={changePhoto} disabled={photoBusy}>
            <Avatar base64={profile?.photo} name={me?.name} size={104} />
            <View style={{ position: 'absolute', right: 0, bottom: 0, width: 34, height: 34, borderRadius: 17, backgroundColor: th.colors.primary, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: th.colors.bg }}>
              <Icon name={photoBusy ? 'loading' : 'camera'} size={16} color="#fff" />
            </View>
          </Pressable>
        </View>
        <Gap h={20} />
        <Input label={t('Full name')} value={name} onChangeText={setName} icon="account-outline" maxLength={60} autoCapitalize="words" />
        <Input label={t('Phone number')} value={phone} onChangeText={setPhone} icon="phone-outline" keyboardType="phone-pad" placeholder="03XXXXXXXXX" maxLength={14} hint={t('Your number is shared only with the worker you accept, during the job.')} />
        <Input label={t('Email')} value={me?.email || ''} editable={false} icon="email-outline" />
        <Btn title={t('Save')} onPress={save} />
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Appearance
// ---------------------------------------------------------------------
export function AppearanceScreen({ navigation }) {
  const th = useTheme();
  const { t, row } = useT();
  const themeId = usePrefs((s) => s.themeId);
  const mode = usePrefs((s) => s.mode);
  const fontScale = usePrefs((s) => s.fontScale);
  const lang = usePrefs((s) => s.lang);
  const setPref = usePrefs((s) => s.setPref);
  return (
    <Screen padded={false}>
      <Header title={t('Appearance')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        <SectionTitle>{t('Theme')}</SectionTitle>
        <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 12 }}>
          {THEME_IDS.map((id) => {
            const on = id === themeId;
            return (
              <Pressable
                key={id}
                onPress={() => setPref({ themeId: id })}
                style={{ width: '30%', alignItems: 'center', padding: 12, borderRadius: 16, borderWidth: 2, borderColor: on ? THEMES[id].primary : th.colors.border, backgroundColor: th.colors.card }}
              >
                <View style={{ flexDirection: 'row' }}>
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: THEMES[id].primary }} />
                  <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: THEMES[id].accent, marginLeft: -8 }} />
                </View>
                <Txt size="s" semi style={{ marginTop: 6 }}>
                  {THEMES[id].name}
                </Txt>
                {on ? <Icon name="check-circle" size={18} color={THEMES[id].primary} /> : null}
              </Pressable>
            );
          })}
        </View>
        <SectionTitle>{t('Dark mode')}</SectionTitle>
        <Segmented
          value={mode}
          onChange={(v) => setPref({ mode: v })}
          options={[
            { value: 'system', label: t('System') },
            { value: 'light', label: t('Light') },
            { value: 'dark', label: t('Dark') },
          ]}
        />
        <SectionTitle>{t('Text size')}</SectionTitle>
        <Segmented
          value={fontScale}
          onChange={(v) => setPref({ fontScale: v })}
          options={[
            { value: 1, label: t('Normal') },
            { value: 1.15, label: t('Large') },
            { value: 1.3, label: t('Extra large') },
          ]}
        />
        <SectionTitle>{t('Language')}</SectionTitle>
        <Segmented value={lang} onChange={(v) => { setPref({ lang: v }); updateMe({ lang: v }).catch(() => {}); }} options={LANGS.map((l) => ({ value: l.id, label: l.name }))} />
        <Gap h={20} />
        <Card>
          <Txt size="l" bold>
            {t('HomeDrive')}
          </Txt>
          <Txt sub>{t('Home services at your price')}</Txt>
          <Gap h={10} />
          <Btn title={t('Continue')} small />
        </Card>
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Emergency contacts (used by SOS)
// ---------------------------------------------------------------------
export function EmergencyContactsScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const list = me?.emergency || [];
  const add = async () => {
    const p = normalizePkPhone(phone);
    if (!name.trim()) return toast('Enter your name', 'error');
    if (!p) return toast('Enter a valid Pakistani mobile number (03XXXXXXXXX)', 'error');
    try {
      await updateMe({ emergency: [...list, { name: name.trim().slice(0, 40), phone: p }].slice(0, 3) });
      setName('');
      setPhone('');
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };
  return (
    <Screen padded={false}>
      <Header title={t('Emergency contacts')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        <Banner icon="alarm-light-outline" color={th.colors.danger} text={t('These contacts can be messaged from the SOS button during a job.')} />
        <Gap h={12} />
        {list.map((c, i) => (
          <Card key={i} style={{ marginBottom: 10 }}>
            <Row gap={12}>
              <Icon name="account-heart-outline" size={26} color={th.colors.primary} />
              <View style={{ flex: 1 }}>
                <Txt bold>{c.name}</Txt>
                <Txt size="s" sub>
                  {c.phone}
                </Txt>
              </View>
              <IconBtn name="delete-outline" color={th.colors.danger} onPress={() => updateMe({ emergency: list.filter((_, j) => j !== i) }).catch(() => {})} />
            </Row>
          </Card>
        ))}
        {list.length < 3 ? (
          <Card>
            <Input label={t('Full name')} value={name} onChangeText={setName} maxLength={40} />
            <Input label={t('Phone number')} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="03XXXXXXXXX" maxLength={14} />
            <Btn title={t('Add')} icon="plus" onPress={add} />
          </Card>
        ) : null}
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Change password
// ---------------------------------------------------------------------
export function ChangePasswordScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const [cur, setCur] = useState('');
  const [pw, setPw] = useState('');
  const [pw2, setPw2] = useState('');
  const save = async () => {
    if (pw.length < 8) return toast('Password must be at least 8 characters', 'error');
    if (pw !== pw2) return toast('Passwords do not match', 'error');
    try {
      await changePassword(cur, pw);
      toast('Saved', 'success');
      navigation.goBack();
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };
  return (
    <Screen padded={false}>
      <Header title={t('Change password')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        <Input label={t('Current password')} value={cur} onChangeText={setCur} secure autoCapitalize="none" icon="lock-outline" />
        <Input label={t('New password')} value={pw} onChangeText={setPw} secure autoCapitalize="none" icon="lock-plus-outline" hint={t('Password must be at least 8 characters')} />
        <Input label={t('Confirm password')} value={pw2} onChangeText={setPw2} secure autoCapitalize="none" icon="lock-check-outline" />
        <Btn title={t('Save')} onPress={save} />
        <Gap h={14} />
        <Txt
          center
          semi
          color={th.colors.primary}
          onPress={async () => {
            try {
              await resetPassword(me?.email);
              toast('Reset link sent. Check your inbox and spam folder.', 'success');
            } catch (e) {
              toast(friendlyError(e), 'error');
            }
          }}
        >
          {t('Forgot password?')}
        </Txt>
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Help centre (FAQ)
// ---------------------------------------------------------------------
const FAQ = [
  ['How does HomeDrive work?', 'Choose a service, describe the problem with photos or a voice note, set your price and post. Nearby verified workers send offers. Pick the best one, track the worker, and pay inside the app when the work is done.'],
  ['Is signup free?', 'Yes. Signup is free for both clients and workers. There is no registration fee.'],
  ['How do I pay?', 'After the work is done, send the amount to the HomeDrive account shown in the app (Easypaisa or JazzCash) and enter the transaction ID. HomeDrive verifies it and pays the worker.'],
  ['What if the problem comes back?', 'Use "Guarantee claim" on the job within the guarantee period. Our team will review it.'],
  ['Who can read my chats?', 'Only you and the other person on the job. HomeDrive may review chats for safety and to resolve disputes.'],
  ['How do workers get verified?', 'Workers submit their CNIC and a selfie. HomeDrive checks them before the worker can send offers.'],
  ['What is the SOS button?', 'During a job, SOS sends your live location to the HomeDrive safety team and lets you call the police or message your emergency contacts.'],
];

export function HelpScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const [open, setOpen] = useState(0);
  return (
    <Screen padded={false}>
      <Header title={t('Help center')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        {FAQ.map(([q, a], i) => (
          <Card key={q} style={{ marginBottom: 10 }} onPress={() => setOpen(open === i ? -1 : i)}>
            <Row between>
              <Txt semi style={{ flex: 1 }}>
                {t(q)}
              </Txt>
              <Icon name={open === i ? 'chevron-up' : 'chevron-down'} size={22} color={th.colors.muted} />
            </Row>
            {open === i ? (
              <Txt sub style={{ marginTop: 8 }}>
                {t(a)}
              </Txt>
            ) : null}
          </Card>
        ))}
        <Gap h={10} />
        <Btn title={t('Support tickets')} icon="ticket-outline" onPress={() => navigation.navigate('Tickets')} />
        <Gap h={10} />
        <Btn title={t('Contact support')} icon="email-outline" variant="secondary" onPress={() => Linking.openURL(`mailto:${APP.supportEmail}`)} />
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Support tickets
// ---------------------------------------------------------------------
export function TicketsScreen({ navigation }) {
  const { t } = useT();
  const me = useSession((s) => s.me);
  const [list, setList] = useState(null);
  const [subject, setSubject] = useState('');
  const [text, setText] = useState('');
  const [creating, setCreating] = useState(false);
  useEffect(() => (me?.id ? subscribeMyTickets(me.id, setList) : undefined), [me?.id]);
  const submit = async () => {
    if (subject.trim().length < 3 || text.trim().length < 5) return toast('Required', 'error');
    try {
      const id = await createTicket(subject, text);
      setSubject('');
      setText('');
      setCreating(false);
      navigation.navigate('Ticket', { id });
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };
  return (
    <Screen padded={false}>
      <Header title={t('Support tickets')} onBack={() => navigation.goBack()} right={!creating ? <IconBtn name="plus" onPress={() => setCreating(true)} /> : null} />
      <View style={{ paddingHorizontal: 16 }}>
        {creating ? (
          <Card style={{ marginBottom: 14 }}>
            <Input label={t('Subject')} value={subject} onChangeText={setSubject} maxLength={120} />
            <Input label={t('Message')} value={text} onChangeText={setText} multiline maxLength={2000} />
            <Btn title={t('Send')} icon="send" onPress={submit} />
            <Gap h={6} />
            <Btn title={t('Cancel')} variant="ghost" onPress={() => setCreating(false)} />
          </Card>
        ) : null}
        {list === null ? (
          <SkeletonList n={2} />
        ) : !list.length && !creating ? (
          <Empty icon="ticket-outline" action={<Btn title={t('Contact support')} onPress={() => setCreating(true)} />} />
        ) : (
          list.map((tk) => (
            <Card key={tk.id} style={{ marginBottom: 10 }} onPress={() => navigation.navigate('Ticket', { id: tk.id })}>
              <Row between>
                <View style={{ flex: 1 }}>
                  <Txt semi numberOfLines={1}>
                    {tk.subject}
                  </Txt>
                  <Txt size="xs" sub>
                    {fmtDate(tk.lastAt, true)} • {tk.lastBy === 'admin' ? 'HomeDrive' : t('Sent')}
                  </Txt>
                </View>
                <StatusPill status={tk.status === 'open' ? 'pending' : 'completed'} label={tk.status === 'open' ? 'Open' : 'Closed'} />
              </Row>
            </Card>
          ))
        )}
      </View>
    </Screen>
  );
}

export function TicketScreen({ navigation, route }) {
  return <TicketThread navigation={navigation} id={route?.params?.id} asAdmin={false} />;
}

// Shared by user ticket screen and admin ticket screen
export function TicketThread({ navigation, id, asAdmin, extraActions }) {
  const th = useTheme();
  const { t } = useT();
  const [msgs, setMsgs] = useState(null);
  const [text, setText] = useState('');
  useEffect(() => (id ? subscribeTicketMsgs(id, setMsgs) : undefined), [id]);
  const send = async () => {
    if (!text.trim()) return;
    const v = text;
    setText('');
    try {
      await replyTicket(id, v, asAdmin);
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };
  return (
    <Screen padded={false}>
      <Header title={t('Support tickets')} onBack={() => navigation.goBack()} right={extraActions} />
      <View style={{ paddingHorizontal: 16 }}>
        {msgs === null ? (
          <Loading />
        ) : (
          msgs.map((m) => {
            const mine = asAdmin ? m.from === 'admin' : m.from === 'user';
            return (
              <View key={m.id} style={{ alignItems: mine ? 'flex-end' : 'flex-start', marginBottom: 8 }}>
                <View style={{ maxWidth: '85%', backgroundColor: mine ? th.colors.primary : th.colors.card, borderRadius: 16, padding: 12 }}>
                  {!mine ? (
                    <Txt size="xs" bold color={th.colors.primary}>
                      {m.from === 'admin' ? 'HomeDrive' : t('Client')}
                    </Txt>
                  ) : null}
                  <Txt color={mine ? '#fff' : th.colors.text} selectable>
                    {m.text}
                  </Txt>
                  <Txt size="xs" color={mine ? '#ffffffb0' : th.colors.muted}>
                    {fmtDate(m.at, true)}
                  </Txt>
                </View>
              </View>
            );
          })
        )}
        <Gap h={10} />
        <Input value={text} onChangeText={setText} placeholder={t('Type a message')} multiline maxLength={2000} />
        <Btn title={t('Send')} icon="send" onPress={send} />
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Inbox (in-app notifications)
// ---------------------------------------------------------------------
export function InboxScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const [items, setItems] = useState(null);
  const [max, setMax] = useState(30);
  const canGoBack = navigation.canGoBack() && navigation.getState()?.type === 'stack';

  useFocusEffect(
    useCallback(() => {
      if (!me?.id) return undefined;
      return subscribeInbox(me.id, max, setItems);
    }, [me?.id, max]),
  );

  // Mark visible unread items as read
  useEffect(() => {
    const unread = (items || []).filter((i) => !i.read).map((i) => i.id);
    if (unread.length && me?.id) {
      const tm = setTimeout(() => markInboxRead(me.id, unread), 1500);
      return () => clearTimeout(tm);
    }
    return undefined;
  }, [items, me?.id]);

  return (
    <Screen padded={false} edges={canGoBack ? ['top', 'bottom'] : ['top']}>
      <Header title={t('Inbox')} onBack={canGoBack ? () => navigation.goBack() : undefined} />
      <View style={{ paddingHorizontal: 16 }}>
        {items === null ? (
          <SkeletonList n={3} />
        ) : !items.length ? (
          <Empty icon="bell-sleep-outline" />
        ) : (
          items.map((n) => (
            <Card
              key={n.id}
              style={{ marginBottom: 10, borderLeftWidth: n.read ? 0 : 4, borderLeftColor: th.colors.primary }}
              onPress={n.data?.jobId ? () => navigation.navigate('Job', { id: n.data.jobId }) : undefined}
            >
              <Row gap={12} center={false}>
                <Icon name={n.read ? 'bell-outline' : 'bell-ring'} size={22} color={n.read ? th.colors.muted : th.colors.primary} />
                <View style={{ flex: 1 }}>
                  <Txt semi>{t(n.title)}</Txt>
                  {n.body ? (
                    <Txt size="s" sub numberOfLines={3}>
                      {n.body}
                    </Txt>
                  ) : null}
                  <Txt size="xs" muted style={{ marginTop: 2 }}>
                    {timeAgo(n.at, Date.now(), t)}
                  </Txt>
                </View>
              </Row>
            </Card>
          ))
        )}
        {(items || []).length >= max ? <Btn variant="ghost" title={t('Load more')} onPress={() => setMax(max + 30)} /> : null}
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Blocked users
// ---------------------------------------------------------------------
export function BlockedUsersScreen({ navigation }) {
  const { t } = useT();
  const me = useSession((s) => s.me);
  const [list, setList] = useState(null);
  const ids = (me?.blocked || []).join(',');
  useEffect(() => {
    let alive = true;
    Promise.all((me?.blocked || []).slice(0, 50).map((id) => getProfile(id).catch(() => null))).then((r) => alive && setList(r.filter(Boolean)));
    return () => {
      alive = false;
    };
  }, [ids]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Screen padded={false}>
      <Header title={t('Blocked users')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        {list === null ? (
          <SkeletonList n={2} />
        ) : !list.length ? (
          <Empty icon="account-check-outline" />
        ) : (
          list.map((p) => (
            <Card key={p.id} style={{ marginBottom: 10 }}>
              <Row gap={12}>
                <Avatar base64={p.photo} name={p.name} />
                <Txt semi style={{ flex: 1 }}>
                  {p.name}
                </Txt>
                <Btn small full={false} variant="outline" title={t('Unblock')} onPress={() => toggleBlock(p.id)} />
              </Row>
            </Card>
          ))
        )}
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Delete account (required by Google Play)
// ---------------------------------------------------------------------
export function DeleteAccountScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const [pw, setPw] = useState('');
  const [sure, setSure] = useState(false);
  const del = async () => {
    if (!pw) return toast('Current password', 'error');
    if (!(await confirm('Delete account', 'This permanently deletes your account and data.', { okText: 'Delete', danger: true }))) return;
    try {
      await deleteMyAccount(pw);
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };
  return (
    <Screen padded={false}>
      <Header title={t('Delete account')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        <Banner icon="alert-octagon-outline" color={th.colors.danger} text={t('This permanently deletes your account and data.')} />
        <Gap h={16} />
        <Input label={t('Current password')} value={pw} onChangeText={setPw} secure autoCapitalize="none" icon="lock-outline" />
        <Row between>
          <Txt style={{ flex: 1 }}>{t('Are you sure?')}</Txt>
          <Switch value={sure} onValueChange={setSure} />
        </Row>
        <Gap h={16} />
        <Btn title={t('Delete account')} variant="danger" icon="delete-forever" disabled={!sure} onPress={del} />
      </View>
    </Screen>
  );
}

// small list used by AdminMore
export function SettingsLinks({ navigation }) {
  const { t } = useT();
  const items = [
    ['palette-outline', 'Appearance', 'Appearance'],
    ['lock-reset', 'Change password', 'ChangePassword'],
    ['bell-outline', 'Inbox', 'Inbox'],
  ];
  return (
    <View>
      {items.map(([icon, title, route]) => (
        <ListItem key={route} icon={icon} title={t(title)} onPress={() => navigation.navigate(route)} />
      ))}
    </View>
  );
}