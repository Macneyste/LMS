import { createReadStream } from "node:fs";
import { connect } from "node:net";
import { env, features } from "../config/env";
import { logger } from "../config/logger";

export type ScanResult = "CLEAN" | "INFECTED" | "SKIPPED";

/**
 * Streams a file to clamd with the INSTREAM command. Without CLAMAV_HOST the
 * scan is skipped (recorded as SKIPPED on the file row) so uploads still work
 * in development; production deployments run the clamav container.
 */
export async function scanFile(path: string): Promise<ScanResult> {
  if (!features.clamav) return "SKIPPED";
  return new Promise<ScanResult>((resolve, reject) => {
    const socket = connect({ host: env.CLAMAV_HOST, port: env.CLAMAV_PORT });
    let reply = "";
    socket.setTimeout(60_000, () => socket.destroy(new Error("ClamAV scan timed out")));
    socket.on("error", reject);
    socket.on("data", (chunk) => (reply += chunk.toString()));
    socket.on("end", () => {
      const text = reply.replace(/\0/g, "").trim();
      if (/OK$/.test(text)) resolve("CLEAN");
      else if (/FOUND$/.test(text)) {
        logger.warn({ result: text }, "Upload rejected by antivirus");
        resolve("INFECTED");
      } else reject(new Error(`Unexpected ClamAV reply: ${text}`));
    });
    socket.on("connect", () => {
      socket.write("zINSTREAM\0");
      const file = createReadStream(path, { highWaterMark: 64 * 1024 });
      file.on("data", (data) => {
        const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
        const size = Buffer.alloc(4);
        size.writeUInt32BE(buf.length, 0);
        socket.write(size);
        socket.write(buf);
      });
      file.on("end", () => socket.write(Buffer.alloc(4)));
      file.on("error", (err) => socket.destroy(err));
    });
  });
}
