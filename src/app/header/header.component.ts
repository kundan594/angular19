import { Component, ElementRef, HostListener, inject } from '@angular/core';
import { RouterModule } from '@angular/router';

@Component({
  selector: 'app-header',
  standalone: true,
  imports: [RouterModule],
  templateUrl: './header.component.html',
  styleUrl: './header.component.css',
})
export class HeaderComponent {
  private elementRef = inject(ElementRef);

  menuOpen = false;
  dbugOpen = false;

  toggleDbug(event: MouseEvent) {
    event.stopPropagation();
    this.dbugOpen = !this.dbugOpen;
    if (this.dbugOpen) {
      this.menuOpen = false;
    }
  }

  toggleMenu(event: MouseEvent) {
    event.stopPropagation();
    this.menuOpen = !this.menuOpen;
    if (this.menuOpen) {
      this.dbugOpen = false;
    }
  }

  closeAll() {
    this.dbugOpen = false;
    this.menuOpen = false;
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (!this.elementRef.nativeElement.contains(event.target)) {
      this.closeAll();
    }
  }
}
