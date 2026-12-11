const cfg = window.AEROSIM || {};
const hasEndpoint = /^https:\/\/script\.google\.com\//.test(cfg.ENDPOINT || ''); // false while ENDPOINT is empty or still the placeholder
const verifyOn = cfg.VERIFICATION !== false; // set VERIFICATION: false in config.js to skip the code step
const safe = n => ({ get: k => { try { return window[n].getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { window[n].setItem(k, v); } catch (e) {} } });
const local = safe('localStorage'), session = safe('sessionStorage');

// ---------- images: looks in /images for <name> or <name without _thumb>, with common extensions in lower or upper case ----------
const EXT = ['jpg', 'jpeg', 'png', 'webp', 'avif', 'gif'].flatMap(e => [e, e.toUpperCase()]);
function probe(name, done) {
  const list = [name, name.replace(/_thumb$/, '')].flatMap(n => EXT.map(e => 'images/' + n + '.' + e));
  let i = 0;
  (function next() {
    if (i >= list.length) { console.warn('Aerosim: no image found for "' + name + '" in /images'); return; }
    const url = list[i++], im = new Image();
    im.onload = () => done(url);
    im.onerror = next;
    im.src = url;
  })();
}
document.querySelectorAll('[data-img]').forEach(el => probe(el.dataset.img, url => {
  if (el.tagName === 'IMG') el.src = url; else el.style.backgroundImage = 'url(' + url + ')';
}));

// ---------- snow (Christmas theme only): detailed flakes that start above the screen and fall in; click-through ----------
let canvas, raf, flakes = [], W = 0, H = 0, last = 0;
function sizeSnow() { if (canvas) { W = canvas.width = innerWidth; H = canvas.height = innerHeight; } }
addEventListener('resize', sizeSnow);
function newFlake(first) {
  const big = Math.random() < .3, r = big ? 3.5 + Math.random() * 3 : 1.2 + Math.random() * 1.1;
  return { x: Math.random() * W, y: -r * 2 - Math.random() * H * (first ? .6 : .25), r, big, v: .3 + r * .13, p: Math.random() * 6, a: Math.random() * 6.283, w: (Math.random() - .5) * .02, o: big ? .8 + Math.random() * .2 : .55 + Math.random() * .35 };
}
function drawFlake(ctx, f) {
  ctx.globalAlpha = f.o;
  if (!f.big) { // small, soft flake
    ctx.fillStyle = '#fff'; ctx.strokeStyle = 'rgba(110,140,185,.6)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill(); ctx.stroke(); return;
  }
  ctx.strokeStyle = 'rgba(115,155,210,1)'; ctx.lineWidth = 1.3; ctx.lineCap = 'round'; // six-armed crystal, slowly turning
  ctx.save(); ctx.translate(f.x, f.y); ctx.rotate(f.a); ctx.beginPath();
  for (let k = 0; k < 6; k++) {
    ctx.moveTo(0, 0); ctx.lineTo(0, -f.r);
    ctx.moveTo(0, -f.r * .5); ctx.lineTo(-f.r * .3, -f.r * .78);
    ctx.moveTo(0, -f.r * .5); ctx.lineTo(f.r * .3, -f.r * .78);
    ctx.rotate(1.0472);
  }
  ctx.stroke(); ctx.restore();
}
function snow(on) {
  if (!on) { cancelAnimationFrame(raf); if (canvas) canvas.remove(); canvas = null; return; }
  if (canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  canvas = document.createElement('canvas'); canvas.className = 'snow'; canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas); sizeSnow();
  const ctx = canvas.getContext('2d');
  flakes = Array.from({ length: Math.min(55, Math.round(innerWidth / 24)) }, () => newFlake(true));
  last = 0;
  (function tick(t) {
    const dt = last ? Math.min((t - last) / 16.7, 3) : 1; last = t;
    ctx.clearRect(0, 0, W, H);
    for (const f of flakes) {
      f.y += f.v * dt; f.p += .015 * dt; f.x += Math.sin(f.p) * .4 * dt; f.a += f.w * dt;
      if (f.y > H + 10) Object.assign(f, newFlake(false));
      drawFlake(ctx, f);
    }
    ctx.globalAlpha = 1;
    raf = requestAnimationFrame(tick);
  })(0);
}

// ---------- theme + music switches ----------
const root = document.documentElement;
function setTheme(t) { root.dataset.theme = t; local.set('aerosim_theme', t); snow(t === 'christmas'); }
root.dataset.theme = local.get('aerosim_theme') === 'normal' ? 'normal' : 'christmas'; // Christmas is the default
snow(root.dataset.theme === 'christmas');

// Tries the file named in config.js first, then common names in /audio, and says on the switch if none is found.
const SRC = [cfg.MUSIC, 'audio/music.mp3', 'audio/music.mp4', 'audio/music.m4a'].filter((u, i, l) => u && l.indexOf(u) === i);
let srcIdx = 0, wantMusic = false;
const audio = new Audio(); audio.preload = 'none'; audio.loop = true; audio.src = SRC[0];
audio.addEventListener('error', () => {
  if (srcIdx + 1 < SRC.length) { audio.src = SRC[++srcIdx]; if (wantMusic) audio.play().catch(() => {}); return; }
  session.set('aerosim_music', 'off'); wantMusic = false; musicSw.set(false); musicSw.label('Music (file not found)');
  console.warn('Aerosim: could not load the music. Tried: ' + SRC.join(', '));
});
function startMusic() {
  wantMusic = true;
  const pos = parseFloat(session.get('aerosim_pos')) || 0;
  if (pos && !audio.currentTime) audio.addEventListener('loadedmetadata', () => { if (pos < audio.duration) audio.currentTime = pos; }, { once: true });
  return audio.play();
}
function setMusic(on) {
  session.set('aerosim_music', on ? 'on' : 'off'); wantMusic = on;
  if (!on) { audio.pause(); return; }
  startMusic().catch(() => {}); // load failures are reported by the error listener above
}
addEventListener('pagehide', () => session.set('aerosim_pos', audio.currentTime));
if (session.get('aerosim_music') !== 'off') { // on by default; starts at once if allowed, otherwise on the first click, tap or key press
  startMusic().catch(err => {
    if (err.name !== 'NotAllowedError') return;
    const resume = e => { if (wantMusic && !(e.target.closest && e.target.closest('.switches'))) startMusic().catch(() => {}); };
    addEventListener('pointerdown', resume, { once: true }); addEventListener('keydown', resume, { once: true });
  });
}

function makeSwitch(label, on, onChange, current) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'sw'; b.setAttribute('role', 'switch');
  b.innerHTML = '<span class="track"><span class="knob"></span></span><span class="lbl"></span>';
  b.querySelector('.lbl').textContent = label;
  const set = v => b.setAttribute('aria-checked', String(v));
  set(on);
  b.addEventListener('click', () => { const v = current ? !current() : b.getAttribute('aria-checked') !== 'true'; set(v); onChange(v); });
  return { el: b, set, label: t => { b.querySelector('.lbl').textContent = t; } };
}
const bar = document.createElement('div');
bar.className = 'switches'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Site settings');
const themeSw = makeSwitch('Christmas theme', root.dataset.theme === 'christmas', v => setTheme(v ? 'christmas' : 'normal'));
const musicSw = makeSwitch('Music', session.get('aerosim_music') !== 'off', setMusic, () => !audio.paused);
bar.append(themeSw.el, musicSw.el);
document.body.appendChild(bar);

