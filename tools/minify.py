"""Einfache, vorsichtige Verkleinerung von CSS und JavaScript (ohne Zusatzpakete, ohne npm).

Was passiert: Kommentare und überflüssige Leerzeichen/Zeilenumbrüche werden entfernt.
Was NICHT passiert: keine Umbenennung von Variablen, keine Umschreibung von Code.
Strings, Template-Literale, Regex-Literale und url(...) bleiben unverändert.

Aufruf aus build.py: minify_js(text) / minify_css(text). Prüfung: python tools/minify.py
"""
import re

# ---------------------------------------------------------------- JavaScript

# Nach diesen Wörtern / Zeichen darf ein "/" den Anfang eines Regex-Literals bedeuten.
_REGEX_AFTER_WORDS = {"return", "typeof", "case", "do", "else", "in", "of", "instanceof",
                      "new", "delete", "void", "throw", "yield", "await"}
_REGEX_AFTER_PUNCT = set("(,=:[!&|?{;+-*%<>~^")
# Zeichen, neben denen ein Leerzeichen entfallen darf
_SPACE_FREE = set("{}()[];,:=<>!&|?*%^~+-'\"`")
# Zeilenumbruch darf entfallen, wenn davor ... bzw. danach ... steht (Semikolon-Automatik bleibt sicher)
_NL_DROP_PREV = set("{([,;:=&|?<>*%^~")
_NL_DROP_NEXT = set("})],;.?:=&|*%^")


def _idch(c):
    return c.isalnum() or c in "_$" or ord(c) > 127


def minify_js(s):
    n = len(s)
    out = []
    i = 0
    last = ""          # zuletzt ausgegebenes Zeichen
    prev = ""          # letztes Token (Wort oder Satzzeichen) für die Regex-Erkennung
    ws = 0             # 0 = nichts, 1 = Leerraum, 2 = Zeilenumbruch
    tmpl = []          # Klammertiefe je offenem ${ } in Template-Literalen

    def put(text, tok):
        nonlocal ws, last, prev
        c = text[0]
        if ws and last:
            if ws == 2 and not (last in _NL_DROP_PREV or c in _NL_DROP_NEXT):
                out.append("\n")
            else:
                need = False
                if _idch(last) and _idch(c):
                    need = True
                elif last in "+-" and c == last:
                    need = True
                elif last == "<" and c == "!":
                    need = True
                elif last == "/" and c == "/":
                    need = True
                elif c == "." and last.isdigit():
                    need = True
                elif _idch(last) and c in "'\"`":
                    need = True
                elif not (last in _SPACE_FREE or c in _SPACE_FREE):
                    need = True
                if need:
                    out.append(" ")
        ws = 0
        out.append(text)
        last = text[-1]
        prev = tok

    def regex_allowed():
        if prev == "" or prev in _REGEX_AFTER_WORDS:
            return True
        return len(prev) == 1 and prev in _REGEX_AFTER_PUNCT

    while i < n:
        c = s[i]
        if c in " \t\r\f\v ﻿":
            ws = max(ws, 1); i += 1; continue
        if c == "\n":
            ws = 2; i += 1; continue
        if c == "/" and i + 1 < n and s[i + 1] == "/":          # Zeilenkommentar
            j = s.find("\n", i)
            i = n if j < 0 else j
            ws = max(ws, 1); continue
        if c == "/" and i + 1 < n and s[i + 1] == "*":          # Blockkommentar
            j = s.find("*/", i + 2)
            j = n if j < 0 else j + 2
            ws = 2 if "\n" in s[i:j] else max(ws, 1)
            i = j; continue
        if c in "'\"":                                          # String
            j = i + 1
            while j < n and s[j] != c:
                j += 2 if s[j] == "\\" else 1
            put(s[i:j + 1], "str"); i = j + 1; continue
        if c == "`":                                            # Template-Literal
            put("`", "tmpl")
            i += 1
            buf = []
            while i < n:
                d = s[i]
                if d == "\\":
                    buf.append(s[i:i + 2]); i += 2; continue
                if d == "`":
                    buf.append("`"); i += 1; break
                if d == "$" and i + 1 < n and s[i + 1] == "{":
                    buf.append("${"); i += 2
                    tmpl.append(0)
                    break
                buf.append(d); i += 1
            out.append("".join(buf)); last = out[-1][-1]
            # ... endete mit ` (fertig) oder mit ${ (jetzt wieder Code)
            if last == "`":
                prev = "tmpl"
            else:
                prev = "{"; ws = 0; last = "{"
            continue
        if c == "/" and regex_allowed():                        # Regex-Literal
            j = i + 1; in_class = False
            while j < n and s[j] != "\n":
                d = s[j]
                if d == "\\": j += 2; continue
                if d == "[": in_class = True
                elif d == "]": in_class = False
                elif d == "/" and not in_class: break
                j += 1
            j += 1
            while j < n and s[j].isalpha(): j += 1
            put(s[i:j], "regex"); i = j; continue
        if _idch(c):                                            # Wort oder Zahl
            j = i
            while j < n and _idch(s[j]): j += 1
            word = s[i:j]
            put(word, word); i = j; continue
        # Satzzeichen
        if tmpl and c == "{":
            tmpl[-1] += 1
        elif tmpl and c == "}":
            if tmpl[-1] == 0:                                   # zurück in den Template-Text
                tmpl.pop()
                put("}", "}")
                i += 1
                buf = []
                while i < n:
                    d = s[i]
                    if d == "\\":
                        buf.append(s[i:i + 2]); i += 2; continue
                    if d == "`":
                        buf.append("`"); i += 1; break
                    if d == "$" and i + 1 < n and s[i + 1] == "{":
                        buf.append("${"); i += 2
                        tmpl.append(0)
                        break
                    buf.append(d); i += 1
                out.append("".join(buf)); last = out[-1][-1]
                if last == "`":
                    prev = "tmpl"
                else:
                    prev = "{"; ws = 0; last = "{"
                continue
            tmpl[-1] -= 1
        tok = c
        if c in "+-" and last == c and prev == c:
            tok = c + c                                         # ++ bzw. -- : danach folgt eine Division
        put(c, tok); i += 1

    if tmpl:
        raise ValueError("JS: Template-Literal nicht geschlossen")
    return "".join(out).strip() + "\n"


