// =====================================================================
// HomeDrive services: all data, money, location, media and push logic.
// Screens call these functions; they never talk to Firebase directly.
// =====================================================================
import { Platform, Linking } from 'react-native';
import { create } from 'zustand';
import Constants from 'expo-constants';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import * as ImagePicker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  sendEmailVerification,
  sendPasswordResetEmail,
  reload,
  updatePassword,
  reauthenticateWithCredential,
  EmailAuthProvider,
  deleteUser,
  onAuthStateChanged,
} from 'firebase/auth';
import {
  doc,
  collection,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  addDoc,
  deleteDoc,
  onSnapshot,
  query,
  where,
  orderBy,
  limit,
  startAfter,
  writeBatch,
  runTransaction,
  increment,
  arrayUnion,
  arrayRemove,
  getAggregateFromServer,
  sum,
  count,
} from 'firebase/firestore';
import { auth, db, FIREBASE_NOT_CONFIGURED } from './firebase';
import { ADMIN_EMAIL, APP, DEFAULT_SETTINGS, KEYS, MAX_MEDIA_BASE64 } from './config';

// ---------------------------------------------------------------------
// PURE HELPERS (no device / network access) — BEGIN_PURE
// ---------------------------------------------------------------------
export const DAY = 86400000;
export const HOUR = 3600000;
export const MIN = 60000;

export const now = () => Date.now();

export function rid(len = 20) {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < len; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
}

export function clamp(n, a, b) {
  return Math.max(a, Math.min(b, n));
}

export function toNum(v, fallback = 0) {
  const n = Number(String(v ?? '').replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) ? n : fallback;
}

export function money(n) {
  const v = Math.round(Number(n) || 0);
  return v.toLocaleString('en-PK');
}

export function isEmail(s) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(s || '').trim());
}

// Pakistani mobile: 03XXXXXXXXX or +923XXXXXXXXX -> normalised to 03XXXXXXXXX
export function normalizePkPhone(s) {
  let d = String(s || '').replace(/[^0-9+]/g, '');
  if (d.startsWith('+92')) d = '0' + d.slice(3);
  else if (d.startsWith('92') && d.length === 12) d = '0' + d.slice(2);
  return /^03\d{9}$/.test(d) ? d : null;
}

export function normalizeTid(s) {
  return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function semverCmp(a, b) {
  const pa = String(a || '0').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b || '0').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1;
    if ((pa[i] || 0) < (pb[i] || 0)) return -1;
  }
  return 0;
}

export function haversineKm(lat1, lng1, lat2, lng2) {
  if ([lat1, lng1, lat2, lng2].some((v) => typeof v !== 'number' || !Number.isFinite(v))) return null;
  const R = 6371;
  const toR = (d) => (d * Math.PI) / 180;
  const dLat = toR(lat2 - lat1);
  const dLng = toR(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toR(lat1)) * Math.cos(toR(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

// Rough city driving ETA when no routing key is configured
export function estimateEtaMin(km) {
  if (km == null) return null;
  return Math.max(3, Math.round(((km * 1.35) / 22) * 60));
}

// ---- Geohash (for "nearby" queries at any scale) ----
const GH32 = '0123456789bcdefghjkmnpqrstuvwxyz';
export function geohashEncode(lat, lng, precision = 5) {
  let idx = 0;
  let bit = 0;
  let even = true;
  let hash = '';
  let latMin = -90;
  let latMax = 90;
  let lngMin = -180;
  let lngMax = 180;
  while (hash.length < precision) {
    if (even) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) {
        idx = idx * 2 + 1;
        lngMin = mid;
      } else {
        idx *= 2;
        lngMax = mid;
      }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) {
        idx = idx * 2 + 1;
        latMin = mid;
      } else {
        idx *= 2;
        latMax = mid;
      }
    }
    even = !even;
    if (++bit === 5) {
      hash += GH32[idx];
      bit = 0;
      idx = 0;
    }
  }
  return hash;
}

export function geohashDecodeBounds(hash) {
  let even = true;
  let latMin = -90;
  let latMax = 90;
  let lngMin = -180;
  let lngMax = 180;
  for (const ch of hash) {
    const v = GH32.indexOf(ch);
    for (let n = 4; n >= 0; n--) {
      const b = (v >> n) & 1;
      if (even) {
        const mid = (lngMin + lngMax) / 2;
        if (b) lngMin = mid;
        else lngMax = mid;
      } else {
        const mid = (latMin + latMax) / 2;
        if (b) latMin = mid;
        else latMax = mid;
      }
      even = !even;
    }
  }
  return { latMin, latMax, lngMin, lngMax };
}

// The cell itself + its 8 neighbours (9 cells, fits Firestore "in" limit of 30)
export function geohashNeighbors(hash) {
  const b = geohashDecodeBounds(hash);
  const dLat = b.latMax - b.latMin;
  const dLng = b.lngMax - b.lngMin;
  const cLat = (b.latMin + b.latMax) / 2;
  const cLng = (b.lngMin + b.lngMax) / 2;
  const out = new Set();
  for (const dy of [-1, 0, 1]) {
    for (const dx of [-1, 0, 1]) {
      let la = cLat + dy * dLat;
      let ln = cLng + dx * dLng;
      if (la > 90 || la < -90) continue;
      if (ln > 180) ln -= 360;
      if (ln < -180) ln += 360;
      out.add(geohashEncode(la, ln, hash.length));
    }
  }
  return [...out];
}

export function geoFields(lat, lng) {
  return { lat, lng, gh4: geohashEncode(lat, lng, 4), gh5: geohashEncode(lat, lng, 5) };
}

export function mergeSettings(remote) {
  const s = { ...DEFAULT_SETTINGS, ...(remote || {}) };
  s.payTo = { ...DEFAULT_SETTINGS.payTo, ...((remote && remote.payTo) || {}) };
  if (!Array.isArray(s.categories) || !s.categories.length) s.categories = DEFAULT_SETTINGS.categories;
  s.commissionPct = clamp(toNum(s.commissionPct, 10), 0, 100);
  s.subscriptionPrice = Math.max(0, toNum(s.subscriptionPrice, 1000));
  s.subscriptionDays = Math.max(1, toNum(s.subscriptionDays, 30));
  s.trialValue = Math.max(0, toNum(s.trialValue, 0));
  s.offerTimeoutSec = clamp(toNum(s.offerTimeoutSec, 180), 30, 3600);
  s.autoConfirmHours = clamp(toNum(s.autoConfirmHours, 24), 1, 720);
  s.guaranteeDays = clamp(toNum(s.guaranteeDays, 7), 0, 90);
  s.searchRadiusKm = clamp(toNum(s.searchRadiusKm, 10), 1, 50);
  if (!['none', 'days', 'orders'].includes(s.trialType)) s.trialType = 'none';
  return s;
}

export function findCategory(settings, catId) {
  return (settings?.categories || []).find((c) => c.id === catId) || null;
}

export function findSub(settings, catId, subId) {
  const c = findCategory(settings, catId);
  return (c?.subs || []).find((s) => s.id === subId) || null;
}

// Worker access & commission — the single source of truth.
export function workerAccess(me, settings, t = now()) {
  const s = settings || DEFAULT_SETTINGS;
  const verified = me?.verification === 'approved';
  const active = (me?.status || 'active') === 'active';
  const subActive = (me?.subUntil || 0) > t;
  const trialActive =
    (me?.trialEndsAt || 0) > t || ((me?.trialOrdersLeft || 0) > 0 && me?.trialKind === 'orders');
  const free = subActive || trialActive;
  let canOffer = verified && active;
  let reason = null;
  if (!active) reason = 'blocked';
  else if (!verified) reason = me?.verification === 'pending' ? 'pending' : 'unverified';
  if (canOffer && s.subscriptionOn && !s.commissionOn && !free) {
    canOffer = false;
    reason = 'subscription';
  }
  const basePct =
    me?.customCommissionPct !== null && me?.customCommissionPct !== undefined && me?.customCommissionPct !== ''
      ? clamp(toNum(me.customCommissionPct, s.commissionPct), 0, 100)
      : s.commissionPct;
  const pct = s.commissionOn && !free ? basePct : 0;
  return { canOffer, reason, verified, subActive, trialActive, free, pct };
}

// Money split when admin verifies a client's job payment.
// Commission applies to labour price only; approved parts go 100% to worker.
export function computeSplit({ price, partsTotal = 0, me, settings, t = now() }) {
  const acc = workerAccess(me, settings, t);
  const labour = Math.max(0, Math.round(Number(price) || 0));
  const parts = Math.max(0, Math.round(Number(partsTotal) || 0));
  const commission = Math.round((labour * acc.pct) / 100);
  const usesTrialOrder =
    !acc.subActive && (me?.trialEndsAt || 0) <= t && me?.trialKind === 'orders' && (me?.trialOrdersLeft || 0) > 0;
  return {
    pct: acc.pct,
    total: labour + parts,
    commission,
    workerShare: labour + parts - commission,
    usesTrialOrder,
  };
}

// Trial granted when admin approves a worker's ID
export function trialGrant(settings, t = now()) {
  const s = settings || DEFAULT_SETTINGS;
  if (s.trialType === 'days' && s.trialValue > 0)
    return { trialKind: 'days', trialEndsAt: t + s.trialValue * DAY, trialOrdersLeft: 0, trialGiven: true };
  if (s.trialType === 'orders' && s.trialValue > 0)
    return { trialKind: 'orders', trialEndsAt: 0, trialOrdersLeft: Math.round(s.trialValue), trialGiven: true };
  return { trialKind: 'none', trialEndsAt: 0, trialOrdersLeft: 0, trialGiven: true };
}

