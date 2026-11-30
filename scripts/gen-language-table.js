import fs from 'node:fs';

/**
 * Format a Markdown language status table from `data/language-status.json` entries.
 * @param {Array<{ code: string, nativeLabel: string, label: string, locale: string, status: string, voiceTested: boolean, notes?: string }>} rows
 * @returns {string}
 */
export function formatLanguageMarkdownTable(rows) {
  const header = '| Code | Language | Locale | Status | Voice Tested | Notes |\n| :--- | :--- | :--- | :--- | :--- | :--- |';
  const body = rows.map(r =>
    `| \`${r.code}\` | ${r.nativeLabel} (${r.label}) | \`${r.locale}\` | **${r.status}** | ${r.voiceTested ? 'Yes' : 'No'} | ${r.notes || '—'} |`
  );
  return [header, ...body].join('\n');
}

if (import.meta.url === `file://${process.argv[1]}` || process.argv[1]?.endsWith('gen-language-table.js')) {
  const rows = JSON.parse(fs.readFileSync(new URL('../data/language-status.json', import.meta.url), 'utf8'));
  console.log(formatLanguageMarkdownTable(rows));
}
