# Nagwa Figure Studio

Static, client-side tool that generates figures (Arabic + English versions) for slides and questions.
No backend, no database, no API calls, no AI tokens. All fonts are bundled (no CDN).

## Run locally

    npm install
    npm run dev        # http://localhost:5173
    npm run build      # outputs ./dist (static files)
    npm run preview    # serve ./dist locally

## Deploy (later, on the company server)

Copy `dist/` to the web root of nginx (or any static host). Suggested response headers:

    add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'" always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy no-referrer always;
    add_header X-Frame-Options DENY always;

Put it behind the company VPN / SSO and run `npm audit` before each release.

## Structure

- `src/core/shapes2d.ts` - shape definitions (add new shapes here)
- `src/core/labels.ts` - English to Arabic letter map, Arabic-Indic digits, units
- `src/core/scene.ts` - layout, auto-fit, transforms
- `src/components/SceneSvg.tsx` - the single renderer used for both preview and export
- `src/core/exportImage.ts` - PNG / SVG / ZIP export (fonts embedded)

## Constructions (step B)

Pick a tool in the sidebar, then click on the figure: Point on side, Free point, Midpoint, Point from a point (angle 0/30/45/60/90... + distance or "until it meets the figure"), Segment, Extend a side, Perpendicular from a point (foot on the extension is dashed), Perpendicular at a point, Altitude, Median, Angle bisector, Parallel, Radius, Diameter, Tangent, Ticks / parallel arrows.
Validation refuses duplicate segments, segments that already lie on a side, perpendiculars from a point already on the line, and constructions that do not meet the figure.

## Lock

- Top bar: **Locked / Unlocked** locks every label (angle values, lengths, point names) so nothing moves by accident.
- Inspector, per shape: **Lock this shape's labels**.
- Double-click a label to put it back at its default place; **Reset labels** (top bar / per shape) resets all of them.

## Sidebar tool options & bulk removal

- The options of the active tool appear right under its group (e.g. **Direction & distance** under *Points* for "Point from a point"; *Line style*, *Foot placement*, *Extension*, *Mark style* for the others).
- Inspector -> Constructions: **Remove all** for everything, and one per section (Points / Lines / Marks). Removing points also removes the lines and marks that used them. Ctrl+Z undoes any of them.

## Save, Load and independent labels
- Save downloads an editable .figure.json file containing geometry, constructions, settings and both languages' label positions. Load validates the file before replacing the drawing. Ctrl+Z restores the previous drawing.
- Autosave runs after a 500 ms pause, saves in this browser and restores on reopening. Use Save for portable backups. Clearing browser data removes autosave.
- Unlock labels and enable Separate labels beside Lock to drag a label in only the current language. Linked labels moves both by the same amount, retaining existing differences. Geometry remains shared.
- Double-click resets only the active language when Separate labels is enabled. Reset labels resets both languages.
- npm test checks constructions, label isolation, undo/redo, project validation and reset. Chromium browser checks also cover Save/Load/Autosave and export.

## 3D solids (stage c)

Open **3D solids** in the left panel and choose Cube, Cuboid, Prism, Pyramid,
Cylinder, Cone or Sphere. The right panel controls the real dimensions.
Prisms and pyramids have a regular base with 3–6 sides; **Base radius** is the
radius of the base's circumcircle, not its side length.

- **Cabinet** preserves the front face and shortens depth. Set Depth angle
  (5–80°) and Depth scale (0.1–1). **Isometric** selects an orthographic view
  at 35.264° elevation; Elevation can then be adjusted.
- **Turn solid** rotates it around its vertical axis. Hidden body edges and
  back portions of round rims are recalculated for the new view.
- **Show hidden edges** switches those edges between dashed and omitted.
- **Edge lengths → Fill from dimensions** uses actual 3D edge lengths,
  independent of the projected length and picture scale. Edit or clear any
  individual label as usual.
- **3D guides** adds an altitude and base radius where applicable, or a space
  diagonal on a cube/cuboid. **Fill guide lengths** fills their true lengths.
  The altitude foot's right-angle mark follows the projected directions.
