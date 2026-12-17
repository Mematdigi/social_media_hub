# SocialJug public website - changes

## Install
1. Back up your project, then unzip this over the project root (it only adds or replaces the files listed below).
2. Backend: restart it (for example `pm2 restart`). No new packages.
3. Frontend: `npm run build` (or yarn build) with your usual REACT_APP_BACKEND_URL, then deploy the build folder.
4. Optional in backend/.env: DEMO_NOTIFY_EMAIL=sales@yourcompany.com (falls back to ADMIN_EMAILS). Email needs your SMTP settings.
5. Your web server must serve index.html for unknown paths (/about, /pricing ...), as it already does for /dashboard.

## Edit later
- Brand name / fallback email: frontend/src/marketing/brand.js
- Copy, platform list, FAQ: frontend/src/marketing/content.js
- Prices: Admin page (the website reads them from GET /api/public/plans)
- If your domain is not media.mematdigi.com: frontend/public/robots.txt and sitemap.xml

## Demo requests
Saved in the MongoDB collection `demorequests` and emailed to the address above. There is no Admin screen for them yet.

## Files
- new: backend/models/DemoRequest.js
- new: backend/routes/public.js
- changed: backend/server.js
- changed: frontend/public/index.html
- new: frontend/public/robots.txt
- new: frontend/public/sitemap.xml
- changed: frontend/src/App.js
- changed: frontend/src/assets/scss/_responsive.scss
- new: frontend/src/marketing/About.jsx
- new: frontend/src/marketing/BookDemo.jsx
- new: frontend/src/marketing/Features.jsx
- new: frontend/src/marketing/Home.jsx
- new: frontend/src/marketing/Pricing.jsx
- new: frontend/src/marketing/brand.js
- new: frontend/src/marketing/components.jsx
- new: frontend/src/marketing/content.js
- new: frontend/src/marketing/marketing.scss
- changed: frontend/src/pages/Login.jsx
- changed: frontend/src/pages/Register.jsx
- changed: frontend/src/routes/lazyPages.js
- changed: frontend/src/services/api.js
- new: frontend/public/marketing/ (screenshots, poster, tour.mp4)
