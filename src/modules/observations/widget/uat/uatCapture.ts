/** Captura de pantalla de un caso UAT: se edita antes de insertarla en su comentario. Lógica pura. */
import { permissionsOf, type UatSessionData } from './uatLogic';

/** El caso sigue en la sesión y admite añadirle una imagen. */
export function canAttachUatCapture(data: UatSessionData, caseId: string): boolean {
  const permissions = permissionsOf(data.session);
  return (
    !permissions.readOnly &&
    permissions.allowCommentEditing &&
    permissions.allowEvidenceUpload &&
    data.cases.some(item => item.documentId === caseId)
  );
}

/** Sin anotaciones se inserta la captura tal cual; con anotaciones, siempre la imagen aplanada. */
export function uatCaptureImage(original: string, result: { dataUrl: string; shapes: readonly unknown[] }): string {
  return result.shapes.length ? result.dataUrl : original;
}

/** Contenedor del botón de captura de un caso, para devolverle el foco al cerrar el editor. */
export function uatCaptureButtonId(caseId: string): string {
  return `uat-capture-${caseId}`;
}
