package main

import (
	"bytes"
	"fmt"
	"os"
	"strconv"

	"github.com/sandertv/gophertunnel/minecraft/nbt"
)

func main() {
	if len(os.Args) < 6 {
		fmt.Println("usage: makestruct <out.mcstructure> <cols> <rows> <wall|floor> <firstMapId>")
		return
	}
	out := os.Args[1]
	cols, _ := strconv.Atoi(os.Args[2])
	rows, _ := strconv.Atoi(os.Args[3])
	orient := os.Args[4]
	base, _ := strconv.ParseInt(os.Args[5], 10, 64)

	wall := orient == "wall"
	// 墙面：x=列，y=行，最直观的映射
	sx, sy, sz := rows, cols, 1
	if !wall {
		sx, sy, sz = cols, 1, rows
	}
	total := sx * sy * sz

	layer0 := make([]int32, total)
	for i := range layer0 {
		layer0[i] = 1 // air
	}
	layer1 := make([]int32, total)
	for i := range layer1 {
		layer1[i] = -1
	}

	facing := int32(1) // up
	if wall {
		facing = 2 // north
	}
	glow := map[string]any{
		"name": "minecraft:glow_frame",
		"states": map[string]any{
			"facing_direction":    facing,
			"item_frame_map_bit":  uint8(1),
			"item_frame_photo_bit": uint8(0),
		},
		"val":     int32(9),
		"version": int32(18168865),
	}
	air := map[string]any{
		"name":    "minecraft:air",
		"states":  map[string]any{},
		"val":     int32(0),
		"version": int32(18168865),
	}

	bpd := map[string]any{}
	idx := 0
	for r := 0; r < rows; r++ {
		for c := 0; c < cols; c++ {
			var x, y, z int
			if wall {
				x, y, z = rows-1-r, cols-1-c, 0
			} else {
				x, y, z = cols-1-c, 0, rows-1-r
			}
			mc := c
			mr := r
			pos := x + y*sx + z*sx*sy
			layer0[pos] = 0 // glow_frame
			mapID := base + int64(idx)
			name := fmt.Sprintf("§b地图 %d-%d", mr+1, mc+1)
			bpd[strconv.Itoa(pos)] = map[string]any{
				"block_entity_data": map[string]any{
					"CustomName": name,
					"Item": map[string]any{
						"Count":       uint8(1),
						"Damage":      int16(6),
						"Name":        "minecraft:filled_map",
						"WasPickedUp": uint8(0),
						"tag": map[string]any{
							"display":        map[string]any{"Name": name},
							"map_is_init":    uint8(1),
							"map_name_index": int32(300 + idx),
							"map_uuid":       mapID,
						},
					},
					"ItemDropChance": int32(1),
					"ItemRotation":   int32(90),
					"id":             "GlowItemFrame",
					"isMovable":      uint8(1),
					"x":              int32(x),
					"y":              int32(y),
					"z":              int32(z),
				},
			}
			idx++
		}
	}

	root := map[string]any{
		"format_version": int32(1),
		"size":           []int32{int32(sx), int32(sy), int32(sz)},
		"structure": map[string]any{
			"block_indices": []any{layer0, layer1},
			"entities":      []map[string]any{},
			"palette": map[string]any{
				"default": map[string]any{
					"block_palette":      []any{glow, air},
					"block_position_data": bpd,
				},
			},
		},
		"structure_world_origin": []int32{0, 0, 0},
	}

	var buf bytes.Buffer
	if err := nbt.NewEncoderWithEncoding(&buf, nbt.LittleEndian).Encode(root); err != nil {
		fmt.Println("encode:", err)
		return
	}
	if err := os.WriteFile(out, buf.Bytes(), 0644); err != nil {
		fmt.Println(err)
		return
	}
	fmt.Printf("写出 %s  %dx%dx%d  %d 帧  %d 字节\n", out, sx, sy, sz, idx, buf.Len())
}
