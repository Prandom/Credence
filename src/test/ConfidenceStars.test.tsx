import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ConfidenceStars } from '../client/components/ConfidenceStars';

describe('ConfidenceStars Component', () => {
  it('renders five star buttons', () => {
    render(<ConfidenceStars stars={3} onChange={() => {}} />);
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(5);
  });

  it('applies active class to correct number of stars', () => {
    const { container } = render(<ConfidenceStars stars={3} onChange={() => {}} />);
    const activeStars = container.querySelectorAll('.star-btn.active');
    expect(activeStars).toHaveLength(3);
  });

  it('triggers onChange callback when a star is clicked', () => {
    const handleChange = vi.fn();
    render(<ConfidenceStars stars={3} onChange={handleChange} />);
    const buttons = screen.getAllByRole('button');
    
    fireEvent.click(buttons[4]!);
    expect(handleChange).toHaveBeenCalledWith(5);
  });
});
