import json
import re
import sys
from pathlib import Path

if len(sys.argv) < 2:
    raise SystemExit('usage: gen.py <app>   (reads src/apps/<app>/data/seed.json, writes types.ts next to it)')

DATA = Path(__file__).resolve().parents[2] / 'src/apps' / sys.argv[1] / 'data'
seed = json.loads((DATA / 'seed.json').read_text(encoding='utf-8'))

FRAMEWORK = {'roles': 'Role[]', 'workflows': 'Record<string, Workflow>', 'wfCollections': 'WfCollection[]'}
HISTORY_KEYS = {'at', 'role', 'user', 'action', 'note'}
# Fields every seed record has but the app leaves out when it creates a record (None), or sets only at runtime or
# with a wider type than the seed shows (a type, which replaces the inferred one).
RUNTIME = {
    'icofr': {
        'Project': {'dari': 'string'},
        'Pat': {'scoping': None, 'jamPerFte': None, 'manningInput': 'Record<string, { menit: number; plan: number; target: string }>', 'removedApps': 'Array<{ bp: string; app: string; justification: string; file: string; at: string }>'}, 'Au': {'pendingActive': 'string'},
        'PatManning': {'mandays': None, 'jamPerFte': None},
        'MapaControl': {'justifikasi': 'string', 'file': 'string'}, 'MapaControlPlan': {'sampel': 'number'}, 'MapaMasukan': {'carried': 'boolean'}, 'LiniData': {'carriedFrom': 'string'}, 'Removal': {'targetType': 'string', 'file': 'string'}, 'Mapa': {'carriedFindings': 'string[]', 'ata': 'string', 'ktas': 'string[]', 'adendumTable': 'Array<{ item: string; sebelum: string; usulan: string; alasan: string }>', 'komponen': None, 'teamUnit': None, 'versions': 'Array<{ version: number; kind: string; status: string; at: string }>', 'adendumType': 'string', 'teamBefore': 'string[]'},
        'MapaBudgetRealisasi': {'raisedBy': 'string'}, 'MapaBudgetRencana': {'tanggal': 'string'},
        'Rekomendasi': {'status': 'string', 'history': 'HistoryEntry[]', 'cancelReason': 'string', 'checkersExtra': 'string[]', 'negosiasi': 'Array<{ id: string; ap: string; judul: string; uraian: string; tipe: string; tipeList: string[]; alasan: string; kendala: string; tanggal?: string; uraianBaru: string; tenggatBaru: string; uraianAwal?: string; tenggatAwal?: string; status: string; step?: number }>', 'ba': '{ nr: string; dio: string }'},
        'Verif': {'files': 'Array<{ name: string; sizeMb: number; at: string; by: string; part: string }>', 'route': 'string', 'metode': 'string'},
        'Scoping': {'ndNomor': None, 'sentAt': None}, 'ScopingMaterialitas': {'omL2': 'number | null', 'pmL2': 'number | null'},
        'Ptd': {'koordinasi': 'Array<{ tanggal: string; lini1: string; lini2: string; lini3: string; kesepakatan: string; catatan: string }>', 'history': 'HistoryEntry[]', 'fsliKkptd': 'Array<{ key: string; no: string; at: string }>', 'fsliEval': 'Record<string, Partial<KkpeKotak>>'}, 'Kkpe': {'faktorLain': 'Record<string, { ans: string; note: string }>', 'siber': '{ ada: string; uraian: string; sistem: string; dampak: string }', 'itgcEval': 'string', 'kkptdRemoved': 'boolean', 'itac': 'string[]', 'attachments': 'Array<{ name: string; sizeMb: number; by: string; at: string }>'},
        'Kkpt': {'fraudAnalysis': 'string', 'interimYe': 'string', 'periodeSampel': 'string', 'attachments': 'Array<{ name: string; sizeMb: number; by: string; at: string }>'}, 'KkptRisikoObs': {'override': 'string', 'just': 'string'}, 'KkptDampak': {'catatan': 'string'},
        'Ap': {'pemantauan': '{ kategori: string; sub?: string }', 'start': 'string', 'output': 'string', 'picOwner': 'string', 'checkers': 'string[]', 'cancelReason': 'string', 'files': 'Array<{ name: string; sizeMb: number; at: string; by: string; part: string }>'},
        'Control': {'additional': 'boolean', 'mapa': 'string', 'dokumen': 'string', 'app': 'string', 'itgc': 'string', 'mrc': 'string', 'euc': 'string', 'tipeKontrol': 'string'},
        'Kkpa': {'periodeAwal': 'string', 'periodeAkhir': 'string'},
        'Seleksi': {'pilih': 'Record<string, { uji: string; alasan: string }>'},
        'MapaDocsValue': {'files': 'Array<{ kind: string; name: string; sizeMb: number; at: string; by: string }>'},
        'Kke': {'divisiPelaksana': None, 'namaPelaksana': None, 'emailPelaksana': None, 'uraianPopulasi': 'string', 'dokumenPendukung': 'string', 'rem': '{ kkpt: string | undefined; observasi: string; rekomendasi: string; status: string; bukti: string; kesimpulan: string }', 'ck': 'Record<string, string>', 'dcp': '{ laporan: Array<{ id: string; nama: string; pjd: string }>; cells: Record<string, string>; kontributor: Array<{ unit: string; checklist: string; subsertifikasi: string }> }', 'skenario': 'Array<{ desc: string; hasil: string }>', 'extraAttrs': 'Array<{ id: string; desc: string }>', 'alokasi': 'Array<{ app: string; jenis: string; populasi: number }>', 'nodin': 'Array<{ jenis: string; nomor: string; at: string }>', 'reviewDesain': '{ by: string; at: string }', 'catatanReviu': 'Array<{ id: string; seg: string; by: string; at: string; text: string; status: string }>', 'reviu': 'Record<string, Record<string, string>>', 'pointNotes': 'string[]', 'attrRes': 'Record<string, Record<string, { hasil: string }>>', 'itgcDampak': 'string[]', 'appTerdampak': 'string[]', 'adjust': 'string | number', 'reuseTod': 'string', 'testOfOne': 'string', 'tooItgc': 'string', 'tooChange': 'string', 'tanpaPopulasi': 'string', 'adjustJust': 'string', 'periodeSampel': 'string', 'testingProcedure': 'string', 'uraianTambah': 'string', 'teknik': 'string', 'lokasiSampel': 'string', 'diskusi': 'string', 'popMulai': 'string', 'popAkhir': 'string', 'kelengkapan': 'string', 'teknikLain': 'string', 'kondisiUji': 'string', 'metodeUkuran': 'string', 'ipeType': 'string', 'wtFrekuensi': 'string', 'perbedaanRcm': 'string', 'usulAdendum': 'string', 'kompensasi': 'string', 'kompensasiEval': 'string', 'socAda': 'string', 'socPeriode': 'string', 'socOpini': 'string', 'socCuec': 'string', 'reperformLini2': 'string', 'homog0': 'string', 'homog1': 'string', 'homog2': 'string', 'homog3': 'string', 'homog4': 'string', 'homog5': 'string', 'homog6': 'string', 'homogKonfirmasi': 'string', 'spesialis': 'string', 'pihakKetiga': 'string'},
        'KkeInterim': {'ket': 'string'}, 'KkeYe': {'ket': 'string'}, 'KkeSample': {'app': 'string'},
        'Lha': {'distribusi': 'Array<{ name: string; peran: string; isi: string; on: boolean }>', 'rao': 'Array<{ unit: string; counts: number[] }>'}, 'LhaSections': {'asumsi': 'string', 'hasilRemediasi': 'string', 'kendala': 'string'}, 'LhaKirim': {'orgeh': 'string', 'penerima': 'string | null'},
    },
    'it': {
        'Au': {'internal': 'AuExternal[]', 'repeat': 'number', 'rpm': 'number', 'pendingActive': 'string', 'activeReason': 'string'},
        'Kkpt': {'likelihoodScore': 'number'},
        'KkptImpact': {'types': 'Record<string, number>', 'loss': 'number', 'revenue': 'number'},
        'MapaObject': {'via': 'string', 'outReason': 'string', 'theme': 'string'},
        'MapaControl': {'auditor': 'string', 'kkpa': 'string', 'programAdj': 'string', 'outReason': 'string'},
        'Lha': {'sent': '{ to: string[]; letterNo: string; at: string }'},
        'Lhm': {'sent': '{ letterNo: string; at: string }'},
    },
}.get(sys.argv[1], {})
interfaces = {}

