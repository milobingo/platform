"""Lokale regie van Vlampie’s Oudejaansbingo V15. Python 3, zonder extra pakketten."""
import argparse
import copy
import json
import os
import re
import secrets
import sqlite3
import sys
import tempfile
import threading
import time
import unicodedata
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import unquote

ADDRESS = ("127.0.0.1", 8765)
HOST = "%s:%s" % ADDRESS
ORIGIN = "http://" + HOST
ROOT = Path(__file__).resolve().parent
GAMES = {g["key"]: g for g in json.loads((ROOT / "games.json").read_text(encoding="utf-8"))}
DURATION = {key: g["duration"] for key, g in GAMES.items()}
SPECIAL = {"ball": 6, "bingo": 9, "false": 5, "reset": 0}
ENDPOINTS = {"/cue", "/demo", "/claims", "/ball", "/false", "/reset"}
DEFAULT_DB = Path.home() / ".vlampie" / "duindorp-live-v13.sqlite3"
TYPES = {
    ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8", ".mp4": "video/mp4", ".webm": "video/webm",
    ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".m4a": "audio/mp4",
    ".aac": "audio/aac", ".flac": "audio/flac", ".glb": "model/gltf-binary",
    ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml", ".webp": "image/webp", ".ico": "image/x-icon",
    ".ttf": "font/ttf", ".woff": "font/woff", ".woff2": "font/woff2",
}
HTML = "text/html; charset=utf-8"
IDENT = re.compile(r"[a-zA-Z0-9._:-]{1,96}")
MAX_BODY = 65536


class Problem(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def display_names(raw_names):
    """Eén plaats per goedgekeurde claim. Naamgenoten krijgen een uniek kaartlabel."""
    if not isinstance(raw_names, list) or not 1 <= len(raw_names) <= 128:
        raise Problem(400, "Geef 1 tot 128 deelnemers op.")
    names, used = [], set()
    for raw in raw_names:
        if not isinstance(raw, str) or any(unicodedata.category(c) in ("Cc", "Cs", "Zl", "Zp") for c in raw):
            raise Problem(400, "Een naam bevat ongeldige tekens.")
        name = unicodedata.normalize("NFC", raw.strip())
        if not 1 <= len(name) <= 24 or not any(c.isprintable() and not c.isspace() for c in name):
            raise Problem(400, "Gebruik per naam 1 tot 24 zichtbare tekens.")
        if any(unicodedata.category(c) == "Cf" and c not in "\u200c\u200d" for c in name):
            raise Problem(400, "Onzichtbare opmaaktekens zijn niet toegestaan.")
        candidate = name
        number = 1
        while candidate.casefold() in used:
            number += 1
            suffix = " #" + str(number)
            candidate = name[:24-len(suffix)].rstrip() + suffix
        used.add(candidate.casefold())
        names.append(candidate)
    return names


def validate(data, endpoint):
    if endpoint not in ENDPOINTS:
        raise Problem(404, "Onbekende opdracht.")
    if not isinstance(data, dict) or not isinstance(data.get("id"), str) or not IDENT.fullmatch(data["id"]):
        raise Problem(400, "Gebruik voor id 1 tot 96 letters, cijfers of de tekens . _ : -.")
    if endpoint in ("/ball", "/false", "/reset"):
        expected = {"id", "number"} if endpoint == "/ball" else {"id"}
        if set(data) != expected:
            raise Problem(400, "Verwachte velden zijn " + ", ".join(sorted(expected)) + ".")
        if endpoint == "/ball" and (type(data["number"]) is not int or not 1 <= data["number"] <= 75):
            raise Problem(400, "Gebruik een geheel balnummer van 1 tot 75.")
        return dict(data, players=[], game=endpoint[1:])
    required = {"id", "players"}
    if endpoint != "/claims":
        required.add("game")
    if endpoint == "/cue":
        required.update(("winner", "seed"))
    if not required <= set(data) <= required | {"game", "duration"}:
        raise Problem(400, "Verwacht " + ", ".join(sorted(required)) + " en eventueel de speelduur.")
    players = display_names(data["players"])
    if endpoint == "/claims" and len(players) == 1:
        if "game" in data and (not isinstance(data["game"], str) or data["game"] not in (*GAMES, "bingo")):
            raise Problem(400, "Onbekend spel.")
        if "duration" in data and (type(data["duration"]) is not int or not 1 <= data["duration"] <= 90):
            raise Problem(400, "Ongeldige speelduur.")
        return {"id": data["id"], "players": players, "game": "bingo"}
    game = data.get("game")
    if not isinstance(game, str) or game not in GAMES:
        raise Problem(400, "Kies een geldig spel voor de dubbele bingo.")
    spec = GAMES[game]
    if not 2 <= len(players) <= spec["cap"]:
        suggest = " Kies de Poort van Middernacht voor een grotere groep." if len(players) > spec["cap"] else ""
        raise Problem(400, f"{spec['title']} vraagt 2 tot {spec['cap']} deelnemers." + suggest)
    duration = data.get("duration", spec["duration"])
    if type(duration) is not int or not spec["min"] <= duration <= spec["max"]:
        raise Problem(400, f"Kies {spec['min']} tot {spec['max']} hele seconden.")
    if endpoint == "/cue":
        if type(data["winner"]) is not int or not 0 <= data["winner"] < len(players):
            raise Problem(400, f"winner is de index van de winnaar, van 0 tot {len(players)-1}.")
        if type(data["seed"]) is not int or abs(data["seed"]) > 9007199254740991:
            raise Problem(400, "seed moet een veilig geheel JavaScript-getal zijn.")
    return dict(data, players=players, duration=duration)


def encode(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))


