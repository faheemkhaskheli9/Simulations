extends RefCounted
## Newtonian point masses in astronomical units, years, and solar masses.

const G := 4.0 * PI * PI
const SOFTENING_AU := 0.00001

enum Scenario { EARTH_MOON, BINARY_STAR }


class Body:
	var body_name: String
	var mass: float
	var position: Vector2
	var velocity: Vector2

	func _init(label: String, solar_masses: float, xy: Vector2, v: Vector2) -> void:
		body_name = label
		mass = solar_masses
		position = xy
		velocity = v


var bodies: Array[Body] = []
var gravity_scale := 1.0
var elapsed_years := 0.0
var step_years := 0.0002
var years_per_second := 0.02


func reset(scenario: Scenario) -> void:
	elapsed_years = 0.0
	match scenario:
		Scenario.EARTH_MOON:
			step_years = 0.0002
			years_per_second = 0.02
			var earth_mass := 3.0e-6
			var moon_distance := 0.00257
			var moon_speed := sqrt(G * earth_mass / moon_distance)
			bodies = [
				Body.new("Earth", earth_mass, Vector2.ZERO, Vector2.ZERO),
				Body.new("Moon", 3.7e-8, Vector2(moon_distance, 0.0), Vector2(0.0, moon_speed)),
			]
		Scenario.BINARY_STAR:
			step_years = 0.002
			years_per_second = 1.0
			var mass_a := 1.0
			var mass_b := 0.8
			var total_mass := mass_a + mass_b
			var star_speed := sqrt(G * total_mass)
			var planet_distance := 4.0
			var planet_speed := sqrt(G * total_mass / planet_distance)
			bodies = [
				Body.new("Star A", mass_a, Vector2(-mass_b / total_mass, 0.0),
					Vector2(0.0, -star_speed * mass_b / total_mass)),
				Body.new("Star B", mass_b, Vector2(mass_a / total_mass, 0.0),
					Vector2(0.0, star_speed * mass_a / total_mass)),
				Body.new("Planet", 3.0e-6, Vector2(planet_distance, 0.0), Vector2(0.0, planet_speed)),
			]
	var momentum := Vector2.ZERO
	var mass := 0.0
	for body in bodies:
		momentum += body.mass * body.velocity
		mass += body.mass
	for body in bodies:
		body.velocity -= momentum / mass


func step() -> void:
	# Kick–drift–kick leapfrog keeps orbital energy bounded over repeated orbits.
	var half_step := step_years * 0.5
	var accelerations := _accelerations()
	for i in bodies.size():
		var body := bodies[i]
		body.velocity += accelerations[i] * half_step
		body.position += body.velocity * step_years
	accelerations = _accelerations()
	for i in bodies.size():
		bodies[i].velocity += accelerations[i] * half_step
	elapsed_years += step_years


func _accelerations() -> PackedVector2Array:
	var accelerations := PackedVector2Array()
	accelerations.resize(bodies.size())
	for i in bodies.size():
		var a := bodies[i]
		for j in range(i + 1, bodies.size()):
			var b := bodies[j]
			var offset := b.position - a.position
			var r_squared := offset.length_squared() + SOFTENING_AU * SOFTENING_AU
			var acceleration := offset * (G * gravity_scale / (r_squared * sqrt(r_squared)))
			accelerations[i] += acceleration * b.mass
			accelerations[j] -= acceleration * a.mass
	return accelerations
