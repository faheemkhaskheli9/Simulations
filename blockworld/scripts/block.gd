extends RigidBody3D
## A free block: any size from 1 cm to 10 m, one of five shapes, made of a
## material that sets its mass, friction, bounciness and special behaviour.

const Config := preload("res://scripts/config.gd")
const Materials := preload("res://scripts/materials.gd")
const Shapes := preload("res://scripts/shapes.gd")

var shape_id := "box"
var material_id := "stone"
var size := Vector3.ONE
var tint := Color(0, 0, 0, 0)
## Anchored blocks ignore gravity and forces, like classic voxel blocks.
var anchored := false
## Parked blocks are frozen because the terrain under them is not loaded.
var parked := false
var volume := 1.0
var density := 1.0
## Mass from density × volume; the physics mass is clamped for solver stability.
var real_mass := 1.0
var cross_area := 1.0
## Id of the world-generation decoration this block came from ("" = player-made).
var decor_id := ""
var spawn_pos := Vector3.ZERO
var prev_velocity := Vector3.ZERO


func setup(p_shape: String, p_material: String, p_size: Vector3, p_anchored: bool, p_tint: Color = Color(0, 0, 0, 0)) -> void:
	shape_id = p_shape if p_shape in Config.SHAPES else "box"
	material_id = p_material if Materials.DATA.has(p_material) else "stone"
	size = Config.clamp_size(p_size)
	tint = p_tint
	var info := Materials.info(material_id)
	density = float(info["density"])
	volume = Config.volume(shape_id, size)
	real_mass = density * volume
	mass = maxf(real_mass, 0.002)
	cross_area = (size.x * size.y + size.y * size.z + size.x * size.z) / 3.0
	physics_material_override = Materials.physics(material_id)
	collision_layer = 2
	collision_mask = 1 | 2 | 4
	continuous_cd = min_edge() < 0.2
	can_sleep = true
	freeze_mode = RigidBody3D.FREEZE_MODE_STATIC
	anchored = p_anchored
	freeze = anchored

	var mesh := MeshInstance3D.new()
	mesh.mesh = Shapes.unit_mesh(shape_id)
	mesh.scale = size
	mesh.material_override = Materials.visual(material_id, tint)
	# Tiny blocks are not drawn from far away (a 1 cm block disappears beyond ~12 m).
	mesh.visibility_range_end = clampf(max_edge() * 1200.0, 12.0, 900.0)
	if max_edge() < 0.25:
		mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mesh)

	var col := CollisionShape3D.new()
	col.shape = Shapes.collision_shape(shape_id, size)
	add_child(col)


func max_edge() -> float:
	return maxf(size.x, maxf(size.y, size.z))


func min_edge() -> float:
	return minf(size.x, minf(size.y, size.z))


func set_anchored(value: bool) -> void:
	anchored = value
	freeze = anchored or parked
	if not freeze:
		sleeping = false


func park(value: bool) -> void:
	parked = value
	freeze = anchored or parked
	if not freeze:
		sleeping = false


func describe() -> String:
	var info := Materials.info(material_id)
	return "%s %s · %s · %s · %s" % [
		info["name"], shape_id, Config.format_size(size), Config.format_mass(real_mass),
		"anchored" if anchored else "physics"]


func serialize() -> Dictionary:
	var q := global_transform.basis.get_rotation_quaternion()
	var p := global_position
	var v := linear_velocity
	return {
		"shape": shape_id, "material": material_id,
		"size": [size.x, size.y, size.z],
		"pos": [p.x, p.y, p.z], "rot": [q.x, q.y, q.z, q.w], "vel": [v.x, v.y, v.z],
		"anchored": anchored, "tint": [tint.r, tint.g, tint.b, tint.a],
	}
