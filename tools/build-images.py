#!/usr/bin/env python3
"""
Halid Shop — dérivation des images d'application.

SOURCE UNIQUE : les deux logos fournis par le propriétaire.
  image/logorouge.jpg    -> logo blanc sur fond rouge
  image/logoblanche.jpg  -> logo rouge sur fond blanc

Ce script ne DESSINE rien : il recadre, détoure et redimensionne
ces deux fichiers. Relancez-le après avoir remplacé un logo :

    python3 tools/build-images.py

Dépendances : pillow, numpy
"""
from PIL import Image
import numpy as np
import os

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
IMG = os.path.join(ROOT, 'image')

RED = (226, 0, 16)
WHITE = (255, 255, 255)

SRC_ROUGE = os.path.join(IMG, 'logorouge.jpg')    # glyphe blanc sur rouge
SRC_BLANCHE = os.path.join(IMG, 'logoblanche.jpg')  # glyphe rouge sur blanc

# Zones du fichier 3508x3508 d'origine
MONO_BOX = (289, 800, 3130, 2160)   # monogramme « HS »
GLYPH_BOX = (289, 820, 1560, 2160)  # glyphe de gauche, lisible en très petit
TEXT_BOX = (289, 2230, 3130, 2700)  # « HALiDI Shop »


def alpha_from(img_rgb, bg, ink):
    """Détoure une image : le fond devient transparent, l'encre prend `ink`."""
    a = np.asarray(img_rgb).astype(np.float32)
    dist = np.abs(a - np.array(bg, dtype=np.float32)).sum(axis=2)
    alpha = np.clip((dist - 25.0) / 145.0, 0, 1)
    h, w = alpha.shape
    out = np.zeros((h, w, 4), dtype=np.uint8)
    out[..., 0], out[..., 1], out[..., 2] = ink
    out[..., 3] = (alpha * 255).astype(np.uint8)
    img = Image.fromarray(out, 'RGBA')
    return img.crop(img.getbbox())


def crop(src, box):
    return Image.open(src).convert('RGB').crop(box)


def tile(imgobj, size, pad=0.07, bg=WHITE):
    """Place un logo centré sur un carré uni (pour les favicons)."""
    canvas = Image.new('RGB', (size, size), bg)
    p = max(1, int(size * pad))
    w = size - p * 2
    h = max(1, int(w * imgobj.height / imgobj.width))
    inner = imgobj.resize((w, h), Image.LANCZOS)
    canvas.paste(inner, ((size - inner.width) // 2, (size - inner.height) // 2), inner)
    return canvas


def main():
    if not (os.path.exists(SRC_ROUGE) and os.path.exists(SRC_BLANCHE)):
        raise SystemExit('Logos source introuvables dans image/')

    # ---- 1. Logo complet, fond transparent ----
    alpha_from(crop(SRC_BLANCHE, (0, 0, 3508, 3508)), WHITE, RED).save(
        os.path.join(IMG, 'logo-complet.png'))
    alpha_from(crop(SRC_ROUGE, (0, 0, 3508, 3508)), RED, WHITE).save(
        os.path.join(IMG, 'logo-complet-blanc.png'))

    # ---- 2. Monogramme et glyphe seuls ----
    alpha_from(crop(SRC_BLANCHE, MONO_BOX), WHITE, RED).save(
        os.path.join(IMG, 'logo-mark.png'))
    alpha_from(crop(SRC_ROUGE, MONO_BOX), RED, WHITE).save(
        os.path.join(IMG, 'logo-mark-blanc.png'))
    alpha_from(crop(SRC_BLANCHE, TEXT_BOX), WHITE, RED).save(
        os.path.join(IMG, 'logo-texte.png'))
    glyph = alpha_from(crop(SRC_BLANCHE, GLYPH_BOX), WHITE, RED)

    # ---- 3. Icônes d'application : le fichier du propriétaire, redimensionné ----
    square = Image.open(SRC_ROUGE).convert('RGB')
    for s in (48, 72, 96, 128, 144, 152, 180, 192, 256, 384, 512):
        square.resize((s, s), Image.LANCZOS).save(os.path.join(IMG, f'icon-{s}.png'))
    square.resize((180, 180), Image.LANCZOS).save(
        os.path.join(IMG, 'apple-touch-icon.png'))

    # ---- 4. Maskable : logo réduit sur fond rouge (zone de sécurité) ----
    for size in (192, 512):
        canvas = Image.new('RGB', (size, size), RED)
        inner = square.resize((int(size * 0.74),) * 2, Image.LANCZOS)
        off = (size - inner.width) // 2
        canvas.paste(inner, (off, off))
        canvas.save(os.path.join(IMG, f'icon-maskable-{size}.png'))

    # ---- 5. Favicon : le glyphe, seul lisible à 16 px ----
    for size in (16, 32, 48, 64):
        tile(glyph, size).save(os.path.join(IMG, f'favicon-{size}.png'))
    tile(glyph, 32).save(os.path.join(IMG, 'icon-32.png'))
    tile(glyph, 256).save(os.path.join(IMG, 'favicon.png'))
    tile(glyph, 64).save(
        os.path.join(IMG, 'favicon.ico'), format='ICO',
        sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])

    print('Images générées depuis logorouge.jpg et logoblanche.jpg')


if __name__ == '__main__':
    main()
