import cloudbase from "@cloudbase/js-sdk";

function uid(prefix = "id") {
  return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
}

function mapRoom(row) {
  if (!row) return null;
  return {
    id: row.id,
    hostProgress: row.host_progress || { stage: "lobby", note: "" },
    locked: !!row.locked,
    activityId: row.activity_id || "lobby",
    updatedAt: Number(row.updated_at || 0),
  };
}

function mapParticipant(row) {
  if (!row) return null;
  return {
    id: row.id,
    roomId: row.room_id,
    deviceId: row.device_id,
    nickname: row.nickname || "",
    code: row.code || "",
    groupName: row.group_name || "",
    progress: row.progress || { totalScore: 0, completed: [], current: "lobby" },
    online: row.online !== false,
    updatedAt: Number(row.updated_at || 0),
  };
}

function mapEvent(row) {
  if (!row) return null;
  return {
    id: row.id,
    roomId: row.room_id,
    participantId: row.participant_id,
    stageOrLevel: row.stage_or_level || "",
    actionType: row.action_type || "",
    resultPayload: row.result_payload || {},
    createdAt: Number(row.created_at || 0),
  };
}

function throwIf(error, label) {
  if (!error) return;
  const message = error.message || error.msg || String(error);
  throw new Error(`${label}: ${message}`);
}

export function createCloudBaseBackend(envId, accessKey) {
  const initOpts = { env: envId };
  if (accessKey) initOpts.accessKey = accessKey;
  const app = cloudbase.init(initOpts);
  const auth = typeof app.auth === "function" ? app.auth({ persistence: "local" }) : app.auth;
  let ready;

  function db() {
    if (typeof app.rdb !== "function") {
      throw new Error("当前 @cloudbase/js-sdk 不支持 app.rdb()，请升级到 3.x");
    }
    return app.rdb();
  }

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
    mode: "cloudbase-pg",
    ensureAuth,
    async getRoom(roomId) {
      await ensureAuth();
      const { data, error } = await db().from("rooms").select("*").eq("id", roomId).maybeSingle();
      throwIf(error, "getRoom");
      return mapRoom(data);
    },
    async upsertRoom(room) {
      await ensureAuth();
      const payload = {
        id: room.id,
        host_progress: room.hostProgress || { stage: "lobby", note: "等候开场" },
        locked: !!room.locked,
        activity_id: room.activityId || "lobby",
        updated_at: Date.now(),
      };
      const { data, error } = await db().from("rooms").upsert(payload).select("*").single();
      throwIf(error, "upsertRoom");
      return mapRoom(data);
    },
    async listParticipants(roomId) {
      await ensureAuth();
      const { data, error } = await db()
        .from("participants")
        .select("*")
        .eq("room_id", roomId)
        .order("updated_at", { ascending: true });
      throwIf(error, "listParticipants");
      return (data || []).map(mapParticipant);
    },
    async getParticipantByDevice(roomId, deviceId) {
      await ensureAuth();
      const { data, error } = await db()
        .from("participants")
        .select("*")
        .eq("room_id", roomId)
        .eq("device_id", deviceId)
        .maybeSingle();
      throwIf(error, "getParticipantByDevice");
      return mapParticipant(data);
    },
    async upsertParticipant(participant) {
      await ensureAuth();
      const id = participant.id || uid("p");
      const payload = {
        id,
        room_id: participant.roomId,
        device_id: participant.deviceId,
        nickname: participant.nickname || "未命名",
        code: participant.code || "",
        group_name: participant.groupName || "",
        progress: participant.progress || { totalScore: 0, completed: [], current: "lobby" },
        online: participant.online !== false,
        updated_at: Date.now(),
      };
      const { data, error } = await db().from("participants").upsert(payload).select("*").single();
      throwIf(error, "upsertParticipant");
      return mapParticipant(data);
    },
    async addEvent(event) {
      await ensureAuth();
      const id = event.id || uid("e");
      const payload = {
        id,
        room_id: event.roomId,
        participant_id: event.participantId || null,
        stage_or_level: event.stageOrLevel || "lobby",
        action_type: event.actionType || "progress",
        result_payload: event.resultPayload || {},
        created_at: Date.now(),
      };
      const { data, error } = await db().from("event_logs").insert(payload).select("*").single();
      throwIf(error, "addEvent");
      return mapEvent(data);
    },
    async listEvents(roomId, limit = 100) {
      await ensureAuth();
      const { data, error } = await db()
        .from("event_logs")
        .select("*")
        .eq("room_id", roomId)
        .order("created_at", { ascending: false })
        .limit(limit);
      throwIf(error, "listEvents");
      return (data || []).map(mapEvent);
    },
    watchRoom(roomId, onChange) {
      // 共享 PG 实例不开 Realtime，用短轮询代替文档库 watch
      let closed = false;
      let timer = null;
      const api = this;

      const tick = async () => {
        if (closed) return;
        try {
          const [room, participants, events] = await Promise.all([
            api.getRoom(roomId),
            api.listParticipants(roomId),
            api.listEvents(roomId, 100),
          ]);
          if (!closed) onChange({ room, participants, events });
        } catch (err) {
          console.error("[watchRoom poll]", err);
        } finally {
          if (!closed) timer = setTimeout(tick, 1200);
        }
      };

      tick();
      return () => {
        closed = true;
        if (timer) clearTimeout(timer);
      };
    },
  };
}