// ---------- scroll reveal: parts of the page ease in as they scroll into view ----------
if ('IntersectionObserver' in window && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
  const io = new IntersectionObserver((list, o) => list.forEach(en => { if (en.isIntersecting) { en.target.classList.add('in'); o.unobserve(en.target); } }), { threshold: .15 });
  document.querySelectorAll('main h2, main h3, main .copy p, main .btn, main .media').forEach(el => { el.classList.add('reveal'); io.observe(el); });
}

// ---------- sign-up form ----------
const form = document.getElementById('signup');
if (form) {
  const msg = document.getElementById('msg'), btn = form.querySelector('button');
  if (!hasEndpoint) document.getElementById('demo').hidden = false;
  if (cfg.PASSWORD_MODE === 'plain') document.getElementById('testnote').hidden = false;
  const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
  async function hashPassword(pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: 150000, hash: 'SHA-256' }, key, 256);
    return { salt: hex(salt), hash: hex(bits) };
  }
  form.addEventListener('submit', async e => {
    e.preventDefault();
    const email = form.email.value.trim(), pw = form.password.value;
    if (pw.length < 8) { msg.textContent = 'Use at least 8 characters for your password.'; return; }
    if (pw !== form.confirm.value) { msg.textContent = 'The passwords do not match. Re-enter them.'; return; }
    msg.textContent = ''; btn.disabled = true; btn.textContent = 'Signing up…';
    try {
      if (hasEndpoint) { // the email and password are always saved first; the code email only follows if verify is true
        const data = cfg.PASSWORD_MODE === 'plain' ? { email, password: pw } : { email, ...(await hashPassword(pw)) };
        data.verify = verifyOn;
        const res = await fetch(cfg.ENDPOINT, { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(data) });
        const out = (await res.text()).trim();
        if (out === 'bad email' || out === 'exists') {
          msg.textContent = out === 'exists' ? 'This email has already signed up.' : 'Enter a valid email address.';
          btn.disabled = false; btn.textContent = 'Sign up'; return;
        }
        if (out !== 'ok') throw new Error('Unexpected reply from the script: ' + out.slice(0, 300));
      }
      session.set('aerosim_email', email);
      location.href = verifyOn ? 'verify.html' : 'thanks.html';
    } catch (err) {
      console.error('Aerosim sign-up failed. Check ENDPOINT in config.js and that the Web app access is "Anyone".', err);
      msg.textContent = 'We could not complete your sign-up right now. Please try again later.';
      btn.disabled = false; btn.textContent = 'Sign up';
    }
  });
}

