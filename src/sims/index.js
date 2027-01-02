import { GravitySim } from './gravity.js';
import { StarsSim } from './stars.js';
import { AtomsSim } from './atoms.js';
import { WeatherSim } from './weather.js';
import { EcosystemSim } from './ecosystem.js';
import { EpidemicSim } from './epidemic.js';
import { ClimateSim } from './climate.js';
import { MechanicsSim } from './mechanics.js';
import { AtomSim } from './atom.js';
import { CellSim } from './cell.js';
import { DnaSim } from './dna.js';
import { ReactionsSim } from './reactions.js';
import { ThermoSim } from './thermo.js';
import { FluidsSim } from './fluids.js';
import { WavesSim } from './waves.js';
import { ElectroSim } from './electro.js';
import { EvolutionSim } from './evolution.js';
import { NeuronSim } from './neuron.js';

// Register new simulation modules here; the UI groups them by meta.category.
export const SIMULATIONS = [GravitySim, StarsSim, AtomSim, AtomsSim, ReactionsSim, ThermoSim, FluidsSim, MechanicsSim, WavesSim, ElectroSim, WeatherSim, ClimateSim, CellSim, DnaSim, EvolutionSim, NeuronSim, EcosystemSim, EpidemicSim];
