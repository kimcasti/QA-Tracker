import travieso from '../assets/pulgones/pulgon-travieso.webp';
import malicioso from '../assets/pulgones/pulgon-malicioso.webp';
import destructor from '../assets/pulgones/pulgon-destructor.webp';
import critico from '../assets/pulgones/pulgon-critico.webp';
import type { PulgonKind } from './bugHuntConfig';

export const PULGON_SRC: Record<PulgonKind, string> = { travieso, malicioso, destructor, critico };
