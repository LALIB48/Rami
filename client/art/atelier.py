"""Planche Atelier originale : dessins géométriques déterministes.
Génération (facultative, hors exécution du jeu) : Python 3, Pillow, numpy.
Les 52 couples rang/couleur ont une composition, les jokers en partagent une.
Les indices de jeu ne sont PAS dans les images : le client les dessine en texte.
"""
from pathlib import Path
import math
import numpy as np
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / "assets"
PAPER = "#f5e9d1"
INK = "#15151e"
BLUE = "#1836b8"
DEEP = "#0e247e"
LILAC = "#9785da"
RED = "#e83c25"
PINK = "#df7494"
GOLD = "#f5b925"
SKY = "#638fd1"
WHITE = "#fff4db"
OLIVE = "#7f8a4c"
# Identité chromatique de chaque famille, et choix explicite de sa composition par rang.
FAMILIES = {
    "pique": ((BLUE, LILAC, INK, RED), [0,5,7,2,8,6,1,3,4,9]),
    "coeur": ((RED, PINK, GOLD, BLUE), [0,1,3,7,5,2,9,8,4,6]),
    "carreau": ((RED, PINK, INK, BLUE), [0,8,4,7,6,9,3,2,5,1]),
    "trefle": ((BLUE, GOLD, INK, OLIVE), [0,4,8,9,3,7,6,1,2,5]),
}
W,H,S = 180,256,2

class Drawing:
    def __init__(self,w=W,h=H,base=PAPER):
        self.w,self.h=w,h
        self.img=Image.new("RGB",(w*S,h*S),base)
        self.d=ImageDraw.Draw(self.img)
    def xy(self,x,y): return (round(x*S),round(y*S))
    def box(self,x,y,w,h): return (*self.xy(x,y),*self.xy(x+w,y+h))
    def rect(self,x,y,w,h,c): self.d.rectangle(self.box(x,y,w,h),fill=c)
    def ellipse(self,x,y,w,h,c): self.d.ellipse(self.box(x,y,w,h),fill=c)
    def circle(self,x,y,r,c): self.ellipse(x-r,y-r,2*r,2*r,c)
    def poly(self,pts,c): self.d.polygon([self.xy(*p) for p in pts],fill=c)
    def line(self,pts,c,width=1): self.d.line([self.xy(*p) for p in pts],fill=c,width=max(1,round(width*S)),joint="curve")
    def arc(self,x,y,w,h,a,b,c,width=1):
        self.d.arc(self.box(x,y,w,h),a,b,fill=c,width=max(1,round(width*S)))
    def sector(self,x,y,r,a,b,c):
        self.d.pieslice(self.box(x-r,y-r,2*r,2*r),a,b,fill=c)
    def wave(self,x0,x1,y,amp,cycles,phase,c,width=2):
        pts=[(x,y+amp*math.sin(2*math.pi*cycles*(x-x0)/(x1-x0)+phase)) for x in np.linspace(x0,x1,180)]
        self.line(pts,c,width)
    def dots(self,x,y,nx,ny,gap,c,r=1.5):
        for j in range(ny):
            for i in range(nx): self.circle(x+i*gap,y+j*gap,r,c)
    def diamonds(self,x,y,countx,county,dx,dy,c,alt=None):
        for j in range(county):
            for i in range(countx):
                cx=x+dx*i+dx*.5*(j%2);cy=y+j*dy
                self.poly([(cx,cy-dy*.48),(cx+dx*.46,cy),(cx,cy+dy*.48),(cx-dx*.46,cy)],c if not alt or (i+j)%2==0 else alt)
    def finish(self,seed,grain=2.2):
        # Un très léger grain d'encre déterministe, non photographique.
        im=self.img.resize((self.w,self.h),Image.Resampling.LANCZOS)
        arr=np.array(im,dtype=np.int16)
        rng=np.random.default_rng(seed)
        noise=np.rint(rng.normal(0,grain,(self.h,self.w,1))).astype(np.int16)
        return Image.fromarray(np.uint8(np.clip(arr+noise,0,255)))

