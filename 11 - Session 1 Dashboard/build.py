"""Reads the vault's notes and writes data.js for the session 1 dashboard.

Run it from anywhere after changing a note:
    python3 -m pip install markdown pyyaml
    python3 "11 - Session 1 Dashboard/build.py"
"""
import json, re
from pathlib import Path
import markdown, yaml

HERE = Path(__file__).resolve().parent
VAULT = HERE.parent
S1 = "01 - Session 1 - Maiden Voyage/"
HEB = re.compile(r"[\u0590-\u05FF]")

TRACKS = [
    ("First Drops", "3:00", "Weary, lonely", 1), ("Pouring Rain", "5:04", "Suspicious, restless", 1),
    ("Entering the Station", "2:00", "Childlike wonder, one uneasy note", 1),
    ("Broken Waltz", "5:00", "Elegant, slightly wrong", 2),
    ("Dinner with Secrets", "8:00", "Intimate, everyone hiding something", 3),
    ("Captain Ash", "4:00", "Dignified, wounded, dangerous", 4), ("Train Fight", "6:00", "Cramped, urgent", 5),
    ("The Shard", "3:00", "Ancient, beautiful, wrong", 6), ("Dawn in Sharn", "4:00", "Exhausted, awestruck", 7),
]

# car label, title, tracks, extra pages, what the survivor feels, beats to tick
SCENES = [
    ("The fall", "The Night Sharn Burned", "Scene 0 - The Night Sharn Burned", [], [], "", [
        "Hand out the level 20 sheets, no explanation", "Ask the two questions around the table",
        "The hands stop, and turn toward them", "One round: everything works, count down from 300",
        "Silence. Then every hand opens again", "Plain d20 each: the highest is left (+5 for protecting someone)",
        "The last thing your friend sees on your face?", "Take back all the level 20 sheets",
        "The raindrop. Hand out level 3, and mark the survivor"]),
    ("Station", "Thronehold Station", "Scene 1 - Thronehold Station", [0, 1, 2], [],
     "The guarded crate rolls past, and for one breath the gnawing stops. Then the crate is gone and it is back.", [
        "The survivor finds the two faces in the line", "The city, and the people under the doors",
        "The gate: do you do anything before you walk through?", "The glass hall, and the train",
        "The heroes on stage, one sentence each for the press", "The crate rolls past", "The boarding bell"]),
    ("Boarding", "Boarding the Firefly", "Scene 2 - Boarding The Firefly", [3], [],
     "It eases toward the cargo car and grows toward the lounge.", [
        "Tickets checked twice, a little too warmly", "Cabins with other people's names on the door",
        "The clerk drops the manifest", "Out over the new bridge", "\"The array is unstable.\""]),
    ("Dinner", "Social Encounters", "Scene 3 - Social Encounters", [4], [],
     "When Professor Nymm asks if they \"feel anything unusual\", there is finally an answer.", [
        "Elira's toast", "Nymm asks: do you feel it?", "Serik's warning", "The drunk veteran and his ring",
        "The guard at the cargo car", "At least two hints about the cargo"]),
    ("The raid", "The Heist Begins", "Scene 4 - The Heist Begins", [5], [],
     "When Ash says he came for one crate, it bites harder than ever. Somebody else is about to do the thing first.", [
        "The lights flicker, the waltz stops in the middle", "Ash walks in", "They choose: fight, hide, talk or run",
        "The seal on the crate"]),
    ("The fight", "Train Combat", "Scene 5 - Train Combat", [6], ["06 - Encounters/Train Fight - Level 3.md"],
     "It pulls toward the cargo car, whichever side they take.", [
        "Load the side they fight from the tracker", "Hazard on initiative 20, every round",
        "Round 3: Ash or Serik joins", "The captain falls back before dropping"]),
    ("The shard", "The Statue Car", "Scene 6 - The Statue Car", [7], [],
     "The survivor touches it, and it is silent for the first time. \"This. It was this.\" The shard pulses once and everyone else in the car drops.", [
        "The tarp comes off", "The crack, and the light", "Someone touches it. The gnawing stops",
        "Everyone else in the car drops", "What do you do?"]),
    ("Sharn", "Dawn in Sharn", "Session 1 Ending", [8], [S1 + "Session 1 Loot and Consequences.md"],
     "Away from the shard, the gnawing comes back.", [
        "The towers", "The lie in the morning paper", "Who knows? What do you tell each other? What first?"]),
]

