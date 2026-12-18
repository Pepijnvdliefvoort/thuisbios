// Pure helper for the start page; also imported by the unit test.

/** How long a stored "tried to open the server offline" mark blocks an automatic retry. */
export const OFFLINE_TRY_MS = 10000;

/** True when the stored timestamp (ms, as text) is a recent offline attempt, so the start page must not auto-connect again. */
export function recentOfflineTry(stamp, now = Date.now()) {
  const t = Number(stamp);
  if (!stamp || !Number.isFinite(t)) return false;
  const age = now - t;
  return age >= 0 && age < OFFLINE_TRY_MS;
}
