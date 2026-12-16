import {
  Alert,
  Button,
  Card,
  Empty,
  Modal,
  Space,
  Spin,
  Tag,
  Typography,
  message,
} from 'antd';
import { CheckCircleOutlined, CloseCircleOutlined, DownOutlined, RightOutlined, SaveOutlined } from '@ant-design/icons';
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { TestResult } from '../../../types';
import { normalizeEvidenceHtml, stripHtmlToText } from '../../../utils/evidenceRichText';
import {
  usePublicUatResultActions,
  usePublicUatSession,
} from '../hooks/usePublicUatSession';
import { derivePublicUatEvidencePayload } from '../services/publicUatSessionsService';
import PublicUatCaseNavigator from './PublicUatCaseNavigator';
import PublicUatCompletionSummary from './PublicUatCompletionSummary';
import type { PublicUatSessionDetail } from '../types/model';

const { Title, Text, Paragraph } = Typography;
const EvidenceRichEditor = lazy(() => import('../../../components/EvidenceRichEditor'));

type ResultDraft = {
  result: TestResult;
  notes: string;
};

function extractTokenFromPathname(pathname: string) {
  const match = pathname.match(/^\/uat\/([^/]+)$/);
  return match ? decodeURIComponent(match[1]) : '';
}

function renderRichText(value?: string | null) {
  const normalized = normalizeEvidenceHtml(value);
  const plainText = stripHtmlToText(value);

  if (!normalized || !plainText) {
    return <span className="text-sm text-slate-400">Sin contenido adicional.</span>;
  }

  return (
    <div
      className="qa-rich-text-content text-sm text-slate-700"
      dangerouslySetInnerHTML={{ __html: normalized }}
    />
  );
}

function resultOptions() {
  return Object.values(TestResult).map(value => ({
    label: value,
    value,
  }));
}

