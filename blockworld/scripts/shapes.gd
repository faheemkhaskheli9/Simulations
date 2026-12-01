extends RefCounted
## Unit meshes (scaled per block) and collision shapes (built at the real size,
## because physics shapes must not be scaled non-uniformly).

static var _meshes := {}
static var _shapes := {}


static func unit_mesh(shape: String) -> Mesh:
	if _meshes.has(shape):
		return _meshes[shape]
	var mesh: Mesh
	match shape:
		"sphere":
			var sphere := SphereMesh.new()
			sphere.radius = 0.5
			sphere.height = 1.0
			sphere.radial_segments = 24
			sphere.rings = 12
			mesh = sphere
		"cylinder":
			var cylinder := CylinderMesh.new()
			cylinder.top_radius = 0.5
			cylinder.bottom_radius = 0.5
			cylinder.height = 1.0
			cylinder.radial_segments = 24
			mesh = cylinder
		"cone":
			var cone := CylinderMesh.new()
			cone.top_radius = 0.0
			cone.bottom_radius = 0.5
			cone.height = 1.0
			cone.radial_segments = 24
			mesh = cone
		"wedge":
			# Right-angled ramp: tall side at -x, sloping down to +x.
			var prism := PrismMesh.new()
			prism.left_to_right = 0.0
			prism.size = Vector3.ONE
			mesh = prism
		_:
			var box := BoxMesh.new()
			box.size = Vector3.ONE
			mesh = box
	_meshes[shape] = mesh
	return mesh


static func collision_shape(shape: String, size: Vector3) -> Shape3D:
	var key := "%s:%.4f:%.4f:%.4f" % [shape, size.x, size.y, size.z]
	if _shapes.has(key):
		return _shapes[key]
	var round_xz := absf(size.x - size.z) < 0.0001
	var result: Shape3D
	if shape == "box":
		var box := BoxShape3D.new()
		box.size = size
		result = box
	elif shape == "sphere" and round_xz and absf(size.x - size.y) < 0.0001:
		var sphere := SphereShape3D.new()
		sphere.radius = size.x * 0.5
		result = sphere
	elif shape == "cylinder" and round_xz:
		var cylinder := CylinderShape3D.new()
		cylinder.radius = size.x * 0.5
		cylinder.height = size.y
		result = cylinder
	else:
		var hull := ConvexPolygonShape3D.new()
		hull.points = hull_points(shape, size)
		result = hull
	if _shapes.size() < 4000:
		_shapes[key] = result
	return result


## Points of a convex hull for shapes that cannot use a primitive collider
## (wedges, cones, ellipsoids and elliptic cylinders).
static func hull_points(shape: String, size: Vector3) -> PackedVector3Array:
	var pts := PackedVector3Array()
	match shape:
		"wedge":
			for z in [-0.5, 0.5]:
				pts.append(Vector3(-0.5, 0.5, z) * size)
				pts.append(Vector3(-0.5, -0.5, z) * size)
				pts.append(Vector3(0.5, -0.5, z) * size)
		"cone":
			pts.append(Vector3(0.0, 0.5, 0.0) * size)
			for i in 16:
				var a := TAU * i / 16.0
				pts.append(Vector3(cos(a) * 0.5, -0.5, sin(a) * 0.5) * size)
		"cylinder":
			for i in 16:
				var a := TAU * i / 16.0
				pts.append(Vector3(cos(a) * 0.5, 0.5, sin(a) * 0.5) * size)
				pts.append(Vector3(cos(a) * 0.5, -0.5, sin(a) * 0.5) * size)
		_:
			pts.append(Vector3(0.0, 0.5, 0.0) * size)
			pts.append(Vector3(0.0, -0.5, 0.0) * size)
			for ring in range(1, 6):
				var lat := PI * ring / 6.0 - PI * 0.5
				for i in 12:
					var a := TAU * i / 12.0
					pts.append(Vector3(cos(lat) * cos(a) * 0.5, sin(lat) * 0.5, cos(lat) * sin(a) * 0.5) * size)
	return pts
