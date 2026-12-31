/* card.js - part of the sketch: the name of the boss, set the way it moves. Driven by the clock of the run, not by CSS, so that it stops with the pause. */
(function () {
'use strict';
let el = null, nm = null, ht = null, ln = null, was = null;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), ease = (k) => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, out = (k) => 1 - Math.pow(1 - clamp(k, 0, 1), 3);
function make() {
  el = document.createElement('div'); el.id = 'bossCard'; el.style.cssText = 'position:absolute;left:0;right:0;z-index:39;pointer-events:none;text-align:center;opacity:0;padding:0 18px;';
  nm = document.createElement('div'); nm.style.cssText = "font:800 34px/1.05 Saira,'Segoe UI',Arial,sans-serif;letter-spacing:.06em;text-transform:uppercase;color:#fff;transform-origin:50% 50%;";
  ln = document.createElement('div'); ln.style.cssText = 'height:3px;width:200px;margin:7px auto 8px;border-radius:2px;transform-origin:50% 50%;';
  ht = document.createElement('div'); ht.style.cssText = "font:600 14px/1.3 Saira,'Segoe UI',Arial,sans-serif;letter-spacing:.02em;color:#e8eef8;text-shadow:0 1px 3px #000,0 0 10px rgba(0,0,0,.8);";
  el.appendChild(nm); el.appendChild(ln); el.appendChild(ht); (document.getElementById('toast').parentNode || document.body).appendChild(el);
}
// how the name comes: s = the boss on stage (k: seconds in view, a: the side it came from)
const COME = {
  f_ram(k, s) { const u = out(k / 0.20), o = k > 0.20 && k < 0.42 ? Math.sin(Math.PI * (k - 0.20) / 0.22) * -10 : 0, d = Math.cos(s.a) >= 0 ? 1 : -1; return ['translateX(' + (d * (260 * (1 - u) + o)).toFixed(1) + 'px) skewX(' + (-12 * d) + 'deg)', u, out((k - 0.16) / 0.25)]; },
  f_eye(k) { const u = ease((k - 0.15) / 0.55); return ['scaleY(' + Math.max(0.02, u).toFixed(3) + ')', k > 0.15 ? 1 : 0, u]; },
  u_colossus(k) { const u = out((k - 0.75) / 0.16); return ['scale(' + (1.7 - 0.7 * u).toFixed(3) + ')', u, out((k - 0.86) / 0.3)]; },
};
Stage.show = function () {
  if (!el) make(); const s = Stage._L.find((q) => q.seen && q.k < 3.1); if (!s) { if (was) { el.style.opacity = 0; was = null; } return; }
  if (was !== s) { was = s; nm.textContent = s.name; ht.textContent = s.hint || ''; nm.style.textShadow = '0 2px 0 rgba(0,0,0,.75),0 0 16px ' + s.d.c + ',0 0 4px rgba(0,0,0,.9)'; ln.style.background = s.d.c; const low = s.ey > innerHeight * 0.62; el.style.top = low ? '17%' : 'auto'; el.style.bottom = low ? 'auto' : '19%'; }
  const c = COME[s.key](s.k, s), off = 1 - ease((s.k - 2.6) / 0.45); el.style.opacity = off.toFixed(3); nm.style.transform = c[0]; nm.style.opacity = c[1].toFixed(3); ln.style.transform = 'scaleX(' + c[2].toFixed(3) + ')'; ht.style.opacity = ease((s.k - 0.45 - (s.key === 'u_colossus' ? 0.5 : 0)) / 0.3).toFixed(3);
};
})();
