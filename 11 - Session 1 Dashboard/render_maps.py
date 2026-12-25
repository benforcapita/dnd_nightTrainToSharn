"""Render deterministic, token-free 5-foot maps. Requires Pillow."""
from pathlib import Path
from math import sin, tau
from random import Random
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).with_name("media")
CELL = 62
BG = "#141a24"
BORDER = "#c5a170"
INK = "#f6e6ce"
FONT = ImageFont.load_default(size=16)
SMALL = ImageFont.load_default(size=11)


def render(key, width, height, title, subtitle, zones, weather):
    left, top = 48, 86
    w, h = width * CELL + 96, height * CELL + 130
    base = Image.new("RGB", (w, h), BG)
    d = ImageDraw.Draw(base)
    rng = Random(key)

    def box(x, y, a, b):
        return (left + round(x * CELL), top + round(y * CELL),
                left + round(a * CELL), top + round(b * CELL))

    def rect(bounds, color, line=None, radius=0):
        d.rounded_rectangle(box(*bounds), radius, fill=color, outline=line, width=2)

    def text(x, y, value, color=INK, font=SMALL):
        d.text(box(x, y, x, y)[:2], value, fill=color, font=font, anchor="mm")

    def crate(x, y, size=.78):
        rect((x, y, x + size, y + size), "#594632", "#ba9362", 3)
        a, b, c, e = box(x+.09, y+.09, x+size-.09, y+size-.09)
        d.line((a,b,c,e), fill="#99734f", width=3)
        d.line((c,b,a,e), fill="#99734f", width=3)

    for x, y, a, b, label, kind in zones:
        floor = {"roof":"#314455", "stone":"#49505d", "bridge":"#5c5662",
                 "coupler":"#4b4f54", "cargo":"#474a51", "security":"#424b50"}.get(kind, "#614636")
        rect((x,y,a,b), floor)
        for _ in range(int((a-x)*(b-y)*55)):
            px, py = box(rng.uniform(x+.03,a-.04), rng.uniform(y+.03,b-.04), 0, 0)[:2]
            d.line((px,py,px+rng.randint(1,4),py), fill="#70655c" if kind in ("dining","lounge") else "#5a6470")
        xa, ya, xb, yb = box(x,y,a,b)
        if kind in ("stone", "bridge"):
            for k in range(ya+10,yb,16):
                d.line((xa,k,xb,k), fill="#55515b")
        else:
            for k in range(ya+8,yb,13):
                d.line((xa,k,xb,k), fill="#3e4149" if kind not in ("dining","lounge") else "#775644")
        if kind == "dining":
            for j in [x+.4,x+2.25,x+4.15]:
                for yy in [y+.13,y+2.07]:
                    rect((j,yy,j+1.4,yy+.78),"#38241e","#916947",7)
                    rect((j+.20,yy+.08,j+1.20,yy+.69),"#b39b76","#d1b995",9)
                    for p in [.43,.97]:
                        q=box(j+p-.10,yy+.29,j+p+.10,yy+.49)
                        d.ellipse(q, fill="#e6d8bd",outline="#776551",width=2)
        if kind in ("cargo", "security", "lounge"):
            for j in (x+.14,x+1.19,a-1.0):
                for yy in (y+.11,b-.88):
                    if kind == "lounge":
                        rect((j,yy,j+.92,yy+.72),"#842e37","#cf8a70",9)
                    else:
                        crate(j,yy)
            if kind == "cargo":
                d.polygon([box(px,py,0,0)[:2] for px,py in [(x+2.7,y+.22),(x+3.7,y+.12),(x+4.58,y+.73),(x+4.48,y+1),(x+2.7,y+1)]],fill="#21313e",outline="#8297a2",width=3)
            if kind == "security":
                rect((x+2.5,y+.13,a-1.15,y+.83),"#203241","#81aeb5",5)
        if kind == "crew":
            for j in (x+.18,x+1.65,x+3.13,x+4.60):
                for yy in (y+.12,b-.79):
                    rect((j,yy,j+1.18,yy+.67),"#304a4e","#789191",7)
                    rect((j+.10,yy+.12,j+.35,yy+.55),"#9cafa5",None,4)
        if kind == "roof":
            for j in (x+.6,x+2.9,a-1.2):
                rect((j,y+.17,j+.65,y+.68),"#596d7d","#8fa9b8",2)
            if label == "DINING ROOF":
                rect((x+2.13,b-.85,x+2.90,b-.12),"#242833","#dbac73",2)
        if kind == "stone":
            for j, yy in [(x+.22,y+.24),(x+1.2,b-.95),(a-1.4,y+.45),(a-2.7,b-.84)]:
                d.polygon([box(px,py,0,0)[:2] for px,py in [(j,yy+.52),(j+.19,yy+.08),(j+.6,yy),(j+.85,yy+.52),(j+.68,yy+.7)]],fill="#676071",outline="#b58976",width=2)
        # Walls/rails leave walkable gaps where a 10-ft connector meets the car.
        d.line((xa,ya,xb,ya),fill=BORDER,width=4)
        d.line((xa,yb,xb,yb),fill=BORDER,width=4)
        if kind not in ("coupler","bridge"):
            for xx in (xa,xb):
                d.line((xx,ya,xx,ya+CELL),fill=BORDER,width=4)
                d.line((xx,yb-CELL,xx,yb),fill=BORDER,width=4)
        if label:
            text((x+a)/2,-.23 if weather!="embers" else y+.31,label)
    d.text((24,20), title, fill=BORDER, font=FONT)
    d.text((24,46), subtitle, fill=INK, font=SMALL)
    for i in range(width+1):
        x=left+i*CELL
        d.line((x,top,x,top+height*CELL),fill="#9695a0",width=1)
        if i < width: text(i+.5,height+.30,str(i+1))
    for i in range(height+1):
        y=top+i*CELL
        d.line((left,y,left+width*CELL,y),fill="#9695a0",width=1)
        if i < height: text(-.35,i+.5,chr(65+i))
    # Only incidental particles outside the floor footprints move; grid, doors,
    # cover and edges are identical throughout the loop.
    particles=[(rng.randint(left,left+width*CELL-9),rng.randint(top,top+height*CELL-9),
                rng.randint(7,24)) for _ in range(75)]
    frames=[]
    for i in range(12):
        frame=base.copy()
        fx=ImageDraw.Draw(frame)
        for px,py,phase in particles:
            yy=top+((py-top + (i*(8 if weather=="embers" else 23)))%(height*CELL))
            xx=left+((px-left + i*(13 if weather=="embers" else 31))%(width*CELL))
            if any(left+x*CELL-5<=xx<=left+a*CELL+5 and top+y*CELL-5<=yy<=top+b*CELL+5 for x,y,a,b,_,_ in zones):
                continue
            v=int(65+25*sin(tau*(i+phase)/12))
            stroke=(v+50,v+5,v-15) if weather=="embers" else (v,v+18,v+42)
            fx.line((xx,yy,xx+5,yy-3 if weather=="embers" else yy+6), fill=stroke)
        frames.append(frame)
    base.save(OUT/f"{key}.png",optimize=True)
    palette=frames[0].quantize(colors=224)
    indexed=[f.quantize(palette=palette,dither=Image.Dither.NONE) for f in frames]
    indexed[0].save(OUT/f"{key}.gif",save_all=True,append_images=indexed[1:],duration=140,loop=0,optimize=True)


