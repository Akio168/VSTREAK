import { discardPhotos } from '@/core/photos/photoCache';
import type { PreparedPhoto } from '@/core/photos/preparePhoto';

// Photos taken on the Food screen, on their way to the meal they are for.
let waiting: PreparedPhoto[] = [];

export function handOver(photos: PreparedPhoto[]): void {
  discardPhotos(waiting);
  waiting = photos;
}

export const handedOver = (): PreparedPhoto[] => waiting;

/** The receiver has them now, and deletes them when it is done. */
export function acceptHandOver(): void {
  waiting = [];
}
