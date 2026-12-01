extends RefCounted
## Terrain voxels: 1 m cubes on the world grid, stored in 16 × 64 × 16 chunks.

const CHUNK := 16
const HEIGHT := 64
const SEA := 20

const AIR := 0
const GRASS := 1
const DIRT := 2
const STONE := 3
const SAND := 4
const WATER := 5
const SNOW := 6
const BEDROCK := 7
const GRAVEL := 8

const NAMES := ["Air", "Grass", "Dirt", "Stone", "Sand", "Water", "Snow", "Bedrock", "Gravel"]
const TOP := [
	Color(0, 0, 0), Color(0.36, 0.62, 0.27), Color(0.47, 0.36, 0.24), Color(0.5, 0.5, 0.52),
	Color(0.86, 0.8, 0.58), Color(0.2, 0.42, 0.75), Color(0.95, 0.96, 0.98), Color(0.2, 0.2, 0.22),
	Color(0.55, 0.53, 0.5),
]
const SIDE := [
	Color(0, 0, 0), Color(0.47, 0.36, 0.24), Color(0.47, 0.36, 0.24), Color(0.47, 0.47, 0.5),
	Color(0.83, 0.76, 0.55), Color(0.2, 0.42, 0.75), Color(0.8, 0.8, 0.83), Color(0.2, 0.2, 0.22),
	Color(0.52, 0.5, 0.48),
]
## Material copied when the player picks a voxel with the middle mouse button.
const PICK_MATERIAL := ["stone", "stone", "stone", "stone", "sand", "stone", "ice", "steel", "stone"]


static func is_solid(v: int) -> bool:
	return v > 0 and v != WATER
