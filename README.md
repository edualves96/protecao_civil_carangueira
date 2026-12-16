# Proteção Civil Caranguejeira

An installable web app (PWA) for self-protection in the parish of Caranguejeira.
It works on Android, iPhone and computers, with no app store needed. See [PLAN.md](PLAN.md) for the full plan.

## Folders

| Folder | What it holds |
|---|---|
| `app/` | The app itself. This folder is what gets published. |
| `docs/` | Design mockups and images. |
| `.github/workflows/pages.yml` | Publishes `app/` to GitHub Pages on every push. |

## Run it on your computer

Use any static web server inside `app/`, for example:

```bash
cd app
python -m http.server 8000
```

Then open <http://localhost:8000>. On Windows, use `py -m http.server 8000` if `python` isn't found.
VS Code's "Live Server" extension or `npx serve app` also work.

To install it on a phone, it has to be served over HTTPS. That's what GitHub Pages provides.

## Publish (GitHub Pages)

One-time setup: on GitHub, open **Settings → Pages** and set **Source** to **GitHub Actions**.
After that, every push that changes `app/` publishes the app at:

<https://upcc.pt/>

The domain is registered at dominios.pt, which also holds its DNS records (four `A` records
for GitHub Pages, `www` as a `CNAME` to `edualves96.github.io`, and GitHub's verification `TXT`).
The custom domain is set in the repository's **Settings → Pages**, with **Enforce HTTPS** on.

## Edit the content (Pages CMS)

The kit, the useful contacts, the "O que fazer se…" guides and the other texts are JSON files in
`app/conteudo/`. Editors change them with forms at <https://app.pagescms.org>, without touching the
code. The forms are defined in `.pages.yml`.

One-time setup, by the repository owner:

1. Open <https://app.pagescms.org> and sign in with GitHub.
2. Install the Pages CMS GitHub App on your account, with access to this repository only.
3. Open the repository on the `ccr-d836c5a6-1m8oud` branch.
4. Invite the editors by email (Collaborators). They don't need a GitHub account, and they can only
   edit the content, not the settings or the code.

How it works:

- Each save is a commit on the branch, with the editor's name. GitHub Actions publishes it on
  upcc.pt about a minute later, and phones get it the next time the app opens.
- Only contacts marked as confirmed show a number and can be called.
- Renaming a kit item unticks it on the phones that had ticked it. The other items stay as they are.
- The figures available for the guide steps are shown at <https://upcc.pt/#/figuras>.
- Editors' saves are commits on GitHub, so pull before pushing code changes.

## Fogos (Fogos.pt)

The "Fogos" screen shows active incidents in the Leiria district from the Fogos.pt API. The API key
must never be in the app: the app is public, and so is this repository. Instead, the publish
workflow runs `scripts/fogos.mjs` every 10 minutes with the key from a GitHub secret, and publishes
the result as `app/dados/fogos.json` (not stored in git).

One-time setup: on GitHub, open **Settings → Secrets and variables → Actions → New repository
secret**, name it `FOGOS_API_KEY` and paste the key. Without it, the screen says there's no data.
Keep the key file (`fogos.txt`) out of git; it is in `.gitignore`.

To test locally: `FOGOS_API_KEY=... node scripts/fogos.mjs`, then open the preview.

### Refreshing every 10 minutes (external timer)

GitHub runs scheduled workflows late or skips them (in practice a few times a day), so the
workflow's own `schedule` is only a backup. An external timer at cron-job.org asks GitHub to run
the workflow every 10 minutes, which GitHub does straight away.

1. **GitHub token** (<https://github.com/settings/personal-access-tokens/new>): a fine-grained
   token, resource owner `edualves96`, **Only select repositories** → `protecao_civil_carangueira`,
   permission **Actions: Read and write** and nothing else. It can only start or cancel workflow
   runs on this repository; it cannot read or change the code. Note its expiry date to renew it.
2. **cron-job.org job**: every 10 minutes, request method `POST` to
   `https://api.github.com/repos/edualves96/protecao_civil_carangueira/actions/workflows/pages.yml/dispatches`
   with these headers:
   - `Authorization: Bearer <token>`
   - `Accept: application/vnd.github+json`
   - `X-GitHub-Api-Version: 2022-11-28`
   - `Content-Type: application/json`

   and the body `{"ref":"ccr-d836c5a6-1m8oud"}`. A working call answers `204 No Content`.
3. In the repository's **Actions** tab, runs marked "workflow_dispatch" appear every 10 minutes.

Now and then GitHub is slow to list the files a run has just uploaded, and publishing fails with
"No artifacts named github-pages were found". The workflow then waits 30 seconds and tries once
more; the run only fails (and GitHub only emails you) if that second try fails too.

If the token expires, the timer's calls fail with `401` and the data goes back to updating a few
times a day; the app then shows "Sem dados recentes" rather than claiming there are no fires.

## Release a new version

Bump `VERSAO` in `app/sw.js` and `app/js/versao.js`, and add the changes to `NOVIDADES` in `versao.js` and to `CHANGELOG.md`. This renews the offline copy on phones that
already have the app installed.

## IPMA data

The warnings (Leiria district, area `LRA`), the fire risk (Leiria municipality, code 1009), the
daily forecast (Leiria, `globalIdLocal` 1100900) and recent earthquakes come from the IPMA open
data API (<https://api.ipma.pt/>): no key, and the browser calls it directly.

The forecast shown first is for Caranguejeira's own coordinates, from Open-Meteo (free for
non-commercial use; data CC BY 4.0, so the app always names Open-Meteo.com). The publish workflow
runs `scripts/tempo.mjs` every 10 minutes and publishes `app/dados/tempo.json`. If that file is
missing or older than 6 hours, the app falls back to the IPMA forecast for Leiria. To test locally:
`node scripts/tempo.mjs`.

## Content waiting for the unit's review

The fire-risk table (`app/conteudo/tabelas.json`) is a draft; the rain and wind tables are
reviewed (the wind levels are IPMA's gust warning thresholds). Each table, and each first
aid guide (`socorro-*` in `app/conteudo/guias.json`, already published), has a "revisto" box in
Pages CMS; an unticked one stays hidden from residents. To preview drafts in the real app, add `?rever` to
the address, for example <https://upcc.pt/?rever#/agir> or <https://upcc.pt/?rever#/avisos>. The hour-by-hour forecast behind the slider on each day comes from the
feed IPMA's own website uses (`api.ipma.pt/public-data/forecast/aggregate/1100900.json`). It isn't
documented open data and could change; if it stops working, the day cards still show, without the
slider. See `app/js/tempo.js`. See `app/js/ipma.js`. The last
answer is kept on the phone, so the screens still work offline. IPMA asks to always name it as the
source, with a link.

## Avisar a família (location by text message)

`#/avisar` writes a text message ("Estou bem" or "Preciso de ajuda", plus where the person is) and
opens the phone's own messages app with it ready to send. There is no server and no registration:
the location only leaves the phone in the message the person sends, so it also works without
internet, as long as there is mobile signal. The code is in `app/js/localizacao.js`.

The message links to `https://upcc.pt/#/aqui/LAT_LON_MARGIN_MINUTE_STATE`, which shows the place
in words, on a map and with directions. The location sits after the `#`, which browsers never send
to the server. The place names come from the reference places in `app/conteudo/pontos.json` (editable
in Pages CMS), so adding well-known local places there makes the messages more precise.

## Server (Supabase)

Reports, suggestions, road closures and the admin area use a Supabase project (database, admin
login and photo storage). The app keeps working without it; those features just don't appear.
The database rules are in `supabase/schema.sql`: anyone can send a report or a suggestion, only
admins can read reports and photos, decided suggestions and active road closures are public.

One-time setup, in the Supabase dashboard:

1. **Region:** Project Settings → General shows it. An EU region is best for personal data.
2. **Database:** SQL Editor → New query → paste all of `supabase/schema.sql` → Run. It can be run
   again safely after changes.
3. **No public sign-ups:** Authentication → Sign In / Providers → Email: keep Email on, and turn
   off "Allow new users to sign up". Only invited people can then log in.
4. **Addresses:** Authentication → URL Configuration: Site URL `https://upcc.pt`; Redirect URLs
   `https://upcc.pt/**` and `http://localhost:8000/**`.
5. **Admins:** Authentication → Users → Invite user, for each person. They get an email to set
   their own password. Then, in the SQL Editor, for each one:
   `insert into public.admins (user_id, nome) select id, 'Nome' from auth.users where email = '...';`
6. **Keys:** Project Settings → API Keys: copy the Project URL and the **publishable** key (or the
   legacy "anon public" key) into `app/js/config.js`. Never the **secret** / **service_role**
   key: the app and this repository are public.

Supabase's built-in email sender only sends a few emails per hour, which is enough for admin
invites. For more (for example password resets for many admins), set up custom SMTP later.

## Notifications (Web Push)

Residents turn them on in `#/notificacoes` and pick topics: fire within 10 km, IPMA warnings,
heavy rain in Caranguejeira, unit notices and their own reports' status. The phone registers its
subscription in Supabase; the second job of the publish workflow (`scripts/push.mjs`) checks every
10 minutes, after each deploy, and sends each alert once. Admins write unit notices in
`#/admin/avisos`. On iPhone and iPad, notifications only work once the app is on the Home Screen
(iOS 16.4 or later).

One-time setup:

1. **Database:** SQL Editor → New query → paste all of `supabase/notificacoes.sql` → Run. The
   result shows a `push_token` once: that's the send code.
2. **GitHub secrets** (Settings → Secrets and variables → Actions → New repository secret):
   - `PUSH_TOKEN`: the send code from step 1.
   - `VAPID_PRIVATE_KEY`: the private key from `push-segredos.txt` (local, gitignored). Its public
     half is `VAPID_PUBLICA` in `app/js/config.js`.
3. Until both secrets exist, the job just logs "por configurar" and the app's "Ativar" button
   fails gracefully if the SQL hasn't been run.
4. **Instant sending** of unit notices and report status (otherwise they wait for the 10-minute
   check): create a fine-grained GitHub token (github.com → Settings → Developer settings →
   Fine-grained tokens; only this repository; permission "Actions: Read and write"). In the
   Supabase SQL Editor, run once: `select vault.create_secret('github_pat_...', 'github_token_notificacoes');`
   The trigger then starts `.github/workflows/notificar.yml` within seconds. When the token
   expires, replace it with `vault.update_secret` (see the comment in `notificacoes.sql`). To check
   the last requests: `select status_code, created from net._http_response order by created desc limit 5;`
   (204 means GitHub accepted it).

To see what would be sent right now, without sending: `node scripts/push.mjs --ensaio`. With
made-up data: `--dados=folder` (with `fogos.json`, `tempo.json` and `ipma.json`).

To replace the keys (for example if the private key leaked): generate a new pair, put the public
key in `config.js` and the private key in the secret. Every phone then has to turn notifications
on again. A new send code: `select public.push_novo_token();` and update `PUSH_TOKEN`.

## Admins (adding and removing in the app)

Admins add other admins in `#/admin/administradores`: they type a name and an email and get an
invite link to send however they like (WhatsApp, SMS, email). The person opens it, taps "Aceitar
convite" and chooses a password. Nothing depends on Supabase's email, which only sends a few per
hour and whose invite links were being used up by link scanners. Admins can also remove other
admins (not themselves, never the last one).

One-time setup:

1. **Database:** SQL Editor → paste all of `supabase/administradores.sql` → Run.
2. **Function:** Edge Functions → Deploy a new function → Via Editor → name it `admins` → paste
   all of `supabase/functions/admins/index.ts` → Deploy → turn off **Verify JWT**. No new secrets:
   Supabase gives the function the project's keys.
3. **Optional:** Authentication → Email → set the email OTP expiration to 86400 seconds, so invite
   links last 24 hours instead of 1.

Adding an admin by SQL (the old way) still works:
`insert into public.admins (user_id, nome) select id, 'Nome' from auth.users where email = '...';`

## AI assistant ("Perguntar ao assistente")

Residents ask by text or voice; the Supabase Edge Function `supabase/functions/assistente`
answers with Claude from the app's own content (`conteudo/*.json` as published on upcc.pt) and
the current situation (fires, IPMA warnings, fire risk). Questions and answers are not stored;
daily counters and an estimated cost are. Admins switch it on, pick the model and the monthly
cap, and see the stats in `#/admin/assistente`. It starts switched off.

One-time setup:

1. **Database:** SQL Editor → paste all of `supabase/assistente.sql` → Run. Copy the
   `assistente_token` it shows once.
2. **Function:** Edge Functions → Deploy a new function → Via Editor → name it `assistente` →
   paste all of `supabase/functions/assistente/index.ts` → Deploy. In the function's details,
   turn off **Verify JWT** (the app calls it with the publishable key, which isn't a JWT; the
   function does its own limits). With the CLI instead: `npx supabase functions deploy assistente`
   (uses `supabase/config.toml`).
3. **Secrets:** Edge Functions → Secrets → add `ANTHROPIC_API_KEY` (your Anthropic API key) and
   `ASSISTENTE_TOKEN` (from step 1). Never put either in the code or in GitHub.
4. **Spending backstop:** in the Anthropic Console, set a monthly spend limit on the key's
   workspace that matches the cap in the admin tab.
5. **Switch it on:** `#/admin/assistente` → tick "Assistente ligado" → Guardar. Phones see it the
   next time the app opens.

If the app's content changes in Pages CMS, the function picks it up within 10 minutes. The guide
names it uses are copied from `RISCOS`/`SOCORRO` in `app/js/screens.js`: keep them in step.
Prices used for the cost estimate are in `PRECOS` at the top of the function.

## Parish map (offline)

`app/mapa/freguesia.json` holds the roads, tracks, water, place names and parish boundary from
OpenStreetMap (ODbL, always credited "© OpenStreetMap"). The app draws it itself under the online
map tiles, so maps keep working without internet. To refresh it after OpenStreetMap changes:
`node scripts/mapa.mjs`, then commit the file.

## Preview the warning states

The home screen shows the real IPMA warnings. To preview a state with sample data, add `?demo=`
to the address:

- `?demo=verde`: no warnings
- `?demo=amarelo`: yellow warning
- `?demo=laranja`: orange warning
- `?demo=vermelho`: red warning

## Licences

Fonts: Barlow Semi Condensed and Atkinson Hyperlegible, SIL Open Font License (see `app/fonts/`).
