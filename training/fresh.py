# "Rested or tired": how awake a face looks to raters, with the effect of smiling, age, gender, head turn and the averages of all backgrounds taken out. Mean 0, spread 1.
import sys,os; sys.path.insert(0,os.path.dirname(__file__)); from look import *; import pickle
class Fresh(Look):
    def __init__(s,verbose=False,src=()):
        Y=ratings(); X=nz(np.load(S+'/data/omi.npz')['clip']); A=Y['age']>=18; s.awake=make_pipeline(StandardScaler(),Ridge(300)).fit(X[A],Y['alert'][A]); s.H=heads()
        F=np.concatenate([nz(np.load(f'{S}/data/{n}.npz')['clip']) for n in('ffhq_a','ffhq_b')]); a=s.H['age'].predict(F); ok=(a>=18)&(a<75)&~child(F); s.hw=np.linalg.lstsq(s.smile(F[ok]),s.awake.predict(F[ok]),rcond=None)[0]; super().__init__(verbose=verbose,src=src)
    def smile(s,X): h=s.H['happy'].predict(X)/50; return np.stack([np.ones(len(X)),h,h*h],1)
    def raw(s,X): return s.awake.predict(X)-s.smile(X)@s.hw
if __name__=='__main__':
    import ctypes; ctypes.windll.kernel32.SetPriorityClass(ctypes.windll.kernel32.GetCurrentProcess(),0x40); import fresh; R=fresh.Fresh(verbose=True,src=sys.argv[1:]); pickle.dump(R,open(S+'/data/fresh'+os.environ.get('SUF','')+'.pkl','wb')); L=pickle.load(open(S+'/data/look'+os.environ.get('SUF','')+'.pkl','rb')); print('with the overall look, everyday faces: r %.2f'%np.corrcoef(R.r[R.ok],L.r[R.ok])[0,1])
    from lon import london; Z,view,pid,yl,I=london(); X=nz(Z['clip']); t=np.array([angle(d) for d in Z['det']]); z=R(X,t); f=dict(zip(pid[view=='neutral_front'],z[view=='neutral_front']))
    for v in sorted(set(view)): i=view==v; print(v.ljust(24),'rested %.2f sd %.2f, same person from the front r %.2f'%(z[i].mean(),z[i].std(),np.corrcoef(z[i],[f[p] for p in pid[i]])[0,1]))
