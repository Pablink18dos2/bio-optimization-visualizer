# Design system

<!-- Loaded only for UI tasks. Linked from AGENTS.md.
     Purpose: stop the UI from drifting a little bit every session. -->

Most of this screen is a data visualization, so the visualization rules come first and the
chrome is built to stay out of their way. The palette below is **validated, not chosen** — the
agent-mark colours were run through the colorblindness/contrast checks and pass all six on the
dark surface (worst pair: deuteranopia ΔE 9.4, normal-vision ΔE 26.5, both marks above 3:1).
Do not substitute a colour by eye.

## Stack

- CSS: plain CSS with custom properties. No framework, no utility classes.
- Components: none — hand-written HTML controls.
- Templates: none — one `index.html`, DOM built in `src/ui/`.
- Everything visual that carries data is drawn on `<canvas>`; everything that carries a
  control is real HTML (so it is focusable, labellable and keyboard-reachable for free).

## Mode

**Dark only.** One mode, deliberately selected — not a default and not an inverted light theme.
The landscape fills most of the screen and a dark chrome keeps the colour ramp reading as
luminous while the controls stay recessive. A light mode is not in the MVP; if it is ever added,
every step below has to be re-picked and re-validated against the light surface, not flipped.

## Colours

Use only these. Do not introduce new colours without asking.

| Token | Value | Used for |
|---|---|---|
| `--page` | `#0d0d0d` | page background |
| `--surface` | `#1a1a19` | panels, canvas surround, the chart surface |
| `--text` | `#ffffff` | primary text |
| `--text-secondary` | `#c3c2b7` | supporting text, narrator body |
| `--text-muted` | `#898781` | axis labels, units, parameter hints |
| `--gridline` | `#2c2c2a` | chart gridlines (hairline) |
| `--axis` | `#383835` | chart baseline and axes |
| `--border` | `rgba(255,255,255,0.10)` | hairline rings on panels and controls |
| `--bats` | `#d95926` | the bat swarm, and the Bat/Hybrid convergence line |
| `--simplex` | `#199e70` | the Nelder-Mead simplex, and its convergence line |
| `--bees` | `#e8b53a` | the bee colony, and its convergence line |
| `--accent` | `#3987e5` | primary actions (Play), focus rings, selected states |
| `--danger` | `#d03b3b` | destructive actions and errors |

### The landscape colour scale

**Sequential, one hue, blue.** Magnitude gets exactly one hue and never a rainbow — a rainbow
would invent boundaries in the function that are not there.

| step | hex | step | hex |
|---|---|---|---|
| 100 | `#cde2fb` | 450 | `#2a78d6` |
| 200 | `#9ec5f4` | 550 | `#1c5cab` |
| 300 | `#6da7ec` | 650 | `#104281` |
| 400 | `#3987e5` | 700 | `#0d366b` |

- **Lightest = the minimum. Darkest = the maximum.** The optimum glows and the eye goes
  straight to it, which is exactly where the algorithms are trying to go.
- Normalised per function over its own domain, **fixed for the whole run.** The scale must never
  rescale while the user is watching — a colour that shifts under a stationary landscape makes
  the animation unreadable.
- Map through `log1p` before normalising, **on every function, not only the ones that need it
  most**. Rosenbrock spans 0 to ~3900 and would otherwise paint almost entirely dark. Applying
  the same compression everywhere costs Sphere a little of its prettiest possible gradient and
  buys something worth more: the colours mean the same thing when the user switches function.
- Always ship the colour bar legend with the min and max values labelled, and say that the
  scale is logarithmic. A sequential scale without a legend is decoration; one that silently
  compresses is worse.
- **Contour lines: `rgba(13, 13, 13, 0.32)`, 1px.** Same reasoning as the mark outline below —
  a fixed dark hairline is the one value that stays legible over both the bright basin and the
  dark ridges, where a fixed light one would vanish in the basin.
- Known limitation, for the task 11 design pass: Rastrigin and Ackley render darker and flatter
  than the others, because most of their domain genuinely sits far from the optimum. It is
  honest, not broken. If it needs tuning, tune the ramp's placement — never the data.

### Agent marks over the landscape

The landscape is blue, so **no agent is ever blue.** The two agent colours are the validated
pair above.

