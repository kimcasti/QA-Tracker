import {
  DeleteOutlined,
  EditOutlined,
  PushpinFilled,
  PushpinOutlined,
  SendOutlined,
} from '@ant-design/icons';
import { App as AntdApp, Button, Drawer, Empty, Popconfirm, Skeleton, Tag, Tooltip } from 'antd';
import dayjs from 'dayjs';
import { useTranslation } from 'react-i18next';
import { formatDateTime } from '../../../i18n/format';
import { useEffect, useMemo, useState } from 'react';
import BasicRichTextEditor from '../../../components/BasicRichTextEditor';
import RichTextContent from '../../../components/RichTextContent';
import { toApiError } from '../../../config/http';
import { hasMeaningfulEvidenceContent, normalizeEvidenceHtml } from '../../../utils/evidenceRichText';
import { useAuthSession } from '../../auth/context/AuthSessionProvider';
import { useWorkspaceAccess } from '../../workspace/hooks/useWorkspaceAccess';
import { useProjectComments } from '../hooks/useProjectComments';
import type { ProjectComment } from '../types/model';
import { isCommentEdited } from '../utils/isCommentEdited';

type ProjectCommentsDrawerProps = {
  projectId?: string;
  open: boolean;
  onClose: () => void;
};

function formatDate(value: string) {
  return formatDateTime(value, 'commentTime');
}

