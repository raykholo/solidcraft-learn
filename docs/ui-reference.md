# SolidCraft names (0.80.0)

Written by `node tools/app-names.mjs doc` from `content/app-names.json`. Don't edit it by hand. The names come from the public source of SolidCraft at v0.80.0; the JSON says for each dialog which file.

This file is the source for names in lessons. The command registry (`solidcraft-cli commands`) has command titles for search, not the names on the buttons: "Create Sketch" is the **New Sketch** button.

Notation: **Group**: buttons, as the toolbar shows them. Menu: what the arrow at the group's name opens.

## Layout tab (in a drawing)

- **Views**: Base View, Section View, Detail View, Break View. Menu: Base View, Section View, Detail View, Break View, Auxiliary View, Pictorial View, Draft View, Flat Pattern View.
- **Arrange**: Align Views. Menu: Align Views, Move to sheet, Copy to sheet.
- **Insert**: Image, Sheet Sketch, Hatch. Menu: Insert Image, Sheet Sketch, Hatch.

## Annotate tab (in a drawing)

- **Measure**: Dimension, Model Dims., Hole Callout. Menu: Drawing Dimension, Model Dimensions, Hole Callout, Chain, Suggest.
- **GD&T**: GD&T, Datum. Menu: Feature Control Frame, Datum Feature.
- **Notes**: Note, Leader Note. Menu: Drawing Note, Leader Note, Chamfer Note.
- **Symbols**: Center Mark, Center Line, Surface Text., Weld. Menu: Center Mark, Center Line, Surface Texture, Weld.
- **Arrange**: Tidy, Align, Space. Menu: Tidy, Align Annotations, Space Annotations.

## Parts & Tables tab (in a drawing)

- **Assembly**: Parts List, Balloon, Auto Balloon. Menu: Parts List, Balloon, Auto Balloon, Bill of Materials, Renumber.
- **Tables**: Revision Tbl., Edit Table. Menu: Revision Table, Edit Table.

## Review tab (in a drawing)

- **Changes**: Update, Check Drawing, Replace. Menu: Update Drawing, Check Drawing, Replace Model.
- **Revision**: Add Revision, Issue Rev., Revision Tag. Menu: Add Drawing Revision, Issue Revision, Revision Tag.
- **Output**: Export, Print. Menu: Export Sheet, Print Drawing.

## Model tab

- **Sketch**: New Sketch. Menu: Create Sketch, 3D Sketch, Edit Sketch, 3D Line, 3D Arc, 3D Spline, 3D Control Point Spline, 3D Blend Curve, 3D Point.
- **Create**: Extrude, Revolve, Hole. Menu: Extrude, Revolve, Hole, Cell Grid, Living Hinge, Create Form, Sweep, Loft, Box, Cylinder, Sphere, Torus, Wedge, Cone, Pipe, Bounding Solid, Thread, Boundary Fill, Coil, Rib, Web, Emboss, Dome, Boss, Lip, Snap Fit, Rest, Shaft Spline.
- **Modify**: Fillet, Chamfer, Shell, Press Pull. Menu: *Edges*: Fillet, Chamfer, Vertex Chamfer; *Faces*: Press Pull, Draft, Offset Face, Transform Face, Replace Face, Split Face, Delete Face; *Bodies*: Shell, Combine, Finger Joint, Split Body, Parting Draft, Scale, Remove; *Specialize*: Convert to Sheet Metal, Dogbone, Tab and Slot; then Delete.
- **Arrange**: Move / Copy, Mirror, Pattern. Menu: Move/Copy, Mirror, Rectangular Pattern, Align, Align Scan, Circular Pattern, Pattern on Path.
- **Construct**: Plane, Axis, Point. Menu: *Planes*: Plane, Offset Plane, Plane at Angle, Midplane, Plane Through Two Edges, Plane Through Axis And Point, Plane Through Three Points, Tangent Plane, Plane Along Path, Perpendicular Plane, Plane Through Point, Square To Line; *Axes*: Axis, Axis Through Cylinder/Cone/Torus, Axis Perpendicular To Face or Plane, Axis Through Two Planes, Axis Through Two Points, Axis Through Edge; *Points*: Point, Point At Vertex, Point Through Two Edges, Point Through Three Planes, Point At Center Of Circle/Sphere/Torus, Point At Edge And Plane, Point Along Path, Point at Average of Points.
- **Active Component**: Parent. Menu: Activate Parent.
- **Finish Editing**: Finish Edit. Menu: Finish Edit.
- **Configure**: Parameters, Config Table. Menu: Change Parameters, Display Configuration Table, Configure.

## Surface tab

- **Sketch**: New Sketch. Menu: Create Sketch.
- **Forms**: Create Form, Form Pipe, Form Surface. Menu: Create Form, Form Pipe, Form Surface, Form Extrude, Form Revolve, Convert to Freeform, Weld Refined Forms, Import Blender Forms, Export Blender Forms.
- **Create**: Extrude, Revolve, Sweep, Loft. Menu: Surface Extrude, Surface Revolve, Surface Sweep, Surface Loft, Thicken, Boundary Surface, Patch, Offset Surface, Midsurface, Ruled Surface, Blend Surface, Offset Curve, T-spline Surface.
- **Edit**: Trim, Untrim, Extend, Stitch. Menu: Trim, Untrim, Extend, Stitch, Split Body, Unstitch, Reverse Normal, Fair Surface, Surface Fillet, Surface Chamfer, Match Surface, Morph.
- **Mesh**: Reduce Mesh, Convert Mesh. Menu: Reduce Mesh, Convert Mesh, Section Stack, Insert Mesh, Save As Mesh.

## Assemble tab

- **Assemble Mode**: Start. Menu: Assemble Mode.
- **Components**: New Comp., From Bodies, Insert, Parts. Menu: New Component, Create Components from Bodies, Insert Design, Standard Parts.
- **Joints**: Joint, As-Built, Joint Origin, Rigid Group. Menu: Joint, As-Built Joint, Joint Origin, Rigid Group, Constrain, Joint Limits, Gear, Rack and Pinion, Screw, Cam, Reach Point.
- **Position**: Move, Ground, Capture Pos., Revert Pos.. Menu: Move Occurrence, Ground, Capture Position, Revert Position.
- **Motion**: Drive Joints, Motion Link, Motion Study, Motion Trace. Menu: Drive Joints, Motion Link, Motion Study, Motion Trace, Exploded View.
- **Contact**: Contact Sets, Contact. Menu: Enable Contact Sets, Check Contact, Enable All Contact, Disable Contact, New Contact Set, Edit Contact Set, List Contact Sets.

## Insert tab

- **Files**: Insert STEP, Insert Mesh, Point Clouds. Menu: Insert STEP, Insert Mesh, Insert Point Cloud, Insert Design, Save As Mesh, Send to Slicer, Send to App, Insert PCB.
- **Images**: Canvas, Decal, Edit Canvas. Menu: Canvas, Decal, Edit Canvas.
- **2d**: Insert DXF, Insert SVG. Menu: Insert DXF, Insert SVG, Insert Airfoil.
- **Library**: Fastener, Parts, Resize Part. Menu: Insert Fastener, Standard Parts, Change Part Size, Insert Gear, Insert Part, Edit Gear, Insert Pulley, Insert Part From Ordering Code.
- **Links**: Update Links, Break Link. Menu: Update Links, Break Link.

## Inspect tab

