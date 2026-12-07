// =====================================================================
// HomeDrive — central configuration
// Edit ONLY the values marked "FILL". Everything else can stay as is.
// =====================================================================

// ---- Admin -----------------------------------------------------------
// The ONLY account that gets the Admin panel. Sign up in the app with this
// email, verify it from your inbox, and choose your own password.
// The password is never stored in code.
export const ADMIN_EMAIL = 'syedammar496539@gmail.com';

// ---- Firebase (FILL) -------------------------------------------------
// Firebase console > Project settings > General > Your apps > Web app > Config
export const FIREBASE_CONFIG = {
  // ⚠ apiKey aur appId apni purani firebaseConfig.ts se COPY-PASTE kar ke dobara check karein
  apiKey: 'AIzaSyAgGbTQDFkyWgodq0rrbGJ79cTpYeMbwbk',
  authDomain: 'homedrive-50192.firebaseapp.com',
  projectId: 'homedrive-50192',
  storageBucket: 'homedrive-50192.firebasestorage.app',
  messagingSenderId: '1045851386909',
  appId: '1:1045851386909:web:f22ee5bce9df8bf34442f4',
};

// ---- Free map / address / route keys (FILL, optional) ----------------
// Map tiles (OpenFreeMap) need NO key.
// TomTom (free): developer.tomtom.com -> address search & reverse lookup.
//   Leave empty to use the free Photon (OpenStreetMap) search instead.
// openrouteservice (free): openrouteservice.org -> road route + ETA.
//   Leave empty to show a straight line + estimated ETA instead.
export const KEYS = {
  TOMTOM: '',
  ORS: '',
};

export const MAP_STYLE_LIGHT = 'https://tiles.openfreemap.org/styles/liberty';
export const MAP_STYLE_DARK = 'https://tiles.openfreemap.org/styles/dark';

// ---- App info --------------------------------------------------------
export const APP = {
  name: 'HomeDrive',
  androidPackage: 'com.homedrive.app',
  playStoreUrl: 'https://play.google.com/store/apps/details?id=com.homedrive.app',
  supportEmail: 'syedammar496539@gmail.com',
  privacyUrl: 'https://1ammar.netlify.app/homedrive-privacy',
  termsUrl: 'https://1ammar.netlify.app/homedrive-terms',
  consentVersion: 1,
};

