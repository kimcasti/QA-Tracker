import { useEffect, useState } from 'react';
import { Alert, Button, Card, Empty, Input, Select, Table, Tag, Tooltip, Typography } from 'antd';
import type { ColumnsType } from 'antd/es/table';
import { EyeOutlined, LinkOutlined, PictureOutlined, SearchOutlined, VideoCameraOutlined } from '@ant-design/icons';
import dayjs from 'dayjs';
import { datePattern } from '../../../i18n/format';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'react-router-dom';
import { useProjects } from '../../projects/hooks/useProjects';
import { useWorkspaceAccess } from '../../workspace/hooks/useWorkspaceAccess';
import { useObservationProjectDocumentId, useObservations } from '../hooks/useObservations';
import { OBSERVATIONS_PAGE_SIZE } from '../services/observationsService';
import { OBSERVATION_STATUSES, type ObservationStatus } from '../types/contract';
import type { Observation } from '../types/model';
import ObservationDeleteButton from './ObservationDeleteButton';
import ObservationDetailDrawer from './ObservationDetailDrawer';
import ObservationSourceModal from './ObservationSourceModal';
import ObservationStatusControl from './ObservationStatusControl';
import { OBSERVATION_STATUS_COLORS } from './observationStatus';

const SEARCH_DEBOUNCE_MS = 350;

