# Real Inbox & Analytics — setup

The Inbox and Analytics now read **real data** from Facebook Pages, Instagram (professional accounts) and YouTube.
Before this change both pages showed randomly generated demo data.

## What you see

| | Inbox | Analytics |
|---|---|---|
| Facebook Page | Comments on your recent posts; replies are posted on Facebook | Followers, unique viewers, views, engagements; likes/comments/shares per post |
| Instagram | Comments on your recent posts; replies are posted on Instagram | Followers, reach, views, likes/comments/shares (daily and per post) |
| YouTube | Comments on your videos; replies are posted on YouTube | Subscribers, daily views, likes/comments/views per video |
| X, LinkedIn, others | Not yet | Not yet (shown as "Not available yet") |

Direct messages (Messenger / Instagram Direct) are **not** included. They need the extra Meta permissions
`pages_messaging` / `instagram_manage_messages` and their own App Review.

## 1. Meta app (developers.facebook.com)

Add these permissions:

- `read_insights` (Facebook Page analytics)
- `pages_read_user_content` (read comments on the Page)
- `pages_manage_engagement` (reply to Page comments)
- `instagram_manage_insights` (Instagram analytics)
- `instagram_manage_comments` (read and reply to Instagram comments)

- If `.env` has `FACEBOOK_CONFIG_ID` / `INSTAGRAM_CONFIG_ID` (Facebook Login for Business), add the
  permissions to **that configuration** in the Meta dashboard. The login dialog uses the configuration
  instead of the scope list in the code.
- Until Meta approves them in **App Review** (Business Verification is required), these permissions only
  work for people with a role on the Meta app: admins, developers and testers.

## 2. Google Cloud (YouTube replies)

Add the scope `https://www.googleapis.com/auth/youtube.force-ssl` to the OAuth consent screen.
Reading comments and stats already works with the existing `youtube.readonly` scope.

## 3. Reconnect accounts

After deploying, every user must **disconnect and reconnect** Facebook, Instagram and YouTube once on the
Accounts page, so the new permissions are granted.

- Until they do, the Inbox and Analytics show a notice that says which account needs reconnecting.
- They do **not** show fake numbers.

## 4. Clean out the old demo data (optional)

The app already hides the old random messages and analytics. To delete them from MongoDB:

```bash
cd backend
node scripts/cleanup-demo-data.js          # shows counts; changes nothing
node scripts/cleanup-demo-data.js --apply  # deletes them
```

## Background refresh (server.js)

- **Inbox:** every 10 minutes, plus whenever someone opens the Inbox and the data is older than 10 minutes.
- **Analytics:** daily at 02:30 IST, plus whenever someone opens Analytics and the data is older than 6 hours.
- **First analytics sync:** backfills about the last 4 weeks of daily numbers.
- **Followers history:** starts from the first sync, because Meta and YouTube don't give past follower counts.
- **Optional `.env` settings:**
  - `INBOX_SYNC_CRON`, `ANALYTICS_SYNC_CRON`: a cron expression, or `off`.
  - `META_GRAPH_VERSION`: default `v25.0`.

## Other fixes in this update

- **Scheduler:**
  - The calendar was always empty because the backend had no `/api/scheduler/calendar` endpoint. It is
    now added in `routes/scheduler.js`.
  - The calendar page itself was redesigned.
- **Posts audit log:** has "View on YouTube / Facebook / Instagram / X" links. New posts save their live
  link when they publish. Older posts get a link built from their post ID where the platform allows it.
- **Pagination:** fixed the spacing ("Page 1 of 5 | Total results: 42").
- **`metaAccessAPI`:** added to `frontend/src/services/api.js`. It was imported by `MetaBetaAccess.jsx`
  and `MetaTestersTab.jsx` but didn't exist.