def heart(d,x,y,r,c):
    pts=[]
    for a in np.linspace(0,2*math.pi,110):
        xx=16*math.sin(a)**3
        yy=13*math.cos(a)-5*math.cos(2*a)-2*math.cos(3*a)-math.cos(4*a)
        pts.append((x+xx*r/17,y-yy*r/17))
    d.poly(pts,c)

def pip(d,s,x,y,r,c):
    if s=="coeur": heart(d,x,y,r,c)
    elif s=="carreau":
        d.poly([(x,y-r),(x+r*.7,y),(x,y+r),(x-r*.7,y)],c)
    elif s=="pique":
        pts=[]
        for a in np.linspace(0,2*math.pi,110):
            xx=16*math.sin(a)**3
            yy=13*math.cos(a)-5*math.cos(2*a)-2*math.cos(3*a)-math.cos(4*a)
            pts.append((x+xx*r/17,y+yy*r/17-r*.12))
        d.poly(pts,c)
        d.poly([(x-r*.1,y-r*.02),(x+r*.1,y-r*.02),(x+r*.34,y+r*.88),(x-r*.34,y+r*.88)],c)
    else:
        for xx,yy in ((0,-.43),(-.39,.12),(.39,.12)):
            d.circle(x+xx*r,y+yy*r,r*.48,c)
        d.poly([(x-r*.11,y),(x+r*.11,y),(x+r*.33,y+r*.9),(x-r*.33,y+r*.9)],c)

