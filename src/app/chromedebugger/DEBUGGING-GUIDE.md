# Chrome DevTools Debugging Guide — `ChromedebuggerComponent`

A step-by-step reference for debugging Angular click handlers that appear not to fire.

---

## The Scenario

`onNgIfButtonClick()` is defined at **line 26–28** of `chromedebugger.component.ts`:

```ts
onNgIfButtonClick() {
  this.ngIfClickLog.unshift(`[${new Date().toLocaleTimeString()}] ✅ Button clicked! Listener fired successfully.`);
}
```

It is bound in the template at **line 47** of `chromedebugger.component.html`:

```html
<button class="btn btn-primary" (click)="onNgIfButtonClick()">
  🎯 Click Me (Rendered)
</button>
```

---

## Problem 1 — Searching `onNgIfButtonClick` in Elements Tab Shows "0 of 0"

### Why it fails
The Elements tab search bar only scans **HTML DOM text**. Angular compiles
`(click)="onNgIfButtonClick()"` into an anonymous JavaScript function inside a
compiled bundle — the method name never appears as literal text in the DOM.

### Fix
Use the **Sources** panel instead (see Method 1 below).

---

## Problem 2 — `ng.getComponent($0)` Returns `null`

### Why it fails
`ng.getComponent()` only works when `$0` is the **component host element**
(`<app-chromedebugger>`). If you have a child `<button>`, `<div>`, or `<p>`
selected, Angular returns `null`.

### Diagnosis
```js
console.log($0.tagName);
// Must print: "APP-CHROMEDEBUGGER"
// If it prints "BUTTON" or "DIV" → wrong element selected
```

### Fix A — Use `document.querySelector` (bypasses `$0` entirely)
```js
const host = document.querySelector('app-chromedebugger');
const comp = ng.getComponent(host);
comp.onNgIfButtonClick();
console.log(comp.ngIfClickLog);
```

### Fix B — Select the correct element in Elements panel
In the Elements breadcrumb bar at the bottom, click **`app-chromedebugger`**
directly — it is the fastest way to jump to the host element without scrolling.

---

## Problem 3 — Event Listeners Shows `zone.js:1204` Instead of Your Method

### Why it happens
Angular wraps every event listener in a **Zone.js** callback called
`globalZoneAwareCallback`. Chrome DevTools shows this wrapper, not your
original method name.

```
▼ click
   ▼ button.btn.btn-primary     zone.js:1204
       handler: f (event)
       name: "globalZoneAwareCallback"   ← Zone.js wrapper, NOT your function
       [[FunctionLocation]]: <unknown>   ← Angular template compiler hides location
```

`[[FunctionLocation]]: <unknown>` is expected — Angular template event bindings
compile to anonymous functions with no source location metadata.

---

## Debugging Methods

### Method 1 — Sources Breakpoint (Most Reliable)

1. Open DevTools → **Sources** tab
2. Press `Ctrl+P` → type `chromedebugger.component.ts` → select it
3. Navigate to **line 27**
4. Click the **line number gutter** to set a blue breakpoint dot
5. Click **"🎯 Click Me (Rendered)"** in the UI
6. Execution pauses — inspect the call stack:

```
▶ onNgIfButtonClick        chromedebugger.component.ts:27  ← YOUR code
▶ ChromedebuggerComponent  (template click binding)
▶ globalZoneAwareCallback  zone.js:1204
```

---

### Method 2 — `ng.getComponent()` in Console

```js
const host = document.querySelector('app-chromedebugger');
const comp = ng.getComponent(host);

// Read state
console.log(comp.showNgIfButton);    // true/false — is button in DOM?
console.log(comp.ngIfClickLog);      // array of logged click timestamps
console.log(comp.overlayActive);     // is overlay blocking Case 2?
console.log(comp.propagationStopped); // is stopPropagation active in Case 3?

// Call methods directly
comp.onNgIfButtonClick();
comp.toggleOverlay();
comp.togglePropagation();
comp.clearLogs();

// Force Angular to re-render after manual state changes
comp.showNgIfButton = false;
ng.applyChanges(comp);
```

---

### Method 3 — `[[Scopes]]` in Event Listeners Panel

1. In the Event Listeners panel, select the `<button>` element
2. Expand **`click`** → **`button.btn.btn-primary`**
3. Expand **`handler: f (event)`**
4. Expand **`[[Scopes]]: Scopes[4]`**
5. Expand **`2: Script`** → you will find:

