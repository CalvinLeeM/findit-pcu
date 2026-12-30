// Main page: only signed-in @pcu.edu.ph users get in; everyone else goes back to Login.html.
import { supabase, isAllowedEmail, PAGES } from './supabase-client.js';

const $ = s => document.querySelector(s);
const gate = $('#auth-gate');
const el = {
  name: $('#account-name'),
  role: $('#account-role'),
  avatar: $('#account-avatar'),
  menuBtn: $('#account-btn'),
  menu: $('#account-menu'),
  menuEmail: $('#account-menu-email'),
  signOut: $('#sign-out-btn')
};

// Teachers are stored as 'lfo' in the profiles table (the database rules use that name).
const ROLE_LABELS = { admin: 'Admin', lfo: 'Teacher', student: 'PCU Student' };

const toLogin = (query = '') => window.location.replace(PAGES.login + query);
const bounce = query => { toLogin(query); return null; };

const NAV = [
  { key: 'home', label: 'Home', href: 'index.html', icon: 'M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM9 22V12h6v10' },
  { key: 'report', label: 'Post an Item', href: 'report.html', staff: true, icon: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M12 18v-6M9 15h6' },
  { key: 'found', label: 'Found Items', href: 'index.html#found', icon: 'M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16zM21 21l-4.35-4.35' },
  { key: 'claims', label: 'My Claims', staffLabel: 'Claims', href: 'claims.html', badge: true, icon: 'M22 11.08V12a10 10 0 1 1-5.93-9.14M22 4L12 14.01l-3-3' },
  { label: 'Notifications', soon: true, icon: 'M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0' },
  { label: 'Messages', soon: true, icon: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z' }
];
const LOGOUT = 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9';

export function markActive() {
  const key = /report(\.html)?$/.test(location.pathname)
    ? 'report'
    : /claims(\.html)?$/.test(location.pathname) ? 'claims' : { '#found': 'found' }[location.hash] || 'home';
  document.querySelectorAll('[data-nav]').forEach(a =>
    a.dataset.nav === key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
}
window.addEventListener('hashchange', markActive);

function renderShell(role) {
  const staff = role === 'lfo' || role === 'admin';
  document.querySelectorAll('[data-staff-only]').forEach(n => (n.hidden = !staff));
  const side = $('#sidebar');
  if (!side) return;
  const icon = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
  const links = NAV.filter(n => !n.staff || staff).map(n => n.soon
    ? `<span class="nav__item" aria-disabled="true">${icon(n.icon)}${n.label}<small>Soon</small></span>`
    : `<a class="nav__item" data-nav="${n.key}" href="${n.href}">${icon(n.icon)}${staff && n.staffLabel || n.label}${n.badge ? '<b class="nav__badge" id="nav-review-badge" hidden></b>' : ''}</a>`).join('');
  side.innerHTML = `<nav class="nav" aria-label="Main">${links}</nav>` +
    `<button class="nav__item nav__logout js-sign-out" type="button">${icon(LOGOUT)}Logout</button>`;
  markActive();
}

// Staff see how many claims are waiting for review.
export async function refreshClaimBadge() {
  const badge = $('#nav-review-badge');
  if (!badge) return;
  const { count, error } = await supabase.from('item_claims').select('id', { count: 'exact', head: true }).eq('status', 'Pending');
  badge.hidden = !!error || !count;
  badge.textContent = count || '';
}

async function loadRole(userId) {
  const { data, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle();
  if (error) {
    console.warn('Could not read profile role', error);
    return 'student';
  }
  return ['lfo', 'admin'].includes(data?.role) ? data.role : 'student';
}

function renderAccount(user, role) {
  const meta = user.user_metadata || {};
  const name = meta.full_name || meta.name || user.email.split('@')[0];

  el.name.textContent = name;
  el.role.textContent = ROLE_LABELS[role] || ROLE_LABELS.student;
  el.menuEmail.textContent = user.email;

  const photo = meta.avatar_url || meta.picture;
  if (photo) {
    const fallback = [...el.avatar.childNodes];
    const img = new Image();
    img.alt = '';
    img.referrerPolicy = 'no-referrer';
    img.addEventListener('error', () => el.avatar.replaceChildren(...fallback));
    img.src = photo;
    el.avatar.replaceChildren(img);
  }
}

// ---- Account menu ----
function setMenu(open) {
  el.menu.hidden = !open;
  el.menuBtn.setAttribute('aria-expanded', String(open));
}

el.menuBtn.addEventListener('click', e => {
  e.stopPropagation();
  setMenu(el.menu.hidden);
});

document.addEventListener('click', e => {
  if (!el.menu.hidden && !el.menu.contains(e.target)) setMenu(false);
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && !el.menu.hidden) {
    setMenu(false);
    el.menuBtn.focus();
  }
});

document.addEventListener('click', async e => {
  const btn = e.target.closest('.js-sign-out');
  if (!btn) return;
  btn.disabled = true;
  await supabase.auth.signOut();
  toLogin();
});

// Signed out in another tab (or the session expired) -> back to login.
supabase.auth.onAuthStateChange(event => {
  if (event === 'SIGNED_OUT') toLogin();
});

// ---- Session check ----
async function init() {
  // If Google/Supabase sent back an error, pass the message on to the login page.
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const query = new URLSearchParams(window.location.search);
  const authError = hash.get('error_description') || query.get('error_description');
  if (authError) return bounce('?error_description=' + encodeURIComponent(authError));

  // getSession() waits for Supabase to read the sign-in token from the address bar first.
  const { data, error } = await supabase.auth.getSession();
  if (error || !data.session) return bounce();

  const user = data.session.user;
  if (!isAllowedEmail(user)) {
    await supabase.auth.signOut();
    return bounce('?denied=1');
  }

  const role = await loadRole(user.id);
  renderAccount(user, role);
  renderShell(role);
  if (role !== 'student') refreshClaimBadge();
  gate.remove(); // reveal the page
  return { user, role };
}

// Pages import `ready` and wait for { user, role } (or null if the user was sent to login).
export const ready = init().catch(e => {
  console.error(e);
  gate.replaceChildren(
    Object.assign(document.createElement('p'), {
      textContent: 'We couldn’t verify your session. Please reload, or '
    }),
    Object.assign(document.createElement('a'), {
      href: PAGES.login,
      textContent: 'go back to sign in.'
    })
  );
  return null;
});
