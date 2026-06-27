import { useEffect, useState } from 'react';
import type { LeaderboardResponse } from '../../shared/api';

type LeaderboardTabProps = {
  currentUsername?: string;
};

export function LeaderboardTab({ currentUsername }: LeaderboardTabProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardResponse | null>(null);

  useEffect(() => {
    let active = true;
    async function loadData() {
      try {
        setLoading(true);
        setError(false);
        const res = await fetch('/api/leaderboard');
        if (!res.ok) throw new Error('API error');
        const data = (await res.json()) as LeaderboardResponse;
        if (active) {
          setLeaderboard(data);
        }
      } catch (err) {
        if (active) {
          setError(true);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }
    void loadData();
    return () => {
      active = false;
    };
  }, []);

  return (
    <div id="leaderboard-tab" className="tab-content">
      <div className="card tab-card">
        <h2 className="card-title">Today's Leaderboard</h2>
        <div className="leaderboard-container">
          <table className="leaderboard-table">
            <thead>
              <tr>
                <th style={{ width: '60px' }}>Rank</th>
                <th>Username</th>
                <th style={{ textAlign: 'right' }}>Score</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={3} className="table-loading">Loading leaderboard...</td>
                </tr>
              )}
              {error && (
                <tr>
                  <td colSpan={3} className="table-loading" style={{ color: 'var(--color-error)' }}>
                    Failed to load leaderboard data.
                  </td>
                </tr>
              )}
              {!loading && !error && leaderboard && leaderboard.entries.length === 0 && (
                <tr>
                  <td colSpan={3} className="table-loading">
                    No one has played yet today. Be the first!
                  </td>
                </tr>
              )}
              {!loading && !error && leaderboard && leaderboard.entries.map((entry) => {
                const isCurrentUser = entry.username === currentUsername;
                return (
                  <tr key={entry.username} className={isCurrentUser ? 'user-row' : ''}>
                    <td>{entry.rank}</td>
                    <td>{isCurrentUser ? '👉 ' : ''}{entry.username}</td>
                    <td
                      style={{
                        textAlign: 'right',
                        fontWeight: 700,
                        color: entry.score >= 0 ? 'var(--color-success)' : 'var(--color-error)'
                      }}
                    >
                      {entry.score >= 0 ? '+' : ''}{entry.score}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {!loading && !error && leaderboard && (
          <div className="user-rank-footer">
            Your Rank today:{' '}
            <strong>
              {leaderboard.userRank ? `#${leaderboard.userRank} today` : 'Not Ranked'}
            </strong>
          </div>
        )}
      </div>
    </div>
  );
}