export default function ProjectCommentsDrawer({ projectId, open, onClose }: ProjectCommentsDrawerProps) {
  const { t } = useTranslation();
  const { message } = AntdApp.useApp();
  const { user } = useAuthSession();
  const { isViewer, isOwner, isQaLead, isArchivedProject } = useWorkspaceAccess();
  const { data: comments = [], isLoading, error, create, update, remove, isSaving } = useProjectComments(projectId);
  const [draft, setDraft] = useState('');
  const [editingComment, setEditingComment] = useState<ProjectComment | null>(null);
  // En un proyecto archivado nadie escribe, tampoco quien moderaba o escribió el comentario.
  const canModerate = (isOwner || isQaLead) && !isArchivedProject;

  useEffect(() => {
    if (open) return;
    setDraft('');
    setEditingComment(null);
  }, [open]);

  const sortedComments = useMemo(
    () => [...comments].sort((left, right) => Number(right.isPinned) - Number(left.isPinned) || dayjs(right.updatedAt).valueOf() - dayjs(left.updatedAt).valueOf()),
    [comments],
  );

  const saveComment = async () => {
    if (!hasMeaningfulEvidenceContent(draft)) {
      message.warning(t('project.comments.write_first'));
      return;
    }
    try {
      if (editingComment) {
        await update({ documentId: editingComment.documentId, update: { content: draft } });
        message.success(t('project.comments.updated'));
      } else {
        await create(draft);
        message.success(t('project.comments.published'));
      }
      setDraft('');
      setEditingComment(null);
    } catch (saveError) {
      message.error(toApiError(saveError).message || t('project.comments.save_failed'));
    }
  };

  const startEdit = (comment: ProjectComment) => {
    setEditingComment(comment);
    setDraft(normalizeEvidenceHtml(comment.content));
  };

  const handleDelete = async (comment: ProjectComment) => {
    try {
      await remove(comment.documentId);
      if (editingComment?.documentId === comment.documentId) {
        setEditingComment(null);
        setDraft('');
      }
      message.success(t('project.comments.deleted'));
    } catch (deleteError) {
      message.error(toApiError(deleteError).message || t('project.comments.delete_failed'));
    }
  };

  return (
    <Drawer
      title={<div><div className="text-base font-semibold text-slate-800">{t('project.comments.title')}</div><div className="mt-0.5 text-xs font-normal text-slate-500">{t('project.comments.subtitle')}</div></div>}
      open={open}
      onClose={onClose}
      size="min(520px, 100vw)"
      destroyOnHidden
      className="qa-project-comments-drawer"
      styles={{ body: { padding: 20, background: '#f8fafc' } }}
    >
      {!isViewer ? (
        <section className="mb-5 rounded-2xl border border-slate-200 bg-white p-3 shadow-sm">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-slate-700">{editingComment ? t('project.comments.edit') : t('project.comments.new')}</span>
            {editingComment ? <Button type="link" size="small" onClick={() => { setEditingComment(null); setDraft(''); }}>{t('project.comments.cancel_edit')}</Button> : null}
          </div>
          <BasicRichTextEditor
            value={draft}
            onChange={setDraft}
            voiceSessionKey={`project-comment:${projectId || ''}:${editingComment?.documentId || 'new'}`}
            placeholder={t('project.comments.placeholder')}
            minHeightClassName="min-h-[96px]"
          />
          <div className="mt-3 flex justify-end">
            <Button type="primary" icon={<SendOutlined />} loading={isSaving} onClick={() => void saveComment()}>
              {editingComment ? t('project.comments.save_changes') : t('project.comments.publish')}
            </Button>
          </div>
        </section>
      ) : (
        <div className="mb-5 rounded-xl border border-sky-100 bg-sky-50 px-3 py-2 text-sm text-sky-800">{t('project.comments.read_only')}</div>
      )}

      {isLoading ? <Skeleton active paragraph={{ rows: 6 }} /> : null}
      {error ? <div className="rounded-xl border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">{t('project.comments.load_failed')}</div> : null}
      {!isLoading && !error && sortedComments.length === 0 ? <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t('project.comments.empty')} /> : null}

      <div className="space-y-3" aria-label={t('project.comments.title')}>
        {sortedComments.map(comment => {
          const isAuthor = !isArchivedProject && comment.author?.id === user?.id;
          const canDelete = isAuthor || canModerate;
          return (
            <article key={comment.documentId} className={`rounded-2xl border bg-white p-4 shadow-sm ${comment.isPinned ? 'border-sky-200 ring-1 ring-sky-100' : 'border-slate-200'}`}>
              <div className="mb-2 flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><span className="truncate text-sm font-semibold text-slate-800">{comment.author?.username || t('project.comments.user')}</span>{comment.isPinned ? <Tag color="blue" className="m-0 rounded-full text-[11px]"><PushpinFilled /> {t('project.comments.pinned')}</Tag> : null}</div>
                  <div className="mt-0.5 text-xs text-slate-400">{formatDate(comment.createdAt)}{isCommentEdited(comment) ? ` · ${t('project.comments.edited')}` : ''}</div>
                </div>
                <div className="flex items-center gap-1">
                  {canModerate ? <Tooltip title={comment.isPinned ? t('project.comments.unpin') : t('project.comments.pin')}><Button type="text" size="small" icon={comment.isPinned ? <PushpinFilled /> : <PushpinOutlined />} onClick={() => void update({ documentId: comment.documentId, update: { isPinned: !comment.isPinned } })} aria-label={comment.isPinned ? t('project.comments.unpin_aria') : t('project.comments.pin')} /></Tooltip> : null}
                  {isAuthor ? <Tooltip title={t('common.edit')}><Button type="text" size="small" icon={<EditOutlined />} onClick={() => startEdit(comment)} aria-label={t('project.comments.edit')} /></Tooltip> : null}
                  {canDelete ? <Popconfirm title={t('project.comments.delete_confirm')} description={t('project.comments.delete_hint')} okText={t('common.delete')} okButtonProps={{ danger: true }} cancelText={t('common.cancel')} onConfirm={() => void handleDelete(comment)}><Button type="text" danger size="small" icon={<DeleteOutlined />} aria-label={t('project.comments.delete')} /></Popconfirm> : null}
                </div>
              </div>
              <RichTextContent value={comment.content} className="qa-rich-text-content text-sm leading-6 text-slate-700" />
            </article>
          );
        })}
      </div>
    </Drawer>
  );
}
