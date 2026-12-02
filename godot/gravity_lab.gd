extends Control

const GravityModel = preload("res://gravity_model.gd")
const OrbitView = preload("res://orbit_view.gd")
const PLAYBACK_SPEEDS := [0.25, 1.0, 2.0, 4.0]

var model := GravityModel.new()
var scenario := GravityModel.Scenario.EARTH_MOON
var playback_speed := 1.0
var pending_years := 0.0
var playing := true

@onready var orbit_view: OrbitView = %OrbitView
@onready var scenario_picker: OptionButton = %ScenarioPicker
@onready var speed_picker: OptionButton = %SpeedPicker
@onready var gravity_slider: HSlider = %GravitySlider
@onready var gravity_value: Label = %GravityValue
@onready var elapsed_value: Label = %ElapsedValue
@onready var play_button: Button = %PlayButton
@onready var step_button: Button = %StepButton


func _ready() -> void:
	orbit_view.model = model
	scenario_picker.add_item("Earth & Moon", GravityModel.Scenario.EARTH_MOON)
	scenario_picker.add_item("Binary star & planet", GravityModel.Scenario.BINARY_STAR)
	scenario_picker.item_selected.connect(_select_scenario)
	for speed in PLAYBACK_SPEEDS:
		speed_picker.add_item("%s×" % str(speed))
	speed_picker.select(1)
	speed_picker.item_selected.connect(_select_speed)
	gravity_slider.value_changed.connect(_set_gravity)
	play_button.pressed.connect(_toggle_play)
	step_button.pressed.connect(_step_once)
	%ResetButton.pressed.connect(_reset)
	_reset()


func _physics_process(delta: float) -> void:
	if not playing:
		return
	pending_years += delta * model.years_per_second * playback_speed
	var steps := int(pending_years / model.step_years)
	if steps == 0:
		return
	for i in steps:
		model.step()
	pending_years -= steps * model.step_years
	_update_readout()


func _select_scenario(index: int) -> void:
	scenario = scenario_picker.get_item_id(index) as GravityModel.Scenario
	_reset()


func _select_speed(index: int) -> void:
	playback_speed = PLAYBACK_SPEEDS[index]


func _set_gravity(value: float) -> void:
	model.gravity_scale = value
	gravity_value.text = "%.2f×" % value


func _toggle_play() -> void:
	playing = not playing
	play_button.text = "Pause" if playing else "Play"
	step_button.disabled = playing


func _step_once() -> void:
	model.step()
	_update_readout()


func _reset() -> void:
	model.reset(scenario)
	pending_years = 0.0
	orbit_view.reset_view(scenario)
	_set_gravity(gravity_slider.value)
	elapsed_value.text = "%.4f yr" % model.elapsed_years


func _update_readout() -> void:
	orbit_view.record_positions()
	elapsed_value.text = "%.4f yr" % model.elapsed_years
