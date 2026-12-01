extends Node3D
## Blockworld: an endless voxel landscape plus free blocks of any size from 1 cm
## to 10 m, in five shapes and many materials, simulated with rigid-body physics,
## air and water buoyancy, drag, and fracture.

const Config := preload("res://scripts/config.gd")
const Materials := preload("res://scripts/materials.gd")
const V := preload("res://scripts/voxels.gd")
const Terrain := preload("res://scripts/terrain.gd")
const Block := preload("res://scripts/block.gd")
const Player := preload("res://scripts/player.gd")
const Hud := preload("res://scripts/hud.gd")

const SAVE_PATH := "user://blockworld_save.json"
const GRAVITY := 9.81
const AUTOSAVE_SECONDS := 60.0

## Seed for the next scene load ("New world"); 0 means "load the save".
static var next_seed := 0

var seed_value := 1
var terrain: Terrain
var player: Player
var hud: Hud
var blocks: Array = []
var decor_live := {}
var removed_decor := {}
var blocks_root: Node3D
var water: MeshInstance3D
var fresh_world := true
var _autosave := 0.0
## Set by `-- --screenshot=DIR`: capture a few views of a new world, then quit.
var _screenshot_dir := ""
var _capturing := false
var showcase_origin := Vector3.ZERO


func _ready() -> void:
	for arg in OS.get_cmdline_user_args():
		if arg.begins_with("--screenshot="):
			_screenshot_dir = arg.trim_prefix("--screenshot=")
			next_seed = 4242
	var save := {}
	if next_seed != 0:
		seed_value = next_seed
		next_seed = 0
	else:
		save = _read_save()
		seed_value = int(save.get("seed", 0))
		if seed_value == 0:
			seed_value = randi_range(1, 999999)
	_build_environment()
	terrain = Terrain.new()
	terrain.name = "Terrain"
	terrain.setup(seed_value)
	add_child(terrain)
	terrain.chunk_loaded.connect(_on_chunk_loaded)
	terrain.chunk_unloaded.connect(_on_chunk_unloaded)
	blocks_root = Node3D.new()
	blocks_root.name = "Blocks"
	add_child(blocks_root)
	player = Player.new()
	player.name = "Player"
	player.world = self
	add_child(player)
	hud = Hud.new()
	hud.world = self
	add_child(hud)
	if save.is_empty():
		player.position = _find_spawn()
	else:
		_restore(save)
	Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func _process(delta: float) -> void:
	var pos := player.global_position
	terrain.update(pos)
	var ground_ready := terrain.is_loaded(Terrain.chunk_of(pos.x, pos.z))
	if ground_ready and not player.active:
		player.active = true
		if fresh_world:
			fresh_world = false
			player.global_position.y = terrain.surface_height(floori(pos.x), floori(pos.z)) + 1.0
			_spawn_showcase()
		if _screenshot_dir != "" and not _capturing:
			_capturing = true
			_capture_screenshots()
	elif not ground_ready and player.active:
		player.active = false
	water.global_position = Vector3(snappedf(pos.x, 32.0), V.SEA - 0.08, snappedf(pos.z, 32.0))
	_autosave += delta
	if _autosave > AUTOSAVE_SECONDS:
		save_world(true)


