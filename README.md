# Foldr

Orders, bills, daily cash, spending, and reports for the shop. It is one web app: phones and computers open the same address, so every update and fix reaches all of them. On a phone it can be added to the home screen and opens like an app.

## Run it on a computer
Needs Node.js 22 or newer and PostgreSQL.
1. `npm install`
2. Copy `.env.example` to `.env` and fill it in. `BETTER_AUTH_SECRET` is 32 or more random letters (`openssl rand -hex 32`), `APP_URL` is `http://localhost:3000`, and the owner password needs at least 10 characters.
3. `node --env-file=.env setup.js` makes the tables and the owner's login.
4. `node --env-file=.env start.js`, then open http://localhost:3000.

## Two ways to use it
- **One phone, no monthly pay:** an Android app file, made with `android/build.sh`. All screens and all records are inside the phone. It opens without internet; WhatsApp messages use the phone's internet. The same screens can also be a website: `node phone/build.js dist`.
- **Many phones (`render-online.yaml`):** all phones share one database, with a login. This has a monthly cost. In Render: New, Blueprint, choose this repository, set the file to `render-online.yaml`, then type the owner's email and password. Any host that runs Node.js with PostgreSQL also works: set the values in `.env.example` and start with `npm run online`. The address must be https.

There is no way yet to move records from the first to the second.

## Everyday care, one phone
- **Back up:** in Settings, "Save backup" makes a file. Keep it outside the phone. "Bring back a backup" reads it, on this phone or a new one.
- **Automatic backup (Android app):** "Turn on automatic backup" asks for a folder once. After that the app saves `foldr-auto-<day>-<mark>.txt` there when it is opened or left and something changed, and keeps the last 7 days. These files stay when the app is removed, but not when the phone is lost.
- Removing the app, or clearing its data, erases the records. Only a backup brings them back.
- **Half-typed order:** a new order that is not saved yet stays in the phone when the app closes. The button then says "Finish the new order"; "Cancel" at the top empties it, and "Undo" can bring it back for a few seconds. It is not in a backup.
- **PDF:** Reports, "Save as PDF" makes a file with the week's or month's totals, all orders and all spending.
- **Lock:** in Settings, "Lock Foldr" makes the app ask for the phone's own fingerprint or PIN when it is opened, and after one minute away. It needs a screen lock on the phone. Foldr has no password of its own that could be forgotten.
- **Something not working:** in Settings, "Send a report on WhatsApp" opens a message with the version, the phone and the last faults. No customer or amount is in it. The app itself sends nothing anywhere.
- **Updates:** make a new app file, signed with the same key, and open it on the phone. The records stay. Without that key an update is not possible, so keep the key safe and out of this repository.
- **Going back to an older version:** Android refuses a file with a lower version number, and removing the app erases the records. So take the bad change back with `git revert`, which makes a new and higher version, build, and open that file on the phone. Save a backup first.

## Everyday care, many phones
- **Change the password:** change `OWNER_PASSWORD` and restart. This logs out every phone.
- **Updates:** put the new version online. An open phone loads it within a minute, or shows "Update now" when something is half typed.
- **Back up:** `pg_dump "$DATABASE_URL" -Fc -f foldr-backup.dump`. Bring it back into a new, empty database: `pg_restore -d "$NEW_DATABASE_URL" foldr-backup.dump`. Orders and spending are never erased by the app; deleted spending is only hidden.
- The shop's clock is India time. `SHOP_TIME_ZONE` changes it.

## Money given back
Cancelling a paid order takes the money off on the day it is cancelled, so a day that was already counted never changes. Foldr asks before it cancels, and a cancelled order cannot be brought back on the screens. It stands only in Reports, under "Cancelled orders". Going back from "Collected" removes the payment only on the day it was taken.

## Demo
`node demo/build.js demo.html` puts the real screens and made-up orders in one file, to try a new look before it goes online.

## Tests
GitHub runs all of these and builds the app on every push (`.github/workflows/tests.yml`). That build uses a throwaway key; the file for the phone is made with the real key, which is not on GitHub.
- `node test/one-phone.cjs` with Playwright uses the one-phone app in a phone-size browser.
- `node test/shop-month.cjs` with Playwright runs twelve shop days in the one-phone app and checks every total. The speed test runs last and alone; `ONLY=quick` before the command runs just that one.
- `node test/worst-case.cjs` with Playwright fills the app with very long names, big amounts, large text and no records, and looks for text that is cut off.
- `TEST_DATABASE_URL=postgres://... npm test` with an empty database.
- `DATABASE_URL=postgres://... node test/phone.cjs` with an empty database and Playwright. It uses the app in a phone-size browser.

`DESIGN.md` says how the screens and the logo are made.

`public/rules.js` holds the money sums and entry checks. The phone and the server both use it. `phone/shop.js` does the server's work inside the phone.
