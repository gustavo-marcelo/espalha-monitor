import { stringifyJson } from './json';

describe('stringifyJson', () => {
  it('serializa BigInt sem lançar erro', () => {
    expect(stringifyJson({ total: 9007199254740993n, nested: [1024n] })).toBe(
      '{"total":"9007199254740993","nested":["1024"]}',
    );
  });

  it('mantém números e strings', () => {
    expect(stringifyJson({ load: 0.52, name: 'web-01' })).toBe('{"load":0.52,"name":"web-01"}');
  });
});