- **Measure**: Measure, Note, Mass Center, Properties. Menu: Measure, Add Note, Center of Mass, Component Physical Properties.
- **Section**: Section. Menu: Section Analysis.
- **Check**: Interference, Draft, Access, Contact. Menu: Interference, Draft Analysis, Accessibility Analysis, Check Contact, Overhang Analysis, Compare Bodies, Socket Reach, Thickness Analysis, Bill of Materials, Component Colors, Surface Types, Review.
- **Surface Quality**: Zebra, Curvature, Curv. Comb, Isocurve. Menu: Zebra Analysis, Curvature Map Analysis, Curvature Comb Analysis, Isocurve Analysis, Control Net Analysis, Minimum Radius Analysis, Environment Map Analysis, Continuity Analysis.
- **History**: Play History, Dependents, Inspect. Menu: Play History, Feature Dependents, Inspect Design.

## Annotate tab

- **Plane**: Plane. Menu: Add Annotation Plane.
- **Measure**: Dimension. Menu: Sketch Dimension.
- **GD&T**: GD&T, Datum. Menu: Add Model Feature Control Frame, Add Model Datum Feature.
- **Notes**: Note. Menu: Add Note.
- **Markup**: 3D Brush. Menu: 3D Brush.
- **Finish Annotate**: Finish, Cancel. Menu: Finish Annotate, Cancel Annotate.

## Manage tab

- **Parameters**: Parameters, Param. Graph. Menu: Change Parameters, Parameter Graph, Move Parameter, Import Parameters, Export Parameters.
- **Configurations**: Config Table, Configure. Menu: Display Configuration Table, Configure, Configuration Rules, Preview Configuration.
- **Materials**: Material, Appearance. Menu: Physical Material, Appearance, Validate Physical Material Data, Inspect Local Library, Export Design Library, Apply Local Library Entry.
- **Rules**: Sheet Rules, Plastic Rules, Assign Rule. Menu: Sheet Metal Rules, Manage Plastic Rules, Assign Plastic Rule.
- **Design**: Units, Compute All. Menu: Change Design Units, Compute All, Checkpoint, Restore Checkpoint.

## View tab

- **Views**: Restore View, Save View. Menu: Restore Named View, New Named View, Rename Named View, Delete Named View, List Named Views, Navigate View, Fit, Home View, Navigation Tool, Continuous Orbit, Visual Style, Grid, Ground Shadow, Navigation Bar, Browser Tree, History Timeline, Ribbon Tabs Only.
- **Select**: no buttons. Menu: empty.

## Sketch tab (while a sketch is open)

- **Create**: Line, Rectangle, Circle, Arc, X-Lines. Menu: Construction Line › (Construction Line), Line › (Line, Midpoint Line), Rectangle › (2-Point Rectangle, 3-Point Rectangle, Center Rectangle, Edge Center Rectangle, Rounded Rectangle), Circle › (Center Diameter Circle, 2-Point Circle, 3-Point Circle, 2-Tangent Circle, 3-Tangent Circle), Arc › (3-Point Arc, Center Point Arc, Tangent Arc), Slot › (Center to Center Slot, Overall Slot, Center Point Slot, Three Point Arc Slot, Center Point Arc Slot), Polygon › (Inscribed Polygon, Circumscribed Polygon, Edge Polygon), Spline › (Fit Point Spline, Control Point Spline, Control Point Spline (Degree 5)), Infinite Line, Point, Ellipse, Conic Curve, Centerline, Text, Divide Curve, Equation Curve, Helix.
- **Modify**: Trim, Offset, Fillet. Menu: Trim, Offset, Fillet, Transform, Copy Sketch Entities, Cut Sketch Entities, Paste Sketch Entities, Make Group, Extend, Blend Curve, Merge Lines, Break, Sketch Scale, Move/Copy Sketch Entities, Equal Distance Chamfer, Distance and Angle Chamfer, Two Distance Chamfer.
- **Pattern**: Mirror, Circular, Rectangular. Menu: Mirror, Circular Pattern, Rectangular Pattern.
- **Constrain**: Dimension, Horiz./Vert., Coincident, Tangent, Equal, Parallel, Perpendicular. Menu: Sketch Dimension, Horizontal/Vertical, Coincident, Tangent, Equal, Parallel, Perpendicular, Horizontal, Vertical, Normal/Construction, Sketch Constrainer, Make Group, Curvature, Polygon, Fix/Unfix, MidPoint, Concentric, Collinear, Symmetry, AutoConstrain, AutoConstrain from Datum.
- **Reference**: Project. Menu: Project, Intersect, Include 3D Geometry, Project To Surface, Intersection Curve, Spun Profile, Isoparametric Curve, Fit Curves to Mesh Section, Insert DXF, Insert SVG, Insert Airfoil, Canvas.
- **Inspect**: Sketch Report. Menu: Inspect Sketch.
- **Finish Sketch**: Finish Sketch, Cancel. Menu: Finish Sketch, Cancel Sketch, Finish with AutoConstrain.
- **Configure**: Parameters, Config Table. Menu: Change Parameters, Display Configuration Table, Configure.

## Sheet Metal tab

- **Sketch**: New Sketch. Menu: Create Sketch.
- **Create**: Flange, Path, Hem, Fold. Menu: Flange, Path Flange, Hem, Fold, Tab, Perforate, Press-in Hardware, Jog, Convert to Sheet Metal, Recognize Sheet Metal.
- **Modify**: Fillet, Chamfer. Menu: Fillet, Chamfer.
- **Flat**: Unfold, Refold, Flat Pattern. Menu: Unfold, Refold, Create Flat Pattern, Corner Join.
- **Output**: Export DXF, Bend Table. Menu: Export Flat Pattern as DXF, Export Bend Table.
- **Rules**: Sheet Rules. Menu: Sheet Metal Rules.
- **Configure**: Parameters, Config Table. Menu: Change Parameters, Display Configuration Table, Configure.

## Weldments tab

- **Sketch**: New Sketch. Menu: Create Sketch.
- **Create**: Frame Member, Weld, End Cap, Plate. Menu: Frame Member, Weld, End Cap, Mounting Plate, Weld-on Parts, Endplate Connector, Gusset, Joint Plate.
- **Modify**: Rotate. Menu: Rotate Member, Trim/Extend.
- **Configure**: Parameters, Config Table. Menu: Change Parameters, Display Configuration Table, Configure.

## Dialogs

A field without a remark always shows. The last button is the one that finishes the dialog.

### CREATE SKETCH (`sketch.create`)

- **Plane** (pick)

Ends with **OK**.

### EXTRUDE (`solid.extrude`)

