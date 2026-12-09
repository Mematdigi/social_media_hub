# Snapchat integration — setup and testing

Isolated module. Snapchat code lives only in:

- `services/snapchatService.js` — OAuth, token refresh, API helper
- `routes/snapchat.js` — connect / callback / status / disconnect (mounted at `/api/accounts/oauth/snapchat`, before `/api/accounts`)
- `services/snapchatPublisher.js` — Story / Saved Story / Spotlight publishing (registers itself with `registerPublisher`)

## 1. Environment variables (backend `.env`)

```
SNAPCHAT_CLIENT_ID=your_snap_oauth_client_id
SNAPCHAT_CLIENT_SECRET=your_snap_oauth_client_secret
SNAPCHAT_REDIRECT_URI=https://media.mematdigi.com/api/accounts/oauth/snapchat/callback

# While Snap has not allowlisted your app yet: users see "access pending" instead of an error
SNAPCHAT_SANDBOX=true

# Optional
# SNAPCHAT_LOCALE=en_US              (Spotlight locale, default en_US)
# SNAPCHAT_AUTO_FIT=true             (auto-fit images/videos to 1080x1920; set false to upload as is)
# SNAPCHAT_READY_TIMEOUT_MS=180000   (how long to wait for Snap to finish processing an upload)
# FFMPEG_PATH / FFPROBE_PATH         (if ffmpeg is not on PATH)
# SNAPCHAT_STATE_SECRET              (defaults to JWT_SECRET)
```

Install ffmpeg on the server (`sudo apt install ffmpeg`) so videos can be checked and converted.
Without it, only `.mp4` videos are accepted and length / size checks are skipped.

## 2. Snap side

1. Account must have a **Public Profile**.
2. Create the OAuth app in **Ads Manager → Business Dashboard → Business Details** (not the Developer Portal).
3. Add the redirect URI above to the app.
4. Send **only the client ID** to your Snap contact to get the Public Profile API allowlisted.
5. After approval: remove `SNAPCHAT_SANDBOX` (or set it to `false`) and restart the backend.

## 3. Files changed in existing code (all other platforms untouched)

| File | Change |
| --- | --- |
| `backend/server.js` | require the router + publisher; one `app.use` line placed before `/api/accounts` |
| `backend/config/platforms.js` | Snapchat `oauthSupported: true` |
| `backend/models/Post.js` | new field `snapchatOptions` |
| `backend/routes/posts.js` | save `snapchatOptions` on create / update |
| `backend/services/publishService.js` | pass `snapchatOptions` to the publisher; Snapchat profile link in `resolvePermalinks` |
| `frontend/src/components/accounts/PlatformCard.jsx` | Snapchat joins the popup connect list (so users stay in Social Hub) |
| `frontend/src/components/posts/PostForm.jsx` | Story / Saved Story / Spotlight selector (shown only when Snapchat is selected) |

## 4. How to test

1. **Sandbox:** with `SNAPCHAT_SANDBOX=true`, click Connect on the Snapchat card → popup shows the "access pending" message and closes.
2. **Connect:** with real credentials, click Connect → Snapchat login in a popup → account appears on the Accounts page.
3. **Publish image:** create a post, select the Snapchat account, add ONE image, choose Story → Publish.
4. **Publish video:** same with a 5–60 s video; try Saved Story and Spotlight.
5. **Token refresh:** access tokens last 1 hour. In MongoDB set the account's `tokenExpiry` to a past date, then publish — a refresh happens automatically (new tokens saved).
6. **Reconnect flow:** revoke the app in Snapchat (or delete the refresh token) and publish — the post fails with "Snapchat connection expired. Please reconnect…"; reconnecting clears it.
7. **Disconnect:** use the Disconnect button on the card.

## 5. Notes

- Snap documents no media-status endpoint, so after upload the post request is retried (every 5 s, up to `SNAPCHAT_READY_TIMEOUT_MS`) while Snap says the media is still processing.
- The Snap docs show two token URLs; this module uses `.../login/oauth2/access_token` for both code exchange and refresh. Override with `SNAPCHAT_TOKEN_URL` if Snap tells you otherwise.
- Spotlight accepts video only. Story and Saved Story accept one image or one video.
