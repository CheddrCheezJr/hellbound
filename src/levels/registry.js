// The seven layers of HELLBOUND. Only THE GATE is built; the rest are registered for expansion.
import { GATE } from './gate.js';

export const LAYERS = [
  { id: 'gate', num: 'I', name: 'THE GATE', desc: 'The fortress at the mouth of Hell, and the warden who guards its first seal.', def: GATE, boss: 'The Gatekeeper' },
  { id: 'flesh', num: 'II', name: 'THE FLESH', desc: 'Living walls that breathe, bleed and remember the shape of their victims.', def: null, boss: 'The Matriarch' },
  { id: 'forge', num: 'III', name: 'THE FORGE', desc: 'Where the damned are melted down and hammered into the armies of the Throne.', def: null, boss: 'The Smith of Chains' },
  { id: 'silence', num: 'IV', name: 'THE SILENCE', desc: 'A drowned cathedral where sound itself is devoured.', def: null, boss: 'The Choir Without Mouths' },
  { id: 'crown', num: 'V', name: 'THE CROWN', desc: 'The court of the fallen nobility, endless in its cruelty and ceremony.', def: null, boss: 'The Regent' },
  { id: 'void', num: 'VI', name: 'THE VOID', desc: 'The edge of creation, where Hell unravels into nothing.', def: null, boss: 'The Unmade' },
  { id: 'throne', num: 'VII', name: 'THE THRONE', desc: 'At the bottom of everything, something waits to be dethroned.', def: null, boss: '???' },
];
export const getLayer = (id) => LAYERS.find((l) => l.id === id);