# Les compositions sont de vraies mises en page, indépendantes du nombre de points :
# chaque rang est affecté à un motif différent dans sa famille (courbes, rayons,
# damiers, losanges, formes découpées...), et non à un fond générique recoloré.
def motif(d,k,colors,rank,suit):
    a,b,c,e=colors
    if k==1: # courbes en papier découpé, arcs de grand rayon
        d.ellipse(-135,10,295,300,b);d.ellipse(-118,33,250,244,a)
        d.ellipse(-99,61,202,191,PAPER);d.ellipse(-51,108,140,188,c)
        d.sector(154,224,91,180,270,e)
        for i in range(5): d.arc(-61+i*8,2+i*9,242-i*15,241-i*15,204,345,PAPER,2)
    elif k==2: # damier typographique, îlots d'encre réguliers
        side=31
        for j in range(9):
            for i in range(6):
                if (i+j)%2==0: d.rect(i*side,j*side,side,side,a if (i+2*j)%5 else b)
        d.poly([(24,256),(180,103),(180,256)],PAPER)
        d.rect(134,191,46,65,c);d.rect(152,223,28,33,e)
    elif k==3: # cercle et contre-formes
        d.circle(125,77,91,b);d.circle(152,45,64,a)
        d.sector(36,181,99,270,90,e);d.sector(36,181,71,90,270,a)
        d.circle(145,234,44,c);d.circle(145,234,25,PAPER)
        d.dots(9,204,5,7,6,c,1.2)
    elif k==4: # barres et cellules, composition verticale
        d.rect(0,0,180,256,b)
        for i in range(11):
            x=i*18
            d.rect(x,0,7+(i%3)*3,256,c if i%3==0 else a)
        d.poly([(19,91),(180,26),(180,230),(35,254)],PAPER)
        d.rect(0,151,35,105,e);d.rect(146,205,34,51,a)
    elif k==5: # ondulations sérigraphiées
        d.ellipse(-50,-45,227,149,b)
        d.poly([(0,219),(180,183),(180,256),(0,256)],b)
        for i in range(7):
            d.wave(-12,192,99+i*7,29,1.13,rank*.13,a,2.4)
            d.wave(-12,192,210+i*5,19,1.0,2+rank*.1,e,1.9)
        d.dots(125,15,8,7,6,c,1.2)
    elif k==6: # diagonales tranchées et rythme de triangles
        d.poly([(0,0),(180,0),(180,61),(0,207)],b)
        d.poly([(0,125),(180,0),(180,53),(0,179)],a)
        d.poly([(0,238),(180,96),(180,256),(0,256)],e)
        d.poly([(0,256),(180,132),(180,155),(41,256)],c)
        for i in range(5): d.line([(-30+i*10,240),(145+i*10,54)],c,3)
    elif k==7: # mosaïque d'angles avec trame de petits points
        d.poly([(0,0),(180,0),(104,128)],b)
        d.poly([(0,174),(94,76),(0,0)],a)
        d.poly([(0,256),(179,113),(180,256)],a)
        d.poly([(97,256),(180,152),(180,256)],c)
        d.dots(129,9,8,13,6,e,1.5)
        d.poly([(0,205),(82,132),(48,256),(0,256)],e)
    elif k==8: # pavage de losanges encrés, volontairement non assimilables aux pips
        d.rect(0,0,180,256,b)
        for j in range(8):
            for i in range(5):
                x=i*48-15+24*(j%2);y=j*42-4
                d.poly([(x,y-28),(x+24,y),(x,y+28),(x-24,y)],a if (i+j)%3 else e)
        d.poly([(0,0),(76,0),(180,111),(180,236),(63,256),(0,150)],PAPER)
        d.poly([(0,0),(0,88),(50,34)],c)
    elif k==9: # éventail optique, rayons distincts et blocs de réserve
        cx,cy=152,50
        for i in range(26):
            start=math.radians(i*360/26)
            end=start+math.radians(7)
            d.poly([(cx,cy),(cx+430*math.cos(start),cy+430*math.sin(start)),(cx+430*math.cos(end),cy+430*math.sin(end))],a if i%3 else b)
        d.sector(0,256,105,270,360,e);d.sector(0,256,64,270,360,c)
        d.poly([(0,84),(117,119),(180,176),(180,256),(32,256)],PAPER)
    else: # as : emblème monumental, contreformes et lignes de base
        d.circle(103,95,76,e if suit in ("pique","carreau") else a)
        d.sector(180,175,96,98,269,b);d.sector(180,175,60,98,269,PAPER)
        for i in range(5): d.line([(10+i*8,151+i*13),(10+i*8,232-i*5),(114+i*11,232-i*5)],c,2.7)

# Disposition des points, rigoureusement le vrai nombre, sur une réserve claire
# découpée dans l'œuvre. Variantes de disposition (droites, diagonales, îlots)
# choisies rank par rank, non une même matrice systématique.
def positions(n):
    if n==1:return [(91,143)],50
    if n==2:return [(75,100),(115,185)],31
    if n==3:return [(64,96),(113,142),(70,195)],23
    if n==4:return [(64,98),(120,98),(64,187),(120,187)],21
    if n==5:return [(59,92),(123,92),(91,143),(59,194),(123,194)],17
    if n==6:return [(x,y) for y in [95,150,205] for x in [63,119]],17
    if n==7:return [(55,94),(119,94),(87,122),(55,153),(119,153),(55,213),(119,213)],15
    if n==8:return [(x,y) for y in [93,133,173,213] for x in [65,119]],15
    if n==9:return [(x,y) for y in [93,133,173,213] for x in [60,122]]+[(91,153)],13.5
    return [(x,y) for y in [93,133,173,213] for x in [54,128]]+[(91,113),(91,193)],12.5

