import ws from "ws";
import pg from "pg";

const { WebSocketServer } = ws;

const LIVE_PATH = "/live/ws";
const BROADCAST_INTERVAL_MS = 5_000;
const HEARTBEAT_INTERVAL_MS = 30_000;
const SESSION_COOKIE_NAMES = [
  "__Secure-authjs.session-token",
  "authjs.session-token",
];

function parseCookies(cookieHeader) {
  const result = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(";")) {
    const index = part.indexOf("=");
    if (index === -1) continue;
    const name = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (name) {
      try {
        result[name] = decodeURIComponent(value);
      } catch {
        result[name] = value;
      }
    }
  }
  return result;
}

function getSessionToken(cookieHeader) {
  const cookies = parseCookies(cookieHeader);
  for (const name of SESSION_COOKIE_NAMES) {
    if (cookies[name]) return cookies[name];
  }
  return null;
}

function isSameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return false;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}

async function isAdminSession(pool, token, now) {
  if (!token) return false;
  const result = await pool.query(
    `SELECT 1
       FROM "Session" AS session
       INNER JOIN "User" AS app_user ON app_user."id" = session."userId"
      WHERE session."sessionToken" = $1
        AND session."expires" > $2
        AND app_user."role" = 'ADMIN'::"Role"
      LIMIT 1`,
    [token, now],
  );
  return result.rowCount > 0;
}

async function buildSnapshot(pool, now) {
  const recentCutoff = new Date(now.getTime() - 5 * 60_000);

  const [summaryResult, testsResult, attemptsResult] = await Promise.all([
    pool.query(
      `SELECT
         (SELECT COUNT(*)::int FROM "OfficialAttempt"
           WHERE "kind" = 'OFFICIAL'::"AttemptKind"
             AND "status" = 'IN_PROGRESS'::"AttemptStatus"
             AND "expiresAt" > $1) AS "officialInProgress",
         (SELECT COUNT(*)::int FROM "OfficialAttempt"
           WHERE "kind" = 'PRACTICE'::"AttemptKind"
             AND "status" = 'IN_PROGRESS'::"AttemptStatus"
             AND "expiresAt" > $1) AS "practiceInProgress",
         (SELECT COUNT(*)::int FROM "OfficialAttempt"
           WHERE "status" = 'IN_PROGRESS'::"AttemptStatus"
             AND "expiresAt" > $1
             AND "updatedAt" >= $2) AS "activeInLastFiveMinutes",
         (SELECT COUNT(*)::int FROM "Session"
           WHERE "expires" > $1) AS "activeSessions"`,
      [now, recentCutoff],
    ),
    pool.query(
      `SELECT
         test."id" AS "testId",
         test."title" AS "title",
         subject."name" AS "subjectName",
         test."status"::text AS "status",
         COUNT(attempt."id")::int AS "started",
         (COUNT(attempt."id") FILTER (
           WHERE attempt."status" = 'SUBMITTED'::"AttemptStatus"
         ))::int AS "completed",
         (COUNT(attempt."id") FILTER (
           WHERE attempt."status" = 'IN_PROGRESS'::"AttemptStatus"
             AND attempt."expiresAt" > $1
         ))::int AS "inProgressNow",
         (COUNT(attempt."id") FILTER (
           WHERE attempt."status" = 'INVALIDATED'::"AttemptStatus"
         ))::int AS "invalidated"
       FROM "Test" AS test
       INNER JOIN "Subject" AS subject ON subject."id" = test."subjectId"
       LEFT JOIN "OfficialAttempt" AS attempt
         ON attempt."testId" = test."id"
        AND attempt."kind" = 'OFFICIAL'::"AttemptKind"
       GROUP BY test."id", test."title", subject."name", test."status"
       HAVING COUNT(attempt."id") > 0
       ORDER BY "inProgressNow" DESC, "started" DESC, test."title" ASC`,
      [now],
    ),
    pool.query(
      `SELECT
         attempt."id" AS "attemptId",
         app_user."name" AS "studentName",
         app_user."email" AS "studentEmail",
         test."title" AS "testTitle",
         attempt."kind"::text AS "kind",
         attempt."startedAt" AS "startedAt",
         attempt."expiresAt" AS "expiresAt",
         attempt."updatedAt" AS "lastActivityAt"
       FROM "OfficialAttempt" AS attempt
       INNER JOIN "User" AS app_user ON app_user."id" = attempt."userId"
       INNER JOIN "Test" AS test ON test."id" = attempt."testId"
       WHERE attempt."status" = 'IN_PROGRESS'::"AttemptStatus"
         AND attempt."expiresAt" > $1
       ORDER BY attempt."expiresAt" ASC, attempt."id" ASC
       LIMIT 50`,
      [now],
    ),
  ]);

  const summary = summaryResult.rows[0] ?? {
    officialInProgress: 0,
    practiceInProgress: 0,
    activeInLastFiveMinutes: 0,
    activeSessions: 0,
  };

  return {
    type: "snapshot",
    generatedAt: now.toISOString(),
    summary: {
      ...summary,
      recentWindowMinutes: 5,
    },
    tests: testsResult.rows.map((row) => {
      const finishedOrActive = row.started - row.invalidated;
      return {
        ...row,
        completionRate:
          finishedOrActive > 0
            ? Math.round((row.completed / finishedOrActive) * 100)
            : 0,
      };
    }),
    attempts: attemptsResult.rows.map((row) => ({
      ...row,
      startedAt: new Date(row.startedAt).toISOString(),
      expiresAt: new Date(row.expiresAt).toISOString(),
      lastActivityAt: new Date(row.lastActivityAt).toISOString(),
      secondsRemaining: Math.max(
        0,
        Math.floor((new Date(row.expiresAt).getTime() - now.getTime()) / 1000),
      ),
    })),
  };
}