- All construction tool families now work on the same solid using actual
  spatial coordinates: points, segments/extensions, perpendiculars, parallels,
  face bisectors and marks. **Fill lengths** uses physical distances.
- **Point from a point** uses **3D construction plane**: XY (width/height),
  XZ (width/depth) or YZ (height/depth). Its angle/distance follows the solid's
  local axes. Stop at figure intersects the physical surface. The same plane
  choice resolves **Perpendicular at a point**; an edge normal to the selected
  plane requires another choice. **Free point** maps clicks to that plane
  through the solid's origin.
- **Altitude** and **Median** require a triangular face. **Angle bisector**
  works within a selected polygonal face. Choose **3D face**, or leave Auto
  to use an incident face (an incident triangular face for altitude/median).
- Circle tools work on a cylinder/cone's base circumference or the sphere's
  equator: Point on side, Radius, Diameter and Tangent. Curved boundary points
  follow radius/height edits and projection changes.
- Constructions stay attached when dimensions/view change. Different solid
  instances have independent spatial frames, so a construction must stay on
  one solid. Added lines use manual dashed styling. Plane-section polygons
  and general intersections between independent solids remain future work.
- Changing the number of base sides resets that solid's dependent
  constructions and edge labels, because the vertex/edge topology changes.
  Ctrl+Z restores the previous topology and constructions.
- Vertex names, centre names, edge labels and guide labels support locked,
  linked or language-specific dragging. Save/Load and Autosave include all
  3D settings; existing 2D project files remain compatible.

Exports still use the same SVG renderer for preview, PNG, SVG and bilingual
ZIP, with a white background and embedded fonts. The sphere defaults to an
orthographic view so its silhouette is a circle; under Cabinet it is an
obliquely projected ellipse. Hidden-line classification applies within each
solid, not between overlapping independent solids.

Verified for this release: `npm run build`, `npm test`, the three existing 2D
browser smoke tests, and `e2e/solids.mjs` on Chromium. The latter covers all
seven solids, view controls, hidden lines, label locking/isolation, Undo/Redo,
Save/Load/Autosave reload, spatial midpoint/segment tools and PNG/SVG ZIP.

Optional browser test (requires Playwright and Chromium):

```bash
npm run preview -- --port 4174
# In another terminal, after installing Playwright in your test environment:
node e2e/solids.mjs
```

For an existing Chromium executable, set `CHROME_PATH`. `FIGURE_START_SERVER=1`
lets the smoke test start and stop its own preview server. Rendered SVG test
samples can be generated with `FIGURE_RENDER_DIR=/tmp/solid-samples npm test`.

## Proportional label sizing

Vertex names, centre names, dimension labels, guide labels and attached
construction labels scale with each shape's displayed size. They resize with
shape scaling, fitting, canvas size and export; small and large shapes in one
drawing have different label sizes. **Label size** defaults to **100%** and
changes the common proportion, rather than forcing all shapes to one pixel
font size. Existing saved slider values retain their relative adjustment.
Manual label nudges continue to be stored in image pixels.

Additional verification: `tests/spatial-tools.ts` exercises all new construction
families, physical direction planes and intersections, face tools, curved-solid
circle tools, projection invariance, Undo/Redo, validation and persistence.
The extended browser test checks proportional scaling/slider changes, mixed
shape sizes, 3D Point from a point through real hotspots, Save/Load/Autosave
restore and cylinder radius creation.

## CSV batch workflow

1. Click **CSV batch**. Choose a UTF-8 CSV file, paste CSV, or paste tab-separated
   spreadsheet cells. **Download CSV template** supplies a BOM-marked template
   for Excel; **Try example** previews four ready-to-edit 2D/3D images.
2. Preview the rows and fix every reported error before importing. Import is
   atomic: errors do not replace the current drawing. Each CSV row starts with
   one built-in shape. Add additional shapes and constructions during review.
3. Use **Previous image**, **Next image** or **Batch image** to edit each image.
   Edits and Undo/Redo histories stay separate per image while the app is open.
   Tick **Reviewed** when finished; editing that image clears its review status.
