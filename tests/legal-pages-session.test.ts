import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const source = readFileSync('src/App.tsx', 'utf8');

test('legal pages render for an authenticated session before the workspace', () => {
  const legalBranch = source.indexOf(
    "if (isAuthenticated && user && (publicView === 'terms' || publicView === 'privacy' || publicView === 'ai-policy'))",
  );
  const publicBranch = source.indexOf('if (!isAuthenticated || !user ||');
  const workspace = source.indexOf('<WorkspaceApp currentUser');
  const loading = source.indexOf("if (status === 'loading')");
  assert.ok(legalBranch > loading, 'the loading screen stays first');
  assert.ok(legalBranch > 0 && legalBranch < publicBranch && publicBranch < workspace);
  const block = source.slice(legalBranch, publicBranch);
  for (const page of ['<TermsPage />', '<PrivacyPage />', '<AIPolicyPage />']) assert.ok(block.includes(page));
  assert.equal(block.includes('logout'), false);
});

test('legal layout offers no login action and links back to the root', () => {
  const layout = readFileSync('src/modules/legal/components/LegalLayout.tsx', 'utf8');
  const header = readFileSync('src/modules/public/components/PublicHeader.tsx', 'utf8');
  const footer = readFileSync('src/modules/public/components/PublicFooter.tsx', 'utf8');
  assert.equal(/Iniciar sesi/.test(layout), false);
  assert.equal(/Iniciar sesi/.test(footer), false);
  assert.match(layout, /to="\/"/);
  assert.match(header, /to="\/"/);
  // El encabezado mínimo (el de las páginas legales) no incluye acciones de acceso.
  const minimal = header.slice(header.indexOf("props.variant === 'minimal'"), header.indexOf('return <FullHeader'));
  assert.equal(/Iniciar sesi|onLogin|onSignup/.test(minimal), false);
});
