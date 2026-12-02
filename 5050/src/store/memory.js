/** 同浏览器多标签联调用：BroadcastChannel + localStorage */
const CHANNEL = "fiftyfifty_room";
const STORE_KEY = "fiftyfifty_store_v1";

function blankStore() {
  return { rooms: {}, participants: {}, event_logs: [] };
}

function read() {
  try {
    return JSON.parse(localStorage.getItem(STORE_KEY) || "null") || blankStore();
  } catch {
    return blankStore();
  }
}

function write(store) {
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
  try {
    new BroadcastChannel(CHANNEL).postMessage({ type: "sync", at: Date.now() });
  } catch {
    /* ignore */
  }
}

function uid(prefix = "id") {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

export function createMemoryBackend() {
  const listeners = new Set();
  let channel;
  try {
    channel = new BroadcastChannel(CHANNEL);
    channel.onmessage = () => {
      for (const fn of listeners) fn(read());
    };
  } catch {
    channel = null;
  }

  function notify() {
    const snapshot = read();
    for (const fn of listeners) fn(snapshot);
  }

  return {
    mode: "memory",
    async ensureAuth() {
      return { ok: true };
    },
    async getRoom(roomId) {
      return read().rooms[roomId] || null;
    },
    async upsertRoom(room) {
      const store = read();
      store.rooms[room.id] = { ...store.rooms[room.id], ...room, updatedAt: Date.now() };
      write(store);
      notify();
      return store.rooms[room.id];
    },
    async listParticipants(roomId) {
      return Object.values(read().participants).filter((p) => p.roomId === roomId);
    },
    async getParticipantByDevice(roomId, deviceId) {
      return (
        Object.values(read().participants).find(
          (p) => p.roomId === roomId && p.deviceId === deviceId,
        ) || null
      );
    },
    async upsertParticipant(participant) {
      const store = read();
      const id = participant.id || uid("p");
      store.participants[id] = {
        ...store.participants[id],
        ...participant,
        id,
        updatedAt: Date.now(),
      };
      write(store);
      notify();
      return store.participants[id];
    },
    async addEvent(event) {
      const store = read();
      const row = {
        id: event.id || uid("e"),
        ...event,
        createdAt: Date.now(),
      };
      store.event_logs.unshift(row);
      store.event_logs = store.event_logs.slice(0, 2000);
      write(store);
      notify();
      return row;
    },
    async listEvents(roomId, limit = 100) {
      return read()
        .event_logs.filter((e) => e.roomId === roomId)
        .slice(0, limit);
    },
    watchRoom(roomId, onChange) {
      const handler = (store) => {
        onChange({
          room: store.rooms[roomId] || null,
          participants: Object.values(store.participants).filter((p) => p.roomId === roomId),
          events: store.event_logs.filter((e) => e.roomId === roomId).slice(0, 100),
        });
      };
      listeners.add(handler);
      handler(read());
      return () => listeners.delete(handler);
    },
  };
}