export default function ObservationsPage({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const { isViewer, canAccessSettings, canDeleteObservations } = useWorkspaceAccess();
  const { projectDocumentId, isResolving, resolveError } = useObservationProjectDocumentId(projectId);
  // Misma consulta ['projects'] que usa App.tsx: sale de la caché, no hace otra petición.
  const { data: projects } = useProjects();
  const projectName = projects?.find(project => project.id === projectId)?.name;

  // La campana y las tarjetas llegan con el filtro «Pendiente» en el estado de la navegación.
  const location = useLocation();
  const requestedStatus: ObservationStatus | undefined =
    location.state?.observationStatus === 'pending' ? 'pending' : undefined;

  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ObservationStatus | undefined>(requestedStatus);
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sourceOpen, setSourceOpen] = useState(false);

  // Búsqueda con debounce; cambiar el filtro vuelve a la página 1.
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Si ya se estaba en esta página no se vuelve a montar: se aplica en cada navegación.
  useEffect(() => {
    if (!requestedStatus) return;
    setStatus(requestedStatus);
    setSearchInput('');
    setSearch('');
    setPage(1);
  }, [location.key, requestedStatus]);

  const { data, isLoading, isFetching, isError, refetch } = useObservations(projectDocumentId, {
    search,
    status,
    page,
    pageSize: OBSERVATIONS_PAGE_SIZE,
  });

  const hasFilters = Boolean(search.trim() || status);
  const canEdit = !isViewer;

  // Si se elimina la única fila de una página que no es la primera, se vuelve a la anterior.
  const handleDeleted = (documentId: string) => {
    if (page > 1 && data?.items.length === 1) setPage(page - 1);
    if (selectedId === documentId) setSelectedId(null);
  };

  const columns: ColumnsType<Observation> = [
    {
      title: t('observations.col.name'),
      dataIndex: 'reporterName',
      key: 'name',
      width: 170,
      render: (value: string) => <span className="font-medium text-slate-800">{value}</span>,
    },
    {
      title: t('observations.col.email'),
      dataIndex: 'reporterEmail',
      key: 'email',
      width: 200,
      render: (value: string) => <span className="break-all text-slate-600">{value}</span>,
    },
    {
      title: t('observations.col.note'),
      key: 'note',
      render: (_value, record) => {
        const text = record.noteText.trim() || (record.result === 'ok' ? t('observations.ok_given') : '');
        return (
          <div className="flex min-w-[220px] flex-col gap-1">
            <Typography.Paragraph className="!mb-0" ellipsis={{ rows: 2, tooltip: text || undefined }}>
              {text}
            </Typography.Paragraph>
            <div className="flex items-center gap-1">
              <Tag className="m-0 text-[10px]" color={record.result === 'ok' ? 'green' : 'default'}>
                {t(`observations.result.${record.result}`)}
              </Tag>
              {record.hasScreenshot ? (
                <Tooltip title={t('observations.has_screenshot')}>
                  <PictureOutlined className="text-slate-400" role="img" aria-label={t('observations.has_screenshot')} />
                </Tooltip>
              ) : null}
              {record.hasRecording ? (
                <Tooltip title={t('observations.has_recording')}>
                  <VideoCameraOutlined className="text-slate-400" role="img" aria-label={t('observations.has_recording')} />
                </Tooltip>
              ) : null}
            </div>
          </div>
        );
      },
    },
    {
      title: t('observations.col.status'),
      dataIndex: 'status',
      key: 'status',
      width: 170,
      render: (value: ObservationStatus, record) => (
        <ObservationStatusControl
          documentId={record.documentId}
          status={value}
          projectDocumentId={projectDocumentId}
          canEdit={canEdit}
        />
      ),
    },
    {
      title: t('observations.col.created'),
      dataIndex: 'createdAt',
      key: 'createdAt',
      width: 150,
      render: (value: string) => <span className="whitespace-nowrap">{dayjs(value).format(datePattern('shortTime'))}</span>,
    },
    {
      title: t('observations.col.actions'),
      key: 'actions',
      width: canDeleteObservations ? 120 : 90,
      align: 'center',
      render: (_value, record) => (
        <div className="flex items-center justify-center">
          <Tooltip title={t('observations.view_detail')}>
            <Button
              type="text"
              icon={<EyeOutlined />}
              aria-label={`${t('observations.view_detail')}: ${record.reporterName}`}
              onClick={() => setSelectedId(record.documentId)}
            />
          </Tooltip>
          {canDeleteObservations ? (
            <ObservationDeleteButton
              documentId={record.documentId}
              reporterName={record.reporterName}
              projectDocumentId={projectDocumentId}
              onDeleted={handleDeleted}
            />
          ) : null}
        </div>
      ),
    },
  ];

  const empty = (
    <Empty
      image={Empty.PRESENTED_IMAGE_SIMPLE}
      description={
        <div className="flex flex-col items-center gap-2">
          <span>{hasFilters ? t('observations.empty_filtered') : t('observations.empty')}</span>
          {!hasFilters && canAccessSettings ? (
            <Button type="primary" icon={<LinkOutlined />} onClick={() => setSourceOpen(true)}>
              {t('observations.connect')}
            </Button>
          ) : null}
        </div>
      }
    />
  );

  const loadFailed = isError || Boolean(resolveError);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Typography.Title level={3} className="!mb-1">{t('observations.title')}</Typography.Title>
          <Typography.Text type="secondary">{t('observations.subtitle')}</Typography.Text>
        </div>
        {canAccessSettings ? (
          <Button icon={<LinkOutlined />} onClick={() => setSourceOpen(true)}>
            {t('observations.connect')}
          </Button>
        ) : null}
      </div>

      <Card size="small" className="rounded-2xl">
        <div className="flex flex-wrap gap-3">
          <Input
            allowClear
            className="max-w-md"
            prefix={<SearchOutlined />}
            placeholder={t('observations.search_placeholder')}
            aria-label={t('observations.search_label')}
            value={searchInput}
            onChange={event => setSearchInput(event.target.value)}
          />
          <Select<ObservationStatus>
            allowClear
            className="min-w-[180px]"
            placeholder={t('observations.status_placeholder')}
            aria-label={t('observations.status_label')}
            value={status}
            onChange={value => {
              setStatus(value);
              setPage(1);
            }}
            options={OBSERVATION_STATUSES.map(value => ({
              value,
              label: <Tag color={OBSERVATION_STATUS_COLORS[value]} className="m-0">{t(`observations.status.${value}`)}</Tag>,
            }))}
          />
        </div>
      </Card>

      {loadFailed ? (
        <Alert
          type="error"
          showIcon
          title={t('observations.load_error')}
          action={<Button size="small" onClick={() => refetch()}>{t('observations.retry')}</Button>}
        />
      ) : null}

      <Card size="small" className="rounded-2xl">
        <Table<Observation>
          rowKey="documentId"
          columns={columns}
          dataSource={data?.items ?? []}
          loading={isResolving || isLoading || isFetching}
          locale={{ emptyText: empty }}
          scroll={{ x: 960 }}
          pagination={{
            current: page,
            pageSize: OBSERVATIONS_PAGE_SIZE,
            total: data?.total ?? 0,
            showSizeChanger: false,
            showTotal: total => t('observations.total', { total }),
            onChange: next => setPage(next),
          }}
        />
      </Card>

      <ObservationDetailDrawer
        documentId={selectedId}
        projectDocumentId={projectDocumentId}
        canEdit={canEdit}
        canDelete={canDeleteObservations}
        onClose={() => setSelectedId(null)}
        onDeleted={handleDeleted}
      />
      {canAccessSettings ? (
        <ObservationSourceModal
          open={sourceOpen}
          projectDocumentId={projectDocumentId}
          projectName={projectName}
          onClose={() => setSourceOpen(false)}
        />
      ) : null}
    </div>
  );
}
