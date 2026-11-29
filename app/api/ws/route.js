import net from 'node:net';
import { upgradeWebSocket } from '@vercel/functions';
import {
  parseVlessHeader,
  uuidStringToBytes,
  buildResponseHeader,
} from '../../../lib/vless.js';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

function toBuffer(data) {
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof ArrayBuffer) return Buffer.from(data);
  if (ArrayBuffer.isView(data)) {
    return Buffer.from(data.buffer, data.byteOffset, data.byteLength);
  }
  if (typeof data === 'string') return Buffer.from(data, 'utf8');
  return Buffer.from(data);
}

export async function GET() {
  return upgradeWebSocket(
    (ws) => {
      let tcp = null;
      let headerParsed = false;
      let pending = Buffer.alloc(0);
      let closed = false;
      let responseHeaderSent = false;

      const cleanup = () => {
        if (closed) return;
        closed = true;
        try {
          if (tcp) tcp.destroy();
        } catch {}
        tcp = null;
      };

      const closeWs = () => {
        cleanup();
        try {
          ws.close();
        } catch {}
      };

      ws.on('message', (data) => {
        if (closed) return;
        let chunk;
        try {
          chunk = toBuffer(data);
        } catch {
          closeWs();
          return;
        }

        // First frame(s): VLESS header + optional first payload.
        if (!headerParsed) {
          pending = Buffer.concat([pending, chunk]);
          if (pending.length > 8192) {
            closeWs();
            return;
          }

          let parsed;
          try {
            parsed = parseVlessHeader(pending);
          } catch {
            closeWs();
            return;
          }
          if (!parsed) return; // need more bytes

          const expected = (process.env.VLESS_UUID || '').trim();
          if (!expected) {
            closeWs();
            return;
          }

          let expectedBytes;
          try {
            expectedBytes = uuidStringToBytes(expected);
          } catch {
            closeWs();
            return;
          }
          if (!parsed.uuid.equals(expectedBytes)) {
            closeWs();
            return;
          }
          if (parsed.command !== 1) {
            // This clean build only relays TCP.
            closeWs();
            return;
          }

          headerParsed = true;
          const firstPayload = Buffer.from(parsed.payload);
          pending = Buffer.alloc(0);

          tcp = net.connect(parsed.port, parsed.host);

          tcp.on('connect', () => {
            if (closed) return;
            try {
              ws.send(buildResponseHeader());
              responseHeaderSent = true;
            } catch {
              closeWs();
              return;
            }
            if (firstPayload.length > 0) {
              tcp.write(firstPayload);
            }
          });

          tcp.on('data', (d) => {
            if (closed) return;
            try {
              // If connect fired before any data, the header was already sent.
              // If data arrives first (rare), prefix it with the header.
              if (!responseHeaderSent) {
                ws.send(
                  Buffer.concat([buildResponseHeader(), Buffer.from(d)]),
                );
                responseHeaderSent = true;
              } else {
                ws.send(Buffer.from(d));
              }
            } catch {
              closeWs();
            }
          });

          tcp.on('error', () => closeWs());
          tcp.on('close', () => closeWs());
          return;
        }

        // Steady state: WS -> TCP.
        if (tcp && !tcp.destroyed) {
          try {
            tcp.write(chunk);
          } catch {
            closeWs();
          }
        }
      });

      ws.on('close', cleanup);
      ws.on('error', cleanup);
    },
    { maxPayload: 1024 * 1024 },
  );
}
