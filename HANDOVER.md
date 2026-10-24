# HANDOVER — Nagwa Figure Studio

> **للشات الجديد (Claude):** اقرأ الملف ده كله قبل أي كود. المستخدم **مطوّر محتوى تعليمي (Math) في شركة Nagwa** وبيتكلم **عربي مصري**؛ رد عليه بالعربي واكتب المصطلحات التقنية بالإنجليزي. المشروع ده اتبنى على عدة مراحل في شات سابق، وأنت بتكمل من نفس النقطة وبنفس عقلية البناء (مراحل صغيرة قابلة للتجربة، تحقق فعلي بمتصفح headless، تسليم `nagwa-figures.tar.gz` بعد كل مرحلة). الملفات المصاحبة المفروض تكون معاك: `nagwa-figures.tar.gz` (فيه الكود وهذا الملف) و`Sample.pdf` (صور من نظام Nagwa QMS، المرجع البصري لشكل الصور المطلوبة). لو `Sample.pdf` مش مرفق اطلبه من المستخدم.

---

## 1. فكرة المشروع

أداة ويب (موقع) داخلية بتولّد **صور (Figures) للمحتوى التعليمي**: أشكال هندسية، محاور ودوال، رسومات ميكانيكية، مركبات كيميائية، دوائر كهربية… الصور بتتحط جوا **سلايدات الشرح والأسئلة** على نظام Nagwa (QMS)، وكل سلايد/سؤال له ID خاص على سيستم الشركة.

- كل صورة بتتولد **بنسختين: عربي وإنجليزي** من نفس الشكل (نفس الهندسة، الحروف والأرقام والوحدات بتتغير).
- **خلفية بيضاء دايمًا.**
- المستخدمين: فريق Development و Content Development لكل مادة (عدد قليل، مش public).
- الأولوية الحالية: **الماث (Grades 10–12)** ثم باقي الـ Grades ثم باقي المواد.

### 1.1 أنواع اللغة (مهم جدًا)
1. **عربي خالص:** الحروف والأرقام والرموز والعلامات كلها عربية (أ ب ج، ١٢٣، سم، ٫).
2. **إنجليزي خالص.**
3. **مختلط (Mixed):** الأرقام والرموز والعلامات إنجليزي، والكتابة وشرح الإجابات عربي (مثال: `المساحة = الطول × العرض` ثم `= 3×4 = 12 cm²`). **مش مطلوب في Grades 10–12** لكن لازم يتحط في الحسبان في التصميم (راجع 6.5).

الكود الحالي ينفّذ النوعين الأول والتاني فقط.

---

## 2. متطلبات بيئة الشركة (غير قابلة للتفاوض)

| المتطلب | التنفيذ |
|---|---|
| **صفر تكلفة** (لا APIs مدفوعة، لا AI tokens، لا خدمات خارجية) | الأداة Static Web App بالكامل، الرسم والتصدير في المتصفح |
| **Self-contained على سيرفر الشركة** | الـ build الناتج `dist/` ملفات ثابتة تتحط على nginx (أو أي static host) |
| **Secure ومفيهاش ثغرات تهاجم السيرفر** | مفيش backend/DB/uploads، فمفيش كود بيشتغل على السيرفر. CSP صارمة، مفيش CDN ولا خطوط خارجية، مفيش `eval`، مفيش `innerHTML` بمدخلات المستخدم (الوحيد المستخدم `dangerouslySetInnerHTML` لـ `<style>` فيه CSS الخطوط المدمجة من الكود نفسه) |
| الاستخدام الداخلي | يتحط خلف VPN / SSO الشركة، و`npm audit` قبل كل release |
| المستخدم DevOps Engineer | يقدر يثبّت أي حاجة، Node.js 22 متاح عنده |

Headers مقترحة لـ nginx (موجودة بالكامل في `README.md`): `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`)، `X-Content-Type-Options`، `Referrer-Policy`، `X-Frame-Options`. الـ `'unsafe-inline'` للـ style لازم عشان React inline styles و`<style>` المدمج في الـ SVG المُصدّر.

---

## 3. المراحل الرئيسية للمشروع (خطة المستخدم)

| # | المرحلة | الحالة |
|---|---|---|
| 1 | بناء الموقع لوكال حوالين الماث (Grades 10, 11, 12) | **جارية** — شغل الـ Category 1 (أشكال وإنشاءات) متنفذ؛ باقي الـ Categories لسه |
| 2 | تجربة المرحلة 1 وإصلاح المشاكل، خصوصًا العربي (رموز وعلامات) | لسه |
| 3 | إضافة Grades 7, 8, 9 | لسه |
| 4 | إضافة Grades 1→6 | لسه |
| 5 | رفعه على السيرفر لتيم الماث كله | لسه |
| متقدمة | باقي المواد (كيمياء: بنزين/مركبات، فيزياء: دوائر كهربية…) | لسه |

### 3.1 الـ 5 Categories في الماث (Grades 10–12)
1. **أشكال هندسية وإنشاءات** ← *متنفذ (2D)*، الـ 3D لسه.
2. **هندسة فراغية وتحليلية.**
3. **محاور ودوال.**
4. **رسوم ميكانيكية** (حركة أجسام، اتزان).
5. **رسم حر:** تجميع لأغلب الأشكال السابقة (مثال: حدود متتابعة كل حد جوا دايرة وبينها أسهم عليها `+2`). Grades الأصغر هتحتاج حاجات أقل بس الرسم الحر عندها أكبر.

### 3.2 المراحل الفرعية جوا المرحلة 1 (Category 1)
- **(أ)** 2D + labels + Export ← **تم**
- **(ب)** الإنشاءات والنقط والـ validation + الـ Lock ← **تم**
- **(ج)** الـ 3D (مكعب، متوازي مستطيلات، كرة، مخروط، هرم، منشور، أسطوانة) ← **تم — راجع التحديث الأخير**

### 3.3 مطلوب بعد Category 1 (التصميم لازم يكون مهيأ ليهم)
1. **رفع CSV:** كل صف = صورة. الأداة تولّد الصور بأشكال ابتدائية بمحتوى الصف (نوع الشكل، أبعاده…)، والمستخدم يعدي على صورة صورة يكمل الشغل. عمود المقاس يتضاف (نفس فكرة المقاس اليدوي).
2. **Custom shapes:** المستخدم يحفظ شكل مركّب بإسم ويعيد استخدامه من غير ما يبنيه من الأول، وممكن يكتب اسمه في عمود نوع الشكل في الـ CSV.

---

## 4. المنفّذ فعليًا (بالتفصيل)

### 4.1 الخطوة (أ): 2D + Labels + Export
- **الأشكال (SHAPE_DEFS):**
  - *مثلثات:* متساوي الأضلاع، متساوي الساقين (قاعدة + ساق)، مختلف الأضلاع (بالأضلاع الثلاثة a,b,c مع رسالة لو مش بيكوّنوا مثلث)، قائم (ضلعين + اختيار رأس الزاوية القائمة A/B/C)، قائم متساوي الساقين، منفرج (ضلعين + زاوية B).
  - *رباعيات:* مربع، مستطيل، معين (ضلع + زاوية)، متوازي أضلاع (قاعدة + ضلع + زاوية)، شبه منحرف قائم، شبه منحرف متساوي الساقين.
  - *مضلعات منتظمة:* خماسي، سداسي، سباعي، ثماني، و`Regular n-gon` (3–20).
  - *الدائرة* (نصف قطر + مركز اختياري باسم).
