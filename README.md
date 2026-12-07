# HomeDrive — Setup se Play Store tak (step by step)

> Har step order mein karein. Koi step skip na karein.

---

## 0. Aapko kya chahiye (sab free)

| Cheez | Kahan se |
|---|---|
| Node.js **22 LTS** | nodejs.org |
| VS Code | code.visualstudio.com |
| Expo account | expo.dev (Sign up) |
| Firebase account | console.firebase.google.com (Gmail se) |
| Android phone | testing ke liye |
| Google Play Console | play.google.com/console (25 dollar, ek dafa) |

---

## 1. Folder banayein aur files rakhein

```
homedrive/
├── App.js
├── index.js
├── app.json
├── eas.json
├── package.json
├── firebase.json
├── firestore.rules
├── firestore.indexes.json
├── google-services.json      ← Firebase se download (step 2.5)
├── README.md
├── PRIVACY.md
├── TERMS.md
├── assets/
│   ├── icon.png
│   ├── adaptive-icon.png
│   ├── splash-icon.png
│   ├── notification-icon.png
│   └── new_job.wav
└── src/
    ├── config.js
    ├── firebase.js
    ├── i18n.js
    ├── theme.js
    ├── services.js
    ├── components.js
    └── screens/
        ├── AuthScreens.js
        ├── MapPicker.js
        ├── ClientScreens.js
        ├── WorkerScreens.js
        ├── JobScreens.js
        ├── SettingsScreens.js
        └── AdminScreens.js
```

VS Code mein `homedrive` folder kholein → **Terminal → New Terminal**:

```bash
npm install
```

---

## 2. Firebase setup (free Spark plan)

1. console.firebase.google.com → **Add project** → naam `homedrive` → Google Analytics OFF → Create.
2. **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save.**
3. **Build → Firestore Database → Create database** → location **asia-south1 (Mumbai)** → **Production mode** → Create.
4. **Project settings (⚙) → General → Your apps → Web (`</>`)** → naam `homedrive-web` → Register.
   Jo `firebaseConfig` dikhe, uski values `src/config.js` mein `FIREBASE_CONFIG` ke andar paste karein (sirf `FILL_...` wali jagah).

5. **Android app bhi add karein (push notifications ke liye zaroori):**
   Project settings → General → **Add app → Android** → package name: **com.homedrive.app** → Register →
   **google-services.json** download karein → `homedrive/` folder (App.js ke saath) mein rakhein.
   _Is file ke baghair build fail hoga._

### Security rules + indexes deploy karein (zaroori)

```bash
npm install -g firebase-tools
firebase login
firebase use --add        # apna project choose karein, alias: default
firebase deploy --only firestore
```

> Agar `firebase use --add` na chale to: `firebase use <project-id>`.
> Indexes banne mein 5–15 minute lag sakte hain. Tab tak "index" wala error aa sakta hai — ye normal hai.

---

## 3. (Optional) Free map keys

Map **bina key** ke chalta hai (OpenFreeMap). Behtar address search aur road route ke liye:

- **TomTom** (developer.tomtom.com → free account → API key) → `src/config.js` → `KEYS.TOMTOM`
- **openrouteservice** (openrouteservice.org → free account → API key) → `KEYS.ORS`

Khali chhorein to app free OpenStreetMap search aur seedhi line + andaza ETA use karegi.

---

## 4. Expo / EAS setup (push notifications ke liye zaroori)

```bash
npm install -g eas-cli
eas login
eas init                  # app.json mein projectId add ho jayega (push isi se chalta hai)
eas update:configure      # over-the-air updates ke liye
```

### Push notifications ki chaabi (FCM V1) — ek dafa

1. Firebase console → Project settings → **Service accounts** → **Generate new private key** → JSON file download (ye file kisi ko na dein, project folder mein na rakhein).
2. Terminal mein:
   ```bash
   eas credentials
   ```
   → Android → production (aur preview) → **Google Service Account** → **Manage your Google Service Account Key for Push Notifications (FCM V1)** → upload → upar wali JSON file choose karein.

---

## 5. Test APK banayein aur phone par chalayein

```bash
eas build -p android --profile preview
```

Build khatam hone par link milega → phone par APK download → install.

> **Expo Go mein ye app nahi chalegi** (map + tez alert sound native hain). Hamesha APK build use karein.

---

## 6. Admin account banayein

1. App kholein → **Sign up** → email: **syedammar496539@gmail.com** → apna naya password.
2. Inbox mein verification link kholein → app mein **"I have verified"**.
3. Admin panel khul jayega.
4. **Settings tab → Commission/Subscription/Free trial → Save** ek dafa zaroor dabayein (is se app settings save ho jati hain).

Password bhool jayein → Login screen → **Forgot password?** → email par reset link.

---

## 7. Do phones par poora test (Play Store se pehle)

