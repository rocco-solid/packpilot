# Deploy PackPilot on the Firebase Spark/free plan

This package is set up for a no-billing Firebase deployment:

- Firebase Hosting serves the static React app.
- Firestore stores trips, bags, items, outfits, and small compressed photo thumbnails.
- Firebase Authentication uses **Email/Password** sign-in to create a private per-user data namespace.
- No Cloud Run is required.
- No Firebase Storage is required.

## What you need to enable

In the Firebase Console:

1. Create/select your Firebase project.
2. Enable Firestore (Native mode; pick a region close to you).
3. Enable Authentication.
4. In **Authentication → Sign-in method**, enable **Email/Password**.
   Anonymous sign-in should be **disabled**.
5. Add a Web App in **Project settings → General → Your apps**.
6. Copy the Web App config values into `.env`.

## Configure environment variables

Copy the example file:

```bash
cp .env.example .env
```

Fill in:

```bash
VITE_FIREBASE_API_KEY=YOUR_WEB_API_KEY
VITE_FIREBASE_AUTH_DOMAIN=YOUR_PROJECT_ID.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
VITE_FIREBASE_APP_ID=YOUR_WEB_APP_ID
```

These values are safe to ship in a Firebase web app. Security comes from
Firestore rules, not from hiding the Firebase web config.

## Build locally

```bash
npm ci
npm run check
npm run build
```

The build script loads `.env` via `dotenv` and inlines the `VITE_FIREBASE_*`
values into the static bundle that ends up in `dist/public/`.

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

Only the signed-in Firebase user can read or write documents under their
own `packpilot_users/{uid}/...` subtree. Everything else is denied by
default.

## Photo workaround without Firebase Storage

Because Firebase Storage requires the Blaze plan, PackPilot compresses
uploaded photos in the browser (max 640px, JPEG quality 0.72) and stores
them as small inline image strings inside Firestore documents.

Use this for visual references only. It is best for small item/bag/outfit
thumbnails, not full-resolution photo libraries. If you later decide to
use Blaze, Firebase Storage can be re-enabled for full-size uploads.

## iPhone install flow

After deployment:

1. Open your Firebase Hosting URL on your iPhone in Safari.
2. Tap the Share button.
3. Tap `Add to Home Screen`.
4. Launch PackPilot like a standalone app.

## Account & sign-in notes

- Sign in (or create a new account) with the email/password sign-in page.
- The same account can be reused on any device — all trips, bags, items,
  and outfits live under your Firebase user id in Firestore.
- Sign out from the link at the bottom of the sidebar.
- If you forget your password, reset it from the Firebase Console
  (Authentication → Users), or add Firebase's built-in password reset
  email flow.