export function extendSubscription(currentUntil, days, t = now()) {
  return Math.max(currentUntil || 0, t) + Math.max(1, days) * DAY;
}

export const JOB_STATUS = {
  OPEN: 'open',
  ACCEPTED: 'accepted',
  ONWAY: 'onway',
  ARRIVED: 'arrived',
  DONE: 'done', // worker marked work done, waiting for client
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  DISPUTED: 'disputed',
};

export const ACTIVE_STATUSES = ['accepted', 'onway', 'arrived', 'done'];

export function statusLabel(status, job, t = now()) {
  if (status === 'open' && job && job.expiresAt && job.expiresAt < t) return 'Expired';
  return (
    {
      open: 'Open',
      accepted: 'Accepted',
      onway: 'On the way',
      arrived: 'Arrived',
      done: 'Work done',
      completed: 'Completed',
      cancelled: 'Cancelled',
      disputed: 'Disputed',
    }[status] || status
  );
}

export function canAutoComplete(job, settings, t = now()) {
  if (!job || job.status !== 'done' || !job.doneAt) return false;
  const hours = mergeSettings(settings).autoConfirmHours;
  return t >= job.doneAt + hours * HOUR;
}

export function contactVisible(job) {
  return !!job && ACTIVE_STATUSES.includes(job.status);
}

export function avgRating(p) {
  const c = p?.ratingCount || 0;
  return c ? Math.round(((p.ratingSum || 0) / c) * 10) / 10 : 0;
}

export function badgesFor(p) {
  const out = [];
  if (p?.verified) out.push('Verified');
  if ((p?.ratingCount || 0) >= 10 && avgRating(p) >= 4.7) out.push('Top rated');
  if ((p?.jobsDone || 0) >= 100) out.push('100+ jobs');
  else if ((p?.jobsDone || 0) >= 50) out.push('50+ jobs');
  return out;
}

export function fmtCountdown(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

export function fmtDuration(ms) {
  const m = Math.max(0, Math.round(ms / MIN));
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 48) return `${h}h ${m % 60}m`;
  return `${Math.floor(h / 24)}d`;
}

export function fmtDate(ms, withTime = false) {
  if (!ms) return '';
  const d = new Date(ms);
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  let s = `${d.getDate()} ${months[d.getMonth()]} ${d.getFullYear()}`;
  if (withTime) {
    let h = d.getHours();
    const ap = h >= 12 ? 'PM' : 'AM';
    h = h % 12 || 12;
    s += `, ${h}:${String(d.getMinutes()).padStart(2, '0')} ${ap}`;
  }
  return s;
}

export function timeAgo(ms, t, tr) {
  const T = tr || ((k, p) => k.replace('{n}', p?.n));
  const diff = (t || now()) - (ms || 0);
  if (diff < MIN) return T('just now');
  if (diff < HOUR) return T('{n} min ago', { n: Math.floor(diff / MIN) });
  if (diff < DAY) return T('{n} h ago', { n: Math.floor(diff / HOUR) });
  return T('{n} d ago', { n: Math.floor(diff / DAY) });
}

// Chat safety: warn when people share numbers/links to move off-app
export function looksLikeContactShare(text) {
  const s = String(text || '').toLowerCase();
  if (/(\+?92|0)3\d{2}[\s-]?\d{7}/.test(s.replace(/\s+/g, ''))) return true;
  if (/whats\s?app|wa\.me|http|www\.|\.com\b/.test(s)) return true;
  return false;
}

export function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}
// ---------------------------------------------------------------------
// PURE HELPERS — END_PURE
// ---------------------------------------------------------------------

// =====================================================================
// SESSION STORE
// =====================================================================
export const useSession = create((set) => ({
  ready: false,
  authUser: null, // Firebase auth user
  emailVerified: false,
  me: null, // private users/{uid} doc
  profile: null, // public profiles/{uid} doc
  settings: mergeSettings(null),
  settingsLoaded: false,
  online: true,
  set: (patch) => set(patch),
}));

export const isAdminEmail = (email) =>
  String(email || '').trim().toLowerCase() === ADMIN_EMAIL.trim().toLowerCase();

export function friendlyError(e) {
  const code = e?.code || '';
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found'))
    return 'Wrong email or password';
  if (code.includes('email-already-in-use')) return 'This email is already registered. Please log in.';
  if (code.includes('invalid-email')) return 'Enter a valid email';
  if (code.includes('weak-password')) return 'Password must be at least 8 characters';
  if (code.includes('too-many-requests')) return 'Too many attempts. Try again later.';
  if (code.includes('network') || code.includes('unavailable')) return 'No internet connection';
  if (code.includes('requires-recent-login')) return 'Please log out and log in again, then retry.';
  if (code === 'tid-used') return 'This transaction ID was already used.';
  if (e?.userMessage) return e.userMessage;
  return 'Something went wrong. Please try again.';
}

function userError(msg) {
  const e = new Error(msg);
  e.userMessage = msg;
  return e;
}

// ---- Live listeners for the logged-in user ----
let unsubs = [];
function clearUserListeners() {
  unsubs.forEach((u) => {
    try {
      u();
    } catch (e) {}
  });
  unsubs = [];
}

export function startSession() {
  if (FIREBASE_NOT_CONFIGURED) {
    useSession.getState().set({ ready: true });
    return () => {};
  }
  const settingsUnsub = onSnapshot(
    doc(db, 'config', 'app'),
    (snap) => useSession.getState().set({ settings: mergeSettings(snap.exists() ? snap.data() : null), settingsLoaded: true }),
    () => useSession.getState().set({ settingsLoaded: true }),
  );
  const authUnsub = onAuthStateChanged(auth, (user) => {
    clearUserListeners();
    if (!user) {
      useSession.getState().set({ authUser: null, emailVerified: false, me: null, profile: null, ready: true });
      return;
    }
    useSession.getState().set({ authUser: user, emailVerified: !!user.emailVerified, me: null, profile: null, ready: false });
    let gotMe = false;
    let gotProfile = false;
    const mark = () => gotMe && gotProfile && useSession.getState().set({ ready: true });
    unsubs.push(
      onSnapshot(
        doc(db, 'users', user.uid),
        (s) => {
          useSession.getState().set({ me: s.exists() ? { id: s.id, ...s.data() } : null });
          gotMe = true;
          mark();
        },
        () => {
          gotMe = true;
          mark();
        },
      ),
    );
    unsubs.push(
      onSnapshot(
        doc(db, 'profiles', user.uid),
        (s) => {
          useSession.getState().set({ profile: s.exists() ? { id: s.id, ...s.data() } : null });
          gotProfile = true;
          mark();
        },
        () => {
          gotProfile = true;
          mark();
        },
      ),
    );
  });
  return () => {
    settingsUnsub();
    authUnsub();
    clearUserListeners();
  };
}

// =====================================================================
// AUTH
// =====================================================================
export async function signUp({ email, password, name, role, lang }) {
  const em = String(email || '').trim().toLowerCase();
  if (!isEmail(em)) throw userError('Enter a valid email');
  if (String(password || '').length < 8) throw userError('Password must be at least 8 characters');
  if (!String(name || '').trim()) throw userError('Enter your name');
  const cred = await createUserWithEmailAndPassword(auth, em, password);
  await createAccountDocs(cred.user, { name, role, lang });
  try {
    await sendEmailVerification(cred.user);
  } catch (e) {}
  return cred.user;
}

// Creates users/{uid} + profiles/{uid}. Safe to call again (e.g. if signup was interrupted).
export async function createAccountDocs(user, { name, role, lang }) {
  const admin = isAdminEmail(user.email);
  const r = admin ? 'admin' : role === 'worker' ? 'worker' : 'client';
  const t = now();
  const nm = String(name || '').trim().slice(0, 60) || 'User';
  const b = writeBatch(db);
  b.set(doc(db, 'users', user.uid), {
    uid: user.uid,
    email: String(user.email || '').toLowerCase(),
    name: nm,
    phone: '',
    role: r,
    status: 'active',
    lang: lang === 'ur' ? 'ur' : 'en',
    consentVersion: APP.consentVersion,
    consentAt: t,
    createdAt: t,
    verification: r === 'worker' ? 'none' : 'n/a',
    verifyNote: '',
    payoutNumber: '',
    payoutMethod: '',
    subUntil: 0,
    trialKind: 'none',
    trialEndsAt: 0,
    trialOrdersLeft: 0,
    trialGiven: false,
    customCommissionPct: null,
    addresses: [],
    favorites: [],
    emergency: [],
    blocked: [],
  });
  b.set(doc(db, 'profiles', user.uid), {
    uid: user.uid,
    name: nm,
    nameLower: nm.toLowerCase(),
    role: r,
    status: 'active',
    verified: false,
    cat: '',
    experience: 0,
    radiusKm: 10,
    online: false,
    busy: false,
    lat: null,
    lng: null,
    gh4: '',
    gh5: '',
    locAt: 0,
    ratingSum: 0,
    ratingCount: 0,
    jobsDone: 0,
    cancels: 0,
    photo: '',
    bio: '',
    pushToken: '',
    createdAt: t,
  });
  await b.commit();
}

export async function logIn(email, password) {
  const cred = await signInWithEmailAndPassword(auth, String(email || '').trim().toLowerCase(), password);
  return cred.user;
}

export async function logOut() {
  try {
    const u = auth.currentUser;
    if (u) {
      await updateDoc(doc(db, 'profiles', u.uid), { online: false, pushToken: '' }).catch(() => {});
    }
  } finally {
    await signOut(auth);
  }
}

