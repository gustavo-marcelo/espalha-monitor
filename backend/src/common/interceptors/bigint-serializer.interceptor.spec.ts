import { BigIntSerializerInterceptor } from './bigint-serializer.interceptor';

describe('BigIntSerializerInterceptor', () => {
  const interceptor = new BigIntSerializerInterceptor();

  function serialize(value: unknown): unknown {
    return (interceptor as unknown as { serialize(value: unknown): unknown }).serialize(value);
  }

  it('converte BigInt para string em objetos e arrays', () => {
    expect(
      serialize({
        total: 9007199254740993n,
        nested: [{ used: 1024n }],
        date: new Date('2026-01-01T00:00:00.000Z'),
      }),
    ).toEqual({
      total: '9007199254740993',
      nested: [{ used: '1024' }],
      date: new Date('2026-01-01T00:00:00.000Z'),
    });
  });

  it('preserva primitivos', () => {
    expect(serialize('texto')).toBe('texto');
    expect(serialize(42)).toBe(42);
    expect(serialize(null)).toBeNull();
  });
});
