// Vice Versa - GNU GPL v3 with the additional terms in NOTICE; see LICENSE.
// EXTRAS (Vice Versa only): long work done beside the page (off-page-worker.js), several jobs at once, so that the page never
// stands still for it and a new person is there sooner. run(kind, data) answers what the job gives; it rejects where there are no
// workers or one breaks: whoever asked does the work on the page then.
export const NAME = 'off-page';
const KEEP = 6;                                                 // so many heads and bodies each of them remembers

export function createOffPage({size = 0, url = new URL('./off-page-worker.js' + new URL(import.meta.url).search, import.meta.url), make = u => new Worker(u, {type: 'module'})} = {}) {
  const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4, most = size || Math.max(1, Math.min(4, cores - 1));
  const crew = [], todo = [], keys = new WeakMap();
  let next = 0, id = 0, off = typeof Worker === 'undefined' && !size, answered = false;
  const fail = (w, e) => {
    if (!answered) off = true;                                  // (it never worked here)
    const i = crew.indexOf(w);
    if (i >= 0) crew.splice(i, 1);
    w.port.terminate?.();
    w.job?.no(e); w.job = null;
    if (off) for (const j of todo.splice(0)) j.no(e); else pump();
  };
  function hire() {
    const w = {port: make(url), job: null, has: new Map()};
    w.port.onmessage = ({data}) => {
      const j = w.job;
      if (!j || data.id !== j.id) return;
      answered = true; w.job = null;
      if (data.error) j.no(new Error(data.error)); else j.yes(data.out);
      pump();
    };
    w.port.onerror = e => { e.preventDefault?.(); fail(w, new Error(e.message || 'worker')); };
    crew.push(w);
    return w;
  }
  function pump() {
    while (todo.length) {
      let w = crew.find(x => !x.job);
      if (!w && crew.length < most) { try { w = hire(); } catch (e) { off = true; for (const j of todo.splice(0)) j.no(e); return; } }
      if (!w) return;
      const j = todo.shift();
      w.job = j; j.id = ++id;
      // what is kept over there goes along the first time only
      const drop = [], data = {...j.data};
      for (const k of j.keep) {
        const x = data[k];
        if (!x) continue;
        const had = w.has.get(x.key);
        w.has.delete(x.key); w.has.set(x.key, true);
        data[k] = had ? {key: x.key} : {key: x.key, data: x.data()};
      }
      for (const key of w.has.keys()) { if (w.has.size <= KEEP) break; w.has.delete(key); drop.push(key); }
      try { w.port.postMessage({id: j.id, kind: j.kind, data, drop}); } catch (e) { w.job = null; w.has.clear(); j.no(e); }
    }
  }
  return {
    get on() { return !off; },
    // keep: which of the data are things to be remembered: {key, data()}
    run: (kind, data, keep = []) => (off ? Promise.reject(new Error('no workers')) : new Promise((yes, no) => { todo.push({kind, data, keep, yes, no}); pump(); })),
    // a number for a thing that is sent once
    keyOf: x => { let k = keys.get(x); if (!k) keys.set(x, k = ++next); return k; },
    // the code over there, read before it is needed
    warm(n = 2) { while (!off && crew.length < Math.min(n, most)) { try { hire(); } catch { off = true; } } },
    dispose() { for (const w of crew.splice(0)) { w.port.terminate?.(); w.job?.no(new Error('closed')); } for (const j of todo.splice(0)) j.no(new Error('closed')); off = true; },
  };
}
