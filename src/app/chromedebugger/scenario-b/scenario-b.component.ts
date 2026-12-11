import { Component, OnDestroy, AfterViewInit, ElementRef, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';

@Component({
  selector: 'app-scenario-b',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './scenario-b.component.html',
  styleUrls: ['./scenario-b.component.css']
})
export class ScenarioBComponent implements AfterViewInit, OnDestroy {

  // ── Case 1: Manual addEventListener — stacks on every "simulate re-init" ──
  @ViewChild('manualBtn') manualBtnRef!: ElementRef<HTMLButtonElement>;
  manualLog: string[] = [];
  manualListenerCount = 0;
  private manualHandlers: (() => void)[] = [];

  // ── Case 2: *ngFor without trackBy ──
  items = [{ id: 1, label: 'Item 1' }, { id: 2, label: 'Item 2' }, { id: 3, label: 'Item 3' }];
  nForLog: string[] = [];
  useTrackBy = false;          // toggle between buggy and fixed mode
  renderCount = 0;             // increments on every recreateList() call
  nodeIds: Record<number, number> = {}; // tracks DOM node birth cycle per item id

  // ── Case 3: window listener — stacks on every "open modal" cycle ──
  modalOpen = false;
  modalLog: string[] = [];
  windowListenerCount = 0;
  private windowHandlers: ((e: MouseEvent) => void)[] = [];

  ngAfterViewInit() {
    this.addManualListener(); // first listener — simulates first ngOnInit
  }

  ngOnDestroy() {
    const btn = this.manualBtnRef?.nativeElement;
    this.manualHandlers.forEach(h => btn?.removeEventListener('click', h));
    this.windowHandlers.forEach(h => window.removeEventListener('click', h));
  }

  // ── Case 1 ──

  addManualListener() {
    this.manualListenerCount++;
    const count = this.manualListenerCount;
    // Store reference on the component so it appears in DevTools scope as a named property
    const handler = () => {
      this.manualLog.unshift(
        `[${new Date().toLocaleTimeString()}] 🔴 Listener #${count} fired`
      );
    };
    // Name the function so DevTools shows it as "handler_N" instead of anonymous
    Object.defineProperty(handler, 'name', { value: `manualHandler_${count}` });
    this.manualHandlers.push(handler);
    this.manualBtnRef.nativeElement.addEventListener('click', handler);
  }

  clearManualLog() { this.manualLog = []; }

  // ── Case 2 ──

  recreateList() {
    this.renderCount++;
    // Without trackBy: clear nodeIds so getNodeBirth records the NEW render cycle for each node
    // With trackBy: DOM nodes are reused, so we do NOT clear — birth cycle stays at 0
    if (!this.useTrackBy) {
      this.nodeIds = {};
    }
    this.items = [...this.items]; // new array reference — triggers full NgForOf diff
  }

  toggleTrackBy() {
    this.useTrackBy = !this.useTrackBy;
    this.renderCount = 0;
    this.nodeIds = {};
    this.nForLog = [];
    this.items = [{ id: 1, label: 'Item 1' }, { id: 2, label: 'Item 2' }, { id: 3, label: 'Item 3' }];
  }

  // Records which render cycle first created this node.
  // Without trackBy: nodeIds is cleared on every recreateList() → always stamps current renderCount
  // With trackBy:    nodeIds is never cleared → stamp stays at 0 (node was reused, never recreated)
  getNodeBirth(id: number): number {
    if (this.nodeIds[id] === undefined) {
      this.nodeIds[id] = this.renderCount;
    }
    return this.nodeIds[id];
  }

  trackById(_index: number, item: { id: number; label: string }) {
    return item.id;
  }

  onForItemClick(item: { id: number; label: string }) {
    this.nForLog.unshift(`[${new Date().toLocaleTimeString()}] 🟡 ${item.label} clicked`);
  }

  clearForLog() { this.nForLog = []; }

  // ── Case 3 ──

  openModal() {
    this.modalOpen = true;
    this.windowListenerCount++;
    const count = this.windowListenerCount;
    const handler = (_e: MouseEvent) => {
      this.modalLog.unshift(
        `[${new Date().toLocaleTimeString()}] 🌐 window listener #${count} fired`
      );
    };
    Object.defineProperty(handler, 'name', { value: `windowHandler_${count}` });
    this.windowHandlers.push(handler);
    window.addEventListener('click', handler);
  }

  closeModal() {
    this.modalOpen = false;
    // intentionally NOT removing — simulates missing ngOnDestroy
  }

  clearModalLog() { this.modalLog = []; }
}
