// PreToolUse hook for Bash: blocks git/gh commands that would add AI attribution.
import { fileURLToPath } from 'node:url';

const ATTRIBUTION = /co-authored-by:\s*claude|claude-session:|generated with \[?claude code|noreply@anthropic\.com/i;
const WRITES = /git\s+commit|git\s+merge|git\s+tag\s+(-\S+\s+)*-a|gh\s+api\b[\s\S]*(pulls|issues|comments)|gh\s+(pr|issue)\s+(create|edit|comment|review)/i;

export function shouldBlock(command) {
  if (typeof command !== 'string') return false;
  return WRITES.test(command) && ATTRIBUTION.test(command);
}

export const REASON =
  'Blocked: AI attribution (Co-Authored-By, Claude-Session, "Generated with Claude Code") is not allowed in commits, PRs or comments in this repo. Remove it and retry.';

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  let input;
  try {
    input = JSON.parse(raw);
  } catch {
    process.exit(0);
  }
  if (input?.tool_name === 'Bash' && shouldBlock(input?.tool_input?.command)) {
    process.stderr.write(REASON + '\n');
    process.exit(2);
  }
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
