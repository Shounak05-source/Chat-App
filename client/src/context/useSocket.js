import { useEffect, useRef, useState, useCallback } from 'react';
import { io } from 'socket.io-client';

const SERVER = import.meta.env.VITE_SERVER_URL || 'http://localhost:3001';

export function useSocket(token) {
  const socketRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [onlineUsers, setOnlineUsers] = useState([]);
  // conversations: { [roomId]: Message[] }
  const [conversations, setConversations] = useState({});

  useEffect(() => {
    if (!token) return;

    const socket = io(SERVER, {
      auth: { token },
      transports: ['websocket'],
    });
    socketRef.current = socket;

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('onlineUsers', (ids) => setOnlineUsers(ids));

    socket.on('newDM', (msg) => {
      setConversations(prev => {
        const existing = prev[msg.room] || [];
        // Avoid duplicates (sender echo)
        if (existing.some(m => m._id === msg._id)) return prev;
        return { ...prev, [msg.room]: [...existing, msg] };
      });
    });

    return () => socket.disconnect();
  }, [token]);

  const sendDM = useCallback((toUserId, content) => {
    socketRef.current?.emit('sendDM', { toUserId, content });
  }, []);

  const loadHistory = useCallback((roomId, messages) => {
    setConversations(prev => ({ ...prev, [roomId]: messages }));
  }, []);

  return { connected, onlineUsers, conversations, sendDM, loadHistory };
}
