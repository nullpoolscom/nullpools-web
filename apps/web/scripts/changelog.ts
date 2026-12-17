// Writes public/changelog.atom and ../../CHANGELOG.md from src/lib/changelog.ts. Run: pnpm changelog
import { writeFileSync } from 'node:fs';
import { changelog } from '../src/lib/changelog';

const site = 'https://nullpools.com';
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const atom = `<?xml version="1.0" encoding="utf-8"?>
<feed xmlns="http://www.w3.org/2005/Atom">
  <title>Nullpools changelog</title>
  <link href="${site}/changelog.atom" rel="self"/>
  <link href="${site}/changelog"/>
  <id>${site}/changelog</id>
  <updated>${changelog[0]!.date}T00:00:00Z</updated>
${changelog.map((e) => `  <entry>
    <title>${esc(e.title)}</title>
    <link href="${esc(e.source.href)}"/>
    <id>${site}/changelog#${e.date}-${esc(e.title.toLowerCase().replace(/[^a-z0-9]+/g, '-'))}</id>
    <updated>${e.date}T00:00:00Z</updated>
    <summary>${esc(e.summary)}</summary>
    <content type="html">${esc(`<ul>${e.items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`)}</content>
  </entry>`).join('\n')}
</feed>
`;
writeFileSync(new URL('../public/changelog.atom', import.meta.url), atom);

const md = `# Changelog

Changes to the contracts, the ledger, the relayer and the order flow, with the date and the public code behind each one. Also at ${site}/changelog. The contracts are not audited yet.

${changelog.map((e) => `## ${e.date} · ${e.title}\n\n${e.summary}\n\n${e.items.map((i) => `- ${i}`).join('\n')}\n\nCode: [${e.source.label}](${e.source.href})\n`).join('\n')}`;
writeFileSync(new URL('../../../../CHANGELOG.md', import.meta.url), md);
console.log('changelog written');
