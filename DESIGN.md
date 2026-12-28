# Foldr's design

Clean white, one colour, short words. The shop's people use a phone, often in bright light, and are not used to computers.
All values are variables at the top of `public/style.css`. Use them; do not write a new colour, text size or gap in a rule.

## Logo
A letter F made from one folded cloth: the white part is folded over the pink part. `logo.svg` is the master.
- Always on its raspberry square, never recoloured, never stretched, not under 24 px. Next to it "Foldr" in Manrope 800.
- Used in: top of Orders, login, the PDF, the customer's bill, the app icon.
- The same shapes stand in `public/index.html` (`#logo`) and `android/res/drawable/logo.xml`. The PNG icons in `public/` and `android/res/mipmap-xxxhdpi/` are `logo.svg` drawn at their size. Change all together.

## Tokens
| Kind | Tokens | Use |
|---|---|---|
| Text | `--ink`, `--soft` | Writing; hints and labels |
| Lines | `--line`, `--edge` | Between rows; around boxes to type in |
| Brand | `--brand`, `--tint` | The next step, where you are, what is chosen |
| Brand, two more | `--brand-dark`, `--brand-light` | A filled button while pressed; the quiet bars of a chart |
| Good | `--ok`, `--ok-tint` | Ready, paid, correct |
| Look here | `--alert`, `--alert-tint` | Late, missing, wrong entry, remove. Always with a word, never colour alone |
| Neutral | `--wash` | Order numbers, counts |
| Text size | `--f1` 16, `--f2` 18, `--f3` 22, `--f4` 30, `--f5` 44 | Hint, normal, heading, name or result, the one big number. Nothing under 16 |
| Gap | `--s1` 4, `--s2` 8, `--s3` 12, `--s4` 16, `--s5` 24 | `--s4` in a row, `--s5` between parts |
| Corner | `--r` 14, `--round` | Boxes and buttons; plus, minus, Ready, Tell |
| Height | `--tap` 48, `--go` 58 | Smallest button; the next step. Never under 44 |

## Components
| Name | Use | Rules |
|---|---|---|
| `.go`, `.new`, `.act .main` | The one next step | One filled button on a screen, not two |
| `button` | Everything else | White with a line. Off: 40% strength. While saving: `aria-busy` |
| `.rdy` | Ready or Tell in a list row | Outline only. Marking ready keeps the list open; the message offers "Open" |
| `.pick` | Choices as pictures | Drawn from a real `<select data-pick>`, which keyboards and screen readers use |
| `#bPics .pc` | Count clothes | The whole row adds one. Minus stays away from the middle of the row |
| `.ticket`, `#list li` | One order, one entry | Amount always at the right. The whole row opens it |
| `.seg`, `#bTabs` | Two or three views | The chosen one is underlined, with `aria-pressed` |
| `nav` | Orders, Cash, Spending, Reports | Hidden while a form or one order is open; then "Back" is at the top |
| `input` | Typing | Wrong: `aria-invalid`, and a sentence under the box that says how to fix it |
| `#msg` | One message | Says what happened, with one button |

## Words
Everyday words, whole sentences, no computer words. A button says what it does: "Clothes are ready", not "Update status".
