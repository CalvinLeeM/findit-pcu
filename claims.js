// Claims page. Students see their own claims; LFO/admin review everyone's.
import { supabase } from './supabase-client.js';
import { ready, refreshClaimBadge } from './main.js';
import { el, button, fmt, errorText } from './ui.js';

const ctx = await ready;
if (ctx) start(ctx);

function start({ user, role }) {
  const $ = s => document.querySelector(s);
  const staff = role === 'lfo' || role === 'admin';
  const list = $('#claims'), empty = $('#claims-empty'), msg = $('#claims-msg');
  const ORDER = { Pending: 0, Approved: 1, Rejected: 2 };

  $('#claims-title').textContent = staff ? 'Claims' : 'My Claims';
  $('#claims-intro').textContent = staff
    ? 'Compare what the student wrote with the actual item before you approve.'
    : 'Track the items you have claimed. The Lost and Found Office reviews each claim.';

  const say = (text, bad = false) => {
    msg.textContent = text;
    msg.classList.toggle('is-error', bad);
  };

  // Runs one update, then reloads the list.
  async function save(table, id, values, done) {
    list.querySelectorAll('button').forEach(b => (b.disabled = true));
    const { data, error } = await supabase.from(table).update(values).eq('id', id).select('id');
    if (error || !data.length) {
      if (error) console.error(error);
      say(error?.code === '23505'
        ? 'Another claim for this item is already approved. Reject that one first.'
        : 'Could not save. ' + errorText(error), true);
      list.querySelectorAll('button').forEach(b => (b.disabled = false));
      return;
    }
    say(done);
    refreshClaimBadge();
    await load();
  }

  function statusText(c) {
    if (c.status === 'Approved') return c.reports?.returned_at ? 'Returned' : 'Approved';
    return c.status === 'Pending' ? 'Pending review' : 'Not approved';
  }

  function claim(c) {
    const box = el('article', 'claim'), head = el('div', 'claim__head'), item = c.reports;
    head.append(el('h2', '', item?.item_name ?? 'Item no longer listed'),
      el('span', `chip chip--${c.status.toLowerCase()}`, statusText(c)));
    box.append(head);
    if (item) box.append(el('p', 'card__meta', `Found at ${item.location} · ${fmt(item.event_date)}`));
    if (staff) {
      box.append(el('p', '', `Claimed by: ${[c.claimant_name, c.claimant_email].filter(Boolean).join(' · ')}`));
      if (c.contact) box.append(el('p', '', `Contact: ${c.contact}`));
      if (item) box.append(el('p', '', `Posted description: ${item.description}`));
    }
    box.append(el('p', '', `${staff ? 'Proof given' : 'Your proof'}: ${c.proof}`), el('p', 'card__meta', `Sent ${fmt(c.created_at)}`));

    if (!staff) {
      if (c.staff_note) box.append(el('p', '', `Note from the office: ${c.staff_note}`));
      if (c.status === 'Approved' && !item?.returned_at) box.append(el('p', '', 'Go to the Lost and Found Office with your school ID to pick it up.'));
      return box;
    }

    if (c.status === 'Rejected' || !item || item.returned_at) {
      if (c.staff_note) box.append(el('p', '', `Note to student: ${c.staff_note}`));
      return box;
    }
    const label = el('label', 'field', 'Note to the student (optional)'), note = el('input');
    note.maxLength = 500;
    note.value = c.staff_note || '';
    label.append(note);
    const act = el('div', 'card__actions');
    const review = (status, done) => save('item_claims', c.id, { status, staff_note: note.value.trim() || null }, done);
    if (c.status === 'Pending') act.append(button('btn-sm btn-sm--ok', 'Approve', () => review('Approved', 'Claim approved. Mark the item as returned after pickup.')));
    else act.append(button('btn-sm btn-sm--ok', 'Mark returned', () => {
      if (confirm(`Mark "${item.item_name}" as returned to ${c.claimant_name || c.claimant_email}?`))
        save('reports', c.report_id, { returned_at: new Date().toISOString() }, 'Item marked as returned.');
    }));
    act.append(button('btn-sm btn-sm--no', 'Reject', () => {
      if (confirm('Reject this claim?')) review('Rejected', 'Claim rejected.');
    }));
    box.append(label, act);
    return box;
  }

  async function load() {
    let q = supabase.from('item_claims')
      .select('*, reports(item_name,location,description,event_date,returned_at)');
    if (!staff) q = q.eq('claimant_id', user.id);
    const { data, error } = await q.order('created_at', { ascending: false }).limit(500);
    if (error) {
      console.error(error);
      return say('Could not load claims. ' + errorText(error), true);
    }
    data.sort((a, b) => ORDER[a.status] - ORDER[b.status]);
    list.replaceChildren(...data.map(claim));
    empty.textContent = staff ? 'No claims yet.' : 'You have no claims yet. Open Found Items and choose "Claim this item".';
    empty.hidden = data.length > 0;
  }
  load();
}
