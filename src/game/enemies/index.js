import { Thrall } from './thrall.js';
import { Acolyte } from './acolyte.js';
import { Gargoyle } from './gargoyle.js';
import { Brute } from './brute.js';

export const ENEMY_TYPES = { thrall: Thrall, acolyte: Acolyte, gargoyle: Gargoyle, brute: Brute };
export function createEnemy(game, type, x, y, z, opts = {}) {
  const C = ENEMY_TYPES[type];
  if (!C) throw new Error('Unknown enemy type ' + type);
  return new C(game, x, y, z, opts);
}
