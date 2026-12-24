# Judging single parts from any angle: learned from faces measured near the front, corrected for the effect of the head's turn. Output: as it would measure from the front.
import json,sys,os,glob,pickle,numpy as np; sys.path.insert(0,os.path.dirname(__file__)); from look import *
PARTS=['faceRatio','jaw','lowerFace','midface','lowerThird','chin','eyeSpacing','eyeWidth','eyeOpen','eyeTilt','browHeight','noseWidth','mouthWidth','lipFull']; TURN=[2.5,8.5,16,25,36]; EDGE=[(0,6),(4,13),(11,21),(18,32),(28,60)]
def measured():
    """all everyday faces with measurements: M (dict of arrays), X (teacher features), t (turn from five points), rows"""
    rd=lambda f:[x.strip().replace('\\','/') for x in open(f,encoding='utf8') if x.strip()]; Z={n:np.load(f'{S}/data/{n}.npz') for n in('ffhq_a','ffhq_b')}; pos={}
    for n,z in Z.items(): pos.update({str(f).replace('\\','/'):(n,k) for k,f in enumerate(z['files'][z['ok']])})
    L=[]; add=lambda name,files:L.extend((v,pos[f]) for i,f in enumerate(files) for v in [json.load(open(f'{S}/data/lm/{name}.json')) if i==-1 else D.get(f'{i:05d}.jpg')] if v and f in pos)
    D=json.load(open(S+'/data/lm/ffhq.json')); add('ffhq',rd(S+'/data/ffhq_lm.txt')); F=rd(S+'/data/more_lm_0.txt') if os.path.exists(S+'/data/more_lm_0.txt') else []
    for j in range(20):
        p=f'{S}/data/lm/m{j}.json'
        if os.path.exists(p): D=json.load(open(p)); add(f'm{j}',F[j*2000:(j+1)*2000])
    C={n:nz(z['clip']) for n,z in Z.items()}; T={n:np.array([angle(d) for d in z['det']]) for n,z in Z.items()}; return {k:np.array([v[k] for v,_ in L],float) for k in L[0][0]},np.stack([C[n][i] for _,(n,i) in L]),np.array([T[n][i] for _,(n,i) in L]),[p for _,p in L]
class Parts:
    def __init__(s,extra=(),alpha=2000):
        H=pickle.load(open(S+'/data/look.pkl','rb')).H; M,X,t,_=measured(); age=H['age'].predict(X); g=H['gender'].predict(X)/100; ya=abs(M['yaw']); ok=(age>=18)&~child(X)&(ya<25)&(abs(M['pitch']-4)<18); s.n=int(ok.sum()); s.R={}
        for k in PARTS:
            y=M[k].copy()
            for m in(g<.5,g>=.5): mid=[np.median(y[m&(age>=18)&(ya>=lo)&(ya<hi)]) for lo,hi in EDGE]; y[m]-=np.interp(ya[m],TURN,mid)-mid[0]   # the measurement itself drifts a little when the head turns
            s.R[k]=make_pipeline(StandardScaler(),Ridge(alpha)).fit(X[ok],np.clip(y[ok],*np.percentile(y[ok],[.7,99.3])))
        F,t=faces(extra); kid=child(F); a=H['age'].predict(F); g=H['gender'].predict(F)/100; h=H['happy'].predict(F); E=s.raw(F); c=[turn_curve(E[:,j],t,g,h,(a>=18)&(a<75)&~kid) for j in range(len(PARTS))]; s.tx=c[0][0]; s.sh=np.array([x[1] for x in c]).T; s.sd=E[a>=18].std(0)
    def raw(s,X): return np.stack([s.R[k].predict(X) for k in PARTS],1)
    def __call__(s,X,t): return s.raw(X)-np.stack([np.interp(t,s.tx,s.sh[:,j]) for j in range(len(PARTS))],1)
if __name__=='__main__':
    import ctypes; ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(),0x40); import parts; P=parts.Parts(sys.argv[1:]); pickle.dump(P,open(S+'/data/parts'+os.environ.get('SUF','')+'.pkl','wb')); print('learned from',P.n,'faces; turn steps',np.round(P.tx)); print('shift removed at the strongest turn, in spreads:',' '.join('%s %.1f'%(k,v) for k,v in zip(PARTS,P.sh[-1]/P.sd)))
    from lon import london; Z,view,pid,yl,I=london(); X=nz(Z['clip']); t=np.array([angle(d) for d in Z['det']]); D=json.load(open(S+'/data/lm/london.json')); ll=[x.strip().replace('\\','/') for x in open(S+'/data/london.txt',encoding='utf8')]; ix={f:i for i,f in enumerate(ll)}; files=[str(f).replace('\\','/') for f in Z['files'][Z['ok']]]; m=[D.get(f'{ix[f]:05d}.jpg') for f in files]; sx=np.array([I[p]['face_gender'][0] for p in pid]); E=P(X,t); V=['neutral_front','smiling_front','neutral_left_3quarter','neutral_right_3quarter','neutral_left_profile','neutral_right_profile']
    print('turn by view',' '.join('%s %.0f'%(v[8:],np.median(t[view==v])) for v in V)); print('r with the front measurement (men and women averaged), and how far off the average is, in spreads')
    for j,k in enumerate(PARTS):
        fr={q:x[k] for q,v,x in zip(pid,view,m) if v=='neutral_front' and x}; sd=np.std(list(fr.values())); o=[]
        for v in V: i=np.array([a==v and b in fr for a,b in zip(view,pid)]); y=np.array([fr[q] for q in pid[i]]); p=E[i,j]; o.append('%.2f %+.1f'%(np.mean([np.corrcoef(p[sx[i]==c],y[sx[i]==c])[0,1] for c in'fm']),(p.mean()-y.mean())/sd))
        print(k.ljust(11),' | '.join(o))
