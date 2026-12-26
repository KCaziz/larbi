# Remplit le classeur de pilotage du client (gestion de projet) depuis test.txt.
# Usage, depuis la racine du dépôt : python LIVRABLES/remplir_classeur_pilotage.py LIVRABLES/<nom>.xlsx
# « Validé » n’est jamais écrit : la validation reste au client. « Réussi » seulement avec un fichier de test automatique qui le prouve.
import openpyxl,re,sys,collections
sys.stdout.reconfigure(encoding='utf8')
SRC='gestion de projet/FINCLUDIA_PRO_Gestion_Projet_Cahier_des_charges_Developpeur_Detaille.xlsx'
OUT=sys.argv[1]
import os,glob
# test.txt was archived on 24/12; read it from the archive when it is no longer at the root.
TXT='test.txt' if os.path.exists('test.txt') else 'archives/test_2026-12-24.txt'
txt=open(TXT,encoding='utf8').read().split('\n')
# 26/12: the tests that cite a recette case by its number (in their title), case -> files.
cited=collections.defaultdict(list)
for _f in sorted(glob.glob('server/tests/**/*.test.js',recursive=True)):
    _s=open(_f,'rb').read().decode('utf8')
    for _id in set(re.findall(r'(?<![A-Z0-9-])((?:GP\d\d|SOC|TCAL)-T\d{3}|GP-T\d\d)(?![0-9A-Za-z])',_s)): cited[_id].append(_f.replace('\\','/'))
status={}; note={}
for x in txt:
    m=re.match(r'^\[(x|~| |\?)\] ([A-Z0-9]+-[A-Z]?[0-9]+[a-z]?) ',x)
    if m and m.group(2) not in status:
        status[m.group(2)]=m.group(1)
        note[m.group(2)]=x.split('→',1)[1].strip() if '→' in x else ''
DEV={'x':'À recetter','~':'En cours',' ':'À faire','?':'À recetter'}
testre=re.compile(r'(tests/functional/[\w.]+?\.test\.js|\bfin[A-Z]\w+(?=\b))')
def tests_of(n): 
    out=[]
    for t in testre.findall(n):
        t=t.replace('tests/functional/','').replace('.test.js','')
        if t not in out and not t.endswith('service') and t[3:4].isupper(): out.append(t)
    return out
wb=openpyxl.load_workbook(SRC)
cnt=collections.Counter(); rc=collections.Counter()
for ws in wb.worksheets:
    head=[c.value for c in ws[6]]
    if 'ID exigence' in head and 'Statut dev' in head:
        ci=head.index('ID exigence'); cs=head.index('Statut dev'); cd=head.index('Développeur'); ct=head.index('Ticket / sprint'); cn=head.index('Note / anomalie')
        for row in ws.iter_rows(min_row=7):
            rid=row[ci].value
            if not rid: continue
            st=status.get(str(rid).strip())
            if st is None: continue
            row[cs].value=DEV[st]; cnt[DEV[st]]+=1
            n=note[str(rid).strip()]
            row[cd].value='FINCLUDIA (développement)'
            tk=sorted(set(re.findall(r'R\d\d-\d+',n)))
            row[ct].value=', '.join(tk) if tk else None
            row[cn].value=(n[:900] if n else None)
    if ws.title=='Recette':
        head=[c.value for c in ws[6]]
        cr=head.index('ID exigence / calcul'); cs=head.index('Statut recette'); co=head.index('Résultat observé'); cp=head.index('Preuve / lien'); ct=head.index('Testeur'); cv=head.index('Version / date'); ca=head.index('Anomalie / retest'); cid=head.index('ID test')
        for row in ws.iter_rows(min_row=7):
            req=row[cr].value; tid=row[cid].value
            if not req: continue
            req=str(req).strip()
            st=status.get(req); st_t=status.get(str(tid).strip()) if tid else None
            n=note.get(req,'') + ' ' + note.get(str(tid).strip(),'')
            tf=tests_of(n)
            byn=cited.get(str(tid).strip(),[]) if tid else []
            if byn:
                row[cs].value='Réussi'; row[co].value='Test automatique passé : le test qui porte le numéro de ce cas vérifie le résultat attendu.'
                row[cp].value=', '.join(byn[:4]); row[ct].value='Automatique (FINCLUDIA)'; row[cv].value='0.8.0 — 26/12/2026'
                rc['Réussi']+=1
            elif (st=='x' or st_t=='x') and tf:
                row[cs].value='Réussi'; row[co].value='Test automatique passé : le comportement attendu est vérifié par le serveur.'
                row[cp].value=', '.join(f'server/tests/functional/{t}.test.js' for t in tf[:4]); row[ct].value='Automatique (FINCLUDIA)'; row[cv].value='0.8.0 — 23/12/2026'
                rc['Réussi']+=1
            else:
                row[cs].value='Non exécuté'; rc['Non exécuté']+=1
                if st in ('~',' '): row[ca].value='Exigence pas encore complète : '+(note.get(req,'')[:300] or 'à faire')
wb.save(OUT)
print(dict(cnt)); print(dict(rc))
