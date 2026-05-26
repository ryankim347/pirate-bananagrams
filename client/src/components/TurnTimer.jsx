import { useState, useEffect } from 'react';
import './TurnTimer.css';

function TurnTimer({ turnTimeLimit, turnStartTime, isMyTurn }) {
  const [timeLeft, setTimeLeft] = useState(null);

  useEffect(() => {
    if (!turnTimeLimit || !turnStartTime) {
      setTimeLeft(null);
      return;
    }

    const updateTimer = () => {
      const elapsed = Date.now() - turnStartTime;
      const remaining = Math.max(0, turnTimeLimit - elapsed);
      setTimeLeft(remaining);
    };

    updateTimer();
    const interval = setInterval(updateTimer, 100);
    return () => clearInterval(interval);
  }, [turnTimeLimit, turnStartTime]);

  if (timeLeft === null) return null;

  const seconds = Math.ceil(timeLeft / 1000);
  const percentage = (timeLeft / turnTimeLimit) * 100;
  const isUrgent = seconds <= 5;

  return (
    <div className={`turn-timer ${isUrgent ? 'urgent' : ''} ${isMyTurn ? 'my-turn' : ''}`}>
      <div className="timer-bar">
        <div
          className="timer-fill"
          style={{ width: `${percentage}%` }}
        />
      </div>
      <span className="timer-text">{seconds}s</span>
    </div>
  );
}

export default TurnTimer;
