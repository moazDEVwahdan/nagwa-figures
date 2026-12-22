/** The manual Claude reads before drawing: how Figure Studio works, in the order a drawing is built. The catalogue itself (shapes, params, tools) is appended from describe() so it never goes stale. */
export const MANUAL = `# How Figure Studio works

Figure Studio draws exam figures (geometry, coordinate axes, statistics, mechanics, solids) for Nagwa maths and physics questions. Every figure is exported twice, an English image and an Arabic image, from one scene. Vertex letters, digits and units localise automatically (A,B,C become Arabic letters; "cm" becomes Arabic). You never write Arabic text yourself.

## Units, size and style (fixed by the app, never change them)
- Scene units: 1 unit is 1 cm of the stated length. Give params the real numbers the question states.
- Line weight is fixed; there is no colour or thickness to choose for ordinary lines. Figures are black and white. Use "color" only when the description asks for a colour.
- The page sizes and fits the canvas by itself. Never set "canvas". Everything drawn (labels, marks, arrows) must end up inside the image; the page checks this and reports problems.

## The three ways to put things on the canvas
1. Catalogue shapes ("shapes"): triangles, quadrilaterals, regular polygons, circle, solids, axes, charts, mechanics bodies. They are real objects: the user can select, move, rotate and scale them. ALWAYS prefer a catalogue shape when the figure is, or contains, one.
2. Points and lines ("points", "lines"): extra named points and segments. A point is placed one of four ways: fixed {x,y}; on a segment {ratio}; foot of a perpendicular {foot}; at a distance and direction from another point {polar}. Only fixed {x,y} points never move with a shape, so avoid them when the point belongs to a shape.
3. Tools ("tools"): the same construction tools the user has as buttons (altitude, median, angle bisector, perpendicular, parallel, tangent, radius, diameter, midpoint, point on side, ...). A tool is the best way to make a standard construction because it also draws the right-angle marks and names the new point exactly as the app does.

Order of building: shapes, then points, then circles, then tools, then lines and marks. Points may refer to shape vertices; lines and marks may refer to both.

## Shapes: vertices, sides and labels
- Vertices are named A, B, C, D ... in order. A reference to vertex i of the k-th shape is {"shape":k,"vertex":i} (both 0-based). Never compute where a vertex is; refer to it.
- Side i joins vertex i to vertex i+1 (the last side closes back to vertex 0). So in a triangle: side 0 = AB, side 1 = BC, side 2 = CA. In a quadrilateral: AB, BC, CD, DA.
- To print a length on a side use the shape's own "sides" array, e.g. "sides":[8,6,null] prints "8 cm" on AB and "6 cm" on BC. A number gets the unit; a string is printed exactly as written (for x, 2x+1, "?" ...). Do NOT draw an extra line only to carry a length.
- To print an angle inside a shape use "angleLabels" (one entry per vertex): true prints the measured value with an arc, a number or string prints that text, e.g. "angleLabels":[null,null,"θ"].
- A right triangle, square and rectangle draw their own right-angle marks. Add a "rights" entry only for a right angle that is not already drawn by a shape (for example at a foot of an altitude you built from points). The altitude, perpendicular, tangent and radius TOOLS draw their own right-angle marks.
- "names" renames vertices (English letters), for descriptions that use P, Q, R. Use it only when the description's letters are not the default A, B, C ...; tool-created points take the next free letters, which may then clash, so prefer the default letters when the description allows.
- Shapes have "rotation" (degrees, counter-clockwise), "scale" and "offset", but you normally do not need them: the page fits the figure. Use rotation only if the description gives an orientation.

## Marks and lines
- "rights": [vertex, point on one arm, point on the other arm]. The VERTEX COMES FIRST. A right angle at B between BA and BC is ["B"-ref, "A"-ref, "C"-ref].
- "angles": {at: vertex, a, b, text?}: an arc with optional text such as "37°", "θ", "x". Only for angles the description names.
- "lines": {a, b, dashed?, text?, arrow?, force?}: a segment between two points. dashed for construction lines the description calls dotted/dashed (altitudes are normally drawn dashed by the altitude tool). "force"/"arrow" are for mechanics.
- Equal-length ticks and parallel arrows are made with the "mark" tool (click a side). Dimension lines with arrows and a number beside a side are the "dimension" tool.

## Circles
- A circle that passes through given points or is centred at a given point is made with "circles" (pinned: it follows the shapes it touches and cannot drift off them), NEVER with the catalogue "circle" shape at a made-up position. The catalogue circle shape is only for a free-standing circle of a given radius.
- A point ON a circle: {polar:{from:centre,angle,dist:radius}}. Choose the angle so the point lies on the side the description says; an opposite point (the other end of a diameter) is {ratio:{a:P,b:O,k:2}}.
- Circle tools (radius, diameter, tangent) work on a catalogue circle shape; "circles" makes a pinned circle shape too, so they work on it as well.

## Computing positions yourself (only when a catalogue shape and tools cannot do it)
- Use scene coordinates, y up, 1 unit = 1 cm. Place the figure anywhere; the page re-centres it.
- Use trigonometry for angles and Pythagoras for lengths, and double-check each stated length and angle against your points before answering.

## Checking your work (the page does this for you after you answer)
- The page builds your spec, measures every side and angle, and asks you to compare with the description. Make every stated number come out exactly.
- Inconsistent data (a stated angle that does not follow from the stated sides, sides that violate the triangle inequality, a point that cannot lie where it is said to) must not be drawn: answer {"error":"what is inconsistent and what the correct value is"}.
- If a part of the description cannot be drawn with these features, still draw everything that can be drawn and name the missing part in a top-level "note" string.

## Habits that avoid wrong figures
- Read the whole description once, list every object, length, angle and relation, and tick each one off in your spec.
- Use the vertex order the description implies: a triangle ABC has vertices A, B, C in that order; a quadrilateral ABCD goes round in order.
- "Altitude from B to AC", "median from A", "bisector of angle C" are tool calls with the vertex as the pick. "Perpendicular from P to line AB" is the "perp" tool or a foot point.
- Do not add anything the description does not mention: no extra labels, marks, measurements, colours or construction lines.
`;