4. **Save** writes `batch.figure.json`, containing all image scenes, review
   states, the active row and the previous single drawing. **Load** and
   Autosave restore the entire batch. Undo histories are session-only.
   **Return to single image** pauses the batch; **Resume batch** brings it back.
5. **Export batch ZIP** exports every row in Arabic and English as PNG, SVG or
   both, at 1×/2× PNG resolution. It also includes `batch.figure.json` and a
   `manifest.json` with IDs, review states and image dimensions. Awaiting-review
   rows are included, with their count shown before export. Cancellation stops
   before download. Export checks edited file names for collisions or bad names.

CSV columns (only `shape` is required):

| Column | Meaning |
| --- | --- |
| `id` | Output file name, e.g. `618135903501_fig1`; blank generates `figure_001` etc. |
| `shape` | Built-in shape ID, or its unique English display name. IDs and defaults appear in the import dialog. |
| `params` | `key=value;key=value`, e.g. `l1=4;l2=3`, `width=6;height=4;depth=3`. Use the keys shown for that shape. |
| Parameter columns | Alternatively put dimensions in individual columns (`s`, `r`, `width`, etc.). A parameter cannot occur in both places. |
| `canvas_size` | `3:4`, `4:3`, `1:1` or `16:9`; blank defaults to 900×1200. |
| `canvas_width`, `canvas_height` | Custom dimensions: supply both, integer pixels from 200 to 4000; overrides preset. |
| `names` | Canonical English vertex names, separated by `|`, with exactly the shape's vertex count. Arabic names are generated by the existing mapping. |
| `rotation`, `scale` | Degrees and scale percentage (10–1000). |
| `show_dimensions` | `true`/`false` (or `1`/`0`); fills polygon/solid edge lengths and solid guide lengths. Circle radii can be added during review. |
| `case_mode`, `center_name` | `upper`/`lower` English labels; optional circle/solid centre name. |

Numbers accept English or Arabic digits. Comma, semicolon and tab delimiters,
UTF-8 BOM, quoted cells, escaped quotes and multiline cells are supported. Blank
rows are skipped; source line numbers identify errors. Unknown headers, missing
fields, duplicate IDs, bad dimensions and invalid geometry stop import.
Limits: 2 MB / 200 image rows per CSV; 20 MB per batch JSON (5 MB per image);
150 MB of uncompressed files per export. Large batches can exceed browser
Autosave quota; the status explicitly reports that and directs users to Save.
Everything remains local in the browser. No new runtime dependencies.

**Custom shapes** are the next planned step. This importer currently uses built-in
shape IDs only; its per-row project documents are ready to support composed
shape templates later.

Validation: `npm run build`, `npm test`, `e2e/csv.mjs` and `e2e/solids.mjs` passed
on Chromium. CSV browser checks exercise invalid preview, actual template file
upload, edits and Undo/Redo per row, review flags, pause/resume, Save/Load, full
Autosave reload, invalid atomic load, bilingual exports and each row's pixel
dimensions. The exported Arabic PNG and import/review interfaces were inspected.

### Custom shapes studio

The two workflows are separate:

1. In the main drawing, **Custom shapes** is an insertion-only dropdown. Choose
   a saved figure to add an independent copy. There are no collection editing,
   deletion or import controls in this dropdown.
2. **Go to Custom shapes studio** in the top bar opens a dedicated editor with blank
   Arabic/English canvases, the complete shape/construction tools and inspector.
   Build a figure, enter a name and press **Add**. The saved collection appears
   on the right. **Edit** opens a saved figure for geometry changes or renaming;
   press **Save changes** to commit. **Delete** removes a saved definition and
   **Undo collection change** restores the previous collection.

**New figure** starts a blank draft. **Use current image** copies your main
image (or active CSV row) into the custom editor. **Back to drawing** restores
that main image, its selection and undo/redo history. Custom editor changes
never modify the main image or its CSV row/review status. Updating or deleting
saved definitions never alters copies already inserted into drawings.

The collection and the latest editor draft autosave in this browser. Draft
changes only enter the collection when you press Add / Save changes. Switching
to New figure or Edit loads that requested draft; save your changes before
switching if you want to keep them in the collection. Returning to the main
workspace preserves the latest draft for reopening. Reloading while in the
studio opens the preserved main workspace; reopen the studio to resume its
draft. Existing collections from earlier releases remain compatible.

