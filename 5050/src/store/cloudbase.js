import cloudbase from "@cloudbase/js-sdk";

function uid(prefix = "id") {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

export function createCloudBaseBackend(envId, accessKey) {
  const initOpts = { env: envId };
  if (accessKey) initOpts.accessKey = accessKey;
  const app = cloudbase.init(initOpts);
  const auth = app.auth({ persistence: "local" });
  const db = app.database();
  let ready;

  async function ensureAuth() {
    if (!ready) {
      ready = (async () => {
        const has =
          typeof auth.hasLoginState === "function" ? auth.hasLoginState() : null;
        if (!has) await auth.signInAnonymously();
        return { ok: true };
      })();
    }
    return ready;
  }

  return {
    mode: "cloudbase",
    ensureAuth,
    async getRoom(roomId) {
      await ensureAuth();
      const res = await db.collection("rooms").doc(roomId).get();
      const doc = res.data?.[0] || res.data;
      return Array.isArray(doc) ? doc[0] || null : doc || null;
    },
    async upsertRoom(room) {
      await ensureAuth();
      const payload = { ...room, updatedAt: Date.now() };
      try {
        await db.collection("rooms").doc(room.id).update(payload);
      } catch {
        await db.collection("rooms").doc(room.id).set(payload);
      }
      return payload;
    },
    async listParticipants(roomId) {
      await ensureAuth();
      const res = await db.collection("participants").where({ roomId }).get();
      return res.data || [];
    },
    async getParticipantByDevice(roomId, deviceId) {
      await ensureAuth();
      const res = await db
        .collection("participants")
        .where({ roomId, deviceId })
        .limit(1)
        .get();
      return res.data?.[0] || null;
    },
    async upsertParticipant(participant) {
      await ensureAuth();
      const id = participant.id || uid("p");
      const payload = { ...participant, id, updatedAt: Date.now() };
      try {
        await db.collection("participants").doc(id).update(payload);
      } catch {
        await db.collection("participants").doc(id).set(payload);
      }
      return payload;
    },
    async addEvent(event) {
      await ensureAuth();
      const id = event.id || uid("e");
      const payload = { ...event, id, createdAt: Date.now() };
      await db.collection("event_logs").doc(id).set(payload);
      return payload;
    },
    async listEvents(roomId, limit = 100) {
      await ensureAuth();
      const res = await db
        .collection("event_logs")
        .where({ roomId })
        .orderBy("createdAt", "desc")
        .limit(limit)
        .get();
      return res.data || [];
    },
    watchRoom(roomId, onChange) {
      let closed = false;
      const watchers = [];
      const state = { room: null, participants: [], events: [] };

      const push = () => {
        if (!closed) onChange({ ...state });
      };

      ensureAuth().then(async () => {
        if (closed) return;
        const roomWatch = db
          .collection("rooms")
          .doc(roomId)
          .watch({
            onChange(snap) {
              state.room = snap.docs?.[0] || null;
              push();
            },
            onError(err) {
              console.error("[rooms watch]", err);
            },
          });
        const peopleWatch = db
          .collection("participants")
          .where({ roomId })
          .watch({
            onChange(snap) {
              state.participants = snap.docs || [];
              push();
            },
            onError(err) {
              console.error("[participants watch]", err);
            },
          });
        const eventWatch = db
          .collection("event_logs")
          .where({ roomId })
          .watch({
            onChange(snap) {
              state.events = (snap.docs || [])
                .slice()
                .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
                .slice(0, 100);
              push();
            },
            onError(err) {
              console.error("[events watch]", err);
            },
          });
        watchers.push(roomWatch, peopleWatch, eventWatch);
      });

      return () => {
        closed = true;
        for (const w of watchers) {
          try {
            w.close?.();
          } catch {
            /* ignore */
          }
        }
      };
    },
  };
}
