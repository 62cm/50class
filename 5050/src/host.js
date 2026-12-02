import QRCode from "qrcode";
import { activities } from "./activities/index.js";
import {
  backendLabel,
  hostAssign,
  makeRoomId,
  openRoom,
  setHostState,
  watchRoom,
} from "./cloudbase.js";
import { backend } from "./cloudbase.js";

const roomCodeEl = document.getElementById("roomCode");
const joinUrlEl = document.getElementById("joinUrl");
const qrEl = document.getElementById("qr");
const peopleBody = document.getElementById("peopleBody");
const peopleCount = document.getElementById("peopleCount");
const eventLog = document.getElementById("eventLog");
const activitySelect = document.getElementById("activitySelect");
const stageNote = document.getElementById("stageNote");
const hostStateText = document.getElementById("hostStateText");
const backendBadge = document.getElementById("backendBadge");
const lockBtn = document.getElementById("lockBtn");

backendBadge.textContent = backendLabel();

for (const act of activities) {
  const opt = document.createElement("option");
  opt.value = act.id;
  opt.textContent = act.title;
  activitySelect.appendChild(opt);
}

let roomId = localStorage.getItem("fiftyfifty_host_room") || "";
let stopWatch = null;
let locked = false;
let latestPeople = [];

function joinUrl(id) {
  const base = (import.meta.env.VITE_PUBLIC_ORIGIN || "").trim() || location.origin;
  const path = import.meta.env.BASE_URL || "/";
  const url = new URL(path, base.endsWith("/") ? base : `${base}/`);
  url.searchParams.set("room", id);
  return url.toString();
}

async function renderQr(id) {
  const url = joinUrl(id);
  joinUrlEl.textContent = url;
  const hint = document.getElementById("joinHint");
  if (hint) hint.textContent = "用手机摄像头 / 微信扫一扫";
  qrEl.innerHTML = "";
  const canvas = document.createElement("canvas");
  await QRCode.toCanvas(canvas, url, { width: 280, margin: 1 });
  qrEl.appendChild(canvas);
}

function renderPeople(people) {
  latestPeople = people.slice().sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
  peopleCount.textContent = `${latestPeople.length} 人`;
  peopleBody.innerHTML = "";
  for (const p of latestPeople) {
    const tr = document.createElement("tr");
    const score = p.progress?.totalScore ?? 0;
    const current = p.progress?.current || "lobby";
    tr.innerHTML = `
      <td>${escapeHtml(p.nickname || "未命名")}</td>
      <td><input data-id="${p.id}" data-field="code" value="${escapeAttr(p.code || "")}" placeholder="如 A01" /></td>
      <td><input data-id="${p.id}" data-field="groupName" value="${escapeAttr(p.groupName || "")}" placeholder="分组" /></td>
      <td><span class="pill">${score} · ${escapeHtml(current)}</span></td>
      <td><button class="secondary" data-save="${p.id}" type="button">保存</button></td>
    `;
    peopleBody.appendChild(tr);
  }
}

function renderEvents(events) {
  eventLog.innerHTML = "";
  for (const e of events.slice(0, 40)) {
    const who = latestPeople.find((p) => p.id === e.participantId);
    const div = document.createElement("div");
    div.textContent = `${formatTime(e.createdAt)} · ${who?.nickname || e.participantId} · ${e.actionType} · ${e.stageOrLevel}`;
    eventLog.appendChild(div);
  }
  if (!events.length) {
    eventLog.innerHTML = `<div class="muted">还没有操作流水</div>`;
  }
}

function escapeHtml(s) {
  return String(s)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function escapeAttr(s) {
  return escapeHtml(s).replaceAll('"', "&quot;");
}

function formatTime(ts) {
  if (!ts) return "--:--:--";
  return new Date(ts).toLocaleTimeString();
}

async function bindRoom(id) {
  roomId = id;
  localStorage.setItem("fiftyfifty_host_room", id);
  roomCodeEl.textContent = id;
  await openRoom(id);
  await renderQr(id);
  stopWatch?.();
  stopWatch = watchRoom(id, ({ room, participants, events }) => {
    locked = !!room?.locked;
    lockBtn.textContent = locked ? "解锁加入" : "锁定加入";
    activitySelect.value = room?.activityId || "lobby";
    stageNote.value = room?.hostProgress?.note || "";
    hostStateText.textContent = `阶段：${room?.hostProgress?.stage || "lobby"} · 活动：${room?.activityId || "lobby"}`;
    renderPeople(participants || []);
    renderEvents(events || []);
  });
}

document.getElementById("newRoomBtn").addEventListener("click", async () => {
  await bindRoom(makeRoomId());
});

document.getElementById("copyLinkBtn").addEventListener("click", async () => {
  if (!roomId) return;
  await navigator.clipboard.writeText(joinUrl(roomId));
  joinUrlEl.textContent = `${joinUrl(roomId)}（已复制）`;
});

document.getElementById("pushStateBtn").addEventListener("click", async () => {
  if (!roomId) return;
  await setHostState(
    roomId,
    { stage: activitySelect.value, note: stageNote.value.trim() || "进行中" },
    activitySelect.value,
  );
});

lockBtn.addEventListener("click", async () => {
  if (!roomId) return;
  const room = await backend.getRoom(roomId);
  await backend.upsertRoom({ ...(room || { id: roomId }), id: roomId, locked: !locked });
});

document.getElementById("autoCodeBtn").addEventListener("click", async () => {
  const people = await backend.listParticipants(roomId);
  let n = 1;
  for (const p of people.slice().sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0))) {
    await hostAssign(roomId, p.id, { code: String(n).padStart(2, "0") });
    n += 1;
  }
});

document.getElementById("applyGroupBtn").addEventListener("click", async () => {
  const groupName = document.getElementById("bulkGroup").value.trim();
  if (!groupName) return;
  const people = await backend.listParticipants(roomId);
  for (const p of people) {
    if (!p.groupName) await hostAssign(roomId, p.id, { groupName });
  }
});

peopleBody.addEventListener("click", async (ev) => {
  const btn = ev.target.closest("[data-save]");
  if (!btn) return;
  const id = btn.getAttribute("data-save");
  const codeInput = peopleBody.querySelector(`input[data-id="${id}"][data-field="code"]`);
  const groupInput = peopleBody.querySelector(`input[data-id="${id}"][data-field="groupName"]`);
  await hostAssign(roomId, id, {
    code: codeInput.value.trim(),
    groupName: groupInput.value.trim(),
  });
});

bindRoom(roomId || makeRoomId()).catch((err) => {
  console.error(err);
  hostStateText.textContent = err?.message || "房间启动失败";
});
