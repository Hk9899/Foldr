// Slides screens the way they are opened, and gives a small tick on a tap. It only watches the screen and never touches records.
const $ = s => document.querySelector(s), calm = matchMedia('(prefers-reduced-motion:reduce)');
const at = (l, k) => [...l].findIndex(x => x.hasAttribute(k) && x.getAttribute(k) != 'false');
function place() {
  const b = document.body, v = b.dataset.v, deep = b.classList.contains('deep'), order = v == 'bills' && deep && !$('#bills').classList.contains('shut');
  const step = order ? at($('#bSteps').children, 'aria-current') : 0, main = at(document.querySelectorAll('nav a'), 'aria-current'), tab = at($('#bTabs').children, 'aria-pressed');
  return { v, main, tab, deep, depth: deep ? 2 + step / 10 : v == 'settings' ? 1 : 0, key: [v, deep, order, step, tab].join() };
}
// the fixed button at the bottom must stay out: it would jump if anything around it moved
const PARTS = 'main>div>:not(form,.foot,#bill,#bills-list,.two),form>:not(.foot),#bill>*,#bills-list>:not(.foot),.two>:not(form)';
let was;
function move() {
  const now = place(), old = was; was = now;
  if (!old?.v || old.v == 'login' || old.key == now.key) return;
  const way = Math.sign(now.depth - old.depth || now.main - old.main || now.tab - old.tab), from = { opacity: 0, transform: calm.matches ? 'none' : `translateX(${way * 28}px)` };
  // To do, Give back and Collected share the same top, so only the list under it moves
  const parts = now.v == old.v && !now.deep && !old.deep ? '#bDay,#bList' : PARTS;
  for (const el of $('#' + now.v)?.querySelectorAll(parts) ?? []) if (el.offsetParent) el.animate([from, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'cubic-bezier(.23,1,.32,1)' });
}
const eye = new MutationObserver(move);
eye.observe(document.body, { attributes: true, attributeFilter: ['class', 'data-v'] });
for (const s of ['#bTabs', '#bSteps']) eye.observe($(s), { subtree: true, attributes: true, attributeFilter: ['aria-current', 'aria-pressed'] });
// Phone.tap is the Android app's own haptic; without it nothing is lost
addEventListener('click', e => { if (e.isTrusted && e.target.closest?.('.go,.main,.rdy,.pc,.less1,.less,.more,.pick button,#bDays button,nav a,#bTabs button,[role=switch]')) window.Phone?.tap?.(); }, true);
