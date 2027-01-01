# Foldr

A shop app for a small washing and ironing business in India: orders, bills, daily cash, spending, reports. `README.md` says what it is, `docs/guide.md` how it runs, `DESIGN.md` how it looks. Read both before a change.

## Where things stand
- What the client uses is an **Android app file on one phone**. No website and no monthly cost: that was decided, do not bring back hosting. The many-phones version (`app.js`, `db.js`, `render-online.yaml`) is kept but not in use.
- The newest code is on `main` (1.32 since 2027-01-01, the last planned version). Ask before merging to `main`. The client has not yet said they like the look.
- The version is 1.(number of commits), so make one commit for each release. The last file given out is Foldr-1.32.apk. There is no 1.21, 1.25, 1.26, 1.33 or 1.34 file (1.33 and 1.34 were only the GitHub front page).
- Not yet tried on a real phone: the 1.28 screens, the UPI part in Cash (1.30), the vibration on a tap (1.22), the photo bill (1.27) and its way straight into the customer's chat (1.29), "Lock Foldr", automatic backup.

## Decisions, do not undo without asking
- The people using it have little computer knowledge: everyday words, few boxes, phone size first.
- Rupees only. The clock is India time. Iron is the first and preselected service.
- Prices are typed on each order. There is no price list, and the last price is not filled in (asked for on 2026-12-30).
- In Cash, the box and UPI are two separate sums. UPI and bank money never touches the box, and it is not counted at night (the owner asked for the UPI part on 2026-12-31; before that it was left out). Daily cash can be turned off in Settings.
- Phone numbers have exactly 10 digits, or are left empty.
- The "ready" message opens WhatsApp and the owner presses send. A WhatsApp link cannot carry a picture, so the app hands the photo bill to WhatsApp with the customer's number (asked for on 2026-12-31). If there is no chat with that number yet, WhatsApp asks who to send to. Without a number the phone's Share screen opens; the text bill stays beside it.
- Change to give back (asked for on 2027-01-01): the box for cash given is only for cash and may stay empty. It and the change stand on the order and on the bill; Cash and Reports count only the bill. Less cash than the bill is not saved, because part payment is not built. The note buttons are Claude's idea and easy to remove (`data-note`).
- Cancelling asks first and has no Restore. Cancelled orders stand only in Reports. Each order in Give back has its own Cancel button.
- Everyone who can open the app sees all screens; no owner PIN.
- Looks already turned down: laundry tags (1.15), big colour buttons (1.16), dark pink (1.18; "no pink"), like WhatsApp, the clothes line with three buttons (1.20 to 1.27; the client found it hard to understand).
- Four buttons at the bottom: Orders, Cash, Spending, Reports. To do, Give back and Collected are tabs in Orders (asked for on 2026-12-31).

## Known and still open
- Every change rewrites all records (`phone/store.js`); it gets slow with many thousands of orders.
- `public/main.js` holds all screens, and the order rules exist twice (`app.js`, `phone/shop.js`): change both.
- Pay later and part payment are not built; it was never confirmed that the shop gives credit.

## Skills
In `.claude/skills`, from github.com/emilkowalski/skills (MIT). `DESIGN.md` wins where they differ.
- `mobile-native`: a web page that should feel like a phone app.
- `break-ui`: the hardest names, amounts and empty lists. `test/worst-case.cjs` keeps what it found.
- `improve-animations`: use its `review` after any change to movement.

## The signing key
- It is two files, `foldr.jks` and `password.txt`, kept outside this folder. Ask the owner where.
- Never delete, replace or remake it. With another key the phone refuses updates, and removing the app erases the shop's records.
- Never show the password in chat or in output, and never put either file in Git.
- `android/build.sh` needs Ubuntu packages; on Windows run it in WSL. Pass the password without showing it: `KEY=<path>/foldr.jks KEY_PASS="$(cat <path>/password.txt)" sh android/build.sh Foldr-1.N.apk`

## ruflo
The owner wants ruflo used for work on Foldr. Install it outside this folder and run it on a copy of the code, because it writes files where it runs. `ruflo analyze complexity . --threshold 10` before and after a change is the useful check. It does not replace the tests or trying the screens.