export async function resetPassword(email) {
  const em = String(email || '').trim().toLowerCase();
  if (!isEmail(em)) throw userError('Enter a valid email');
  await sendPasswordResetEmail(auth, em);
}

export async function resendVerification() {
  if (auth.currentUser) await sendEmailVerification(auth.currentUser);
}

// Returns true when the email is verified (refreshes the ID token so rules see it)
export async function refreshEmailVerified() {
  const u = auth.currentUser;
  if (!u) return false;
  await reload(u);
  if (auth.currentUser?.emailVerified) {
    await auth.currentUser.getIdToken(true);
    useSession.getState().set({ authUser: auth.currentUser, emailVerified: true });
    return true;
  }
  return false;
}

export async function changePassword(currentPw, newPw) {
  const u = auth.currentUser;
  if (!u) throw userError('Something went wrong. Please try again.');
  if (String(newPw || '').length < 8) throw userError('Password must be at least 8 characters');
  const cred = EmailAuthProvider.credential(u.email, currentPw);
  await reauthenticateWithCredential(u, cred);
  await updatePassword(u, newPw);
}

// User deletes own account: data is wiped, then the login itself is removed.
export async function deleteMyAccount(currentPw) {
  const u = auth.currentUser;
  if (!u) return;
  const cred = EmailAuthProvider.credential(u.email, currentPw);
  await reauthenticateWithCredential(u, cred);
  await wipeUserData(u.uid, 'deleted', 'Deleted by user');
  await deleteUser(u);
}

// =====================================================================
// PROFILE
// =====================================================================
const OWN_USER_FIELDS = ['name', 'phone', 'lang', 'payoutNumber', 'payoutMethod', 'addresses', 'favorites', 'emergency', 'blocked'];
const OWN_PROFILE_FIELDS = ['name', 'photo', 'cat', 'experience', 'radiusKm', 'online', 'busy', 'bio', 'pushToken'];

function pick(obj, keys) {
  const out = {};
  keys.forEach((k) => {
    if (obj[k] !== undefined) out[k] = obj[k];
  });
  return out;
}

export async function updateMe(patch) {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const u = pick(patch, OWN_USER_FIELDS);
  const p = pick(patch, OWN_PROFILE_FIELDS);
  if (u.name !== undefined) {
    u.name = String(u.name).trim().slice(0, 60);
    p.name = u.name;
    p.nameLower = u.name.toLowerCase();
  }
  if (u.phone !== undefined && u.phone !== '') {
    const ph = normalizePkPhone(u.phone);
    if (!ph) throw userError('Enter a valid Pakistani mobile number (03XXXXXXXXX)');
    u.phone = ph;
  }
  const b = writeBatch(db);
  if (Object.keys(u).length) b.update(doc(db, 'users', uid), u);
  if (Object.keys(p).length) b.update(doc(db, 'profiles', uid), p);
  await b.commit();
}

export async function setWorkerOnline(online, coords) {
  const uid = auth.currentUser?.uid;
  if (!uid) return;
  const patch = { online: !!online, busy: false };
  if (coords && Number.isFinite(coords.lat)) Object.assign(patch, geoFields(coords.lat, coords.lng), { locAt: now() });
  await updateDoc(doc(db, 'profiles', uid), patch);
}

export async function setWorkerBusy(busy) {
  const uid = auth.currentUser?.uid;
  if (uid) await updateDoc(doc(db, 'profiles', uid), { busy: !!busy });
}

let lastWorkerLoc = { at: 0, lat: 0, lng: 0 };
// Keeps the worker's position fresh for matching (throttled: 2 min or 300 m)
export async function updateWorkerPosition(coords, force = false) {
  const uid = auth.currentUser?.uid;
  if (!uid || !coords) return;
  const moved = haversineKm(lastWorkerLoc.lat, lastWorkerLoc.lng, coords.lat, coords.lng) ?? 99;
  if (!force && now() - lastWorkerLoc.at < 2 * MIN && moved < 0.3) return;
  lastWorkerLoc = { at: now(), lat: coords.lat, lng: coords.lng };
  await updateDoc(doc(db, 'profiles', uid), { ...geoFields(coords.lat, coords.lng), locAt: now() }).catch(() => {});
}

export async function getProfile(uid) {
  const s = await getDoc(doc(db, 'profiles', uid));
  return s.exists() ? { id: s.id, ...s.data() } : null;
}

export function subscribeProfile(uid, cb) {
  return onSnapshot(doc(db, 'profiles', uid), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), () => cb(null));
}

export async function saveAddress(addr) {
  const me = useSession.getState().me;
  const list = [...(me?.addresses || [])].filter((a) => a.id !== addr.id);
  list.unshift({ id: addr.id || rid(8), label: addr.label || 'Home', address: addr.address, note: addr.note || '', lat: addr.lat, lng: addr.lng });
  await updateMe({ addresses: list.slice(0, 10) });
}

export async function removeAddress(id) {
  const me = useSession.getState().me;
  await updateMe({ addresses: (me?.addresses || []).filter((a) => a.id !== id) });
}

export async function toggleFavorite(workerId) {
  const uid = auth.currentUser?.uid;
  const me = useSession.getState().me;
  if (!uid) return;
  const has = (me?.favorites || []).includes(workerId);
  await updateDoc(doc(db, 'users', uid), { favorites: has ? arrayRemove(workerId) : arrayUnion(workerId) });
}

export async function toggleBlock(userId) {
  const uid = auth.currentUser?.uid;
  const me = useSession.getState().me;
  if (!uid) return;
  const has = (me?.blocked || []).includes(userId);
  await updateDoc(doc(db, 'users', uid), { blocked: has ? arrayRemove(userId) : arrayUnion(userId) });
}

// Worker gallery (photos of past work) — stored as small compressed images
export function subscribeGallery(uid, cb) {
  return onSnapshot(
    query(collection(db, 'profiles', uid, 'gallery'), orderBy('at', 'desc'), limit(12)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => cb([]),
  );
}
export async function addGalleryPhoto(base64) {
  const uid = auth.currentUser?.uid;
  if (uid) await addDoc(collection(db, 'profiles', uid, 'gallery'), { data: base64, at: now() });
}
export async function removeGalleryPhoto(id) {
  const uid = auth.currentUser?.uid;
  if (uid) await deleteDoc(doc(db, 'profiles', uid, 'gallery', id));
}

// =====================================================================
// WORKER VERIFICATION
// =====================================================================
export async function submitVerification({ front, back, selfie, cat, experience, radiusKm, payoutNumber, payoutMethod }) {
  const uid = auth.currentUser?.uid;
  const me = useSession.getState().me;
  if (!uid) return;
  if (!front || !back || !selfie) throw userError('Required');
  const ph = normalizePkPhone(payoutNumber);
  if (!ph) throw userError('Enter a valid Pakistani mobile number (03XXXXXXXXX)');
  const b = writeBatch(db);
  b.set(doc(db, 'verifications', uid), {
    uid,
    name: me?.name || '',
    email: me?.email || '',
    cat,
    front,
    back,
    selfie,
    submittedAt: now(),
  });
  b.update(doc(db, 'users', uid), {
    verification: 'pending',
    verifyNote: '',
    payoutNumber: ph,
    payoutMethod: payoutMethod || 'Easypaisa',
  });
  b.update(doc(db, 'profiles', uid), {
    cat,
    experience: clamp(toNum(experience, 0), 0, 60),
    radiusKm: clamp(toNum(radiusKm, 10), 1, 50),
  });
  await b.commit();
  notifyAdmins({ title: 'New ID verification', body: `${me?.name || 'Worker'} submitted ID`, data: { screen: 'AdminRequests' } });
}

// =====================================================================
// LOCATION, ADDRESS SEARCH, ROUTES
// =====================================================================
export async function ensureLocationPermission() {
  const cur = await Location.getForegroundPermissionsAsync();
  if (cur.granted) return true;
  const req = await Location.requestForegroundPermissionsAsync();
  return req.granted;
}

function withTimeout(p, ms) {
  return Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}

// Best possible GPS fix: high accuracy first, falls back to last known position.
export async function getPreciseLocation() {
  const ok = await ensureLocationPermission();
  if (!ok) {
    const e = userError('Permission needed');
    e.code = 'location-denied';
    throw e;
  }
  try {
    const servicesOn = await Location.hasServicesEnabledAsync();
    if (!servicesOn && Platform.OS === 'android') {
      await Location.enableNetworkProviderAsync().catch(() => {});
    }
  } catch (e) {}
  try {
    const p = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest }), 15000);
    return { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
  } catch (e) {
    const last = await Location.getLastKnownPositionAsync({ maxAge: 5 * MIN, requiredAccuracy: 200 }).catch(() => null);
    if (last) return { lat: last.coords.latitude, lng: last.coords.longitude, acc: last.coords.accuracy };
    const p = await withTimeout(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 15000);
    return { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy };
  }
}

export async function watchPosition(cb, { distance = 15, interval = 8000 } = {}) {
  const ok = await ensureLocationPermission();
  if (!ok) return { remove: () => {} };
  return Location.watchPositionAsync(
    { accuracy: Location.Accuracy.High, distanceInterval: distance, timeInterval: interval },
    (p) => cb({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, heading: p.coords.heading }),
  );
}

async function fetchJson(url, opts = {}, ms = 12000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, {
      ...opts,
      signal: ctrl.signal,
      headers: { Accept: 'application/json', 'User-Agent': 'HomeDrive/1.0 (Android)', ...(opts.headers || {}) },
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return await r.json();
  } finally {
    clearTimeout(timer);
  }
}

