import assert from "node:assert/strict";
import test from "node:test";
import { openLocalGame } from "../tests/browser/open-local-game.mjs";

const url = "http://127.0.0.1:63067/";
const failure = new Error("page.goto: net::ERR_NO_BUFFER_SPACE at " + url);

test("local startup recovers from temporary socket pressure with the original wait options", async () => {
  let calls = 0;
  const delays = [];
  const options = { waitUntil: "networkidle", timeout: 60000 };
  const page = { async goto(target, opts) {
    assert.equal(target, url);
    assert.equal(opts, options);
    if (!calls++) throw failure;
    return "response";
  } };
  assert.equal(await openLocalGame(page, url, options, ms => delays.push(ms)), "response");
  assert.deepEqual(delays, [2000]);
  assert.equal(calls, 2);
});

test("persistent buffer pressure fails and other failures never retry", async () => {
  for (const [target, error, count] of [
    [url, failure, 3],
    [url, new Error("page.goto: Timeout 60000ms exceeded"), 1],
    [url, new Error("page.goto: net::ERR_CONNECTION_REFUSED at " + url), 1],
    ["https://example.org/", failure, 1],
  ]) {
    let calls = 0;
    const page = { async goto() { calls++; throw error; } };
    await assert.rejects(openLocalGame(page, target, {}, () => {}), e => e === error);
    assert.equal(calls, count);
  }
});