// ---- Default categories & rate card ----------------------------------
// Admin can edit names, rates and add/remove categories from the app.
// min/max = typical price range (Rs) shown to clients as a guide.
export const DEFAULT_CATEGORIES = [
  {
    id: 'electrician', icon: 'flash', en: 'Electrician', ur: 'الیکٹریشن', active: true,
    subs: [
      { id: 'fan', en: 'Fan repair / fitting', ur: 'پنکھا مرمت / فٹنگ', min: 500, max: 1500 },
      { id: 'wiring', en: 'Wiring / switch board', ur: 'وائرنگ / سوئچ بورڈ', min: 500, max: 3000 },
      { id: 'light', en: 'Lights / fixtures', ur: 'لائٹس / فکسچر', min: 300, max: 1500 },
      { id: 'ups', en: 'UPS / inverter', ur: 'یو پی ایس / انورٹر', min: 800, max: 3000 },
      { id: 'other', en: 'Other electrical work', ur: 'دیگر بجلی کا کام', min: 500, max: 3000 },
    ],
  },
  {
    id: 'plumber', icon: 'water-pump', en: 'Plumber', ur: 'پلمبر', active: true,
    subs: [
      { id: 'leak', en: 'Leakage repair', ur: 'لیکیج مرمت', min: 500, max: 2500 },
      { id: 'tap', en: 'Tap / mixer', ur: 'نلکا / مکسر', min: 400, max: 1500 },
      { id: 'drain', en: 'Drain / blockage', ur: 'نالی / بلاکیج', min: 800, max: 3000 },
      { id: 'tank', en: 'Water tank / motor', ur: 'پانی کی ٹینکی / موٹر', min: 1000, max: 4000 },
      { id: 'other', en: 'Other plumbing work', ur: 'دیگر پلمبنگ کا کام', min: 500, max: 3000 },
    ],
  },
  {
    id: 'carpenter', icon: 'hammer', en: 'Carpenter', ur: 'کارپینٹر', active: true,
    subs: [
      { id: 'door', en: 'Door / lock fitting', ur: 'دروازہ / تالا فٹنگ', min: 500, max: 2500 },
      { id: 'furniture', en: 'Furniture repair', ur: 'فرنیچر مرمت', min: 800, max: 4000 },
      { id: 'cabinet', en: 'Cabinets / shelves', ur: 'الماری / شیلف', min: 1000, max: 6000 },
      { id: 'other', en: 'Other carpentry work', ur: 'دیگر لکڑی کا کام', min: 500, max: 4000 },
    ],
  },
  {
    id: 'ac', icon: 'air-conditioner', en: 'AC Technician', ur: 'اے سی ٹیکنیشن', active: true,
    subs: [
      { id: 'service', en: 'AC service / cleaning', ur: 'اے سی سروس / صفائی', min: 1500, max: 3500 },
      { id: 'gas', en: 'Gas refill', ur: 'گیس ری فل', min: 3000, max: 8000 },
      { id: 'install', en: 'Install / uninstall', ur: 'لگانا / اتارنا', min: 2500, max: 6000 },
      { id: 'repair', en: 'Repair / not cooling', ur: 'مرمت / ٹھنڈا نہیں کر رہا', min: 1000, max: 5000 },
    ],
  },
  {
    id: 'painter', icon: 'format-paint', en: 'Painter', ur: 'پینٹر', active: true,
    subs: [
      { id: 'room', en: 'Room paint', ur: 'کمرے کا پینٹ', min: 3000, max: 15000 },
      { id: 'touchup', en: 'Touch-up / small area', ur: 'ٹچ اپ / چھوٹی جگہ', min: 1000, max: 4000 },
      { id: 'other', en: 'Other paint work', ur: 'دیگر پینٹ کا کام', min: 1500, max: 10000 },
    ],
  },
  {
    id: 'cleaner', icon: 'broom', en: 'Cleaner', ur: 'صفائی والا', active: true,
    subs: [
      { id: 'home', en: 'Home cleaning', ur: 'گھر کی صفائی', min: 1500, max: 6000 },
      { id: 'sofa', en: 'Sofa / carpet', ur: 'صوفہ / قالین', min: 1500, max: 5000 },
      { id: 'tank', en: 'Water tank cleaning', ur: 'ٹینکی کی صفائی', min: 1500, max: 4000 },
    ],
  },
  {
    id: 'appliance', icon: 'washing-machine', en: 'Appliance Repair', ur: 'آلات مرمت', active: true,
    subs: [
      { id: 'fridge', en: 'Fridge / freezer', ur: 'فریج / فریزر', min: 1000, max: 5000 },
      { id: 'washing', en: 'Washing machine', ur: 'واشنگ مشین', min: 800, max: 4000 },
      { id: 'oven', en: 'Microwave / oven', ur: 'مائیکرو ویو / اوون', min: 800, max: 3500 },
      { id: 'geyser', en: 'Geyser', ur: 'گیزر', min: 800, max: 4000 },
    ],
  },
  {
    id: 'locksmith', icon: 'key-variant', en: 'Locksmith', ur: 'چابی ساز', active: true,
    subs: [
      { id: 'open', en: 'Door unlock', ur: 'دروازہ کھولنا', min: 500, max: 2000 },
      { id: 'change', en: 'Lock change', ur: 'تالا تبدیل', min: 800, max: 3000 },
    ],
  },
];

// ---- Default business settings ---------------------------------------
// Admin changes all of these live from Admin > Settings (no app update needed).
export const DEFAULT_SETTINGS = {
  // Earning model (both can be ON together)
  commissionOn: true,
  commissionPct: 10,            // % taken from workers who have no active subscription/trial
  subscriptionOn: true,
  subscriptionPrice: 1000,      // Rs per period
  subscriptionDays: 30,         // length of one subscription period
  // Free trial for newly verified workers: 'none' | 'days' | 'orders'
  trialType: 'days',
  trialValue: 7,
  // Job flow
  offerTimeoutSec: 180,         // client request stays open for offers (3 minutes)
  autoConfirmHours: 24,         // job auto-completes if client does not respond
  guaranteeDays: 7,             // client can raise "problem came back" complaint
  searchRadiusKm: 10,           // default distance for matching workers
  maxPhotos: 5,
  maxVoiceSec: 60,
  // Payments
  payTo: { name: 'Syed Ammar Haider', number: '03451213830', methods: ['Easypaisa', 'JazzCash'] },
  demoGatewayOn: true,          // shows "Pay online (demo)" until a real gateway is connected
  // App control
  latestVersion: '1.0.0',
  minVersion: '1.0.0',          // below this = force update
  updateMessage: '',
  maintenance: false,
  maintenanceMessage: '',
  banners: [],                  // [{ en, ur }] shown on client home
  phoneOtpOn: false,            // phone OTP needs Firebase Blaze plan (paid SMS)
  categories: DEFAULT_CATEGORIES,
};

// Firestore safe size for one base64 media document (Firestore limit is 1 MiB)
export const MAX_MEDIA_BASE64 = 700 * 1024;