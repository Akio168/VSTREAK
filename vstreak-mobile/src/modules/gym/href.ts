import type { Href } from 'expo-router';

/** Typed-route friendly helper: route files are generated, so paths are passed through as plain strings. */
export const href = (path: string): Href => path as Href;
