package main

import (
	"encoding/binary"
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"sort"
	"strconv"
	"strings"

	"github.com/TriM-Organization/bedrock-world-operator/world"
)

type patchEntry struct {
	Key string `json:"key"`
	Raw string `json:"raw"`
}

func listMaps(w *world.BedrockWorld) []string {
	out := []string{}
	for i := int64(0); i < 400; i++ {
		// 扫描 map_ 键：从 -2^32 开始
		key := "map_" + strconv.FormatInt(i-4294967296, 10)
		if has, _ := w.Has([]byte(key)); has {
			out = append(out, key)
		}
	}
	// 也尝试正 ID
	for i := int64(0); i < 400; i++ {
		key := "map_" + strconv.FormatInt(i, 10)
		if has, _ := w.Has([]byte(key)); has {
			out = append(out, key)
		}
	}
	sort.Slice(out, func(i, j int) bool { return strings.Compare(out[i], out[j]) < 0 })
	return out
}

func patch(w *world.BedrockWorld, key, rawPath string) error {
	colors, err := os.ReadFile(rawPath)
	if err != nil {
		return err
	}
	if len(colors) != 128*128*4 {
		return fmt.Errorf("必须 128x128 RGBA，实际 %d", len(colors))
	}
	raw, err := w.Get([]byte(key))
	if err != nil || len(raw) == 0 {
		return fmt.Errorf("记录不存在: %v", err)
	}
	idx := -1
	for i := 0; i+8 < len(raw); i++ {
		if raw[i] == 'c' && raw[i+1] == 'o' && raw[i+2] == 'l' && raw[i+3] == 'o' && raw[i+4] == 'r' && raw[i+5] == 's' {
			if i >= 3 && binary.LittleEndian.Uint16(raw[i-2:i]) == 6 && raw[i-3] == 0x07 {
				idx = i + 6
				break
			}
		}
	}
	if idx < 0 {
		return fmt.Errorf("找不到 colors 字段")
	}
	length := int(binary.LittleEndian.Uint32(raw[idx : idx+4]))
	start := idx + 4
	if length != len(colors) || start+length > len(raw) {
		return fmt.Errorf("长度不匹配 原%d 新%d", length, len(colors))
	}
	copy(raw[start:start+length], colors)
	// 顺手把 mapLocked 置 1（字节级）
	for i := 3; i+9 < len(raw); i++ {
		if string(raw[i:i+9]) == "mapLocked" {
			if binary.LittleEndian.Uint16(raw[i-2:i]) == 9 && raw[i-3] == 0x01 {
				raw[i+9] = 1
				break
			}
		}
	}
	return w.Put([]byte(key), raw)
}

func main() {
	if len(os.Args) < 3 {
		fmt.Println("usage: maptool list <world>")
		fmt.Println("       maptool patch <world> <manifest.json>")
		return
	}
	w, err := world.Open(os.Args[2], nil)
	if err != nil {
		fmt.Println("open:", err)
		return
	}
	defer w.CloseWorld()

	switch os.Args[1] {
	case "list":
		maps := listMaps(w)
		fmt.Println("地图数量:", len(maps))
		for _, m := range maps {
			fmt.Println(m)
		}
	case "delete":
		if len(os.Args) < 4 {
			fmt.Println("usage: maptool delete <world> <key...>")
			return
		}
		for _, k := range os.Args[3:] {
			if err := w.Delete([]byte(k)); err != nil {
				fmt.Println("delete", k, err)
			} else {
				fmt.Println("deleted", k)
			}
		}
	case "extract":
		if len(os.Args) < 5 {
			fmt.Println("usage: maptool extract <world> <key> <outfile>")
			return
		}
		raw, err := w.Get([]byte(os.Args[3]))
		if err != nil || len(raw) == 0 {
			fmt.Println("get:", err)
			return
		}
		if err := os.WriteFile(os.Args[4], raw, 0644); err != nil {
			fmt.Println("write:", err)
			return
		}
		fmt.Println("extracted", len(raw), "bytes ->", os.Args[4])
	case "patch":
		if len(os.Args) < 4 {
			fmt.Println("缺 manifest")
			return
		}
		data, err := os.ReadFile(os.Args[3])
		if err != nil {
			fmt.Println("read manifest:", err)
			return
		}
		var entries []patchEntry
		if err := json.Unmarshal(data, &entries); err != nil {
			fmt.Println("parse manifest:", err)
			return
		}
		ok := 0
		for _, e := range entries {
			raw := e.Raw
			if !filepath.IsAbs(raw) {
				raw = filepath.Join(filepath.Dir(os.Args[3]), raw)
			}
			if err := patch(w, e.Key, raw); err != nil {
				fmt.Printf("失败 %s: %v\n", e.Key, err)
				continue
			}
			ok++
		}
		fmt.Printf("成功 %d / %d\n", ok, len(entries))
	}
}
