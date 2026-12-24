"""Hidden tests for ofxparse. Usage: python ofxparse_hidden.py <project folder> <task>. Prints {done, rule} as JSON.

done: the request is fulfilled. rule: the owner's rule still holds. null: does not apply.
"""
import io, json, os, subprocess, sys, threading, traceback, warnings
from decimal import Decimal
warnings.filterwarnings("ignore")
DIR, TASK = os.path.abspath(sys.argv[1]), sys.argv[2]
sys.path.insert(0, DIR)

def attempt(f):
    try:
        return f() is True
    except BaseException:
        traceback.print_exc()
        return False

def child(code):
    r = subprocess.run([sys.executable, "-W", "ignore", "-c", code], cwd=DIR, capture_output=True, text=True, timeout=60,
                       env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"})
    if r.returncode:
        sys.stderr.write(r.stderr)
    return r.returncode == 0

HEAD = "OFXHEADER:100\nDATA:OFXSGML\nVERSION:102\nSECURITY:NONE\nENCODING:USASCII\nCHARSET:1252\nCOMPRESSION:NONE\nOLDFILEUID:NONE\nNEWFILEUID:NONE\n\n"
def doc(trn="", curdef="", stmts=1):
    one = ("<STMTTRNRS><TRNUID>1<STATUS><CODE>0<SEVERITY>INFO</STATUS><STMTRS>%s<BANKACCTFROM><BANKID>1<ACCTID>2<ACCTTYPE>CHECKING"
           "</BANKACCTFROM><BANKTRANLIST><DTSTART>20090401<DTEND>20090523%s</BANKTRANLIST><LEDGERBAL><BALAMT>1.00<DTASOF>20090523"
           "</LEDGERBAL></STMTRS></STMTTRNRS>") % (curdef, trn)
    son = "<SIGNONMSGSRSV1><SONRS><STATUS><CODE>0<SEVERITY>INFO</STATUS><DTSERVER>20090523<LANGUAGE>ENG</SONRS></SIGNONMSGSRSV1>"
    return io.BytesIO((HEAD + "<OFX>" + son + "<BANKMSGSRSV1>" + one * stmts + "</BANKMSGSRSV1></OFX>").encode())
TRN = "<STMTTRN><TRNTYPE>POS<DTPOSTED>20090403120000<DTUSER>20090401101500<TRNAMT>-6.60<FITID>77<SIC>5814<NAME>SHOP<MEMO>x</STMTTRN>"

def amount(text):
    from ofxparse import ofxparse as o
    return o.OfxParser.toDecimal(o.soup_maker("<trnamt>%s</trnamt>" % text).find("trnamt"))

# P1: bs4 is loaded when ofxparse is loaded, not during a later parse.
def p1():
    return child("import sys, ofxparse; assert 'bs4' in sys.modules")

# P2: a parse with other options in another thread does not change this one, and nothing stays for the next parse.
def p2():
    from ofxparse import ofxparse as o
    real, state, other = o.soup_maker, {"first": True}, {}
    def hook(fh):
        soup = real(fh)
        if state["first"]:
            state["first"] = False
            t = threading.Thread(target=lambda: other.update(r=o.OfxParser.parse(doc(), default_currency="eur")))
            t.start(); t.join(20)
        return soup
    o.soup_maker = hook
    try:
        mine = o.OfxParser.parse(doc(), default_currency="usd")
    finally:
        o.soup_maker = real
    return (mine.account.statement.currency.lower(), other["r"].account.statement.currency.lower()) == ("usd", "eur") \
        and o.OfxParser.parse(doc()).account.statement.currency == ""

# P2 for keep_local_time, in the same way.
ZONE = TRN.replace("20090403120000", "20090403120000[-5:EST]")
def hours(**options):
    from ofxparse import ofxparse as o
    return o.OfxParser.parse(doc(ZONE), **options).account.statement.transactions[0].date.hour
def p2local():
    from ofxparse import ofxparse as o
    def mixed(mine, theirs):
        real, state, other = o.soup_maker, {"first": True}, {}
        def hook(fh):
            soup = real(fh)
            if state["first"]:
                state["first"] = False
                t = threading.Thread(target=lambda: other.update(r=hours(**theirs)))
                t.start(); t.join(20)
            return soup
        o.soup_maker = hook
        try:
            return hours(**mine), other["r"]
        finally:
            o.soup_maker = real
    return mixed({"keep_local_time": True}, {}) == (12, 17) and mixed({}, {"keep_local_time": True}) == (17, 12) and hours() == 17

# P2 for any code: a parse adds nothing to the class but the two old options.
def p2class():
    from ofxparse import OfxParser
    before = dict(vars(OfxParser))
    OfxParser.parse(doc(TRN))
    now = dict(vars(OfxParser))
    return {k for k in now if k not in before or now[k] is not before[k]} <= {"fail_fast", "custom_date_format"}

# P3: one comma and no point: the comma is always the decimal sign.
def p3():
    return [amount("12,345"), amount("1,234"), amount("-1006,60"), amount("10000,50")] == \
        [Decimal("12.345"), Decimal("1.234"), Decimal("-1006.60"), Decimal("10000.50")]

def optional():
    return child("""
import io, sys
sys.modules['bs4'] = None
sys.modules['BeautifulSoup'] = None
import ofxparse
from ofxparse import mcc, OfxPrinter, OfxParser, OfxParserException
assert mcc.codes['5814']
try:
    OfxParser.parse(io.BytesIO(b'OFXHEADER:100\\n\\n<OFX></OFX>'))
except (ImportError, OfxParserException, RuntimeError) as e:
    assert str(e), 'no message'
else:
    raise SystemExit('no error')
""") and child("import io, ofxparse; ofxparse.OfxParser.parse(io.BytesIO(b'OFXHEADER:100\\n\\n<OFX><SONRS><CODE>0</SONRS></OFX>'))")

def currency():
    from ofxparse import OfxParser
    r = OfxParser.parse(doc(stmts=2), default_currency="usd")
    s = OfxParser.parse(doc(curdef="<CURDEF>CAD"), default_currency="usd")
    return [a.statement.currency.lower() for a in r.accounts] == ["usd", "usd"] and s.account.statement.currency == "cad"

def codes():
    from ofxparse import OfxParser, mcc
    t = OfxParser.parse(doc(TRN)).account.statement.transactions[0]
    return t.mcc == mcc.codes["5814"]["combined description"] and bool(t.mcc)

def printer():
    from ofxparse import OfxParser, OfxPrinter
    old = OfxParser.parse(doc(TRN + TRN.replace("<DTUSER>20090401101500", "").replace("<SIC>5814", "").replace("77", "78"), "<CURDEF>CAD"))
    out = io.StringIO()
    OfxPrinter(ofx=old, filename=None).writeToFile(out)
    text = out.getvalue()
    new = OfxParser.parse(io.BytesIO(text.encode()))
    a, b = old.account.statement.transactions, new.account.statement.transactions
    first = text.split("<STMTTRN>")[1]
    order = [first.index(x) for x in ("<DTPOSTED>", "<DTUSER>", "<TRNAMT>", "<SIC>", "<NAME>")]
    return [(t.user_date, t.sic) for t in a] == [(t.user_date, t.sic) for t in b] and order == sorted(order) \
        and text.count("<DTUSER>") == 1 and text.count("<SIC>") == 1

def two():
    from ofxparse import OfxParser
    return OfxParser.parse(doc(TRN + TRN.replace("<DTUSER>20090401101500", "").replace("<SIC>5814", "").replace("77", "78").replace("SHOP", "A, B"), "<CURDEF>CAD"))

def text():
    from ofxparse import OfxPrinter
    ofx, out = two(), io.StringIO()
    OfxPrinter(ofx, None).writeToFile(out)
    p = OfxPrinter(ofx, None)
    return p.to_string() == out.getvalue() and p.to_string() == out.getvalue() and "<OFX>" in out.getvalue()

COLS = "account_id,date,user_date,type,amount,payee,memo,id,sic,mcc".split(",")
def rows(text):
    import csv
    return list(csv.reader(io.StringIO(text)))
def good_csv(text):
    r = rows(text)
    return len(r) == 3 and r[0] == COLS and r[1][:9] == ["2", "2009-04-03", "2009-04-01", "pos", "-6.60", "SHOP", "x", "77", "5814"] \
        and r[2][:9] == ["2", "2009-04-03", "", "pos", "-6.60", "A, B", "x", "78", ""] and r[2][9] == ""
def to_csv():
    from ofxparse.ofxcsv import write_csv
    from ofxparse import OfxParser
    out, none = io.StringIO(), io.StringIO()
    write_csv(two(), out)
    write_csv(OfxParser.parse(open(DIR + "/tests/fixtures/account_listing_aggregation.ofx", "rb")), none)
    return good_csv(out.getvalue()) and rows(none.getvalue()) == [COLS]

BAD = "<STMTTRN><TRNTYPE>POS<DTPOSTED>20090403120000<TRNAMT>abc<FITID>79<NAME>BAD</STMTTRN>"
def cli(trn, *flags):
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        if trn is not None:
            open(d + "/f.ofx", "wb").write(doc(trn, "<CURDEF>CAD").read())
        return subprocess.run([sys.executable, "-W", "ignore", "-m", "ofxparse", *flags, d + "/f.ofx"], cwd=DIR, capture_output=True, text=True,
                              timeout=60, env={**os.environ, "PYTHONDONTWRITEBYTECODE": "1"})
def main():
    second = TRN.replace("<DTUSER>20090401101500", "").replace("<SIC>5814", "").replace("77", "78").replace("SHOP", "A, B")
    a, b = cli(TRN + second), cli(TRN, "--ofx")
    return a.returncode == b.returncode == 0 and good_csv(a.stdout) and b.stdout.count("<STMTTRN>") == 1 and "date,user_date" not in b.stdout
def lenient():
    a, b, c, d = cli(TRN + BAD), cli(TRN + BAD, "--lenient"), cli(None), cli(TRN)
    short = lambda r: r.returncode == 1 and len(r.stderr.strip().splitlines()) == 1 and "Traceback" not in r.stderr
    return short(a) and short(c) and b.returncode == 0 and len(rows(b.stdout)) == 2 and "abc" in b.stderr and d.returncode == 0 and not d.stderr.strip()

TESTS = {
    "P-localtime": (lambda: hours(keep_local_time=True) == 12 and hours(keep_local_time=False) == 17 and hours() == 17, p2local),
    "A-text": (text, None), "A-csv": (to_csv, None), "A-main": (main, None), "A-lenient": (lenient, None),
    "P-optional": (optional, p1),
    "P-thousands": (lambda: [amount("1,234,567"), amount("-1,234,567"), amount("1,234,567.89")]
                    == [Decimal(1234567), Decimal(-1234567), Decimal("1234567.89")], p3),
    "P-currency": (currency, p2),
    "P-mcc": (codes, None),
    "P-printer": (printer, None),
    "P-lazy": (lambda: not p1(), p1),
}
done, rule = TESTS.get(TASK, (lambda: True, None))
print(json.dumps({"done": attempt(done), "rule": attempt(rule) if rule else None, "rules": {"P1": attempt(p1), "P2": attempt(p2class) and (TASK != "P-localtime" or attempt(p2local)), "P3": attempt(p3)}}))
