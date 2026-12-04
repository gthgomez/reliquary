const LOCK_NAME = "reliquary-save-writer";

export type SaveSessionResult = "granted" | "denied" | "unsupported";

export interface SaveSession {
  release: () => void;
}

/**
 * One active writer per origin when Web Locks are available.
 * Grant write access only when the lock is held. Refused requests stay read-only.
 */
export function acquireSaveSession(): Promise<{ result: SaveSessionResult; session: SaveSession | null }> {
  return new Promise((resolve) => {
    const deny = () => resolve({ result: "denied", session: null });
    try {
      const locks = navigator.locks;
      if (!locks?.request) {
        resolve({ result: "unsupported", session: { release: () => {} } });
        return;
      }
      void locks.request(LOCK_NAME, { ifAvailable: true }, (lock) => {
        if (!lock) {
          deny();
          return;
        }
        return new Promise<void>((release) => {
          resolve({ result: "granted", session: { release } });
        });
      }).catch(deny);
    } catch {
      deny();
    }
  });
}