// Address search (TomTom if key set, otherwise free Photon/OpenStreetMap)
export async function searchPlaces(text, near) {
  const q = String(text || '').trim();
  if (q.length < 3) return [];
  try {
    if (KEYS.TOMTOM) {
      const bias = near ? `&lat=${near.lat}&lon=${near.lng}` : '';
      const j = await fetchJson(
        `https://api.tomtom.com/search/2/search/${encodeURIComponent(q)}.json?key=${KEYS.TOMTOM}&countrySet=PK&limit=8&typeahead=true${bias}`,
      );
      return (j.results || []).map((r) => ({
        id: r.id,
        title: r.poi?.name || r.address?.streetName || r.address?.freeformAddress,
        subtitle: r.address?.freeformAddress || '',
        lat: r.position.lat,
        lng: r.position.lon,
      }));
    }
    const bias = near ? `&lat=${near.lat}&lon=${near.lng}` : '';
    const j = await fetchJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=8${bias}`);
    return (j.features || [])
      .filter((f) => !f.properties?.countrycode || f.properties.countrycode === 'PK')
      .map((f, i) => {
        const pr = f.properties || {};
        const parts = [pr.street, pr.district, pr.city || pr.county, pr.state].filter(Boolean);
        return {
          id: `${pr.osm_id || i}`,
          title: pr.name || pr.street || parts[0] || 'Place',
          subtitle: parts.join(', '),
          lat: f.geometry.coordinates[1],
          lng: f.geometry.coordinates[0],
        };
      });
  } catch (e) {
    return [];
  }
}

export async function reverseGeocode(lat, lng) {
  const fallback = `${lat.toFixed(5)}, ${lng.toFixed(5)}`;
  try {
    if (KEYS.TOMTOM) {
      const j = await fetchJson(`https://api.tomtom.com/search/2/reverseGeocode/${lat},${lng}.json?key=${KEYS.TOMTOM}&radius=100`);
      return j.addresses?.[0]?.address?.freeformAddress || fallback;
    }
    const j = await fetchJson(`https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&limit=1`);
    const pr = j.features?.[0]?.properties;
    if (!pr) return fallback;
    const parts = [pr.name, pr.housenumber && pr.street ? `${pr.housenumber} ${pr.street}` : pr.street, pr.district, pr.city || pr.county]
      .filter(Boolean)
      .filter((v, i, a) => a.indexOf(v) === i);
    return parts.join(', ') || fallback;
  } catch (e) {
    return fallback;
  }
}

// Road route + ETA (openrouteservice if key set, otherwise straight line + estimate)
export async function getRoute(from, to) {
  const km = haversineKm(from?.lat, from?.lng, to?.lat, to?.lng);
  const straight = {
    coords: from && to ? [[from.lng, from.lat], [to.lng, to.lat]] : [],
    km,
    etaMin: estimateEtaMin(km),
    real: false,
  };
  if (!KEYS.ORS || km == null) return straight;
  try {
    const j = await fetchJson('https://api.openrouteservice.org/v2/directions/driving-car/geojson', {
      method: 'POST',
      headers: { Authorization: KEYS.ORS, 'Content-Type': 'application/json' },
      body: JSON.stringify({ coordinates: [[from.lng, from.lat], [to.lng, to.lat]] }),
    });
    const f = j.features?.[0];
    if (!f) return straight;
    return {
      coords: f.geometry.coordinates,
      km: Math.round((f.properties.summary.distance / 1000) * 10) / 10,
      etaMin: Math.max(1, Math.round(f.properties.summary.duration / 60)),
      real: true,
    };
  } catch (e) {
    return straight;
  }
}

// =====================================================================
// MEDIA (photos & voice notes stored as compressed base64 in Firestore)
// =====================================================================
export async function pickImage(source = 'library') {
  const perm =
    source === 'camera' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) {
    const e = userError('Permission needed');
    e.code = 'media-denied';
    throw e;
  }
  const opts = { mediaTypes: ['images'], quality: 1, allowsEditing: false, exif: false };
  const r = source === 'camera' ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  if (r.canceled || !r.assets?.length) return null;
  return compressImage(r.assets[0].uri, r.assets[0].width);
}

// Resizes and compresses until it safely fits one Firestore document
export async function compressImage(uri, width = 1600, maxSide = 1080) {
  const steps = [
    { w: maxSide, q: 0.62 },
    { w: 900, q: 0.5 },
    { w: 720, q: 0.42 },
    { w: 560, q: 0.36 },
  ];
  for (const st of steps) {
    const ctx = ImageManipulator.manipulate(uri);
    if (!width || width > st.w) ctx.resize({ width: st.w });
    const img = await ctx.renderAsync();
    const out = await img.saveAsync({ compress: st.q, format: SaveFormat.JPEG, base64: true });
    if (out.base64 && out.base64.length <= MAX_MEDIA_BASE64) return out.base64;
  }
  throw userError('Something went wrong. Please try again.');
}

export async function thumbFromBase64(base64, size = 160) {
  const ctx = ImageManipulator.manipulate(`data:image/jpeg;base64,${base64}`);
  ctx.resize({ width: size });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync({ compress: 0.6, format: SaveFormat.JPEG, base64: true });
  return out.base64;
}

export async function fileToBase64(uri) {
  const f = new File(uri);
  return f.base64();
}

// Writes a base64 voice note to a temp file so it can be played
export async function base64ToTempFile(base64, name) {
  const f = new File(Paths.cache, name);
  if (!f.exists) {
    f.create({ overwrite: true });
    await f.write(base64, { encoding: 'base64' });
  }
  return f.uri;
}

// =====================================================================
// JOBS
// =====================================================================
export async function createJob(input) {
  const uid = auth.currentUser?.uid;
  const st = useSession.getState();
  const me = st.me;
  const settings = st.settings;
  if (!uid || !me) throw userError('Something went wrong. Please try again.');
  const phone = normalizePkPhone(input.phone || me.phone);
  if (!phone) throw userError('Enter a valid Pakistani mobile number (03XXXXXXXXX)');
  if (!input.cat || !Number.isFinite(input.lat) || !Number.isFinite(input.lng)) throw userError('Required');
  const offer = Math.round(toNum(input.offer, 0));
  if (offer < 50) throw userError('Your price');
  if (phone !== me.phone) await updateMe({ phone });
  const sub = findSub(settings, input.cat, input.sub);
  const t = now();
  const jobRef = doc(collection(db, 'jobs'));
  const photos = (input.photos || []).slice(0, settings.maxPhotos || 5);
  const b = writeBatch(db);
  b.set(jobRef, {
    id: jobRef.id,
    clientId: uid,
    clientName: me.name,
    clientPhone: phone,
    cat: input.cat,
    sub: input.sub || '',
    desc: String(input.desc || '').trim().slice(0, 1000),
    address: String(input.address || '').slice(0, 300),
    addressNote: String(input.addressNote || '').slice(0, 200),
    ...geoFields(input.lat, input.lng),
    mediaCount: photos.length,
    hasVoice: !!input.voice,
    offer,
    suggestedMin: sub?.min || 0,
    suggestedMax: sub?.max || 0,
    urgent: !input.scheduledAt,
    scheduledAt: input.scheduledAt || 0,
    status: 'open',
    createdAt: t,
    updatedAt: t,
    expiresAt: t + settings.offerTimeoutSec * 1000,
    offersCount: 0,
    workerId: '',
    workerName: '',
    workerPhone: '',
    price: 0,
    parts: [],
    partsTotal: 0,
    pay: { status: 'unpaid' },
    payout: { status: 'none' },
    rated: { client: false, worker: false },
  });
  photos.forEach((p, i) => b.set(doc(collection(db, 'jobs', jobRef.id, 'media')), { kind: 'photo', data: p, by: uid, at: t + i }));
  if (input.voice) b.set(doc(collection(db, 'jobs', jobRef.id, 'media')), { kind: 'voice', data: input.voice.data, dur: input.voice.dur || 0, by: uid, at: t + 50 });
  await b.commit();
  notifyNearbyWorkers({ id: jobRef.id, cat: input.cat, sub: input.sub, lat: input.lat, lng: input.lng, offer, address: input.address }).catch(() => {});
  return jobRef.id;
}

export function subscribeJob(id, cb) {
  return onSnapshot(doc(db, 'jobs', id), (s) => cb(s.exists() ? { id: s.id, ...s.data() } : null), () => cb(null));
}

