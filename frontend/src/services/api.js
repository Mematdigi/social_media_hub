import axios from 'axios';

const API_URL = process.env.REACT_APP_BACKEND_URL || 'https://media.mematdigi.com';

const api = axios.create({
  baseURL: `${API_URL}/api`,
  headers: { 'Content-Type': 'application/json' },
});

// 🆕 Id of the post being written — sent with AI requests so Admin → AI costs can show the cost per post
let aiDraftId = null;
export const setAiDraftId = (id) => { aiDraftId = id || null; };

// Request interceptor - attach token
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('socialhub_token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    if (aiDraftId) config.headers['X-Draft-Id'] = aiDraftId; // 🆕
    return config;
  },
  (error) => Promise.reject(error)
); 

// Response interceptor - handle 401
api.interceptors.response.use(
  (response) => response,
  (error) => {
    // 🆕 A wrong password on the sign-in / sign-up / code screens is not an expired session — let the page show it
    const url = error.config?.url || '';
    const isAuthForm = /\/auth\/(login|register|verify-otp|resend-otp|delete-account)/.test(url);
    if (error.response?.status === 401 && !isAuthForm) {
      localStorage.removeItem('socialhub_token');
      // An expired session must not bounce a visitor off the public website
      const onWebsite = ['/', '/about', '/features', '/pricing', '/book-demo', '/privacy-policy', '/terms-condition', '/delete-account'].includes(window.location.pathname);
      if (!onWebsite) window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  register: (data) => api.post('/auth/register', data),
  login: (data) => api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
  // 🆕 Two-step verification (email code)
  verifyOtp: (data) => api.post('/auth/verify-otp', data),       // { challengeId, code, rememberDevice }
  resendOtp: (challengeId) => api.post('/auth/resend-otp', { challengeId }),
  forgetDevices: () => api.post('/auth/forget-devices'),
};

// 🆕 "Remember this device" token, saved per email so a shared computer doesn't mix accounts
const deviceKey = (email) => `socialhub_device_${String(email || '').trim().toLowerCase()}`;
export const deviceTokenStore = {
  get: (email) => { try { return localStorage.getItem(deviceKey(email)) || undefined; } catch { return undefined; } },
  set: (email, token) => { try { if (token) localStorage.setItem(deviceKey(email), token); } catch { /* storage blocked */ } },
  clear: (email) => { try { localStorage.removeItem(deviceKey(email)); } catch { /* storage blocked */ } },
};

// Accounts API — only update this section
export const accountsAPI = {
  getAll:       ()          => api.get('/accounts'),
  getPlatforms: ()          => api.get('/accounts/platforms'),
  disconnect:   (accountId) => api.delete(`/accounts/${accountId}`),

  // ✅ ADDED: uploadMedia for PostForm file uploads
  // Handles large videos with chunked upload + progress
  uploadMedia: async (formData, onProgress) => {
    const file = formData.get('file');
    const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB per chunk

    // Small files (under 5MB) — upload directly
    if (!file || file.size <= CHUNK_SIZE) {
      return api.post('/posts/upload', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (e) => {
          if (onProgress) onProgress(Math.round((e.loaded * 100) / e.total));
        },
      });
    }

    // Large files — upload in chunks
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
    const uploadId = `${Date.now()}-${Math.random().toString(36).slice(2)}`;

    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, file.size);
      const chunk = file.slice(start, end);

      const chunkForm = new FormData();
      chunkForm.append('file', chunk, file.name);
      chunkForm.append('uploadId', uploadId);
      chunkForm.append('chunkIndex', i);
      chunkForm.append('totalChunks', totalChunks);
      chunkForm.append('originalName', file.name);
      chunkForm.append('mimeType', file.type);

      const response = await api.post('/posts/upload-chunk', chunkForm, {
        headers: { 'Content-Type': 'multipart/form-data' },
        onUploadProgress: (e) => {
          if (onProgress) {
            const chunkProgress = e.loaded / e.total;
            const overall = Math.round(((i + chunkProgress) / totalChunks) * 100);
            onProgress(overall);
          }
        },
      });

      // Last chunk returns the final URL
      if (i === totalChunks - 1) {
        return response;
      }
    }
  },

initiateOAuth: async (platform) => {
  const token = localStorage.getItem('socialhub_token');
  if (!token) { window.location.href = '/login'; return; }

  // Check expiry
  const payload = JSON.parse(atob(token.split('.')[1]));
  if (payload.exp * 1000 < Date.now()) {
    localStorage.removeItem('socialhub_token');
    window.location.href = '/login';
    return;
  }

  if (platform === 'threads') {
    return new Promise(async (resolve, reject) => {
      try {
        // ✅ Get popup URL from backend — backend uses JWT to get correct user_id
        const res = await api.get('/accounts/oauth/threads/popup-url');
        const { popupUrl } = res.data;

        // Open popup with URL from backend
        const popup = window.open(
          popupUrl,
          'threads_oauth',
          'width=600,height=700,scrollbars=yes,resizable=yes,left=400,top=100'
        );

        if (!popup) {
          reject(new Error('Popup blocked. Please allow popups.'));
          return;
        }

        const handleMessage = (event) => {
          if (event.origin !== API_URL) return;
          if (event.data?.platform !== 'threads') return;
          window.removeEventListener('message', handleMessage);
          clearInterval(check);
          event.data.success
            ? resolve({ success: true })
            : reject(new Error(event.data.message));
        };

        window.addEventListener('message', handleMessage);

        const check = setInterval(() => {
          if (popup?.closed) {
            clearInterval(check);
            window.removeEventListener('message', handleMessage);
            reject(new Error('Login was cancelled.'));
          }
        }, 500);

      } catch (err) {
        reject(new Error('Failed to get Threads login URL'));
      }
    });
  }

  // All other platforms — full redirect to a one-time link made for the signed-in user
  const { data } = await api.post(`/accounts/oauth/${platform}/start`);
  window.location.href = data.url;
},
};

