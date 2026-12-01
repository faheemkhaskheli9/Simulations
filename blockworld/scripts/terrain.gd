extends Node3D
## Endless procedural terrain: loads 16 m chunks around the player, unloads far
## ones, remembers every voxel the player changed, and lists the decorations
## (trees, boulders, pebbles, flowers) that each chunk spawns as free blocks.

signal chunk_loaded(coord: Vector2i)
signal chunk_unloaded(coord: Vector2i)

const V := preload("res://scripts/voxels.gd")
const Chunk := preload("res://scripts/chunk.gd")

## Load radius in chunks (6 → about 100 m).
var view_radius := 6
var seed_value := 1
var chunks := {}
## Player changes per chunk: Vector2i → { voxel index → voxel }.
var edits := {}
var material: StandardMaterial3D
var physics_material: PhysicsMaterial

var _continent := FastNoiseLite.new()
var _hills := FastNoiseLite.new()
var _ridge := FastNoiseLite.new()
var _detail := FastNoiseLite.new()
var _forest := FastNoiseLite.new()
var _queue: Array = []
var _center := Vector2i(1 << 30, 1 << 30)


func setup(p_seed: int) -> void:
	seed_value = p_seed
	_noise(_continent, p_seed, 0.0045, 3)
	_noise(_hills, p_seed + 7, 0.017, 4)
	_noise(_ridge, p_seed + 31, 0.007, 4)
	_noise(_detail, p_seed + 3, 0.12, 1)
	_noise(_forest, p_seed + 77, 0.02, 2)
	material = StandardMaterial3D.new()
	material.vertex_color_use_as_albedo = true
	material.vertex_color_is_srgb = true
	material.roughness = 0.95
	physics_material = PhysicsMaterial.new()
	physics_material.friction = 0.8
	physics_material.bounce = 0.0


func _noise(n: FastNoiseLite, s: int, frequency: float, octaves: int) -> void:
	n.seed = s
	n.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	n.frequency = frequency
	n.fractal_octaves = octaves


## Number of solid voxels in world column (x, z), ignoring player edits.
func surface_height(x: int, z: int) -> int:
	var c := (_continent.get_noise_2d(x, z) + 1.0) * 0.5
	var hills := (_hills.get_noise_2d(x, z) + 1.0) * 0.5
	var ridge := 1.0 - absf(_ridge.get_noise_2d(x, z))
	var m := maxf(0.0, c - 0.5) * 2.0
	var h := 8.0 + c * 22.0 + hills * 9.0 + m * m * ridge * 60.0
	return clampi(int(h), 2, V.HEIGHT - 4)


## Generated voxel at height y of a column whose surface height is h.
func column_voxel(x: int, z: int, h: int, y: int) -> int:
	if y <= 0:
		return V.BEDROCK
	if y < h:
		var top := y == h - 1
		if h <= V.SEA + 1:
			if top and h < V.SEA - 2:
				return V.GRAVEL
			return V.SAND if y >= h - 3 else V.STONE
		if h >= 40 + int(_detail.get_noise_2d(x, z) * 3.0):
			return V.SNOW if top else V.STONE
		if h >= 34:
			return V.STONE
		if top:
			return V.GRASS
		return V.DIRT if y >= h - 3 else V.STONE
	if y < V.SEA:
		return V.WATER
	return V.AIR


static func chunk_of(x: float, z: float) -> Vector2i:
	return Vector2i(floori(x / V.CHUNK), floori(z / V.CHUNK))


## Voxel at a world cell, or -1 when its chunk is not loaded.
func get_voxel(x: int, y: int, z: int) -> int:
	if y < 0:
		return V.BEDROCK
	if y >= V.HEIGHT:
		return V.AIR
	var c := chunk_of(x, z)
	var ch = chunks.get(c)
	if ch == null:
		return -1
	return ch.get_local(x - c.x * V.CHUNK, y, z - c.y * V.CHUNK)


## Like get_voxel, but falls back to generation for unloaded neighbours.
func voxel_for_mesh(x: int, y: int, z: int) -> int:
	var v := get_voxel(x, y, z)
	if v >= 0:
		return v
	return column_voxel(x, z, surface_height(x, z), y)


func is_water_at(p: Vector3) -> bool:
	return get_voxel(floori(p.x), floori(p.y), floori(p.z)) == V.WATER


func is_loaded(c: Vector2i) -> bool:
	return chunks.has(c)


## Change one voxel; returns false if its chunk is not loaded.
func set_voxel(x: int, y: int, z: int, v: int) -> bool:
	if y <= 0 or y >= V.HEIGHT:
		return false
	var c := chunk_of(x, z)
	var ch = chunks.get(c)
	if ch == null:
		return false
	var lx := x - c.x * V.CHUNK
	var lz := z - c.y * V.CHUNK
	ch.set_local(lx, y, lz, v)
	if not edits.has(c):
		edits[c] = {}
	edits[c][Chunk.index(lx, y, lz)] = v
	ch.rebuild()
	if lx == 0:
		_rebuild(c + Vector2i(-1, 0))
	if lx == V.CHUNK - 1:
		_rebuild(c + Vector2i(1, 0))
	if lz == 0:
		_rebuild(c + Vector2i(0, -1))
	if lz == V.CHUNK - 1:
		_rebuild(c + Vector2i(0, 1))
	return true


func _rebuild(c: Vector2i) -> void:
	var ch = chunks.get(c)
	if ch != null:
		ch.rebuild()