CHOICES = {
    "At the gate": ["Took the woman's letter", "Got Kess through the gate", "Gave away food, coins or a coat",
                    "Made a scene", "Walked through without a word"],
    "On stage": ["Played along with the stunt", "Said what is behind the glass", "Made the crowd laugh", "Said nothing"],
    "In the raid": ["Sided with Captain Ash", "Sided with Marshal Serik", "Played both sides", "Protected civilians"],
    "After": ["Ash is alive", "Ash was captured", "Serik knows they were in the cargo car", "Took Nymm's notes",
              "Saved Lady Elira", "Have the veteran's ring", "Nobody knows they have the shard"],
}

PARTY = {
    "pik": {"name": "Pik", "he": "פיק", "what": "Changeling, Wild Magic sorcerer",
            "hook": "Carries a sealed courier pouch. Its message is about the statue.",
            "l3": {"hp": 20, "ac": 12, "init": 2, "pp": 12, "dc": 13, "note": "AC 15 with Mage Armor. Saves: CON +4, CHA +5.",
                   "left": ["Level 1 slots|4", "Level 2 slots|2", "Sorcery Points|3", "Innate Sorcery|2", "Tides of Chaos|1"]},
            "l20": {"hp": 30, "ac": 16, "init": 3, "pp": None, "dc": 19, "note": "Mage Armor included. Saves: CON +9, CHA +11.",
                    "left": ["Meteor Swarm|1", "Counterspell or Shield|1", "Sorcery Points|2", "Tides of Chaos|1"]}},
    "mir": {"name": "Mir", "he": "מיר", "what": "Changeling, Assassin rogue",
            "hook": "The dock job that went wrong loaded this very crate.",
            "l3": {"hp": 21, "ac": 13, "init": 2, "pp": 12, "dc": None, "note": "Saves: DEX +4, INT +3. Stealth and Deception should be +6; the sheet says +4.",
                   "left": []},
            "l20": {"hp": 30, "ac": 16, "init": 5, "pp": None, "dc": 19, "note": "Saves: DEX +11, INT +7, WIS +6.",
                    "left": ["The last arrow|1", "Stroke of Luck|1"]}},
    "darius": {"name": "Darius", "he": "דאריוס", "what": "Elf with the Mark of Shadow, Whispers bard",
               "hook": "The cargo was insured for a fortune just before the trip, as \"old bones\".",
               "l3": {"hp": 24, "ac": 15, "init": 3, "pp": 12, "dc": 13, "note": "Saves: DEX +5, CHA +5. Can't be put to sleep by magic.",
                      "left": ["Level 1 slots|4", "Level 2 slots|2", "Bardic Inspiration|3", "Invisibility (mark)|1"]},
               "l20": {"hp": 30, "ac": 17, "init": 8, "pp": None, "dc": 19, "note": "Saves: DEX +11, CHA +11.",
                       "left": ["Power Word Kill or Heal|1", "Dimension Door|1", "Silvery Barbs|1", "Inspiration|1"]}},
}

