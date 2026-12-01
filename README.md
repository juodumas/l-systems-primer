# L-System Primer

A three-monitor teaching machine for Lindenmayer systems, in a dark room.
Plain HTML, CSS and JavaScript; no build step, no dependencies.

    python3 -m http.server 4173
    open http://127.0.0.1:4173/primer.html

## Files

| file            | what it is |
| --------------- | ---------- |
| `primer.html`   | The primer. Markup and accessibility text only. |
| `primer.css`    | Letterboxing and the 16:9 canvas. |
| `primer.js`     | Everything else: room, CRTs, language, lessons. |

The page draws in a 640x360 world, but the canvas backing store follows the
viewport (and device pixel ratio), so every frame is rendered at real screen
resolution. Monitor contents are drawn straight into the scene and glyph
pixels snap to the device grid: text stays legible and does not shimmer while
the camera zooms. Below a readable size the screens switch to a large-print
summary instead of pretending to be legible.

## The machine

Three monitors, three jobs:

* **GRAMMAR** - axiom, rule list, the five interpreter parameters
  (ANGLE, ITER, STEP, GLOW, TAPER) and the room's only EXECUTE. Click the axiom
  or a rule to edit it, or `?=` to add a new rule; use `-`/`+` to step
  parameters, `Tab` to move on, `Enter` to execute. LIVE redraws the current
  program on every edit (up to 20k symbols), without animating and without
  counting as a run.
* **RESULT** - the live symbol stream, the run bar, and afterwards the
  final string. A finished string stays on the glass, scrollable with the
  wheel, until the program changes. Every run sprouts from the top of this
  monitor.
* **TRACE** - the derivation S0, S1, S2... plus the symbol legend.

Screens are named by job, not by model number. The green, amber and white
phosphor tints are period detail; there is no P2.

Before the first lesson, RESULT and TRACE show arrows pointing at GRAMMAR, whose
screen holds the axiom and one big EXECUTE. The first run is the surprise and
the only performance with a camera: it lands on RESULT and shows the string being
written, then pans up and follows the growing tip, then pulls back to frame the
plant. After that the inventory row appears, and every later run grows in place
without touching the view.

The monitors are windows: drag a bezel (or its surrounding padding) to move it.
The middle monitor carries its plant with it; it holds still while a growth is
running, because the growing plant is cached around the monitor's position.
Overlapping monitors come to the front when used.

## The language

Deliberately the standard D0L turtle, i.e. the smallest vocabulary that covers
the textbook examples:

| symbol | action |
| ------ | ------ |
| `F` `G` | step forward, drawing |
| `+` `-` | turn by ANGLE (left / right) |
| `[` `]` | push / pop the pen (position, heading, step length) |
| other A-Z | variable: rewritten, not drawn |

The editor is caps-only: every symbol is a capital letter or a punctuation
mark, exactly the legend printed on TRACE. An empty rule erases its symbol
(standard D0L erasure). TAPER is not grammar: it is an interpreter rule that
shortens the step at every bracket level, so `1` is pure geometry and `.8`
looks like a plant.

`?` opens a reference card with the same table. Every run is deterministic:
STEP is milliseconds per symbol (0 gives a 0.12s drawing), GLOW is how long
the bright trail takes to fade. A finished drawing is scaled to fit the room.

## Lessons and cards

Cards are lectures, not rewards. They stay open until you press CLOSE (you can still wheel-zoom and drag outside the card to inspect the monitors), and
lesson cards carry BACK and NEXT (or FREE PLAY on the last one) plus CLOSE. Clicks outside an open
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

The program, current lesson, exercise marks and monitor positions are saved in
`localStorage`, so a refresh does not cost your place.

| key | action |
| --- | ------ |
| `Enter` | execute (when the grammar editor is not focused) |
| `L` | reopen the current lecture (or the Free Play card in free play) |
| `?` / `H` | reference card (includes RESET LAYOUT) |
| `0` | reset monitor positions to their default layout |
| `R` | clear the current drawing; keep program and progress |
| `Shift+R` | forget the session and restart from the intro |
| `1`–`6` | free play presets: tree, koch, sierpinski, hilbert, dragon, bush |
| `M` | mute |
| `Esc` | leave the editor field, or return to the room overview |
| wheel | zoom at the pointer; over a final RESULT string, scroll it |

## Extending

* **A new preset**: add to `PRESETS`; keys 1-6 in free play use the first six.
* **A new parameter**: add an entry to `EDIT_LAYOUT.params` (label, value
  centre, width, step, min, max, format) and a field to `program`; `hitP1`
  derives the hit boxes from the layout.
* **A different turtle**: `LSYS.turtle()` is pure - string in, segments out.
  If you change the vocabulary, change `LEGEND` and the reference card text.
* **A new screen**: each app has a `drawP*` function and a `hitP*`; monitor
  positions live in `MONITORS`.

Debug hook: `window.__P` exposes camera, run state, program, monitors and
`__P.clickScreen('p1', x, y)`.

## Known limits

* The grammar alphabet is the fixed turtle above; per-symbol actions were
  deliberately left out. The renderer vocabulary is the one documented on TRACE.
* Rule strings are capped at 40 characters, expansions at 160k symbols.
* Free play presets (`1`–`6`) are keyboard-driven; press `L` or click `FREE PLAY` in the top bar to reopen the list.
