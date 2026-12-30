// Post or edit an item (report.html?id=... edits): LFO/admin only. Posts are published immediately (status 'Approved').
import { supabase } from './supabase-client.js';
import { ready } from './main.js';
import { photoOk } from './ui.js';

const ctx = await ready;
if (ctx) {
  // Students can't post. (The database enforces this too; this just keeps them off the page.)
  if (ctx.role === 'lfo' || ctx.role === 'admin') await start(ctx);
  else location.replace('index.html');
}

async function start({ user }) {
  const $ = s => document.querySelector(s);
  const form = $('#report-form'), file = $('#photo'), prev = $('#preview'), drop = $('#dropzone'), desc = $('#description');
  const TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];

  const setMsg = (text, bad = false) => {
    $('#form-msg').textContent = text;
    $('#form-msg').classList.toggle('is-error', bad);
  };

  $('#date').max = new Date().toLocaleDateString('en-CA'); // no future dates
  desc.addEventListener('input', () => ($('#desc-count').textContent = `${desc.value.length}/500`));

  // Labels and tips depend on whether the item is lost or found.
  const TIPS = {
    lost: ['Be as specific as possible.', 'Include unique details (color, brand, marks).', 'Upload a clear photo if available.'],
    found: ['Keep one or two details out of the post and photo (contents, marks). Use them to check who really owns it.', 'Never show ID numbers or other private details.']
  };
  const currentType = () => form.elements.type.value;
  function showType() {
    const t = currentType();
    if (!t) return;
    $('#date-label').textContent = t === 'lost' ? 'Date Lost *' : 'Date Found *';
    $('#location-label').textContent = t === 'lost' ? 'Last Known Location *' : 'Where It Was Found *';
    $('#tips').replaceChildren(...TIPS[t].map(x => Object.assign(document.createElement('li'), { textContent: x })));
  }
  form.addEventListener('change', e => { if (e.target.name === 'type') showType(); });

  // Editing: load the item into the form.
  const editId = new URLSearchParams(location.search).get('id');
  let editing = null;
  if (editId) {
    $('#form-title').textContent = 'Edit Item';
    $('#submit-btn').textContent = 'Save Changes';
    $('#submit-btn').disabled = true;
    const { data, error } = await supabase.from('reports').select('*').eq('id', editId).maybeSingle();
    if (error || !data) {
      if (error) console.error(error);
      return setMsg('Could not load this item. Go back and try again.', true);
    }
    editing = data;
    form.elements.type.value = data.type;
    $('#name').value = data.item_name;
    if (![...$('#category').options].some(o => o.value === data.category)) $('#category').add(new Option(data.category));
    $('#category').value = data.category;
    desc.value = data.description;
    $('#desc-count').textContent = `${desc.value.length}/500`;
    $('#date').value = data.event_date;
    $('#location').value = data.location;
    if (photoOk(data.image_url)) { prev.src = data.image_url; prev.hidden = false; }
    $('#submit-btn').disabled = false;
    showType();
  }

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
    setMsg(editing ? 'Saving…' : 'Submitting…');
    try {
      let image_url = editing?.image_url ?? null;
      const f = file.files[0];
      if (f) {
        const path = `${user.id}/${crypto.randomUUID()}.${f.type.split('/')[1].replace('jpeg', 'jpg')}`;
        const up = await supabase.storage.from('report-photos').upload(path, f, { contentType: f.type });
        if (up.error) throw up.error;
        image_url = supabase.storage.from('report-photos').getPublicUrl(path).data.publicUrl;
      }
      const item = {
        type: currentType(),
        item_name: $('#name').value.trim(),
        category: $('#category').value,
        description: desc.value.trim(),
        event_date: $('#date').value,
        location: $('#location').value.trim(),
        image_url
      };
      const meta = user.user_metadata || {};
      const { error } = editing
        ? await supabase.from('reports').update(item).eq('id', editing.id)
        : await supabase.from('reports').insert({
          ...item,
          status: 'Approved',
          reporter_id: user.id,
          reporter_name: meta.full_name || meta.name || user.email
        });
      if (error) throw error;
      setMsg(editing ? 'Changes saved.' : 'Item posted! It is now visible to everyone.');
      setTimeout(() => (location.href = 'index.html'), 1500);
    } catch (err) {
      console.error(err);
      setMsg('Could not save this item. ' + (err.message || ''), true);
      btn.disabled = false;
    }
  });
}
