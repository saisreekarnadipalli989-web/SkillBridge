import { Server } from 'socket.io';
import { env } from './config/env.js';
import { verifySocketToken } from './middleware/auth.js';
import { isConversationMember } from './repositories/chatRepository.js';
import { sendMessageToConversation } from './services/chatService.js';

/**
 * Configures Socket.IO with mandatory JWT handshake authentication and
 * server-side room membership verification against MySQL.
 */
export function attachSocketServer(httpServer) {
  const io = new Server(httpServer, {
    cors: {
      origin: env.clientOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  // Authenticate every socket connection before allowing any events
  io.use((socket, next) => {
    try {
      const token =
        socket.handshake.auth?.token ||
        (socket.handshake.headers.authorization || '').replace(/^Bearer\s+/i, '');
      const user = verifySocketToken(token);
      socket.user = user;
      return next();
    } catch (err) {
      return next(new Error(err.message || 'Authentication failed.'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('conversation:join', async (conversationId, ack) => {
      const id = Number(conversationId);
      if (!Number.isInteger(id) || id <= 0) {
        return ack?.({ ok: false, error: 'Invalid conversation ID.' });
      }
      try {
        const allowed = await isConversationMember(id, socket.user.id);
        if (!allowed) {
          return ack?.({ ok: false, error: 'Forbidden: not a member of this conversation.' });
        }
        await socket.join(`conversation:${id}`);
        return ack?.({ ok: true, conversationId: id });
      } catch {
        return ack?.({ ok: false, error: 'Failed to join conversation.' });
      }
    });

    socket.on('message:send', async ({ conversationId, body } = {}, ack) => {
      const id = Number(conversationId);
      const text = typeof body === 'string' ? body.trim() : '';
      if (!Number.isInteger(id) || id <= 0 || !text || text.length > 2000) {
        return ack?.({ ok: false, error: 'Invalid message payload.' });
      }
      try {
        // Service verifies membership AND persists to MySQL before broadcasting
        const message = await sendMessageToConversation(socket.user.id, id, text);
        io.to(`conversation:${id}`).emit('message:new', message);
        return ack?.({ ok: true, data: message });
      } catch (err) {
        return ack?.({ ok: false, error: err.message || 'Could not send message.' });
      }
    });
  });

  return io;
}