- **الأبعاد للرسم فقط:** الصورة بمقاس ثابت والشكل بيتحجّم جواها تلقائيًا (`fitScene`: بيوسّط الشكل وبيحسب `viewScale` بنسبة `style.fill` الافتراضية 0.66 من الكانفس). ولو فيه أكتر من شكل بيتحطوا جنب بعض ومركز المجموعة هو مركز الصورة.
- **الحروف:** الأسماء بتتخزن كحروف إنجليزية كبيرة (canonical) وبتتحوّل في العرض (ar: أ ب ج د هـ و ز ح ط ي ك ل م ن / س ص ع لـ X Y Z). الإنجليزي يتعرض upper/lower (`caseMode`) وبـ italic اختياريًا. خيار `dAsHamza` يخلي D = ء بدل د. مركز الدائرة `O` في العربي = `م`.
- **التسميات:** أطوال الأضلاع (مع وحدة cm / سم قابلة للإيقاف + زرار "Fill from dimensions")، قياس الزوايا (تلقائي من الرسم أو نص حر) مع قوس، علامات الزاوية القائمة، نقط الرؤوس (Dots).
- **الأرقام والرموز في العربي:** `localizeText`: الأرقام → عربية هندية (٠١٢٣…)، `.` → `٫`، `-` → `−`، وأي حرف لاتيني مفرد → مقابله العربي (x→س).
- **التحريك:** سحب الشكل (Shift = محور واحد)، تدوير بـ 0/30/45/60/90/120/135/150/180 وزرار ± وزاوية حرة، تكبير/تصغير من الأركان بنسبة ثابتة (Shift = خطوات 5%) أو بحقل Scale %، Flip أفقي/رأسي، X/Y يدوي، Re-centre.
- **الصورة:** مقاس 3:4 (900×1200) افتراضي + 4:3 + 1:1 + 16:9 + W/H يدوي (200–4000).
- **التصدير:** PNG (1× أو 2×) أو SVG أو الاتنين، ZIP للنسختين `{fileName}_ar.png` / `{fileName}_en.png`، أو نسخة واحدة. الخطوط **مدمجة base64** جوا الـ SVG فالصورة تطلع واحدة على أي جهاز.
- **الواجهة:** Premium، Light/Dark للواجهة (الصور بيضاء دايمًا)، Sidebar بأقسام قابلة للطي، Tooltip بعد ~900ms (بيختفي بالضغط، والتاني بعد أول واحد بيظهر في 120ms)، Undo/Redo (Ctrl+Z / Ctrl+Y، حتى 100 خطوة)، Delete للحذف، Esc للإلغاء.

### 4.2 الخطوة (ب): الإنشاءات الهندسية
أدوات في الـ Sidebar (قسم Constructions). بتختار الأداة وتدوس على الشكل نفسه (نقط/أضلاع بتظهر كـ hotspots)، وشريط فوق الصور بيقول إيه المطلوب. ملف الأدوات `src/core/tools.ts`.

| المجموعة | الأدوات |
|---|---|
| Points | Point on side (على ضلع/دائرة، snapping لـ ¼ ½ ¾)، Free point، Midpoint، Point from a point (زاوية 0/30/45/60/… + مسافة، أو "until it meets the figure") |
| Lines | Segment، Extend a side (متقطع)، Perpendicular from a point، Perpendicular at a point، Altitude، Median (+ ticks)، Angle bisector، Parallel to a side (+ arrows) |
| Circle | Radius، Diameter، Tangent (+ radius + right-angle mark) |
| Marks | Ticks (تساوي أضلاع) / Parallel arrows |

**الـ Validation الذكي (في `tools.ts` → `Builder`):**
- يمنع نقطتين على نفس المكان (لو فيه نقطة موجودة يعيد استخدامها أو يرفض برسالة).
- يمنع خط مكرر، وخط واقع على ضلع/خط موجود ("AB is already a side", "… lies on the line … that is already drawn").
- العمود من نقطة موجودة على الخط نفسه ← خطأ برسالة.
- العمود اللي قدمه برا الضلع ← بيترسم على **الامتداد بخط متقطع** مع رسالة توضيحية (خيار "Foot must be on the side" يمنعه بدل ما يرسمه).
- الموازي/العمود اللي مبيقابلش الشكل ← خطأ.
- الإنشاءات اللي محتاجة مثلث (ارتفاع/متوسط) بترفض لو الشكل مش مثلث.
- نقط الإنشاء بتتسمّى تلقائيًا بأول حرف متاح (`NAME_POOL = 'ABCDEFGHIJKLMNXYZ'`).

**الإنشاءات "حية" (parametric):** النقطة بتتخزن كتعريف (`PointDef`) مش كإحداثيات، فلو غيّرت أبعاد الشكل أو حرّكته أو دوّرته كل الإنشاءات بتتحرك معاه صح. حذف شكل/نقطة بيحذف كل اللي معتمد عليه (`pruneUnresolved`).

### 4.3 الـ Lock وإعادة الوضع الافتراضي
- **زرار Locked/Unlocked** في الشريط العلوي (`lockAll`): بيقفل سحب **كل التسميات** (قياس الزوايا، الأطوال، أسماء النقط). **الافتراضي عند الفتح = Locked.**
- **Lock لكل شكل:** خانة "Lock this shape's labels" في الـ Inspector (`ShapeInstance.locked`) — بتشمل تسميات الإنشاءات التابعة لنفس الشكل.
- القفل على **التسميات فقط**؛ سحب الشكل نفسه شغال (والقيم الرقمية في الـ Inspector شغالة دايمًا).
- **Double-click** على أي تسمية = رجوعها لمكانها الافتراضي (مش شغال وهي مقفولة).
- **Reset labels** في الشريط العلوي (كل التسميات) وفي الـ Inspector (للشكل المحدد).
- السحب بيبدأ بعد 5px (`DRAG_THRESHOLD_PX`) عشان الضغطة العادية مش بتحرك حاجة، وكل سحبة = خطوة Undo واحدة.

### 4.3.1 تعديلات الجولة الأخيرة (بعد أول تجربة من المستخدم)
1. **الـ Tooltip كان بيظهر برا الصفحة (أقصى الشمال فوق):** السبب إن الـ wrapper متعمل له `display: contents` فمفيهوش box و`getBoundingClientRect()` بيرجع أصفار. الحل في `Tooltip.tsx`: القياس بيتم على **العنصر اللي جواه** (`firstElementChild`)، والـ tip بيتقلب جنب/تحت/فوق حسب المتاح (`tip-right | tip-left | tip-bottom | tip-top`) ويتقص جوا حدود الشاشة.
2. **قايمة options الأدوات:** بقت تظهر **تحت المجموعة بتاعتها** (مش في آخر قسم Constructions)، وليها عنوان:
   `rel-point` ← *Direction & distance*، `segment` ← *Line style*، `perp/altitude` ← *Foot placement*، `extend` ← *Extension*، `mark` ← *Mark style*.
   الكود: `ToolOptions({ group })` في `Sidebar.tsx` + الجدول `OPTION_TITLES`؛ بتظهر بس لو الأداة النشطة تبع نفس المجموعة (`TOOL_BY_ID[tool].group`).
3. **Remove all للإنشاءات:** في الـ Inspector → Constructions: زرار على العنوان (يمسح كل النقط والخطوط والعلامات، الأشكال تفضل) وزرار على كل قسم (Points / Lines / Marks). الأكشنز في `store.ts`: `clearConstructions / clearPoints / clearLines / clearMarks` (كلها بتعمل `push()` فـ Ctrl+Z يرجعها وبتعرض إشعار بالعدد). مسح **Points** بيمسح معاها الخطوط والعلامات اللي كانت بتستخدمها (`pruneUnresolved`)؛ مسح **Lines** بيسيب النقط.

### 4.4 التسميات التلقائية (Label placement)
`placeLabel` في `SceneSvg.tsx`: بيجرّب 8 مواضع حوالين النقطة ويختار الأبعد عن الخطوط والدواير، مع تفضيل الاتجاه للخارج (outward) وتجنب الاصطدام بتسميات اتحطت قبله. الإزاحات اليدوية بتتخزن كـ `nudge` (بالـ px، نسبة للموضع التلقائي) عشان إعادة الضبط ترجع للتلقائي. التسميات العربية أكبر 1.18× ولها فراغ رأسي أكبر (الخط العربي أعلى).

---

## 5. شكل ملفات المشروع

