"""Public policy evidence retrieval. Private evidence requires a separate authorized store."""
import hashlib
import re
import zipfile
from datetime import datetime
from xml.etree import ElementTree as ET
from pathlib import Path
from pypdf import PdfReader
from rank_bm25 import BM25Okapi
from media import extracted
from circulars import CircularRegistry

BUSINESS_DATE = '2026-12-18'
CLAUSE = re.compile(r'^(?:[A-Z]\d+[A-Z]?|\d+\.\d+|Schedule [A-Z]|Annexure [A-Z]|\d+\.)\b')


def references(text):
    return list(dict.fromkeys(re.findall(r'\b(?:section|clause|definition)\s+(\d+\.\d+|[A-Z]\d+[A-Z]?)\b|\b((?:Annexure|Schedule) [A-Z])\b', text, re.I)))


def effective_date(text):
    match=re.search(r'(?:Effective|with effect from)\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})',text,re.I)
    if match:
        try:return datetime.strptime(match[1],'%d %B %Y').date().isoformat()
        except ValueError:pass
    return None


def tokens(text):
    stop = {'the','a','an','is','are','was','were','what','which','how','when','under','of','to','for','from','in','on','and','or','i','my','it','this','that','do','does','be','we','can','will','with','wording','version','policy','policies','claim','claims'}
    return [t for t in re.findall(r'\w+', text.lower()) if t not in stop and not t.isdigit()]


def segments(text, fallback):
    current, lines = fallback, []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        footnote = re.match(r'^([\u2020\u2021])\s*(.*)$', line)
        if footnote:
            if lines:
                yield current, ' '.join(lines)
            current, lines = f'footnote {footnote[1]}', [f'{footnote[1]} {footnote[2]}'.strip()]
            continue
        match = CLAUSE.match(line)
        if match:
            if lines:
                yield current, ' '.join(lines)
            current, lines = match.group(), []
        lines.append(line)
    if lines:
        yield current, ' '.join(lines)


def parse_endorsements(text):
    """Read a tabular endorsement register while preserving each row's own dates and status."""
    register = re.search(r'Annexure\s+C\s*:\s*Register of endorsements', text, re.I)
    if not register:
        return [], None
    after_heading = text[register.end():]
    columns = re.search(r'\bNo\.\s+Amends\s+Change\s+Effective\s+Status\b', after_heading, re.I)
    if not columns:
        return [], None
    table_start = register.end() + columns.end()
    table_text = re.sub(r'\s+', ' ', text[table_start:]).strip()
    intro = text[register.start():register.end() + columns.start()].strip()
    starts = list(re.finditer(r'\bE-\s*(\d+)\b', table_text, re.I))
    records = []
    for i, match in enumerate(starts):
        body = table_text[match.end():starts[i + 1].start() if i + 1 < len(starts) else len(table_text)].strip()
        amended = re.match(r'(\d+\.\d+|Annexure\s+[A-Z])\b', body, re.I)
        effective = re.search(r'\b(\d{1,2}\s+[A-Za-z]+\s+\d{4})\b', body)
        if not amended or not effective:
            continue
        try:
            effective_iso = datetime.strptime(effective[1], '%d %B %Y').date().isoformat()
        except ValueError:
            continue
        withdrawn = re.search(r'\bWithdrawn\s+on\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4})', body, re.I)
        proposed = bool(re.search(r'\bProposed\s*,?\s*not\s+approved\b', body, re.I))
        try:
            withdrawn_iso = datetime.strptime(withdrawn[1], '%d %B %Y').date().isoformat() if withdrawn else None
        except ValueError:
            withdrawn_iso = None
        # A withdrawal ends an endorsement that previously took effect; preserve
        # approval separately so historical as-of queries can still resolve it.
        approval = ('approved' if withdrawn else
                    'proposed' if proposed else
                    'approved' if re.search(r'(?<!not )\bApproved\b', body, re.I) else 'unknown')
        register_status = 'withdrawn' if withdrawn else approval
        end = withdrawn.start() if withdrawn else (re.search(r'\bProposed\s*,?\s*not\s+approved\b', body, re.I).start() if proposed else (re.search(r'\bApproved\b', body, re.I).start() if approval == 'approved' else len(body)))
        change = body[:effective.start()].strip()
        records.append({
            'id': f"E-{int(match[1]):02d}",
            'amends': amended[1].replace(' ', ' ').lower(),
            'change': change,
            'effective_from': effective_iso,
            'approval_status': approval,
            'register_status': register_status,
            'status_text': body[end:].strip(),
            'withdrawn_from': withdrawn_iso,
            'text': (f"Endorsement E-{int(match[1]):02d} amends {amended[1]}. Change: {change}. "
                     f"Effective {effective[1]}. Register status: {body[end:].strip()}"),
        })
    return records, intro


