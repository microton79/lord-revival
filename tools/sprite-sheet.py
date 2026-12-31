#!/usr/bin/env python3
"""Render every sprite of art.js as a PNG contact sheet (needs Pillow): python3 tools/sprite-sheet.py [out_prefix]"""
import json, re, subprocess, sys, os
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__))
PAL = {30: '#000000', 31: '#c0392b', 32: '#27ae60', 33: '#c89b1b', 34: '#4a6fd1', 35: '#a64ca6', 36: '#1ea5b8', 37: '#e0e0e8',
       90: '#80849f', 91: '#ff6b6b', 92: '#5af78e', 93: '#ffd866', 94: '#7aa2ff', 95: '#ff8cff', 96: '#66e0ff', 97: '#ffffff'}
BG = '#090b24'
data = json.loads(subprocess.check_output(['node', '-e', "const A=require('./art');const o={};for(const[k,v]of Object.entries(A.all()))o[k]=v;console.log(JSON.stringify(o))"], cwd=os.path.join(HERE, '..')))

def rgb256(n):
    if n < 16:
        return PAL16[n]
    if n < 232:
        n -= 16; v = [0, 95, 135, 175, 215, 255]
        return '#%02x%02x%02x' % (v[n // 36], v[(n // 6) % 6], v[n % 6])
    g = 8 + (n - 232) * 10
    return '#%02x%02x%02x' % (g, g, g)

PAL16 = ['#000000', '#cd3131', '#0dbc79', '#e5e510', '#2472c8', '#bc3fbc', '#11a8cd', '#e5e5e5',
         '#666666', '#f14c4c', '#23d18b', '#f5f543', '#3b8eea', '#d670d6', '#29b8db', '#ffffff']

def decode(rows):
    """ANSI half-block rows (256 or 16 colours) -> list of pixel rows of '#rrggbb' (None = transparent)."""
    px = []
    for row in rows:
        top, bot = [], []; fg = bg = None; i = 0
        while i < len(row):
            if row[i] == '\x1b':
                j = row.index('m', i); codes = [int(c or 0) for c in row[i + 2:j].split(';')]; k = 0
                while k < len(codes):
                    c = codes[k]
                    if c == 0: fg = bg = None
                    elif c == 38 and codes[k + 1] == 5: fg = rgb256(codes[k + 2]); k += 2
                    elif c == 48 and codes[k + 1] == 5: bg = rgb256(codes[k + 2]); k += 2
                    elif 30 <= c <= 37: fg = PAL16[c - 30]
                    elif 90 <= c <= 97: fg = PAL16[c - 90 + 8]
                    elif 40 <= c <= 47: bg = PAL16[c - 40]
                    elif 100 <= c <= 107: bg = PAL16[c - 100 + 8]
                    k += 1
                i = j + 1; continue
            ch = row[i]; i += 1
            if ch == ' ': top.append(None); bot.append(None)
            elif ch == '\u2588': top.append(fg); bot.append(fg)
            elif ch == '\u2580': top.append(fg); bot.append(bg)
            elif ch == '\u2584': top.append(None); bot.append(fg)
        px.append(top); px.append(bot)
    return px

def draw_sheet(items, path, cols, scale=9, pad=14, label_h=16):
    cell_w = max(len(decode(v)[0]) for _, v in items) * scale + pad
    cell_h = max(len(decode(v)) for _, v in items) * scale + label_h + pad
    rows = (len(items) + cols - 1) // cols
    img = Image.new('RGB', (cols * cell_w + pad, rows * cell_h + pad), BG); d = ImageDraw.Draw(img)
    for n, (name, rowsx) in enumerate(items):
        ox = pad + (n % cols) * cell_w; oy = pad + (n // cols) * cell_h
        d.text((ox, oy), name, fill='#c9ccea')
        for y, line in enumerate(decode(rowsx)):
            for x, c in enumerate(line):
                if c is not None:
                    d.rectangle([ox + x * scale, oy + label_h + y * scale, ox + (x + 1) * scale - 1, oy + label_h + (y + 1) * scale - 1], fill=c)
    img.save(path); print('wrote', path, img.size)

groups = {'monsters': [k for k in data if k.startswith('level ') or k.startswith('creature ')],
          'people': [k for k in data if k.startswith('npc ')],
          'scenes': [k for k in data if k.startswith('scene ') or k.startswith('boss ')]}
prefix = sys.argv[1] if len(sys.argv) > 1 else 'sheet'
for g, keys in groups.items():
    draw_sheet([(k, data[k]) for k in keys], f'{prefix}-{g}.png', cols={'monsters': 6, 'people': 4, 'scenes': 5}[g])
print({g: len(k) for g, k in groups.items()})
