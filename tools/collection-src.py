"""data/collection-src/*.txt -> JSON + 검수.  사용: python tools/collection-src.py [out.json]"""
import re, sys, json, glob, collections
EFF = re.compile(r'^(.*?)\s*([+-]\s*[\d.]+)\s*(%?)\s*$')
LINE = re.compile(r'^\[LV (\d+)\] (.+?) \| (.+?) \| (.+)$')
ITEM = re.compile(r'^(?:\+(\d+) )?(.+?)(?:@(\d))?$')
out, errs, grades, names = [], [], collections.defaultdict(set), collections.Counter()
for f in sorted(glob.glob('data/collection-src/rare-*.txt')):
    for n, l in enumerate(open(f, encoding='utf-8'), 1):
        l = l.strip()
        if not l or l.startswith('#'): continue
        m = LINE.match(l)
        if not m: errs.append(f'{f}:{n} 형식: {l}'); continue
        lv, name, effs, items = m.groups()
        e2 = []
        for e in effs.split(', '):
            em = EFF.match(e)
            if not em: errs.append(f'{f}:{n} 효과: {e}')
            else: e2.append({'stat': em[1], 'value': float(em[2].replace(' ', '')), 'pct': bool(em[3])})
        i2 = []
        for it in items.split('; '):
            im = ITEM.match(it.strip())
            g = int(im[3] or 3)
            i2.append({'name': im[2], 'enchant': int(im[1]) if im[1] else None, 'grade': g})
            grades[im[2]].add(g)
        names[name] += 1
        out.append({'lv': int(lv), 'name': name, 'effects': e2, 'items': i2, 'src': f.split('/')[-1]})
print('총', len(out), '개')
for k, v in names.items():
    if v > 1: errs.append(f'중복 이름: {k} x{v}')
for k, v in grades.items():
    if len(v) > 1: errs.append(f'등급 불일치: {k} {sorted(v)}')
bad = [c['name'] for c in out if len(c['items']) > 4]  # 컬렉션 아이템은 최대 4개
if bad: errs.append(f'아이템 5개 이상(오독): {bad}')
print('\n'.join(errs) or '오류 없음')
print('스탯 종류:', len({e['stat'] for c in out for e in c['effects']}))
if len(sys.argv) > 1: json.dump(out, open(sys.argv[1], 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
