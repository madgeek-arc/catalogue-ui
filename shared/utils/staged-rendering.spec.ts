import { Component, inject, Injector } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { StagedRendering } from './staged-rendering';

@Component({ template: '{{ render() }}' })
class TestComponent {
  staged = new StagedRendering(inject(Injector));
  steps: string[] = [];

  render() {
    const step = [0, 1, 2].map(chapter => this.staged.renderedIn(chapter)).join(' ');
    if (step !== this.steps.at(-1)) this.steps.push(step);
    return step;
  }
}

describe('StagedRendering', () => {
  function create(sizes: number[], onFinished = () => {}) {
    const fixture = TestBed.createComponent(TestComponent);
    fixture.componentInstance.staged.start(sizes, onFinished);
    fixture.autoDetectChanges();
    return fixture;
  }

  it('adds one subsection at a time, chapter by chapter', async () => {
    const onFinished = vi.fn();
    const { staged, steps } = create([2, 0, 2], onFinished).componentInstance;
    expect(staged.finished()).toBe(false);

    await vi.waitFor(() => expect(staged.finished()).toBe(true));
    expect(steps).toEqual(['1 0 0', 'Infinity 0 0', 'Infinity Infinity 0', 'Infinity Infinity 1', 'Infinity Infinity Infinity']);
    expect(onFinished).toHaveBeenCalledTimes(1);
  });

  it('keeps what is rendered when it starts again, and nothing after a reset', async () => {
    const { staged } = create([1, 1, 1]).componentInstance;
    await vi.waitFor(() => expect(staged.finished()).toBe(true));

    staged.start([1, 1, 1], () => {});
    expect(staged.renderedIn(2)).toBe(Infinity);

    staged.reset();
    expect(staged.renderedIn(0)).toBe(0);
    expect(staged.finished()).toBe(false);
  });

  it('does not finish once it is stopped', async () => {
    const onFinished = vi.fn();
    const { staged } = create([1, 1, 1], onFinished).componentInstance;
    staged.stop();

    await new Promise(resolve => setTimeout(resolve, 50));
    expect(onFinished).not.toHaveBeenCalled();
    expect(staged.finished()).toBe(false);
  });
});
