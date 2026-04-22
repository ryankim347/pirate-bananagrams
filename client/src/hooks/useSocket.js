import { useEffect, useState, useCallback } from 'react';
import { io } from 'socket.io-client';

// In local dev, default to the server running on localhost:3001 instead of
// the production Railway deployment, so `npm run dev` works without needing
// a VITE_SERVER_URL override.
const SERVER_URL =
  import.meta.env.VITE_SERVER_URL ||
  (import.meta.env.DEV
    ? 'http://localhost:3001'
    : 'https://pirate-bananagrams-production.up.railway.app');

export function useSocket() {
  const [socket, setSocket] = useState(null);
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const socketInstance = io(SERVER_URL);

    socketInstance.on('connect', () => {
      console.log('Connected to server');
      setConnected(true);
    });

    socketInstance.on('disconnect', () => {
      console.log('Disconnected from server');
      setConnected(false);
    });

    setSocket(socketInstance);

    return () => {
      socketInstance.disconnect();
    };
  }, []);

  const emit = useCallback((event, data, callback) => {
    if (socket) {
      socket.emit(event, data, callback);
    }
  }, [socket]);

  const on = useCallback((event, handler) => {
    if (socket) {
      socket.on(event, handler);
      return () => socket.off(event, handler);
    }
  }, [socket]);

  return { socket, connected, emit, on };
}

