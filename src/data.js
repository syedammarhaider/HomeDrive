// =====================================================================
//  HomeDrive – Categories, fee helpers, config defaults & demo seed data
// =====================================================================
import { DEFAULT_CONFIG, MANAGER_EMAIL, MANAGER_HASH } from './config';
import { STR } from './i18n';

export { DEFAULT_CONFIG, MANAGER_EMAIL, MANAGER_HASH, STR };

export const CATEGORIES = [
  {
    id: 'electrician',
    en: 'Electrician',
    ur: 'الیکٹریشن',
    icon: 'flash',
    color: '#F59E0B',
    subs: ['Wiring & Breaker', 'Fan / Light Install', 'UPS & Inverter', 'Short Circuit Fix'],
    keys: ['electric', 'electrician', 'wire', 'wiring', 'bijli', 'fan', 'pankha', 'ups', 'inverter', 'breaker', 'switch', 'socket', 'light', 'بجلی', 'الیکٹریشن', 'پنکھا'],
  },
  {
    id: 'plumber',
    en: 'Plumber',
    ur: 'پلمبر',
    icon: 'water-pump',
    color: '#3B82F6',
    subs: ['Pipe Leak Fix', 'Tap & Mixer', 'Water Motor / Tank', 'Drain Unblock'],
    keys: ['plumb', 'plumber', 'pipe', 'leak', 'nal', 'nalka', 'tap', 'toilet', 'sink', 'motor', 'tank', 'paani', 'drain', 'پلمبر', 'پانی', 'نلکا'],
  },
  {
    id: 'ac',
    en: 'AC & Fridge',
    ur: 'اے سی اور فریج',
    icon: 'air-conditioner',
    color: '#06B6D4',
    subs: ['AC Service & Wash', 'Gas Refill', 'AC Install / Unmount', 'Fridge & Dispenser'],
    keys: ['ac', 'aircon', 'air conditioner', 'cooling', 'fridge', 'freezer', 'gas', 'compressor', 'split', 'اے سی', 'فریج'],
  },
  {
    id: 'carpenter',
    en: 'Carpenter',
    ur: 'بڑھئی / کارپینٹر',
    icon: 'hammer-wrench',
    color: '#D97706',
    subs: ['Door & Lock Fix', 'Cupboard & Hinges', 'Bed & Sofa Repair', 'Wood Polish'],
    keys: ['carpenter', 'wood', 'door', 'darwaza', 'lock', 'tala', 'cupboard', 'almari', 'furniture', 'bed', 'lakri', 'لکڑی', 'دروازہ'],
  },
  {
    id: 'painter',
    en: 'Painter',
    ur: 'پینٹر',
    icon: 'format-paint',
    color: '#8B5CF6',
    subs: ['Room Painting', 'Wall Putty & Seepage', 'Door & Grill Paint', 'Texture Wall'],
    keys: ['paint', 'painter', 'rang', 'wall', 'deewar', 'putty', 'distemper', 'seepage', 'پینٹ', 'رنگ'],
  },
  {
    id: 'cleaner',
    en: 'Cleaning',
    ur: 'صفائی',
    icon: 'broom',
    color: '#10B981',
    subs: ['Full House Clean', 'Water Tank Clean', 'Sofa & Carpet Wash', 'Kitchen Deep Clean'],
    keys: ['clean', 'cleaner', 'safai', 'wash', 'dhona', 'sofa', 'carpet', 'tanki', 'maasi', 'صفائی', 'ٹینکی'],
  },
  {
    id: 'appliance',
    en: 'Appliances',
    ur: 'گھریلو آلات',
    icon: 'washing-machine',
    color: '#EC4899',
    subs: ['Washing Machine', 'Microwave & Oven', 'Geyser & Heater', 'TV & LED Mount'],
    keys: ['machine', 'washing', 'geyser', 'heater', 'microwave', 'oven', 'tv', 'led', 'appliance', 'گیزر', 'واشنگ مشین'],
  },
  {
    id: 'mason',
    en: 'Mason & Tile',
    ur: 'راج مستری',
    icon: 'wall',
    color: '#64748B',
    subs: ['Tile & Marble Fix', 'Plaster & Cement', 'Roof Waterproofing', 'Small Renovation'],
    keys: ['mason', 'mistri', 'tile', 'marble', 'cement', 'plaster', 'roof', 'chhat', 'brick', 'مستری', 'ٹائل'],
  },
  {
    id: 'mechanic',
    en: 'Bike & Car',
    ur: 'مکینک',
    icon: 'car-wrench',
    color: '#EF4444',
    subs: ['Car Battery Jump', 'Puncture & Tyre', 'Bike Tuning', 'Oil & Filter'],
    keys: ['car', 'bike', 'mechanic', 'battery', 'tyre', 'puncture', 'gadi', 'motorcycle', 'مکینک', 'گاڑی'],
  },
  {
    id: 'cctv',
    en: 'CCTV & Solar',
    ur: 'کیمرہ اور سولر',
    icon: 'cctv',
    color: '#0EA5E9',
    subs: ['CCTV Camera Setup', 'Solar Panel Wash', 'Solar Inverter Check', 'WiFi & Router'],
    keys: ['cctv', 'camera', 'solar', 'panel', 'wifi', 'internet', 'router', 'سولر', 'کیمرہ'],
  },
];