Collection **Import / Export** and replacement of same names are available only
in the studio. Export `custom-shapes.json` for backup, sharing or use on another
browser/device. Import validates the whole file before merging. Limits remain
100 saved figures / 10 MB per collection; built-in shape names are reserved.
Save/Load of an image or batch includes all instantiated geometry and works
without the originating collection. Export the collection separately to transfer
reusable definitions.

CSV accepts `custom:Your name` (or a saved name) in `shape`. Import the collection
in the studio first if needed. Custom rows support `id`, `shape`, `canvas_size`,
`canvas_width` and `canvas_height`; other nonempty columns are rejected because
a composed figure has no single parameter set. A blank canvas size preserves
the saved size. Size overrides fit the group; edit other properties during review.

```csv
id,shape,canvas_size
question_01,custom:My composed figure,1:1
question_02,custom:My composed figure,
```

### Updated workspace and tool shortcuts

The redesigned workspace preserves all 25 geometric shapes and adds 2 axes systems and all construction
and inspector options. In **Shape library**, choose **Triangles**,
**Quadrilaterals**, **Polygons & circle** or **3D solids**, then choose the specific
variant. Trapezoids and all six triangle variants remain available.
**Custom shapes** is the insertion-only dropdown; manage the collection in
**Custom shapes studio**. The collection restores at startup.

Construction tools are **single use by default**: pick all required targets and
finish one construction, then the mouse returns to normal selection/movement.
Turn on **Repeat tool** to keep constructing with the same tool. A failed pick
or invalid construction leaves the tool available for correction. Shape tiles
add one shape immediately and select it for editing; they never arm a drawing
tool. Repeat mode is a session preference and defaults off on a fresh reload.

- **Esc** or **Select / move** cancels the tool, incomplete picks and selection.
  Completed geometry stays. Esc works while an input has focus.
- **Ctrl+Z** / **Ctrl+Y** undo/redo edits; **Ctrl+Shift+Z** also redoes.
- **Delete** / **Backspace** removes the selected shape outside inputs.
- Label dragging respects global/per-shape locks and linked/separate languages.

CSV batches now appear as a **vertical stream of bilingual image cards**.
Click an inactive card or its **Edit image** button to edit it. The tools and
inspector apply to the selected image. Scrolling alone keeps the selected image
and its edits. Previous/Next and the image selector remain available and scroll
to the chosen card. Inactive cards show static previews; only the active card
has a live editor. Virtualization mounts only visible cards plus a small buffer,
while all 200 row documents, histories and review flags remain in the stores.
Save/Load/Autosave and ZIP export still include every image, including offscreen
images. **Return to single image** pauses the batch without losing it.

Validation: `npm test`, `npm run build`, and browser scripts in `e2e/`.
`e2e/workspace.mjs` checks single/repeated tools, Esc, 200-card virtualization,
per-row edits/undo, Save/Autosave reload and responsive layout. The existing
CSV/solid/custom scripts cover collection and bilingual PNG/SVG ZIP regressions.


### Axes — 2D and 3D

Choose **Axes** in the shape library, then **2D axes** or **3D axes**. Select its
layer to edit it in the right panel. Generic geometry constructions remain
available for geometric shapes; coordinate tools live in the axes panel.

- 2D includes five length presets: equal signed lengths, positive longer,
  negative longer, X+ / Y− longer, and Y+ / X− longer.
- 3D includes an equal preset plus all 20 choices of three longer signed rays.
  Set the long/short lengths before applying. Presets set the coordinate ranges.
- Enter each axis minimum and maximum, then **Apply ranges**. Ranges include
  zero and stay within −1000…1000; changing a range cannot strand existing points.
- **Numbered axes** toggles ticks and numbers. **Grid / tick step** sets their
  spacing; there is a maximum of 200 intervals per axis. **Square grid** is a 2D
  option. Grid clicks snap to multiples of the step; typed coordinates can use
  fractional values. Without a grid, clicks place a point at the clicked location.
