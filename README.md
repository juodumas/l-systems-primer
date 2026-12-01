# L-System Primer

A small interactive primer on Lindenmayer systems, set in a dark room with three
CRT monitors. One self-contained page per act; no build step, no dependencies.

    python3 -m http.server 4173
    open http://127.0.0.1:4173/primer.html

## Files

| file            | what it is |
| --------------- | ---------- |
| `primer.html`   | The primer. Markup + accessibility text only. |
| `primer.css`    | Letterboxing and the 16:9 canvas. |
| `primer.js`     | Everything else: room, CRTs, language, lessons. |

The page draws into a fixed 640x360 buffer that the browser scales up with
`image-rendering: pixelated`, so all coordinates in `primer.js` are virtual
pixels. Phosphor colours are P1 green, P3 amber, P4 white-blue.

## The machine

Three monitors, three jobs:

* **P1 / GRAMMAR** - axiom, rule list, and the five interpreter parameters
  (ANGLE, ITER, STEP, GLOW, TAPER). Click a value or a rule to edit it; type
  letters, `Tab` to move on, `Enter` to execute. LIVE redraws the current
  program on every edit, without animating and without counting as a run.
* **P3 / GROWTH** - EXECUTE, the live symbol stream, the run bar, and the
  numbers. Every run sprouts from the top of this monitor.
* **P4 / TRACE** - the derivation S0, S1, S2... plus the symbol legend.
  This is the algorithm made visible: you can watch a string grow.

Before any lesson, P1 and P4 show arrows pointing at P3. The first run is the
surprise: the camera follows the growing tip, then pulls back to frame the
plant. After that the inventory row appears and any monitor can be focused.

## The language

Deliberately the standard D0L turtle, i.e. the smallest vocabulary that covers
the textbook examples:

| symbol | action |
| ------ | ------ |
| `F` `G` | step forward, drawing |
| `+` `-` | turn by ANGLE (left / right) |
| `[` `]` | push / pop the pen (position, heading, step length) |
| other A-Z | variable: rewritten, not drawn |

`X` and `Y` in the presets are pure variables. The editor is caps-only: every
symbol is a capital letter or a punctuation mark, which is exactly the legend on
P4. TAPER is not grammar: it is an
interpreter rule that shortens the step at every bracket level, so `1` is pure
geometry and `.8` looks like a plant.

`?` in free play opens a reference card with the same table. Every run is deterministic. The animation is explicit: STEP is milliseconds per
symbol (0 gives an instant drawing), GLOW is how long the bright trail takes to
fade. A finished drawing is scaled to fit the room; nothing else happens behind
the glass.

## Lessons

The six lessons are data, not code. Each object in `LESSONS` (in `primer.js`)
has a title, a preset, a monitor to focus, body text, a task line, a closing
line, and a `check(program)` predicate:

```js
{
  title: 'REWRITE',
  preset: { ...PRESETS.koch, iter: 1 },
  focus: 'p1',
  body: '...',
  task: 'RAISE ITER TO 3 OR MORE, THEN EXECUTE',
  done: '...',
  check: p => p.iter >= 3
}
```

The lesson passes when `check` returns true after a successful run. To add a
lesson, append an object; to add a pattern, add to `PRESETS`.

## Extending

* **A new preset**: add to `PRESETS`; it becomes available to lessons and to
  keys 1-6 in free play.
* **A new parameter**: add an entry to `EDIT_LAYOUT.params` (screen position,
  step, min, max, format) and a field to `program`; `hitP1` picks it up from
  the layout.
* **A different turtle**: `LSYS.turtle()` is pure - string in, segments out. If
  you change the vocabulary, change the legend constant `LEGEND` with it, and
  the reference card text.

Debug hook: `window.__P` exposes the camera, run state, program, and click
helpers (`__P.clickScreen('p1', x, y)`); it is used by the smoke tests.

## Known limits

* The grammar alphabet is the fixed turtle above; adding per-symbol actions
  would turn this into a small programming language and was deliberately left
  out.
* Rule strings are capped at 40 characters, expansions at 160k symbols.
* Free play is keyboard-driven for presets; there is no visible preset menu.
