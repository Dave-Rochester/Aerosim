// Finds images in /images whatever the extension (jpg, jpeg, png, webp). Names are case-sensitive on GitHub Pages.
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

const form = document.getElementById('signup');
if (form) {
  const cfg = window.AEROSIM || {}, msg = document.getElementById('msg'), btn = form.querySelector('button');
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
      if (cfg.ENDPOINT) {
        const data = cfg.PASSWORD_MODE === 'plain' ? { email, password: pw } : { email, ...(await hashPassword(pw)) };
        await fetch(cfg.ENDPOINT, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(data) });
      }
      sessionStorage.setItem('aerosim_email', email);
      location.href = 'verify.html';
    } catch (err) {
      msg.textContent = 'Sign-up failed. Check your connection and try again.';
      btn.disabled = false; btn.textContent = 'Sign up';
    }
  });
}
const who = document.getElementById('who');
if (who) who.textContent = sessionStorage.getItem('aerosim_email') || 'the email you entered';
