# Scenario B — Chrome DevTools Step-by-Step Reproduction Guide

How to confirm each double-trigger bug visually in Chrome DevTools.

---

## Prerequisites

1. App is running: `ng serve`
2. Navigate to `http://localhost:4200/chromedebugger`
3. Select **"Scenario B — Click Fires Multiple Times"** from the dropdown
4. Open Chrome DevTools: `F12`

---

## CASE 1 — Manual addEventListener Without Cleanup

### What the bug is
`addEventListener` is called in `ngOnInit` without a matching `removeEventListener`
in `ngOnDestroy`. Every time the component re-initialises, a new listener stacks
on top of the previous one. One click fires ALL stacked listeners.

### Step-by-step reproduction in DevTools

#### Step 1 — Locate the button in the Elements panel

In **DevTools → Elements tab**, expand the DOM tree until you find:

```
▼ <app-scenario-b>
    ▼ <div class="debugger-container">
        ▼ <div class="scenarios-grid">
            ▼ <div class="card">          ← Case 1 card
                  ...
                ▼ <div class="demo-area">
                    <button class="btn btn-primary">
                      🎯 Click Me — Listeners attached: 1   ← CLICK THIS LINE
                    </button>
```

Click that `<button>` line to select it. It becomes `$0` in the breadcrumb.

#### Step 2 — Open Event Listeners tab

In the right panel, click **"Event Listeners"** tab.
You will see:

```
▼ click
    button.btn-primary   zone.js:1204    ← 1 listener (correct so far)
```

#### Step 3 — Add duplicate listeners

Go back to the **page** (not DevTools) and click:
```
⚡ Simulate Re-init (add listener #2)
⚡ Simulate Re-init (add listener #3)
```

#### Step 4 — Refresh Event Listeners panel

Click the **🔄 refresh icon** at the top-left of the Event Listeners panel.
Now you will see:

```
▼ click
    button.btn-primary   zone.js:1204    ← manualHandler_1
    button.btn-primary   zone.js:1204    ← manualHandler_2  ✅ DUPLICATE
    button.btn-primary   zone.js:1204    ← manualHandler_3  ✅ DUPLICATE
```

Three separate rows for the SAME button under the SAME `click` event.

#### Step 5 — Confirm all three fire from one click

Click the green **🎯 Click Me** button once.
The log shows:

```
[4:13 PM] 🔴 Listener #3 fired
[4:13 PM] 🔴 Listener #2 fired
[4:13 PM] 🔴 Listener #1 fired
```

**Three log entries from ONE click** — confirmed duplicate trigger bug.

#### Step 6 — Verify in Console

```js
const btn = document.querySelector('app-scenario-b button.btn-primary');
const comp = ng.getComponent(document.querySelector('app-scenario-b'));

console.log('Listeners stacked:', comp.manualListenerCount);
// → 3

// Inspect handler names
comp['manualHandlers'].forEach((h, i) => console.log(`Handler ${i+1}:`, h.name));
// → Handler 1: manualHandler_1
// → Handler 2: manualHandler_2
// → Handler 3: manualHandler_3
```

### What the fix looks like

```ts
// ❌ BUG — adds listener on every init, never removes
ngOnInit() {
  this.btn.addEventListener('click', this.handler);
}
// no ngOnDestroy = leaking listeners

// ✅ FIX — always pair add with remove
ngOnInit() {
  this.btn.addEventListener('click', this.handler);
}
ngOnDestroy() {
  this.btn.removeEventListener('click', this.handler);
}
```

---

## CASE 2 — *ngFor Without trackBy Re-registers Listeners

### What the bug is
Without `trackBy`, when the array reference changes Angular destroys and
re-creates every DOM node in the `*ngFor`. Each re-creation re-registers
the `(click)` binding. After enough re-renders, multiple listeners stack.

### Step-by-step reproduction in DevTools

#### Step 1 — Select an Item button in Elements panel

In **DevTools → Elements**, find:

```
▼ <app-scenario-b>
    ...
    ▼ <div class="card">          ← Case 2 card
        ▼ <div class="demo-area">
            <button class="btn btn-primary"> 🎯 Item 1 </button>  ← CLICK THIS
            <button class="btn btn-primary"> 🎯 Item 2 </button>
            <button class="btn btn-primary"> 🎯 Item 3 </button>
```

Select `🎯 Item 1`.

#### Step 2 — Check Event Listeners BEFORE re-render

```
▼ click
    ▼ button.btn-primary   zone.js:1204    ← 1 listener
        ▼ [[Scopes]]: Scopes[4]
            ▶ 3: Global
            ▶ 2: Script  {comp: _ScenarioBComponent}   ← Angular scope visible
            ▶ 1: Module
            ▶ 0: Closure (patchEventTarget)
```

Note: **Scopes[4]** and `2: Script {comp}` is visible here because this is
an Angular template `(click)="..."` binding — Zone.js wraps it fully.

#### Step 3 — Re-render the list (no trackBy)

