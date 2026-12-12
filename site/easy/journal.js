/* LevelDB 日志追加 —— 在浏览器里直接改存档，不需要服务端
 *
 * 思路：地图记录存在 LevelDB 里。与其重写整个数据库，
 * 不如往当前的 .log（WAL）末尾追加一条序列号更大的写入记录，
 * 游戏启动时会重放 WAL，新记录覆盖旧值。
 */
(function (root) {
  "use strict";

  var BLOCK = 32768;
  var T_FULL = 1, T_FIRST = 2, T_MIDDLE = 3, T_LAST = 4;

  // ---------- CRC32C（Castagnoli），表格法 ----------
  var TABLE = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0x82f63b78 : c >>> 1;
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32c(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      c = TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function maskCrc(c) {
    return (((c >>> 15) | (c << 17)) + 0xa282ead8) >>> 0;
  }

  // ---------- 读日志 ----------
  function parseFragments(bytes) {
    var out = [];
    var pos = 0;
    while (pos + 7 <= bytes.length) {
      var blockLeft = BLOCK - (pos % BLOCK);
      if (blockLeft < 7) { pos += blockLeft; continue; }
      var crc = (bytes[pos] | (bytes[pos + 1] << 8) | (bytes[pos + 2] << 16) | (bytes[pos + 3] << 24)) >>> 0;
      var len = bytes[pos + 4] | (bytes[pos + 5] << 8);
      var type = bytes[pos + 6];
      if (type === 0 || pos + 7 + len > bytes.length) break;
      out.push({ off: pos, type: type, data: bytes.subarray(pos + 7, pos + 7 + len), crc: crc });
      pos += 7 + len;
    }
    return out;
  }

  // 合并分片，返回完整的 WriteBatch 列表
  function records(bytes) {
    var frags = parseFragments(bytes);
    var list = [], buf = null;
    for (var i = 0; i < frags.length; i++) {
      var f = frags[i];
      if (f.type === T_FULL) {
        list.push(f.data);
        buf = null;
      } else if (f.type === T_FIRST) {
        buf = new Uint8Array(f.data);
      } else if (f.type === T_MIDDLE && buf) {
        var nb = new Uint8Array(buf.length + f.data.length);
        nb.set(buf, 0); nb.set(f.data, buf.length); buf = nb;
      } else if (f.type === T_LAST && buf) {
        var nb2 = new Uint8Array(buf.length + f.data.length);
        nb2.set(buf, 0); nb2.set(f.data, buf.length);
        list.push(nb2);
        buf = null;
      }
    }
    return list;
  }

  function readU64(b, o) {
    var lo = (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
    var hi = (b[o + 4] | (b[o + 5] << 8) | (b[o + 6] << 16) | (b[o + 7] << 24)) >>> 0;
    return hi * 4294967296 + lo;
  }

  function maxSequence(bytes) {
    var best = 0;
    var batches = records(bytes);
    for (var i = 0; i < batches.length; i++) {
      var b = batches[i];
      if (b.length < 12) continue;
      var seq = readU64(b, 0);
      var count = (b[8] | (b[9] << 8) | (b[10] << 16) | (b[11] << 24)) >>> 0;
      if (seq + count > best) best = seq + count;
    }
    return best;
  }

  // ---------- 写日志 ----------
  function varint(n) {
    var out = [];
    while (true) {
      var b = n & 0x7f;
      n = Math.floor(n / 128);
      if (n > 0) out.push(b | 0x80); else { out.push(b); break; }
    }
    return out;
  }

  // 一个 WriteBatch 可以包含多条 key/value
  function buildBatch(seq, entries) {
    var body = [];
    // seq (8) + count (4)
    for (var i = 0; i < 8; i++) body.push(Math.floor(seq / Math.pow(2, 8 * i)) & 0xff);
    var n = entries.length;
    body.push(n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff);

    for (var e = 0; e < entries.length; e++) {
      var key = entries[e].key, value = entries[e].value;
      body.push(1); // kTypeValue
      body = body.concat(varint(key.length));
      for (var k = 0; k < key.length; k++) body.push(key[k]);
      body = body.concat(varint(value.length));
      for (var v = 0; v < value.length; v++) body.push(value[v]);
    }
    return new Uint8Array(body);
  }

  // 把 batch 按 32KB 块切片追加到日志末尾
  function appendRecord(log, batch) {
    var out = new Uint8Array(log.length + batch.length + 64);
    var pos = log.length;
    var data = new Uint8Array(out.buffer, 0, pos);
    data.set(log);

    var left = batch;
    var first = true;
    while (true) {
      var blockLeft = BLOCK - (pos % BLOCK);
      if (blockLeft < 7) {
        for (var z = 0; z < blockLeft; z++) out[pos++] = 0;
        blockLeft = BLOCK;
      }
      var space = blockLeft - 7;
      var take = Math.min(space, left.length);
      var chunk = left.subarray(0, take);
      left = left.subarray(take);

      var type;
      if (first && left.length === 0) type = T_FULL;
      else if (first) type = T_FIRST;
      else if (left.length > 0) type = T_MIDDLE;
      else type = T_LAST;

      // CRC 覆盖「类型字节 + 数据」
      var crcData = new Uint8Array(1 + chunk.length);
      crcData[0] = type;
      crcData.set(chunk, 1);
      var c = maskCrc(crc32c(crcData));

      out[pos++] = c & 0xff;
      out[pos++] = (c >>> 8) & 0xff;
      out[pos++] = (c >>> 16) & 0xff;
      out[pos++] = (c >>> 24) & 0xff;
      out[pos++] = chunk.length & 0xff;
      out[pos++] = (chunk.length >>> 8) & 0xff;
      out[pos++] = type;
      out.set(chunk, pos);
      pos += chunk.length;

      first = false;
      if (left.length === 0) break;
    }
    return out.subarray(0, pos);
  }

  // ---------- 网易存档加解密 ----------
  var MAGIC = [0x80, 0x1d, 0x30, 0x01];
  var KEY = "88329851";

  function isEncrypted(bytes) {
    if (bytes.length < 4) return false;
    for (var i = 0; i < 4; i++) if (bytes[i] !== MAGIC[i]) return false;
    return true;
  }

  function xorCrypt(bytes) {
    var out = new Uint8Array(bytes.length);
    for (var i = 0; i < bytes.length; i++) {
      out[i] = bytes[i] ^ KEY.charCodeAt(i % KEY.length);
    }
    return out;
  }

  function decrypt(bytes) {
    if (!isEncrypted(bytes)) return bytes;
    return xorCrypt(bytes.subarray(4));
  }

  function encrypt(bytes) {
    var body = xorCrypt(bytes);
    var out = new Uint8Array(4 + body.length);
    out.set(MAGIC, 0);
    out.set(body, 4);
    return out;
  }

  var api = {
    BLOCK: BLOCK,
    crc32c: crc32c,
    maskCrc: maskCrc,
    parseFragments: parseFragments,
    records: records,
    maxSequence: maxSequence,
    buildBatch: buildBatch,
    appendRecord: appendRecord,
    isEncrypted: isEncrypted,
    decrypt: decrypt,
    encrypt: encrypt
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MSJournal = api;
})(typeof window !== "undefined" ? window : this);
