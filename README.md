# VDS Garage — CPM2 Community Vehicle Marketplace

A responsive CPM2 virtual-vehicle marketplace. Buyers browse listings, inspect front/side/rear photos, and contact the named seller directly. VDS does not collect online payments.

## Features

- Responsive public marketplace with live Firestore listings
- Search by vehicle, style, category, year/model, or seller
- Category filters and featured / value sorting
- Vehicle detail modal with front, side, and rear image selector
- Seller attribution with direct email and optional phone contact
- Buyer cart and purchase-request submission (requests start as PENDING; no payment is collected)\n- Admin dashboard purchase-request inbox with status updates\n- Seller email notification through SendGrid and optional SMS through Twilio Cloud Function
- Firebase Authentication admin login
- Multiple administrators using a Firestore UID allowlist
- Admin inventory create, edit, publish/hide, and delete
- Cloudinary upload for the primary vehicle image; optional hosted URLs for side/rear angles
- Admin inquiry inbox and basic first-party page/listing events
- Firestore security rules included

## 1. Configure Firebase

This project already contains a Firebase web app configuration in `firebase-config.js`. Confirm it matches your Firebase project.

1. Open Firebase Console and select project `vdsgarage-b9e18`.
2. Under Authentication → Sign-in method, enable **Email/Password**.
3. Under Authentication → Users, create each administrator account.
4. Create a Firestore database if one does not already exist.
5. Publish the included `firestore.rules` in Firestore → Rules.
6. In Authentication → Settings → Authorized domains, add your deployed website domain. Add `localhost` when testing locally if needed.

### Add multiple administrators securely

The site uses a UID allowlist, not a hardcoded email list.

For each administrator:
1. Open Firebase Console → Authentication → Users.
2. Copy that user's **UID**.
3. Open Firestore → Data and create a collection named `admins` if needed.
4. Create a document whose **document ID is exactly the user's UID**.
5. Add a Boolean field named `active` with value `true`.

Repeat for every administrator. To revoke access, set `active` to `false` or delete that user's allowlist document. Do not give administrators permission to edit the `admins` collection through this public website. The rules intentionally deny client-side writes to `admins`.

The first admin account and its allowlist document must be provisioned by the project owner in Firebase Console (or a trusted Admin SDK environment). A person cannot grant themselves admin access from the website.

## 2. Configure vehicle image uploads

The primary image uploader uses Cloudinary.

1. Sign in to Cloudinary and confirm the Cloud Name and unsigned upload preset in `cloudinary-config.js`.
2. The preset must be **unsigned** and restricted to image uploads with a reasonable file-size limit.
3. Never place the Cloudinary API Secret in browser code.
4. The admin editor uploads the primary image. For the side and rear views, paste the corresponding publicly accessible HTTPS image URLs into the optional fields. If an angle is omitted, the primary image is used as its fallback.

Cloudinary unsigned uploads are public-facing. Restrict the preset's allowed formats, size, and upload options in Cloudinary.

## 3. Add CPM2 listings

1. Open `https://YOUR-DOMAIN/admin.html`.
2. Sign in with an allowlisted administrator account.
3. Select **ADD BUILD**.
4. Enter vehicle name, model/year, category, style, display value, setup, and description.
5. Upload the front, side, and rear photos using the three file upload areas.
6. Enter the seller/player name and seller email. Add a phone number only if the seller wants it public.
7. Leave **Visible on public website** checked to publish.
8. Use EDIT to update, HIDE to unpublish without deleting, or DELETE to permanently remove a listing.

Seller contact details entered in the editor are visible to every website visitor. Obtain the seller's permission before publishing their email address or phone number.

## 4. Buyer and seller flow

1. Buyer searches and filters CPM2 vehicle listings.
2. Buyer opens a listing and switches between front, side, and rear views.
3. Buyer reviews the seller identity, vehicle information, and display value.
4. Buyer contacts the named seller directly by email or phone (if supplied).
5. Buyer and seller confirm the vehicle, availability, value, payment method, and in-game handover independently.

**Payment policy:** VDS Garage has no online payment method. It does not collect, hold, or process buyer funds. Buyers and sellers arrange payment and the in-game exchange directly. VDS cannot guarantee a transaction or verify a seller's claims; users should confirm all details in-game before proceeding.

## 5. Website support inquiries

The general contact form is for website support, collaboration, and listing requests. Submissions are stored in Firestore and visible in the admin dashboard. Firestore does not automatically send an email notification. For email delivery, add a trusted server-side Firebase Cloud Function / Extension or a reputable form service; do not put email-provider secrets in frontend files.

## 6. Local testing

JavaScript modules should not be opened through `file://`. From the project folder run:

```bash
python -m http.server 8000
```

Then open:
- Public website: `http://localhost:8000`
- Admin dashboard: `http://localhost:8000/admin.html`

