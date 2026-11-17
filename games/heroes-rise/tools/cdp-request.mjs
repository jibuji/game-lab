export function createCdpRequest(ws, timeoutMs = 300000) {
  let nextId = 0;
  let terminalError = null;
  const pending = new Map();

  const fail = (err) => {
    terminalError ??= err;
    for (const request of pending.values()) {
      clearTimeout(request.timeout);
      request.reject(err);
    }
    pending.clear();
  };

  ws.addEventListener("message", (ev) => {
    const message = JSON.parse(ev.data);
    const request = pending.get(message.id);
    if (!request) return;
    pending.delete(message.id);
    clearTimeout(request.timeout);
    if (message.error) request.reject(new Error(message.error.message ?? JSON.stringify(message.error)));
    else request.resolve(message);
  });
  ws.addEventListener("close", () => fail(new Error("CDP connection closed")));
  ws.addEventListener("error", () => fail(new Error("CDP connection error")));

  return (method, params = {}) => {
    if (terminalError) return Promise.reject(terminalError);
    return new Promise((resolve, reject) => {
      const id = ++nextId;
      const timeout = setTimeout(() => {
        pending.delete(id);
        reject(new Error(`CDP request timed out: ${method}`));
      }, timeoutMs);
      pending.set(id, { resolve, reject, timeout });
      try {
        ws.send(JSON.stringify({ id, method, params }));
      } catch (err) {
        pending.delete(id);
        clearTimeout(timeout);
        reject(err);
      }
    });
  };
}
