// =====================================================================
// Client: home, new request (photos, voice, map, price), favourites,
// saved addresses.
// =====================================================================
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { View, Pressable, FlatList, useWindowDimensions, TextInput } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { useTheme } from '../theme';
import { useT } from '../i18n';
import {
  useSession,
  subscribeMyJobs,
  createJob,
  findCategory,
  findSub,
  normalizePkPhone,
  getPreciseLocation,
  reverseGeocode,
  getProfile,
  toggleFavorite,
  saveAddress,
  removeAddress,
  money,
  statusLabel,
  ACTIVE_STATUSES,
  DAY,
  HOUR,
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
  Chip,
  Avatar,
  Stepper,
  PhotoPicker,
  VoiceRecorder,
  SectionTitle,
  StatusPill,
  RatingBadge,
  Empty,
  Banner,
  Tag,
  toast,
  choose,
  confirm,
  useNow,
} from '../components';
import { usePicked } from './MapPicker';

// ---------------------------------------------------------------------
// Home
// ---------------------------------------------------------------------
export function ClientHomeScreen({ navigation }) {
  const th = useTheme();
  const { t, pick, row } = useT();
  const { width } = useWindowDimensions();
  const me = useSession((s) => s.me);
  const settings = useSession((s) => s.settings);
  const [jobs, setJobs] = useState([]);
  const [q, setQ] = useState('');
  const nowT = useNow(15000);

  useFocusEffect(
    useCallback(() => {
      if (!me?.id) return undefined;
      return subscribeMyJobs('client', me.id, 10, setJobs);
    }, [me?.id]),
  );

  const live = jobs.filter(
    (j) => ACTIVE_STATUSES.includes(j.status) || j.status === 'disputed' || (j.status === 'open' && j.expiresAt > nowT - 30 * 60000),
  );
  const cats = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (settings.categories || [])
      .filter((c) => c.active !== false)
      .filter(
        (c) =>
          !s ||
          [c.en, c.ur, ...(c.subs || []).flatMap((x) => [x.en, x.ur])]
            .filter(Boolean)
            .some((v) => String(v).toLowerCase().includes(s)),
      );
  }, [settings.categories, q]);
  const cols = width > 600 ? 4 : 3;
  const tile = (width - 32 - (cols - 1) * 12) / cols;
  const first = String(me?.name || '').split(' ')[0];

  return (
    <Screen edges={['top']}>
      <Row between>
        <Row gap={10}>
          <Avatar name={me?.name} size={44} />
          <View>
            <Txt sub size="s">
              {t('HomeDrive')}
            </Txt>
            <Txt size="l" bold>
              {first ? `👋 ${first}` : ''}
            </Txt>
          </View>
        </Row>
        <IconBtn name="bell-outline" onPress={() => navigation.navigate('CInbox')} label={t('Inbox')} />
      </Row>

      <Gap h={18} />
      <Card style={{ backgroundColor: th.colors.primary }} elevated>
        <Txt size="xl" bold color="#fff">
          {t('What do you need today?')}
        </Txt>
        <Gap h={4} />
        <Txt color="#ffffffcc" size="s">
          {t('Home services at your price')}
        </Txt>
        <Gap h={14} />
        <View style={{ flexDirection: row, alignItems: 'center', backgroundColor: '#fff', borderRadius: 14, paddingHorizontal: 12, height: 48 }}>
          <Icon name="magnify" size={22} color="#64748B" />
          <SearchField value={q} onChange={setQ} placeholder={t('Search')} />
        </View>
      </Card>

      {(settings.banners || []).map((b, i) => (
        <View key={i} style={{ marginTop: 12 }}>
          <Banner icon="bullhorn-outline" text={pick(b)} color={th.colors.accent} />
        </View>
      ))}

      {live.length ? (
        <>
          <SectionTitle>{t('My jobs')}</SectionTitle>
          {live.slice(0, 3).map((j) => (
            <JobMiniCard key={j.id} job={j} onPress={() => navigation.navigate('Job', { id: j.id })} nowT={nowT} />
          ))}
        </>
      ) : null}

      <SectionTitle>{t('Choose a service')}</SectionTitle>
      <View style={{ flexDirection: row, flexWrap: 'wrap', gap: 12 }}>
        {cats.map((c) => (
          <Pressable
            key={c.id}
            onPress={() => navigation.navigate('CreateJob', { cat: c.id })}
            style={({ pressed }) => ({
              width: tile,
              paddingVertical: 16,
              paddingHorizontal: 6,
              borderRadius: th.radius.l,
              backgroundColor: th.colors.card,
              alignItems: 'center',
              gap: 8,
              opacity: pressed ? 0.8 : 1,
              borderWidth: th.dark ? 0.5 : 0,
              borderColor: th.colors.border,
              elevation: 1,
            })}
          >
            <View style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={c.icon || 'tools'} size={28} color={th.colors.primary} />
            </View>
            <Txt size="s" semi center numberOfLines={2}>
              {pick(c)}
            </Txt>
          </Pressable>
        ))}
      </View>
      {!cats.length ? <Empty icon="magnify-close" /> : null}

      <Gap h={18} />
      <Row gap={12}>
        <Card style={{ flex: 1 }} onPress={() => navigation.navigate('Favorites')}>
          <Icon name="heart-outline" size={24} color={th.colors.danger} />
          <Gap h={6} />
          <Txt semi size="s">
            {t('Favorite workers')}
          </Txt>
        </Card>
        <Card style={{ flex: 1 }} onPress={() => navigation.navigate('Addresses')}>
          <Icon name="map-marker-star-outline" size={24} color={th.colors.primary} />
          <Gap h={6} />
          <Txt semi size="s">
            {t('Saved addresses')}
          </Txt>
        </Card>
      </Row>

      <Gap h={18} />
      <Card elevated={false} style={{ backgroundColor: th.colors.card2 }}>
        {[
          ['shield-check', 'Verified'],
          ['map-marker-path', 'Safe and tracked'],
          ['hand-coin', 'Name your price'],
        ].map(([ic, label]) => (
          <Row key={label} style={{ paddingVertical: 6 }}>
            <Icon name={ic} size={20} color={th.colors.success} />
            <Txt size="s" semi>
              {t(label)}
            </Txt>
          </Row>
        ))}
      </Card>
    </Screen>
  );
}

