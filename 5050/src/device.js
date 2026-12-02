const DEVICE_KEY = "fiftyfifty_device_id";

export function getDeviceId() {
  let id = localStorage.getItem(DEVICE_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(DEVICE_KEY, id);
  }
  return id;
}

export function clearDeviceId() {
  localStorage.removeItem(DEVICE_KEY);
}