FIGHTS = [
    {"id": "creature", "name": "The creature over Sharn", "scene": 0, "level": "l20",
     "note": "Players go first and nothing fails. Count the 300 down out loud. At zero it goes silent, and then every hand opens. No hazards here.",
     "foes": [["The creature", None, 300, None, None, 1]]},
    {"id": "raiders", "name": "Against the raiders", "scene": 5, "level": "l3",
     "note": "Ash knocks out rather than kills, has one Concussion Grenade and no legendary actions. He retreats at 15 HP.",
     "foes": [["Raider 1", "Train Raider", 22, 14, 2, 1], ["Raider 2", "Train Raider", 22, 14, 2, 1],
              ["Saboteur", "Train Raider Saboteur", 19, 13, 2, 1], ["Captain Ash", "Captain Ash", 45, 16, 3, 3]]},
    {"id": "deneith", "name": "Against House Deneith", "scene": 5, "level": "l3",
     "note": "Serik uses no Battle Master maneuvers in this fight. He falls back to the cargo car at 17 HP.",
     "foes": [["Deneith Guard", "Deneith Guard", 26, 16, 1, 1], ["Marshal Serik", "Marshal Serik d'Deneith", 52, 18, 1, 3]]},
    {"id": "second", "name": "Second wave, cargo car", "scene": 6, "level": "l3",
     "note": "The three who held the engine car and the cargo door come back.",
     "foes": [["Raider 3", "Train Raider", 22, 14, 2, 1], ["Raider 4", "Train Raider", 22, 14, 2, 1],
              ["Heavy", "Train Raider Heavy", 38, 16, 1, 1]]},
]

FIX = [("smells of Ash", "smells of ash"), ("taste like Ash", "taste like ash"), ("rises from the Ash", "rises from the ash"),
       ("slAshing", "slashing"), ("blocks the Passage", "blocks the passage"), ("Ashmaker", "Ashmaker"), ("[]()", "")]


def read(rel):
    t = (VAULT / rel).read_text(encoding="utf-8")
    return re.sub(r"^---\n.*?\n---\n", "", t, count=1, flags=re.S)


def clean(t):
    t = re.sub(r"!\[\[[^\]]+\]\]", "", t)
    t = re.sub(r"\[\[[^\]|]+?\\?\|([^\]]+)\]\]", r"\1", t)
    t = re.sub(r"\[\[([^\]]+)\]\]", r"\1", t)
    for a, b in FIX:
        t = t.replace(a, b)
    return t


def html(t):
    t = re.sub(r"(?m)^(?!\s*[-*|\d>]|\s*$)(.*[^\s])\n(?=[-*] |\d+\. |\|)", r"\1\n\n", t)  # a list needs a blank line before it
    return markdown.markdown(t, extensions=["tables", "sane_lists"]).replace("<table>", '<div class="scroll"><table class="stack">').replace("</table>", "</table></div>")


def is_heb(t):
    he = len(HEB.findall(t))
    return he > 20 and he > len(re.findall(r"[A-Za-z]", t))


def quote_html(lines):
    t = "\n".join(re.sub(r"^>\s?", "", x) for x in lines).strip()
    t = re.sub(r"^\*\*Hebrew(?: / עברית)?( Note)?:\*\*\s*", "", t)
    paras = [p for p in re.split(r"\n\s*\n", t) if p.strip()]
    out = []
    for p in paras:
        rows = [r.strip() for r in p.split("\n") if r.strip()]
        body = " \n".join(rows)
        if body.startswith("*") and not body.startswith("**"):
            body = body[1:]
        if body.endswith("*") and not body.endswith("**"):
            body = body[:-1]
        h = markdown.markdown(body.replace(" \n", "  \n"), extensions=["nl2br"])
        out.append(h.replace("<br />\n<br />", "<br>").replace("<br />", "<br>"))
    return "".join(out)


def blocks(t):
    """Split a section into notes and read-aloud pairs."""
    out, buf, q = [], [], []

    def flush():
        s = "\n".join(buf).strip()
        buf.clear()
        s = re.sub(r"\n?\*\*Hebrew:\*\*\s*$", "", s).strip()
        if s and s != "---":
            out.append({"t": "note", "html": html(s)})

    def endq():
        if not q:
            return
        lines = q[:]
        q.clear()
        raw = "\n".join(lines)
        label = ""
        while buf and not buf[-1].strip():
            buf.pop()
        if buf:
            m = re.fullmatch(r"\*\*([^*]+?):?\*\*:?", buf[-1].strip())
            if m:
                label = m.group(1).rstrip(":")
                buf.pop()
        flush()
        b = quote_html(lines)
        if is_heb(raw):
            prev = out[-1] if out else None
            if prev and prev["t"] == "say" and "he" not in prev:
                prev["he"] = b
            else:
                out.append({"t": "he", "he": b})
        else:
            lab = "" if label.lower().startswith(("read aloud", "hebrew")) and "," not in label else label
            out.append({"t": "say", "label": lab, "en": b})

    for line in t.split("\n"):
        if line.startswith(">"):
            q.append(line)
        else:
            endq()
            buf.append(line)
    endq()
    flush()
    return out


