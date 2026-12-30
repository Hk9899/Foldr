# Foldr's design: the clothes line

Each order hangs on a line as pictures of its clothes. The first screen shows one order, the next one to do, with one button.
The shop's people use a phone, often in bright light, and are not used to computers: short words, big text, one next step.
All values are variables at the top of `public/style.css`. Use them; do not write a new colour, text size or gap in a rule.

## The three surfaces
- **Sky** (`.sky`, the top): where you are and the answer. A name, an amount, the clothes. Text on it is always `--ink`.
- **Paper** (`.sheet`, white with round top corners): what you read and fill in. It always reaches the bottom of the phone.
- **Orange** (`.go`, `.act .main`): the one next step. Cash and UPI are the only pair, because the customer's answer is the choice.

## The line
`public/line.js` draws it: `clothesLine([{ k: 'shirt', n: 8 }], { rows, fresh })`. One picture for each piece, every kind at least once, and a card like "+5" for what does not fit. A kg bag shows its weight. New kinds of clothes need a shape in `SHAPE` and a picture `#i-…` in `index.html`. The line is decoration for screen readers; the same clothes always stand beside it in words.
On the new order screen its height never changes, so the keys do not move under a finger.

## Movement and touch
`public/feel.css` and `public/feel.js`, begun by the owner. They only watch the screen and never touch records.
- A screen slides in from the side it lies on, 200 ms, `--ease`. The big button at the bottom never moves. Nothing else on a screen moves by itself, except a new piece on the line and the message.
- Whatever can be tapped changes while the finger is down: big buttons also shrink to 96%. A button with a stretched touch area must not shrink, or the tap misses.
- In the Android app a tap gives a small tick (`Phone.tap`). The phone's own touch vibration setting decides.
- With "remove animations" on in the phone, screens fade and do not slide.
- A name or amount that can be long and is shown big gets `.fit`: it becomes smaller and stays whole.

## Logo
A letter F made from one folded cloth. `logo.svg` is the master.
- Always on its sky square, never recoloured, never stretched, not under 24 px. Next to it "Foldr" in Gabarito 750.
- Used in: opening, login, Settings, the PDF, the customer's bill, the app icon.
- The same shapes stand in `public/index.html` (`#logo`) and `android/res/drawable/logo.xml`; its sky is `brand` in `android/res/values/styles.xml`. The PNG icons in `public/` and `android/res/mipmap-xxxhdpi/` are `logo.svg` drawn at their size. Change all together.

## Tokens
| Kind | Tokens | Use |
|---|---|---|
| Text | `--ink`, `--soft` | Writing; hints and labels on white or `--tint` only |
| Lines | `--line`, `--edge` | Between rows; around boxes to type in |
| Sky | `--sky`, `--tint` | The top, and what is chosen; quiet buttons |
| Orange | `--brand`, `--brand-dark` | The next step; the same while pressed. Never as a text colour: it is too light on white |
| Charts | `--blue` | Bars and progress |
| Good | `--ok` | Paid, correct |
| Look here | `--alert`, `--alert-tint` | Late, missing, wrong entry, remove. Always with a word, never colour alone |
| Text size | `--f1` 16, `--f2` 18, `--f3` 22, `--f4` 30, `--f5` 58 | Hint, normal, heading, result, the one big number. Nothing under 16 |
| Gap | `--s1` 4, `--s2` 8, `--s3` 12, `--s4` 16, `--s5` 24 | `--s4` in a row, `--s5` between parts |
| Corner | `--r` 18, `--sheet` 28 | Boxes and buttons; the paper |
| Movement | `--ease` | Every movement |
| Height | `--tap` 48, `--go` 62 | Smallest button; the next step. Never under 44 |

## Screens
| Bar | Shows | From there |
|---|---|---|
| To do | The order to do now, then "After this" by day | Find, New order, one order |
| Give back | Who must be told, who is waiting | Tell on WhatsApp, cancel an order, collected orders |
| Money | Cash box of the day, then the month in four lines | Add spending, Spending, Reports |

The bar is hidden while a form, an order or a search is open; then "Back" is at the top. Back always goes one step. An order that is typed or changed also has "Cancel" at the top right on every step, which leaves it at once.

## Components
| Name | Use | Rules |
|---|---|---|
| `button` | Everything that is not the next step | Pale blue. Off: 40% strength. While saving: `aria-busy` |
| `.ticket`, `.now` | One order in a list; the one to do now | The whole row opens it. Marking ready brings the next one, and the message offers "Undo" |
| `.pick` | Choices as pictures | Drawn from a real `<select data-pick>`, which keyboards and screen readers use |
| `#bPics .pc` | Count clothes | The whole key adds one. Minus stays away from the middle of the key |
| `.seg` | Week or month | The chosen one is white with a line around it, with `aria-pressed` |
| `input` | Typing | Wrong: `aria-invalid`, and a sentence under the box that says how to fix it |
| `#sure` | The question before an order is cancelled | Says who paid what and that it must be given back. "No, keep it" comes first. The button that opens it says only "Cancel order" |
| `public/picture.js` | The bill as a photo | Drawn with the same colours. 1080 wide, as high as the order needs |
| `#msg` | One message | Says what happened, with one button. An "Undo" goes away after 3 seconds; a problem stays until it is read |

## Words
Everyday words, whole sentences, no computer words. A button says what it does: "These are ready", not "Update status".
