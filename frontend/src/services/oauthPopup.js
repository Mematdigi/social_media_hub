// Opens the "Connect account" login window.
// The window is opened straight from the click (so it is not blocked) and then sent to a one-time link
// that the server makes for the signed-in user.
import api from './api';

export const openOAuthPopup = (platform) => {
  const w = 600;
  const h = 720;
  const left = Math.max(0, (window.screen.width - w) / 2);
  const top = Math.max(0, (window.screen.height - h) / 2);
  const popup = window.open('about:blank', `${platform}_oauth`, `width=${w},height=${h},left=${left},top=${top},menubar=no,toolbar=no,location=no,status=no`);
  if (!popup) return { popup: null, ready: Promise.reject(new Error('Popup blocked. Please allow popups for this site and try again.')) };

  const ready = api.post(`/accounts/oauth/${platform}/start`)
    .then(({ data }) => { popup.location.href = data.url; })
    .catch((err) => {
      popup.close();
      throw new Error(err.response?.data?.detail || 'Could not start the connection. Please try again.');
    });
  return { popup, ready };
};

/** The server's origin: login results are only accepted from here */
export const BACKEND_ORIGIN = (() => {
  try { return new URL(api.defaults.baseURL, window.location.origin).origin; } catch { return window.location.origin; }
})();
