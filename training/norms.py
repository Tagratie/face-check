# Writes app/norms.js: what everyday faces measure (women and men, five head turns, every background counted equally) and what raters prefer.
import json,sys,os,pickle,numpy as np; sys.path.insert(0,os.path.dirname(__file__)); from look import *; from parts import measured
import ctypes; ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(),0x40)
TURN=[2.5,8.5,16,25,36]; EDGE=[(0,6),(4,13),(11,21),(18,32),(28,60)]; QP=[1,5,15,30,50,70,85,95,99]
SYM=['symmetry','eyeLevel','browLevel','mouthLevel','noseCentre','chinCentre']; OFF=SYM
NX=np.random.RandomState(0).randn(200000)
def wq(v,w,ps): o=np.argsort(v); c=np.cumsum(w[o]); c=(c-.5*w[o])/c[-1]; return np.interp(np.array(ps)/100,c,v[o])
def build(M,z,age,g,mem,happy,kids):
    ya=abs(M['yaw']); ad=(age>=18)&~kids; share=np.stack([mem[:,0],mem[:,1],mem[:,2],mem[:,3:].sum(1)],1); bw=(share/np.maximum(share[ad].mean(0),.03)).sum(1); bw=np.minimum(bw,8)   # white, black, asian, others: equal say
    gi=np.minimum(mem.argmax(1),3); fr=ad&(ya<12)&(abs(M['pitch']-4)<16); W=np.stack([np.ones(len(z)),happy/50,(happy/50)**2,M['smile'],M['jaw_open']],1); r=z-W@np.linalg.lstsq(W[fr],z[fr],rcond=None)[0]; out={}
    def one(k,v,log,turns=True):
        N={}
        for s,m in(('w',g<.5),('m',g>=.5)):
            mid=[];sd=[]
            for lo,hi in EDGE:
                i=ad&m&(ya>=lo)&(ya<hi)&np.isfinite(v)&((M['smile']<.45) if k in('mouthWidth','lipFull','lipRatio','noseWidth') else True); i=i if i.sum()>40 else ad&m; q=wq(v[i],bw[i],[16,50,84]); mid.append(q[1]); sd.append((q[2]-q[0])/2)
            if not turns: mid=[mid[0]]*5; sd=[sd[0]]*5
            if not log:   # typical means typical for any background: from the lowest to the highest usual range of the groups
                x=(v-np.interp(ya,TURN,mid))/np.interp(ya,TURN,sd); R=[np.percentile(x[fr&m&(gi==j)],[16,84]) for j in range(4) if (fr&m&(gi==j)).sum()>40]; lo,hi=min(a for a,_ in R),max(b for _,b in R); mid=[a+c*(lo+hi)/2 for a,c in zip(mid,sd)]; sd=[c*(hi-lo)/2 for c in sd]
            x=np.clip((v-np.interp(ya,TURN,mid))/np.interp(ya,TURN,sd),-4,4); i=fr&m; A=np.stack([np.ones(i.sum()),np.clip(x[i],-3,3),np.clip(x[i],-3,3)**2-1],1); b=np.linalg.lstsq(A,r[i],rcond=None)[0]; e=r[i]-A@b; se=np.sqrt(np.diag(np.linalg.inv(A.T@A))*e.var()); r2=1-e.var()/r[i].var()
            b1=b[1]*max(0,1-(1.6*se[1]/abs(b[1]))**2); b2=min(0,b[2]*max(0,1-(1.6*se[2]/max(1e-9,abs(b[2])))**2))-.045   # keep only what is clearly there; far from usual always counts a little
            if log: b1=min(b1,-.08)
            p=b1*x+b2*x*x; N[s]=dict(mid=mid,sd=sd,b=[b1,b2],q=np.percentile(b1*NX+b2*NX*NX,QP),r=r2); one.x[k]=np.where(m,x,one.x.get(k,x)); one.p[k]=np.where(m,np.interp(p,N[s]['q'],QP),one.p.get(k,p))
        out[k]=dict(log=log,**N)
    one.x={};one.p={}; K=[k for k in M if k not in('yaw','pitch','roll','smile','jaw_open','blink','light','lightGap')]
    for k in K: one(k,np.log(M[k]+.15) if k in SYM else M[k],k in SYM,k not in('fullness','care','fresh'))
    pf=(one.x['lowerFace']+.5*one.x['jaw']+.5*one.x['faceRatio']+one.x['fullness']-one.x['eyeOpen'])/4; one('puffiness',pf,False); return out,one.x,one.p,bw,fr,ad
