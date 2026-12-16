# Changelog

What each version of the app added. Residents see the same history, in Portuguese, under
**Sobre a app → Novidades** (from `app/js/versao.js`).

To release a version: bump `VERSAO` in `app/js/versao.js` and `app/sw.js`, and add an entry to
the top of `NOVIDADES` in `versao.js` and to this file.

## 0.17.0 (15 Dec 2026)
- **Admins manage admins in the app** (new "Administradores" tab): the list (name, email, last
  sign-in, "convite por aceitar", who added them), "Remover de administrador", and "Acrescentar
  um administrador" (name + email).
- **Invite link instead of Supabase's invite email** (`supabase/functions/admins`, Edge Function,
  `@supabase/supabase-js` 2.119.2, Verify JWT off): the function checks the caller with their own
  session (`auth.getUser` + `rpc e_admin` using the caller's token and the publishable key), then,
  with the project's secret key (`SUPABASE_SECRET_KEYS`, falling back to
  `SUPABASE_SERVICE_ROLE_KEY`, both injected by Supabase), calls `auth.admin.generateLink` with
  type `invite` (no email sent), adds the admins row (`adicionado_por`) and returns
  `https://upcc.pt/#/convite?t=<hashed_token>` for the admin to copy or share. An email that
  already has an account just becomes admin again (it signs in with its own password).
- **Accept screen** (`#/convite`): the token leaves the address bar at once and is verified
  (`POST /auth/v1/verify`, type `invite`) only when the person taps "Aceitar convite", so link
  previews and email scanners can't use it up (the old invite links came back `otp_expired`).
  Then the usual "choose your password" screen. Expired or used links say so. If the browser
  already holds an admin's session (say, the inviting admin testing the link), a warning says that
  accepting ends that session; the invite box also tells admins not to open the link themselves.
- **Database** (`supabase/administradores.sql`): `admins_listar` and `admins_remover` (admins
  only; nobody removes themselves; never the last admin, with a table lock against two admins
  removing each other at once), and `admins_id_por_email` for the function only (service role).
  Removing someone revokes access at once, since `e_admin()` is checked on every request.
- The six admin tabs sit in an even 3×2 grid on phones.

## Assistant function update (2 Dec 2026, no app version change)
- `supabase/functions/assistente/index.ts` now gives the assistant the **weather forecast** the
  app shows: the next 5 days for Caranguejeira from `dados/tempo.json` (Open-Meteo: sky, min/max,
  chance and amount of rain, gusts and wind direction) and the next 24 hours in 3-hour steps,
  falling back to IPMA's forecast for Leiria when that file is older than 6 hours. Days are named
  relative to today ("hoje", "amanhã", weekday). Rule 1 of the instructions now says the live
  section holds the forecast. A question about tomorrow's weather was being answered with "not in
  the app". Takes effect when the function is redeployed in Supabase.

## 0.16.3 (2 Dec 2026)
- **Ask to install the Portugal voice**: on the first tap on "Ouvir a resposta" on a device whose
  voice list has no Portugal-Portuguese voice, a sheet explains how to install it, with steps for
  Android (Text-to-speech → engine settings → Install voice data → Português (Portugal)), iPhone/
  iPad (Accessibility → Spoken content → Voices) or a computer, and offers "Ouvir mesmo assim" (or
  "Ouvir com a voz do Brasil" when only that one exists), which speaks inside the same tap. Asked
  once per device (`voz-pt-perguntada`); afterwards a small "Como instalar" link under the button
  reopens the steps. Nothing is asked when the voice list isn't available yet. A website can't
  install voices or reliably open the phone's settings, so it explains instead.

## 0.16.2 (2 Dec 2026)
- **Read-aloud in European Portuguese**: voices are loaded when the assistant screen opens (on
  Android they arrive late, and iPhone only speaks inside the tap), and the voice is chosen as
  Portugal's first (`pt-PT` / `pt_PT` or a name with "Portugal", local voices preferred), then
  Brazil's, never an English one; the utterance's `lang` follows the chosen voice.
