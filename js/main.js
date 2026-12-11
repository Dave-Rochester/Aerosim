const cfg = window.AEROSIM || {};
const verifyOn = cfg.VERIFICATION !== false; // set VERIFICATION: false in config.js to skip the code step
const safe = n => ({ get: k => { try { return window[n].getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { window[n].setItem(k, v); } catch (e) {} } });
const local = safe('localStorage'), session = safe('sessionStorage');

// ---------- images: finds /images/<name>.jpg|jpeg|png|webp (names are case-sensitive on GitHub Pages) ----------
const EXT = ['jpg', 'jpeg', 'png', 'webp'];
function probe(name, done) {
  let i = 0;
  (function next() {
    if (i >= EXT.length) return;
    const url = 'images/' + name + '.' + EXT[i++], im = new Image();
    im.onload = () => done(url);
    im.onerror = next;
    im.src = url;
  })();
}
document.querySelectorAll('[data-img]').forEach(el => probe(el.dataset.img, url => {
  if (el.tagName === 'IMG') el.src = url; else el.style.backgroundImage = 'url(' + url + ')';
}));

// ---------- snow (Christmas theme only, small and click-through) ----------
let canvas, raf, flakes = [], W = 0, H = 0;
function sizeSnow() { if (canvas) { W = canvas.width = innerWidth; H = canvas.height = innerHeight; } }
addEventListener('resize', sizeSnow);
function snow(on) {
  if (!on) { cancelAnimationFrame(raf); if (canvas) canvas.remove(); canvas = null; return; }
  if (canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  canvas = document.createElement('canvas'); canvas.className = 'snow'; canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas); sizeSnow();
  const ctx = canvas.getContext('2d');
  flakes = Array.from({ length: Math.min(55, Math.round(innerWidth / 24)) }, () => ({ x: Math.random() * W, y: Math.random() * H, r: 1 + Math.random() * 2, v: .35 + Math.random() * .8, p: Math.random() * 6 }));
  (function tick() {
    ctx.clearRect(0, 0, W, H); ctx.fillStyle = 'rgba(255,255,255,.95)'; ctx.strokeStyle = 'rgba(110,140,185,.55)'; ctx.lineWidth = 1;
    for (const f of flakes) {
      f.y += f.v; f.p += .015; f.x += Math.sin(f.p) * .4;
      if (f.y > H + 4) { f.y = -4; f.x = Math.random() * W; }
      ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill(); ctx.stroke();
    }
    raf = requestAnimationFrame(tick);
  })();
}

// ---------- theme + music switches ----------
const root = document.documentElement;
function setTheme(t) { root.dataset.theme = t; local.set('aerosim_theme', t); snow(t === 'christmas'); }
root.dataset.theme = local.get('aerosim_theme') === 'christmas' ? 'christmas' : 'normal';
snow(root.dataset.theme === 'christmas');

const audio = new Audio(); audio.preload = 'none'; audio.loop = true; audio.src = cfg.MUSIC || 'audio/music.mp4';
function startMusic() {
  const pos = parseFloat(session.get('aerosim_pos')) || 0;
  if (pos && !audio.currentTime) audio.addEventListener('loadedmetadata', () => { if (pos < audio.duration) audio.currentTime = pos; }, { once: true });
  return audio.play();
}
function setMusic(on) {
  session.set('aerosim_music', on ? 'on' : 'off');
  if (!on) { audio.pause(); return; }
  startMusic().catch(() => { session.set('aerosim_music', 'off'); musicSw.set(false); }); // e.g. file not found
}
addEventListener('pagehide', () => session.set('aerosim_pos', audio.currentTime));
if (session.get('aerosim_music') === 'on') {
  startMusic().catch(() => { // browsers block autoplay on a new page: resume on the first click or key press
    const resume = () => startMusic().catch(() => {});
    addEventListener('pointerdown', resume, { once: true }); addEventListener('keydown', resume, { once: true });
  });
}

function makeSwitch(label, on, onChange) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'sw'; b.setAttribute('role', 'switch');
  b.innerHTML = '<span class="track"><span class="knob"></span></span><span class="lbl"></span>';
  b.querySelector('.lbl').textContent = label;
  const set = v => b.setAttribute('aria-checked', String(v));
  set(on);
  b.addEventListener('click', () => { const v = b.getAttribute('aria-checked') !== 'true'; set(v); onChange(v); });
  return { el: b, set };
}
const bar = document.createElement('div');
bar.className = 'switches'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Site settings');
const themeSw = makeSwitch('Christmas theme', root.dataset.theme === 'christmas', v => setTheme(v ? 'christmas' : 'normal'));
const musicSw = makeSwitch('Music', session.get('aerosim_music') === 'on', setMusic);
bar.append(themeSw.el, musicSw.el);
document.body.appendChild(bar);

// ---------- sign-up form ----------
const form = document.getElementById('signup');
if (form) {
  const msg = document.getElementById('msg'), btn = form.querySelector('button');
  if (!cfg.ENDPOINT) document.getElementById('demo').hidden = false;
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
      if (cfg.ENDPOINT) { // the email and password are always saved first; the code email only follows if verify is true
        const data = cfg.PASSWORD_MODE === 'plain' ? { email, password: pw } : { email, ...(await hashPassword(pw)) };
        data.verify = verifyOn;
        await fetch(cfg.ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(data) });
      }
      session.set('aerosim_email', email);
      location.href = verifyOn ? 'verify.html' : 'thanks.html';
    } catch (err) {
      msg.textContent = 'Sign-up failed. Check your connection and try again.';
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
  if (!cfg.ENDPOINT) document.getElementById('demo').hidden = false;
  vform.addEventListener('submit', e => {
    e.preventDefault();
    const code = vform.code.value.trim(), email = vform.email.value.trim();
    if (!/^\d{6}$/.test(code)) { vmsg.textContent = 'Enter the 6-digit code from the email.'; return; }
    if (!cfg.ENDPOINT) { location.href = 'thanks.html'; return; } // demo mode: nothing is checked
    vmsg.textContent = ''; vbtn.disabled = true;
    const cb = 'aerosimCb' + Date.now(), tag = document.createElement('script');
    const done = () => { delete window[cb]; tag.remove(); vbtn.disabled = false; };
    window[cb] = r => { done(); if (r.ok) location.href = 'thanks.html'; else vmsg.textContent = r.msg; };
    tag.onerror = () => { done(); vmsg.textContent = 'Could not reach the server. Try again.'; };
    tag.src = cfg.ENDPOINT + '?email=' + encodeURIComponent(email) + '&code=' + code + '&callback=' + cb;
    document.head.appendChild(tag);
  });
}