class Lichtbord:
    """Directe lichtregie, los van de uitslag, exporttijd en het spelregister."""
    modes = frozenset(("auto", "steady", "chase", "blink", "off"))

    def __init__(self, output=None):
        self.lock = threading.Lock()
        self.output = output
        self.set({"mode": "auto"})

    def read(self):
        with self.lock:
            return {"mode": self.mode}

    def set(self, data):
        if (not isinstance(data, dict) or set(data) != {"mode"}
                or not isinstance(data["mode"], str) or data["mode"] not in self.modes):
            raise Problem(400, "Kies auto, steady, chase, blink of off voor het lichtbord.")
        with self.lock:
            if self.output is not None:
                # Stage on the same filesystem so Unreal always reads complete JSON.
                tmp = None
                try:
                    self.output.mkdir(exist_ok=True, parents=True)
                    with tempfile.NamedTemporaryFile(dir=self.output, delete=False) as f:
                        tmp = Path(f.name)
                        f.write(encode(data).encode("utf-8"))
                        f.flush()
                        os.fsync(f.fileno())
                    tmp.replace(self.output / "v14-light.json")
                except OSError as exc:
                    if tmp is not None:
                        try:
                            tmp.unlink(missing_ok=True)
                        except OSError:
                            pass
                    raise Problem(503, "Overdracht van de lichtstand naar Unreal mislukt.") from exc
            self.mode = data["mode"]
            return {"mode": self.mode}