On the page, click:
```
⚡ Re-render List (no trackBy)
⚡ Re-render List (no trackBy)
⚡ Re-render List (no trackBy)
```

Each click does `this.items = [...this.items]` — new array reference,
Angular destroys all DOM nodes and creates fresh ones.

#### Step 4 — Re-select Item 1 in Elements and refresh Event Listeners

> Note: Because Angular re-created the DOM node, your previous `$0`
> selection is stale. You must re-select the button.

Select `🎯 Item 1` again → Event Listeners → refresh 🔄.

You will now see (after 3 re-renders):

```
▼ click
    button.btn-primary   zone.js:1204    ← binding from render #1 (stale)
    button.btn-primary   zone.js:1204    ← binding from render #2  ✅ DUPLICATE
    button.btn-primary   zone.js:1204    ← binding from render #3  ✅ DUPLICATE
    button.btn-primary   zone.js:1204    ← binding from render #4 (current)
```

#### Step 5 — Confirm in Console

```js
// Check how many Zone-wrapped click listeners are on Item 1
const btn = document.querySelectorAll('app-scenario-b .demo-area button')[0];
// getEventListeners() is a DevTools-only function
getEventListeners(btn).click.length;
// → 4 (after 3 re-renders, each stacks a new one)
```

#### Step 6 — Compare WITH trackBy

The fix prevents re-creation entirely. With `trackBy`:
```html
*ngFor="let item of items; trackBy: trackById"
```
Angular reuses the same DOM node → listener count stays at 1 after 100 re-renders.

### What the fix looks like

```html
<!-- ❌ BUG — no trackBy, re-creates all DOM nodes on array change -->
<button *ngFor="let item of items" (click)="onForItemClick(item)">

<!-- ✅ FIX — trackBy preserves DOM nodes, listeners do not stack -->
<button *ngFor="let item of items; trackBy: trackById" (click)="onForItemClick(item)">
```

```ts
trackById(index: number, item: number): number {
  return item;
}
```

---

## CASE 3 — Modal / Tab Lifecycle Accumulating window Listeners

### What the bug is
A `window` click listener is added in `ngOnInit`. The component (modal, tab,
accordion) is opened and closed repeatedly. Because `ngOnDestroy` never removes
the listener, each open cycle stacks a new permanent handler on `window`.

### Step-by-step reproduction in DevTools

#### Step 1 — Open the modal ONCE

On the page click:
```
⚡ Open Modal (adds window listener #1)
```

#### Step 2 — Check window listeners in Console

```js
// In DevTools Console
getEventListeners(window).click.length;
// → 1 (one listener from first open)
```

#### Step 3 — Close and re-open the modal

On the page:
```
✕ Close (NO cleanup)        ← closes but does NOT removeEventListener
⚡ Open Modal (adds window listener #2)
✕ Close (NO cleanup)
⚡ Open Modal (adds window listener #3)
✕ Close (NO cleanup)
```

#### Step 4 — Check window listeners again

```js
getEventListeners(window).click.length;
// → 3  ← three stacked window listeners ✅
```

#### Step 5 — Confirm all three fire from ONE click

Click anywhere on the page. The log shows:

```
[4:13 PM] 🌐 window listener #3 fired
[4:13 PM] 🌐 window listener #2 fired
[4:13 PM] 🌐 window listener #1 fired
```

**Three log entries from one click on the window.**

#### Step 6 — See it in Event Listeners panel

In **DevTools → Elements**, select the `<body>` or `<html>` element.
In Event Listeners tab → expand `click` → look for `Window` entries:

```
▼ click
    ▶ Window   zone.js:1204    ← windowHandler_1
    ▶ Window   zone.js:1204    ← windowHandler_2  ✅ DUPLICATE
    ▶ Window   zone.js:1204    ← windowHandler_3  ✅ DUPLICATE
```

### What the fix looks like

```ts
// ❌ BUG
ngOnInit() {
  window.addEventListener('click', this.handler);
}
// component destroyed — handler stays on window forever

// ✅ FIX
ngOnInit() {
  window.addEventListener('click', this.handler);
}
ngOnDestroy() {
  window.removeEventListener('click', this.handler);
}
```

---

## Quick Reference — What to Select for Each Case

| Case | Select this in Elements | What you see in Event Listeners |
|---|---|---|
| Case 1 | `button.btn-primary` inside Case 1 demo-area | Multiple `button.btn-primary` rows under `click` |
| Case 2 | `button.btn-primary` (Item 1) inside Case 2 demo-area | `Scopes[4]` with `2: Script {comp}` + duplicates after re-render |
| Case 3 | `<body>` or `<html>` element | Multiple `Window` rows under `click` |

---

## DevTools Keyboard Shortcuts Used

| Action | Shortcut |
|---|---|
| Open DevTools | `F12` |
| Find element by selector | `Ctrl+F` in Elements panel |
| Select element on page | `Ctrl+Shift+C` then click |
| Run in Console | `Ctrl+`` ` (backtick) to focus Console |
| Refresh Event Listeners | Click 🔄 icon in Event Listeners panel header |
