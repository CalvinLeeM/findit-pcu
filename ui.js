// Small helpers shared by the home and claims pages.
import { SUPABASE_URL } from './supabase-client.js';

export const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text; // textContent only: user text is never parsed as HTML
  return n;
};
export const button = (cls, text, onClick) => {
  const b = el('button', cls, text);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
};
export const photoOk = u => typeof u === 'string' && u.startsWith(`${SUPABASE_URL}/storage/v1/object/public/report-photos/`);
export const fmt = d => new Date(d.length === 10 ? d + 'T00:00' : d)
  .toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });

// Plain-language text for database errors.
export function errorText(e) {
  if (['PGRST205', 'PGRST204', '42P01', '42703'].includes(e?.code)) return 'This feature is not set up yet. Run supabase_claims.sql in Supabase first.';
  if (e?.code === '42501') return 'You are not allowed to do that, or this item is no longer available.';
  return e?.message || 'Please try again.';
}