// ---------- verification page ----------
const vform = document.getElementById('verify');
if (vform) {
  if (!verifyOn) location.replace('thanks.html');
  const vmsg = document.getElementById('vmsg'), vbtn = vform.querySelector('button');
  vform.email.value = session.get('aerosim_email') || '';
  if (!hasEndpoint) document.getElementById('demo').hidden = false;
  vform.addEventListener('submit', e => {
    e.preventDefault();
    const code = vform.code.value.trim(), email = vform.email.value.trim();
    if (!/^\d{6}$/.test(code)) { vmsg.textContent = 'Enter the 6-digit code from the email.'; return; }
    if (!hasEndpoint) { location.href = 'thanks.html'; return; } // demo mode: nothing is checked
    vmsg.textContent = ''; vbtn.disabled = true;
    const cb = 'aerosimCb' + Date.now(), tag = document.createElement('script');
    const done = () => { delete window[cb]; tag.remove(); vbtn.disabled = false; };
    window[cb] = r => { done(); if (r.ok) location.href = 'thanks.html'; else vmsg.textContent = r.msg; };
    tag.onerror = () => { done(); vmsg.textContent = 'Could not reach the server. Try again.'; };
    tag.src = cfg.ENDPOINT + '?email=' + encodeURIComponent(email) + '&code=' + code + '&callback=' + cb;
    document.head.appendChild(tag);
  });
}

// ---------- scroll reveal: sections fade and slide in as they scroll into view ----------
document.documentElement.classList.add('js');
(function () {
  const items = [];
  document.querySelectorAll('.row').forEach(r => {
    const flip = r.classList.contains('flip'), c = r.querySelector('.copy'), m = r.querySelector('.media');
    if (c) items.push([c, flip ? 'from-right' : 'from-left', 0]);
    if (m) items.push([m, flip ? 'from-left' : 'from-right', .15]);
  });
  document.querySelectorAll('.wrap > h2, .card, .hero-copy').forEach(e => items.push([e, '', 0]));
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es, o) => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); o.unobserve(e.target); }
  }), { threshold: .15, rootMargin: '0px 0px -6% 0px' }) : null;
  items.forEach(([el, dir, delay]) => {
    el.classList.add('reveal'); if (dir) el.classList.add(dir);
    el.style.transitionDelay = delay + 's';
    if (io) io.observe(el); else el.classList.add('in');
  });
})();
document.documentElement.classList.add('js');
(function () {
  const items = [];
  document.querySelectorAll('.row').forEach(r => {
    const flip = r.classList.contains('flip'), c = r.querySelector('.copy'), m = r.querySelector('.media');
    if (c) items.push([c, flip ? 'from-right' : 'from-left', 0]);
    if (m) items.push([m, flip ? 'from-left' : 'from-right', .15]);
  });
  document.querySelectorAll('.wrap > h2, .card, .hero-copy').forEach(e => items.push([e, '', 0]));
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es, o) => es.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); o.unobserve(e.target); }
  }), { threshold: .15, rootMargin: '0px 0px -6% 0px' }) : null;
  items.forEach(([el, dir, delay]) => {
    el.classList.add('reveal'); if (dir) el.classList.add(dir);
    el.style.transitionDelay = delay + 's';
    if (io) io.observe(el); else el.classList.add('in');
  });
})();
