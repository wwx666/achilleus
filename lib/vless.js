// Clean, from-scratch VLESS header parsing.
// Spec (v0): version(1) | uuid(16) | addonLen(1) | addon(addonLen)
//            | command(1) | port(2, BE) | addressType(1) | address | payload
// addressType: 1 = IPv4 (4 bytes), 2 = domain (1-byte len + bytes),
//              3 = IPv6 (16 bytes). command: 1 = TCP, 2 = UDP, 3 = MUX.

export function uuidStringToBytes(uuid) {
  const hex = String(uuid || '').replace(/-/g, '').toLowerCase();
  if (!/^[0-9a-f]{32}$/.test(hex)) {
    throw new Error('bad uuid format');
  }
  return Buffer.from(hex, 'hex');
}

export function uuidBytesToString(buf) {
  const hex = Buffer.from(buf).toString('hex');
  return (
    hex.slice(0, 8) + '-' + hex.slice(8, 12) + '-' + hex.slice(12, 16) +
    '-' + hex.slice(16, 20) + '-' + hex.slice(20, 32)
  );
}

export function buildResponseHeader() {
  // version 0, addon length 0
  return Buffer.from([0x00, 0x00]);
}

function formatIPv6(buf) {
  const parts = [];
  for (let i = 0; i < 16; i += 2) {
    parts.push(buf.readUInt16BE(i).toString(16));
  }
  // Simple join, no :: compression — sufficient for net.connect().
  return parts.join(':');
}

// Returns null when more bytes are needed, otherwise
// { version, uuid, uuidHex, command, port, host, addressType, headerLength, payload }
// Throws on malformed input.
export function parseVlessHeader(buf) {
  if (!Buffer.isBuffer(buf)) buf = Buffer.from(buf);
  if (buf.length < 18) return null;

  const version = buf[0];
  if (version !== 0) throw new Error('unsupported vless version: ' + version);

  const uuid = buf.subarray(1, 17);
  const uuidHex = uuidBytesToString(uuid);

  const addonLen = buf[17];
  let pos = 18 + addonLen;
  if (buf.length < pos + 1 + 2 + 1) return null;

  const command = buf[pos];
  pos += 1;
  const port = buf.readUInt16BE(pos);
  pos += 2;
  const addressType = buf[pos];
  pos += 1;

  let host;
  if (addressType === 1) {
    if (buf.length < pos + 4) return null;
    host = Array.from(buf.subarray(pos, pos + 4)).join('.');
    pos += 4;
  } else if (addressType === 2) {
    if (buf.length < pos + 1) return null;
    const len = buf[pos];
    pos += 1;
    if (buf.length < pos + len) return null;
    host = buf.subarray(pos, pos + len).toString('utf8');
    pos += len;
  } else if (addressType === 3) {
    if (buf.length < pos + 16) return null;
    host = formatIPv6(buf.subarray(pos, pos + 16));
    pos += 16;
  } else {
    throw new Error('unsupported address type: ' + addressType);
  }

  if (!host || port === 0) throw new Error('empty target');

  return {
    version,
    uuid: Buffer.from(uuid),
    uuidHex,
    command,
    port,
    host,
    addressType,
    headerLength: pos,
    payload: buf.subarray(pos),
  };
}
