# VDS GARAGE — CPM2 Virtual Garage (Firebase edition)

A responsive public CPM2 virtual-car showcase plus a Firebase-backed admin dashboard.

## Included
- Public showroom with live Firestore inventory, search, category filters, sorting, and build detail modal
- Admin sign-in using Firebase Authentication (email/password)
- Admin inventory CRUD: add, edit, publish/hide, delete
- Customer inquiries saved to Firestore and managed in admin (new/contacted/closed)
- Basic first-party event logging for vehicle detail views and inquiry submissions
- Responsive layouts for desktop and mobile
- Firestore security rules included
- Customer contact email configured as `swtv1429@gmail.com`
- No WhatsApp number configured

## A. Create and configure Firebase (required)
1. Open https://console.firebase.google.com/ and create a project (suggested ID: `vds-garage`).
2. Add a **Web App** to the project. Copy the Firebase web configuration.
3. Open `firebase-config.js` and replace all placeholder values in `firebaseConfig` with the values from Firebase Console → Project settings → Your apps.
4. In Firebase Console → **Authentication** → Get started → Sign-in method, enable **Email/Password**.
5. In Authentication → Users, add your administrator account with a strong password. The administrator login email is a separate setting from the public inquiry email.
6. In `firestore.rules`, replace `REPLACE_WITH_ADMIN_LOGIN_EMAIL` with the exact administrator login email. Publish the rules in Firestore → Rules.
7. Create a Firestore database in production mode. Choose a region close to your users (for example, an available Southeast Asia region).
8. In Authentication → Settings → Authorized domains, add your deployed domain (GitHub Pages / Netlify custom domain) if it is not already listed.

**Important:** Do not share the administrator password. Do not put Firebase service-account JSON or private server credentials in website files. The Firebase web config is designed to be used in a browser; security is enforced by Firestore rules.

## B. Add the first CPM2 builds
1. Open the deployed site at `/admin.html`.
2. Sign in using the administrator Firebase Authentication account.
3. Select **ADD BUILD**.
4. Fill in the vehicle name, category, style, display price/value, setup details, image URL, and description.
5. Leave “Visible on public website” checked to publish it.
6. Use EDIT to update a listing, HIDE to remove it from the public site without deleting it, or DELETE to permanently remove it.

The included sample vehicles are shown only if the Firebase inventory cannot be loaded or there are no active Firestore car documents. Replace them by adding your own actual CPM2 screenshots/build data in the admin.

## C. Customer inquiries
The public contact form writes directly to Firestore `inquiries`. Admin can review the name, email, interest, message, and source, then change status to NEW / CONTACTED / CLOSED or delete the inquiry. The public contact email is `swtv1429@gmail.com`, shown in the setup notes for fallback contact. For email delivery notifications, configure a trusted server-side Firebase Extension / Cloud Function or an email form service; never put an email provider secret in browser JavaScript.

## D. Local testing
Because the site uses JavaScript modules, do not open the HTML using `file://`.
From this folder run:

```bash
python -m http.server 8000
```

Open:
- Public site: http://localhost:8000
- Admin dashboard: http://localhost:8000/admin.html

Add `localhost` to Firebase Authentication authorized domains if required.

## E. Deploy

### GitHub Pages
1. Create a GitHub repository and upload all project files to its root.
2. Open Settings → Pages.
3. Select Deploy from a branch → `main` → `/ (root)` → Save.
4. Wait for GitHub Pages to publish.
5. Add the published domain to Firebase Authentication → Authorized domains.
6. Test both `/` and `/admin.html`.

### Netlify
1. Sign in to Netlify → Add new site → Deploy manually.
2. Drag the entire project folder into the deploy area.
3. Add the Netlify domain to Firebase Authentication → Authorized domains.
4. Test both the public site and `/admin.html`.

## F. Analytics and advertising campaign measurement
This version records limited first-party website events in Firestore (`siteEvents`). The admin's “Recorded visits” card counts `page_view` events; vehicle views and inquiry submissions are also recorded. This is not a full analytics product and does not measure impressions, reach, paid-ad CPM, click-through rate, or ad spend.

For real campaign reporting, create GA4, Meta Pixel, and TikTok Pixel accounts and add the official IDs using their current installation instructions. Add a privacy notice/consent flow appropriate to your audience and jurisdiction before enabling advertising cookies/pixels. Use the official Ads Manager dashboards for ad impressions, CPM, spend, and conversions.

## G. Scope and safety notes
- VDS Garage is presented as an independent CPM2 community/virtual garage, not an official game service.
- Prices are display values for virtual showcase context only. The site does not sell real vehicles or process payments.
- No WhatsApp number was supplied, so WhatsApp is not enabled.
- The inquiry email is `swtv1429@gmail.com`; direct email delivery is not automatically sent by Firestore. Inquiries are stored in Firestore and visible in the admin dashboard.
- Firebase usage may incur charges beyond free quotas. Set budget alerts in Google Cloud Billing.
- Back up Firestore data before making major changes.
