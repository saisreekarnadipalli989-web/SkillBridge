import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { io } from 'socket.io-client';
import { api, getStoredToken } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AlertBanner, EmptyState, LoadingSpinner } from '../components/Common.jsx';
import { formatDateTime } from '../utils/format.js';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || '/';

export default function MessagesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const [conversations, setConversations] = useState([]);
  const [activeId, setActiveId] = useState(() => Number(searchParams.get('conversationId')) || null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const socketRef = useRef(null);
  const endRef = useRef(null);

  useEffect(() => {
    let active = true;
    api.getConversations()
      .then((list) => {
        if (!active) return;
        setConversations(list);
        if (!activeId && list.length > 0) {
          setActiveId(list[0].id);
        }
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  // Connect authenticated Socket.IO client
  useEffect(() => {
    const token = getStoredToken();
    if (!token) return;
    const sock = io(SOCKET_URL, { auth: { token }, transports: ['websocket', 'polling'] });
    socketRef.current = sock;

    sock.on('message:new', (msg) => {
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    });

    return () => {
      sock.disconnect();
      socketRef.current = null;
    };
  }, []);

  // Load history + join authorized room when conversation changes
  useEffect(() => {
    if (!activeId) return;
    setSearchParams({ conversationId: String(activeId) }, { replace: true });
    let active = true;
    api.getMessages(activeId)
      .then((list) => { if (active) setMessages(list); })
      .catch((err) => { if (active) setError(err.message); });

    if (socketRef.current) {
      socketRef.current.emit('conversation:join', activeId, (ack) => {
        if (ack && !ack.ok && active) setError(ack.error || 'Could not join chat room.');
      });
    }
    return () => { active = false; };
  }, [activeId]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !activeId) return;
    setError('');
    setDraft('');
    try {
      const saved = await api.sendMessage(activeId, text);
      setMessages((prev) => (prev.some((m) => m.id === saved.id) ? prev : [...prev, saved]));
    } catch (err) {
      setError(err.message);
      setDraft(text);
    }
  };

  if (loading) return <LoadingSpinner label="Loading conversations..." />;

  const activeConv = conversations.find((c) => c.id === activeId);

  return (
    <div className="container py-4">
      <div className="mb-3">
        <h2 className="fw-bold mb-1">Private Messages</h2>
        <p className="text-muted small mb-0">Backed by MySQL with real-time Socket.IO delivery and server-side room membership checks.</p>
      </div>
      <AlertBanner message={error} onDismiss={() => setError('')} />

      {conversations.length === 0 ? (
        <EmptyState
          title="No conversations yet"
          description="Open any reciprocal match and click Message to start a private conversation."
          actionLabel="View matches"
          actionTo="/matches"
        />
      ) : (
        <div className="row g-3">
          <div className="col-md-4">
            <div className="sb-card p-2 vstack gap-1">
              {conversations.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setActiveId(c.id)}
                  className={`btn text-start p-3 rounded-3 border ${c.id === activeId ? 'bg-light border-info' : 'border-transparent'}`}
                >
                  <div className="fw-bold small">{c.otherUser.name}</div>
                  <div className="text-muted small text-truncate">{c.lastMessage || 'No messages yet'}</div>
                </button>
              ))}
            </div>
          </div>

          <div className="col-md-8">
            <div className="sb-card">
              <h6 className="fw-bold mb-3">{activeConv ? activeConv.otherUser.name : 'Select a conversation'}</h6>
              <div className="sb-chat-window mb-3">
                {messages.map((m) => {
                  const mine = m.senderId === user.id;
                  return (
                    <div key={m.id} className={`sb-msg ${mine ? 'sb-msg-mine' : 'sb-msg-theirs'}`}>
                      <div className="small fw-semibold mb-1" style={{ opacity: mine ? 0.8 : 0.65 }}>
                        {mine ? 'You' : m.senderName} · {formatDateTime(m.createdAt, user?.timezone || 'UTC')}
                      </div>
                      <div>{m.body}</div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              <form onSubmit={handleSend} className="d-flex gap-2">
                <input
                  className="form-control"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder="Write a message..."
                  maxLength={2000}
                />
                <button type="submit" className="btn sb-btn-primary" disabled={!draft.trim() || !activeId}>
                  Send
                </button>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
