extends Control

const GravityModel = preload("res://gravity_model.gd")
const MAX_TRAIL_POINTS := 420
const BODY_COLORS := {
	"Earth": Color("77b7fa"), "Moon": Color("d7ddeb"),
	"Star A": Color("ffcb78"), "Star B": Color("ff9669"), "Planet": Color("81cee9"),
}
const BODY_RADII := {"Earth": 9.0, "Moon": 4.0, "Star A": 9.0, "Star B": 7.0, "Planet": 5.0}

var model: GravityModel
var trails: Array[PackedVector2Array] = []
var grid_au := 0.001
var view_radius_au := 0.004


func _ready() -> void:
	resized.connect(queue_redraw)


func reset_view(scenario: GravityModel.Scenario) -> void:
	grid_au = 0.001 if scenario == GravityModel.Scenario.EARTH_MOON else 1.0
	view_radius_au = 0.004 if scenario == GravityModel.Scenario.EARTH_MOON else 5.0
	trails.clear()
	for body in model.bodies:
		trails.append(PackedVector2Array([body.position]))
	queue_redraw()


func record_positions() -> void:
	for i in model.bodies.size():
		var trail := trails[i]
		if trail.size() == MAX_TRAIL_POINTS:
			trail.remove_at(0)
		trail.append(model.bodies[i].position)
		trails[i] = trail
	queue_redraw()


func _draw() -> void:
	if model == null or size.x == 0.0 or size.y == 0.0:
		return
	var center := size * 0.5
	var pixels_per_au := minf(size.x, size.y) * 0.5 / view_radius_au
	var grid_px := grid_au * pixels_per_au
	_draw_grid(center, grid_px)
	var font := get_theme_default_font()
	for i in model.bodies.size():
		var body := model.bodies[i]
		var color: Color = BODY_COLORS[body.body_name]
		var trail := trails[i]
		if trail.size() > 1:
			var points := PackedVector2Array()
			for sample in trail:
				points.append(center + Vector2(sample.x, -sample.y) * pixels_per_au)
			draw_polyline(points, Color(color, 0.42), 1.5, true)
		var point := center + Vector2(body.position.x, -body.position.y) * pixels_per_au
		var radius: float = BODY_RADII[body.body_name]
		draw_circle(point, radius + 4.0, Color(color, 0.15), true, -1.0, true)
		draw_circle(point, radius, color, true, -1.0, true)
		draw_string(font, point + Vector2(radius + 7.0, 5.0), body.body_name,
			HORIZONTAL_ALIGNMENT_LEFT, -1.0, 15, color)
	var scale_start := Vector2(22.0, size.y - 25.0)
	var scale_color := Color("9baec7")
	draw_line(scale_start, scale_start + Vector2(grid_px, 0.0), scale_color, 2.0)
	draw_string(font, scale_start + Vector2(grid_px + 9.0, 5.0), "%s AU" % str(grid_au),
		HORIZONTAL_ALIGNMENT_LEFT, -1.0, 14, scale_color)


func _draw_grid(center: Vector2, grid_px: float) -> void:
	var grid_color := Color("1a293b")
	var columns := ceili(center.x / grid_px)
	var rows := ceili(center.y / grid_px)
	for i in range(-columns, columns + 1):
		var x := center.x + i * grid_px
		draw_line(Vector2(x, 0.0), Vector2(x, size.y), grid_color)
	for i in range(-rows, rows + 1):
		var y := center.y + i * grid_px
		draw_line(Vector2(0.0, y), Vector2(size.x, y), grid_color)
