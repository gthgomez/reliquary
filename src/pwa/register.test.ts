import assert from "node:assert/strict";
import { test } from "node:test";
import { getPwaStatus, registerReliquaryServiceWorker, subscribePwaStatus } from "./register.ts";

test("offline installation distinguishes interruption, a stalled worker and a slow verified download", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout", "setInterval"] });
  const worker = Object.assign(new EventTarget(), { state: "installing" });
  const registration = Object.assign(new EventTarget(), { installing: worker, update: async () => {} });
  let verified = false;
  const controller = {
    postMessage({ type }: { type: string }, [port]: MessagePort[]) {
      assert.equal(type, "RELIQUARY_VERIFY_OFFLINE");
      assert.notEqual(getPwaStatus(), "ready");
      verified = true;
      port!.postMessage(true);
      port!.close();
    },
  };
  const sw = Object.assign(new EventTarget(), {
    controller: null as typeof controller | null,
    register: async () => registration,
  });
  const browser = new EventTarget();
  const network = { serviceWorker: sw, onLine: true };
  for (const [key, value] of Object.entries({
    window: browser, navigator: network, document: Object.assign(new EventTarget(), { querySelectorAll: () => [] }),
  })) {
    const saved = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (saved) Object.defineProperty(globalThis, key, saved);
      else Reflect.deleteProperty(globalThis, key);
    });
  }
  const flush = () => new Promise<void>((resolve) => setImmediate(resolve));
  const statuses: string[] = [];
  t.after(subscribePwaStatus((value) => { statuses.push(value); }));
  const interrupted = registerReliquaryServiceWorker();
  await flush();
  network.onLine = false;
  browser.dispatchEvent(new Event("offline"));
  await interrupted;
  await flush();
  assert.equal(getPwaStatus(), "unavailable");

  network.onLine = true;
  const failed = registerReliquaryServiceWorker();
  await flush();
  worker.state = "redundant";
  worker.dispatchEvent(new Event("statechange"));
  await failed;
  assert.equal(getPwaStatus(), "failed");

  registration.installing = Object.assign(new EventTarget(), { state: "installing" });
  const stalled = registerReliquaryServiceWorker();
  await flush();
  t.mock.timers.tick(45_000);
  await flush();
  assert.equal(getPwaStatus(), "downloading");
  t.mock.timers.tick(45_000);
  await stalled;
  assert.equal(getPwaStatus(), "failed");
  assert.ok(!statuses.includes("ready"));

  statuses.length = 0;
  const retried = registerReliquaryServiceWorker();
  await flush();
  t.mock.timers.tick(45_000);
  t.mock.timers.tick(6_000);
  await flush();
  assert.equal(getPwaStatus(), "downloading");
  assert.equal(verified, false);
  sw.controller = controller;
  sw.dispatchEvent(new Event("controllerchange"));
  await retried;
  assert.equal(verified, true);
  assert.deepEqual(statuses, ["downloading", "ready"]);
});