def sections(t):
    parts = re.split(r"(?m)^(#{2,3}) (.+)$", t)
    res = []
    if parts[0].strip():
        body = re.sub(r"(?m)^# .+$", "", parts[0]).strip()
        if body:
            res.append({"h": "", "b": blocks(body)})
    for i in range(1, len(parts), 3):
        b = blocks(parts[i + 2])
        if b or len(parts[i]) == 2:
            res.append({"h": re.sub(r"[*_`]", "", parts[i + 1]).strip(), "lv": len(parts[i]), "b": b})
    return res


def statblocks():
    out = {}
    for p in list((VAULT / "06 - Encounters").glob("*.md")) + list((VAULT / "03 - NPCs").glob("*.md")):
        for m in re.finditer(r"```statblock\n(.*?)```", p.read_text(encoding="utf-8"), re.S):
            s = yaml.safe_load(clean(m.group(1)))
            if s["name"] in out:
                continue
            out[s["name"]] = {k: s[k] for k in ("name", "ac", "hp", "speed", "stats", "saves", "skillsaves", "senses", "cr", "traits",
                                                 "actions", "bonus_actions", "reactions") if k in s}
    return out


def strip_stat(t):
    return re.sub(r"```statblock\n.*?```", "", t, flags=re.S)


def people():
    out = []
    for f, stat in (("Captain Ash", "Captain Ash"), ("Lady Elira d'Orien", "Lady Elira d'Orien"),
                    ("Marshal Serik d'Deneith", "Marshal Serik d'Deneith"), ("Professor Nymm", "Professor Nymm")):
        t = clean(strip_stat(read(f"03 - NPCs/{f}.md")))
        out.append({"name": f, "stat": stat, "s": [s for s in sections(t) if s["b"] and s["h"] not in ("Statblock", "Combat Notes")]})
    t = clean(read("03 - NPCs/Important Passengers.md"))
    for s in sections(t):
        if s["h"] not in ("Overview", "DM Notes", ""):
            out.append({"name": s["h"], "s": [{"h": "", "b": s["b"]}]})
    return out


def tables():
    out = []
    names = {"Passengers (d12)": "Someone on the train", "Quick Quirks (d6)": "A quirk for anyone", "The Journey (d20)": "A quiet stretch of the trip",
             "Complications (d12)": "Something goes wrong", "Searching Bodies & Belongings (d20)": "Searching bodies and bags",
             "What Guards Are Carrying (d6)": "What a guard carries", "What Raiders Are Carrying (d6)": "What a raider carries",
             "Arrival Events (d20)": "Arriving in Sharn", "The First Night in Sharn (d8)": "The first night in Sharn"}
    hz = clean(read("06 - Encounters/Environmental Hazards.md"))
    rows = [[h.strip(), re.sub(r"(?ms)^> .*?$", "", b).strip()] for h, b in re.findall(r"(?ms)^### \d\. (.+?)\n(.*?)(?=^##)", hz)]
    out.append({"id": "hazard", "name": "Hazard on initiative 20", "rows": [f"<b>{h}</b>" + html(b) for h, b in rows]})
    for f in ("Random Train Complications", "Random Train Events", "Random Passenger Encounters", "Random Search Results", "Random Sharn Arrival Events"):
        for s in re.split(r"(?m)^## ", clean(read(f"08 - DM Tools/{f}.md")))[1:]:
            title = s.split("\n", 1)[0].strip()
            rows = [[c.strip() for c in l.strip().strip("|").split("|")] for l in s.split("\n") if re.match(r"\|\s*\d+\s*\|", l)]
            if title in names and rows:
                out.append({"id": re.sub(r"\W+", "-", title.lower()).strip("-"), "name": names[title],
                            "rows": ["".join(markdown.markdown(c) for c in r[1:]) for r in rows]})
    ru = [markdown.markdown(x) for x in re.findall(r"(?m)^\d+\. (.+)$", clean(read("08 - DM Tools/Random Rumors.md")))]
    out.append({"id": "rumors", "name": "A rumor", "rows": ru})
    for t in out:
        t["die"] = len(t["rows"])
    order = ["hazard", "complications-d12", "passengers-d12", "quick-quirks-d6", "the-journey-d20", "rumors"]
    out.sort(key=lambda t: order.index(t["id"]) if t["id"] in order else 99)
    return out