def query_date(question):
    match = re.search(r'\b(202\d-\d{2}-\d{2})\b', question)
    if match:
        try:
            return datetime.strptime(match[1], '%Y-%m-%d').date().isoformat()
        except ValueError:
            return BUSINESS_DATE
    named = re.search(r'\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b', question, re.I)
    if named:
        try:
            return datetime.strptime(f'{named[1]} {named[2]} {named[3]}', '%d %B %Y').date().isoformat()
        except ValueError:
            return BUSINESS_DATE
    return BUSINESS_DATE


def endorsement_active(chunk, as_of):
    if chunk.get('approval_status') != 'approved' or chunk.get('effective_from', BUSINESS_DATE) > as_of:
        return False
    withdrawn = chunk.get('withdrawn_from')
    return not withdrawn or as_of < withdrawn


class EvidenceIndex:
    def __init__(self, data_dir):
        self.chunks, self.failures = [], []
        self.circulars=CircularRegistry(data_dir)
        self.circular_by_file={i['file']:i for i in self.circulars.items.values()}

        def append_chunk(path, page, locator, body, version, status, published, parent, **extra):
            for offset in range(0, len(body), 1800):
                value = body[offset:offset + 1800]
                ident = hashlib.sha256(f'{path.name}:{page}:{locator}:{offset}:{value}'.encode()).hexdigest()[:16]
                refs = [a or b for a,b in references(value)]
                footnote = re.search(r'([\u2020\u2021])\s*$', value)
                if footnote:
                    refs.append(f'footnote {footnote[1]}')
                metadata = dict(extra)
                row_effective_from = metadata.pop('effective_from', None)
                amends = metadata.get('amends')
                if amends:
                    refs.append(amends)
                chunk = dict(id=ident, file=path.name, locator=locator, page=page,
                    text=value, version=version[1] if version else None, status=status,
                    published=published, effective_from=effective_date(value) or row_effective_from or None,
                    parent=parent, references=list(dict.fromkeys(refs)),
                    authority='contract' if 'Wording' in path.name else 'operational',
                    source=f'{path.name}, {locator}, page {page}')
                chunk.update(metadata)
                self.chunks.append(chunk)

        for path in sorted((Path(data_dir) / 'documents').rglob('*')):
            if not path.is_file() or path.suffix not in ('.pdf', '.md', '.docx'):
                continue
            # Public product/procedure evidence only. No claim letters, SIU or customer media.
            if any(x in path.parts for x in ('_archive', '21_Other_Insurers', '17_Surveyor_Field_Notes',
                   '18_Customer_Letters', '19_Helpline_Recordings', '27_Fax_Inbox', '28_Customer_Chats')):
                continue
            if path.name.startswith(('12_', '13_', '22_', '23_', '24_', '25_', '30_')):
                continue
            try:
                cached=extracted(path)
                if cached:
                    pages=[(p['page'],p['text']) for p in cached['pages']]
                elif path.suffix == '.docx':
                    xml=ET.fromstring(zipfile.ZipFile(path).read('word/document.xml'))
                    text='\n'.join(''.join(p.itertext()) for p in xml.findall('.//{*}p'))
                    pages=[(1,text)]
                else:
                    pages = [(1, path.read_text(encoding='utf-8'))] if path.suffix == '.md' else [
                        (n, p.extract_text() or '') for n, p in enumerate(PdfReader(path).pages, 1)]
                if not any(t.strip() for _, t in pages):
                    self.failures.append({'file': path.name, 'reason': 'no readable text; OCR pending'})
                header = ' '.join(t for _, t in pages)[:1800]
                dates = re.findall(r'\b\d{4}-\d{2}-\d{2}\b', path.name)
                version = re.search(r'_v(\d+)', path.name)
                status = 'proposed' if re.search(r'\bDRAFT\b|under review', header, re.I) else 'issued'
                for page, text in pages:
                    headings=re.findall(r'^(?:Part [A-Z][^\n]*|\d+\. [A-Z][^\n]*)',text,re.M)
                    parent=headings[0] if headings else path.stem
                    records, register_intro = parse_endorsements(text)
                    register = re.search(r'Annexure\s+C\s*:\s*Register of endorsements', text, re.I)
                    sources = [(page, text)]
                    if records and register:
                        sources = [(page, text[:register.start()])]
                    for source_page, source_text in sources:
                        for loc, body in segments(source_text, f'page {source_page}' if path.suffix == '.pdf' else 'paragraph'):
                            if len(body) < 25:
                                continue
                            append_chunk(path, source_page, loc, body, version, status,
                                         dates[0] if dates else None, parent,
                                         effective_from=effective_date(header))
                    if records and register_intro:
                        append_chunk(path, page, 'Annexure C', register_intro, version, status,
                                     dates[0] if dates else None, parent)
                    for record in records:
                        record_id = record['id']
                        append_chunk(path, page, f"Annexure C {record_id}", record['text'], version,
                            'issued', dates[0] if dates else None, parent,
                            effective_from=record['effective_from'],
                            endorsement_id=record_id, amends=record['amends'],
                            approval_status=record['approval_status'],
                            register_status=record['register_status'],
                            withdrawn_from=record['withdrawn_from'])
            except Exception as exc:
                self.failures.append({'file': path.name, 'reason': type(exc).__name__})
        self.index = BM25Okapi([tokens(c['file'] + ' ' + c['text']) for c in self.chunks]) if self.chunks else None
        self.by_locator={}; self.amendments_by_clause={}; self.definitions_by_term={}
        for chunk in self.chunks:
            circular=self.circular_by_file.get(chunk['file'])
            if circular:
                chunk['circular_trace']={k:v for k,v in dict(circular,status=self.circulars.status(circular,BUSINESS_DATE)).items() if k!='text'}
            self.by_locator.setdefault((chunk['file'],chunk['locator'].lower()),[]).append(chunk)
            if chunk.get('amends'):
                self.amendments_by_clause.setdefault(chunk['amends'].lower(),[]).append(chunk)
            definition = re.match(r'^\s*\d+\.\d+\s+([^:]{2,60}):', chunk['text'])
            if definition:
                term = definition[1].strip().lower()
                self.definitions_by_term.setdefault(term,[]).append(chunk)
        # Link a defined term to clauses that use it. This lets a retrieved
        # definition (for example, "Towing") lead to its operative rule without
        # relying on a scenario-specific phrase list.
        self.definition_terms_by_id = {}
        self.concept_chunks = {}
        for term, definition_chunks in self.definitions_by_term.items():
            definition_ids = {chunk['id'] for chunk in definition_chunks}
            for chunk in definition_chunks:
                self.definition_terms_by_id.setdefault(chunk['id'], []).append(term)
            self.concept_chunks[term] = [chunk for chunk in self.chunks
                if re.search(r'\b' + re.escape(term) + r'\b', chunk['text'], re.I)
                and chunk['id'] not in definition_ids]

    def supporting(self, hits, max_extra=12, question=''):
        """Follow references, definitions and only in-force amendments for the question date."""
        as_of = query_date(question)
        history = bool(re.search(r'\b(withdrawn|history|historical|amendment history)\b', question, re.I))
        proposed_requested = bool(re.search(r'\bproposed\b', question, re.I))
        result=list(hits);seen={c['id'] for c in hits};pending=list(hits)
        while pending and len(result)<len(hits)+max_extra:
            parent=pending.pop(0)
            related=[]
            for ref in parent.get('references',[]):
                related.extend(self.by_locator.get((parent['file'],ref.lower()),[]))
            related.extend(self.amendments_by_clause.get(parent['locator'].lower(),[]))
            for term, definitions in self.definitions_by_term.items():
                if term in parent['text'].lower():
                    related.extend(definitions)
            for term in self.definition_terms_by_id.get(parent['id'], []):
                related.extend(self.concept_chunks.get(term, []))
            for child in related:
                if child['id'] in seen:
                    continue
                if child.get('endorsement_id'):
                    if history:
                        pass
                    elif child.get('approval_status') == 'proposed':
                        if not proposed_requested:
                            continue
                    elif not endorsement_active(child, as_of):
                        continue
                result.append(dict(child,score=parent.get('score',0),retrieved_via=f"reference from {parent['locator']}"))
                seen.add(child['id']);pending.append(child)
                if len(result)>=len(hits)+max_extra:return result
        return result

    def search(self, question, limit=5):
        if self.index is None:
            return []
        as_of = query_date(question)
        history = bool(re.search(r'\b(withdrawn|history|historical|amendment history)\b', question, re.I))
        proposed_requested = bool(re.search(r'\bproposed\b', question, re.I))
        # Dates select the applicable rule; they should not distort lexical relevance.
        query = re.sub(r'\b(?:202\d-\d{2}-\d{2}|\d{1,2}(?:st|nd|rd|th)?\s+(?:January|February|March|April|May|June|July|August|September|October|November|December)\s+20\d{2})\b', ' ', question, flags=re.I)
        for word, expansion in [('report', 'intimation'), ('reporting', 'intimation loss'), ('spoiler', 'fibreglass'),
                ('RC', 'Registration Certificate DigiLocker'), ('flatbed', 'towing'), ('Nil Dep', 'depreciation')]:
            if re.search(r'\b' + re.escape(word) + r'\b', question, re.I):
                query += ' ' + expansion
        scores = self.index.get_scores(tokens(query))
        explicit = re.search(r'\b(?:version|wording|v)\s*([345])\b', question, re.I)
        ranked = []
        for chunk, score in zip(self.chunks, scores):
            if score <= 0 or chunk['status'] != 'issued':
                continue
            if chunk.get('endorsement_id'):
                if history:
                    pass
                elif chunk.get('approval_status') == 'proposed':
                    if not proposed_requested:
                        continue
                elif not endorsement_active(chunk, as_of):
                    continue
            if chunk.get('effective_from') and chunk['effective_from'] > as_of:
                continue
            circular=self.circular_by_file.get(chunk['file'])
            if circular and self.circulars.status(circular,as_of)!='in_force_subject_to_scope':
                continue
            # Historical policy selection needs a policy record and remains a later capability.
            if explicit and chunk['version'] and chunk['version'] != explicit[1]:
                continue
            if not explicit and chunk['version'] and chunk['version'] != '5':
                continue
            if '2027' in chunk['file'] and '2027' not in question:
                continue
            if chunk['authority'] == 'contract':
                score *= 1.2
                if explicit and chunk['version'] == explicit[1]:
                    score *= 1.8
            if 'FAQ' in chunk['file'] or 'Brochure' in chunk['file']:
                score *= .35
            ranked.append((float(score), chunk))
        ranked.sort(key=lambda item: item[0], reverse=True)
        return [dict(chunk, score=round(score, 3)) for score, chunk in ranked[:limit]]