```
▼ 2: Script
    ▼ comp: _ChromedebuggerComponent
        showNgIfButton: true
        propagationStopped: true
        overlayActive: true
        propagationLog: []
        overlayClickLog: []
        ▼ ngIfClickLog: Array(5)
            0: "[11:14:00 AM] ✅ Button clicked! Listener fired successfully."
            ...
```

This is the **live component instance** captured in the closure scope.
You can read all properties here to confirm the handler is firing correctly.

---

### Method 4 — `debugger` Statement (Quickest One-Off)

Add temporarily to your TypeScript:

```ts
onNgIfButtonClick() {
  debugger;  // ← Chrome auto-pauses here when button is clicked
  this.ngIfClickLog.unshift(...);
}
```

Click the button → Chrome pauses automatically inside your method.
Remove the `debugger` statement after you are done.

---

## Quick Reference

| Symptom | Cause | Fix |
|---|---|---|
| Elements search "0 of 0" | Method names not in DOM HTML | Use Sources → `Ctrl+P` → `.ts` file |
| `ng.getComponent($0)` → `null` | Wrong element selected (`<button>` not `<app-chromedebugger>`) | `document.querySelector('app-chromedebugger')` |
| Event Listeners shows `zone.js:1204` | Zone.js wraps all Angular event listeners | Normal — use Sources breakpoint to trace through |
| `[[FunctionLocation]]: <unknown>` | Angular template compiler generates anonymous functions | Normal — use Sources breakpoint or `debugger` statement |
| Want to read/write component state | — | `ng.getComponent()` + `ng.applyChanges()` in Console |

---

## Component State Properties (for Console Inspection)

| Property | Type | Description |
|---|---|---|
| `showNgIfButton` | `boolean` | Controls Case 1 button visibility via `*ngIf` |
| `ngIfClickLog` | `string[]` | Logs from `onNgIfButtonClick()` |
| `overlayActive` | `boolean` | Controls Case 2 invisible overlay |
| `overlayClickLog` | `string[]` | Logs from overlay / target button clicks |
| `propagationStopped` | `boolean` | Controls Case 3 `stopPropagation()` behaviour |
| `propagationLog` | `string[]` | Logs from child / ancestor clicks |

---

## Source Locations

| Symbol | File | Line |
|---|---|---|
| `onNgIfButtonClick()` | `chromedebugger.component.ts` | 26 |
| `(click)="onNgIfButtonClick()"` | `chromedebugger.component.html` | 47 |
| `showNgIfButton` declaration | `chromedebugger.component.ts` | 14 |

---

## Topic Purpose — One-Sentence Developer Reference

| Topic | Purpose |
|---|---|
| **Elements Tab Search "0 of 0"** | Angular compiles `(click)="method()"` bindings into anonymous JS functions, so method names never exist as text in the DOM — searching for them in the Elements bar will always return nothing. |
| **`ng.getComponent($0)` returns `null`** | `ng.getComponent()` only accepts the component's custom host element (e.g. `<app-chromedebugger>`) — passing any child node like a `<button>` or `<div>` returns null because Angular does not attach component metadata to projected content nodes. |
| **Event Listeners shows `zone.js:1204`** | Angular runs inside Zone.js, which intercepts and wraps every `addEventListener` call with its own `globalZoneAwareCallback`, so the Event Listeners panel always shows Zone's wrapper function instead of your original handler. |
| **`[[FunctionLocation]]: <unknown>`** | Angular's template compiler generates anonymous inline functions for event bindings at build time, stripping the original source location, which is why Chrome cannot link the listener back to your `.ts` file. |
| **Sources Breakpoint (Method 1)** | Setting a breakpoint directly in the TypeScript source file is the most reliable debugging path because Angular CLI serves source maps that let Chrome pause execution inside your original `.ts` code rather than the compiled bundle. |
| **`ng.getComponent()` in Console (Method 2)** | Angular exposes a global `ng` object in development mode that lets you retrieve a live component instance from any host element, giving you direct read/write access to all properties and methods without touching the UI. |
| **`[[Scopes]]` in Event Listeners (Method 3)** | Even though the registered listener is Zone's wrapper, the closure `[[Scopes]]` tree captures the Angular component instance at the time the listener was attached, making it readable directly inside DevTools without writing any console code. |
| **`debugger` Statement (Method 4)** | Placing a `debugger` keyword inside a method forces Chrome to pause execution exactly at that line the moment the method is called, bypassing the need to manually locate the file or navigate the Zone.js call chain. |
| **`ng.applyChanges()`** | After manually mutating component state from the Console, you must call `ng.applyChanges(comp)` to trigger Angular's change detection, otherwise the UI will not reflect the new values you set. |