func _physics_process(delta: float) -> void:
	var shatter: Array = []
	var lost: Array = []
	for b in blocks:
		if b.freeze or b.sleeping:
			continue
		var p: Vector3 = b.global_position
		if p.y < -40.0 or p.y > 400.0:
			lost.append(b)
			continue
		var v: Vector3 = b.linear_velocity
		var speed := v.length()
		var basis: Basis = b.global_transform.basis
		var s: Vector3 = b.size
		var half_h := 0.5 * (absf(basis.x.y) * s.x + absf(basis.y.y) * s.y + absf(basis.z.y) * s.z)
		# Accelerations come from the real density and mass, so blocks whose
		# physics mass is clamped (tiny ones) still float, drift and sink correctly.
		var acc := Vector3(0.0, GRAVITY * Config.AIR_DENSITY / b.density, 0.0)
		var drag_k: float = 0.5 * Config.AIR_DENSITY * b.cross_area / b.real_mass
		var bottom := p.y - half_h
		if bottom < V.SEA and terrain.is_water_at(Vector3(p.x, minf(p.y, V.SEA - 0.5), p.z)):
			var frac := clampf((V.SEA - bottom) / maxf(2.0 * half_h, 0.001), 0.0, 1.0)
			acc.y += GRAVITY * Config.WATER_DENSITY / b.density * frac
			drag_k += 0.5 * Config.WATER_DENSITY * b.cross_area / b.real_mass * frac
			b.angular_velocity *= 1.0 - minf(0.5, 2.0 * delta * frac)
		if speed > 0.0001:
			var drag_dv := minf(drag_k * speed * speed * delta, speed)
			acc -= v / speed * (drag_dv / delta)
		b.apply_central_force(acc * b.mass)
		var break_speed := float(Materials.info(b.material_id).get("break_speed", 0.0))
		if break_speed > 0.0 and (v - b.prev_velocity).length() > break_speed and b.max_edge() >= 0.02:
			shatter.append(b)
		b.prev_velocity = v
	for b in lost:
		remove_block(b, false)
	for b in shatter:
		if is_instance_valid(b) and blocks.has(b):
			var crumbles := bool(Materials.info(b.material_id).get("crumbles", false))
			split_block(b, 0.3 if crumbles else 2.5)


# ---------- blocks ----------

func spawn_block(shape: String, mat: String, size: Vector3, xform: Transform3D, anchored: bool,
		velocity: Vector3 = Vector3.ZERO, tint: Color = Color(0, 0, 0, 0), force: bool = false) -> Block:
	if not force and blocks.size() >= Config.MAX_BLOCKS:
		hud.toast("Block limit reached (%d)" % Config.MAX_BLOCKS)
		return null
	var b := Block.new()
	b.setup(shape, mat, size, anchored, tint)
	b.transform = xform
	blocks_root.add_child(b)
	if not anchored:
		b.linear_velocity = velocity
	b.prev_velocity = velocity
	blocks.append(b)
	return b


func remove_block(b, wake: bool = true) -> void:
	if not is_instance_valid(b):
		return
	blocks.erase(b)
	if b.decor_id != "":
		removed_decor[b.decor_id] = true
		decor_live.erase(b.decor_id)
	if wake:
		wake_around(b.global_position, b.max_edge() * 0.75 + 0.1)
	b.queue_free()


## Split a block into up to 8 half-size pieces (only along edges ≥ 2 cm, so no
## piece is smaller than 1 cm). Used by the X key and by fracture on impact.
func split_block(b, scatter: float) -> bool:
	var s: Vector3 = b.size
	var nx := 2 if s.x >= 0.02 else 1
	var ny := 2 if s.y >= 0.02 else 1
	var nz := 2 if s.z >= 0.02 else 1
	if nx * ny * nz == 1:
		return false
	if blocks.size() + nx * ny * nz > Config.MAX_BLOCKS:
		hud.toast("Block limit reached (%d)" % Config.MAX_BLOCKS)
		return false
	var piece := Vector3(s.x / nx, s.y / ny, s.z / nz)
	var shape: String = b.shape_id if b.shape_id in ["box", "sphere", "cylinder"] else "box"
	var basis: Basis = b.global_transform.basis
	var center: Vector3 = b.global_position
	var vel: Vector3 = b.linear_velocity
	var mat: String = b.material_id
	var anchored: bool = b.anchored
	var tint: Color = b.tint
	remove_block(b, false)
	for ix in nx:
		for iy in ny:
			for iz in nz:
				var local := Vector3((ix + 0.5) / nx - 0.5, (iy + 0.5) / ny - 0.5, (iz + 0.5) / nz - 0.5) * s
				var offset := basis * local
				var out := offset.normalized() * scatter * randf_range(0.3, 1.0)
				spawn_block(shape, mat, piece, Transform3D(basis, center + offset), anchored, vel + out, tint, true)
	wake_around(center, s.length())
	return true


func wake_around(center: Vector3, radius: float) -> void:
	var q := PhysicsShapeQueryParameters3D.new()
	var sphere := SphereShape3D.new()
	sphere.radius = maxf(radius, 0.05)
	q.shape = sphere
	q.transform = Transform3D(Basis(), center)
	q.collision_mask = 2
	for hit in get_world_3d().direct_space_state.intersect_shape(q, 128):
		var body = hit["collider"]
		if body is Block and not body.freeze:
			body.sleeping = false


