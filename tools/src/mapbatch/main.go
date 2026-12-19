package main

import (
	"bytes"
	"encoding/binary"
	"encoding/json"
	"fmt"
	"os"
	"strconv"

	"github.com/TriM-Organization/bedrock-world-operator/world"
	"github.com/sandertv/gophertunnel/minecraft/nbt"
)

type entry struct {
	MapID     int64  `json:"mapId"`
	Raw       string `json:"raw"`
	Slot      int    `json:"slot"`
	NameIndex int    `json:"nameIndex"`
	Name      string `json:"name"`
}

func fail(format string, args ...any) {
	fmt.Fprintf(os.Stderr, format+"\n", args...)
	os.Exit(1)
}

func findField(raw []byte, name string, tag byte) int {
	n := len(name)
	for i := 3; i+n < len(raw); i++ {
		if string(raw[i:i+n]) == name {
			if binary.LittleEndian.Uint16(raw[i-2:i]) == uint16(n) && raw[i-3] == tag {
				return i
			}
		}
	}
	return -1
}

// NetEase 存档里 ~local_player 的 scriptData 字符串写短了 2 字节，
// 导致标准 NBT 解码器越界。这里在解码失败时把它按“到结尾的实际长度”改正。
func fixPlayerNBT(raw []byte) []byte {
	name := []byte("scriptData")
	search := 0
	for {
		idx := bytes.Index(raw[search:], name)
		if idx < 0 {
			return nil
		}
		idx += search
		search = idx + 1
		if idx < 3 || idx+len(name)+2 > len(raw) {
			continue
		}
		if raw[idx-3] != 0x08 || binary.LittleEndian.Uint16(raw[idx-2:idx]) != uint16(len(name)) {
			continue
		}
		lenPos := idx + len(name)
		declared := int(binary.LittleEndian.Uint16(raw[lenPos : lenPos+2]))
		contentStart := lenPos + 2
		// 该字段是根 compound 的最后一个字段：内容到末尾的 END 字节为止
		actual := len(raw) - 1 - contentStart
		if actual == declared+2 {
			out := make([]byte, len(raw))
			copy(out, raw)
			binary.LittleEndian.PutUint16(out[lenPos:lenPos+2], uint16(actual))
			return out
		}
	}
}

func decodePlayer(raw []byte) (map[string]any, error) {
	var p map[string]any
	if err := nbt.NewDecoderWithEncoding(bytes.NewReader(raw), nbt.LittleEndian).Decode(&p); err != nil {
		if fixed := fixPlayerNBT(raw); fixed != nil {
			p = nil
			if err2 := nbt.NewDecoderWithEncoding(bytes.NewReader(fixed), nbt.LittleEndian).Decode(&p); err2 == nil {
				return p, nil
			}
		}
		return nil, err
	}
	return p, nil
}