- **Bats** — a `--bats` filled silhouette **21px across the wings**, turned to face the direction
  it is travelling. Three things make it work at that size, all learned by drawing it wrong first:
  - **Wide and flat**, about 0.4 of its width tall. The first version carried a tall body and a
    downward tail lobe and read as an orange lump; a bat is recognised by a long shallow wing with
    a pointed tip.
  - **Ears are bumps, not spikes.** At twenty pixels a tall ear is indistinguishable from noise.
  - **21px, not 15.** A silhouette needs width to be a silhouette. Below about 18 the wings and
    tips stop surviving and it may as well be a dot.
  - Traced as a path rather than stamped from an image, so it stays crisp at any device pixel
    ratio and inherits the same fill and dark hairline as every other mark.
  - A bat with no velocity keeps its nose up rather than snapping to an angle — `atan2(0, 0)` is
    0, which would point every stationary bat east for no reason.
- **Best-so-far bat** — the same silhouette at 32px with a 2px ring, wearing the heading of the
  bat standing there. Emphasis is size and ring, never a new hue, and never a different *shape*:
  a circle would say the best solution is a different kind of object from the thing that found it.
  Under Nelder-Mead, where there is no swarm, it falls back to a 7px disc.
- **Velocity vectors** — 1px lines in `rgba(217, 89, 38, 0.3)`, from the bat along its velocity.
  A supporting cue, so it stays quieter than the mark it annotates. At full opacity a converged
  swarm reads as a starburst that shouts louder than the data underneath it.
- **Bees** — a `--bees` body **19px** long with two translucent wings and dark banding, turned to
  face its last hop. Built from parts rather than one outline, because a bee's silhouette on its
  own is an oval and reads as nothing; the **banding** is what identifies it, and it doubles as
  the second channel, surviving greyscale and any colour vision. A source running out of patience
  fades toward 45% opacity as its trial count climbs, so a scout abandoning it reads as the end
  of something rather than a teleport out of nowhere.

  **`--bees` is a documented override of the lightness band.** Its OKLCH L is 0.799 where the dark
  band tops out at 0.67. Every yellow inside the band sits within ΔE 10.6 of `--bats` under normal
  vision — below the hard floor of 15, meaning a viewer could not tell a bee from a bat — and
  every yellow far enough from orange is above the band. The band exists to stop one series
  dominating its siblings in a chart where they appear together; bees never share a screen with
  bats or the simplex, so it is guarding against something that cannot happen here, while the
  separation checks that *do* matter all pass (normal-vision ΔE 21.6, CVD and contrast clear).
  Re-run `validate_palette.js` before touching any of these three hexes.
- **Simplex** — `--simplex`, 2px edges with the three vertices as 5px dots, fill at 12% opacity.
- **Known global optimum** — ground truth, not data: a hollow 10px ring in `--text` with no fill.
  Annotations wear ink; only agents wear series colour.

  **Under the bee colony it becomes a skep hive**, 22px, still in ink. This is the one place the
  app lets an annotation change shape with the algorithm, and the tension is real: the optimum is
  the same fact whichever search is running, so drawing it differently could imply otherwise. It
  earns its place because a hive reads instantly as *the place the colony is trying to reach*, and
  because it is only ever a change of shape — never of what is marked, never of colour. Do not
  extend this to a third shape without a reason at least that good.

  The optima are drawn by the **agent** layer, not baked into the landscape, precisely so they can
  vary with the algorithm — and it means switching algorithm no longer repaints the landscape.

Every mark gets a **1.5px `rgba(13,13,13,0.65)` outline**. The usual rule is a ring in the
surface colour, but here the "surface" is a heatmap whose lightness changes underneath the
mark — a fixed dark hairline is what actually keeps an orange dot legible over both the bright
basin and the dark ridges.

### The convergence chart

- One series, so **no legend box** — the axis title names it.
- The line takes the colour of the algorithm that produced it: `--bats` for Bat and for Hybrid,
  `--simplex` for Nelder-Mead. In Hybrid, each local-search episode is marked with a small
  `--simplex` tick on the line, so the reader sees the refinements land.
- 2px line, no point markers on every sample, no area fill.
- **One y-axis, always.** Best-so-far value only. Function evaluations are a text counter, never
  a second scale — a dual-axis chart is the single most common way to mislead with a chart.
- Gridlines in `--gridline` at hairline width, axes in `--axis`, tick labels in `--text-muted`
  with `font-variant-numeric: tabular-nums`. The chrome must be quieter than the data.
- Log-scale toggle, since every function's optimum is 0 and the last two orders of magnitude are
  where the algorithms actually differ.

## Typography