function formatPublicDate(value?: string | null, fallback = 'No disponible') {
  if (!value) return fallback;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return fallback;
  }

  return new Intl.DateTimeFormat('es-CO', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

export default function PublicUatSessionPage() {
  const location = useLocation();
  const token = useMemo(() => extractTokenFromPathname(location.pathname), [location.pathname]);
  const { data, isLoading, error, refetch, isFetching } = usePublicUatSession(token);
  const { saveResult, completeSession, isSavingResult, isCompletingSession } =
    usePublicUatResultActions(token);
  const [drafts, setDrafts] = useState<Record<string, ResultDraft>>({});
  const [collapsedCases, setCollapsedCases] = useState<Record<string, boolean>>({});
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);
  const [completionReceipt, setCompletionReceipt] = useState<PublicUatSessionDetail | null>(null);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [modal, confirmContextHolder] = Modal.useModal();

  useEffect(() => {
    setCollapsedCases({});
    setSelectedCaseId(null);
    setCompletionReceipt(null);
    setIsSummaryOpen(false);
  }, [token]);

  const navigateToCase = (id: string) => {
    setSelectedCaseId(id);
    setCollapsedCases(current => ({ ...current, [id]: false }));
    requestAnimationFrame(() => {
      const target = document.getElementById(`uat-case-${id}`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({
        behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        block: 'start',
      });
    });
  };
  const orderedResults = useMemo(
    () =>
      [...(data?.testRun?.results || [])].sort((left, right) => {
        const leftOrder =
          typeof left.orderIndex === 'number' ? left.orderIndex : Number.MAX_SAFE_INTEGER;
        const rightOrder =
          typeof right.orderIndex === 'number' ? right.orderIndex : Number.MAX_SAFE_INTEGER;

        return leftOrder - rightOrder || left.testCaseId.localeCompare(right.testCaseId);
      }),
    [data?.testRun?.results],
  );

  useEffect(() => {
    const nextDrafts = Object.fromEntries(
      orderedResults.map(result => [
        result.id,
        {
          result: result.result,
          notes: result.notes || '',
        },
      ]),
    );

    setDrafts(nextDrafts);
  }, [orderedResults]);

  const executedCount = useMemo(() => {
    return orderedResults.filter(result => result.result !== TestResult.NOT_EXECUTED)
      .length;
  }, [orderedResults]);

  const pendingResultsCount = useMemo(() => {
    return orderedResults.filter(result => result.result === TestResult.NOT_EXECUTED)
      .length;
  }, [orderedResults]);

  const hasUnsavedChanges = useMemo(() => {
    const persistedResults = data?.testRun?.results || [];
    return persistedResults.some(result => {
      const draft = drafts[result.id];
      if (!draft) return false;

      return draft.result !== result.result || draft.notes !== (result.notes || '');
    });
  }, [data, drafts]);

  const totalCount = orderedResults.length;
  const completedSession = completionReceipt || (data?.session.status === 'completed' ? data : null);
  const isReadOnly = completedSession ? true : data?.session.readOnly ?? true;
  const canCompleteSession =
    !isReadOnly &&
    totalCount > 0 &&
    pendingResultsCount === 0 &&
    !hasUnsavedChanges &&
    !isSavingResult;

  const saveSingleResult = async (resultId: string) => {
    const draft = drafts[resultId];
    if (!draft) return;

    try {
      const payload = derivePublicUatEvidencePayload(draft.notes);
      await saveResult({
        resultDocumentId: resultId,
        input: {
          result: draft.result,
          notes: payload.notes,
          evidenceImage: payload.evidenceImage,
        },
      });
      message.success('Resultado actualizado.');
    } catch (saveError) {
      message.error(saveError instanceof Error ? saveError.message : 'No se pudo guardar el resultado.');
    }
  };

  const handleComplete = async () => {
    if (isCompletingSession) return;
    const confirmed = await new Promise<boolean>(resolve => {
      modal.confirm({
        title: '¿Finalizar la evaluación UAT?',
        content: (
          <div className="space-y-2">
            <p>
              Se cerrará con {executedCount} {executedCount === 1 ? 'prueba evaluada' : 'pruebas evaluadas'}.
              Después ya no podrás cambiar los resultados.
            </p>
            <p>
              Si necesitas corregir algo, deberás pedírselo al equipo que te envió el enlace.
            </p>
          </div>
        ),
        okText: 'Finalizar evaluación',
        cancelText: 'Seguir revisando',
        onOk: () => resolve(true),
        onCancel: () => resolve(false),
      });
    });
    if (!confirmed) return;
    try {
      const completed = await completeSession();
      setCompletionReceipt(completed);
      setIsSummaryOpen(true);
      message.success('La evaluación UAT fue finalizada correctamente.');
    } catch (completeError) {
      message.error(
        completeError instanceof Error
          ? completeError.message
          : 'No fue posible finalizar la evaluación UAT.',
      );
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="flex flex-col items-center gap-3">
          <Spin size="large" />
          <Text type="secondary">Cargando evaluación UAT...</Text>
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 px-6">
        <Card className="w-full max-w-2xl rounded-3xl border-slate-100 shadow-sm">
          <Alert
            type="error"
            showIcon
            title="No pudimos abrir esta evaluación UAT"
            description={
              <div className="space-y-3">
                <p>El enlace puede haber expirado, haber sido cerrado o no ser válido.</p>
                <Button onClick={() => void refetch()} loading={isFetching}>
                  Reintentar
                </Button>
              </div>
            }
          />
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-8 sm:px-6 lg:px-8">
      {confirmContextHolder}
      <div className="mx-auto grid max-w-7xl items-start gap-6 lg:grid-cols-[260px_minmax(0,1fr)]">
        {orderedResults.length > 0 ? (
          <aside className="min-w-0 lg:sticky lg:top-6">
            <PublicUatCaseNavigator
              results={orderedResults}
              selectedCaseId={selectedCaseId}
              onSelectCase={navigateToCase}
            />
          </aside>
        ) : null}
        <div className={`flex min-w-0 flex-col gap-6 ${orderedResults.length ? '' : 'lg:col-span-2'}`}>
        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="space-y-2">
              <Tag color="blue" className="rounded-full px-3 py-1 font-semibold">
                UAT pública
              </Tag>
              <Title level={2} className="!mb-0 !text-slate-800">
                {data.testRun?.title}
              </Title>
              <Paragraph className="!mb-0 text-slate-500">
                {data.testRun?.description || 'Validación externa compartida con cliente.'}
              </Paragraph>
              <Space size={[8, 8]} wrap className="mb-2">
                <Tag>{data.session.status}</Tag>
                {data.testRun?.executionDate ? (
                  <Tag>{formatPublicDate(data.testRun.executionDate)}</Tag>
                ) : null}
                {data.testRun?.sprint ? <Tag>{data.testRun.sprint}</Tag> : null}
                {data.testRun?.buildVersion ? <Tag>Build {data.testRun.buildVersion}</Tag> : null}
              </Space>
            </div>

            <div className="rounded-2xl border border-slate-100 bg-slate-50 px-4 py-3 text-sm text-slate-600">
              <div>
                <span className="font-semibold text-slate-800">Participante:</span>{' '}
                {data.session.participantName}
              </div>
              <div>
                <span className="font-semibold text-slate-800">Progreso:</span> {executedCount}/
                {totalCount}
              </div>
              {data.session.expiresAt ? (
                <div>
                  <span className="font-semibold text-slate-800">Expira:</span>{' '}
                  {formatPublicDate(data.session.expiresAt)}
                </div>
              ) : null}
            </div>
          </div>

          {data.session.deliveryNotes ? (
            <Alert
              className="mt-9 rounded-2xl"
              type="info"
              showIcon
              title="Indicaciones para la evaluación"
              description={data.session.deliveryNotes}
            />
          ) : null}
        </Card>

        {!orderedResults.length ? (
          <Card className="rounded-3xl border-slate-100 shadow-sm">
            <Empty description="Esta evaluación UAT no tiene casos disponibles." />
          </Card>
        ) : null}

        {orderedResults.map((result, index) => {
          const isCollapsed = Boolean(collapsedCases[result.id]);
          const detailsId = `uat-case-details-${result.id}`;
          const draft = drafts[result.id] || {
            result: result.result,
            notes: result.notes || '',
          };
          const isPassed = draft.result === TestResult.PASSED;
          const isFailed = draft.result === TestResult.FAILED;
          const resultColors = isPassed
            ? 'border-emerald-200 bg-emerald-50/60 text-emerald-800 focus:border-emerald-500'
            : isFailed
              ? 'border-rose-200 bg-rose-50/60 text-rose-800 focus:border-rose-500'
              : 'border-slate-200 bg-white text-slate-700 focus:border-sky-400';

          return (
            <Card
              key={result.id}
              id={`uat-case-${result.id}`}
              tabIndex={-1}
              aria-label={`Caso ${index + 1}: ${result.testCaseTitle || 'Caso de prueba'}`}
              className="scroll-mt-6 rounded-3xl border-slate-100 shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500"
            >
              <div className="space-y-5">
                <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="text"
                        size="small"
                        icon={isCollapsed ? <RightOutlined /> : <DownOutlined />}
                        aria-expanded={!isCollapsed}
                        aria-controls={detailsId}
                        title={isCollapsed ? 'Mostrar detalles' : 'Ocultar detalles'}
                        aria-label={`${isCollapsed ? 'Mostrar' : 'Ocultar'} detalles del caso ${index + 1}: ${result.testCaseTitle || 'Caso de prueba'}`}
                        onClick={() =>
                          setCollapsedCases(current => ({
                            ...current,
                            [result.id]: !current[result.id],
                          }))
                        }
                      />
                      <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-700">
                        Caso {index + 1}
                      </span>
                      <Text className="text-xs font-bold uppercase tracking-widest text-slate-400">
                        {result.moduleName || 'Módulo'}
                      </Text>
                    </div>
                    <Title level={4} className="!mb-0 !text-slate-800">
                      {result.testCaseTitle || 'Caso de prueba'}
                    </Title>
                    <Text className="text-sm text-slate-500">
                      {result.functionalityName || 'Funcionalidad no disponible'}
                    </Text>
                  </div>
                  <div className="w-full max-w-xs">
                    <Text className="mb-2 block text-xs font-bold uppercase tracking-widest text-slate-400">
                      Resultado
                    </Text>
                    <div className="relative">
                      {isPassed || isFailed ? (
                        <span
                          aria-hidden="true"
                          className={`pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm ${isPassed ? 'text-emerald-600' : 'text-rose-600'}`}
                        >
                          {isPassed ? <CheckCircleOutlined /> : <CloseCircleOutlined />}
                        </span>
                      ) : null}
                      <select
                        aria-label={`Resultado del caso ${index + 1}`}
                        value={draft.result}
                        disabled={isReadOnly || !data.session.allowResultEditing}
                        onChange={event =>
                          setDrafts(current => ({
                            ...current,
                            [result.id]: {
                              ...draft,
                              result: event.target.value as TestResult,
                            },
                          }))
                        }
                        className={`h-11 w-full rounded-xl border pr-3 text-sm outline-none transition ${resultColors} ${isPassed || isFailed ? 'pl-9' : 'pl-3'}`}
                      >
                        {resultOptions().map(option => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                <div id={detailsId} hidden={isCollapsed} className="space-y-5">
                  <div className="grid gap-4 lg:grid-cols-3">
                    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                      <Text strong className="block text-slate-800">
                        Descripción
                      </Text>
                      <div className="mt-2">{renderRichText(result.testCaseDescription)}</div>
                    </div>
                    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                      <Text strong className="block text-slate-800">
                        Precondiciones
                      </Text>
                      <div className="mt-2">{renderRichText(result.preconditions)}</div>
                    </div>
                    <div className="rounded-2xl border border-slate-100 bg-slate-50 p-4">
                      <Text strong className="block text-slate-800">
                        Resultado esperado
                      </Text>
                      <div className="mt-2">{renderRichText(result.expectedResult)}</div>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-slate-100 bg-white p-4">
                    <Text strong className="block text-slate-800">
                      Pasos de prueba
                    </Text>
                    <div className="mt-2">{renderRichText(result.testSteps)}</div>
                  </div>

                  <div className="space-y-2">
                    <Text className="block text-xs font-bold uppercase tracking-widest text-slate-400">
                      Comentarios y evidencia
                    </Text>
                    <Suspense
                      fallback={
                        <div className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-400">
                          Cargando editor...
                        </div>
                      }
                    >
                      <EvidenceRichEditor
                  enableImageEditing
                  voiceSessionKey={result.id}
                        value={draft.notes}
                        onChange={value =>
                          setDrafts(current => ({
                            ...current,
                            [result.id]: {
                              ...draft,
                              notes: value,
                            },
                          }))
                        }
                        disabled={
                          isReadOnly ||
                          (!data.session.allowCommentEditing && !data.session.allowEvidenceUpload)
                        }
                        placeholder="Escribe aquí tus observaciones y, si aplica, pega o sube una evidencia."
                      />
                    </Suspense>
                  </div>
                </div>

                {!isReadOnly ? (
                  <div className="flex justify-end">
                    <Button
                      type="primary"
                      icon={<SaveOutlined />}
                      loading={isSavingResult}
                      onClick={() => void saveSingleResult(result.id)}
                      className="rounded-xl"
                    >
                      Guardar resultado
                    </Button>
                  </div>
                ) : null}
              </div>
            </Card>
          );
        })}

        <Card className="rounded-3xl border-slate-100 shadow-sm">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <Title level={4} className="!mb-1 !text-slate-800">
                Cierre de evaluación
              </Title>
              <Text className="text-slate-500">
                {completedSession
                  ? 'La evaluación está finalizada. Puedes consultar e imprimir el resumen de tus resultados.'
                  : 'Cuando hayas terminado de registrar los resultados, finaliza esta sesión para dejarla cerrada.'}
              </Text>
            </div>

            <div className="flex flex-col items-end gap-2">
              {!isReadOnly && !canCompleteSession ? (
                <Text className="max-w-md text-right text-sm text-amber-600">
                  {hasUnsavedChanges
                    ? 'Guarda los cambios pendientes antes de finalizar la evaluación.'
                    : pendingResultsCount > 0
                      ? 'Debes registrar y guardar el resultado de todas las pruebas antes de finalizar la evaluación.'
                      : 'La evaluación debe tener resultados guardados antes de finalizarse.'}
                </Text>
              ) : null}

              {completedSession ? (
                <Button type="primary" onClick={() => setIsSummaryOpen(true)} className="h-11 rounded-xl px-6">
                  Ver resumen
                </Button>
              ) : <Button
                type="primary"
                icon={<CheckCircleOutlined />}
                disabled={!canCompleteSession}
                loading={isCompletingSession}
                onClick={() => void handleComplete()}
                className="h-11 rounded-xl px-6"
              >
                Finalizar evaluación UAT
              </Button>}
            </div>
          </div>
        </Card>
        </div>
      </div>
      {completedSession ? (
        <PublicUatCompletionSummary
          data={completedSession}
          open={isSummaryOpen}
          onClose={() => setIsSummaryOpen(false)}
        />
      ) : null}
    </div>
  );
}