- **Profiles** (pick)
- **Name** (words)
- **Direction** (list: One Side, Two Sides, Symmetric; starts as One Side)
- **Extent Type** (list: Distance, To Object, All, To Next; starts as Distance)
- **Distance** (number; when Extent Type is Distance)
- **To Object** (pick; when Extent Type is To Object)
- **To Offset** (number; when Extent Type is To Object)
- **Extend To Face** (tick box; when Extent Type is To Object)
- **Extent type 2** (list: Distance, To Object, All; starts as Distance; when Direction is Two Sides)
- **Distance 2** (number; when Direction is Two Sides, Extent type 2 is Distance)
- **To Offset 2** (number; when Direction is Two Sides, Extent type 2 is To Object)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)
- **Target Bodies** (pick; when Operation is Join, Cut or Intersect)
- **Component** (words; when Operation is New Component)
- **Body Name** (words)
- **Keep Removed Material** (tick box; under Options; when Operation is Cut)
- **Thin Extrude** (tick box; under Options)
- **Reverse Direction** (tick box; under Options; when Direction is One Side or Two Sides)
- **Wall Location** (list: Center, Inside, Outside, Two Sides; starts as Center; under Options; when Thin Extrude is on)
- **Wall Thickness** (number; under Options; when Thin Extrude is on)
- **Thickness Outside** (number; under Options; when Thin Extrude is on, Wall Location is Two Sides)
- **Start** (list: Profile Plane, Offset, From Object; starts as Profile Plane; under Advanced, which starts closed)
- **Offset** (number; under Advanced, which starts closed; when Start is Offset or From Object)
- **Symmetric Offset** (tick box; under Advanced, which starts closed; when Start is Offset or From Object)
- **Taper Angle** (number; under Advanced, which starts closed)
- **Taper angle 2** (number; under Advanced, which starts closed; when Direction is Two Sides)

Ends with **Done** (**OK** when an old feature is edited); **Apply** keeps the dialog open.

### PRESS PULL (`solid.press_pull`)

- **Profiles** (pick)
- **Name** (words)
- **Direction** (list: One Side, Two Sides, Symmetric; starts as One Side)
- **Extent Type** (list: Distance, To Object, All, To Next; starts as Distance)
- **Distance** (number; when Extent Type is Distance)
- **To Object** (pick; when Extent Type is To Object)
- **To Offset** (number; when Extent Type is To Object)
- **Extend To Face** (tick box; when Extent Type is To Object)
- **Extent type 2** (list: Distance, To Object, All; starts as Distance; when Direction is Two Sides)
- **Distance 2** (number; when Direction is Two Sides, Extent type 2 is Distance)
- **To Offset 2** (number; when Direction is Two Sides, Extent type 2 is To Object)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)
- **Target Bodies** (pick; when Operation is Join, Cut or Intersect)
- **Component** (words; when Operation is New Component)
- **Body Name** (words)
- **Keep Removed Material** (tick box; under Options; when Operation is Cut)
- **Thin Extrude** (tick box; under Options)
- **Reverse Direction** (tick box; under Options; when Direction is One Side or Two Sides)
- **Wall Location** (list: Center, Inside, Outside, Two Sides; starts as Center; under Options; when Thin Extrude is on)
- **Wall Thickness** (number; under Options; when Thin Extrude is on)
- **Thickness Outside** (number; under Options; when Thin Extrude is on, Wall Location is Two Sides)
- **Start** (list: Profile Plane, Offset, From Object; starts as Profile Plane; under Advanced, which starts closed)
- **Offset** (number; under Advanced, which starts closed; when Start is Offset or From Object)
- **Symmetric Offset** (tick box; under Advanced, which starts closed; when Start is Offset or From Object)
- **Taper Angle** (number; under Advanced, which starts closed)
- **Taper angle 2** (number; under Advanced, which starts closed; when Direction is Two Sides)

Ends with **OK**.

### REVOLVE (`solid.revolve`)

- **Profile** (pick)
- **Axis** (pick)
- **Type** (list: Angle, To Object; starts as Angle)
- **Direction** (list: One Side, Two Sides, Symmetric; starts as One Side; when Type is Angle)
- **Angle** (number; starts as 360 deg; when Type is Angle)
- **Angle 2** (number; when Type is Angle, Direction is Two Sides)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)
- **Target Bodies** (pick; when Operation is Join, Cut or Intersect)
- **Component** (words; when Operation is New Component)
- **Body Name** (words)
- **Keep Removed Material** (tick box; under Options; when Operation is Cut)

Ends with **Done** (**OK** when an old feature is edited); **Apply** keeps the dialog open.

### FILLET (`solid.fillet`)

- **Edges** (pick)
- **Name** (words)
- **Type** (list: Constant radius, Chord length, Variable radius, Spline, Two distances; starts as Constant radius)
- **Continuity** (list: Tangent (G1), Curvature (G2); starts as Tangent (G1); when Type is Constant radius)
- **Radius** (number; when Type is Constant radius, Variable radius or Spline)
- **Chord length** (number; when Type is Chord length)
- **Distance 1** (number; when Type is Two distances)
- **Distance 2** (number; when Type is Two distances)
- **Flip sides** (tick box; when Type is Two distances)
- **Face limits** (list)
- **Corners** (list)
- **Setback** (number)
- **Turns** (list)
- **End Radius** (number; under Variable Radius; when Type is Variable radius or Spline)
- **Swap Ends** (tick box; under Variable Radius; when Type is Variable radius or Spline)
- **Mid Radius** (number; under Variable Radius; when Type is Variable radius)
- **Add Mid Radius** (button; under Variable Radius; when Type is Variable radius)
- **Smooth radius change** (tick box; under Variable Radius; when Type is Variable radius)
- **Tangent Chain** (tick box; under Options)
- **Sheet corners** (tick box; under Options)
- **Keep edges** (tick box; under Options)
- **Preview** (tick box; under Options)
- **Color edges** (tick box; under Options)

Ends with **Done** (**OK** when an old feature is edited); **Apply** keeps the dialog open.

### CHAMFER (`solid.chamfer`)

- **Edges** (pick)
- **Name** (words)
- **Chamfer Type** (list: Equal Distance, Two Distances, Distance and Angle; starts as Equal Distance)
- **Distance** (number; when Chamfer Type is Equal Distance)
- **Distance 1** (number; when Chamfer Type is Two Distances or Distance and Angle)
- **Distance 2** (number; when Chamfer Type is Two Distances)
- **Angle** (number; when Chamfer Type is Distance and Angle)
- **Flip** (tick box; when Chamfer Type is Two Distances or Distance and Angle)
- **Corners** (list: Mitre, Chamfer; starts as Mitre)
- **Tangent Chain** (tick box; under Options)
- **Preview** (tick box; under Options)
- **Color edges** (tick box; under Options)

Ends with **Done** (**OK** when an old feature is edited); **Apply** keeps the dialog open.

### HOLE (`solid.hole`)

- **Placement** (list: Single, Multiple; starts as Single)
- **Face** (pick; when Placement is Single)
- **Reference 1** (pick; when Placement is Single)
- **Distance 1** (number; when Placement is Single, Reference 1 is picked)
- **Reference 2** (pick; when Placement is Single)
- **Distance 2** (number; when Placement is Single, Reference 2 is picked)
- **Offset X** (number; when a round edge is picked as reference)
- **Offset Y** (number; when a round edge is picked as reference)
- **Points** (pick; when Placement is Multiple)
- **All Sketch Points** (tick box; when Placement is Multiple)
- **Flip** (tick box; when Placement is Multiple)
- **Target Bodies** (pick)
- **Extents** (list: Distance, To Object, All; starts as Distance)
- **Hole Type** (list: Simple, Counterbore, Countersink; starts as Simple)
- **Hole Tap Type** (list: Simple, Clearance, Tapped; starts as Simple)
- **Size** (list; when Hole Tap Type is Clearance or Tapped)
- **Fit** (list: Close, Normal, Loose; starts as Normal; when Hole Tap Type is Clearance)
- **Clearance diameter** (number; when Hole Tap Type is Clearance)
- **Screw head** (list: None, Socket head cap screw (ISO 4762), Button head cap screw (ISO 7380-1), Countersunk socket head screw (ISO 10642); when Hole Tap Type is Clearance, Hole Type is Counterbore or Countersink)
- **Series** (list; when Hole Tap Type is Tapped)
- **Designation** (words; when Hole Tap Type is Tapped)
- **Class** (list; when Hole Tap Type is Tapped)
- **Tap drill diameter** (number; when Hole Tap Type is Tapped)
- **Hand** (list: Right, Left; starts as Right; when Hole Tap Type is Tapped)
- **Full thread depth** (tick box; when Hole Tap Type is Tapped)
- **Thread depth** (number; when Hole Tap Type is Tapped, Full thread depth is off)
- **Modeled** (tick box; when Hole Tap Type is Tapped)
- **Counterbore Ø** (number; when Hole Type is Counterbore)
- **Counterbore depth** (number; when Hole Type is Counterbore)
- **Countersink Ø** (number; when Hole Type is Countersink)
- **Countersink angle** (number; when Hole Type is Countersink)
- **Depth** (number; when Extents is Distance)
- **Diameter** (number; when Hole Tap Type is Simple)
- **Drill Point** (list: Flat, Angle; when Extents is Distance or To Object)
- **Tip Angle** (number; when Extents is Distance or To Object, Drill Point is Angle)
- **Bridge** (number; when Hole Type is Counterbore)
- **Head clearance** (number; when Hole Type is Countersink)
- **Far Side** (list: None, Counterbore, Countersink; starts as None; when Extents is All or To Object)

