"""Build docs/Nagwa-Figure-Studio-User-Guide.pdf — how to use the site, not how to run it."""
from pathlib import Path
from fpdf import FPDF

FONT = Path(r"C:\Windows\Fonts\segoeui.ttf")
FONT_B = Path(r"C:\Windows\Fonts\segoeuib.ttf")
FONT_I = Path(r"C:\Windows\Fonts\segoeuii.ttf")
OUT = Path(__file__).with_name("Nagwa-Figure-Studio-User-Guide.pdf")

SECTIONS: list[tuple[str, list[str]]] = [
    (
        "What Figure Studio is for",
        [
            "Figure Studio is the drawing workspace for exam and slide figures. You build one picture and always see two matching canvases: Arabic on the left, English on the right. Geometry is shared. Names, digits, force labels, and units follow each language.",
            "The exported files are white-background figures ready for questions and slides. Nothing you draw here is a construction sketch for yourself only — what you see in the two previews is what Export writes.",
        ],
    ),
    (
        "How the screen is laid out",
        [
            "The window has four areas you will use all the time:",
            "- Top bar — switch studios, set the file name, save or load a project, and export images.",
            "- Left sidebar — Setup, Shapes, and Constructions. This is where you pick what to add.",
            "- Centre — the drawing workspace: tool strip, then the Arabic and English canvases side by side.",
            "- Right inspector — the selected object: dimensions, labels, constructions, and transform (move, rotate, scale).",
            "A yellow hint under the canvases tells you the next click when a tool is active.",
        ],
    ),
    (
        "Top bar",
        [
            "File name becomes the export name: name_ar.png and name_en.png (or SVG). The size pill next to it is the canvas in pixels.",
            "Save downloads the current project. Load opens a saved project. Autosave also keeps the last drawing in this browser.",
            "Export opens PNG, SVG, or both, at 1x or a higher pixel ratio. Use it when the figure is finished.",
            "Go to Custom shapes studio leaves the main drawing so you can build a reusable figure. Go to Picture stamps studio is where you turn a photo into a shape. Both have Back to drawing.",
            "CSV batch (when you use it) loads a list of figures from a spreadsheet so you can review and export many images in one go.",
        ],
    ),
    (
        "The strip above the canvases",
        [
            "Select / move (Esc) — drop the current tool and drag shapes or labels instead.",
            "Repeat tool — keep the same construction after each completed item, instead of it turning itself off.",
            "Undo / Redo — step backward or forward. Also Ctrl+Z and Ctrl+Y (Ctrl+Shift+Z redo).",
            "Fit — centre everything and scale it to the image.",
            "Unlocked / Locked — lock all labels so a drag cannot nudge a letter by accident. Each shape can also be locked on its own in the inspector.",
            "Linked labels / Separate labels — Linked (default) keeps Arabic and English label positions together. Separate lets you nudge a label on one language only; the geometry stays shared.",
            "Reset labels — put every dragged label back on its default spot.",
            "Moon / sun — dark or light interface. The figures stay white.",
            "Large view — hide the side panels and enlarge both canvases.",
        ],
    ),
    (
        "Left sidebar: Setup",
        [
            "Canvas — pick 3:4, 4:3, 1:1, or 16:9, or type width and height in pixels. This is the size of the exported image.",
            "Style — line weight, label size, how large the figure sits on the canvas, italic English letters, Arabic D as ء instead of د, stretching ج ح خ ه, and Arabic letter A as أ or the looped exam alif.",
        ],
    ),
    (
        "Left sidebar: Shapes",
        [
            "Families along the top mix in one drawing: Triangles, Quadrilaterals, Polygons & circle, 3D solids, Axes, Lines, Mechanics. Click a tile to place that body on both canvases.",
            "Click a placed shape to select it. Drag the body to move it. Corner handles scale it (Shift = keep proportions). The rotate handle turns it (Shift = 15° steps). Dragging the body with Shift constrains movement to one axis.",
            "Delete or Backspace removes the selected shape. Duplicate lives in the inspector.",
            "Below the families: Texts, Symbols, Picture stamps, and Custom shapes. Open a section, then click an item to stamp it on the drawing.",
        ],
    ),
    (
        "Lines (Shapes → Lines)",
        [
            "These tiles draw without selecting a shape first.",
            "Line — two clicks. On empty canvas this is a free line you can move, rotate, and scale as one object. Snapped onto another body it stays a construction on that body.",
            "Force — two clicks for a force arrow. Arrow placement can be Auto (middle when free, end when it joins two points on the same body). Options: dashed, arrow position, line weight. Smart forces pick F / ق numbering.",
            "Circular line — two points and ¼ / ½ / ¾ of a circle, plus which side.",
            "Free poly line (straight or curved) — each click adds a vertex and draws the next side immediately. Click near the first point to close a polygon. Press Enter or Finish line when you are done (not double-click). The result is one bulk shape: scale it, rotate it, and in the right panel edit Vertices, Closed polygon, Dashed, and Smooth curve.",
        ],
    ),
    (
        "Left sidebar: Constructions",
        [
            "Select a figure first. Tools then appear in Points, Lines, Circle, and Marks. Follow the yellow prompts and click the canvases.",
            "Typical points: Point on side (snaps near quarter, half, three-quarters), Free point, 9-position point (anchors), Midpoint, Point from a point (angle and distance, or stop where it meets the figure).",
            "Typical lines: Segment between two points, circular arc, perpendicular, altitude, median, bisector, parallel, extend a side, radius, diameter, tangent.",
            "Marks: ticks / parallel arrows, right-angle marks, and mechanics attachments (wall on ground, hinge on rod, particle or block sitting on a plane).",
            "A construction on another shape is not a free object: it follows that body. Turn Repeat tool on if you need several of the same mark.",
        ],
    ),
    (
        "Right inspector",
        [
            "The layers list at the top picks which object you are editing.",
            "For a geometry body: side lengths, angles, vertex names, show/hide labels, lock, duplicate, delete, and transform (offset, rotation, scale).",
            "For a free polyline: Closed polygon, Dashed, Smooth curve, Vertices (number of corners), plus the same transform.",
            "Construction rows wrap in this narrow panel: name, length, dashed, force options, and delete.",
            "Axes have their own inspector: ranges, Spacing (gap between ticks), Steps (the number written on each tick), grid, tick labels such as π, and the function list.",
        ],
    ),
    (
        "The two canvases",
        [
            "Work on either Arabic or English — clicks apply to the shared figure. Review both before you export.",
            "Hotspots (vertices, edges, anchors) light up when a tool wants a click. Empty-canvas clicks place free lines and polylines in world space.",
            "Double-click a label to reset that one label. Drag a label when Unlocked to fine-tune it.",
        ],
    ),
    (
        "Texts on the figure",
        [
            "Shapes → Texts → New text, or the composer bar above the canvases. Write Arabic and English yourself; the app does not translate.",
            "Math uses the same style as the question preview: wrap TeX in single backticks, for example `x^2` or `\\frac{\\text{Area}}{5}`. Connected words go in \\text{...}. The looped alif in math is \\alef.",
            "A text object is a free shape: drag, scale, and rotate it. It has no constructions.",
        ],
    ),
    (
        "Axes and graphs",
        [
            "Place 2D or 3D axes from Shapes. Spacing is the gap between ticks. Steps is the value written on the first tick after 0, then 2×, 3×, and so on. Apply to X, Y, Z, or all. The square grid follows those ticks.",
            "Tick labels as π, θ, and similar can target one axis. 2D curves use those tick values: with π on X and a tick at ½, sin(x) peaks at ½π.",
            "Add y = f(x) in the axes inspector: x^2, 2x, sin(x), ln(x), log(x), log_2(x), sqrt(x), abs(x), e^x, pi. Undefined pieces and jumps are broken (1/x, tan(x)). Arabic curve names: د(س), م(س), ق(س).",
        ],
    ),
    (
        "Mechanics",
        [
            "From Shapes → Mechanics place particle, block, rod, pulley, ground, incline, wall, hinge, and similar catalog bodies. You can mix them with geometry on the same figure.",
            "Turn on the 9 anchors from the left Constructions pad when you need snap points; they stay off until you enable them.",
            "A particle or block on a support sits as a library shape (hollow particle). Force arrows use F in English and ق in Arabic, with RTL numbering on the Arabic canvas.",
        ],
    ),
    (
        "Symbols, pictures, and custom shapes",
        [
            "Symbols are ready-made vector stamps. Import a symbols library, then click a card to place one. You do not upload photos into Symbols.",
            "Picture stamps are photos used as shapes. Open Picture stamps studio, Upload from this computer, wait for the transparent preview, name it, Add as picture shape, then Insert in drawing (or pick it under Shapes → Picture stamps). White exam scans drop the background automatically. Photographs use a stronger background cut when the picture service on this machine is connected — the studio status line tells you. You can still turn GrabCut refine on or off for photos. The placed stamp moves, rotates, and scales like any free shape.",
            "Custom shapes studio: build a figure on the two previews, name it, Add to the collection. Back in the drawing, Shapes → Custom shapes inserts an independent copy.",
        ],
    ),
    (
        "Labels, lock, and language",
        [
            "Vertex letters are stored as English A, B, C… and drawn as أ ب ج… on Arabic (looped alif if you chose that style). Point D can be ء. Circle centre O is م in Arabic.",
            "Digits, decimal marks, and units localise on the Arabic canvas. Force names follow F / ق.",
            "Unlock, drag a label, then lock again so later drags do not spoil the layout. Reset labels restores defaults.",
        ],
    ),
    (
        "Keyboard and mouse shortcuts",
        [
            "Esc — select / move; cancel the current tool.",
            "Enter — finish a free polyline (or click Finish line).",
            "Delete or Backspace — delete the selected shape.",
            "Ctrl+Z — undo. Ctrl+Y or Ctrl+Shift+Z — redo.",
            "Shift while placing a force, line, polyline side, or point-from-a-point — snap to 0° / 45° / 90° (and a guide parallel to an incline when a body sits on one).",
            "Shift while dragging a shape — move on one axis only.",
            "Shift while scaling — uniform scale in 5% steps.",
            "Shift while rotating — 15° steps.",
            "Shift on a midpoint mark — mark only the clicked piece of a split side.",
            "Double-click a label — restore that label’s default position.",
        ],
    ),
    (
        "Saving and exporting",
        [
            "Save keeps a project file you can Load later. Autosave remembers the last drawing in this browser.",
            "Export writes the Arabic and English images using File name. Check both canvases, including labels, before you export.",
            "In a CSV batch, review each row, then Export batch ZIP for PNG, SVG, or both.",
        ],
    ),
]


