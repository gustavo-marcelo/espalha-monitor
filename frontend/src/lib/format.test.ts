import { describe, expect, it } from 'vitest';
import { formatBytes, memoryUsage } from './format';

describe('formatBytes', () => {
  it('formata bytes em unidades legíveis', () => {
    expect(formatBytes(0)).toBe('0 B');
    expect(formatBytes(1024)).toBe('1.0 KB');
    expect(formatBytes('1048576')).toBe('1.0 MB');
    expect(formatBytes('53687091200')).toBe('50 GB');
  });

  it('trata valores ausentes ou inválidos', () => {
    expect(formatBytes(null)).toBe('—');
    expect(formatBytes('invalido')).toBe('—');
  });
});

describe('memoryUsage', () => {
  it('calcula o percentual em uso', () => {
    expect(memoryUsage({ memoryTotal: '1000', memoryAvailable: '250' })).toBe(75);
  });

  it('retorna null sem dados', () => {
    expect(memoryUsage({ memoryTotal: null, memoryAvailable: null })).toBeNull();
  });
});
