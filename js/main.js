/* LUCKY BARBER SHOP — інтерактив: послуги, До/Після, меню, запис. Фото статичні; м'який рух — лише колаж у Hero (+ нахил/паралакс текстових карток переваг) */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  // 3D-нахил і паралакс карток переваг — лише для миші; фото не рухаються ніколи
  const fine = matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- Послуги (g: men = чоловічі та дитячі, women = жіночі) ---------- */
  const SERVICES = [
    { id: 'cut',   g: 'men',   name: 'Чоловіча стрижка',         price: '350 грн',     img: 'img/13910.jpg',        pos: '50% 30%' },
    { id: 'fade',  g: 'men',   name: 'Фейд',                      price: '400 грн',     img: 'img/fade-bw.jpg',      pos: '50% 20%' },
    { id: 'cb',    g: 'men',   name: 'Стрижка і борода',          price: '550–600 грн', img: 'img/cut-beard-bw.jpg', pos: '50% 10%' },
    { id: 'beard', g: 'men',   name: 'Оформлення бороди',         price: '250 грн',     img: 'img/beard-care.jpg',   pos: '70% 50%' },
    // Камуфляж: догляд за бородою, кадр «зверху» (object-position по верху), обличчя не обрізається
    { id: 'camo',  g: 'men',   name: 'Камуфляж бороди / сивини',  price: '350–400 грн', img: 'img/beard-style.jpg',  pos: '36% 50%' },
    { id: 'wash',  g: 'men',   name: 'Мийка чоловіча',            price: '150–200 грн', img: 'img/mens-wash.jpg',    pos: '34% 50%' },
    { id: 'kids',  g: 'men',   name: 'Дитяча стрижка',            price: '350–400 грн', img: 'img/13912.jpg',        pos: '50% 20%', wpos: '50% 28%', note: 'Стильні хлопці починаються з правильної стрижки.' },
    { id: 'wcut',  g: 'women', name: 'Жіноча стрижка',            price: '400–500 грн', img: 'img/women-cut.jpg',    pos: '50% 25%' },
    { id: 'wtips', g: 'women', name: 'Кінчики жіночі',            price: '400 грн',     img: 'img/women-bob.jpg',    pos: '50% 35%' },
    { id: 'wwash', g: 'women', name: 'Мийка жіноча',              price: '300 грн',     img: 'img/womens-wash.jpg',  pos: '65% 50%' }
  ];

  const grid = $('#svc-grid');

  // Якщо в останньому ряду лишається одна картка — розтягуємо її на всю ширину (3 / 2 / 1 колонки)
  const mq980 = matchMedia('(max-width:980px)'), mq620 = matchMedia('(max-width:620px)');
  const applyWide = () => {
    const cols = mq620.matches ? 1 : mq980.matches ? 2 : 3;
    const cards = $$('.svc', grid);
    cards.forEach(c => c.classList.remove('wide'));
    if (cols > 1 && cards.length % cols === 1) cards[cards.length - 1].classList.add('wide');
  };
  mq980.addEventListener('change', applyWide);
  mq620.addEventListener('change', applyWide);
  const renderServices = tab => {
    grid.innerHTML = '';
    SERVICES.filter(s => s.g === tab).forEach(s => {
      const el = document.createElement('article');
      el.className = 'svc';
      el.style.setProperty('--wpos', s.wpos || s.pos);
      el.innerHTML = `<div class="im"><img class="ph" loading="lazy" src="${s.img}" alt="${s.name}" style="--pos:${s.pos};object-position:var(--wide-pos,var(--pos))"></div>
        <div class="bd"><h3>${s.name}</h3><div class="price">${s.price}</div>${s.note ? `<p class="note">${s.note}</p>` : ''}
        <button class="btn gold" data-book="${s.id}">Записатись</button></div>`;
      grid.append(el);
    });
    applyWide();
  };
  $$('.tabs button').forEach(b => b.addEventListener('click', () => {
    $$('.tabs button').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-selected', x === b); });
    renderServices(b.dataset.tab);
  }));

  /* ---------- 3D-нахил за курсором (лише картки переваг .perk; фото не нахиляються) ---------- */
  function initTilt(el) {
    if (reduce || !fine || el._t) return;
    el._t = true;
    const max = +el.dataset.max || 9;
    const g = document.createElement('span'); g.className = 'glare'; g.setAttribute('aria-hidden', 'true');
    el.append(g);
    const move = e => {
      const b = el.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height;
      el.style.setProperty('--ry', ((x - .5) * 2 * max).toFixed(2) + 'deg');
      el.style.setProperty('--rx', ((.5 - y) * 2 * max).toFixed(2) + 'deg');
      el.style.setProperty('--gx', x * 100 + '%'); el.style.setProperty('--gy', y * 100 + '%');
      el.classList.add('live');
    };
    const leave = () => { el.classList.remove('live'); el.style.setProperty('--rx', '0deg'); el.style.setProperty('--ry', '0deg'); };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerleave', leave);
    el.addEventListener('pointercancel', leave);
    el.addEventListener('pointerup', e => e.pointerType !== 'mouse' && leave());
  }
  $$('[data-tilt]').forEach(initTilt);

  /* ---------- Паралакс при скролі (лише картки переваг .perk[data-depth]; фото не зсуваються) ---------- */
  const deep = $$('[data-depth]');
  let tick = false;
  const parallax = () => {
    tick = false;
    const vh = innerHeight;
    deep.forEach(el => {
      const b = el.getBoundingClientRect();
      if (b.bottom < -250 || b.top > vh + 250) return;
      const p = (b.top - (el._py || 0) + b.height / 2 - vh / 2) / vh; // -1..1 без впливу власного зсуву
      el._py = p * +el.dataset.depth;
      el.style.setProperty('--py', el._py.toFixed(1) + 'px');
    });
  };
  if (!reduce && fine) {
    addEventListener('scroll', () => { if (!tick) { tick = true; requestAnimationFrame(parallax); } }, { passive: true });
    addEventListener('resize', parallax);
    parallax();
  }

  /* ---------- Hero: м'який зсув колажу за мишею (лише миша; на тач-екранах — тільки CSS-«плавання») ---------- */
  const stage = $('#stage');
  if (stage && !reduce && fine) {
    let tx = 0, ty = 0, cx = 0, cy = 0, hraf = 0;
    const glide = () => {
      cx += (tx - cx) * .06; cy += (ty - cy) * .06;            // плавне наздоганяння, без різких стрибків
      const settled = Math.abs(tx - cx) < .001 && Math.abs(ty - cy) < .001;
      if (settled) { cx = tx; cy = ty; }
      stage.style.setProperty('--hx', cx.toFixed(3));
      stage.style.setProperty('--hy', cy.toFixed(3));
      hraf = settled ? 0 : requestAnimationFrame(glide);
    };
    const kick = () => { if (!hraf) hraf = requestAnimationFrame(glide); };
    stage.addEventListener('pointermove', e => {
      if (e.pointerType !== 'mouse') return;
      const b = stage.getBoundingClientRect();
      tx = Math.max(-1, Math.min(1, ((e.clientX - b.left) / b.width - .5) * 2));
      ty = Math.max(-1, Math.min(1, ((e.clientY - b.top) / b.height - .5) * 2));
      kick();
    });
    stage.addEventListener('pointerleave', () => { tx = 0; ty = 0; kick(); });
  }

  /* ---------- Поява карток переваг і блоку контактів (фото-картки без анімації появи) ---------- */
  const io = new IntersectionObserver(es => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .12 });
  $$('.bento .perk, .info').forEach((el, i) => {
    if (reduce) return;
    el.classList.add('rv'); el.style.animationDelay = (i % 5) * 90 + 'ms'; io.observe(el);
  });

  /* ---------- Повзунок «До / Після»: рухається лише лінія та маска (clip-path); обидва фото нерухомі ---------- */
  const box = $('#ba-box');
  let pos = 50, dragging = false, raf = 0;
  const paint = () => {
    raf = 0;
    box.style.setProperty('--p', pos.toFixed(2) + '%'); // керує і маскою «До», і лінією
    box.setAttribute('aria-valuenow', Math.round(pos));
  };
  const setBA = v => { pos = Math.max(0, Math.min(100, v)); if (!raf) raf = requestAnimationFrame(paint); };
  const fromEvent = e => {
    const b = box.getBoundingClientRect();
    setBA((e.clientX - b.left) / b.width * 100);
  };
  box.addEventListener('pointerdown', e => { dragging = true; box.setPointerCapture(e.pointerId); fromEvent(e); });
  box.addEventListener('pointermove', e => { if (dragging) fromEvent(e); });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(t => box.addEventListener(t, () => { dragging = false; }));
  box.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') { setBA(pos - 5); e.preventDefault(); }
    if (e.key === 'ArrowRight') { setBA(pos + 5); e.preventDefault(); }
  });
  const animateBA = to => {
    const from = pos, t0 = performance.now(), d = 700;
    const step = t => {
      const k = Math.min((t - t0) / d, 1), e = 1 - Math.pow(1 - k, 3);
      setBA(from + (to - from) * e);
      if (k < 1) requestAnimationFrame(step);
    };
    reduce ? setBA(to) : requestAnimationFrame(step);
  };
  $('#ba-before').addEventListener('click', () => animateBA(100));
  $('#ba-after').addEventListener('click', () => animateBA(0));
  setBA(50);

  /* ---------- Мобільне меню ---------- */
  const burger = $('#burger'), nav = $('#nav');
  const toggleNav = open => {
    nav.classList.toggle('open', open);
    burger.setAttribute('aria-expanded', open);
  };
  burger.addEventListener('click', () => toggleNav(!nav.classList.contains('open')));
  $$('a', nav).forEach(a => a.addEventListener('click', () => toggleNav(false)));

  /* ---------- Модальне вікно запису ---------- */
  const modal = $('#modal'), form = $('#m-form'), done = $('#m-done');
  const sel = $('#m-svc'), err = $('#m-err');
  sel.innerHTML = SERVICES.map(s => `<option value="${s.id}">${s.name} — ${s.price}</option>`).join('');
  let lastFocus = null;

  const openModal = id => {
    lastFocus = document.activeElement;
    if (id) sel.value = id;
    form.hidden = false; done.hidden = true; err.textContent = '';
    modal.hidden = false; modal.classList.remove('out');
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('#m-name').focus(), 350);
  };
  const closeModal = () => {
    modal.classList.add('out');
    setTimeout(() => { modal.hidden = true; document.body.style.overflow = ''; lastFocus && lastFocus.focus(); }, reduce ? 0 : 380);
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-book]');
    if (b) { toggleNav(false); openModal(b.dataset.book || null); }
  });
  $('#m-close').addEventListener('click', closeModal);
  $('#m-ok').addEventListener('click', closeModal);
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && !modal.hidden) closeModal(); });

  form.addEventListener('submit', e => {
    e.preventDefault();
    const name = $('#m-name').value.trim(), tel = $('#m-tel').value;
    if (name.length < 2) return void (err.textContent = 'Напишіть, будь ласка, ваше ім’я.');
    if (tel.replace(/\D/g, '').length < 9) return void (err.textContent = 'Перевірте номер телефону.');
    err.textContent = '';
    const s = SERVICES.find(x => x.id === sel.value);
    const time = $('#m-time').value.trim();
    // Тут можна підключити відправлення форми на сервер / Telegram-бота / CRM.
    $('#m-msg').innerHTML = `${name}, ми зателефонуємо на ${tel}, щоб підтвердити запис:<br><b>${s.name}</b>${time ? ', ' + time : ''}.`;
    form.hidden = true; done.hidden = false;
  });

  renderServices('men');
})();
