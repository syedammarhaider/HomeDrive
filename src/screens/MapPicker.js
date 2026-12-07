// =====================================================================
// Maps (free OpenFreeMap tiles via MapLibre):
//   MapPickerScreen — drag the map so the pin sits exactly on the house
//   JobMap          — job pin + worker pin + route line + ETA
//   PointsMap       — many markers (admin live map)
// =====================================================================
import React, { useEffect, useMemo, useRef, useState, memo } from 'react';
import { View, Pressable, FlatList, ActivityIndicator, Keyboard, Animated, Linking, TextInput } from 'react-native';
import { Map, Camera, Marker, GeoJSONSource, Layer, UserLocation } from '@maplibre/maplibre-react-native';
import { create } from 'zustand';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '../theme';
import { useT } from '../i18n';
import { MAP_STYLE_LIGHT, MAP_STYLE_DARK } from '../config';
import { useSession, getPreciseLocation, reverseGeocode, searchPlaces, getRoute, haversineKm } from '../services';
import { Txt, Btn, Icon, IconBtn, Row, Chip, toast, useDebounced, confirm } from '../components';

// Results handed back to the screen that opened the picker: usePicked.getState()[key]
export const usePicked = create((set) => ({
  set: (key, value) => set({ [key]: value }),
  clear: (key) => set({ [key]: null }),
}));

const PAKISTAN = { lat: 30.3753, lng: 69.3451 };

function useMapStyle() {
  const th = useTheme();
  return th.dark ? MAP_STYLE_DARK : MAP_STYLE_LIGHT;
}

