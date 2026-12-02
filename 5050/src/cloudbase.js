import { createMemoryBackend } from "./store/memory.js";
import { createCloudBaseBackend } from "./store/cloudbase.js";

const envId = (import.meta.env.VITE_CLOUDBASE_ENV || "").trim();
const accessKey = (import.meta.env.VITE_CLOUDBASE_ACCESS_KEY || "").trim();

export const backend = envId
  ? createCloudBaseBackend(envId, accessKey || undefined)
  : createMemoryBackend();

export function backendLabel() {
  if (!envId) return "本机联调（未配置云开发）";
  if (backend.mode === "cloudbase-pg") return `云开发 PG · ${envId}`;
  return `云开发 · ${envId}`;
}

export function makeRoomId() {
  return String(Math.floor(1000 + Math.random() * 9000));
}

export async function openRoom(roomId, extras = {}) {
  await backend.ensureAuth();
  const existing = await backend.getRoom(roomId);
  if (existing) return existing;
  return backend.upsertRoom({
    id: roomId,
    hostProgress: { stage: "lobby", note: "等候开场" },
    locked: false,
    activityId: "lobby",
    ...extras,
  });
}

export async function joinAsGuest({ roomId, deviceId, nickname }) {
  await backend.ensureAuth();
  const found = await backend.getParticipantByDevice(roomId, deviceId);
  if (found) {
    if (nickname && nickname !== found.nickname) {
      return backend.upsertParticipant({ ...found, nickname, online: true });
    }
    return backend.upsertParticipant({ ...found, online: true });
  }
  return backend.upsertParticipant({
    roomId,
    deviceId,
    nickname: nickname || "未命名",
    code: "",
    groupName: "",
    progress: { totalScore: 0, completed: [], current: "lobby" },
    online: true,
  });
}

export async function hostAssign(roomId, participantId, patch) {
  await backend.ensureAuth();
  const people = await backend.listParticipants(roomId);
  const target = people.find((p) => p.id === participantId);
  if (!target) throw new Error("找不到参与者");
  return backend.upsertParticipant({ ...target, ...patch });
}

export async function setHostState(roomId, hostProgress, activityId) {
  await backend.ensureAuth();
  const room = (await backend.getRoom(roomId)) || { id: roomId };
  return backend.upsertRoom({
    ...room,
    id: roomId,
    hostProgress,
    activityId: activityId || room.activityId || "lobby",
  });
}

export async function bumpProgress(roomId, participantId, progressPatch, event) {
  await backend.ensureAuth();
  const people = await backend.listParticipants(roomId);
  const target = people.find((p) => p.id === participantId);
  if (!target) throw new Error("找不到参与者");
  const progress = { ...(target.progress || {}), ...progressPatch };
  const updated = await backend.upsertParticipant({ ...target, progress });
  if (event) {
    await backend.addEvent({
      roomId,
      participantId,
      stageOrLevel: event.stageOrLevel || progress.current || "lobby",
      actionType: event.actionType || "progress",
      resultPayload: event.resultPayload || progress,
    });
  }
  return updated;
}

export function watchRoom(roomId, onChange) {
  return backend.watchRoom(roomId, onChange);
}
