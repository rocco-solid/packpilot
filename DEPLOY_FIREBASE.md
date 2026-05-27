# Deploy PackPilot on the Firebase Spark/free plan

This package is set up for a no-billing Firebase deployment:

- Firebase Hosting serves the static React app.
- Firestore stores trips, bags, items, outfits, and small compressed photo thumbnails.
- Firebase Anonymous Authentication creates a private per-user data namespace.
- No Cloud Run is required.
- No Firebase Storage is required.

## What you need to enable

In the Firebase Console:

1. Create/select your Firebase project.
2. Enable Firestore.
3. Enable Authentication.
4. In Authentication → Sign-in method, enable **Anonymous**.
5. Add a Web App in Project settings → General → Your apps.
6. Copy the Web App config values into `.env`.

## Configure environment variables

Copy the example file:

```bash
cp .env.firebase.example .env
```

Fill in:

```bash
VITE_FIREBASE_API_KEY=YOUR_WEB_API_KEY
VITE_FIREBASE_AUTH_DOMAIN=YOUR_PROJECT_ID.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
VITE_FIREBASE_APP_ID=YOUR_WEB_APP_ID
```

These values are safe to ship in a Firebase web app. Security comes from Firestore rules, not from hiding the Firebase web config.

## Build locally

```bash
npm ci
npm run check
npm run build
```

## Deploy Hosting and Firestore rules

Make sure `.firebaserc` points to your project:

```bash
cp .firebaserc.example .firebaserc
```

Edit `.firebaserc` and replace `YOUR_FIREBASE_PROJECT_ID`.

Then deploy:

```bash
firebase deploy --only hosting,firestore
```

## Firestore security model

The included `firestore.rules` file stores data under:

```text
packpilot_users/{authUserId}/...
```

Only the signed-in anonymous Firebase user can read or write their own data.

## Photo workaround without Firebase Storage

Because Firebase Storage requires the Blaze plan, PackPilot now compresses uploaded photos in the browser and stores them as small inline image strings inside Firestore documents.

Use this for visual references only. It is best for small item/bag/outfit thumbnails, not full-resolution photo libraries. If you later decide to use Blaze, Firebase Storage can be re-enabled for full-size uploads.

## iPhone install flow

After deployment:

1. Open your Firebase Hosting URL on your iPhone in Safari.
2. Tap the Share button.
3. Tap `Add to Home Screen`.
4. Launch PackPilot like a standalone app.

## Important note about anonymous auth

Anonymous auth persists on the same browser/device. If you open the app from a different browser or device, Firebase creates a different anonymous user with a separate PackPilot dataset.

If you want the same trips across multiple devices, the next upgrade should be adding email/password or Google sign-in and linking your anonymous account.
