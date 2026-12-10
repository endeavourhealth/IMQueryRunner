import { Server as IOServer } from "socket.io";

declare global {
  var io: IOServer;
  var migrationsReady: Promise<void> | undefined;
  interface GlobalThis {
    io: IOServer;
  }
}
