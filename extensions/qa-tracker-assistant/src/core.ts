import { parseExploratoryNotebook } from '../../../src/modules/test-runs/services/testRunsService';
import { emptyNotebook, saveNote as mergeNote } from '../../../src/modules/test-runs/components/exploratoryNotebookModel';
import { hasMeaningfulEvidenceContent, stripHtmlToText } from '../../../src/utils/evidenceRichText';
import type { ExploratoryNote, ExploratoryNotebookData } from '../../../src/modules/test-runs/types/exploratory';

import {resolveUatLink} from './uat-link';

// Constante de compilación que inyecta scripts/build.mjs con --store (true). Sin ella (build normal, pruebas que
// importan este archivo directamente) se comporta como build normal.
declare const __QA_STORE_BUILD__: boolean | undefined;
// Con el define de tienda esbuild resuelve el ternario en compilación y elimina de verdad los perfiles locales del bundle.
export const PROFILES = Object.freeze([
  ...(typeof __QA_STORE_BUILD__ !== 'undefined' && __QA_STORE_BUILD__ ? [] : [
    Object.freeze({id:'local', label:'Local (localhost:3002)', web:'http://localhost:3002', api:'http://localhost:1338', production:false}),
    Object.freeze({id:'local-feature', label:'Local de pruebas (localhost:3000)', web:'http://localhost:3000', api:'http://localhost:1337', production:false}),
    Object.freeze({id:'local-ip', label:'Local (127.0.0.1:3002)', web:'http://127.0.0.1:3002', api:'http://127.0.0.1:1338', production:false}),
  ]),
  Object.freeze({id:'web-production', label:'QA Tracker (producción)', web:'https://www.qa-tracker.online', publicUatOrigins:Object.freeze(['https://qa-tracker.online']), api:'https://api-production-cd96.up.railway.app', production:true}),
  Object.freeze({id:'digheon', label:'Digheon (producción)', web:'https://qa-tracker-client.sandbox.digheontech.com', api:'https://qa-tracker-api.sandbox.digheontech.com', production:true}),
]);
export type Profile = (typeof PROFILES)[number];
export function getProfile(id = 'local') {
  const value = PROFILES.find(profile => profile.id === id);
  if (!value) throw new Error('Selecciona un entorno conocido.');
  return value;
}

export type AssistantErrorKind = 'network' | 'timeout' | 'http' | 'validation';
export class AssistantError extends Error {
  readonly kind: AssistantErrorKind;
  /** Código y texto del cuerpo de error; solo se leen en las llamadas de IA. Nunca se muestran tal cual. */
  code?: string;
  detail?: string;
  constructor(message: string, readonly status?: number, readonly uncertain = false, kind?: AssistantErrorKind) {
    super(message);
    this.kind = kind ?? (status === undefined ? 'validation' : 'http');
  }
}
export type Run = {
  documentId: string; title: string; testType: string; status: string; updatedAt?: string;
  selectedFunctionalities: string[]; project?: {key?: string;name?: string;documentId?: string};
  exploratoryNotebook?: ExploratoryNotebookData | null;
  notebook: ExploratoryNotebookData;
  /** Ambiente planificado por QA (solo lectura); cualquiera puede faltar. */
  browser?: string | null; browserVersion?: string | null;
  deviceType?: string | null; operatingSystem?: string | null; osVersion?: string | null;
};
function identifier(value: string) {
  if (typeof value !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(value) || value.startsWith('TR-')) {
    throw new AssistantError('Identificador de registro no válido.');
  }
  return encodeURIComponent(value);
}

const imageSources = (html: string) => [...html.matchAll(/<img\b[^>]*\bsrc=["']([^"']*)["']/gi)].map(match => match[1]);

/** Compare evidence semantics, not serialization changed by the server sanitizer. */
export function sameNoteContent(left: ExploratoryNote, right: ExploratoryNote) {
  return left.id === right.id && left.functionalityId === right.functionalityId && left.type === right.type &&
    left.title.trim() === right.title.trim() && stripHtmlToText(left.contentHtml) === stripHtmlToText(right.contentHtml) &&
    JSON.stringify(imageSources(left.contentHtml)) === JSON.stringify(imageSources(right.contentHtml));
}

