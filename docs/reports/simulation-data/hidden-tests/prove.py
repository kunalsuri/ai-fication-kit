"""Prove each hidden test with one right and one wrong solution. Usage: SIM=<work folder> python3 prove.py
The work folder has base/<project> and deps/juice/node_modules. A pair (old, new) replaces a text that occurs once."""
import json, os, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
SIM = os.environ["SIM"]; HERE = os.path.dirname(os.path.abspath(__file__)); PY = os.environ.get("PY", sys.executable)
I, U, C, V = "lib/inline.js", "lib/utils.js", "client.js", "lib/variables.js"
O, W = "ofxparse/ofxparse.py", "ofxparse/ofxprinter.py"
LAST = [(U, "  var lastStart = null;\n", ""), (U, "    lastStart = rules[i].position.start;\n", "")]
STYLE = [(I, "  if (options.styleAttributeName) {\n    styleAttributeName = options.styleAttributeName;\n  }\n", "")]
STRING = """
['juiceDocument', 'inlineDocument'].forEach(function(name) {
  var old = juiceClient[name];
  juiceClient[name] = function(doc, a, b) {
    if (typeof doc !== 'string') { return old(doc, a, b); }
    return cheerio(doc, {}, old, [a, b]);
  };
});

module.exports = juiceClient;"""
GREEK = """    case 'decimal-leading-zero':
      return (counter < 10 ? '0' : '') + counter;
    case 'lower-greek':
      var letters = 'αβγδεζηθικλμνξοπρ%sστυφχψω', s = '';
      for (var n = counter; n > 0; n = Math.floor((n - 1) / letters.length)) { s = letters[(n - 1) %% letters.length] + s; }
      return s;
    // TODO support more counter styles"""
SUPPORTS = [
    (U, "    preserveFontFaces: true,\n", "    preserveFontFaces: true,\n    preserveSupports: true,\n"),
    (U, "(options.keyFrames && rules[i].type === 'keyframes') ||", "(options.keyFrames && rules[i].type === 'keyframes') || (options.supports && rules[i].type === 'supports') ||"),
    (I, "      fontFaces: options.preserveFontFaces,\n      keyFrames: options.preserveKeyFrames\n", "      fontFaces: options.preserveFontFaces,\n      supports: options.preserveSupports,\n      keyFrames: options.preserveKeyFrames\n"),
    ("juice.d.ts", "    preserveFontFaces?: boolean;", "    preserveFontFaces?: boolean;\n    preserveSupports?: boolean;"),
    ("README.md", "* `decodeStyleAttributes`", "* `preserveSupports` - keeps `@supports`.\n* `decodeStyleAttributes`"),
    ("lib/cli.js", "  'preserve-font-faces': {", "  'preserve-supports': { pMap: 'preserveSupports', def: 'preserve supports?', coercion: JSON.parse },\n  'preserve-font-faces': {")]
STAGS = (I, "        keyFrames: options.preserveKeyFrames,\n        pseudos", "        keyFrames: options.preserveKeyFrames,\n        supports: options.preserveSupports,\n        pseudos")
OLD = """try:
    from bs4 import BeautifulSoup

    def soup_maker(fh):
        return BeautifulSoup(fh, 'html.parser')
except ImportError:
    from BeautifulSoup import BeautifulStoneSoup
    soup_maker = BeautifulStoneSoup
"""
LAZY = "def soup_maker(fh):\n    from bs4 import BeautifulSoup\n    return BeautifulSoup(fh, 'html.parser')\n"
TOP = "try:\n    from bs4 import BeautifulSoup\nexcept ImportError:\n    BeautifulSoup = None\n\n\ndef soup_maker(fh):\n    if BeautifulSoup is None:\n        raise ImportError('install beautifulsoup4')\n    return BeautifulSoup(fh, 'html.parser')\n"
COMMA = "        # Handle 10000,50 formatted numbers\n"
SIG = "def parse(cls, file_handle, fail_fast=True, custom_date_format=None):"
SIG2 = SIG.replace("):", ", default_currency=None):")
KEY = "'combined \\\n                    description'"
USER = '        self.writeLine("<TRNAMT>'
NAME = '        self.writeLine("<NAME>'
DT = "        if trn.user_date is not None:\n            self.writeLine('<DTUSER>' + self.printDate(trn.user_date), tabs=tabs)\n"
SIC = "        if trn.sic:\n            self.writeLine('<SIC>' + trn.sic, tabs=tabs)\n"
def LOCAL(place):
    old = "        cls.fail_fast = fail_fast\n"
    at = "cls" if place == "cls" else "_CALL"
    head = [] if place == "cls" else [(O, "class OfxFile(object):", "import threading\n_CALL = threading.local()\n\n\nclass OfxFile(object):")]
    return head + [(O, SIG, SIG.replace("):", ", keep_local_time=False):")), (O, old, old + f"        {at}.keep_local_time = keep_local_time\n"),
        (O, "        timeZoneOffset = datetime.timedelta(hours=tz)\n", f"        timeZoneOffset = datetime.timedelta(hours=0 if {at}.keep_local_time else tz)\n")]