function SearchField({ value, onChange, placeholder }) {
  const { align } = useT();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor="#94A3B8"
      style={{ flex: 1, color: '#0F172A', fontSize: 15, paddingHorizontal: 8, textAlign: align }}
      autoCorrect={false}
    />
  );
}

export function JobMiniCard({ job, onPress, nowT }) {
  const th = useTheme();
  const { t, pick } = useT();
  const settings = useSession((s) => s.settings);
  const cat = findCategory(settings, job.cat);
  const sub = findSub(settings, job.cat, job.sub);
  const label = statusLabel(job.status, job, nowT);
  return (
    <Card onPress={onPress} style={{ marginBottom: 10 }}>
      <Row between>
        <Row gap={10} style={{ flex: 1 }}>
          <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <Icon name={cat?.icon || 'tools'} size={22} color={th.colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt semi numberOfLines={1}>
              {pick(sub) || pick(cat)}
            </Txt>
            <Txt size="xs" sub numberOfLines={1}>
              {job.address}
            </Txt>
          </View>
        </Row>
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Txt bold>Rs {money(job.price || job.offer)}</Txt>
          <StatusPill status={label === 'Expired' ? 'cancelled' : job.status} label={label} />
        </View>
      </Row>
      {job.status === 'open' && job.offersCount ? (
        <View style={{ marginTop: 8 }}>
          <Tag icon="account-multiple-outline" label={`${job.offersCount} ${t('Offers')}`} color={th.colors.info} />
        </View>
      ) : null}
    </Card>
  );
}

// ---------------------------------------------------------------------
// New request
// ---------------------------------------------------------------------
const SLOTS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];
function slotLabel(h) {
  const ap = h >= 12 ? 'PM' : 'AM';
  return `${h % 12 || 12}:00 ${ap}`;
}