- **Spoken text** (`textoParaFala`): phone numbers digit by digit in Portuguese words, in their
  groups (244 734 437 → "dois quatro quatro, sete três quatro, …"; 9 digits in a row split 3-3-3),
  112 as "cento e doze", and km/h, km, mm, °C and % in words, so no voice reads them in English or
  as one huge number. The suggested phone numbers are read after the answer, and an emergency
  answer isn't prefixed with "Ligue já 112" twice.
- If the phone has no Portuguese voice installed, a short note under "Ouvir a resposta" says how
  to install one.

## 0.16.1 (2 Dec 2026)
- **Mascot** (`app/img/mascote.svg`, precached): a rescue dog in an orange safety helmet on the
  app's blue circle, drawn as plain SVG so it stays sharp from 36 px to full size.
- **Round assistant button** next to 112: in the bottom bar on phones (Menu | 112 | mascot) and
  at the bottom of the side menu on computers, shown only while the assistant is switched on,
  ringed when the assistant screen is open.
- **Assistant screen**: the mascot greets the person in the first bubble and sits beside every
  answer; the writing box is taller (4 lines); the AI note is one short line in small print
  (the full explanation stays on the privacy page).

## 0.16.0 (2 Dec 2026)
Phase 5 of the plan: the AI assistant.
- **"Perguntar ao assistente"** (`#/assistente`, `app/js/assistente.js`; in the menu and on the
  home screen only while an admin has it switched on): typed or spoken questions, short answers
  in European Portuguese drawn only from the app's content, with buttons to the right app screens
  and tap-to-call numbers. An answer that spots an ongoing emergency starts with a red "Ligar 112"
  button. Suggested questions to start; the last six messages travel with each question for
  follow-ups; nothing is stored. Voice: dictation through the phone's speech recognition (an
  explanation sheet before the first use, like the camera) and "Ouvir a resposta" with the
  phone's own pt-PT voice; a spoken question is read back automatically.
- **Server function** `supabase/functions/assistente/index.ts` (Supabase Edge Function, Deno,
  `@anthropic-ai/sdk` 0.137.0): builds a plain-text version of the app's content from the
  published `conteudo/*.json` (draft first-aid guides and tables left out, as in the app; about
  9,400 tokens, prompt-cached), adds the current situation (fires from `dados/fogos.json`, IPMA
  warnings, today's fire risk) after the cache breakpoint, and asks for a JSON answer whose links
  and phone numbers can only be the app's own screens and confirmed numbers (enums in the
  schema). Effort `low`. Opus 5.5 and Sonnet 5.5 requests use server-side refusal fallbacks;
  a refusal on Haiku 5.5 gets a fixed reply pointing to the guides and 112. Keys: `ANTHROPIC_API_KEY`
  and `ASSISTENTE_TOKEN` as function secrets; JWT verification off (`supabase/config.toml`).
- **Limits and stats** (`supabase/assistente.sql`): on/off, model (Haiku 5.5 default, Sonnet 5.5,
  Opus 5.5), monthly cap in dollars ($10 default), voice on/off, questions per person per hour
  (20) and for everyone per hour (300), checked before each call; per-person counting uses a
  salted hash of the network address kept one day. Daily counters: screen opens, questions, by
  voice, answers listened to, link and phone taps, emergencies, limit refusals, errors, estimated
  cost and tokens. Starts switched off.
- **Admin "Assistente" tab**: switch on/off, voice, model, monthly cap and hourly limits; this
  month's spend as a meter against the cap with cost per question; stat tiles for the counters;
  a 14-day questions bar chart (hover/focus values, hidden table for screen readers); previous
  months. Admin tabs wrap to two rows on phones.
- Privacy page: new "Assistente" section. New icons: microphone, speaker, question.