// Posts API
export const postsAPI = {
  // Passes frontend filters (status, platform, limits, search) seamlessly to the backend
  getAll: (statusOrParams, platform) => {
    if (typeof statusOrParams === 'object' && statusOrParams !== null) {
      return api.get('/posts', { params: statusOrParams });
    }
    // Fallback support for legacy calls
    return api.get('/posts', { params: { status: statusOrParams, platform } });
  },  

  getOne:  (postId)           => api.get(`/posts/${postId}`),
  create:  (data)             => api.post('/posts', data),
  update:  (postId, data)     => api.put(`/posts/${postId}`, data),
  
  delete:  (postId, deleteFromPlatform = true) =>
    api.delete(`/posts/${postId}`, { params: { deleteFromPlatform } }),
    
  publish: (postId, selectedPages = {}) =>
    api.post(`/posts/${postId}/publish`, { selectedPages }),
    
  // ✨ ADDED: Triggers the backend worker to re-attempt failed uploads
  retryFailed: (postId) => 
    api.post(`/posts/${postId}/retry-failed`),
    
  // ✨ FIXED: Triggers a clean fetch to run the backend auto-sync engine without throwing a 404
  sync: () =>
    api.get('/posts', { params: { page: 1, limit: 10 } }),

  // 🆕 Server media retention (does not touch the live post on any platform)
  getMediaSettings: () => api.get('/posts/settings/media'),
  updateMediaRetention: (postId, data) => api.patch(`/posts/${postId}/media-retention`, data),
};

// 🆕 AI Assistant API
export const aiAPI = {
  status:   ()       => api.get('/ai/status'),
  suggest:  (data)   => api.post('/ai/suggest', data, { timeout: 150000 }),
  trending: (params) => api.get('/ai/trending', { params, timeout: 150000 }),
  events:   (params) => api.get('/ai/events', { params, timeout: 150000 }),
  // Live Google + YouTube trends only (does not use the AI quota)
  sources:  (params) => api.get('/ai/trends/sources', { params, timeout: 60000 }),
  // Top Instagram posts for trending hashtags
  instagramTrends: (params) => api.get('/ai/trends/instagram', { params, timeout: 60000 }),
  // 🆕 YouTube thumbnails: ideas are free; generating one is for paid plans (1 AI image credit)
  thumbnailIdeas:    (data) => api.post('/ai/thumbnail/ideas', data, { timeout: 120000 }),
  thumbnailGenerate: (data) => api.post('/ai/thumbnail/generate', data, { timeout: 300000 }),
  // 🆕 "Generate with AI" in Create post (image = 1 image credit, video = 1 video credit, 1–6 min)
  mediaPrompt: (data) => api.post('/ai/media/prompt', data, { timeout: 120000 }),
  mediaImage:  (data) => api.post('/ai/media/image', data, { timeout: 300000 }),
  mediaVideo:  (data) => api.post('/ai/media/video', data, { timeout: 660000 }),
};

// 🆕 AI Agent API (Claude) — chat, generate/enhance images, post & schedule
export const agentAPI = {
  status:        ()     => api.get('/agent/status'),
  sessions:      ()     => api.get('/agent/sessions'),
  session:       (id)   => api.get(`/agent/sessions/${id}`),
  deleteSession: (id)   => api.delete(`/agent/sessions/${id}`),
  chat:          (data) => api.post('/agent/chat', data, { timeout: 600000 }),      // 10 min (image generation)
  confirm:       (data) => api.post('/agent/confirm', data, { timeout: 1500000 }),  // 25 min (video uploads)
};

// 🆕 AI credits & plans (customer side)
export const creditsAPI = {
  get:           ()             => api.get('/credits'),
  history:       ()             => api.get('/credits/history'),
  request:       (planId, note) => api.post('/credits/request', { planId, note, source: 'web' }),
  cancelRequest: (id)           => api.post(`/credits/request/${id}/cancel`),
};

// 🆕 Razorpay (website only)
export const paymentsAPI = {
  createOrder: (planId) => api.post('/payments/order', { planId }),
  quote:       (planId, state) => api.post('/payments/quote', { planId, state }), // 🆕 price + GST before paying
  verify:      (data)   => api.post('/payments/verify', data),
  list:        ()       => api.get('/payments'),
  dummyOrder:    (planId) => api.post('/payments/dummy/order', { planId }),          // 🆕 test payment
  dummyComplete: (data)   => api.post('/payments/dummy/complete', data),
};

