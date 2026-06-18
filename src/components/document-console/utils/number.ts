import { DEFAULT_TOP_K } from "../constants";

export function parseTopK(value: string): number {
  return Number.parseInt(value, 10) || DEFAULT_TOP_K;
}
