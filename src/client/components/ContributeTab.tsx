import React, { useEffect, useState } from 'react';
import type { ContributedQuestion } from '../../shared/api';

export function ContributeTab() {
  // Form state
  const [question, setQuestion] = useState('');
  const [type, setType] = useState<'estimation' | 'proof_or_bluff'>('estimation');
  const [answer, setAnswer] = useState('');
  const [explanation, setExplanation] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Submissions list state
  const [list, setList] = useState<ContributedQuestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingError, setLoadingError] = useState(false);
  const [votingId, setVotingId] = useState<string | null>(null);

  const fetchSubmissions = async (isActive = true) => {
    try {
      if (isActive) setLoading(true);
      const res = await fetch('/api/contribute/list');
      if (!res.ok) throw new Error();
      const data = (await res.json()) as ContributedQuestion[];
      if (isActive) {
        setList(data);
        setLoadingError(false);
      }
    } catch (err) {
      if (isActive) {
        setLoadingError(true);
      }
    } finally {
      if (isActive) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    let isActive = true;
    void fetchSubmissions(isActive);
    return () => {
      isActive = false;
    };
  }, []);

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim() || !answer.trim() || !explanation.trim()) return;

    setSubmitting(true);
    try {
      const res = await fetch('/api/contribute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question, type, answer, explanation })
      });
      if (!res.ok) throw new Error();
      alert('Thank you! Your question has been submitted successfully.');
      setQuestion('');
      setAnswer('');
      setExplanation('');
      await fetchSubmissions(true);
    } catch (err) {
      alert('Submitting question failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVote = async (qId: string, currentVote: 'up' | 'down' | null, dir: 'up' | 'down') => {
    if (votingId) return; // Prevent spam
    setVotingId(qId);
    
    const voteDir = currentVote === dir ? 'retract' : dir;

    try {
      const res = await fetch('/api/contribute/vote', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ qId, dir: voteDir })
      });
      if (res.ok) {
        await fetchSubmissions(false);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setVotingId(null);
    }
  };

  return (
    <div id="contribute-tab" className="tab-content">
      {/* 1. Form card */}
      <div className="card tab-card">
        <h2>Contribute a Math Question</h2>
        <p className="card-subtitle">Submit a puzzle. If approved, players can vote on it to go live!</p>

        <form id="contribute-form" onSubmit={handleFormSubmit}>
          <div className="form-group">
            <label htmlFor="contrib-question" className="input-label">Question Text:</label>
            <textarea
              id="contrib-question"
              className="form-textarea"
              placeholder="e.g. How many degrees are in a regular hexagon?"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label htmlFor="contrib-type" className="input-label">Question Type:</label>
              <select
                id="contrib-type"
                className="form-select"
                value={type}
                onChange={(e) => setType(e.target.value as 'estimation' | 'proof_or_bluff')}
              >
                <option value="estimation">Estimation (Numeric answer)</option>
                <option value="proof_or_bluff">Proof or Bluff (True/False)</option>
              </select>
            </div>
            <div className="form-group">
              <label htmlFor="contrib-answer" className="input-label">Answer:</label>
              <input
                type="text"
                id="contrib-answer"
                className="text-input text-input-short"
                placeholder="e.g. 720 or true"
                value={answer}
                onChange={(e) => setAnswer(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="form-group">
            <label htmlFor="contrib-explanation" className="input-label">Explanation / Solution Proof:</label>
            <textarea
              id="contrib-explanation"
              className="form-textarea form-textarea-short"
              placeholder="Provide mathematical justification..."
              value={explanation}
              onChange={(e) => setExplanation(e.target.value)}
              required
            />
          </div>

          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Submitting Question...' : 'Submit Question'}
          </button>
        </form>
      </div>

      {/* 2. Submissions list card */}
      <div className="card tab-card mt-20">
        <h2>Community Submissions</h2>
        <p className="card-subtitle">Upvote submissions you'd love to see as future Daily Puzzles!</p>
        <div className="submissions-list">
          {loading && <div className="list-loading">Loading community contributions...</div>}
          {loadingError && (
            <div className="list-loading" style={{ color: 'var(--color-error)' }}>
              Failed to load submissions.
            </div>
          )}
          {!loading && !loadingError && list.length === 0 && (
            <div className="list-loading">No community submissions yet. Write the first one!</div>
          )}
          {!loading && !loadingError && list.map((q) => {
            const upActive = q.userVoted === 'up';
            const downActive = q.userVoted === 'down';
            return (
              <div key={q.id} className="submission-item-card">
                <div className="vote-actions">
                  <button
                    className={`vote-btn upvote ${upActive ? 'active' : ''}`}
                    onClick={() => handleVote(q.id, q.userVoted, 'up')}
                    disabled={votingId !== null}
                  >
                    ▲
                  </button>
                  <span
                    className="vote-count"
                    style={{
                      color: q.votes > 0 ? 'var(--color-success)' : q.votes < 0 ? 'var(--color-error)' : 'inherit'
                    }}
                  >
                    {q.votes > 0 ? '+' : ''}
                    {q.votes}
                  </span>
                  <button
                    className={`vote-btn downvote ${downActive ? 'active' : ''}`}
                    onClick={() => handleVote(q.id, q.userVoted, 'down')}
                    disabled={votingId !== null}
                  >
                    ▼
                  </button>
                </div>
                <div className="submission-body-content">
                  <div className="submission-item-question">{q.question}</div>
                  <div className="submission-item-meta">
                    <span className="submission-badge">{q.type.replace('_', ' ')}</span>
                    <span>By u/{q.author}</span>
                    <span>Answer: <strong>{q.answer}</strong></span>
                  </div>
                  <div className="submission-item-explanation">
                    <strong>Explanation:</strong> {q.explanation}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
