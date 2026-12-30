// Login page: Google sign-in, then jump to the main page (index.html).
import { supabase, isAllowedEmail, PAGES } from './supabase-client.js';

const signInBtn = document.querySelector('#sign-in-btn');
const statusEl = document.querySelector('#login-status-message');

const DEFAULT_MESSAGE = 'Sign in with your verified PCU account to view campus listings.';

function setStatus(text, isError = false) {
  if (!statusEl) return;
  statusEl.textContent = text;
  statusEl.classList.toggle('error', isError);
}

// Messages that arrive through the URL (bounced from index.html, or Google/Supabase errors).
const params = new URLSearchParams(window.location.search);
const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
const returningFromGoogle = params.has('code') || hashParams.has('access_token');
const oauthError = params.get('error_description') || hashParams.get('error_description');

let notice = null;
if (oauthError) notice = { text: oauthError, error: true };
else if (params.has('denied')) notice = { text: 'Access denied. Use a verified @pcu.edu.ph Google account.', error: true };
if (returningFromGoogle && !oauthError) setStatus('Signing you in…');

let redirecting = false;
function goToMainPage() {
  if (redirecting) return;
  redirecting = true;
  setStatus('Signed in. Taking you to FindIT…');
  window.location.replace(PAGES.home);
}

async function handleSession(session) {
  const user = session?.user ?? null;

  if (!user) {
    if (!returningFromGoogle || notice) setStatus(notice?.text ?? DEFAULT_MESSAGE, !!notice?.error);
    return;
  }

  if (!isAllowedEmail(user)) {
    // Remember the reason: signing out fires another auth event that would otherwise overwrite it.
    notice = { text: 'Access denied. Use a verified @pcu.edu.ph Google account.', error: true };
    setStatus(notice.text, true);
    await supabase.auth.signOut();
    return;
  }

  goToMainPage();
}

async function signIn() {
  signInBtn.disabled = true;
  try {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        // After Google, go straight to the main page (index.html next to this page).
        redirectTo: new URL(PAGES.home, window.location.href).href,
        queryParams: { hd: 'pcu.edu.ph', prompt: 'select_account' }
      }
    });
    if (error) throw error;
  } catch (e) {
    console.error(e);
    setStatus('Sign-in could not start. Check Google provider settings and Supabase redirect URLs.', true);
    signInBtn.disabled = false;
  }
}

signInBtn?.addEventListener('click', signIn);

supabase.auth.onAuthStateChange((_event, session) => {
  // setTimeout avoids calling Supabase from inside its own auth callback.
  setTimeout(() => handleSession(session), 0);
});

supabase.auth
  .getSession()
  .then(({ data, error }) => {
    if (error) throw error;
    return handleSession(data.session);
  })
  .catch(e => {
    console.error(e);
    setStatus('Supabase setup could not start. Check your URL, key, and redirect settings.', true);
  });