Ends with **Done** (**OK** when an old feature is edited); **Apply** keeps the dialog open.

### SHELL (`solid.shell`)

- **Faces/Body** (pick)
- **Name** (words)
- **Thickness** (number)
- **Direction** (list: Inside, Outside, Both; starts as Inside)
- **Tangent Chain** (tick box; under Options)

Ends with **OK**.

### MIRROR (`solid.mirror`)

- **Object Type** (list: Bodies, Features, Components; starts as Bodies)
- **Objects** (pick; when Object Type is Bodies)
- **Features** (pick; when Object Type is Features)
- **Components** (pick; when Object Type is Components)
- **Mirror Plane** (pick)
- **Name** (words)
- **Operation** (list: New Body, Join; starts as New Body; when Object Type is Bodies)
- **Copy As** (list: Same Part, Opposite Hand; starts as Same Part; when Object Type is Components)
- **Keep Mirrored** (tick box; when Object Type is Components)

Ends with **OK**.

### RECTANGULAR PATTERN (`solid.pattern.rectangular`)

- **Type** (list: Rectangular, Circular, Path; starts as Rectangular)
- **Object Type** (list: Bodies, Features, Components, Faces; starts as Bodies)
- **Objects** (pick; when Object Type is Bodies)
- **Features** (pick; when Object Type is Features)
- **Components** (pick; when Object Type is Components)
- **Faces** (pick; when Object Type is Faces)
- **Direction** (pick; under Direction 1)
- **Distance Type** (list: Quantity and Pitch, Quantity and Extent, Quantity and Total Length, Pitch and Extent, Quantity and List, To Object; starts as Quantity and Pitch; under Direction 1)
- **Quantity** (number; starts as 3; under Direction 1; when Distance Type is Quantity and Pitch, Quantity and Extent, Quantity and Total Length, Quantity and List or To Object)
- **Pitch** (number; under Direction 1; when Distance Type is Quantity and Pitch or Pitch and Extent)
- **Extent** (number; under Direction 1; when Distance Type is Quantity and Extent or Pitch and Extent)
- **Total Length** (number; under Direction 1; when Distance Type is Quantity and Total Length)
- **Spacing List** (words; under Direction 1; when Distance Type is Quantity and List)
- **Copy at the end** (tick box; under Direction 1; when Distance Type is Pitch and Extent)
- **Alignment** (buttons: Flip direction, Center; under Direction 1; when Object Type is Features)
- **Direction 2** (pick; under Direction 2)
- **Distance Type 2** (list: Quantity and Pitch, Quantity and Extent, Quantity and Total Length, Pitch and Extent, Quantity and List, To Object; starts as Quantity and Pitch; under Direction 2)
- **Quantity 2** (number; starts as 1; under Direction 2; when Distance Type 2 is Quantity and Pitch, Quantity and Extent, Quantity and Total Length, Quantity and List or To Object)
- **Pitch 2** (number; under Direction 2; when Distance Type 2 is Quantity and Pitch or Pitch and Extent)
- **Extent 2** (number; under Direction 2; when Distance Type 2 is Quantity and Extent or Pitch and Extent)
- **Total Length** (number; under Direction 2; when Distance Type 2 is Quantity and Total Length)
- **Spacing List 2** (words; under Direction 2; when Distance Type 2 is Quantity and List)
- **Copy at the end 2** (tick box; under Direction 2; when Distance Type 2 is Pitch and Extent)
- **Alignment 2** (buttons: Flip direction, Center; under Direction 2; when Object Type is Features)
- **Join bodies if possible** (tick box; under Options; when the copies can join)

Ends with **OK**.

### CIRCULAR PATTERN (`solid.pattern.circular`)

- **Type** (list: Rectangular, Circular, Path; starts as Circular)
- **Object Type** (list: Bodies, Features, Components, Faces; starts as Bodies)
- **Objects** (pick; when Object Type is Bodies)
- **Features** (pick; when Object Type is Features)
- **Components** (pick; when Object Type is Components)
- **Faces** (pick; when Object Type is Faces)
- **Axis** (pick)
- **Quantity** (number; starts as 6)
- **Total angle** (number; starts as 360 deg)
- **Alignment** (buttons: Flip direction, Center)
- **Join bodies if possible** (tick box; under Options; when the copies can join)

Ends with **OK**.

### PATTERN ON PATH (`solid.pattern.path`)

- **Type** (list: Rectangular, Circular, Path; starts as Path)
- **Object Type** (list: Bodies, Features, Components; starts as Bodies)
- **Objects** (pick; when Object Type is Bodies)
- **Features** (pick; when Object Type is Features)
- **Components** (pick; when Object Type is Components)
- **Path** (pick)
- **Quantity** (number; starts as 4)
- **Distance Type** (list: Spacing, Extent; starts as Spacing)
- **Spacing** (number; when Distance Type is Spacing)
- **Distance** (number; when Distance Type is Extent)
- **Measured** (list: Along path, Straight line; starts as Along path)
- **Start point** (list: Distance, Fraction; starts as Distance)
- **Position** (number; when Start point is Fraction)
- **Orientation** (list: Identical, Path direction; starts as Identical)
- **Flip direction** (tick box; under Options)

Ends with **OK**.

### BOX (`solid.box`)

- **Point** (pick)
- **Length** (number; starts as 20 mm)
- **Width** (number; starts as 20 mm)
- **Height** (number; starts as 20 mm)
- **Placement** (list: Corner, Center; starts as Corner)
- **X** (number)
- **Y** (number)
- **Z** (number)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)
- **Target Bodies** (pick; when Operation is Join, Cut or Intersect)
- **Component** (words; when Operation is New Component)
- **Body Name** (words)
- **Keep Removed Material** (tick box; under Options; when Operation is Cut)

Ends with **OK**.

### CYLINDER (`solid.cylinder`)

