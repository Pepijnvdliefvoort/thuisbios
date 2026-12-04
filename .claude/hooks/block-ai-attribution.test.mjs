import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldBlock } from './block-ai-attribution.mjs';

test('blocks a commit with a Co-Authored-By trailer', () => {
  const cmd = 'git commit -m "feat: x\n\nCo-Authored-By: Claude <noreply@anthropic.com>"';
  assert.equal(shouldBlock(cmd), true);
});

test('blocks a commit with a session trailer', () => {
  assert.equal(shouldBlock('git commit -m "fix: y" -m "Claude-Session: https://claude.ai/code/session_1"'), true);
});

test('blocks a PR body with a generated-with footer', () => {
  const cmd = 'gh pr create --title "feat: x" --body "Summary\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)"';
  assert.equal(shouldBlock(cmd), true);
});

test('blocks a gh api call that creates a pull request with attribution', () => {
  assert.equal(shouldBlock('gh api repos/o/r/pulls -f body="Co-authored-by: Claude"'), true);
});

test('allows a clean commit', () => {
  assert.equal(shouldBlock('git commit -m "feat: add thing"'), false);
});

test('allows commands that only mention the text without writing', () => {
  assert.equal(shouldBlock('grep -rn "noreply@anthropic.com" .'), false);
});

test('ignores non-string input', () => {
  assert.equal(shouldBlock(undefined), false);
});
