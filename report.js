// Post a Lost Item: LFO/admin only. Posts are published immediately (status 'Approved').
import { supabase } from './supabase-client.js';
import { ready } from './main.js';

const ctx = await ready;
if (ctx) {
  // Students can't post. (The database enforces this too; this just keeps them off the page.)
  if (ctx.role === 'lfo' || ctx.role === 'admin') start(ctx);
  else location.replace('index.html');
}

function start({ user }) {
  const $ = s => document.querySelector(s);
  const form = $('#report-form'), file = $('#photo'), prev = $('#preview'), drop = $('#dropzone'), desc = $('#description');
  const TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

  const setMsg = (text, bad = false) => {
    $('#form-msg').textContent = text;
    $('#form-msg').classList.toggle('is-error', bad);
  };

  $('#date').max = new Date().toLocaleDateString('en-CA'); // no future dates
  desc.addEventListener('input', () => ($('#desc-count').textContent = `${desc.value.length}/500`));

  function showFile() {
    const f = file.files[0];
    prev.hidden = true;
    if (!f) return;
    if (!TYPES.includes(f.type) || f.size > 5 * 1024 * 1024) {
      file.value = '';
      return setMsg('Photo must be a JPG, PNG, GIF or WebP under 5 MB.', true);
    }
    setMsg('');
    prev.src = URL.createObjectURL(f);
    prev.hidden = false;
  }
  file.addEventListener('change', showFile);
  ['dragenter', 'dragover'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', e => {
    if (e.dataTransfer.files[0]) { file.files = e.dataTransfer.files; showFile(); }
  });

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    const btn = $('#submit-btn');
    btn.disabled = true;
    setMsg('Submitting…');
    try {
      let image_url = null;
      const f = file.files[0];
      if (f) {
        const path = `${user.id}/${crypto.randomUUID()}.${f.type.split('/')[1].replace('jpeg', 'jpg')}`;
        const up = await supabase.storage.from('report-photos').upload(path, f, { contentType: f.type });
        if (up.error) throw up.error;
        image_url = supabase.storage.from('report-photos').getPublicUrl(path).data.publicUrl;
      }
      const meta = user.user_metadata || {};
      const { error } = await supabase.from('reports').insert({
        type: 'lost',
        status: 'Approved',
        item_name: $('#name').value.trim(),
        category: $('#category').value,
        description: desc.value.trim(),
        event_date: $('#date').value,
        location: $('#location').value.trim(),
        image_url,
        reporter_id: user.id,
        reporter_name: meta.full_name || meta.name || user.email
      });
      if (error) throw error;
      setMsg('Item posted! It is now visible to everyone.');
      setTimeout(() => (location.href = 'index.html'), 1500);
    } catch (err) {
      console.error(err);
      setMsg('Could not post this item. ' + (err.message || ''), true);
      btn.disabled = false;
    }
  });
}
