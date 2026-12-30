// Shared Supabase setup for FindIT. Both Login.html and index.html import from here,
// so the project URL / key live in exactly one place.
// Only the Project URL and publishable (anon) key belong in browser code.
// NEVER put a service_role / secret key here.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const SUPABASE_URL = 'https://oszcajjntcwhuqswglwj.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable__YctElg_48XmEHQ3vU-I2A_bxgREE9x';

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

// Page names (case matters on most web hosts).
export const PAGES = {
  login: 'Login.html',
  home: 'index.html'
};

// A user may enter only with a verified @pcu.edu.ph Google account.
export const isAllowedEmail = user => {
  const email = (user?.email || '').toLowerCase();
  const verified = !!(
    user?.email_confirmed_at ||
    user?.confirmed_at ||
    user?.user_metadata?.email_verified === true
  );
  return verified && email.endsWith('@pcu.edu.ph');
};