# Collections the seed leaves empty or lacks: one record shaped as the app creates it, so their interface is generated too.
_RPM = {'id': '', 'nomor': '', 'name': '', 'rec': '', 'recId': '', 'ap': '', 'apNomor': '', 'status': '', 'step': 0,
        'history': [{'at': '', 'role': '', 'user': '', 'action': '', 'note': ''}]}
EXAMPLES = {
    'it': {
        'negotiations': {**_RPM, 'letter': '', 'reason': '', 'newDesc': '', 'newEnd': '', 'oldDesc': '', 'oldEnd': ''},
        'evaluations': {**_RPM, 'followUp': '', 'conclusion': '', 'note': ''},
        'lha': {'id': '', 'nomor': '', 'name': '', 'mapa': '', 'year': 0, 'kta': '',
                'realisasi': [{'tipe': '', 'jumlah': 0, 'tanggal': '', 'catatan': ''}],
                'preExit': {'attendees': [{'name': '', 'unit': '', 'at': '', 'via': ''}], 'notulenBy': '', 'notulen': '',
                            'approvedBy': '', 'approvedAt': ''},
                'exit': {'attendees': [{'name': '', 'unit': '', 'at': '', 'via': ''}], 'notulenBy': '', 'notulen': '',
                         'approvedBy': '', 'approvedAt': ''},
                'surat': '', 'place': '', 'issued': '', 'recognition': '', 'summary': '', 'conclusion': '',
                'status': '', 'step': 0, 'history': [{'at': '', 'role': '', 'user': '', 'action': '', 'note': ''}]},
        'lhm': {'id': '', 'nomor': '', 'name': '', 'owner': '', 'text': '', 'status': '', 'step': 0,
                'history': [{'at': '', 'role': '', 'user': '', 'action': '', 'note': ''}]},
        'reminders': {'id': '', 'letterNo': '', 'at': '', 'aps': [''], 'to': ['']},
    },
}.get(sys.argv[1], {})


