import { withTransaction } from '../config/db.js';
import { badRequest, forbidden, notFound } from '../utils/errors.js';
import { normalizePair } from '../utils/time.js';
import { findPublicUserById } from '../repositories/userRepository.js';
import {
  createConversationWithMembers,
  findConversationByPair,
  insertMessage,
  isConversationMember,
  listConversationsForUser,
  listMessages,
} from '../repositories/chatRepository.js';

export async function getOrCreateConversation(currentUserId, otherUserId) {
  if (currentUserId === otherUserId) {
    throw badRequest('You cannot start a conversation with yourself.');
  }

  const otherUser = await findPublicUserById(otherUserId);
  if (!otherUser) throw notFound('Recipient user not found.');

  const [userAId, userBId] = normalizePair(currentUserId, otherUserId);

  const conversationId = await withTransaction(async (conn) => {
    const existing = await findConversationByPair(userAId, userBId, conn);
    if (existing) return existing.id;
    return createConversationWithMembers(conn, userAId, userBId);
  });

  const conversations = await listConversationsForUser(currentUserId);
  return conversations.find((c) => c.id === conversationId) || { id: conversationId, other_user_id: otherUserId };
}

export async function getMyConversations(currentUserId) {
  const rows = await listConversationsForUser(currentUserId);
  return rows.map((c) => ({
    id: c.id,
    otherUser: {
      id: c.other_user_id,
      name: c.other_user_name,
      headline: c.other_user_headline,
    },
    lastMessage: c.last_message,
    lastMessageAt: c.last_message_at,
    updatedAt: c.updated_at,
  }));
}

export async function getConversationMessages(currentUserId, conversationId, pagination) {
  const member = await isConversationMember(conversationId, currentUserId);
  if (!member) {
    throw forbidden('You are not a member of this conversation.', 'CHAT_FORBIDDEN');
  }

  const rows = await listMessages(conversationId, pagination);
  return rows.map((m) => ({
    id: m.id,
    conversationId: m.conversation_id,
    senderId: m.sender_id,
    senderName: m.sender_name,
    body: m.body,
    createdAt: m.created_at,
  }));
}

export async function sendMessageToConversation(currentUserId, conversationId, body) {
  const member = await isConversationMember(conversationId, currentUserId);
  if (!member) {
    throw forbidden('You are not a member of this conversation.', 'CHAT_FORBIDDEN');
  }

  const m = await insertMessage({ conversationId, senderId: currentUserId, body });
  return {
    id: m.id,
    conversationId: m.conversation_id,
    senderId: m.sender_id,
    senderName: m.sender_name,
    body: m.body,
    createdAt: m.created_at,
  };
}
