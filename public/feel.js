// Slides screens the way they are opened, and gives a small tick on a tap. It only watches the screen and never touches records.
const $ = s => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion:reduce)');
const at = l => [...l].findIndex(x => x.hasAttribute('aria-current'));
function place() {
  const b = document.body, v = b.dataset.v, deep = b.classList.contains('deep'), order = v == 'bills' && deep && !$('#bills').classList.contains('shut');
  const step = order ? at($('#bSteps').children) : 0, tab = at($('#bTabs').children);
  return { v, tab, depth: deep ? 2 + step / 10 : v == 'bills' || v == 'daily' ? 0 : 1, key: [v, deep, order, step, tab].join() };
}
// the fixed button at the bottom must stay out: it would jump if anything around it moved
const PARTS = '.sky>*,.sheet>:not(.foot,form),.sheet>form>:not(.foot)';
let was;
function move() {
  const now = place(), old = was; was = now;
  if (!old?.v || old.v == 'login' || old.key == now.key) return;
  const way = Math.sign(now.depth - old.depth || now.tab - old.tab), from = { opacity: 0, transform: calm.matches ? 'none' : `translateX(${way * 28}px)` };
  for (const el of $('#' + now.v)?.querySelectorAll(PARTS) ?? []) if (el.offsetParent) el.animate([from, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.23,1,.32,1)' });
}
const eye = new MutationObserver(move);
eye.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-v'] });
for (const s of ['#bTabs', '#bSteps']) eye.observe($(s), { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
// Phone.tap is the Android app's own haptic; without it nothing is lost
addEventListener('click', e => { if (e.isTrusted && e.target.closest?.('.go,.main,.rdy,.pc,.less1,.less,.more,.pick button,#bDays button,nav a,[role=switch]')) window.Phone?.tap?.(); }, true);
