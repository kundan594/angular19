import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
import {
  Subject, Subscription,
  catchError, concatMap, fromEvent,
  map, of, tap, throwError
} from 'rxjs';
import { ajax } from 'rxjs/ajax';

// ── Model — matches jsonplaceholder.typicode.com/posts ───────────────────────
interface Post {
  userId: number;
  id:     number;
  title:  string;
  body:   string;
}

const POSTS_URL = 'https://jsonplaceholder.typicode.com/posts';

// ── Component ────────────────────────────────────────────────────────────────
@Component({
  selector: 'rxjs',
  standalone: true,
  templateUrl: './rxjs.component.html',
  styleUrl: './rxjs.css',
  imports: [CommonModule, FormsModule],
})
export class rxjs implements OnInit, OnDestroy {

  private http = inject(HttpClient);

  // ── Fetch demo (bottom section) ──────────────────────────────────────────
  @ViewChild('endpointInput') endpointInput?: ElementRef<HTMLInputElement>;
  @ViewChild('fetchButton')   fetchButton?:   ElementRef<HTMLButtonElement>;

  // ── Post pipeline state ───────────────────────────────────────────────────
  posts: Post[]        = [];
  pipelineLog: string[] = [];
  errorMessage          = '';
  loading               = false;
  selectedMode          = 0;   // 0 = success | 1 = filter bug | 2 = server error

  private loadTrigger$ = new Subject<void>();
  private sub!: Subscription;

  ngOnInit(): void {
    // ── Pipeline stage map ───────────────────────────────────────────────
    //
    //   loadTrigger$.next()
    //     tap #1  — reset UI state
    //     concatMap → GET /posts  (or throwError on mode 2)
    //       tap #2  — raw posts array from HTTP  ← SET BREAKPOINT HERE
    //       map     — filter posts by userId
    //       tap #3  — after filter               ← compare length vs tap #2
    //       catchError — only fires on mode 2
    //     tap #4  — final value before subscribe
    //   subscribe — assign to this.posts

    this.sub = this.loadTrigger$.pipe(

      tap(() => {
        // ── TAP #1 — trigger ──────────────────────────────────────────────
        // Breakpoint → confirm the button click reaches the pipeline.
        // Scope: this.selectedMode tells you which branch runs below.
        this.loading      = true;
        this.errorMessage = '';
        this.posts        = [];
        this.pipelineLog  = [];
        this.addLog('TAP #1 — trigger received, loading started');
      }),

      concatMap(() => {

        // Mode 2 — force a server error before the HTTP call
        if (this.selectedMode === 2) {
          return throwError(() => new Error('Simulated 500: POST endpoint unavailable'));
        }

        // Mode 0 & 1 — real HTTP GET from jsonplaceholder
        return this.http.get<Post[]>(POSTS_URL).pipe(

          tap((rawPosts) => {
            // ── TAP #2 — raw HTTP response ────────────────────────────────
            // BREAKPOINT HERE.
            // Scope → rawPosts: inspect the full array (100 posts).
            // In mode 1 rawPosts is FULL here — the array is not empty yet.
            // The next map() is what silently removes everything.
            this.addLog(
              `TAP #2 — raw posts from HTTP: ${rawPosts.length} items` +
              ` (userId range: ${rawPosts[0]?.userId}–${rawPosts[rawPosts.length - 1]?.userId})`
            );
          }),

          map((posts) => {
            // ── MAP — filter posts by userId ─────────────────────────────
            // Mode 0: keep userId === 1  (posts 1-10 → 10 results)
            // Mode 1: BUG — filter for userId === 999 (no such user → 0 results)
            if (this.selectedMode === 1) {
              // intentional bug: userId 999 does not exist in jsonplaceholder
              return posts.filter(p => p.userId === 999);
            }
            return posts.filter(p => p.userId === 1);
          }),

          tap((filtered) => {
            // ── TAP #3 — after filter ─────────────────────────────────────
            // BREAKPOINT HERE.
            // Compare filtered.length to rawPosts.length from TAP #2.
            // Mode 0: 10 posts (userId 1 has 10 posts)
            // Mode 1: 0 posts  ← ⚠️ filter removed everything!
            this.addLog(
              `TAP #3 — after filter: ${filtered.length} posts remain` +
              (filtered.length === 0 ? ' ⚠️ filter removed everything!' : '')
            );
          }),

          catchError((err) => {
            // ── CATCH ERROR (inner) ───────────────────────────────────────
            // Handles HTTP errors (e.g. network failure).
            // TAP #2 and TAP #3 are skipped on this path.
            this.addLog(`CATCH ERROR (HTTP) — "${err.message}"`);
            this.errorMessage = err.message;
            return of([] as Post[]);
          })
        );
      }),

      // Outer catchError — catches the throwError() from mode 2
      catchError((err) => {
        this.addLog(`CATCH ERROR (outer) — "${err.message}"`);
        this.errorMessage = err.message;
        this.loading = false;
        return of([] as Post[]);
      }),

      tap((result) => {
        // ── TAP #4 — final value before subscribe ─────────────────────────
        // Always runs — whether success, filter-empty, or error path.
        // result.length tells you what subscribe will actually receive.
        this.loading = false;
        this.addLog(`TAP #4 — final value entering subscribe: ${result.length} posts`);
      })

    ).subscribe((posts) => {
      // ── SUBSCRIBE ─────────────────────────────────────────────────────────
      this.posts = posts;
      this.addLog(`SUBSCRIBE — assigned ${posts.length} posts to this.posts`);
    });
  }

  loadPosts(): void {
    this.loadTrigger$.next();
  }

  private addLog(msg: string): void {
    const time = new Date().toLocaleTimeString();
    this.pipelineLog.push(`[${time}] ${msg}`);
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  // ── Fetch demo (concatMap + ajax) ─────────────────────────────────────────
  ngAfterViewInit() {
    if (this.fetchButton && this.endpointInput) {
      fromEvent(this.fetchButton.nativeElement, 'click')
        .pipe(
          tap(() => console.log('[tap] Button clicked')),
          map(() => this.endpointInput!.nativeElement.value),
          tap((value) => console.log('[tap] Endpoint value:', value)),
          concatMap((value) =>
            ajax(`https://jsonplaceholder.typicode.com/posts/${value}`).pipe(
              tap((response: unknown) => console.log('[tap] Raw AJAX response:', response)),
              catchError((error: Error) => {
                console.error('AJAX error:', error);
                return of({ error: true, message: error.message });
              })
            )
          ),
          tap((result) => console.log('[tap] Final result before subscribe:', result))
        )
        .subscribe((value) => console.log('[subscribe] Final value:', value));
    }
  }
}
