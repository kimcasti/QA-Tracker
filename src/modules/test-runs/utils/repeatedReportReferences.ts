function normalize(value?: string | null) {
  return (value || '').trim().toLowerCase();
}

/**
 * Referencias del reporte que hacen ambiguo el emparejamiento: aparecen en más de un
 * resultado del reporte Y las usa como `automationReference` algún caso automatizado de la
 * ejecución. Una referencia repetida que ningún caso de la ejecución usa no cambia nada.
 *
 * Devuelve las referencias tal como las escribió el caso, sin repetir y en el orden de los casos.
 */
export function findRepeatedReportReferences(
  reportResults: ReadonlyArray<{ referenceCandidates: readonly string[] }>,
  automatedCaseReferences: ReadonlyArray<string | null | undefined>,
): string[] {
  const resultsPerReference = new Map<string, number>();

  reportResults.forEach(reportResult => {
    new Set(reportResult.referenceCandidates.map(normalize).filter(Boolean)).forEach(candidate => {
      resultsPerReference.set(candidate, (resultsPerReference.get(candidate) || 0) + 1);
    });
  });

  const reported = new Set<string>();
  const repeated: string[] = [];

  automatedCaseReferences.forEach(reference => {
    const normalized = normalize(reference);
    if (!normalized || reported.has(normalized)) return;
    if ((resultsPerReference.get(normalized) || 0) > 1) {
      reported.add(normalized);
      repeated.push((reference || '').trim());
    }
  });

  return repeated;
}
