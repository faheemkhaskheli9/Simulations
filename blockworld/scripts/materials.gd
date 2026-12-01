extends RefCounted
## Block materials. The same shape behaves differently depending on what it is
## made of: steel sinks, wood floats, rubber bounces, ice slides, glass shatters,
## sand crumbles, foam drifts down slowly and helium balloons rise.

const DATA := {
	"stone": {"name": "Stone", "color": Color(0.52, 0.52, 0.55), "density": 2600.0, "friction": 0.7, "bounce": 0.1},
	"wood": {"name": "Wood", "color": Color(0.62, 0.43, 0.24), "density": 600.0, "friction": 0.5, "bounce": 0.3},
	"ice": {"name": "Ice", "color": Color(0.72, 0.88, 0.98, 0.8), "density": 917.0, "friction": 0.02, "bounce": 0.1, "break_speed": 7.0, "roughness": 0.1},
	"rubber": {"name": "Rubber", "color": Color(0.85, 0.2, 0.25), "density": 1100.0, "friction": 0.9, "bounce": 0.85, "roughness": 0.6},
	"steel": {"name": "Steel", "color": Color(0.7, 0.73, 0.78), "density": 7850.0, "friction": 0.4, "bounce": 0.2, "metallic": 0.85, "roughness": 0.3},
	"glass": {"name": "Glass", "color": Color(0.75, 0.92, 0.95, 0.35), "density": 2500.0, "friction": 0.4, "bounce": 0.1, "break_speed": 4.0, "roughness": 0.05},
	"sand": {"name": "Sand", "color": Color(0.86, 0.78, 0.55), "density": 1600.0, "friction": 0.8, "bounce": 0.0, "break_speed": 5.0, "crumbles": true},
	"foam": {"name": "Foam", "color": Color(0.95, 0.93, 0.6), "density": 30.0, "friction": 0.6, "bounce": 0.4},
	"helium": {"name": "Balloon", "color": Color(0.95, 0.45, 0.8), "density": 0.4, "friction": 0.3, "bounce": 0.6, "roughness": 0.25},
	# World-generation materials (not in the hotbar).
	"leaves": {"name": "Leaves", "color": Color(0.25, 0.55, 0.2), "density": 200.0, "friction": 0.8, "bounce": 0.1},
	"bark": {"name": "Bark", "color": Color(0.4, 0.28, 0.17), "density": 700.0, "friction": 0.6, "bounce": 0.2},
	"petal": {"name": "Petal", "color": Color(0.95, 0.85, 0.2), "density": 100.0, "friction": 0.5, "bounce": 0.1},
	"stem": {"name": "Stem", "color": Color(0.3, 0.6, 0.2), "density": 300.0, "friction": 0.5, "bounce": 0.1},
}

const HOTBAR := ["stone", "wood", "ice", "rubber", "steel", "glass", "sand", "foam", "helium"]

static var _visual_cache := {}
static var _physics_cache := {}


static func info(id: String) -> Dictionary:
	if DATA.has(id):
		return DATA[id]
	return DATA["stone"]


## Shared render material; tint (alpha > 0) overrides the colour.
static func visual(id: String, tint: Color = Color(0, 0, 0, 0)) -> StandardMaterial3D:
	var key := "%s/%s" % [id, tint.to_html()]
	if _visual_cache.has(key):
		return _visual_cache[key]
	var d := info(id)
	var c: Color = d["color"]
	if tint.a > 0.0:
		c = Color(tint.r, tint.g, tint.b, c.a)
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	if c.a < 1.0:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.roughness = float(d.get("roughness", 0.85))
	m.metallic = float(d.get("metallic", 0.0))
	_visual_cache[key] = m
	return m


static func physics(id: String) -> PhysicsMaterial:
	if _physics_cache.has(id):
		return _physics_cache[id]
	var d := info(id)
	var p := PhysicsMaterial.new()
	p.friction = float(d["friction"])
	p.bounce = float(d["bounce"])
	_physics_cache[id] = p
	return p