```
nagwa-figures/
├── HANDOVER.md              ← الملف ده
├── README.md                ← تشغيل + Deploy + headers nginx + ملخص الأدوات والـ Lock
├── package.json / package-lock.json   (ثبّت بـ npm ci لو عايز نفس النسخ)
├── index.html               ← فيه الـ CSP meta
├── vite.config.ts           ← base './' (يشتغل تحت أي sub-path)
├── tsconfig.json            ← strict
├── e2e/                     ← اختبارات Playwright (Python) شغالة على نسخة الـ preview
│   ├── lock_and_reset.py    ← Lock الكلي/لكل شكل + double-click + Reset
│   ├── tools.py             ← متوسط/منصّف/نقطة منتصف/مماس + رسائل الـ validation
│   └── tooltip_options_clear.py ← موضع الـ Tooltip، مكان options الأدوات، أزرار Remove all + cascade + undo
└── src/
    ├── main.tsx             ← entry + تحميل @font-face للواجهة
    ├── App.tsx              ← الشريط العلوي، ToolBar (الإشعارات)، Export menu، اختصارات الكيبورد
    ├── styles.css           ← كل الـ CSS (متغيرات light/dark في :root)
    ├── components/
    │   ├── SceneSvg.tsx     ← ⭐ الـ Renderer الوحيد (للمعاينة والتصدير) + label placement
    │   ├── Preview.tsx      ← تفاعل المعاينة: سحب/تكبير/اختيار hotspots للأدوات/double-click
    │   ├── Sidebar.tsx      ← Canvas، الأشكال، الأدوات، Style
    │   ├── Inspector.tsx    ← Layers، قوائم الإنشاءات، خصائص الشكل المحدد
    │   ├── Tooltip.tsx      ← Tooltip بتأخير (بيقيس العنصر اللي جواه لأن الـ wrapper display:contents، ويلزق في حدود الشاشة)
    │   └── ShapeIcon.tsx    ← أيقونة صغيرة مرسومة من هندسة الشكل الحقيقية
    └── core/
        ├── types.ts         ← ⭐ نموذج البيانات (SceneData, ShapeInstance, Ref, PointDef, ConLine, ConMark…)
        ├── shapes2d.ts      ← ⭐ تعريفات الأشكال (SHAPE_DEFS) + interiorAngles/sideLengths
        ├── scene.ts         ← newShape, toUnits/fromUnits, bounds, placeShape, DEFAULT_STYLE/CANVAS
        ├── world.ts         ← ⭐ حل الـ Refs/PointDefs لإحداثيات، boundaryHits، fitScene، nextName، pruneUnresolved
        ├── tools.ts         ← ⭐ أدوات الإنشاء + Builder (الـ validation)
        ├── store.ts         ← Zustand: الحالة + الـ actions + undo/redo + lock + clear* (مسح الإنشاءات بالجملة)
        ├── labels.ts        ← AR_MAP، أرقام عربية، localizeName/Text، الوحدة
        ├── fonts.ts         ← خطوط الصور (self-hosted) + `embeddedFontCss()` للتصدير
        └── exportImage.ts   ← SVG → PNG (canvas) + ZIP (fflate)
```

