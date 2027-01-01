# Foldr's design

Clean white, sky blue, short words. This is the layout of 1.18 without its pink. It came back in 1.28, because the client found the clothes line (1.20 to 1.27) hard to understand. The shop's people use a phone, often in bright light, and are not used to computers.
All values are variables at the top of `public/style.css`. Use them; do not write a new colour, text size or gap in a rule.

## Logo
A letter F made from one folded cloth: the dark part is folded over the orange part. `logo.svg` is the master.
- Always on its sky square, never recoloured, never stretched, not under 24 px. Next to it "Foldr" in Manrope 800.
- Used in: opening, top of Orders, login, the PDF, the customer's bill, the app icon. Its orange (`--fold`) is used nowhere else.
- The same shapes stand in `public/index.html` (`#logo`) and `android/res/drawable/logo.xml`. The PNG icons in `public/` and `android/res/mipmap-xxxhdpi/` are `logo.svg` drawn at their size. Change all together.

## Tokens
| Kind | Tokens | Use |
|---|---|---|
| Text | `--ink`, `--soft` | Writing; hints and labels |
| Lines | `--line`, `--edge` | Between rows; around boxes to type in |
| Brand | `--brand`, `--tint` | The next step, where you are, what is chosen |
| Two more blues | `--brand-dark`, `--sky` | A filled button while pressed; the logo and the quiet bars of a chart. White text on `--sky` cannot be read, so buttons use the deeper `--brand` |
| Good | `--ok`, `--ok-tint` | Ready, paid, correct |
| Look here | `--alert`, `--alert-tint` | Late, missing, wrong entry, remove. Always with a word, never colour alone |
| Neutral | `--wash` | Order numbers, counts |
| Text size | `--f1` 16, `--f2` 18, `--f3` 22, `--f4` 30, `--f5` 44 | Hint, normal, heading, name or result, the one big number. Nothing under 16 |
| Gap | `--s1` 4, `--s2` 8, `--s3` 12, `--s4` 16, `--s5` 24 | `--s4` in a row, `--s5` between parts |
| Corner | `--r` 14, `--round` | Boxes and buttons; plus, minus, Ready, Tell |
| Movement | `--ease` | Every movement |
| Height | `--tap` 48, `--go` 58 | Smallest button; the next step. Never under 44 |

## Components
| Name | Use | Rules |
|---|---|---|
| `.go`, `.new`, `.act .main` | The one next step | One filled button on a screen, not two. Cash and UPI are the only pair, because the customer's answer is the choice |
| `button` | Everything else | White with a line. Off: 40% strength. While saving: `aria-busy` |
| `.rdy` | Ready in a To do row | Outline only. Marking ready keeps the list open; the message offers "Undo" |
| `.acts` | "Tell on WhatsApp" and "Cancel order" in a Give back row | Side by side under the order |
| `.give` | Cash the customer gave, and what to give back | Above Cash and UPI, and under "Paid cash" in a new order. Only notes that cover the bill get a button. "Give back" is big and green |
| `.pick` | Choices as pictures | Drawn from a real `<select data-pick>`, which keyboards and screen readers use |
| `#bPics .pc` | Count clothes | The whole row adds one. Minus stays away from the middle of the row |
| `.ticket`, `#list li` | One order, one entry | Amount always at the right. The whole row opens it |
| `.seg`, `#bTabs` | Two or three views | The chosen one is underlined, with `aria-pressed` |
| `nav` | Orders, Cash, Spending, Reports | Hidden while a form or one order is open; then "Back" is at the top, and an order that is typed or changed also has "Cancel" |
| `input` | Typing | Wrong: `aria-invalid`, and a sentence under the box that says how to fix it |
| `#sure` | A question before something is lost: cancelling an order, or leaving a change or a spending that is not saved | The answer that changes nothing comes first |
| `public/picture.js` | The bill as a photo | Drawn with the same colours. 1080 wide, as high as the order needs |
| `#msg` | One message | Says what happened, with one button. An "Undo" goes away after 3 seconds, the backup reminder after 6, and that one comes at most once a day; a problem stays until it is read |

## Movement and touch
`public/feel.css` and `public/feel.js`, begun by the owner. They only watch the screen and never touch records.
- A screen slides in from the side it lies on, 200 ms, `--ease`. Between To do, Give back and Collected only the list moves. The big button at the bottom never moves.
- Whatever can be tapped changes while the finger is down: big buttons also shrink to 96%. A button with a stretched touch area must not shrink, or the tap misses.
- In the Android app a tap gives a small tick (`Phone.tap`). The phone's own touch vibration setting decides.
- With "remove animations" on in the phone, screens fade and do not slide.
- An amount that can be long and is shown big gets `.fit`: it becomes smaller and stays whole.

## Words
Everyday words, whole sentences, no computer words. A button says what it does: "Clothes are ready", not "Update status".