/** Como `sameNoteContent`; además iguala espacios: el servidor devuelve `&nbsp;` como el carácter, sin la entidad. */
function sameConclusions(left: string, right: string) {
  const text = (html: string) => stripHtmlToText(html).replace(/\s+/g, ' ').trim();
  return text(left) === text(right) && JSON.stringify(imageSources(left)) === JSON.stringify(imageSources(right));
}

/** Límite del servidor para las conclusiones. */
export const MAX_CONCLUSIONS_LENGTH = 100000;

/** El servidor puede probar hasta tres proveedores de IA, 30 s cada uno. */
const AI_TIMEOUT_MS = 100000;

export type Conclusion = {objective: string; results: string[]; pending: string[]; nextSteps: string[]; notesUsed: number; notesTotal: number};

/** La respuesta de la IA no es de confianza: solo cadenas, listas de cadenas y los topes del contrato. */
function parseConclusion(raw: any): Conclusion {
  const invalid = () => new AssistantError('La respuesta de la IA llegó incompleta. Inténtalo de nuevo.');
  const text = (value: unknown, max: number) => {
    if (typeof value !== 'string') throw invalid();
    return value.trim().slice(0, max);
  };
  const list = (value: unknown, items: number) => {
    if (!Array.isArray(value)) throw invalid();
    return value.map(item => text(item, 220)).filter(Boolean).slice(0, items);
  };
  const count = (value: unknown) => {
    if (!Number.isSafeInteger(value) || (value as number) < 0) throw invalid();
    return value as number;
  };
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw invalid();
  const result = {
    objective: text(raw.objective, 300), results: list(raw.results, 5), pending: list(raw.pending, 4), nextSteps: list(raw.nextSteps, 4),
    notesUsed: count(raw.notesUsed), notesTotal: count(raw.notesTotal),
  };
  if (result.notesUsed > result.notesTotal || !(result.objective || result.results.length || result.pending.length || result.nextSteps.length)) throw invalid();
  return result;
}

// Read own data descriptors once: caller getters and serialization hooks never enter a write.
function snapshotFields(input: unknown, allowed: readonly string[], required: readonly string[] = [], nullable?: string) {
  if (!input || typeof input !== 'object') throw new AssistantError('No hay cambios válidos para guardar.');
  const fields = Object.keys(input);
  if (!fields.length || fields.some(key => !allowed.includes(key))) throw new AssistantError('No hay cambios válidos para guardar.');
  const snapshot = Object.fromEntries(fields.map(key => {
    const descriptor = Object.getOwnPropertyDescriptor(input,key);
    if (!descriptor || !Object.hasOwn(descriptor,'value') ||
        (descriptor.value !== undefined && typeof descriptor.value !== 'string' && !(key === nullable && descriptor.value === null))) {
      throw new AssistantError('No hay cambios válidos para guardar.');
    }
    return [key,descriptor.value];
  }));
  if (required.some(key => typeof snapshot[key] !== 'string')) throw new AssistantError('La nota no tiene un formato válido.');
  return Object.freeze(snapshot);
}