## True when a box of `size` (slightly shrunk) at center/basis touches nothing.
func is_space_free(basis: Basis, center: Vector3, size: Vector3) -> bool:
	var q := PhysicsShapeQueryParameters3D.new()
	var box := BoxShape3D.new()
	box.size = size * 0.96
	q.shape = box
	q.transform = Transform3D(basis, center)
	q.collision_mask = 1 | 2 | 4
	return get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty()


func break_voxel(cell: Vector3i) -> void:
	var current := terrain.get_voxel(cell.x, cell.y, cell.z)
	if current <= 0 or current == V.BEDROCK or current == V.WATER:
		return
	# Below sea level, water flows into a hole dug next to it.
	var fill := V.AIR
	if cell.y < V.SEA:
		for d in [Vector3i(1, 0, 0), Vector3i(-1, 0, 0), Vector3i(0, 0, 1), Vector3i(0, 0, -1), Vector3i(0, 1, 0)]:
			if terrain.get_voxel(cell.x + d.x, cell.y + d.y, cell.z + d.z) == V.WATER:
				fill = V.WATER
				break
	if terrain.set_voxel(cell.x, cell.y, cell.z, fill):
		wake_around(Vector3(cell) + Vector3(0.5, 0.5, 0.5), 1.6)


# ---------- chunk streaming ----------

func _on_chunk_loaded(c: Vector2i) -> void:
	for d in terrain.decorations(c):
		var id: String = d["id"]
		if removed_decor.has(id) or decor_live.has(id):
			continue
		var b := spawn_block(d["shape"], d["material"], d["size"], Transform3D(Basis(), d["pos"]), d["anchored"], Vector3.ZERO, d["tint"], true)
		b.decor_id = id
		b.spawn_pos = d["pos"]
		decor_live[id] = b
		if not b.anchored:
			b.sleeping = true
	for b in blocks:
		if b.parked and Terrain.chunk_of(b.global_position.x, b.global_position.z) == c:
			b.park(false)


func _on_chunk_unloaded(c: Vector2i) -> void:
	for b in blocks.duplicate():
		if Terrain.chunk_of(b.global_position.x, b.global_position.z) != c:
			continue
		if b.decor_id != "":
			if b.global_position.distance_to(b.spawn_pos) < 0.05:
				decor_live.erase(b.decor_id)
				blocks.erase(b)
				b.queue_free()
				continue
			# A decoration that was moved becomes an ordinary block.
			removed_decor[b.decor_id] = true
			decor_live.erase(b.decor_id)
			b.decor_id = ""
		b.park(true)


# ---------- world setup ----------

func _build_environment() -> void:
	var sky_material := ProceduralSkyMaterial.new()
	sky_material.sky_top_color = Color(0.22, 0.45, 0.85)
	sky_material.sky_horizon_color = Color(0.68, 0.8, 0.95)
	sky_material.ground_horizon_color = Color(0.68, 0.8, 0.95)
	sky_material.ground_bottom_color = Color(0.2, 0.25, 0.3)
	var sky := Sky.new()
	sky.sky_material = sky_material
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	# A fixed ambient colour keeps the look the same in every renderer; sky
	# ambient washed the colours out.
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.6, 0.63, 0.68)
	env.ambient_light_energy = 0.3
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.fog_enabled = true
	env.fog_light_color = Color(0.68, 0.8, 0.95)
	env.fog_density = 0.004
	env.fog_sky_affect = 0.25
	var world_env := WorldEnvironment.new()
	world_env.environment = env
	add_child(world_env)

	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-55.0, -35.0, 0.0)
	sun.light_energy = 0.8
	sun.shadow_enabled = true
	sun.directional_shadow_max_distance = 90.0
	add_child(sun)

	var plane := PlaneMesh.new()
	plane.size = Vector2(900, 900)
	var water_material := StandardMaterial3D.new()
	water_material.albedo_color = Color(0.12, 0.35, 0.65, 0.65)
	water_material.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	water_material.roughness = 0.08
	water_material.cull_mode = BaseMaterial3D.CULL_DISABLED
	water = MeshInstance3D.new()
	water.mesh = plane
	water.material_override = water_material
	water.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(water)


