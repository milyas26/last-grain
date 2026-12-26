"""Membuat bahan permukaan game di Blender: relief 3D dipanggang jadi tekstur warna, relief, dan kekasaran.

  /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python-exit-code 1 -P app/art/bahan.py -- [nama ...]

Tanpa nama, semua bahan dibuat. Hasilnya di app/src/assets/bahan:
  NAMA-w.webp warna (dikalikan dengan warna benda), NAMA-n.webp relief, NAMA-k.webp R teduh celah, G kekasaran.
"""
import os
import sys

import bpy
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "src", "assets", "bahan")


def grid(n):
    a = (np.arange(n) + 0.5) / n
    return np.meshgrid(a, a)


def noise(n, seed, low, high, power=1.0, stretch=(1, 1)):
    """Derau yang bersambung di tepinya, -1 sampai 1. `low` dan `high` jumlah gelombang per petak."""
    white = np.fft.fft2(np.random.default_rng(seed).standard_normal((n, n)))
    f = np.fft.fftfreq(n, 1 / n)
    fx, fy = np.meshgrid(f * stretch[0], f * stretch[1])
    k = np.hypot(fx, fy)
    gain = np.where((k >= low) & (k <= high), 1 / np.maximum(k, 1e-6) ** power, 0)
    v = np.real(np.fft.ifft2(white * gain))
    return np.clip(v / (v.std() * 2.5), -1, 1)