class Regie:
    """Duurzaam en herhaalbaar. 0 = getrokken, 1 = ingepland, 2 = gepubliceerd.

    Het schrijversslot geldt ook voor andere lokale processen met hetzelfde
    databasebestand. De ingediende deelnemers zijn al door de regie gecontroleerd.
    De uitslag staat vóór de externe voorbereiding vast en wordt nooit overgeloot.
    """
    def __init__(self, clock=None, db=":memory:", lead=1.8, prepare=None, commit=None, light_output=None):
        base = time.time_ns() - time.monotonic_ns()
        self.now = clock or (lambda: (base + time.monotonic_ns()) // 1_000_000)
        self.lock = threading.RLock()
        self.lead = round(lead * 1000)
        self.prepare = prepare
        self.commit = commit
        self.lights = Lichtbord(light_output)
        if str(db) != ":memory:":
            db = Path(db).expanduser().resolve()
            if ROOT == db or ROOT in db.parents:
                raise ValueError("Sla het logboek buiten de openbare showmap op.")
            db.parent.mkdir(exist_ok=True, parents=True, mode=0o700)
        self.db = sqlite3.connect(str(db), timeout=12, check_same_thread=False)
        self.db.execute("PRAGMA synchronous=FULL")
        self.db.execute("""CREATE TABLE IF NOT EXISTS events (
            seq INTEGER PRIMARY KEY, id TEXT UNIQUE NOT NULL, request TEXT NOT NULL,
            cue TEXT NOT NULL, state INTEGER NOT NULL CHECK(state IN (0,1,2)))""")

    def close(self):
        with self.lock:
            self.db.close()

    def _read(self, now):
        recent = [json.loads(row[0]) for row in self.db.execute(
            "SELECT cue FROM events WHERE state=2 ORDER BY seq DESC LIMIT 2")]
        item = recent[0] if recent else None
        active = item if item and item["game"] != "reset" and now < item["start"] + item["total"] * 1000 else None
        balls = list(item["balls"]) if item else []
        if active and active["game"] == "ball" and now < active["start"] + 3500:
            balls.pop()
        last = next((cue for cue in recent if cue is not active), None)
        if last and last["game"] == "reset":
            last = None
        return {"cue": active, "now": now, "balls": balls, "last": last}

    def read(self):
        with self.lock:
            return self._read(self.now())

    def _reserve(self, clean, request):
        ident, game = clean["id"], clean["game"]
        with self.db:
            self.db.execute("BEGIN IMMEDIATE")
            old = self.db.execute("SELECT request, cue, state FROM events WHERE id=?", (ident,)).fetchone()
            if old:
                if old[0] != request:
                    raise Problem(409, "Deze id hoort al bij een andere opdracht.")
                return old[2] == 2
            pending = self.db.execute("SELECT id FROM events WHERE state<2 LIMIT 1").fetchone()
            if pending:
                raise Problem(409, f"Opdracht {pending[0]} wacht op publicatie. Herhaal eerst die opdracht.")
            current = self._read(self.now())
            if current["cue"]:
                raise Problem(409, "De regie is actief. Wacht tot de studio weer vrij is.")
            balls = current["balls"]
            if game == "ball":
                if clean["number"] in balls:
                    raise Problem(409, "Dit nummer is al getrokken.")
                balls.append(clean["number"])
            if game == "reset":
                balls = []
            if game in SPECIAL:
                duration = total = SPECIAL[game]
                winner, seed = 0, secrets.randbits(32)
            else:
                duration = clean["duration"]
                total = duration + 22
                if "winner" in clean:
                    winner, seed = clean["winner"], clean["seed"]
                else:
                    winner = secrets.randbelow(len(clean["players"]))
                    seed = secrets.randbits(32)
            cue = dict(clean, balls=balls, duration=duration, total=total, winner=winner, seed=seed)
            self.db.execute("INSERT INTO events(id,request,cue,state) VALUES(?,?,?,0)",
                            (ident, request, encode(cue)))
        return False

    def _publish(self, ident):
        # A failed bridge leaves a durable reservation. Retrying the identical
        # operation resumes that reservation, keeping the draw and any start time.
        for stage, hook in enumerate((self.prepare, self.commit)):
            with self.db:
                self.db.execute("BEGIN IMMEDIATE")
                row = self.db.execute("SELECT cue,state FROM events WHERE id=?", (ident,)).fetchone()
                cue = json.loads(row[0])
                if row[1] > stage:
                    continue
                if hook is not None:
                    try:
                        hook(copy.deepcopy(cue))
                    except Exception as exc:
                        print(f"Overdracht {ident} mislukt ({type(exc).__name__}): {exc}", file=sys.stderr)
                        raise Problem(503, f"Overdracht naar Unreal mislukt. Herhaal opdracht {ident} met dezelfde gegevens.") from exc
                if stage == 0:
                    cue["start"] = self.now() + (0 if cue["game"] == "reset" else self.lead)
                self.db.execute("UPDATE events SET cue=?,state=? WHERE id=?", (encode(cue), stage+1, ident))
        return cue

    def resume(self):
        with self.lock:
            row = self.db.execute("SELECT id, request FROM events WHERE state<2 LIMIT 1").fetchone()
            if row:
                if bool(self.prepare or self.commit) != json.loads(row[1])[2]:
                    raise Problem(409, "Herstart de regie in de oorspronkelijke modus om de overdracht te voltooien.")
                self._publish(row[0])

    def submit(self, data, endpoint="/cue"):
        clean = validate(data, endpoint)
        # Bind the ID to the original input, including names before disambiguation.
        request = encode([endpoint, data, bool(self.prepare or self.commit)])
        with self.lock:
            duplicate = self._reserve(clean, request)
            cue = self._publish(clean["id"])
            result = self._read(self.now())
            result.update(ok=True, duplicate=duplicate, cue=None if cue["game"] == "reset" else cue)
            return (200 if duplicate else 201), result


def unique_fields(pairs):
    data = dict(pairs)
    if len(data) != len(pairs):
        raise ValueError("dubbel veld")
    return data


def asset(path):
    if path in ("/", "/tv", "/index.html"):
        path, mime = "/index.html", HTML
    elif path == "/games.json":
        mime = "application/json; charset=utf-8"
    else:
        mime = TYPES.get(Path(path).suffix.lower())
    parts = path.split("/")[1:]
    if (not mime or not path.startswith("/") or not parts or "\\" in path or ":" in path
            or any(not part or part.startswith(".") for part in parts)
            or any(ord(c) < 32 for c in path)):
        raise Problem(404, "Bestand niet gevonden.")
    target = ROOT
    for part in parts:
        target = target / part
        if target.is_symlink():
            raise Problem(404, "Bestand niet gevonden.")
    if ROOT not in target.resolve().parents or not target.is_file():
        raise Problem(404, "Bestand niet gevonden.")
    return target, mime


def interval(header, size):
    if not header:
        return 0, size
    match = re.fullmatch(r"bytes=([0-9]{0,18})-([0-9]{0,18})", header)
    if match:
        lo, hi = match.groups()
        start = int(lo) if lo else max(0, size - int(hi or "0"))
        stop = min(size, int(hi) + 1) if lo and hi else size
        if start < stop:
            return start, stop
    raise Problem(416, "Ongeldig mediabereik.")


class Handler(BaseHTTPRequestHandler):
    server_version = "Vlampie/14.0"
    sys_version = ""

    def setup(self):
        super().setup()
        self.connection.settimeout(8)

    def log_message(self, fmt, *args):
        pass  # Geen logboek met namen, verzoeken of foutieve invoer.

    def response(self, status, mime, size, extras=None):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(size))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cross-Origin-Resource-Policy", "same-origin")
        self.send_header("X-Frame-Options", "DENY")
        for field, value in (extras or {}).items():
            self.send_header(field, value)
        self.end_headers()

    def json_reply(self, status, data, extras=None):
        body = json.dumps(data, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
        self.response(status, "application/json; charset=utf-8", len(body), extras)
        if self.command != "HEAD":
            self.wfile.write(body)

    def post_json(self):
        origins = self.headers.get_all("Origin", [])
        fetch = self.headers.get("Sec-Fetch-Site")
        # Browser writes must come from this origin. A local command line client
        # can omit browser headers. Requiring JSON also blocks HTML form posts.
        if ((origins and origins != [ORIGIN]) or (fetch and fetch != "same-origin")
                or (not origins and (fetch or self.headers.get("Referer")))):
            raise Problem(403, "Verzoek buiten de lokale regie geweigerd.")
        if (len(self.headers.get_all("Content-Type", [])) != 1
                or self.headers.get_content_type() != "application/json"):
            raise Problem(415, "Gebruik application/json.")
        lengths = self.headers.get_all("Content-Length", [])
        if self.headers.get("Transfer-Encoding") or len(lengths) != 1 or not re.fullmatch(r"[0-9]+", lengths[0]):
            raise Problem(400, "Ongeldige berichtlengte.")
        if len(lengths[0]) > 5 or int(lengths[0]) > MAX_BODY:
            raise Problem(413, "Bericht is te groot.")
        size = int(lengths[0])
        body = self.rfile.read(size)
        try:
            if len(body) != size:
                raise ValueError("onvolledig bericht")
            return json.loads(body.decode("utf-8"), object_pairs_hook=unique_fields)
        except (ValueError, RecursionError):
            raise Problem(400, "Ongeldige JSON.") from None

    def file_reply(self, path):
        target, mime = asset(path)
        size = target.stat().st_size
        extra = {"Accept-Ranges": "bytes"}
        header = self.headers.get("Range")
        try:
            start, end = interval(header, size)
        except Problem as exc:
            self.json_reply(exc.status, {"error": str(exc)}, {"Content-Range": "bytes */%d" % size})
            return
        if header:
            extra["Content-Range"] = "bytes %d-%d/%d" % (start, end - 1, size)
        with target.open("rb") as stream:
            self.response(206 if header else 200, mime, end - start, extra)
            if self.command != "HEAD":
                stream.seek(start)
                left = end - start
                while left:
                    block = stream.read(min(left, 65536))
                    if not block:
                        break
                    self.wfile.write(block)
                    left -= len(block)

    def dispatch(self):
        try:
            if self.headers.get_all("Host", []) != [HOST]:
                raise Problem(403, "Open de regie via " + ORIGIN + ".")
            try:
                path = unquote(self.path.partition("?")[0], errors="strict")
            except UnicodeError:
                raise Problem(400, "Ongeldig pad.") from None
            if path == "/light":
                lights = self.server.regie.lights
                self.json_reply(200, lights.set(self.post_json()) if self.command == "POST" else lights.read())
            elif self.command == "POST":
                if path not in ENDPOINTS:
                    raise Problem(404, "Onbekende opdracht.")
                status, result = self.server.regie.submit(self.post_json(), endpoint=path)
                self.json_reply(status, result)
            elif path == "/cue":
                self.json_reply(200, self.server.regie.read())
            else:
                self.file_reply(path)
        except Problem as exc:
            self.json_reply(exc.status, {"error": str(exc)})
        except sqlite3.Error:
            self.json_reply(503, {"error": "Geen toegang tot het logboek. Probeer dezelfde opdracht opnieuw."})
        except (TimeoutError, ConnectionError):
            self.close_connection = True

    do_GET = do_HEAD = do_POST = dispatch


def main():
    global HOST, ORIGIN
    parser = argparse.ArgumentParser(description="Vlampie’s Oudejaansbingo V15 · lokale regie")
    parser.add_argument("--port", type=int, default=ADDRESS[1])
    parser.add_argument("--lead", type=float, default=1.8, help="Seconden tussen voorbereiding en uitzending")
    parser.add_argument("--db", type=Path, default=DEFAULT_DB, help="Logboek buiten de openbare showmap")
    parser.add_argument("--unreal", action="store_true", help="Gebruik de lokale Unreal-overdracht")
    args = parser.parse_args()
    if not 1 <= args.port <= 65535 or not 0 <= args.lead <= 60:
        parser.error("Kies een poort van 1 tot 65535 en een aanloop van 0 tot 60 seconden.")
    address = (ADDRESS[0], args.port)
    HOST = "%s:%s" % address
    ORIGIN = "http://" + HOST
    prepare = commit = light_output = None
    if args.unreal:
        from native_bridge import prepare, commit, OUT
        light_output = OUT
    try:
        server = ThreadingHTTPServer(address, Handler)
    except OSError as exc:
        raise SystemExit("Kan %s niet openen (%s). Draait de regie al?" % (HOST, exc))
    with server:
        try:
            server.regie = Regie(db=args.db, lead=args.lead, prepare=prepare, commit=commit,
                                 light_output=light_output)
        except Problem as exc:
            raise SystemExit(str(exc))
        try:
            server.regie.resume()
            print("Regie  " + ORIGIN + "/\nOBS    " + ORIGIN + "/tv\nStop met Ctrl+C.", flush=True)
            server.serve_forever()
        except Problem as exc:
            raise SystemExit(str(exc))
        except KeyboardInterrupt:
            pass
        finally:
            server.regie.close()


if __name__ == "__main__":
    main()