# ---------------------------------------------------------------- CSS

_CSS_TOKEN = re.compile(r"""
    (?P<comment>/\*.*?\*/)
  | (?P<string>"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*')
  | (?P<url>url\(\s*(?![\s"'])[^)]*\))
  | (?P<ws>\s+)
  | (?P<other>.)
""", re.S | re.X | re.I)


def minify_css(s):
    out = []
    ws = False
    last = ""
    for m in _CSS_TOKEN.finditer(s):
        kind = m.lastgroup
        text = m.group()
        if kind == "comment":
            ws = ws or True
            continue
        if kind == "ws":
            ws = True
            continue
        if ws and last:
            c = text[0]
            # Leerraum weglassen nach { } ; , : und vor { } ; ,   (vor ":" bleibt er: "a :hover" ist etwas anderes)
            if not (last in "{};,:" or c in "{};,"):
                out.append(" ")
        ws = False
        out.append(text)
        last = text[-1]
    return "".join(out).replace(";}", "}").strip() + "\n"


# ---------------------------------------------------------------- Prüfung

if __name__ == "__main__":
    import os, subprocess, sys, tempfile
    root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
    tests = [
        ("a + +b", "a+ +b"), ("a - -b", "a- -b"), ("a++ + b", "a++ +b"),
        ("x = a / b", "x=a / b"), ("return /ab+c/g.test(s)", "return /ab+c/g.test(s)"),
        ("var t = `a ${ x + `b ${ y }` } c`;", "var t=`a ${x+`b ${y}`} c`;"),
        ("if (a) {\n  b();\n}\nelse c", "if(a){b();}\nelse c"),
        ("var u = 'http://x.de'; // Kommentar", "var u='http://x.de';"),
        ("a = b\n(c)", "a=b\n(c)"),
    ]
    bad = 0
    for src, want in tests:
        got = minify_js(src).strip()
        if got != want:
            bad += 1
            print("FALSCH:", repr(src), "->", repr(got), "erwartet", repr(want))
    print("Kleintests:", "ok" if not bad else f"{bad} Fehler")
    # alle echten Dateien minifizieren und mit Node auf Syntax prüfen
    js_dir = os.path.join(root, "assets", "js")
    with tempfile.TemporaryDirectory() as tmp:
        for f in sorted(os.listdir(js_dir)):
            if not f.endswith(".js"): continue
            src = open(os.path.join(js_dir, f), encoding="utf-8").read()
            mini = minify_js(src)
            p = os.path.join(tmp, f)
            open(p, "w", encoding="utf-8").write(mini)
            r = subprocess.run(["node", "--check", p], capture_output=True, text=True)
            print(f"{f:24s} {len(src):7d} -> {len(mini):7d}  {'Syntax ok' if r.returncode == 0 else 'SYNTAXFEHLER ' + r.stderr[:300]}")
            bad += r.returncode != 0
    sys.exit(1 if bad else 0)
