"""The windows for the pictures: the gear pair of lesson 56 and the part of lesson 8, beside the lesson box.
python3 film/stills.py <SolidCraft folder> <learn.zip> <folder for the recording>"""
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
    s.press(143, 284)  # Back and forth: now it says that the step is done
    s.next()
    s.run("browser.visibility", visible=False, joints=[j["id"] for j in s.run("joint.list")["joints"]])
    for parts, color, name, rough in ((["Spur Gear M1 Z20"], "#f2c35a", "Brass", .38), (["Spur Gear M1 Z40"], "#eceff2", "Steel", .4)):
        s.run("appearance.assign", components=parts, color=color, name=name, pbr={**METAL, "roughness": rough})
    s.run("appearance.assign", bodies=["Body1"], color="#414a56", name="Dark plate", pbr={"metallic": 0, "roughness": .5, "dielectric_ior": 1.5})
    s.run("view.home")
    s.settle(10, 1.5)
    s._move(740, 480)
    s.settle(6, 1)
    s.picture("gears")
    for button, name in ((4, "gears-4"), (5, "gears-5")):
        s.run("view.home")
        s.settle(8, 1)
        s._move(500, 380)
        s._button(button, 1)
        s._button(button, 0)
        s._move(740, 480)
        s.settle(8, 1)
        s.picture(name)
    s.choose("first real", before=lambda: s.picture("find"))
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
