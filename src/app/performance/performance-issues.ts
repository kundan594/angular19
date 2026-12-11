// Single source of truth for every performance issue page.
// Used by: the hub cards, the layout sidebar and the header "Performance" tab.

export type PerfPanel = 'Performance' | 'Memory' | 'Elements';

export interface PerfIssue {
  path: string;      // child route under /performance
  badge: string;
  icon: string;
  panel: PerfPanel;  // which DevTools panel shows it best
  title: string;
  symptom: string;   // what the user feels / what you see
}

export const PERF_ISSUES: PerfIssue[] = [
  { path: '01-long-task',     badge: '01', icon: '🧊', panel: 'Performance', title: 'Long Task freezes UI',
    symptom: 'Synchronous loop blocks the main thread; clicks and typing are queued.' },
  { path: '02-template-fn',   badge: '02', icon: '🔁', panel: 'Performance', title: 'O(n) function in template',
    symptom: 'Array.find() called per row, per change detection — "comb" in flame chart.' },
  { path: '03-change-detection', badge: '03', icon: '🌀', panel: 'Performance', title: 'Default CD checks everything',
    symptom: '300 Default components re-checked on every mouse move / timer tick.' },
  { path: '04-bottom-up',     badge: '04', icon: '⬆️', panel: 'Performance', title: 'Self-time hotspot',
    symptom: 'Array.find + string split/reverse dominate Bottom-Up self time.' },
  { path: '05-call-tree',     badge: '05', icon: '🌳', panel: 'Performance', title: 'Deep call chain, one hot leaf',
    symptom: 'click → service → map → find; 70%+ of time sits in a single leaf.' },
  { path: '06-dom-leak',      badge: '06', icon: '🧱', panel: 'Memory', title: 'DOM node leak',
    symptom: 'Nodes appended to document.body are never removed, even after leaving the page.' },
  { path: '07-heap-leak',     badge: '07', icon: '📈', panel: 'Memory', title: 'JS heap keeps climbing',
    symptom: 'Big arrays pinned on window — heap line never comes back down after GC.' },
  { path: '08-listener-leak', badge: '08', icon: '🎧', panel: 'Memory', title: 'Listener + timer leak',
    symptom: 'document listener, setInterval and rxjs interval survive component destroy.' },
  { path: '09-layout-thrash', badge: '09', icon: '📐', panel: 'Performance', title: 'Forced layout thrashing',
    symptom: 'Read offsetWidth then write style in a loop — purple Layout bars everywhere.' },
  { path: '10-no-trackby',    badge: '10', icon: '♻️', panel: 'Elements', title: 'List re-creates every DOM row',
    symptom: 'New object identities each refresh → 1500 rows destroyed and rebuilt.' },
  { path: '11-throttle-sort', badge: '11', icon: '🐌', panel: 'Performance', title: 'Heavy sort hides on fast PC',
    symptom: 'Sort comparator calls find(); OK on dev machine, Long Task at 4×/6× CPU throttle.' },
  { path: '12-pipeline',      badge: '12', icon: '🏭', panel: 'Performance', title: 'Everything wrong in one pipeline',
    symptom: 'Sort + find + string work + filter — the "before optimisation" trace.' },
];
