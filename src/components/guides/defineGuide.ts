import { tr } from '../../i18n/format';
import type { BugitoPose } from '../bugito/poses';
import type { GuideStep, ProductGuide } from './guides';

interface GuideSpec {
  id: string;
  version: number;
  pose: BugitoPose;
  /** Segmento de las claves de texto: `settings.guides.<textKey>.…`. */
  textKey: string;
  /** Pasos con su id estable y cuántos puntos de lista tiene cada uno. */
  steps: ReadonlyArray<{ id: string; items?: number }>;
}

/**
 * Crea una guía cuyos textos se resuelven al leerlos (con `tr`), así siguen el idioma activo
 * aunque la guía sea una constante de módulo. Los ids, la versión y la pose no se traducen.
 */
export function defineGuide(spec: GuideSpec): ProductGuide {
  const key = (suffix: string) => `settings.guides.${spec.textKey}.${suffix}`;
  return {
    id: spec.id,
    version: spec.version,
    pose: spec.pose,
    get title() {
      return tr(key('title'));
    },
    get label() {
      return tr(key('label'));
    },
    get steps(): GuideStep[] {
      return spec.steps.map(step => ({
        id: step.id,
        get title() {
          return tr(key(`${step.id}.title`));
        },
        get body() {
          return tr(key(`${step.id}.body`));
        },
        get items() {
          return step.items
            ? Array.from({ length: step.items }, (_, index) => tr(key(`${step.id}.item_${index + 1}`)))
            : undefined;
        },
      }));
    },
  };
}
