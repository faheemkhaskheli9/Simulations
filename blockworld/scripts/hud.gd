extends CanvasLayer
## On-screen interface: crosshair, status, aimed-block info, hotbar, help, and
## the build menu (Tab) for exact sizes, shapes, materials and world actions.

const Config := preload("res://scripts/config.gd")
const Materials := preload("res://scripts/materials.gd")
const V := preload("res://scripts/voxels.gd")
const Block := preload("res://scripts/block.gd")
const Chunk := preload("res://scripts/chunk.gd")

const HELP := """WASD move · Space jump (double-tap: fly)
Shift sprint · Ctrl down while flying
Left click break · Right click place
Middle click copy aimed block
1–9 / wheel material · C shape · R rotate
[ ] half / double size · Tab build menu
P anchored / physics · G grid snap
F kick · Q throw · X split in 8
T anchor / release aimed block
F5 save · F9 load · H hide help"""

const PRESETS := [
	["1 cm cube", Vector3(0.01, 0.01, 0.01)],
	["5 cm cube", Vector3(0.05, 0.05, 0.05)],
	["25 cm cube", Vector3(0.25, 0.25, 0.25)],
	["1 m cube", Vector3(1, 1, 1)],
	["3.16 m cube (max)", Vector3(3.162, 3.162, 3.162)],
	["10 m × 1 m plank", Vector3(10, 0.1, 1)],
	["3 m pane, 1 cm thick", Vector3(3, 3, 0.01)],
	["1 cm × 10 m rod", Vector3(0.01, 0.01, 10)],
	["2 m × 2 m slab", Vector3(2, 0.2, 2)],
]

var world
var _info: Label
var _target: Label
var _toast: Label
var _help: Label
var _loading: Control
var _water_tint: ColorRect
var _slots: Array = []
var _panel_wrap: CenterContainer
var _shape_opt: OptionButton
var _material_opt: OptionButton
var _spins: Array = []
var _anchored_check: CheckBox
var _snap_check: CheckBox
var _panel_info: Label
var _toast_time := 0.0
var _syncing := false


func _ready() -> void:
	var root := Control.new()
	root.set_anchors_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(root)

	_water_tint = ColorRect.new()
	_water_tint.color = Color(0.08, 0.28, 0.55, 0.4)
	_water_tint.set_anchors_preset(Control.PRESET_FULL_RECT)
	_water_tint.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_water_tint.visible = false
	root.add_child(_water_tint)

	var cross_wrap := _center(root)
	cross_wrap.add_child(_label("+", 24))

	_info = _label("", 14)
	_info.position = Vector2(12, 10)
	root.add_child(_info)

	_target = _label("", 15)
	_target.set_anchors_preset(Control.PRESET_TOP_WIDE)
	_target.offset_top = 12
	_target.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(_target)

	_help = _label(HELP, 13)
	_help.set_anchors_preset(Control.PRESET_TOP_RIGHT)
	_help.grow_horizontal = Control.GROW_DIRECTION_BEGIN
	_help.offset_left = -12
	_help.offset_right = -12
	_help.offset_top = 40
	_help.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	root.add_child(_help)

	_toast = _label("", 16)
	_toast.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	_toast.offset_top = -130
	_toast.offset_bottom = -104
	_toast.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	root.add_child(_toast)

	var bar_wrap := CenterContainer.new()
	bar_wrap.set_anchors_preset(Control.PRESET_BOTTOM_WIDE)
	bar_wrap.offset_top = -92
	bar_wrap.offset_bottom = -12
	bar_wrap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(bar_wrap)
	var bar := HBoxContainer.new()
	bar.add_theme_constant_override("separation", 6)
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar_wrap.add_child(bar)
	for i in Materials.HOTBAR.size():
		var info := Materials.info(Materials.HOTBAR[i])
		var color: Color = info["color"]
		var style := StyleBoxFlat.new()
		style.bg_color = Color(color.r, color.g, color.b, 0.9)
		style.set_border_width_all(2)
		style.border_color = Color(0, 0, 0, 0.6)
		style.set_corner_radius_all(4)
		var slot := PanelContainer.new()
		slot.custom_minimum_size = Vector2(72, 52)
		slot.mouse_filter = Control.MOUSE_FILTER_IGNORE
		slot.add_theme_stylebox_override("panel", style)
		var l := _label("%d\n%s" % [i + 1, info["name"]], 12)
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		slot.add_child(l)
		bar.add_child(slot)
		_slots.append(style)

	_loading = _center(root)
	_loading.add_child(_label("Generating world…", 28))

	_build_panel(root)