**Dependencies (runtime):** react, react-dom, zustand، fflate، وخطوط `@fontsource` (Amiri, STIX Two Text, Inter). **Dev:** vite, @vitejs/plugin-react, typescript, @types/*. مفيش أي مكتبة رسم أو هندسة خارجية (لا GeoGebra لأن رخصته غير تجارية، ولا three.js للـ 3D).

---

## 6. معمارية الكود (وإزاي نوسّعه بسهولة)

### 6.1 المبادئ
1. **Scene = بيانات فقط.** `SceneData` (JSON-serializable بالكامل): `canvas`, `shapes[]`, `points[]`, `lines[]`, `marks[]`, `style`, `viewScale`. مفيش DOM/React جواها.
2. **Renderer واحد.** `SceneSvg` بياخد `SceneData + lang` ويطلع SVG. نفسه بيتستخدم للمعاينة (`interactive`) وللتصدير. اللغة مجرد **parameter للـ renderer**، مش نسخة تانية من الشكل.
3. **الهندسة بالأصل (parametric).** الإنشاءات بتشاور على Refs وتعريفات، مش إحداثيات.
4. **وحدات.** الـ "scene units" = وحدة الرسم (y لفوق). `viewScale` = px لكل وحدة، بيتحسب في `fitScene` عند التعديلات المنفصلة (discrete) وبيتجمّد أثناء السحب.
5. **State واحد في Zustand** (`store.ts`). الـ undo = snapshots JSON (`snap()`)، كل action منفصل بيعمل `push()` قبل التغيير، والسحب بيعمل `beginDrag()` مرة واحدة.

### 6.2 الـ Refs و PointDefs (قلب النظام)
```ts
type Ref = { s: shapeId; i: vertexIndex } | { c: shapeId /* circle centre */ } | { p: pointId };
type PointDef = local | ratio | offset | rayHit | bisectHit | dirHit | foot | perpAt | circ;
```
`world.ts → buildWorld(data)` بيحل كل الـ points لإحداثيات (scene units) في تمريرة واحدة، و`world.ref(ref)` بيرجع الإحداثيات أو `null` لو مفيش. **أي نوع نقطة جديد = case جديد في `PointDef` + `resolveDef` + `ownerOfDef`.**

> الزوايا في `offset`/`rayHit` **مطلقة** (بالنسبة للأفقي في الصورة) مش بالنسبة للشكل، لأن المستخدم بيفكر "30° مع الأفقي". أما `circ` (نقطة على دائرة) فبتلف مع الشكل.

### 6.3 إزاي تضيف حاجة

| عايز تضيف | اعمل إيه |
|---|---|
| **شكل 2D جديد** | أضف عنصر في `SHAPE_DEFS` (`id`, `kind`, `group`, `label`, `tip`, `params`, `build(p) → {points}`). الأيقونة والـ Sidebar والـ Inspector بيتولدوا تلقائيًا. لو هتعمل group جديد: عدّل `GROUPS` في `Sidebar.tsx` ونوع `group` في `shapes2d.ts` |
| **أداة إنشاء** | أضف عنصر في `TOOLS` في `tools.ts` (`steps` = أنواع الـ clicks، `prompts`، `run` بتستخدم `Builder`: `addPoint/addLine/addMark`). بتظهر تلقائيًا في الـ Sidebar تحت مجموعتها (`group`). لو محتاجة خيارات: أضفها في `ToolOpts` (`tools.ts`) + عنوان في `OPTION_TITLES` + الحقول في `ToolOptions` (`Sidebar.tsx`) |
| **نوع علامة (mark)** | وسّع `ConMark` في `types.ts` + ارسمه في قسم `/* ---- marks ---- */` في `SceneSvg.tsx` + `pruneUnresolved` |
| **Category جديدة (محاور/ميكانيكا…)** | **متنصحش بتحشرها في `ShapeInstance`.** اعمل `SceneData` يشيل collections جديدة (مثلاً `axes[]`, `curves[]`, `bodies[]`) أو `ObjectInstance` عام بـ `kind`، وارسمها في `SceneSvg` (أو في مكوّن renderer لكل category بيتنادى من `SceneSvg`)، وأضف قسم في الـ Sidebar و panel في الـ Inspector. الـ Refs والـ tools لازم تتعمم لتقبل نقط من الـ category الجديدة |
| **قاعدة لغة/ترميز** | كل قواعد اللغة في `labels.ts` فقط (راجع 6.5) |
| **Style / Standards جديدة** | `StyleSettings` + `DEFAULT_STYLE` (سمك الخط، حجم الخط، حجم العلامات…) |

### 6.4 اتفاقيات
- TypeScript strict، مفيش `any`، دوال pure في `core/` (مفيش React)، المكونات في `components/`.
- التحقق الدايم قبل التسليم: `npx tsc --noEmit && npm run build` + سكريبتات `e2e/`.
- أي رسالة للمستخدم من الأدوات بتجي من `ToolResult` (`{ok:false,error}` أو `info`) — الـ UI بس بيعرضها.
- IDs: `uid()` في `scene.ts` (Date.now + counter) — كفاية للاستخدام المحلي.

### 6.5 توسعات مخططة للأساس (عدّلها بدري قبل ما الكود يكبر)
- **`LangProfile`:** حاليًا `lang: 'ar'|'en'` وقواعد اللغة مبعثرة (`localizeName`, `localizeText`, `unitLabel`, `FONT_AR/EN`, معامل 1.18 للخط العربي في `SceneSvg`). لما نضيف النوع **Mixed**، الأحسن تتجمع في كائن واحد لكل لغة: `{ letterMap, digitMap, decimalSep, unit, minus, font, dir, fontScale }` وكل الـ renderer يقرا منه. النوع Mixed = حروف/أرقام/رموز إنجليزي + نص عربي.
- **Serialization:** `SceneData` أصلاً JSON-serializable. أضف Save/Load JSON (ملف) + Autosave (localStorage) — ده الأساس للـ CSV والـ Custom shapes.

---

## 7. قرارات المستخدم (اتأكدت منه، متتغيرش من غير ما يقول)

- المقاس الافتراضي **3:4**، مع إمكانية تحديد مقاس يدوي قبل إنشاء الصور (وهيتضاف لنفس الحتة في الـ CSV). التصدير **PNG** (و SVG كمان متاح).
- الستايل: **حجم متوسط مائل للرفع القليل** (سمك الخط الحالي 2.6px، حجم الخط 38px).
- الخطوط: الأداة بتستخدم **Amiri (عربي)** و**STIX Two Text (إنجليزي)** كتقريب لستايل Nagwa. خطوط Nagwa الحقيقية **مش متاحة** (الـ PDF النموذجي طلع Microsoft "Print to PDF" والخطوط فيه محوّلة لـ paths، فمقدرناش نستخرجها). ✱ لو الشركة ليها ملفات الخطوط وترخيصها، استبدلها في `fonts.ts`.
- Mapping الحروف الإنجليزي→عربي زي الموجود في `labels.ts` (**A=أ, B=ب, C=ج, D=د أو ء, E=هـ …**). الحروف F,G,H,I,J,O **افتراض** مني (F=و، G=ز، H=ح، I=ط، J=ي، O=و) ولسه محتاجة مراجعة منه.
- **د ولا ء:** الاتنين متاحين بخيار (الافتراضي د).
- **الشكل في العربي بيفضل نفسه** (مفيش mirror) والتسميات بس بتتغير.
- الأرقام في النسخة العربية الخالصة: **عربية هندية** (٠١٢٣…).
- صيغة الدرجة في العربي (`°٦٠` على شمال الرقم) **مقبولة حاليًا**.
- النص الحر في خانات الأطوال (مثلاً `x` أو `2x+1`) مسموح، وأي حرف لاتيني مفرد بيتحول لعربي في النسخة العربية.
- الـ tooltip يظهر بعد **~900ms** (مش 3 ثواني) ويختفي بالضغط.
- التكبير/التصغير **دايمًا Uniform** (الشكل ميتشوهش).
- **IDs السلايدات/الأسئلة:** لسه مفيش format؛ دلوقتي التسمية `{fileName}_ar/en`. هيتحدد لاحقًا (أو اتفاق رفع على سيستم الشركة).
- بيئته: DevOps Engineer، Node.js متاح، بيشغّل لوكال أولاً.

### 7.1 ملاحظات من الـ Sample.pdf (مرجع بصري)
- صور من **Nagwa QMS** (أسئلة MCQ/FRQ، عربي وإنجليزي، Grade 10).
- الإنجليزي أحيانًا أحرف **صغيرة italic** (`a b c d e`) وأحيانًا كبيرة (`A B C`)، والعربي: أ ب ج د/ء هـ و … ، أطوال بـ "سم" وأرقام عربية.
- علامات مستخدمة: زاوية قائمة، أسهم توازي (`>>`)، أقواس زوايا، خط متقطع للارتفاع، أطوال على الأضلاع، متجهات `OA→ OB→`، زاوية `θ`، محاور `x,y` (عربي س,ص). المحاور والمتجهات والزوايا الموجهة ليها Category المحاور (لسه).

---

## 8. المراحل الفعلية القادمة (بترتيب التنفيذ المقترح)

### الخطوة (ج): الـ 3D (Category 1 – تكملة)
- **المجسمات:** مكعب، متوازي مستطيلات، منشور (ثلاثي/رباعي/n)، هرم (ثلاثي/رباعي/n)، أسطوانة، مخروط، كرة.
- **الإسقاط:** Oblique/Cabinet Projection (زي كتب الرياضيات): الواجهة الأمامية بحجمها الحقيقي، العمق بزاوية 30°/45° ومقياس 0.5. **مش three.js**.
- **الخطوط المخفية متقطعة:** للمجسمات المحدبة: الحافة مخفية لو الوجهين المتجاورين عليها back-facing بالنسبة لاتجاه النظر. الأسطوانة/المخروط/الكرة: إهليلجات (النص الخلفي متقطع).
- **نموذج البيانات المقترح:** `Solid3D { kind, params, vertices3D[], faces[], edges[] }` + `project(v3) → Vec` ثابتة في كل الـ renderer. الـ `Ref` يتوسع بـ `{ v: solidId, i }` ويتحل لإحداثيات الشاشة بعد الإسقاط.
- **نقطة حاسمة في الـ validation:** collinearity/تقاطع في الإسقاط ≠ في الفراغ. الإنشاءات الـ 3D (ارتفاع الهرم، قطر المكعب، العمود على مستوى…) تتحسب في 3D وبعدين تتسقط، وتتحط علامة الزاوية القائمة بشكل مناسب للإسقاط.
- تعمل أدوات خاصة 3D (ارتفاع، قطر، نقطة على حافة، مقطع…) وتعيد استخدام `Segment` و`Point on side`.

### بعد (ج) في المرحلة 1
1. **حفظ/فتح JSON + Autosave** (أساس كل اللي بعده).
2. **رفع CSV** (صف = صورة): أعمدة مقترحة: `name, canvas_w, canvas_h, shape, params, names, sides, angles, constructions…` بنفس المفاهيم الموجودة في `ShapeInstance`. UTF-8 (مع BOM لإكسل)، حد أقصى للحجم والصفوف والتحقق من كل خلية (الأمان). الواجهة تعرض قايمة الصفوف والمستخدم يفتح كل صورة ويكمل شغلها.
3. **Custom shapes:** شكل مركّب بإسم (SceneData fragment). التخزين: ملف JSON (`custom-shapes.json`) يتحمّل/يتصدّر (مفيش backend)، ويتحط على السيرفر كملف static يتشارك بين التيم لو عايزين مكتبة موحدة.
4. **Category 2: هندسة تحليلية وفراغية** (محاور + نقط + مستقيمات في الفراغ).
5. **Category 3: محاور ودوال:** رسم دوال، شبكة، ticks، تسمية المحاور (س,ص / x,y)، متجهات، زوايا موجهة (الـ Sample فيه أمثلة OA→, OB→, θ). فكرة الحساب: parser/evaluator صغير للدوال من غير `eval` (مهم أمنيًا).
6. **Category 4: ميكانيكا** (أجسام، أسطح مائلة، قوى بأسهم، اتزان).
7. **Category 5: رسم حر** (دوائر + أسهم + نصوص قابلة للتوصيل بحيث يتعمل تسلسل حدود).
8. **تحسينات مخططة:** Snap للشبكة والنقط، Presets للأنماط (Standards موحدة)، تسمية ملفات بالـ ID لما الـ format يتحدد، دعم كتابة `∠ABC` / `ق(∠أ)` على زوايا بأي 3 نقط، بدل ما التسمية مربوطة بالرأس بس.

### المراحل 2→5 (من خطة المستخدم)
- **2:** تجربة فعلية + إصلاح العربي: bidi في تعبيرات زي `∠ أ ب ج` و `ق(∠أ)`، موضع علامة الدرجة، الأقواس والأقواس المعكوسة في RTL، ترتيب الرموز.
- **3:** Grades 7–9 (بعد ما المستخدم يقعد مع التيم يجمع احتياجاتهم).
- **4:** Grades 1–6 (أشكال أبسط ورسم حر أكتر).
- **5:** Deploy على nginx بالشركة (راجع README) + VPN/SSO + `npm ci && npm audit && npm run build`.

---

## 9. المشاكل اللي قابلتنا وإزاي اتحلت

| المشكلة | الحل |
|---|---|
| الـ Sample.pdf مفيهوش خطوط قابلة للاستخراج (Print to PDF) | خطوط open-source قريبة (Amiri + STIX Two) self-hosted |
| الصور لازم تطلع متطابقة على أي جهاز وبدون CDN | تضمين الخطوط base64 جوا الـ SVG المُصدّر + الـ PNG بيتولد من نفس الـ SVG عن طريق canvas |
| `JSX` namespace مش معرّف مع React 19 | استخدام `React.JSX.Element` مع `import type React` |
| الأشكال الجديدة بتتحط فوق بعض/متقاربة | `placeNextTo` (الفجوة 0.4× عرض المجموعة، أقل شيء 2 وحدة) |
| تسميات الأضلاع بتتحط فوق الخطوط (خصوصًا العربي لأن الخط أعلى) | `placeLabel` بـ 8 مرشحين + تجنب الاصطدام + معامل 1.18 وفراغ رأسي أكبر للعربي |
| النقطة المضافة على ضلع كان بيحصل تضارب مع الرؤوس/نقط موجودة | `findExisting` بتتأكد قبل الإضافة (إعادة استخدام أو رفض برسالة) |
| تعدد الخطوط/الـ overlap (خط مكرر أو على ضلع) | `Builder.addLine`: تحقق من التطابق، ومن إن النقطتين على نفس الضلع/الخط |
| الأعمدة اللي قدمها برا الضلع | الإنشاء على الامتداد بخط متقطع + رسالة، وخيار `requireOn` |
| السحب بالغلط بيحرك التسميات | Lock (كلي/لكل شكل) + threshold 5px + double-click/Reset |
| حذف شكل/نقطة وفيه إنشاءات معتمدة عليه | `pruneUnresolved` تحذف المعتمد عليه تكراريًا |
| إشعارات الأدوات كانت بتغيّر ارتفاع الـ layout وتحرك المعاينة أثناء الاختبار | `ghost-bar` بارتفاع ثابت للشريط |
| ملفات قديمة (`_unused/`) كانت متبقية من محاولة سابقة | اتشالت |
| الـ Tooltip بيظهر في أقصى الشمال فوق (برا الصفحة) | الـ wrapper `display: contents` فمقاسه صفر؛ القياس بقى على العنصر الابن + قلب الاتجاه + clamp للشاشة (راجع 4.3.1) |
| قايمة options الأدوات كانت في آخر القسم بعيد عن الأداة | بقت تحت المجموعة بتاعتها بعنوان مناسب |
| مفيش طريقة تمسح الإنشاءات بسرعة | Remove all للكل ولكل قسم (مع cascade + undo) |

---

## 10. التحديات المتوقعة (حاجات لازم نشتغل عليها بوعي)

1. **العربي (أصعب جزء):** الـ bidi في التعبيرات الرياضية، موضع الرموز (`°`, `∠`, `ق`)، أقواس RTL، الأرقام العربية داخل التعبيرات اللاتينية وبالعكس. لازم مراجعة بصرية مع مطوّر ماث ومقارنة بكتب Nagwa.
2. **الخطوط الحقيقية:** ملفات خطوط Nagwa + ترخيصها. لو تغيّرت الخطوط، مقاسات الـ labels والـ estimators (`estW` في `SceneSvg`) محتاجة ضبط.
3. **تطابق الـ PNG بين المتصفحات:** التصدير يعتمد على رسم SVG بخطوط مدمجة على canvas — ممتاز في Chrome، **لازم يتجرب على Firefox/Safari/Edge**. بديل أقوى: تحويل النصوص لـ paths عند الـ Export (مكتبة font parsing صغيرة self-hosted).
4. **الـ 3D hidden lines** مع المجسمات المركّبة والإنشاءات الفراغية (راجع الخطوة ج).
5. **Label collisions في الرسومات المزدحمة:** الخوارزمية الحالية greedy، ممكن تحتاج تحسين (أو سحب يدوي + Lock).
6. **حجم الصورة والـ Standards:** سمك الخط حاليًا px ثابت على الكانفس، يعني على صورة 1200×900 هتبان أرفع نسبيًا من 900×1200. لو Nagwa عايزة سمك نسبي ثابت لازم نحدد معادلة.
7. **أمان الـ CSV والـ JSON:** لما نضيف رفع ملفات: حد حجم، حد صفوف، تحقق صارم من كل حقل (أرقام فقط حيث مطلوب)، مفيش تنفيذ كود، ومفيش `innerHTML`. الدوال الرياضية بـ parser مخصوص مش `eval`.
8. **تضخم الكود:** `SceneSvg.tsx` كبير (~420 سطر). قبل ما نضيف categories: قسّمه لمكونات/دوال (`renderShape`, `renderConstructions`, `renderMarks`, `renderLabels`) وانقل `placeLabel` لـ `core/labelPlacement.ts`.
9. **ربط الصور بـ IDs سيستم الشركة:** غالبًا هنحتاج اتفاق على التسمية/الرفع (اتفاق بالـ API ممكن يتعارض مع شرط "صفر تكلفة/مفيش backend" فنفضل التنزيل اليدوي أو ZIP).
10. **اختلاف احتياجات الـ Grades الأصغر:** أشكال بسيطة مع رسم حر كبير، فالـ Category 5 هتبقى أهم هناك.
11. **الاعتماديات:** `package.json` فيه النسخ اللي اتثبتت وقت البناء (React 19.3، Vite 8، TypeScript 7). استخدم `npm ci` للثبات وراجع `npm audit` قبل الـ Deploy.

---

## 11. أسئلة/مدخلات معلّقة من المستخدم
- ملفات الخطوط الرسمية وترخيصها.
- مراجعة الحروف (F,G,H,I,J,O) وmapping أي حروف إضافية.
- صيغة تسمية الصور/IDs.
- مواصفات الـ Standards الرسمية (سمك، ألوان، حجم نقط) من واقع سلايدات Nagwa الفعلية.
- احتياجات Grades 7–9 و1–6 (بعد جلسة مع تيم الماث).
- أمثلة حقيقية للـ CSV (الأعمدة والأنواع) قبل ما نصمم الـ importer.

---

## 12. حدود/ديون تقنية معروفة (Known limitations)
- Save/Load وAutosave متنفذين (راجع التحديثات الأخيرة).
- `Duplicate` للشكل **مش بينسخ الإنشاءات** اللي عليه.
- نوع اللغة Mixed غير منفّذ.
- مفيش تسمية لزاوية بين 3 نقط عشوائية (التسمية مربوطة بالرؤوس).
- الـ `Free point` بيتربط بالشكل المحدد (أو الأول) ويتحرك معاه.
- اختبارات الحسابات والحفظ والرسم في `tests/`، وsmoke tests في `e2e/` (Playwright).
- `Regular n-gon` لما يتغير عدد الأضلاع، الإنشاءات المرتبطة برؤوس زايدة بتتحذف (`pruneUnresolved`).
- لا توجد دعم موبايل/touch محسّن (الأداة للـ desktop).
- مفيش تأكيد (confirm) قبل Remove all — الاعتماد على Ctrl+Z والإشعار اللي بيظهر بالعدد.

---

## 13. إزاي تشغّل وتتحقق

```bash
tar xzf nagwa-figures.tar.gz && cd nagwa-figures
npm install            # أو npm ci
npm run dev            # http://localhost:5173
npm run build          # tsc --noEmit + vite build → dist/
npm run preview -- --port 4173
# اختبارات (Playwright for Python + Chromium)
CHROME_PATH=/path/to/chromium python3 e2e/lock_and_reset.py /tmp
CHROME_PATH=/path/to/chromium python3 e2e/tools.py /tmp
CHROME_PATH=/path/to/chromium python3 e2e/tooltip_options_clear.py /tmp
```

**أسلوب التحقق اللي اتبعناه في كل مرحلة:** type-check + build، ثم تشغيل التطبيق في متصفح headless، وإضافة أشكال، واستخدام الأدوات، وفحص رسائل الـ validation، وتصدير ZIP وفتح الـ PNG الناتج فعليًا ومقارنة العربي بالإنجليزي، ثم تسليم الـ tar.

**ملاحظات اختبار مهمة:**
- قيس مواضع التسميات بإحداثيات الـ SVG (`x`,`y` attributes) مش إحداثيات الشاشة، لأن الـ layout بيتحرك لما شريط الإشعار يظهر.
- عناوين الأقسام بتظهر uppercase بالـ CSS، فالـ `innerText` في Playwright بيرجع `LINES` مش `Lines`؛ واستخدم الترتيب (`nth`) بدل `has_text` لأن نص الـ tooltip المفتوح ممكن يطابق (مثلاً كلمة "points").
- لاختبار الـ Tooltip: `mouse.move` فوق العنصر وانتظر ~1.2 ثانية، وبعدين قارن `.tip` bounding box بالـ viewport.
- الـ hotspots ظاهرة بس لما أداة نشطة: `circle.hot-pt` للنقط، `line.hot` للأضلاع، `circle.hot-ring` للدواير.
- متستخدمش `pkill -f "vite preview"` من نفس الأمر (بيقتل الـ shell نفسه).

---

## 14. أول رسالة مقترحة للشات الجديد

> ده handover file ومعاه `nagwa-figures.tar.gz` و`Sample.pdf`. اقرأ الـ HANDOVER.md كله، وفك الضغط، وشغّل `npm install && npm run build` وتأكد إنه بيبني، وبعدين ابدأ **الخطوة (ج): الـ 3D** بنفس أسلوب الشغل (خطة قصيرة، تنفيذ، تحقق بمتصفح headless، تسليم tar جديد + ملخص بالعربي).

## Update 2026-10-10
Save/Load (versioned validated JSON) and browser-local Autosave/restore implemented. Optional nudgeByLang on shapes, construction points and lines is used by SceneSvg for preview and export. Separate labels isolates label movement; geometry remains shared. Linked movement preserves existing language differences. Local double-click reset, global Reset labels and Undo/Redo supported. npm run build and npm test passed. Chromium download failed, so browser/visual smoke checks remain pending. This describes the state before the 3D update below.

## Update 2026-10-10 — stage (c) completed

User tested and accepted Save/Load/Autosave and Separate labels, then authorized
stage (c). Implemented all seven solid families, with regular 3–6-sided prisms
and pyramids, Cabinet and orthographic projection, vertical yaw, hidden edges,
altitude/radius/space-diagonal guides, and true spatial edge/guide lengths.

- `src/core/shapes3d.ts`: pure 3D mesh/projection/visibility calculations and
  seven definitions appended to SHAPE_DEFS. Curved rims are split at analytic
  visibility transitions; the sphere silhouette uses the camera-normal circle.
- `Geometry.solid` holds vertices3D, faces, stable indexed edges, curved paths,
  bounds and guide data. Optional `ShapeInstance.solid` holds serializable view
  settings and guide labels. ShapeInstance remains the common editable object.
- `src/components/SolidSvg.tsx`: dedicated solid renderer used by SceneSvg,
  preview and export. `FigureText.tsx` and `core/labelPlacement.ts` now hold
  shared text rendering and label placement.
- Bounds, fitting, icons, selection handles and inspector understand solids;
  no cyclic polygon is drawn through the solid's vertices.
- `spatialRef`, `spatialDef`, `spatialDistance` resolve true local solid
  coordinates for vertices, base centres and affine edge/segment points.
  Construction lengths and duplicate validation use 3D coordinates.
- Point on side, Midpoint and Segment work on the same solid. Unsupported
  2D-only tools are rejected instead of applying 2D geometry to a projection.
  User-added segment dashed styling is manual. Spatial cuts/general intersections
  are still future work. Different solid instances have independent frames.
- Changing base side count resets dependent constructions/edge labels with an
  explanatory notice and a complete undo step. This prevents stale vertex IDs.
- Save/Load validates solid settings/topology/spatial references. The JSON
  format remains v1 and older 2D files load unchanged. Autosave uses the same key.
- Both language variants keep identical geometry. All solid labels support
  Lock, Separate labels, linked movement, double-click reset and global reset.

Validation: build, all npm tests (core/solids/render), existing 2D browser
smoke tests, and e2e/solids.mjs passed on Chromium. Inspected real bilingual
PNG/SVG ZIP outputs (900×1200, white background, embedded fonts) and screenshots
of all families. Chromium was obtained for this environment via a temporary
package; no new production dependency or external runtime service was added.

Next requested work should be agreed with the user: CSV batch workflow and
Custom shapes are the next items in the existing plan. Do not silently begin
another category. No deployment to the company server has occurred.

## Update 2026-10-10 — proportional labels and spatial constructions

User accepted the stage (c) website, then requested proportional labels per
shape and the same construction tools on solids, specifically unblocking
Point from a point.

- `core/labelSizing.ts`: per-shape displayed span × slider ratio (38 = 100%).
  Shared by 2D, solid, centre/guide/edge and construction labels in preview/export.
  Shape scale and viewScale are included without a fixed pixel clamp. Label
  placement gaps scale with the text too. Manual nudges remain pixel offsets.
- `core/spatial.ts`: true vector operations, plane directions, perpendicular
  feet, inverse projection onto a work plane, circular base/equator coordinates
  and analytic ray hits on mesh faces, cylinder, cone and sphere.
- Existing PointDef variants now resolve in 3D when owned by a solid. Optional
  `plane` is persisted for local/offset/rayHit/dirHit/perpAt; local solid points
  store explicit x/y/z after inverse projection at creation, so changing the
  view never changes their spatial position. Old directional projects default
  to XY. Ratio, foot, bisectHit and circ use physical local coordinates.
- Store now blocks only mixed spatial frames. All tool families are enabled.
  Directional tools expose XY/XZ/YZ choice; triangle tools and bisectors expose
  numbered faces, with Auto choosing an incident face. Altitude/median require
  an actual triangular face. Parallel/perpendicular checks use spatial vectors.
- Round-solid base/equator hotspots enable circle tools, with inverse projection
  for click angles. Perpendicular right marks project equal physical lengths.
- Loader validates optional planes and spatial mark ownership. Save/Load and
  Autosave use the same v1 format/key. No new runtime dependencies.
- Added `tests/spatial-tools.ts`, proportional render tests and extended browser
  tests for new UI paths, scale/slider and mixed-sized shapes.

Future work: CSV batch workflow and Custom shapes remain in the existing plan.
No deployment occurred. The user has not authorized switching to those tasks.

Validation for this update: production build and all core/solid/spatial/render
tests passed. Chromium checks passed for proportional scale/slider changes,
mixed-size labels, spatial offset and circular tools, Save/Load/Autosave, export
and all three existing 2D browser checks. Inspected mixed-size bilingual UI.

## Update 2026-10-10 — CSV batch workflow completed

User tested the proportional-label/3D-construction release and asked to proceed
to the next step. Followed the recorded order: CSV batch, before Custom shapes.

- `core/csv.ts`: pure bounded CSV/TSV parser and transactional preview. Supports
  all built-in 2D/3D definitions, param columns or key=value pairs, English/Arabic
  numbers, IDs, vertex names, image presets/custom sizes, initial length labels.
  Handles BOM, quoted multiline cells, escaped quotes and physical source lines.
  Rejects bad headers, wrong shape parameters, invalid geometry, duplicate IDs,
  bad dimensions and more than 200 rows/2 MB. Nothing is evaluated.
- `core/project.ts` now separates pure `parseProjectText` and `currentProject`
  from loading/serialization, retaining existing single-project v1 compatibility.
- `core/batch.ts`: batch queue backed by full ProjectDocument per image, separate
  session Undo/Redo stacks, review flags cleared by edits, pause/resume to the
  pre-import single drawing. `nagwa-figure-batch` v1 persists all row documents,
  active index, paused mode and single drawing. Validates all rows before load.
- `components/BatchPanel.tsx`: import modal with upload/paste, built-in downloadable
  template, preview/errors and shape reference. Stage controls select/navigate
  images, mark reviewed, pause/resume and export batch.
- `core/exportBatch.ts`: snapshot-based sequential bilingual PNG/SVG ZIP export
  with progress/cancellation, ID collision checks and invalid/empty image checks.
  Includes batch JSON and manifest with source lines, review states and dimensions.
  All rows export; pending-review count is visible. 150 MB uncompressed limit.
- `App.tsx`: Save/Load/Autosave serialize full workspace when a batch exists,
  including paused batches. JSON limits: 20 MB batch, 5 MB per scene. Reports
  localStorage quota failure instead of falsely claiming Autosave succeeded.
- Added `tests/csv.ts` and `e2e/csv.mjs`; included template in examples/.
  Build and all core/solid/spatial/CSV/render tests passed. Browser CSV and solid
  regressions passed, including actual ZIP dimensions/fonts and reload of edits.
  Inspected import/review UI and exported Arabic PNG.

Next item: Custom shapes (save a composed figure with its constructions, reuse
by name, import/export a shared static JSON template collection, and permit its
name in CSV). Wait for the user's next-step instruction before beginning it.
No company deployment or external API was added.

Batch Autosave serializes the entire workspace after its debounce, rather than
on every pointer move; per-row scene/history tracking remains isolated.

## Update 2026-10-10 — Custom shapes completed

User accepted CSV batch and authorized the recorded next stage.
- Added reusable composed figures containing complete ProjectDocument snapshots,
  including 2D/3D constructions and language-specific label nudges.
- `sceneClone.ts` remaps every object ID, Ref and PointDef shape link. Add copy
  inserts the complete independent group beside current geometry/constructions,
  preserves existing canvas/style, fits the view and creates one Undo entry.
- Custom shapes sidebar offers save, add copy, use as image, explicit update,
  rename, delete, separate collection undo, thumbnails and JSON import/export.
- Collection localStorage autosave reports failures. Portable versioned JSON
  validates all entries before merging; same-name replacement is explicit.
  Maximum 100 entries / 10 MB; built-in names are reserved.
- CSV accepts saved names or custom:Name, cloning all geometry independently.
  Custom rows support output ID and canvas overrides; ambiguous geometry column
  overrides are rejected. Instantiated projects remain self-contained.
- Added custom unit and browser coverage. Existing project file selectors in
  solid browser tests are now scoped to the project JSON input.
- All unit tests and build passed; custom UI and CSV browser regressions passed.

Next planned stage is Category 2 analytic/spatial material, then axes/functions.
Wait for the user's next-step instruction. No external service was added.

## Update 2026-10-11 — Approved UI/tool/batch insertion stage completed

User explicitly inserted this step ahead of Category 2 and requested the full
project archive. The previous HTML file was a static design only; this release
implements the working workspace without removing existing functionality.

- Teal/neutral UI, compact project header, stage editing controls, shape-family
  chooser and grouped variant tiles; all 25 built-ins and 16 tools remain.
  Custom library starts collapsed; restore moved to App startup so CSV names
  work before opening the library. Canvas, style and inspector fields remain.
- `store.ts`: `repeatTool` defaults false and is a transient session option.
  Successful complete constructions disarm unless repetition is enabled;
  partial picks and errors remain active. `cancelInteraction` clears tool,
  picks, selection and notices without altering completed geometry.
- App: Esc is handled before focused-input shortcut filtering. Select / move
  provides the equivalent visible button. Repeat tool toggle is aria-pressed.
  Existing dragging, locks, language modes, shortcuts and export retained.
- `BatchGallery.tsx`: fixed-height responsive bilingual cards, virtual visible
  range with one-card overscan, passive cards rendered as static SceneSvg.
  Only the active card mounts Preview's interactive editors. Click selects;
  scroll never switches editor rows. Navigation/restore brings the active card
  into view. All documents and isolated histories stay in batch.ts.
- Save, Load, Autosave and ZIP remain based on the full row store, not mounted
  cards. No project/batch schema migration needed. Old files remain compatible.
- Added interaction unit suite and 200-image browser coverage; revised browser
  helpers for shape families and single-use completion. Build/unit checks and
  browser workspace/custom/CSV/solid regressions passed. Inspected desktop and
  mobile layouts, with no horizontal page overflow in the 390px viewport.

Next original stage remains Category 2 analytic/spatial, followed by axes and
functions. Wait for user acceptance and next-step authorization. No deployment
or external service added.

## Update 2026-10-11 — Separate custom creation and insertion workspaces

User accepted the UI release and requested strict separation of custom figure
creation/management from adding figures to the main drawing.

- Added top-bar Custom shapes studio / Back to drawing navigation. The studio
  reuses all editor tools and bilingual Preview canvases, starting with a blank
  draft when none is stored. New figure and Use current image support creating
  from scratch or copying the active main/CSV drawing.
- Main Sidebar now mounts only CustomShapePicker: native dropdown that inserts
  independent copies. No library deletion/edit/import controls exist there.
- Studio provides name + Add / Save changes bar and a dedicated saved-collection
  panel with Edit, Delete, Undo collection change and JSON import/export.
  Save changes atomically updates geometry/name without changing list position.
- `customWorkspace.ts` owns isolated studio transitions and draft persistence.
  `store.ts` runtime workspaceMode/drawingBackup holds main document, histories,
  selection, repetition and tool options. Opening studio atomically changes mode
  before loading draft. Returning restores the main state in one publication.
- Batch tracking ignores studio edits. `drawingProject` keeps workspaceText and
  batch export rooted in the saved main document while studio owns the canvas.
  Main autosave stays separate; scene schema/collection format unchanged.
- Latest studio draft autosaves under its own versioned localStorage key;
  library updates remain explicit Add / Save changes. Reload returns to the
  preserved main workspace, and studio reopening resumes the draft. Errors are
  reported. Existing shared collections/imported custom CSV names still work.
- Added custom-workspace unit suite and rewrote custom browser coverage for the
  new UX: main/batch exact roundtrips, draft reload, template edit/rename/delete,
  picker-only mutation surface, immutable copies and collection validation.
- Build/unit checks and studio/custom, CSV, 200-image workspace and solid browser
  regressions passed. Inspected studio layout and checked mobile page width.

Next original stage remains Category 2 analytic/spatial, then axes/functions.
Wait for acceptance. No backend, shared account storage or deployment added;
collections persist locally and transfer via exported JSON as before.


## Update 2026-10-11 — Coordinate axes stage

Implemented the user's complete 2D/3D axes scope, plus Go to Custom shapes studio
wording and explicit studio back-button hover/focus contrast. The preceding
"next stage" notes are historical; axes are now implemented. Await user acceptance
before functions/analytic plots or any later category.

- Axes are explicit `kind: axes` shape definitions (`axes-2d`, `axes-3d`).
  `ShapeInstance.axes` is a scoped coordinate scene containing settings, points,
  endpoint-referenced lines/vectors and four-point planes. This reuses the existing
  layer transforms, custom copies, CSV rows, history and persistence; geometric
  vertices/constructions do not masquerade as axes coordinates. Generic world
  refs/hotspots reject axes bounds. Future curves should extend the axes model,
  not overload geometric PointDef, side or angle arrays.
- `axes.ts` is pure geometry: signed-ray presets, coordinate ranges, projection
  and inverse mouse placement, box clipping and geometric validation.
  2D has five presets; 3D has symmetric plus all C(6,3)=20 longer-ray choices.
  View settings choose the front axis pair and signed diagonal depth direction.
- `axisActions.ts` performs atomic validated mutations before store history.
  Existing endpoints are reused; deletions prune dependents. Point edits validate
  every dependent object. Infinite lines are checked for geometric duplicates,
  not just identical endpoint IDs. Plane corners are sorted in their true plane,
  rejecting duplicate/collinear/noncoplanar/concave sets.
- `AxesInspector.tsx` provides presets/ranges/grid/ticks, view and placement plane,
  mouse and typed coordinate tools, point editing and construction deletion.
  `AxesSvg.tsx` renders the shared preview/export geometry and bilingual labels.
  Coordinate tuples use explicit LTR override to preserve signed component order.
  Label nudges use existing per-language lock/linked/separate behavior.
- Store runtime `axesTool` retains unfinished picks, respects repeat/single-use,
  and clears on Escape, shape switching, Load, Undo/Redo and studio transitions.
  3D mouse placement fixes the third coordinate on a chosen plane. Existing-point
  clicks reuse exact XYZ; indistinguishable projected points report ambiguity.
- Optional axes data is validated during project parsing; original version-1
  geometric projects remain compatible. Nested local item IDs stay scoped to
  each axes layer; deep scene/template copies are independent. No migration of
  earlier geometry, batch, collection or autosave formats is required.
- Validation limits: ranges include origin within ±1000, positive step, max 200
  intervals per numbered/gridded axis, 200 each points/lines/planes per axes layer.
  3D grids are rejected. Invalid changes leave drawing and history unchanged.
- Added tests/axes.ts and e2e/axes.mjs. Unit/build and browser axes, custom studio,
  CSV, virtual 200-row workspace and solid regressions are the release checks.
  Verified bilingual SVG geometry and PNG dimensions (900×1200) in the axes ZIP.
  Checked desktop/mobile layout and studio hover contrast.

No backend, deployment, function parser or implicit depth guessing added. Read
README Axes section for operation details and coordinate CSV examples.


## Update — origin, fixed axes layout and equation objects

User authorized zero visibility/dragging, 2D Y labels left, fixed 3D X-left/Y-right/
Z-up with requested tick positions, and removal of four-point plane creation UI.
Added optional showZero and equations to AxesSettings, validated on Load and every
mutation. Old axes documents use numbers as the fallback zero visibility; old
plane patches remain readable. Equation items are independent of named points:
2D implicit lines, 3D parametric lines, finite component vectors, and implicit 3D
planes. axisEquations.ts clips planes against all 12 box edges and sorts the
intersection polygon, and validates normals, directions, ranges and duplicates.
EquationEditor provides structured coefficient/origin/direction fields without
an unrestricted expression evaluator. Fixed axisBasis is shared by rendering and
inverse mouse picking. Old front/depth metadata remains accepted but no longer
controls projection. Coordinate tuple ordering and bilingual label nudges persist.
README describes forms and examples; tests/axes.ts and e2e/axes.mjs cover the update.


## Update — resize and pointer lifecycle hotfix; optional split-corner marks

User reported the fixed 1000% resize cap, stale drags after releasing outside the
image, and silent removal of right-angle marks by median/altitude constructions.
Expanded interactive/numeric/CSV scale bounds to the existing project-safe 1e7
multiplier. Preview now tracks pointer identity; terminates via pointerup/cancel
at window capture, lostpointercapture, blur, visibility loss and a buttons=0
fallback; releases capture on completion and cleans up listeners on unmount.
The original single-history-entry-per-drag behavior is retained.

Added optional ShapeInstance.hideSplitRightMarks (boolean, default false), parser
validation, an Inspector checkbox with an explanatory tooltip, and shared-renderer
rightMarkVisible logic. Split marks remain visible by default; users can restore
the prior suppression behavior. Explicit showRightMarks still controls all marks.
Angle arcs now use actual mark visibility when deciding whether to suppress an
arc. Old projects load with visible split marks; saves/custom/batches/exports
preserve an explicit option. Added unit and browser regression tests covering
median and altitude separately, both languages, persistence/Undo, enlarged scale
and pointer release/capture/blur/buttons cleanup.


## Update — function curves y = f(x) on 2D axes (2026-10-13)

New optional `AxesSettings.functions?: AxisFunction[]` ({id, expr, from?, to?, dashed, arrows, showLabel, label}); 2D axes
only, max 20 per system, validated in `validateFunctions` (called by `validateAxes`, so Save/Load/Autosave/Custom/CSV
copies/duplicate all reuse it). Old files without the field load unchanged. JSON version stays 1.

`src/core/functions.ts`: safe tokenizer + recursive-descent parser (no eval/Function) with implicit multiplication
(not before a number), `^` right-associative, unary minus below `^`, real roots of negative bases for odd-denominator
exponents, functions sin cos tan cot sec csc asin acos atan sinh cosh tanh sqrt cbrt abs exp ln log (base 10),
`log_a(x)` and `log(x, a)` (base must be >0 and ≠1; checked at compile time when constant). Sampling: 1600 uniform
samples + adaptive bisection (depth 16, 150k eval budget). Edges of the domain are located by bisection; jumps/poles
break the path; pieces separated only by a removable point are merged. `curveGeometry` caches by expression/range and
clips to the axes rectangle, remembering which ends were cut by the frame (arrowheads). Actions in `axisActions.ts`
(`addAxisFunction`, `updateAxisFunction`, `removeAxisFunction`) use `patchAxes`, so they are transactional with one Undo step.
Adding/updating rejects a function with no visible part; later range edits are not blocked by existing functions.

Not done / open: piecewise definitions (use several curves with domains), intersections with axes or between curves,
filled areas, implicit curves, mixed-language mode, CSV columns for functions (functions are set in the UI/JSON only).
Arabic naming of function letters (`f`→`د`, other letters via the existing AR_MAP) and bidi order of `د(س)` need content review.

Verified: npm test (new `functions` suite), npm run build, e2e/functions.mjs, e2e/axes.mjs, e2e/drag-marks.mjs on
Chromium (Linux). Other browsers/OS not tested. Run e2e with
`CHROME_PATH=... PLAYWRIGHT_MODULE=.../playwright-core/index.js node e2e/functions.mjs /tmp/out`.


## Update — CSV style parity, crossing snap (2026-10-21)

1. CSV import (`previewCsv(text, custom, baseStyle)`) now builds every generated row with the current drawing's
   `StyleSettings` (line weight, label size, figure size, …) instead of `DEFAULT_STYLE`. Custom-figure rows keep their own
   saved style. Likely cause of "CSV images look thicker / different": stroke is an absolute canvas size and the single
   image had been tuned in the sidebar sliders. Not reproduced with default settings (identical stroke 2.6 both ways).
2. New `PointDef` `{t:'cross', a,b,c,d}` = intersection of line a–b with line c–d (resolved in `world.resolveDef`, owner =
   owner of `a`, cloned in `sceneClone`, validated in `project.ts`, labelled "intersection" in the Inspector). Not spatial:
   `spatialDef` returns null for it, so it is unavailable on solids/axes. `findCrossings` (`core/intersections.ts`)
   finds interior crossings between 2D shape sides and construction lines in pixels, skipping those on existing points.
   `SceneSvg` draws transparent hotspots (`data-hot="x"`, r=15) plus a small ring for `lineOrCircle` (Point on side) and
   `canvas` (Free point) steps; `Preview.targetFrom` turns a click into `{kind:'line', …, via}`; tools create the point.
   `Target` line has optional `via`; `stepAccepts('canvas')` also accepts a line target that has `via`.
3. Tests: `tests/crossings.ts`, `e2e/crossings.mjs` (port 4183). All unit suites and node e2e scripts pass on Chromium/Linux
   (`e2e/solids.mjs` needs a preview server already running on 4174).

4. New optional `AxesSettings.minusRight` (checkbox "Arabic: put the minus sign after the number (٥−)" in the axes panel): in the
   Arabic image negative tick numbers/coordinates are written ٥− instead of −٥. English is unchanged. Default off (current look).
   The user's screenshot shows −٥ and he reported a problem with the minus direction without saying which side he wants,
   so this switch lets him pick; the default should follow his answer.
