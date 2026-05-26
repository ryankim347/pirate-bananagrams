import { useState, useEffect, useRef } from 'react';
import './Chat.css';

const PIRATE_EMOJIS = [
  { emoji: '🏴‍☠️', label: 'pirate flag' },
  { emoji: '⚓', label: 'anchor' },
  { emoji: '🦜', label: 'parrot' },
  { emoji: '🗡️', label: 'sword' },
  { emoji: '💰', label: 'treasure' },
  { emoji: '🏝️', label: 'island' },
  { emoji: '🦈', label: 'shark' },
  { emoji: '🍺', label: 'grog' },
];

function Chat({ emit, on, playerId }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [showEmojis, setShowEmojis] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    const unsub = on('chatMessage', (msg) => {
      setMessages(prev => [...prev.slice(-99), msg]);
      if (!isOpen && msg.playerId !== playerId) {
        setUnreadCount(prev => prev + 1);
      }
    });
    return () => unsub && unsub();
  }, [on, isOpen, playerId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  useEffect(() => {
    if (isOpen) setUnreadCount(0);
  }, [isOpen]);

  const handleSend = (e) => {
    e.preventDefault();
    if (!input.trim()) return;

    emit('chatMessage', { message: input.trim() }, (response) => {
      if (!response.success) {
        console.error('Chat error:', response.error);
      }
    });
    setInput('');
    setShowEmojis(false);
  };

  const handleEmojiClick = (emoji) => {
    setInput(prev => prev + emoji);
    setShowEmojis(false);
  };

  return (
    <div className={`chat-container ${isOpen ? 'open' : ''}`}>
      <button className="chat-toggle" onClick={() => setIsOpen(!isOpen)}>
        {isOpen ? '✕' : '💬'}
        {unreadCount > 0 && <span className="unread-badge">{unreadCount}</span>}
      </button>

      {isOpen && (
        <div className="chat-panel">
          <div className="chat-header">
            <h4>Ship&apos;s Log (Chat)</h4>
          </div>
          <div className="chat-messages">
            {messages.length === 0 && (
              <div className="chat-empty">No messages yet. Say ahoy!</div>
            )}
            {messages.map(msg => (
              <div
                key={msg.id}
                className={`chat-message ${msg.playerId === playerId ? 'own' : ''}`}
              >
                <span className="chat-sender">{msg.playerName}:</span>
                <span className="chat-text">{msg.message}</span>
              </div>
            ))}
            <div ref={messagesEndRef} />
          </div>
          <form className="chat-input-form" onSubmit={handleSend}>
            <div className="chat-input-row">
              <button
                type="button"
                className="emoji-toggle"
                onClick={() => setShowEmojis(!showEmojis)}
              >
                🦜
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ahoy, matey..."
                maxLength={200}
              />
              <button type="submit" className="chat-send-btn">Send</button>
            </div>
            {showEmojis && (
              <div className="emoji-picker">
                {PIRATE_EMOJIS.map(({ emoji, label }) => (
                  <button
                    key={label}
                    type="button"
                    className="emoji-btn"
                    onClick={() => handleEmojiClick(emoji)}
                    title={label}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            )}
          </form>
        </div>
      )}
    </div>
  );
}

export default Chat;
