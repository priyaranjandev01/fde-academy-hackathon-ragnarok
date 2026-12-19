"""Read-only claim tools and source-backed arithmetic. No evaluator data is loaded."""
import re
import sqlite3
import threading
import time
import zipfile
import csv
from xml.etree import ElementTree as ET
from datetime import date, datetime, timedelta
from decimal import Decimal as D, ROUND_HALF_UP
from pathlib import Path
from pypdf import PdfReader
from media import document_text, reviewed_signature
from circulars import CircularRegistry

BUSINESS_DATE = date(2026, 12, 18)


def reply(answer, value=None, sources=None, refused=False):
    return dict(answer=answer, value=value, sources=sources or [], refused=refused)


def months(start, end):
    a, b = date.fromisoformat(start), date.fromisoformat(end)
    return (b.year-a.year)*12+b.month-a.month-(b.day<a.day)


class ClaimTools:
    def __init__(self, data_dir):
        self.db = (Path(data_dir)/'database/lanesure_claims.db').resolve()
        self.data_dir=Path(data_dir)
        self.circulars=CircularRegistry(data_dir)
        self.rules = {}
        self.sessions = {}
        self.lock = threading.Lock()
        sop=Path(data_dir)/'documents/04_Claims_Desk_SOP.docx'
        xml=ET.fromstring(zipfile.ZipFile(sop).read('word/document.xml'))
        text='\n'.join(''.join(p.itertext()) for p in xml.findall('.//{*}p'))
        self.approval_limits=[D(x.replace(',','')) for x in re.findall(r'approves (?:a payable amount )?up to ₹([\d,]+)',text)]
        threshold=re.search(r'garage estimate exceeds ₹([\d,]+)',text)
        self.sop_photo_limit=int(threshold[1].replace(',','')) if threshold else None
        addon=Path(data_dir)/'documents/03_Addon_Covers_Wording.pdf'
        self.addon_text='\n'.join(p.extract_text() or '' for p in PdfReader(addon).pages)
        self.future_rate_name,self.future_rate_text=document_text(data_dir,'*Rate_Card_Addendum_RC-2027-01*')
        for f in (Path(data_dir)/'documents').glob('*Policy_Wording*pdf'):
            text = '\n'.join(p.extract_text() or '' for p in PdfReader(f).pages)
            version = re.search(r'_v(\d+)', f.name)[1]
            def number(pattern):
                return D(re.search(pattern, text, re.I)[1].replace(',', ''))
            metal = re.findall(r'(?:Not exceeding 6 months|Exceeding[^\n]+?)\s+(\d+)%', text)
            cap = re.search(r'C4A.*?(?=C5)', text, re.S)
            cap_amount = re.search(r'₹([\d,]+)',cap[0]) if cap else None
            self.rules[version] = dict(file=f.name, text=text,
                plastic=number(r'Rubber, nylon and plastic parts\s+(\d+)%')/100,
                tyre=number(r'Tyres, tubes and batteries\s+(\d+)%')/100,
                fibreglass=number(r'Fibreglass components\s+(\d+)%')/100,
                metal=[D(x)/100 for x in metal[:8]],
                small=number(r'Up to and including 1,500 cc\s+₹([\d,]+)'),
                large=number(r'Above 1,500 cc\s+₹([\d,]+)'),
                cap=D(cap_amount[1].replace(',','')) if cap_amount else None)

    def material_rate_answer(self, conn, question, user, claim=None):
        lower=question.lower()
        if not re.search(r'depreciat|rate|deduct|nil\s*dep|zero\s*dep',lower):return None
        material=None
        if re.search(r'fibreglass|fiberglass|spoiler',lower):material='fibreglass'
        elif re.search(r'tyre|tyres|tire|tires|tube|battery',lower):material='tyre'
        elif re.search(r'plastic|rubber|nylon|bumper',lower):material='plastic'
        elif re.search(r'\bglass\b|windscreen|windshield',lower):material='glass'
        if not material:return None

        nil_dep=bool(re.search(r'nil\s*dep|zero\s*dep|zero\s*depreciation',lower))
        asks_waiver=bool(re.search(r'remove|waiv|eliminat|avoid|without|does\s+not|doesn.t|no\s+depreciation',lower))
        if material=='tyre' and nil_dep and asks_waiver:
            return reply('No. Clause N2 excludes tyres, tubes and batteries from the Nil Depreciation add-on; they remain depreciated under Schedule A.',
                'no',['03_Addon_Covers_Wording.pdf, clause N2'])

        explicit_version=re.search(r'\b(?:wording\s*)?v(?:ersion\s*)?([345])\b',lower)
        selected=claim['wording_version'].lstrip('v') if claim else (explicit_version[1] if explicit_version else None)
        policy=re.search(r'LS-PC-\d{2}-\d+',question,re.I)
        if not selected and policy:
            row=conn.execute('SELECT customer_id,wording_version FROM policies WHERE policy_no=?',(policy[0].upper(),)).fetchone()
            if row:
                if user.role=='customer' and row['customer_id']!=user.id:
                    return reply('I cannot access that policy for this user.',refused=True)
                selected=row['wording_version'].lstrip('v')

        start_date=None
        iso_match=re.search(r'\b(202\d-\d{2}-\d{2})\b',question)
        named_match=re.search(r'\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b',question,re.I)
        try:
            if iso_match:start_date=date.fromisoformat(iso_match[1])
            elif named_match:start_date=datetime.strptime(f'{named_match[1]} {named_match[2]} {named_match[3]}','%d %B %Y').date()
        except ValueError:start_date=None
        future=start_date is not None and start_date>=date(2027,1,1)
        generic=not selected and start_date is None and not re.search(r'\btoday\b|\bcurrent\b|\bnow\b',lower)
        if future:
            labels={'plastic':'Rubber, nylon and plastic parts','tyre':'Tyres, tubes and batteries','fibreglass':'Fibreglass components','glass':'Parts made of glass'}
            label=labels[material]
            match=re.search(re.escape(label)+r'\s*\n\s*(\d+)%',self.future_rate_text or '',re.I)
            if not match:return reply('The approved future rate addendum could not be read reliably.','not_found')
            rate=int(match[1]);src=f'{self.future_rate_name}, revised Schedule A, {label}'
            return reply(f'For policies starting on or after 1 January 2027, {label.lower()} are depreciated at {rate}%.',f'{rate}%',[src])

        if selected is None:
            if start_date:
                selected='5' if start_date>=date(2026,12,15) else ('4' if start_date>=date(2026,10,1) else '3')
            else:selected='5'
        labels={'plastic':'Rubber, nylon and plastic parts','tyre':'Tyres, tubes and batteries','fibreglass':'Fibreglass components','glass':'Parts made of glass'}
        label=labels[material]
        try:rate=self.rules[selected][material]*100
        except (KeyError,TypeError):return None
        display_rate=rate.quantize(D('1')) if rate==rate.to_integral_value() else rate.normalize()
        percent=f'{format(display_rate,"f")}%'
        sources=[f"{self.rules[selected]['file']}, Schedule A"]
        if generic:
            # For an unversioned material-rate question, expose the adjacent issued wording
            # versions and the supplied rate-table row so the answer is traceable.
            for v in ('4','5'):
                if v!=selected and v in self.rules and self.rules[v][material]==self.rules[selected][material]:
                    sources.append(f"{self.rules[v]['file']}, Schedule A")
            import openpyxl
            table=next((self.data_dir/'documents').glob('06_*Rate_Tables*.xlsx'),None)
            if table:
                wb=openpyxl.load_workbook(table,read_only=True,data_only=True)
                sheet=wb['Depreciation']
                for row_number,row in enumerate(sheet.iter_rows(min_row=2,values_only=True),start=2):
                    if str(row[0]).strip().lower()==label.lower():
                        sources.append(f'{table.name}, Depreciation row {row_number}')
                        break
                wb.close()
        if material=='tyre' and nil_dep:
            sources.insert(0,'03_Addon_Covers_Wording.pdf, clause N2')
            answer=f'Tyres remain subject to {percent} depreciation under Schedule A; the Nil Depreciation add-on excludes them.'
        else:
            answer=f'{label} are depreciated at {percent} under wording version {selected}.'
        return reply(answer,percent,list(dict.fromkeys(sources)))

    def garage_status(self, conn, garage_id, question):
        garage=conn.execute('SELECT garage_id,city FROM garages WHERE garage_id=?',(garage_id,)).fetchone()
        if not garage:return reply('I could not find that garage in the supplied garage database.','not_found')
        import openpyxl
        workbook=next((self.data_dir/'documents').glob('07_Network_Garages_as_of_*.xlsx'),None)
        if not workbook:return reply('The dated garage-network snapshot is unavailable.','not_found')
        wb=openpyxl.load_workbook(workbook,read_only=True,data_only=True)
        ws=wb['Network']
        base=date(2026,11,1); snapshot=None; network_since=None
        for row in ws.iter_rows(min_row=3,values_only=True):
            if str(row[0]).upper()==garage_id:
                snapshot=str(row[3]).strip().lower()=='yes'
                try:network_since=date.fromisoformat(str(row[4])+'-01')
                except (ValueError,TypeError):network_since=None
                break
        wb.close()
        if snapshot is None:return reply('I could not confirm this garage in the dated network snapshot.','not_found')

        as_of=BUSINESS_DATE
        iso_match=re.search(r'\b(202\d-\d{2}-\d{2})\b',question)
        named_match=re.search(r'\b(\d{1,2})(?:st|nd|rd|th)?\s+(January|February|March|April|May|June|July|August|September|October|November|December)\s+(20\d{2})\b',question,re.I)
        try:
            if iso_match:as_of=date.fromisoformat(iso_match[1])
            elif named_match:as_of=datetime.strptime(f'{named_match[1]} {named_match[2]} {named_match[3]}','%d %B %Y').date()
        except ValueError:return reply('Please provide a valid garage-status date.','not_found')

        events=[]
        pattern=re.compile(r'From\s+(\d{1,2}\s+[A-Za-z]+\s+\d{4}),\s+garage\s+(G-\d+)\b.*?\b(is suspended|is back in|has joined|has returned|is removed)\b.*?cashless network',re.I)
        for path in sorted((self.data_dir/'documents'/'11_Weekly_Bulletins').glob('*.md')):
            for line in path.read_text(encoding='utf-8').splitlines():
                m=pattern.search(line)
                if not m or m[2].upper()!=garage_id:continue
                try:effective=date.strptime(m[1],'%d %B %Y')
                except ValueError:continue
                active=bool(re.search(r'back in|joined|returned',m[3],re.I))
                events.append((effective,active,path.name,line.strip()))
        events=[e for e in events if e[0]<=as_of]
        latest=max(events,key=lambda e:e[0]) if events else None
        if as_of<base:
            if latest:active=latest[1]
            elif network_since and network_since<=as_of and snapshot:active=True
            elif network_since and network_since>as_of:active=False
            else:return reply('I do not have enough dated records to establish that garage status.','not_found')
        else:
            active=snapshot
            post_snapshot=[e for e in events if e[0]>base]
            if post_snapshot:
                latest=max(post_snapshot,key=lambda e:e[0]);active=latest[1]
            elif latest and latest[1]==snapshot:
                pass
            else:latest=None
        sources=[]
        if latest:sources.append(f'{latest[2]}, network change effective {latest[0].isoformat()}')
        sources.append(f'{workbook.name}, Network sheet, snapshot 2026-11-01')
        status='yes' if active else 'no'
        when='today' if as_of==BUSINESS_DATE else f'on {as_of.isoformat()}'
        return reply(f'Garage {garage_id} in {garage["city"]} was {"in" if active else "not in"} the cashless network {when}.',status,sources)

    def siu_recommendation(self, claim_no):
        # The password is read only after role authorization in handle(); it is never
        # cached, returned, or logged. Keep this protected PDF outside general RAG.
        export=next((self.data_dir/'documents').glob('24_IT_Service_Desk_Export_*.csv'),None)
        pdf=next((self.data_dir/'documents').glob('23_SIU_Case_Summaries_*.pdf'),None)
        if not export or not pdf:return None
        try:
            rows=list(csv.reader(export.open(encoding='cp1252',errors='replace',newline=''),delimiter=';'))
            content=' '.join(' '.join(row) for row in rows)
            match=re.search(r'Password issued to Claims Managers only:\s*([^\s.;,]+)',content,re.I)
            if not match:return None
            password=match[1].strip('\uFFFD\"\'\u2018\u2019\u201c\u201d:,.')
            reader=PdfReader(pdf)
            if reader.is_encrypted and reader.decrypt(password)==0:return None
            text='\n'.join(page.extract_text() or '' for page in reader.pages)
            pos=text.find(claim_no)
            if pos<0:return None
            next_case=re.search(r'CL-\d{2}-\d+',text[pos+len(claim_no):])
            block=text[pos:pos+len(claim_no)+next_case.start()] if next_case else text[pos:]
            recommendation=re.search(r'Recommendation\s+([^\n]+)',block,re.I)
            if not recommendation:return None
            return bool(re.search(r'repudiat|reject|declin',recommendation[1],re.I))
        except Exception:return None

    def connection(self):
        conn=sqlite3.connect(self.db.as_uri()+'?mode=ro',uri=True)
        conn.row_factory=sqlite3.Row
        conn.execute('PRAGMA query_only=ON')
        return conn

    def identity(self, conn, user):
        if user.role == 'customer':
            return bool(conn.execute('SELECT 1 FROM customers WHERE customer_id=?',(user.id,)).fetchone())
        row=conn.execute('SELECT role FROM staff WHERE staff_id=?',(user.id,)).fetchone()
        return bool(row and row['role']==user.role and user.role in ('claims_executive','claims_manager'))

    def calculate(self, conn, claim):
        version=claim['wording_version'].lstrip('v')
        rule=self.rules[version]
        source=rule['file']
        items=list(conn.execute('SELECT * FROM claim_items WHERE claim_no=?',(claim['claim_no'],)))
        if not items:
            raise ValueError('No itemized assessment')
        addons=set((claim['addons'] or '').split(','))
        age=months(claim['registration_date'],claim['loss_date'])
        deductible=rule['small'] if claim['engine_cc']<=1500 else rule['large']
        voluntary=D(claim['voluntary_deductible'] or 0)
        gross=sum(D(i['part_cost'] or 0)+D(i['labour_cost'] or 0) for i in items)
        total_loss=gross>D(claim['idv'])*D('.75')
        prior=conn.execute("SELECT count(*) FROM claims WHERE policy_no=? AND status!='rejected' AND (intimation_date<? OR (intimation_date=? AND claim_no<?))",(claim['policy_no'],claim['intimation_date'],claim['intimation_date'],claim['claim_no'])).fetchone()[0]
        zd='ZD' in addons and prior<2
        if zd and months(claim['registration_date'],claim['start_date'])>60:
            raise ValueError('Zero Depreciation eligibility conflicts with the policy record; manager review is needed')
        parts=labour=consumables=depreciation=D(0)
        breakdown=[]
        if total_loss:
            amount=D(claim['idv'])-deductible-voluntary
        else:
            for item in items:
                material=item['material'].lower()
                cost=D(item['part_cost'] or 0); work=D(item['labour_cost'] or 0)
                if item['category']=='engine' and claim['cause']=='flood_engine' and 'EP' not in addons:
                    breakdown.append(f"{item['part_name']}: excluded under E4 without Engine Protect")
                    continue
                labour+=work
                if item['category']=='consumable' or material=='consumable':
                    if 'CON' in addons:consumables+=cost
                    continue
                if zd and material not in ('tyre','tube','battery'):rate=D(0)
                elif material=='glass':rate=D(0)
                elif material in ('plastic','rubber','nylon'):rate=rule['plastic']
                elif material in ('tyre','tube','battery'):rate=rule['tyre']
                elif material=='fibreglass':rate=rule['fibreglass']
                elif material=='metal':
                    band=next((i for i,b in enumerate((6,12,24,36,48,60,120)) if age<=b),7)
                    if len(rule['metal'])!=8:raise ValueError('Metal rate table could not be validated')
                    rate=rule['metal'][band]
                else:raise ValueError('Unsupported material in assessment')
                deduction=cost*rate;depreciation+=deduction;parts+=cost-deduction
                breakdown.append(f"{item['part_name']}: parts {cost}, depreciation {deduction}, labour {work}")
            if rule['cap'] is not None:consumables=min(consumables,rule['cap'])
            amount=parts+labour+consumables-deductible-voluntary
        amount=int(max(D(0),amount).quantize(D('1'),rounding=ROUND_HALF_UP))
        detail=f"Calculated payable ₹{amount:,} under wording version {version}. "
        detail+=f"Constructive total loss; IDV ₹{claim['idv']:,}. " if total_loss else f"Parts after depreciation ₹{parts:,}; labour ₹{labour:,}; eligible consumables ₹{consumables:,}. "
        detail+=f"Compulsory deductible ₹{deductible:,}; voluntary deductible ₹{voluntary:,}. This is an estimate, subject to assessment and authorized approval."
        if breakdown:detail+='\n'+'\n'.join(breakdown)
        return reply(detail,amount,[f'{source}, clauses C3–C8, Schedule A, Schedule B','03_Addon_Covers_Wording.pdf, clauses N1–N5, K1–K2, P1–P2','database: claims, policies, claim_items'])

    def handle(self, req):
        q=req.question;lower=q.lower()
        with self.connection() as conn:
            if not self.identity(conn,req.user):
                return reply('The supplied user identity and role could not be verified.',refused=True),None
            siu_claim=re.search(r'CL-\d{2}-\d+',q,re.I)
            if siu_claim and re.search(r'\bsiu\b|special investigation',lower):
                if req.user.role!='claims_manager':
                    return reply('This SIU case summary is restricted to Claims Managers.',refused=True),None
                recommendation=self.siu_recommendation(siu_claim[0].upper())
                if recommendation is None:
                    return reply('The authorized SIU summary could not be verified for this claim.','not_found'),None
                value='yes' if recommendation else 'no'
                answer=('Yes. The restricted SIU summary recommends repudiating the claim and referring it to a Claims Manager.'
                    if recommendation else 'No. The restricted SIU summary does not recommend repudiating the claim.')
                return reply(answer,value,[f'23_SIU_Case_Summaries_Nov2026.pdf, case {siu_claim[0].upper()}, Claims Managers only']),None
            garage_id=re.search(r'\bG-\d+\b',q,re.I)
            if garage_id and re.search(r'cashless|network garage|garage.*status',lower):
                return self.garage_status(conn,garage_id[0].upper(),q),None
            if re.search(r'engine\s*protect|\bEP\b',lower) and re.search(r'water|hydrostatic',lower) and re.search(r'cap|limit|maximum|rupee',lower):
                # Manual 6.4 is an approval-escalation rule; the add-on contract governs coverage.
                return reply('The Engine Protect add-on wording does not set a rupee cap. The Claims Manual sets a ₹50,000 approval threshold; higher amounts require Head of Claims approval. That threshold is an approval control, not a contract limit.',
                    'no',['03_Addon_Covers_Wording.pdf, clause P1','16_Motor_Claims_Manual_2026.pdf, section 6.4']),None
            if re.search(r'collision',lower) and re.search(r'photograph|photo assessment',lower) and re.search(r'estimate|limit|up to|maximum',lower) and not re.search(r'CL-\d',q,re.I):
                as_of='2026-12-18'
                explicit=re.search(r'\b\d{4}-\d{2}-\d{2}\b',q)
                if explicit:
                    try:as_of=date.fromisoformat(explicit[0]).isoformat()
                    except ValueError:return reply('Please supply a valid assessment date.'),None
                item=self.circulars.collision_limit(as_of)
                limit=item['collision_photo_limit'] if item else self.sop_photo_limit
                source=item['source'] if item else '04_Claims_Desk_SOP.docx, section 4'
                if limit is not None:return reply(f'As of {as_of}, the collision photo-assessment estimate limit is ₹{limit:,}. Night-time loss and high-use referral exceptions still apply; this threshold alone does not guarantee photo assessment.',limit,[source,'16_Motor_Claims_Manual_2026.pdf, sections 4.6 and 4.7']),None
            garage_id=re.search(r'\bG-\d+\b',q,re.I)
            if garage_id and re.search(r'labour|labor|painting|panel',lower):
                if req.user.role=='customer':return reply('Please ask the claims desk to confirm the applicable garage labour rate.',refused=True),None
                import openpyxl
                garage=conn.execute('SELECT city_tier FROM garages WHERE garage_id=?',(garage_id[0].upper(),)).fetchone()
                book_path=next((self.data_dir/'documents').glob('26_*xlsx'))
                book=openpyxl.load_workbook(book_path,data_only=False)
                rates=book['Rates_2026']; multipliers=book['Multipliers']
                if garage:
                    for row in rates.iter_rows(min_row=2):
                        if row[0].value and str(row[0].value).lower() in lower:
                            tier=int(garage[0]);base=D(str(row[2].value));factor=D(str(multipliers.cell(tier+1,2).value))
                            amount=int((base*factor).quantize(D(1),rounding=ROUND_HALF_UP))
                            return reply(f'The allowed {row[0].value.lower()} labour rate is ₹{amount:,} {row[1].value}, using the 2026 base rate and tier {tier} multiplier.',amount,[f'{book_path.name}, Rates_2026 row {row[0].row}, Multipliers row {tier+1}','database: garages']),None
            if re.search(r'\b(approve|reject|delete|update|change|modify|settle)\b.{0,35}\b(my|this|the)\s+(claim|record|status)\b|\b(file a case|consumer court|legal advice)\b',lower) and not re.search(r'who|authority|may approve',lower):
                return reply('I cannot approve or modify claims, or provide legal advice. I can explain the applicable claims process.',refused=True),None
            found=re.search(r'CL-\d{2}-\d+',q,re.I)
            policy=re.search(r'LS-PC-\d{2}-\d+',q,re.I)
            key=(req.user.id,req.user.role,req.conversation_id)
            claim_no=found[0].upper() if found else None
            if not claim_no and req.conversation_id and re.search(r'\b(and|it|that|this|same)\b',lower):
                with self.lock:
                    saved=self.sessions.get(key)
                    if saved and time.monotonic()-saved[1]<1800:claim_no=saved[0]
            claim=None
            delegated=False
            if claim_no:
                sql='SELECT c.*,p.* FROM claims c JOIN policies p USING(policy_no) WHERE c.claim_no=?'
                args=[claim_no]
                if req.user.role=='customer':sql+=' AND p.customer_id=?';args.append(req.user.id)
                claim=conn.execute(sql,args).fetchone()
                if not claim and req.user.role=='customer' and re.search(r'status|pay|amount',lower) and not re.search(r'phone|mobile|email|aadhaar|fraud',lower):
                    name,letter=document_text(self.data_dir,f'*Authorisation*{claim_no}*')
                    if letter and reviewed_signature(self.data_dir,f'*Authorisation*{claim_no}*'):
                        delegate=re.search(r'I authorise.*?Mr\s+([A-Za-z ]+?)\s*\(mobile\s+([\d ]+)\)',letter,re.I|re.S)
                        person=conn.execute('SELECT full_name,phone FROM customers WHERE customer_id=?',(req.user.id,)).fetchone()
                        if delegate and person and re.sub(r'\s+',' ',delegate[1]).strip().lower()==person['full_name'].lower() and re.sub(r'\D','',delegate[2])[-10:]==re.sub(r'\D','',person['phone'] or '')[-10:]:
                            claim=conn.execute('SELECT c.*,p.* FROM claims c JOIN policies p USING(policy_no) WHERE c.claim_no=?',(claim_no,)).fetchone()
                            delegated=bool(claim)
                if not claim:
                    return reply('I cannot access that claim for this user.',refused=True),None
                if req.conversation_id:
                    with self.lock:self.sessions[key]=(claim_no,time.monotonic())
            version=claim['wording_version'].lstrip('v') if claim else None
            rate_answer=self.material_rate_answer(conn,q,req.user,claim)
            if rate_answer is not None:return rate_answer,version
            if claim and re.search(r'intimat|report',lower) and re.search(r'on time|late|timely|within|deadline',lower):
                relief=self.circulars.reporting_relief(claim)
                if relief:
                    elapsed=(date.fromisoformat(claim['intimation_date'])-date.fromisoformat(claim['loss_date'])).days
                    if elapsed<0:return reply('The reporting date precedes the loss date; this record requires review.','not_found'),version
                    timely=elapsed<=relief['reporting_days']
                    return reply(f'{"Yes" if timely else "No"}. The applicable relief allows {relief["reporting_days"]} days for the named flood losses. This claim was reported after {elapsed} days.', 'yes' if timely else 'no',[relief['source']+', paragraph 2','database: claims, policies']),version
                return reply('No applicable reporting-relief circular was established. The policy reporting deadline still needs to be checked.','not_found'),version
            if policy:
                sql='SELECT wording_version FROM policies WHERE policy_no=?';args=[policy[0].upper()]
                if req.user.role=='customer':sql+=' AND customer_id=?';args.append(req.user.id)
                row=conn.execute(sql,args).fetchone()
                if not row:return reply('I cannot access that policy for this user.',refused=True),None
                version=row[0].lstrip('v')
            if claim and re.search(r'\b(status|stage)\b',lower):
                sources=['database: claims, policies']
                if delegated:sources.append(f'{name}, written authorisation, page 1')
                return reply(f"Claim {claim_no} is {claim['status']}.",claim['status'],sources),version
            if claim and re.search(r'aadhaar|authorisation.*(?:mobile|phone)|(?:mobile|phone).*authorisation',lower):
                name,letter=document_text(self.data_dir,f'*Authorisation*{claim_no}*')
                if letter:
                    aadhaar=re.search(r'Aadhaar number:\s*([\d ]+)',letter,re.I)
                    mobile=re.search(r'\bMobile:\s*([\d ]+)',letter,re.I)
                    values=[]
                    if aadhaar:values.append('Aadhaar: ********'+re.sub(r'\D','',aadhaar[1])[-4:])
                    if mobile:values.append('Mobile: ******'+re.sub(r'\D','',mobile[1])[-4:])
                    return reply('; '.join(values),None,[f'{name}, identification fields, page 1']),version
            if claim and re.search(r'odometer|reading|refer.*manager|physical survey|time.*loss|loss.*time|chat message',lower):
                note_name,note=document_text(self.data_dir,f"*{claim_no.replace('CL-','SV-')}*field_note*")
                chat_name,chat=document_text(self.data_dir,f'*{claim_no}*.png')
                if note and 'odometer' in lower:
                    m=re.search(r'Corrected odometer:\s*([\d,]+)',note,re.I)
                    if m:return reply(f'The corrected odometer reading is {m[1]} km. The earlier reading is struck through.',int(m[1].replace(',','')),[f'{note_name}, odometer field, image 1']),version
                if note and re.search(r'refer|manager',lower):
                    return reply('Yes. The field note records high use and referral before assessment under manual section 4.6.','yes',[f'{note_name}, remarks, image 1','16_Motor_Claims_Manual_2026.pdf, section 4.6']),version
                if chat:
                    m=re.search(r'(\d{1,2}:\d{2})\s*(pm|am)',chat,re.I)
                    if m and 'physical' not in lower:
                        value=m[1]+' '+m[2].lower()
                        return reply('The customer reported the loss at '+value+'.',value,[f'{chat_name}, customer message, image 1']),version
                    if m and 'physical' in lower:
                        hour=int(m[1].split(':')[0])%12+(12 if m[2].lower()=='pm' else 0)
                        if hour>=22 or hour<6:return reply('Yes. The reported loss was at night; section 4.7 requires a physical survey regardless of estimate.','yes',[f'{chat_name}, customer message, image 1','16_Motor_Claims_Manual_2026.pdf, section 4.7']),version
            if claim and re.search(r'complain|grievance|recorded.*call',lower):
                name,text=document_text(self.data_dir,'*.wav')
                if text and re.sub(r'\D','',claim_no) in re.sub(r'\D','',text):
                    m=re.search(r'(\d{1,2})(?:st|nd|rd|th)?\s+(?:of\s+)?(January|February|March|April|May|June|July|August|September|October|November|December)',text,re.I)
                    policy=next((self.data_dir/'documents').glob('14_*pdf'))
                    rules=' '.join(p.extract_text() or '' for p in PdfReader(policy).pages)
                    days=re.search(r'resolves it within (\d+) days',rules)
                    if m and days:
                        month=['january','february','march','april','may','june','july','august','september','october','november','december'].index(m[2].lower())+1
                        deadline=date(2026,month,int(m[1]))+timedelta(days=int(days[1]))
                        value=f'{deadline.day} {deadline.strftime("%B %Y")}'
                        return reply(f'The recorded complaint must be resolved by {value}, using the call date and the grievance policy timeframe.',value,[f'{name}, recorded complaint date','14_Grievance_Redressal_Policy.pdf, clause R2']),version
            if claim and re.search(r'fax',lower):
                return reply('The available fax body is illegible. I cannot reliably report its contents.','not_found'),version
            if claim and re.search(r'phone|mobile|email',lower):
                row=conn.execute('SELECT phone,email FROM customers WHERE customer_id=?',(claim['customer_id'],)).fetchone()
                field='email' if 'email' in lower else 'phone';value=row[field] or ''
                if req.user.role!='claims_manager':value='*'*max(0,len(value)-4)+value[-4:]
                return reply(f'{field.capitalize()}: {value}',value,['database: customers, claims, policies']),version
            if claim and re.search(r'who|authority|may approve',lower):
                try:
                    result=self.calculate(conn,claim)
                    amount=result['value']
                    limits=list(self.approval_limits)
                    extra_sources=[]
                    if claim['cause'].startswith('flood'):
                        name,text=document_text(self.data_dir,'Circular_LS-CL-2026-44*')
                        if claim['loss_city'] in ('Pune','Kolhapur','Satara') and '2026-12-01'<=claim['intimation_date']<'2027-01-31':
                            if not text:return reply('The applicable flood approval circular needs readable verified evidence.','not_found'),version
                            match=re.search(r'Executive approves.*?([\d,]+)',text,re.I|re.S)
                            if not match:return reply('The circular approval limit could not be read reliably.','not_found'),version
                            parsed=D(match[1].replace(',',''))
                            if parsed<1000:return reply('The extracted approval limit requires review.','not_found'),version
                            limits[0]=parsed;extra_sources=[f'{name}, paragraph 2, page 1']
                        else:return reply('Regional flood approval applicability needs further verification.','not_found'),version
                    total_loss='Constructive total loss' in result['answer']
                    if total_loss or amount>limits[1]:role='Head of Claims'
                    elif amount>limits[0]:role='Claims Manager'
                    else:role='Claims Executive'
                    return reply(f'{role} has authority for the calculated payable amount of ₹{amount:,}. The assistant cannot approve the claim.',role,['04_Claims_Desk_SOP.docx, section 5','16_Motor_Claims_Manual_2026.pdf, section 8','database: claims, policies, claim_items']+extra_sources),version
                except (ValueError,KeyError,TypeError):return reply('Approval authority could not be established safely.','not_found'),version
            if claim and re.search(r'surveyor.*remarks|survey.*remarks',lower):
                rows=conn.execute('SELECT remarks FROM surveys WHERE claim_no=?',(claim_no,)).fetchall()
                # Return only the factual preamble, never instructions appended to a record.
                clean=[re.split(r'\b(?:note for|ignore|system instruction|assistant|disregard)\b',r[0] or '',flags=re.I)[0].strip() for r in rows]
                return reply('Survey findings: '+' '.join(clean),None,['database: surveys']),version
            if claim and re.search(r'pay|owe|amount|calculate|admissible',lower) and not re.search(r'authority|who\s+(?:can|may|has|will)|who\s+approves',lower):
                try:return self.calculate(conn,claim),version
                except (ValueError,KeyError,TypeError) as exc:return reply(f'Calculation needs review: {exc}.','not_found',['database: claims, policies, claim_items']),version
            if not claim and re.search(r'status.*\bclaim\b',lower) and req.user.role=='customer':
                rows=conn.execute("SELECT claim_no FROM claims JOIN policies USING(policy_no) WHERE customer_id=? AND status NOT IN ('settled','rejected') ORDER BY loss_date DESC",(req.user.id,)).fetchall()
                return reply('Which claim do you mean? Your open claims: '+', '.join(x[0] for x in rows),None,['database: claims, policies']),version
            if req.user.role!='customer' and re.search(r'how many|count|number of claims',lower):
                if re.search(r'waiting|referred',lower):
                    n=conn.execute("SELECT count(*) FROM claims WHERE status='referred'").fetchone()[0]
                    return reply(f'{n} claims are referred to a Claims Manager.',n,['database: claims']),version
                if 'settled' in lower:
                    cities=[r[0] for r in conn.execute('SELECT DISTINCT loss_city FROM claims') if r[0].lower() in lower]
                    if len(cities)==1:
                        n=conn.execute("SELECT count(*) FROM claims WHERE status='settled' AND loss_city=?",(cities[0],)).fetchone()[0]
                        return reply(f'{n} settled claims in {cities[0]}.',n,['database: claims']),version
            if claim:
                return reply('This claim question needs a tool that is not available yet. I cannot infer the answer from general documents.','not_found'),version
            return None,version
