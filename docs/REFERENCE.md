# Simulation Reference

> Generated from the source code by `npm run docs:reference`. Do not edit by hand:
> `tests/reference.test.js` fails if this file is out of date.

For how to use the app, see the [User Guide](USER_GUIDE.md).

## Contents

- [Gravity & Orbits](#gravity) (Space)
- [Stellar Life Cycles](#stars) (Space)
- [Atomic Structure](#atom) (Matter)
- [Atoms & Molecules](#atoms) (Matter)
- [Chemical Reactions](#reactions) (Matter)
- [Thermodynamics](#thermo) (Matter)
- [Fluid Dynamics](#fluids) (Matter)
- [Mechanics Lab](#mechanics) (Classical)
- [Waves & Optics](#waves) (Classical)
- [Electricity & Magnetism](#electro) (Classical)
- [Weather & Atmosphere](#weather) (Earth)
- [Global Climate](#climate) (Earth)
- [Cell Biology](#cell) (Life)
- [DNA & Genes](#dna) (Life)
- [Natural Selection](#evolution) (Life)
- [Neurons & Action Potentials](#neuron) (Life)
- [Ecosystem & Evolution](#ecosystem) (Life)
- [Epidemic Spread](#epidemic) (Life)
- [Lessons and challenges](#lessons-and-challenges)

<a id="gravity"></a>

## Gravity & Orbits

**Category:** Space · **Link:** `#gravity` · **Time unit:** yr

N-body gravity: planets, moons, stars, black holes and galaxies. Fling bodies, add new ones in orbit, change masses, turn on a dark-matter halo to flatten galactic rotation curves, or switch to full 3D for inclined orbits and tilted galaxies.

**Model.** Newtonian N-body gravity in astronomical units (AU, years, solar masses), so G = 4π² and Earth orbits in one year.

### Scenarios

| Scenario | Link |
|---|---|
| Solar System | `#gravity/solar` |
| Earth & Moon | `#gravity/earthMoon` |
| Binary star + circumbinary planet | `#gravity/binary` |
| Three-body figure-eight | `#gravity/figure8` |
| Spiral galaxy (test stars) | `#gravity/galaxy` |
| Galaxy collision | `#gravity/galaxyCollision` |
| Star cluster (2000 self-gravitating stars) | `#gravity/cluster` |
| Inclined orbits (3D) | `#gravity/inclined` |
| Galaxy collision in 3D (tilted disks) | `#gravity/galaxy3d` |
| Lone star (launch your own planets) | `#gravity/lonelyStar` |
| Empty space | `#gravity/empty` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Time speed (yr/s) | `yearsPerSecond` | 0.001 – 100 (log scale) | 0.5 |
| Gravity strength (× G) | `gScale` | 0 – 5 | 1 |
| Softening (AU) | `softening` | 0.000001 – 2 (log scale) | 0.00001 |
| Max integration step (yr) | `maxStep` | 0.0001 – 0.05 (log scale) | 0.002 |
| Tree opening angle θ (0 = exact) | `theta` | 0 – 1.2 | 0.6 |
| 3D physics (z, inclined orbits) | `threeD` | on / off | off |
| Dark-matter halo speed (AU/yr) | `haloV` | 0 – 80 | 0 |
| Merge on collision | `merge` | on / off | on |
| Collision radius × | `collisionScale` | 1 – 500 (log scale) | 20 |
| New bodies start in orbit | `orbitOnAdd` | on / off | on |
| Show trails | `trails` | on / off | on |
| Show orbit ellipses | `orbits` | on / off | off |

### Things you can add

- Star (1 M☉)
- Red dwarf (0.2 M☉)
- Rocky planet (1 M⊕)
- Gas giant (1 M♃)
- Moon
- Black hole (10 M☉)
- Asteroid (test particle)
- Dust cloud (40 particles)

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Heat (speed up)** (hold Shift or tick Invert: **Cool (slow down)**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Bodies | ✓ |
| Massive bodies |  |
| Total energy (M☉AU²/yr²) | ✓ |

### Equations

1. a_i = Σ_j G m_j (r_j − r_i) / (|r_j − r_i|² + ε²)^{3/2}
2. Kick–drift–kick leapfrog: v += a·dt/2; x += v·dt; v += a·dt/2

### Simplifications

- Point masses in a 2D plane, or in full 3D with the 3D physics option (inclined orbits); no relativity, tides or radiation pressure.
- Plummer softening ε avoids infinite forces at close approach.
- Colliding bodies merge, conserving mass and momentum (inelastic).
- Test particles (galaxy stars, asteroids) feel gravity but exert none.
- An optional flat-rotation-curve halo stands in for dark matter.
- Direct O(N²) sum for small systems; above 64 massive bodies a Barnes–Hut quadtree (an octree in 3D, opening angle θ) gives O(N log N) forces.

### Further reading

- Hockney & Eastwood, Computer Simulation Using Particles (1988), leapfrog integration
- Chenciner & Montgomery (2000), the figure-eight three-body orbit
- Toomre & Toomre (1972), galactic bridges and tails
- Barnes & Hut (1986), A hierarchical O(N log N) force-calculation algorithm, Nature 324

<a id="stars"></a>

## Stellar Life Cycles

**Category:** Space · **Link:** `#stars` · **Time unit:** Myr

Birth, life and death of stars. Nebulae form clusters, stars evolve into giants, white dwarfs, neutron stars and black holes. Change a star’s mass or age, feed it matter, or compress a nebula to trigger star formation. The HR diagram updates live.

**Model.** A neighbourhood of nebulae and stars. Each star follows an analytic evolutionary track set by its initial mass.

### Scenarios

| Scenario | Link |
|---|---|
| Stellar nursery | `#stars/nursery` |
| Young open cluster | `#stars/cluster` |
| Mass sequence (0.5 → 40 M☉) | `#stars/masses` |
| Old globular cluster | `#stars/old` |
| Empty region | `#stars/empty` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Time speed (Myr/s) | `myrPerSecond` | 0.01 – 2000 (log scale) | 20 |
| Star-formation efficiency | `formation` | 0 – 5 | 1 |
| Supernova-triggered formation | `shockTrigger` | on / off | on |
| Show HR diagram | `showHR` | on / off | on |
| Label bright stars | `showLabels` | on / off | off |

### Things you can add

- Sun-like star (1 M☉)
- Red dwarf (0.3 M☉)
- Blue giant (15 M☉)
- Very massive star (40 M☉)
- Random (Salpeter IMF)
- Molecular cloud (nebula)

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Feed matter / compress gas** (hold Shift or tick Invert: **Strip mass**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Stars | ✓ |
| Main sequence |  |
| Giants |  |
| Remnants (WD/NS/BH) | ✓ |
| Supernovae |  |
| Nebular gas (M☉) |  |

### Equations

1. Main-sequence lifetime t_MS ≈ 10⁴ Myr · (M/M☉)^−2.5
2. L = 4πR²σT⁴ (sets the star’s place on the H–R diagram)
3. Salpeter IMF: dN/dM ∝ M^−2.35 (0.1–60 M☉)

### Simplifications

- Tracks are fitted to be qualitatively right, not precise; there is no stellar-structure solve.
- Phases: main sequence → giant → white dwarf (< 8 M☉), neutron star (< 25 M☉) or black hole.
- White dwarfs cool along a Mestel law, L ∝ t^−7/5.
- Supernova shock waves compress nearby gas, which can trigger star formation.
- Single stars only: no binaries or mass transfer.

### Further reading

- Salpeter (1955), the initial mass function
- Mestel (1952), white-dwarf cooling
- Kippenhahn, Weigert & Weiss, Stellar Structure and Evolution

<a id="atom"></a>

## Atomic Structure

**Category:** Matter · **Link:** `#atom` · **Time unit:** s

Build atoms from protons, neutrons and electrons. Shine light to excite electrons and watch them emit the element’s spectral lines, strip electrons to make ions, or add neutrons until the nucleus becomes radioactive and decays.

**Model.** One atom: a nucleus of protons and neutrons plus electrons in shells, with photon absorption and emission and radioactive decay.

### Scenarios

| Scenario | Link |
|---|---|
| Hydrogen (Balmer lines) | `#atom/hydrogen` |
| Helium | `#atom/helium` |
| Carbon-12 | `#atom/carbon12` |
| Carbon-14 (radioactive) | `#atom/carbon14` |
| Neon | `#atom/neon` |
| Iron-56 (most tightly bound) | `#atom/iron` |
| Uranium-238 (alpha decay chain) | `#atom/uranium` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Emission rate (1/s) | `emissionRate` | 0.1 – 20 (log scale) | 2 |
| Photon energy: max level reached (8 = ionising UV) | `photonLevel` | 2 – 8 | 6 |
| Ions recapture electrons | `recombination` | on / off | on |
| Radioactive decay | `radioactivity` | on / off | on |
| Decay speed (×) | `decaySpeed` | 0.01 – 100 (log scale) | 1 |
| Electron animation speed | `orbitSpeed` | 0 – 3 | 1 |

### Things you can add

- Electron
- Proton (changes element)
- Neutron (changes isotope)
- Photon (excite an electron)

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Shine light (excite)** (hold Shift or tick Invert: **Stimulate emission**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Element |  |
| Isotope |  |
| Charge (e) | ✓ |
| Ground configuration |  |
| Outer-electron binding (eV) |  |
| Nuclear binding / nucleon (MeV) |  |
| Nucleus |  |
| Photons emitted | ✓ |
| Last emission line (nm) |  |
| Decay history |  |

### Equations

1. E_n ≈ −13.6 eV · Z_eff² / n² (screened hydrogen-like levels)
2. λ = hc / ΔE ≈ 1240 nm·eV / ΔE
3. B(A,Z) = a_V·A − a_S·A^{2/3} − a_C·Z(Z−1)/A^{1/3} − a_A·(A−2Z)²/A ± δ (Weizsäcker)

### Simplifications

- Electrons fill subshells in Madelung (aufbau) order; exceptions such as Cr and Cu are ignored.
- Energy levels are exact only for hydrogen and hydrogen-like ions; other elements are approximate.
- Stability and decay mode (α, β⁻, β⁺) come from the semi-empirical mass formula and the valley of stability, so a few odd–odd nuclei (e.g. Co-60) are misclassified.
- Decay is random with a tunable speed-up; real half-lives are not tabulated.
- Orbits are drawn as rings for clarity; real electrons are probability clouds.

### Further reading

- Bohr (1913), hydrogen spectrum
- von Weizsäcker (1935), semi-empirical mass formula
- NIST Atomic Spectra Database (for comparing real lines)

<a id="atoms"></a>

## Atoms & Molecules

**Category:** Matter · **Link:** `#atoms` · **Time unit:** τ

Molecular dynamics with Lennard-Jones forces, ionic charges and covalent bonding. Heat or cool regions to melt, boil or freeze matter, mix elements to form molecules, or transmute atoms in the inspector. Switch to 3D for a real argon crystal.

**Model.** 2D (or, with the 3D physics option, 3D) molecular dynamics in reduced units (σ ≈ 3 Å, one temperature unit ≈ 120 K) with van der Waals, ionic and simple covalent interactions.

### Scenarios

| Scenario | Link |
|---|---|
| Argon gas | `#atoms/gas` |
| Argon condensing (cold) | `#atoms/condense` |
| Salt crystal (NaCl) — heat to dissolve/melt | `#atoms/salt` |
| Hydrogen + oxygen → water | `#atoms/water` |
| Carbon + hydrogen soup | `#atoms/organic` |
| Noble-gas mixture with gravity | `#atoms/mixture` |
| Molecule kit (build by hand) | `#atoms/kit` |
| Argon crystal in 3D (FCC) — heat to melt | `#atoms/crystal3d` |
| Hydrogen + oxygen → water, in 3D | `#atoms/water3d` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Steps per frame | `speed` | 1 – 40 | 10 |
| Time step (τ) | `dt` | 0.0005 – 0.006 | 0.003 |
| Thermostat | `thermostat` | on / off | on |
| Target temperature (K) | `targetT` | 5 – 2000 | 300 |
| Gravity | `gravity` | 0 – 20 | 0 |
| Chemical bonding | `bonding` | on / off | on |
| Bond strength (break stretch) | `bondEnergy` | 1.1 – 2.5 | 1.5 |
| Electrostatics | `coulomb` | on / off | on |
| Draw bonds | `showBonds` | on / off | on |
| 3D physics (z, box depth 16σ) | `threeD` | on / off | off |

### Things you can add

- Hydrogen (H)
- Carbon (C)
- Nitrogen (N)
- Oxygen (O)
- Neon (Ne)
- Argon (Ar)
- Sodium ion (Na)
- Chloride ion (Cl)
- Water molecule (H₂O)
- Methane (CH₄)

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Heat** (hold Shift or tick Invert: **Cool**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Atoms |  |
| Temperature (K) | ✓ |
| Pressure (reduced) | ✓ |
| Molecules |  |

### Equations

1. Lennard-Jones: V(r) = 4ε[(σ/r)¹² − (σ/r)⁶], cut off at 2.5σ
2. Screened, cut-off Coulomb force between ions
3. Velocity-Verlet integration; a Berendsen (velocity-rescaling) thermostat pulls T toward the target
4. Pressure from the momentum atoms transfer to the walls

### Simplifications

- Two dimensions by default, so densities and phase-change temperatures differ from 3D. The 3D mode is a closed box, 16σ deep; there argon holds an FCC crystal that melts above about 80 K (real argon: 84 K); a small crystal with free faces melts gradually.
- In 3D the tools act through the depth of the box: Add places atoms on its middle plane, Inspect and Move take the nearest atom in front.
- Covalent bonds are springs that form when atoms with free valence meet gently and break when overstretched; no quantum chemistry or bond-angle terms beyond a soft repulsion between neighbours.
- Reaction energetics are simplified; bonding does not release realistic heat.
- Water, methane and other molecules are built from these rules, not from force fields.

### Further reading

- Allen & Tildesley, Computer Simulation of Liquids
- Frenkel & Smit, Understanding Molecular Simulation

<a id="reactions"></a>

## Chemical Reactions

**Category:** Matter · **Link:** `#reactions` · **Time unit:** ps

Collision theory with real molecules in motion: reactions happen only when partners hit hard enough. Change temperature, activation energy, reaction heat and catalysts; watch rates, equilibrium (Le Chatelier) and thermal runaway.

**Model.** Hard-disc gas in which X + Y ⇌ P + Q reacts when the collision energy along the line of centres exceeds the activation energy.

### Scenarios

| Scenario | Link |
|---|---|
| Reversible reaction reaches equilibrium | `#reactions/equilibrium` |
| Rate vs. temperature (Arrhenius) | `#reactions/temperature` |
| A catalyst lowers the barrier | `#reactions/catalyst` |
| Exothermic: thermal runaway (insulated) | `#reactions/combustion` |
| Endothermic: the gas cools itself | `#reactions/endothermic` |
| Le Chatelier: add A₂ to an equilibrium | `#reactions/lechatelier` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Speed (ps per second) | `speed` | 20 – 4000 (log scale) | 250 |
| Wall temperature (K) | `temperature` | 50 – 2500 | 400 |
| Walls hold the temperature (heat bath) | `thermostat` | on / off | on |
| Activation energy Eₐ (kJ/mol) | `Ea` | 0 – 30 | 9 |
| Reaction heat ΔH (kJ/mol, < 0 releases heat) | `dH` | -50 – 20 | -4 |
| Reverse reaction allowed | `reverse` | on / off | on |
| Steric factor (right orientation) | `steric` | 0.02 – 1 | 1 |
| Catalyst plates | `catalyst` | on / off | off |
| Catalyst lowers Eₐ by (kJ/mol) | `catDrop` | 0 – 25 | 10 |
| Show energy diagram | `showEnergy` | on / off | on |

### Things you can add

- A₂ molecule
- B₂ molecule
- AB molecule
- Fuel F molecule
- O₂ molecule
- Product P molecule
- Product W molecule
- Puff of 20 reactant molecules

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Heat** (hold Shift or tick Invert: **Cool**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Reaction |  |
| A₂ | ✓ |
| B₂ | ✓ |
| AB | ✓ |
| Gas temperature |  |
| Forward reactions |  |
| Reverse reactions |  |
| Reaction quotient Q |  |
| Collisions above Eₐ (Arrhenius e^(−Eₐ/RT)) |  |
| Heat taken from walls |  |
| Reactions so far (fwd / rev) |  |

### Equations

1. Collision energy E = ½·μ·(v_rel·n)², μ = m₁m₂/(m₁+m₂)
2. React if E > Eₐ (Eₐ − ΔEcat near a catalyst) and a random number < steric factor p
3. Reverse barrier Eₐ,rev = Eₐ − ΔH; the products share E_rel − ΔH (energy and momentum conserved)
4. Rate ∝ p·Z·exp(−Eₐ/RT) (Arrhenius); at equilibrium Q = [AB]²/([A₂][B₂]) settles to K
5. Temperature from ⟨½mv²⟩ = RT (two dimensions)

### Simplifications

- Two-dimensional hard discs; no forces between molecules except at contact.
- Every reaction has two reactants and two products, so a single collision conserves momentum and energy.
- Barriers are a few kJ/mol (scaled down) so that reactions happen within seconds of screen time.
- Thermostatted walls re-emit molecules at the wall temperature; insulated walls are perfectly elastic.

### Further reading

- Atkins & de Paula, Physical Chemistry — collision theory and the Arrhenius equation
- Le Chatelier (1884), shifts of chemical equilibrium

<a id="thermo"></a>

## Thermodynamics

**Category:** Matter · **Link:** `#thermo` · **Time unit:** ps

A gas of atoms under a piston: the gas laws (Boyle, Charles), adiabatic compression, a heat engine on a PV diagram, heat flowing from hot to cold, and entropy rising when a gas expands. Every number comes from atoms bouncing.

**Model.** Hard-disc argon in a 2D cylinder with a massive piston, thermal walls and a heat-conducting divider.

### Scenarios

| Scenario | Link |
|---|---|
| Boyle's law: change the load (constant T) | `#thermo/boyle` |
| Charles's law: heat the gas (constant P) | `#thermo/charles` |
| Adiabatic: insulated, add load to compress | `#thermo/adiabatic` |
| Heat engine: PV loop and efficiency | `#thermo/engine` |
| Heat flows from hot to cold | `#thermo/heatflow` |
| Free expansion: entropy rises | `#thermo/expansion` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Speed (ps per second) | `speed` | 5 – 600 (log scale) | 80 |
| Reservoir temperature (K) | `temperature` | 50 – 1500 | 300 |
| Floor | `bottom` | Heat reservoir (thermal contact), Insulated (adiabatic) | Heat reservoir (thermal contact) |
| Piston | `piston` | Free, pressed down by the load, Driven by a crank (heat engine), Fixed lid | Free, pressed down by the load |
| Load on the piston (mN/m) | `load` | 0.05 – 3 | 0.35 |
| Piston mass (amu) | `pistonMass` | 200 – 20000 (log scale) | 2000 |
| Piston friction (1/ps) | `friction` | 0 – 0.2 | 0.01 |
| Dividing wall | `divider` | None, Insulating, Conducts heat | None |
| Engine: hot reservoir (K) | `hotT` | 100 – 1500 | 900 |
| Engine: cold reservoir (K) | `coldT` | 50 – 1000 | 250 |
| Engine: cycle period (ps) | `period` | 40 – 3000 (log scale) | 600 |
| Atoms collide with each other | `collisions` | on / off | on |

### Things you can add

- Atom (at the reservoir temperature)
- Hot atom (5× the temperature)
- Puff of 20 atoms

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Heat** (hold Shift or tick Invert: **Cool**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Atoms |  |
| Gas temperature | ✓ |
| Area (2D volume) | ✓ |
| Pressure (measured on the piston) | ✓ |
| Ideal-gas pressure NkT/A |  |
| PA / NkT (1 = ideal gas) |  |
| Entropy change ΔS |  |
| Heat in / out through the floor |  |
| Work done by the gas |  |

### Equations

1. Ideal gas (2D): P·A = N·k·T, with ⟨½mv²⟩ = kT
2. Pressure measured as momentum given to the piston per time and length
3. Adiabatic (2D monatomic): T·A^(γ−1) = const, γ = 2
4. First law: ΔU = Q − W; engine efficiency η = W/Q_hot ≤ 1 − T_c/T_h (Carnot)
5. Entropy (coarse-grained): S/k = Σ_cells n·ln(a_cell/n) + Σ N·ln T + const
6. Maxwell–Boltzmann speeds (2D): f(v) = (m·v/kT)·exp(−m·v²/2kT)

### Simplifications

- Two dimensions; atoms are hard discs (radius 0.5 nm). Their own area makes PA/NkT about 1.1 instead of 1, as for a real gas.
- Thermal walls re-emit atoms with a Maxwell–Boltzmann velocity at the wall temperature; other walls are elastic.
- The piston has a finite mass and optional friction; the crank piston follows a prescribed motion.
- The divider stores heat with a small heat capacity, so heat passes through it from the hot to the cold side.

### Further reading

- Callen, Thermodynamics and an Introduction to Thermostatistics
- Schroeder, An Introduction to Thermal Physics

<a id="fluids"></a>

## Fluid Dynamics

**Category:** Matter · **Link:** `#fluids` · **Time unit:** steps

Air or water flowing past obstacles: a Kármán vortex street behind a cylinder, lift on a wing, flow in a pipe and behind a step, and a stirred cavity. Change the speed and viscosity (the Reynolds number), draw your own obstacles and inject dye.

**Model.** Lattice Boltzmann (D2Q9, BGK) solution of the 2D Navier–Stokes equations at low Mach number.

### Scenarios

| Scenario | Link |
|---|---|
| Kármán vortex street (Re ≈ 70) | `#fluids/cylinder` |
| Steady wake at low Re (Re ≈ 23) | `#fluids/wake` |
| Wing at 10° angle of attack (lift) | `#fluids/airfoil` |
| Pipe flow: parabolic profile (Poiseuille) | `#fluids/channel` |
| Backward-facing step (recirculation) | `#fluids/step` |
| Lid-driven cavity | `#fluids/cavity` |
| Empty wind tunnel: draw your own | `#fluids/draw` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Steps per frame | `stepsPerFrame` | 1 – 30 | 8 |
| Flow speed U (cells/step) | `U` | 0.01 – 0.15 | 0.1 |
| Viscosity ν (cells²/step) | `nu` | 0.005 – 0.2 (log scale) | 0.02 |
| Show | `view` | Vorticity (spin: red ⟲, blue ⟳), Speed, Pressure, Dye | Vorticity (spin: red ⟲, blue ⟳) |
| Dye streaks from the inlet | `streaks` | on / off | on |
| Velocity arrows | `arrows` | on / off | off |

### Things you can add

- Wall (paint obstacle)
- Cylinder (diameter 10)
- Flat plate
- Blob of dye

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Inject dye** (hold Shift or tick Invert: **Remove dye**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Reynolds number Re = UL/ν |  |
| Relaxation time τ |  |
| Fastest flow | ✓ |
| Mach number (keep < 0.3) |  |
| Drag coefficient Cd | ✓ |
| Lift coefficient Cl | ✓ |
| Strouhal number St = fL/U |  |

### Equations

1. f_i(x + c_i, t + 1) = f_i − (f_i − f_i^eq)/τ
2. f_i^eq = w_i·ρ·(1 + 3 c_i·u + 4.5 (c_i·u)² − 1.5 u²)
3. ρ = Σ f_i, ρu = Σ f_i c_i; pressure p = ρ/3 (c_s² = 1/3)
4. Kinematic viscosity ν = (τ − ½)/3; Reynolds number Re = U·L/ν
5. Drag and lift from momentum exchange: F = Σ_boundary links 2 f_i c_i; C = 2F/(ρU²L)
6. Strouhal number St = f·L/U from the period of the lift

### Simplifications

- Lattice units: one cell, one time step; flow speeds well below the lattice sound speed (Mach < 0.3).
- Two-dimensional flow: no turbulence in the third direction, so wakes stay more orderly than in real 3D flow.
- Obstacles are staircase approximations on the grid (half-way bounce-back).
- The wind tunnel has free-slip top and bottom walls; the pipe and cavity have no-slip walls.

### Further reading

- Krüger et al., The Lattice Boltzmann Method: Principles and Practice (2017)
- von Kármán (1911), vortex streets behind bluff bodies
- Williamson (1996), Vortex dynamics in the cylinder wake

<a id="mechanics"></a>

## Mechanics Lab

**Category:** Classical · **Link:** `#mechanics` · **Time unit:** s

Newtonian mechanics: balls, pendulums, springs, ropes and collisions under gravity. Build contraptions, change masses and bounciness, fling things, and watch momentum and energy being exchanged.

**Model.** Rigid circular balls, fixed anchors, rigid rods and Hookean springs under uniform gravity in SI units.

### Scenarios

| Scenario | Link |
|---|---|
| Newton's cradle | `#mechanics/cradle` |
| Double pendulum (chaos) | `#mechanics/doublePendulum` |
| Projectiles at different angles | `#mechanics/projectiles` |
| Mass–spring oscillators | `#mechanics/springs` |
| Rope bridge | `#mechanics/bridge` |
| Billiards break (no gravity) | `#mechanics/billiards` |
| Empty lab | `#mechanics/empty` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Gravity (m/s²) | `gravity` | 0 – 30 | 9.81 |
| Air drag (1/s) | `drag` | 0 – 2 | 0 |
| Substeps per frame | `substeps` | 4 – 80 | 24 |
| Time scale | `slowmo` | 0.05 – 2 (log scale) | 1 |
| Walls and floor | `walls` | on / off | on |
| Show velocity vectors | `vectors` | on / off | off |
| Show trails | `trails` | on / off | on |

### Things you can add

- Ball (1 kg)
- Heavy ball (10 kg)
- Bouncy ball
- Fixed anchor
- Pendulum (anchor + rod + ball)
- Ball on a spring to nearest
- Ball on a rod to nearest
- Rope (chain of 10 links)

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Shake (add kinetic energy)** (hold Shift or tick Invert: **Brake (remove energy)**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Bodies |  |
| Kinetic energy (J) | ✓ |
| Potential energy (J) | ✓ |
| Total mechanical energy (J) |  |
| Total momentum (kg·m/s) |  |

### Equations

1. Spring force: F = k(d − L₀) + c·v_rel (Hooke’s law with damping)
2. Rods: position-based constraint |x_a − x_b| = L, solved iteratively each substep
3. Collisions: impulse j = −(1+e)·v_n / (1/m_a + 1/m_b), conserving momentum
4. Linear drag: F = −b·v

### Simplifications

- Bodies are circles; there are no rigid polygons yet.
- No sliding friction model beyond rolling damping.
- Many substeps per frame keep rods stiff and energy drift small; total energy is conserved only when drag is zero and collisions are perfectly elastic.

### Further reading

- Müller et al. (2007), Position Based Dynamics
- Halliday, Resnick & Walker, Fundamentals of Physics

<a id="waves"></a>

## Waves & Optics

**Category:** Classical · **Link:** `#waves` · **Time unit:** periods

A ripple tank for light and sound: interference from two slits, diffraction, refraction into glass, a lens and a mirror focusing waves, and the Doppler effect up to a sonic boom. Change the wavelength, slit sizes, refractive index and source speed.

**Model.** The 2D scalar wave equation solved with finite differences; glass slows the waves, walls reflect them, the borders absorb them.

### Scenarios

| Scenario | Link |
|---|---|
| Young's double slit (interference) | `#waves/doubleSlit` |
| Single slit (diffraction) | `#waves/singleSlit` |
| Two sources (interference pattern) | `#waves/twoSources` |
| Refraction into a glass slab (Snell's law) | `#waves/refraction` |
| A convex lens focuses a plane wave | `#waves/lens` |
| A parabolic mirror focuses waves | `#waves/mirror` |
| Doppler effect and the sonic boom | `#waves/doppler` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Steps per frame | `stepsPerFrame` | 1 – 20 | 6 |
| Wavelength λ (cells) | `lambda` | 5 – 40 | 12 |
| Source strength | `amplitude` | 0.1 – 2 | 1 |
| Slit width a (cells) | `slitWidth` | 2 – 40 | 6 |
| Slit separation d (cells) | `slitSep` | 6 – 80 | 30 |
| Refractive index of glass n | `index` | 1 – 3 | 1.5 |
| Moving source speed (× wave speed) | `mach` | 0 – 2 | 0.6 |
| Show | `view` | Wave (crests red, troughs blue), Intensity (time-averaged brightness) | Wave (crests red, troughs blue) |
| Show the screen (intensity at the right) | `screen` | on / off | on |

### Things you can add

- Point source
- Wall (paint)
- Glass (paint)
- Drop a pebble (one ripple)

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Make a splash** (hold Shift or tick Invert: **Calm the water**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Wavelength λ |  |
| Wave energy in the tank | ✓ |
| Brightest point on the screen | ✓ |
| Fringe spacing λL/d (predicted) |  |

### Equations

1. ∂²u/∂t² = (c/n)²·∇²u
2. u(t+Δt) = 2u(t) − u(t−Δt) + (cΔt/n Δx)²·∇²u, with cΔt/Δx = 0.5
3. Wavelength λ, frequency f = c/λ; inside glass the wavelength shrinks to λ/n
4. Snell's law: sin θ₁ = n·sin θ₂; thin lens: 1/f = (n − 1)(1/R₁ + 1/R₂)
5. Double slit: bright fringes every Δy ≈ λL/d; single slit: first dark band at sin θ = λ/a
6. Doppler: f′ = f/(1 ∓ v/c) ahead/behind; Mach cone half-angle sin α = c/v

### Simplifications

- Two-dimensional, scalar waves (no polarisation); one grid cell per length unit.
- Walls reflect perfectly (u = 0); glass is lossless with a sharp, staircase edge.
- Sources add a sinusoidal displacement to a few cells (soft sources), so they do not scatter waves.
- Absorbing borders damp outgoing waves; a little reflection remains for very long wavelengths.

### Further reading

- Hecht, Optics (5th ed.)
- Young (1804), the double-slit experiment
- Taflove & Hagness, Computational Electrodynamics: The FDTD Method

<a id="electro"></a>

## Electricity & Magnetism

**Category:** Classical · **Link:** `#electro` · **Time unit:** s

Charges, fields and forces: field lines and equipotentials of a dipole, a capacitor bending an electron beam, charges circling in a magnetic field, a mass spectrometer sorting ions, and currents in wires attracting and repelling. Change charges, field strengths and masses.

**Model.** Coulomb fields of point charges and the Lorentz force on moving charges; magnetic fields and forces of straight currents.

### Scenarios

| Scenario | Link |
|---|---|
| Dipole: field lines and equipotentials | `#electro/dipole` |
| Two like charges repel | `#electro/like` |
| Capacitor deflects an electron beam | `#electro/capacitor` |
| Charges circling in a magnetic field | `#electro/cyclotron` |
| Mass spectrometer sorts ions by mass | `#electro/spectrometer` |
| Currents in wires attract and repel | `#electro/wires` |
| Coulomb's law: a crowd of free charges | `#electro/coulomb` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Time speed | `speed` | 0.05 – 5 (log scale) | 1 |
| Magnetic field B out of the page (− = into) | `B` | -3 – 3 | 0 |
| Uniform electric field Eₓ | `Ex` | -5 – 5 | 0 |
| Uniform electric field E_y (down +) | `Ey` | -5 – 5 | 0 |
| Coulomb constant k | `k` | 0 – 5 | 1 |
| Free charges push and pull each other | `mutual` | on / off | on |
| Friction (1/s) | `friction` | 0 – 3 | 0 |
| Beam speed | `beamSpeed` | 1 – 40 | 14 |
| Show | `show` | Field lines + potential, Electric field lines, Potential (equipotential contours), Field arrows (E and wire B), Charges only | Field lines + potential |
| Trails | `trails` | on / off | on |

### Things you can add

- Fixed + charge
- Fixed − charge
- Free + charge (proton-like)
- Free − charge (electron-like)
- Wire, current out of the page ⊙
- Wire, current into the page ⊗

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Speed up charges** (hold Shift or tick Invert: **Slow down**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Charges (fixed / free) |  |
| Total charge |  |
| Kinetic energy | ✓ |
| Total energy (KE + PE) | ✓ |

### Equations

1. Coulomb: E = k·q·r̂/r² (softened over 0.8 units); V = k·q/r; F = q·E
2. Lorentz force: F = q·(E + v × B), integrated with the Boris method
3. Circle in a uniform field: r = m·v/(|q|·B), period T = 2π·m/(|q|·B)
4. Straight wire: B = μ₀I/(2πr) around it; parallel currents attract with F/L = μ₀I₁I₂/(2πd)
5. Energy: ½Σmv² + Σ k·qᵢqⱼ/rᵢⱼ − Σ q·E_ext·r is conserved without friction (B does no work)

### Simplifications

- Units are scaled (k = 1); charges and distances are in simulation units, not coulombs and metres.
- Charges move in the plane; the magnetic field of the B slider points straight out of (or into) the page.
- Wires run perpendicular to the page, so their magnetic field lies in the plane; it acts on other wires, not on the moving charges.
- No radiation, no relativistic effects, no induction: fields are set up instantly (electrostatics and magnetostatics).

### Further reading

- Purcell & Morin, Electricity and Magnetism (3rd ed.)
- Griffiths, Introduction to Electrodynamics
- Boris (1970), relativistic plasma simulation — the particle pusher

<a id="weather"></a>

## Weather & Atmosphere

**Category:** Earth · **Link:** `#weather` · **Time unit:** s

A vertical slice of the atmosphere: sunlight heats the ground, warm air rises, water vapour condenses into clouds and rain. Build mountains and lakes, add moisture, push the wind or heat a bubble of air to trigger a storm.

**Model.** A 32 km × 16 km vertical slice of the lower atmosphere (128 × 64 cells of 250 m) solved as a stable fluid with heat and moisture.

### Scenarios

| Scenario | Link |
|---|---|
| Sunny day over land (cumulus) | `#weather/sunny` |
| Coastline sea breeze | `#weather/seaBreeze` |
| Orographic rain over a mountain | `#weather/mountain` |
| Thunderstorm (humid, unstable) | `#weather/storm` |
| Clear night | `#weather/night` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Speed (steps/frame) | `stepsPerFrame` | 1 – 30 | 5 |
| Time step (s) | `dt` | 1 – 8 | 5 |
| Solar heating | `sun` | 0 – 3 | 1 |
| Day/night cycle | `cycle` | on / off | on |
| Background wind (m/s) | `wind` | -20 – 20 | 0 |
| Lapse stability (K/km) | `stability` | 0 – 8 | 3 |
| Soil moisture | `soil` | 0 – 1 | 0.2 |
| Display | `view` | Clouds & rain, Temperature anomaly, Relative humidity, Wind speed | Clouds & rain |
| Wind arrows | `arrows` | on / off | off |

### Things you can add

- Moist air
- Cloud droplets
- Raise mountain
- Lake / sea surface
- Dry land surface

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Heat air** (hold Shift or tick Invert: **Cool air**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Time of day |  |
| Cloud cover (%) | ✓ |
| Strongest updraft (m/s) | ✓ |
| Rain rate (mm/h) |  |
| Total rain (mm) |  |
| Mean surface air (°C) |  |

### Equations

1. Semi-Lagrangian advection + pressure projection (incompressible Boussinesq flow)
2. Buoyancy: b = g·(θ′/θ₀ + 0.61 q_v − q_c − q_r)
3. Condensation when q_v > q_sat(T, p), releasing latent heat L_v/c_p · Δq
4. Warm rain: cloud water autoconverts and accretes into falling rain

### Simplifications

- 2D slice: no Coriolis force, fronts or large-scale weather systems.
- Warm-rain microphysics only: no ice, hail or lightning; “snow” is rain falling into sub-freezing air.
- Collocated grid with numerical diffusion; turbulence is not resolved.
- Surface heating follows a prescribed day/night cycle; radiation is not computed.

### Further reading

- Stam (1999), Stable Fluids
- Kessler (1969), warm-rain parameterisation
- Houze, Cloud Dynamics

<a id="climate"></a>

## Global Climate

**Category:** Earth · **Link:** `#climate` · **Time unit:** yr

An energy-balance model of Earth: sunlight, greenhouse gases, ice–albedo feedback and heat transport set the temperature of every latitude. Change CO₂, the Sun or the tilt of the axis, paint deserts, forests or ice, and look for tipping points such as Snowball Earth.

**Model.** A latitude-resolved diffusive energy-balance model of Earth’s zonal-mean surface temperature.

### Scenarios

| Scenario | Link |
|---|---|
| Pre-industrial Earth (280 ppm) | `#climate/preindustrial` |
| Today (420 ppm) | `#climate/today` |
| Doubled CO₂ (560 ppm) | `#climate/doubled` |
| Ice age (180 ppm) | `#climate/iceAge` |
| Snowball Earth (faint young Sun) | `#climate/snowball` |
| Hothouse (1500 ppm) | `#climate/hothouse` |
| No axial tilt | `#climate/noTilt` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Time speed (yr/s) | `yearsPerSecond` | 0.05 – 50 (log scale) | 2 |
| CO₂ (ppm) | `co2` | 100 – 5000 (log scale) | 280 |
| Solar constant (W/m²) | `solar` | 1100 – 1600 | 1361 |
| Axial tilt (°) | `obliquity` | 0 – 90 | 23.44 |
| Heat transport (W/m²/K) | `transport` | 0 – 2 | 0.4 |
| Ice albedo | `iceAlbedo` | 0.3 – 0.8 | 0.62 |
| Ice-free albedo (clouds etc.) | `baseAlbedo` | 0.15 – 0.5 | 0.3 |
| Seasonal cycle | `seasons` | on / off | on |

### Things you can add

- Paint ocean
- Paint forest
- Paint grassland
- Paint desert
- Paint ice sheet

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Heat region** (hold Shift or tick Invert: **Cool region**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Month |  |
| Global mean (°C) | ✓ |
| Equator (°C) |  |
| North pole (°C) |  |
| South pole (°C) |  |
| Ice edge latitude (°) | ✓ |
| CO₂ forcing (W/m²) |  |

### Equations

1. C ∂T/∂t = S(x,t)·(1 − α(T)) − (A + B·T) + ∂/∂x[D(1 − x²) ∂T/∂x],  x = sin(latitude)
2. A = 200 W/m² − ΔF_CO₂,  B = 2.09 W/m²/K
3. ΔF_CO₂ = 5.35 · ln(CO₂ / 280 ppm) W/m²
4. Albedo α = α_open + (α_ice − α_open)·½[1 − tanh((T + 10 °C) / 8 K)]: more ice the colder it is

### Simplifications

- One dimension (latitude): no land/ocean split, continents, clouds or ocean currents.
- Climate sensitivity is ~3 K per CO₂ doubling, set by B and the ice feedback.
- Ice cover is a smooth function of temperature (an 8 K wide transition), standing in for partial and seasonal sea ice.
- Seasons come from daily-mean insolation with axial tilt; the orbit is circular.

### Further reading

- Budyko (1969); Sellers (1969), energy-balance models
- North (1975; 1981), diffusive EBM
- Myhre et al. (1998), CO₂ radiative forcing

<a id="cell"></a>

## Cell Biology

**Category:** Life · **Link:** `#cell` · **Time unit:** s

Inside a living cell: diffusion through the membrane, osmosis that swells or shrinks the cell, ion channels and ATP-powered pumps that create the membrane potential, and mitochondria that burn glucose with oxygen. Add molecules and proteins, poison the cell or feed it.

**Model.** A single animal cell. Each particle stands for many molecules, and time is accelerated.

### Scenarios

| Scenario | Link |
|---|---|
| Cellular respiration | `#cell/respiration` |
| Diffusion: gases vs. glucose | `#cell/diffusion` |
| Resting membrane potential | `#cell/neuron` |
| Osmosis: cell in fresh water (bursts) | `#cell/hypotonic` |
| Osmosis: cell in syrup (shrinks) | `#cell/hypertonic` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Time speed (×) | `speed` | 0.1 – 10 (log scale) | 1 |
| Temperature (°C) | `temperature` | 0 – 60 | 37 |
| Water permeability (aquaporins) | `waterPerm` | 0 – 5 | 1 |
| Pump rate (cycles/s per pump) | `pumpRate` | 0 – 10 | 3 |
| Basal ATP use (ATP/s) | `metabolism` | 0 – 50 | 4 |
| Membrane strength (burst at × radius) | `strength` | 1.1 – 2 | 1.4 |
| Show membrane proteins | `showProteins` | on / off | on |

### Things you can add

- Oxygen (O₂) ×10
- Carbon dioxide (CO₂) ×10
- Glucose ×10
- Sodium ion (Na⁺) ×10
- Potassium ion (K⁺) ×10
- Urea (permeant) ×10
- Sucrose (impermeant) ×10
- Lactate ×10
- Na⁺/K⁺ pump (uses ATP) (on membrane)
- K⁺ leak channel (on membrane)
- Na⁺ channel (on membrane)
- Glucose transporter (GLUT) (on membrane)
- Mitochondrion (inside cell)

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Feed ATP** (hold Shift or tick Invert: **Poison (drain ATP)**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Cell status |  |
| Volume vs. normal (%) |  |
| ATP | ✓ |
| Membrane potential (mV) | ✓ |
| Glucose inside / outside |  |
| O₂ inside / outside |  |
| CO₂ inside / outside |  |
| K⁺ inside / outside |  |
| Na⁺ inside / outside |  |

### Equations

1. Brownian motion: Δx ~ N(0, 2D·Δt)
2. Membrane as a capacitor: V_m = (cations inside − fixed anions)·e / C, starting at the GHK resting value (RT/F)·ln[(P_K[K⁺]_o + P_Na[Na⁺]_o) / (P_K[K⁺]_i + P_Na[Na⁺]_i)], P_K : P_Na = 1 : 0.04
3. Ion crossing against the voltage succeeds with Boltzmann probability exp(−z·e·V_m / kT)
4. Osmosis: water flux ∝ Σ σ·(c_in − c_out); volume follows (σ = 0 for solutes that equilibrate: gases, urea, glucose via GLUT)
5. Respiration: glucose + O₂ → ATP + CO₂;  Na⁺/K⁺ pump: 1 ATP moves 3 Na⁺ out and 2 K⁺ in

### Simplifications

- Gases cross the lipid bilayer; ions and sugars need channels or transporters. Na⁺ leaks in slowly; the pump only cycles when it has Na⁺ to export.
- Fixed negative charges (proteins) inside the cell hold K⁺ in (Donnan effect); one ion of charge shifts the voltage by 2 mV in this model.
- The cell bursts when its radius exceeds the membrane-strength limit; there is no cytoskeleton or cell wall.
- No cell division, gene expression or enzyme kinetics yet.
- Stoichiometry is simplified (real respiration yields ~30 ATP per glucose).

### Further reading

- Goldman (1943); Hodgkin & Katz (1949), membrane potential
- Alberts et al., Molecular Biology of the Cell
- Skou (1957), the Na⁺/K⁺-ATPase

<a id="dna"></a>

## DNA & Genes

**Category:** Life · **Link:** `#dna` · **Time unit:** s

The double helix base by base: base pairing and melting, a replication fork with leading and lagging strands, and a gene being transcribed into mRNA and translated into protein. Mutate bases, insert or delete them, damage DNA with UV light and watch repair.

**Model.** A short stretch of B-DNA at base-pair resolution. Each enzyme follows simple rules, and enzymes are slowed so you can watch them.

### Scenarios

| Scenario | Link |
|---|---|
| The double helix | `#dna/helix` |
| Melting: A–T-rich vs. G–C-rich DNA | `#dna/melting` |
| Replication fork | `#dna/replication` |
| Gene → mRNA → protein (β-globin) | `#dna/expression` |
| Sickle-cell mutation (one base changed) | `#dna/sickle` |
| UV damage blocks transcription | `#dna/uv` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Time speed (×) | `speed` | 0.1 – 10 (log scale) | 1 |
| Temperature (°C) | `temperature` | 0 – 110 | 37 |
| Salt, Na⁺ (mM) | `salt` | 10 – 1000 (log scale) | 150 |
| Drawing | `view` | Double helix, Flat ladder (read the bases) | Double helix |
| Replication fork speed (nt/s) | `forkSpeed` | 1 – 40 | 6 |
| Okazaki fragment length (nt) | `okazaki` | 6 – 40 | 14 |
| Polymerase error rate (per nt) | `errorRate` | 0.000001 – 0.2 (log scale) | 0.01 |
| Proofreading (100× fewer errors) | `proofreading` | on / off | on |
| Mismatch repair | `mismatchRepair` | on / off | on |
| Transcription speed (nt/s) | `txRate` | 1 – 60 | 12 |
| Translation speed (codons/s) | `tlRate` | 0.5 – 20 | 3 |
| Transcription starts (per min, strong promoter) | `initiation` | 0 – 30 | 8 |
| Ribosome loading (per mRNA per min) | `ribosomes` | 0 – 60 | 20 |
| mRNA half-life (s) | `mrnaLife` | 5 – 300 | 60 |
| DNA repair (per lesion per min) | `repair` | 0 – 20 | 2 |

### Things you can add

- Insert base pair A–T
- Insert base pair T–A
- Insert base pair G–C
- Insert base pair C–G
- RNA polymerase (binds the promoter)
- Ribosome (on the nearest mRNA)
- Start replication (from the left end)
- Nucleotides (dNTP) ×100

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **UV light (thymine dimers)** (hold Shift or tick Invert: **Repair light (photolyase)**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Status |  |
| Length (bp) |  |
| G–C content (%) |  |
| Predicted melting point (°C) |  |
| Melted base pairs (%) | ✓ |
| Mismatched pairs |  |
| Thymine dimers (UV damage) |  |
| mRNA made |  |
| Proteins made | ✓ |

### Equations

1. B-DNA: 0.34 nm rise per base pair, 10.5 bp per turn, 2 nm diameter
2. Pair opening (Metropolis): ΔG_closed = ΔH·(1 − T/T_i) per pair + J = 4 kT per boundary between paired and melted DNA
3. Local melting point T_i = 81.5 + 16.6·log₁₀[Na⁺] °C (+41 for G–C); predicted Tm = 81.5 + 16.6·log₁₀[Na⁺] + 0.41·%GC (long-DNA limit)
4. Replication: error rate ε per nucleotide, ×1/100 with proofreading; mismatch repair corrects the new strand
5. Promoter strength = (matches to TTGACA + TATAAT ÷ 12)⁴; ribosome loading ∝ (best match to AGGAGG ÷ 6)³
6. Translation: standard genetic code from the first AUG after the ribosome binding site to the first stop codon

### Simplifications

- The strands are tethered: melted DNA always re-anneals in register, so there is no strand-separation entropy and short DNA melts near the long-DNA Tm (free oligonucleotides melt lower, by about 675/N °C). No supercoiling.
- ΔH ≈ 35 kJ/mol for every pair; real nearest-neighbour energies depend on the neighbouring pairs.
- One replication fork moves right from the left end (a real origin fires two). The RNA primers at the very ends are never replaced: the end-replication problem that telomeres solve.
- Enzymes are 10–100× slower than real ones (E. coli DNA polymerase ~1000 nt/s, RNA polymerase ~50 nt/s, ribosomes ~15 amino acids/s).
- Transcription and translation are coupled, as in bacteria. The gene is the start of human β-globin (HBB) behind a bacterial promoter, as on an expression plasmid; no introns, splicing or protein folding.
- Termination happens at the annotated terminator. UV only makes thymine dimers; repair is a fixed rate per lesion, 10× faster under a stalled RNA polymerase (transcription-coupled repair).

### Further reading

- Watson & Crick (1953); Franklin & Gosling (1953)
- Marmur & Doty (1962); Schildkraut & Lifson (1965), DNA melting
- SantaLucia (1998), nearest-neighbour thermodynamics of DNA
- Okazaki et al. (1968), discontinuous DNA replication
- Ingram (1957), the sickle-cell haemoglobin mutation; Alberts et al., Molecular Biology of the Cell

<a id="evolution"></a>

## Natural Selection

**Category:** Life · **Link:** `#evolution` · **Time unit:** generations

Evolution you can watch: moths evolve camouflage when birds hunt them (the peppered moth), populations in two habitats drift apart, small populations lose genes by chance, and bacteria evolve antibiotic resistance step by step across a plate of drugs.

**Model.** Individual-based population genetics: births with inheritance and mutation, deaths from crowding, predation or drugs.

### Scenarios

| Scenario | Link |
|---|---|
| Camouflage: light moths on dark bark | `#evolution/camouflage` |
| Peppered moth: soot darkens the trees, then clears | `#evolution/industrial` |
| Two habitats: one population splits | `#evolution/habitats` |
| Genetic drift in a small population | `#evolution/drift` |
| Hardy–Weinberg equilibrium | `#evolution/hardy` |
| Antibiotic resistance on a drug plate | `#evolution/resistance` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Speed (generations per second) | `speed` | 0.05 – 5 (log scale) | 0.6 |
| Bark darkness | `bark` | 0 – 1 | 0.85 |
| Bird predation | `predation` | 0 – 10 | 1.5 |
| Mutation size σ | `mutation` | 0 – 0.2 | 0.04 |
| Carrying capacity K | `K` | 10 – 2000 | 300 |
| Barrier between the two halves | `barrier` | on / off | off |
| Mate choice (prefer similar darkness) | `choosy` | 0 – 1 | 0 |
| Antibiotic strength | `drug` | 0 – 2 | 1 |
| Cost of resistance | `cost` | 0 – 0.6 | 0.35 |
| Colour individuals by | `colorBy` | Darkness / resistance, Genotype AA / Aa / aa | Darkness / resistance |

### Things you can add

- Light moth
- Dark moth
- Group of 20 moths
- Resistant bacterium

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Feed (more births)** (hold Shift or tick Invert: **Cull**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Moths | ✓ |
| Mean darkness | ✓ |
| Spread (standard deviation) |  |
| Bark darkness |  |
| Mean darkness, left half |  |
| Mean darkness, right half |  |
| Eaten by birds |  |
| Frequency of allele A (p) |  |
| Heterozygotes Aa (fraction) |  |
| AA / Aa / aa (Hardy–Weinberg) |  |
| Births / deaths so far |  |

### Equations

1. Birth rate 1.25 per generation; death rate 0.1 + 1.15·N/K (crowding) + predation·(darkness − bark)²
2. Child darkness = mean of the parents + Gaussian mutation (σ); one allele of the A/a gene from each parent
3. Hardy–Weinberg: with random mating and no selection, AA : Aa : aa = p² : 2pq : q²
4. Genetic drift: the allele frequency p wanders by about √(p(1−p)/2N) per generation and eventually fixes
5. Bacteria: birth b·(1 − cost·r)·(1 − local crowding); death when the drug exceeds the resistance r

### Simplifications

- Time is measured in generations (an individual lives about one generation).
- Moths are diploid and mate with a nearby partner; bacteria divide without sex.
- Birds find a moth with a probability that grows with the square of its contrast against the bark beneath it.
- Darkness is controlled by many genes of small effect (a continuous trait); the A/a gene has no effect on fitness.

### Further reading

- Kettlewell (1955) and Cook et al. (2012), selection on the peppered moth
- Baym et al. (2016), the MEGA-plate: spatiotemporal microbial evolution
- Hartl & Clark, Principles of Population Genetics

<a id="neuron"></a>

## Neurons & Action Potentials

**Category:** Life · **Link:** `#neuron` · **Time unit:** ms

How nerve cells signal: sodium and potassium channels open and close to fire an all-or-nothing spike, the spike travels down the axon (much faster with myelin), rests through a refractory period, and crosses synapses where inputs add up or cancel.

**Model.** Hodgkin–Huxley membrane equations in a chain of compartments (cable equation), with synapses as conductances that open after a delay.

### Scenarios

| Scenario | Link |
|---|---|
| One action potential: channels and gates | `#neuron/spike` |
| Steady current: a train of spikes | `#neuron/train` |
| A spike travelling along an axon | `#neuron/axon` |
| Myelin: saltatory conduction vs. a bare axon | `#neuron/myelin` |
| Refractory period: paired pulses | `#neuron/refractory` |
| Synapses: two inputs add up | `#neuron/summation` |
| A ring of neurons that keeps firing | `#neuron/ring` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Speed (ms of neuron time per second) | `speed` | 0.5 – 100 (log scale) | 10 |
| Stimulus current (µA/cm²) | `amp` | 0 – 50 | 10 |
| Pulse width (ms) | `width` | 0.1 – 10 | 1 |
| Time between pulses (ms) | `interval` | 1 – 100 | 40 |
| Sodium conductance g_Na (mS/cm²) | `gNa` | 0 – 240 | 120 |
| Potassium conductance g_K (mS/cm²) | `gK` | 0 – 72 | 36 |
| Leak conductance g_L (mS/cm²) | `gL` | 0 – 2 | 0.3 |
| Temperature (°C) | `temp` | 0 – 40 | 6.3 |
| Axon diameter (× squid axon) | `diam` | 0.2 – 4 | 1 |
| Synapse strength (×) | `synW` | 0 – 3 | 1 |

### Things you can add

- Neuron
- Myelinated neuron
- Stimulating electrode

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Depolarise (excite)** (hold Shift or tick Invert: **Hyperpolarise (inhibit)**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Voltage: Soma (mV) | ✓ |
| Voltage: Axon end (mV) |  |
| Na activation gate m | ✓ |
| Na inactivation gate h | ✓ |
| K activation gate n | ✓ |
| Sodium current (µA/cm², inward < 0) |  |
| Potassium current (µA/cm²) |  |
| Stimulus current now (µA/cm²) |  |
| Firing rate, Soma (Hz) |  |
| Spikes so far (first probe cell) |  |
| Conduction speed, axon (m/s) |  |
| Conduction speed, second axon (m/s) |  |
| Neurons / synapses |  |

### Equations

1. C·dV/dt = −g_Na·m³h·(V − E_Na) − g_K·n⁴·(V − E_K) − g_L·(V − E_L) + I_axial + I_stim + I_syn
2. dx/dt = φ·(α_x(V)·(1 − x) − β_x(V)·x) for the gates x = m, h, n; φ = 3^((T − 6.3 °C)/10)
3. I_axial = g_a·(V_{i−1} − 2V_i + V_{i+1}), g_a ∝ axon diameter (cable equation)
4. Conduction speed ∝ √diameter without myelin; myelin lowers the capacitance between nodes of Ranvier
5. I_syn = g_syn(t)·(E_syn − V), g_syn jumps by w after each presynaptic spike and decays with τ = 2 ms (excitatory) or 6 ms (inhibitory)

### Simplifications

- Units follow the squid giant axon: mV, ms, µA/cm² and mS/cm²; each compartment is 0.5 mm long.
- The soma is an isopotential patch with 15 times the area of an axon compartment, joined to the axon through a narrow hillock.
- Myelin is modelled as internodes with 2 % of the normal capacitance and leak and no voltage-gated channels.
- Voltage is solved implicitly (backward Euler along the cable); the gates use the exact exponential update.
- Synapses are lumped at the soma of the target cell; transmitter release is not modelled.

### Further reading

- Hodgkin & Huxley (1952), J. Physiol. 117, 500–544
- Dayan & Abbott, Theoretical Neuroscience, ch. 5–6
- Kandel et al., Principles of Neural Science, ch. 7–9

<a id="ecosystem"></a>

## Ecosystem & Evolution

**Category:** Life · **Link:** `#ecosystem` · **Time unit:** days

Predators, prey and plants with heritable genes. Watch population cycles and natural selection; change climate, food supply or mutation rate, edit an animal’s genes, feed regions or cause droughts.

**Model.** Agent-based food web of grass, herbivores and carnivores with heritable, mutating genes.

### Scenarios

| Scenario | Link |
|---|---|
| Balanced predator–prey | `#ecosystem/balanced` |
| Prey only (grazing pressure) | `#ecosystem/prey` |
| Fertile islands in a desert | `#ecosystem/islands` |
| Fast predator invasion | `#ecosystem/invasion` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Steps per frame | `speed` | 1 – 20 | 3 |
| Plant growth rate | `growth` | 0 – 0.1 | 0.02 |
| Seasonal variation | `seasons` | 0 – 1 | 0.4 |
| Temperature (°C) | `temperature` | -10 – 45 | 20 |
| Mutation rate | `mutation` | 0 – 0.5 | 0.08 |
| Energy per unit of plants | `plantEnergy` | 5 – 60 | 20 |
| Predator energy gain | `huntEfficiency` | 0.1 – 1 | 0.5 |
| Immigration from outside | `immigration` | on / off | on |
| Population cap | `maxPop` | 100 – 3000 | 1500 |
| Colour animals by | `colorBy` | Species, Speed gene, Size gene, Energy | Species |

### Things you can add

- Herbivore (rabbit)
- Carnivore (fox)
- Herd of 10 herbivores
- Pack of 4 carnivores
- Plant patch

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Feed / fertilise** (hold Shift or tick Invert: **Drought / starve**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Herbivores | ✓ |
| Carnivores | ✓ |
| Plant cover (%) |  |
| Avg herbivore speed |  |
| Avg carnivore speed |  |
| Avg herbivore size |  |
| Avg carnivore size |  |
| Latest generation |  |
| Season |  |

### Equations

1. Metabolic cost per day ∝ b·size^0.75 + 0.2·speed² + sensing + effort while chasing or fleeing (b = 0.5 for prey, 0.35 for predators, which idle cheaply between meals)
2. Energy reserves are capped at max(200·size, 1.25 × breeding threshold): fat stores scale with body size
3. Capture odds per tick ∝ size ratio ÷ (1 + rival predators nearby) (predator interference); handling time ∝ prey size
4. Reproduction when energy exceeds a threshold ∝ size / fertility; offspring genes = parent genes × (1 + mutation noise)
5. Grass regrows logistically on a grid, modulated by season and temperature

### Simplifications

- Asexual reproduction; no mating, social behaviour or disease.
- Prey notice a stalking predator with a delay and predators pounce at close range; prey younger than 30 days stay hidden (a refuge). These stabilising mechanisms let both species persist without immigration in the balanced scenario.
- Optional immigration re-seeds species native to the world if they die out (needed in the harsher islands and invasion scenarios).
- Selection is emergent: no fitness function is coded.

### Further reading

- Lotka (1925); Volterra (1926), predator–prey dynamics
- Kleiber (1932), metabolic scaling
- Grimm & Railsback, Individual-based Modeling and Ecology

<a id="epidemic"></a>

## Epidemic Spread

**Category:** Life · **Link:** `#epidemic` · **Time unit:** days

Disease transmission between individuals (SEIR model). Tune infectiousness, incubation, mortality, distancing and quarantine; vaccinate regions or seed new outbreaks and watch the epidemic curve.

**Model.** Agent-based SEIR epidemic: people travel between home and shared hubs and infect others within a contact radius.

### Scenarios

| Scenario | Link |
|---|---|
| Town outbreak | `#epidemic/town` |
| With social distancing | `#epidemic/distanced` |
| 60% vaccinated | `#epidemic/vaccinated` |
| Waning immunity (endemic) | `#epidemic/endemic` |

### Parameters

| Parameter | Link key | Range | Default |
|---|---|---|---|
| Steps per frame | `speed` | 1 – 20 | 3 |
| Contact radius | `radius` | 2 – 20 | 7 |
| Transmission chance / contact-day | `beta` | 0 – 2 | 0.6 |
| Incubation (days) | `incubation` | 0 – 14 | 4 |
| Infectious period (days) | `infectious` | 1 – 30 | 8 |
| Fatality rate | `mortality` | 0 – 0.5 | 0.02 |
| Immunity lasts (days, 0 = forever) | `waning` | 0 – 365 | 0 |
| Social distancing | `distancing` | 0 – 1 | 0 |
| Quarantine symptomatic | `quarantine` | on / off | off |
| Mobility | `mobility` | 0 – 3 | 1 |
| Imported cases (per 100 days) | `importation` | 0 – 20 | 0 |

### Things you can add

- Healthy person
- Infected person
- Crowd of 30

### Tool meanings

| Tool | In this simulation |
|---|---|
| Energy | **Vaccinate** (hold Shift or tick Invert: **Infect**) |
| Add | Adds the kind chosen in *Object to add* (list above) |
| Inspect | Shows and edits the clicked object's properties |

### Statistics

| Statistic | Charted |
|---|---|
| Susceptible | ✓ |
| Exposed (incubating) |  |
| Infectious | ✓ |
| Recovered (immune) | ✓ |
| Vaccinated |  |
| Deceased | ✓ |

### Equations

1. P(infection per contact-day) = β·dt for each infectious neighbour within the contact radius
2. S → E → I → R (or D with the fatality rate); R → S after the waning period
3. Basic reproduction number R₀ ≈ β · contacts per day · infectious period

### Simplifications

- Fixed incubation and infectious periods (no distributions).
- Everyone is equally susceptible; there are no age groups or households.
- Distancing makes a share of people stay home; quarantine isolates symptomatic cases after one day.
- Vaccination gives full, permanent protection.

### Further reading

- Kermack & McKendrick (1927), compartmental epidemic models
- Anderson & May, Infectious Diseases of Humans

<a id="lessons-and-challenges"></a>

## Lessons and challenges

| Title | Type | Simulation | Steps | Link | Summary |
|---|---|---|---|---|---|
| The greenhouse effect | lesson | Global Climate | 4 | `#learn/greenhouse` | Double CO₂ and watch the planet warm until it balances again. |
| Flattening the curve | lesson | Epidemic Spread | 4 | `#learn/flatten-curve` | Let an outbreak take off, then bend the curve with distancing and quarantine. |
| Light from atoms | lesson | Atomic Structure | 3 | `#learn/hydrogen-light` | Excite hydrogen with photons, ionise it, then turn it into helium. |
| Where does the energy go? | lesson | Mechanics Lab | 3 | `#learn/energy-conservation` | Kinetic and potential energy trade places; drag turns them into heat. |
| Osmosis | lesson | Cell Biology | 4 | `#learn/osmosis` | See a cell swell and burst in fresh water, then shrink in syrup. |
| Who keeps whom in check? | lesson | Ecosystem & Evolution | 4 | `#learn/predator-prey` | Remove the predators and watch the prey population explode. |
| Why planets orbit | lesson | Gravity & Orbits | 4 | `#learn/kepler` | Push Earth off its circle and see Kepler’s laws at work. |
| The lives of stars | lesson | Stellar Life Cycles | 4 | `#learn/star-lives` | Heavy stars live fast and die in supernovae; light ones fade slowly. |
| Solid, liquid, gas | lesson | Atoms & Molecules | 4 | `#learn/states-of-matter` | Cool argon until it condenses, then heat it back into a gas. |
| How clouds form | lesson | Weather & Atmosphere | 4 | `#learn/clouds` | Sunshine warms the ground, air rises and cools, and water vapour condenses. |
| Stop the outbreak | challenge | Epidemic Spread | 1 | `#learn/ring-vaccination` | End the epidemic while vaccinating under 30 % of people and keeping infections under 25 %. |
| Escape Snowball Earth | challenge | Global Climate | 2 | `#learn/escape-snowball` | Thaw a frozen planet, then find out whether it refreezes. |
| Transmute carbon | challenge | Atomic Structure | 1 | `#learn/carbon-dating` | Turn carbon-14 into nitrogen without touching its protons. |
| Launch a planet | challenge | Gravity & Orbits | 1 | `#learn/stable-orbit` | Put a new planet into a nearly circular orbit around a lone star. |
| Balance an ecosystem | challenge | Ecosystem & Evolution | 1 | `#learn/balance-ecosystem` | Keep foxes and rabbits alive for three years on scattered fertile islands, with no animals arriving from outside. |
| Make a thunderstorm | challenge | Weather & Atmosphere | 1 | `#learn/make-thunderstorm` | Turn a fair-weather sky into a downpour before the Sun sets. |
| Build molecules | challenge | Atoms & Molecules | 1 | `#learn/build-molecules` | Assemble water, ammonia and methane from loose atoms by hand. |
