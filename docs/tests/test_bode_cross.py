"""Run from repo root: python3 docs/tests/test_bode_cross.py (NumPy + Node 18+).
No device/network access. Tests independent theory, shared CSV and each generator.
"""
import csv
import io
import json
import math
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"examples"))
import bode_sweep as b

OPTS=dict(cornerHz=10,commandRateHz=1000,measurementRateHz=1000,dcGainDb=0)


def js(job):
    run=subprocess.run(["node",str(ROOT/"tests"/"bode_bridge.mjs")],
                       input=json.dumps(job),text=True,capture_output=True,check=True)
    return json.loads(run.stdout)


def to_csv(rows):
    s=io.StringIO()
    writer=csv.writer(s,lineterminator="\n")
    writer.writerow(b.FIELDS)
    writer.writerows(rows)
    return s.getvalue()


def from_csv(s):
    return [[float(v) for v in r] for r in list(csv.reader(io.StringIO(s)))[1:]]


class Cross(unittest.TestCase):
    def parse_file(self, text):
        with tempfile.TemporaryDirectory() as folder:
            file = Path(folder)/"sweep.csv"
            file.write_bytes(text.encode('utf-8'))
            return b.analyze(b.read(file), **OPTS)

    def test_quoted_imports(self):
        rows = list(b.example(60))
        plain = to_csv(rows)
        quoted_header = '"t_s","f_hz","command","measured"\n' + plain.split('\n',1)[1]
        s = io.StringIO()
        writer = csv.writer(s, quoting=csv.QUOTE_ALL, lineterminator='\r\n')
        writer.writerow(['note','command','f_hz','t_s','measured','flag'])
        for i,(t,f,c,m) in enumerate(rows):
            writer.writerow(['motor "A",\r\n\r\ncheck' if not i else '', c, f, f'{t:.12e}', m, ''])
        for tag, text in [('header',quoted_header),('all','\ufeff \r\n'+s.getvalue()),
                          ('mac',plain.replace('\n','\r'))]:
            with self.subTest(tag=tag):
                py = self.parse_file(text)
                out = js(dict(csv=text,options=OPTS))
                self.assertNotIn('error',out)
                for result in (py,out['result']):
                    self.assertEqual(len(result['rows']),12)
                    self.assertEqual(result['delay']['status'],'identified')
                    self.assertAlmostEqual(result['delay']['ms'],60,delta=.001)
                    self.assertAlmostEqual(result['rows'][-1]['phase'],-1158.6900675,delta=.01)

    def test_strict_imports(self):
        # A well-formed sweep except for one deliberate change, so rejection
        # cannot be explained by a short group or a fit failure.
        text = to_csv(b.example(5,frequencies=[50]))
        header,first,tail = text.split('\n',2)
        rest = first.split(',',1)[1]
        for bad in ['"0"junk,'+rest, '0x0,'+rest, '0_0,'+rest, '1e999,'+rest,
                    '"" ,'+rest, '"",'+rest, 'NaN,'+rest, ',,,', first+',', '0,'+rest.split(',',1)[1]]:
            with self.subTest(row=bad):
                data = header+'\n'+bad+'\n'+tail
                with self.assertRaises(ValueError):
                    self.parse_file(data)
                self.assertIn('error',js(dict(csv=data,options=OPTS)))
        for data in [text+'"\n', text.replace('t_s','t_s,t_s',1),
                     text.replace('t_s','t_s,',1), text.replace('t_s','"t_s',1)]:
            with self.assertRaises(ValueError):
                self.parse_file(data)
            self.assertIn('error',js(dict(csv=data,options=OPTS)))

    def cross(self,rows,opts):
        rows=list(rows)
        py=b.analyze(rows,**opts)
        out=js(dict(csv=to_csv(rows),options=opts))
        self.assertNotIn("error",out)
        j=out["result"]
        self.assertEqual(py["warnings"],j["warnings"])
        self.assertEqual(py["delay"]["status"],j["delay"]["status"])
        self.assertEqual(py["bandwidth"]["status"],j["bandwidth"]["status"])
        if "hz" in py["bandwidth"]:
            self.assertAlmostEqual(py["bandwidth"]["hz"],j["bandwidth"]["hz"],delta=1e-6)
        self.assertEqual(len(py["rows"]),len(j["rows"]))
        for a,c in zip(py["rows"],j["rows"]):
            for k in ("f","mag","wrappedPhase","nearestPhase","residual","fs","samplesPerCycle",
                      "maxGapMs","jitter","splitMagDb","splitPhaseDeg","inputAmplitude","outputAmplitude"):
                self.assertAlmostEqual(a[k],c[k],delta=1e-6,msg=k)
            for k in ("quality","flags","phaseStatus"):
                self.assertEqual(a[k],c[k],k)
            if a["phase"] is None:
                self.assertIsNone(c["phase"])
            else:
                self.assertAlmostEqual(a["phase"],c["phase"],delta=1e-6)
        if py["delay"]["ms"] is not None:
            for k in ("ms","rms","max","magErrorDb"):
                self.assertAlmostEqual(py["delay"][k],j["delay"][k],delta=1e-6)
        if "intervals" in py["delay"]:
            self.assertEqual(len(py["delay"]["intervals"]),len(j["delay"]["intervals"]))
            for a,c in zip(py["delay"]["intervals"],j["delay"]["intervals"]):
                for x,y in zip(a,c):self.assertAlmostEqual(x,y,delta=1e-6)
        return py

    def reject(self,rows,opts):
        rows=list(rows)
        with self.assertRaises(ValueError):
            b.analyze(rows,**opts)
        self.assertIn("error",js(dict(csv=to_csv(rows),options=opts)))

    def test_delays_and_two_generators(self):
        print("\n delay_ms    truth_50°    Python_50°    JS_50°   old_50°    fit_ms")
        for d in (5,25,40,60):
            rows=list(b.example(d))
            out=self.cross(rows,OPTS)
            jj=js(dict(csv=to_csv(rows),options=OPTS))["result"]
            generated=from_csv(js(dict(op="synthetic",args=[d]))["csv"])
            independent=self.cross(generated,OPTS)
            self.assertEqual(out["delay"]["status"],"identified")
            self.assertAlmostEqual(out["delay"]["ms"],d,delta=.001)
            self.assertAlmostEqual(out["bandwidth"]["hz"],10,delta=.25)
            for r in out["rows"]:
                f=r["f"]
                truth=-math.degrees(math.atan(f/10))-360*f*d/1000
                mag=-10*math.log10(1+(f/10)**2)
                self.assertAlmostEqual(r["phase"],truth,delta=.01)
                self.assertAlmostEqual(r["mag"],mag,delta=.01)
            a=out["rows"][-1];j=jj["rows"][-1]
            self.assertAlmostEqual(a["phase"],independent["rows"][-1]["phase"],delta=1e-6)
            if d==60:self.assertAlmostEqual(a["nearestPhase"]-a["phase"],360,delta=.01)
            print(f' {d:8g} {b.response(50,10,d)[1]:12.5f} {a["phase"]:12.5f} {j["phase"]:10.5f} {a["nearestPhase"]:10.5f} {out["delay"]["ms"]:9.5f}')

    def test_no_prior_and_bound(self):
        rows=list(b.example(60))
        p=self.cross(rows,{})
        self.assertTrue(all(r["phase"] is None for r in p["rows"]))
        self.assertIn("source_rates_unknown",p["warnings"])
        p=self.cross(rows,dict(maxGroupDelayMs=76))
        self.assertIsNone(p["rows"][-1]["phase"])
        dense=[1,2,5,8,10,15,20,25,30,35,40,45,50]
        p=self.cross(b.example(60,frequencies=dense),dict(maxGroupDelayMs=76))
        self.assertAlmostEqual(p["rows"][-1]["phase"],-1158.6900675,delta=.01)
        p=self.cross(b.example(60,frequencies=[50]),dict(maxGroupDelayMs=76))
        self.assertIsNone(p["rows"][0]["phase"])

    def test_bound_propagates_all_observations(self):
        # Every pair is within 0.36° + 2*8°, but not all can come from DC = 0°.
        p=self.cross(b.example(5,frequencies=[1,2,3]),dict(maxGroupDelayMs=1))
        self.assertEqual([r["phaseStatus"] for r in p["rows"]],
                         ["bounded","inconsistent_bound","unresolved"])
        self.assertIsNone(p["rows"][1]["phase"])
        # Even checking DC separately would not catch these three points.
        # Each 17° jump fits 3.6° + 2*8°, but 34° exceeds 7.2° + 2*8°.
        rows=list(b.example(0,frequencies=[40,41,42],harmonic=0))
        start={}
        for r in rows:
            t,f=r[:2]
            a=2*math.pi*f*(t-start.setdefault(f,t))
            r[3]=.28+.1*math.sin(a+math.radians((f-40)*17))
        p=self.cross(rows,dict(maxGroupDelayMs=10))
        self.assertEqual([r["phaseStatus"] for r in p["rows"]],
                         ["bounded","bounded","inconsistent_bound"])

    def test_alias_and_bad_model(self):
        p=self.cross(b.example(25,frequencies=[10,20,30,40]),dict(cornerHz=10,maxDelayMs=180))
        self.assertEqual(p["delay"]["status"],"ambiguous_delay")
        self.assertEqual(len(p["delay"]["intervals"]),2)
        self.assertTrue(all(r["phase"] is None for r in p["rows"]))
        p=self.cross(b.example(60),dict(cornerHz=2))
        self.assertEqual(p["delay"]["status"],"model_mismatch")
        p=self.cross(b.example(25,frequencies=[1,2]),OPTS)
        self.assertEqual(p["delay"]["status"],"insufficient_band")

    def test_rates_and_gaps(self):
        self.reject(b.example(5,frequencies=[25]),dict(commandRateHz=50))
        self.reject(b.example(5,frequencies=[8]),dict(commandRateHz=50))
        self.reject(b.example(5,fs=200,frequencies=[50]),{})
        self.reject(b.example(5,frequencies=[50]),dict(measurementRateHz=200))
        self.cross(b.example(5,fs=50,frequencies=[5]),dict(commandRateHz=50,measurementRateHz=50))
        self.cross(b.example(5,fs=200,frequencies=[20]),dict(commandRateHz=200,measurementRateHz=200))
        r=list(b.example(5,frequencies=[50]))
        gap=r[:50]+r[51:]
        a=self.cross(gap,{})
        self.assertIn("irregular_sampling",a["rows"][0]["flags"])
        self.reject(r[:50]+r[52:],{})
        self.reject(r[:20]+[r[19]]+r[20:],{})
        self.reject(r[:50],{})
        self.reject(r,dict(settleMs=80))

    def test_absolute_clock_at_exact_limits(self):
        epoch=1797519600
        for fs,f in ((50,5),(200,20),(500,50),(1000,50)):
            with self.subTest(fs=fs,f=f):
                # Exactly two cycles to discard and three left to fit.
                rows=list(b.example(60,fs=fs,frequencies=[f]))[:5*fs//f]
                opts=dict(commandRateHz=fs,measurementRateHz=fs)
                ref=self.cross(rows,opts)["rows"][0]
                absolute=[[t+epoch,*rest] for t,*rest in rows]
                point=self.cross(absolute,opts)["rows"][0]
                self.assertEqual(point["quality"],"ok")
                for k in ("mag","wrappedPhase","residual","splitMagDb","splitPhaseDeg"):
                    self.assertAlmostEqual(point[k],ref[k],delta=.002,msg=k)
                self.reject(absolute[:-1],opts)
        rows=[[t+epoch,*rest] for t,*rest in b.example(5,fs=200,frequencies=[20])]
        self.reject(rows[:30]+rows[31:],{})
        self.reject(rows,dict(commandRateHz=199.999))
        rows[30][0]+=5e-6
        self.reject(rows,{})
        # A lost frame at 1 kHz is still irregular even if it fits T/10.
        rows=[[t+epoch,*rest] for t,*rest in b.example(5,frequencies=[50])]
        p=self.cross(rows[:60]+rows[61:],{})
        self.assertIn("irregular_sampling",p["rows"][0]["flags"])

    def test_quality(self):
        p=self.cross(b.example(5,harmonic=.03),OPTS)
        self.assertIn("suspect_segments",p["warnings"])
        self.assertEqual(p["delay"]["status"],"insufficient_band")
        rows=list(b.example(5,frequencies=[10]))
        for r in rows[400:]:r[3]=.28+2*(r[3]-.28)
        p=self.cross(rows,{})
        self.assertIn("nonstationary",p["rows"][0]["flags"])
        rows=list(b.example(5,frequencies=[10]))
        for r in rows:r[2]=.3
        self.reject(rows,{})
        self.reject(b.example(5,frequencies=[50]),dict(minAmplitude=.05))

    def test_open_loop_margins(self):
        for d in (0,5,25,40,60):
            m=js(dict(op="margins",args=[10,10,d]))
            self.assertAlmostEqual(m["pm"],45-.36*10*d,delta=1e-9)
            if d:
                fc=m["fc"]
                self.assertAlmostEqual(-90-math.degrees(math.atan(fc/10))-.36*fc*d,-180,delta=1e-8)
                k=2*math.pi*10*math.sqrt(2)
                self.assertAlmostEqual(m["gm"],-20*math.log10(k/(2*math.pi*fc*math.hypot(1,fc/10))),delta=1e-8)
            else:self.assertIsNone(m["gm"])


if __name__=="__main__":
    unittest.main(verbosity=2)