// ---------------------------------------------------------------------
// Location picker
// ---------------------------------------------------------------------
export function MapPickerScreen({ navigation, route }) {
  const th = useTheme();
  const { t, row, isUr } = useT();
  const insets = useSafeAreaInsets();
  const mapStyle = useMapStyle();
  const me = useSession((s) => s.me);
  const key = route?.params?.key || 'default';
  const initial = route?.params?.initial;
  const startAt = initial && Number.isFinite(initial.lat) ? initial : null;

  const cam = useRef(null);
  const [center, setCenter] = useState(startAt ? { lat: startAt.lat, lng: startAt.lng } : null);
  const [address, setAddress] = useState(startAt?.address || '');
  const [addrBusy, setAddrBusy] = useState(false);
  const [moving, setMoving] = useState(false);
  const [gps, setGps] = useState(null); // {lat,lng,acc}
  const [gpsBusy, setGpsBusy] = useState(false);
  const [q, setQ] = useState('');
  const [results, setResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const dq = useDebounced(q, 450);
  const lift = useRef(new Animated.Value(0)).current;
  const geoSeq = useRef(0);
  const lastLookup = useRef(null);

  // Pin lifts while dragging, drops when the map stops
  useEffect(() => {
    Animated.spring(lift, { toValue: moving ? -14 : 0, useNativeDriver: true, speed: 30, bounciness: 8 }).start();
  }, [moving, lift]);

  const flyTo = (lat, lng, zoom = 17.5) => {
    cam.current?.flyTo({ center: [lng, lat], zoom, duration: 900 });
    setCenter({ lat, lng });
  };

  const locate = async (silent) => {
    setGpsBusy(true);
    try {
      const p = await getPreciseLocation();
      setGps(p);
      flyTo(p.lat, p.lng, 18);
      lookup(p.lat, p.lng);
    } catch (e) {
      if (!silent) {
        const go = await confirm('Permission needed', 'HomeDrive uses your location to set your job address and show nearby workers.', { okText: 'Open settings' });
        if (go) Linking.openSettings();
      }
    } finally {
      setGpsBusy(false);
    }
  };

  const lookup = async (lat, lng) => {
    lastLookup.current = { lat, lng };
    const seq = ++geoSeq.current;
    setAddrBusy(true);
    const a = await reverseGeocode(lat, lng);
    if (seq === geoSeq.current) {
      setAddress(a);
      setAddrBusy(false);
    }
  };

  useEffect(() => {
    if (!startAt) locate(true);
    else if (!startAt.address) lookup(startAt.lat, startAt.lng);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Address search
  useEffect(() => {
    let alive = true;
    if (dq.trim().length < 3) {
      setResults([]);
      return;
    }
    setSearching(true);
    searchPlaces(dq, center || gps).then((r) => {
      if (alive) {
        setResults(r);
        setSearching(false);
      }
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dq]);

  const onRegionDidChange = (e) => {
    setMoving(false);
    const c = e?.nativeEvent?.center;
    if (!c) return;
    const lat = c[1];
    const lng = c[0];
    setCenter({ lat, lng });
    // Look up the address whenever the pin really moved (> 5 m)
    const prev = lastLookup.current;
    if (!prev || (haversineKm(prev.lat, prev.lng, lat, lng) ?? 1) > 0.005) {
      lastLookup.current = { lat, lng };
      lookup(lat, lng);
    }
  };

  const confirmPick = () => {
    if (!center) return toast('Pick location', 'error');
    usePicked.getState().set(key, {
      lat: Math.round(center.lat * 1e7) / 1e7,
      lng: Math.round(center.lng * 1e7) / 1e7,
      address: address || `${center.lat.toFixed(5)}, ${center.lng.toFixed(5)}`,
      acc: gps && haversineKm(gps.lat, gps.lng, center.lat, center.lng) < 0.03 ? gps.acc : null,
    });
    navigation.goBack();
  };

  const initialView = startAt ? { center: [startAt.lng, startAt.lat], zoom: 17.5 } : { center: [PAKISTAN.lng, PAKISTAN.lat], zoom: 5 };
  const pinOffset = useMemo(() => [{ translateY: lift }], [lift]);

  return (
    <View style={{ flex: 1, backgroundColor: th.colors.bg }}>
      <Map
        style={{ flex: 1 }}
        mapStyle={mapStyle}
        logo={false}
        attribution
        attributionPosition={{ bottom: 200, left: 8 }}
        compass={false}
        touchPitch={false}
        onRegionIsChanging={() => !moving && setMoving(true)}
        onRegionDidChange={onRegionDidChange}
      >
        <Camera ref={cam} initialViewState={initialView} maxZoom={20} />
        {gps ? <UserLocation accuracy animated /> : null}
      </Map>

      {/* Fixed centre pin: the tip of the pin marks the exact saved point */}
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 0, height: 0 }}>
          <Animated.View style={{ position: 'absolute', bottom: -4, left: -70, width: 140, alignItems: 'center', transform: pinOffset }}>
            <View style={{ backgroundColor: th.colors.primary, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, marginBottom: 2 }}>
              <Txt size="xs" bold color="#fff" center>
                {t('Pick location')}
              </Txt>
            </View>
            <Icon name="map-marker" size={52} color={th.colors.primary} />
          </Animated.View>
          <View style={{ position: 'absolute', left: -5, top: -2, width: 10, height: 4, borderRadius: 5, backgroundColor: 'rgba(0,0,0,0.35)' }} />
        </View>
      </View>

      {/* Top: back + search */}
      <View style={{ position: 'absolute', top: insets.top + 8, left: 12, right: 12 }}>
        <View style={{ flexDirection: row, alignItems: 'center', gap: 8 }}>
          <IconBtn name={isUr ? 'arrow-right' : 'arrow-left'} bg={th.colors.card} onPress={() => navigation.goBack()} label="Back" />
          <View style={{ flex: 1, flexDirection: row, alignItems: 'center', backgroundColor: th.colors.card, borderRadius: 14, paddingHorizontal: 12, height: 46, elevation: 4, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8 }}>
            <Icon name="magnify" size={20} color={th.colors.muted} />
            <SearchInput value={q} onChange={setQ} placeholder={t('Search')} />
            {searching ? <ActivityIndicator size="small" color={th.colors.primary} /> : q ? <Icon name="close" size={20} color={th.colors.muted} onPress={() => setQ('')} /> : null}
          </View>
        </View>
        {results.length ? (
          <View style={{ marginTop: 6, backgroundColor: th.colors.card, borderRadius: 14, maxHeight: 300, elevation: 6, overflow: 'hidden' }}>
            <FlatList
              keyboardShouldPersistTaps="handled"
              data={results}
              keyExtractor={(r, i) => `${r.id}_${i}`}
              renderItem={({ item }) => (
                <Pressable
                  onPress={() => {
                    Keyboard.dismiss();
                    setQ('');
                    setResults([]);
                    lastLookup.current = { lat: item.lat, lng: item.lng };
                    flyTo(item.lat, item.lng, 17.5);
                    setAddress([item.title, item.subtitle].filter(Boolean).join(', '));
                  }}
                  style={({ pressed }) => ({ flexDirection: row, gap: 10, padding: 12, borderBottomWidth: 0.5, borderColor: th.colors.border, opacity: pressed ? 0.7 : 1 })}
                >
                  <Icon name="map-marker-outline" size={20} color={th.colors.primary} />
                  <View style={{ flex: 1 }}>
                    <Txt semi numberOfLines={1}>
                      {item.title}
                    </Txt>
                    <Txt size="xs" sub numberOfLines={1}>
                      {item.subtitle}
                    </Txt>
                  </View>
                </Pressable>
              )}
            />
          </View>
        ) : null}
      </View>

      {/* Bottom card */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: th.colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, paddingBottom: insets.bottom + 16, elevation: 12 }}>
        <View style={{ position: 'absolute', right: 16, top: -64 }}>
          <Pressable
            onPress={() => locate(false)}
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: th.colors.card, alignItems: 'center', justifyContent: 'center', elevation: 6, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 8 }}
            accessibilityLabel="My location"
          >
            {gpsBusy ? <ActivityIndicator color={th.colors.primary} /> : <Icon name="crosshairs-gps" size={26} color={th.colors.primary} />}
          </Pressable>
        </View>
        {(me?.addresses || []).length ? (
          <FlatList
            horizontal
            data={me.addresses}
            keyExtractor={(a) => a.id}
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 8, paddingBottom: 12 }}
            renderItem={({ item }) => (
              <Chip
                small
                icon={item.label === 'Office' ? 'briefcase-outline' : 'home-outline'}
                label={item.label}
                onPress={() => {
                  lastLookup.current = { lat: item.lat, lng: item.lng };
                  flyTo(item.lat, item.lng, 18);
                  setAddress(item.address);
                }}
              />
            )}
          />
        ) : null}
        <Row gap={10} center={false}>
          <Icon name="map-marker-radius" size={24} color={th.colors.primary} style={{ marginTop: 2 }} />
          <View style={{ flex: 1, minHeight: 44 }}>
            <Txt size="s" sub>
              {t('Address')}
            </Txt>
            {addrBusy || moving ? <ActivityIndicator size="small" color={th.colors.primary} style={{ alignSelf: 'flex-start', marginTop: 4 }} /> : <Txt semi numberOfLines={2}>{address || '—'}</Txt>}
            {gps?.acc ? (
              <Txt size="xs" muted>
                GPS ± {Math.round(gps.acc)} m
              </Txt>
            ) : null}
          </View>
        </Row>
        <View style={{ height: 12 }} />
        <Btn title={t('Confirm')} icon="check" onPress={confirmPick} disabled={!center || moving} />
      </View>
    </View>
  );
}