export async function getJobMedia(jobId) {
  const s = await getDocs(query(collection(db, 'jobs', jobId, 'media'), orderBy('at', 'asc'), limit(20)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}

// Paged list of my jobs (client or worker)
export function subscribeMyJobs(role, uid, max, cb) {
  const field = role === 'worker' ? 'workerId' : 'clientId';
  return onSnapshot(
    query(collection(db, 'jobs'), where(field, '==', uid), orderBy('createdAt', 'desc'), limit(max || 20)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => cb([]),
  );
}

// Open jobs for a worker: same category, nearby cells, newest first
export function subscribeOpenJobsNear({ cat, lat, lng, radiusKm }, cb) {
  if (!cat || !Number.isFinite(lat)) {
    cb([]);
    return () => {};
  }
  const cells = geohashNeighbors(geohashEncode(lat, lng, 4));
  return onSnapshot(
    query(collection(db, 'jobs'), where('status', '==', 'open'), where('cat', '==', cat), where('gh4', 'in', cells), orderBy('createdAt', 'desc'), limit(40)),
    (s) => {
      const t = now();
      const list = s.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .map((j) => ({ ...j, distKm: haversineKm(lat, lng, j.lat, j.lng) }))
        .filter((j) => j.expiresAt > t && (j.distKm == null || j.distKm <= (radiusKm || 10)));
      cb(list);
    },
    () => cb([]),
  );
}

export async function raiseOffer(jobId, newPrice) {
  const settings = useSession.getState().settings;
  const price = Math.round(toNum(newPrice, 0));
  if (price < 50) throw userError('Your price');
  await updateDoc(doc(db, 'jobs', jobId), { offer: price, expiresAt: now() + settings.offerTimeoutSec * 1000, updatedAt: now() });
  const s = await getDoc(doc(db, 'jobs', jobId));
  if (s.exists()) notifyNearbyWorkers({ id: jobId, ...s.data() }).catch(() => {});
}

export async function repostJob(jobId) {
  const settings = useSession.getState().settings;
  await updateDoc(doc(db, 'jobs', jobId), { expiresAt: now() + settings.offerTimeoutSec * 1000, updatedAt: now() });
  const s = await getDoc(doc(db, 'jobs', jobId));
  if (s.exists()) notifyNearbyWorkers({ id: jobId, ...s.data() }).catch(() => {});
}

export async function cancelJob(job, reason) {
  const uid = auth.currentUser?.uid;
  const by = uid === job.clientId ? 'client' : 'worker';
  const t = now();
  const b = writeBatch(db);
  if (by === 'worker' && job.status !== 'open') {
    // Worker backs out: job goes back to open so client can pick someone else
    b.update(doc(db, 'jobs', job.id), {
      status: 'open',
      workerId: '',
      workerName: '',
      workerPhone: '',
      price: 0,
      expiresAt: t + useSession.getState().settings.offerTimeoutSec * 1000,
      updatedAt: t,
      lastWorkerCancel: { by: uid, reason: String(reason || '').slice(0, 200), at: t },
    });
    b.update(doc(db, 'jobs', job.id, 'offers', uid), { status: 'withdrawn' });
  } else {
    b.update(doc(db, 'jobs', job.id), { status: 'cancelled', cancel: { by, reason: String(reason || '').slice(0, 200), at: t }, updatedAt: t });
  }
  b.update(doc(db, 'profiles', uid), { cancels: increment(1) });
  await b.commit();
  const other = by === 'client' ? job.workerId : job.clientId;
  if (other) notifyUser(other, { title: 'Cancelled', body: reason || '', data: { jobId: job.id } });
}

// ---- Offers ----
export function subscribeOffers(jobId, cb) {
  return onSnapshot(
    query(collection(db, 'jobs', jobId, 'offers'), orderBy('price', 'asc'), limit(50)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() })).filter((o) => o.status === 'pending')),
    () => cb([]),
  );
}

export function subscribeMyOffer(jobId, uid, cb) {
  return onSnapshot(doc(db, 'jobs', jobId, 'offers', uid), (s) => cb(s.exists() ? s.data() : null), () => cb(null));
}

export async function sendOffer(job, { price, eta, note }, workerPos) {
  const uid = auth.currentUser?.uid;
  const st = useSession.getState();
  const acc = workerAccess(st.me, st.settings);
  if (!acc.canOffer) throw userError(acc.reason === 'subscription' ? 'Buy subscription' : 'You can send offers after your ID is approved.');
  const p = Math.round(toNum(price, 0));
  if (p < 50) throw userError('Your offer (Rs)');
  const prof = st.profile || {};
  const distKm = workerPos ? haversineKm(workerPos.lat, workerPos.lng, job.lat, job.lng) : null;
  await setDoc(doc(db, 'jobs', job.id, 'offers', uid), {
    workerId: uid,
    workerName: prof.name || st.me?.name || '',
    photo: prof.photo || '',
    ratingSum: prof.ratingSum || 0,
    ratingCount: prof.ratingCount || 0,
    jobsDone: prof.jobsDone || 0,
    verified: !!prof.verified,
    experience: prof.experience || 0,
    price: p,
    eta: clamp(Math.round(toNum(eta, estimateEtaMin(distKm) || 20)), 1, 600),
    note: String(note || '').slice(0, 200),
    distKm: distKm == null ? null : Math.round(distKm * 10) / 10,
    status: 'pending',
    createdAt: now(),
  });
  updateDoc(doc(db, 'jobs', job.id), { offersCount: increment(1) }).catch(() => {});
  notifyUser(job.clientId, {
    title: 'New offer',
    body: `${prof.name || 'Worker'}: Rs ${money(p)}`,
    data: { jobId: job.id },
  });
}

export async function withdrawOffer(jobId) {
  const uid = auth.currentUser?.uid;
  await updateDoc(doc(db, 'jobs', jobId, 'offers', uid), { status: 'withdrawn' });
}

export async function declineOffer(jobId, workerId) {
  await updateDoc(doc(db, 'jobs', jobId, 'offers', workerId), { status: 'declined' });
}

// Client accepts an offer — transaction guarantees only one worker wins.
export async function acceptOffer(job, offer) {
  const uid = auth.currentUser?.uid;
  await runTransaction(db, async (tx) => {
    const jr = doc(db, 'jobs', job.id);
    const js = await tx.get(jr);
    if (!js.exists() || js.data().status !== 'open') throw userError('Request expired');
    const or = doc(db, 'jobs', job.id, 'offers', offer.workerId);
    const os = await tx.get(or);
    if (!os.exists() || os.data().status !== 'pending') throw userError('Something went wrong. Please try again.');
    const t = now();
    tx.update(jr, {
      status: 'accepted',
      workerId: offer.workerId,
      workerName: offer.workerName,
      price: os.data().price,
      acceptedAt: t,
      updatedAt: t,
      clientPhone: js.data().clientPhone,
    });
  });
  notifyUser(offer.workerId, { title: 'Offer accepted', body: job.address || '', data: { jobId: job.id } });
  return uid;
}

// Worker shares own phone after being accepted (visible only during the job)
export async function shareWorkerPhone(jobId) {
  const me = useSession.getState().me;
  if (me?.phone) await updateDoc(doc(db, 'jobs', jobId), { workerPhone: me.phone });
}

export async function setJobStatus(job, status, extra = {}) {
  const t = now();
  const stamp = { onway: 'onwayAt', arrived: 'arrivedAt' }[status];
  const patch = { status, updatedAt: t, ...extra };
  if (stamp) patch[stamp] = t;
  await updateDoc(doc(db, 'jobs', job.id), patch);
  if (status === 'onway') notifyUser(job.clientId, { title: 'On the way', body: job.workerName || '', data: { jobId: job.id } });
  if (status === 'arrived') notifyUser(job.clientId, { title: 'Arrived', body: job.workerName || '', data: { jobId: job.id } });
}

export async function addParts(job, parts) {
  const clean = (parts || [])
    .map((p) => ({ name: String(p.name || '').slice(0, 60), cost: Math.round(toNum(p.cost, 0)), receipt: !!p.receipt, approved: false }))
    .filter((p) => p.name && p.cost > 0)
    .slice(0, 10);
  await updateDoc(doc(db, 'jobs', job.id), { parts: clean, partsTotal: 0, updatedAt: now() });
}

export async function approveParts(job) {
  const parts = (job.parts || []).map((p) => ({ ...p, approved: true }));
  const total = parts.reduce((a, p) => a + (p.cost || 0), 0);
  await updateDoc(doc(db, 'jobs', job.id), { parts, partsTotal: total, updatedAt: now() });
}

// Worker: "work done" (with optional after-photo)
export async function markWorkDone(job, afterPhoto) {
  const t = now();
  const b = writeBatch(db);
  b.update(doc(db, 'jobs', job.id), { status: 'done', doneAt: t, updatedAt: t });
  if (afterPhoto) b.set(doc(collection(db, 'jobs', job.id, 'media')), { kind: 'after', data: afterPhoto, by: auth.currentUser?.uid, at: t });
  await b.commit();
  notifyUser(job.clientId, { title: 'Is the work done?', body: job.workerName || '', data: { jobId: job.id } });
}

// Client confirms (or auto-complete after timeout by either side)
export async function completeJob(job, by = 'client') {
  const t = now();
  const settings = useSession.getState().settings;
  await updateDoc(doc(db, 'jobs', job.id), {
    status: 'completed',
    completedAt: t,
    completedBy: by,
    guaranteeUntil: t + settings.guaranteeDays * DAY,
    updatedAt: t,
  });
  notifyUser(by === 'client' ? job.workerId : job.clientId, { title: 'Completed', body: '', data: { jobId: job.id } });
}

export async function raiseDispute(job, text, kind = 'problem') {
  const uid = auth.currentUser?.uid;
  const t = now();
  await updateDoc(doc(db, 'jobs', job.id), {
    status: 'disputed',
    dispute: { by: uid, kind, text: String(text || '').slice(0, 1000), at: t, status: 'open', prevStatus: job.status },
    updatedAt: t,
  });
  notifyAdmins({ title: kind === 'guarantee' ? 'Guarantee claim' : 'Job problem', body: text || '', data: { jobId: job.id } });
}

// Worker live position during an active job (throttled to save writes)
const lastJobLoc = {};
export async function updateJobLocation(jobId, coords) {
  const prev = lastJobLoc[jobId];
  const moved = prev ? haversineKm(prev.lat, prev.lng, coords.lat, coords.lng) : 99;
  if (prev && now() - prev.at < 15000 && moved < 0.03) return;
  lastJobLoc[jobId] = { ...coords, at: now() };
  await updateDoc(doc(db, 'jobs', jobId), { wLat: coords.lat, wLng: coords.lng, wAt: now() }).catch(() => {});
}

