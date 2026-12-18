import { useMemo, useState } from 'react';
import { Modal } from 'antd';
import { deriveAutomationStatus, type Functionality, type TestCase } from '../types';
import { buildModuleAutomationCoverage } from '../utils/moduleAutomationCoverage';

export function AutomationModuleCoverage({ functionalities, testCases, scopeLabel }: {
  functionalities: Functionality[];
  testCases: TestCase[];
  scopeLabel: string;
}) {
  const [selectedModule, setSelectedModule] = useState<string | null>(null);
  const { modules, functionalityOf } = useMemo(
    () => buildModuleAutomationCoverage(functionalities, testCases),
    [functionalities, testCases],
  );
  const selected = modules.find(item => item.name === selectedModule);

  return (
    <div data-testid="automation-module-coverage" className="@container min-w-0 space-y-3">
      <div className="space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="m-0 text-base font-semibold text-qa-text">Casos automatizados por módulo</h3>
          <p className="m-0 text-xs text-qa-secondary">{scopeLabel}</p>
        </div>
        <p className="m-0 text-sm text-qa-secondary">Cada barra compara los casos automatizados con todos los casos del módulo.</p>
      </div>
      {modules.length === 0 ? <p className="text-sm text-qa-secondary">Sin módulos en este alcance.</p> : (
        <ul className="m-0 grid list-none grid-cols-1 gap-x-8 gap-y-2 p-0 @2xl:grid-cols-2 @5xl:grid-cols-3">
          {modules.map(item => (
            <li key={item.name} data-module-name={item.name} className="min-w-0">
              <div className="flex flex-col text-sm @md:flex-row @md:flex-wrap @md:items-center @md:justify-between @md:gap-x-3">
                <span className="min-w-0 break-words font-medium text-qa-text @md:min-w-[8ch]">{item.name}</span>
                <span className="flex w-full shrink-0 items-center justify-between gap-x-2 @md:w-auto @md:justify-end">
                  <span className="shrink-0 whitespace-nowrap tabular-nums text-qa-secondary">{item.automatedCases} de {item.totalCases} · {item.coverage === null ? 'Sin casos' : `${item.coverage}%`}</span>
                  <button type="button" aria-label={`Ver casos de ${item.name}`} className="inline-flex min-h-11 shrink-0 cursor-pointer items-center whitespace-nowrap rounded border-0 bg-transparent px-1 text-sm text-qa-primary hover:underline focus-visible:underline focus-visible:outline-2 focus-visible:outline-qa-primary" onClick={() => setSelectedModule(item.name)}>
                    Ver casos
                  </button>
                </span>
              </div>
              {item.coverage !== null ? (
                <div role="progressbar" aria-label={`Casos automatizados de ${item.name}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={item.coverage} aria-valuetext={`${item.automatedCases} de ${item.totalCases} automatizados (${item.coverage}%)`} className="h-2 overflow-hidden rounded-full bg-qa-border/60">
                  <div className="h-full rounded-full bg-qa-primary" style={{ width: `${item.coverage}%` }} />
                </div>
              ) : (
                <div aria-hidden="true" className="h-2 rounded-full border border-dashed border-qa-border" />
              )}
            </li>
          ))}
        </ul>
      )}
      <Modal open={Boolean(selected)} title={`Casos de ${selected?.name || ''}`} onCancel={() => setSelectedModule(null)} footer={null} width={760} styles={{ body: { maxHeight: '65dvh', overflowY: 'auto', overflowWrap: 'anywhere' } }}>
        {selected ? (
          <div className="min-w-0 space-y-3">
            <p className="m-0 text-sm text-qa-secondary">Solo lectura · {scopeLabel}</p>
            <p className="m-0 text-sm font-medium">{selected.automatedCases} de {selected.totalCases} casos automatizados · {selected.coverage === null ? 'Sin casos' : `${selected.coverage}%`}</p>
            <p className="m-0 text-xs text-qa-secondary">Denominador: todos los casos listados, incluidos los no automatizados, candidatos y obsoletos.</p>
            {selected.cases.length === 0 ? <p>Sin casos en este módulo.</p> : (
              <table className="w-full table-fixed border-collapse text-left text-sm">
                <caption className="sr-only">Casos incluidos en la cobertura de {selected.name}</caption>
                <thead><tr><th scope="col" className="w-1/4 border-b p-2">Funcionalidad</th><th scope="col" className="border-b p-2">Caso</th><th scope="col" className="w-1/3 border-b p-2">Automatización</th></tr></thead>
                <tbody>{selected.cases.map((item, index) => (
                  <tr key={`${item.documentId || item.id}-${index}`}>
                    <td className="border-b p-2 align-top" title={functionalityOf(item)?.name}>
                      {functionalityOf(item)?.id || '—'}
                      {functionalityOf(item)?.name ? <span className="block text-xs text-qa-secondary">{functionalityOf(item)?.name}</span> : null}
                    </td>
                    <td className="border-b p-2 align-top">{item.title}</td>
                    <td className="border-b p-2 align-top">{deriveAutomationStatus(item)}</td>
                  </tr>
                ))}</tbody>
              </table>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

export default AutomationModuleCoverage;