export function getCategory(id) {
  return CATEGORIES.find((c) => c.id === id) || CATEGORIES[0];
}

export function bidFee(cfg, price, freeBidsUsed) {
  if ((Number(freeBidsUsed) || 0) < (Number(cfg?.freeBids) || 0)) {
    return { free: true, amount: 0 };
  }
  const flat = Number(cfg?.bidFeeFlat) || 0;
  const pct = Number(cfg?.bidFeePct) || 0;
  const exact = flat + ((Number(price) || 0) * pct) / 100;
  return { free: false, amount: Math.max(0, Math.floor(exact)) };
}

export function adFee(cfg, adsCount) {
  if ((Number(adsCount) || 0) < (Number(cfg?.freeAds) || 0)) {
    return { free: true, amount: 0 };
  }
  return { free: false, amount: Math.max(0, Math.round(Number(cfg?.adFee) || 0)) };
}

// ---------------------------------------------------------------------
//  Demo seed data (Faisalabad coordinates, used only by Admin demo tools)
// ---------------------------------------------------------------------
export const DEMO_CLIENTS = [
  { id: 'demo_client_01', name: 'Bilal Ahmed', phone: '+923001110001', area: 'Peoples Colony', lat: 31.4162, lng: 73.1086 },
  { id: 'demo_client_02', name: 'Ayesha Khan', phone: '+923001110002', area: 'Madina Town', lat: 31.4258, lng: 73.1243 },
  { id: 'demo_client_03', name: 'Usman Tariq', phone: '+923001110003', area: 'D Ground', lat: 31.4139, lng: 73.1112 },
  { id: 'demo_client_04', name: 'Sana Malik', phone: '+923001110004', area: 'Susan Road', lat: 31.4214, lng: 73.1187 },
  { id: 'demo_client_05', name: 'Hamza Raza', phone: '+923001110005', area: 'Kohinoor City', lat: 31.4275, lng: 73.1282 },
  { id: 'demo_client_06', name: 'Zainab Ali', phone: '+923001110006', area: 'Civil Lines', lat: 31.4281, lng: 73.0815 },
];

export const DEMO_WORKERS = [
  { id: 'demo_worker_01', name: 'Ustad Tariq', phone: '+923012220001', category: 'electrician', area: 'D Ground', lat: 31.4148, lng: 73.1095, online: true, bio: '12 years experience in house wiring, UPS and breaker panels.', rate: 800, ratingSum: 48, ratingCount: 10, jobs: 24 },
  { id: 'demo_worker_02', name: 'Rashid Plumber', phone: '+923012220002', category: 'plumber', area: 'Madina Town', lat: 31.4265, lng: 73.1260, online: true, bio: 'Pipe fitting, water motor repair, and bathroom leakage specialist.', rate: 700, ratingSum: 44, ratingCount: 9, jobs: 19 },
  { id: 'demo_worker_03', name: 'Imran AC Tech', phone: '+923012220003', category: 'ac', area: 'Susan Road', lat: 31.4201, lng: 73.1171, online: true, bio: 'Inverter AC master service, gas charging, and fridge repair.', rate: 1500, ratingSum: 59, ratingCount: 12, jobs: 31 },
  { id: 'demo_worker_04', name: 'Aslam Carpenter', phone: '+923012220004', category: 'carpenter', area: 'Peoples Colony', lat: 31.4170, lng: 73.1068, online: true, bio: 'Door locks, kitchen cabinets, and furniture repair.', rate: 900, ratingSum: 37, ratingCount: 8, jobs: 15 },
  { id: 'demo_worker_05', name: 'Nadeem Painter', phone: '+923012220005', category: 'painter', area: 'Kohinoor City', lat: 31.4290, lng: 73.1294, online: false, bio: 'Wall putty, interior distemper, and dampness treatment.', rate: 1200, ratingSum: 29, ratingCount: 6, jobs: 11 },
  { id: 'demo_worker_06', name: 'CleanPro Team', phone: '+923012220006', category: 'cleaner', area: 'Civil Lines', lat: 31.4270, lng: 73.0840, online: true, bio: 'Water tank cleaning, sofa shampoo, and deep house cleaning.', rate: 1500, ratingSum: 45, ratingCount: 9, jobs: 18 },
];

export const DEMO_JOBS = [
  { c: 0, cat: 'electrician', sub: 'UPS & Inverter', desc: 'UPS battery not charging and tripping main breaker.', offer: 1200 },
  { c: 1, cat: 'ac', sub: 'AC Service & Wash', desc: '1.5 ton inverter AC needs master wash before summer.', offer: 1800 },
  { c: 2, cat: 'plumber', sub: 'Pipe Leak Fix', desc: 'Kitchen sink drain pipe leaking underneath.', offer: 800 },
  { c: 3, cat: 'carpenter', sub: 'Door & Lock Fix', desc: 'Main wooden door handle lock jammed.', offer: 900 },
];