def js(out,scale,n):
    f=lambda v:[float('%.4g'%x) for x in v]; side=lambda n:'{ mid: %s, sd: %s, b: %s, q: %s, r: %.3f }'%(f(n['mid']),f(n['sd']),f(n['b']),f(n['q']),max(0,n['r']))
    return '\n'.join(['// Made by training/norms.py from {:,} everyday photos; do not edit by hand. Sums only, no pictures.'.format(n),'// mid and sd: usual value and spread at the head turns in TURN (degrees). b: how raters\' liking changes with it. q: spread of that','// liking at the percentiles in QP. r: share of the overall impression it explains. w: women, m: men.','export const TURN = %s, QP = %s;'%(TURN,QP),'// Overall impression (0 is an ordinary face, 1 is one step above) to the 1-10 number.','export const SCALE = %s;'%json.dumps(scale),'export const NORMS = {']+['  %s: { log: %d,\n    w: %s,\n    m: %s },'%(k,int(n['log']),side(n['w']),side(n['m'])) for k,n in out.items()]+['};',''])
if __name__=='__main__':
    L=pickle.load(open(S+'/data/look.pkl','rb')); H=L.H; M,X,t,rows=measured(); z=L(X,t); age=H['age'].predict(X); g=H['gender'].predict(X)/100; f=S+'/data/st_ffhq_a.npz'
    if os.path.exists(f): q={n:np.load(f'{S}/data/st_{n}.npz') for n in('ffhq_a','ffhq_b')}; kk=[str(k) for k in q['ffhq_a']['keys']]; P0={n:v['P'] for n,v in q.items()}; O=np.stack([P0[n][i] for n,i in rows]); M['fullness'],M['care'],M['fresh']=O[:,kk.index('weight')],O[:,kk.index('well-groomed')],50+15*O[:,kk.index('fresh')]; print('fullness, grooming and rested look as the small network sees them')
    else: M['fullness']=H['weight'].predict(X); M['care']=H['well-groomed'].predict(X); M['fresh']=50+15*pickle.load(open(S+'/data/fresh.pkl','rb'))(X,t)
    mem=L.member(X); out,x,p,bw,fr,ad=build(M,z,age,g,mem,H['happy'].predict(X),child(X)); top=mem.argmax(1)
    print('share of faces flagged (lowest 7%% / 18%% of liking), by background; and mean liking percentile'); 
    for k in out: print(k.ljust(11),'b w %+.2f %+.2f  m %+.2f %+.2f'%(*out[k]['w']['b'],*out[k]['m']['b']),' r %.3f %.3f'%(out[k]['w']['r'],out[k]['m']['r']),'| flagged <18:',' '.join('%s %.0f%%'%(n[:5],100*(p[k][fr&(top==j)]<18).mean()) for j,n in enumerate(RACE) if (fr&(top==j)).sum()>25))
    P=np.stack([p[k] for k in out],1); print('mean of all feature percentiles vs look: r %.2f'%np.corrcoef(P[fr].mean(1),z[fr])[0,1],'; flagged per face median %.0f (10-90%%: %.0f..%.0f)'%tuple(np.percentile((P[fr]<18).sum(1),[50,10,90])))
    scale=json.load(open(S+'/data/scale.json')) if os.path.exists(S+'/data/scale.json') else [[-3,3],[-2.2,3.8],[-1.55,4.8],[-1.2,5.3],[-.66,6],[0,6.8],[.67,7.9],[1.15,9],[1.73,9.4],[2.4,9.8],[3.2,10]]; open(S+'/data/norms.js','w').write(js(out,scale,int(ad.sum()))); print(os.path.getsize(S+'/data/norms.js'),'bytes')
