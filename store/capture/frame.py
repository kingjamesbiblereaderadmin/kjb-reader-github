#!/usr/bin/env python3
"""Compose App Store promo frames on the shared KJB canvas treatment.

The shipped sets are bespoke drawings; this script reproduces the part that is
shared by all of them, so a new size (Vision Pro, Apple TV, Apple Watch) can be
built instead of redrawn:

    canvas     vertical gradient #1F0C13 -> #5E202B, exact ASC pixel size
    screenshot whole, never stretched, rounded corners, soft drop shadow
    copy       optional serif headline + subline in cream, above the shot

Usage:
    python3 frame.py --canvas 3840x2160 --shot raw.png --out framed.png
    python3 frame.py --canvas 416x496 --shot raw.png --out framed.png \
        --fit contain --inset 0.06
    python3 frame.py --canvas 1920x1080 --dir raw/ --out-dir framed/ \
        --headline "Read the KJB on the big screen" --subline "kingjamesbiblereader.com"

Nothing is upscaled beyond the source resolution unless --allow-upscale is set.
"""
import argparse
import glob
import os
import sys

from PIL import Image, ImageDraw, ImageFilter, ImageFont

BG_TOP = (31, 12, 19)      # #1F0C13
BG_BOTTOM = (94, 32, 43)   # #5E202B
CREAM = (244, 239, 230)

HERE = os.path.dirname(os.path.abspath(__file__))

SERIF_CANDIDATES = [
    # Owner 2026-12-19: the face ships with the repo, so a frame rebuilt anywhere
    # carries the same lettering and never silently falls back to a system font.
    os.path.join(HERE, "fonts", "LiberationSerif-Regular.ttf"),
    "/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf",
    "/usr/share/fonts/truetype/freefont/FreeSerif.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf",
]


def gradient(size):
    w, h = size
    img = Image.new("RGB", (1, h))
    px = img.load()
    for y in range(h):
        t = y / max(1, h - 1)
        px[0, y] = tuple(round(BG_TOP[i] + (BG_BOTTOM[i] - BG_TOP[i]) * t) for i in range(3))
    return img.resize((w, h), Image.BILINEAR)


def rounded_mask(size, radius, ss=4):
    w, h = size
    big = Image.new("L", (w * ss, h * ss), 0)
    ImageDraw.Draw(big).rounded_rectangle(
        (0, 0, w * ss - 1, h * ss - 1), radius=radius * ss, fill=255
    )
    return big.resize((w, h), Image.LANCZOS)


def shadow(alpha, blur, spread=0):
    if spread:
        alpha = alpha.filter(ImageFilter.MaxFilter(spread * 2 + 1))
    return alpha.filter(ImageFilter.GaussianBlur(blur))


def font(size):
    for path in SERIF_CANDIDATES:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def wrap(draw, text, fnt, max_w):
    words, lines, cur = text.split(), [], ""
    for word in words:
        trial = (cur + " " + word).strip()
        if draw.textlength(trial, font=fnt) <= max_w or not cur:
            cur = trial
        else:
            lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines


def compose(canvas, shot_path, inset=0.05, top=0.5, radius_frac=0.012,
            shadow_frac=0.018, headline=None, subline=None, allow_upscale=False,
            text_band=None, fit="contain"):
    cw, ch = canvas
    base = gradient((cw, ch)).convert("RGBA")
    draw = ImageDraw.Draw(base)

    pad = round(min(cw, ch) * inset)
    avail_w, avail_h = cw - pad * 2, ch - pad * 2

    # Optional copy band at the top takes its share of the canvas first.
    band_h = 0
    if headline or subline:
        band_h = round(ch * (text_band if text_band else 0.22))
        avail_h -= band_h

    shot = Image.open(shot_path).convert("RGBA")
    # Owner 2026-12-19: --fit was documented but never built. contain keeps the
    # whole shot inside the canvas, cover fills the box and centre-crops what
    # hangs over, stretch fills it exactly (only for art drawn at the right shape).
    if fit == "stretch":
        size = (avail_w, avail_h)
    else:
        scale = (max if fit == "cover" else min)(avail_w / shot.width, avail_h / shot.height)
        if not allow_upscale:
            scale = min(scale, 1.0)
        size = (max(1, round(shot.width * scale)), max(1, round(shot.height * scale)))
    shot = shot.resize(size, Image.LANCZOS)
    if fit == "cover":
        left = max(0, (size[0] - avail_w) // 2)
        over_top = max(0, (size[1] - avail_h) // 2)
        shot = shot.crop((left, over_top, left + min(size[0], avail_w),
                          over_top + min(size[1], avail_h)))
        size = shot.size

    radius = max(2, round(min(cw, ch) * radius_frac))
    alpha = rounded_mask(size, radius)
    shot.putalpha(alpha)

    x = (cw - size[0]) // 2
    span_top = band_h
    span_h = ch - band_h
    y = span_top + round((span_h - size[1]) * top)

    # Shadow first, so the shot sits on top of its own blur.
    s_alpha = shadow(alpha, blur=max(2, round(min(cw, ch) * shadow_frac)))
    layer = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
    layer.paste((0, 0, 0, 120), (x, y + round(ch * 0.004)), s_alpha)
    base = Image.alpha_composite(base, layer)
    base.paste(shot, (x, y), shot)
    draw = ImageDraw.Draw(base)

    if headline or subline:
        max_w = cw - pad * 2
        hy = round(band_h * 0.30)
        if headline:
            fnt = font(max(14, round(ch * 0.055)))
            for line in wrap(draw, headline, fnt, max_w):
                w = draw.textlength(line, font=fnt)
                draw.text(((cw - w) / 2, hy), line, font=fnt, fill=CREAM)
                hy += round(ch * 0.068)
        if subline:
            fnt2 = font(max(12, round(ch * 0.030)))
            for line in wrap(draw, subline, fnt2, max_w):
                w = draw.textlength(line, font=fnt2)
                draw.text(((cw - w) / 2, hy + round(ch * 0.012)), line, font=fnt2,
                          fill=CREAM + (215,))
                hy += round(ch * 0.040)

    return base.convert("RGB")


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--canvas", required=True, help="WxH, e.g. 3840x2160")
    ap.add_argument("--shot", help="single raw screenshot")
    ap.add_argument("--out", help="output path for --shot")
    ap.add_argument("--dir", help="folder of raw screenshots")
    ap.add_argument("--out-dir", help="output folder for --dir")
    ap.add_argument("--inset", type=float, default=0.05,
                    help="margin as a fraction of the shorter side (default 0.05)")
    ap.add_argument("--top", type=float, default=0.5,
                    help="vertical position of the shot, 0 = flush top (default 0.5)")
    ap.add_argument("--radius", type=float, default=0.012,
                    help="corner radius as a fraction of the shorter side")
    ap.add_argument("--shadow", type=float, default=0.018,
                    help="shadow blur as a fraction of the shorter side")
    ap.add_argument("--headline", help="optional headline text")
    ap.add_argument("--subline", help="optional second line")
    ap.add_argument("--text-band", type=float, default=0.22,
                    help="share of the canvas given to the copy block")
    ap.add_argument("--allow-upscale", action="store_true")
    ap.add_argument("--fit", choices=("contain", "cover", "stretch"), default="contain",
                    help="how the shot meets the canvas: contain leaves margins, "
                         "cover fills and centre-crops, stretch fills exactly")
    args = ap.parse_args()

    try:
        cw, ch = (int(v) for v in args.canvas.lower().split("x"))
    except ValueError:
        sys.exit("--canvas must look like 3840x2160")

    kw = dict(inset=args.inset, top=args.top, radius_frac=args.radius,
              shadow_frac=args.shadow, headline=args.headline,
              subline=args.subline, allow_upscale=args.allow_upscale,
              text_band=args.text_band, fit=args.fit)

    if args.shot:
        if not args.out:
            sys.exit("--shot needs --out")
        compose((cw, ch), args.shot, **kw).save(args.out, optimize=True)
        print(f"{args.out}  {cw}x{ch}")
        return

    if args.dir and args.out_dir:
        os.makedirs(args.out_dir, exist_ok=True)
        files = sorted(f for f in glob.glob(os.path.join(args.dir, "*"))
                       if f.lower().endswith((".png", ".jpg", ".jpeg")))
        if not files:
            sys.exit(f"no images in {args.dir}")
        for f in files:
            name = os.path.splitext(os.path.basename(f))[0] + ".png"
            compose((cw, ch), f, **kw).save(os.path.join(args.out_dir, name), optimize=True)
            print(f"{os.path.join(args.out_dir, name)}  {cw}x{ch}")
        return

    sys.exit("give either --shot/--out or --dir/--out-dir")


if __name__ == "__main__":
    main()
