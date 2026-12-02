import {
  backendLabel,
  bumpProgress,
  joinAsGuest,
  openRoom,
  watchRoom,
} from "./cloudbase.js";
import { getDeviceId } from "./device.js";
import { backend } from "./cloudbase.js";

const backendBadge = document.getElementById("backendBadge");
const loginPanel = document.getElementById("loginPanel");
const roomPanel = document.getElementById("roomPanel");
const roomInput = document.getElementById("roomInput");
const nickInput = document.getElementById("nickInput");
const loginHint = document.getElementById("loginHint");
const assignPill = document.getElementById("assignPill");

backendBadge.textContent = backendLabel();

const params = new URLSearchParams(location.search);
const presetRoom = params.get("room") || localStorage.getItem("fiftyfifty_last_room") || "";
if (presetRoom) roomInput.value = presetRoom;

let roomId = "";
let me = null;
let stopWatch = null;
const deviceId = getDeviceId();

function showRoom() {
  loginPanel.hidden = true;
  roomPanel.hidden = false;
}

function renderMe(participant, room) {
  me = participant;
  document.getElementById("roomLabel").textContent = roomId;
  document.getElementById("hello").textContent = `你好，${participant.nickname}`;
  document.getElementById("codeText").textContent = participant.code || "待主持分配";
  document.getElementById("groupText").textContent = participant.groupName || "待主持分配";
  const progress = participant.progress || {};
  document.getElementById("progressText").textContent =
    `${progress.totalScore ?? 0} 分 · ${progress.current || "lobby"}`;
  document.getElementById("stageText").textContent =
    `${room?.hostProgress?.note || room?.hostProgress?.stage || "等候"}`;
  const assigned = !!(participant.code || participant.groupName);
  assignPill.textContent = assigned ? "已入座" : "等候分配";
  assignPill.className = assigned ? "pill ok" : "pill empty";
}

async function enter(room, nickname) {
  roomId = room;
  localStorage.setItem("fiftyfifty_last_room", roomId);
  const opened = await openRoom(roomId);
  if (opened?.locked) {
    const existing = await backend.getParticipantByDevice(roomId, deviceId);
    if (!existing) {
      loginHint.textContent = "房间已锁定加入，只有断线重进的原成员可以回来。";
      return;
    }
  }
  me = await joinAsGuest({ roomId, deviceId, nickname });
  showRoom();
  stopWatch?.();
  stopWatch = watchRoom(roomId, ({ room: liveRoom, participants }) => {
    const mine = (participants || []).find((p) => p.deviceId === deviceId);
    if (mine) renderMe(mine, liveRoom);
  });
}

document.getElementById("joinBtn").addEventListener("click", async () => {
  const room = roomInput.value.trim();
  const nickname = nickInput.value.trim();
  if (!/^\d{4,8}$/.test(room)) {
    loginHint.textContent = "请输入 4–8 位数字房间号。";
    return;
  }
  if (!nickname) {
    loginHint.textContent = "请填写昵称。";
    return;
  }
  loginHint.textContent = "进入中…";
  try {
    await enter(room, nickname);
    loginHint.textContent = "";
  } catch (err) {
    loginHint.textContent = err?.message || "进入失败";
  }
});

document.getElementById("pingBtn").addEventListener("click", async () => {
  if (!me) return;
  await bumpProgress(
    roomId,
    me.id,
    {
      ...(me.progress || {}),
      totalScore: (me.progress?.totalScore || 0) + 0,
      current: me.progress?.current || "lobby",
      lastPingAt: Date.now(),
    },
    {
      stageOrLevel: "lobby",
      actionType: "heartbeat",
      resultPayload: { deviceId },
    },
  );
});

document.getElementById("leaveBtn").addEventListener("click", () => {
  stopWatch?.();
  roomPanel.hidden = true;
  loginPanel.hidden = false;
});

(async () => {
  if (!presetRoom) return;
  const existing = await backend.getParticipantByDevice(presetRoom, deviceId);
  if (existing) {
    nickInput.value = existing.nickname || "";
    loginHint.textContent = "检测到本机曾进过这个房间，点进入可恢复进度。";
  }
})();
