export interface PeriodicOptions<T> {
  intervalMs: number;
  onResult?: (result: T) => void;
  onError?: (error: unknown) => void;
}

/** Hemen ve sonra her turun bitiminden `intervalMs` sonra çalışır; turlar üst üste binmez. */
export function startPeriodic<T>(
  task: () => Promise<T>,
  options: PeriodicOptions<T>,
): { stop(): Promise<void> } {
  let stopped = false;
  let timer: NodeJS.Timeout | undefined;
  let running: Promise<void> = Promise.resolve();

  const tick = () => {
    running = task()
      .then(
        (result) => options.onResult?.(result),
        (error: unknown) => options.onError?.(error),
      )
      .finally(() => {
        if (!stopped) timer = setTimeout(tick, options.intervalMs);
      });
  };
  timer = setTimeout(tick, 0);

  return {
    async stop() {
      stopped = true;
      clearTimeout(timer);
      await running;
    },
  };
}
