import sys,os,csv,re,numpy as np; S=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
def london():
    Z=np.load(S+'/data/london.npz'); f=[str(x).replace('\\','/') for x in Z['files'][Z['ok']]]; view=np.array([x.split('/')[-2] for x in f]); pid=np.array([x.split('/')[-1][:3] for x in f])
    R=list(csv.reader(open(S+'/data/london/zip/ratings.csv'))); H=R[0]; M={}
    for j,h in enumerate(H):
        if h.startswith('X'): v=[float(r[j]) for r in R[1:] if r[j] not in('','NA')]; M[h[1:]]=np.mean(v)
    I={r['face_id']:r for r in csv.DictReader(open(S+'/data/london/zip/info.csv'))}
    y=np.array([M.get(p,np.nan) for p in pid]); return Z,view,pid,y,I
if __name__=='__main__':
    from sklearn.linear_model import Ridge; from sklearn.preprocessing import StandardScaler; from sklearn.pipeline import make_pipeline
    n=lambda x:x/np.linalg.norm(x,axis=1,keepdims=True)
    O=np.load(S+'/data/omi.npz'); R=list(csv.DictReader(open(S+'/data/omi/attribute_means.csv'))); Y={k:np.array([float(r[k]) for r in R]) for k in R[0]}; A=Y['age']>=18
    Z,view,pid,y,I=london(); print(len(view),'photos; rating range %.2f..%.2f'%(np.nanmin(y),np.nanmax(y))); sex=np.array([I[p]['face_gender'][0] for p in pid])
    for k in('clip','dino'):
        m=make_pipeline(StandardScaler(),Ridge(1000)).fit(n(O[k])[A],Y['attractive'][A]); p=m.predict(n(Z[k]))
        front=dict(zip(pid[view=='neutral_front'],p[view=='neutral_front']))
        for v in sorted(set(view)):
            i=(view==v)&~np.isnan(y); g=[np.corrcoef(p[i&(sex==s)],y[i&(sex==s)])[0,1] for s in'fm']; print(k,v.ljust(22),'human r=%.2f (women %.2f men %.2f)'%(np.corrcoef(p[i],y[i])[0,1],*g),'mean %.1f sd %.1f'%(p[i].mean(),p[i].std()),'vs own front r=%.2f'%np.corrcoef(p[i],[front[q] for q in pid[i]])[0,1])
