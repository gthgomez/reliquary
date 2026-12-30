import { setTimeout as wait } from "node:timers/promises";

/** Retry only a failed first connection to the local fixture. Never replay
 * player actions or retry an assertion, an HTTP response or a timeout. */
export async function openLocalGame(page, baseUrl, options, pause = wait) {
  const local = new URL(baseUrl).hostname === "127.0.0.1";
  for (const delay of [2000, 8000, 0]) {
    try {
      return await page.goto(baseUrl, options);
    } catch (error) {
      if (!(error instanceof Error) || !local || !delay || !/^page\.goto: net::ERR_NO_BUFFER_SPACE at http:\/\/127\.0\.0\.1:/.test(error.message)) {
        throw error;
      }
      console.warn(`[browser] loopback buffer unavailable, retrying initial navigation in ${delay}ms`);
      await pause(delay);
    }
  }
}
