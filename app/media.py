"""Read source-hash verified extraction artifacts, including private evidence."""
import hashlib
import json
from pathlib import Path


def extracted(path):
    path=Path(path)
    digest=hashlib.sha256(path.read_bytes()).hexdigest()
    verified=Path(__file__).with_name('verified_extractions.json')
    if verified.exists():
        reviewed=json.loads(verified.read_text(encoding='utf-8')).get(digest)
        if reviewed:return reviewed
    cache=Path(__file__).parent/'.cache/evidence'/f'{digest}.json'
    if not cache.exists():return None
    item=json.loads(cache.read_text(encoding='utf-8'))
    if item.get('sha256')!=digest:return None
    return item


def document_text(root, pattern):
    paths=[p for p in (Path(root)/'documents').rglob(pattern) if p.is_file()]
    if len(paths)!=1:return None,None
    item=extracted(paths[0])
    return (paths[0].name,'\n'.join(p['text'] for p in item['pages'])) if item else (paths[0].name,None)


def reviewed_signature(root, pattern):
    paths=[p for p in (Path(root)/'documents').rglob(pattern) if p.is_file()]
    if len(paths)!=1:return False
    digest=hashlib.sha256(paths[0].read_bytes()).hexdigest()
    review=Path(__file__).with_name('reviewed_sources.json')
    return bool(review.exists() and json.loads(review.read_text(encoding='utf-8')).get(digest,{}).get('signature_visible'))
