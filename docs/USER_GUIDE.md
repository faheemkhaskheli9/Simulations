# User Guide

A complete, illustrated guide to **Simulations**, an interactive sandbox of the natural
world: atoms, cells, ecosystems, weather, climate, planets, stars and galaxies.

> Looking for every parameter, scenario and statistic of every simulation? See the
> generated [Simulation Reference](REFERENCE.md).

## Contents

1. [Getting started](#1-getting-started)
2. [A tour of the screen](#2-a-tour-of-the-screen)
3. [Running and controlling time](#3-running-and-controlling-time)
4. [The six tools](#4-the-six-tools)
5. [Parameters, statistics and the chart](#5-parameters-statistics-and-the-chart)
6. [Undo, save, load, share and export](#6-undo-save-load-share-and-export)
7. [Lessons and challenges](#7-lessons-and-challenges)
8. [Model & assumptions](#8-model--assumptions)
9. [Teacher mode](#9-teacher-mode)
10. [Phones and tablets](#10-phones-and-tablets)
11. [The simulations, one by one](#11-the-simulations-one-by-one)
12. [The 3D world](#12-the-3d-world)
13. [The Simulation Arcade](#13-the-simulation-arcade)
14. [Keyboard shortcuts](#14-keyboard-shortcuts)
15. [Troubleshooting](#15-troubleshooting)
16. [Glossary](#16-glossary)

---

## 1. Getting started

**Online.** When GitHub Pages is enabled for the repository (*Settings → Pages → Source:
GitHub Actions*), every push to `main` publishes the app automatically. Open the site and
it starts running immediately.

**On your computer.** You only need [Node.js](https://nodejs.org) 18 or newer; there is
nothing to install.

```bash
git clone https://github.com/faheemkhaskheli9/Simulations.git
cd Simulations
npm start              # then open http://localhost:8080
```

Use `node server.js 3000` to choose another port. Opening `index.html` directly from disk
does **not** work, because browsers block JavaScript modules on `file://` pages.

**Install it / use it offline.** The app is a Progressive Web App. In Chrome or Edge,
choose *Install* in the address bar (on phones: *Add to Home screen*). After one visit it
also works without a network connection.

**Your first minute.**

![The welcome screen with a live thumbnail of every simulation](images/welcome.jpg)

1. On your first visit the **welcome screen** shows every simulation with a live
   thumbnail. Click one to open it, or press **🎓 Start a guided lesson**. Untick *Show
   this screen at startup* to skip it next time; **⌂ Home** in the top bar brings it back.
2. To switch later, use the drop-downs at the top: the first picks a simulation, the
   second a scenario (e.g. *Solar System*). The scenario starts running.
3. Click something with the **Inspect** tool to see what it is, then try changing a
   number in the Inspector.
4. Press **🎓 Learn** for a guided lesson.
5. Press **🌍 World** to fly through all the simulations in one 3D world, from colliding
   galaxies down to a single atom (see [The 3D world](#12-the-3d-world)).
6. Press **🎮 Arcade** to walk through a game hall and play any simulation from its booth
   (see [The Simulation Arcade](#13-the-simulation-arcade)).

---

## 2. A tour of the screen

![The main screen with its seven areas numbered](images/interface.jpg)

| # | Area | What it is for |
|---|---|---|
| 1 | **Top bar** | Choose the simulation and scenario, open lessons, play/pause/step/reset, undo/redo, save/load/share/export, overall speed, simulated clock and frame time |
| 2 | **Tools** | The six ways to interact with the world, plus tool options (object to add, brush size, strength) |
| 3 | **Parameters** | Global settings of the physics, changeable while it runs (gravity strength, CO₂, temperature, mutation rate…) |
| 4 | **World** | The simulation itself. Scroll to zoom, right-drag to pan |
| 5 | **Chart** | Live time series of the simulation's key numbers |
| 6 | **Inspector** | Properties of the selected object; most can be edited |
| 7 | **Statistics** | Live measurements of the whole world |

Above the tools, the left panel shows a short description of the simulation and the
**ⓘ Model & assumptions** link (see [§8](#8-model--assumptions)). When a lesson is
running, its card appears at the top of the right panel.

---

## 3. Running and controlling time

![The top bar](images/topbar.jpg)

| Control | What it does |
|---|---|
| **⌂ Home** | Open the welcome screen: every simulation with a live thumbnail, and the lessons |
| **Simulation** drop-down | Switch between the ten simulations, grouped by field (Space, Matter, Classical, Earth, Life) |
| **Scenario** drop-down | Load a ready-made setup, such as *Solar System* or *Thunderstorm* |
| **▶ Play / ❚❚ Pause** | Start or stop time (`Space`) |
| **Step** | Advance a single frame while paused (`.`) |
| **Reset** | Reload the current scenario from scratch |
| **Fit view** | Zoom and centre so the whole world is visible (`f`) |
| **Speed** | Overall time multiplier from ⅛× to 8×, applied on top of each simulation's own speed parameter |
| Clock (right) | Simulated time in the simulation's own unit: years, million years, seconds, days, or the time of day |
| ms/frame | How long the physics takes per frame (lower is faster) |

Every simulation also has its own speed parameter (e.g. *Time speed (yr/s)* or *Steps per
frame*) in the Parameters panel. Use it for big changes, and the top-bar multiplier for
quick ones. You can use every tool while paused.

---

## 4. The six tools

The same six tools work in every simulation. What exactly "add" or "energy" means depends
on the world you are in; the [Reference](REFERENCE.md) lists it for each one.

| Tool | Key | In one line |
|---|---|---|
| Inspect | `1` | Select an object, read and edit its properties |
| Move | `2` | Drag an object somewhere else |
| Add | `3` | Put new objects into the world |
| Remove | `4` | Delete objects (click or drag) |
| Force | `5` | Push an object or region by dragging an arrow |
| Energy | `6` | Pump energy into (or out of) a region |

### Inspect

![Inspecting Earth in the Solar System](images/tool-inspect.jpg)

Click any object. A dashed ring marks the selection, and the **Inspector** shows its
properties. White boxes are editable: type a value and press `Enter` (or click away).
Grey values are read-only measurements, such as Earth's orbital *period* and
*eccentricity* above. Buttons in the inspector run actions, such as *Break all bonds*,
*Clone this animal* or *Force a decay now*. **Remove object** (or `Del`) deletes the
selection, and `Esc` clears it.

With Inspect active, dragging on empty space pans the view.

### Move

![Dragging a ball of Newton's cradle](images/tool-move.jpg)

Press on an object and drag it. Rods and springs attached to it follow; in the cradle
above, the rod stretches to the new position. Moved objects keep their other properties.

### Add

![Adding planets around a lone star](images/tool-add.jpg)

Choose what to create in **Object to add**, then click in the world. Some kinds add a
group or use the **Brush size**: a dust cloud, a herd of animals, a crowd of people, ten
molecules, a patch of plants. In *Gravity & Orbits*, new bodies start on a circular
orbit around the nearest strong attractor, so the planets above were launched simply by
clicking at different distances from the star.

### Remove

![Clearing a stripe of molecules with the Remove brush](images/tool-remove.jpg)

Click to delete the object under the cursor, or drag to delete everything along the
path. The circle shows the brush. In the screenshot, a diagonal stripe of molecules has
been cleared outside a cell. Some worlds remove something else where there is nothing to
delete: in *Weather*, clicking near the ground erodes terrain and higher up dries the air;
in *Ecosystem*, empty ground loses its plants; in *Climate*, painted surfaces revert to
ocean.

### Force

![Aiming a push at the cue ball](images/tool-force.jpg)

Press on an object, drag in the direction you want to push, and release. The yellow arrow
previews the push, and longer arrows push harder. Starting on empty space pushes
everything nearby (a gust of wind in *Weather*, a current of molecules in *Cell*, a crowd
in *Epidemic*).

### Energy

![Heating a salt crystal until it falls apart](images/tool-energy.jpg)

Hold the mouse button: energy flows into everything inside the brush circle for as long
as you hold. Hold **Shift**, or tick **Invert**, to take energy out instead. **Strength**
sets the rate. Its meaning depends on the world, and the label under the tool says which:

| Simulation | Energy adds… | Shift / Invert… |
|---|---|---|
| Gravity & Orbits | speed (heat) | slows bodies |
| Stellar Life Cycles | matter (accretion) / compresses gas | strips mass |
| Atomic Structure | light (excites electrons) | stimulated emission |
| Atoms & Molecules | heat | cools |
| Chemical Reactions | heat | cools |
| Thermodynamics | heat | cools |
| Fluid Dynamics | dye | removes dye |
| Mechanics Lab | shaking | braking |
| Waves & Optics | a splash | calms the waves |
| Electricity & Magnetism | speeds up free charges | slows them down |
| Weather & Atmosphere | heat to the air | cools the air |
| Global Climate | heat to latitudes | cools them |
| Cell Biology | ATP | poison (drains ATP) |
| Ecosystem & Evolution | food / fertiliser | drought / starvation |
| Natural Selection | more births | culls |
| Neurons & Action Potentials | depolarises (can fire a spike) | hyperpolarises |
| Epidemic Spread | vaccination | infection |

In the screenshot, the salt crystal (sodium and chloride ions) is held inside the brush
and heated to about 940 K, and the lattice starts to break up.

---

## 5. Parameters, statistics and the chart

**Parameters** (left panel) change the rules of the world while it runs: drag a slider,
tick a box or pick from a list. The value is shown on the right of each slider. Sliders
marked *log scale* in the Reference cover several orders of magnitude, so small movements
at the left end make fine changes. Loading a scenario resets the parameters to that
scenario's values.

**Statistics** (right panel) are live measurements of the whole world, updated four times
a second: total energy, temperature, populations, cloud cover, membrane voltage, the
element and isotope, and so on.

**The chart** under the world plots two to four key statistics over time. Each line is
scaled to its own range so that different units fit together. The legend above shows each
series' current value and, in brackets, the lowest and highest value on screen. The
footer gives the span of simulated time shown (up to the last 100 seconds of running
time, stretched across the full width from the start). The chart pauses with the
simulation. Use **Export CSV** to keep the full history.

---

## 6. Undo, save, load, share and export

![Copying a share link](images/share.jpg)

| Button | Shortcut | What it does |
|---|---|---|
| ↶ **Undo** / ↷ **Redo** | `Ctrl+Z` / `Ctrl+Shift+Z` (or `Ctrl+Y`) | Step back or forward through your last 40 interventions: tool uses, inspector edits, deletions |
| **Save** | `Ctrl+S` | Download the whole world (every object, every parameter, the clock and the random-number state) as a `.json` file |
| **Load** | | Open a saved file. It switches to the right simulation automatically and continues exactly where it was saved |
| **Share link** | | Copy a link to the current simulation, scenario and any parameters you changed |
| **Export CSV** | | Download every statistic recorded while the simulation ran, one row per quarter second, for a spreadsheet or analysis |

**Links** look like `#weather/sunny?sun=1.6&wind=6` and you can edit them by hand. The
part after `#` is the simulation and scenario; after `?` come parameters, using the *link
keys* listed in the [Reference](REFERENCE.md). Scenarios are reproducible, so a link
recreates the same starting world. A **saved file** captures everything, including what
you added or changed by hand.

---

## 7. Lessons and challenges

![The Learn catalogue](images/learn-dialog.jpg)

Press **🎓 Learn** in the top bar. **Lessons** walk you through one idea in a few steps;
**challenges** set a goal and a rule and leave the method to you.

![A lesson in progress](images/lesson-card.jpg)

The lesson card sits at the top of the right panel. It shows the current step, an
optional **Hint**, and moves on by itself as soon as you have done what it asks (steps
that only explain something wait for **Next**). In a challenge, breaking the rule ends
the attempt and offers **Try again**. Switching to another simulation, or pressing
**Exit**, ends the lesson. Completed lessons get a ✓ in the catalogue (remembered in
this browser only).

| Lessons | Challenges |
|---|---|
| The greenhouse effect (Climate) | Stop the outbreak (Epidemic) |
| Flattening the curve (Epidemic) | Escape Snowball Earth (Climate) |
| Light from atoms (Atomic Structure) | Transmute carbon (Atomic Structure) |
| Where does the energy go? (Mechanics) | Launch a planet (Gravity) |
| Osmosis (Cell Biology) | Balance an ecosystem (Ecosystem) |
| Who keeps whom in check? (Ecosystem) | Make a thunderstorm (Weather) |
| Why planets orbit (Gravity) | Build molecules (Atoms & Molecules) |
| The lives of stars (Stellar Life Cycles) | |
| Solid, liquid, gas (Atoms & Molecules) | |
| How clouds form (Weather) | |

Link straight to any lesson with `#learn/<id>`, e.g. `#learn/greenhouse`; the
[Reference](REFERENCE.md#lessons-and-challenges) lists every id.

---

## 8. Model & assumptions

![The model notes for Cell Biology](images/model-dialog.jpg)

Every simulation is a simplified model of reality. **ⓘ Model & assumptions** (under the
description in the left panel) explains the model: a summary, the **equations** it
solves, what it **simplifies or leaves out**, and **further reading**. Read it before
drawing conclusions from a simulation. The same notes appear in the
[Reference](REFERENCE.md).

---

## 9. Teacher mode

![Parameters panel with CO₂ locked at 560 ppm](images/teacher-mode.jpg)

Add `lock=` to a link to freeze parameters for learners:

- `#climate/preindustrial?co2=560&lock=co2` locks CO₂ at 560 ppm.
- `lock=co2,solar` locks several parameters; `lock=all` locks every parameter.

Locked sliders are greyed out with a 🔒 and keep the link's value even when the scenario
changes. Tools, the inspector and the other parameters still work, so students can
experiment within the setup you chose.

---

## 10. Phones and tablets

<img src="images/mobile.jpg" alt="The app on a phone" width="300" align="right" />

On narrow screens the layout stacks: top bar, then the world, then the inspector and
statistics, then the tools and parameters (scroll down).

- Tap to use the current tool; drag with one finger for Move, Remove, Force and Energy.
- **Pinch** with two fingers to zoom and drag with two fingers to pan.
- There is no Shift key on touch screens, so tick **Invert** to remove energy.

<br clear="right" />

---

## 11. The simulations, one by one

Each section shows the simulation, what its scenarios demonstrate, and experiments to
try. Every parameter, addable object and statistic is listed in the
[Reference](REFERENCE.md).

### Gravity & Orbits · Space

![Two galaxies merging, with tidal tails](images/sim-gravity.jpg)

Newtonian gravity for planets, moons, stars, black holes and galaxies, in astronomical
units (AU, years, solar masses). Massive bodies attract each other and merge when they
collide; galaxy and asteroid "stars" are light test particles. Large systems use a
Barnes–Hut tree. Tick *3D physics* to let bodies leave the plane: orbits can tilt, and
the inspector shows *z*, *vz* and the orbit's inclination. The 2D view looks straight
down on the system; the [3D world](#12-the-3d-world) shows the height.

**Scenarios:** Solar System, Earth & Moon, binary star with a circumbinary planet,
three-body figure-eight, spiral galaxy, galaxy collision, star cluster, inclined orbits
(3D), galaxy collision in 3D, lone star, empty space.

**Try this**
- In the *Solar System*, inspect Earth: its period is 1 year. Multiply Jupiter's mass by
  100 and watch the asteroid belt scatter.
- *Lone star*: use Add to launch planets at different distances. Inner planets orbit
  faster (Kepler's third law).
- *Figure-eight*: nudge one star with Force. The dance falls apart (chaos).
- *Spiral galaxy*: set *Dark-matter halo speed* to 0 and the outer stars drift away, which
  is why astronomers proposed dark matter.
- *Galaxy collision*: the cores merge and the stars are flung into tidal tails.
- *Inclined orbits (3D)*: planets tilted 0°, 15°, 30°, 90° (polar) and 150°
  (retrograde). Inspect one: its inclination stays put while it orbits.
- *Galaxy collision in 3D*: two tilted disks meet; open it in the 3D world to see the
  tails rise above and below the plane.

### Stellar Life Cycles · Space

![A young star cluster with its Hertzsprung–Russell diagram](images/sim-stars.jpg)

Stars are born from nebulae, burn on the main sequence, swell into giants and end as
white dwarfs, neutron stars or black holes, depending on their mass. Supernova shock waves
can trigger new star formation. The **HR diagram** (bottom right) plots every star's
luminosity against its temperature, with the selected star shown in white.

**Scenarios:** stellar nursery, young open cluster, mass sequence (0.5 → 40 M☉), old
globular cluster, empty region.

**Try this**
- *Mass sequence*: speed time up. The heaviest stars die first, in supernovae.
- Inspect a star and change its **Initial mass** or **Age** to jump through its life.
- Hold Energy on a nebula to compress it and set off a burst of star formation.

### Atomic Structure · Matter

![Hydrogen emitting photons, with its emission spectrum](images/sim-atom.jpg)

Build atoms from protons, neutrons and electrons. Light excites electrons; as they fall
back they emit photons at the element's characteristic wavelengths, which fill the
**emission spectrum** strip. Unstable nuclei decay by alpha or beta emission.

**Scenarios:** hydrogen, helium, carbon-12, carbon-14, neon, iron-56, uranium-238.

**Try this**
- *Hydrogen*: hold the Energy tool on the atom. Ultraviolet Lyman lines and visible Balmer
  lines (656 nm red, 486 nm blue-green…) appear in the spectrum.
- Set *Photon energy* to its maximum (ionising UV) to knock electrons off; the ion then
  recaptures electrons and glows.
- Add **protons** to change the element and **neutrons** to make isotopes. Carbon-14 is
  radioactive and decays to nitrogen-14.
- *Uranium-238*: follow the alpha-decay chain in the *Decay history* statistic.
- Inspect the nucleus: iron-56 has the highest binding energy per nucleon.

### Atoms & Molecules · Matter

![Hydrogen and oxygen forming water molecules](images/sim-atoms.jpg)

Molecular dynamics: atoms attract and repel (Lennard-Jones forces), ions feel electric
forces, and atoms with free bonds join into molecules. Temperature, pressure and the
molecules present are measured live.

**Scenarios:** argon gas, argon condensing, salt crystal, hydrogen + oxygen → water,
carbon + hydrogen soup, noble-gas mixture with gravity, molecule kit, and two in 3D:
argon crystal in 3D and hydrogen + oxygen → water in 3D.

**3D physics.** Tick *3D physics* to give the atoms depth: they move in a closed box
16σ deep, and the temperature counts all three directions. In 2D the atoms near the
front are drawn brighter; in the 3D world you can turn the box round. The tools act
through the depth: *Add* puts atoms on the box's middle plane, *Inspect* and *Move* take
the atom nearest the front, and *Energy* heats a column through the box. Untick it to
flatten everything back onto the plane.

**Try this**
- *Argon condensing*: droplets form at 60 K. Raise *Target temperature* to boil them.
- *Salt crystal*: heat it with the Energy tool to melt the lattice.
- *Hydrogen + oxygen*: watch the *Molecules* statistic fill with H₂ and H₂O.
- *Molecule kit*: drag hydrogens next to C, N and O with Move to build CH₄, NH₃ and H₂O.
- Inspect an atom and change its **Element** to transmute it.
- Turn on *Gravity* to see a gas settle into an atmosphere, densest at the bottom.
- *Argon crystal in 3D*: 500 atoms in a face-centred cubic lattice at 40 K hold their
  places. Raise *Target temperature* past about 80 K (real argon melts at 84 K) and the
  crystal melts into a droplet.

### Chemical Reactions · Matter

![Molecules reacting faster near catalyst plates, with the energy diagram](images/sim-reactions.jpg)

Collision theory with molecules you can watch: they fly and collide as hard discs, and a
collision between the right partners turns into a reaction only if it is hard enough:
its energy along the line of centres must beat the **activation energy Eₐ**. The products
leave with the collision energy plus the **reaction heat**, so exothermic reactions heat
the gas and endothermic ones cool it. Momentum and energy are conserved in every collision.
The panel on the right shows the energy along the reaction (with and without the catalyst)
and a histogram of recent collision energies: only the orange bars, beyond Eₐ, can react.

**Scenarios:** reversible reaction reaching equilibrium, rate vs. temperature, a catalyst
lowers the barrier, exothermic thermal runaway (insulated), endothermic cooling, and
Le Chatelier.

**Try this**
- *Rate vs. temperature*: raise *Wall temperature* from 300 K to 600 K and watch the
  *Forward reactions* rate jump (Arrhenius: rate ∝ e^(−Eₐ/RT)).
- *A catalyst*: untick *Catalyst plates* and compare; with them, collisions next to the
  grey plates react far more often.
- *Le Chatelier*: let it settle, then use **Add** with *Puff of 20 reactant molecules* a
  few times: more AB forms until *Q* returns to the same value.
- *Thermal runaway*: the box is insulated, so each reaction heats the gas and speeds up the
  next ones. Tick *Walls hold the temperature* to tame it.
- Lower the *Steric factor* to make only well-aimed collisions count.

### Thermodynamics · Matter

![A heat engine: a crank-driven piston, its PV loop and the speed distribution](images/sim-thermo.jpg)

A gas of argon atoms in a cylinder. The piston is either free and pressed down by a load,
driven by a crank (a heat engine), or a fixed lid. The floor is a heat reservoir or
insulated, and a dividing wall can separate two gases. Pressure is measured from the
atoms' impulses on the walls and compared with the ideal-gas law *P·A = N·k·T*; heat,
work and entropy are counted, the PV diagram is traced live, and the speed histogram is
drawn against the Maxwell–Boltzmann curve. Atoms are coloured by speed.

**Scenarios:** Boyle's law, Charles's law, adiabatic compression, heat engine, heat flow
from hot to cold, and free expansion.

**Try this**
- *Boyle's law*: double the *Load on the piston*; the area halves at constant temperature.
- *Charles's law*: raise *Reservoir temperature*; the gas expands at constant pressure.
- *Adiabatic*: the floor is insulated, so adding load heats the gas (no heat flows in).
- *Heat engine*: the floor is hot while the gas expands and cold while it is compressed.
  Compare *Engine efficiency* with the *Carnot limit*; slow the cycle with *Cycle period*
  and the efficiency climbs.
- *Free expansion*: the gas starts in the left half and fills the box; *Entropy change*
  rises to about N·k·ln 2 and never comes back.

### Fluid Dynamics · Matter

![Vortices shed alternately behind a cylinder](images/sim-fluids.jpg)

Air or water flowing in two dimensions, computed with the lattice Boltzmann method on a
160 × 64 grid. The **Reynolds number** Re = U·L/ν (speed × size / viscosity) decides what
happens: smooth, steady flow at low Re; a wake that sheds vortices alternately at higher
Re. Drag and lift on the obstacle are measured from the momentum it exchanges with the
fluid; the Strouhal number gives the shedding frequency. Choose what to show: vorticity,
speed, pressure or dye.

![Flow speed around a wing at 10° angle of attack](images/fluids-airfoil.jpg)

**Scenarios:** Kármán vortex street, steady wake at low Re, wing at 10°, pipe flow
(Poiseuille), backward-facing step, lid-driven cavity, and an empty wind tunnel.

**Try this**
- *Kármán vortex street*: raise *Viscosity* until the shedding stops (Re below about 47).
- *Wing*: switch *Show* to *Pressure*: low pressure above the wing, high below = lift.
- *Pipe flow*: the white line is the measured velocity profile, the dashed one the
  parabola of theory.
- Use **Add** to paint walls or drop cylinders, **Remove** to erase them, **Force** to push
  the fluid and **Energy** to inject dye.
- Keep the *Mach number* below 0.3: faster flows break the model's assumptions.

### Mechanics Lab · Classical

![A heavy ball resting on a rope bridge](images/sim-mechanics.jpg)

Balls, anchors, rigid rods and springs under gravity, in metres, seconds and kilograms.
Collisions conserve momentum; the statistics track kinetic, potential and total energy.

**Scenarios:** Newton's cradle, double pendulum, projectiles, mass–spring oscillators,
rope bridge, billiards break, empty lab.

**Try this**
- *Newton's cradle*: momentum passes through the row. Halve one ball's mass in the
  Inspector and see what changes.
- *Double pendulum*: give it a tiny nudge with Force; small differences grow fast (chaos).
- Set a ball's **Restitution** to 0 (clay) or 1 (a perfect bounce) and watch total energy.
- Add *Ball on a spring to nearest* or a *Rope* and build your own contraption.

### Waves & Optics · Classical

![Plane waves passing two slits and interfering, with the fringes on the screen](images/sim-waves.jpg)

A ripple tank for light, sound or water waves. Waves spread from the sources, reflect off
walls, slow down in glass (by its **refractive index** n) and are absorbed at the dimmed
border. On the right, the **screen** shows how bright each point at the far side is,
averaged over time; switch *Show* to *Intensity* to see the brightness everywhere.
Crests are red, troughs blue.

![A convex lens focusing a plane wave](images/waves-lens.jpg)

**Scenarios:** Young's double slit, single slit, two sources, refraction into a glass
slab, a convex lens, a parabolic mirror, and the Doppler effect.

**Try this**
- *Double slit*: change *Slit separation*; the fringes on the screen move closer as the
  slits move apart (spacing ≈ λL/d). Change *Wavelength* and they move too.
- *Single slit*: make the slit narrower than the wavelength and the wave spreads out in
  every direction.
- *Refraction*: raise *Refractive index* and the waves inside the slab shorten and bend more.
- *Lens*: set n = 1 and the lens disappears; raise it and the focus moves closer.
- *Doppler*: push *Moving source speed* past 1 and the waves pile up into a Mach cone,
  the shape of a sonic boom.
- Use **Add** to paint walls or glass and place new sources; **Energy** makes a splash.

### Electricity & Magnetism · Classical

![Field lines and equipotentials of a dipole](images/sim-electro.jpg)

Charges, fields and forces in a plane. Fixed and free point charges make electric fields,
drawn as **field lines** (from + to −), coloured **equipotentials** (red = high, blue =
low, with contour lines) or arrows. Free charges move under the Lorentz force
q(**E** + **v** × **B**); the *Magnetic field* slider points B out of (or into) the page,
shown as dots (or crosses). Wires carry current through the page (⊙ out, ⊗ in) and their
magnetic fields push and pull on each other.

![Ions of three masses curving in a magnetic field onto a detector](images/electro-spectrometer.jpg)

**Scenarios:** dipole, two like charges, capacitor and electron beam, charges circling in a
magnetic field, mass spectrometer, wires, and a crowd of free charges.

**Try this**
- *Dipole*: drag a charge with Move and watch the field lines follow; Inspect it and change
  its charge to make both positive.
- *Capacitor*: raise *Beam speed* and the electrons are bent less.
- *Charges circling*: double *B* and every circle halves (r = mv/qB); the negative charge
  circles the other way.
- *Mass spectrometer*: heavier ions land farther along the detector; the statistics compare
  each landing spot with the prediction.
- *Wires*: Inspect a wire and reverse its current to turn attraction into repulsion.

### Weather & Atmosphere · Earth

![A thunderstorm towering to the top of the troposphere](images/sim-weather.jpg)

A slice of sky 32 km wide and 16 km tall. Sunlight warms the ground, warm air rises and
cools, water vapour condenses into clouds (releasing heat) and falls as rain or snow.
Mountains, lakes and the day–night cycle shape the weather.

**Scenarios:** sunny day over land, coastline sea breeze, orographic rain over a mountain,
thunderstorm, clear night.

**Try this**
- *Sunny day*: cumulus clouds pop up around midday.
- *Sea breeze*: the land heats faster than the sea, so the wind blows inland.
- *Mountain*: moist wind forced up the slope rains on the windward side.
- *Thunderstorm*: the cloud rises until the tropopause stops it and spreads into an anvil.
- Add moist air or lakes, raise mountains, or heat a bubble of air near the ground.
- Switch *Display* to temperature anomaly, humidity or wind speed.

### Global Climate · Earth

![An ice-age Earth with a latitude band selected](images/sim-climate.jpg)

An energy-balance model of the whole planet, by latitude: sunlight with seasons and axial
tilt, CO₂ greenhouse forcing, ice that reflects sunlight, and heat carried toward the
poles. The globe shows temperature on its left half and the surface (ocean, land, ice) on
its right; the graph shows temperature from pole to pole. About 3 °C of warming per
doubling of CO₂.

**Scenarios:** pre-industrial, today, doubled CO₂, ice age, Snowball Earth, hothouse, no
axial tilt.

**Try this**
- Raise **CO₂** from 280 to 560 ppm and wait for the new equilibrium (about 3 °C warmer).
- *Snowball Earth*: set the Sun back to 1361 W/m² and the planet *stays* frozen, because
  the ice reflects the sunlight (hysteresis). How much CO₂ does it take to thaw?
- Set the **axial tilt** to 0° or 90° and see the seasons change.
- Use Add to paint ice sheets, deserts or forests on latitude bands.

### Cell Biology · Life

![A respiring cell with mitochondria and membrane proteins](images/sim-cell.jpg)

Inside a living cell: molecules diffuse; gases cross the membrane freely, while ions and
sugar need channels and transporters (the coloured blocks on the membrane). Mitochondria
burn glucose with oxygen to make ATP, which powers the Na⁺/K⁺ pumps that create the
membrane voltage. Water follows dissolved particles (osmosis).

**Scenarios:** cellular respiration, diffusion, resting membrane potential, cell in fresh
water, cell in syrup.

**Try this**
- *Fresh water*: water rushes in until the cell bursts. *Syrup*: it shrinks and wrinkles.
- *Resting potential*: about −65 mV. Poison the cell (Shift + Energy) and watch the
  voltage run down as the pumps stop.
- Inspect a membrane protein and set *Working* to *No* to block it.
- Remove the glucose transporters and see glucose stay outside.

### DNA & Genes · Life

![A gene being transcribed into mRNA and translated by a ribosome](images/sim-dna.jpg)

A stretch of DNA, base pair by base pair. Each pair opens and closes with thermal motion, so
the helix melts near its predicted melting point, and G–C pairs (three hydrogen bonds) hold
longer than A–T pairs (two). A replication fork copies the DNA; a gene is transcribed into
mRNA and translated into protein with the genetic code. The gene is the start of human
β-globin, the protein that sickle-cell anaemia changes.

![A replication fork: helicase, leading strand, Okazaki fragments](images/dna-replication.jpg)

**Scenarios:** the double helix, melting (A–T-rich vs. G–C-rich), replication fork, gene →
mRNA → protein, the sickle-cell mutation, UV damage that blocks transcription.

**Try this**
- *Melting*: raise the temperature past the *Predicted melting point*, then lower the salt.
- *Gene*: Inspect a base in codon 7 and change GAG to GTG. *Effect of mutations* reports
  *missense: E7V*, the sickle-cell change. Remove one base instead for a frameshift.
- Break the −10 box (TATAAT) and watch mRNA production stop.
- *Replication*: turn off proofreading and mismatch repair and count the red mismatches.
- *UV*: shine UV (Energy) on the gene, then use the repair light (Shift + Energy).
- Drag across the DNA with Force to pull the strands apart; they zip back up.

### Natural Selection · Life

![Moths on light and dark bark evolving apart](images/sim-evolution.jpg)

Evolution in individuals that are born, mate, mutate and die. Each moth inherits its
darkness from its parents (plus a small mutation) and one copy of a gene, A or a, from each
parent. Birds eat moths that stand out against the bark (red crosses). The panel on the right
shows the spread of darkness against the bark, or, when colouring by genotype, the AA / Aa / aa
counts against the Hardy–Weinberg prediction (dashed lines).

![Bacteria evolving resistance across bands of antibiotic](images/evolution-resistance.jpg)

**Scenarios:** camouflage, the peppered moth (soot darkens the bark, then clean air lightens it),
two habitats behind a barrier, genetic drift in a small population, Hardy–Weinberg
equilibrium, and bacteria evolving antibiotic resistance on a plate with stronger drug towards
the middle.

**Try this**
- *Camouflage*: set *Bird predation* to 0 and the moths stop changing; raise it and they adapt faster.
- *Two habitats*: untick the barrier and the two forms mix back together.
- *Genetic drift*: press Reset a few times; A is fixed in some runs and lost in others. Raise *K* and drift slows down.
- *Antibiotic resistance*: set *Antibiotic strength* to 0 and resistance stays low; raise *Cost of resistance* and resistant bacteria lose out where there is no drug.

### Neurons & Action Potentials · Life

![A spike on a myelinated axon racing ahead of one on a bare axon](images/sim-neuron.jpg)

Nerve cells modelled the way Hodgkin and Huxley did for the squid giant axon. Each cell is a
soma and an axon cut into 0.5 mm compartments; sodium (m, h) and potassium (n) gates open and
close with the voltage, and current flows along the axon to the next compartment. Colour shows
the voltage: blue below rest, grey at rest (−65 mV), yellow and white during a spike. Electrodes
(pins) inject current; they light up while they are on. Dashed lines are synapses: a spike that
reaches the axon's end travels along them (white dots) and opens channels in the target cell,
green for excitatory and red for inhibitory. The oscilloscope along the bottom shows the voltage
at the ringed probes over the last 50 ms.

![Two inputs that fire a target cell only when they arrive together](images/neuron-summation.jpg)

**Scenarios:** one action potential and its gates, a steady current making a train of spikes,
a spike travelling along an axon, myelinated vs. bare axons, paired pulses and the refractory
period, two synaptic inputs adding up, and a ring of six cells that keeps firing on its own.

**Try this**
- *One action potential*: lower *Stimulus current* until the spike disappears: that is the
  threshold. Above it, the spike is the same height however strong the pulse.
- *Steady current*: raise the current and the firing rate goes up.
- *Axon*: raise *Axon diameter* and the spike travels faster (about as √diameter).
- *Myelin*: compare the two conduction speeds; select the bare axon and tick *Myelinated*.
- *Refractory period*: raise *Time between pulses* until the second pulse fires too.
- *Synapses*: the target fires only when A and B arrive together; set *Synapse strength* to 2
  and one input is enough. Select an electrode to change its stimulus.
- Set *g_Na* to 0 (like the puffer-fish toxin TTX) and no spike can fire; raise the
  *Temperature* and spikes get shorter, until the axon stops firing.
- Use Energy to depolarise part of an axon directly and start a spike there; it runs both ways.

### Ecosystem & Evolution · Life

![Prey coloured by their speed gene](images/sim-ecosystem.jpg)

Plants, herbivores and carnivores, each animal with heritable genes (speed, size, senses,
fertility) that mutate in its offspring. Populations rise and crash in cycles, and
natural selection changes the average genes over generations (see the statistics).

**Scenarios:** balanced predator–prey, prey only, fertile islands, fast predator invasion.

**Try this**
- Watch the chart for predator–prey cycles: prey boom, predators follow, prey crash.
- Set *Colour animals by* to **Speed gene** (as above): under predation, prey evolve to
  be faster and smaller.
- Inspect an animal and edit its genes, or press *Clone this animal* to spread a mutant.
- Raise the temperature to 40 °C, or cause a drought, and see who survives.
- Turn off *Immigration*: in the balanced scenario both species persist on their own, in
  cycles. In *Fertile islands* or *Fast predator invasion* they don't; can you rescue them
  (that is the *Balance an ecosystem* challenge)?

### Epidemic Spread · Life

![An outbreak moving through a town](images/sim-epidemic.jpg)

People move between homes and busy hubs, catching and passing on a disease: susceptible
(blue) → exposed (yellow) → infectious (red) → recovered (green), or deceased. Distancing,
quarantine, vaccination and waning immunity can all be tested.

**Scenarios:** town outbreak, with social distancing, 60 % vaccinated, waning immunity
(endemic).

**Try this**
- Compare the chart for *Town outbreak*, *Social distancing* and *60 % vaccinated*.
- Turn on *Quarantine symptomatic*, or vaccinate a ring around the outbreak with the brush.
- *Waning immunity*: immunity fades and a few *imported cases* arrive from outside, so
  the disease returns in waves (endemic). Set *Imported cases* to 0 and see whether it
  dies out.

---

## 12. The 3D world

The **3D world** puts every simulation into one continuous space that you fly through,
from colliding galaxies down to a single atom. Each simulation is a **site** at the place
where it happens: the galaxies in deep space, a star nursery in the Orion Arm, the planets
in the Solar System, the climate on the Earth's globe, a thunderstorm, a savanna, a moth wood and a
town in a valley, a mechanics lab, a chemistry bench, a wind tunnel, a heat engine, a ripple tank, an electromagnetism bench and a microscope (a cell, its DNA and a firing neuron) on a science campus, molecules in a
sample chamber and, at the bottom, one atom. The tools, panels, lessons, undo, save and
share links all work as in the classic view.

Open it with **🌍 World** in the top bar, *Enter the 3D world* on the welcome screen, or
a `#world` link. **▦ Open in 2D** takes the active site, with its current state, back to
the classic view.

![Deep space: the Milky Way, the colliding galaxies, the Atlas and tour buttons, the scale bar and the Connected science panel](images/world-deep.jpg)

1. **Where you are.** The breadcrumb (*Deep Space › Orion Arm › Solar System › …*) names
   the place you are in; click any part of it to fly back up.
2. **Getting around.** **🗺 Atlas** lists every place and simulation (type to search, arrow
   keys and Enter to go); **▶ Tour** flies the guided tour; **⬆ Up** and **✦ Deep space**
   move up the ladder. Quality and *Reduced motion* (jump instead of fly) are here too.
3. **Scale.** The scale bar shows how big things are, from hundreds of thousands of
   light-years down to picometres.
4. **Markers.** Blue ◎ markers are places you can go into; yellow ● markers are other
   simulations in the same place. Click one to fly there.
5. **Connected science.** Switches that link simulations (below).

### Moving the camera

| Do this | To |
|---|---|
| Drag (left button, or the Inspect tool anywhere) | Look around (orbit) |
| Right-drag | Pan |
| Scroll | Zoom towards the pointer; keep scrolling to pass into the next place |
| Scroll over a ◎ marker | Zoom into that place; the camera rides along even if it moves (the Earth orbits fast!) |
| Click a marker, breadcrumb or Atlas entry | Fly there |
| Arrow keys / `WASD`, `+` `-`, `Backspace`, `H`, `T`, `F` | Orbit, zoom, up one place, deep space, tour, focus the active site |
| Pinch, two-finger drag, tap | Zoom, pan, fly to a marker (touch screens) |

Zooming is continuous: keep scrolling into the Solar System, onto the Earth, into the
valley, the campus, the microscope and the sample chamber, and you arrive at one atom,
36 orders of magnitude below the galaxies.

![The Solar System in 3D: orbits, the Sun and the Earth marker](images/world-solar.jpg)
![The Earth as a globe: climate bands and polar ice, lit by the Sun at today's solar declination](images/world-earth.jpg)

### Sites and tools

The site you are looking at is **active**: the left and right panels show its tools,
parameters, inspector, statistics and chart, exactly as in the classic view. Click
another site (or its marker) to make it active. Nearby sites keep moving at a lower rate;
far-away ones pause.

All six tools work by pointing at the active site: click a planet to inspect it, drag a
ball in the lab, add animals to the savanna, push the Moon, warm a patch of the globe.
The brush shows as a ring on the surface. Most simulations appear on a **surface**
(a ground patch or a screen) drawn exactly as in 2D; **Gravity**, **Global Climate**,
**Ecosystem**, **Weather**, **Atoms & Molecules**, **Cell Biology** and **Atomic Structure**
have **native 3D views** (orbits in space, a lit globe, the savanna as a raised block of land whose fertile ground stands
higher, with each animal standing on it and facing where it heads, the weather as a
block of air, and the sample chamber as a box of atoms in 3D, drawn as ball-and-stick:
free atoms are full-size spheres, bonded ones smaller balls joined by sticks).
Under the microscope, the cell is a sphere: its membrane swells and shrinks with the
cell and turns orange when stretched, molecules drift inside and around it, and the
membrane proteins sit round its middle. In the atom, each electron shell is a faint
sphere, the nucleus a ball of red protons and grey neutrons, and each electron circles
its shell on a tilted orbit of its own; the element badge and the emission spectrum hang
below it. Shells and orbits are a picture, not real paths: electrons are probability
clouds. The tools act on the cell's middle (its equator) and on the atom's middle
plane; click an electron to pick it wherever it is on its orbit.
Feeding the land with the Energy tool raises it; a drought lowers it. In the weather
block, the ground and its mountains and lakes run through the whole depth, clouds are
soft puffs and rain (or snow, in freezing air) falls as streaks. The module's own
picture stays on the back wall, so every *Display* still shows, and the tools act on the
middle of the block. The valley's sky follows the weather: it darkens at night and turns
grey as cloud covers it. The
colliding galaxies in deep space run Gravity's 3D physics, so their tilted disks and
tidal tails have real depth.

![The valley: the thunderstorm, the savanna and the town](images/world-valley.jpg)
![The thunderstorm as a block of air: cloud puffs over the ground strip, with the slice on the back wall](images/world-weather.jpg)

![The sample chamber: hydrogen and oxygen in a 3D box, bonding into water](images/world-atoms.jpg)
![Using the Energy tool on the savanna in the world](images/world-tools.jpg)
![The mechanics lab at the science campus](images/world-lab.jpg)
![A cell under the microscope as a sphere, with the marker into the sample chamber](images/world-cell.jpg)
![Carbon-12 in 3D: the nucleus, two shell spheres and electrons on tilted orbits](images/world-atom.jpg)

### Atlas and tour

![The Atlas: every place and site, searchable](images/world-atlas.jpg)

The **tour** visits eleven stops from the galaxies to the atom with a short caption at
each. It moves on by itself after a while; *Stay here* pauses it, ◀ / *Next* skip, and ✕
or `Esc` leaves it wherever you are.

![The tour stopping at the valley's thunderstorm](images/world-tour.jpg)

### Connected science

Couplings let one simulation drive a parameter of another, with real quantities. They are
all off by default, so every site behaves exactly as its classic version until you turn
one on.

| Coupling | What happens |
|---|---|
| Earth's orbit → Climate | The solar constant follows the Earth's distance from the Sun (1361 W/m² at 1 AU). Drag the Earth outwards in the Solar System and the globe freezes |
| Climate → Weather | The valley's solar heating follows the sunlight at its latitude: strong in summer, weak in winter |
| Climate → Ecosystem | The savanna's temperature is the climate's surface temperature at the valley |
| Weather → Ecosystem | Rain in the valley over the last ten seconds speeds up plant growth on the savanna |
| Climate → Epidemic | Transmission in the town rises in winter |

A parameter set by a coupling shows 🔗, is read-only, and names its source when you hover
over it; turn the coupling off to change it yourself. Each coupling shows the value it is
passing right now.

![The Connected science panel with three couplings on](images/world-couplings.jpg)

#### Experiment mode

Normally the world is an **interactive preview**: the site you are looking at runs every
frame, and the others run in the time left over, so how far each one gets depends on your
computer and on where the camera is. That is fine for exploring, but not for an experiment
you want to repeat.

Tick **Experiment mode** at the bottom of the Connected science panel to run the world in
fixed **ticks** of 1/30 s instead:

- The active site and every site a coupling uses step by exactly one tick each time, always
  in the same order, whichever site you look at. Other sites hold still.
- Couplings pass their values once every 30 ticks (one world second).
- **Pause** and the **speed** slider work as usual. A slow computer never skips time: ticks
  it cannot run yet wait, and the panel says *running behind real time*. The result is the
  same, it only arrives later.
- The panel shows the tick count and the world time.

So the same starting state and the same changes give the same result after the same number
of ticks. Untick it to go back to the interactive preview; every site keeps its state.

### Saving and sharing the world

- **Save** writes the whole world to one file: every site you changed, the couplings that
  are on, the active site and the camera. **Load** opens it again. Loading a classic save
  file opens it at the matching site.
- **Share link** copies a link to the active site with your changed parameters and the
  camera view, e.g. `#world/deep/orion/solar/earth/valley/weather?stability=8&view=…`.
  Teacher-mode `lock=` works on world links too.
- **Undo** and **Redo** keep a separate history for each site.
- **🎓 Learn** works in the world: starting a lesson flies to its site.

### If the world can't run

The world needs **WebGL2** (all current desktop and mobile browsers). Without it, the 🌍
button opens the Atlas as a list, and each entry opens its simulation in the classic
view. If the world runs slowly for a few seconds, it offers a lower quality or the
classic view; you can also pick *Low quality* yourself.

---

## 13. The Simulation Arcade

The **Arcade** is a game-style way into every simulation. You walk, first person, through
a neon hall with one **booth** per simulation. Each booth's screen shows its simulation
running live. Open it with **🎮 Arcade** in the top bar, *Play the Arcade* on the welcome
screen, or an `#arcade` link.

![The arcade hall: booths with live screens around the central pillar](images/arcade-hall.jpg)

| Do this | To |
|---|---|
| `W` `A` `S` `D` / arrow keys | Walk |
| `Shift` (hold) | Run |
| Drag, or click to lock the mouse | Look around (`Esc` releases the mouse) |
| `E`, `Enter` or click | Play the booth you are facing (a prompt shows when one is in reach) |
| `Tab` or **☰ Simulations** | Pick any simulation from a menu, without walking there |

Playing a booth opens its **console**:

- **Level select**: every scenario of the simulation, as buttons.
- **❚❚ Pause / ▶ Play**, **↺ Reset** (`R`) and a **Speed** slider (⅛× to 8×).
- **🎲 Randomize** gives every parameter a random value (time-step and speed settings
  stay as they are), for surprising results.
- **Parameters**: a slider, switch or menu for every parameter, applied as you move it.
- **Live readout**: the simulation's statistics.
- **🔬 Open in the full lab** takes the simulation, with your parameter changes, to the
  classic view for the tools, chart, lessons and sharing.

Scroll over the screen to zoom, drag to pan, and double-click to fit. `Esc` or
**⟵ Back to the hall** returns you to the booth, and the booth keeps your changes.

![The console: level select, parameters and the live simulation](images/arcade-console.jpg)

**XP and badges.** Playing a simulation for the first time earns 50 XP, each new scenario
20 XP and each parameter change 5 XP. Every 250 XP is a level. **🏅 Badges** lists the
badges: *First Run*, *Explorer* (5 simulations), *Tinkerer* (10 changes), *Scenario
Hopper* (10 scenarios), *Mad Scientist* (50 changes) and *Completionist* (all of them).
Progress is kept in this browser.

Links: `#arcade` opens the hall; `#arcade/<simulation>/<scenario>` opens a console
directly, e.g. `#arcade/dna/replication`. The arcade needs WebGL2, like the 3D world.

---

## 14. Keyboard shortcuts

| Key | Action |
|---|---|
| `Space` | Play / pause |
| `.` | Step one frame |
| `f` | Fit view |
| `1` – `6` | Inspect, Move, Add, Remove, Force, Energy |
| `Shift` (hold) | Energy tool removes energy |
| `Esc` | Clear the selection |
| `Delete` | Remove the selected object |
| `Ctrl+Z` | Undo |
| `Ctrl+Shift+Z` / `Ctrl+Y` | Redo |
| `Ctrl+S` | Save the world to a file |
| Mouse wheel | Zoom at the cursor |
| Right-drag | Pan |

In the 3D world, also: drag to look around, arrow keys or `WASD` to orbit, `+` / `-` to
zoom, `Backspace` up one place, `H` deep space, `T` tour, `F` focus the active site, `Esc`
leave the tour.

On a Mac, use `⌘` instead of `Ctrl`.

---

## 15. Troubleshooting

| Problem | Fix |
|---|---|
| Blank page when opening `index.html` directly | Browsers block JavaScript modules on `file://`. Run `npm start` and open http://localhost:8080 |
| The simulation runs slowly | Lower the simulation's *Steps per frame* / *Speed* parameter or the top-bar speed. *Weather* is the heaviest simulation |
| Things flew off the screen | Press `f` (Fit view), or **Reset** |
| Everything died out or exploded | That can be real science, or a too-large time step. Press **Reset**, or **Undo** your last change |
| A slider won't move | It is locked by a teacher-mode link (🔒). Open the simulation without `lock=` in the link |
| "Could not load …" | The file is not a Simulations save, or was edited. Saves from newer versions of the app can't be opened in older ones |
| The site shows an old version | The offline cache refreshes on the next load: reload the page once |
| The 3D world shows only a list | Your browser has no WebGL2. Each entry still opens its simulation in the classic view |
| The 3D world is slow | Choose *Low quality*, make a lighter site active (Weather is the heaviest), or press **▦ Open in 2D** |
| I'm lost in the 3D world | Click a part of the breadcrumb, press `H` for deep space, or use the 🗺 Atlas |

---

## 16. Glossary

| Term | Meaning |
|---|---|
| Albedo | Fraction of sunlight a surface reflects (ice ≈ 0.6, ocean ≈ 0.06) |
| Alpha / beta decay | A nucleus emitting a helium nucleus (α), or turning a neutron into a proton (β⁻) or vice versa (β⁺) |
| ATP | The cell's energy currency |
| AU | Astronomical unit, the Earth–Sun distance (≈ 150 million km) |
| Coupling | In the 3D world, a link through which one simulation sets a parameter of another |
| Climate sensitivity | Long-term warming for a doubling of CO₂ |
| Emission spectrum | The wavelengths an element emits when its electrons fall to lower energy levels |
| HR diagram | Hertzsprung–Russell diagram: star luminosity against surface temperature |
| IMF | Initial mass function, the distribution of masses of newborn stars |
| Isotope | Atoms of the same element with different numbers of neutrons |
| Lennard-Jones | A model of attraction and repulsion between neutral atoms |
| M☉, L☉, R☉ | Mass, luminosity and radius of the Sun |
| Membrane potential | Voltage across a cell membrane, set by ion gradients |
| Mutation | Random change in an offspring's genes |
| Osmosis | Water moving across a membrane toward the side with more dissolved particles |
| Potential temperature (θ) | Temperature air would have if brought to sea-level pressure; equal θ means neutral buoyancy |
| Relative humidity | Water vapour as a percentage of what the air can hold |
| Restitution | How bouncy a collision is: 0 = sticks, 1 = no energy lost |
| SEIR | Susceptible → Exposed → Infectious → Recovered disease model |
| Softening | A small distance added to avoid infinite forces at close range |
| Test particle | A body that feels gravity but has no gravity of its own |
| Thermostat | An algorithm that holds a simulated system near a target temperature |
| Tropopause | Boundary (~11 km) above which the stable stratosphere stops storms rising |
| Valence | The number of covalent bonds an atom can form |

---

*The screenshots in this guide are produced by `npm run docs:screenshots`
(`scripts/screenshots.mjs`), which drives the real app in Chromium, so they can be
regenerated whenever the interface changes.*
