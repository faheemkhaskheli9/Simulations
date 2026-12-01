extends StaticBody3D
## A 16 × 64 × 16 column of 1 m terrain voxels with its mesh and collider.

const V := preload("res://scripts/voxels.gd")

const DIRS := [Vector3i(0, 1, 0), Vector3i(0, -1, 0), Vector3i(1, 0, 0), Vector3i(-1, 0, 0), Vector3i(0, 0, 1), Vector3i(0, 0, -1)]
const NORMALS := [Vector3.UP, Vector3.DOWN, Vector3.RIGHT, Vector3.LEFT, Vector3.BACK, Vector3.FORWARD]
# Face corners, counter-clockwise seen from outside; triangles are emitted
# clockwise because that is Godot's front-face winding.
const CORNERS := [
	[Vector3(0, 1, 0), Vector3(0, 1, 1), Vector3(1, 1, 1), Vector3(1, 1, 0)],
	[Vector3(0, 0, 0), Vector3(1, 0, 0), Vector3(1, 0, 1), Vector3(0, 0, 1)],
	[Vector3(1, 0, 0), Vector3(1, 1, 0), Vector3(1, 1, 1), Vector3(1, 0, 1)],
	[Vector3(0, 0, 0), Vector3(0, 0, 1), Vector3(0, 1, 1), Vector3(0, 1, 0)],
	[Vector3(0, 0, 1), Vector3(1, 0, 1), Vector3(1, 1, 1), Vector3(0, 1, 1)],
	[Vector3(0, 0, 0), Vector3(0, 1, 0), Vector3(1, 1, 0), Vector3(1, 0, 0)],
]
const SHADE := [1.0, 0.6, 0.86, 0.86, 0.78, 0.78]

var terrain
var coord := Vector2i.ZERO
var voxels := PackedByteArray()
## Exclusive upper bound of non-air voxels, so meshing skips the empty sky.
var max_y := 0
var _mesh_node: MeshInstance3D
var _shape_node: CollisionShape3D


static func index(x: int, y: int, z: int) -> int:
	return (y * V.CHUNK + z) * V.CHUNK + x


func setup(p_terrain, p_coord: Vector2i) -> void:
	terrain = p_terrain
	coord = p_coord
	name = "Chunk_%d_%d" % [coord.x, coord.y]
	position = Vector3(coord.x * V.CHUNK, 0, coord.y * V.CHUNK)
	collision_layer = 1
	collision_mask = 0
	physics_material_override = terrain.physics_material
	voxels.resize(V.CHUNK * V.CHUNK * V.HEIGHT)
	voxels.fill(V.AIR)
	for z in V.CHUNK:
		for x in V.CHUNK:
			var wx := coord.x * V.CHUNK + x
			var wz := coord.y * V.CHUNK + z
			var h: int = terrain.surface_height(wx, wz)
			var top := maxi(h, V.SEA)
			for y in top:
				voxels[index(x, y, z)] = terrain.column_voxel(wx, wz, h, y)
			max_y = maxi(max_y, top)
	var chunk_edits: Dictionary = terrain.edits.get(coord, {})
	for i in chunk_edits:
		var v := int(chunk_edits[i])
		voxels[int(i)] = v
		if v != V.AIR:
			max_y = maxi(max_y, int(i) / (V.CHUNK * V.CHUNK) + 1)
	_mesh_node = MeshInstance3D.new()
	add_child(_mesh_node)
	_shape_node = CollisionShape3D.new()
	add_child(_shape_node)
	rebuild()


func get_local(x: int, y: int, z: int) -> int:
	return voxels[index(x, y, z)]


func set_local(x: int, y: int, z: int, v: int) -> void:
	voxels[index(x, y, z)] = v
	if v != V.AIR:
		max_y = maxi(max_y, y + 1)


func rebuild() -> void:
	var verts := PackedVector3Array()
	var normals := PackedVector3Array()
	var colors := PackedColorArray()
	var indices := PackedInt32Array()
	var faces := PackedVector3Array()
	var ox := coord.x * V.CHUNK
	var oz := coord.y * V.CHUNK
	for y in mini(max_y, V.HEIGHT):
		for z in V.CHUNK:
			for x in V.CHUNK:
				var v := voxels[index(x, y, z)]
				if v == V.AIR or v == V.WATER:
					continue
				for f in 6:
					var d: Vector3i = DIRS[f]
					var nx := x + d.x
					var ny := y + d.y
					var nz := z + d.z
					var n := V.AIR
					if ny < 0:
						continue
					elif ny >= V.HEIGHT:
						n = V.AIR
					elif nx >= 0 and nx < V.CHUNK and nz >= 0 and nz < V.CHUNK:
						n = voxels[index(nx, ny, nz)]
					else:
						n = terrain.voxel_for_mesh(ox + nx, ny, oz + nz)
					if n != V.AIR and n != V.WATER:
						continue
					var base := verts.size()
					var corners: Array = CORNERS[f]
					var p := Vector3(x, y, z)
					var c: Color = V.TOP[v] if f == 0 else V.SIDE[v]
					var k: float = SHADE[f] * (0.93 + 0.1 * _hash01(ox + x, y, oz + z))
					c = Color(c.r * k, c.g * k, c.b * k)
					for corner in corners:
						verts.append(p + corner)
						normals.append(NORMALS[f])
						colors.append(c)
					indices.append(base)
					indices.append(base + 2)
					indices.append(base + 1)
					indices.append(base)
					indices.append(base + 3)
					indices.append(base + 2)
					faces.append(p + corners[0])
					faces.append(p + corners[2])
					faces.append(p + corners[1])
					faces.append(p + corners[0])
					faces.append(p + corners[3])
					faces.append(p + corners[2])
	if indices.is_empty():
		_mesh_node.mesh = null
		_shape_node.shape = null
		return
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = verts
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_COLOR] = colors
	arrays[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	mesh.surface_set_material(0, terrain.material)
	_mesh_node.mesh = mesh
	var shape := ConcavePolygonShape3D.new()
	shape.backface_collision = true
	shape.set_faces(faces)
	_shape_node.shape = shape


static func _hash01(x: int, y: int, z: int) -> float:
	var h := (x * 73856093) ^ (y * 19349663) ^ (z * 83492791)
	return float(h & 1023) / 1023.0
