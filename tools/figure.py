"""ボスの部品を glb に書き出す道具。色のほかに、質感の描き分けに使う値を頂点に持たせる。

_spine : 部品に沿った長さ, 周りの角度の cos, sin（うろこ・毛並みの向き）, 毛の流れる向き
_skin  : 材質の番号, 隣の部品とのすき間の陰(0-255), 1周に並ぶうろこの数, 毛足の長さ(0なら生やさない)

材質の番号は src/components/bossSkin.ts と同じ並びにする。
"""
import json, struct
from math import sin, cos, pi, sqrt, atan2
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

# belly〜pearl はリュウガが使う番号
KINDS = ['vinyl', 'gold', 'cloth', 'scale', 'fur', 'gloss', 'wet', 'horn', 'paper', 'glow', 'lacquer', 'cloud', 'wood', 'hair', 'belly', 'mane', 'porcelain', 'pearl', 'felt', 'silk', 'leather', 'leaf', 'shine', 'lamp', 'flame']
LONGEST = .2  # 毛足の長さの上限


def normals(verts, faces):
    """同じ位置の頂点（球の極など）は1つとみなして、なめらかな向きを出す。"""
    v = np.array(verts, float)
    keys = {}
    same = np.array([keys.setdefault(tuple(np.round(p, 6)), len(keys)) for p in v])
    total = np.zeros((len(keys), 3))
    for a, b, c, d in faces:
        n = np.cross(v[c] - v[a], v[d] - v[b])
        for i in {same[a], same[b], same[c], same[d]}:
            total[i] += n
    n = total[same]
    return n / np.maximum(1e-12, np.linalg.norm(n, axis=1))[:, None]


def hide(parts):
    """同じ部品の中に完全に埋まっていて、動いても見えない面を捨てる。"""
    ways = [Vector((x, y, z)).normalized() for x in (-1, .1, 1) for y in (-1, .13, 1) for z in (-1, .17, 1)]
    for part in parts.values():
        if not part['v']: continue
        verts = [Vector(p) for p in part['v']]
        tree = BVHTree.FromPolygons(verts, part['f'])
        def inside(p, n):
            for way in ways:
                hit = tree.ray_cast(p + n * .006, way)
                if hit[0] is None or hit[1].dot(way) <= 0: return False
            return True
        buried = [inside(p, Vector(n)) for p, n in zip(verts, part['n'])]
        faces = [f for f in part['f'] if not all(buried[i] for i in f)]
        used = sorted({i for f in faces for i in f})
        place = {old: new for new, old in enumerate(used)}
        part['f'] = [tuple(place[i] for i in f) for f in faces]
        for key in ('v', 'n', 'color', 'kind', 'spine', 'count', 'coat'): part[key] = [part[key][i] for i in used]


def shade(parts, reach=.62, rays=40):
    """部品どうしのすき間にたまる陰。動かす前の姿で、近くの物だけを数える。"""
    verts, faces = [], []
    for part in parts.values():
        base = len(verts)
        verts += part['v']
        faces += [tuple(base + i for i in f) for f in part['f']]
    tree = BVHTree.FromPolygons([Vector(p) for p in verts], faces)
    fan = []
    for i in range(rays):
        r, a = sqrt((i + .5) / rays), i * 2.39996
        fan.append((r * cos(a), r * sin(a), sqrt(max(0, 1 - r * r))))
    for part in parts.values():
        out = []
        for p, n in zip(part['v'], part['n']):
            n = Vector(n)
            x = n.orthogonal().normalized()
            y = n.cross(x)
            start, dark = Vector(p) + n * .012, 0
            for a, b, c in fan:
                hit = tree.ray_cast(start, x * a + y * b + n * c, reach)
                if hit[0] is not None:
                    dark += 1 - hit[3] / reach
            out.append(1 - dark / rays)
        part['ao'] = out


def comb(n, way):
    """毛の流れる向きを、面の上の角度(-1〜1)で表す。基準の取り方は furCoat.ts と同じ。"""
    n = Vector(n).normalized()
    x = Vector((1, 0, 0) if abs(n.y) > .98 else (0, 1, 0)).cross(n).normalized()
    y = n.cross(x)
    return atan2(Vector(way).dot(y), Vector(way).dot(x)) / pi


