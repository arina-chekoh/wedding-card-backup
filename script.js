(() => {
  const $ = (s) => document.querySelector(s);
  const body = document.body;
  const env = $('#env');
  const seal = $('#seal');
  const cardInner = $('#cardInner');
  const cardFinal = $('#cardFinal');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const wait = (ms) => new Promise((r) => setTimeout(r, reduce ? 0 : ms));

  // ---------- Opening sequence ----------
  let opening = false;
  async function openCard() {
    if (opening) return;
    opening = true;
    startMusic();
    body.classList.add('is-opening');

    env.classList.add('s-seal');           // seal pops
    await wait(380);
    env.classList.add('s-flap');           // flap swings open
    await wait(650);
    env.classList.add('s-rise');           // card slides up
    await wait(1050);

    // FLIP: fly the card from the envelope to its final spot
    const from = cardInner.getBoundingClientRect();
    body.classList.add('is-open');         // lays out final spot (env hidden)
    const to = cardFinal.getBoundingClientRect();
    body.classList.remove('is-open');

    const fly = cardInner.cloneNode();
    fly.className = 'flying';
    Object.assign(fly.style, { left: to.left + 'px', top: to.top + 'px', width: to.width + 'px', height: to.height + 'px' });
    document.body.appendChild(fly);
    cardInner.style.visibility = 'hidden';
    env.classList.add('s-gone');

    const dx = from.left - to.left, dy = from.top - to.top, s = from.width / to.width;
    const anim = fly.animate(
      [
        { transform: `translate(${dx}px, ${dy}px) scale(${s})`, transformOrigin: '0 0' },
        { transform: `translate(${dx * 0.4}px, ${dy * 0.4 - 30}px) scale(${(s + 1) / 2}) rotate(-2deg)`, transformOrigin: '0 0', offset: 0.5 },
        { transform: 'none', transformOrigin: '0 0' },
      ],
      { duration: reduce ? 1 : 1100, easing: 'cubic-bezier(.22,.8,.24,1)', fill: 'forwards' }
    );
    burstPetals();
    await anim.finished;

    body.classList.add('is-open');
    body.classList.remove('is-closed', 'is-opening');
    fly.remove();
    observeReveals();
  }
  seal.addEventListener('click', openCard);
  env.addEventListener('click', (e) => { if (e.target !== seal) openCard(); });

  // Replay
  $('#replay').addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: 'instant' });
    body.classList.remove('is-open');
    body.classList.add('is-closed');
    env.className = 'env';
    cardInner.style.visibility = '';
    document.querySelectorAll('.reveal').forEach((el) => el.classList.remove('in'));
    opening = false;
  });

  // ---------- Petals ----------
  const petals = $('#petals');
  const colors = ['#e8b9b5', '#f1cfc9', '#f6e1dc', '#d9a7a1', '#cfd9c8'];
  function burstPetals(n = 26) {
    if (reduce) return;
    for (let i = 0; i < n; i++) {
      const p = document.createElement('i');
      p.className = 'petal';
      const size = 8 + Math.random() * 10;
      p.style.left = Math.random() * 100 + 'vw';
      p.style.width = size + 'px';
      p.style.height = size * 0.8 + 'px';
      p.style.background = colors[(Math.random() * colors.length) | 0];
      p.style.setProperty('--dx', (Math.random() * 160 - 80) + 'px');
      p.style.setProperty('--r', (Math.random() * 720 - 360) + 'deg');
      p.style.animationDuration = 4 + Math.random() * 4 + 's';
      p.style.animationDelay = Math.random() * 1.6 + 's';
      p.addEventListener('animationend', () => p.remove());
      petals.appendChild(p);
    }
  }

  // ---------- Reveal on scroll ----------
  let io;
  function observeReveals() {
    io ??= new IntersectionObserver(
      (entries) => entries.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
      }),
      { threshold: 0.15, rootMargin: '0px 0px -6% 0px' }
    );
    document.querySelectorAll('.reveal:not(.in)').forEach((el) => io.observe(el));
  }

  // ---------- Countdown ----------
  const EVENT_START = new Date('2027-01-09T10:00:00+07:00');
  const EVENT_END = new Date('2027-01-09T17:00:00+07:00');
  const cd = $('#countdown');
  const cells = Object.fromEntries([...cd.querySelectorAll('b')].map((b) => [b.dataset.k, b]));
  function tick() {
    let ms = EVENT_START - Date.now();
    if (ms <= 0) {
      cd.innerHTML = Date.now() < EVENT_END
        ? '<p style="grid-column:1/-1">วันนี้คือวันงาน 🤍</p>'
        : '<p style="grid-column:1/-1">ขอบคุณทุกท่านที่มาร่วมงาน 🤍</p>';
      return;
    }
    const s = Math.floor(ms / 1000);
    cells.d.textContent = Math.floor(s / 86400);
    cells.h.textContent = String(Math.floor((s % 86400) / 3600)).padStart(2, '0');
    cells.m.textContent = String(Math.floor((s % 3600) / 60)).padStart(2, '0');
    cells.s.textContent = String(s % 60).padStart(2, '0');
    setTimeout(tick, 1000);
  }
  tick();

  // ---------- Song (YouTube: Tulus - Teh Hijau, vocals only) ----------
  const VIDEO_ID = 'tLCTA0MPfaQ';
  const START_AT = 4; // skip the quiet intro
  const musicBtn = $('#music');
  let player, ready = false, wantPlay = false, playing = false;

  window.onYouTubeIframeAPIReady = () => {
    player = new YT.Player('ytPlayer', {
      videoId: VIDEO_ID,
      playerVars: { start: START_AT, controls: 0, disablekb: 1, playsinline: 1, rel: 0 },
      events: {
        onReady: () => { ready = true; player.setVolume(35); if (wantPlay) player.playVideo(); },
        onStateChange: (e) => {
          if (e.data === YT.PlayerState.PLAYING) setPlaying(true);
          if (e.data === YT.PlayerState.PAUSED) setPlaying(false);
          if (e.data === YT.PlayerState.ENDED) { player.seekTo(START_AT, true); player.playVideo(); } // loop
        },
      },
    });
  };

  const turntable = $('#turntable');
  function setPlaying(on) {
    playing = on;
    [musicBtn, turntable].forEach((b) => {
      b.setAttribute('aria-pressed', String(on));
      b.setAttribute('aria-label', on ? 'หยุดเพลง / Pause music' : 'เล่นเพลง / Play music');
    });
    $('#trackHint').textContent = on ? 'กำลังเล่น แตะเพื่อหยุด' : 'แตะแผ่นเสียงเพื่อเล่น';
  }

  function startMusic() {
    musicBtn.classList.add('show');
    wantPlay = true;
    if (ready && !playing) player.playVideo();
  }

  function toggleMusic() {
    if (!ready) { wantPlay = !wantPlay; return; } // starts by itself once YouTube is ready
    if (playing) { wantPlay = false; player.pauseVideo(); }
    else { wantPlay = true; player.playVideo(); }
  }
  musicBtn.addEventListener('click', toggleMusic);
  turntable.addEventListener('click', toggleMusic);

  // ---------- Wishes → word cloud ----------
  const API = '/api/reactions';
  const form = $('#wishForm');
  const input = $('#wishText');
  const sendBtn = $('#wishSend');
  const msg = $('#wishMsg');
  const emojiBtns = [...form.querySelectorAll('.emoji[data-emoji]')];
  const SENT_KEY = 'nadiyah-ildaris-wish';
  let chosenEmoji = null;
  const store = { // private-mode browsers can refuse localStorage
    get: (k) => { try { return localStorage.getItem(k); } catch { return null; } },
    set: (k, v) => { try { localStorage.setItem(k, v); } catch { /* not remembered, still sent */ } },
  };
  let cid = store.get('nadiyah-ildaris-device');
  if (!cid) { cid = Math.random().toString(36).slice(2) + Date.now().toString(36); store.set('nadiyah-ildaris-device', cid); }
  const post = (body) => fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, cid }) });

  function choose(e) {
    chosenEmoji = e;
    form.querySelectorAll('.emoji[data-emoji]').forEach((x) => x.setAttribute('aria-checked', String(x.dataset.emoji === e)));
  }
  const wireEmoji = (b) => b.addEventListener('click', () => choose(chosenEmoji === b.dataset.emoji ? null : b.dataset.emoji));
  emojiBtns.forEach(wireEmoji);

  // Guest's own emoji: one extra slot in the row, reused if they change their mind
  let ownBtn = null;
  $('#emojiAdd').addEventListener('click', () => pickEmoji((e) => {
    if (!emojiBtns.some((b) => b.dataset.emoji === e)) {
      if (!ownBtn) {
        ownBtn = document.createElement('button');
        ownBtn.type = 'button'; ownBtn.className = 'emoji';
        ownBtn.setAttribute('role', 'radio');
        wireEmoji(ownBtn);
        $('#emojiAdd').before(ownBtn);
      }
      ownBtn.dataset.emoji = ownBtn.textContent = e;
    }
    choose(e);
  }));

  const picker = $('#picker'), pickerInput = $('#pickerInput'), pickerMsg = $('#pickerMsg');
  const MORE = ['🥰', '😍', '🥹', '😭', '😊', '🫶', '💖', '💕', '💍', '💐', '🌹', '🌷', '🕌', '🌙', '⭐', '🕊️', '🦋', '🐪', '🎂', '🍰', '🎊', '👏', '🙌', '👍'];
  const ONE_EMOJI = /\p{RI}{2}|\p{Extended_Pictographic}[️\p{EMod}]?(?:‍\p{Extended_Pictographic}[️\p{EMod}]?)*/u;
  let onPick = null;
  function pickEmoji(cb) {
    onPick = cb;
    pickerInput.value = ''; pickerMsg.textContent = '';
    picker.showModal();
  }
  function picked(e) { picker.close(); onPick?.(e); }
  MORE.forEach((e) => {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = e;
    b.addEventListener('click', () => picked(e));
    $('#pickerGrid').appendChild(b);
  });
  pickerInput.addEventListener('input', () => {
    const e = pickerInput.value.match(ONE_EMOJI)?.[0];
    if (e && !/^[©®™🖕]/u.test(e)) { picked(e); return; }
    pickerMsg.textContent = pickerInput.value ? 'ใช้ได้เฉพาะอีโมจินะ' : '';
  });
  $('#pickerClose').addEventListener('click', () => picker.close());
  picker.addEventListener('click', (e) => { if (e.target === picker) picker.close(); }); // tap outside

  form.querySelectorAll('.wish-chip').forEach((h) => h.addEventListener('click', () => { input.value = h.textContent; input.focus(); }));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text && !chosenEmoji) { msg.textContent = 'เลือกอีโมจิหรือพิมพ์คำอวยพรก่อนนะ'; return; }
    sendBtn.disabled = true; msg.textContent = 'กำลังส่ง…';
    try {
      const res = await post({ text, emoji: chosenEmoji });
      if (res.status === 429) throw new Error('ส่งเร็วไปนิด ลองใหม่อีกครั้งในไม่กี่วินาที');
      if (!res.ok) throw new Error('ส่งไม่สำเร็จ ลองใหม่อีกครั้งนะ');
      const data = await res.json();
      const sentEmoji = chosenEmoji;
      if (text) store.set(SENT_KEY, text);
      msg.textContent = '';
      input.value = ''; choose(null);
      input.blur();
      openWall();
      receive(data, true);
      arrive(text || sentEmoji, sentEmoji);
    } catch (err) {
      msg.textContent = err.message.startsWith('ส่ง') ? err.message : 'ส่งไม่สำเร็จ ลองใหม่อีกครั้งนะ';
    } finally {
      sendBtn.disabled = false;
    }
  });

  // ---------- Long letter, emailed to the bride ----------
  const letterForm = $('#letterForm'), letterText = $('#letterText'), letterName = $('#letterName');
  const letterSend = $('#letterSend'), letterMsg = $('#letterMsg'), letterDone = $('#letterDone');
  const DRAFT_KEY = 'nadiyah-ildaris-letter-draft';
  const modeBtns = [...document.querySelectorAll('.mode button')];

  function setMode(mode) {
    modeBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.mode === mode)));
    form.hidden = mode !== 'short';
    letterForm.hidden = mode !== 'long';
    letterDone.hidden = true;
  }
  modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

  // Show only what the server can actually deliver: the wall needs a store, letters need email
  (async () => {
    const get = (url) => fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [wishesData, letters] = await Promise.all([get(API), get('/api/letters')]);
    const short = !!wishesData?.emojis, long = !!letters?.ready;
    $('#wishes').hidden = $('#wishesDivider').hidden = !(short || long);
    document.querySelector('.mode').hidden = !(short && long);
    $('#openWall').hidden = !short;
    setMode(short ? 'short' : 'long');
    if (!short && location.hash === '#wall') { history.replaceState(null, '', location.pathname); syncWall(); }
  })();

  const countLetter = () => { $('#letterCount').textContent = `${letterText.value.length} / 2000`; };
  letterText.value = store.get(DRAFT_KEY) || ''; // a long letter should survive a closed tab
  countLetter();
  letterText.addEventListener('input', () => { countLetter(); letterMsg.textContent = ''; store.set(DRAFT_KEY, letterText.value); });

  letterForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = letterText.value.trim();
    if (!text) { letterMsg.textContent = 'เขียนอะไรสักหน่อยก่อนนะ'; letterText.focus(); return; }
    letterSend.disabled = true;
    letterMsg.textContent = '';
    document.activeElement.blur();
    const sending = fetch('/api/letters', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, name: letterName.value.trim(), cid }),
      signal: AbortSignal.timeout?.(40000), // never leave the guest waiting forever
    }).then(async (r) => ({ ok: r.ok, status: r.status, data: await r.json() })).catch(() => ({ ok: false }));
    try {
      if (reduce) letterMsg.textContent = 'กำลังส่ง…';
      await foldLetter(text);
      hoverPlane(); // email can take a few seconds, so keep it gliding meanwhile
      const res = await sending; // the plane only leaves once the letter is safely in
      letterMsg.textContent = '';
      if (!res.ok) {
        letterMsg.textContent = res.status === 429 ? 'ส่งเร็วไปนิด รอสัก 10 วินาทีแล้วลองใหม่นะ' : 'ส่งไม่สำเร็จ จดหมายยังอยู่ครบ ลองใหม่อีกครั้งนะ';
        return;
      }
      await flyPlane();
      letterText.value = ''; store.set(DRAFT_KEY, ''); countLetter();
      $('#letterDoneTitle').textContent = res.data.emailed ? 'ส่งถึงเจ้าสาวแล้ว' : 'เก็บจดหมายไว้ให้เจ้าสาวแล้ว';
      $('#letterDoneText').textContent = res.data.emailed ? 'จดหมายของคุณไปถึงอีเมลเจ้าสาวเรียบร้อย' : 'ตอนนี้ยังไม่ได้ส่งเข้าอีเมล';
      letterForm.hidden = true;
      letterDone.hidden = false;
      letterDone.focus({ preventScroll: true });
      letterDone.scrollIntoView({ block: 'center' });
    } finally {
      foldStage.hidden = true;
      foldStage.classList.remove('waiting');
      letterSend.disabled = false;
    }
  });
  $('#letterAgain').addEventListener('click', () => { setMode('long'); letterText.focus(); });

  const foldStage = $('#foldStage'), sheet = $('#sheet'), flyer = $('#flyer');
  const play = (el, frames, duration, easing = 'cubic-bezier(.6,0,.3,1)') =>
    el.animate(frames, { duration, easing, fill: 'forwards' }).finished;

  async function foldLetter(text) {
    if (reduce) return;
    foldStage.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    sheet.className = 'sheet';
    sheet.querySelectorAll('p').forEach((p) => { p.textContent = text; });
    foldStage.hidden = false;
    const q = (s) => sheet.querySelector(s);
    const turn = (axis, deg) => [{ transform: `rotate3d(${axis}, 0deg)` }, { transform: `rotate3d(${axis}, ${deg}deg)` }];
    const size = Math.min(1.5, (innerWidth * 0.8) / 200);
    await play(sheet, [{ transform: `translateY(60px) scale(${size * 0.9})`, opacity: 0 }, { transform: `rotateX(18deg) scale(${size})`, opacity: 1 }], 450);
    sheet.classList.add('folding');
    await Promise.all([play(q('.cl'), turn('-1, 1, 0', 179), 620), play(q('.cr'), turn('1, 1, 0', -179), 620)]);
    sheet.classList.add('cornered'); // same picture, re-cut along the next crease
    await Promise.all([play(q('.sl'), turn('-100, 241, 0', 178), 620), play(q('.sr'), turn('100, 241, 0', -178), 620)]);
    await Promise.all([
      play(sheet, [{ transform: `rotateX(18deg) scale(${size})`, opacity: 1 }, { transform: `rotateZ(48deg) scale(${size * 0.5})`, opacity: 0 }], 420),
      play(flyer, [{ transform: 'rotate(-30deg) scale(1.15)', opacity: 0 }, { transform: 'none', opacity: 1 }], 420),
    ]);
  }

  function hoverPlane() {
    if (reduce) return;
    foldStage.classList.add('waiting');
    flyer.animate([
      { transform: 'none' },
      { transform: 'translate(14px, -20px) rotate(-5deg)' },
      { transform: 'translate(0, -6px) rotate(2deg)' },
      { transform: 'translate(-14px, -22px) rotate(5deg)' },
      { transform: 'none' },
    ].map((f) => ({ ...f, opacity: 1, easing: 'ease-in-out' })), { duration: 3600, iterations: Infinity });
  }

  async function flyPlane() {
    if (reduce) return;
    const w = innerWidth, h = innerHeight;
    const from = getComputedStyle(flyer).transform; // leave from wherever it is gliding
    foldStage.classList.remove('waiting');
    burstPetals(14);
    await play(flyer, [
      { transform: from, opacity: 1 },
      { transform: 'translate(-34px, 30px) rotate(8deg) scale(1.02)', opacity: 1, offset: 0.2 }, // pulled back, then thrown
      { transform: `translate(${w * 0.16}px, ${h * -0.16}px) rotate(-6deg) scale(.8)`, opacity: 1, offset: 0.55 },
      { transform: `translate(${w * 0.5 + 160}px, ${h * -0.5 - 160}px) rotate(6deg) scale(.35)`, opacity: 1 },
    ], 1500, 'cubic-bezier(.5,0,.5,1)');
  }

  // ---------- Wishes wall (its own view at /#wall, so the song keeps playing) ----------
  const wall = $('#wallView');
  const cloud = $('#cloud');
  const floaters = $('#floaters');
  const hero = $('#wallHero');
  const EMOJIS = emojiBtns.map((b) => b.dataset.emoji);
  const COLORS = ['#a65c66', '#6e4c3b', '#5f7556', '#4f6f96', '#b0606c', '#8a5a44'];
  const words = new Map();      // text -> its <span>, kept so words glide when the cloud changes
  const seen = {}, queued = {}; // emoji counts on screen / taps not sent yet
  let wishes = {}, lastKey = '', pollT, loaded = false, coloured = 0;

  const measure = document.createElement('span');
  measure.className = 'measure';
  cloud.appendChild(measure);

  const taps = {}; // emoji -> its button on the wall; guests' own emoji join as they appear
  function tapFor(e) {
    if (taps[e]) return taps[e];
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'tap';
    b.setAttribute('aria-label', 'ส่ง ' + e);
    b.append(e, document.createElement('small'));
    b.addEventListener('click', () => {
      setCount(e, (seen[e] || 0) + 1);
      floatEmoji(e, b.getBoundingClientRect());
      if (!queued[e]) setTimeout(() => flush(e), 600); // one request per burst of taps
      queued[e] = (queued[e] || 0) + 1;
    });
    $('#tapRow').appendChild(b);
    return (taps[e] = b);
  }
  function setCount(e, n) { seen[e] = n; tapFor(e).lastChild.textContent = n; }
  EMOJIS.forEach((e) => setCount(e, 0));
  $('#wallAdd').addEventListener('click', () => pickEmoji((e) => {
    const b = tapFor(e);
    $('#tapRow').scrollLeft = b.offsetLeft - $('#tapRow').offsetLeft - 100;
    b.click();
  }));

  function flush(e) {
    const n = Math.min(queued[e], 20);
    queued[e] -= n;
    if (queued[e]) setTimeout(() => flush(e), 600);
    post({ emoji: e, n }).catch(() => {});
  }

  function floatEmoji(e, from) {
    if (reduce || floaters.childElementCount > 60) return;
    const i = document.createElement('i');
    i.textContent = e;
    i.style.left = (from ? from.left + from.width / 4 : innerWidth * (0.08 + Math.random() * 0.84)) + 'px';
    i.style.top = (from ? from.top - 10 : innerHeight * 0.86) + 'px';
    i.style.setProperty('--s', 1.4 + Math.random() * 1.3 + 'rem');
    i.style.setProperty('--x', Math.random() * 90 - 45 + 'px');
    i.style.setProperty('--d', 2.6 + Math.random() * 1.6 + 's');
    i.addEventListener('animationend', () => i.remove());
    floaters.appendChild(i);
  }

  let lastTotal = 0;
  function receive(data, quiet) {
    lastTotal = data.total;
    Object.entries(data.emojis).forEach(([e, n]) => {
      const fresh = loaded && !quiet ? Math.min(n - (seen[e] || 0), 8) : 0;
      for (let i = 0; i < fresh; i++) setTimeout(() => floatEmoji(e), i * 160);
      setCount(e, Math.max(n, seen[e] || 0));
    });
    loaded = true;
    $('#wallCount').textContent = `${data.total} คำอวยพรจากทุกคน`;
    wishes = data.wishes;
    layoutCloud();
  }

  // Biggest words first, each at the free spot nearest the centre. Shrinks until all fit.
  function layoutCloud(force) {
    const W = cloud.clientWidth, H = cloud.clientHeight;
    const list = Object.entries(wishes).slice(0, W < 560 ? 60 : 120);
    const key = JSON.stringify(list);
    if (!W || !H || (key === lastKey && !force)) return;
    lastKey = key;
    $('#cloudEmpty').hidden = list.length > 0;
    const counts = list.map(([, n]) => n);
    const max = Math.max(...counts), min = Math.min(...counts);
    const sizes = list.map(([text, n]) => {
      const k = max === min ? 0.6 : Math.sqrt((n - min) / (max - min));
      measure.textContent = text;
      measure.style.fontSize = '100px';
      return { text, n, rel: 0.42 + k * 0.58, w: measure.offsetWidth / 100, h: measure.offsetHeight / 100 };
    });
    // Keep the words in a calm area around the centre, with room to breathe between them
    const aw = Math.min(W * 0.94, 900), ah = Math.min(H * 0.86, 560);
    const x0 = (W - aw) / 2, y0 = (H - ah) / 2;
    const gapX = W < 560 ? 16 : 30, gapY = W < 560 ? 10 : 14;
    let best = [];
    for (let base = Math.min(W * 0.095, H * 0.12, 60); base > 12; base *= 0.9) {
      const placed = [];
      for (const s of sizes) {
        const f = Math.max(11, Math.min(base * s.rel, (aw * 0.8) / s.w));
        const w = s.w * f + gapX, h = s.h * f + gapY;
        for (let t = 0; t < 900; t++) {
          const a = t * 2.4, r = 0.52 * Math.sqrt(t / 900);
          const x = W / 2 + aw * r * Math.cos(a) - w / 2, y = H / 2 + ah * r * Math.sin(a) - h / 2;
          if (x < x0 || y < y0 || x + w > x0 + aw || y + h > y0 + ah) continue;
          if (placed.some((p) => x < p.x + p.w && x + w > p.x && y < p.y + p.h && y + h > p.y)) continue;
          placed.push({ text: s.text, n: s.n, f, x, y, w, h });
          break;
        }
      }
      if (placed.length > best.length) best = placed;
      if (placed.length === sizes.length) break;
    }

    const mine = (store.get(SENT_KEY) || '').toLowerCase();
    const keep = new Set(best.map((p) => p.text));
    words.forEach((el, text) => { if (!keep.has(text)) { el.remove(); words.delete(text); } });
    best.forEach((p, i) => {
      let el = words.get(p.text);
      const at = `translate(${p.x + gapX / 2}px, ${p.y + gapY / 2}px)`;
      if (!el) {
        el = document.createElement('span');
        el.textContent = p.text;
        // colour belongs to the word, so it doesn't change as the ranking moves
        el.style.color = COLORS[coloured++ % COLORS.length];
        el.style.fontSize = p.f * 0.4 + 'px';
        el.style.transform = `translate(${W / 2}px, ${H / 2}px)`;
        cloud.appendChild(el);
        words.set(p.text, el);
        el.offsetWidth; // commit the start state so it can animate from it
        setTimeout(() => el.classList.add('in'), reduce ? 0 : i * 35);
      }
      el.title = `${p.text} · ${p.n} คน`;
      el.classList.toggle('mine', p.text.toLowerCase() === mine);
      el.style.fontSize = p.f + 'px';
      el.style.transform = at;
    });
  }

  function arrive(text, emoji) {
    burstPetals(18);
    if (emoji) for (let i = 0; i < 12; i++) setTimeout(() => floatEmoji(emoji), 500 + i * 110);
    if (reduce) return;
    hero.textContent = text;
    hero.classList.remove('go');
    hero.offsetWidth;
    hero.classList.add('go');
    wall.classList.add('receiving');
    setTimeout(() => wall.classList.remove('receiving'), 1300);
  }
  hero.addEventListener('animationend', () => hero.classList.remove('go'));

  async function poll() {
    clearTimeout(pollT);
    if (wall.hidden) return;
    if (!document.hidden) {
      try {
        const r = await fetch(API, { cache: 'no-store' });
        if (!r.ok) throw 0;
        const data = await r.json();
        if (data.total >= lastTotal) receive(data); // a shared copy can be 2 s behind your own wish
      } catch {
        $('#wallCount').textContent = 'เชื่อมต่อไม่ได้ กำลังลองใหม่…';
      }
    }
    clearTimeout(pollT);
    if (!wall.hidden) pollT = setTimeout(poll, 2000);
  }

  function showWall(on) {
    if (wall.hidden === !on) return;
    wall.hidden = !on;
    body.classList.toggle('on-wall', on);
    document.querySelectorAll('.hero, .details').forEach((el) => { el.inert = on; });
    if (on) {
      musicBtn.classList.add('show');
      $('#wallBack').focus({ preventScroll: true });
      poll();
    } else {
      clearTimeout(pollT);
      floaters.innerHTML = '';
      if (document.fullscreenElement) document.exitFullscreen();
    }
  }
  function openWall() {
    if (location.hash !== '#wall') history.pushState({ wall: true }, '', '#wall');
    showWall(true);
  }
  function closeWall() {
    // opened from the card: go back. Opened straight from a link: just drop the hash.
    if (history.state?.wall) history.back();
    else { history.replaceState(null, '', location.pathname + location.search); showWall(false); }
  }
  const syncWall = () => showWall(location.hash === '#wall');
  addEventListener('popstate', syncWall);
  addEventListener('hashchange', syncWall);

  $('#openWall').addEventListener('click', openWall);
  $('#wallBack').addEventListener('click', closeWall);
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !picker.open && !wall.hidden && !document.fullscreenElement) closeWall(); });
  $('#wallWrite').addEventListener('click', () => {
    if (!body.classList.contains('is-open')) { // came by direct link, envelope still closed
      opening = true;
      body.classList.remove('is-closed');
      body.classList.add('is-open');
      observeReveals();
      startMusic();
    }
    closeWall();
    setMode('short');
    setTimeout(() => {
      $('#wishes').scrollIntoView({ behavior: 'instant', block: 'center' });
      input.focus({ preventScroll: true });
    }, 80);
  });

  const full = $('#wallFull');
  full.hidden = !document.fullscreenEnabled;
  full.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen().catch(() => {});
  });

  new ResizeObserver(() => layoutCloud(true)).observe(cloud);
  document.fonts?.ready.then(() => layoutCloud(true));
  syncWall();

})();