def number(d,s,n,colors,num):
    a,b,c,e=colors
    motif(d,num,colors,n,s)
    if n==1 and s=="coeur":
        d.rect(0,0,W,H,PAPER)
        d.ellipse(-54,15,198,231,PINK)
        d.ellipse(37,13,157,196,RED)
        d.ellipse(-80,69,178,180,PAPER)
        d.sector(164,237,85,180,270,GOLD)
        for i in range(6): d.wave(0,W,222+i*5,12,1.1,1.2,BLUE,2)
    elif n==1 and s=="carreau":
        d.rect(0,0,W,H,PAPER)
        d.poly([(0,0),(180,0),(91,130)],BLUE)
        d.poly([(0,63),(86,160),(0,256)],PINK)
        d.poly([(180,96),(92,232),(180,256)],INK)
        d.poly([(0,256),(90,177),(180,256)],RED)
        d.dots(123,19,7,9,6,GOLD,1.3)
    elif n==1 and s=="trefle":
        d.rect(0,0,W,H,PAPER)
        d.rect(44,0,136,142,GOLD)
        d.sector(0,256,158,270,360,BLUE)
        d.sector(180,0,115,90,180,OLIVE)
        for i in range(6): d.rect(134+i*8,159,4,97,INK)
        d.dots(7,81,5,8,7,BLUE,1.5)
    pts,r=positions(n)
    # Une réserve d'encre claire par point, faite de cercles ou de facettes.
    # Les réserves se rejoignent comme un papier découpé, laissant le graphisme respirer.
    if n==1:
        # l'as est monumental et conserve une couleur de symbole véritable.
        if s=="pique":
            d.circle(93,143,56,PAPER)
        elif s=="coeur":
            d.circle(92,144,60,PAPER);d.arc(19,63,149,150,25,245,RED,4)
        elif s=="carreau":
            d.poly([(90,65),(151,141),(90,224),(29,141)],PAPER)
        else:
            d.circle(92,144,58,PAPER);d.arc(24,70,138,151,210,355,BLUE,5)
    elif s=="coeur" and n in (2,3):
        for i,(x,y) in enumerate(pts):
            d.ellipse(x-r-9,y-r-15,2*r+18,2*r+30,PAPER)
    elif s=="carreau":
        for x,y in pts:
            q=r+7
            d.poly([(x,y-q*1.35),(x+q,y),(x,y+q*1.35),(x-q,y)],PAPER)
    else:
        for x,y in pts:
            q=r+7
            d.circle(x,y,q,PAPER)
    color=RED if s in ("coeur","carreau") else INK
    for x,y in pts: pip(d,s,x,y,r,color)
    # Un détail de composition propre au rang, toujours hors des indices.
    if n in (4,8,10):
        d.rect(149,240,26,4,e)
    if n in (3,6,9):
        d.rect(153,17,5,24,a)

def court(d,s,n,colors,suit_index):
    a,b,c,e=colors
    # Les 12 figures sont des compositions de formes originales. On sait
    # reconnaître le valet (diagonale), la dame (profil), le roi (couronne).
    motif(d,[6,3,4,7][suit_index], colors, n,s)
    if n==11:
        d.poly([(24,256),(49,96),(133,39),(152,63),(78,131),(154,205),(119,256)],INK)
        d.poly([(60,91),(148,31),(171,42),(89,104)],RED if suit_index%2==0 else a)
        d.poly([(90,93),(133,69),(148,105),(128,115),(128,139),(101,139)],PAPER)
        d.poly([(72,140),(135,151),(169,256),(37,256)],e)
        d.poly([(55,197),(166,126),(166,156),(101,256),(37,256)],c)
        for i in range(6): d.line([(22+i*6,252),(51+i*11,170)],WHITE,2)
    elif n==12:
        d.ellipse(17,20,164,218,a)
        d.circle(92,78,59,b)
        d.ellipse(33,22,101,132,INK)
        d.poly([(97,42),(125,60),(127,84),(146,96),(126,106),(125,126),(109,138),(109,168),(70,171),(72,127),(89,100)],PAPER)
        d.ellipse(39,146,122,119,e);d.sector(136,220,63,90,270,c)
        d.ellipse(88,157,63,105,b)
        d.arc(33,19,111,131,197,330,WHITE,4)
    else:
        d.rect(54,58,98,160,b)
        d.poly([(51,64),(51,25),(77,46),(97,14),(119,46),(148,25),(148,64)],GOLD)
        d.rect(52,65,96,20,INK)
        d.poly([(79,85),(129,85),(129,113),(144,124),(129,136),(128,153),(102,162),(79,139)],PAPER)
        d.poly([(55,85),(83,85),(83,137),(103,161),(76,166),(55,138)],INK)
        d.poly([(23,256),(52,164),(100,161),(165,230),(165,256)],a)
        d.sector(122,256,72,180,270,e)
        d.poly([(102,163),(161,207),(161,256),(100,256)],c)
        d.rect(39,191,9,65,WHITE);d.rect(53,214,9,42,WHITE)
        d.rect(143,216,12,40,GOLD)
    # Signature propre à la couleur : une contre-forme, pas de fausse enseigne.
    if suit_index==0: d.arc(9,177,68,72,50,290,BLUE,4)
    elif suit_index==1: d.circle(158,191,17,RED);d.circle(158,191,7,PINK)
    elif suit_index==2: d.poly([(145,177),(170,208),(145,240),(120,208)],RED)
    else: d.dots(13,177,5,8,6,INK,1.3)

