// Параллельная обработка частей с сохранением каждой готовой: после сбоя
// повторный запуск продолжает с недостающих частей, а не с нуля.
export interface PartStore<T> {
  load(key: string): T | undefined;
  save(key: string, value: T): void;
}

export interface ResumableOptions<P, T> {
  keyOf: (part: P) => string;
  run: (part: P, index: number) => Promise<T>;
  concurrency: number;
  store?: PartStore<T>;
  onProgress?: (done: number, total: number) => void;
}

export async function runResumable<P, T>(parts: P[], opts: ResumableOptions<P, T>): Promise<T[]> {
  const { keyOf, run, concurrency, store, onProgress } = opts;
  const results: T[] = new Array(parts.length);
  const todo: number[] = [];
  parts.forEach((part, i) => {
    const saved = store?.load(keyOf(part));
    if (saved === undefined) todo.push(i);
    else results[i] = saved;
  });

  let done = parts.length - todo.length;
  let next = 0;
  let failed = false;
  onProgress?.(done, parts.length);

  const worker = async () => {
    while (!failed && next < todo.length) {
      const i = todo[next++];
      try {
        results[i] = await run(parts[i], i);
        store?.save(keyOf(parts[i]), results[i]);
      } catch (err) {
        failed = true;
        throw err;
      }
      onProgress?.(++done, parts.length);
    }
  };

  // ждём все начатые части: их результат сохраняется, даже если соседняя упала
  const settled = await Promise.allSettled(Array.from({ length: Math.min(concurrency, todo.length) }, worker));
  const failure = settled.find((s) => s.status === 'rejected');
  if (failure) throw (failure as PromiseRejectedResult).reason;
  return results;
}
