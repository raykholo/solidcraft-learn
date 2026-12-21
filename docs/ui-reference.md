# SolidCraft ribbon reference (0.68.0)

Read from the running app on 2026-12-21: button labels as the ribbon shows them, and each group's
menu (the arrow under the group's name) as it opens. Hints may name either the button or the menu
item, with the group and tab it sits in. This file is the source for button names in lessons. The
command registry (`solidcraft-cli commands`) has its own `label` and `panel` fields, which are command
titles for search, NOT ribbon placement: "Create Sketch" in panel CREATE is the **New Sketch** button
in the **Sketch** group.

Notation: **Tab**: Group: buttons. Menu: items in the group's menu.

## Model tab
- **Sketch**: New Sketch. Menu: Create Sketch, 3D Sketch, Edit Sketch (3D Line, 3D Arc, 3D Spline, 3D Control Point Spline, 3D Blend Curve, 3D Point, greyed until a 3D sketch is open).
- **Create**: Extrude, Revolve, Hole. Menu: Extrude, Revolve, Hole, Cell Grid, Living Hinge, Sweep, Loft, Box, Cylinder, Sphere, Torus, Wedge, Cone, Pipe, Bounding Solid, Thread, Boundary Fill, Coil, Rib, Web, Emboss, Dome, Boss, Lip, Snap Fit, Rest, Shaft Spline.
- **Modify**: Fillet, Chamfer, Shell, Press Pull. Menu, Edges: Fillet, Chamfer, Vertex Chamfer. Faces: Press Pull, Draft, Offset Face, Transform Face, Replace Face, Split Face, Delete Face. Bodies: Shell, Combine, Finger Joint, Split Body, Parting Draft, Scale, Remove. Specialize: Convert to Sheet Metal, Dogbone, Tab and Slot. Then Delete.
- **Arrange**: Move / Copy, Mirror, Pattern. Menu: Move/Copy, Mirror, Rectangular Pattern, Align, Align Scan, Circular Pattern, Pattern on Path.
- **Configure**: Parameters, Config Table. Menu: Change Parameters, Display Configuration Table, Configure.
- **Construct**: Plane, Axis, Point. Menu, Planes: Plane, Offset Plane, Plane at Angle, Midplane, Plane Through Two Edges, Plane Through Axis And Point, Plane Through Three Points, Tangent Plane, Plane Along Path, Perpendicular Plane, Plane Through Point, Square To Line. Axes: Axis, Axis Through Cylinder/Cone/Torus, Axis Perpendicular To Face or Plane, Axis Through Two Planes, Axis Through Two Points, Axis Through Edge. Points: Point, Point At Vertex, Point Through Two Edges, Point Through Three Planes, Point At Center Of Circle/Sphere/Torus, Point At Edge And Plane, Point Along Path, Point at Average of Points.

## Sketch tab (shown while a sketch is open, between View and Sheet Metal)
- **Create**: Line, Rectangle, Circle, Arc, X-Line (each with a small arrow for its kinds). Menu: Construction Line ›, Line › (Line, Midpoint Line), Rectangle › (2-Point Rectangle, 3-Point Rectangle, Center Rectangle, Edge Center Rectangle, Rounded Rectangle), Circle › (Center Diameter Circle, 2-Point Circle, 3-Point Circle, 2-Tangent Circle, 3-Tangent Circle), Arc › (3-Point Arc, Center Point Arc, Tangent Arc), Slot › (Center to Center Slot, Overall Slot, Center Point Slot, Three Point Arc Slot, Center Point Arc Slot), Polygon › (Inscribed Polygon, Circumscribed Polygon, Edge Polygon), Spline ›, Infinite Line, Point, Ellipse, Conic Curve, Centerline, Text, Coordinate Crosshairs, Divide Curve, Equation Curve.
- **Modify**: Trim, Offset, Fillet. Menu: Trim, Offset, Fillet, Transform, Copy/Cut/Paste Sketch Entities, Make Group, Blend Curve, Merge Lines, Chamfer ›, Extend, Break, Sketch Scale, Move/Copy Sketch Entities.
- **Pattern**: Mirror, Circular, Rectangular. Menu: Mirror, Circular Pattern, Rectangular Pattern.
- **Constrain**: Dimension, and a grid of constraint icons. Menu: Sketch Dimension, Horizontal/Vertical, Coincident, Tangent, Equal, Parallel, Perpendicular, Horizontal, Vertical, Normal/Construction, Sketch Constrainer, Make Group, Fix/Unfix, MidPoint, Concentric, Collinear, Symmetry, Curvature, Polygon, AutoConstrain, AutoConstrain from Datum.
- **Reference**: Project. **Inspect**: Sketch Report. **Configure**: Parameters, Config Table. **Exit**: Finish Sketch, Cancel.

## Surface tab
- **Sketch**: New Sketch. Menu: Create Sketch.
- **Forms**: Create Form, Form Pipe, Form Surface. Menu adds Weld Refined Forms, Import Blender Forms, Export Blender Forms.
- **Create**: Extrude, Revolve, Sweep, Loft. Menu: Surface Extrude, Surface Revolve, Surface Sweep, Surface Loft, Thicken, Boundary Surface, Patch, Offset Surface, Midsurface, Ruled Surface, Blend Surface, Offset Curve.
- **Edit**: Trim, Untrim, Extend, Stitch. Menu: Trim, Untrim, Extend, Stitch, Split Body, Unstitch, Reverse Normal, Fair Surface, Surface Fillet, Surface Chamfer, Match Surface, Morph.
- **Mesh**: Reduce Mesh, Convert Mesh. Menu adds Section Stack, Insert Mesh, Save As Mesh.

## Assemble tab
- **Assemble**: Start. Menu: Assemble Mode.
- **Components**: New Comp., From Bodies, Insert, Parts. Menu: New Component, Create Components from Bodies, Insert Design, Standard Parts.
- **Joints**: Joint, As-Built, Joint Origin, Rigid Group. Menu: Joint, As-Built Joint, Joint Origin, Rigid Group, Constrain, Joint Limits, Gear, Rack and Pinion, Screw, Cam, Reach Point.
- **Position**: Move, Ground, Capture Pos., Revert Pos. Menu: Move Occurrence, Ground, Capture Position, Revert Position.
- **Motion**: Drive Joints, Motion Link, Motion Study, Motion Trace. Menu adds Exploded View.
- **Contact**: Contact Sets, Contact. Menu: Enable Contact Sets, Check Contact, Enable All Contact, Disable Contact, New Contact Set, Edit Contact Set, List Contact Sets.

## Insert tab
- **Files**: Insert STEP, Insert Mesh, Point Clouds. Menu: Insert STEP, Insert Mesh, Insert Point Cloud, Insert Design, Save As Mesh, Send to Slicer, Send to App, Insert PCB.
- **Images**: Canvas, Decal, Edit Canvas. **2d**: Insert DXF, Insert SVG (menu adds Insert Airfoil).
- **Library**: Fastener, Parts, Resize Part. Menu: Insert Fastener, Standard Parts, Change Part Size, Insert Gear, Insert Part, Edit Gear, Insert Pulley, Insert Part From Ordering Code.
- **Links**: Update Links, Break Link.

## Inspect tab
- **Measure**: Measure, Note, Mass Center, Properties. Menu: Measure, Add Note, Center of Mass, Component Physical Properties.
- **Section**: Section. Menu: Section Analysis.
- **Check**: Interference, Draft, Access, Contact. Menu: Interference, Draft Analysis, Accessibility Analysis, Check Contact, Overhang Analysis, Compare Bodies, Socket Reach, Thickness Analysis, Bill of Materials, Component Colors, Surface Types, Review.
- **Surface Quality**: Zebra, Curvature, Curv. Comb, Isocurve. Menu: Zebra Analysis, Curvature Map Analysis, Curvature Comb Analysis, Isocurve Analysis, Control Net Analysis, Minimum Radius Analysis, Environment Map Analysis, Continuity Analysis.
- **History**: Play History, Dependents, Inspect. Menu: Play History, Feature Dependents, Inspect Design.

## Annotate tab
- **Plane**: Plane. **Measure**: Dimension. **GD&T**: GD&T, Datum. **Notes**: Note. **Markup**: 3D Brush.

## Manage tab
- **Parameters**: Parameters, Param. Graph. Menu: Change Parameters, Parameter Graph, Move Parameter, Import Parameters, Export Parameters.
- **Configurations**: Config Table, Configure. Menu: Display Configuration Table, Configure, Configuration Rules, Preview Configuration.
- **Materials**: Material, Appearance. Menu: Physical Material, Appearance, Validate Physical Material Data, Inspect Local Library, Export Design Library, Apply Local Library Entry.
- **Rules**: Sheet Rules, Plastic Rules, Assign Rule. Menu: Sheet Metal Rules, Manage Plastic Rules, Assign Plastic Rule.
- **Design**: Units, Compute All. Menu: Change Design Units, Compute All, Checkpoint, Restore Checkpoint.

## View tab
- **Views**: Restore View, Save View. **Select**.

## Sheet Metal tab
- **Sketch**: New Sketch. **Create**: Flange, Path, Hem, Fold. Menu: Flange, Path Flange, Hem, Fold, Tab, Perforate, Press-in Hardware, Jog, Convert to Sheet Metal, Recognize Sheet Metal.
- **Flat**: Unfold, Refold, Flat Pattern. Menu: Unfold, Refold, Create Flat Pattern, Corner Join.
- **Output**: Export DXF, Bend Table. Menu: Export Flat Pattern as DXF, Export Bend Table.
- **Rules**: Sheet Rules. **Configure**: Parameters, Config Table.

## Weldments tab
- **Sketch**: New Sketch. **Create**: Frame Member, Weld, End Cap, Plate. Menu: Frame Member, Weld, End Cap, Mounting Plate, Endplate Connector, Gusset.
- **Modify**: Rotate. Menu: Rotate Member, Trim/Extend. **Configure**: Parameters, Config Table.

## Drawing workspace (Workspace button at the far left › Drawing)
- "Set up your drawing" › Create standard views. Layout tab: Base View, Section View, Detail View, Break View. Annotate tab: Dimension, Model Dims., Note. Parts & Tables tab, Assembly group: Parts List, Balloon, Auto Balloon (greyed until a parts list exists). Title block: double-click a cell, type, Enter.

Commands with no ribbon button are reached with **Search commands** (top right, or the S key).
