import { useState, type Dispatch, type SetStateAction } from 'react';
import { createStore, useStore } from 'zustand';

type Setters<T> = { [K in keyof T]: Dispatch<SetStateAction<T[K]>> };

// A separate store per mounted form/editor. Drafts never leak between instances.
export function createFields<T extends object>(initial: T) {
  const store = createStore<T>(() => initial);
  const setters = {} as Setters<T>;
  for (const key of Object.keys(initial) as (keyof T)[]) {
    setters[key] = next => {
      const state = store.getState();
      const value = typeof next === 'function' ? (next as (old: T[typeof key]) => T[typeof key])(state[key]) : next;
      if (!Object.is(value, state[key])) store.setState({ [key]: value } as Partial<T>);
    };
  }
  return { store, setters };
}

export function useFields<T extends object>(init: () => T) {
  // React owns the store lifetime. Only Zustand updates the fields.
  const [{ store, setters }] = useState(() => createFields(init()));
  return [useStore(store), setters] as const;
}

export function field<T>(value: T): T { return value; }
