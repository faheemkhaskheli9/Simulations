extends CharacterBody3D
## First-person player: walks, swims and flies; breaks, places, picks, throws,
## kicks, splits and anchors blocks.

const Config := preload("res://scripts/config.gd")
const Materials := preload("res://scripts/materials.gd")
const Shapes := preload("res://scripts/shapes.gd")
const V := preload("res://scripts/voxels.gd")
const Block := preload("res://scripts/block.gd")
const Chunk := preload("res://scripts/chunk.gd")

const WALK_SPEED := 4.5
const SPRINT_SPEED := 8.0
const FLY_SPEED := 12.0
const JUMP_SPEED := 5.5
const REACH := 12.0
const MASS := 70.0
const MOUSE_SENSITIVITY := 0.0025
const THROW_SPEED := 14.0
const KICK_IMPULSE := 30.0

var world
var active := false
var flying := false
var in_water := false
var pitch := 0.0
var head: Node3D
var camera: Camera3D

# What the next placed block looks like.
var shape_index := 0
var material_index := 0
## Local size [w, h, d] in metres, before the placement rotation.
var size := Vector3.ONE
## Placement rotation in quarter turns around the vertical axis.
var yaw_steps := 0
var place_anchored := false
var snap := true

## Last ray hit (empty when nothing is within reach) and where a block would go.
var target := {}
var placement := {}

var _ghost: MeshInstance3D
var _ghost_ok: StandardMaterial3D
var _ghost_bad: StandardMaterial3D
var _ghost_shape := ""
var _last_space := -10.0


func _ready() -> void:
	var capsule := CapsuleShape3D.new()
	capsule.radius = 0.3
	capsule.height = 1.8
	var col := CollisionShape3D.new()
	col.shape = capsule
	add_child(col)
	collision_layer = 4
	collision_mask = 1 | 2
	floor_max_angle = deg_to_rad(50.0)
	floor_snap_length = 0.25
	head = Node3D.new()
	head.position = Vector3(0.0, 0.7, 0.0)
	add_child(head)
	camera = Camera3D.new()
	camera.near = 0.01
	camera.far = 900.0
	camera.fov = 75.0
	head.add_child(camera)
	camera.current = true
	_ghost_ok = _ghost_material(Color(0.3, 1.0, 0.4, 0.35))
	_ghost_bad = _ghost_material(Color(1.0, 0.3, 0.3, 0.35))
	_ghost = MeshInstance3D.new()
	_ghost.top_level = true
	_ghost.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_ghost.visible = false
	add_child(_ghost)


func set_look(yaw: float, p_pitch: float) -> void:
	rotation.y = yaw
	pitch = clampf(p_pitch, -1.55, 1.55)
	head.rotation.x = pitch


func current_shape() -> String:
	return Config.SHAPES[shape_index]


func current_material() -> String:
	return Materials.HOTBAR[material_index]


## Axis-aligned size of the block once rotated by yaw_steps.
func world_size() -> Vector3:
	return Vector3(size.z, size.y, size.x) if yaw_steps % 2 == 1 else size


func set_size(s: Vector3, announce: bool = true) -> void:
	size = Config.clamp_size(s)
	if announce:
		world.hud.toast("Size %s" % Config.format_size(size))


func hand_mass() -> float:
	return float(Materials.info(current_material())["density"]) * Config.volume(current_shape(), size)


# ---------- movement ----------

func _physics_process(delta: float) -> void:
	_update_target()
	if not active:
		velocity = Vector3.ZERO
		return
	var busy: bool = world.hud.is_open()
	var input := Vector2.ZERO
	if not busy:
		if Input.is_physical_key_pressed(KEY_W):
			input.y -= 1.0
		if Input.is_physical_key_pressed(KEY_S):
			input.y += 1.0
		if Input.is_physical_key_pressed(KEY_A):
			input.x -= 1.0
		if Input.is_physical_key_pressed(KEY_D):
			input.x += 1.0
	var dir := transform.basis * Vector3(input.x, 0.0, input.y)
	dir.y = 0.0
	dir = dir.normalized()
	var up_key := not busy and Input.is_physical_key_pressed(KEY_SPACE)
	var down_key := not busy and Input.is_physical_key_pressed(KEY_CTRL)
	var fast := not busy and Input.is_physical_key_pressed(KEY_SHIFT)
	in_water = world.terrain.is_water_at(global_position + Vector3(0.0, -0.3, 0.0))
	if flying:
		var fly_speed := FLY_SPEED * (3.0 if fast else 1.0)
		var vertical := (1.0 if up_key else 0.0) - (1.0 if down_key else 0.0)
		velocity = velocity.lerp(Vector3(dir.x, vertical, dir.z) * fly_speed, minf(1.0, delta * 10.0))
	else:
		var speed := SPRINT_SPEED if fast else WALK_SPEED
		if in_water:
			speed *= 0.6
		var accel := 14.0 if is_on_floor() else (5.0 if in_water else 2.5)
		var t := minf(1.0, accel * delta)
		velocity.x = lerpf(velocity.x, dir.x * speed, t)
		velocity.z = lerpf(velocity.z, dir.z * speed, t)
		if in_water:
			velocity.y -= 2.0 * delta
			velocity.y *= pow(0.2, delta)
			if up_key:
				velocity.y = minf(velocity.y + 14.0 * delta, 3.5)
		else:
			velocity.y -= 9.81 * delta
			if up_key and is_on_floor():
				velocity.y = JUMP_SPEED
	var intended := velocity
	move_and_slide()
	_push_bodies(intended)
	if global_position.y < -30.0:
		var h: int = world.terrain.surface_height(floori(global_position.x), floori(global_position.z))
		global_position.y = h + 2.0
		velocity = Vector3.ZERO