- 3D uses X diagonally left, Y horizontally right and Z vertically up. It has
  no square grid. For mouse placement, choose a plane and fix the third coordinate;
  this removes the ambiguity of depth in a flat image. Change the placement plane
  or level between picks if needed. Clicking an existing point uses its exact
  spatial coordinates. Overlapping projected points require a view change or
  typed coordinates.
- **Pick point / line / vector** uses either preview. A line is infinite
  and clipped to the coordinate range; a vector runs from its start to its end.
  New planes use equations, not picked corners.
- **Add by coordinates** provides one or two coordinate rows for the same
  constructions. English and Arabic digits are accepted. Existing endpoints are
  reused; validation happens before any points or constructions are committed.
- Coordinate labels can appear beside or below a point. Click a point's entry to
  edit its name, position, name visibility and coordinate label settings. Point
  edits also validate dependent planes and lines. Deleting a point removes its
  attached constructions. Undo restores the complete edit.
- Axes tools obey **Repeat tool**, single-use completion and **Esc**. **Undo pick**
  removes the last incomplete pick. Label size scales with the drawing and still
  follows the font slider. Locks, separate Arabic/English label positions and
  reset controls apply to axes labels too.

Save/Load/Autosave, custom templates, duplication, CSV review and bilingual
PNG/SVG export include all axes content. CSV IDs are `axes-2d` and `axes-3d`,
with range parameters `xMin`, `xMax`, `yMin`, `yMax`, `zMin`, `zMax`:

```csv
id,shape,params
axes_question_01,axes-2d,xMin=-4;xMax=8;yMin=-8;yMax=4
axes_question_02,axes-3d,xMin=-5;xMax=5;yMin=-5;yMax=5;zMin=-4;zMax=8
```

Axes settings can be adjusted during review, or saved in a custom template and
reused via `custom:Template name`. Limits: 200 points, 200 lines/vectors and
200 plane patches per axes system. Invalid inputs, duplicate points/lines,
missing references, coincident endpoints, collinear/concave corners and
non-coplanar planes are rejected without changing the drawing or Undo history.

`tests/axes.ts` checks coordinate geometry and persistence; `e2e/axes.mjs` checks
the UI, mouse placement, Arabic inputs, validation, studio, autosave, export and
responsive layout. The top navigation now reads **Go to Custom shapes studio**;
**Back to drawing** keeps a readable text/background contrast on hover.


### Axes equations and origin update

**Show origin zero** independently controls the zero label. Unlock labels to drag
it in either preview; linked/separate language positions, Reset labels and Undo
work as for other labels. 2D Y numbers are on the left. The fixed 3D layout is X
(س) diagonally left with numbers below, Y (ص) horizontally right with numbers below,
and Z (ع) vertically up with numbers on the left. Existing view metadata is kept
for project compatibility, but the coordinate projection now uses this layout.

In **Add by equation**, choose:
- 2D **Line**: enter a, b, c for `a*x + b*y = c`. For `y = 2x + 1`, use a=-2,
  b=1, c=1; for `x = 2`, use a=1, b=0, c=2.
- 3D **Line**: enter the origin and direction for `(x,y,z) = origin + t*direction`.
  The origin may lie outside the ranges if the infinite line intersects the box.
- **Vector**: enter start point (default zero) and components; the endpoint is
  start + components. Both endpoints must fit the coordinate ranges.
- 3D **Plane**: enter a,b,c,d for `a*x + b*y + c*z = d`. The rendered polygon is
  the plane's intersection with the coordinate box (up to six corners).

These are structured equation fields, accepting Arabic/English numbers, rather
than unrestricted text formulas. Zero directions/normals, malformed values,
non-intersecting equations and duplicate equation objects are rejected atomically.
New equations do not create extra named endpoint points. Delete an equation from
its list. Save/Load/Autosave, custom copies, Undo and bilingual exports include it.
The old four-point plane creation controls are removed; previously saved plane
patches still load and render without losing their geometry.


### Dragging, resizing and right-angle marks