func _find_spawn() -> Vector3:
	for r in range(0, 600, 8):
		for k in 8:
			var a := TAU * k / 8.0
			var x := int(8 + cos(a) * r)
			var z := int(8 + sin(a) * r)
			var h := terrain.surface_height(x, z)
			if h > V.SEA + 1 and h < 34:
				return Vector3(x + 0.5, h + 1.0, z + 0.5)
	return Vector3(8.5, 60.0, 8.5)


## A display platform in front of the spawn point, made of anchored 3 m × 3 m
## slabs, with a row of cubes from 1 cm to 3.16 m and toys of every material
## dropped from above.
func _spawn_showcase() -> void:
	var forward := -player.global_transform.basis.z
	var right := player.global_transform.basis.x
	var center := player.global_position + forward * 8.0
	var top := 0
	for i in range(-6, 7):
		for j in range(-6, 7):
			var q := center + right * i + forward * j
			top = maxi(top, terrain.surface_height(floori(q.x), floori(q.z)))
	var stage := Vector3(center.x, top + 0.2, center.z)
	var basis := Basis.looking_at(forward, Vector3.UP)
	for i in 4:
		for j in 4:
			var p := stage + right * (i * 3.0 - 4.5) + forward * (j * 3.0 - 4.5) - Vector3.UP * 0.1
			spawn_block("box", "stone", Vector3(3.0, 0.2, 3.0), Transform3D(basis, p), true, Vector3.ZERO, Color(0.45, 0.45, 0.48, 1), true)
	showcase_origin = stage
	var x := -5.0
	for edge in [0.01, 0.03, 0.1, 0.3, 1.0, 3.16]:
		var s: float = edge
		var p := stage + right * (x + s * 0.5) - forward * 3.0 + Vector3.UP * (s * 0.5)
		x += s + 0.4
		spawn_block("box", "stone", Vector3(s, s, s), Transform3D(basis, p), true, Vector3.ZERO, Color(0, 0, 0, 0), true)
	var toys := [
		["sphere", "rubber", Vector3(0.5, 0.5, 0.5)],
		["box", "wood", Vector3(2.0, 0.1, 0.3)],
		["box", "glass", Vector3(0.4, 0.4, 0.4)],
		["box", "steel", Vector3(0.25, 0.25, 0.25)],
		["cylinder", "ice", Vector3(0.6, 0.3, 0.6)],
		["sphere", "helium", Vector3(0.6, 0.7, 0.6)],
		["cone", "sand", Vector3(0.5, 0.6, 0.5)],
		["wedge", "foam", Vector3(0.8, 0.4, 0.8)],
	]
	for i in toys.size():
		var t: Array = toys[i]
		var p := stage + right * (-4.9 + i * 1.4) + forward * 3.0 + Vector3.UP * 3.0
		spawn_block(t[0], t[1], t[2], Transform3D(basis, p), false, Vector3.ZERO, Color(0, 0, 0, 0), true)


# ---------- screenshots ----------

func _capture_screenshots() -> void:
	DirAccess.make_dir_recursive_absolute(_screenshot_dir)
	hud.toggle_help()
	player.flying = true
	player.set_size(Vector3(0.05, 0.05, 0.05), false)
	var forward := -player.global_transform.basis.z
	var right := player.global_transform.basis.x
	var stage := showcase_origin
	var tiny := stage + right * -4.99 - forward * 3.0
	await get_tree().create_timer(5.0).timeout
	await _shot("1_showcase", stage - forward * 10.0 + Vector3.UP * 5.0, stage)
	await _shot("2_small_blocks", tiny - forward * 0.4 + Vector3.UP * 0.1 + right * 0.15, tiny + right * 0.15)
	await _shot("3_materials", stage - forward * 0.5 + Vector3.UP * 1.6, stage + forward * 3.0 + Vector3.UP * 0.2)
	await _shot("4_landscape", stage + Vector3.UP * 35.0 - forward * 40.0, stage + forward * 50.0)
	get_tree().quit()


func _shot(file_name: String, eye: Vector3, look_at_point: Vector3) -> void:
	# Never put the camera inside a hill.
	eye.y = maxf(eye.y, terrain.surface_height(floori(eye.x), floori(eye.z)) + 0.3)
	var dir := (look_at_point - eye).normalized()
	player.global_position = eye - Vector3(0.0, 0.7, 0.0)
	player.velocity = Vector3.ZERO
	player.set_look(atan2(-dir.x, -dir.z), asin(clampf(dir.y, -1.0, 1.0)))
	await get_tree().create_timer(1.5).timeout
	await RenderingServer.frame_post_draw
	var image := get_viewport().get_texture().get_image()
	image.save_jpg(_screenshot_dir.path_join(file_name + ".jpg"), 0.85)
	print("saved screenshot ", file_name)


