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

func main() {
	if len(os.Args) < 4 {
		fmt.Println("usage: mapbatch <world> <templateKey> <manifest.json> [--box]")
		return
	}
	dir, tpl, mf := os.Args[1], os.Args[2], os.Args[3]
	boxMode := len(os.Args) > 4 && os.Args[4] == "--box"
	recOnly := len(os.Args) > 4 && os.Args[4] == "--rec"

	data, err := os.ReadFile(mf)
	if err != nil {
		fmt.Println("manifest:", err)
		return
	}
	var ents []entry
	if err := json.Unmarshal(data, &ents); err != nil {
		fmt.Println("parse:", err)
		return
	}

	w, err := world.Open(dir, nil)
	if err != nil {
		fmt.Println("open:", err)
		return
	}
	defer w.CloseWorld()

	var tplRaw []byte
	if len(tpl) > 5 && tpl[:5] == "file:" {
		tplRaw, err = os.ReadFile(tpl[5:])
		if err != nil {
			fmt.Println("template file:", err)
			return
		}
		fmt.Printf("template file %s len=%d\n", tpl[5:], len(tplRaw))
	} else {
		tplRaw, err = w.Get([]byte(tpl))
		if err != nil || len(tplRaw) == 0 {
			fmt.Println("template missing:", err)
			return
		}
	}
	mi := findField(tplRaw, "mapId", 0x04)
	ci := findField(tplRaw, "colors", 0x07)
	if mi < 0 || ci < 0 {
		fmt.Println("template fields missing")
		return
	}
	length := int(binary.LittleEndian.Uint32(tplRaw[ci+6 : ci+10]))
	fmt.Printf("template %s len=%d colors=%d\n", tpl, len(tplRaw), length)

	praw, err := w.Get([]byte("~local_player"))
	if err != nil {
		fmt.Println("player read failed")
		return
	}
	var p map[string]any
	if err := nbt.NewDecoderWithEncoding(bytes.NewReader(praw), nbt.LittleEndian).Decode(&p); err != nil {
		fmt.Println("decode player:", err)
		return
	}
	inv, _ := p["Inventory"].([]any)

	ok := 0
	maps := []any{}
	for _, e := range ents {
		colors, err := os.ReadFile(e.Raw)
		if err != nil || len(colors) != 65536 {
			fmt.Println("bad tile:", e.Raw)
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
			fmt.Println("put:", err)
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

	if recOnly {
		// 只写记录，不动背包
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
		for i, m := range maps {
			slot := emptySlot()
			if slot < 0 {
				break
			}
			item := m.(map[string]any)
			item["Slot"] = uint8(slot)
			inv[slot] = item
			_ = i
		}
	}

	p["Inventory"] = inv
	var pb bytes.Buffer
	if err := nbt.NewEncoderWithEncoding(&pb, nbt.LittleEndian).Encode(p); err != nil {
		fmt.Println("encode player:", err)
		return
	}
	if err := w.Put([]byte("~local_player"), pb.Bytes()); err != nil {
		fmt.Println("put player:", err)
		return
	}
	fmt.Printf("done %d/%d\n", ok, len(ents))
}
