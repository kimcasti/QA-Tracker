import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import test from 'node:test';

const root = process.cwd();
const read = (name: string): string => readFileSync(resolve(root, name), 'utf8');

test('local runtime, container and CI use the same supported Node 24 release', () => {
  assert.ok(existsSync(resolve(root, '.nvmrc')), 'Missing isolated Node 24 runtime pin');
  const pin = read('.nvmrc').trim();
  assert.match(pin, /^24\.\d+\.\d+$/);
  assert.equal(read('.node-version').trim(), pin);
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.engines.node, `>=${pin} <25`);
  assert.equal(pkg.packageManager, 'yarn@1.22.22');
  const docker = read('Dockerfile');
  assert.ok(docker.includes(`ARG NODE_VERSION=${pin}`));
  const images = docker.split('\n').filter(line => /^FROM node:/.test(line));
  assert.ok(images.length > 0);
  assert.ok(images.every(line => line.startsWith('FROM node:${NODE_VERSION}-')));
  const workflow = read('.github/workflows/security-checks.yml');
  assert.match(workflow, /node-version-file: ['"]?\.nvmrc/);
  assert.match(workflow, /yarn install --frozen-lockfile/);
  assert.doesNotMatch(workflow, /node-version: 20|npm ci/);
});

test('Linux frontend CI provisions Chromium for DOM unit regressions', () => {
  const workflow = read('.github/workflows/security-checks.yml');
  const browser = workflow.indexOf('yarn playwright install --with-deps chromium');
  const tests = workflow.indexOf('npm run test:unit');
  assert.ok(browser >= 0 && tests > browser, 'Install Chromium before the frontend unit suite');
});
