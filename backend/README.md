# AI Tutor BD backend

A small API between the Android app and the AI providers. It holds the provider keys, limits daily use, and links Porio accounts to paid subscriptions.

- **No sign-in for free use.** Each install registers itself and gets its own token and daily quota.
- **Porio sign-in is only for subscribers.** Signing in by itself grants nothing; the user also needs an active plan.
- **Users' own API keys never reach this server.** They stay on the phone, and the app calls that provider directly.
- **Chat text is not stored or logged here.** The AI providers do receive it.

Node 24, Hono and SQLite. Run **one instance only**: the database is a local file and rate limits are kept in memory.

## Run it locally

```sh
npm ci
cp .env.example .env    # fill in MASTER_KEY, ADMIN_TOKEN and PUBLIC_URL
npm run dev
npm test && npm run typecheck
```

Open `http://localhost:8080/admin`, enter `ADMIN_TOKEN`, and add at least one provider key. Until then chat returns `ai_unavailable`.

## Deploy on a VPS

You need Docker with the compose plugin, and a DNS record for the domain that points to the VPS.

```sh
./setup.sh aitutor.porio.bd
```

The script creates `.env` with fresh secrets, builds the image and starts it. What it does about HTTPS depends on the VPS:

- **Ports 80 and 443 are free:** Caddy starts too and gets a certificate by itself. Open both ports in the firewall.
- **Another web server uses them:** forward the domain to `http://127.0.0.1:<API_PORT>`. [nginx.example.conf](nginx.example.conf) is ready for nginx.

Both configurations also work behind Cloudflare's proxy. Set its SSL mode to **Full (strict)**; "Flexible" causes a redirect loop.

- **Update:** copy the new files over the old ones and run `./setup.sh aitutor.porio.bd` again. `.env` and the database are kept.
- **Change a setting:** edit `.env`, then `docker compose up -d`.
- **Back up:** `./backup.sh` saves the database in `backups/`. Keep a copy of it and of `.env` on another machine, separately. Provider keys cannot be read without `MASTER_KEY`.
- **Logs:** `docker compose logs -f api`

Build the app with the address:

```sh
cd ../android
./gradlew assembleRelease -PTUTOR_BACKEND_URL=https://aitutor.porio.bd
```

Without `TUTOR_BACKEND_URL` the app still works, but only with a user's own key.

## Provider keys and models

Open-weight models are the default (GPT-OSS on Groq; Gemma and GLM on OpenRouter). Get keys from <https://console.groq.com> and <https://openrouter.ai/keys>.

You can add several keys per provider. A rate-limited key is paused, a rejected key is turned off, and the next key or model is tried. Change the model lists in `/admin`; no app update is needed. For your own Ollama or vLLM server, set `CUSTOM_BASE_URL` (for example `http://ollama:11434/v1`), add a `custom` key (any text if the server needs none), and use `custom:<model>`.

Free tiers have low limits, and some free endpoints may keep or train on prompts. Check each provider's terms, since the users are minors.

## Textbook lessons

