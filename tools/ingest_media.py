"""Reproducible OCR and speech extraction. Originals remain unchanged."""
import hashlib
import json
import os
from pathlib import Path
import sys
import time

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'app'))
for line in (ROOT/'app/.env').read_text(encoding='utf-8-sig').splitlines() if (ROOT/'app/.env').exists() else []:
    key,sep,value=line.strip().partition('=')
    if sep and not key.startswith('#'):os.environ.setdefault(key,value.strip())
DATA=Path(os.environ.get('DATA_DIR',ROOT/'data')).resolve()
CACHE=ROOT/'app/.cache/evidence'
CACHE.mkdir(parents=True,exist_ok=True)


def cache_path(path):
    return CACHE/(hashlib.sha256(path.read_bytes()).hexdigest()+'.json')


def main():
    import pypdfium2 as pdf
    from pypdf import PdfReader
    from rapidocr import RapidOCR
    engine=None
    for path in sorted((DATA/'documents').rglob('*')):
        if not path.is_file():continue
        if path.suffix.lower() not in ('.pdf','.jpg','.png','.wav'):continue
        if any(x in path.parts for x in ('_archive','21_Other_Insurers')):continue
        target=cache_path(path)
        if target.exists():continue
        try:
            if path.suffix.lower()=='.wav':
                from openai import OpenAI
                key=os.getenv('GROQ_API_KEY')
                if not key:continue
                client=OpenAI(api_key=key,base_url='https://api.groq.com/openai/v1',timeout=90,max_retries=0)
                with path.open('rb') as audio:
                    result=client.audio.transcriptions.create(file=audio,model='whisper-large-v3',response_format='verbose_json',timestamp_granularities=['segment'])
                segments=getattr(result,'segments',None) or []
                pages=[{'page':1,'text':result.text,'segments':[s if isinstance(s,dict) else s.model_dump() for s in segments],'method':'speech'}]
            else:
                if path.suffix.lower()=='.pdf':
                    try:
                        reader=PdfReader(path)
                        if reader.is_encrypted:continue
                        texts=[p.extract_text() or '' for p in reader.pages]
                    except Exception:continue
                    needed=any(not t.strip() for t in texts) or 'scanned' in path.name or path.name.startswith('20_')
                    if not needed:continue
                    images=[p.render(scale=2).to_pil() for p in pdf.PdfDocument(path)]
                else:
                    from PIL import Image
                    images=[Image.open(path)]
                if engine is None:engine=RapidOCR()
                pages=[]
                for n,image in enumerate(images,1):
                    result=engine(image)
                    texts=list(result.txts) if result.txts is not None else []
                    scores=list(result.scores) if result.scores is not None else []
                    pages.append({'page':n,'text':'\n'.join(texts),'method':'ocr','mean_confidence':sum(float(s) for s in scores)/len(scores) if scores else 0,'lines':texts})
            target.write_text(json.dumps({'file':path.name,'sha256':target.stem,'pages':pages},ensure_ascii=False),encoding='utf-8')
            print(path.name,'extracted',sum(len(p['text']) for p in pages),'characters',flush=True)
        except Exception as exc:print(path.name,'FAILED',type(exc).__name__,flush=True)


if __name__=='__main__':main()