The local server is only for local development/testing. It is **not required** when the website is deployed to GitHub Pages or another static host.

## 7. Deploy to GitHub Pages

1. Upload all files and the `image/` folder to the repository root.
2. Open GitHub repository → Settings → Pages.
3. Select Deploy from a branch, choose `main`, and choose `/ (root)`.
4. Save and wait for GitHub Pages to publish.
5. Add the published domain to Firebase Authentication → Authorized domains.
6. Test the public site and `/admin.html` on the deployed domain.

Netlify and other static hosts can also serve this project. Deploy the complete project folder without changing the relative file structure.

## Important notes

- This is a CPM2 virtual marketplace, not a real-world car dealership or an official CPM2 service.
- Display values are in-game listing values only. They are not currency prices or payment requests.
- No online payment gateway is implemented by design.
- Admin authentication and database authorization are enforced by Firebase Authentication and Firestore rules. Keep the `admins` collection owner-managed.
- Public Firebase web configuration is expected in a client-side app; Firestore rules provide authorization. Never publish service-account credentials or private API secrets.
- Set Firebase/Cloudinary usage alerts and periodically back up Firestore data.


## 8. Cart, pending requests, and seller notifications

The buyer adds one or more vehicles to the browser cart, enters their name and email (phone optional), and submits a purchase request. Each item creates a `purchaseRequests` document with status `pending`. The request appears in the private admin dashboard, where an admin can mark it contacted, completed, or cancelled. The public website does not expose buyer contact details or publish private purchase requests.

### Deploy seller notifications (optional but recommended)

Notifications must run in a trusted server environment. Do not send email or SMS directly from `app.js`, and never put provider API keys in browser files.

1. Install Firebase CLI and initialize Cloud Functions in this project if not already initialized (`firebase init functions`; choose JavaScript and Node 20).
2. From the `functions/` folder run `npm install`.
3. Configure SendGrid sender authentication and set secrets:
   - `firebase functions:secrets:set SENDGRID_API_KEY`
   - `firebase functions:secrets:set NOTIFY_FROM_EMAIL` (a verified sender address)
4. For SMS, create a Twilio account, verify/enable the destination number as required, and set:
   - `firebase functions:secrets:set TWILIO_ACCOUNT_SID`
   - `firebase functions:secrets:set TWILIO_AUTH_TOKEN`
   - `firebase functions:secrets:set TWILIO_FROM_NUMBER`
5. Deploy email notification with `firebase deploy --only functions:notifySellerByEmail`.
6. To enable SMS too, set the three Twilio secrets above, then deploy `firebase deploy --only functions:notifySellerBySms`.
7. Publish the updated root `firestore.rules` in Firebase Console → Firestore → Rules.
8. Test with a seller account that has a valid email and/or phone. Check Cloud Functions logs and provider delivery logs.

Email/SMS delivery requires provider accounts, billing, sender verification, and region/country support. If only email secrets are configured, email works without SMS. If no provider is configured, the purchase request is still saved as PENDING and visible to admins, but no automatic seller notification is sent. SMS is optional and may incur provider charges.

**Privacy and safety:** Seller email/phone is taken from the vehicle listing and sent server-side. Buyer details are visible only to admins and the seller receiving the notification. Do not add a public page that lists pending requests. A cart item is not a reservation or confirmed sale; the seller must confirm availability with the buyer. No payment is collected by VDS.


## 9. Private per-administrator dashboards

See `PRIVATE-ADMIN-DASHBOARDS-SETUP.txt` for the required Firebase setup and migration. Each administrator's listings and buyer requests are isolated by Firebase Auth UID and enforced by Firestore rules. The main administrator's `admins/{uid}` document uses `role: superadmin`; other accounts use `role: admin`. Existing car documents must be assigned an `ownerUid` before they appear in a normal administrator's dashboard. The correct allowlist collection is `admins` (plural), with UID document IDs.


## Contact desk: Admin Contact and Builder Contact

The public contact form has a destination selector. **Admin Contact** submits a normal website-support inquiry. **Builder Contact** is a build submission and requires the sender's name, email, exactly three photos (front/side/rear), and a message. Builder photos are uploaded to the configured Cloudinary unsigned image preset, then their HTTPS URLs are stored with the inquiry in Firestore. Active admins can view the submission and its three photos in Community Inquiries.

Before deploying, verify the Cloudinary cloud name and unsigned upload preset in `cloudinary-config.js`. Restrict the unsigned preset to image uploads, allowed image formats, and an 8 MB maximum. Publish the updated `firestore.rules` from this ZIP in Firebase Console → Firestore Database → Rules. The new form writes `contactType` and `images`; old inquiry documents remain readable. This form saves inquiries to the shared admin inbox; it does not itself send an email notification. Email notifications require a separately configured server-side email provider/function.