Answers are grounded in the matching NCTB lesson from [porashona.bd](https://porashona.bd/mcp), for free and paid users alike. The lesson is context for the AI only: students are not sent to the site and do not see its name.

- Questions are matched here, against a saved list of section titles. porashona.bd sees which lesson was opened, never the question or the student.
- The titles for a subject are downloaded the first time someone asks about it, one request a second. Until that finishes (up to a minute or two), answers come without a lesson.
- Titles and lessons are saved in the database for the school year and reused, with a refresh after 30 days. In January everything is fetched afresh as it is needed, and the old year's copies stay.
- Lessons add at most 2.5 seconds to an answer. If the site is down, answers continue without them.
- Classes 11 and 12 currently have only physics, chemistry and ICT. Religion is not covered.
- porashona.bd is not an official NCTB site and says the book content belongs to its owners. Ask them for permission before launch. Set `LESSONS_URL=` (empty) to switch this off.

## NCTB book lists

The official textbook list for classes 6 to 12 is read from [nctb.gov.bd](https://nctb.gov.bd) once a week (about 9 pages) and saved per school year. NCTB lists only the compulsory books for classes 11 and 12.

- When a student asks about the books, chapters or syllabus, the AI gets this year's list and the chapter titles.
- `/admin` shows the books and every saved lesson for each year. "Check NCTB now" fetches the list at once, which is useful in January.
- If NCTB changes its pages, the saved list stays in use and the log says `NCTB book list: …`.
- Exam syllabuses (short syllabus) are not included: NCTB publishes them as scanned images.
- Set `NCTB_URL=` (empty) to switch this off.

## Connect Porio

Porio must act as an OAuth provider. As of 30 December 2026, `https://porio.bd/o/authorize/` returns 404, so this still has to be added to the Porio Django project:

1. `pip install "django-oauth-toolkit[oidc]"` and add `"oauth2_provider"` to `INSTALLED_APPS`.
2. Add `path("o/", include("oauth2_provider.urls", namespace="oauth2_provider"))` to `urls.py`. These URLs include application management pages, so check who can reach `/o/applications/`.
3. In `settings.py`:

   ```python
   OAUTH2_PROVIDER = {
       "OIDC_ENABLED": True,
       "OIDC_RSA_PRIVATE_KEY": os.environ["OIDC_RSA_PRIVATE_KEY"],  # openssl genrsa 4096
       "PKCE_REQUIRED": True,
       "SCOPES": {"openid": "Your Porio identity"},
       "OAUTH2_VALIDATOR_CLASS": "accounts.oauth.PorioValidator",
   }
   LOGIN_URL = "/accounts/login/"
   ```

4. In `accounts/oauth.py` (adjust to where your app lives):

   ```python
   from oauth2_provider.oauth2_validators import OAuth2Validator

   class PorioValidator(OAuth2Validator):
       oidc_claim_scope = None  # return these claims with the openid scope alone

       def get_additional_claims(self, request):
           return {"name": request.user.get_full_name(), "email": request.user.email}
   ```

5. Run `migrate`, then create an application in Django admin: client type **Confidential**, grant type **Authorization code**, algorithm **RS256**, redirect URI `<PUBLIC_URL>/auth/porio/callback`. Copy the secret before saving, because it is stored hashed.
6. Put the client ID and secret in this server's `.env` and restart. The sign-in button then appears in the app.

## Subscriptions

The app is not run for profit. The paid plan only covers the cost of more messages and stronger models; learning features stay free.

There is no payment integration yet. After a user has signed in once, find them in `/admin` and add 30 or 365 days. A payment webhook should make the same change: extend `users.plan_expires_at` once per verified payment.

## API

All `/v1` calls except `POST /v1/devices` need `Authorization: Bearer <device token>`. Errors are `{"error": "<code>"}`.

| Call | Purpose |
|---|---|
| `POST /v1/devices` | Register an install; returns `token` |
| `GET /v1/me` | Plan, remaining messages, signed-in user |
| `POST /v1/chat` | `{classNum, subjectId, messages}`; returns `reply` and `remaining`. With `stream: true`, sends events: `{delta}`…, then `{done, remaining}` or `{error}` |
| `POST /v1/quiz` | `{classNum, subjectId, question, answer}`; returns `questions` that check understanding: problems to solve in math, otherwise mostly typed answers with some multiple choice. Has its own daily count, equal to the message limit |
| `POST /v1/quiz/check` | `{classNum, subjectId, question, expected, answer}`; marks a typed answer and returns `{correct, feedback}`. Own daily count, five times the message limit |
| `GET /auth/porio/start?code_challenge=` | Open in a browser to sign in; returns to `aitutorbd://auth?code=` |
| `POST /v1/auth/exchange` | `{code, codeVerifier}`; links the Porio user to this install |
| `POST /v1/auth/signout` | Unlinks the user |
