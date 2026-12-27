import { useCallback, useEffect, useState } from 'react';
import { api, messageOf } from './api';

/** Loads one or more addresses together, and can be asked to load again. */
export function useLoad<T extends unknown[]>(...paths: string[]) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [turn, setTurn] = useState(0);
  const key = paths.join('|');
  useEffect(() => {
    let current = true;
    Promise.all(key.split('|').map((path) => api<unknown>('GET', path)))
      .then((result) => {
        if (!current) return;
        setData(result as T);
        setError('');
      })
      .catch((err: unknown) => current && setError(messageOf(err)));
    return () => {
      current = false;
    };
  }, [key, turn]);
  const reload = useCallback(() => setTurn((n) => n + 1), []);
  return { data, error, reload };
}
