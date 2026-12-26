import type { PlaceName } from '@ayam/game/places';
import { halaman } from './halaman';
import type { Scenery } from './kit';
import { pantai } from './pantai';
import { pasar } from './pasar';
import { sawah } from './sawah';

export const SCENERY: Record<PlaceName, Scenery> = { halaman, sawah, pantai, pasar };