func _label(text: String, font_size: int) -> Label:
	var l := Label.new()
	l.text = text
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.add_theme_font_size_override("font_size", font_size)
	l.add_theme_constant_override("outline_size", 5)
	l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.85))
	return l


func _center(parent: Control) -> CenterContainer:
	var c := CenterContainer.new()
	c.set_anchors_preset(Control.PRESET_FULL_RECT)
	c.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(c)
	return c


func _build_panel(root: Control) -> void:
	_panel_wrap = _center(root)
	_panel_wrap.visible = false
	var panel := PanelContainer.new()
	var style := StyleBoxFlat.new()
	style.bg_color = Color(0.07, 0.09, 0.13, 0.95)
	style.set_corner_radius_all(8)
	style.set_content_margin_all(18)
	panel.add_theme_stylebox_override("panel", style)
	_panel_wrap.add_child(panel)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 10)
	panel.add_child(box)
	box.add_child(_label("Build menu  (Tab or Esc to close)", 20))

	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 12)
	box.add_child(grid)

	grid.add_child(_label("Shape", 14))
	_shape_opt = OptionButton.new()
	for s in Config.SHAPES:
		_shape_opt.add_item(str(s).capitalize())
	_shape_opt.item_selected.connect(func(i: int) -> void: world.player.shape_index = i)
	grid.add_child(_shape_opt)

	grid.add_child(_label("Material", 14))
	_material_opt = OptionButton.new()
	for id in Materials.HOTBAR:
		var info := Materials.info(id)
		_material_opt.add_item("%s  (%s kg/m³)" % [info["name"], str(info["density"])])
	_material_opt.item_selected.connect(func(i: int) -> void: world.player.material_index = i)
	grid.add_child(_material_opt)

	for axis in ["Width (x)", "Height (y)", "Depth (z)"]:
		grid.add_child(_label(axis, 14))
		var spin := SpinBox.new()
		spin.min_value = Config.MIN_EDGE * 100.0
		spin.max_value = Config.MAX_EDGE * 100.0
		spin.step = 0.5
		spin.suffix = "cm"
		spin.custom_minimum_size = Vector2(160, 0)
		spin.value_changed.connect(_on_spin)
		grid.add_child(spin)
		_spins.append(spin)

	_anchored_check = CheckBox.new()
	_anchored_check.text = "Anchored: ignores gravity, like classic voxel blocks"
	_anchored_check.toggled.connect(func(on: bool) -> void: world.player.place_anchored = on)
	box.add_child(_anchored_check)
	_snap_check = CheckBox.new()
	_snap_check.text = "Snap to a grid of the block's own size"
	_snap_check.toggled.connect(func(on: bool) -> void: world.player.snap = on)
	box.add_child(_snap_check)

	_panel_info = _label("", 14)
	box.add_child(_panel_info)

	box.add_child(_label("Presets", 15))
	var presets := GridContainer.new()
	presets.columns = 3
	box.add_child(presets)
	for preset in PRESETS:
		var b := Button.new()
		b.text = preset[0]
		var preset_size: Vector3 = preset[1]
		b.pressed.connect(_apply_preset.bind(preset_size))
		presets.add_child(b)

	box.add_child(_label("Rules: edges 1 cm – 10 m, every face 1 cm² – 10 m².", 13))

	var actions := HBoxContainer.new()
	actions.add_theme_constant_override("separation", 8)
	box.add_child(actions)
	var save := Button.new()
	save.text = "Save (F5)"
	save.pressed.connect(func() -> void: world.save_world())
	actions.add_child(save)
	var load_button := Button.new()
	load_button.text = "Load (F9)"
	load_button.pressed.connect(func() -> void: world.load_world())
	actions.add_child(load_button)
	var fresh := Button.new()
	fresh.text = "New world"
	fresh.pressed.connect(func() -> void: world.new_world())
	actions.add_child(fresh)