if __name__ == "__main__":
    OUT.mkdir(exist_ok=True)
    render("map-sharn",18,10,"THE CREATURE OVER SHARN","5 FT / SQUARE   |   OPEN AIR BETWEEN BRIDGES   |   RUBBLE = COVER",
           [(0,2,6,8,"WEST TOWER","stone"),(6,4,12,6,"SKYBRIDGE","bridge"),
            (12,1,18,8,"EAST TOWER","stone"),(7,1,10,4,"SPUR","bridge")],"embers")
    render("map-train",22,5,"FIGHT ON THE FIREFLY","5 FT / SQUARE   |   30 X 15 FT CARS   |   10 FT COUPLERS   |   OPEN AIR OUTSIDE",
           [(0,1,6,4,"FIRST CLASS / AFT","lounge"),(6,2,8,3,"","coupler"),
            (8,1,14,4,"DINING","dining"),(14,2,16,3,"","coupler"),
            (16,1,22,4,"CREW / FORWARD","crew")],"rain")
    render("map-roof",22,5,"FIREFLY ROOFLINE","5 FT / SQUARE   |   GOLD OUTLINE = ROOF HATCH   |   NO RAILS ON ROOFS",
           [(0,1,6,4,"LOUNGE ROOF","roof"),(6,2,8,3,"","coupler"),
            (8,1,14,4,"DINING ROOF","roof"),(14,2,16,3,"","coupler"),
            (16,1,22,4,"CREW ROOF","roof")],"rain")
    render("map-cargo",22,5,"THE CARGO CAR / SECOND WAVE","5 FT / SQUARE   |   CRATES = COVER   |   TARP ALONG THE CARGO WALL",
           [(0,1,6,4,"CREW / AFT","crew"),(6,2,8,3,"","coupler"),
            (8,1,14,4,"CARGO","cargo"),(14,2,16,3,"","coupler"),
            (16,1,22,4,"SECURITY / ENGINEWARD","security")],"rain")
