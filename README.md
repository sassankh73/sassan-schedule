# Sassan Schedule

A simple, secure appointment booking site for consulting. Sassan publishes free
times; a company opens the site, picks a date and time, enters name, email and
meeting link (Teams / Google Meet / Zoom) and confirms. No account needed.

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind CSS 4 · Postgres (Neon via Vercel) · deployed on Vercel.

## Pages

| URL | Who | What |
| --- | --- | --- |
| `/` | Public | Calendar of free dates → time slots → booking form |
| `/booking/<ref>` | Booker | Confirmation (private, unguessable link) + `.ics` calendar file |
| `/admin` | Sassan | Upcoming appointments, copy meeting link, reschedule, edit, cancel |
| `/admin/availability` | Sassan | Add availability (one date or repeating months ahead), edit/delete slots, mark dates unavailable |
| `/admin/settings` | Sassan | Change password |
| `/admin/setup` | Sassan, once | Create the admin username + password. Works only until the account exists, then closes for good. |

## Security

- Admin area protected by middleware **and** a server-side check in every admin page and server action.
- No credentials in code or env files: the admin chooses their password on the one-time setup page; only a bcrypt hash is stored. The session-signing secret is generated automatically and kept in the database (or set `SESSION_SECRET`).
- Signed, httpOnly session cookie (7 days); changing the password signs out all sessions.
- Login and booking are rate-limited per IP.
- The public API returns only slot id/start/end — no bookings or personal data.
- **Double bookings are impossible:** a partial unique index (`one confirmed booking per slot`) makes Postgres reject a second booking atomically, even for simultaneous requests (tested with 15 parallel requests → exactly 1 succeeds).

## Environment variables (Vercel → Settings → Environment Variables)

| Name | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Added automatically when Neon is connected in Vercel → Storage |
| `SESSION_SECRET` | no | Optional; auto-generated and stored in the DB if absent |
| `ADMIN_PASSWORD_HASH` | no | Optional override; normally set via `/admin/setup` |
| `APP_TIMEZONE` | no | Default `Europe/Stockholm` |
| `RESEND_API_KEY`, `EMAIL_FROM`, `ADMIN_NOTIFY_EMAIL`, `SITE_URL` | no | Optional e-mail confirmations via Resend |

Tables are created automatically on first request.

## Local development

```bash
npm install
cp .env.example .env.local   # fill in values
npm run dev
```
