// 파트 모듈 레지스트리. part_number → PartModule.
import type { PartModule } from '../lib/types';
import { part0 } from './part0';
import { part1 } from './part1';
import { part2 } from './part2';
import { part3 } from './part3';
import { part4 } from './part4';
import { part5 } from './part5';
import { part6 } from './part6';
import { part7 } from './part7';
import { part8 } from './part8';
import { part9 } from './part9';

export const REGISTRY: Record<number, PartModule> = {
  0: part0,
  1: part1,
  2: part2,
  3: part3,
  4: part4,
  5: part5,
  6: part6,
  7: part7,
  8: part8,
  9: part9,
};

export function getPart(part: number): PartModule | undefined {
  return REGISTRY[part];
}