export function CreateJobScreen({ navigation, route }) {
  const th = useTheme();
  const { t, pick } = useT();
  const me = useSession((s) => s.me);
  const settings = useSession((s) => s.settings);
  const catId = route?.params?.cat;
  const cat = findCategory(settings, catId);
  const subs = cat?.subs || [];

  const [sub, setSub] = useState(route?.params?.sub || (subs.length === 1 ? subs[0].id : ''));
  const [desc, setDesc] = useState('');
  const [photos, setPhotos] = useState([]);
  const [voice, setVoice] = useState(null);
  const [loc, setLoc] = useState(null);
  const [locBusy, setLocBusy] = useState(false);
  const [note, setNote] = useState('');
  const [when, setWhen] = useState('now');
  const [day, setDay] = useState(0);
  const [slot, setSlot] = useState(null);
  const subObj = findSub(settings, catId, sub);
  const mid = subObj ? Math.round((subObj.min + subObj.max) / 2 / 50) * 50 : 1000;
  const [price, setPrice] = useState(mid);
  const [priceTouched, setPriceTouched] = useState(false);
  const [phone, setPhone] = useState(me?.phone || '');
  const picked = usePicked((s) => s.createJob);

  useEffect(() => {
    if (!priceTouched) setPrice(mid);
  }, [mid, priceTouched]);

  // Location coming back from the map picker
  useEffect(() => {
    if (picked) {
      setLoc(picked);
      usePicked.getState().clear('createJob');
    }
  }, [picked]);

  // Pre-fill: saved home address, otherwise current GPS position
  useEffect(() => {
    if (me?.addresses?.length) {
      const a = me.addresses[0];
      setLoc({ lat: a.lat, lng: a.lng, address: a.address });
      if (a.note) setNote(a.note);
      return;
    }
    (async () => {
      setLocBusy(true);
      try {
        const p = await getPreciseLocation();
        const address = await reverseGeocode(p.lat, p.lng);
        setLoc((cur) => cur || { lat: p.lat, lng: p.lng, address, acc: p.acc });
      } catch (e) {
        // user can still pick on the map
      } finally {
        setLocBusy(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!cat) {
    return (
      <Screen>
        <Header title={t('Choose a service')} onBack={() => navigation.goBack()} />
        <Empty icon="alert-circle-outline" />
      </Screen>
    );
  }

  const days = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(Date.now() + i * DAY);
    return { i, label: i === 0 ? t('Today') : i === 1 ? 'Tomorrow' : fmtDate(d.getTime()).split(' ').slice(0, 2).join(' ') };
  });
  const nowHour = new Date().getHours();
  const slots = SLOTS.filter((h) => day > 0 || h > nowHour);

  const submit = async () => {
    if (subs.length && !sub) return toast('What is the problem?', 'error');
    if (desc.trim().length < 5 && !photos.length && !voice) return toast('Describe the problem', 'error');
    if (!loc) return toast('Pick location', 'error');
    const ph = normalizePkPhone(phone);
    if (!ph) return toast('Enter a valid Pakistani mobile number (03XXXXXXXXX)', 'error');
    let scheduledAt = 0;
    if (when === 'schedule') {
      if (slot === null) return toast('Schedule', 'error');
      const d = new Date(Date.now() + day * DAY);
      d.setHours(slot, 0, 0, 0);
      scheduledAt = d.getTime();
      if (scheduledAt < Date.now() + HOUR / 2) return toast('Schedule', 'error');
    }
    try {
      const id = await createJob({
        cat: catId,
        sub,
        desc,
        photos,
        voice,
        lat: loc.lat,
        lng: loc.lng,
        address: loc.address,
        addressNote: note,
        offer: price,
        phone: ph,
        scheduledAt,
      });
      navigation.replace('Job', { id });
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  return (
    <Screen
      padded={false}
      footer={
        <View style={{ padding: 16, borderTopWidth: 0.5, borderColor: th.colors.border, backgroundColor: th.colors.card }}>
          <Btn title={`${t('Find workers')} • Rs ${money(price)}`} icon="account-search" onPress={submit} />
        </View>
      }
    >
      <Header title={pick(cat)} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        {subs.length ? (
          <>
            <Txt semi style={{ marginBottom: 10 }}>
              {t('What is the problem?')}
            </Txt>
            <Row wrap gap={8}>
              {subs.map((s) => (
                <Chip key={s.id} label={pick(s)} selected={sub === s.id} onPress={() => setSub(s.id)} />
              ))}
            </Row>
            <Gap h={18} />
          </>
        ) : null}

        <Input label={t('Describe the problem')} value={desc} onChangeText={setDesc} placeholder={t('e.g. Ceiling fan makes noise and runs slow')} multiline maxLength={1000} />
        <PhotoPicker label={t('Photos')} value={photos} onChange={setPhotos} max={settings.maxPhotos || 5} />
        <Gap h={14} />
        <VoiceRecorder value={voice} onChange={setVoice} maxSec={settings.maxVoiceSec || 60} />

        <SectionTitle>{t('Address')}</SectionTitle>
        <Card onPress={() => navigation.navigate('MapPicker', { key: 'createJob', initial: loc })}>
          <Row gap={12}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: th.colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <Icon name="map-marker" size={24} color={th.colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Txt semi numberOfLines={2}>
                {loc?.address || (locBusy ? t('Loading…') : t('Pick location'))}
              </Txt>
              <Txt size="xs" color={th.colors.primary} semi>
                {t('Pick location')} ›
              </Txt>
            </View>
          </Row>
        </Card>
        {(me?.addresses || []).length ? (
          <Row wrap gap={8} style={{ marginTop: 10 }}>
            {me.addresses.slice(0, 4).map((a) => (
              <Chip
                key={a.id}
                small
                icon="home-outline"
                label={a.label}
                selected={loc && loc.lat === a.lat && loc.lng === a.lng}
                onPress={() => {
                  setLoc({ lat: a.lat, lng: a.lng, address: a.address });
                  if (a.note) setNote(a.note);
                }}
              />
            ))}
          </Row>
        ) : null}
        <Gap h={12} />
        <Input label={t('House / flat / street details')} value={note} onChangeText={setNote} icon="home-city-outline" maxLength={200} />

        <SectionTitle>{t('When?')}</SectionTitle>
        <Row gap={10}>
          <Chip icon="lightning-bolt" label={t('Now')} selected={when === 'now'} onPress={() => setWhen('now')} />
          <Chip icon="calendar-clock" label={t('Schedule')} selected={when === 'schedule'} onPress={() => setWhen('schedule')} />
        </Row>
        {when === 'schedule' ? (
          <>
            <Gap h={12} />
            <FlatList
              horizontal
              data={days}
              keyExtractor={(d) => String(d.i)}
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8 }}
              renderItem={({ item }) => (
                <Chip
                  small
                  label={item.label}
                  selected={day === item.i}
                  onPress={() => {
                    setDay(item.i);
                    setSlot(null);
                  }}
                />
              )}
            />
            <Gap h={10} />
            <Row wrap gap={8}>
              {slots.map((h) => (
                <Chip key={h} small label={slotLabel(h)} selected={slot === h} onPress={() => setSlot(h)} />
              ))}
            </Row>
          </>
        ) : null}

        <SectionTitle>{t('Your price')}</SectionTitle>
        <Card>
          <Stepper
            value={price}
            onChange={(v) => {
              setPrice(v);
              setPriceTouched(true);
            }}
            step={50}
            min={50}
          />
          {subObj ? (
            <>
              <Gap h={12} />
              <Txt size="s" sub center>
                {t('Usual price for this work: Rs {min} – {max}', { min: money(subObj.min), max: money(subObj.max) })}
              </Txt>
              <Gap h={10} />
              <Row gap={8} style={{ justifyContent: 'center' }}>
                {[subObj.min, mid, subObj.max].map((v, i) => (
                  <Chip
                    key={i}
                    small
                    label={`Rs ${money(v)}`}
                    selected={price === v}
                    onPress={() => {
                      setPrice(v);
                      setPriceTouched(true);
                    }}
                  />
                ))}
              </Row>
            </>
          ) : null}
        </Card>

        {!me?.phone ? (
          <>
            <SectionTitle>{t('Add your phone number')}</SectionTitle>
            <Input value={phone} onChangeText={setPhone} placeholder="03XXXXXXXXX" keyboardType="phone-pad" icon="phone-outline" maxLength={14} hint={t('Your number is shared only with the worker you accept, during the job.')} />
          </>
        ) : null}
        <Gap h={20} />
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Favourite workers
// ---------------------------------------------------------------------
export function FavoritesScreen({ navigation }) {
  const th = useTheme();
  const { t, pick } = useT();
  const me = useSession((s) => s.me);
  const settings = useSession((s) => s.settings);
  const [list, setList] = useState(null);
  const ids = (me?.favorites || []).join(',');

  useEffect(() => {
    let alive = true;
    const favs = (me?.favorites || []).slice(0, 50);
    Promise.all(favs.map((id) => getProfile(id).catch(() => null))).then((r) => {
      if (alive) setList(r.filter((p) => p && p.status === 'active'));
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ids]);

  return (
    <Screen padded={false}>
      <Header title={t('Favorite workers')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        {list === null ? (
          <Txt sub center>
            {t('Loading…')}
          </Txt>
        ) : !list.length ? (
          <Empty icon="heart-outline" />
        ) : (
          list.map((p) => {
            const cat = findCategory(settings, p.cat);
            return (
              <Card key={p.id} style={{ marginBottom: 12 }}>
                <Row gap={12}>
                  <Avatar base64={p.photo} name={p.name} size={52} />
                  <View style={{ flex: 1 }}>
                    <Txt bold>{p.name}</Txt>
                    <Txt size="s" sub>
                      {pick(cat)}
                    </Txt>
                    <RatingBadge profile={p} />
                  </View>
                  <IconBtn name="heart" color={th.colors.danger} onPress={() => toggleFavorite(p.id)} />
                </Row>
                <Gap h={12} />
                <Row gap={10}>
                  <View style={{ flex: 1 }}>
                    <Btn small variant="secondary" title={t('View')} onPress={() => navigation.navigate('WorkerProfile', { id: p.id })} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Btn small title={t('Book again')} onPress={() => navigation.navigate('CreateJob', { cat: p.cat })} disabled={!cat} />
                  </View>
                </Row>
              </Card>
            );
          })
        )}
      </View>
    </Screen>
  );
}

// ---------------------------------------------------------------------
// Saved addresses
// ---------------------------------------------------------------------
export function AddressesScreen({ navigation }) {
  const th = useTheme();
  const { t } = useT();
  const me = useSession((s) => s.me);
  const picked = usePicked((s) => s.addAddress);

  useEffect(() => {
    if (!picked) return;
    usePicked.getState().clear('addAddress');
    (async () => {
      const label = await choose(t('Saved addresses'), [
        { label: 'Home', value: 'Home', icon: 'home-outline' },
        { label: 'Office', value: 'Office', icon: 'briefcase-outline' },
        { label: 'Other', value: 'Other', icon: 'map-marker-outline' },
      ]);
      if (!label) return;
      try {
        await saveAddress({ label, address: picked.address, lat: picked.lat, lng: picked.lng });
        toast('Saved', 'success');
      } catch (e) {
        toast(friendlyError(e), 'error');
      }
    })();
  }, [picked, t]);

  const del = async (a) => {
    if (!(await confirm('Are you sure?', a.address, { okText: 'Delete', danger: true }))) return;
    try {
      await removeAddress(a.id);
    } catch (e) {
      toast(friendlyError(e), 'error');
    }
  };

  return (
    <Screen padded={false}>
      <Header title={t('Saved addresses')} onBack={() => navigation.goBack()} />
      <View style={{ paddingHorizontal: 16 }}>
        {(me?.addresses || []).length ? (
          me.addresses.map((a) => (
            <Card key={a.id} style={{ marginBottom: 10 }}>
              <Row gap={12}>
                <Icon name={a.label === 'Office' ? 'briefcase-outline' : a.label === 'Home' ? 'home-outline' : 'map-marker-outline'} size={26} color={th.colors.primary} />
                <View style={{ flex: 1 }}>
                  <Txt bold>{t(a.label)}</Txt>
                  <Txt size="s" sub numberOfLines={2}>
                    {a.address}
                  </Txt>
                </View>
                <IconBtn name="delete-outline" color={th.colors.danger} onPress={() => del(a)} />
              </Row>
            </Card>
          ))
        ) : (
          <Empty icon="map-marker-plus-outline" />
        )}
        <Gap h={10} />
        <Btn title={t('Add')} icon="plus" onPress={() => navigation.navigate('MapPicker', { key: 'addAddress' })} disabled={(me?.addresses || []).length >= 10} />
      </View>
    </Screen>
  );
}