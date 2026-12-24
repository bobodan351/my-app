import { createServer } from "node:http";
import next from "next";
import nextEnv from "@next/env";
import { attachLiveWebSocket } from "./server/ws-live.mjs";

const { loadEnvConfig } = nextEnv;

const dev = process.env.NODE_ENV !== "production";
loadEnvConfig(process.cwd(), dev);

const port = Number.parseInt(process.env.PORT || "3000", 10);
const host = process.env.HOST;

let handle = null;
const server = createServer((req, res) => {
  if (!handle) {
    res.statusCode = 503;
    res.end("Server is starting…");
    return;
  }
  handle(req, res);
});

const app = next({ dev, port, httpServer: server });

const liveSocket = attachLiveWebSocket(server, {
  connectionString: process.env.DATABASE_URL,
});

function shutdown(signal) {
  console.log(`\nReceived ${signal}, shutting down…`);
  liveSocket.close();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

app
  .prepare()
  .then(() => {
    handle = app.getRequestHandler();
    const onListening = () => {
      console.log(
        `> Server listening at http://${host || "localhost"}:${port} as ${
          dev ? "development" : process.env.NODE_ENV
        }`,
      );
    };
    if (host) {
      server.listen(port, host, onListening);
    } else {
      server.listen(port, onListening);
    }
  })
  .catch((error) => {
    console.error("Failed to start server:", error);
    process.exit(1);
  });