func _apply_preset(preset_size: Vector3) -> void:
	world.player.set_size(preset_size, false)
	_sync_from_player()


func is_open() -> bool:
	return _panel_wrap != null and _panel_wrap.visible


func toggle_panel() -> void:
	_panel_wrap.visible = not _panel_wrap.visible
	if _panel_wrap.visible:
		_sync_from_player()
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	else:
		get_viewport().gui_release_focus()
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func toggle_help() -> void:
	_help.visible = not _help.visible


func toast(text: String) -> void:
	_toast.text = text
	_toast_time = 2.5


func _input(event: InputEvent) -> void:
	var key := event as InputEventKey
	if key == null or not key.pressed or key.echo:
		return
	if key.physical_keycode == KEY_TAB or (key.physical_keycode == KEY_ESCAPE and is_open()):
		toggle_panel()
		get_viewport().set_input_as_handled()


func _on_spin(_value: float) -> void:
	if _syncing:
		return
	var s := Vector3(_spins[0].value, _spins[1].value, _spins[2].value) / 100.0
	world.player.set_size(s, false)
	_sync_from_player()


func _sync_from_player() -> void:
	var p = world.player
	_syncing = true
	_shape_opt.select(p.shape_index)
	_material_opt.select(p.material_index)
	for i in 3:
		_spins[i].value = p.size[i] * 100.0
	_anchored_check.button_pressed = p.place_anchored
	_snap_check.button_pressed = p.snap
	_syncing = false


func _process(delta: float) -> void:
	var p = world.player
	if p == null:
		return
	_loading.visible = not p.active
	var pos: Vector3 = p.global_position
	var size: Vector3 = p.size
	var hand := "%s %s · %s · %s · %s · snap %s" % [
		Materials.info(p.current_material())["name"], p.current_shape(), Config.format_size(size),
		Config.format_mass(p.hand_mass()), "anchored" if p.place_anchored else "physics",
		"on" if p.snap else "off"]
	_info.text = "FPS %d   x %.1f  y %.1f  z %.1f   %s\nBlocks %d / %d   Seed %d\nHand: %s" % [
		Engine.get_frames_per_second(), pos.x, pos.y, pos.z,
		"flying" if p.flying else ("swimming" if p.in_water else "walking"),
		world.blocks.size(), Config.MAX_BLOCKS, world.seed_value, hand]
	_target.text = _describe(p.target)
	_water_tint.visible = world.terrain.is_water_at(p.camera.global_position)
	if is_open():
		var face := maxf(size.x * size.y, maxf(size.y * size.z, size.x * size.z))
		_panel_info.text = "Volume %s m³ · mass %s · largest face %s m²" % [
			str(snappedf(Config.volume(p.current_shape(), size), 0.000001)),
			Config.format_mass(p.hand_mass()), str(snappedf(face, 0.0001))]
	for i in _slots.size():
		var style: StyleBoxFlat = _slots[i]
		var selected: bool = i == p.material_index
		style.border_color = Color(1, 1, 1) if selected else Color(0, 0, 0, 0.6)
		style.set_border_width_all(4 if selected else 2)
	if _toast_time > 0.0:
		_toast_time -= delta
		_toast.modulate.a = clampf(_toast_time, 0.0, 1.0)


func _describe(t: Dictionary) -> String:
	if t.is_empty():
		return ""
	var col = t.get("collider")
	if not is_instance_valid(col):
		return ""
	if col is Block:
		return col.describe()
	if col is Chunk:
		var n: Vector3 = t["normal"]
		var q: Vector3 = t["position"] - n * 0.02
		var v: int = world.terrain.get_voxel(floori(q.x), floori(q.y), floori(q.z))
		if v > 0:
			return "%s voxel · 1 m × 1 m × 1 m" % V.NAMES[v]
	return ""