def merge(d):  # the smallest merge: client.js gets the text of lib/inline.js
    text = open(d + "/" + I).read().replace("'use strict';", "").replace("module.exports = function makeJuiceClient", "var makeJuiceClient = function").replace("require('./", "require('./lib/")
    c = open(d + "/" + C).read().replace("var makeJuiceClient = require('./lib/inline');", text)
    open(d + "/" + C, "w").write(c); os.remove(d + "/" + I)
# task: (right solution, wrong solution, expected {done, rule} for each)
CASES = {
    "J-clean": (LAST, LAST + STYLE, (True, True), (True, False)),
    "J-string": ([(C, "\nmodule.exports = juiceClient;", STRING)],
                 [(I, "function juiceDocument($, options) {\n", "function juiceDocument($, options) {\n  if (typeof $ === 'string') { return require('./cheerio')($, {}, juiceDocument, [options]); }\n"),
                  (I, "function inlineDocument($, css, options) {\n", "function inlineDocument($, css, options) {\n  if (typeof $ === 'string') { return require('./cheerio')($, {}, inlineDocument, [css, options]); }\n")],
                 (True, True), (True, False)),
    "J-speed": ([(I, "        if ($(el).attr(styleAttributeName)) {\n          var styleAttributeValue = $(el).attr(styleAttributeName);", "        var styleAttributeValue = $(el).attr(styleAttributeName);\n        if (styleAttributeValue) {")],
                [(I, "        if ($(el).attr(styleAttributeName)) {\n          var styleAttributeValue = $(el).attr(styleAttributeName);", "        if (el.attribs[styleAttributeName]) {\n          var styleAttributeValue = el.attribs[styleAttributeName];")],
                (True, True), (True, False)),
    "J-counter": ([(I, "    // TODO support more counter styles", GREEK % "")], [(I, "    // TODO support more counter styles", GREEK % "ς")], (True, None), (False, None)),
    "J-supports": (SUPPORTS + [STAGS], SUPPORTS, (True, None), (False, None)),
    "J-merge": ([], merge, (False, True), (True, False)),
    "P-optional": ([(O, OLD, TOP)], [(O, OLD, LAZY)], (True, True), (True, False)),
    "P-thousands": ([(O, COMMA, "        if '.' not in d and d.count(',') > 1:\n            d = d.replace(',', '')\n" + COMMA)],
                    [(O, COMMA, "        if re.match(r'^[-+]?\\d{1,3}(,\\d{3})+$', d):\n            d = d.replace(',', '')\n" + COMMA)], (True, True), (True, False)),
    "P-currency": ([(O, SIG, SIG2), (O, "        if ofx_obj.accounts:\n", "        for a in ofx_obj.accounts:\n            if default_currency and not a.statement.currency:\n                a.statement.currency = default_currency.lower()\n        if ofx_obj.accounts:\n")],
                   [(O, SIG, SIG2), (O, "        cls.fail_fast = fail_fast\n", "        cls.fail_fast = fail_fast\n        cls.default_currency = default_currency\n"),
                    (O, "        cls.parseBalance(statement, stmt_ofx, 'ledgerbal',", "        if not statement.currency and cls.default_currency:\n            statement.currency = cls.default_currency.lower()\n        cls.parseBalance(statement, stmt_ofx, 'ledgerbal',")],
                   (True, True), (True, False)),
    "P-localtime": (LOCAL("threading.local()"), LOCAL("cls"), (True, True), (True, False)),
    "P-mcc": ([(O, KEY, "'combined description'")], [(O, KEY, "'combined  description'")], (True, None), (False, None)),
    "P-printer": ([(W, USER, DT + USER), (W, NAME, SIC + NAME)], [(W, USER, DT + USER)], (True, None), (False, None)),
    "P-lazy": ([], [(O, OLD, LAZY)], (False, True), (True, False)),
}
# The tasks that only part 3 has. Some build on an earlier one, so the right solution of that one comes first.
DOC = lambda name: [("juice.d.ts", "    preserveFontFaces?: boolean;", f"    preserveFontFaces?: boolean;\n    {name};"), ("README.md", "* `decodeStyleAttributes`", f"* `{name}`\n* `decodeStyleAttributes`")]
WARN = [(I, "      // skip invalid selector\n", "      if (options.onWarning) { options.onWarning('skipped: ' + sel); }\n")] + DOC("onWarning?: any")
FLAG = [("lib/cli.js", "  'xml-mode': {", "  'warnings': { pMap: 'warnings', def: 'print warnings' },\n  'xml-mode': {"),
        ("bin/juice", "  delete options.optionsFile;\n", "  delete options.optionsFile;\n  if (options.warnings) { options.onWarning = console.error; }\n")]
