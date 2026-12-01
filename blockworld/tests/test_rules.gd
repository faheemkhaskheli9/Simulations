extends SceneTree
## Size and volume rules. Run: godot --headless --path blockworld --script res://tests/test_rules.gd

const Config := preload("res://scripts/config.gd")

var _failures := 0


func _init() -> void:
	_check(Config.is_valid_size(Vector3(0.01, 0.01, 0.01)), "1 cm cube is allowed")
	_check(not Config.is_valid_size(Vector3(0.005, 1, 1)), "5 mm edge is rejected")
	_check(not Config.is_valid_size(Vector3(4, 4, 4)), "16 m² face is rejected")
	_check(Config.is_valid_size(Vector3(3.162, 3.162, 3.162)), "3.162 m cube (10 m² faces) is allowed")
	_check(Config.is_valid_size(Vector3(10, 0.1, 1)), "10 m × 1 m plank is allowed")
	_check(not Config.is_valid_size(Vector3(11, 0.1, 0.1)), "11 m edge is rejected")

	var cube := Config.clamp_size(Vector3(20, 20, 20))
	_check(Config.is_valid_size(cube), "clamping a 20 m cube gives a valid size")
	_check(absf(cube.x - cube.y) < 0.0001 and absf(cube.y - cube.z) < 0.0001, "clamping keeps a cube a cube")
	_check(cube.x > 3.16, "clamped cube is as big as allowed")
	_check(Config.is_valid_size(Config.clamp_size(Vector3(0, 0.001, 50))), "clamping fixes tiny and huge edges")
	_check(Config.is_valid_size(Config.clamp_size(Vector3(10, 0.01, 10))), "clamping fixes a 100 m² sheet")
	_check(Config.clamp_size(Vector3(0.5, 0.25, 2)) == Vector3(0.5, 0.25, 2), "valid sizes are unchanged")

	_check(is_equal_approx(Config.volume("box", Vector3(1, 2, 3)), 6.0), "box volume")
	_check(is_equal_approx(Config.volume("sphere", Vector3.ONE), PI / 6.0), "sphere volume")
	_check(is_equal_approx(Config.volume("wedge", Vector3(2, 2, 2)), 4.0), "wedge volume")
	_check(is_equal_approx(Config.volume("cone", Vector3.ONE) * 3.0, Config.volume("cylinder", Vector3.ONE)), "cone is a third of a cylinder")

	print("%d failure(s)" % _failures)
	quit(1 if _failures > 0 else 0)


func _check(ok: bool, label: String) -> void:
	if ok:
		print("ok   ", label)
	else:
		_failures += 1
		print("FAIL ", label)
