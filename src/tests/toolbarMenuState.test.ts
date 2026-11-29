import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toggleExclusiveToolbarMenu,
  formatCompactDisplaySummary,
  formatCompactCompletionText,
} from '../services/toolbarMenuState';

test('toggleExclusiveToolbarMenu toggles open/closed and switches exclusively between menus', () => {
  assert.equal(toggleExclusiveToolbarMenu(null, 'display'), 'display');
  assert.equal(toggleExclusiveToolbarMenu('display', 'display'), null);
  assert.equal(toggleExclusiveToolbarMenu('display', 'audio'), 'audio');
  assert.equal(toggleExclusiveToolbarMenu('audio', 'backup'), 'backup');
});

test('formatCompactDisplaySummary formats uiScale and fontSize concisely', () => {
  assert.equal(formatCompactDisplaySummary(100, 24), '100% · 24px');
  assert.equal(formatCompactDisplaySummary(115, 30), '115% · 30px');
});

test('formatCompactCompletionText clamps values and computes percent and ratioText', () => {
  assert.deepEqual(formatCompactCompletionText(5, 10), { percent: 50, ratioText: '5/10' });
  assert.deepEqual(formatCompactCompletionText(0, 0), { percent: 0, ratioText: '0/0' });
  assert.deepEqual(formatCompactCompletionText(12, 10), { percent: 100, ratioText: '10/10' });
  assert.deepEqual(formatCompactCompletionText(-3, 8), { percent: 0, ratioText: '0/8' });
});
