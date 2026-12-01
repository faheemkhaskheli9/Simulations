extends RefCounted
## Size rules and physical constants. All lengths are in metres.

## Shortest edge: 1 cm (so the smallest face is 1 cm²).
const MIN_EDGE := 0.01
## Longest edge: a 10 m × 1 m plank still respects the face limit.
const MAX_EDGE := 10.0
const MIN_FACE_AREA := 0.0001
## Largest face: 10 m² (the biggest cube is about 3.16 m).
const MAX_FACE_AREA := 10.0

const AIR_DENSITY := 1.225
const WATER_DENSITY := 1000.0
## Hard cap on free blocks so fracturing cannot run away.
const MAX_BLOCKS := 8000

const SHAPES := ["box", "sphere", "cylinder", "wedge", "cone"]


## Clamp [w, h, d] so every edge is in [MIN_EDGE, MAX_EDGE] and every face is at
## most MAX_FACE_AREA. Oversized blocks are scaled down uniformly (keeping their
## proportions), then rounded down to 0.1 mm.
static func clamp_size(s: Vector3) -> Vector3:
	var v := Vector3(
		clampf(s.x if is_finite(s.x) else 1.0, MIN_EDGE, MAX_EDGE),
		clampf(s.y if is_finite(s.y) else 1.0, MIN_EDGE, MAX_EDGE),
		clampf(s.z if is_finite(s.z) else 1.0, MIN_EDGE, MAX_EDGE))
	var largest := maxf(v.x * v.y, maxf(v.y * v.z, v.x * v.z))
	if largest > MAX_FACE_AREA:
		v *= sqrt(MAX_FACE_AREA / largest)
	for i in 3:
		v[i] = clampf(floorf(v[i] * 10000.0 + 0.001) / 10000.0, MIN_EDGE, MAX_EDGE)
	return v


## True when [w, h, d] satisfies every size rule. Vector3 is single precision
## (0.01 is stored as 0.0099999998), so limits allow a relative error of 1e-5.
static func is_valid_size(s: Vector3) -> bool:
	const TOL := 1e-5
	for i in 3:
		if not is_finite(s[i]) or s[i] < MIN_EDGE * (1.0 - TOL) or s[i] > MAX_EDGE * (1.0 + TOL):
			return false
	for area in [s.x * s.y, s.y * s.z, s.x * s.z]:
		if area < MIN_FACE_AREA * (1.0 - TOL) or area > MAX_FACE_AREA * (1.0 + TOL):
			return false
	return true


## Volume of a shape that fills an axis-aligned box of size s.
static func volume(shape: String, s: Vector3) -> float:
	var box := s.x * s.y * s.z
	match shape:
		"sphere":
			return PI / 6.0 * box
		"cylinder":
			return PI / 4.0 * box
		"cone":
			return PI / 12.0 * box
		"wedge":
			return 0.5 * box
	return box


static func format_length(m: float) -> String:
	if m < 1.0:
		var cm := m * 100.0
		if cm < 10.0:
			return "%s cm" % str(snappedf(cm, 0.1))
		return "%d cm" % roundi(cm)
	return "%s m" % str(snappedf(m, 0.01))


static func format_size(s: Vector3) -> String:
	return "%s × %s × %s" % [format_length(s.x), format_length(s.y), format_length(s.z)]


static func format_mass(kg: float) -> String:
	if kg < 1.0:
		return "%s g" % str(snappedf(kg * 1000.0, 0.01))
	if kg < 1000.0:
		return "%s kg" % str(snappedf(kg, 0.01))
	return "%s t" % str(snappedf(kg / 1000.0, 0.01))
