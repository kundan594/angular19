import {
  ChangeDetectionStrategy, ChangeDetectorRef,
  Component, NgZone, OnDestroy, OnInit, inject
} from '@angular/core';
import { CommonModule } from '@angular/common';

// ── Data ─────────────────────────────────────────────────────────────────────
interface User  { id: number; name: string; dept: string; }
interface Order {
  id: number; userId: number; product: string;
  total: number; status: 'open' | 'shipped' | 'closed';
}

const DEPTS    = ['Engineering', 'Sales', 'HR', 'Finance', 'Support'];
const PRODUCTS = ['Laptop', 'Mouse', 'Keyboard', 'Monitor', 'Headset', 'Desk', 'Chair'];
const STATUSES = ['open', 'shipped', 'closed'] as const;

function makeUsers(n: number): User[] {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1, name: `User_${i + 1}`, dept: DEPTS[i % DEPTS.length],
  }));
}
function makeOrders(n: number): Order[] {
  return Array.from({ length: n }, (_, i) => ({
    id: i + 1, userId: (i % 1000) + 1,
    product: PRODUCTS[i % PRODUCTS.length],
    total: (i % 950) + 50,
    status: STATUSES[i % 3],
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
@Component({
  selector: 'app-perf-lab',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './perf-lab.component.html',
  styleUrl: './perf-lab.component.css',
  changeDetection: ChangeDetectionStrategy.Default,
})
export class PerfLabComponent implements OnDestroy {

  private cdr  = inject(ChangeDetectorRef);
  private zone = inject(NgZone);

  // shared UI state
  activeCard   = '';
  log: string[] = [];
  tableRows: (Order & { userName?: string })[] = [];
  cdCount      = 0;

  // data (built once at construction time)
  private users:   User[]  = makeUsers(1000);
  private orders:  Order[] = makeOrders(5000);
  private userMap  = new Map<number, User>(this.users.map(u => [u.id, u]));

  private cdTimer:   ReturnType<typeof setInterval> | null = null;
  private leakNodes: HTMLDivElement[] = [];  // for S10 DOM leak

  // ── S1 ── Long Tasks ──────────────────────────────────────────────────────
  // DevTools: red triangle on task block >50ms in flame chart
  runLongTask(ms: number) {
    this.open('s1');
    this.msg(`⏳ Spinning main thread for ${ms}ms…`);
    this.msg('▶ In Performance panel: wide solid-yellow block' + (ms >= 50 ? ' with 🔴 red triangle' : ', NO red triangle'));

    performance.mark('lt-start');
    const end = performance.now() + ms;
    let n = 0;
    while (performance.now() < end) { n++; }
    performance.mark('lt-end');
    performance.measure(`LongTask_${ms}ms`, 'lt-start', 'lt-end');

    const [m] = performance.getEntriesByName(`LongTask_${ms}ms`);
    this.msg(`✅ Done: ${m.duration.toFixed(1)}ms  |  iterations: ${n.toLocaleString()}`);
    if (ms >= 50) this.msg('❌ Long Task — UI was frozen. User clicks were queued and ignored.');
    else          this.msg('✅ Under 50ms — safe. User could still interact.');
    performance.clearMeasures(`LongTask_${ms}ms`);
  }

  // ── S2 ── O(n) comb pattern ───────────────────────────────────────────────
  // DevTools: Bottom-Up sorted by Self Time → Array.find at the top
  runOnN() {
    this.open('s2-slow');
    performance.mark('on-start');
    // O(n²): for every order, scan all 1000 users
    const rows = this.orders.map(o => {
      const u = this.users.find(x => x.id === o.userId); // ← O(n) — shows as comb in flame chart
      return { ...o, userName: u?.name ?? '?' };
    });
    performance.mark('on-end');
    performance.measure('O_n_lookup', 'on-start', 'on-end');
    const [m] = performance.getEntriesByName('O_n_lookup');
    this.tableRows = rows.slice(0, 30);
    this.msg(`🐢 O(n) Array.find — 5000 × 1000 = 5M comparisons`);
    this.msg(`   Duration: ${m.duration.toFixed(2)}ms`);
    this.msg('▶ Bottom-Up tab → sort Self Time ↓ → Array.find at TOP');
    this.msg('▶ Flame chart → comb: [find][find][find]… repeated 5000×');
    performance.clearMeasures('O_n_lookup');
  }

  runO1() {
    this.open('s2-fast');
    performance.mark('o1-start');
    // O(1): Map.get per order
    const rows = this.orders.map(o => {
      const u = this.userMap.get(o.userId); // ← O(1)
      return { ...o, userName: u?.name ?? '?' };
    });
    performance.mark('o1-end');
    performance.measure('O_1_lookup', 'o1-start', 'o1-end');
    const [m] = performance.getEntriesByName('O_1_lookup');
    this.tableRows = rows.slice(0, 30);
    this.msg(`⚡ O(1) Map.get — 5000 × O(1) = 5000 lookups`);
    this.msg(`   Duration: ${m.duration.toFixed(2)}ms`);
    this.msg('▶ Bottom-Up → Array.find is GONE. Angular internals at top = your JS is already lean');
    this.msg('▶ Total duration should be 50–100× lower than O(n) mode');
    performance.clearMeasures('O_1_lookup');
  }

  // ── S3 ── Change Detection Default vs OnPush ──────────────────────────────
  // DevTools: count checkAndUpdateView bars in flame chart
  startCdStress() {
    this.open('s3');
    this.cdCount = 0;
    this.msg('⏺ Start Performance recording NOW, then watch 500 CD cycles run');
    this.msg('▶ Flame chart: repeated [checkAndUpdateView] stacking = Default CD cost');
    this.msg('▶ Console: ng.profiler.timeChangeDetection() → average ms per cycle');
    this.cdTimer = setInterval(() => {
      this.cdCount++;
      if (this.cdCount % 100 === 0) {
        performance.mark(`cd_${this.cdCount}`);
        this.msg(`  cd_${this.cdCount} mark added to Timings row`);
      }
      if (this.cdCount >= 500) this.stopCdStress();
    }, 0);
  }

  stopCdStress() {
    if (this.cdTimer) { clearInterval(this.cdTimer); this.cdTimer = null; }
    this.msg(`⏹ Stopped at cycle ${this.cdCount}`);
    this.msg('▶ Stop recording → zoom in → count [checkAndUpdateView] bars');
  }

  // ── S4 ── Bottom-Up Self Time ─────────────────────────────────────────────
  // DevTools: sort Self Time descending — find YOUR function at top
  runBottomUpHeavy() {
    this.open('s4-heavy');
    performance.mark('bu-start');
    // O(n) find + unnecessary string thrashing per row
    const out = this.orders.map(o => {
      const u    = this.users.find(x => x.id === o.userId);          // ← high self-time
      const dept = u?.dept.toUpperCase().split('').reverse().join(''); // ← string thrashing
      return `${o.id}|${u?.name}|${dept}|${o.total}`;
    });
    performance.mark('bu-end');
    performance.measure('BottomUp_heavy', 'bu-start', 'bu-end');
    const [m] = performance.getEntriesByName('BottomUp_heavy');
    this.msg(`🐢 Heavy — ${out.length} rows processed in ${m.duration.toFixed(2)}ms`);
    this.msg('▶ Bottom-Up → sort Self Time ↓');
    this.msg('   Array.find     ~60–80ms  ← your culprit');
    this.msg('   String.split   ~10–20ms  ← unnecessary work');
    this.msg('   String.reverse ~10–20ms  ← unnecessary work');
    performance.clearMeasures('BottomUp_heavy');
  }

  runBottomUpLean() {
    this.open('s4-lean');
    performance.mark('bu-start');
    const out = this.orders.map(o => {
      const u = this.userMap.get(o.userId); // ← O(1), no string ops
      return `${o.id}|${u?.name}|${o.total}`;
    });
    performance.mark('bu-end');
    performance.measure('BottomUp_lean', 'bu-start', 'bu-end');
    const [m] = performance.getEntriesByName('BottomUp_lean');
    this.msg(`⚡ Lean — ${out.length} rows in ${m.duration.toFixed(2)}ms`);
    this.msg('▶ Bottom-Up → Array.find + String ops are GONE');
    this.msg('   checkAndUpdateView is now at top = your code is the bottleneck no more');
    performance.clearMeasures('BottomUp_lean');
  }

  // ── S5 ── Call Tree top-down ──────────────────────────────────────────────
  // DevTools: Call Tree tab → expand → find leaf with 70%+ total time
  runCallTree() {
    this.open('s5');
    performance.mark('ct-start');
    // Deep call chain: component → service → expensive loop
    const result = this.simulateOrderService();
    performance.mark('ct-end');
    performance.measure('CallTree_test', 'ct-start', 'ct-end');
    const [m] = performance.getEntriesByName('CallTree_test');
    this.msg(`Call tree test — ${result.length} results in ${m.duration.toFixed(2)}ms`);
    this.msg('▶ Call Tree tab → expand from top:');
    this.msg('   runCallTree (100%)');
    this.msg('     simulateOrderService (~95%)');
    this.msg('       processOrders (~90%)');
    this.msg('         Array.find (~70%) ← 70% of time is HERE');
    performance.clearMeasures('CallTree_test');
  }

  private simulateOrderService(): string[] {
    return this.processOrders(this.orders);
  }

  private processOrders(orders: Order[]): string[] {
    return orders.map(o => {
      const u = this.users.find(x => x.id === o.userId); // ← the expensive leaf
      return `${o.id}-${u?.name}`;
    });
  }

  // ── S6 ── Memory leak — DOM nodes growing ─────────────────────────────────
  // DevTools: Performance → ⚙️ Memory → watch green DOM nodes line climb
  runMemoryLeak(create: boolean) {
    this.open('s6');
    if (create) {
      // Append 500 divs to body without ever removing them
      for (let i = 0; i < 500; i++) {
        const div = document.createElement('div');
        div.textContent = `leaked-node-${i}`;
        div.style.display = 'none';
        document.body.appendChild(div);
        this.leakNodes.push(div);
      }
      this.msg(`❌ Leaked ${this.leakNodes.length} DOM nodes to document.body (hidden)`);
      this.msg('▶ Performance → ⚙️ → check Memory → re-record → green line climbs = DOM leak');
      this.msg('▶ Or: Memory tab → Heap Snapshot → search "leaked-node" → all still retained');
    } else {
      const count = this.leakNodes.length;
      this.leakNodes.forEach(n => n.remove());
      this.leakNodes = [];
      this.msg(`✅ Removed ${count} leaked nodes`);
      this.msg('▶ Re-record → green DOM nodes line drops back down');
    }
  }

  // ── S7 ── Performance Marks in Timings row ────────────────────────────────
  // DevTools: Timings row shows your named marks
  runPerfMarks() {
    this.open('s7');
    performance.clearMeasures();

    performance.mark('filterOrders-start');
    const r1 = this.orders.filter(o => o.total > 500);
    performance.mark('filterOrders-end');
    performance.measure('filterOrders', 'filterOrders-start', 'filterOrders-end');

    performance.mark('mapOrders-start');
    const r2 = this.orders.map(o => ({ ...o, disc: o.total * 0.9 }));
    performance.mark('mapOrders-end');
    performance.measure('mapOrders', 'mapOrders-start', 'mapOrders-end');

    performance.mark('lookupUsers-start');
    const r3 = this.orders.map(o => this.userMap.get(o.userId));
    performance.mark('lookupUsers-end');
    performance.measure('lookupUsers', 'lookupUsers-start', 'lookupUsers-end');

    this.msg('📌 Three marks added to Timings row:');
    for (const m of performance.getEntriesByType('measure')) {
      this.msg(`   ${m.name.padEnd(20)} ${m.duration.toFixed(3)}ms`);
    }
    this.msg('▶ Performance panel → Timings row → filterOrders | mapOrders | lookupUsers');
    this.msg('▶ Click each marker → Summary tab shows exact duration');
    this.msg(`   Results: ${r1.length} filtered, ${r2.length} mapped, ${r3.length} lookups`);
    performance.clearMeasures();
  }

  // ── S8 ── ngDoCheck / ngAfterViewChecked marks ────────────────────────────
  // DevTools: Timings row shows one mark per CD cycle
  runCdMarks() {
    this.open('s8');
    this.msg('▶ Each change detection cycle adds a mark to the Timings row');
    this.msg('▶ Performance → Timings row → cd-start-N | cd-end-N markers');
    let cycle = 0;
    const run = () => {
      if (cycle >= 20) {
        this.msg(`✅ Added 20 cd-start/cd-end marks to Timings row`);
        return;
      }
      performance.mark(`cd-start-${cycle}`);
      this.cdCount = cycle; // trigger CD
      performance.mark(`cd-end-${cycle}`);
      performance.measure(`cd-cycle-${cycle}`, `cd-start-${cycle}`, `cd-end-${cycle}`);
      cycle++;
      setTimeout(run, 50);
    };
    run();
  }

  // ── S9 ── CPU throttle visual ─────────────────────────────────────────────
  // DevTools: same code takes much longer under throttle
  runThrottleDemo() {
    this.open('s9');
    this.msg('▶ Run this on CPU: 1× (no throttle) then 4× then 6×');
    this.msg('   DevTools → Performance → ⚙️ → CPU throttling');

    performance.mark('throttle-start');
    // moderately expensive: sort + O(n) work
    const sorted = [...this.orders].sort((a, b) => {
      const ua = this.users.find(u => u.id === a.userId);
      const ub = this.users.find(u => u.id === b.userId);
      return (ua?.name ?? '').localeCompare(ub?.name ?? '');
    });
    performance.mark('throttle-end');
    performance.measure('throttle_demo', 'throttle-start', 'throttle-end');
    const [m] = performance.getEntriesByName('throttle_demo');
    this.msg(`   Duration at current throttle: ${m.duration.toFixed(1)}ms`);
    this.msg('   On 1× (your fast dev machine): maybe 20ms');
    this.msg('   On 4× throttle (real user laptop): ~80ms = Long Task ❌');
    this.msg('   On 6× throttle (budget Android): ~120ms = severe jank ❌');
    this.msg(`   First item after sort: ${sorted[0]?.product} (userId ${sorted[0]?.userId})`);
    performance.clearMeasures('throttle_demo');
  }

  // ── S10 ── Frame drop — heavy synchronous layout thrash ──────────────────
  // DevTools: FPS chart → red/orange gaps = dropped frames
  runLayoutThrash() {
    this.open('s10');
    this.msg('⏺ Start Performance recording BEFORE clicking');
    this.msg('▶ After: FPS chart shows red/orange gaps = dropped frames');
    this.msg('▶ Flame chart: alternating purple (layout) + yellow (JS) = layout thrash');

    const box = document.getElementById('thrash-box');
    if (!box) { this.msg('⚠️ thrash-box element not found'); return; }

    performance.mark('thrash-start');
    // Force 200 layout recalculations by reading then writing layout repeatedly
    for (let i = 0; i < 200; i++) {
      const h = box.offsetHeight;   // READ  → forces layout
      box.style.height = (h + 1) + 'px'; // WRITE → invalidates layout
    }
    performance.mark('thrash-end');
    performance.measure('layout_thrash', 'thrash-start', 'thrash-end');
    const [m] = performance.getEntriesByName('layout_thrash');
    this.msg(`✅ Done — 200 forced layouts in ${m.duration.toFixed(1)}ms`);
    this.msg('▶ Purple bars (Rendering) in flame chart = forced layout cost');
    performance.clearMeasures('layout_thrash');
    box.style.height = '';
  }

  // ── S11 ── Memory sawtooth vs straight-line leak ─────────────────────────
  // DevTools: Performance Memory track → JS Heap line shape
  runMemoryPattern(mode: 'healthy' | 'leak') {
    this.open('s11');
    if (mode === 'healthy') {
      // Create and immediately release → sawtooth pattern
      this.msg('Creating and releasing objects rapidly → sawtooth in Memory track');
      this.msg('▶ JS Heap line rises then falls with GC = healthy ✅');
      let arr: number[][] = [];
      for (let i = 0; i < 50; i++) {
        arr.push(new Array(10000).fill(i));
        if (arr.length > 5) arr = arr.slice(-5); // keep only last 5 = GC rest
      }
      this.msg(`   Created 50 batches × 10K numbers, kept last 5`);
    } else {
      // Accumulate without releasing → straight-line heap growth
      this.msg('Accumulating objects without releasing → straight line in Memory track');
      this.msg('▶ JS Heap line keeps climbing, never drops = memory leak ❌');
      (window as any).__perfLabLeak = (window as any).__perfLabLeak ?? [];
      for (let i = 0; i < 20; i++) {
        (window as any).__perfLabLeak.push(new Array(50000).fill(i));
      }
      this.msg(`   Total leaked arrays: ${(window as any).__perfLabLeak.length}`);
      this.msg('   window.__perfLabLeak holds all references → GC cannot collect');
    }
  }

  // ── S12 ── Before/After comparison ───────────────────────────────────────
  // DevTools: record both, compare Long Task duration + Bottom-Up
  runBeforeOptimization() {
    this.open('s12-before');
    performance.mark('before-start');
    // Expensive: O(n) find + unnecessary sort + string work
    const result = [...this.orders]
      .sort((a, b) => a.total - b.total)
      .map(o => {
        const u    = this.users.find(x => x.id === o.userId); // O(n) per row
        const dept = u?.dept.split('').reverse().join('');
        return { ...o, userName: u?.name, dept };
      })
      .filter(o => o.total > 200);
    performance.mark('before-end');
    performance.measure('before_opt', 'before-start', 'before-end');
    const [m] = performance.getEntriesByName('before_opt');
    this.msg(`🐢 BEFORE optimization: ${m.duration.toFixed(1)}ms — ${result.length} rows`);
    this.msg('▶ Record this → note Long Task duration and Self Time in Bottom-Up');
    this.msg('   Expected: Array.find at top of Self Time, possible Long Task >50ms');
    performance.clearMeasures('before_opt');
  }

  runAfterOptimization() {
    this.open('s12-after');
    performance.mark('after-start');
    // Optimized: pre-sorted, O(1) lookup, no string ops
    const sorted = [...this.orders].sort((a, b) => a.total - b.total);
    const result = sorted
      .filter(o => o.total > 200)
      .map(o => {
        const u = this.userMap.get(o.userId); // O(1)
        return { ...o, userName: u?.name };
      });
    performance.mark('after-end');
    performance.measure('after_opt', 'after-start', 'after-end');
    const [m] = performance.getEntriesByName('after_opt');
    this.msg(`⚡ AFTER optimization: ${m.duration.toFixed(1)}ms — ${result.length} rows`);
    this.msg('▶ Record this → compare Long Task duration to BEFORE recording');
    this.msg('   Expected: no Long Task, Array.find gone from Bottom-Up');
    this.msg('   Speedup should be 10–50× depending on CPU throttle setting');
    performance.clearMeasures('after_opt');
  }

  // ── helpers ───────────────────────────────────────────────────────────────
  private open(card: string) {
    this.activeCard = card;
    this.log = [];
    this.tableRows = [];
  }

  private msg(line: string) {
    this.log.push(line);
  }

  clearAll() {
    this.activeCard = '';
    this.log = [];
    this.tableRows = [];
    this.cdCount = 0;
    this.stopCdStress();
  }

  ngOnDestroy() {
    this.stopCdStress();
    this.leakNodes.forEach(n => n.remove());
    this.leakNodes = [];
  }
}