export function attachLiveWebSocket(httpServer, options = {}) {
  const { connectionString } = options;
  if (!connectionString) {
    console.warn("[live] DATABASE_URL is not set; live updates disabled.");
    return { close() {} };
  }

  const pool = new pg.Pool({ connectionString, max: 2 });
  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: 4 * 1024,
    perMessageDeflate: false,
  });

  const alive = new WeakSet();
  let broadcastTimer = null;
  let heartbeatTimer = null;
  let isBroadcasting = false;

  function broadcast(message) {
    const payload = JSON.stringify(message);
    for (const client of wss.clients) {
      if (client.readyState === 1 && client.isAdmin === true) {
        client.send(payload);
      }
    }
  }

  async function tick() {
    if (isBroadcasting || wss.clients.size === 0) return;
    const adminClients = [...wss.clients].filter(
      (client) => client.readyState === 1 && client.isAdmin === true,
    );
    if (adminClients.length === 0) return;

    isBroadcasting = true;
    try {
      const now = new Date();
      const snapshot = await buildSnapshot(pool, now);
      broadcast(snapshot);
    } catch (error) {
      console.error("[live] snapshot failed:", error);
    } finally {
      isBroadcasting = false;
    }
  }

  function ensureTimers() {
    if (broadcastTimer === null) {
      broadcastTimer = setInterval(tick, BROADCAST_INTERVAL_MS);
      broadcastTimer.unref?.();
    }
    if (heartbeatTimer === null) {
      heartbeatTimer = setInterval(() => {
        for (const client of wss.clients) {
          if (!alive.has(client)) {
            client.terminate();
            continue;
          }
          alive.delete(client);
          try {
            client.ping();
          } catch {
            client.terminate();
          }
        }
      }, HEARTBEAT_INTERVAL_MS);
      heartbeatTimer.unref?.();
    }
  }

  function stopTimersIfIdle() {
    if (wss.clients.size === 0) {
      if (broadcastTimer !== null) {
        clearInterval(broadcastTimer);
        broadcastTimer = null;
      }
      if (heartbeatTimer !== null) {
        clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }
    }
  }

  async function onUpgrade(request, socket, head) {
    try {
      const url = new URL(request.url || "", `http://${request.headers.host}`);
      if (url.pathname !== LIVE_PATH) {
        return;
      }

      if (!isSameOrigin(request)) {
        socket.write("HTTP/1.1 403 Forbidden\r\n\r\n");
        socket.destroy();
        return;
      }

      let allowed = false;
      try {
        const token = getSessionToken(request.headers.cookie);
        allowed = await isAdminSession(pool, token, new Date());
      } catch (error) {
        console.error("[live] auth check failed:", error);
        socket.write("HTTP/1.1 503 Service Unavailable\r\n\r\n");
        socket.destroy();
        return;
      }
      if (!allowed) {
        socket.write("HTTP/1.1 401 Unauthorized\r\n\r\n");
        socket.destroy();
        return;
      }

      wss.handleUpgrade(request, socket, head, (ws) => {
        ws.isAdmin = true;
        alive.add(ws);
        ws.on("pong", () => alive.add(ws));
        ws.on("message", () => {
          // Clients do not send commands; ignore anything they send.
        });
        ws.on("close", () => {
          alive.delete(ws);
          stopTimersIfIdle();
        });
        ws.on("error", () => {
          alive.delete(ws);
          stopTimersIfIdle();
        });
        wss.emit("connection", ws, request);
      });
    } catch (error) {
      console.error("[live] upgrade failed:", error);
      try {
        socket.destroy();
      } catch {
        // Socket already gone.
      }
    }
  }

  httpServer.on("upgrade", onUpgrade);

  wss.on("connection", (ws) => {
    ensureTimers();
    alive.add(ws);
    void tick();
  });

  return {
    close() {
      if (broadcastTimer !== null) clearInterval(broadcastTimer);
      if (heartbeatTimer !== null) clearInterval(heartbeatTimer);
      broadcastTimer = null;
      heartbeatTimer = null;
      httpServer.off("upgrade", onUpgrade);
      for (const client of wss.clients) {
        client.terminate();
      }
      wss.close();
      void pool.end().catch(() => undefined);
    },
  };
}