// =====================================================================
// CHAT
// =====================================================================
export function subscribeMessages(jobId, max, cb) {
  return onSnapshot(
    query(collection(db, 'jobs', jobId, 'messages'), orderBy('at', 'desc'), limit(max || 40)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => cb([]),
  );
}

export async function loadOlderMessages(jobId, beforeAt, max = 40) {
  const s = await getDocs(
    query(collection(db, 'jobs', jobId, 'messages'), orderBy('at', 'desc'), startAfter(beforeAt), limit(max)),
  );
  return s.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function sendMessage(job, { type = 'text', text = '', data = '', dur = 0 }) {
  const uid = auth.currentUser?.uid;
  const role = uid === job.clientId ? 'client' : uid === job.workerId ? 'worker' : 'admin';
  if (type === 'text' && !String(text).trim()) return;
  await addDoc(collection(db, 'jobs', job.id, 'messages'), {
    from: uid,
    role,
    type,
    text: String(text || '').slice(0, 2000),
    data: data || '',
    dur: dur || 0,
    flagged: type === 'text' && looksLikeContactShare(text),
    at: now(),
  });
  const to = role === 'client' ? job.workerId : job.clientId;
  if (to) notifyUser(to, { title: useSession.getState().me?.name || 'Message', body: type === 'text' ? String(text).slice(0, 80) : type === 'image' ? '📷' : '🎤', data: { jobId: job.id, tab: 'chat' }, inbox: false });
}

// =====================================================================
// PAYMENTS (manual verify now; real gateway plugs into payWithGateway)
// =====================================================================
async function createPayment({ kind, amount, method, tid, shot, jobId, workerId, months = 1 }) {
  const uid = auth.currentUser?.uid;
  const me = useSession.getState().me;
  const T = normalizeTid(tid);
  if (T.length < 6) throw userError('Enter transaction ID');
  const pid = `${String(method || 'X').replace(/[^A-Za-z]/g, '').toUpperCase()}_${T}`;
  const ref = doc(db, 'payments', pid);
  try {
    await runTransaction(db, async (tx) => {
    const ex = await tx.get(ref);
    if (ex.exists()) {
      const e = new Error('tid-used');
      e.code = 'tid-used';
      throw e;
    }
    tx.set(ref, {
      id: pid,
      kind,
      userId: uid,
      userName: me?.name || '',
      userEmail: me?.email || '',
      role: me?.role || '',
      jobId: jobId || '',
      workerId: workerId || '',
      amount: Math.round(amount),
      months,
      method,
      tid: T,
      shot: shot || '',
      status: 'pending',
      note: '',
      createdAt: now(),
    });
    if (kind === 'job') tx.update(doc(db, 'jobs', jobId), { pay: { status: 'submitted', paymentId: pid, method }, updatedAt: now() });
    });
  } catch (e) {
    // A TID that belongs to someone else cannot even be read -> treat as used
    if (e?.code === 'tid-used' || String(e?.code || '').includes('permission-denied')) {
      const x = new Error('tid-used');
      x.code = 'tid-used';
      throw x;
    }
    throw e;
  }
  notifyAdmins({ title: kind === 'job' ? 'Job payment to verify' : 'Subscription payment to verify', body: `Rs ${money(amount)} • ${method} • ${T}`, data: { screen: 'AdminRequests' } });
  return pid;
}

export function submitJobPayment(job, { method, tid, shot }) {
  return createPayment({ kind: 'job', amount: (job.price || 0) + (job.partsTotal || 0), method, tid, shot, jobId: job.id, workerId: job.workerId });
}

export function submitSubscriptionPayment({ method, tid, shot, months = 1 }) {
  const s = useSession.getState().settings;
  return createPayment({ kind: 'subscription', amount: s.subscriptionPrice * months, method, tid, shot, months });
}

// Demo gateway: simulates a successful online payment and creates a pending
// payment for admin. Replace the body with a real gateway SDK call later.
export async function payWithGateway({ kind, job, months = 1 }) {
  await new Promise((r) => setTimeout(r, 1500));
  const tid = `DEMO${Date.now().toString(36).toUpperCase()}${rid(4).toUpperCase()}`;
  if (kind === 'job') return submitJobPayment(job, { method: 'Demo', tid });
  return submitSubscriptionPayment({ method: 'Demo', tid, months });
}

export function subscribeMyPayments(uid, cb) {
  return onSnapshot(
    query(collection(db, 'payments'), where('userId', '==', uid), orderBy('createdAt', 'desc'), limit(20)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => cb([]),
  );
}

// =====================================================================
// RATINGS
// =====================================================================
export async function rateJob(job, { stars, tags = [], comment = '' }) {
  const uid = auth.currentUser?.uid;
  const raterRole = uid === job.clientId ? 'client' : 'worker';
  const target = raterRole === 'client' ? job.workerId : job.clientId;
  const st = clamp(Math.round(stars), 1, 5);
  const b = writeBatch(db);
  b.set(doc(db, 'reviews', `${job.id}_${raterRole}`), {
    jobId: job.id,
    raterId: uid,
    raterName: useSession.getState().me?.name || '',
    raterRole,
    targetId: target,
    stars: st,
    tags: (tags || []).slice(0, 6),
    comment: String(comment || '').slice(0, 500),
    at: now(),
  });
  b.update(doc(db, 'profiles', target), { ratingSum: increment(st), ratingCount: increment(1), lastReviewId: `${job.id}_${raterRole}` });
  b.update(doc(db, 'jobs', job.id), { [`rated.${raterRole}`]: true });
  await b.commit();
}

export function subscribeReviews(targetId, max, cb) {
  return onSnapshot(
    query(collection(db, 'reviews'), where('targetId', '==', targetId), orderBy('at', 'desc'), limit(max || 20)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => cb([]),
  );
}

// =====================================================================
// SAFETY: SOS, REPORTS, SUPPORT
// =====================================================================
export async function triggerSOS(job, coords) {
  const uid = auth.currentUser?.uid;
  const me = useSession.getState().me;
  let pos = coords;
  if (!pos) pos = await getPreciseLocation().catch(() => null);
  await addDoc(collection(db, 'sos'), {
    userId: uid,
    name: me?.name || '',
    phone: me?.phone || '',
    role: me?.role || '',
    jobId: job?.id || '',
    lat: pos?.lat ?? null,
    lng: pos?.lng ?? null,
    at: now(),
    status: 'open',
  });
  notifyAdmins({ title: '🚨 SOS', body: `${me?.name || ''} ${me?.phone || ''}`, data: { screen: 'AdminRequests' } });
  return pos;
}

export async function reportUser({ target, targetName, jobId, reason, text }) {
  const me = useSession.getState().me;
  await addDoc(collection(db, 'reports'), {
    by: auth.currentUser?.uid,
    byName: me?.name || '',
    target,
    targetName: targetName || '',
    jobId: jobId || '',
    reason: String(reason || '').slice(0, 100),
    text: String(text || '').slice(0, 1000),
    at: now(),
    status: 'open',
  });
  notifyAdmins({ title: 'New report', body: reason || '', data: { screen: 'AdminRequests' } });
}

export async function createTicket(subject, text) {
  const me = useSession.getState().me;
  const t = now();
  const ref = await addDoc(collection(db, 'tickets'), {
    userId: auth.currentUser?.uid,
    name: me?.name || '',
    email: me?.email || '',
    subject: String(subject || '').slice(0, 120),
    status: 'open',
    at: t,
    lastAt: t,
    lastBy: 'user',
  });
  await addDoc(collection(db, 'tickets', ref.id, 'msgs'), { from: 'user', text: String(text || '').slice(0, 2000), at: t });
  notifyAdmins({ title: 'Support ticket', body: subject || '', data: { screen: 'AdminRequests' } });
  return ref.id;
}

export function subscribeMyTickets(uid, cb) {
  return onSnapshot(
    query(collection(db, 'tickets'), where('userId', '==', uid), orderBy('lastAt', 'desc'), limit(20)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => cb([]),
  );
}

export function subscribeTicketMsgs(ticketId, cb) {
  return onSnapshot(
    query(collection(db, 'tickets', ticketId, 'msgs'), orderBy('at', 'asc'), limit(100)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => cb([]),
  );
}

export async function replyTicket(ticketId, text, asAdmin = false) {
  const t = now();
  await addDoc(collection(db, 'tickets', ticketId, 'msgs'), { from: asAdmin ? 'admin' : 'user', text: String(text || '').slice(0, 2000), at: t });
  await updateDoc(doc(db, 'tickets', ticketId), { lastAt: t, lastBy: asAdmin ? 'admin' : 'user', status: 'open' });
}

// =====================================================================
// PUSH NOTIFICATIONS (free Expo push service, sent from the app)
// =====================================================================
export const CHANNEL_JOBS = 'new_jobs_v1';
export const CHANNEL_DEFAULT = 'general_v1';

export async function setupNotificationChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL_JOBS, {
    name: 'New jobs (loud)',
    importance: Notifications.AndroidImportance.MAX,
    sound: 'new_job.wav',
    vibrationPattern: [0, 600, 300, 600, 300, 600],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
    bypassDnd: false,
    enableVibrate: true,
  });
  await Notifications.setNotificationChannelAsync(CHANNEL_DEFAULT, {
    name: 'General',
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 200, 250],
    lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
  });
}

export async function registerPush() {
  try {
    await setupNotificationChannels();
    if (!Device.isDevice) return null;
    let perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) perm = await Notifications.requestPermissionsAsync();
    if (!perm.granted) return null;
    const projectId = Constants?.expoConfig?.extra?.eas?.projectId || Constants?.easConfig?.projectId;
    if (!projectId) return null;
    const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
    const uid = auth.currentUser?.uid;
    const prof = useSession.getState().profile;
    if (uid && token && prof?.pushToken !== token) await updateDoc(doc(db, 'profiles', uid), { pushToken: token });
    return token;
  } catch (e) {
    return null;
  }
}

export async function sendPushRaw(messages) {
  const valid = messages.filter((m) => typeof m.to === 'string' && m.to.startsWith('ExponentPushToken'));
  for (const batch of chunk(valid, 100)) {
    try {
      await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify(batch),
      });
    } catch (e) {}
  }
}

