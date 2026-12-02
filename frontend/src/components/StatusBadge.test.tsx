import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { JobStatusBadge, ServerStatusBadge } from './StatusBadge';

describe('StatusBadge', () => {
  it('mostra o rótulo do status do servidor', () => {
    render(<ServerStatusBadge status="ONLINE" />);

    expect(screen.getByText('Online')).toBeInTheDocument();
  });

  it('mostra o rótulo de manutenção', () => {
    render(<ServerStatusBadge status="MAINTENANCE" />);

    expect(screen.getByText('Manutenção')).toBeInTheDocument();
  });

  it('mostra o rótulo do status do job', () => {
    render(<JobStatusBadge status="FAILED" />);

    expect(screen.getByText('Falhou')).toBeInTheDocument();
  });
});
