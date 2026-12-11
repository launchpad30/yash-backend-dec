import { WebSocketServer, WebSocket } from 'ws';
import { resolveUserFromToken } from '../middleware/auth.js';

let wss = null;
let heartbeatInterval = null;

// Map normalized user key (id:..., email:..., name:...) -> Set<WebSocket>
const userSockets = new Map();

function normalizeKey(prefix, value) {
  if (value === null || value === undefined) return null;
  const str = String(value).trim().toLowerCase();
  if (!str) return null;
  return `${prefix}:${str}`;
}

export function getKeysForUser(user) {
  if (!user) return [];
  const keys = new Set();
  const idKey = normalizeKey('id', user.id ?? user._id ?? user.user_id);
  const emailKey = normalizeKey('email', user.email);
  const nameKey = normalizeKey('name', user.name ?? user.fullName);
  if (idKey) keys.add(idKey);
  if (emailKey) keys.add(emailKey);
  if (nameKey) keys.add(nameKey);
  return Array.from(keys);
}

function registerSocket(ws, user) {
  const keys = getKeysForUser(user);
  ws._user = user;
  ws._userKeys = keys;
  ws.isAlive = true;

  for (const key of keys) {
    if (!userSockets.has(key)) {
      userSockets.set(key, new Set());
    }
    userSockets.get(key).add(ws);
  }
}

function unregisterSocket(ws) {
  const keys = ws._userKeys || [];
  for (const key of keys) {
    const set = userSockets.get(key);
    if (set) {
      set.delete(ws);
      if (set.size === 0) {
        userSockets.delete(key);
      }
    }
  }
}

function extractTokenFromRequest(req) {
  try {
    const url = new URL(req.url || '/', 'http://localhost');
    const queryToken = url.searchParams.get('token');
    if (queryToken) return queryToken;
  } catch {
    // Ignore malformed URL
  }

  const authHeader = req.headers?.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  return null;
}

export function initWebSocketServer(httpServer) {
  if (wss) return wss;

  wss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', async (req, socket, head) => {
    let pathname = '/';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      socket.write('HTTP/1.1 400 Bad Request\r\n\r\n');
      socket.destroy();
      return;
    }

    if (pathname !== '/ws') {
      socket.write('HTTP/1.1 404 Not Found\r\n\r\n');
      socket.destroy();
      return;
    }

    try {
      const token = extractTokenFromRequest(req);
      const user = await resolveUserFromToken(token);
      if (!user) {
        socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
        socket.destroy();
        return;
      }

      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, user);
      });
    } catch (err) {
      console.error('[WS] Upgrade auth error:', err?.message || err);
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
    }
  });

  wss.on('connection', (ws, _req, user) => {
    registerSocket(ws, user);

    // Confirm connection to client
    try {
      ws.send(
        JSON.stringify({
          type: 'connected',
          userId: user.id ?? null,
          timestamp: new Date().toISOString(),
        })
      );
    } catch {
      // Ignore send error
    }

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg?.type === 'ping') {
          ws.isAlive = true;
          ws.send(JSON.stringify({ type: 'pong', timestamp: new Date().toISOString() }));
        }
      } catch {
        // Ignore non-JSON frames
      }
    });

    ws.on('close', () => {
      unregisterSocket(ws);
    });

    ws.on('error', () => {
      unregisterSocket(ws);
    });
  });

  // 30s heartbeat to prune dead mobile sockets behind proxies/NAT
  heartbeatInterval = setInterval(() => {
    if (!wss) return;
    for (const client of wss.clients) {
      if (client.isAlive === false) {
        unregisterSocket(client);
        client.terminate();
        continue;
      }
      client.isAlive = false;
      try {
        client.ping();
      } catch {
        // Ignore ping errors
      }
    }
  }, 30000);

  if (typeof heartbeatInterval.unref === 'function') {
    heartbeatInterval.unref();
  }

  wss.on('close', () => {
    if (heartbeatInterval) {
      clearInterval(heartbeatInterval);
      heartbeatInterval = null;
    }
  });

  return wss;
}

export function closeWebSocketServer() {
  if (heartbeatInterval) {
    clearInterval(heartbeatInterval);
    heartbeatInterval = null;
  }
  if (wss) {
    for (const client of wss.clients) {
      unregisterSocket(client);
      try {
        client.terminate();
      } catch {
        // Ignore
      }
    }
    wss.close();
    wss = null;
  }
  userSockets.clear();
}

function collectConversationKeys(conv, extraUsers = []) {
  const keys = new Set();

  const addId = (val) => {
    const k = normalizeKey('id', val);
    if (k) keys.add(k);
  };
  const addEmail = (val) => {
    const k = normalizeKey('email', val);
    if (k) keys.add(k);
  };
  const addName = (val) => {
    const k = normalizeKey('name', val);
    if (k) keys.add(k);
  };

  if (conv && typeof conv === 'object') {
    addId(conv.senderId);
    addId(conv.recipientId);
    addId(conv.partnerId);
    addId(conv.userId);
    addId(conv.user_id);
    addId(conv.requestedById);
    addId(conv.requestedToId);

    addEmail(conv.senderEmail);
    addEmail(conv.recipientEmail);
    addEmail(conv.partnerEmail);
    addEmail(conv.requestedByEmail);
    addEmail(conv.requestedToEmail);

    // Include names when id/email might not exist on legacy records
    addName(conv.senderName);
    addName(conv.recipientName);
    addName(conv.partnerName);
    addName(conv.requestedByName);
    addName(conv.requestedToName);

    if (Array.isArray(conv.participantIds)) {
      conv.participantIds.forEach(addId);
    }
    if (Array.isArray(conv.participantEmails)) {
      conv.participantEmails.forEach(addEmail);
    }
    if (Array.isArray(conv.participantNames)) {
      conv.participantNames.forEach(addName);
    }
    if (Array.isArray(conv.participants)) {
      for (const p of conv.participants) {
        if (typeof p === 'string') {
          if (p.includes('@')) addEmail(p);
          else {
            addId(p);
            addName(p);
          }
        } else if (p && typeof p === 'object') {
          addId(p.id ?? p._id ?? p.user_id);
          addEmail(p.email);
          addName(p.name ?? p.fullName);
        }
      }
    }
  }

  for (const u of extraUsers) {
    if (!u) continue;
    for (const k of getKeysForUser(u)) {
      keys.add(k);
    }
  }

  return Array.from(keys);
}

/**
 * Push a real-time event to all connected WebSocket sessions belonging to
 * participants of a conversation.
 */
export function notifyConversationParticipants(conv, eventType, payload, extraUsers = []) {
  if (!wss) return 0;

  const targetKeys = collectConversationKeys(conv, extraUsers);
  const targetSockets = new Set();

  for (const key of targetKeys) {
    const set = userSockets.get(key);
    if (!set) continue;
    for (const ws of set) {
      if (ws.readyState === WebSocket.OPEN) {
        targetSockets.add(ws);
      }
    }
  }

  if (targetSockets.size === 0) return 0;

  const serialized = JSON.stringify({
    type: eventType,
    ...payload,
  });

  let delivered = 0;
  for (const ws of targetSockets) {
    try {
      ws.send(serialized);
      delivered += 1;
    } catch {
      // Ignore closed/broken socket write
    }
  }
  return delivered;
}