// Push + in-app inbox entry for one user
export async function notifyUser(uid, { title, body = '', data = {}, channel = CHANNEL_DEFAULT, inbox = true }) {
  if (!uid) return;
  try {
    if (inbox) {
      await addDoc(collection(db, 'inbox', uid, 'items'), { title, body, data, at: now(), read: false }).catch(() => {});
    }
    const p = await getProfile(uid);
    if (p?.pushToken) {
      await sendPushRaw([{ to: p.pushToken, title, body, data, sound: 'default', channelId: channel, priority: 'high' }]);
    }
  } catch (e) {}
}

let adminCache = { at: 0, list: [] };
async function adminProfiles() {
  if (now() - adminCache.at < 10 * MIN && adminCache.list.length) return adminCache.list;
  const s = await getDocs(query(collection(db, 'profiles'), where('role', '==', 'admin'), limit(5)));
  adminCache = { at: now(), list: s.docs.map((d) => ({ id: d.id, ...d.data() })) };
  return adminCache.list;
}

export async function notifyAdmins({ title, body = '', data = {} }) {
  try {
    const admins = await adminProfiles();
    await Promise.all(admins.map((a) => notifyUser(a.id, { title, body, data })));
  } catch (e) {}
}

// Loud alert to online, verified workers of the right category nearby
export async function notifyNearbyWorkers(job) {
  const settings = useSession.getState().settings;
  const cells = geohashNeighbors(geohashEncode(job.lat, job.lng, 4));
  const s = await getDocs(
    query(
      collection(db, 'profiles'),
      where('role', '==', 'worker'),
      where('cat', '==', job.cat),
      where('online', '==', true),
      where('verified', '==', true),
      where('gh4', 'in', cells),
      limit(200),
    ),
  );
  const myUid = auth.currentUser?.uid;
  const cat = findCategory(settings, job.cat);
  const msgs = s.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((w) => w.id !== myUid && !w.busy && w.status === 'active')
    .filter((w) => {
      const km = haversineKm(w.lat, w.lng, job.lat, job.lng);
      return km != null && km <= Math.min(w.radiusKm || settings.searchRadiusKm, 50);
    })
    .map((w) => ({
      to: w.pushToken,
      title: `🔔 ${cat?.en || 'New job'} • Rs ${money(job.offer)}`,
      body: job.address || '',
      data: { jobId: job.id, type: 'new_job' },
      channelId: CHANNEL_JOBS,
      sound: 'new_job.wav',
      priority: 'high',
      ttl: settings.offerTimeoutSec,
    }));
  await sendPushRaw(msgs);
  return msgs.length;
}

export function subscribeInbox(uid, max, cb) {
  return onSnapshot(
    query(collection(db, 'inbox', uid, 'items'), orderBy('at', 'desc'), limit(max || 30)),
    (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))),
    () => cb([]),
  );
}

export async function markInboxRead(uid, ids) {
  const b = writeBatch(db);
  ids.slice(0, 400).forEach((id) => b.update(doc(db, 'inbox', uid, 'items', id), { read: true }));
  await b.commit().catch(() => {});
}

// =====================================================================
// APP UPDATES
// =====================================================================
export function appVersion() {
  return Constants?.expoConfig?.version || '1.0.0';
}

export function updateState(settings) {
  const v = appVersion();
  const s = mergeSettings(settings);
  if (semverCmp(v, s.minVersion) < 0 || (s.forceUpdate && semverCmp(v, s.latestVersion) < 0)) return 'force';
  if (semverCmp(v, s.latestVersion) < 0) return 'optional';
  return 'none';
}

export function openStore() {
  Linking.openURL(`market://details?id=${APP.androidPackage}`).catch(() => Linking.openURL(APP.playStoreUrl));
}

// Over-the-air update check (works after EAS Update is configured; safe otherwise)
export async function checkOtaUpdate() {
  try {
    const Updates = require('expo-updates');
    if (!Updates.isEnabled) return 'disabled';
    const r = await Updates.checkForUpdateAsync();
    if (!r.isAvailable) return 'latest';
    await Updates.fetchUpdateAsync();
    await Updates.reloadAsync();
    return 'updated';
  } catch (e) {
    return 'error';
  }
}

// =====================================================================
// ADMIN (rules allow these only for the verified admin email)
// =====================================================================
export async function saveSettings(patch) {
  await setDoc(doc(db, 'config', 'app'), { ...patch, updatedAt: now() }, { merge: true });
}

function listQuery(q, cb) {
  return onSnapshot(q, (s) => cb(s.docs.map((d) => ({ id: d.id, ...d.data() }))), () => cb([]));
}

