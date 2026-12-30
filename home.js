// Home page: feed of items posted by the faculty.
import { supabase } from './supabase-client.js';
import { ready, markActive, refreshClaimBadge } from './main.js';
import { el, button, photoOk, fmt, errorText } from './ui.js';

const ctx = await ready;
if (ctx) start(ctx);

function start({ role }) {
  const $ = s => document.querySelector(s);
  const feed = $('#feed'), empty = $('#feed-empty'), search = $('#search'), category = $('#category'), msg = $('#feed-msg');
  const staff = role === 'lfo' || role === 'admin';
  let reports = [], tab = 'all', loaded = false, myClaims = new Map(); // myClaims: item id -> status

  const say = (text, bad = false) => {
    msg.textContent = text;
    msg.hidden = !text;
    msg.classList.toggle('is-error', bad);
  };

  // Staff buttons: change one item, then update the list without reloading.
  async function change(r, values, done) {
    const { data, error } = await supabase.from('reports').update(values).eq('id', r.id).select();
    if (error || !data.length) {
      if (error) console.error(error);
      return say(`Could not update "${r.item_name}". ${errorText(error)}`, true);
    }
    Object.assign(r, data[0]);
    reports = reports.filter(x => x.status === 'Approved');
    say(done);
    refreshClaimBadge();
    render();
  }

  function actions(r) {
    const box = el('div', 'card__actions');
    if (staff) {
      const edit = el('a', 'btn-sm btn-sm--plain', 'Edit');
      edit.href = 'report.html?id=' + encodeURIComponent(r.id);
      box.append(edit, r.returned_at
        ? button('btn-sm btn-sm--plain', 'Undo returned', () => change(r, { returned_at: null }, `"${r.item_name}" is listed again.`))
        : button('btn-sm btn-sm--ok', 'Mark returned', () => {
          if (confirm(`Mark "${r.item_name}" as returned to its owner? Any claims still waiting will be closed.`))
            change(r, { returned_at: new Date().toISOString() }, `"${r.item_name}" moved to Returned.`);
        }),
      button('btn-sm btn-sm--no', 'Remove', () => {
        if (confirm(`Remove "${r.item_name}" from the site?`)) change(r, { status: 'Rejected' }, `"${r.item_name}" was removed.`);
      }));
    } else if (r.type === 'found' && !r.returned_at) {
      const mine = myClaims.get(r.id);
      if (mine === 'Pending' || mine === 'Approved') {
        const a = el('a', `chip chip--${mine.toLowerCase()}`, mine === 'Pending' ? 'Claim pending' : 'Claim approved');
        a.href = 'claims.html';
        box.append(a);
      } else box.append(button('btn-sm btn-sm--claim', 'Claim this item', () => openClaim(r)));
    }
    return box.childNodes.length ? box : null;
  }

  function card(r) {
    const c = el('article', 'card'), pic = el('div', 'card__pic'), body = el('div', 'card__body');
    if (photoOk(r.image_url)) {
      const i = el('img'); i.src = r.image_url; i.alt = ''; i.loading = 'lazy'; pic.append(i);
    } else pic.append(el('span', 'card__noimg', 'No photo'));
    pic.append(r.returned_at ? el('span', 'tag tag--returned', 'Returned') : el('span', `tag tag--${r.type}`, r.type === 'lost' ? 'Lost' : 'Found'));
    body.append(el('h3', '', r.item_name), el('p', 'card__meta', `${r.location} · ${fmt(r.event_date)}`), el('p', 'card__desc', r.description));
    const act = actions(r);
    if (act) body.append(act);
    c.append(pic, body);
    return c;
  }

  function emptyText(searching) {
    if (searching) return 'No items match. Try other words, another category or another tab.';
    if (tab !== 'all' && reports.length) return `No ${tab} items posted yet.`;
    return 'No items posted yet. Items posted by the faculty will show up here.';
  }

  function render() {
    // Every word must appear somewhere in the item, in any order.
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const list = reports.filter(r => {
      // Returned items have their own tab.
      if (tab === 'returned' ? !r.returned_at : r.returned_at || (tab !== 'all' && r.type !== tab)) return false;
      if (category.value && r.category !== category.value) return false;
      const text = [r.item_name, r.location, r.description, r.category].join(' ').toLowerCase();
      return words.every(w => text.includes(w));
    });
    if (loaded) { // before that, keep the page's own message (still loading, or failed to load)
      feed.replaceChildren(...list.map(card));
      empty.textContent = emptyText(words.length > 0 || !!category.value);
      empty.hidden = list.length > 0;
    }
    document.querySelectorAll('[data-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
  }

  async function load() {
    // Load every approved item, page by page, so the tabs and search don't miss older posts.
    const PAGE = 500, all = [];
    for (;;) {
      const { data, error } = await supabase.from('reports').select('*').eq('status', 'Approved')
        .order('created_at', { ascending: false }).order('id')
        .range(all.length, all.length + PAGE - 1);
      if (error) {
        console.error(error);
        empty.textContent = 'Could not load items. Make sure supabase_reports.sql was run.';
        empty.hidden = false;
        return;
      }
      all.push(...data);
      if (data.length < PAGE) break;
    }
    reports = all;
    loaded = true;
    [...new Set(all.map(r => r.category))].sort().forEach(c => category.add(new Option(c)));
    if (!staff) await loadMyClaims();
    render();
  }

  async function loadMyClaims() {
    const { data, error } = await supabase.from('item_claims').select('report_id,status').order('created_at');
    if (error) return console.warn('Could not read claims', error);
    myClaims = new Map(data.map(c => [c.report_id, c.status])); // newest claim wins
  }

  // ---- Claim form ----
  const dialog = $('#claim-dialog'), form = $('#claim-form'), claimMsg = $('#claim-msg');
  let claiming = null;
  function openClaim(r) {
    claiming = r;
    form.reset();
    claimMsg.textContent = '';
    $('#claim-item').textContent = `${r.item_name} · ${r.location} · ${fmt(r.event_date)}`;
    dialog.showModal();
  }
  $('#claim-cancel').addEventListener('click', () => dialog.close());
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const r = claiming, btn = $('#claim-submit'), proof = $('#claim-proof').value.trim();
    const fail = t => { claimMsg.textContent = t; claimMsg.classList.add('is-error'); };
    if (proof.length < 10) return fail('Please describe the item in a little more detail.');
    btn.disabled = true;
    const { error } = await supabase.from('item_claims')
      .insert({ report_id: r.id, proof, contact: $('#claim-contact').value.trim() || null });
    btn.disabled = false;
    if (error && error.code !== '23505') {
      console.error(error);
      return fail('Could not send your claim. ' + errorText(error));
    }
    if (error) await loadMyClaims(); // already claimed, e.g. in another tab
    else myClaims.set(r.id, 'Pending');
    dialog.close();
    say(error ? `You already have a claim for "${r.item_name}".` : `Claim sent for "${r.item_name}". Check My Claims for the faculty's answer.`);
    render();
  });

  const fromHash = scroll => {
    const h = location.hash.slice(1);
    tab = ['lost', 'found', 'returned'].includes(h) ? h : 'all';
    render();
    if (scroll) $('#latest')?.scrollIntoView({ behavior: 'smooth' });
  };
  window.addEventListener('hashchange', () => fromHash(true));
  // Keep the address in step with the tab, so the "Found Items" links and sidebar highlight stay correct.
  document.querySelectorAll('[data-tab]').forEach(b => b.addEventListener('click', () => {
    tab = b.dataset.tab;
    history.replaceState(null, '', tab === 'all' ? location.pathname + location.search : '#' + tab);
    markActive();
    render();
  }));
  // Already on #found: the browser fires no hashchange, so scroll to the list ourselves.
  document.addEventListener('click', e => {
    if (e.target.closest('a[href$="#found"]') && location.hash === '#found') fromHash(true);
  });
  search.addEventListener('input', render);
  category.addEventListener('change', render);

  fromHash(false);
  load();
}
