// The waiting and process-tree helpers for the Java window check: polling a read until it is accepted, and finding the language bridge under the app's process tree.
// Pure functions: no process is read or signalled here.

/**
 * Reads a value until it is accepted or the time limit has passed. Reads at least once; sleeps pollMs between reads.
 *
 * @param {{ read: () => Promise<*>, accept: (value: *) => boolean, sleep: (ms: number) => Promise<void>, pollMs: number, limitMs: number, now?: () => number }} input the read, the test, the sleep, the interval, the limit and an optional clock
 * @returns {Promise<{ value: *, ok: boolean }>} the accepted value with ok true, or the last value read with ok false
 */
export async function pollUntil({ read, accept, sleep, pollMs, limitMs, now = Date.now }) {
  const start = now();
  let value = await read();
  for (;;) {
    if (accept(value)) return { value, ok: true };
    if (now() - start >= limitMs) return { value, ok: false };
    await sleep(pollMs);
    value = await read();
  }
}

/**
 * Lists the descendants of a root pid from a `ps -eo pid=,ppid=,args=` text: children, grandchildren and deeper.
 * The root itself, processes outside its tree and malformed lines are left out; a parent cycle does not loop.
 *
 * @param {string} listing the ps text, one process per line
 * @param {number} rootPid the pid whose descendants are wanted
 * @returns {{ pid: number, args: string }[]} the descendants with their pid and args
 */
export function descendantPids(listing, rootPid) {
  const rows = [];
  for (const line of listing.split('\n')) {
    const m = line.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/);
    if (m) rows.push({ pid: Number(m[1]), ppid: Number(m[2]), args: m[3] });
  }
  const parentOf = new Map(rows.map(r => [r.pid, r.ppid]));
  const inTree = pid => {
    const seen = new Set();
    let current = pid;
    while (parentOf.has(current) && !seen.has(current)) {
      seen.add(current);
      current = parentOf.get(current);
      if (current === rootPid) return true;
    }
    return false;
  };
  return rows
    .filter(r => r.pid !== rootPid && inTree(r.pid))
    .map(r => ({ pid: r.pid, args: r.args }));
}

/**
 * Finds the language bridge under the root pid: a descendant whose args hold `--lsp` and the engine jar.
 * The bridge may be a grandchild, as when the plugin host starts it.
 *
 * @param {{ listing: string, rootPid: number, engineJar: string }} input the ps text, the root pid and the engine jar path
 * @returns {number[]} the pids of the matching descendants
 */
export function bridgePidsOf({ listing, rootPid, engineJar }) {
  return descendantPids(listing, rootPid)
    .filter(p => /(^|\s)--lsp(\s|$)/.test(p.args) && p.args.includes(engineJar))
    .map(p => p.pid);
}
