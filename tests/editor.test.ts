import { describe, expect, it } from 'vitest';
import { ClipLibrary } from '../src/anim/library';
import { sampleData } from '../src/anim/clip';
import { ClipEdit } from '../src/editor/clipEdit';

const clips = new ClipLibrary();
const open = (name: string) => {
  let clock = 0;
  const saved: string[] = [];
  const doc = new ClipEdit(clips.get(name), (c) => saved.push(JSON.stringify(c)), () => clock);
  return { doc, saved, wait: () => (clock += 5000) };
};

describe('editing a move', () => {
  it('adds a key without changing the motion at that moment', () => {
    const { doc } = open('jab');
    const before = sampleData(doc.sampler, 0.22);
    doc.ensureKey(0.22);
    const after = sampleData(doc.sampler, 0.22);
    for (const c of Object.keys(before) as (keyof typeof before)[]) before[c]!.forEach((v, i) => expect(after[c]![i]).toBeCloseTo(v, 2));
  });

  it('undoes a whole drag at once, and can redo it', () => {
    const { doc, wait } = open('guard');
    const original = JSON.stringify(doc.clip);
    for (let i = 1; i <= 20; i++) doc.setChannel('chest', [i, 0, 0]);
    wait();
    doc.setChannel('head', [5, 0, 0]);
    doc.undo();
    expect(doc.key.pose.chest).toEqual([20, 0, 0]);
    doc.undo();
    expect(JSON.stringify(doc.clip)).toBe(original);
    expect(doc.canUndo).toBe(false);
    doc.redo();
    expect(doc.key.pose.chest).toEqual([20, 0, 0]);
  });

  it('keeps keys in order and inside the move', () => {
    const { doc } = open('jab');
    doc.selected = 2;
    doc.moveKey(99);
    expect(doc.clip.keys[2].t).toBeLessThan(doc.clip.keys[3].t);
    doc.moveKey(-5);
    expect(doc.clip.keys[2].t).toBeGreaterThan(doc.clip.keys[1].t);
  });

  it('stretches keys and moments with the length', () => {
    const { doc } = open('cross');
    const hit = doc.clip.events!.hit;
    doc.setDuration(doc.clip.duration * 2);
    expect(doc.clip.events!.hit).toBeCloseTo(hit * 2, 2);
    expect(doc.clip.keys.at(-1)!.t).toBeCloseTo(doc.clip.duration, 2);
  });

  it('copies one side to the other', () => {
    const { doc } = open('idle');
    doc.setChannel('armL', [10, 20, 30]);
    doc.copySide('L');
    expect(doc.key.pose.armR).toEqual([10, -20, -30]);
    expect(doc.key.pose.armL).toEqual([10, 20, 30]);
  });

  it('never deletes the last key, and saves every change', () => {
    const { doc, saved } = open('plant');
    expect(doc.deleteKey()).toBe(false);
    doc.setChannel('head', [1, 2, 3]);
    expect(JSON.parse(saved.at(-1)!).keys[0].pose.head).toEqual([1, 2, 3]);
  });
});
