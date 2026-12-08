"""Regenerate the studio sharing card and simple initial icons.

Requires Pillow only when regenerating; normal site builds use the PNG as-is.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SCALE = 2


def font(size, weight='regular'):
    return ImageFont.truetype(str(ROOT / f'assets/fonts/dm-sans-{weight}.ttf'), size * SCALE)


card = Image.new('RGB', (1200 * SCALE, 630 * SCALE), '#03030D')
draw = ImageDraw.Draw(card)
name = 'Push to Prod Studio'
name_font = font(60, 'semibold')
name_box = draw.textbbox((0, 0), name, font=name_font, anchor='lt')
name_height = name_box[3] - name_box[1]
headline = 'I make complicated technology easier to understand.'
headline_font = font(27)
headline_box = draw.textbbox((0, 0), headline, font=headline_font, anchor='lt')
gap = 40 * SCALE
block_height = name_height + gap + headline_box[3] - headline_box[1]
top = (card.height - block_height) // 2
draw.text((card.width // 2, top), name, font=name_font, fill='#EAE7DF', anchor='mt')
draw.text((card.width // 2, top + name_height + gap), headline,
          font=headline_font, fill='#A2A6BD', anchor='mt')

target = ROOT / 'assets/social/push-to-prod-studio.png'
target.parent.mkdir(exist_ok=True)
card.resize((1200, 630), Image.Resampling.LANCZOS).save(target, optimize=True)
print(target.relative_to(ROOT))

icon = Image.new('RGB', (384, 384), '#000000')
icon_draw = ImageDraw.Draw(icon)
icon_font = ImageFont.truetype(str(ROOT / 'assets/fonts/dm-sans-semibold.ttf'), 256)
box = icon_draw.textbbox((0, 0), 'P', font=icon_font)
icon_draw.text(((384 - (box[2] - box[0])) / 2 - box[0],
                (384 - (box[3] - box[1])) / 2 - box[1]),
               'P', font=icon_font, fill='#EAE7DF')
icon.save(ROOT / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
icon.resize((180, 180), Image.Resampling.LANCZOS).save(ROOT / 'apple-touch-icon.png', optimize=True)