def reserve_index(d):
    # La marge crème protège l'indice HTML (rang, petite enseigne), même en
    # cas de chevauchement sur le tapis. Elle ne contient aucune valeur peinte.
    d.rect(0,0,49,76,PAPER)
    d.poly([(49,0),(70,0),(49,34)],PAPER)
    # Contour très fin de papier, intégré à toutes les faces.
    d.d.rectangle(d.box(1,1,d.w-2,d.h-2),outline=PAPER,width=2*S)

def face(s,n,i):
    colors,motifs=FAMILIES[s]
    d=Drawing()
    if n<=10: number(d,s,n,colors,motifs[n-1])
    else:
        court(d,s,n,colors,i)
        if i in (1,3):
            d.img=d.img.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
            d.d=ImageDraw.Draw(d.img)
    reserve_index(d)
    return d.finish(1000+i*13+n)

def joker():
    d=Drawing();d.sector(60,110,73,55,285,BLUE);d.sector(135,147,90,165,300,RED)
    d.poly([(4,256),(77,124),(137,256)],LILAC);d.poly([(180,256),(109,151),(139,87),(180,148)],GOLD)
    d.poly([(89,84),(108,39),(113,78),(162,58),(141,103),(173,120),(132,132),(149,175),(108,146),(93,195),(84,145),(40,161),(61,124),(14,109),(64,99),(52,62)],INK)
    spiral=[(122+(4+29*t/(5*math.pi))*math.cos(t),192+(4+29*t/(5*math.pi))*math.sin(t)) for t in np.linspace(0,5*math.pi,160)]
    d.line(spiral,RED,4);d.dots(11,224,9,6,6,INK,1.2)
    d.circle(150,47,14,RED);d.rect(0,0,180,34,PAPER)
    return d.finish(1549)

def back():
    d=Drawing(base=BLUE)
    d.rect(0,0,180,256,PAPER);d.rect(6,6,168,244,BLUE)
    d.sector(10,8,142,0,90,PAPER);d.sector(173,8,100,90,180,LILAC)
    d.circle(93,159,61,RED);d.sector(173,250,119,180,270,GOLD)
    for i in range(5): d.rect(141+i*7,8,4,240,PAPER if i%2==0 else INK)
    d.poly([(6,250),(60,179),(100,250)],INK);d.dots(11,191,5,8,7,PAPER,1.3)
    return d.finish(3501)

