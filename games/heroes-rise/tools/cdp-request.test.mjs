import assert from "node:assert/strict";
import test from "node:test";
import { createCdpRequest } from "./cdp-request.mjs";

class FakeSocket {
  listeners = new Map();
  sent = [];

  addEventListener(type, fn) {
    const fns = this.listeners.get(type) ?? [];
    fns.push(fn);
    this.listeners.set(type, fns);
  }

  send(data) {
    this.sent.push(JSON.parse(data));
  }

  emit(type, event = {}) {
    for (const fn of this.listeners.get(type) ?? []) fn(event);
  }

  reply(id, result = {}) {
    this.emit("message", { data: JSON.stringify({ id, result }) });
  }
}

test("CDP request resolves the full response", async () => {
  const ws = new FakeSocket();
  const send = createCdpRequest(ws);
  const pending = send("Page.enable", { value: 1 });
  assert.deepEqual(ws.sent, [{ id: 1, method: "Page.enable", params: { value: 1 } }]);
  ws.reply(1, { ok: true });
  assert.deepEqual(await pending, { id: 1, result: { ok: true } });
});

test("CDP request rejects protocol errors", async () => {
  const ws = new FakeSocket();
  const send = createCdpRequest(ws);
  const pending = send("Bad.method");
  ws.emit("message", { data: JSON.stringify({ id: 1, error: { message: "bad method" } }) });
  await assert.rejects(pending, /bad method/);
});

test("CDP request rejects all pending calls on close", async () => {
  const ws = new FakeSocket();
  const send = createCdpRequest(ws);
  const first = send("One");
  const second = send("Two");
  ws.emit("close");
  await assert.rejects(first, /connection closed/);
  await assert.rejects(second, /connection closed/);
});

test("CDP request rejects new calls after close immediately", async () => {
  const ws = new FakeSocket();
  const send = createCdpRequest(ws);
  ws.emit("close");
  await assert.rejects(send("After.close"), /connection closed/);
  assert.equal(ws.sent.length, 0);
});

test("CDP request times out and ignores a late reply", async () => {
  const ws = new FakeSocket();
  const send = createCdpRequest(ws, 5);
  const pending = send("Slow.method");
  await assert.rejects(pending, /timed out: Slow.method/);
  ws.reply(1, { late: true });
});