- Font: `system-ui, -apple-system, "Segoe UI", sans-serif`. One family, no display face, no
  webfont — a webfont here would be a network request for no gain.
- Scale: 12 / 14 / 16 / 20 / 28 px. Body 14. Numeric readouts 16 with `tabular-nums`, so digits
  stop jittering as the counters climb.
- Weights: 400 body, 600 for labels and headings. Nothing else.

## Spacing

- Base unit **4px** — every margin, padding and gap is a multiple of it.
- Panel padding 16. Gap between control groups 12. Gap inside a group 8.

## Components

Describe each one once here; reuse it rather than inventing a variant.

- **Button** — `primary` (filled `--accent`, for Play), `secondary` (transparent, `--border`
  hairline, for Pause / Step / Reset), `danger` (`--danger`). 32px tall, 4px radius.
- **Icon button** — 32×32, secondary styling. Still needs an accessible name.
- **Parameter field** — label above, control (range or number), current value to the right in
  tabular figures, one-line description below in `--text-muted`. The description is not
  optional: this is a teaching tool and an unexplained greek letter teaches nothing.
- **Select** — label above, native `<select>`. Native, so it is keyboard- and screen-reader-
  correct without work.
- **Readout** — a small label in `--text-muted` above a tabular-figures value in `--text`.
- **Panel** — `--surface` background, 1px `--border` ring, 8px radius, 16px padding.
- **Narrator** — panel with the phase name in 600 weight and one sentence in
  `--text-secondary` below it. The dashed ring on the canvas marks whatever it is describing —
  **except when that ring would be larger than 42% of the canvas.** A ring around the whole map
  points at everything, which is the same as pointing at nothing; the bat swarm collapses so its
  ring stays useful, while a bee colony stays scattered by design.
- **How it works** — a collapsible `<details>` in the Setup panel, per algorithm: one paragraph of
  premise, a numbered list of what one iteration does, and a closing paragraph headed *Where it
  falls down*. That last part is not optional. An explanation that only lists strengths is
  advertising, and this app's whole argument is that each method fails differently.
- **Colour bar legend** — the sequential ramp as a gradient strip with min and max labelled.
- **Refinement inset** — a panel that appears only while a local search is running: a magnified
  square of the landscape around the simplex, the triangle drawn on it, and a caption giving the
  window's width in world units and the magnification. Two rules make it honest:
  - **The fill uses the main map's colour scale, unchanged.** A colour has to mean the same value
    in both panels or the magnifier becomes a second, contradictory map.
  - **The contour levels are spaced over the magnified patch's own range.** In global terms a
    tenth-of-a-unit patch is one flat colour, which is true and useless. Contours are geometry
    rather than colour, so they can carry the local shape without lying about the value.
  - Always state the magnification. A zoom that does not say how much it zoomed is a mystery.

## Layout

Desktop-first, per the plan's non-goals. CSS Grid, not flex hacks, and columns whose widths do
not depend on their content.

**Three columns above 1240px:** the stage (landscape, colour bar, convergence chart) at a fixed
600px because the canvas is; then what you drive (Setup, Run); then the detail (refinement inset,
Parameters). Below 1240px the detail folds under the controls; below 960px everything stacks and
the canvases give up their fixed width.

The split is by role, not by size. Two columns put the whole control surface in one very tall
stack beside a short stage — 1400px of panel against 850px of picture, with the difference left
as dead space. Three columns brought that to 952 / 934 / 1102, which is close enough that nothing
reads as abandoned.

The landscape canvas is **square** — the functions have square domains and a stretched canvas
would distort the contours into a lie.

**The masthead says what the page is**, not what is currently loaded. The function's description
and the algorithm's one-line summary belong beside the selects that choose them, where someone
changing the setting can read what they are choosing.

## Rules

- Every interactive element has a visible focus state — a 2px `--accent` outline with 2px offset.
- Every form field has a label. Not a placeholder standing in for one.
- Every destructive action asks for confirmation.
- Every list has an empty state.
- Reuse an existing component before creating a new one.
- Canvases are sized for `devicePixelRatio`, or every line renders soft.
- Respect `prefers-reduced-motion`: on that setting the run does not auto-play, and Step still
  works. The animation is the content here, so it is not removed — it is put under the user's
  finger.
- Colour never carries meaning alone. The narrator names in words whatever the highlight is
  showing.
- Text wears text tokens, never a series colour. A coloured mark next to a label carries the
  identity; the label itself stays in ink.
