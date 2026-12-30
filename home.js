// Home page: feed of items posted by the LFO.
import { supabase, SUPABASE_URL } from './supabase-client.js';
import { ready, markActive } from './main.js';

const ctx = await ready;
if (ctx) start();

function start() {
  const $ = s => document.querySelector(s);
  const feed = $('#feed'), empty = $('#feed-empty'), search = $('#search');
  let reports = [], tab = 'all', loaded = false;

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text; // textContent only: user text is never parsed as HTML
    return n;
  };
  const photoOk = u => typeof u === 'string' && u.startsWith(`${SUPABASE_URL}/storage/v1/object/public/report-photos/`);
  const fmt = d => new Date(d + 'T00:00').toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });

  function card(r) {
    const c = el('article', 'card'), pic = el('div', 'card__pic'), body = el('div', 'card__body');
    if (photoOk(r.image_url)) {
      const i = el('img'); i.src = r.image_url; i.alt = ''; i.loading = 'lazy'; pic.append(i);
    } else pic.append(el('span', 'card__noimg', 'No photo'));
    pic.append(el('span', `tag tag--${r.type}`, r.type === 'lost' ? 'Lost' : 'Found'));
    body.append(el('h3', '', r.item_name), el('p', 'card__meta', `${r.location} · ${fmt(r.event_date)}`), el('p', 'card__desc', r.description));
    if (r.status !== 'Approved') {
      body.append(el('span', `chip chip--${r.status.toLowerCase()}`,
        r.status === 'Pending' ? 'Pending approval' : 'Rejected' + (r.reject_reason ? ': ' + r.reject_reason : '')));
    }
    c.append(pic, body);
    return c;
  }

  function emptyText(searching) {
    if (searching) return 'No items match your search. Try other words or another tab.';
    if (tab !== 'all' && reports.length) return `No ${tab} items posted yet.`;
    return 'No items posted yet. Items posted by the LFO will show up here.';
  }

  function render() {
    // Every word must appear somewhere in the item, in any order.
    const words = search.value.toLowerCase().split(/\s+/).filter(Boolean);
    const list = reports.filter(r => {
      if (tab !== 'all' && r.type !== tab) return false;
      const text = [r.item_name, r.location, r.description, r.category].join(' ').toLowerCase();
      return words.every(w => text.includes(w));
    });
    if (loaded) { // before that, keep the page's own message (still loading, or failed to load)
      feed.replaceChildren(...list.map(card));
      empty.textContent = emptyText(words.length > 0);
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
    render();
  }

  const fromHash = scroll => {
    const h = location.hash.slice(1);
    tab = ['lost', 'found'].includes(h) ? h : 'all';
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

  fromHash(false);
  load();
}
