import { GROUPS, ALL, BARBERS, price, total, kyivNow } from './data.js';
const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const form = $('#form'), status = $('#status');

$('#prices').innerHTML = Object.entries(GROUPS).map(([g, l], i) => `<details ${i ? '' : 'open'}><summary>${g}</summary>${l.map(s =>
  `<label class="row"><input type="checkbox" name="services" value="${s[0]}"><span>${s[1]}</span><b>${price(s)}</b></label>`).join('')}</details>`).join('');
$('#barbers').innerHTML = BARBERS.map(n => `<label><input type="radio" name="barber" value="${n}" required><span>${n}</span></label>`).join('');

const chosen = () => ALL.filter(s => $(`[value="${s[0]}"]`).checked);
const sum = () => { const l = chosen(); $('#sum').textContent = l.length ? `${l.length} посл. · ${total(l)}` : 'Оберіть послуги'; };
const slots = () => {
  const d = form.date.value, old = form.time.value;
  form.time.innerHTML = '<option value="">Час</option>' + Array.from({ length: 20 }, (_, i) =>
    `${String(9 + (i >> 1)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`)
    .filter(t => !d || `${d} ${t}` > kyivNow()).map(t => `<option>${t}</option>`).join('');
  form.time.value = old;
};
form.date.min = kyivNow().slice(0, 10);
form.date.onchange = slots; slots(); sum();
form.onchange = e => e.target.name === 'services' && sum();

$$('[data-master]').forEach(b => b.onclick = () => {
  form.querySelector(`[name=barber][value="${b.dataset.master}"]`).checked = true;
  $('#book').scrollIntoView();
});

form.onsubmit = async e => {
  e.preventDefault();
  const f = new FormData(form), btn = form.querySelector('[type=submit]');
  const say = (text, cls = '') => { status.textContent = text; status.className = cls; };
  if (!chosen().length) return say('Оберіть хоча б одну послугу.', 'bad');
  btn.disabled = true; say('Відправляємо заявку…');
  try {
    const r = await fetch('api/book', { method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...Object.fromEntries(f), services: f.getAll('services') }) });
    const d = await r.json();
    if (!r.ok) throw new Error(d.error);
    say(d.notified ? 'Заявку надіслано. Чекайте на підтвердження запису.'
      : 'Заявку збережено, але сповіщення не дійшло. Зателефонуйте: 097 178 54 18.', 'good');
    form.reset(); slots(); sum();
  } catch (err) {
    say(err.name === 'Error' && err.message ? err.message : 'Немає відповіді сервера. Зателефонуйте: 097 178 54 18.', 'bad');
  }
  btn.disabled = false;
};

// галерея на весь екран
const box = $('#box');
$$('.gallery img').forEach(i => i.onclick = () => { box.querySelector('img').src = i.src; box.showModal(); });
box.onclick = () => box.close();
// одночасно грає лише одне відео
$$('video').forEach(v => v.onplay = () => $$('video').forEach(o => o !== v && o.pause()));
// до / після
$('#ba input').oninput = e => $('#ba').style.setProperty('--p', e.target.value + '%');
// 3D-нахил: миша та дотик
if (!matchMedia('(prefers-reduced-motion: reduce)').matches) $$('.tilt').forEach(el => {
  const move = e => {
    const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
    el.style.transform = `perspective(900px) rotateX(${(.5 - y) * 8}deg) rotateY(${(x - .5) * 8}deg)`;
    el.style.setProperty('--x', x * 100 + '%'); el.style.setProperty('--y', y * 100 + '%');
  };
  el.onpointermove = el.onpointerdown = move;
  el.onpointerleave = el.onpointerup = el.onpointercancel = () => el.style.transform = '';
});
new IntersectionObserver(([e]) => $('.dock').hidden = e.isIntersecting).observe($('#book'));