export type Api = ReturnType<typeof makeApi>;
/** The extension adapts only transport; notebook merging and parsing are shared with the web app. */
export function makeApi(profileId: string, jwt = '', fetchImpl: typeof fetch = globalThis.fetch) {
  const profile = getProfile(profileId);
  const pending = new Map<string, ExploratoryNote | null>(); // null is a state-only lifecycle write.
  const pendingUat = new Set<string>();
  const inFlight = new Set<string>();
  const writeGeneration = new Map<string,number>();
  const uncertainCompleted = new Map<string,number>();
  function beginWrite(key: string) {
    writeGeneration.set(key,(writeGeneration.get(key) ?? 0) + 1);
    uncertainCompleted.delete(key);
  }
  function reconciles(key: string, startedAfter: number | undefined) {
    if (startedAfter === undefined || inFlight.has(key) || writeGeneration.get(key) !== startedAfter ||
        uncertainCompleted.get(key) !== startedAfter) return false;
    uncertainCompleted.delete(key);
    return true;
  }
  async function exclusive<T>(key: string, operation: () => Promise<T>): Promise<T> {
    if (inFlight.has(key)) throw new AssistantError('Ya hay un guardado en curso. Espera su resultado.');
    inFlight.add(key);
    try { return await operation(); } finally { inFlight.delete(key); }
  }
  async function request(path: string, method = 'GET', body?: unknown, authenticated = false, includeMeta = false, ai = false): Promise<any> {
    if (!path.startsWith('/api/')) throw new AssistantError('Ruta no permitida.');
    if (authenticated && (!jwt || !/^[a-zA-Z0-9._-]{1,8192}$/.test(jwt))) {
      throw new AssistantError('Conecta tu sesión de QA Tracker antes de continuar.',401);
    }
    const headers: Record<string,string> = {Accept:'application/json'};
    const payload = body === undefined ? undefined : JSON.stringify(body);
    if (payload && new TextEncoder().encode(payload).byteLength > 4500000) {
      throw new AssistantError('El contenido supera el tamaño seguro. Reduce o elimina capturas antes de guardar.',413);
    }
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (authenticated) headers.Authorization = `Bearer ${jwt}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),ai ? AI_TIMEOUT_MS : 20000);
    try {
      let response: Response;
      try {
        response = await fetchImpl(profile.api + path, {
          method, headers, ...(payload === undefined ? {} : {body:payload}),
          credentials:'omit', redirect:'error', referrerPolicy:'no-referrer', cache:'no-store',
          signal:controller.signal,
        });
      } catch {
        if (controller.signal.aborted) throw new AssistantError('QA Tracker tardó demasiado en responder.',undefined,false,'timeout');
        throw new AssistantError('No hay conexión con QA Tracker.',undefined,false,'network');
      }
      if (!response.ok) {
        const messages: Record<number,string> = {401:'La sesión no es válida. Vuelve a conectarla.',403:'No tienes permiso para esta operación.',404:'El registro no está disponible.',409:'La ejecución cambió. Actualízala antes de reintentar.',410:'El enlace ya no está vigente.',413:'La evidencia es demasiado grande.'};
        const failure = new AssistantError(messages[response.status] || 'QA Tracker no pudo completar la operación.',response.status);
        if (ai) {
          const body: any = await response.json().catch(() => null);
          if (typeof body?.error?.details?.code === 'string') failure.code = body.error.details.code;
          if (typeof body?.error?.message === 'string') failure.detail = body.error.message;
        }
        throw failure;
      }
      let envelope: any;
      try {
        envelope = await response.json();
      } catch {
        if (controller.signal.aborted) throw new AssistantError('QA Tracker tardó demasiado en responder.',undefined,false,'timeout');
        throw new AssistantError('QA Tracker respondió algo que no pudimos leer. Inténtalo de nuevo.');
      }
      if (!envelope || !Object.hasOwn(envelope,'data')) throw new AssistantError('QA Tracker respondió algo que no pudimos leer. Inténtalo de nuevo.');
      return includeMeta ? envelope : envelope.data;
    } finally { clearTimeout(timer); }
  }
  async function listRuns(): Promise<Run[]> {
    const results: Run[] = [];
    const ids = new Set<string>();
    for (let page = 1; page <= 100; page++) {
      const envelope = await request(`/api/test-runs?filters[testType][$eq]=exploratory&populate[project]=true&pagination[pageSize]=100&pagination[page]=${page}&sort[0]=updatedAt:desc`, 'GET', undefined, true, true);
      if (!Array.isArray(envelope.data) || envelope.data.some((item: any) => !item?.documentId || item.testType !== 'exploratory')) throw new AssistantError('La lista de ejecuciones llegó incompleta. Inténtalo de nuevo.');
      for (const run of envelope.data) {
        if (ids.has(run.documentId)) throw new AssistantError('La lista cambió mientras se cargaba. Actualízala e inténtalo de nuevo.');
        ids.add(run.documentId); results.push(run);
      }
      const totalPages = envelope.meta?.pagination?.pageCount;
      if (totalPages === undefined || totalPages === 0 || page >= totalPages) return results;
      if (!Number.isSafeInteger(totalPages) || totalPages < 0) throw new AssistantError('La lista de ejecuciones llegó incompleta. Inténtalo de nuevo.');
    }
    throw new AssistantError('Hay demasiadas ejecuciones para mostrarlas aquí. Búscala directamente en QA Tracker.');
  }
  async function getFunctionalityNames(run: Pick<Run,'selectedFunctionalities'|'project'>): Promise<Record<string,string>> {
    const projectId = run.project?.documentId;
    const codes = [...new Set(run.selectedFunctionalities)];
    const names: Record<string,string> = Object.create(null);
    const ambiguous = new Set<string>();
    if (!projectId || !codes.length) return names; // Never request another project's/unscoped catalog.
    for (let offset = 0; offset < codes.length; offset += 40) {
      const batch = codes.slice(offset,offset + 40), scope = new Set(batch);
      for (let page = 1; page <= 100; page++) {
        const query = new URLSearchParams({'filters[project][documentId][$eq]':projectId,'fields[0]':'code','fields[1]':'name','populate[project][fields][0]':'key','pagination[pageSize]':'100','pagination[page]':String(page),'sort[0]':'documentId:asc'});
        batch.forEach((code,index) => query.set(`filters[code][$in][${index}]`,code));
        const envelope = await request('/api/functionalities?' + query,'GET',undefined,true,true);
        if (!Array.isArray(envelope.data)) throw new AssistantError('No se pudieron cargar los nombres de las funcionalidades.');
        for (const item of envelope.data) {
          if (!scope.has(item?.code) || item?.project?.documentId !== projectId || typeof item?.name !== 'string' || !item.name.trim() || ambiguous.has(item.code)) continue;
          const name = item.name.trim();
          if (Object.hasOwn(names,item.code) && names[item.code] !== name) { delete names[item.code]; ambiguous.add(item.code); }
          else names[item.code] = name;
        }
        const total = envelope.meta?.pagination?.pageCount;
        if (total === undefined) break;
        if (!Number.isSafeInteger(total) || total < 0 || total > 100) throw new AssistantError('La lista de funcionalidades llegó incompleta.');
        if (page >= total) break;
      }
    }
    return names;
  }
  async function loadRun(id: string, resolveUncertain = true): Promise<Run> {
    const startedAfter = uncertainCompleted.get(`note:${id}`);
    const run = await request(`/api/test-runs/${identifier(id)}?populate[project]=true`, 'GET',undefined,true);
    if (run?.documentId !== id || run.testType !== 'exploratory' || !Array.isArray(run.selectedFunctionalities) ||
        run.selectedFunctionalities.some((value: unknown) => typeof value !== 'string')) {
      throw new AssistantError('Esa ejecución no es exploratoria o no se puede abrir aquí.');
    }
    const loaded = {...run, notebook:run.exploratoryNotebook == null ? emptyNotebook() : parseExploratoryNotebook(run.exploratoryNotebook)};
    if (resolveUncertain && reconciles(`note:${id}`,startedAfter)) pending.delete(id);
    return loaded;
  }
  async function writeNote(id: string, note: ExploratoryNote, expectedRevision: number): Promise<ExploratoryNotebookData> {
    if (pending.has(id)) throw new AssistantError('Hay un guardado sin verificar. Recarga la ejecución antes de reintentar.',undefined,true);
    const current = await loadRun(id,false);
    if (['final','completed'].includes(current.status) || current.notebook.state !== 'active') throw new AssistantError('La ejecución está pausada o finalizada. Reanúdala en QA Tracker si corresponde.',403);
    if (current.notebook.revision !== expectedRevision) throw new AssistantError('La ejecución cambió en otro lugar. Actualízala antes de reintentar.',409);
    if (!current.selectedFunctionalities.includes(note.functionalityId) || (!note.title.trim() && !hasMeaningfulEvidenceContent(note.contentHtml))) {
      throw new AssistantError('Selecciona una funcionalidad del alcance y escribe una nota o adjunta una imagen.');
    }
    if (note.contentHtml.length > 2000000 || note.title.length > 255) throw new AssistantError('La nota o sus imágenes superan el tamaño permitido.',413);
    const payload = parseExploratoryNotebook(mergeNote(current.notebook,note,new Date().toISOString()));
    if (payload.notes.length > 500) throw new AssistantError('Esta ejecución alcanzó el límite de 500 notas.',413);
    beginWrite(`note:${id}`);
    pending.set(id,note);
    let acknowledged = false;
    try {
      const written = parseExploratoryNotebook(await request(`/api/test-runs/${identifier(id)}/exploration`,'PUT',{
        data:{notebook:payload,expectedRevision},
      },true));
      acknowledged = true;
      const target = written.notes.find(item => item.id === note.id);
      if (written.revision !== expectedRevision + 1 || !target || !sameNoteContent(target,note)) {
        throw new Error('Unverified note acknowledgment');
      }
      const fresh = await loadRun(id,false);
      if (JSON.stringify(written) !== JSON.stringify(fresh.notebook)) throw new Error('Unverified readback');
      pending.delete(id);
      return fresh.notebook;
    } catch (error) {
      if (!acknowledged && error instanceof AssistantError && error.status && error.status >= 400 && error.status < 500) {
        pending.delete(id); throw error;
      }
      uncertainCompleted.set(`note:${id}`,writeGeneration.get(`note:${id}`)!);
      throw new AssistantError('El cambio pudo guardarse. No se reenviará automáticamente: recarga para verificarlo.',undefined,true);
    }
  }
  /** Borrador a partir de las notas guardadas. No escribe en la ejecución: un fallo no deja nada pendiente. */
  async function generateConclusion(id: string): Promise<Conclusion> {
    const run = await loadRun(id,false);
    const projectId = run.project?.documentId ?? '';
    identifier(projectId);
    return parseConclusion(await request('/api/ai/exploratory-conclusion/generate','POST',
      {data:{projectId,testRunId:id,language:'es'}},true,false,true));
  }
  /** `conclusionsHtml` (ya saneado) solo viaja al finalizar una exploración activa, en el mismo guardado. */
  async function transitionRun(id: string, target: 'active' | 'paused' | 'completed', expectedRevision: number, conclusionsHtml?: string): Promise<Run> {
    return exclusive(`note:${id}`,async () => {
      if (pending.has(id)) throw new AssistantError('Hay un guardado sin verificar. Recarga la ejecución antes de reintentar.',undefined,true);
      if (!['active','paused','completed'].includes(target) || !Number.isSafeInteger(expectedRevision) || expectedRevision < 0) {
        throw new AssistantError('No se puede cambiar el estado de la exploración ahora. Actualiza la ejecución e inténtalo de nuevo.');
      }
      const withConclusions = conclusionsHtml !== undefined;
      if (withConclusions) {
        if (typeof conclusionsHtml !== 'string') throw new AssistantError('Las conclusiones no tienen un formato válido.');
        if (target !== 'completed') throw new AssistantError('Las conclusiones solo se pueden guardar al finalizar la exploración.');
        if (conclusionsHtml.length > MAX_CONCLUSIONS_LENGTH) throw new AssistantError('Las conclusiones son demasiado largas. Acórtalas para finalizar.',413);
      }
      const current = await loadRun(id,false);
      if (['final','completed'].includes(current.status) || current.notebook.state === 'completed' || current.notebook.state === target) {
        throw new AssistantError('La ejecución no permite este cambio de estado.',403);
      }
      if (current.notebook.revision !== expectedRevision) throw new AssistantError('La ejecución cambió en otro lugar. Actualízala antes de reintentar.',409);
      // Pausing/resuming must not carry edits: the server locks notes, conclusions
      // and functionality states when either side of the transition is paused.
      if (withConclusions && current.notebook.state !== 'active') {
        throw new AssistantError('Reanuda la exploración para escribir las conclusiones antes de finalizar.');
      }
      const payload = parseExploratoryNotebook({...current.notebook,state:target,...(withConclusions ? {conclusionsHtml} : {})});
      const expected = {...payload,revision:expectedRevision + 1};
      beginWrite(`note:${id}`);
      pending.set(id,null);
      let acknowledged = false;
      try {
        const raw = await request(`/api/test-runs/${identifier(id)}/exploration`,'PUT',{data:{notebook:payload,expectedRevision}},true);
        acknowledged = true;
        const written = parseExploratoryNotebook(raw);
        // Las conclusiones enviadas se comparan por significado (el servidor las vuelve a sanear); el resto, exacto.
        const comparable = withConclusions && sameConclusions(written.conclusionsHtml,expected.conclusionsHtml)
          ? {...written,conclusionsHtml:expected.conclusionsHtml} : written;
        if (JSON.stringify(comparable) !== JSON.stringify(expected)) throw new Error('Unverified lifecycle acknowledgment');
        const fresh = await loadRun(id,false);
        if (JSON.stringify(fresh.notebook) !== JSON.stringify(written) || fresh.status !== (target === 'completed' ? 'final' : current.status)) {
          throw new Error('Unverified lifecycle readback');
        }
        pending.delete(id);
        return fresh;
      } catch (error) {
        if (!acknowledged && error instanceof AssistantError && error.status && error.status >= 400 && error.status < 500) {
          pending.delete(id); throw error;
        }
        uncertainCompleted.set(`note:${id}`,writeGeneration.get(`note:${id}`)!);
        throw new AssistantError('El cambio de estado pudo guardarse. No se reenviará automáticamente: recarga para verificarlo.',undefined,true);
      }
    });
  }
  function publicToken(publicUrl: string) {
    const resolved=resolveUatLink(publicUrl,[profile]);
    if(!resolved)throw new AssistantError('El enlace está incompleto o no es válido. Copia y pega el enlace completo que te compartieron.');
    return encodeURIComponent(resolved.token);
  }
  async function loadUat(publicUrl: string, resolveUncertain = true): Promise<any> {
    const token = publicToken(publicUrl);
    const startedAfter = new Map(uncertainCompleted);
    const detail = await request(`/api/public-uat/${token}`);
    if (!detail?.session || !detail.testRun?.documentId || !Array.isArray(detail.testRun.results) ||
        detail.testRun.results.some((item: any) => typeof item?.documentId !== 'string')) {
      throw new AssistantError('Las pruebas llegaron incompletas. Inténtalo de nuevo.');
    }
    if (resolveUncertain) for (const key of pendingUat) {
      if (key.startsWith(`${token}/`) && reconciles(`uat:${key}`,startedAfter.get(`uat:${key}`))) pendingUat.delete(key);
    }
    return detail;
  }
  async function writeUat(publicUrl: string, resultId: string, patch: {result?: string;notes?: string;evidenceImage?: string | null}): Promise<any> {
    const token = publicToken(publicUrl);
    const key = `${token}/${identifier(resultId)}`;
    if (pendingUat.has(key)) throw new AssistantError('Hay un guardado sin verificar. Recarga el enlace antes de reintentar.',undefined,true);
    const current = await loadUat(publicUrl,false);
    const session = current.session;
    if (session.status !== 'active' || session.readOnly !== false || session.completionLocked === true ||
        ['final','completed'].includes(current.testRun.status) ||
        (session.expiresAt && (!Number.isFinite(Date.parse(session.expiresAt)) || Date.parse(session.expiresAt) <= Date.now()))) {
      throw new AssistantError('La sesión no permite editar: está vencida, revocada o finalizada.',403);
    }
    if (!current.testRun.results.some((item: any) => item.documentId === resultId)) throw new AssistantError('El caso no está asignado a este enlace.',403);
    const fields = Object.keys(patch);
    const allowed = {result:'allowResultEditing',notes:'allowCommentEditing',evidenceImage:'allowEvidenceUpload'} as const;
    if (!fields.length || fields.some(key => !Object.hasOwn(allowed,key))) throw new AssistantError('No hay cambios válidos para guardar.');
    for (const key of fields as (keyof typeof allowed)[]) {
      if (session[allowed[key]] !== true) throw new AssistantError('El enlace no permite modificar ese campo.',403);
    }
    if (patch.result !== undefined && !['passed','failed','blocked','not_executed'].includes(patch.result)) throw new AssistantError('Resultado no válido.');
    if (patch.notes !== undefined && (typeof patch.notes !== 'string' || patch.notes.length > 2000000)) throw new AssistantError('Las notas superan el tamaño permitido.',413);
    let posted = false;
    let acknowledged = false;
    try {
      posted = true;
      beginWrite(`uat:${key}`);
      pendingUat.add(key);
      const written = await request(`/api/public-uat/${token}/results/${identifier(resultId)}`,'POST',{data:patch});
      acknowledged = true;
      if (written?.documentId !== resultId) throw new Error('Wrong result acknowledgement');
      const fresh = await loadUat(publicUrl,false);
      const result = fresh.testRun.results.find((item: any) => item.documentId === resultId);
      if (!result || fields.some(key => (result[key] ?? '') !== ((patch as Record<string,unknown>)[key] ?? ''))) throw new Error('Unverified result');
      pendingUat.delete(key);
      return fresh;
    } catch (error) {
      if (!acknowledged && error instanceof AssistantError && error.status && error.status >= 400 && error.status < 500) {
        pendingUat.delete(key); throw error;
      }
      uncertainCompleted.set(`uat:${key}`,writeGeneration.get(`uat:${key}`)!);
      throw new AssistantError(posted ? 'El resultado pudo guardarse. Recarga el enlace antes de reintentar.' : 'No se pudo consultar la sesión.',undefined,posted);
    }
  }
  /** Finaliza la evaluación UAT: un solo POST verificado; nunca se reenvía solo. */
  async function completeUat(publicUrl: string): Promise<any> {
    const token = publicToken(publicUrl);
    return exclusive(`uat-complete:${token}`,async () => {
      if ([...pendingUat].some(key => key.startsWith(`${token}/`))) {
        throw new AssistantError('Hay un guardado sin verificar. Actualiza el enlace antes de finalizar.',undefined,true);
      }
      const current = await loadUat(publicUrl,false);
      const session = current.session;
      if (session.status !== 'active' || session.readOnly !== false || session.completionLocked === true ||
          ['final','completed'].includes(current.testRun.status) ||
          (session.expiresAt && (!Number.isFinite(Date.parse(session.expiresAt)) || Date.parse(session.expiresAt) <= Date.now()))) {
        throw new AssistantError('La evaluación no se puede finalizar: está vencida, revocada o ya finalizada.',403);
      }
      const results: any[] = current.testRun.results;
      if (!results.length || results.some(item => !['passed','failed','blocked'].includes(item.result))) {
        throw new AssistantError('Todavía hay pruebas sin resultado guardado. Regístralas y vuelve a intentarlo.',400,false,'validation');
      }
      let acknowledged = false;
      try {
        const written = await request(`/api/public-uat/${token}/complete`,'POST',{});
        acknowledged = true;
        if (written?.session?.status !== 'completed') throw new Error('Unverified completion acknowledgment');
        const fresh = await loadUat(publicUrl,false);
        if (fresh.session?.status !== 'completed') throw new Error('Unverified completion readback');
        return fresh;
      } catch (error) {
        if (!acknowledged && error instanceof AssistantError && error.status && error.status >= 400 && error.status < 500) throw error;
        throw new AssistantError('La evaluación pudo finalizarse. No se reenviará automáticamente: actualiza el enlace para verificarlo.',undefined,true);
      }
    });
  }
  return {listRuns,loadRun,loadUat,completeUat,getFunctionalityNames,transitionRun,generateConclusion,
    saveUat:async (url: string,id: string,patch: {result?: string;notes?: string;evidenceImage?: string | null}) => {
      const snapshot = snapshotFields(patch,['result','notes','evidenceImage'],[],'evidenceImage');
      return exclusive(`uat:${publicToken(url)}/${identifier(id)}`,() => writeUat(url,id,snapshot));
    },
    saveNote:async (id: string,note: ExploratoryNote,revision: number) => {
      const required = ['id','functionalityId','type','title','contentHtml','createdAt','updatedAt'];
      const snapshot = snapshotFields(note,[...required,'jiraIssueKey','jiraIssueUrl'],required) as ExploratoryNote;
      return exclusive(`note:${id}`,() => writeNote(id,snapshot,revision));
    },
  };
}
