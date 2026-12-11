import { afterNextRender, Injector, signal } from '@angular/core';

/**
 * Renders the subsections of a survey one per task, chapter by chapter, so that a long survey does not block the page.
 * The template decides what to create with {@link renderedIn}.
 */
export class StagedRendering {
  /** Whether everything is rendered. */
  readonly finished = signal(false);

  private readonly count = signal(0);
  /** The position after the last subsection of each chapter, counted over the whole survey. */
  private ends: number[] = [];
  private run = 0;

  constructor(private injector: Injector) {}

  /**
   * Renders the first subsection, then the rest. Subsections that are already rendered stay.
   *
   * @param sizes the number of subsections of each chapter
   * @param onFinished called once everything is rendered, unless the rendering is restarted or stopped before
   */
  start(sizes: number[], onFinished: () => void) {
    const run = ++this.run;
    let total = 0;
    // A chapter without subsections still takes a step of its own
    this.ends = sizes.map(size => total += Math.max(size, 1));
    this.finished.set(false);
    this.count.update(count => Math.max(count, 1));

    const renderNext = () => {
      if (run !== this.run) return;
      if (this.count() < total) {
        this.count.update(count => count + 1);
        schedule();
        return;
      }
      this.finished.set(true);
      onFinished();
    };
    const schedule = () => afterNextRender(() => setTimeout(renderNext), {injector: this.injector});
    schedule();
  }

  stop() {
    this.run++;
  }

  /** Stops, and starts from the first subsection next time. */
  reset() {
    this.stop();
    this.count.set(0);
    this.finished.set(false);
  }

  /** How many subsections of the chapter to render: none, some, or no limit once it is complete. */
  renderedIn(chapter: number): number {
    const count = this.count();
    const start = chapter === 0 ? 0 : this.ends[chapter - 1];
    if (count >= this.ends[chapter]) return Infinity;
    return Math.max(count - start, 0);
  }
}
