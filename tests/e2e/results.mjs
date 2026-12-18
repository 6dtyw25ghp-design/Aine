// Diagnóstico E2E persistible: el log de Actions no siempre es
// accesible (anotaciones públicas solo decían «exit code 1» en el
// flake WebKit del PR #2), así que cada fallo deja anotación con
// escenario y causa, y el runner guarda este resumen como artefacto.
const escapeData = value => String(value)
  .replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A');

export function githubErrorAnnotation(browser, name, error) {
  const message = error?.message || String(error);
  return `::error title=E2E ${escapeData(browser)}::` +
    `${escapeData(name)} — ${escapeData(message)}`;
}

export function formatE2EResults(browser, results) {
  const count = status => results.filter(r => r.status === status).length;
  const lines = results.map(result => {
    if (result.status === 'pass') return `✔ ${result.name}`;
    if (result.status === 'skip')
      return `- ${result.name}: saltado (${result.message || 'sin motivo'})`;
    const detail = String(result.message || 'sin detalle')
      .split('\n').map(line => `  ${line}`).join('\n');
    return `✖ ${result.name}\n${detail}`;
  });
  lines.push(`E2E ${browser}: ${count('pass')} en verde, ` +
    `${count('fail')} en rojo, ${count('skip')} saltados de ${results.length}.`);
  return lines.join('\n') + '\n';
}
