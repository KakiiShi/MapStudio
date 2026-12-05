// struct.js - build a Bedrock .mcstructure in the browser.
// No deps. Works in browser and Node.

const NBT = (() => {
  const enc = new TextEncoder();
  const i16 = (v) => [v & 0xff, (v >> 8) & 0xff];
  const i32 = (v) => [v & 0xff, (v >> 8) & 0xff, (v >> 16) & 0xff, (v >> 24) & 0xff];
  const i64 = (v) => {
    const n = BigInt(v);
    const lo = Number(n & 0xffffffffn);
    const hi = Number((n >> 32n) & 0xffffffffn);
    return [...i32(lo), ...i32(hi)];
  };
  const str = (s) => {
    const b = enc.encode(s);
    return [...i16(b.length), ...b];
  };

  class W {
    constructor() { this.buf = []; }
    raw(a) { for (let i = 0; i < a.length; i++) this.buf.push(a[i] & 0xff); return this; }
    tag(t) { return this.raw([t]); }
    name(n) { return this.raw(str(n)); }
    int(v) { return this.raw(i32(v)); }
    byte(v) { return this.raw([v]); }
    short(v) { return this.raw(i16(v)); }
    long(v) { return this.raw(i64(v)); }
    string(s) { return this.raw(str(s)); }
    end() { return this.raw([0]); }
    toBytes() { return new Uint8Array(this.buf); }
  }

  return { W, i16, i32, i64, str };
})();

function buildStructure(cols, rows, orient, baseId, prefix) {
  const wall = orient === "wall";
  const sx = wall ? rows : cols;
  const sy = wall ? cols : 1;
  const sz = wall ? 1 : rows;
  const total = sx * sy * sz;

  const layer0 = new Int32Array(total).fill(1);
  const layer1 = new Int32Array(total).fill(-1);

  const cells = [];
  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      let x, y, z;
      if (wall) {
        x = rows - 1 - r;
        y = cols - 1 - c;
        z = 0;
      } else {
        x = cols - 1 - c;
        y = 0;
        z = rows - 1 - r;
      }
      const pos = x + y * sx + z * sx * sy;
      layer0[pos] = 0;
      cells.push({
        pos: pos,
        x: x, y: y, z: z,
        mapId: baseId + idx,
        nameIndex: 300 + idx,
        name: prefix + (r + 1) + "-" + (c + 1),
      });
      idx++;
    }
  }

  const w = new NBT.W();
  w.tag(10).name("");
  w.tag(3).name("format_version").int(1);
  w.tag(9).name("size").raw([3, ...NBT.i32(3), ...NBT.i32(sx), ...NBT.i32(sy), ...NBT.i32(sz)]);
  w.tag(10).name("structure");

  w.tag(9).name("block_indices").raw([9, ...NBT.i32(2)]);
  for (const layer of [layer0, layer1]) {
    w.raw([3, ...NBT.i32(layer.length)]);
    for (let i = 0; i < layer.length; i++) w.int(layer[i]);
  }

  w.tag(9).name("entities").raw([10, ...NBT.i32(0)]);

  w.tag(10).name("palette");
  w.tag(10).name("default");
  w.tag(9).name("block_palette").raw([10, ...NBT.i32(2)]);

  w.tag(8).name("name").string("minecraft:glow_frame");
  w.tag(10).name("states");
  w.tag(1).name("facing_direction").byte(wall ? 2 : 1);
  w.tag(1).name("item_frame_map_bit").byte(1);
  w.tag(1).name("item_frame_photo_bit").byte(0);
  w.end();
  w.tag(3).name("val").int(9);
  w.tag(3).name("version").int(18168865);
  w.end();

  w.tag(8).name("name").string("minecraft:air");
  w.tag(10).name("states");
  w.end();
  w.tag(3).name("val").int(0);
  w.tag(3).name("version").int(18168865);
  w.end();

  w.tag(10).name("block_position_data");
  for (const cell of cells) {
    w.tag(10).name(String(cell.pos));
    w.tag(10).name("block_entity_data");
    w.tag(8).name("CustomName").string(cell.name);
    w.tag(10).name("Item");
    w.tag(1).name("Count").byte(1);
    w.tag(2).name("Damage").short(6);
    w.tag(8).name("Name").string("minecraft:filled_map");
    w.tag(1).name("WasPickedUp").byte(0);
    w.tag(10).name("tag");
    w.tag(10).name("display");
    w.tag(8).name("Name").string(cell.name);
    w.end();
    w.tag(1).name("map_is_init").byte(1);
    w.tag(3).name("map_name_index").int(cell.nameIndex);
    w.tag(4).name("map_uuid").long(cell.mapId);
    w.end();
    w.end();
    w.tag(3).name("ItemDropChance").int(1);
    w.tag(3).name("ItemRotation").int(90);
    w.tag(8).name("id").string("GlowItemFrame");
    w.tag(1).name("isMovable").byte(1);
    w.tag(3).name("x").int(cell.x);
    w.tag(3).name("y").int(cell.y);
    w.tag(3).name("z").int(cell.z);
    w.end();
    w.end();
  }
  w.end();
  w.end();
  w.end();
  w.end();

  w.tag(9).name("structure_world_origin").raw([3, ...NBT.i32(3), ...NBT.i32(0), ...NBT.i32(0), ...NBT.i32(0)]);
  w.end();
  return w.toBytes();
}
if (typeof module !== "undefined") module.exports = { buildStructure };
