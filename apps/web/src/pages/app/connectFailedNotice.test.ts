import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

test('the connect-failed notice tells the user to add Robinhood Chain and offers the button', async () => {
  // tsx compiles JSX with the classic runtime, which looks up a global React.
  (globalThis as { React?: typeof React }).React = React;
  const { default: ConnectFailedNotice } = await import('./ConnectFailedNotice');
  const html = renderToStaticMarkup(React.createElement(ConnectFailedNotice, { onClose: () => {} }));
  assert.match(html, /declined the connection/);
  assert.match(html, /Robinhood Chain/);
  assert.match(html, /Add Robinhood Chain/);
  assert.match(html, /role="alert"/);
  assert.doesNotMatch(html, /undefined|\[object/);
});
