# Blockworld

An open-world block sandbox made with **Godot 4.4+**. Like a voxel builder, but the
blocks you place come in **any size**, **five shapes** and **many materials**, and each
one is a real rigid body with its own physics.

## Run

1. Install [Godot 4.4 or newer](https://godotengine.org/download) (standard build, no .NET needed).
2. Open Godot → **Import** → select `blockworld/project.godot` → **Run** (F5).

Command line: `godot --path blockworld`

## Blocks

| Rule | Value |
|---|---|
| Smallest | 1 cm edge (1 cm² face) |
| Largest face | 10 m² (biggest cube ≈ 3.16 m, longest plank 10 m × 1 m) |
| Shapes | box, sphere, cylinder, wedge (ramp), cone; any width × height × depth |

Oversized blocks are scaled down uniformly until they fit the rules.

| Material | Density (kg/m³) | Behaviour |
|---|---|---|
| Stone | 2600 | heavy, grippy |
| Wood | 600 | floats |
| Ice | 917 | almost frictionless, floats, cracks on hard impact |
| Rubber | 1100 | very bouncy |
| Steel | 7850 | sinks fast |
| Glass | 2500 | shatters into smaller pieces on impact |
| Sand | 1600 | crumbles when it lands hard |
| Foam | 30 | air drag makes it drift down slowly |
| Balloon | 0.4 | lighter than air, rises |

Physics: mass = density × shape volume; air and water buoyancy (Archimedes) and quadratic
drag, so small and light blocks fall slower; friction and bounce per material; fracture
splits a block into 8 half-size pieces (never below 1 cm). Anchored blocks ignore gravity,
like classic voxel blocks.

## World

Endless procedural terrain of 1 m voxels (grass, dirt, stone, sand, gravel, snow, water),
streamed in 16 m chunks around you, decorated with trees, boulders, pebbles and flowers
made of free blocks (down to 1 cm stems). Dig the terrain; holes below sea level flood.
The world autosaves every minute and on exit.

## Controls

| Key | Action |
|---|---|
| WASD, Space, Shift | move, jump, sprint |
| Space twice / V | toggle flying (Space up, Ctrl down) |
| Left / right click | break / place |
| Middle click | copy the aimed block's shape, material and size |
| 1–9, mouse wheel | material |
| C (Shift+C) | next (previous) shape |
| R | rotate placement 90° |
| [ / ] | halve / double size |
| Tab | build menu: exact size in cm, presets, save, load, new world |
| P | new blocks anchored / physics |
| G | grid snap on / off |
| F | kick the aimed block |
| Q | throw a block |
| X | split the aimed block into 8 |
| T | anchor / release the aimed block |
| F5 / F9 | save / load |
| H | hide help · Esc releases the mouse |

## Layout

```
project.godot, main.tscn      project and main scene (everything else is built in code)
scripts/world.gd              world setup, block physics (buoyancy, drag, fracture), streaming, saves
scripts/terrain.gd            noise terrain, chunk loading, voxel edits, decorations
scripts/chunk.gd              voxel storage, mesh and collider of one chunk
scripts/block.gd              a free block (RigidBody3D)
scripts/player.gd             first-person controller and block tools
scripts/hud.gd                interface and build menu
scripts/config.gd             size rules and constants
scripts/materials.gd          material properties
scripts/shapes.gd             meshes and collision shapes
scripts/voxels.gd             voxel types
tests/test_rules.gd           size-rule tests
```

Tests: `godot --headless --path blockworld --script res://tests/test_rules.gd`
