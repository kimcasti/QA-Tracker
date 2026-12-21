import { Http, toApiError } from '../config/http';
import { tr } from '../i18n/format';
import { parseDesignSystem, type DesignSystem } from './designSystem';

export type { DesignSystem } from './designSystem';

export type WireframeVersion = {
  id: string;
  status: 'generating' | 'completed' | 'partial' | 'error' | 'uncertain';
  createdAt: string;
  stitchUrl?: string;
  message?: string;
  flowSummary?: string;
  /** Solo si la versión se generó con una librería de diseño. */
  designSystem?: DesignSystem;
  screens: Array<{ id: string; title: string; imageDataUrl?: string }>;
};
export type WireframeGallery = { configured: boolean; versions: WireframeVersion[] };

export function safeStitchUrl(value?: string) {
  return typeof value === 'string' && /^https:\/\/stitch\.(?:withgoogle|google)\.com\/projects\/[A-Za-z0-9_-]{1,128}$/.test(value) ? value : undefined;
}
export function safeWireframeImage(value?: string) {
  return typeof value === 'string' && value.length <= 4_000_000 && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(value) ? value : undefined;
}
function parseVersion(value: unknown): WireframeVersion {
  const invalid = () => new Error(tr('project.services.invalid_wireframes_response'));
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid();
  const row = value as Record<string, unknown>;
  if (typeof row.id !== 'string' || !row.id ||
      !['generating', 'completed', 'partial', 'error', 'uncertain'].includes(row.status as string) ||
      typeof row.createdAt !== 'string' || !Number.isFinite(Date.parse(row.createdAt)) ||
      !Array.isArray(row.screens) || row.screens.length > 12 ||
      (row.flowSummary !== undefined && typeof row.flowSummary !== 'string')) throw invalid();
  const seen = new Set<string>();
  const screens = row.screens.map((screen: unknown) => {
    if (!screen || typeof screen !== 'object' || Array.isArray(screen)) throw invalid();
    const item = screen as Record<string, unknown>;
    if (typeof item.id !== 'string' || !item.id || seen.has(item.id) || typeof item.title !== 'string') throw invalid();
    seen.add(item.id);
    const imageDataUrl = safeWireframeImage(typeof item.imageDataUrl === 'string' ? item.imageDataUrl : undefined);
    return { id: item.id, title: item.title.slice(0, 300), ...(imageDataUrl ? { imageDataUrl } : {}) };
  });
  const designSystem = parseDesignSystem(row.designSystem);
  const stitchUrl = safeStitchUrl(typeof row.stitchUrl === 'string' ? row.stitchUrl : undefined);
  return { id: row.id, status: row.status as WireframeVersion['status'], createdAt: row.createdAt, screens,
    ...(typeof row.flowSummary === 'string' ? { flowSummary: row.flowSummary.slice(0, 4000) } : {}),
    ...(designSystem ? { designSystem } : {}),
    ...(stitchUrl ? { stitchUrl } : {}), ...(typeof row.message === 'string' ? { message: row.message.slice(0, 1000) } : {}) };
}
export async function loadWireframes(projectId: string): Promise<WireframeGallery> {
  const response = await Http.get('/api/ai/project/wireframes', { params: { projectId } });
  const data = response.data?.data;
  if (typeof data?.configured !== 'boolean' || !Array.isArray(data.versions)) throw new Error(tr('project.services.invalid_wireframes_response'));
  return { configured: data.configured, versions: data.versions.map(parseVersion) };
}
/** Elimina una versión de Stitch (204). El servidor responde 409 si aún se genera o quedó sin confirmar. */
export async function deleteWireframeVersion(projectId: string, versionId: string): Promise<void> {
  try {
    await Http.delete(`/api/ai/project/wireframes/${encodeURIComponent(versionId)}`, { params: { projectId } });
  } catch (error) {
    throw new Error(toApiError(error).message);
  }
}
/**
 * `designSystem`: objeto con librería; `null` solo en revisiones, para quitar la de la fuente
 * (al omitirla el servidor la hereda). Sin librería la clave se omite.
 */
export async function updateWireframe(projectId: string, sourceVersionId: string, requestId: string, designSystem?: DesignSystem | null): Promise<WireframeVersion> {
  const response = await Http.post('/api/ai/project/wireframes', { data: { projectId, requestId, confirmedExternalSend: true, operation: 'revision', sourceVersionId, ...(designSystem !== undefined ? { designSystem } : {}) } });
  return parseVersion(response.data?.data);
}
export async function generateWireframe(projectId: string, requestId: string, designSystem?: DesignSystem | null): Promise<WireframeVersion> {
  const response = await Http.post('/api/ai/project/wireframes', { data: { projectId, requestId, confirmedExternalSend: true, ...(designSystem ? { designSystem } : {}) } });
  return parseVersion(response.data?.data);
}