- **Face** (pick)
- **Reference 1** (pick)
- **Distance 1** (number; when Reference 1 is picked)
- **Reference 2** (pick)
- **Distance 2** (number; when Reference 2 is picked)
- **Size** (list: Diameter, Radius; starts as Diameter)
- **Diameter** (number; starts as 20 mm; when Size is Diameter)
- **Radius** (number; when Size is Radius)
- **Height** (number; starts as 20 mm)
- **Placement** (only shown; starts as Base Center)
- **X** (number; when no face is picked)
- **Y** (number; when no face is picked)
- **Z** (number; when no face is picked)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)
- **Target Bodies** (pick; when Operation is Join, Cut or Intersect)
- **Component** (words; when Operation is New Component)
- **Body Name** (words)
- **Keep Removed Material** (tick box; under Options; when Operation is Cut)

Ends with **OK**.

### CONE (`solid.cone`)

- **Face** (pick)
- **Reference 1** (pick)
- **Distance 1** (number; when Reference 1 is picked)
- **Reference 2** (pick)
- **Distance 2** (number; when Reference 2 is picked)
- **Diameter** (number; starts as 20 mm)
- **Top diameter** (number)
- **Height** (number)
- **Placement** (only shown; starts as Base Center)
- **X** (number; when no face is picked)
- **Y** (number; when no face is picked)
- **Z** (number; when no face is picked)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)
- **Target Bodies** (pick; when Operation is Join, Cut or Intersect)
- **Component** (words; when Operation is New Component)
- **Body Name** (words)
- **Keep Removed Material** (tick box; under Options; when Operation is Cut)

Ends with **OK**.

### SPHERE (`solid.sphere`)

- **Point** (pick)
- **Size** (list: Diameter, Radius; starts as Diameter)
- **Diameter** (number; starts as 20 mm; when Size is Diameter)
- **Radius** (number; when Size is Radius)
- **Placement** (only shown; starts as Center)
- **X** (number)
- **Y** (number)
- **Z** (number)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)
- **Target Bodies** (pick; when Operation is Join, Cut or Intersect)
- **Component** (words; when Operation is New Component)
- **Body Name** (words)
- **Keep Removed Material** (tick box; under Options; when Operation is Cut)

Ends with **OK**.

### COIL (`solid.coil`)

- **Profile** (pick)
- **Axis** (pick)
- **Size by** (list: Revolutions and pitch, Height and pitch, Height and revolutions; starts as Revolutions and pitch)
- **Diameter** (number; starts as 40 mm)
- **Revolutions** (number; starts as 4; when Size by is Revolutions and pitch or Height and revolutions)
- **Pitch** (number; starts as 8 mm; when Size by is Revolutions and pitch or Height and pitch)
- **Height** (number; when Size by is Height and pitch or Height and revolutions)
- **Section size** (number; starts as 3 mm)
- **Direction** (words; when no axis is picked)
- **Section** (list: Circular, Square, Triangle; starts as Circular)
- **Section position** (list: Inside, Center, Outside; starts as Center)
- **Start angle** (number)
- **Clockwise** (tick box; under Options)
- **Reverse Direction** (tick box; under Options)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)
- **Target Bodies** (pick; when Operation is Join, Cut or Intersect)
- **Component** (words; when Operation is New Component)
- **Body Name** (words)
- **Keep Removed Material** (tick box; under Options; when Operation is Cut)

Ends with **OK**.

### MOVE (`solid.move`)

- **Object** (list: Components, Bodies)
- **Selection** (pick)
- **Move Type** (list: Free Move, Translate, Rotate, Point to Point, Point to Position; starts as Free Move)
- **Pivot** (pick; when Move Type is Free Move or Rotate)
- **Axis** (pick; when Move Type is Rotate)
- **X Distance** (number; when Move Type is Free Move or Translate)
- **Y Distance** (number; when Move Type is Free Move or Translate)
- **Z Distance** (number; when Move Type is Free Move or Translate)
- **X Angle** (number; when Move Type is Free Move)
- **Y Angle** (number; when Move Type is Free Move)
- **Z Angle** (number; when Move Type is Free Move)
- **Angle** (number; when Move Type is Rotate)
- **Pivot X** (number; when Move Type is Rotate)
- **Pivot Y** (number; when Move Type is Rotate)
- **Pivot Z** (number; when Move Type is Rotate)
- **From** (pick; when Move Type is Point to Point)
- **To** (pick; when Move Type is Point to Point)
- **Point** (pick; when Move Type is Point to Position)
- **X** (number; when Move Type is Point to Position)
- **Y** (number; when Move Type is Point to Position)
- **Z** (number; when Move Type is Point to Position)
- **Create Copy** (tick box; under Options)
- **Capture All Positions** (tick box; under Options; when Object is Components)
- **Keep Axes With Body** (tick box; under Options; when Object is Bodies)

Ends with **Done** (**OK** when an old feature is edited); **Apply** keeps the dialog open.

### COMBINE (`solid.combine`)

- **Target Body** (pick)
- **Tool Bodies** (pick)
- **Operation** (list: Join, Cut, Intersect; starts as Join)
- **Offset** (number; when Operation is Cut)
- **Faces** (list; when Operation is Cut)
- **Round Edges** (tick box; when Operation is Cut)
- **Round Radius** (number; when Operation is Cut)
- **New Component** (tick box; under Options)
- **Keep Tools** (tick box; under Options)

Ends with **OK**.

### DRAFT (`solid.draft`)

- **Faces** (pick)
- **Neutral plane** (pick)
- **Angle** (number; starts as 5 deg)

Ends with **OK**.

### OFFSET FACE (`solid.offset_face`)

- **Faces** (pick)
- **Name** (words)
- **Distance** (number; starts as 2 mm)

Ends with **OK**.

### SCALE (`solid.scale`)

- **Bodies** (pick)
- **Base point** (pick)
- **Type** (list: Uniform, Per axis; starts as Uniform)
- **Scale factor** (number; starts as 2; when Type is Uniform)
- **X** (number; when Type is Per axis)
- **Y** (number; when Type is Per axis)
- **Z** (number; when Type is Per axis)

Ends with **OK**.

### SPLIT BODY (`solid.split_body`)

- **Body to split** (pick)
- **Splitting tool** (pick)
- **Cut with** (list; when the splitting tool is a face)

Ends with **OK**.

### DELETE FACE (`face.delete`)

- **Delete** (list: Bodies, Faces; starts as Faces)
- **Faces** (pick)
- **Heal** (tick box; starts as on; under Options)

Ends with **OK**.

### RIB (`solid.rib`)

- **Curves** (pick)
- **Name** (words)
- **Direction** (list: In plane, Normal; starts as In plane)
- **Thickness** (number; starts as 2 mm)
- **Depth** (number)
- **Draft angle** (number)
- **Pull direction** (pick)
- **Flip** (tick box; under Options)
- **Symmetric** (tick box; under Options)
- **Extend ends** (tick box; under Options; when Direction is In plane)

Ends with **OK**.

### WEB (`solid.web`)

- **Curves** (pick)
- **Name** (words)
- **Direction** (list: In plane, Normal; starts as In plane)
- **Thickness** (number; starts as 2 mm)
- **Depth** (number)
- **Draft angle** (number)
- **Pull direction** (pick)
- **Flip** (tick box; under Options)
- **Symmetric** (tick box; under Options)
- **Extend ends** (tick box; under Options; when Direction is In plane)

Ends with **OK**.

### SWEEP (`solid.sweep`)