Resizing now continues beyond the former 1000% cap. Scale fields and CSV scale
percentages accept the same expanded range (10–1,000,000,000%). The upper bound
is a numeric safeguard; very large shapes can extend outside the canvas. Use
**Fit** to bring them back into view. Each completed drag remains one Undo step.

Releasing the pointer outside the image ends movement/resizing. Losing pointer
capture, a cancelled pointer, window focus or a hidden page also ends the drag;
returning to the image without pressing cannot resume it.

Right-angle corner marks stay visible by default when a median, altitude or
other construction splits the corner. In the shape's **Vertex names / Labels**
controls, **Hide marks split by constructions** restores automatic suppression.
The tooltip explains the choice. **Right-angle marks** still toggles all corner
marks. This option is saved, autosaved, copied into custom figures and included
in bilingual exports; older projects default to keeping split marks visible.

Regression coverage: `tests/drag-marks.ts` and `e2e/drag-marks.mjs`.

### Function curves on 2D axes

Select 2D axes, then use **Function curves** in the right panel. Type any expression in `x`:

| Write | Meaning |
| --- | --- |
| `x^2 - 3x + 1`, `2x`, `3(x+1)`, `(x+1)(x-1)` | powers, implicit multiplication (a number after a factor is not allowed: write `2*x`, `x^3`) |
| `sin(x) cos(x) tan(x) cot sec csc asin acos atan sinh cosh tanh` | trigonometry in radians |
| `sqrt(x) cbrt(x) abs(x) exp(x)`, `e^x`, `pi` | roots, absolute value, exponentials, constants |
| `ln(x)` | natural logarithm |
| `log(x)` | logarithm base 10 |
| `log_2(x)`, `log_e(x)`, `log(x, 2)` | logarithm to any positive base other than 1 (second argument of `log` is the base) |

Functions combine freely: `x*ln(x)`, `sin(x)/x`, `ln(sin(x)+2)`, `sqrt(x)+ln(x-1)`, `e^(-x^2)`, `log_2(x+3)-1`.
Arabic digits, `س` for x, `^`/`**`/`²`, and a leading `y =` or `f(x) =` are accepted.

Behavior: the domain comes from the expression itself (`ln(x)` needs x > 0). Undefined parts are skipped; the
curve is broken at poles and jumps (`1/x`, `tan(x)`) instead of joining branches; removable points
(`sin(x)/x` at 0) stay connected. Optional **Domain from/to** accept constants such as `-pi`. The curve is cut at the
axis ranges, with arrowheads where it leaves the axes (not at ends cut short by its own domain). Label text defaults to
`f(x), g(x)…` and is draggable; in the Arabic image `f` is drawn as `د` and `x` as `س`.

Implementation: `src/core/functions.ts` (tokenizer + recursive-descent parser, no `eval`/`Function`; adaptive sampling;
clipping), data in `axes.functions` (`AxisFunction`, optional, so old files still load), validation in `validateFunctions`,
UI in `components/FunctionEditor.tsx`, drawing in `AxesSvg.tsx`. Tests: `tests/functions.ts`, `e2e/functions.mjs` (port 4180).

### Snapping to crossings when adding a point

With **Point on side** (or **Free point**) active, every place where two sides / construction lines cross in their
interiors shows a small blue ring. Move the pointer close to it and a highlighted circle appears: clicking creates an
**intersection point** there (named like any other point). Move away and the tool behaves as before (a point on the
side, snapping to ¼ ½ ¾). Crossings that already have a point (vertices, ends of lines, existing points) are not
offered. The point is stored as `{t:'cross', a,b,c,d}` (intersection of line a–b with line c–d), so it stays on the
crossing when the figure is resized, rotated or its dimensions change. 2D figures only (not solids, circles or axes).
Code: `src/core/intersections.ts`, hotspots in `SceneSvg.tsx`, click handling in `Preview.tsx`.

### CSV import uses the current style

Images imported from CSV start with the current drawing's Line weight, Label size and Figure size (previously always
the defaults, which made CSV images look thicker/different when the single image had been adjusted).

### Arabic minus sign position on axes

2D/3D axes panel → **Arabic: put the minus sign after the number (٥−)**. Off (default) writes −٥, on writes ٥− in the Arabic image only.
