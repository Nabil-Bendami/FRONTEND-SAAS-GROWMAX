import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { CitySearchSelect } from './OrdersPages';

const cities = [
  { id: '1', name: 'Marrakech' },
  { id: '2', name: 'Meknes' },
  { id: '3', name: 'Mhaya' },
  { id: '4', name: 'Ain Taoujdate' },
];

afterEach(() => cleanup());

describe('city search select', () => {
  it('filters from the first character and selects the real city value', () => {
    const onChange = vi.fn();
    render(<CitySearchSelect cities={cities} value="" loading={false} onChange={onChange} />);
    const input = screen.getByRole('combobox');

    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: 'm' } });
    expect(screen.getAllByRole('option')).toHaveLength(3);

    fireEvent.change(input, { target: { value: 'mek' } });
    expect(screen.getByRole('option', { name: 'Meknes' })).toBeInTheDocument();
    expect(screen.queryByRole('option', { name: 'Marrakech' })).not.toBeInTheDocument();

    fireEvent.mouseDown(screen.getByRole('option', { name: 'Meknes' }));
    expect(onChange).toHaveBeenLastCalledWith('Meknes');
    expect(input).toHaveValue('Meknes');
  });

  it('limits the search term to four characters', () => {
    render(<CitySearchSelect cities={cities} value="" loading={false} onChange={vi.fn()} />);
    const input = screen.getByRole('combobox');
    fireEvent.change(input, { target: { value: 'marra' } });
    expect(input).toHaveValue('marr');
    expect(screen.getByRole('option', { name: 'Marrakech' })).toBeInTheDocument();
  });
});