# Une planche 4 x 4 par couleur, rang 1..13 dans l'ordre.
# Le joker et le dos occupent les positions 14 et 15 de la planche pique.
def cartes():
    for i,s in enumerate(FAMILIES):
        atlas=Image.new("RGB",(W*4,H*4),PAPER)
        for n in range(1,14):
            k=n-1
            atlas.paste(face(s,n,i),((k%4)*W,(k//4)*H))
        if s=="pique":
            atlas.paste(joker(),(W,H*3))
            atlas.paste(back(),(W*2,H*3))
        atlas.save(OUT/f"atelier-{s}.webp","WEBP",quality=82,method=6)

# Ancienne table géométrique, conservée comme variante facultative.
# Elle ne remplace jamais l'illustration peinte actuellement utilisée.
def table():
    w,h=1600,900
    # Les encres du tapis sont indépendantes des quatre planches de cartes.
    # Palette "encres superposées" : indigo, pétrole, menthe, amarante, citron.
    nuit="#202866"
    outremer="#303f9d"
    petrole="#20596b"
    turquoise="#2e8490"
    lilas="#8174b8"
    prune="#593d85"
    corail="#f26b55"
    citron="#dce570"
    menthe="#95d5bb"
    papier="#f5e9d1"
    d=Drawing(w,h,outremer)
    d.rect(0,0,w,h,nuit)
    d.poly([(0,90),(375,0),(1080,0),(1600,420),(1600,900),(0,900)],outremer)
    d.sector(280,380,345,195,350,turquoise)
    d.sector(280,380,222,195,350,petrole)
    d.sector(510,718,568,205,334,lilas)
    d.sector(510,718,409,205,334,outremer)
    d.sector(1050,390,510,70,245,petrole)
    d.sector(1050,390,357,70,245,nuit)
    # En haut à gauche, des arcs d'encre chaude et menthe alternent.
    d.rect(0,0,70,h,corail)
    for i in range(12):
        r=345-i*17
        d.arc(300-r,310-r,2*r,2*r,155,308, [papier,menthe,papier,citron][i%4],5)
    # Les lignes diagonales restent plus douces que les indices des cartes.
    for i,ink in enumerate(("#a7adce","#7eabc6","#c0c6a9","#8799c5")):
        d.line([(-40,830+i*17),(1640,360+i*17)],ink,8)
    for j in range(9):
        for i in range(10):
            d.circle(97+24*i,395+24*j,4,papier if (i+j)%3 else menthe)
    # Éventail optique : variation des encres, sur un point de convergence unique.
    cx,cy=1400,175
    for i in range(33):
        a=math.radians(178+i*5.2)
        d.line([(cx,cy),(cx+930*math.cos(a),cy+930*math.sin(a))],
               ("#a89bd1","#7caec0","#8e95cd")[i%3],3)
    # Une double contre-forme corail / citron, avec un secteur prune.
    d.sector(1310,555,204,186,360,corail)
    d.sector(1310,555,204,0,112,prune)
    for i in range(13):
        a=math.radians(i*22.5)
        d.line([(1310,555),(1310+204*math.cos(a),555+204*math.sin(a))],papier,3)
    d.sector(1310,555,154,0,180,citron)
    # Les arches de droite évoquent une sérigraphie à encres alternées.
    for i in range(15):
        r=270-i*12
        d.arc(1510-r,900-r,2*r,2*r,181,342,(menthe,papier,"#a6a0d4")[i%3],4)
    d.poly([(0,900),(0,677),(168,900)],prune)
    d.rect(0,0,32,h,corail)
    d.d.rectangle(d.box(15,15,w-30,h-30),outline=papier,width=4*S)
    return d.finish(222,grain=1.65)

if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser(description="Régénère les illustrations Atelier")
    parser.add_argument("--tapis-geometrique", action="store_true", help="Exporte l'ancien tapis géométrique dans un fichier distinct sans modifier les cartes")
    args = parser.parse_args()
    if args.tapis_geometrique:
        table().save(OUT/"atelier-tapis-geometrique.webp","WEBP",quality=82,method=6)
    else:
        cartes()
