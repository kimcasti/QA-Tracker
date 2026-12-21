import explorando from '../../assets/bugito/bugito-explorando.webp';
import casosDePrueba from '../../assets/bugito/bugito-casos-de-prueba.webp';
import dormido from '../../assets/bugito/bugito-dormido.webp';
import pensando from '../../assets/bugito/bugito-pensando.webp';
import sorpresa from '../../assets/bugito/bugito-sorpresa.webp';
import gracias from '../../assets/bugito/bugito-gracias.webp';
import computadora from '../../assets/bugito/bugito-computadora.webp';
import bienvenida from '../../assets/bugito/bugito-bienvenida.webp';
import celebrando from '../../assets/bugito/bugito-celebrando.webp';
import reconocimiento from '../../assets/bugito/bugito-reconocimiento.webp';
import despliegue from '../../assets/bugito/bugito-despliegue.webp';
import cafe from '../../assets/bugito/bugito-cafe.webp';
import mantenimiento from '../../assets/bugito/bugito-mantenimiento.webp';
import ninja from '../../assets/bugito/bugito-ninja.webp';
import owner from '../../assets/bugito/bugito-owner.webp';
import disenador from '../../assets/bugito/bugito-disenador.webp';
import agradecido from '../../assets/bugito/bugito-agradecido.webp';

export type BugitoPose =
  | 'explorando'
  | 'casos-de-prueba'
  | 'dormido'
  | 'pensando'
  | 'sorpresa'
  | 'gracias'
  | 'computadora'
  | 'bienvenida'
  | 'celebrando'
  | 'reconocimiento'
  | 'despliegue'
  | 'cafe'
  | 'mantenimiento'
  | 'ninja'
  | 'owner'
  | 'disenador'
  | 'agradecido';

export const BUGITO_POSES: Record<BugitoPose, { src: string; width: number; height: number }> = {
  explorando: { src: explorando, width: 263, height: 320 },
  'casos-de-prueba': { src: casosDePrueba, width: 187, height: 320 },
  dormido: { src: dormido, width: 208, height: 320 },
  pensando: { src: pensando, width: 161, height: 320 },
  sorpresa: { src: sorpresa, width: 154, height: 320 },
  gracias: { src: gracias, width: 165, height: 320 },
  computadora: { src: computadora, width: 201, height: 320 },
  bienvenida: { src: bienvenida, width: 186, height: 320 },
  celebrando: { src: celebrando, width: 218, height: 320 },
  reconocimiento: { src: reconocimiento, width: 265, height: 320 },
  despliegue: { src: despliegue, width: 234, height: 320 },
  cafe: { src: cafe, width: 167, height: 320 },
  mantenimiento: { src: mantenimiento, width: 197, height: 320 },
  ninja: { src: ninja, width: 238, height: 320 },
  owner: { src: owner, width: 240, height: 320 },
  disenador: { src: disenador, width: 219, height: 320 },
  agradecido: { src: agradecido, width: 197, height: 320 },
};
