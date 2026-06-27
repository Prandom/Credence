import type { UserProfile } from '../../shared/api';

type NavBarProps = {
  profile: UserProfile | null;
};

export function NavBar({ profile }: NavBarProps) {
  return (
    <header id="navbar">
      <div className="nav-brand">
        <span className="logo-emoji">🧠</span>
        <span className="brand-title">mathGauge</span>
      </div>
      {profile && (
        <div className="nav-profile-summary">
          <div className="profile-stat" id="nav-streak-container">
            <span className="stat-icon">🔥</span>
            <span className="stat-val" id="nav-streak-val">{profile.streak}</span>
          </div>
          <div className="profile-stat" id="nav-score-container">
            <span className="stat-icon">🎯</span>
            <span className="stat-val" id="nav-calibration-val">{profile.calibrationScore}%</span>
          </div>
          <div className="profile-stat" id="nav-tier-container">
            <span className="stat-badge" id="nav-tier-badge">{profile.badge}</span>
            <span className="stat-val" id="nav-tier-val">{profile.tier}</span>
          </div>
        </div>
      )}
    </header>
  );
}
