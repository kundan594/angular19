# Chrome DevTools — Performance Panel
## Angular Architect's Guide

left need again 

done now

> The Performance panel is where you see exactly how Angular spends time on the main thread — change detection cycles, Long Tasks, O(n) loops, render blocking, and frame drops. This is the primary tool for diagnosing slow or laggy Angular UIs.

---

## Table of Contents
1. [Setup Before Recording](#1-setup-before-recording)
2. [Panel Layout — Every Section Explained](#2-panel-layout--every-section-explained)
3. [Recording a Trace](#3-recording-a-trace)
4. [Reading the Flame Chart](#4-reading-the-flame-chart)
5. [Long Tasks — The Root Cause of UI Jank](#5-long-tasks--the-root-cause-of-ui-jank)
6. [Finding O(n) Loops in Angular](#6-finding-on-loops-in-angular)
7. [Change Detection Cost — Measuring and Reducing](#7-change-detection-cost--measuring-and-reducing)
8. [Bottom-Up Tab — Self Time Analysis](#8-bottom-up-tab--self-time-analysis)
9. [Call Tree Tab — Top-Down Analysis](#9-call-tree-tab--top-down-analysis)
10. [Memory Track in Performance Panel](#10-memory-track-in-performance-panel)
11. [Performance Marks — Pin Your Code in the Timeline](#11-performance-marks--pin-your-code-in-the-timeline)
12. [Before vs After Optimization Comparison](#12-before-vs-after-optimization-comparison)

---

## 1. Setup Before Recording

```
Step 1 — Always profile in Incognito / Clean Guest Profile
  Ctrl+Shift+N → open incognito window
  OR launch Chrome with: chrome.exe --disable-extensions
  Extensions add overhead and pollute your trace (see deep dive below)

Step 2 — CPU throttle to simulate real users
  DevTools → Performance tab → ⚙️ gear icon (Capture settings)
  CPU throttling: 4x slowdown     ← mid-range laptop
                  6x slowdown     ← low-end laptop / budget Android

Step 3 — Disable network cache
  ✓ Disable cache  checkbox (in Performance settings or Network panel)

Why CPU throttle matters:
  On your MacBook Pro M3: getUser() O(n) takes 2ms  → invisible
  On 4x throttle (real user's laptop): same code takes 8ms → visible jank
```

### Why Extensions Pollute and Distort Your Performance Trace

Browser extensions (password managers, Grammarly, ad blockers, translation tools) run directly in the webpage context and can completely invalidate your performance measurements:

```
Main Thread Timeline (Polluted with Extensions):
┌────────────────────────────────────────────────────────────────────────────────────────┐
│ [Grammarly MutationObserver]  [1Password Content Script]  [Angular tick()]  [AdBlock] │
│ ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓   ▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓   ░░░░░░░░░░░░░░   ▓▓▓▓▓▓▓▓ │
│ <--------- False Long Tasks (Jank caused by extensions, NOT your app) -------------> │
└────────────────────────────────────────────────────────────────────────────────────────┘
```
-
1. **Injected Content Scripts**: Extensions inject scripts directly into every page. Their JavaScript executes on the **same single main UI thread** as your Angular app, creating artificial Long Tasks and high Self Time that your real users won't have.
2. **Forced Reflows via MutationObservers**: Tools inspecting DOM changes (spellcheckers, form autofills) attach `MutationObserver` listeners. Whenever Angular runs change detection and updates the DOM, these observers fire immediately, triggering synchronous layout recalculations and purple render bars.
3. **Zone.js Monkey-Patching Collisions**: Angular's `Zone.js` patches global APIs (`addEventListener`, `setTimeout`, `fetch`, etc.). Many extensions also patch or wrap these APIs, introducing nested microtask overhead and making `ApplicationRef.tick()` look much slower.
4. **Memory Heap & Network Skew**: Extensions retain DOM node references causing false memory leak warnings in Heap Snapshots, and send telemetry/sync requests that clutter your Network waterfall.

| Environment | Extension Status | Best Use Case |
|---|---|---|
| **Incognito Window** (`Ctrl+Shift+N`) | Extensions disabled by default | Standard day-to-day performance profiling |
| **Guest Profile** | Clean profile with zero extensions or history | Production-like baseline audits & CWV testing |
| **CLI Flag** (`--disable-extensions`) | Complete hard bypass | Automated profiling / headless CI runs |

---

## 2. Panel Layout — Every Section Explained

```
┌─────────────────────────────────────────────────────────────────┐
│ OVERVIEW STRIP  (zoomed-out — select a range to zoom in)        │
│  FPS:  ████████░░░██████░░░ (red gaps = dropped frames)         │
│  CPU:  ████████████████████ (yellow = JS, purple = render)      │
│  NET:  ▓░▓▓░░░░░░░░░░░░░░░  (request bars)                      │
├─────────────────────────────────────────────────────────────────┤
│ TIMINGS  (user marks, LCP, FCP, etc.)                           │
├─────────────────────────────────────────────────────────────────┤
│ MAIN THREAD  (the flame chart — most important)                 │
│  [Task 🔴 ██████████████████████████████]                       │
│  [ zone.run                             ]                       │
│  [   ApplicationRef.tick               ]                        │
│  [     checkAndUpdateView ×n           ]                        │
│  [       getUser][getUser][getUser]... ]                        │
│  [       find   ][ find  ][ find  ]... ]                        │
├─────────────────────────────────────────────────────────────────┤
│ BOTTOM-UP / CALL TREE / EVENT LOG  (detail tabs)               │
└─────────────────────────────────────────────────────────────────┘
```

### Colour codes in CPU overview bar

| Colour | Meaning |
|---|---|
| Yellow | JavaScript execution (your code + Angular + libraries) |
| Purple | Rendering (style recalculation, layout) |
| Green | Painting (pixels to screen) |
| Grey | Other / system |
| White | Idle |

**Solid yellow with no white = main thread is always busy = performance problem.**

---

## 3. Recording a Trace

```
Method 1 — Click record:
  1. Performance tab → click ⏺ Record (top-left)
  2. Perform the action (click, type, navigate)
  3. Click ⏹ Stop
  4. Wait for processing (5–30 seconds)

Method 2 — Reload trace (for page load performance):
  1. Performance tab → click 🔄 Reload button
  2. DevTools records from navigation start through page load
  3. Stops automatically after ~5 seconds

Method 3 — Performance.now() in code then record manually:
  Add performance.mark() in your code first (see Section 11)
  Then record to see your marks in the Timings row
```

---

## 4. Reading the Flame Chart

The flame chart shows the **call stack over time**. Each bar = one function call.

```
X axis (horizontal) = TIME (wider = longer)
Y axis (vertical)   = CALL DEPTH (taller stack = deeper calls)
Top of stack        = what triggered everything (event, timer, etc.)
Bottom of stack     = the specific function executing

Example:
  (click event)                      ← user clicked something
    zone.run                         ← Zone.js handling
      ApplicationRef.tick            ← Angular change detection
        checkAndUpdateView           ← Angular checking a component
          OrderListComponent.getUser ← YOUR code
            Array.find               ← O(n) loop ← WIDE BAR = SLOW ❌
```

### Key visual patterns

```
Pattern 1 — Long Task block (red triangle)
  [██████████████████████████████ 🔴]
  Any block > 50ms with a red triangle in top-right corner
  = "Long Task" = main thread blocked = user cannot interact

Pattern 2 — Comb / plateau (O(n) inside *ngFor)
  [getUser][getUser][getUser][getUser]... repeated 500 times
  [find   ][ find  ][ find  ][ find ]...
  = same function called per row = O(n) problem

Pattern 3 — Deep stack (complex component tree)
  Very tall flame chart = many nested component checks
  = consider OnPush or detaching change detection for leaf components

Pattern 4 — Thin sliver tasks (healthy)
  | | | | | | | | |   ← many small tasks
  = short, responsive, frame budget respected ✅
```

---

## 5. Long Tasks — The Root Cause of UI Jank

A **Long Task** is any main thread task > 50ms. The browser cannot respond to user input during a Long Task — this is what makes the UI feel frozen or laggy.

```
Frame budget: 60fps = 1 frame per 16.67ms
Long Task:    any task > 50ms = ~3 dropped frames

In the flame chart:
  Red triangle in top-right corner of a task = Long Task warning

Click the Long Task bar:
  Bottom panel → Summary tab:
    Total time: 285ms     ← how long it blocked
    Self time: 0ms        ← the task itself just called functions
    Activity: Task        ← what triggered it
```

**How to find what caused the Long Task:**
```
1. Click the red-triangle task bar
2. Look at what is INSIDE it (the bars below it in the stack)
3. Find the WIDEST bar inside the task — that is the bottleneck
4. Click that bar → Summary tab shows:
     Total time: 240ms
     Function: Array.find
     URL: user.service.ts:42   ← with source maps
```

---

## 6. Finding O(n) Loops in Angular

The visual signature of O(n) inside a `*ngFor`:

```
Before optimization (O(n)):
────────────────────────────────────────────────── 300ms
[Long Task 🔴 ███████████████████████████████████]
[zone.run                                        ]
[  tick                                          ]
[   checkAndUpdateView (OrderListComponent)      ]
[    getUser][getUser][getUser]...(×500)          ]
[    [find ][[ find ][[ find ]...   (×500)        ]
```

Each `[getUser][find]` pair = one row of your `*ngFor`. 500 rows × 1000 user scans = 500,000 array iterations. The `find` bars side by side form a wide plateau — this is the "comb" pattern.

### Finding it in Bottom-Up tab

```
Performance tab → Bottom-Up tab → sort by "Self Time" descending

Self Time  | Total Time | Activity
  68ms     |   68ms     | Array.find            ← O(n) culprit at TOP
  14ms     |  182ms     | checkAndUpdateView
   8ms     |   76ms     | OrderListComponent.getUser
```

`Array.find` or `Array.filter` at the top of Bottom-Up sorted by Self Time = O(n) confirmed.

### After O(1) fix

```
Self Time | Total Time | Activity
  1.8ms   |   3.9ms    | checkAndUpdateView     ← Angular internal now at top
  0.9ms   |   0.9ms    | OrderListComponent.getUser
  0.0ms   |   0.0ms    | (Array.find gone ✅)
```

---

## 7. Change Detection Cost — Measuring and Reducing

### Measure change detection speed from Console

```javascript
// In Console (development mode):
ng.profiler.timeChangeDetection()

// Output:
// ran 500 change detection cycles
// average: 12.45ms  ← BAD: too slow for 60fps
// total: 6225ms

// After OnPush + O(1) optimization:
// ran 500 change detection cycles
// average: 0.43ms  ← GOOD: well within 16ms frame budget ✅
```

### Finding expensive change detection in the flame chart

```
Zoom into the flame chart on a user interaction
Look for: checkAndUpdateView repeating many times

[checkAndUpdateView] [checkAndUpdateView] [checkAndUpdateView]...
  ↑ AppComponent        ↑ OrderListComp    ↑ OrderRowComp (×500)

Each [checkAndUpdateView] = one component being checked
If all 500 OrderRowComponents are being checked even when only 1 changed:
→ components are using Default change detection, not OnPush
→ Fix: ChangeDetectionStrategy.OnPush on all list-item components
```

### OnPush impact in the flame chart

```
Before OnPush (Default CD):
  [checkAndUpdateView] × 500 rows   ← all 500 rows re-checked ❌

After OnPush:
  [checkAndUpdateView] × 1 row      ← only the row whose @Input changed ✅

Flame chart gets dramatically shorter and narrower.
```

---

## 8. Bottom-Up Tab — Self Time Analysis

**Self Time** = time spent inside the function itself, not in functions it called.  
**Total Time** = self time + time in all called functions.

```
Bottom-Up tab → sort by Self Time descending

Self Time  | Total Time | Activity         | URL
  68.4ms   |   68.4ms   | Array.find       | (native code)     ← O(n) loop
  14.2ms   |  182.6ms   | checkAndUpdate   | angular_core.js
   8.1ms   |   76.5ms   | getUser          | user.service.ts:42
   6.3ms   |    6.3ms   | (anonymous fn)   | order.component.ts:28
```

**Rule:** If YOUR code is at the top of Self Time, that is where time is actually being spent. Angular internals (`checkAndUpdate`, `zone.run`) appearing at top means your code is already lean — focus on architecture instead.

---

## 9. Call Tree Tab — Top-Down Analysis

Shows the path FROM the triggering event DOWN to where time is spent.

```
Call Tree tab → expand to find bottleneck:

▼ (click event)                     285ms   100%
  ▼ zone.run                        283ms    99%
    ▼ ApplicationRef.tick           280ms    98%
      ▼ checkAndUpdateView           275ms    96%
        ▼ OrderListComponent          270ms    95%
          ▼ getUser (×500 calls)       245ms    86%
            ▼ Array.find              200ms    70%   ← 70% of total time here!
```

This trace proves: 70% of the click response time is inside `Array.find` called from `getUser`. This is actionable — fix `getUser` to use O(1) lookup.

---

## 10. Memory Track in Performance Panel

Enable the Memory track to overlay memory usage over the timeline:

```
Performance → ⚙️ settings → check "Memory"
Re-record your trace

A new row appears below the flame chart:
  Blue line  = JS Heap (your code's memory)
  Green line = DOM nodes count
  Orange line = event listeners count

Healthy pattern (sawtooth):
  Memory: /\/\/\/\    ← rises during work, GC brings it down

Leak pattern:
  Memory: ///////////  ← keeps climbing, never comes back down ❌
```

**DOM nodes growing without shrinking** (green line climbing) = DOM leak — Angular components creating DOM but not removing it. Check for `*ngIf` not working, or `ViewContainerRef.createEmbeddedView` without `clear()`.

---

## 11. Performance Marks — Pin Your Code in the Timeline

Add named markers to the timeline so you can see EXACTLY where your code runs.

```typescript
// In your service/component:
getUser(id: string): User | undefined {
  performance.mark('getUser-start');
  const result = this.userMap[id];
  performance.mark('getUser-end');
  performance.measure('getUser', 'getUser-start', 'getUser-end');
  return result;
}
```

After recording, in the Performance panel:
```
TIMINGS row shows:
  |getUser| |getUser| |getUser|  ← one mark per call
  Each mark is clickable → shows duration in Summary tab
```

**For change detection measurement:**
```typescript
// measure entire change detection cycle:
ngDoCheck() {
  performance.mark('cd-start');
}
ngAfterViewChecked() {
  performance.mark('cd-end');
  performance.measure('cd-cycle', 'cd-start', 'cd-end');
}
```

---

## 12. Before vs After Optimization Comparison

### Record both traces, then compare

```
BEFORE optimization (O(n)):
  Long Task duration:       285ms
  Frame drops:              ~17 frames
  CPU usage:                ~95%
  Array.find self time:     68ms
  Total script time:        230ms
  ng.profiler average:      12.45ms per CD cycle

AFTER optimization (O(1) + OnPush):
  Long Task duration:       4ms     (71× faster)
  Frame drops:              0
  CPU usage:                ~5%
  Array.find self time:     0ms     (eliminated)
  Total script time:        3ms
  ng.profiler average:      0.43ms  (29× faster)
```

### Flame chart shape before vs after

```
BEFORE:
█████████████████████████████████████  ← 285ms wide, solid yellow

AFTER:
█  ← 4ms wide, tiny sliver
```

---

## Quick Reference Card

```
Task                                     Action
───────────────────────────────────────────────────────────────────
Set up for accurate profiling            Incognito + CPU 4x throttle
Record user interaction                  ⏺ Record → action → ⏹ Stop
Record page load                         🔄 Reload button
Find O(n) bottleneck                     Bottom-Up → sort Self Time desc
Find what caused a Long Task             Click red triangle task → look inside
Measure change detection speed           Console: ng.profiler.timeChangeDetection()
See OnPush impact                        Compare checkAndUpdateView count before/after
Pin your code in timeline                performance.mark() + performance.measure()
Check memory growth during trace         ⚙️ settings → enable Memory track
Find function using most time            Call Tree → expand → find highest % leaf
```
