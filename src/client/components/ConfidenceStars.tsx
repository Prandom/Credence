
type ConfidenceStarsProps = {
  stars: number;
  onChange: (stars: number) => void;
};

const starLabels = [
  '1 Star (Completely Guessing / Protect points)',
  '2 Stars (Unsure / Low Stakes)',
  '3 Stars (Normal / Moderate Confidence)',
  '4 Stars (Confident / Higher Stakes)',
  '5 Stars (Certain / High Risk-Reward)'
];

export function ConfidenceStars({ stars, onChange }: ConfidenceStarsProps) {
  return (
    <div className="confidence-selector">
      <span className="input-label">How confident are you in this answer?</span>
      <div className="stars-row">
        {[1, 2, 3, 4, 5].map((val) => (
          <button
            key={val}
            type="button"
            className={`star-btn ${val <= stars ? 'active' : ''}`}
            onClick={(e) => {
              e.preventDefault();
              onChange(val);
            }}
          >
            ★
          </button>
        ))}
      </div>
      <div className="confidence-rating-label">
        {starLabels[stars - 1] || `${stars} Stars`}
      </div>
    </div>
  );
}
