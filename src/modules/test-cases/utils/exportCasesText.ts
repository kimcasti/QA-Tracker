import type { TestCase } from '../../../types';
import { tr } from '../../../i18n/format';
import i18n from '../../../i18n/i18n';
import { labelPriority, labelTestType } from '../../../i18n/labels';

export function caseFieldToText(value: string = ''): string {
  if (!/<\/?[a-z][^>]*>/i.test(value)) return value.trim();
  const doc = new DOMParser().parseFromString(value, 'text/html');
  doc.querySelectorAll('script, style').forEach(node => node.remove());
  doc.querySelectorAll('li').forEach(node => {
    const siblings = Array.from(node.parentElement?.children || []);
    const prefix = node.parentElement?.tagName === 'OL' ? `${siblings.indexOf(node) + 1}. ` : '- ';
    node.prepend(doc.createTextNode(prefix));
  });
  doc.querySelectorAll('br').forEach(node => node.replaceWith(doc.createTextNode('\n')));
  doc.querySelectorAll('p, div, li, h1, h2, h3, h4, pre, tr').forEach(node => node.append(doc.createTextNode('\n')));
  return (doc.body.textContent || '').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n').trim();
}

export function buildCasesText(functionalityName: string, cases: TestCase[]): string {
  return [
    tr('planning.casesText.title', { name: functionalityName }), tr('planning.casesText.total', { count: cases.length }), '',
    ...cases.map((item, index) => [
      tr('planning.casesText.case', { number: index + 1, title: item.title }),
      tr('planning.casesText.type', { value: labelTestType(item.testType) }),
      tr('planning.casesText.priority', { value: labelPriority(item.priority, i18n.t) }),
      '', tr('planning.casesText.description'), caseFieldToText(item.description) || tr('planning.casesText.noDescription'),
      '', tr('planning.casesText.preconditions'), caseFieldToText(item.preconditions) || tr('planning.casesText.noPreconditions'),
      '', tr('planning.casesText.steps'), caseFieldToText(item.testSteps) || tr('planning.casesText.noSteps'),
      '', tr('planning.casesText.expected'), caseFieldToText(item.expectedResult) || tr('planning.casesText.noExpected'),
    ].join('\n')),
  ].join('\n\n');
}

export function downloadCasesText(functionalityName: string, cases: TestCase[]) {
  const name = functionalityName.replace(/[<>:"/\\|?*\x00-\x1f]/g, '-').replace(/[. ]+$/g, '').trim().slice(0, 100) || tr('planning.casesText.defaultName');
  const blob = new Blob(['\uFEFF', buildCasesText(functionalityName, cases)], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = tr('planning.casesText.fileName', { name });
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
