/* 地图记录（NBT）构造 —— 与游戏原生 65732 字节结构一致 */
(function (root) {
  "use strict";

  function be16(n) { return [(n >> 8) & 0xff, n & 0xff]; }
  function be32(n) {
    return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
  }
  function be64(n) {
    var hi = Math.floor(n / 4294967296), lo = n >>> 0;
    return be32(hi).concat(be32(lo));
  }

  function tagBytes(t, name) {
    var nb = name ? new TextEncoder().encode(name) : new Uint8Array(0);
    return [t].concat(be16(nb.length), Array.from(nb));
  }

  // colors: 65536 字节 RGBA；decorations: 空列表
  function buildMapRecord(mapId, colors) {
    var out = [];
    out = out.concat([10], be16(0)); // root compound，空名字

    out = out.concat(tagBytes(7, "colors"), be32(65536), Array.from(colors));
    out = out.concat(tagBytes(9, "decorations"), [10], be32(0));

    out = out.concat(tagBytes(1, "dimension"), [0]);
    out = out.concat(tagBytes(1, "fullyExplored"), [1]);
    out = out.concat(tagBytes(2, "height"), be16(0));
    out = out.concat(tagBytes(4, "mapId"), be64(mapId));
    out = out.concat(tagBytes(1, "mapLocked"), [1]);
    out = out.concat(tagBytes(4, "parentMapId"), be64(-1));
    out = out.concat(tagBytes(1, "scale"), [0]);
    out = out.concat(tagBytes(1, "unlimitedTracking"), [0]);
    out = out.concat(tagBytes(2, "width"), be16(128));
    out = out.concat(tagBytes(3, "xCenter"), be32(0));
    out = out.concat(tagBytes(3, "zCenter"), be32(0));
    out = out.concat([0]); // END

    return new Uint8Array(out);
  }

  var api = { buildMapRecord: buildMapRecord };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.MSMapRecord = api;
})(typeof window !== "undefined" ? window : this);