class Guide(FPDF):
    def header(self):
        if self.page_no() == 1:
            return
        self.set_font("Ui", "", 9)
        self.set_text_color(90, 96, 110)
        self.set_x(self.l_margin)
        self.cell(self.epw, 8, "Figure Studio  ·  User guide", align="L", new_x="LMARGIN", new_y="NEXT")
        self.ln(4)
        self.set_text_color(0, 0, 0)

    def footer(self):
        self.set_y(-14)
        self.set_font("Ui", "", 9)
        self.set_text_color(90, 96, 110)
        self.cell(0, 8, str(self.page_no()), align="C")
        self.set_text_color(0, 0, 0)


def write(pdf: Guide, text: str, h: float = 5.8, indent: float = 0) -> None:
    pdf.set_x(pdf.l_margin + indent)
    pdf.multi_cell(pdf.epw - indent, h, text)


def main() -> None:
    pdf = Guide(format="A4", unit="mm")
    pdf.set_margins(18, 20, 18)
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_font("Ui", "", str(FONT))
    pdf.add_font("Ui", "B", str(FONT_B))
    pdf.add_font("Ui", "I", str(FONT_I))
    pdf.set_title("Figure Studio user guide")
    pdf.set_author("Figure Studio")
    pdf.add_page()
    pdf.set_font("Ui", "B", 22)
    write(pdf, "Figure Studio", 10)
    pdf.set_font("Ui", "", 13)
    pdf.set_text_color(50, 56, 70)
    write(pdf, "User guide — How to draw bilingual exam figures", 7)
    pdf.set_text_color(0, 0, 0)
    pdf.ln(4)
    pdf.set_font("Ui", "", 11)
    write(
        pdf,
        "This guide is for people who draw in Figure Studio. It explains what the site can do, how to move around the workspace, and which clicks and keys to use. It is not a setup or installation manual.",
        6,
    )
    pdf.ln(2)

    for title, blocks in SECTIONS:
        pdf.set_font("Ui", "B", 14)
        pdf.ln(3)
        write(pdf, title, 8)
        pdf.set_font("Ui", "", 11)
        for block in blocks:
            if block.startswith("- "):
                write(pdf, "•  " + block[2:], 5.6, indent=5)
            else:
                write(pdf, block, 5.8)
                pdf.ln(1)
        pdf.ln(1)

    pdf.output(OUT.as_posix())
    print("wrote", OUT, OUT.stat().st_size)


if __name__ == "__main__":
    main()