func main() {
	if len(os.Args) < 4 {
		fail("usage: mapbatch <world> <templateKey> <manifest.json> [--box]")
	}
	dir, tpl, mf := os.Args[1], os.Args[2], os.Args[3]
	boxMode := len(os.Args) > 4 && os.Args[4] == "--box"
	recOnly := len(os.Args) > 4 && os.Args[4] == "--rec"

	data, err := os.ReadFile(mf)
	if err != nil {
		fail("manifest: %v", err)
	}
	var ents []entry
	if err := json.Unmarshal(data, &ents); err != nil {
		fail("parse: %v", err)
	}

	w, err := world.Open(dir, nil)
	if err != nil {
		fail("open: %v", err)
	}
	defer w.CloseWorld()

	var tplRaw []byte
	if len(tpl) > 5 && tpl[:5] == "file:" {
		tplRaw, err = os.ReadFile(tpl[5:])
		if err != nil {
			fail("template file: %v", err)
		}
		fmt.Printf("template file %s len=%d\n", tpl[5:], len(tplRaw))
	} else {
		tplRaw, err = w.Get([]byte(tpl))
		if err != nil || len(tplRaw) == 0 {
			fail("template missing: %v", err)
		}
	}
	mi := findField(tplRaw, "mapId", 0x04)
	ci := findField(tplRaw, "colors", 0x07)
	if mi < 0 || ci < 0 {
		fail("template fields missing")
	}
	length := int(binary.LittleEndian.Uint32(tplRaw[ci+6 : ci+10]))
	fmt.Printf("template %s len=%d colors=%d\n", tpl, len(tplRaw), length)

	// 只有需要改背包时才读玩家数据；--rec 不碰 ~local_player
	var p map[string]any
	skipPlayer := recOnly
	if !recOnly {
		praw, err := w.Get([]byte("~local_player"))
		if err != nil {
			fail("player read failed: %v", err)
		}
		var perr error
		p, perr = decodePlayer(praw)
		if perr != nil {
			fmt.Fprintln(os.Stderr, "warning: player decode failed, skip shulker box:", perr)
			skipPlayer = true
		}
	}
	var inv []any
	if p != nil {
		inv, _ = p["Inventory"].([]any)
	}

	ok := 0
	maps := []any{}
	for _, e := range ents {
		colors, err := os.ReadFile(e.Raw)
		if err != nil || len(colors) != 65536 {
			fmt.Fprintf(os.Stderr, "bad tile: %s\n", e.Raw)
			continue
		}
		buf := make([]byte, len(tplRaw))
		copy(buf, tplRaw)
		binary.LittleEndian.PutUint64(buf[mi+5:mi+13], uint64(e.MapID))
		copy(buf[ci+10:ci+10+length], colors)
		li := findField(buf, "mapLocked", 0x01)
		if li >= 0 {
			buf[li+9] = 1
		}
		key := "map_" + strconv.FormatInt(e.MapID, 10)
		if err := w.Put([]byte(key), buf); err != nil {
			fmt.Fprintf(os.Stderr, "put %s: %v\n", key, err)
			continue
		}
		maps = append(maps, map[string]any{
			"Name":  "minecraft:filled_map",
			"Count": uint8(1),
			"Slot":  uint8(len(maps) % 27),
			"tag": map[string]any{
				"map_uuid":       e.MapID,
				"map_name_index": int32(e.NameIndex),
				"map_is_init":    uint8(1),
				"display":        map[string]any{"Name": e.Name},
			},
		})
		fmt.Printf("  %s\n", key)
		ok++
	}

	emptySlot := func() int {
		for i := 0; i < 36; i++ {
			if i >= len(inv) {
				inv = append(inv, map[string]any{})
			}
			m, _ := inv[i].(map[string]any)
			if m == nil || m["Name"] == nil || m["Name"] == "" {
				return i
			}
		}
		return -1
	}

	if skipPlayer {
		// 不写背包
	} else if boxMode {
		const cap = 27
		total := (len(maps) + cap - 1) / cap
		boxes := 0
		for start := 0; start < len(maps); start += cap {
			end := start + cap
			if end > len(maps) {
				end = len(maps)
			}
			chunk := maps[start:end]
			slot := emptySlot()
			if slot < 0 {
				fmt.Println("inventory full, boxes remaining skipped")
				break
			}
			boxes++
			title := fmt.Sprintf("§a地图画 x%d", len(chunk))
			if total > 1 {
				title = fmt.Sprintf("§a地图画 %d/%d (x%d)", boxes, total, len(chunk))
			}
			inv[slot] = map[string]any{
				"Name":  "minecraft:undyed_shulker_box",
				"Count": uint8(1),
				"Slot":  uint8(slot),
				"tag": map[string]any{
					"Items":   chunk,
					"display": map[string]any{"Name": title},
				},
			}
			fmt.Printf("box %d -> slot %d, maps %d\n", boxes, slot, len(chunk))
		}
	} else {
		// 直接放背包（保留兼容）
		for _, m := range maps {
			slot := emptySlot()
			if slot < 0 {
				break
			}
			item := m.(map[string]any)
			item["Slot"] = uint8(slot)
			inv[slot] = item
		}
	}

	if !skipPlayer {
		p["Inventory"] = inv
		var pb bytes.Buffer
		if err := nbt.NewEncoderWithEncoding(&pb, nbt.LittleEndian).Encode(p); err != nil {
			fail("encode player: %v", err)
		}
		if err := w.Put([]byte("~local_player"), pb.Bytes()); err != nil {
			fail("put player: %v", err)
		}
	}

	fmt.Printf("done %d/%d\n", ok, len(ents))
	if ok != len(ents) {
		os.Exit(1)
	}
}