def main():
    ra = clean(read(S1 + "Session 1 - Read-Aloud.md"))
    tr = {int(m[0]): m[1] for m in re.findall(r"(?ms)^## (\d)\. [^\n]+\n(.*?)(?=^## |\Z)", ra)}
    scenes = []
    for i, (car, title, page, tracks, extra, feel, beats) in enumerate(SCENES):
        secs = []
        if i >= 2:
            for n in tracks:
                b = blocks(tr[n + 1])
                secs.append({"h": TRACKS[n][0], "lv": 2, "track": n, "b": b})
        for s in sections(clean(read(S1 + page + ".md"))):
            if s["h"] == "Read Aloud":
                s["h"] = "Your first read-aloud, from the notes"
            secs.append(s)
        for e in extra:
            t = clean(read(e))
            secs.append({"h": re.search(r"(?m)^# (.+)$", t).group(1), "lv": 1, "b": []})
            secs += sections(t)
        if i == 1:
            for s in secs:
                for b in s["b"]:
                    if b["t"] == "say" and b["en"].startswith("<p>&quot;Fog.") or b["t"] == "say" and 'Fog.' in b["en"][:20]:
                        b["track"] = 0
                    elif b["t"] == "say" and "The sky opens" in b["en"][:30]:
                        b["track"] = 1
                    elif b["t"] == "say" and "The doors close behind" in b["en"][:40]:
                        b["track"] = 2
        scenes.append({"car": car, "title": title, "tracks": tracks, "feel": feel, "beats": beats, "s": [s for s in secs if s["b"] or s.get("lv") == 1]})
    for n, t in enumerate(TRACKS):
        assert (HERE / "music" / f"0{n+1}-{t[0].replace(' ', '-')}.mp3").exists(), t[0]
    data = {
        "tracks": [{"title": t[0], "len": t[1], "feel": t[2], "scene": t[3], "file": f"music/0{i+1}-{t[0].replace(' ', '-')}.mp3"} for i, t in enumerate(TRACKS)],
        "scenes": scenes, "party": PARTY, "fights": FIGHTS, "choices": CHOICES, "stats": statblocks(), "people": people(), "tables": tables(),
        "names": html(clean(read("08 - DM Tools/Improvised NPC Names.md")).split("## Hebrew")[0].split("\n", 2)[2]),
        "skills": html(re.sub(r"\*\*Situation:\*\* ", "", clean(read("06 - Encounters/Skill Challenges.md")).split("## Hebrew")[0].split("\n", 2)[2])),
    }
    (HERE / "data.js").write_text("window.DATA = " + json.dumps(data, ensure_ascii=False, indent=1).replace("</", "<\\/") + ";\n", encoding="utf-8")
    for i, s in enumerate(scenes):
        says = [b for x in s["s"] for b in x["b"] if b["t"] == "say"]
        print(i, s["title"], len(s["s"]), "sections,", len(says), "read-alouds,", sum("he" not in b for b in says), "without Hebrew")
    print(len(data["people"]), "people,", [(t["name"], t["die"]) for t in data["tables"]], len(data["stats"]), "stat blocks")


if __name__ == "__main__":
    main()
