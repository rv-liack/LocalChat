const locks = new Map<string, Promise<void>>();

/** Mutex por clave: serializa POST y PATCH que afectan a la misma interacción. */
export async function withLock<T>(key: string, task: () => Promise<T>): Promise<T> {
  const previous = locks.get(key) ?? Promise.resolve();
  let release: () => void = () => {};
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  const chain = previous.then(() => current);
  locks.set(key, chain);
  await previous;
  try {
    return await task();
  } finally {
    release();
    if (locks.get(key) === chain) locks.delete(key);
  }
}
