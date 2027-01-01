<p align="center"><img src="docs/banner.png" alt="Foldr: the order book and cash box of a washing and ironing shop, shown on three phones"></p>

<p align="center">
<a href="https://github.com/Hk9899/Foldr/actions/workflows/tests.yml"><img src="https://github.com/Hk9899/Foldr/actions/workflows/tests.yml/badge.svg?branch=main" alt="Tests"></a>
<a href="https://github.com/Hk9899/Foldr/releases/latest"><img src="https://img.shields.io/github/v/release/Hk9899/Foldr?label=release&color=0b6fa4" alt="Newest release"></a>
<img src="https://img.shields.io/badge/Android-7%2B-0b6fa4" alt="Android 7 or newer">
<img src="https://img.shields.io/badge/works-offline-0b6b3a" alt="Works offline">
<img src="https://img.shields.io/badge/framework-none-143b52" alt="No framework">
</p>

<p align="center"><a href="https://github.com/Hk9899/Foldr/releases/latest"><b>Download</b></a> · <a href="#purpose">Purpose</a> · <a href="#screens">Screens</a> · <a href="#try-it-on-a-computer">Try it</a> · <a href="#how-it-works">How it works</a> · <a href="docs/guide.md">Guide</a> · <a href="DESIGN.md">Design</a></p>

## Purpose
Foldr helps a small washing and ironing shop run its day from one phone. It answers the questions an owner has every day:
- Which clothes must be ready today, and whose are they?
- Who has paid, and how much change do I give back?
- Is the right amount of cash in the box tonight?
- What is left this month after rent, salary and other spending?

It is made for people with little computer knowledge, so it uses everyday words, big buttons and very little typing. The records belong to the shop and stay on its phone.

## What it does
- **Orders:** one tap for each piece of clothes, or a weight in kg. An order goes from "To do" to "Give back" to "Collected".
- **Payment:** cash or UPI. For cash, Foldr shows the change to give back.
- **Bills:** a photo or a text, sent to the customer on WhatsApp.
- **Daily cash:** what should be in the cash box, and what is missing or extra after counting.
- **Spending:** rent, salary, supplies, petrol, tea, electricity, water and other.
- **Reports:** by week or month, saved as a PDF or for Excel.
- **Safety:** backup to a file, automatic backup to a folder, and a lock that uses the phone's fingerprint or PIN.

## Screens
| Orders | New order | Change to give back | Daily cash | Reports |
|---|---|---|---|---|
| ![The list of orders, late ones first](docs/orders.png) | ![Choosing clothes with one tap for each piece](docs/new-order.png) | ![Cash given and the change to give back](docs/give-back.png) | ![The sum of the cash box](docs/cash.png) | ![Sales of one month](docs/reports.png) |

The names and amounts are made up.

## Install the app
1. Download the `.apk` file from the newest [release](https://github.com/Hk9899/Foldr/releases/latest) on an Android phone (Android 7 or newer).
2. Open the file and allow the install.
3. To update, save a backup first, then open the new file over the old app. Do not remove the old app: that erases the records.

## Try it on a computer
Needs [Node.js](https://nodejs.org) 22 or newer. The demo is one file with made-up orders and needs nothing else:
```sh
git clone https://github.com/Hk9899/Foldr.git
cd Foldr
node demo/build.js demo.html
```
Open `demo.html` in a browser. To build the Android app, see [`android/build.sh`](android/build.sh).

## How it works
Plain JavaScript, HTML and CSS, with no framework. Everything stays on the phone: there is no server and no account.

```mermaid
flowchart LR
  A["Screens<br>public/"] --> B["Shop rules<br>phone/shop.js, public/rules.js"]
  B --> C[("Records on the phone<br>IndexedDB")]
  C --> D["Backup file"]
  A --> E["Android app<br>android/"]
  E --> F["WhatsApp, PDF, lock"]
```

| Folder | What is in it |
|---|---|
| `public/` | The screens. `rules.js` holds the money sums and entry checks |
| `phone/` | Keeps the records inside the phone, makes backups, builds the offline app |
| `android/` | The Android app in Java, and its build script |
| `test/` | The tests |
| `demo/` | Builds the demo |
| `app.js`, `db.js`, `schema.sql` | A version for many phones, with a server. Not in use now; the [guide](docs/guide.md) says how to run it |

Money is counted in whole paise, never in fractions, so the sums are exact.

## Tests
GitHub runs all of these and builds the app on every push (`.github/workflows/tests.yml`). That build uses a throwaway key; the file for the phone is made with the real key, which is not on GitHub.
- `node test/one-phone.cjs` with Playwright uses the one-phone app in a phone-size browser.
- `node test/shop-month.cjs` with Playwright runs twelve shop days in the one-phone app and checks every total. The speed test runs last and alone; `ONLY=quick` before the command runs just that one.
- `node test/worst-case.cjs` with Playwright fills the app with very long names, big amounts, large text and no records, and looks for text that is cut off.
- `TEST_DATABASE_URL=postgres://... npm test` with an empty database.
- `DATABASE_URL=postgres://... node test/phone.cjs` with an empty database and Playwright. It uses the app in a phone-size browser.

## More to read
- [Guide](docs/guide.md): backups, updates, the lock, and the version for many phones.
- [Design](DESIGN.md): colours, components, movement and words.

The font is [Manrope](https://github.com/googlefonts/manrope), under the [SIL Open Font License](docs/licenses/Manrope-OFL.txt).
