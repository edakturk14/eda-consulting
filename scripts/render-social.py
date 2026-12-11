"""Regenerate the minimal Open Graph card with the approved wordmark and headline.

Requires Pillow only when regenerating; normal site builds use the PNG as-is.
"""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[1]
SCALE = 2


def font(size):
    return ImageFont.truetype(str(ROOT / 'assets/fonts/dm-sans-regular.ttf'), size * SCALE)


card = Image.new('RGB', (1200 * SCALE, 630 * SCALE), '#03030D')
draw = ImageDraw.Draw(card)
wordmark = Image.open(ROOT / 'assets/logos/push-to-prod-wordmark-light.png').convert('RGBA')
wordmark.thumbnail((600 * SCALE, 140 * SCALE), Image.Resampling.LANCZOS)
headline = 'Making complicated technology easier to understand.'
headline_font = font(27)
headline_box = draw.textbbox((0, 0), headline, font=headline_font, anchor='lt')
gap = 40 * SCALE
block_height = wordmark.height + gap + headline_box[3] - headline_box[1]
top = (card.height - block_height) // 2
card.paste(wordmark, ((card.width - wordmark.width) // 2, top), wordmark)
draw.text((card.width // 2, top + wordmark.height + gap), headline,
          font=headline_font, fill='#A2A6BD', anchor='mt')

target = ROOT / 'assets/social/push-to-prod-wordmark.png'
target.parent.mkdir(exist_ok=True)
card.resize((1200, 630), Image.Resampling.LANCZOS).save(target, optimize=True)
print(target.relative_to(ROOT))
