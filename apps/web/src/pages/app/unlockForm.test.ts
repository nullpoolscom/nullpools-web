import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AppCtx } from './ctx';

const lockedCtx = {
  acct: { phase: 'locked', error: null, busy: false, unlock: async () => {}, forget: () => { throw new Error('must not run on render'); } },
} as unknown as AppCtx;

test('the locked screen offers "Forgot passphrase?" and holds the removal back until it is opened', async () => {
  // tsx compiles JSX with the classic runtime, which looks up a global React.
  (globalThis as { React?: typeof React }).React = React;
  const { UnlockForm } = await import('./AccountSection');
  const html = renderToStaticMarkup(React.createElement(UnlockForm, { ctx: lockedCtx }));
  assert.match(html, /Forgot passphrase\?/);
  assert.match(html, /Unlock/);
  assert.doesNotMatch(html, /Remove from this browser/);
  assert.doesNotMatch(html, /Yes, remove/);
});