- **Profile** (pick)
- **Path** (pick)
- **Direction** (pick)
- **Rail** (pick)
- **Second Rail** (pick)
- **Orientation** (list: Turn with Path, Keep as Drawn, Follow Direction; starts as Turn with Path)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)
- **Target Bodies** (pick; when Operation is Join, Cut or Intersect)
- **Component** (words; when Operation is New Component)
- **Body Name** (words)
- **Keep Removed Material** (tick box; under Options; when Operation is Cut)
- **Twist** (number; under Advanced)
- **End Scale** (number; under Advanced)
- **Rail Fit** (list: Scale, Stretch; starts as Scale; under Advanced)

Ends with **OK**.

### LOFT (`solid.loft`)

- **Profiles** (pick)
- **Rail** (pick)
- **Second Rail** (pick)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)
- **Target Bodies** (pick; when Operation is Join, Cut or Intersect)
- **Component** (words; when Operation is New Component)
- **Body Name** (words)
- **Keep Removed Material** (tick box; under Options; when Operation is Cut)
- **Tip** (list; when a section is a point)
- **Rail Type** (list: Guide, Centerline; starts as Guide)
- **Rail Fit** (list: Scale, Stretch; starts as Scale; when Rail Type is Guide)
- **Start continuity** (list)
- **End continuity** (list)

Ends with **OK**.

### THREAD (`solid.thread`)

- **Cylindrical face** (pick)
- **Start side (optional)** (pick; when both ends of the round face are free)
- **Up to** (pick; when Extent is Up to)
- **Series** (list)
- **Modeled** (tick box; under Options)
- **Automatic size** (tick box; under Options)
- **Size** (list)
- **Designation** (words)
- **Class** (list)
- **Hand** (list: Right, Left, Both; starts as Right)
- **Interleaved Grooves** (list: 1, 2, 3, 4, 5, 6, 7, 8; starts as 1)
- **Steep Flank** (list: End, Start; starts as End; when a buttress thread)
- **Extent** (list: Full, Length, Up to; starts as Full)
- **Length** (number; starts as 10 mm; when Extent is Length)
- **Offset** (number)
- **Chamfer** (list: None, Start, End, Both; under Ends)
- **Chamfer Angle** (number; under Ends; when Chamfer is Start, End or Both)
- **Chamfer Depth** (number; under Ends; when Chamfer is Start, End or Both)
- **End** (list: Square, Fade; starts as Square; under Ends; when Modeled is on)
- **Fade Length** (number; under Ends; when Modeled is on, End is Fade)
- **Run to the hole's bottom** (tick box; under Ends; when Modeled is on)
- **Clearance** (number; under Ends; when Modeled is on)

Ends with **OK**.

### Plane (`construct.plane`)

- **Type** (list)
- **First plane** (pick; when depends on Type)
- **Name** (words)
- **Reverse normal** (tick box; under Options)

Ends with **OK**.

### OFFSET PLANE (`construct.plane.offset`)

- **Type** (list)
- **Plane** (pick)
- **Through point** (pick)
- **Distance** (number)
- **Reverse normal** (tick box; under Options)
- **Name** (words)

Ends with **OK**.

### PLANE AT ANGLE (`construct.plane.at_angle`)

- **Type** (list)
- **Plane** (pick)
- **Axis** (pick)
- **Angle** (number; starts as 45 deg)
- **Axis** (list: Default, Through the axis, Use axis direction only; starts as Default)
- **Pivot** (pick)
- **Reverse normal** (tick box; under Options)
- **Name** (words)

Ends with **OK**.

### SURFACE EXTRUDE (`surface.extrude`)

- **Profiles or curves** (pick)
- **Extent Type** (list: Distance, To Object, To Next; starts as Distance)
- **Distance** (number; when Extent Type is Distance)
- **To Object** (pick; when Extent Type is To Object)
- **To Offset** (number; when Extent Type is To Object)
- **Direction** (list: One Side, Symmetric, Flipped; starts as One Side; when Extent Type is Distance)
- **Taper Angle** (number)

Ends with **OK**.

### PATCH (`surface.patch`)

- **Boundary** (pick)
- **Pass through** (pick)
- **Continuity** (list)

Ends with **OK**.

### STITCH (`surface.stitch`)

- **Surfaces** (pick)
- **Tolerance** (number)

Ends with **OK**.

### THICKEN (`surface.thicken`)

- **Surfaces** (pick)
- **Thickness** (number; starts as 2 mm)
- **Direction** (list: One Side, Symmetric; starts as One Side)
- **Operation** (list: New Body, Join, Cut, Intersect, New Component)

Ends with **OK**.

### EXTEND (`surface.extend`)

- **Edges** (pick)
- **Extent Type** (list: Distance, To Object, Each Other; starts as Distance)
- **Distance** (number; when Extent Type is Distance)
- **Type** (list: Continue, Perpendicular, Angle; starts as Continue)
- **Flip** (tick box; when Type is Perpendicular)
- **Angle** (number; when Type is Angle)
- **Continuity** (list)

Ends with **OK**.

### FLANGE (`sheet.flange`)

- **Profile / Edges** (pick)
- **Type** (only shown: Base, Edge, Contour)
- **Distance** (number; when a contour flange)
- **Rule** (list; when a base or contour flange)
- **Orientation** (list: Center, Side 1, Side 2; starts as Center; under Options; when a contour flange)
- **Direction** (list: One Side, Symmetric; starts as One Side; under Options; when a contour flange)
- **Other side** (tick box; under Options; when a contour flange)
- **Height** (number; when an edge flange)
- **Angle** (number; starts as 90 deg; when an edge flange)
- **Bend Position** (list: Inside, Outside, Middle, Material Outside, Tangent to Edge; starts as Inside; when an edge flange)
- **Height From** (list: Outer Sharp, Inner Sharp, Tangent; starts as Outer Sharp; when an edge flange)
- **Add bend** (button; under Further Bends; when an edge flange)
- **Bend Radius** (number; under Advanced, which starts closed; when an edge flange)
- **Bend Offset** (number; under Advanced, which starts closed; when an edge flange)
- **Bend Relief Shape** (list: Rule, Rectangular, Obround, Tear; starts as Rule; under Advanced, which starts closed; when an edge flange)
- **Corner Relief Shape** (list: Rule, Notch, Round, Rectangular, Tear; starts as Rule; under Advanced, which starts closed; when an edge flange)
- **Corner Relief** (number; under Advanced, which starts closed; when an edge flange)
- **Start Set-back** (number; under Advanced, which starts closed; when an edge flange)
- **End Set-back** (number; under Advanced, which starts closed; when an edge flange)
- **Start Extension** (number; under Advanced, which starts closed; when an edge flange)
- **End Extension** (number; under Advanced, which starts closed; when an edge flange)
- **Flip** (tick box; under Options)
- **Profile Sketch** (tick box; under Options; when an edge flange)

Ends with **OK**.

### UNFOLD (`sheet.unfold`)

- **Body (last if none)** (pick)

Ends with **OK**.

### REFOLD (`sheet.refold`)

- **Body (last if none)** (pick)

Ends with **OK**.

### HEM (`sheet.hem`)

- **Edges** (pick)
- **Type** (only shown; starts as Flat)
- **Length** (number; starts as 5 mm)
- **Gap** (number)
- **Flip** (tick box; under Options)

Ends with **OK**.

### FOLD (`sheet.fold`)

- **Bend Line** (pick)
- **Fixed Face** (pick)
- **Bend Line Position** (list: Centerline, Start of Bend, End of Bend, Outside Mould Line; starts as Centerline)
- **Angle** (number; starts as 90 deg)
- **Bend Radius** (number)
- **Flip** (tick box; under Options)
- **Stationary Side** (list)

