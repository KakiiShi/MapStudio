package main

import (
	"bytes"
	"encoding/json"
	"fmt"
	"os"
	"sort"
	"strconv"
	"strings"

	"github.com/sandertv/gophertunnel/minecraft/nbt"
)

type frame struct {
	MapUUID   int64  `json:"map_uuid"`
	NameIndex int32  `json:"map_name_index"`
	Name      string `json:"name"`
	X         int32  `json:"x"`
	Y         int32  `json:"y"`
	Z         int32  `json:"z"`
}

func toI64(v any) int64 {
	switch t := v.(type) {
	case int64:
		return t
	case int32:
		return int64(t)
	case int16:
		return int64(t)
	case int8:
		return int64(t)
	case uint8:
		return int64(t)
	}
	return 0
}

func toStr(v any) string {
	if s, ok := v.(string); ok {
		return s
	}
	return ""
}

func main() {
	if len(os.Args) < 2 {
		fmt.Println("usage: structmaps <file.mcstructure>")
		return
	}
	data, err := os.ReadFile(os.Args[1])
	if err != nil {
		fmt.Println(err)
		return
	}
	var root map[string]any
	if err := nbt.NewDecoderWithEncoding(bytes.NewReader(data), nbt.LittleEndian).Decode(&root); err != nil {
		fmt.Println("decode:", err)
		return
	}

	out := []frame{}
	st, _ := root["structure"].(map[string]any)
	pal, _ := st["palette"].(map[string]any)
	def, _ := pal["default"].(map[string]any)
	bpd, _ := def["block_position_data"].(map[string]any)

	keys := make([]string, 0, len(bpd))
	for k := range bpd {
		keys = append(keys, k)
	}
	sort.Slice(keys, func(i, j int) bool {
		a, _ := strconv.Atoi(keys[i])
		b, _ := strconv.Atoi(keys[j])
		return a < b
	})

	for _, k := range keys {
		entry, _ := bpd[k].(map[string]any)
		be, _ := entry["block_entity_data"].(map[string]any)
		if be == nil {
			continue
		}
		item, _ := be["Item"].(map[string]any)
		if item == nil {
			continue
		}
		tag, _ := item["tag"].(map[string]any)
		f := frame{
			MapUUID:   toI64(tag["map_uuid"]),
			NameIndex: int32(toI64(tag["map_name_index"])),
			Name:      toStr(be["CustomName"]),
			X:         int32(toI64(be["x"])),
			Y:         int32(toI64(be["y"])),
			Z:         int32(toI64(be["z"])),
		}
		out = append(out, f)
	}

	fmt.Fprintln(os.Stderr, "frames:", len(out))
	b, _ := json.MarshalIndent(out, "", " ")
	fmt.Println(string(b))

	uniq := map[int64]bool{}
	for _, f := range out {
		uniq[f.MapUUID] = true
	}
	fmt.Fprintln(os.Stderr, "unique map ids:", len(uniq), "range:", strings.TrimSpace(rangeStr(uniq)))
}

func rangeStr(m map[int64]bool) string {
	if len(m) == 0 {
		return ""
	}
	min, max := int64(1<<62), int64(-1<<62)
	for k := range m {
		if k < min {
			min = k
		}
		if k > max {
			max = k
		}
	}
	return fmt.Sprintf("%d .. %d", min, max)
}
