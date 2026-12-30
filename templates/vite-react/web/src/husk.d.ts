export interface HuskInvokeOptions {
  /** Rejects the IPC promise if Pace does not reply within this duration (in ms). */
  timeoutMs?: number;
}

export type HuskUnsubscribe = () => void;

export interface HuskBridge {
  /**
   * Invokes a bound Pace IPC handler by name.
   * Passing 2+ arguments via a `window.<name>(a, b)` shim sends them as a JSON array.
   */
  invoke<T = unknown>(
    method: string,
    params?: unknown,
    options?: HuskInvokeOptions,
  ): Promise<T>;

  /** Subscribes to an event emitted from Pace via `emit` / `emitJson`. */
  on<T = unknown>(event: string, listener: (payload: T) => void): HuskUnsubscribe;

  /** Subscribes to an event emitted from Pace and automatically unsubscribes after the first call. */
  once<T = unknown>(event: string, listener: (payload: T) => void): HuskUnsubscribe;

  /** Removes a previously registered event listener. */
  off<T = unknown>(event: string, listener: (payload: T) => void): void;
}

declare global {
  interface Window {
    /** Native Husk IPC & event bridge injected into the top-level frame. */
    husk?: HuskBridge;
    /** Optional global default timeout (in ms) for `window.husk.invoke(...)`. */
    __huskIpcTimeoutMs?: number;
    /** Example bound handler registered in `src/main.pace`. */
    greet?: (name: string) => Promise<string>;
  }
}

export {};
