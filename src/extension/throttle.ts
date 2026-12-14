// Runs at once, then at most once in each interval. A call during an interval runs at its end.
export function throttle(run: () => void, interval: number): () => void {
  let timer: NodeJS.Timeout | undefined;
  let again = false;
  const start = () => {
    again = false;
    run();
    timer = setTimeout(() => {
      timer = undefined;
      if (again) start();
    }, interval);
  };
  return () => {
    if (timer) again = true;
    else start();
  };
}
