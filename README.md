# Sureish

A daily calibration game. Five numeric questions, one 80% range each. Static site on Cloudflare Pages, with Pages Functions and D1 for the score card image, private leagues and push subscriptions, and one small Worker for daily reminders.

## Run it locally

```
npm install
npm test                 # unit tests
npm run validate         # checks data/questions.json (set EXPECTED_QUESTIONS=300 for the full pool)
npm run dev              # game and pages, no Functions
```

In dev, add `?date=2027-01-05` to `/sureish/` or `/sureish/training/` to play another day. The override is ignored in production builds.

To see the archive before launch, build as if it were later: `SUREISH_TODAY=2027-01-13 npm run build`.

To run the Functions (score card image, leagues, push) locally:

```
npx wrangler d1 execute sureish --local --file=schema.sql
npm run build
npx wrangler pages dev dist
```

## Fill the placeholders first

Search for `PLACEHOLDER` and replace each one.

| Where | What |
| --- | --- |
| `src/config/site.ts` | `url` (your domain), `launchDate`, `ga4Id`, `adsensePublisherId`, `contactEmail`, `vapidPublicKey` |
| `astro.config.mjs` | `site` (same domain) |
| `wrangler.toml`, `workers/push/wrangler.toml` | D1 `database_id` |
| `src/pages/about`, `src/pages/privacy` | operator name and address. Have the privacy text reviewed before launch |

## Deploy

1. Push the repository to GitHub.
2. In Cloudflare, create a Pages project from the repository. Build command `npm run build`, output directory `dist`, Node 22.
3. Create the database: `npx wrangler d1 create sureish`. Paste the id into both `wrangler.toml` files.
4. Create the tables: `npx wrangler d1 execute sureish --remote --file=schema.sql`.
5. In the Pages project, Settings, Functions, add a D1 binding named `DB` pointing at `sureish`.
6. Add your custom domain to the Pages project and update the placeholders above.
7. Turn on Cloudflare Web Analytics for the site if you want page views without cookies.

### Rebuild every day

The archive and the sitemap are generated at build time and only include puzzles that are over in every time zone (the cutoff trails UTC by 12 hours). Rebuild once a day, for example at 13:00 UTC.

In Pages, Settings, Builds, add a deploy hook, then add `.github/workflows/daily.yml`:

```yaml
on:
  schedule:
    - cron: "0 13 * * *"
jobs:
  rebuild:
    runs-on: ubuntu-latest
    steps:
      - run: curl -X POST "${{ secrets.PAGES_DEPLOY_HOOK }}"
```

### Daily reminders (optional)

1. `npm run vapid` prints a key pair. Put the public key in `src/config/site.ts`.
2. `cd workers/push`, then `npx wrangler secret put VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_JWK` and `VAPID_SUBJECT` (a `mailto:` address).
3. `npx wrangler deploy`. The Worker runs every hour and sends one reminder per subscriber, at 18:00 their local time, and not to anyone who already played.

Until `vapidPublicKey` is replaced, the reminder offer is hidden.

## Questions

`data/questions.json` is the source of truth. Each question needs a source URL that was actually opened, a check date and a `note` of at least 60 words. A question that has not been checked against its source gets `"verified": false`. `npm run validate` lists those. Notes may not state the answer to any other question.

`npm run build` runs `npm run pack` first, which writes `public/data/questions.json` and `public/data/schedule.json`. The pool fills as many full days as it can: 4 easy and 1 medium on weekdays, 3 easy, 1 medium and 1 hard on Sundays.

## Turning ads on

Every placement in `src/config/ads.ts` is off. To enable them:

1. Create your AdSense account and put the publisher id in `src/config/site.ts`.
2. Set up consent (below). Do not enable ads before this is done.
3. Add the AdSense script to `src/layouts/Base.astro` and render an ad unit inside the elements with `data-ad-placement`. Slots keep a fixed height so the layout does not shift.
4. Switch the flags you want to `true`. Ads never appear while a question is open. The bottom anchor hides itself on question screens.

## Consent

Set `CONSENT.provider` to `"funding-choices"` in `src/config/consent.ts` after you have published a European regulations message in AdSense, under Privacy and messaging. Google's consent tool is TCF 2.2 compatible and covers the EEA, the UK and Switzerland. If the console asks you to add an extra snippet, add it to `src/components/Cmp.astro`.

Analytics starts in denied mode for those regions, using Google Consent Mode, and in granted mode elsewhere. With `provider` set to `"none"` no banner is shown, so keep ads off.

## Layout

```
src/game/       scoring, slider, daily logic, streak, stats, UI controllers
src/pages/      all pages, archive, blog, clip, league, sitemap, robots
src/server/     league, push, card layout and Web Push code, shared by Functions and tests
functions/      Pages Functions: /og, /api/league/:id, /api/push, share link meta rewrite
workers/push/   hourly reminder Worker
data/           questions.json
```

## Not covered

Leagues and push have no protection against abuse beyond size limits. Add a Cloudflare rate limiting rule for `/api/*` before you promote the site.


## Languages, modes and ads (v2)

- Languages: English at the root, Polish under `/pl/`, German under `/de/`. Texts live in `src/i18n/dict.ts`, question translations in `data/i18n/pl.json` and `data/i18n/de.json` (every question needs an entry, the build fails otherwise). Archive detail pages, blog, about, privacy and contact stay English only.
- Modes: daily puzzle `/sureish/`, practice `/sureish/training/` (10 questions), endless `/sureish/endless/`. Practice and endless never use questions scheduled for today or the next 14 days.
- The first puzzle is on 2026-12-15 (`launchDate` in `src/config/site.ts`). The pool holds 199 of 300 planned questions, so the schedule covers about 34 days on the current mix, and easy questions are what runs out first.
- Ad slots are flags in `src/config/ads.ts` (all off). `showPlaceholders` shows dashed frames. Plans: `docs/ADS.md`, `docs/GROWTH.md`.

## Party, profile, scoring rules (v3)

- Party (`/league/`, `/pl/league/`, `/de/league/`): the creator gets an 8 character invite code, friends type it or open the invite link. The code is the party id used by `functions/api/league/[id].ts` (D1). No global ranking.
- Profile: `/sureish/profile/`, name and icon, stored in the browser, name is reused in parties.
- Scoring: a miss smaller than 2% of the slider counts as a hit (`NEAR_MISS`), a range wider than half the slider scores 0 and is not a hit (`MAX_WIDTH`), both in `src/game/scoring.ts`.
- Whole-number questions (years, counts) move in steps of 1.
- Ads: set `adsensePublisherId` and `adsenseUnitId` in `src/config/site.ts`, then slots show by themselves. See `docs/ADS.md`.

## Party game (v4)

The first person to join a party is the host. The host picks the number of questions (3 to 20), time per question (none, 10, 20, 30 or 60 seconds), the hint button on or off, and the difficulty (everyday, mixed, hard), then starts the round. Everyone gets the same questions from a shared seed, in their own language. Scores are sent when each player finishes and show up live in the round table. The host can go back to the lobby for another round.

After updating, run `schema.sql` again in the D1 Console. It only adds the tables `party_games` and `party_scores`.