export const admin = {
  pendingPayments: (cb) => listQuery(query(collection(db, 'payments'), where('status', '==', 'pending'), orderBy('createdAt', 'asc'), limit(50)), cb),
  pendingVerifications: (cb) => listQuery(query(collection(db, 'users'), where('verification', '==', 'pending'), limit(50)), cb),
  pendingPayouts: (cb) => listQuery(query(collection(db, 'jobs'), where('payout.status', '==', 'pending'), orderBy('updatedAt', 'asc'), limit(50)), cb),
  openDisputes: (cb) => listQuery(query(collection(db, 'jobs'), where('status', '==', 'disputed'), orderBy('updatedAt', 'asc'), limit(50)), cb),
  openSOS: (cb) => listQuery(query(collection(db, 'sos'), where('status', '==', 'open'), orderBy('at', 'desc'), limit(50)), cb),
  openReports: (cb) => listQuery(query(collection(db, 'reports'), where('status', '==', 'open'), orderBy('at', 'desc'), limit(50)), cb),
  openTickets: (cb) => listQuery(query(collection(db, 'tickets'), where('status', '==', 'open'), orderBy('lastAt', 'desc'), limit(50)), cb),
  onlineWorkers: (cb) => listQuery(query(collection(db, 'profiles'), where('role', '==', 'worker'), where('online', '==', true), limit(500)), cb),
  activeJobs: (cb) => listQuery(query(collection(db, 'jobs'), where('status', 'in', ['open', ...ACTIVE_STATUSES]), orderBy('updatedAt', 'desc'), limit(300)), cb),
  recentJobs: (max, cb) => listQuery(query(collection(db, 'jobs'), orderBy('createdAt', 'desc'), limit(max || 30)), cb),
  recentUsers: (role, max, cb) =>
    listQuery(
      role && role !== 'all'
        ? query(collection(db, 'users'), where('role', '==', role), orderBy('createdAt', 'desc'), limit(max || 30))
        : query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(max || 30)),
      cb,
    ),
  userJobs: (uid, role, cb) =>
    listQuery(query(collection(db, 'jobs'), where(role === 'worker' ? 'workerId' : 'clientId', '==', uid), orderBy('createdAt', 'desc'), limit(30)), cb),
  ledger: (max, cb) => listQuery(query(collection(db, 'ledger'), orderBy('at', 'desc'), limit(max || 50)), cb),

  async getUser(uid) {
    const [u, p] = await Promise.all([getDoc(doc(db, 'users', uid)), getDoc(doc(db, 'profiles', uid))]);
    return { user: u.exists() ? { id: u.id, ...u.data() } : null, profile: p.exists() ? { id: p.id, ...p.data() } : null };
  },

  async getVerification(uid) {
    const s = await getDoc(doc(db, 'verifications', uid));
    return s.exists() ? s.data() : null;
  },

  async searchUsers(text) {
    const q = String(text || '').trim().toLowerCase();
    if (!q) return [];
    if (q.includes('@')) {
      const s = await getDocs(query(collection(db, 'users'), where('email', '==', q), limit(5)));
      return s.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    if (/^0?3\d{2}/.test(q.replace(/\D/g, '')) && normalizePkPhone(q)) {
      const s = await getDocs(query(collection(db, 'users'), where('phone', '==', normalizePkPhone(q)), limit(5)));
      return s.docs.map((d) => ({ id: d.id, ...d.data() }));
    }
    const s = await getDocs(query(collection(db, 'profiles'), where('nameLower', '>=', q), where('nameLower', '<=', `${q}`), limit(20)));
    return s.docs.map((d) => ({ id: d.id, ...d.data(), _profileOnly: true }));
  },

  async approveVerification(uid) {
    const settings = useSession.getState().settings;
    const u = await getDoc(doc(db, 'users', uid));
    const already = u.exists() && u.data().trialGiven;
    const b = writeBatch(db);
    b.update(doc(db, 'users', uid), { verification: 'approved', verifyNote: '', ...(already ? {} : trialGrant(settings)) });
    b.update(doc(db, 'profiles', uid), { verified: true });
    await b.commit();
    notifyUser(uid, { title: 'Verified', body: 'You can send offers now.' });
  },

  async rejectVerification(uid, note) {
    const b = writeBatch(db);
    b.update(doc(db, 'users', uid), { verification: 'rejected', verifyNote: String(note || '').slice(0, 300) });
    b.update(doc(db, 'profiles', uid), { verified: false });
    await b.commit();
    notifyUser(uid, { title: 'Rejected', body: note || '' });
  },

  // Verify a payment. Job: computes commission & worker share automatically.
  async approvePayment(p) {
    const settings = useSession.getState().settings;
    const t = now();
    let result = null;
    await runTransaction(db, async (tx) => {
      const pr = doc(db, 'payments', p.id);
      const ps = await tx.get(pr);
      if (!ps.exists() || ps.data().status !== 'pending') throw userError('Saved');
      const pay = ps.data();
      if (pay.kind === 'job') {
        const jr = doc(db, 'jobs', pay.jobId);
        const js = await tx.get(jr);
        if (!js.exists()) throw userError('Something went wrong. Please try again.');
        const job = js.data();
        const wr = doc(db, 'users', job.workerId);
        const ws = await tx.get(wr);
        const worker = ws.exists() ? ws.data() : {};
        const split = computeSplit({ price: job.price, partsTotal: job.partsTotal, me: worker, settings, t });
        tx.update(pr, { status: 'approved', decidedAt: t, split });
        tx.update(jr, {
          pay: { status: 'paid', paymentId: p.id, method: pay.method, at: t },
          commissionPct: split.pct,
          commission: split.commission,
          workerShare: split.workerShare,
          total: split.total,
          payout: { status: 'pending', amount: split.workerShare, number: worker.payoutNumber || '', method: worker.payoutMethod || '' },
          updatedAt: t,
        });
        if (split.usesTrialOrder) tx.update(wr, { trialOrdersLeft: increment(-1) });
        tx.update(doc(db, 'profiles', job.workerId), { jobsDone: increment(1) });
        if (split.commission > 0)
          tx.set(doc(collection(db, 'ledger')), { type: 'commission', amount: split.commission, jobId: pay.jobId, userId: job.workerId, at: t });
        tx.set(doc(collection(db, 'ledger')), { type: 'collected', amount: pay.amount, jobId: pay.jobId, userId: pay.userId, at: t });
        result = { kind: 'job', job: { id: pay.jobId, ...job }, split };
      } else {
        const ur = doc(db, 'users', pay.userId);
        const us = await tx.get(ur);
        const until = extendSubscription(us.exists() ? us.data().subUntil : 0, settings.subscriptionDays * (pay.months || 1), t);
        tx.update(pr, { status: 'approved', decidedAt: t });
        tx.update(ur, { subUntil: until });
        tx.set(doc(collection(db, 'ledger')), { type: 'subscription', amount: pay.amount, userId: pay.userId, at: t });
        result = { kind: 'subscription', until };
      }
    });
    if (result?.kind === 'job') {
      notifyUser(p.userId, { title: 'Payment verified', body: `Rs ${money(p.amount)}`, data: { jobId: p.jobId } });
      notifyUser(result.job.workerId, { title: 'Payment verified', body: `Your share: Rs ${money(result.split.workerShare)}`, data: { jobId: p.jobId } });
    } else if (result) {
      notifyUser(p.userId, { title: 'Subscription', body: `Active until ${fmtDate(result.until)}` });
    }
    return result;
  },

  async rejectPayment(p, note) {
    const t = now();
    const b = writeBatch(db);
    b.update(doc(db, 'payments', p.id), { status: 'rejected', note: String(note || '').slice(0, 300), decidedAt: t });
    if (p.kind === 'job' && p.jobId) b.update(doc(db, 'jobs', p.jobId), { pay: { status: 'rejected', paymentId: p.id, note: note || '' }, updatedAt: t });
    await b.commit();
    notifyUser(p.userId, { title: 'Payment rejected', body: note || '', data: p.jobId ? { jobId: p.jobId } : {} });
  },

  async markPayoutPaid(job, tid) {
    const t = now();
    const b = writeBatch(db);
    b.update(doc(db, 'jobs', job.id), { payout: { ...(job.payout || {}), status: 'paid', tid: normalizeTid(tid), at: t }, updatedAt: t });
    b.set(doc(collection(db, 'ledger')), { type: 'payout', amount: job.workerShare || 0, jobId: job.id, userId: job.workerId, tid: normalizeTid(tid), at: t });
    await b.commit();
    notifyUser(job.workerId, { title: 'Paid out', body: `Rs ${money(job.workerShare)}`, data: { jobId: job.id } });
  },

  async resolveDispute(job, { outcome, note }) {
    // outcome: 'complete' | 'cancel' | 'reopen'
    const t = now();
    const status = outcome === 'complete' ? 'completed' : outcome === 'cancel' ? 'cancelled' : job.dispute?.prevStatus || 'accepted';
    await updateDoc(doc(db, 'jobs', job.id), {
      status,
      dispute: { ...(job.dispute || {}), status: 'resolved', note: String(note || '').slice(0, 500), resolvedAt: t },
      ...(status === 'completed' ? { completedAt: job.completedAt || t, completedBy: 'admin' } : {}),
      updatedAt: t,
    });
    [job.clientId, job.workerId].filter(Boolean).forEach((u) => notifyUser(u, { title: 'Dispute resolved', body: note || '', data: { jobId: job.id } }));
  },

  async updateJob(jobId, patch) {
    await updateDoc(doc(db, 'jobs', jobId), { ...patch, updatedAt: now() });
  },

  async deleteJob(jobId) {
    await deleteDoc(doc(db, 'jobs', jobId));
  },

  async setUserStatus(uid, status, reason = '') {
    const b = writeBatch(db);
    b.update(doc(db, 'users', uid), { status, statusReason: String(reason).slice(0, 300) });
    b.update(doc(db, 'profiles', uid), { status, ...(status !== 'active' ? { online: false } : {}) });
    await b.commit();
  },

  async updateUser(uid, userPatch = {}, profilePatch = {}) {
    const b = writeBatch(db);
    if (Object.keys(userPatch).length) b.update(doc(db, 'users', uid), userPatch);
    if (Object.keys(profilePatch).length) b.update(doc(db, 'profiles', uid), profilePatch);
    await b.commit();
  },

  async giveSubscription(uid, days) {
    const s = await getDoc(doc(db, 'users', uid));
    const until = extendSubscription(s.exists() ? s.data().subUntil : 0, days);
    await updateDoc(doc(db, 'users', uid), { subUntil: until });
    notifyUser(uid, { title: 'Subscription', body: `Active until ${fmtDate(until)}` });
    return until;
  },

  async deleteUser(uid) {
    await wipeUserData(uid, 'deleted', 'Deleted by admin');
  },

  async resolveItem(col, id, extra = {}) {
    await updateDoc(doc(db, col, id), { status: col === 'tickets' ? 'closed' : 'resolved', resolvedAt: now(), ...extra });
  },

  async broadcast({ title, body, role }) {
    let last = null;
    let sent = 0;
    for (let page = 0; page < 200; page++) {
      const base = [collection(db, 'profiles')];
      if (role && role !== 'all') base.push(where('role', '==', role));
      base.push(orderBy('createdAt', 'asc'));
      if (last) base.push(startAfter(last));
      base.push(limit(400));
      const s = await getDocs(query(...base));
      if (s.empty) break;
      last = s.docs[s.docs.length - 1];
      const msgs = s.docs
        .map((d) => d.data())
        .filter((p) => p.pushToken && p.status !== 'deleted')
        .map((p) => ({ to: p.pushToken, title, body, sound: 'default', channelId: CHANNEL_DEFAULT }));
      await sendPushRaw(msgs);
      sent += msgs.length;
      if (s.size < 400) break;
    }
    return sent;
  },

  // Money summary using server-side aggregation (scales to millions of rows)
  async moneySummary(fromMs = 0) {
    const base = (type) => query(collection(db, 'ledger'), where('type', '==', type), where('at', '>=', fromMs));
    const agg = async (type) => {
      try {
        const r = await getAggregateFromServer(base(type), { total: sum('amount'), n: count() });
        return { total: r.data().total || 0, n: r.data().n || 0 };
      } catch (e) {
        return { total: 0, n: 0 };
      }
    };
    const [commission, subscription, payout, collected] = await Promise.all([
      agg('commission'),
      agg('subscription'),
      agg('payout'),
      agg('collected'),
    ]);
    let owed = { total: 0, n: 0 };
    try {
      const r = await getAggregateFromServer(query(collection(db, 'jobs'), where('payout.status', '==', 'pending')), {
        total: sum('workerShare'),
        n: count(),
      });
      owed = { total: r.data().total || 0, n: r.data().n || 0 };
    } catch (e) {}
    return { commission, subscription, payout, collected, owed, earnings: commission.total + subscription.total };
  },

  async counts() {
    const c = async (q) => {
      try {
        return (await getAggregateFromServer(q, { n: count() })).data().n || 0;
      } catch (e) {
        return 0;
      }
    };
    const [clients, workers, jobs, completed, online] = await Promise.all([
      c(query(collection(db, 'users'), where('role', '==', 'client'))),
      c(query(collection(db, 'users'), where('role', '==', 'worker'))),
      c(query(collection(db, 'jobs'))),
      c(query(collection(db, 'jobs'), where('status', '==', 'completed'))),
      c(query(collection(db, 'profiles'), where('role', '==', 'worker'), where('online', '==', true))),
    ]);
    return { clients, workers, jobs, completed, online };
  },
};

// Removes personal data and marks the account deleted (used by user & admin)
async function wipeUserData(uid, status, reason) {
  const t = now();
  const b = writeBatch(db);
  b.update(doc(db, 'users', uid), {
    status,
    statusReason: reason,
    name: 'Deleted user',
    phone: '',
    payoutNumber: '',
    addresses: [],
    emergency: [],
    favorites: [],
    deletedAt: t,
  });
  b.update(doc(db, 'profiles', uid), {
    status,
    name: 'Deleted user',
    nameLower: 'deleted user',
    photo: '',
    bio: '',
    online: false,
    pushToken: '',
    lat: null,
    lng: null,
    gh4: '',
    gh5: '',
  });
  b.delete(doc(db, 'verifications', uid));
  await b.commit();
}