# ---------- saving ----------

func save_world(quiet: bool = false) -> void:
	_autosave = 0.0
	var list: Array = []
	for b in blocks:
		if b.decor_id == "":
			list.append(b.serialize())
	var edits := {}
	for c in terrain.edits:
		var e := {}
		var src: Dictionary = terrain.edits[c]
		for i in src:
			e[str(i)] = src[i]
		edits["%d,%d" % [c.x, c.y]] = e
	var pos := player.global_position
	var data := {
		"version": 1,
		"seed": seed_value,
		"player": [pos.x, pos.y, pos.z, player.rotation.y, player.pitch, player.flying],
		"edits": edits,
		"removed_decor": removed_decor.keys(),
		"blocks": list,
	}
	var file := FileAccess.open(SAVE_PATH, FileAccess.WRITE)
	if file == null:
		hud.toast("Could not save: %s" % error_string(FileAccess.get_open_error()))
		return
	file.store_string(JSON.stringify(data))
	file.close()
	if not quiet:
		hud.toast("World saved (%d blocks)" % list.size())


func load_world() -> void:
	if not FileAccess.file_exists(SAVE_PATH):
		hud.toast("No saved world yet (F5 saves)")
		return
	get_tree().reload_current_scene()


func new_world() -> void:
	next_seed = randi_range(1, 999999)
	if FileAccess.file_exists(SAVE_PATH):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(SAVE_PATH))
	get_tree().reload_current_scene()


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST and player != null:
		save_world(true)


func _read_save() -> Dictionary:
	if not FileAccess.file_exists(SAVE_PATH):
		return {}
	var parsed = JSON.parse_string(FileAccess.get_file_as_string(SAVE_PATH))
	return parsed if parsed is Dictionary else {}


func _restore(save: Dictionary) -> void:
	var edits = save.get("edits", {})
	if edits is Dictionary:
		for key in edits:
			var parts := str(key).split(",")
			var src = edits[key]
			if parts.size() != 2 or not src is Dictionary:
				continue
			var e := {}
			for i in src:
				var v := int(src[i])
				var idx := int(i)
				if idx >= 0 and idx < V.CHUNK * V.CHUNK * V.HEIGHT and v >= 0 and v < V.NAMES.size():
					e[idx] = v
			terrain.edits[Vector2i(int(parts[0]), int(parts[1]))] = e
	var removed = save.get("removed_decor", [])
	if removed is Array:
		for id in removed:
			removed_decor[str(id)] = true
	var list = save.get("blocks", [])
	if list is Array:
		for d in list:
			if d is Dictionary:
				_block_from_dict(d)
	var pl = save.get("player", [])
	if pl is Array and pl.size() >= 5:
		player.position = Vector3(float(pl[0]), float(pl[1]), float(pl[2]))
		player.set_look(float(pl[3]), float(pl[4]))
		if pl.size() >= 6:
			player.flying = bool(pl[5])
		fresh_world = false
	else:
		player.position = _find_spawn()


func _block_from_dict(d: Dictionary) -> void:
	var s = d.get("size")
	var p = d.get("pos")
	var r = d.get("rot", [0, 0, 0, 1])
	var t = d.get("tint", [0, 0, 0, 0])
	if not (s is Array and p is Array and r is Array and t is Array):
		return
	if s.size() != 3 or p.size() != 3 or r.size() != 4 or t.size() != 4:
		return
	var q := Quaternion(float(r[0]), float(r[1]), float(r[2]), float(r[3]))
	q = q.normalized() if q.length() > 0.0001 else Quaternion.IDENTITY
	var b := spawn_block(str(d.get("shape", "box")), str(d.get("material", "stone")),
		Vector3(float(s[0]), float(s[1]), float(s[2])),
		Transform3D(Basis(q), Vector3(float(p[0]), float(p[1]), float(p[2]))),
		bool(d.get("anchored", false)), Vector3.ZERO,
		Color(float(t[0]), float(t[1]), float(t[2]), float(t[3])), true)
	if b != null:
		b.park(true)