Ends with **OK**.

### PATH FLANGE (`sheet.path_flange`)

- **Edge** (pick)
- **Path** (pick)
- **Flanges** (only shown)
- **Bend Radius** (number)

Ends with **OK**.

### TAB (`sheet.tab`)

- **Profile** (pick)
- **Thickness** (only shown)

Ends with **OK**.

### SHEET METAL RULES (`sheet.manage_rules`)

- **Rule** (list: New rule…, ...)
- **Name** (words; when Rule is New rule…)
- **Material** (words)
- **Thickness** (number)
- **Unfold** (list: K Factor, Bend Deduction, Bend Allowance; starts as K Factor)
- **K Factor** (number; when Unfold is K Factor)
- **Bend Radius** (number)
- **Bend Relief Shape** (list: Rectangular, Obround, Tear; starts as Rectangular)
- **Relief Width** (number)
- **Relief Depth** (number)
- **Corner Relief Shape** (list: Notch, Round, Rectangular, Tear; starts as Notch)
- **Corner Relief** (number)
- **Hem Gap** (number)
- **Angle Display** (list: Bend, Included; starts as Bend)
- **Active rule** (tick box)
- **Delete rule** (button)

Ends with **OK**.

### BOSS (`plastic.boss`)

- **Position** (pick)
- **Diameter** (number; starts as 6 mm)
- **Height** (number; starts as 10 mm)
- **Hole Diameter** (number; starts as 3 mm; under Options)
- **Hole Depth** (number; under Options)
- **Draft Angle** (number; under Advanced, which starts closed)
- **Root Fillet** (number; under Advanced, which starts closed)
- **Ribs** (number; under Advanced, which starts closed)
- **Rib Thickness** (number; under Advanced, which starts closed; when Ribs is 1 or more)
- **Rib Length** (number; under Advanced, which starts closed; when Ribs is 1 or more)
- **Rib Offset** (number; under Advanced, which starts closed; when Ribs is 1 or more)

Ends with **OK**.

### LIP (`plastic.lip`)

- **Rim face** (pick)
- **Type** (list: Lip, Groove; starts as Lip)
- **Rim Edge** (list: Inside, Outside; starts as Inside)
- **Width** (number; starts as 1.5 mm)
- **Height** (number; starts as 2 mm)
- **Clearance** (number; when Type is Groove)

Ends with **OK**.

### SNAP FIT (`plastic.snap_fit`)

- **Position** (pick)
- **Catch Direction** (list: +X, −X, +Y, −Y, +Z, −Z; when Position is picked)
- **Length** (number; starts as 10 mm)
- **Thickness** (number; starts as 1.5 mm)
- **Width** (number; starts as 5 mm)
- **Catch Depth** (number; starts as 1 mm)
- **Catch Length** (number; starts as 2 mm)
- **Base Height** (number)
- **Body** (list: Join, New Body; starts as Join)

Ends with **OK**.

### FRAME MEMBER (`frame.member`)

- **Path** (pick)
- **Section (optional)** (pick)
- **Corner Overrides** (pick)
- **Path group** (list)
- **Add path group** (button)
- **All Lines** (tick box; when one path group)
- **One Continuous Member** (tick box)
- **Profile** (list: Bar, Round Bar, Rectangular Tube, Round Tube, L-Angle, Channel, I-Beam; when no section is picked)
- **Width** (number; when Profile is Bar, Rectangular Tube, L-Angle, Channel or I-Beam)
- **Height** (number; when Profile is Bar, Rectangular Tube, L-Angle, Channel or I-Beam)
- **Wall** (number; when Profile is Rectangular Tube or Round Tube)
- **Diameter** (number; when Profile is Round Bar or Round Tube)
- **Thickness** (number; when Profile is L-Angle)
- **Web thickness** (number; when Profile is Channel or I-Beam)
- **Flange thickness** (number; when Profile is Channel or I-Beam)
- **Corner radius** (number; when Profile is Bar)
- **Outer radius** (number; when Profile is Rectangular Tube)
- **Inner radius** (number; when Profile is Rectangular Tube)
- **Root radius** (number; when Profile is L-Angle, Channel or I-Beam)
- **Toe radius** (number; when Profile is L-Angle or Channel)
- **Flange slope** (number; when Profile is Channel)
- **Anchor** (list: Origin, Center, Centroid, Top Left, Top Middle, Top Right, Left Middle, Right Middle, Bottom Left, Bottom Middle, Bottom Right)
- **Offset A** (number)
- **Offset B** (number)
- **Angle** (number)
- **Mirror** (tick box)
- **Name** (words)
- **Up Axis** (list: Z, Y, X, -Z, -Y, -X; starts as Z)
- **Ghost Frame Members** (tick box)
- **Corner Type** (list: Auto, None, Mitre, Butt; starts as Auto)
- **Flip** (tick box; when Corner Type is Butt)
- **Fit Ends to Earlier Frames** (tick box; when Corner Type is Auto, Mitre or Butt)
- **Coped** (tick box)
- **Gap** (number)

Ends with **OK**.

### TRIM/EXTEND (`frame.trim`)

- **Members** (pick)
- **Trim to** (pick)
- **End** (list: Nearer End, Start, End; starts as Nearer End)
- **Gap** (number)

Ends with **OK**.

### END CAP (`frame.end_cap`)

- **End Faces** (pick)
- **Thickness** (number; starts as 6 mm)
- **Direction** (list: Outward, Inward; starts as Outward)
- **Edge Offset** (tick box)
- **Inset By** (list: Ratio of thickness, Length; starts as Ratio of thickness; when Edge Offset is on)
- **Inset Ratio** (number; when Edge Offset is on, Inset By is Ratio of thickness)
- **Inset** (number; when Edge Offset is on, Inset By is Length)
- **Corner Chamfer** (number)

Ends with **OK**.

### GUSSET (`frame.gusset`)

- **First Support** (pick)
- **Second Support** (pick)
- **Outline** (list: Triangular, Clipped Tips; starts as Triangular)
- **First Leg** (number; starts as 75 mm)
- **Second Leg** (number; starts as 75 mm)
- **Thickness** (number; starts as 6 mm)
- **Outer Tip Clip** (number; when Outline is Clipped Tips)
- **Corner Relief** (number)
- **Joint Offset** (number)
- **Thickness Placement** (list: Negative Side, Centered, Positive Side; starts as Centered)

Ends with **OK**.

### Create Components from Bodies (`component.from_bodies`)

- **Bodies** (pick)
- **Select All** (button)

Ends with **OK**.

### JOINT (`joint.create`)

- **Component 1** (pick)
- **Component 2** (pick)
- **Alignment 1 (optional)** (pick)
- **Alignment 2 (optional)** (pick)
- **Type** (list: Rigid, Revolute, Slider, Cylindrical, Pin-slot, Planar, Ball, Parallel, Perpendicular, Angle, Point on plane, Point on line, Line on plane; starts as Rigid)
- **Name** (words)
- **Invert alignment** (tick box)
- **Angle** (number)
- **Offset X** (number; under Position, which starts closed)
- **Offset Y** (number; under Position, which starts closed)
- **Offset Z** (number; under Position, which starts closed)
- **Flip** (tick box; under Options)
- **Capture position** (tick box; under Options)
- **Preview alignment on hover** (tick box; under Options)
- **Component 1 between two faces** (tick box; under Options)
- **Component 2 between two faces** (tick box; under Options)
- **▶ Play** (button; when Type is not Rigid)
- **Minimum** (number; under Limits, which starts closed; when a limit is on)
- **Maximum** (number; under Limits, which starts closed; when a limit is on)

