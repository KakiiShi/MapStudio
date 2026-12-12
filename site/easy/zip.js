/* 极简 ZIP 打包（仅存储，不压缩）—— 用于浏览器端生成下载包 */
(function (root) {
  "use strict";

  var CRC_TABLE = (function () {
    var t = new Uint32Array(256);
    for (var i = 0; i < 256; i++) {
      var c = i;
      for (var k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    var c = 0xffffffff;
    for (var i = 0; i < bytes.length; i++) {
      c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    }
    return (c ^ 0xffffffff) >>> 0;
  }

  function dosTime(d) {
    var time = ((d.getHours() & 0x1f) << 11) | ((d.getMinutes() & 0x3f) << 5) | ((d.getSeconds() / 2) & 0x1f);
    var date = (((d.getFullYear() - 1980) & 0x7f) << 9) | (((d.getMonth() + 1) & 0x0f) << 5) | (d.getDate() & 0x1f);
    return { time: time, date: date };
  }

  function u16(n) { return [n & 0xff, (n >>> 8) & 0xff]; }
  function u32(n) { return [n & 0xff, (n >>> 8) & 0xff, (n >>> 16) & 0xff, (n >>> 24) & 0xff]; }

  /**
   * files: [{ name: "db/000139.log", data: Uint8Array }]
   * 返回 Uint8Array（zip 内容）
   */
  function zip(files) {
    var chunks = [];
    var central = [];
    var offset = 0;
    var now = new Date();

    for (var i = 0; i < files.length; i++) {
      var f = files[i];
      var nameBytes = new TextEncoder().encode(f.name);
      var crc = crc32(f.data);
      var size = f.data.length;
      var dt = dosTime(now);

      var local = [];
      local = local.concat(u32(0x04034b50), u16(20), u16(0x0800), u16(0),
        u16(dt.time), u16(dt.date), u32(crc), u32(size), u32(size),
        u16(nameBytes.length), u16(0));
      local = local.concat(Array.from(nameBytes));

      var localBytes = new Uint8Array(local);
      chunks.push(localBytes, f.data);

      central = central.concat(
        u32(0x02014b50), u16(20), u16(20), u16(0x0800), u16(0),
        u16(dt.time), u16(dt.date), u32(crc), u32(size), u32(size),
        u16(nameBytes.length), u16(0), u16(0), u16(0), u16(0), u32(0),
        u32(offset), Array.from(nameBytes)
      );

      offset += localBytes.length + size;
    }

    var centralBytes = new Uint8Array(central);
    var end = new Uint8Array(
      u32(0x06054b50).concat(
        u16(0), u16(0), u16(files.length), u16(files.length),
        u32(centralBytes.length), u32(offset), u16(0)
      )
    );

    var total = offset + centralBytes.length + end.length;
    var out = new Uint8Array(total);
    var p = 0;
    for (var c = 0; c < chunks.length; c++) {
      out.set(chunks[c], p);
      p += chunks[c].length;
    }
    out.set(centralBytes, p);
    p += centralBytes.length;
    out.set(end, p);
    return out;
  }

  var api = { zip: zip, crc32: crc32 };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MSZip = api;
})(typeof window !== "undefined" ? window : this);
