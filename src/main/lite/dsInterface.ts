// Copyright (c) 2021-2026 Littleton Robotics
// http://github.com/Mechanical-Advantage
//
// Use of this source code is governed by a BSD
// license that can be found in the LICENSE file
// at the root directory of this project.

const IP_ENDPOINT = "/ip";
const IPWS_ENDPOINT = "/ipws";
const RECONNECT_DELAY_MS = 2000;

function parseForceEnglish(data: unknown): boolean {
  if (typeof data === "object" && data !== null && "forceEnglish" in data) {
    return (data as { forceEnglish?: unknown }).forceEnglish === true;
  }
  return false;
}

/**
 * Fetches the current `forceEnglish` preference from the Driver Station HTTP endpoint (`/ip`).
 * Returns `false` if the endpoint is unreachable, times out, or omits `forceEnglish`.
 */
export async function fetchDsForceEnglish(timeoutMs = 500): Promise<boolean> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(IP_ENDPOINT, { signal: controller.signal, cache: "no-store" });
    if (!response.ok) return false;
    const data = await response.json();
    return parseForceEnglish(data);
  } catch {
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Watches the Driver Station WebSocket endpoint (`/ipws`) for `forceEnglish` updates.
 * Automatically reconnects if the connection closes.
 */
export function watchDsForceEnglish(onUpdate: (forceEnglish: boolean) => void, onReconnect?: () => void): void {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  const url = `${protocol}//${window.location.host}${IPWS_ENDPOINT}`;
  let hasConnectedBefore = false;

  const connect = () => {
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      window.setTimeout(connect, RECONNECT_DELAY_MS);
      return;
    }

    ws.addEventListener("open", () => {
      if (hasConnectedBefore) {
        onReconnect?.();
      }
      hasConnectedBefore = true;
    });

    ws.addEventListener("message", (event) => {
      if (typeof event.data !== "string") return;
      try {
        const data = JSON.parse(event.data.trim());
        onUpdate(parseForceEnglish(data));
      } catch {
        // Ignore malformed payloads
      }
    });

    ws.addEventListener("close", () => {
      window.setTimeout(connect, RECONNECT_DELAY_MS);
    });

    ws.addEventListener("error", () => {
      ws.close();
    });
  };

  connect();
}
