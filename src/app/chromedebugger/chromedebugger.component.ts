import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-chromedebugger',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './chromedebugger.component.html',
  styleUrls: ['./chromedebugger.component.css']
})
export class ChromedebuggerComponent {
  // Scenario 1: *ngIf timing / removed element
  showNgIfButton = false;
  ngIfClickLog: string[] = [];

  // Scenario 2: Invisible overlay intercepting clicks
  overlayActive = true;
  overlayClickLog: string[] = [];

  // Scenario 3: Event listener not yours / Parent or ancestor calling stopPropagation()
  propagationStopped = true;
  propagationLog: string[] = [];

  // Action methods
  onNgIfButtonClick() {
    this.ngIfClickLog.unshift(`[${new Date().toLocaleTimeString()}] ✅ Button clicked! Listener fired successfully.`);
  }

  toggleNgIfButton() {
    this.showNgIfButton = !this.showNgIfButton;
  }

  onTargetButtonClick() {
    this.overlayClickLog.unshift(`[${new Date().toLocaleTimeString()}] ✅ Target Button Clicked! (Overlay is disabled)`);
  }

  onOverlayClick() {
    this.overlayClickLog.unshift(`[${new Date().toLocaleTimeString()}] ⚠️ Click intercepted by invisible overlay (<div class="invisible-overlay">)! Button click did not fire.`);
  }

  toggleOverlay() {
    this.overlayActive = !this.overlayActive;
  }

  onChildButtonClick(event: MouseEvent) {
    this.propagationLog.unshift(`[${new Date().toLocaleTimeString()}] ✅ Child button clicked.`);
  }

  onParentContainerClick() {
    this.propagationLog.unshift(`[${new Date().toLocaleTimeString()}] 🏢 Parent container received click event (bubbled up).`);
  }

  onAncestorCaptureClick(event: MouseEvent) {
    if (this.propagationStopped) {
      event.stopPropagation();
      this.propagationLog.unshift(`[${new Date().toLocaleTimeString()}] 🛑 Ancestor wrapper intercepted and called event.stopPropagation()! Event will NOT reach outer listeners.`);
    }
  }

  togglePropagation() {
    this.propagationStopped = !this.propagationStopped;
  }

  clearLogs() {
    this.ngIfClickLog = [];
    this.overlayClickLog = [];
    this.propagationLog = [];
  }
}