def linear(col):
    c = np.array([int(col[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def write(path, parts, nested=('Eye', 'Brow', 'Mouth')):
    """parts: 名前 → {origin, v, f, color, kind, spine, count, n, ao}。画面の軸（y が上）のまま書く。"""
    blob, views, accessors, meshes, nodes = b'', [], [], [], []
    names = list(parts)
    face = parts['Face']['origin']

    def view(data, target, stride=None):
        nonlocal blob
        blob += b'\0' * (-len(blob) % 4)
        views.append({'buffer': 0, 'byteOffset': len(blob), 'byteLength': len(data), 'target': target, **({'byteStride': stride} if stride else {})})
        blob += data
        return len(views) - 1

    for name in names:
        part = parts[name]
        o = np.array(part['origin'], float)
        at = o - np.array(face) if name.startswith(nested) else o
        node = {'name': name, 'translation': [float(x) for x in at]}
        nodes.append(node)
        if not part['v']:
            continue
        n = len(part['v'])
        row = np.zeros(n, dtype=[('p', '<f4', 3), ('n', 'i1', 4), ('c', '<u2', 4), ('s', '<i2', 4), ('k', 'u1', 4)])
        row['p'] = np.array(part['v']) - o
        row['n'][:, :3] = np.round(np.array(part['n']) * 127)
        row['c'][:, :3] = np.round(np.array([linear(c) for c in part['color']]) * 65535)
        row['c'][:, 3] = 65535
        spine = np.array(part['spine'])
        row['s'][:, 0] = np.round(np.clip(spine[:, 0] / 16, -1, 1) * 32767)
        row['s'][:, 1:3] = np.round(spine[:, 1:3] * 32767)
        row['k'][:, 0] = [KINDS.index(k) for k in part['kind']]
        row['k'][:, 1] = np.round(np.clip(part['ao'], 0, 1) * 255)
        row['k'][:, 2] = np.clip(part['count'], 0, 255)
        for i, coat in enumerate(part['coat']):
            if coat and coat[0] > .002:
                row['s'][i, 3] = round(comb(part['n'][i], coat[1]) * 32767)
                row['k'][i, 3] = min(255, round(coat[0] / LONGEST * 255))
        first = len(accessors)
        for key, kind, shape, unit in [('p', 5126, 'VEC3', False), ('n', 5120, 'VEC3', True), ('c', 5123, 'VEC4', True), ('s', 5122, 'VEC4', True), ('k', 5121, 'VEC4', False)]:
            # 値の種類ごとに分けて置く。混ぜると three.js が種類の数だけ同じデータを GPU に送ってしまう
            data = row[key].copy()
            item = {'bufferView': view(data.tobytes(), 34962, 4 if key == 'n' else None), 'componentType': kind, 'count': n, 'type': shape}
            if unit: item['normalized'] = True
            if key == 'p':
                item['min'] = [float(x) for x in row['p'].min(0)]
                item['max'] = [float(x) for x in row['p'].max(0)]
            accessors.append(item)
        tris, v = [], np.round(np.array(part['v']), 6)
        for a, b, c, d in part['f']:
            for t in ((a, b, c), (a, c, d)):
                if not any((v[t[i]] == v[t[i - 1]]).all() for i in range(3)): tris.append(t)
        index = np.array(tris, '<u2' if n < 65536 else '<u4').ravel()
        accessors.append({'bufferView': view(index.tobytes(), 34963), 'componentType': 5123 if n < 65536 else 5125, 'count': len(index), 'type': 'SCALAR'})
        meshes.append({'name': name, 'primitives': [{'attributes': {'POSITION': first, 'NORMAL': first + 1, 'COLOR_0': first + 2, '_SPINE': first + 3, '_SKIN': first + 4}, 'indices': first + 5, 'material': 0}]})
        node['mesh'] = len(meshes) - 1
    inner = [i for i, n in enumerate(names) if n.startswith(nested)]
    nodes[names.index('Face')]['children'] = inner
    blob += b'\0' * (-len(blob) % 4)
    doc = {'asset': {'version': '2.0', 'generator': 'tools/figure.py'}, 'extensionsUsed': ['KHR_mesh_quantization'], 'extensionsRequired': ['KHR_mesh_quantization'],
           'scene': 0, 'scenes': [{'nodes': [i for i in range(len(names)) if i not in inner]}], 'nodes': nodes, 'meshes': meshes,
           'materials': [{'name': 'Festival', 'pbrMetallicRoughness': {'metallicFactor': 0, 'roughnessFactor': .5}}],
           'accessors': accessors, 'bufferViews': views, 'buffers': [{'byteLength': len(blob)}]}
    head = json.dumps(doc, separators=(',', ':')).encode()
    head += b' ' * (-len(head) % 4)
    path.write_bytes(struct.pack('<4sII', b'glTF', 2, 28 + len(head) + len(blob)) + struct.pack('<I4s', len(head), b'JSON') + head + struct.pack('<I4s', len(blob), b'BIN\0') + blob)
    count = sum(a['count'] // 3 for a in accessors if a['type'] == 'SCALAR')
    print(path.name, count, 'triangles', len(blob) // 1024, 'KB')
