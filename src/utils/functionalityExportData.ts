import type { Functionality } from '../types';
import { tr } from '../i18n/format';
import i18n from '../i18n/i18n';
import {
  labelImpact,
  labelPriority,
  labelProbability,
  labelRisk,
  labelTestStatus,
} from '../i18n/labels';

export function buildFunctionalityExportData(functionalities: Functionality[]) {
  return functionalities.map(item => ({
    [tr('planning.fn.export.col.id')]: item.id || '',
    [tr('planning.fn.export.col.module')]: item.module || '',
    [tr('planning.fn.export.col.functionality')]: item.name || '',
    [tr('planning.fn.export.col.jiraKey')]: item.jiraIssueKey || '',
    [tr('planning.fn.export.col.jira')]: item.jiraTaskUrl || '',
    [tr('planning.fn.export.col.jiraType')]: item.jiraIssueType || '',
    [tr('planning.fn.export.col.roles')]: Array.isArray(item.roles) ? item.roles.join(', ') : '',
    Core: item.isCore ? tr('planning.common.yes') : tr('planning.common.no'),
    [tr('planning.fn.export.col.regression')]: item.isRegression ? tr('planning.common.yes') : tr('planning.common.no'),
    Smoke: item.isSmoke ? tr('planning.common.yes') : tr('planning.common.no'),
    [tr('planning.fn.export.col.lastChange')]: item.lastFunctionalChangeAt || '',
    [tr('planning.fn.export.col.deliveryDate')]: item.deliveryDate || '',
    Sprint: item.sprint || '',
    [tr('planning.fn.export.col.priority')]: item.priority ? labelPriority(item.priority, i18n.t) : '',
    [tr('planning.fn.export.col.impact')]: item.impactLevel ? labelImpact(item.impactLevel) : '',
    [tr('planning.fn.export.col.probability')]: item.probabilityLevel ? labelProbability(item.probabilityLevel) : '',
    [tr('planning.fn.export.col.risk')]: item.riskLevel ? labelRisk(item.riskLevel, i18n.t) : '',
    [tr('planning.fn.export.col.status')]: item.status ? labelTestStatus(item.status, i18n.t) : '',
  }));
}
