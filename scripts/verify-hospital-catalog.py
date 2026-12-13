#!/usr/bin/env python3
"""Check source integrity, hospital applicability, and complete reading content."""
from collections import Counter
import hashlib
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
catalog = json.loads((ROOT / 'dist/assets/catalogo.json').read_text())
curated = json.loads((ROOT / 'data/curacion.json').read_text())
documents = {d['id']: d for d in catalog['documents']}
items = {i['id']: i for i in catalog['items']}
assert len(items) == 49
assert Counter(i['kind'] for i in items.values()) == {'evaluation': 19, 'complementary': 30}
assert set(items) == {i['id'] for i in curated['items']}
assert set(i['categoryId'] for i in items.values()) == {'03', '09', '10', '11', '12', '13', '15'}
assert 'comp-11-gasto-per-capita-complejidad' not in items
for doc in documents.values():
    file = ROOT / 'dist' / doc['file']
    assert file.is_file() and file.read_bytes().startswith(b'%PDF'), file
    assert hashlib.sha256(file.read_bytes()).hexdigest() == doc['sha256'], file
for item in items.values():
    assert item['sourceId'] in documents
    assert item['hospitalScopes'] and set(item['hospitalScopes']) <= {'Segundo Nivel', 'Tercer Nivel'}
    assert item['hospitalApplicabilityText'] and item['serviceTags']
    for field in ('requiredActions', 'recording', 'calculation', 'sourceLabel', 'target'):
        assert item.get(field), (item['id'], field)
    assert isinstance(item.get('pitfalls'), list)
    assert item['fullReadingPages'], item['id']
    def compact(value):
        return re.sub(r'\s+', '', value)
    content = ''.join(block['label'] + block['text'] if block['kind'] == 'field' else block['sourceText'] if block['kind'] == 'table' else block['text'] for page in item['fullReadingPages'] for block in page['blocks'])
    assert Counter(compact(content)) == Counter(compact(item['fullText'])), item['id']
    assert all('code' in code and code.get('role') and code.get('criteria') for code in item.get('cie10', []))
assert items['10-02-1.0']['hospitalScopes'] == ['Tercer Nivel']
assert items['03-02-2.0']['hospitalScopes'] == ['Segundo Nivel']
assert items['03-03-3.0']['hospitalScopes'] == ['Segundo Nivel']
for identity, first, last in (('12-01-1.0', 166, 169), ('12-04-1.0', 200, 203)):
    item = items[identity]
    assert item['sourcePage'] == first and item['sourceEndPage'] == last
    assert item['sourceStatus'] == 'general_design_fallback'
    assert [p['number'] for p in item['fullReadingPages']] == list(range(first, last + 1))
    assert documents[item['sourceId']]['pages'] == 209
archive = {item['id']: item for item in catalog['archivedItems']}
assert archive['11-02-3.0']['fullTextTranscription'] is True
assert archive['09-03-2.0']['replacedBy'] == '09-03-3.0'
# La pestaña agrupa ambas clases, pero el recuento distingue la ficha de apoyo.
for rows in (items.values(), curated['items']):
    groups = Counter('support' if row.get('supportOnly') else row['kind'] for row in rows)
    assert groups == {'evaluation': 19, 'complementary': 29, 'support': 1}, groups
    assert [row['id'] for row in rows if row.get('supportOnly')] == ['15-04-1.0']
assert items['15-04-1.0']['designPage'] == 192
assert items['15-04-1.0']['kind'] == 'complementary'
assert items['11-01-3.0']['sourcePage'] == 80
assert items['11-02-4.0']['sourcePage'] == 82
assert items['09-03-2-4C']['kind'] == 'complementary'
config = json.loads((ROOT / 'dist/assets/config.json').read_text())
assert config.get('analyticsMeasurementId') != 'G-ZF3D4DNPKB'
print('Catálogo hospitalario verificado: 49 fichas, 19 de evaluación, 29 complementarias y 1 de apoyo. Fuentes, lectura íntegra y ámbitos comprobados.')
