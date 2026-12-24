# Child or grown-up, learned from Open Images' own labels (boy, girl, man, woman) on the teacher's features. Children are kept out of the rating.
import sys,os,csv,pickle,collections,numpy as np,cv2; sys.path.insert(0,os.path.dirname(__file__)); from look import *; from sklearn.linear_model import LogisticRegression; from sklearn.model_selection import GroupKFold,cross_val_predict
NAME={'/m/01bl7v':1,'/m/05r655':1,'/m/04yx4':0,'/m/03bt1vf':0}
class Kid:
    """chance (0-1) that raters of the photo collection would have called this person a boy or a girl"""
    def __init__(s,X,y): s.m=make_pipeline(StandardScaler(),LogisticRegression(C=.002,max_iter=400,class_weight='balanced')).fit(X,y)
    def __call__(s,X): return s.m.predict_proba(X)[:,1]
    def logit(s,X): return np.clip(s.m.decision_function(X),-6,6)
def data(sets):
    B=collections.defaultdict(list)
    for f in('val.csv','test.csv'):
        for r in csv.DictReader(open(f'{S}/data/oi/{f}')):
            if r['LabelName'] in NAME and r['IsGroupOf']!='1' and r['IsDepiction']!='1': B[r['ImageID']].append((float(r['XMin']),float(r['YMin']),float(r['XMax']),float(r['YMax']),NAME[r['LabelName']],r['LabelName']))
    X=[];y=[];g=[];w=[];lab=[]
    for n in sets:
        z=np.load(f'{S}/data/{n}.npz'); E=nz(z['clip'])
        for k,(f,d) in enumerate(zip(z['files'],z['det'])):
            i=os.path.basename(str(f))[:-4]
            if i not in B: continue
            if i not in data.hw: im=cv2.imread(str(f),cv2.IMREAD_REDUCED_GRAYSCALE_8); full=im.shape; import struct; data.hw[i]=size(str(f))
            H,W=data.hw[i]; cx,cy=(d[1]+d[3]/2)/W,(d[2]+d[4]/2)/H; hit=[b for b in B[i] if b[0]<=cx<=b[2] and b[1]<=cy<=b[1]+.6*(b[3]-b[1])]
            if not hit or len({b[4] for b in hit})>1: continue
            X.append(E[k]); y.append(hit[0][4]); g.append(i); w.append((n,k)); lab.append(hit[0][5])
    return np.array(X),np.array(y),np.array(g),w,np.array(lab)
data.hw={}
def size(p):
    from PIL import Image
    with Image.open(p) as im: return im.size[1],im.size[0]
if __name__=='__main__':
    C=S+'/data/kid_data.pkl'
    if not os.path.exists(C): pickle.dump(data(['oi_a','oi_ha']),open(C,'wb'))
    X,y,g,w,lab=pickle.load(open(C,'rb')); a=heads()['age'].predict(X); girl,boy=lab=='/m/05r655',lab=='/m/01bl7v'
    # people also write "girl" for young women, so girls only count as children when they look young, and as grown-ups when they clearly don't
    y=np.where(girl&(a>21),0,y); use=~((girl&(a>15)&(a<=21))|(boy&(a>27))|((y==0)&~girl&(a<13))); X,y,g,lab,a=X[use],y[use],g[use],lab[use],a[use]; print(len(y),'labelled faces, boys and girls',int(y.sum()),'photos',len(set(g))); from sklearn.metrics import roc_auc_score
    m=make_pipeline(StandardScaler(),LogisticRegression(C=.002,max_iter=400,class_weight='balanced')); p=cross_val_predict(m,X,y,groups=g,cv=GroupKFold(5),method='predict_proba')[:,1]; print('child or not: AUC %.3f, with the old age estimate alone %.3f'%(roc_auc_score(y,p),roc_auc_score(y,-a)))
    for t in(.5,.6,.7,.8,.9): print('limit %.1f: catches %.0f%% of boys and girls (boys %.0f%%), wrongly %.1f%% of men and %.1f%% of women'%(t,100*(p[y==1]>t).mean(),100*(p[lab=='/m/01bl7v']>t).mean(),100*(p[lab=='/m/04yx4']>t).mean(),100*(p[lab=='/m/03bt1vf']>t).mean()))
    import kid; K=kid.Kid(X,y); pickle.dump(K,open(S+'/data/kid.pkl','wb'))
    # contact sheet on other faces
    J=pickle.load(open(S+'/data/ffhq_h.jpgs','rb')); F=nz(np.load(S+'/data/ffhq_h.npz')['clip']); q=K(F); rs=np.random.RandomState(0); rows=[]; E=[.05,.15,.3,.45,.6,.75,.9,.97,1.01]
    for lo,hi in zip(E,E[1:]):
        i=np.where((q>=lo)&(q<hi))[0]; n=len(i); i=rs.permutation(i)[:12]; r=[cv2.resize(cv2.imdecode(np.frombuffer(J[k],np.uint8),1),(110,110),interpolation=cv2.INTER_AREA) for k in i]+[np.zeros((110,110,3),np.uint8)]*(12-len(i)); t=np.zeros((110,80,3),np.uint8); cv2.putText(t,f'{lo:g}-{min(1,hi):g}',(3,50),0,.5,(255,255,255),1); cv2.putText(t,f'n {n}',(3,75),0,.45,(255,255,255),1); rows.append(np.hstack([t]+r))
    cv2.imwrite(S+'/data/kids.jpg',np.vstack(rows)); print('ages against chance, everyday faces: r %.2f'%np.corrcoef(q,heads()['age'].predict(F))[0,1])
