# deepping

A daily tech trivia game. Seven questions, one shot a day. Each correct answer drops you one layer
deeper into the network: Surface, Gateway, Subnet, Server Room, Mainframe, Kernel, Core. A wrong
answer comes back as a 404 and holds your depth.

Live: https://saeidhashim.github.io/deepping/

Static site. No backend, no build step, no dependencies. Streaks and results live in the browser's
localStorage; the share text goes to the clipboard.

## Adding or changing a day's questions

Everything is in `days.js`. Nothing else needs to change.

1. Open `days.js`.
2. Copy the last set object, paste it after it, and set `date` to the new day (`YYYY-MM-DD`).
3. Write 7 questions. Keep the rarity ladder in order:

   | # | rarity | meaning |
   |---|--------|---------|
   | 1 | `surface` | easy, everyone knows it |
   | 2 | `cached` | easy |
   | 3 | `cached` | medium |
   | 4 | `link` | medium-hard |
   | 5 | `root` | hard |
   | 6 | `root` | harder |
   | 7 | `zeroday` | hardest, the rarity moment |

4. Each question:

```js
{ cat: "Networking", rarity: "link", q: "Which port does HTTPS use by default?",
  a: ["21", "80", "8080", "443"], correct: 3,
  why: "443 is the registered port for HTTPS. Port 80 is plain HTTP." }
```

- `q` is the question, kept short enough to fit three lines on a phone.
- `a` is exactly four options.
- `correct` is the 0-based index of the right option. Spread it across A-D so players cannot
  guess the position.
- `why` is the one-line explanation shown after a wrong answer.

The game looks up the set whose `date` matches the player's local date. If a date has no set of
its own, it cycles through the stocked sets by day count, so the game never runs dry. Adding the
set for the actual date is always better.

## Files

```
index.html    markup for the five screens
app.css       all styling (self-hosted fonts, generated art as backgrounds)
app.js        game logic: daily set, depth rail, rarity moment, 404, results, share
days.js       the question sets (edit this daily)
*.webp        backgrounds, mascots, rarity medallions, UI plates
*.woff2       Rubik 900, Space Grotesk 700, JetBrains Mono 700
```
Everything sits at the repository root so the site works as plain static files with no build step.

## Running locally

Any static server, e.g. `python3 -m http.server`, then open `http://localhost:8000`.
Opening `index.html` straight from disk works too in most browsers.

To replay the day while testing, clear the site's localStorage key `deepping.v1`.
