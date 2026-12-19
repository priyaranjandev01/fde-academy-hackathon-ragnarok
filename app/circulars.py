"""Effective-dated circular registry built from original source text or verified OCR."""
import hashlib
import re
from datetime import datetime
from pathlib import Path
from pypdf import PdfReader
from media import extracted

DATE=r'\d{1,2}\s+[A-Za-z]+\s+\d{4}'


def iso(value):
    return datetime.strptime(value.strip(),'%d %B %Y').date().isoformat()


class CircularRegistry:
    def __init__(self, data_dir):
        self.items={};self.failures=[]
        root=Path(data_dir)/'documents'
        for path in sorted(root.rglob('Circular*.pdf')):
            try:
                cache=extracted(path)
                text=' '.join(p['text'] for p in cache['pages']) if cache else ' '.join(p.extract_text() or '' for p in PdfReader(path).pages)
                text=re.sub(r'\s+',' ',text)
                ident=re.search(r'Circular\s+(LS/CL/\d{4}/\d+)',text,re.I)
                issued=re.search(r'Date:\s*('+DATE+')',text,re.I)
                if not ident or not issued:raise ValueError('Missing source identity or issue date')
                start=re.search(r'(?:with effect from|effective from)\s+('+DATE+')',text,re.I)
                period=re.search(rf'between\s+({DATE})\s+and\s+({DATE})',text,re.I)
                intimation=re.search(rf'intimated on or after\.?\s+({DATE}).*?before\s+({DATE})',text,re.I)
                withdrawal=re.search(rf'Circular\s+(LS/CL/\d{{4}}/\d+)\s+(?:(?!LS/CL/).)*?is withdrawn with effect from\s+({DATE})',text,re.I)
                limit=re.search(r'garage estimate is up to\s*[₹Rs. ]*([\d,]+)',text,re.I)
                days=re.search(r'intimated within\s+(\d+)\s+days',text,re.I)
                cities=[]
                scope=re.search(rf'(?:between\s+{DATE}.*?\bin\s+|desks in\s+)([A-Za-z, -]+?)(?:\.|\b\d\.)',text,re.I)
                if scope:cities=[x.strip() for x in re.split(r',|\band\b',scope[1]) if x.strip()]
                item=dict(id=ident[1].upper(),file=path.name,text=text,issued=iso(issued[1]),
                    effective_from=iso(start[1]) if start else iso(issued[1]),
                    sha256=hashlib.sha256(path.read_bytes()).hexdigest(),
                    source=f'{path.name}, page 1',
                    method='OCR' if cache else 'PDF text',
                    references=list(dict.fromkeys(re.findall(r'LS/CL/\d{4}/\d+',text))),
                    withdraws=withdrawal[1] if withdrawal else None,
                    withdrawal_date=iso(withdrawal[2]) if withdrawal else None,
                    loss_period=[iso(period[1]),iso(period[2])] if period else None,
                    intimation_period=[iso(intimation[1]),iso(intimation[2])] if intimation else None,
                    cities=cities, reporting_days=int(days[1]) if days else None,
                    collision_photo_limit=int(limit[1].replace(',','')) if limit and 'collision' in text.lower() else None)
                self.items[item['id']]=item
            except Exception as exc:self.failures.append({'file':path.name,'reason':type(exc).__name__})

    def status(self, item, as_of):
        if item['issued']>as_of or item['effective_from']>as_of:return 'not_yet_effective'
        for other in self.items.values():
            if other['withdraws']==item['id'] and other['issued']<=as_of and other['withdrawal_date']<=as_of:
                return 'withdrawn'
        return 'in_force_subject_to_scope'

    def trace(self, as_of='2026-12-18'):
        return [{k:v for k,v in dict(item,status=self.status(item,as_of)).items() if k!='text'} for item in self.items.values()]

    def collision_limit(self, as_of='2026-12-18'):
        candidates=[i for i in self.items.values() if i['collision_photo_limit'] is not None and self.status(i,as_of)=='in_force_subject_to_scope']
        return max(candidates,key=lambda i:(i['effective_from'],i['issued'])) if candidates else None

    def reporting_relief(self, claim, as_of='2026-12-18'):
        if not claim['cause'].startswith('flood'):return None
        candidates=[]
        for item in self.items.values():
            if self.status(item,as_of)!='in_force_subject_to_scope' or not item['reporting_days'] or not item['loss_period']:continue
            start,end=item['loss_period']
            if start<=claim['loss_date']<=end and claim['loss_city'] in item['cities']:candidates.append(item)
        return max(candidates,key=lambda i:(i['effective_from'],i['issued'])) if candidates else None