## Load chunks around pos (nearest first, within a small time budget per frame)
## and unload those that are far away.
func update(pos: Vector3) -> void:
	var pc := chunk_of(pos.x, pos.z)
	if pc != _center:
		_center = pc
		_queue.clear()
		var r2 := view_radius * view_radius
		for dz in range(-view_radius, view_radius + 1):
			for dx in range(-view_radius, view_radius + 1):
				var c := pc + Vector2i(dx, dz)
				if dx * dx + dz * dz <= r2 and not chunks.has(c):
					_queue.append(c)
		_queue.sort_custom(func(a, b): return (a - pc).length_squared() < (b - pc).length_squared())
		var limit := (view_radius + 2) * (view_radius + 2)
		for c in chunks.keys():
			if (c - pc).length_squared() > limit:
				_unload(c)
	var start := Time.get_ticks_usec()
	while not _queue.is_empty() and Time.get_ticks_usec() - start < 6000:
		var c: Vector2i = _queue.pop_front()
		if not chunks.has(c):
			_load(c)


func _load(c: Vector2i) -> void:
	var ch := Chunk.new()
	ch.setup(self, c)
	add_child(ch)
	chunks[c] = ch
	chunk_loaded.emit(c)


func _unload(c: Vector2i) -> void:
	chunk_unloaded.emit(c)
	var ch = chunks[c]
	chunks.erase(c)
	ch.queue_free()


## Decorations of chunk c as block descriptions with deterministic ids, so a
## decoration the player removed or moved is not spawned again.
func decorations(c: Vector2i) -> Array:
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(Vector3i(seed_value, c.x, c.y))
	var out: Array = []
	var forest := (_forest.get_noise_2d(c.x * V.CHUNK + 8, c.y * V.CHUNK + 8) + 1.0) * 0.5
	var trees := int(maxf(0.0, forest - 0.45) * 14.0)
	for _i in trees:
		var s := _spot(rng, c)
		var height := rng.randf_range(3.0, 6.0)
		var girth := rng.randf_range(0.35, 0.6)
		var crown := rng.randf_range(2.2, 3.1)
		if s.y <= V.SEA + 1 or s.y >= 34:
			continue
		_add(out, c, "cylinder", "bark", Vector3(girth, height, girth), Vector3(s.x, s.y + height * 0.5, s.z), true)
		_add(out, c, "sphere", "leaves", Vector3(crown, crown * 0.85, crown), Vector3(s.x, s.y + height + crown * 0.2, s.z), true)
		for _k in 2:
			var a := rng.randf_range(0.0, TAU)
			var small := crown * rng.randf_range(0.55, 0.75)
			_add(out, c, "sphere", "leaves", Vector3(small, small * 0.8, small),
				Vector3(s.x + cos(a) * crown * 0.4, s.y + height - small * 0.1, s.z + sin(a) * crown * 0.4), true)
	for _i in rng.randi_range(0, 2):
		var s := _spot(rng, c)
		var r := rng.randf_range(0.4, 2.2)
		var size := Vector3(r * rng.randf_range(0.8, 1.3), r * rng.randf_range(0.6, 1.0), r * rng.randf_range(0.8, 1.3))
		var shape := "sphere" if rng.randf() < 0.5 else "box"
		if s.y >= V.SEA - 1:
			_add(out, c, shape, "stone", size, Vector3(s.x, s.y + size.y * 0.5, s.z), false)
	for _i in rng.randi_range(2, 7):
		var s := _spot(rng, c)
		var r := rng.randf_range(0.02, 0.12)
		var size := Vector3(r * rng.randf_range(0.8, 1.4), r * rng.randf_range(0.5, 0.9), r * rng.randf_range(0.8, 1.4))
		var shape := "sphere" if rng.randf() < 0.6 else "box"
		if s.y >= V.SEA:
			_add(out, c, shape, "stone", size, Vector3(s.x, s.y + size.y * 0.5, s.z), false)
	if forest < 0.55:
		var colors := [Color(0.95, 0.85, 0.2), Color(0.9, 0.3, 0.35), Color(0.6, 0.45, 0.95), Color(1, 1, 1)]
		for _i in rng.randi_range(0, 6):
			var s := _spot(rng, c)
			var stem := rng.randf_range(0.12, 0.3)
			var petal := rng.randf_range(0.03, 0.06)
			var color: Color = colors[rng.randi_range(0, colors.size() - 1)]
			if s.y <= V.SEA + 1 or s.y >= 34:
				continue
			_add(out, c, "box", "stem", Vector3(0.01, stem, 0.01), Vector3(s.x, s.y + stem * 0.5, s.z), true)
			_add(out, c, "sphere", "petal", Vector3(petal, petal * 0.6, petal), Vector3(s.x, s.y + stem + petal * 0.3, s.z), true, color)
	return out


func _spot(rng: RandomNumberGenerator, c: Vector2i) -> Vector3:
	var x := c.x * V.CHUNK + rng.randf_range(1.0, V.CHUNK - 1.0)
	var z := c.y * V.CHUNK + rng.randf_range(1.0, V.CHUNK - 1.0)
	return Vector3(x, surface_height(floori(x), floori(z)), z)


func _add(out: Array, c: Vector2i, shape: String, mat: String, size: Vector3, pos: Vector3, anchored: bool, tint: Color = Color(0, 0, 0, 0)) -> void:
	out.append({
		"id": "d:%d,%d:%d" % [c.x, c.y, out.size()],
		"shape": shape, "material": mat, "size": size, "pos": pos, "anchored": anchored, "tint": tint,
	})
