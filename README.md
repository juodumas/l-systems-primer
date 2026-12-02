# L-System Primer

An interactive primer on Lindenmayer systems, set in a dark room.
Plain HTML, CSS and JavaScript; no build step, no dependencies.

Open `index.html` directly in a browser; no server is required. A hosted copy runs at
https://juodumas.github.io/l-systems-primer/.

## Files

| file            | what it is |
| --------------- | ---------- |
| `index.html`    | The primer. Markup and accessibility text only. |
| `primer.css`    | Letterboxing and the 16:9 canvas. |
| `primer.js`     | Everything else: room, CRTs, language, lessons. |

The page draws in a 640x360 world. The canvas backing store follows the
viewport and device pixel ratio, capped at about eight million pixels per screen
buffer so a 4K window stays bounded. Monitor contents are drawn
straight into the scene and glyph pixels snap to the device grid: text stays
legible and does not shimmer while the camera zooms. Below a readable size the screens switch to a large-print
summary instead of pretending to be legible.

## The machine

Each monitor has one job:

* **GRAMMAR** - axiom, rule list, the five interpreter parameters
  (ANGLE, ITER, STEP, GLOW, TAPER) and the room's only EXECUTE. Click the axiom
  or a rule to edit it, or `?=` to add a new rule; click a rule's letter to
  rename it, use `-`/`+` to step parameters, `Tab` to move on, `Enter` to
  execute. LIVE redraws the current program after each edit without animating
  and without counting as a run; it commits only a complete preview, so a slow
  or cancelled preview leaves the previous drawing in place.
* **RESULT** - the live symbol stream, the run bar, and afterwards the
  final string. A finished string stays on the glass, scrollable with the
  wheel, until the program changes. Every run sprouts from the top of this
  monitor.
* **TRACE** - a generation inspector: generation k above, generation k+1
  below. Symbols that carry a rule are bright, literals dim. Hover or click a
  symbol to invert it and the exact span it becomes, with its rule in the
  footer. `<` / `>` or the arrow keys step through every generation; the wheel
  scrolls long strings. The final generation says so and points at EXECUTE.

Before the first lesson, RESULT and TRACE show arrows pointing at GRAMMAR, whose
screen holds the axiom and one big EXECUTE. The first run is the surprise and
the only performance with a camera: it lands on RESULT and shows the string being
written, then pans up and follows the growing tip, then pulls back to frame the
plant. Every later run grows in place without touching the view.

The monitors are fixed in the room. Click a screen to bring it into focus;
the RESULT screen carries the plant that grows from its top.

## The language

The standard D0L turtle: the smallest vocabulary that covers the textbook
examples:

| symbol | action |
| ------ | ------ |
| `F` `G` | step forward, drawing |
| `+` `-` | turn by ANGLE (left / right) |
| `[` `]` | push / pop the pen (position, heading, step length) |
| other A-Z | variable: rewritten, not drawn |

The editor is caps-only: every symbol is a capital letter or a punctuation
mark, exactly the legend in the reference card. An empty rule erases its symbol
(standard D0L erasure). TAPER is not grammar: it is an interpreter rule that
shortens the step at every bracket level, so `1` is pure geometry and `.8`
looks like a plant.

`?` opens a reference card with the same table. Every run is deterministic:
STEP is milliseconds per symbol (0 draws in about 0.12 s, or as the frame budget allows for large runs), GLOW is how long
the bright trail takes to fade. A finished drawing is scaled to fit the room.

## Lessons and cards

Cards are lectures, not rewards. They stay open until you press HIDE (you can still wheel-zoom or pan outside the card to inspect the monitors), and
lesson cards carry BACK and NEXT (or FREE PLAY on the last one) plus HIDE. Clicks outside an open
card reach the room, so the GRAMMAR EXECUTE can be pressed while the lecture is still up. Passing an exercise only marks
the lesson DONE; it never advances by itself and never opens a card. Press `L`
or click the lesson name in the top bar to read the lecture again (or reopen
the Free Play card in free play).

The six lessons are data. Each object in `LESSONS` has a title, a preset, a
monitor to focus, body text, a task line, and a check:

```js
{
  title: 'REWRITING',
  preset: { ...PRESETS.koch, iter: 1 },
  focus: 'p1',
  body: 'A RULE REPLACES ONE SYMBOL WITH A STRING.\n...',
  task: 'RAISE ITER TO 3+, THEN EXECUTE',
  check: p => p.iter >= 3
}
```

Body lines start with the concept, and `openLessonCard()` appends `TASK: <task>` so card and bottom bar share one source of truth. `~symbol~` inverts a symbol to the
lesson colour, so the notation under discussion is unmistakable. The exercise passes when `check` returns true after a successful
run. To add a lesson, append an object; to add a pattern, add to `PRESETS`.

## Session and keys

The program, current lesson and exercise marks are saved in
`localStorage`, so a refresh does not cost your place.

| key | action |
| --- | ------ |
| `Enter` | execute, including from a focused grammar field |
| `L` | reopen the current lecture (or the Free Play card in free play) |
| `?` / `H` | reference card |
| `R` | clear the current drawing; keep program and progress |
| `Shift+R` | forget the session and restart from the intro |
| `1`–`6` | free play presets: tree, koch, sierpinski, hilbert, dragon, bush |
| `M` | mute |
| `Esc` | leave the editor field, or return to the room overview |
| wheel | zoom at the pointer; scroll a final RESULT string, TRACE, or the rule list |

## Extending

* **A new preset**: add to `PRESETS`; free-play keys 1-6 map to tree, koch, sierpinski, hilbert, dragon, bush.
* **A new parameter**: add an entry to `EDIT_LAYOUT.params` (label, value
  centre, width, step, min, max, format) and a field to `program`; `hitP1`
  derives the hit boxes from the layout.
* **A different turtle**: `LSYS.cursorAdvance()` walks a string and reports pen
  movements through its callback. If you change the vocabulary, change the
  reference card text.
* **A new screen**: each app has a `drawP*` function and a `hitP*`; monitor
  positions live in `MONITORS`.

Debug hook: `window.__P` exposes camera, run state, program, monitors and
`__P.clickScreen('p1', x, y)`.

## Known limits

* The grammar alphabet is the fixed turtle above; per-symbol actions are not
  supported. The renderer vocabulary is the one in the reference card.
* Every generation is capped at 1,000,000 symbols, axiom included; bracket
  depth is capped at 16,384. ITER runs to 20 and the rule list holds the 26
  letters. LIVE and EXECUTE share the same cap, and the preview is built in
  slices with a soft per-frame budget, so typing stays responsive while a large
  preview is prepared.
* LIVE keeps two scratch canvases of 1440×1460 pixels (about 16 MiB together
  at four bytes per pixel) in addition to the two display layers.
* Free play presets (`1`–`6`) are keyboard-driven; press `L` or click `FREE PLAY` in the top bar to reopen the list.
