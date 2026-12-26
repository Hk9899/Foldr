# Foldr

Orders, bills, daily cash, spending, and reports for the shop. It is one web app: phones and computers open the same address, so every update and fix reaches all of them. On a phone it can be added to the home screen and opens like an app.

## Run it on a computer
Needs Node.js 22 or newer and PostgreSQL.
1. `npm install`
2. Copy `.env.example` to `.env` and fill it in. `BETTER_AUTH_SECRET` is 32 or more random letters (`openssl rand -hex 32`), `APP_URL` is `http://localhost:3000`, and the owner password needs at least 10 characters.
3. `node --env-file=.env setup.js` makes the tables and the owner's login.
4. `node --env-file=.env start.js`, then open http://localhost:3000.

## Put it online
`render.yaml` describes the app and the database for render.com. In Render: New, Blueprint, choose this repository, then type the owner's email and password. It has not been tried on Render yet. Any host that runs Node.js with PostgreSQL also works: set the values in `.env.example` and start with `npm run online`. The address must be https.

## Everyday care
- **Change the password:** change `OWNER_PASSWORD` and restart. This logs out every phone.
- **Updates:** put the new version online. An open phone loads it within a minute, or shows "Update now" when something is half typed.
- **Back up:** `pg_dump "$DATABASE_URL" -Fc -f foldr-backup.dump`. Bring it back into a new, empty database: `pg_restore -d "$NEW_DATABASE_URL" foldr-backup.dump`. Orders and spending are never erased by the app; deleted spending is only hidden.
- The shop's clock is India time. `SHOP_TIME_ZONE` changes it.

## Demo
`node demo/build.js demo.html` puts the real screens and made-up orders in one file, to try a new look before it goes online.

## Tests
- `TEST_DATABASE_URL=postgres://... npm test` with an empty database.
- `DATABASE_URL=postgres://... node test/phone.cjs` with an empty database and Playwright. It uses the app in a phone-size browser.

`public/rules.js` holds the money sums and entry checks. The phone and the server both use it.
