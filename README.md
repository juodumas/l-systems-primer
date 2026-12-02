# L-System Primer

An interactive primer on Lindenmayer systems, set in a dark room.
Plain HTML, CSS and JavaScript; no build step, no dependencies.

Open `index.html` directly in a browser; no server is required. A hosted copy runs at
https://juodumas.github.io/l-systems-primer/.

## Files

| file            | what it is |
| --------------- | ---------- |
| `index.html`    | The primer. Canvas, clipboard controls and accessibility text. |
| `primer.css`    | Letterboxing and clipboard control styling. |
| `primer.js`     | Everything else: room, CRTs, language, lessons. |

The page draws in a 640x360 world. The canvas backing store follows the
viewport and device pixel ratio, capped at about eight million pixels per screen
buffer so a 4K window stays bounded. Monitor contents are drawn
straight into the scene and glyph pixels snap to the device grid: text stays
legible and does not shimmer while the camera zooms. Below a readable size the screens switch to a large-print
summary instead of pretending to be legible.

## The machine

Each monitor has one job:

* **GRAMMAR** - axiom, rule list, number of rewrite rounds (ITER),
  pen settings (ANGLE, STEP, GLOW, TAPER) and the room's only EXECUTE. Click the axiom
  or a rule to edit it, or `?=` to add a new rule; click a rule's letter to
  rename it, use `-`/`+` to step parameters, `Tab` to move on, `Enter` to
  execute. LIVE redraws the current program after each edit without animating
  and without counting as a run; it commits only a complete preview, so a slow
  or cancelled preview leaves the previous drawing in place.
* **RESULT** - the live symbol stream, the run bar, and afterwards the
  final string. A finished string stays on the glass, scrollable with the
  wheel, until the program changes. Every run sprouts from the top of this
  monitor.
* **TRACE** - a generation inspector. At ITER 0 there is only the axiom.
  Raise ITER to 1 to see AXIOM above and ITER 1 below. Symbols that carry a rule are bright, literals dim. Hover or click a
  symbol to invert it and the exact span it becomes, with its rule in the
  footer. `<` / `>` or the arrow keys step through every generation; the wheel
  scrolls long strings. The final generation says so and points at EXECUTE.

Before the first lesson, RESULT and TRACE show arrows pointing at GRAMMAR, whose
screen holds the axiom and one big EXECUTE. The first run is the surprise and
the only performance with a camera: it lands on RESULT and shows the string being
written, then pans up and follows the growing tip, then pulls back to frame the
plant. Every later run grows in place without touching the view.

When the camera, drawing and afterglow settle, the canvas stops requesting
frames, even with an editor field selected. A hidden tab pauses the run and
resumes where you left it. The controls still make sounds, but there is no
continuous room hum.

The monitors are fixed in the room. Click a control to use it, or click TRACE
to give it the arrow keys. Neither click moves the camera. Drag the room
background to pan; roll the wheel over a large-print summary to zoom in until
the controls appear.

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

Use BACK and NEXT to move between lessons. BACK on A LINE reopens THE MACHINE;
BACK on the FREE PLAY card loads lesson 6. To keep a free-play grammar for later,
use COPY GRAMMAR before leaving. HIDE puts the card away without
leaving the lesson. The room still works around an open card: pan, zoom, edit
a rule or press EXECUTE. Drag the background upwards to bring GRAMMAR above
the card, even when zoomed out. A completed exercise is marked DONE; you decide when
to move on. Press `L` or click the lesson name to bring the card back.

The six entries in `LESSONS` each supply a title, preset, body, task and check.
The task appears on the card and as the hint when the card is hidden. In the
body, `~F~` highlights the letter F. The check runs after EXECUTE, not after a
LIVE preview.

## Session and keys

The primer saves your current lesson, completed exercises, grammar, parameters
and LIVE setting in this browser's `localStorage`. It also saves the last edit
when you leave the page. Clearing site data removes that progress. If storage
is blocked the primer still runs, but cannot keep your place.

After the intro, **COPY GRAMMAR** copies the axiom, rules and all five settings
as JSON. Keep the text somewhere safe. If clipboard access is blocked, copy the
selected text in the dialog. To restore it, choose **LOAD GRAMMAR**, paste the
whole text, then choose **LOAD**. Invalid text and Cancel leave the room alone.
Loading a changed grammar works like an edit: LIVE previews it if enabled, but
only EXECUTE counts as a run. Neither command changes your lesson progress.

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
| wheel | zoom at the pointer; scroll a long RESULT string, TRACE, or the rule list |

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
* The pen draws on two fitted layers: 1064×1144 pixels for the line,
  532×572 for its afterglow. LIVE uses a second pair while preparing a preview.
  All four together need about 11.6 MiB of pixel storage.
* Free play presets (`1`–`6`) are keyboard-driven; press `L` or click `FREE PLAY` in the top bar to reopen the list.
