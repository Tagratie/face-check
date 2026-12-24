# The final target: how good-looking people find a face, compared with everyday people of the same apparent age and gender,
# with the averages of all backgrounds levelled and the effect of the head's turn removed. Mean 0, spread 1 on everyday photos.
import sys,os,numpy as np; sys.path.insert(0,os.path.dirname(__file__)); from teach import *; from common import turn,angle
EDGES=[0,6,12,20,30,40,50,60,70,91]
YOUNG=float(os.environ.get('YOUNG','28'))   # everybody who looks younger is compared with people of this age
def faces(extra=()):
    Z=[np.load(f'{S}/data/{n}.npz') for n in('ffhq_a','ffhq_b',*extra)]; return np.concatenate([nz(z['clip']) for z in Z]),np.array([angle(d) for z in Z for d in z['det']])
def turn_curve(r,t,g,h,ok):
    """What the head's turn alone does to a score: middle and spread in steps, compared at the same smile and gender"""
    h=h/50; W=np.stack([np.ones(len(r)),h,h*h,g],1); f=ok&(t<12); q=r-W@np.linalg.lstsq(W[f],r[f],rcond=None)[0]; tx=[];tm=[];ts=[]
    for lo,hi in zip(EDGES,EDGES[1:]):
        i=ok&(t>=lo)&(t<hi)
        if i.sum()<80: continue
        a,b,c=np.percentile(q[i],[16,50,84]); tx.append(np.median(t[i])); tm.append(b); ts.append((c-a)/2)
    return tx,list(np.array(tm)-tm[0]),ts
def child(X):
    import pickle; return pickle.load(open(S+'/data/kid.pkl','rb'))(X)>.3   # see kid.py
RACE=['white','black','asian','hispanic','middle-eastern','native','islander']
class Look:
    def __init__(s,extra=None,mix=0,verbose=False,src=()):
        Y=ratings(); Xo=nz(np.load(S+'/data/omi.npz')['clip']); s.H=heads(); s.E={g:make_pipeline(StandardScaler(),Ridge(300)).fit(Xo,Y[g]) for g in RACE}; s.extra,s.mix=extra,mix
        F,t=faces(src); a,g=s.H['age'].predict(F),s.H['gender'].predict(F)/100; ok=(a>=18)&(a<75)&~child(F)
        p=s.raw(F); B=s.basis(a,g); s.w=np.zeros(6)
        for _ in range(8): # robust: ignore the tails when finding what is typical
            r=p-B@s.w; q=np.clip((r-np.median(r[ok]))/(1.2*r[ok].std()),-2,2); v=ok*(1-(q/2.001)**2); s.w=np.linalg.lstsq(B*v[:,None]**.5,p*v**.5,rcond=None)[0]
        r=p-B@s.w; 
        # spread by age and gender, so a score means the same for everybody
        s.vw=np.linalg.lstsq(B[ok],abs(r[ok]),rcond=None)[0]; r=r/np.maximum(.4*abs(r[ok]).mean(),B@s.vw)
        m=s.member(F); s.rw=np.linalg.solve((m*ok[:,None]).T@m+20*np.eye(m.shape[1]),(m*ok[:,None]).T@r); r=r-m@s.rw
        s.tx,s.tm,s.ts=turn_curve(r,t,g,s.H['happy'].predict(F),ok); r0=np.median(r[ok&(t<12)]); s.tm=[v+r0 for v in s.tm]
        r=(r-np.interp(t,s.tx,s.tm))/np.interp(t,s.tx,s.ts); s.base=np.sort(r[ok]); s.F,s.a,s.g,s.t,s.r,s.ok=F,a,g,t,r,ok
        if verbose: print('turn',np.round(s.tx),'mean',np.round(s.tm,2),'spread',np.round(s.ts,2)); print('percentiles 1 5 25 50 75 95 99:',np.percentile(r[ok],[1,5,25,50,75,95,99]).round(2)); top=m.argmax(1); print('background means after levelling',{k:'%.2f'%r[ok&(top==j)].mean() for j,k in enumerate(RACE) if (ok&(top==j)).sum()>20})
    def basis(s,a,g): a=np.clip(a,YOUNG,75)/50; return np.stack([np.ones(len(a)),a,a*a,g,g*a,g*a*a],1)
    def raw(s,X): r=s.H['attractive'].predict(X); return r+(s.mix*s.extra(X) if s.mix else 0)
    def member(s,X): e=np.clip(np.stack([s.E[k].predict(X) for k in RACE],1),1,None)**4; return e/e.sum(1,keepdims=True)
    def __call__(s,X,t=None):
        a,g=s.H['age'].predict(X),s.H['gender'].predict(X)/100; B=s.basis(a,g); r=(s.raw(X)-B@s.w)/np.maximum(.4*abs(s.r).mean(),B@s.vw)-s.member(X)@s.rw
        return r if t is None else (r-np.interp(t,s.tx,s.tm))/np.interp(t,s.tx,s.ts)
    def pct(s,z): return np.searchsorted(s.base,z)/len(s.base)*100
def report(L,name=''):
    from lon import london; import json
    Zl,view,pid,yl,I=london(); X=nz(Zl['clip']); t=np.array([angle(d) for d in Zl['det']]); sx=np.array([I[p]['face_gender'][0] for p in pid]); z=L(X,t); f=dict(zip(pid[view=='neutral_front'],z[view=='neutral_front'])); o=[]
    for v in('neutral_front','smiling_front','neutral_left_3quarter','neutral_right_3quarter','neutral_left_profile','neutral_right_profile'): i=view==v; o.append('%s w %.2f m %.2f mean %.2f sd %.2f own front r %.2f off %.2f'%(v.ljust(22),*[np.corrcoef(z[i&(sx==s)],yl[i&(sx==s)])[0,1] for s in'fm'],z[i].mean(),z[i].std(),np.corrcoef(z[i],[f[p] for p in pid[i]])[0,1],np.mean([abs(a-f[p]) for a,p in zip(z[i],pid[i])])))
    print(name,'London:\n  '+'\n  '.join(o))
    T=np.load(S+'/data/tv.npz'); z=L(nz(T['clip'])); print(' Smallville:',', '.join('%s %.2f (top %.0f%%)'%(w,v,100-L.pct(v)) for w,v in sorted(zip(T['who'],z),key=lambda x:-x[1]) if w in('Tom Welling','Kristin Kreuk','Sam Jones III','Erica Durance','Jensen Ackles')))
if __name__=='__main__':
    import ctypes,pickle; ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(),0x40); L=Look(verbose=True,src=sys.argv[1:]); L.__class__.__module__='look'; import look; M=look.Look.__new__(look.Look); M.__dict__=L.__dict__; pickle.dump(M,open(S+'/data/look'+os.environ.get('SUF','')+'.pkl','wb')); report(M,'human ratings only')