// Plain TextInput styled for the floating search bar
function SearchInput({ value, onChange, placeholder }) {
  const th = useTheme();
  const { align } = useT();
  return (
    <TextInput
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={th.colors.muted}
      style={{ flex: 1, color: th.colors.text, fontSize: th.font.m, paddingHorizontal: 8, textAlign: align }}
      returnKeyType="search"
      autoCorrect={false}
    />
  );
}

// ---------------------------------------------------------------------
// Marker bubble
// ---------------------------------------------------------------------
const Bubble = memo(function Bubble({ icon, color, size = 38 }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: '#fff', elevation: 4 }}>
        <Icon name={icon} size={size * 0.5} color="#fff" />
      </View>
      <View style={{ width: 0, height: 0, borderLeftWidth: 6, borderRightWidth: 6, borderTopWidth: 8, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: color, marginTop: -2 }} />
    </View>
  );
});

function boundsOf(points) {
  const lats = points.map((p) => p.lat);
  const lngs = points.map((p) => p.lng);
  return [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)];
}

// ---------------------------------------------------------------------
// Job map: client sees the worker coming, worker sees the job
// ---------------------------------------------------------------------
export function JobMap({ job, workerPos, height = 240, showRoute = true, onEta, interactive = true }) {
  const th = useTheme();
  const mapStyle = useMapStyle();
  const cam = useRef(null);
  const [routeLine, setRouteLine] = useState(null);
  const lastRouteFrom = useRef(null);
  const target = job && Number.isFinite(job.lat) ? { lat: job.lat, lng: job.lng } : null;
  const w = workerPos && Number.isFinite(workerPos.lat) ? workerPos : null;

  // Recalculate route only when the worker moved > 150 m (saves free API quota)
  useEffect(() => {
    if (!showRoute || !w || !target) return;
    const prev = lastRouteFrom.current;
    if (prev && (haversineKm(prev.lat, prev.lng, w.lat, w.lng) ?? 1) < 0.15) return;
    lastRouteFrom.current = { lat: w.lat, lng: w.lng };
    let alive = true;
    getRoute(w, target).then((r) => {
      if (!alive) return;
      setRouteLine(r.coords?.length ? r.coords : null);
      onEta && onEta(r);
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w?.lat, w?.lng, target?.lat, target?.lng, showRoute]);

  // Keep both pins in view
  useEffect(() => {
    if (!target) return;
    const t = setTimeout(() => {
      if (w) cam.current?.fitBounds(boundsOf([w, target]), { padding: { top: 60, bottom: 60, left: 60, right: 60 }, duration: 800 });
      else cam.current?.flyTo({ center: [target.lng, target.lat], zoom: 15.5, duration: 600 });
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [w ? Math.round(w.lat * 2000) : 0, w ? Math.round(w.lng * 2000) : 0, target?.lat]);

  if (!target) return null;
  const line = routeLine ? { type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: routeLine } } : null;
  return (
    <View style={{ height, borderRadius: th.radius.l, overflow: 'hidden', backgroundColor: th.colors.card2 }}>
      <Map style={{ flex: 1 }} mapStyle={mapStyle} logo={false} attribution compass={false} touchPitch={false} dragPan={interactive} touchZoom={interactive} touchRotate={false}>
        <Camera ref={cam} initialViewState={{ center: [target.lng, target.lat], zoom: 15 }} />
        {line ? (
          <GeoJSONSource id="route" data={line}>
            <Layer id="route-casing" type="line" style={{ lineColor: '#FFFFFF', lineWidth: 8, lineCap: 'round', lineJoin: 'round' }} />
            <Layer id="route-line" type="line" style={{ lineColor: th.colors.primary, lineWidth: 5, lineCap: 'round', lineJoin: 'round' }} />
          </GeoJSONSource>
        ) : null}
        <Marker id="job" lngLat={[target.lng, target.lat]} anchor="bottom">
          <Bubble icon="home" color={th.colors.danger} />
        </Marker>
        {w ? (
          <Marker id="worker" lngLat={[w.lng, w.lat]} anchor="bottom">
            <Bubble icon="account-hard-hat" color={th.colors.primary} />
          </Marker>
        ) : null}
      </Map>
    </View>
  );
}

// ---------------------------------------------------------------------
// Many points (admin live map)
// points: [{ id, lat, lng, kind: 'worker'|'job'|'sos', label }]
// ---------------------------------------------------------------------
export function PointsMap({ points = [], height = 420, onPressPoint }) {
  const th = useTheme();
  const mapStyle = useMapStyle();
  const cam = useRef(null);
  const valid = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng)).slice(0, 400);
  const fitted = useRef(false);
  useEffect(() => {
    if (fitted.current || !valid.length) return;
    fitted.current = true;
    const t = setTimeout(() => {
      if (valid.length === 1) cam.current?.flyTo({ center: [valid[0].lng, valid[0].lat], zoom: 13, duration: 600 });
      else cam.current?.fitBounds(boundsOf(valid), { padding: { top: 50, bottom: 50, left: 50, right: 50 }, duration: 600 });
    }, 400);
    return () => clearTimeout(t);
  }, [valid.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const style = {
    worker: { icon: 'account-hard-hat', color: th.colors.primary },
    job: { icon: 'home', color: th.colors.info },
    active: { icon: 'progress-wrench', color: th.colors.warning },
    sos: { icon: 'alarm-light', color: th.colors.danger },
  };
  return (
    <View style={{ height, borderRadius: th.radius.l, overflow: 'hidden', backgroundColor: th.colors.card2 }}>
      <Map style={{ flex: 1 }} mapStyle={mapStyle} logo={false} attribution compass touchPitch={false}>
        <Camera ref={cam} initialViewState={{ center: [PAKISTAN.lng, PAKISTAN.lat], zoom: 5 }} />
        {valid.map((p) => {
          const s = style[p.kind] || style.job;
          return (
            <Marker key={`${p.kind}_${p.id}`} id={`${p.kind}_${p.id}`} lngLat={[p.lng, p.lat]} anchor="bottom" onPress={() => onPressPoint && onPressPoint(p)}>
              <Bubble icon={s.icon} color={s.color} size={30} />
            </Marker>
          );
        })}
      </Map>
    </View>
  );
}