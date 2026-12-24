// Two pages of the settings: the jobs you have shown him, and what he may say by himself.
const CHOICE = { write: [['same', 'Always this text'], ['ask', 'Ask me each time']], file: [['newest', 'The newest one'], ['this', 'Always this one']], open: [['newest', 'The newest one'], ['this', 'Always this one']] };

export class Shown {
  /** $: finds one element. el: makes one. ask: asks him. open: whether this page is on the screen. close: closes the settings. twice: a button that asks again before it does something. */
  constructor(o) {
    Object.assign(this, o); const { $, ask } = this; this.wide = new Set(); $('#o-job-watch').onclick = async () => { this.close(); const r = await ask('shown', 'watch'); if (r.msg) this.say(r.msg); };
    $('#o-job-name').onchange = (e) => ask('shown', 'edit', '', 0, 'name', e.target.value); $('#o-job-draft').onsubmit = async (e) => { e.preventDefault(); const r = await ask('shown', 'keep', $('#o-job-name').value); this.jobs(r); $('#o-job-msg').textContent = r.msg || ''; }; $('#o-job-throw').onclick = () => ask('shown', 'throw').then((v) => this.jobs(v));
    for (const k of ['on', 'rain', 'meeting', 'download', 'battery']) $(`#o-first-${k}`).onchange = (e) => ask('first', { [k]: e.target.checked }).then((v) => this.first(v)); $('#o-first-lead').onchange = (e) => ask('first', { lead: +e.target.value }).then((v) => this.first(v));
    $('#o-again').onchange = (e) => ask('again', 'on', e.target.checked).then((v) => this.again(v)); $('#o-again-go').onclick = () => { this.close(); ask('again', 'go'); };
  }
  steps(j, id) {
    const { el, ask } = this; return j.steps.map((s, i) => {
      const l = CHOICE[s.do], sel = l && el('select', {}, ...l.map(([v, t]) => el('option', { value: v, textContent: t }))); if (sel) { sel.value = s.choice; sel.setAttribute('aria-label', `How: ${s.text}`); sel.onchange = () => ask('shown', 'edit', id, i, 'choice', sel.value).then((v) => this.jobs(v)); }
      const x = el('button', { type: 'button', className: 'quiet', textContent: 'Remove' }); x.setAttribute('aria-label', `Remove: ${s.text}`); x.onclick = () => ask('shown', 'edit', id, i, 'drop').then((v) => this.jobs(v)); return el('li', { className: s.weak ? 'weak' : '' }, el('span', { textContent: s.text }), ...(sel ? [sel] : []), x);
    });
  }
  jobs(v) {
    if (!v) return; const { $, el, ask } = this, d = v.draft; $('#o-job-watch').disabled = !!v.watching; $('#o-job-watch').textContent = v.watching ? 'He is watching' : 'Watch me now'; $('#o-job-draft').hidden = !d;
    if (d) { if (document.activeElement !== $('#o-job-name')) $('#o-job-name').value = d.name; $('#o-job-steps').replaceChildren(...this.steps(d, '')); $('#o-job-lost').hidden = !d.lost; } else if (!v.msg) $('#o-job-msg').textContent = '';
    $('#o-jobs').replaceChildren(...v.list.map((j) => {
      const on = v.playing?.id === j.id, go = el('button', { className: 'no', textContent: on ? `Step ${v.playing.at + 1} of ${j.steps.length}` : 'Do it', disabled: on }), see = el('button', { className: 'quiet', textContent: this.wide.has(j.id) ? 'Hide steps' : 'Show steps' }), del = el('button', { className: 'quiet', textContent: 'Delete' }); go.setAttribute('aria-label', `Do it: ${j.name}`); see.setAttribute('aria-expanded', this.wide.has(j.id));
      go.onclick = () => { this.close(); ask('shown', 'do', j.id); }; see.onclick = () => { this.wide.has(j.id) ? this.wide.delete(j.id) : this.wide.add(j.id); this.jobs(v); }; this.twice(del, 'Really delete it?', () => ask('shown', 'drop', j.id).then((n) => this.jobs(n)));
      const about = `${j.steps.length} ${j.steps.length === 1 ? 'step' : 'steps'}${j.last ? j.last.ok ? `, worked ${this.when(j.last.at)}` : `, stopped at step ${j.last.step} ${this.when(j.last.at)}` : ', not done yet'}`; return el('li', { className: 'job' }, el('div', {}, el('b', { textContent: j.name }), el('small', { textContent: about })), el('div', { className: 'acts' }, go, see, del), ...(this.wide.has(j.id) ? [el('ol', { className: 'steps' }, ...this.steps(j, j.id))] : []));
    }), ...(v.list.length ? [] : [el('li', { className: 'none', textContent: 'Nothing yet. Say “watch me”, and do something one time.' })]));
  }
  first(v) {
    if (!v) return; const { $ } = this; for (const k of ['on', 'rain', 'meeting', 'download', 'battery']) { $(`#o-first-${k}`).checked = !!v[k]; if (k !== 'on') $(`#o-first-${k}`).disabled = !v.on; } $('#o-first-lead').value = String(v.lead); $('#o-first-lead').disabled = !v.on || !v.meeting;
    $('#o-first-rain-why').textContent = v.city ? '“Rain starts in about 20 minutes.”' : 'For this he needs your city. Write it under “You and notes”.'; $('#o-first-meeting-why').textContent = v.calendar ? '“Your meeting is in 10 minutes. Should I open it?”' : 'For this he needs the link to your calendar. Put it in under “Morning”.';
  }
  again(v) { if (!v) return; const { $, el } = this; $('#o-again').checked = v.on; $('#o-again-go').hidden = !v.on || !v.things.length; $('#o-again-about').textContent = !v.on ? '' : v.things.length ? `${v.when}:` : 'He has only just begun. From the next time on you see it here.'; $('#o-again-list').replaceChildren(...v.things.map((x) => el('li', {}, el('span', { textContent: x.name }), el('small', { textContent: { file: 'File', page: 'Page', app: 'Program' }[x.kind] })))); }
}
