import { useState, useEffect, useRef, useCallback } from 'react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/useSocket';

export default function ChatPage() {
  const { user, token, logout } = useAuth();
  const { connected, onlineUsers, conversations, sendDM, loadHistory } = useSocket(token);

  const [users, setUsers] = useState([]);
  const [activeUser, setActiveUser] = useState(null);
  const [input, setInput] = useState('');
  const [unread, setUnread] = useState({});
  const bottomRef = useRef(null);
  const prevConvRef = useRef({});

  useEffect(() => {
    fetch('/api/users', { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then(data => setUsers(data.users || []));
  }, [token]);

  const openConversation = useCallback(async (otherUser) => {
    setActiveUser(otherUser);
    setUnread(prev => ({ ...prev, [otherUser._id]: 0 }));
    const roomId = getRoomId(user.id || user._id, otherUser._id);
    if (conversations[roomId]) return;
    const r = await fetch(`/api/messages/${otherUser._id}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const data = await r.json();
    loadHistory(roomId, data.messages || []);
  }, [token, user, conversations, loadHistory]);

  useEffect(() => {
    const myId = (user?.id || user?._id || '').toString();
    Object.entries(conversations).forEach(([roomId, msgs]) => {
      const prev = prevConvRef.current[roomId] || [];
      if (msgs.length <= prev.length) return;
      msgs.slice(prev.length).forEach(msg => {
        if (msg.sender?.toString() === myId) return;
        const activeRoomId = activeUser ? getRoomId(myId, activeUser._id) : null;
        if (roomId === activeRoomId) return;
        setUnread(u => ({ ...u, [msg.sender?.toString()]: (u[msg.sender?.toString()] || 0) + 1 }));
      });
    });
    prevConvRef.current = conversations;
  }, [conversations, activeUser, user]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [conversations, activeUser]);

  function handleSend(e) {
    e?.preventDefault();
    const content = input.trim();
    if (!content || !activeUser) return;
    sendDM(activeUser._id, content);
    setInput('');
  }

  function handleKeyDown(e) {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); }
  }

  const myId = (user?.id || user?._id || '').toString();
  const activeRoomId = activeUser ? getRoomId(myId, activeUser._id) : null;
  const activeMessages = activeRoomId ? (conversations[activeRoomId] || []) : [];

  const grouped = activeMessages.map((msg, i) => {
    const prev = activeMessages[i - 1];
    const isMe = msg.sender?.toString() === myId;
    const sameSender = prev && prev.sender?.toString() === msg.sender?.toString();
    const closeTime = prev && (new Date(msg.createdAt) - new Date(prev.createdAt)) < 60000;
    return { ...msg, isMe, grouped: sameSender && closeTime };
  });

  function getInitials(name = '') { return name.slice(0, 2).toUpperCase(); }
  function formatTime(d) { return new Date(d).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); }
  function isOnline(uid) { return onlineUsers.includes(uid?.toString()); }

  return (
    <div style={s.root}>
      <aside style={s.sidebar}>
        <div style={s.sideTop}>
          <div style={s.logoRow}>
            <svg width="22" height="22" viewBox="0 0 32 32" fill="none">
              <rect width="32" height="32" rx="10" fill="var(--accent)" opacity="0.15"/>
              <path d="M8 10h16M8 16h10M8 22h13" stroke="var(--accent2)" strokeWidth="2.5" strokeLinecap="round"/>
              <circle cx="25" cy="22" r="3" fill="var(--accent)"/>
            </svg>
            <span style={s.logoText}>convey</span>
          </div>
          <p style={s.sectionLabel}>Direct messages</p>
          <div style={s.userList}>
            {users.length === 0 && <p style={s.emptyList}>No other users yet</p>}
            {users.map(u => {
              const online = isOnline(u._id);
              const active = activeUser?._id === u._id;
              const badge = unread[u._id] || 0;
              return (
                <button key={u._id}
                  style={{ ...s.userBtn, background: active ? 'var(--surface2)' : 'transparent', borderColor: active ? 'var(--border)' : 'transparent' }}
                  onClick={() => openConversation(u)}>
                  <div style={s.avatarWrap}>
                    <div style={{ ...s.avatarSm, background: stringToColor(u.username) }}>{getInitials(u.username)}</div>
                    <span style={{ ...s.onlineDot, background: online ? 'var(--success)' : 'var(--muted)' }} />
                  </div>
                  <span style={{ ...s.uName, color: active ? 'var(--text)' : 'var(--muted)', fontWeight: badge > 0 ? 500 : 400 }}>{u.username}</span>
                  {badge > 0 && <span style={s.badge}>{badge}</span>}
                </button>
              );
            })}
          </div>
        </div>
        <div style={s.sideBottom}>
          <div style={s.meRow}>
            <div style={{ ...s.avatarSm, background: 'var(--accent)', borderRadius: '8px', width: 30, height: 30, flexShrink: 0 }}>
              {getInitials(user?.username)}
            </div>
            <div style={s.meInfo}>
              <span style={s.meName}>{user?.username}</span>
              <span style={{ ...s.meStatus, color: connected ? 'var(--success)' : 'var(--muted)' }}>
                {connected ? '● online' : '○ connecting'}
              </span>
            </div>
          </div>
          <button style={s.logoutBtn} onClick={logout} title="Sign out">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>
            </svg>
          </button>
        </div>
      </aside>

      <main style={s.main}>
        {!activeUser ? (
          <div style={s.splash}>
            <div style={s.splashInner}>
              <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="var(--border)" strokeWidth="1.2">
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>
              </svg>
              <p style={s.splashTitle}>Your messages</p>
              <p style={s.splashSub}>Select someone from the sidebar to start a private chat</p>
            </div>
          </div>
        ) : (
          <>
            <div style={s.header}>
              <div style={s.avatarWrap}>
                <div style={{ ...s.avatarSm, background: stringToColor(activeUser.username), width: 34, height: 34, borderRadius: '9px', fontSize: '0.78rem' }}>
                  {getInitials(activeUser.username)}
                </div>
                <span style={{ ...s.onlineDot, background: isOnline(activeUser._id) ? 'var(--success)' : 'var(--muted)' }} />
              </div>
              <div>
                <p style={s.headerName}>{activeUser.username}</p>
                <p style={s.headerSub}>{isOnline(activeUser._id) ? 'Active now' : 'Offline'}</p>
              </div>
            </div>

            <div style={s.messages}>
              {grouped.length === 0 && (
                <div style={s.convEmpty}>
                  <div style={{ ...s.avatarSm, background: stringToColor(activeUser.username), width: 56, height: 56, borderRadius: '14px', fontSize: '1.1rem', marginBottom: '14px' }}>
                    {getInitials(activeUser.username)}
                  </div>
                  <p style={s.convEmptyName}>{activeUser.username}</p>
                  <p style={s.convEmptySub}>This is the beginning of your conversation</p>
                </div>
              )}
              {grouped.map((msg, i) => (
                <div key={msg._id || i} style={{
                  ...s.msgRow,
                  justifyContent: msg.isMe ? 'flex-end' : 'flex-start',
                  marginTop: msg.grouped ? '2px' : '14px',
                  animation: i === grouped.length - 1 ? 'fadeUp 0.18s ease' : 'none',
                }}>
                  {!msg.isMe && (
                    <div style={{ width: 28, flexShrink: 0 }}>
                      {!msg.grouped && (
                        <div style={{ ...s.avatarSm, background: stringToColor(msg.senderName), width: 28, height: 28, borderRadius: '7px', fontSize: '0.62rem' }}>
                          {getInitials(msg.senderName)}
                        </div>
                      )}
                    </div>
                  )}
                  <div style={{ maxWidth: '68%', display: 'flex', flexDirection: 'column', alignItems: msg.isMe ? 'flex-end' : 'flex-start' }}>
                    {!msg.grouped && <span style={s.msgTime}>{formatTime(msg.createdAt)}</span>}
                    <div style={{
                      ...s.bubble,
                      background: msg.isMe ? 'var(--msg-me)' : 'var(--surface2)',
                      borderColor: msg.isMe ? 'rgba(124,106,247,0.3)' : 'var(--border)',
                      borderBottomRightRadius: msg.isMe ? '4px' : '12px',
                      borderBottomLeftRadius: msg.isMe ? '12px' : '4px',
                    }}>
                      {msg.content}
                    </div>
                  </div>
                </div>
              ))}
              <div ref={bottomRef} />
            </div>

            <form style={s.inputRow} onSubmit={handleSend}>
              <textarea style={s.textarea}
                placeholder={`Message ${activeUser.username}…`}
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                rows={1} maxLength={1000} disabled={!connected} />
              <button style={{ ...s.sendBtn, opacity: (!input.trim() || !connected) ? 0.35 : 1 }}
                type="submit" disabled={!input.trim() || !connected}>
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <line x1="22" y1="2" x2="11" y2="13"/>
                  <polygon points="22 2 15 22 11 13 2 9 22 2"/>
                </svg>
              </button>
            </form>
          </>
        )}
      </main>
    </div>
  );
}

function getRoomId(a, b) { return [a.toString(), b.toString()].sort().join('_'); }

function stringToColor(str = '') {
  const colors = ['#7c6af7','#a78bfa','#34d399','#f472b6','#60a5fa','#fb923c','#a3e635'];
  let hash = 0;
  for (let i = 0; i < str.length; i++) hash = str.charCodeAt(i) + ((hash << 5) - hash);
  return colors[Math.abs(hash) % colors.length];
}

const s = {
  root: { display: 'flex', height: '100dvh', background: 'var(--bg)' },
  sidebar: { width: '220px', flexShrink: 0, background: 'var(--surface)', borderRight: '1px solid var(--border)', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', padding: '1rem 0.75rem' },
  sideTop: { display: 'flex', flexDirection: 'column', gap: '0.75rem', overflow: 'hidden', flex: 1 },
  logoRow: { display: 'flex', alignItems: 'center', gap: '8px', padding: '0 0.25rem', marginBottom: '0.25rem' },
  logoText: { fontFamily: 'var(--mono)', fontWeight: 500, color: 'var(--accent2)', fontSize: '1rem', letterSpacing: '-0.02em' },
  sectionLabel: { fontSize: '0.68rem', color: 'var(--muted)', fontFamily: 'var(--mono)', letterSpacing: '0.06em', textTransform: 'uppercase', padding: '0 0.25rem' },
  userList: { display: 'flex', flexDirection: 'column', gap: '2px', overflowY: 'auto', flex: 1 },
  emptyList: { fontSize: '0.8rem', color: 'var(--muted)', padding: '0.5rem 0.25rem', fontFamily: 'var(--mono)' },
  userBtn: { display: 'flex', alignItems: 'center', gap: '8px', border: '1px solid', borderRadius: '8px', padding: '0.45rem 0.5rem', cursor: 'pointer', transition: 'background 0.12s', textAlign: 'left', width: '100%' },
  avatarWrap: { position: 'relative', flexShrink: 0 },
  avatarSm: { width: 28, height: 28, borderRadius: '7px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', fontWeight: 700, fontFamily: 'var(--mono)' },
  onlineDot: { position: 'absolute', bottom: -2, right: -2, width: 8, height: 8, borderRadius: '50%', border: '2px solid var(--surface)' },
  uName: { fontSize: '0.875rem', flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  badge: { background: 'var(--accent)', color: '#fff', borderRadius: '10px', padding: '1px 6px', fontSize: '0.68rem', fontFamily: 'var(--mono)', fontWeight: 600, flexShrink: 0 },
  sideBottom: { display: 'flex', alignItems: 'center', gap: '6px', paddingTop: '0.75rem', borderTop: '1px solid var(--border)', marginTop: '0.5rem' },
  meRow: { display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: 0 },
  meInfo: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  meName: { fontSize: '0.85rem', fontWeight: 500, color: 'var(--text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  meStatus: { fontSize: '0.68rem', fontFamily: 'var(--mono)' },
  logoutBtn: { background: 'none', border: 'none', color: 'var(--muted)', cursor: 'pointer', padding: '4px', borderRadius: '6px', display: 'flex', alignItems: 'center', flexShrink: 0 },
  main: { flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 },
  splash: { flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  splashInner: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', textAlign: 'center', padding: '2rem' },
  splashTitle: { color: 'var(--text)', fontSize: '1.05rem', fontWeight: 500, margin: 0 },
  splashSub: { color: 'var(--muted)', fontSize: '0.85rem', margin: 0, maxWidth: '260px', lineHeight: 1.5 },
  header: { padding: '0.875rem 1.25rem', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: '10px', background: 'var(--surface)', flexShrink: 0 },
  headerName: { fontSize: '0.95rem', fontWeight: 500, color: 'var(--text)', margin: 0 },
  headerSub: { fontSize: '0.72rem', color: 'var(--muted)', fontFamily: 'var(--mono)', margin: 0 },
  messages: { flex: 1, overflowY: 'auto', padding: '1rem 1.25rem 0.5rem' },
  convEmpty: { height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' },
  convEmptyName: { color: 'var(--text)', fontWeight: 500, fontSize: '1rem', margin: 0 },
  convEmptySub: { color: 'var(--muted)', fontSize: '0.82rem', margin: '4px 0 0' },
  msgRow: { display: 'flex', alignItems: 'flex-end', gap: '8px' },
  msgTime: { fontSize: '0.68rem', color: 'var(--muted)', fontFamily: 'var(--mono)', margin: '0 2px 2px' },
  bubble: { padding: '0.5rem 0.875rem', borderRadius: '12px', border: '1px solid', fontSize: '0.9rem', lineHeight: '1.5', color: 'var(--text)', wordBreak: 'break-word', whiteSpace: 'pre-wrap' },
  inputRow: { padding: '0.75rem 1.25rem', borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'flex-end', gap: '8px', background: 'var(--surface)', flexShrink: 0 },
  textarea: { flex: 1, background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: '10px', padding: '0.65rem 0.875rem', color: 'var(--text)', fontSize: '0.9rem', resize: 'none', outline: 'none', lineHeight: '1.5', maxHeight: '120px', overflowY: 'auto', fontFamily: 'var(--font)' },
  sendBtn: { background: 'var(--accent)', border: 'none', borderRadius: '10px', width: '40px', height: '40px', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0, transition: 'opacity 0.15s' },
};
