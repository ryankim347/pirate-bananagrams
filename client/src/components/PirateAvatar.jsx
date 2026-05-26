import './PirateAvatar.css';

const PIRATE_AVATARS = [
  { emoji: '🏴‍☠️', color: '#1a1a2e' },
  { emoji: '🦜', color: '#e63946' },
  { emoji: '⚓', color: '#457b9d' },
  { emoji: '🗡️', color: '#6b4e3d' },
  { emoji: '💀', color: '#4a4e69' },
  { emoji: '🐙', color: '#7b2d8b' },
  { emoji: '🦈', color: '#1d3557' },
  { emoji: '🧭', color: '#2a9d8f' },
];

function PirateAvatar({ playerIndex, size = 'medium' }) {
  const avatar = PIRATE_AVATARS[playerIndex % PIRATE_AVATARS.length];

  return (
    <div
      className={`pirate-avatar pirate-avatar--${size}`}
      style={{ backgroundColor: avatar.color }}
    >
      {avatar.emoji}
    </div>
  );
}

export default PirateAvatar;