Ends with **OK**.

### AS-BUILT JOINT (`joint.as_built`)

- **Components** (pick)
- **Position** (pick)
- **Type** (list: Rigid, Revolute, Slider, Cylindrical, Pin-slot, Planar, Ball, Parallel, Perpendicular, Angle, Point on plane, Point on line, Line on plane; starts as Rigid)
- **Name** (words)
- **Minimum** (number; under Limits, which starts closed; when a limit is on)
- **Maximum** (number; under Limits, which starts closed; when a limit is on)

Ends with **OK**.

### DRIVE JOINTS (`joint.drive`)

- **Joint** (list)
- **Angle** (number; when the joint turns)
- **Distance** (number; when the joint slides)
- **Show ghost** (tick box)

Ends with **OK**.

### GEAR (`joint.gear`)

- **Gear 1 (optional)** (pick)
- **Gear 2 (optional)** (pick)
- **Gear 1** (list)
- **Gear 2** (list)
- **Radius 1** (number)
- **Radius 2** (number)
- **Ratio** (only shown)
- **Internal gear** (tick box; under Options)
- **Reverse** (tick box; under Options)
- **Animate** (tick box)

Ends with **OK**.

### INTERFERENCE (`inspect.interference`)

- **Bodies (all if none)** (pick)
- **Clearance** (number)
- **Compute** (button)

Has no button that finishes it; close it with the ×.

### INSERT GEAR (`gear.insert`)

- **Start from** (buttons)
- **Reset** (button)
- **Internal gear** (tick box)
- **Module** (number)
- **Teeth** (number)
- **Pressure angle** (number)
- **Face width** (number)
- **Profile shift** (number; when Internal gear is off)
- **Backlash** (number)
- **Backlash thickens the teeth** (tick box; when Backlash is more than 0)
- **Clearance (× module)** (number)
- **Profile accuracy (points per flank)** (number)
- **Helix angle** (number)
- **Double helical** (tick box)
- **Ring thickness** (number; when Internal gear is on)
- **Axle hole diameter** (number; when Internal gear is off)
- **Axle hole offset** (number; when Axle hole diameter is more than 0)

Ends with **OK**.

### INSERT PART (`parts.fastener`)

- **Holes (optional)** (pick)
- **Unit system** (list: Metric, Inch; starts as Metric)
- **Type** (list: Socket head cap screw, Button head cap screw, Countersunk socket screw, Hex head bolt / screw, Pan head screw, cross recess, Hex nut, Thin hex nut, Parallel pin (dowel), Parallel pin, unhardened, Deep groove ball bearing (envelope), ...)
- **Size** (list)
- **Length** (list; when the part comes in lengths)
- **Material** (list)
- **Modeled thread** (tick box; when the part has a thread)
- **Flip** (tick box)
- **Name** (words)

Ends with **OK**.

### Change Part Size (`parts.resize`)

- **Type** (only shown)
- **Size** (list)
- **Length** (list)
- **Configuration** (only shown)

Ends with **OK**.

### EXPLODED VIEW (`explode.create`)

- **Name** (words)
- **Explode** (number)

Ends with **OK**.

### PHYSICAL MATERIAL (`material.assign`)

- **Bodies** (pick)
- **Material** (list: Steel, Aluminum, ...)
- **New** (button)
- **Duplicate** (button)
- **Edit** (button)

Ends with **OK**.

### OFFSET (`sketch.offset`)

- **Curves** (pick)
- **Direction** (list)
- **Distance** (number)
- **Distance 2** (number; when both sides, each with its own distance)
- **Instances** (number)
- **Flip** (tick box; under Options; when not symmetric)
- **Chain** (tick box; under Options)
- **Free endpoints** (tick box; under Options)

Ends with **Done** (**OK** when an old feature is edited); **Apply** keeps the dialog open.

### FILLET (`sketch.fillet`)

- **Corners** (pick)
- **Radius** (number)

Ends with **OK**.

### CIRCULAR PATTERN (`sketch.pattern.circular`)

- **Entities** (pick)
- **Center** (pick)
- **Quantity** (number)
- **Total angle** (number)
- **Alignment** (buttons: Flip direction, Center)

Ends with **Done** (**OK** when an old feature is edited); **Apply** keeps the dialog open.

### EDIT TEXT (`sketch.text`)

- **Text** (words)
- **Font** (list)
- **Style** (buttons)
- **Alignment** (buttons)
- **Vertical** (buttons)
- **Color** (tick box)
- **X** (number)
- **Y** (number)
- **Height** (number)
- **Angle** (number)
- **Letter Spacing** (number)
- **Line Spacing** (number)
- **Path** (pick)
- **Reverse** (tick box; under Options; when Path is picked)

Ends with **OK**.

## Windows

- **Parameters** (`parameters.change`): Add parameter, Name, Unit, Expression, Value, Comment, Apply, Cancel, Key parameters, Named, Apply each change as you leave its field, Group model parameters by component. Ends with **OK**.
- **CONFIGURATIONS** (`config.table`): Add configuration, Add column, Activate, Update, Suppress, Configuration, Material, Appearance, Filter, Rebuild All, Configurations as columns, Apply. Ends with **OK**.
- **Set up your drawing** (`drawing.create`): Standard view layout, Create standard views, Blank drawing sheet, Set up blank sheet, Saved drawing template, Browse templates.
- **Detail View** (`drawing.view.detail.planned`): Shape, Circle, Rectangle, Center, Radius, Width, Height, Scale, Border, View settings…. Ends with **OK**.
- **Section View** (`drawing.view.section.planned`): Kind, Full, Half. Ends with **OK**.
- **Break View** (`drawing.view.break`): Shortening direction, Horizontal, Vertical, Custom, Gap on paper, Redraw all breaks, Remove all breaks. Ends with **Finish**.
- **Parts List** (`drawing.parts_list`): Model, Heading, Top, Bottom, Row height, Columns, Press-in hardware, Items, Renumber. Ends with **OK**.
- **Balloon** (`drawing.balloon`): Number, Parts list. Ends with **Finish**.
- **Dimension** (`drawing.dimension`): Type, Linear, Length, Angle, Layout, Offset, Overall size of the part (corners included). Ends with **OK**.

## Names elsewhere

Browser, History, Origin, Bodies, Sketches, Exploded Views, Assembled, Named Selections, Features, Ground, Home, Undo, Redo, File, Search commands, Look At, Slice, Fully constrained, Edit Feature, Show Exploded View, Face center, Design, Drawing, Workspace, Construction mode (X), Cancel Sketch, Front, Top, Right, Save, Rename, Delete, Select, Cancel, Sketch, Select Other, XY, XZ, YZ, TOP, FRONT, RIGHT, Title, Identification number.

## Commands the lessons use that have no button

- `sketch.move_point`: drag the point in the sketch.
- `timeline.roll_to`: drag the thin marker in History.
- `timeline.edit`: double-click the feature's icon in History; its own dialog opens.
- `timeline.redefine`: double-click the feature's icon in History; its own dialog opens.
- `drawing.create`: Workspace, then Drawing, then Create standard views.
- `drawing.open`: Workspace, then Drawing.
- `drawing.sheet.set`: double-click a box of the sheet's title block.

Commands with no button are reached with **Search commands** (top right, or the S key).
