# Heads on top of the teacher features, learned from the human ratings (OMI). Used to label the training faces.
import os,csv,numpy as np
S=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
from sklearn.linear_model import Ridge; from sklearn.preprocessing import StandardScaler; from sklearn.pipeline import make_pipeline
nz=lambda x:x/np.linalg.norm(x,axis=1,keepdims=True)
def ratings():
    R=list(csv.DictReader(open(S+'/data/omi/attribute_means.csv'))); return {k:np.array([float(r[k]) for r in R]) for k in R[0]}
def heads(X=None,Y=None):
    if X is None: X=nz(np.load(S+'/data/omi.npz')['clip'])
    Y=Y or ratings(); A=Y['age']>=18; H={}
    for k,mask,a in(('attractive',A,1000),('age',A|~A,300),('gender',A|~A,300),('weight',A,300),('happy',A|~A,300),('well-groomed',A,300)): H[k]=make_pipeline(StandardScaler(),Ridge(a)).fit(X[mask],Y[k][mask])
    return H