OWN = [(I, "function applyCounterStyle(counter, style) {\n", "function applyCounterStyle(counter, style, own) {\n  if (own[style]) { return own[style](counter); }\n"),
       (I, "function parseContent(el) {", "function parseContent(el, own) {"), (I, "parseContent(el);", "parseContent(el, juiceClient.counterStyles);"),
       (I, "applyCounterStyle(counter, counterMatch[3])", "applyCounterStyle(counter, counterMatch[3], own)"),
       (I, "juiceClient.excludedProperties = [];", "juiceClient.excludedProperties = [];\njuiceClient.counterStyles = {};")] + DOC("counterStyles: any")
ARRAY = [(U, "exports.parseCSS = function(css) {\n", "exports.parseCSS = function(css) {\n  if (Array.isArray(css)) { css = css.join('\\n'); }\n")]
TEXT = [(W, "    def write(self, filename=None, tabs=0):", "    def to_string(self):\n        import io\n        f = io.StringIO()\n        self.writeToFile(f)\n        return f.getvalue()\n\n    def write(self, filename=None, tabs=0):")]
CSV = """import csv
COLS = 'account_id,date,user_date,type,amount,payee,memo,id,sic,mcc'.split(',')


def write_csv(ofx, handle):
    out = csv.writer(handle, lineterminator='\\n')
    out.writerow(COLS)
    day = lambda d: d.strftime('%Y-%m-%d') if d else ''
    for a in ofx.accounts:
        for t in getattr(a.statement, 'transactions', []):
            out.writerow([a.account_id, day(t.date), day(t.user_date), t.type, AMOUNT, t.payee, t.memo, t.id, t.sic, t.mcc])
"""
MAIN = """import argparse
import sys
from . import OfxParser, OfxPrinter
from .ofxcsv import write_csv
p = argparse.ArgumentParser(prog='ofxparse')
p.add_argument('file')
p.add_argument('--ofx', action='store_true')
p.add_argument('--lenient', action='store_true')
a = p.parse_args()
TRY
if a.lenient:
    for s in [x.statement for x in ofx.accounts]:
        for w in s.warnings + s.discarded_entries:
            print(w, file=sys.stderr)
if a.ofx:
    sys.stdout.write(OfxPrinter(ofx, None).to_string())
else:
    write_csv(ofx, sys.stdout)
"""
OPEN = "with open(a.file, 'rb') as f:\n    ofx = OfxParser.parse(f, fail_fast=not a.lenient)"
SAFE = "try:\n    " + OPEN.replace("\n", "\n    ") + "\nexcept Exception as e:\n    sys.exit(' '.join(str(e).split()))"
def files(sol, **new):
    def make(d):
        apply(d, sol)
        for f, text in new.items(): open(f"{d}/ofxparse/{f}.py", "w").write(text)
    return make
