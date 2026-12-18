import type { TestPlan } from '../../types';
import type { LocalizedEvent } from './utils/eventTime';
import type { ProjectMarker } from './utils/projectMarkers';

/** Proyecto tal como lo pinta el calendario del workspace. */
export interface CalendarProject {
  key: string;
  documentId: string;
  name: string;
  archived: boolean;
  marker: ProjectMarker;
}

/** Un evento con su fecha y hora ya puestas en la zona de quien mira. */
export interface CalendarEntry {
  plan: TestPlan;
  local: LocalizedEvent;
  /** Solo se rellena en el calendario del workspace. */
  project?: CalendarProject;
}

/** Lo que el formulario necesita del workspace para elegir proyecto y consultar el directorio. */
export interface WorkspaceBoardContext {
  organizationDocumentId: string;
  /** Todos los proyectos de la organización (archivados incluidos). */
  projects: CalendarProject[];
  /** Proyecto preseleccionado al crear un evento. */
  preselectedProjectKey?: string;
}

export type CalendarScope = 'project' | 'workspace';

interface CalendarViewBaseProps {
  /** Decididos fuera del calendario, de forma independiente: crear y editar no son lo mismo. */
  canCreateEvents: boolean;
  canEditEvents: boolean;
}

export interface ProjectCalendarViewProps extends CalendarViewBaseProps {
  scope: 'project';
  projectId?: string;
}

export interface WorkspaceCalendarViewProps extends CalendarViewBaseProps {
  scope: 'workspace';
}

export type CalendarViewProps = ProjectCalendarViewProps | WorkspaceCalendarViewProps;
