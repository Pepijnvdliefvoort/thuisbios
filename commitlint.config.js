// Blocks AI attribution trailers (the PreToolUse hook catches them earlier).
const AI_ATTRIBUTION = /co-authored-by:\s*claude|claude-session:|generated with \[?claude code|noreply@anthropic\.com/i;

export default {
  extends: ['@commitlint/config-conventional'],
  // Dependabot writes "Bump x from a to b" (sentence case); accept its bump commits.
  ignores: [(message) => /^\w+(\([^)]*\))?: Bump /.test(message)],
  plugins: [
    {
      rules: {
        'no-ai-attribution': (parsed) => [
          !AI_ATTRIBUTION.test(parsed.raw || ''),
          'commit message must not contain AI attribution (Co-Authored-By: Claude, Claude-Session, Generated with Claude Code)',
        ],
      },
    },
  ],
  rules: {
    'no-ai-attribution': [2, 'always'],
    'footer-max-line-length': [0],
    'body-max-line-length': [0],
    'footer-leading-blank': [1, 'always'],
  },
};