def pascal(s):
    s = re.sub(r'[^A-Za-z0-9]+', ' ', s)
    return ''.join(w[:1].upper() + w[1:] for w in s.split())


def singular(name):
    if name.endswith('ies'):
        return name[:-3] + 'y'
    if name.endswith('ses') or name.endswith('xes'):
        return name[:-2]
    if name.endswith('s') and not name.endswith('ss'):
        return name[:-1]
    return name


def is_history(items):
    return items and all(isinstance(x, dict) and set(x) <= HISTORY_KEYS and {'at', 'action'} <= set(x) for x in items)


def infer(values, name):
    kinds = set()
    objs, arrs = [], []
    for v in values:
        if v is None:
            kinds.add('null')
        elif isinstance(v, bool):
            kinds.add('boolean')
        elif isinstance(v, (int, float)):
            kinds.add('number')
        elif isinstance(v, str):
            kinds.add('string')
        elif isinstance(v, list):
            arrs.append(v)
        elif isinstance(v, dict):
            objs.append(v)
    types = sorted(k for k in kinds if k != 'null')
    if objs:
        keys = set()
        for o in objs:
            keys |= set(o.keys())
        if keys and all(re.fullmatch(r'[A-Z0-9][\w.-]*|\d+', k) for k in keys) and len(keys) > 3:
            vals = [x for o in objs for x in o.values()]
            types.append(f'Record<string, {infer(vals, name + "Value")}>')
        else:
            types.append(make_iface(objs, name))
    if arrs:
        items = [x for a in arrs for x in a]
        if name.endswith('History') and is_history(items):
            types.append('HistoryEntry[]')
        elif items and all(isinstance(a, list) and len(a) == 2 and all(isinstance(x, str) for x in a) for a in items):
            types.append('[string, string][]')
        elif items:
            t = infer(items, singular(name) if not name.endswith('Item') else name)
            types.append(f'({t})[]' if '|' in t else f'{t}[]')
        else:
            types.append('unknown[]')
    if not types:
        types = ['null'] if 'null' in kinds else ['unknown']
    elif 'null' in kinds:
        types.append('null')
    return ' | '.join(types)


def make_iface(objs, name):
    iname = pascal(name)
    base, n = iname, 2
    while iname in interfaces and interfaces[iname][0] is not objs:
        iname = f'{base}{n}'
        n += 1
    keys = []
    for o in objs:
        for k in o.keys():
            if k not in keys:
                keys.append(k)
    extra = RUNTIME.get(iname, {})
    fields = []
    for k in keys:
        present = [o[k] for o in objs if k in o]
        optional = len(present) < len(objs) or k in extra
        t = extra.get(k) or infer(present, name[:1].upper() + name[1:] + pascal(k) if len(name) < 24 else pascal(k))
        kk = k if re.fullmatch(r'[A-Za-z_$][\w$]*', k) else json.dumps(k)
        fields.append(f'  {kk}{"?" if optional else ""}: {t}')
    fields += [f'  {k}?: {t}' for k, t in extra.items() if t and k not in keys]
    interfaces[iname] = (objs, '\n'.join(fields))
    return iname


top = []
for k, v in seed.items():
    if k in FRAMEWORK:
        top.append(f'  {k}: {FRAMEWORK[k]}')
        continue
    if v == [] and k in EXAMPLES:
        v = [EXAMPLES[k]]
    nm = singular(k) if isinstance(v, list) else k
    top.append(f'  {k}: {infer([v], nm)}')

for k, v in EXAMPLES.items():
    if k not in seed:
        top.append(f'  {k}?: {infer([[v]], singular(k))}')

body = '\n'.join(f'export interface {iname} {{\n{fields}\n}}\n' for iname, (_, fields) in interfaces.items())
used = [t for t in ('HistoryEntry', 'Role', 'WfCollection', 'Workflow') if re.search(r'\b' + t + r'\b', body + '\n'.join(top))]
out = ['// Generated by tools/reverse/gen.py from seed.json. Do not edit by hand.', '',
       f"import type {{ {', '.join(used)} }} from '../../../lib/types'", '', body,
       'export interface SeedData {\n' + '\n'.join(top) + '\n}\n']
(DATA / 'types.ts').write_text('\n'.join(out), encoding='utf-8')
print(sys.argv[1], 'interfaces:', len(interfaces))