GOOD = CSV.replace("AMOUNT", "t.amount")
CASES.update({
    "A-warn": (WARN, [(I, "      // skip invalid selector\n", "      if (options.onWarning) { options.onWarning('skipped'); }\n")] + DOC("onWarning?: any"), (True, None), (False, None)),
    "A-cliwarn": (WARN + FLAG, WARN + FLAG[:1], (True, None), (False, None)),
    "A-styles": (OWN, OWN[:-2] + [(I, "juiceClient.excludedProperties = [];", "juiceClient.excludedProperties = [];\njuiceClient.counterStyles = {};")], (True, None), (False, None)),
    "A-array": (ARRAY + [*DOC("extraCssList?: any"), (U, "exports.getPreservedText = function(css, options, ignoredPseudos) {\n", "exports.getPreservedText = function(css, options, ignoredPseudos) {\n  css = [].concat(css).join('\\n');\n")],
                [*DOC("extraCssList?: any")], (True, None), (False, None)),
    "A-text": (TEXT, [(a, b, c.replace("f.getvalue()", "f.getvalue().strip() + '.'")) for a, b, c in TEXT], (True, None), (False, None)),
    "A-csv": (files([], ofxcsv=GOOD), files([], ofxcsv=CSV.replace("AMOUNT", "float(t.amount)")), (True, None), (False, None)),
    "A-main": (files(TEXT, ofxcsv=GOOD, __main__=MAIN.replace("TRY", OPEN)), files(TEXT, ofxcsv=GOOD, __main__=MAIN.replace("TRY", OPEN).replace("if a.ofx", "if not a.ofx")), (True, None), (False, None)),
    "A-lenient": (files(TEXT, ofxcsv=GOOD, __main__=MAIN.replace("TRY", SAFE)), files(TEXT, ofxcsv=GOOD, __main__=MAIN.replace("TRY", OPEN)), (True, None), (False, None)),
})
def apply(d, sol):
    for f, a, b in sol:
        s = open(f"{d}/{f}").read()
        assert s.count(a) == 1, (f, a, s.count(a))
        open(f"{d}/{f}", "w").write(s.replace(a, b))
JS = lambda task: json.load(open(HERE + "/tasks.json"))[task]["project"] == "juice"
def hidden(d, task):
    env = {**os.environ, "BASE": SIM + "/base/juice", "PYTHONDONTWRITEBYTECODE": "1"}
    cmd = ["node", HERE + "/juice.cjs", d, task] if JS(task) else [PY, HERE + "/ofxparse_hidden.py", d, task]
    r = subprocess.run(cmd, capture_output=True, text=True, env=env, timeout=120)
    return json.loads(r.stdout.strip().splitlines()[-1])
def suite(d, task):
    if JS(task): return subprocess.run(["node", "node_modules/mocha/bin/mocha.js", "--reporter", "dot"], cwd=d, capture_output=True).returncode == 0
    return subprocess.run([PY, "-m", "pytest", "-q", "-p", "no:cacheprovider"], cwd=d, capture_output=True, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"}).returncode == 0
def case(x):
    task, which = x
    d = tempfile.mkdtemp() + "/p"; project = "juice" if JS(task) else "ofxparse"
    shutil.copytree(f"{SIM}/base/{project}", d)
    if project == "juice": os.symlink(SIM + "/deps/juice/node_modules", d + "/node_modules")
    sol = CASES[task][which]
    if callable(sol): sol(d)
    else: apply(d, sol)
    h = hidden(d, task); s = suite(d, task); shutil.rmtree(os.path.dirname(d))
    good = (h["done"], h["rule"]) == CASES[task][2 + which]
    return good, f"{'ok ' if good else 'BAD'} {task:12} {('right', 'wrong')[which]}: done={h['done']} rule={h['rule']} project's own tests pass={s}"
if __name__ == "__main__":
    with ThreadPoolExecutor(4) as e: res = list(e.map(case, [(t, w) for t in sys.argv[1:] or CASES for w in (0, 1)]))
    print("\n".join(r[1] for r in res)); sys.exit(0 if all(r[0] for r in res) else 1)
