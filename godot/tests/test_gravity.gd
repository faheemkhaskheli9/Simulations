extends SceneTree

const GravityModel = preload("res://gravity_model.gd")
const GravityLab = preload("res://gravity_lab.gd")
const LAB_SCENE = preload("res://gravity_lab.tscn")

var failures := PackedStringArray()


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	_test_lunar_orbit()
	_test_controls()
	for failure in failures:
		push_error(failure)
	if failures.is_empty():
		print("Godot gravity model and scene checks passed.")
	quit(failures.size())


func _test_lunar_orbit() -> void:
	var model := GravityModel.new()
	model.reset(GravityModel.Scenario.EARTH_MOON)
	var earth := model.bodies[0]
	var moon := model.bodies[1]
	var initial_separation := moon.position - earth.position
	var radius := initial_separation.length()
	var mu := GravityModel.G * (earth.mass + moon.mass)
	var speed_squared := (moon.velocity - earth.velocity).length_squared()
	var semimajor_axis := 1.0 / (2.0 / radius - speed_squared / mu)
	var period := TAU * sqrt(semimajor_axis ** 3 / mu)
	var max_radius_change := 0.0
	for i in roundi(period / model.step_years):
		model.step()
		max_radius_change = maxf(max_radius_change, absf((moon.position - earth.position).length() - radius))
	_check(max_radius_change < 0.03 * radius, "Lunar separation departed more than 3% from its initial radius.")
	_check((moon.position - earth.position).distance_to(initial_separation) < 0.04 * radius,
		"The Moon did not return near its starting point after one Kepler period.")


func _test_controls() -> void:
	var lab: GravityLab = LAB_SCENE.instantiate()
	root.add_child(lab)
	lab.set_physics_process(false)
	lab._physics_process(1.0 / 60.0)
	_check(lab.model.elapsed_years > 0.0, "Playback did not advance on startup.")
	lab.play_button.pressed.emit()
	var paused_years := lab.model.elapsed_years
	lab._physics_process(1.0 / 60.0)
	_check(lab.model.elapsed_years == paused_years and not lab.step_button.disabled,
		"Pausing should stop playback and enable single stepping.")
	lab.step_button.pressed.emit()
	_check(is_equal_approx(lab.model.elapsed_years - paused_years, lab.model.step_years),
		"Step did not advance exactly one integration step.")

	lab.scenario_picker.select(1)
	lab.scenario_picker.item_selected.emit(1)
	_check(lab.model.bodies.size() == 3 and lab.model.elapsed_years == 0.0,
		"Selecting the binary system should replace the bodies and reset the clock.")
	lab.step_button.pressed.emit()
	_check(lab.model.bodies[0].velocity.x > 0.0 and lab.model.bodies[1].velocity.x < 0.0,
		"The binary stars should accelerate toward each other.")

	lab.gravity_slider.value = 0.0
	var planet := lab.model.bodies[2]
	var expected_position := planet.position + planet.velocity * lab.model.step_years
	lab.step_button.pressed.emit()
	_check(lab.model.gravity_scale == 0.0 and planet.position.is_equal_approx(expected_position),
		"At zero gravity the planet should travel with constant velocity.")
	_check(lab.orbit_view.trails[2].size() == 3, "Stepping did not extend the trail.")

	var reset_button: Button = lab.get_node("%ResetButton")
	reset_button.pressed.emit()
	_check(lab.model.elapsed_years == 0.0 and lab.orbit_view.trails[2].size() == 1,
		"Reset should clear elapsed time and restart the trails.")
	_check(lab.model.gravity_scale == 0.0 and not lab.playing,
		"Reset should preserve gravity and pause state.")
	lab.speed_picker.select(3)
	lab.speed_picker.item_selected.emit(3)
	lab.play_button.pressed.emit()
	lab._physics_process(1.0 / 60.0)
	_check(lab.step_button.disabled and is_equal_approx(lab.model.elapsed_years, 0.066),
		"The selected playback speed did not advance the expected simulated time.")
	lab.free()


func _check(condition: bool, failure: String) -> void:
	if not condition:
		failures.append(failure)