## Walking into a loose block pushes it; light blocks move easily, heavy ones barely.
func _push_bodies(intended: Vector3) -> void:
	for i in get_slide_collision_count():
		var c := get_slide_collision(i)
		var body := c.get_collider() as RigidBody3D
		if body == null or body.freeze:
			continue
		var n := c.get_normal()
		n.y = 0.0
		if n.length_squared() < 0.01:
			continue
		n = n.normalized()
		var rel := -intended.dot(n) - body.linear_velocity.dot(-n)
		if rel <= 0.0:
			continue
		var m := minf(body.mass, MASS)
		body.apply_impulse(-n * rel * m * 0.5, c.get_position() - body.global_position)
		body.sleeping = false


# ---------- aiming ----------

func _update_target() -> void:
	target = {}
	placement = {}
	var from := camera.global_position
	var forward := -camera.global_transform.basis.z
	var q := PhysicsRayQueryParameters3D.create(from, from + forward * REACH, 1 | 2)
	q.exclude = [get_rid()]
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	if hit.is_empty() or not is_instance_valid(hit["collider"]):
		_ghost.visible = false
		return
	target = hit
	_compute_placement()


## The new block touches the aimed face; along the face it snaps to a grid equal
## to its own size (1 m for blocks bigger than 1 m), so same-size blocks line up.
func _compute_placement() -> void:
	var p: Vector3 = target["position"]
	var n: Vector3 = target["normal"]
	var axis := 0
	if absf(n.y) >= absf(n.x) and absf(n.y) >= absf(n.z):
		axis = 1
	elif absf(n.z) >= absf(n.x):
		axis = 2
	var s := world_size()
	var c := p
	for i in 3:
		if i == axis:
			c[i] = p[i] + signf(n[i]) * (s[i] * 0.5 + 0.0005)
		elif snap:
			var g := minf(s[i], 1.0)
			c[i] = roundf((p[i] - s[i] * 0.5) / g) * g + s[i] * 0.5
	var basis := Basis(Vector3.UP, yaw_steps * PI * 0.5)
	var ok: bool = world.is_space_free(basis, c, size)
	placement = {"transform": Transform3D(basis, c), "ok": ok}
	var shape := current_shape()
	if shape != _ghost_shape:
		_ghost.mesh = Shapes.unit_mesh(shape)
		_ghost_shape = shape
	_ghost.global_transform = Transform3D(basis * Basis.from_scale(size * 1.002), c)
	_ghost.material_override = _ghost_ok if ok else _ghost_bad
	# Hide the preview when the camera is inside it, or it would tint the whole view.
	var local := basis.inverse() * (camera.global_position - c)
	var inside := absf(local.x) < size.x * 0.5 + 0.05 and absf(local.y) < size.y * 0.5 + 0.05 and absf(local.z) < size.z * 0.5 + 0.05
	_ghost.visible = active and not inside and not world.hud.is_open()


