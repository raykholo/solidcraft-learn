"""The windows for the pictures: the gear pair of lesson 56 and the part of lesson 8, beside the lesson box.
python3 tools/studio/stills.py <SolidCraft folder> <learn.zip> <out>"""
import sys
from studio import Studio

METAL = {"metallic": 1, "dielectric_ior": 1.5}
s = Studio(*sys.argv[1:4], 2400, 1800, 3)
try:
    s.run("view.browser", visible=False)
    s.settle(8, 1)
    s.top = 39
    s.next()
    s.choose("gear pair")
    s.run("file.new")
    s.settle(8, 1)
    s.click(59, 213)
    s.settle(10, 1.5)
    if s.now().get("lesson") != "capstone-gear-pair":
        s.next()
    s.picture("b0")
    s.until(11)
    s.show_me()
    s.run("browser.visibility", visible=False, joints=[j["id"] for j in s.run("joint.list")["joints"]])
    bodies = s.run("document.inspect", timeline="summary")
    print(str(bodies)[:3000], flush=True)
    for parts, color, name, rough in ((["Spur Gear M1 Z20"], "#c8963c", "Brass", .28), (["Spur Gear M1 Z40"], "#b9bec4", "Steel", .32)):
        s.run("appearance.assign", components=parts, color=color, name=name, pbr={**METAL, "roughness": rough})
    s.run("appearance.assign", bodies=["Body1"], color="#2b3038", name="Dark plate", pbr={"metallic": 0, "roughness": .5, "dielectric_ior": 1.5})
    s.run("view.home")
    s.settle(10, 1.5)
    s.picture("gears-home")
    s._move(540, 340)
    s._button(4, 1), s._button(4, 0)
    s.settle(8, 1)
    s._move(620, 250)
    s.drag(545, 262, button=2, seconds=.5)
    s._move(740, 480)
    s.settle(8, 1)
    s.picture("gears")
    s.choose("first real")
    s.picture("find")
    s.run("file.new")
    s.settle(8, 1)
    s.click(59, 213)
    s.settle(10, 1.5)
    if s.now().get("lesson") != "first-part":
        s.next()
    s.until(13)
    s.run("appearance.assign", bodies=["Body1"], color="#f28c28", name="Orange plastic", pbr={"metallic": 0, "roughness": .55, "dielectric_ior": 1.46})
    s.run("view.home")
    s._move(740, 480)
    s.settle(10, 1.5)
    s.picture("part")
finally:
    s.close()
