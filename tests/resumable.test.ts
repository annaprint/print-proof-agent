import { describe, it, expect } from 'vitest';
import { runResumable, type PartStore } from '@/lib/resumable';

function memoryStore<T>(): PartStore<T> & { data: Map<string, T> } {
  const data = new Map<string, T>();
  return { data, load: (k) => data.get(k), save: (k, v) => void data.set(k, v) };
}

describe('runResumable: продолжение проверки с готовых частей', () => {
  it('возвращает результаты в порядке частей и сохраняет каждую', async () => {
    const store = memoryStore<string>();
    const res = await runResumable(['a', 'b', 'c'], { keyOf: (p) => p, run: async (p) => p + '!', concurrency: 2, store });
    expect(res).toEqual(['a!', 'b!', 'c!']);
    expect(store.data.size).toBe(3);
  });

  it('готовые части не запускает повторно и сразу учитывает в прогрессе', async () => {
    const store = memoryStore<string>();
    store.data.set('a', 'готово');
    const ran: string[] = [];
    const progress: number[] = [];
    const res = await runResumable(['a', 'b'], {
      keyOf: (p) => p,
      run: async (p) => { ran.push(p); return p + '!'; },
      concurrency: 3, store,
      onProgress: (done) => progress.push(done),
    });
    expect(ran).toEqual(['b']);
    expect(res).toEqual(['готово', 'b!']);
    expect(progress).toEqual([1, 2]);
  });

  it('пустой результат считается готовым', async () => {
    const store = memoryStore<string[]>();
    store.data.set('a', []);
    const res = await runResumable(['a'], { keyOf: (p) => p, run: async () => { throw new Error('лишний запуск'); }, concurrency: 1, store });
    expect(res).toEqual([[]]);
  });

  it('при ошибке новые части не берёт, но начатые дожидается и сохраняет', async () => {
    const store = memoryStore<string>();
    const ran: string[] = [];
    await expect(runResumable(['плохая', 'долгая', 'следующая'], {
      keyOf: (p) => p,
      run: async (p) => {
        ran.push(p);
        if (p === 'плохая') throw new Error('лимит');
        await new Promise((r) => setTimeout(r, 20));
        return p + '!';
      },
      concurrency: 2, store,
    })).rejects.toThrow('лимит');
    expect(ran).toEqual(['плохая', 'долгая']);
    expect([...store.data.keys()]).toEqual(['долгая']);
  });
});
