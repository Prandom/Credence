import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { NavBar } from '../client/components/NavBar';
import type { UserProfile } from '../shared/api';

const mockProfile: UserProfile = {
  username: 'test_user',
  streak: 5,
  calibrationScore: 88,
  oci: 4,
  badge: '🔵',
  tier: 'Sharp',
  totalRoundsPlayed: 15,
  lastPlayedDate: null
};

describe('NavBar Component', () => {
  it('renders the brand title', () => {
    render(<NavBar profile={null} />);
    expect(screen.getByText('mathGauge')).toBeDefined();
  });

  it('hides profile HUD summaries when profile is null', () => {
    const { container } = render(<NavBar profile={null} />);
    const streakElement = container.querySelector('#nav-streak-val');
    expect(streakElement).toBeNull();
  });

  it('renders user details when profile data is loaded', () => {
    const { container } = render(<NavBar profile={mockProfile} />);
    
    const streakVal = container.querySelector('#nav-streak-val');
    const calVal = container.querySelector('#nav-calibration-val');
    const badgeVal = container.querySelector('#nav-tier-badge');
    const tierVal = container.querySelector('#nav-tier-val');

    expect(streakVal?.textContent).toBe('5');
    expect(calVal?.textContent).toBe('88%');
    expect(badgeVal?.textContent).toBe('🔵');
    expect(tierVal?.textContent).toBe('Sharp');
  });
});
