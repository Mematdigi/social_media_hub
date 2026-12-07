# Two-step verification (email code) — setup

Sign-up and sign-in now need a 6-digit code that is emailed with Nodemailer.

| Flow | What happens |
|---|---|
| **Sign up** | Name, email and password → code emailed → account is created only after the right code (`emailVerified: true`). |
| **Sign in** | Email and password → code emailed → signed in. Tick **Remember this device for 30 days** to skip the code on that browser. |
| **Delete account page** | Asks for the code before deleting (only if the page is routed; it is currently only in `App1.js`). |

## 1. Install

```bash
cd backend
npm install          # nodemailer ^6.9.16 is now in package.json
```

## 2. Add to `backend/.env`

```env
# ── Email (Nodemailer) ─────────────────────────────
SMTP_HOST=smtp.gmail.com
SMTP_PORT=465
SMTP_SECURE=true
SMTP_USER=no-reply@mematdigi.com
SMTP_PASS=xxxx xxxx xxxx xxxx        # Gmail/Workspace: an App Password, not the normal password
MAIL_FROM="SocialHub <no-reply@mematdigi.com>"

# ── Two-step verification ──────────────────────────
TWO_FACTOR_ENABLED=true              # set false to switch the code step off
# Optional (these are the defaults):
OTP_EXPIRY_MINUTES=10
OTP_MAX_ATTEMPTS=5
OTP_RESEND_SECONDS=60
OTP_MAX_PER_HOUR=10
OTP_TRUST_DAYS=30
```

`JWT_SECRET` must already be set (it is also used to hash the codes).

### Email providers

| Provider | SMTP_HOST | Port | Notes |
|---|---|---|---|
| Gmail / Google Workspace | `smtp.gmail.com` | 465 | Turn on 2-Step Verification on the Google account, then create an **App Password** (Google Account → Security → App passwords). ~500 emails/day on Gmail, 2,000 on Workspace. |
| Zoho Mail (India) | `smtp.zoho.in` | 465 | Use the mailbox password or an app-specific password. |
| Brevo | `smtp-relay.brevo.com` | 587, `SMTP_SECURE=false` | Free 300/day; verify the sender domain. |
| Amazon SES | `email-smtp.<region>.amazonaws.com` | 465 | SMTP credentials from the SES console; leave sandbox mode. |

For good inbox delivery on `mematdigi.com`, add SPF and DKIM records for whichever provider you choose.

## 3. Restart and check the log

On start the server prints:

```
🔐 Two-step verification (email codes): ON
📧 Email ready — smtp.gmail.com as no-reply@mematdigi.com
```

If you see `Email (SMTP) login failed`, the host, port or password is wrong.

- **Local development without SMTP:** the code is printed in the backend terminal instead of emailed.
- **Production (`NODE_ENV=production`) without SMTP:** sign-in returns *"Email verification is not set up"*. Set SMTP or `TWO_FACTOR_ENABLED=false`.

## 4. Security built in

- Codes are stored as an HMAC hash (never plain text), checked in constant time, and work once.
- 10-minute expiry, 5 wrong tries then the code is closed, 60 s between resends, max 10 codes per email per hour.
- A new code (resend) cancels the old one; only one open code per email.
- "Remember this device" stores only a hash of a random 64-char token on the server; expires after 30 days, max 10 devices per user. `POST /api/auth/forget-devices` (signed in) removes them all.
- Old accounts saved with capital letters in the email still sign in.
- Wrong codes return HTTP 400 (not 401), so the app doesn't log the user out on a typo.
- Expired codes are deleted by MongoDB automatically (TTL index).

## API

| Method | Path | Body | Reply |
|---|---|---|---|
| POST | `/api/auth/register` | `name, email, password` | `202 { otpRequired, challengeId, email (masked), expiresIn, resendIn, codeLength }` |
| POST | `/api/auth/login` | `email, password, deviceToken?` | `202` same as above, or `200 { token, user }` on a remembered device |
| POST | `/api/auth/verify-otp` | `challengeId, code, rememberDevice?` | `201/200 { token, user, deviceToken? }` · `400 { detail, attemptsLeft, restart?, expired? }` |
| POST | `/api/auth/resend-otp` | `challengeId` | `200` new challenge · `429 { resendIn }` |
| POST | `/api/auth/forget-devices` | — (Bearer token) | `200` |

### Mobile app

If the Android/iOS app calls `/api/auth/login` or `/register`, it must handle the `202 { otpRequired }` reply: show a code screen, then call `/api/auth/verify-otp` and use the token from that reply. Until the app is updated you can set `TWO_FACTOR_ENABLED=false`, which restores the old one-step sign-in for everyone.