func _ghost_material(color: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	return m


func _target_block():
	if target.is_empty():
		return null
	var col = target["collider"]
	if is_instance_valid(col) and col is Block:
		return col
	return null


# ---------- input ----------

func _unhandled_input(event: InputEvent) -> void:
	if world.hud.is_open() or not active:
		return
	var motion := event as InputEventMouseMotion
	if motion != null:
		if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			rotate_y(-motion.relative.x * MOUSE_SENSITIVITY)
			set_look(rotation.y, pitch - motion.relative.y * MOUSE_SENSITIVITY)
		return
	var button := event as InputEventMouseButton
	if button != null and button.pressed:
		if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
			return
		match button.button_index:
			MOUSE_BUTTON_LEFT:
				break_target()
			MOUSE_BUTTON_RIGHT:
				place_block()
			MOUSE_BUTTON_MIDDLE:
				pick_target()
			MOUSE_BUTTON_WHEEL_UP:
				_select_material(material_index - 1)
			MOUSE_BUTTON_WHEEL_DOWN:
				_select_material(material_index + 1)
		return
	var key := event as InputEventKey
	if key != null and key.pressed and not key.echo:
		_on_key(key.physical_keycode, key.shift_pressed)


func _on_key(k: int, shift: bool) -> void:
	if k >= KEY_1 and k <= KEY_9:
		_select_material(k - KEY_1)
		return
	match k:
		KEY_C:
			shape_index = posmod(shape_index + (-1 if shift else 1), Config.SHAPES.size())
			world.hud.toast("Shape: %s" % current_shape())
		KEY_R:
			yaw_steps = (yaw_steps + 1) % 4
			world.hud.toast("Rotation: %d°" % (yaw_steps * 90))
		KEY_BRACKETLEFT:
			set_size(size * 0.5)
		KEY_BRACKETRIGHT:
			set_size(size * 2.0)
		KEY_P:
			place_anchored = not place_anchored
			world.hud.toast("New blocks: %s" % ("anchored (no gravity)" if place_anchored else "physics"))
		KEY_G:
			snap = not snap
			world.hud.toast("Grid snap %s" % ("on" if snap else "off"))
		KEY_V:
			_toggle_fly()
		KEY_SPACE:
			var now := Time.get_ticks_msec() / 1000.0
			if now - _last_space < 0.3:
				_toggle_fly()
				_last_space = -10.0
			else:
				_last_space = now
		KEY_Q:
			throw_block()
		KEY_X:
			split_target()
		KEY_F:
			kick_target()
		KEY_T:
			toggle_target_anchor()
		KEY_F5:
			world.save_world()
		KEY_F9:
			world.load_world()
		KEY_H, KEY_F1:
			world.hud.toggle_help()
		KEY_ESCAPE:
			Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _select_material(i: int) -> void:
	material_index = posmod(i, Materials.HOTBAR.size())


func _toggle_fly() -> void:
	flying = not flying
	velocity = Vector3.ZERO
	world.hud.toast("Flying" if flying else "Walking")


# ---------- actions ----------

func break_target() -> void:
	if target.is_empty():
		return
	var col = target["collider"]
	if not is_instance_valid(col):
		return
	if col is Block:
		world.remove_block(col)
	elif col is Chunk:
		var n: Vector3 = target["normal"]
		var p: Vector3 = target["position"] - n * 0.02
		world.break_voxel(Vector3i(floori(p.x), floori(p.y), floori(p.z)))


func place_block() -> void:
	if placement.is_empty():
		return
	if not placement["ok"]:
		world.hud.toast("Not enough room here")
		return
	world.spawn_block(current_shape(), current_material(), size, placement["transform"], place_anchored)


## Copy the aimed block's shape, material and size (middle mouse button).
func pick_target() -> void:
	if target.is_empty():
		return
	var col = target["collider"]
	if col is Block:
		shape_index = maxi(0, Config.SHAPES.find(col.shape_id))
		var m := Materials.HOTBAR.find(col.material_id)
		if m >= 0:
			material_index = m
		size = col.size
		yaw_steps = 0
	elif col is Chunk:
		var n: Vector3 = target["normal"]
		var p: Vector3 = target["position"] - n * 0.02
		var v: int = world.terrain.get_voxel(floori(p.x), floori(p.y), floori(p.z))
		shape_index = 0
		size = Vector3.ONE
		if v > 0:
			material_index = maxi(0, Materials.HOTBAR.find(V.PICK_MATERIAL[v]))
	world.hud.toast("Picked %s %s %s" % [current_material(), current_shape(), Config.format_size(size)])


func throw_block() -> void:
	var forward := -camera.global_transform.basis.z
	var basis := Basis(Vector3.UP, rotation.y + yaw_steps * PI * 0.5)
	var pos := camera.global_position + forward * (size.length() * 0.5 + 0.6)
	if not world.is_space_free(basis, pos, size):
		world.hud.toast("No room to throw")
		return
	world.spawn_block(current_shape(), current_material(), size, Transform3D(basis, pos), false, forward * THROW_SPEED + velocity)


func kick_target() -> void:
	var b = _target_block()
	if b == null or b.freeze:
		return
	var forward := -camera.global_transform.basis.z
	# Cap the velocity change at 20 m/s so a 1 cm pebble does not leave orbit.
	var impulse := forward * minf(KICK_IMPULSE, b.mass * 20.0)
	var hit_pos: Vector3 = target["position"]
	b.sleeping = false
	b.apply_impulse(impulse, hit_pos - b.global_position)


func split_target() -> void:
	var b = _target_block()
	if b == null:
		return
	if not world.split_block(b, 0.4):
		world.hud.toast("Cannot split: pieces would be smaller than 1 cm")


func toggle_target_anchor() -> void:
	var b = _target_block()
	if b == null:
		return
	b.set_anchored(not b.anchored)
	world.hud.toast("Block %s" % ("anchored" if b.anchored else "released"))