// 🆕 Invoices — every user sees their own; admins see everyone's
export const invoicesAPI = {
  list:        ()          => api.get('/invoices'),
  billing:     ()          => api.get('/invoices/billing'),
  saveBilling: (data)      => api.put('/invoices/billing', data),
  html:        (id)        => api.get(`/invoices/${id}/html`, { responseType: 'blob' }),
  pdf:         (id)        => api.get(`/invoices/${id}/pdf`, { responseType: 'blob', timeout: 60000 }),
  adminList:   (params)    => api.get('/invoices/admin/all', { params }),
  seller:      ()          => api.get('/invoices/admin/seller'),
  saveSeller:  (data)      => api.put('/invoices/admin/seller', data),
  setBillTo:   (id, data)  => api.put(`/invoices/admin/${id}/bill-to`, data),
};

// 🆕 Admin page (only ADMIN_EMAILS)
export const adminAPI = {
  overview:       ()               => api.get('/admin/overview'),
  usage:          (days = 30)      => api.get('/admin/usage', { params: { days } }),
  users:          (search = '')    => api.get('/admin/users', { params: { search } }),
  addCredits:     (userId, data)   => api.post(`/admin/users/${userId}/credits`, data),
  setCompany:     (userId, company, note = '') => api.post(`/admin/users/${userId}/company`, { company, note }), // 🆕
  creators:       ()               => api.get('/admin/creators'),      // 🆕 company creator accounts
  createCreator:  (data)           => api.post('/admin/creators', data),
  admins:         ()               => api.get('/admin/admins'),        // 🆕
  saveAdmins:     (admins)         => api.put('/admin/admins', { admins }),
  userHistory:    (userId)         => api.get(`/admin/users/${userId}/history`),
  requests:       (status = 'pending') => api.get('/admin/requests', { params: { status } }),
  approve:        (id, note = '')  => api.post(`/admin/requests/${id}/approve`, { note }),
  reject:         (id, note = '')  => api.post(`/admin/requests/${id}/reject`, { note }),
  payments:       (status = 'all') => api.get('/admin/payments', { params: { status } }),
  settings:       ()               => api.get('/admin/settings'),
  saveSettings:   (data)           => api.put('/admin/settings', data),
  // 🆕 AI costs (exact Google spend per call / post / model / user)
  aiCosts:        (params)         => api.get('/admin/ai-costs', { params }),
  aiCostCalls:    (params)         => api.get('/admin/ai-costs/calls', { params }),
  aiCostPost:     (postId)         => api.get(`/admin/ai-costs/posts/${postId}`),
  aiCostCsv:      (params)         => api.get('/admin/ai-costs/export.csv', { params, responseType: 'blob' }),
  aiPricing:      ()               => api.get('/admin/ai-costs/pricing'),
  saveAiPricing:  (data)           => api.put('/admin/ai-costs/pricing', data),
  recalcAiCosts:  (params)         => api.post('/admin/ai-costs/recalculate', null, { params }),
};

// 🆕 Facebook / Instagram beta access (Meta testers) — used by MetaBetaAccess & Admin → MetaTestersTab
export const metaAccessAPI = {
  me: () => api.get('/meta-access/me'),
  request: (data) => api.post('/meta-access/request', data),
  adminList: (status = 'pending') => api.get('/meta-access/admin', { params: { status } }),
  adminSetStatus: (id, status, adminNote = '') => api.post(`/meta-access/admin/${id}/status`, { status, adminNote }),
  adminTestPermissions: (allowActions = false) => api.post('/meta-access/admin/test-permissions', { allowActions }, { timeout: 120000 }), // 🆕
};

// Scheduler API
export const schedulerAPI = {
  // from / to / tz: the visible calendar range and the viewer's timezone (optional)
  getCalendar: (month, year, extra = {}) => api.get('/scheduler/calendar', { params: { month, year, ...extra } }),
};

// Inbox API
export const inboxAPI = {
  getMessages: (params) => api.get('/inbox', { params }),
  getUnreadCount: () => api.get('/inbox/unread-count'),
  markRead: (messageId) => api.put(`/inbox/${messageId}/read`),
  markAllRead: (platform) => api.put('/inbox/read-all', null, { params: { platform } }),
  reply: (messageId, content) => api.post(`/inbox/${messageId}/reply`, { content }),
  sync: () => api.post('/inbox/sync'),
};

// Analytics API
export const analyticsAPI = {
  getOverview: (startDate, endDate) => api.get('/analytics/overview', { params: { startDate, endDate } }),
  getFollowers: (startDate, endDate) => api.get('/analytics/followers', { params: { startDate, endDate } }),
  getEngagement: (startDate, endDate) => api.get('/analytics/engagement', { params: { startDate, endDate } }),
  getTopPosts: (startDate, endDate) => api.get('/analytics/posts', { params: { startDate, endDate } }),
  sync: () => api.post('/analytics/sync'),
};

export default api;