def step(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def cells(x, y, pts):
    """Jarak ke titik terdekat, kedua terdekat, dan nomor titiknya, bersambung di tepi."""
    f1 = np.full(x.shape, 9.0)
    f2 = np.full(x.shape, 9.0)
    who = np.zeros(x.shape, int)
    for i, (px, py) in enumerate(pts):
        dx = np.abs(x % 1 - px)
        dy = np.abs(y % 1 - py)
        d = np.hypot(np.minimum(dx, 1 - dx), np.minimum(dy, 1 - dy))
        near = d < f1
        f2 = np.where(near, f1, np.minimum(f2, d))
        f1 = np.where(near, d, f1)
        who = np.where(near, i, who)
    return f1, f2, who


def jittered(rng, m, shake=0.8):
    a = np.arange(m)
    gx, gy = np.meshgrid(a, a)
    p = np.stack([gx.ravel(), gy.ravel()], 1) + 0.5 + (rng.random((m * m, 2)) - 0.5) * shake
    return (p / m) % 1


def stones(n, x, y, rng, count, size, tall):
    """Kerikil setengah terpendam. Mengembalikan tinggi, topeng, dan nomor batunya."""
    h = np.zeros((n, n))
    mask = np.zeros((n, n))
    tone = np.zeros((n, n))
    for _ in range(count):
        px, py, a = rng.random(3)
        r = size[0] + (size[1] - size[0]) * rng.random() ** 2.5
        dx = (x - px + 0.5) % 1 - 0.5
        dy = (y - py + 0.5) % 1 - 0.5
        c, s = np.cos(a * 6.3), np.sin(a * 6.3)
        u, v = (dx * c + dy * s) / r, (dy * c - dx * s) / (r * (0.55 + 0.4 * rng.random()))
        d = (np.abs(u) ** 2.4 + np.abs(v) ** 2.4) ** (1 / 2.4)
        dome = np.sqrt(np.clip(1 - d * d, 0, 1)) * r * tall
        top = dome > h
        h = np.where(top, dome, h)
        mask = np.where(top & (d < 1), 1, mask)
        tone = np.where(top & (d < 1), rng.random(), tone)
    return h, mask, tone


def tint(base, *layers):
    """Warna dasar lalu lapisan (topeng, warna)."""
    c = np.ones(layers[0][0].shape + (3,)) * np.array(base)
    for m, col in layers:
        c = c * (1 - m[..., None]) + np.array(col) * m[..., None]
    return c


def tanah():
    n = 1024
    x, y = grid(n)
    rng = np.random.default_rng(4)
    lumps = noise(n, 1, 2, 14, 1.3)
    clods = noise(n, 2, 14, 90, 0.9)
    grit = noise(n, 3, 90, 420, 0.3)
    peb, on, tone = stones(n, x, y, rng, 210, (0.004, 0.02), 0.8)
    h = lumps * 0.010 + np.maximum(clods, -0.2) * 0.0065 + grit * 0.0018
    h = np.where(on > 0, np.maximum(h, 0) + peb, h)
    c = tint((0.86, 0.82, 0.77), (step(0.1, 0.9, -clods) * 0.5, (0.55, 0.45, 0.36)), (step(0.2, 1, lumps) * 0.4, (0.98, 0.95, 0.9)))
    c = c * (1 + grit * 0.13)[..., None]
    c = np.where(on[..., None] > 0, (0.62 + 0.4 * tone)[..., None] * np.array([0.98, 0.97, 0.98]) * (1 + clods * 0.1)[..., None], c)
    return h, c, np.where(on > 0, 0.72, 0.95 - 0.06 * lumps), 1


def pasir():
    n = 1024
    x, y = grid(n)
    rng = np.random.default_rng(8)
    warp = noise(n, 5, 1, 6, 1.6)
    wave = np.sin((y * 11 + warp * 0.9) * 2 * np.pi)
    wave = 0.5 + 0.5 * wave - 0.18 * np.cos((y * 11 + warp * 0.9) * 4 * np.pi)
    grain = noise(n, 6, 110, 500, 0.1)
    soft = noise(n, 7, 3, 30, 1.2)
    peb, on, tone = stones(n, x, y, rng, 46, (0.003, 0.01), 0.7)
    h = wave * 0.0085 * (0.7 + 0.3 * warp) + soft * 0.006 + grain * 0.0016
    h = np.where(on > 0, h + peb, h)
    c = tint((0.93, 0.9, 0.84), (step(0.35, 0, wave) * 0.35, (0.78, 0.7, 0.58)), (step(0.45, 1, grain) * 0.6, (1.0, 0.99, 0.96)), (step(0.5, 1, -grain) * 0.45, (0.6, 0.5, 0.4)))
    c = np.where(on[..., None] > 0, tint((1.0, 0.95, 0.9), (tone, (0.8, 0.66, 0.6))), c)
    return h, c, np.where(on > 0, 0.45, 0.93 - 0.1 * step(0.6, 1, grain)), 1


def lumpur():
    n = 1024
    x, y = grid(n)
    rng = np.random.default_rng(12)
    wx, wy = noise(n, 9, 3, 26, 1.2) * 0.016, noise(n, 10, 3, 26, 1.2) * 0.016
    f1, f2, who = cells(x + wx, y + wy, jittered(rng, 7, 0.95))
    gap = f2 - f1
    f1b, f2b, _ = cells(x + wx * 1.4, y + wy * 1.4, jittered(rng, 17, 0.95))
    fine = f2b - f1b
    plate = step(0.0, 0.016, gap)
    curl = np.exp(-gap / 0.02) * plate
    level = rng.random(49)[who]
    clods = noise(n, 11, 16, 120, 0.9)
    grit = noise(n, 13, 120, 460, 0.3)
    hair = 1 - step(0.0, 0.005, fine)
    h = plate * (0.02 + level * 0.006) + curl * 0.006 + clods * 0.0032 + grit * 0.0012 - hair * plate * 0.003
    c = tint((0.88, 0.83, 0.76), (step(-0.2, 1, clods) * 0.35, (0.98, 0.94, 0.88)), (hair * plate * 0.4, (0.55, 0.44, 0.34)), (1 - plate, (0.34, 0.26, 0.2)))
    c = c * (0.92 + 0.12 * level)[..., None] * (1 + grit * 0.08)[..., None]
    return h, c, 0.94 - 0.12 * curl, 1


def paving():
    n = 1024
    x, y = grid(n)
    rng = np.random.default_rng(16)
    wob = noise(n, 14, 4, 40, 1.0) * 0.0035
    row = np.floor((y + wob) * 8).astype(int) % 8
    u = (x + wob + (row % 2) * 0.125) * 4
    col = np.floor(u).astype(int) % 4
    fx, fy = (u % 1 - 0.5) / 4, ((y + wob) * 8 % 1 - 0.5) / 8
    # Kotak bersudut bulat: jarak ke tepi batu.
    hw, hh, r = 0.1195, 0.0565, 0.014
    qx, qy = np.abs(fx) - hw + r, np.abs(fy) - hh + r
    edge = -(np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r)
    chips = noise(n, 15, 12, 60, 0.8)
    edge = edge - np.maximum(chips - 0.35, 0) * 0.012
    stone = step(0.0, 0.004, edge)
    dome = np.sqrt(np.clip(edge / 0.013, 0, 1))
    ids = row * 4 + col
    lift, tone, lean = rng.random(32)[ids], rng.random(32)[ids], (rng.random(32)[ids] - 0.5)
    pits = noise(n, 17, 40, 200, 0.7)
    wide = noise(n, 18, 3, 24, 1.3)
    grit = noise(n, 19, 150, 480, 0.2)
    h = stone * (dome * 0.012 + lift * 0.004 + lean * fx * 0.05 + wide * 0.002 - np.maximum(pits - 0.6, 0) * 0.008) + grit * 0.0008 + (1 - stone) * pits * 0.002
    c = tint((0.87, 0.85, 0.82), (step(0.1, 1, wide) * 0.4, (0.72, 0.68, 0.64)), (step(0.55, 1, pits) * 0.3, (0.62, 0.57, 0.53)), (step(0.4, 0, dome) * 0.35, (0.98, 0.96, 0.92)), (1 - stone, (0.5, 0.42, 0.34)))
    c = c * (0.8 + 0.3 * tone)[..., None] * (1 + grit * 0.1)[..., None]
    return h, c, np.where(stone > 0.5, 0.78 - 0.14 * step(0.6, 1, dome) + 0.1 * wide, 0.97), 1


def grain(n, seed, x, y, knots):
    """Serat kayu sejajar V, melengkung mengitari mata kayu."""
    pull = noise(n, seed, 1, 6, 1.4, (1, 3)) * 0.02
    eye = np.zeros((n, n))
    for kx, ky, kr in knots:
        dx, dy = (x - kx + 0.5) % 1 - 0.5, ((y - ky + 0.5) % 1 - 0.5) * 0.45
        d = np.hypot(dx, dy) / kr
        pull += np.sign(dx) * kr * 0.75 * np.exp(-d * d * 0.35) * np.minimum(np.abs(dx) / (kr * 0.4), 1)
        eye = np.maximum(eye, step(1.0, 0.7, d))
    rng = np.random.default_rng(seed)
    lines = 0
    for k, amp in ((9, 0.8), (17, 0.55), (31, 0.4), (58, 0.25)):
        lines = lines + amp * np.sin(((x - pull) * k + rng.random()) * 2 * np.pi)
    fiber = noise(n, seed + 1, 26, 480, 0.35, (1, 26))
    return lines / 2, fiber, eye


def split(n, seed, amount):
    v = noise(n, seed, 8, 90, 0.9, (1, 14))
    return step(amount, amount + 0.12, v)


def kayu():
    n = 512
    x, y = grid(n)
    lines, fiber, eye = grain(n, 20, x, y, [(0.3, 0.32, 0.03), (0.74, 0.8, 0.022)])
    crack = split(n, 23, 0.86)
    h = lines * 0.0035 + fiber * 0.0035 - crack * 0.014 + eye * 0.004
    c = tint((0.92, 0.88, 0.83), (step(0.0, 0.9, -lines) * 0.5, (0.66, 0.54, 0.43)), (step(0.1, 1, -fiber) * 0.45, (0.6, 0.48, 0.38)), (eye * 0.75, (0.42, 0.29, 0.2)), (crack * 0.85, (0.26, 0.18, 0.13)))
    return h, c, 0.84 + 0.1 * fiber, 1


def papan():
    n = 512
    x, y = grid(n)
    k = np.floor(x * 4).astype(int)
    h = np.zeros((n, n))
    c = np.zeros((n, n, 3))
    rng = np.random.default_rng(30)
    for i in range(4):
        lines, fiber, eye = grain(n, 31 + i * 5, x, y, [((i + 0.35 + 0.3 * rng.random()) / 4, rng.random(), 0.018)])
        on = k == i
        tone = 0.86 + 0.18 * rng.random()
        ch = lines * 0.0026 + fiber * 0.0026 + eye * 0.003 + rng.random() * 0.005
        cc = tint((0.93, 0.9, 0.86), (step(0.0, 0.9, -lines) * 0.4, (0.7, 0.6, 0.5)), (step(0.1, 1, -fiber) * 0.4, (0.64, 0.54, 0.45)), (eye * 0.65, (0.46, 0.34, 0.26))) * tone
        h[on], c[on] = ch[on], cc[on]
    edge = np.minimum(x * 4 % 1, 1 - x * 4 % 1) / 4
    gap = 1 - step(0.002, 0.007, edge)
    h = h - gap * 0.022 - (1 - step(0.0, 0.016, edge)) * 0.004
    c = c * (1 - gap * 0.75)[..., None]
    return h, c, np.full((n, n), 0.86), 1


def kulit():
    n = 512
    x, y = grid(n)
    rng = np.random.default_rng(50)
    wx = noise(n, 51, 2, 14, 1.2) * 0.035
    pts = np.stack([(np.repeat(np.arange(9), 4) + rng.random(36) * 0.7) / 9, rng.random(36)], 1)
    # Lempeng memanjang: sumbu V dimampatkan supaya selnya tegak.
    f1 = np.full((n, n), 9.0)
    f2 = np.full((n, n), 9.0)
    for px, py in pts:
        dx = (x + wx - px + 0.5) % 1 - 0.5
        dy = ((y + wx * 0.5 - py + 0.5) % 1 - 0.5) * 0.3
        d = np.hypot(dx, dy)
        f2 = np.where(d < f1, f1, np.minimum(f2, d))
        f1 = np.minimum(f1, d)
    gap = f2 - f1
    plate = step(0.0, 0.03, gap)
    rough = noise(n, 52, 10, 120, 0.8, (1, 3))
    fine = noise(n, 53, 60, 250, 0.4, (1, 4))
    h = plate * 0.035 + plate * rough * 0.009 + fine * 0.003
    c = tint((0.9, 0.85, 0.8), (step(0.0, 1, -rough) * 0.5, (0.62, 0.52, 0.44)), (step(0.3, 1, rough) * 0.35, (1.0, 0.97, 0.92)), ((1 - plate) * 0.9, (0.3, 0.22, 0.17)))
    return h, c * (1 + fine * 0.12)[..., None], np.full((n, n), 0.95), 1


def batu():
    n = 512
    x, y = grid(n)
    big = noise(n, 60, 1, 10, 1.5)
    ridge = 1 - np.abs(noise(n, 61, 2, 40, 1.2)) * 2
    pits = noise(n, 62, 20, 120, 0.7)
    grit = noise(n, 63, 80, 250, 0.2)
    vein = (1 - step(0.0, 0.035, np.abs(noise(n, 64, 2, 24, 1.5)))) * step(0.0, 0.5, noise(n, 66, 1, 5, 1.2))
    lichen = step(0.35, 0.6, noise(n, 65, 3, 40, 1.0)) * step(-0.1, 0.5, pits)
    h = big * 0.02 + np.maximum(ridge, 0) * 0.008 - np.maximum(pits - 0.3, 0) * 0.016 + grit * 0.0022 - vein * 0.008
    c = tint((0.86, 0.85, 0.83), (step(0, 1, big) * 0.35, (0.98, 0.97, 0.94)), (step(0.2, 1, pits) * 0.5, (0.55, 0.53, 0.5)), (vein * 0.5, (0.5, 0.47, 0.44)), (lichen * 0.45, (0.82, 0.86, 0.66)))
    return h, c * (1 + grit * 0.16)[..., None], 0.9 - 0.08 * grit, 1


def daun():
    """Satu lembar utuh: U dari pangkal ke ujung, tulang tengah di V = 0,5."""
    n = 512
    x, y = grid(n)
    v = np.abs(y - 0.5) * 2
    side = (y > 0.5) * 0.045
    # Tulang cabang melengkung ke arah ujung.
    lane = (x + side - 0.2 * v ** 0.8 - 0.12 * v * v) * 10
    t = np.abs(lane % 1 - 0.5) * 2
    taper = np.clip(1.15 - v, 0.15, 1)
    branch = np.exp(-(((1 - t) / (0.09 * taper + 0.025)) ** 2)) * step(1.0, 0.85, v)
    mid = np.exp(-((np.abs(y - 0.5) / (0.017 * (1.25 - x) + 0.002)) ** 2))
    rng = np.random.default_rng(70)
    f1, f2, _ = cells(x + noise(n, 71, 6, 40, 1) * 0.006, y, jittered(rng, 30, 0.9))
    net = 1 - step(0.0, 0.007, f2 - f1)
    puff = np.sin(np.clip(t, 0, 1) * np.pi / 2)
    soft = noise(n, 72, 2, 14, 1.3)
    fine = noise(n, 73, 40, 250, 0.5)
    h = puff * -0.013 + branch * 0.012 + mid * 0.028 + net * 0.0016 + soft * 0.012 + fine * 0.001
    age = step(0.2, 0.75, noise(n, 74, 3, 60, 1.1))
    rim = step(0.72, 1.0, np.maximum(v, np.abs(x * 2 - 1)))
    spot = step(0.78, 0.9, noise(n, 75, 9, 60, 0.9))
    c = tint((0.88, 0.86, 0.82), (step(0, 1, soft) * 0.4, (1.0, 0.98, 0.92)), (net * 0.22, (0.7, 0.62, 0.5)), (age * 0.3, (0.68, 0.56, 0.44)), (rim * 0.4, (0.62, 0.48, 0.36)), (spot * 0.4, (0.45, 0.32, 0.23)), (branch * 0.6, (0.62, 0.48, 0.34)), (mid * 0.7, (0.6, 0.44, 0.3)))
    return h, c * (1 + fine * 0.06)[..., None], 0.62 + 0.2 * age + 0.1 * net, 0


def goni():
    n = 512
    x, y = grid(n)
    k = 12
    wob = noise(n, 80, 2, 20, 1.0) * 0.006
    u, v = (x + wob) * k, (y + wob) * k
    turn = np.where((np.floor(u) + np.floor(v)) % 2 == 0, 1, -1)
    fu, fv = u % 1 - 0.5, v % 1 - 0.5
    fat = noise(n, 81, 3, 30, 0.8) * 0.06
    up = np.sqrt(np.clip(1 - (fu / (0.44 + fat)) ** 2, 0, 1)) * (0.55 + 0.45 * turn * np.cos(fv * np.pi))
    over = np.sqrt(np.clip(1 - (fv / (0.44 + fat)) ** 2, 0, 1)) * (0.55 - 0.45 * turn * np.cos(fu * np.pi))
    warp = up > over
    thread = np.maximum(up, over)
    twist = np.where(warp, np.sin((v * 3 + fu * 3) * 2 * np.pi), np.sin((u * 3 + fv * 3) * 2 * np.pi))
    fuzz = noise(n, 82, 60, 250, 0.3)
    h = thread * 0.026 + twist * 0.0016 * (thread > 0.2) + fuzz * 0.0018
    tone = noise(n, 83, 2, 20, 0.9)
    c = tint((0.93, 0.89, 0.82), (step(0.6, 0.15, thread), (0.36, 0.27, 0.18)), (step(0.1, 1, tone) * 0.3, (0.76, 0.66, 0.52)))
    return h, c * (1 + fuzz * 0.12 + twist * 0.04)[..., None], np.full((n, n), 0.95), 1


def remah():
    """Kulit roti: pori-pori besar dan kecil."""
    n = 256
    x, y = grid(n)
    rng = np.random.default_rng(90)
    f1, _, who = cells(x, y, jittered(rng, 9, 1))
    size = (0.02 + 0.035 * rng.random(81))[who]
    pore = step(1.0, 0.55, f1 / size)
    f1b, _, _ = cells(x, y, jittered(rng, 22, 1))
    small = step(0.016, 0.008, f1b)
    lump = noise(n, 91, 2, 30, 1.0)
    h = lump * 0.018 - pore * 0.03 - small * 0.01
    c = tint((0.95, 0.93, 0.9), (step(0, 1, lump) * 0.3, (0.8, 0.7, 0.58)), (small * 0.2, (0.72, 0.58, 0.44)), (pore * 0.3, (0.66, 0.5, 0.36)))
    return h, c, 0.86 - 0.06 * lump, 1


def kacang():
    """Kulit kacang: alur memanjang dengan lekuk di antaranya."""
    n = 256
    x, y = grid(n)
    wob = noise(n, 95, 2, 10, 1.2)
    long = np.abs(((x + wob * 0.012) * 8) % 1 - 0.5) * 2
    across = np.abs(((y + np.floor((x + wob * 0.012) * 8) * 0.37 + wob * 0.02) * 6) % 1 - 0.5) * 2
    rib = step(0.7, 0.98, long)
    bar = step(0.72, 0.98, across) * 0.75
    net = np.maximum(rib, bar)
    fine = noise(n, 96, 20, 120, 0.6)
    h = net * 0.035 + fine * 0.004
    c = tint((0.86, 0.8, 0.72), (net * 0.7, (1.0, 0.96, 0.9)), (step(0, 1, -fine) * 0.25, (0.62, 0.5, 0.38)))
    return h, c, np.full((n, n), 0.88), 1


ALL = {f.__name__: f for f in (tanah, pasir, lumpur, paving, kayu, papan, kulit, batu, daun, goni, remah, kacang)}


def relief(h, wrap):
    """Jaring rapat setinggi `h`, dilebihkan di tepinya supaya teduhnya ikut bersambung."""
    n = h.shape[0]
    b = n // 10 if wrap else 0
    z = np.pad(h, b, mode="wrap") if b else h
    m = z.shape[0]
    a = (np.arange(m) - b + 0.5) / n
    gx, gy = np.meshgrid(a, a)
    co = np.stack([gx, gy, z], -1).reshape(-1, 3).astype(np.float32)
    i = np.arange((m - 1) * m).reshape(m - 1, m)[:, :-1].ravel()
    quads = np.stack([i, i + 1, i + m + 1, i + m], 1).astype(np.int32)
    me = bpy.data.meshes.new("relief")
    me.vertices.add(len(co))
    me.vertices.foreach_set("co", co.ravel())
    me.loops.add(quads.size)
    me.loops.foreach_set("vertex_index", quads.ravel())
    me.polygons.add(len(quads))
    me.polygons.foreach_set("loop_start", np.arange(0, quads.size, 4, dtype=np.int32))
    me.polygons.foreach_set("use_smooth", np.ones(len(quads), dtype=bool))
    me.update(calc_edges=True)
    o = bpy.data.objects.new("relief", me)
    bpy.context.collection.objects.link(o)
    return o


def picture(name, n, data=True):
    im = bpy.data.images.new(name, n, n, alpha=False, float_buffer=False)
    im.colorspace_settings.name = "Non-Color" if data else "sRGB"
    return im


def write(im, path, quality):
    s = bpy.context.scene.render.image_settings
    s.file_format, s.color_mode, s.quality = "WEBP", "RGB", quality
    im.file_format = "WEBP"
    im.filepath_raw = path
    im.save(quality=quality)


def bake(name, make):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.world = bpy.data.worlds.new("w")
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    h, color, rough, wrap = make()
    n = h.shape[0]
    h = h - h.min()
    high = relief(h, wrap)
    top = float(h.max())
    me = bpy.data.meshes.new("low")
    me.from_pydata([(0, 0, 0), (1, 0, 0), (1, 1, 0), (0, 1, 0)], [], [(0, 1, 2, 3)])
    uv = me.uv_layers.new(name="UVMap")
    for i, co in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
        uv.data[i].uv = co
    low = bpy.data.objects.new("low", me)
    bpy.context.collection.objects.link(low)
    mat = bpy.data.materials.new("low")
    mat.use_nodes = True
    node = mat.node_tree.nodes.new("ShaderNodeTexImage")
    mat.node_tree.nodes.active = node
    me.materials.append(mat)
    high.select_set(True)
    low.select_set(True)
    bpy.context.view_layer.objects.active = low
    args = dict(use_selected_to_active=True, cage_extrusion=top + 0.05, max_ray_distance=top * 2 + 0.1, margin=0)

    normal = picture("n", n)
    node.image = normal
    sc.cycles.samples = 1
    bpy.ops.object.bake(type="NORMAL", **args)
    shade = picture("ao", n)
    node.image = shade
    sc.cycles.samples = 48
    sc.world.light_settings.distance = 0.06
    bpy.ops.object.bake(type="AO", **args)

    ao = np.empty(n * n * 4, np.float32)
    shade.pixels.foreach_get(ao)
    ao = ao.reshape(n, n, 4)[..., 0]
    # Warna dirata-ratakan ke terang yang sama, karena warna aslinya datang dari benda di game.
    color = np.clip(color, 0.02, None) * (0.7 + 0.3 * ao)[..., None]
    lin = np.clip(color, 0, 1) ** 2.2
    lin = np.clip(lin * (0.74 / lin.mean()), 0, 1)
    px = np.ones((n, n, 4), np.float32)
    px[..., :3] = lin ** (1 / 2.2)
    im = picture("w", n, data=False)
    im.pixels.foreach_set(px.ravel())
    # Teduh dan kekasaran cukup setengah ukuran.
    half = lambda v: v.reshape(n // 2, 2, n // 2, 2).mean((1, 3))
    pk = np.zeros((n // 2, n // 2, 4), np.float32)
    pk[..., 0], pk[..., 1], pk[..., 3] = half(ao), half(np.clip(rough, 0.04, 1)), 1
    k = picture("k", n // 2)
    k.pixels.foreach_set(pk.ravel())
    nr = np.empty(n * n * 4, np.float32)
    normal.pixels.foreach_get(nr)
    nr = nr.reshape(n, n, 4)
    print(f"@@ {name} miring {np.abs(nr[..., :2] - 0.5).mean() * 2:.3f} teduh {ao.mean():.2f} kosong {(nr[..., 2] < 0.05).mean():.4f}")
    write(im, os.path.join(OUT, f"{name}-w.webp"), 60)
    write(normal, os.path.join(OUT, f"{name}-n.webp"), 50 if n > 512 else 66)
    write(k, os.path.join(OUT, f"{name}-k.webp"), 40)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    want = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for key in want or ALL:
        bake(key, ALL[key])