## 0.15.2 (1 Dec 2026)
- **The app offers notifications instead of hiding them in a screen**: right after the privacy
  notice is accepted, a sheet asks "Receber avisos no telemóvel?" with "Ativar os avisos" (that
  tap triggers the phone's permission prompt, subscribes with every topic on and registers) or
  "Agora não". Asked once in the browser and once again on the first launch from the Home Screen
  icon (`push-perguntado` per display mode), since iPhone only supports push there. Not asked on
  the privacy, notifications, received-location or admin screens, nor when the phone blocked
  notifications or the person turned them off.
- **On by default when already allowed**: if the phone already granted notification permission
  for the site and the person never turned them off in the app, `sincronizarNotificacoes`
  subscribes and registers by itself.
- **Self-repair**: the registration is sent again once a day (and whenever the Notificações
  screen opens), so a subscription the server lost comes back without turning it off and on.
  The first real tests reached 0 phones because no subscription was on the server.

## 0.15.1 (1 Dec 2026)
- **Unit notices go out on "Enviar o aviso"**, once, in about a minute, instead of on the next
  10-minute check. A database trigger (`supabase/notificacoes.sql`, "Envio imediato") calls the
  GitHub API through `pg_net` to start `.github/workflows/notificar.yml`, a send-only workflow
  (no deploy). Report status changes to "em tratamento" or "resolvido" do the same. It needs a
  fine-grained GitHub token (this repository, "Actions: Read and write") stored in Supabase Vault
  as `github_token_notificacoes`; without it, or if GitHub is down, nothing fails and the
  10-minute check still delivers. Both senders share the `notificacoes` concurrency group, so
  they never run at once.
- **Admin "Avisos" tab**: "Reenviar" sends a notice again (`push_reenviar_aviso`, admins only).
  The list shows "A enviar…" and refreshes itself every 10 seconds until the notice is sent.
- A re-sent notice rings again on the phone even if the first one is still showing (`renotify`).
- **Send status in the Avisos tab**: how many phones receive unit notices, when the last check
  ran, how many notifications went out and the last push-service error (a 401/403 hints at a
  VAPID key mismatch). The sender stores a summary through `push_concluir`'s new `p_resumo`
  (falls back to the old call if the database wasn't updated yet); admins read it with
  `push_estado_admin`.
- **Form spacing** (Fitts and proximity): a submit button now sits 24 px below the last field
  (it touched the box before, e.g. "Entrar", "Enviar a sugestão", "Enviar o aviso"); an error
  message sits between them, closer to the button; the secondary link under a button keeps a
  44 px target; card action rows get 18 px; the list after an admin form starts 40 px below
  the button. The admin account row wraps on narrow screens and separates "Mudar a
  palavra-passe" from "Sair". The unit notice on the home screen drops its thick left border
  and the label above the title (source and time now sit below the text).

## 0.15.0 (1 Dec 2026)
Phase 4 of the plan: push notifications.
- **"Notificações"** (`#/notificacoes`, `app/js/notificacoes.js`; linked from the home screen,
  Avisos do tempo, Fogos, a sent report and Sobre while notifications are off): turn them on or
  off and pick topics: fire within 10 km, IPMA warnings for the Leiria district (yellow and up,
  sea agitation excluded), heavy rain forecast for Caranguejeira in the next 12 hours (only when
  IPMA has no rain warning), unit notices, and the status of your own reports. The phone's
  permission prompt comes on the tap. On iPhone it explains that the app must be installed on
  the Home Screen first (iOS 16.4+). The subscription is re-synced on each start and after a
  report is sent (so the report's code reaches the server).
- **Server** (`supabase/notificacoes.sql`, run once after `schema.sql`): subscriptions only
  through `push_registar` / `push_remover` (nobody can list them with the public key), unit
  notices (public for 7 days, written by admins), a list of what was already sent, and the last
  notified status of each report. The sender reads and marks through `push_ciclo` /
  `push_concluir`, guarded by a send code (`PUSH_TOKEN`) stored only bcrypt-hashed.
- **Sender** (`scripts/push.mjs`): a second job in the publish workflow, after the deploy, that
  never runs two at once and is never cancelled mid-send. It reads `upcc.pt/dados/fogos.json`,
  `tempo.json` and the IPMA warnings, sends each alert once with the `web-push` library (VAPID;
  public key in `app/js/config.js`, private key in the `VAPID_PRIVATE_KEY` secret) and deletes
  subscriptions the push service reports as gone. Does nothing until both secrets exist.
  `node scripts/push.mjs --ensaio` shows what it would send now.
- **Service worker**: shows the notification and opens the right screen on tap.
- **Admin area**: new "Avisos" tab to write a unit notice (title and up to 300 characters), see
  whether it went out and to how many phones, and delete it. Notices also show on the home
  screen for 3 days.
- Privacy page: new "Notificações" section.

## 0.14.0 (1 Dec 2026)
Phase 3 of the plan: the server (Supabase) and the admin area.
- **Database** in `supabase/schema.sql` (run once in the Supabase SQL Editor): reports, suggestions,
  road closures, an admins table and a private "fotos" storage bucket, all behind Row Level
  Security. Anyone can send a report or a suggestion; only admins read reports and photos;
  decided suggestions and active closures are public; a sender sees only their own report's status
  through a code kept on the phone (`estado_relato`). A trigger caps submissions at 20 a minute.
- `app/js/config.js` holds the project URL and the publishable key (public by design);
  `app/js/servidor.js` talks to Supabase with plain `fetch` (no library): database, storage and
  admin sign-in with token refresh. Invite and password-reset links (`#access_token=…`) are read
  before routing and lead to "choose your password".
- **"Reportar uma situação"** (`#/reportar`, in the menu): 7 categories, a photo taken in the app
  with date, time, coordinates and place name stamped on it (no other app needed), the place by
  GPS or a tap on the map, a description and an optional name and contact. Without network it's
  queued on the phone and sent when the network returns (also at start-up). "Os seus relatos"
  shows each one's status. Links to the proper channels for 112, water leaks (SMAS), hornet nests
  and environmental crimes (SEPNA).
- **"Sugestões"** (`#/sugestoes`, in the menu): no name asked; decided ones are listed publicly
  with the unit's optional reply; the sender sees their pending ones.
- **Admin area** (`#/admin`, linked from Sobre a app; a menu item appears once signed in):
  reports by status with photo, map link, status change, internal note and delete; suggestions
  to approve or reject with a public reply; road closures marked on a map (a point or a stretch),
  with an optional end time, which show on the Mapa da freguesia as a new layer.
- **"Os seus dados"** (`#/privacidade`, editable in Pages CMS): what leaves the phone and who sees
  it. Reports and photos are kept until an admin deletes them. Still to confirm with the unit: who
  is responsible for the data.
- **Privacy notice on first open** (`app/js/autorizacoes.js`): a short summary sheet (text in
  `textos.json` → `privacidade.aviso`, editable in Pages CMS) that stays until "Aceitar e
  continuar". It has a link to the full page, which then shows its own accept button and returns
  to the screen the person came from, and a 112 link. Bump `VERSAO_AVISO` to ask everyone again.
- **Camera and location prompts**: before the camera opens for the first time (report photo), and
  before the location is used to be sent (Avisar a família, reports, SEPNA text), a sheet explains
  why and asks. The answer is kept on the phone; the browser's own prompt follows when needed.
  Location for the maps only (Onde estou) is unchanged, since it never leaves the phone.
- **Contacts**: Proteção Civil Municipal de Leiria (direct line, green line, address, email) and
  the Câmara Municipal's switchboard; in "Comunicar online", a WhatsApp link that opens a ready
  "SUBSCREVO Leiria Proteção Civil" message for the municipality's alerts.
- **Wind table** reviewed: IPMA's gust warning levels (yellow 70–90, orange 91–130, red above
  130 km/h; the highlands thresholds are in the note). Four levels now; the hour slider's wind
  levels follow them. **Fire-risk table** rewritten with the rules for each danger level
  (DL 82/2021 and ANEPC notices: machinery only from sunset to 11:00 on very high and maximum
  days); still a draft until the unit ticks "revisto".
- **Pages CMS**: the tables file (`tabelas.json`) was missing from `.pages.yml`, so the "revisto"
  boxes couldn't be ticked. Added.
- **Fogos**: a collapsed legend explaining each occurrence status (Despacho, Chegada ao TO, Em
  curso, Em resolução, Conclusão, Vigilância, Encerrada).
- Menu height steps adjusted for 13 items.

## 0.13.0 (1 Dec 2026)
Phase 2 of the plan: the parish map.
- **Saved parish map** (`app/mapa/freguesia.json`, about 105 KB compressed): roads by class,
  tracks, rivers and streams, lakes, 97 place names and the parish boundary, from OpenStreetMap
  via Overpass. Regenerate with `node scripts/mapa.mjs` (not run automatically). It's cached by the
  service worker with the app.
- Every map in the app (meeting points, Fogos, received location, the new map) draws it under the
  OpenStreetMap tiles (`mapa.js`, no library): when tiles can't load, the saved map shows, with
  place names and a "Sem internet" label. OSM's tile servers don't allow bulk downloads for
  offline use, which is why the app draws its own.
- **"Mapa da freguesia"** (`#/mapa`, in the menu under Fogos): fires, the family's meeting points
  and reference places as layers people can switch on and off (remembered on the phone), "Onde
  estou", "Ver a freguesia toda", a details card when a marker is tapped, a legend, and the rain
  forecast for the next 12 hours in Caranguejeira. Panning stays within the parish area.
- The place names also make "Avisar a família" and the SEPNA helper say "Perto de: Cardosos
  (250 m a norte)" instead of only distances from the centre, without internet.
- Fogos page links to the map. Menu height steps adjusted for 12 items.
- Not done in this phase: road closures (they need the admin area in phase 3), rain radar and
  flood zones (no suitable free source checked yet).

## 0.12.0 (1 Dec 2026)
Phase 1 of the plan from the 30 Nov meeting with the unit.
- **Forecast for Caranguejeira itself** from Open-Meteo (free for non-commercial use, data
  CC BY 4.0, credited on the page). `scripts/tempo.mjs` runs in the publish workflow every 10
  minutes and writes `app/dados/tempo.json`; `app/js/meteo.js` reads it. If it's missing or more
  than 6 hours old, the app falls back to IPMA's forecast for Leiria. Warnings, earthquakes and
  fire risk stay with IPMA.
- Each hour on the forecast slider now shows rain in mm and wind gusts, named by the tables'
  levels. From "Chuva forte" or "Rajadas fortes" up it shows the advice and an "O que fazer" link
  to the table row.
- **IPMA fire risk** for the Leiria municipality (`rcm-d0.json`, code 1009) on `#/avisos`; the
  home IPMA line adds it when it's "elevado" or higher.
- **Reference tables** in `app/conteudo/tabelas.json` (editable in Pages CMS): the unit's rain
  table, plus wind and fire-risk drafts. A table only shows once marked "revisto"; add `?rever` to
  the address to preview drafts.
- **Contacts:** SOS Ambiente e Território (808 200 520, confirmed via CCDRC), the Associação
  Humanitária dos Cardosos (966 218 705), GNR Posto Territorial de Leiria (244 830 150) and SMAS
  de Leiria: avarias 24 h (800 202 252) and atendimento geral (244 817 300). The SMAS meter
  readings line (800 500 007) is left out, as it isn't about emergencies.
- **"Comunicar online"** in Contactos úteis: burn registration (ICNF), Asian hornet nest form,
  SOS Ambiente and Reerguer Leiria. Editable in Pages CMS.
- **SEPNA page** (`#/sepna`): what it is, when to contact it, a call button, and a draft box that
  can add the location, then copies the text and opens the GNR form (which can't be pre-filled).
- **First aid guides** (6: not breathing/CPR, unconscious but breathing, choking, bleeding,
  burns, fractures) with 8 new pictograms, written from INEM and European Resuscitation Council
  guidance, in a new "Primeiros socorros" list on `#/agir`. Published as reviewed at the unit's
  request; each has a "revisto" box in Pages CMS, and an unticked one is hidden (preview with
  `?rever#/agir`).

## 0.11.1 (26 Nov 2026)
- The home top block takes much less room on phones when nothing needs action: about 200 px
  instead of 310 px when calm, and about 240 px instead of 370 px without recent data. Today's
  weather becomes the main element (big icon, maximum, weather in words, minimum and chance of
  rain, linking to the forecast), and the status becomes one smaller line: "✓ Sem avisos nem
  incêndios perto", or "ⓘ Sem dados recentes dos fogos" with a short reason and an inline link.
  The "Segundo o IPMA e o Fogos.pt…" sentence is gone.
- A fire nearby, an IPMA warning or a nearby fire in old data keep the big layout, with the small
  temperature in the corner.
- Text in the top block no longer fades (it was below the 4.5:1 contrast minimum on green).

## 0.11.0 (24 Nov 2026)
- Weather forecast from IPMA's open data (daily forecast for Leiria, `globalIdLocal` 1100900, the
  nearest IPMA location to Caranguejeira). No key, called from the browser like the warnings, and
  saved on the phone for offline use.
- Hour-by-hour forecast from the feed IPMA's own website uses
  (`api.ipma.pt/public-data/forecast/aggregate/1100900.json`: hourly for 3 days, then every 3 hours).
  It isn't part of the documented open data, so the app works without it: the day cards then
  appear without the hour slider.
- Home: today's maximum, minimum and chance of rain with a weather icon in the top corner of the
  status block. It links to the forecast on `#/avisos` (via `#/avisos/previsao`, which scrolls to it).
- `#/avisos`: "Previsão do tempo", one card for today and each of the next 3 days (two columns on
  wide screens) with the weather in words, maximum, minimum, chance of rain and wind.
- Each card has an hour slider: the thumb is a cloud, a bubble shows that hour's temperature,
  weather icon and chance of rain, and a line shows the temperature through the day. The card's
  background and drawing follow the chosen hour's weather (sun, clouds, rain, thunderstorm, fog,
  snow), and turn dark with a moon and stars between sunset and sunrise (worked out for Leiria).
  Rain, snow and fog move gently, except with reduced motion.
- New weather icons (sun, sun and cloud, cloud, rain, thunderstorm, fog, moon, moon and cloud) in
  the app's style.
- Links inside text (sources, 112) wrap at the end of a line again instead of jumping to a line of
  their own.

## 0.10.0 (17 Nov 2026)
- "Avisar a família" (`#/avisar`, in the menu, on the home screen and in the family plan): a text
  message saying "Estou bem" or "Preciso de ajuda" and where the person is, from GPS, home or one
  of the family's meeting points. It opens the phone's own messages app with the text ready, to the
  plan's out-of-area contact or anyone else; WhatsApp and copy are extra options.
- Works without internet: GPS needs no data and a text message only needs signal. The place is
  described offline from the reference places and meeting points ("Perto de: … (300 m a norte)").
- The message carries a link, `https://upcc.pt/#/aqui/LAT_LON_MARGIN_MINUTE_STATE`. Opening it
  shows "Localização recebida": the place in words, when it was sent, a map, the distance from
  the receiver ("Mostrar onde estou") and "Como chegar".
- No server or registration: the location only leaves the phone in the message the person sends,
  and it sits after the `#`, which browsers never send to the website.
- The menu height steps were adjusted for its 11 items.

## 0.9.0 (16 Nov 2026)
Safety fixes and a shorter menu, from the design review of 15 Nov.
- The top of the home screen shows the most serious local risk: red for an active fire within
  10 km (with data from the last hour), otherwise the IPMA warning, otherwise green. Fires
  elsewhere in the district no longer turn the top orange; they get a neutral line below, next to
  the IPMA line.
- Fire data older than one hour is never shown as current, on the home screen or on `#/fogos`.
  A nearby fire seen in old data says it may already be out. "Sem rede" (the phone is offline) is
  told apart from "O Fogos.pt não atualiza desde…" (late feed).
- Maps no longer trap scrolling: one finger scrolls the page, two fingers move and zoom the map,
  and the mouse wheel zooms only with Ctrl. A short hint explains this. The meeting points map
  is at most 45% of the screen height.
- Tapping the meeting points map asks "Usar este sítio como ponto 1?" before saving, and
  replacing a point offers "Desfazer".
- Menu down from 15 to 10 items: kit, backpack and car kit share one page with tabs; so do the
  family plan and meeting points, and the drill and quiz. "Contactos úteis" moves to the top.
  The unit footer scrolls with the list. The old addresses (`#/mochila`, `#/carro`, …) still work.

## 0.8.1 (14 Nov 2026)
- The top of the home screen now shows fires from Fogos.pt: red for an active fire within 10 km
  (with the rural fire guide first under "Se acontecer agora"), orange for fires elsewhere in the
  district, green with none, blue without recent data. Replaces the separate red fire block.
- IPMA weather warnings move to a short line just below.
- Fire types read naturally ("Incêndio em mato").
- The side menu fits on short desktop screens (down to about 700 px high) without a scrollbar,
  shrinking its rows in steps; below that it scrolls with the scrollbar hidden.

## 0.8.0 (12 Nov 2026)
- Car kit (`#/carro`): what to keep in the car to wait several hours on a closed road. Same list
  engine as the kit and backpack, editable in Pages CMS.
- The kit and car kit ask how many people live at home (starting from the family plan) and work out
  per-person quantities, such as water.
- Two new guides: "Ordem para sair de casa" (evacuation) and "Falta de água prolongada".
- Version history ("Novidades") in Sobre a app, and this file.

## 0.7.0 (12 Nov 2026)
- Fogos: active incidents in the Leiria district from the Fogos.pt API, on a map and in a list, and
  a home alert for an active fire within 10 km. The key stays in a GitHub secret; the publish
  workflow fetches the data every 10 minutes (`scripts/fogos.mjs`).
- Printing: one A4 sheet for the kit, backpack, contacts and family plan.
- Essential and optional items; progress counts essentials only.
- Backup: save phone data to a file and restore it on another phone.
- Simulacro (evacuation drill with a stopwatch) and a 13-question quiz.

## 0.6.0 (12 Nov 2026)
- Family plan (people and needs, out-of-area contact, meeting points, how to leave home), printable.
- Meeting points map on OpenStreetMap tiles, with reference places editable in Pages CMS.
- Expiry dates for perishable items, with home reminders.
- The home tracker counts kit, backpack, plan and meeting points.

## 0.5.0 (12 Nov 2026)
- Emergency backpack for 3 to 5 days away from home, with a scroll-driven packing guide.
- UX laws applied: larger tap areas for in-text links, "faltam N" on lists.

## 0.4.1 (11 Nov 2026)
- Kit groups that open and close, with icons and per-group progress.
- Sismos: diagram beside the list on large screens. Waves aligned on computers.
- Edit pencil on editable pages; official unit name in the menu.

## 0.4.0 (11 Nov 2026)
- Content editing with Pages CMS (kit, contacts, guides, other texts).
- 3-day warnings timeline and earthquake distance diagram. New address: upcc.pt.

## 0.3.0 (11 Nov 2026)
- Live IPMA warnings for the Leiria district and recent earthquakes, saved for offline use.

## 0.2.0 (11 Nov 2026)
- Visual "O que fazer se…" guides for 9 risks, useful contacts with tap-to-call, 72-hour kit.

## 0.1.0 (11 Nov 2026)
- First version: installable web app with home screen and side menu, working offline.
