/**
 * JSON.stringify seguro para valores que podem conter BigInt (Prisma).
 */
export function stringifyJson(value: unknown): string {
  return JSON.stringify(value, (_key, item) => (typeof item === 'bigint' ? item.toString() : item));
}