Phone A = Client, Phone B = Worker.

- [ ] B: Signup (worker) → email verify → Verification (CNIC, selfie, wallet number) submit
- [ ] Admin: Requests → Verification → **Verified**
- [ ] B: Online switch ON → "Test alert sound" bajta hai
- [ ] A: Signup (client) → Electrician → Fan → photo + voice note → map pin → price → **Find workers**
- [ ] B: tez alert + "New job!" card → View → counter offer bhejein
- [ ] A: offer accept → map par worker dikhe → chat (text/photo/voice) → call button
- [ ] B: On the way → Arrived → Parts add → Mark work done (after photo)
- [ ] A: Parts approve → **Yes, work is done** → Pay now → TID daalein
- [ ] Admin: Requests → Payment → Confirm → commission/worker share sahi
- [ ] Admin: Requests → Payout → Paid out (TID)
- [ ] Dono: rating de saken
- [ ] B: Subscription → TID → Admin approve → commission 0% ho jaye
- [ ] SOS, Report, Block, Guarantee claim, Language Urdu, Dark mode, 6 themes
- [ ] Delete account (test user se)

---

## 8. Google Play Store par publish

```bash
eas build -p android --profile production     # .aab file banegi
```

Play Console mein:

1. **Create app** → HomeDrive → App → Free.
2. **Privacy policy URL**: `PRIVACY.md` ko apni Netlify site par is URL par lagayein:
   `https://1ammar.netlify.app/homedrive-privacy` (ya `src/config.js` mein URL badlein). Terms bhi isi tarah.
3. **App access**: reviewers ke liye ek test client aur test worker ka email/password dein.
4. **Data safety** form — "collected" mark karein:
   - Location (approximate + precise) — app functionality
   - Personal info: name, email, phone, user IDs
   - Photos (job photos, CNIC/selfie for workers), Audio (voice notes)
   - Messages (in-app chat) — note: admin safety review
   - Financial info: transaction IDs / payment screenshots
   - App info: push token
   - Encryption in transit: **Yes** • Users can request deletion: **Yes**
5. **Account deletion**: app ke andar *Account → Delete account* + email `syedammar496539@gmail.com`.
6. **Content rating** questionnaire → **Target audience 18+**.
7. **Personal developer account**: pehle **Closed testing** — kam az kam **12 testers, 14 din** — phir Production.
8. Production → `.aab` upload → Review ke liye bhejein.

---

## 9. Baad mein update kaise bhejein

**Sirf JS/design change** (zyada tar):
```bash
eas update --branch production --message "fix"
```
Users ko agli dafa app kholne par update mil jata hai.

**Naya native package / app.json change**:
1. `app.json` → `version` barhayein (e.g. 1.0.1) aur `android.versionCode` +1
2. `eas build -p android --profile production` → Play Console par upload
3. Admin → Settings → **Latest** = 1.0.1 (optional update) ya **Minimum** = 1.0.1 (force update)

---

## 10. Kharcha / limits (free plan)

| Service | Free limit |
|---|---|
| Firestore | 50,000 reads + 20,000 writes rozana, 1 GiB data |
| Firebase Auth (email) | Free |
| Expo push | Free |
| EAS Build | 30 builds / mahina, updates 1,000 users tak |
| OpenFreeMap | Bina limit |
| TomTom / openrouteservice | Free daily quota |

Users barhne par: Firebase **Blaze** plan (pay as you go) — code change ki zaroorat nahi.

**Baad mein paid features**
- Phone OTP: Firebase Blaze + per SMS charge → `config` mein `phoneOtpOn`.
- Video upload: Blaze (Cloud Storage).
- Real payment gateway (JazzCash/Easypaisa merchant, Safepay, PayFast): `src/services.js` → `payWithGateway()` ko gateway ke SDK/API se replace karein.

> Personal wallet mein clients ka paisa le kar workers ko bhejna (payment aggregation) State Bank ke rules ke tehat aata hai. Business barhne se pehle kisi accountant/lawyer se mashwara karein aur licensed gateway lein.

---

## 11. Masle aur hal

| Masla | Hal |
|---|---|
| "Setup needed" screen | `src/config.js` mein Firebase keys sahi paste karein, phir APK dobara banayein |
| "Missing or insufficient permissions" | `firebase deploy --only firestore` chalayein |
| "The query requires an index" | Indexes deploy karein; 15 min intezar |
| Push notification nahi aati | `eas init` kiya? Phone settings → HomeDrive → Notifications ON; Battery saver OFF |
| Alert ki awaaz nahi | Phone silent/DND mode mein to nahi? Volume up |
| Map khali | Internet check karein |
| Location ghalat | Phone ki Location → "High accuracy"; map pin ko haath se sahi jagah rakhein |
| Admin panel nahi khulta | Email exact `syedammar496539@gmail.com` + verified honi chahiye |