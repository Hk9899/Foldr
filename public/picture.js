// Draws the customer's bill as a picture, to send on WhatsApp. The look comes from the same colours as the screens.
import { amount, changeText, fmt, money, qty, total } from './rules.js';
const W = 1080, PAD = 72, LOGO = [['--sky', 'M0 0h108v108H0z'], ['--fold', 'M26 43h22v44H26z'], ['--ink', 'M48 21h34v22H26zM48 53h24v20H48z']];
export async function billPicture(b) {
  await Promise.all([500, 700].map(w => document.fonts.load(`${w} 40px Manrope`, 'A₹')));
  const look = getComputedStyle(document.documentElement), col = k => look.getPropertyValue(k), change = changeText(b), c = document.createElement('canvas'), g = c.getContext('2d');
  c.width = W; c.height = 640 + b.items.length * 132 + 270 + change.length * 62;
  // long text becomes smaller, and only then is it cut short
  const text = (s, x, y, size, { w = 500, k = '--ink', right, max = W - 2 * PAD } = {}) => {
    const font = n => g.font = `${w} ${n}px Manrope, sans-serif`; font(size); while (g.measureText(s).width > max && size > 30) font(--size);
    if (g.measureText(s).width > max) { let l = [...s]; while (g.measureText(l.join('') + '…').width > max) l.pop(); s = l.join('') + '…'; }
    g.fillStyle = col(k); g.textAlign = right ? 'right' : 'left'; g.fillText(s, right ? W - PAD : x, y);
  };
  const box = (k, y, h) => { g.fillStyle = col(k); g.fillRect(0, y, W, h); }, rule = y => { g.fillStyle = col('--line'); g.fillRect(PAD, y, W - 2 * PAD, 3); };
  box('--white', 0, c.height); box('--sky', 0, 270);
  g.save(); g.translate(PAD, 65); g.scale(1.3, 1.3); for (const [k, d] of LOGO) { g.fillStyle = col(k); g.fill(new Path2D(d)); } g.restore();
  text('Foldr', 236, 145, 84, { w: 700, max: 400 }); text('Washing and ironing', 236, 197, 38, { max: 400 });
  text('Bill ' + b.no, 0, 140, 60, { w: 700, right: true, max: 350 }); text(fmt(b.paidOn || b.date, { day: 'numeric', month: 'long', year: 'numeric' }), 0, 197, 38, { right: true, max: 370 });
  text('Customer', PAD, 360, 36, { k: '--soft' }); text(b.who, PAD, 428, 60, { w: 700 }); rule(476);
  let y = 476;
  for (const x of b.items) {
    text(x.s, PAD, y + 60, 44, { w: 700, max: 600 }); text(`${qty(x)} × ${money(x.p)}${x.u ? ' per kg' : ''}`, PAD, y + 106, 36, { k: '--soft', max: 600 });
    text(money(amount(x)), 0, y + 82, 48, { w: 700, right: true, max: 310 }); y += 132; rule(y);
  }
  box('--tint', y + 40, 170); text('Total', PAD, y + 146, 56, { w: 700 }); text(money(total(b)), 0, y + 150, 80, { w: 700, right: true, max: 700 });
  text(b.pay ? 'Paid by ' + b.pay : 'To pay when collecting', PAD, y + 290, 46, { w: 700, k: b.pay ? '--ok' : '--alert' });
  for (const s of change) { y += 62; text(s, PAD, y + 290, 46); }
  text('Thank you!', PAD, y + 360, 42, { k: '--soft' });
  return c;
}
