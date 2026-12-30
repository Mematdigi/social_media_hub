// utils/invoiceFiles.js — open, print and download invoices (used by the Invoices page and Admin → Invoices)
import { invoicesAPI } from '../services/api';

const fileName = (no) => `Invoice-${String(no || 'SocialJug').replace(/[^A-Za-z0-9-]+/g, '-')}.pdf`;

// The window is opened BEFORE the request so pop-up blockers allow it
const openWindow = () => {
  const w = window.open('', '_blank');
  if (w) w.document.write('<p style="font-family:sans-serif;padding:24px;color:#5B5670">Loading invoice…</p>');
  return w;
};

const showHtml = async (w, id, print) => {
  const { data } = await invoicesAPI.html(id);
  const html = await data.text();
  w.document.open();
  w.document.write(html);
  w.document.close();
  if (print) setTimeout(() => { w.focus(); w.print(); }, 400);
};

export const viewInvoice = async (id) => {
  const w = openWindow();
  if (!w) throw new Error('Allow pop-ups for this site to open the invoice.');
  try { await showHtml(w, id, false); } catch (e) { w.close(); throw e; }
};

// PDF from the server; if the server can't make PDFs, open the print dialog (Save as PDF)
export const downloadInvoice = async (invoice) => {
  try {
    const { data } = await invoicesAPI.pdf(invoice.id);
    const url = URL.createObjectURL(data);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName(invoice.invoiceNo);
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    return 'pdf';
  } catch (e) {
    if (e?.response?.status !== 501) throw e;
    const w = openWindow();
    if (!w) throw new Error('Allow pop-ups for this site, then choose "Save as PDF" in the print window.');
    try { await showHtml(w, invoice.id, true); } catch (err) { w.close(); throw err; }
    return 'print';
  }
};

// Error text from a JSON or Blob error response
export const invoiceError = async (error, fallback) => {
  const data = error?.response?.data;
  if (data instanceof Blob) {
    try { return JSON.parse(await data.text()).detail || fallback; } catch { return fallback; }
  }
  return data?.detail || error?.message || fallback;
};
