import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { StatusBadge } from './ui';

describe('StatusBadge', () => {
  it('maps confirmation statuses to translated semantic pills', () => {
    render(<StatusBadge value="confirmed" />);
    expect(screen.getByText('Confirmé')).toHaveClass('success');
  });
  it('uses danger styling for returned orders', () => {
    render(<StatusBadge value="returned" />);
    expect(screen.getByText('Retourné')).toHaveClass('danger');
  });
});
