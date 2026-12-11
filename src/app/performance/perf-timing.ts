// Small helper shared by the issue pages.
// performance.mark/measure put a named bar in the "Timings" row of the Performance panel,
// so you can find the exact moment in the recording. Returns the duration in ms.
export function timed<T>(name: string, fn: () => T): { result: T; ms: number } {
  const start = `${name}-start`;
  const end = `${name}-end`;
  performance.mark(start);
  const result = fn();
  performance.mark(end);
  const m = performance.measure(name, start, end);
  return { result, ms: m.duration };
}
