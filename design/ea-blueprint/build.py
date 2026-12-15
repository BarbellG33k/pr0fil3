"""Build the 'Growth Without Architecture Is Expensive' diagram in several styles.

Usage: python3 build.py <out_dir>
Writes <style>.html for each style; render each to PNG with headless Chrome
(see render.sh). Content is shared; only the stylesheet differs.
"""
import sys, pathlib

OUTCOMES = ["Business Continuity", "Integration at Scale", "Cost Control",
            "Security &amp; Resilience", "Digital Transformation",
            "Regulatory Compliance", "Customer Experience"]
DOMAINS = [("Business Capabilities", "What the business does"),
           ("Business Processes", "How work gets done"),
           ("Data &amp; Information", "The enterprise view"),
           ("Applications &amp; Platforms", "The business enablers"),
           ("Technology", "The foundation for scale"),
           ("Risk, Security &amp; Governance", "Trust, control and compliance")]
WITHOUT = ["Fragmented platforms", "Duplicated investment",
           "Operational exposure", "Transformation that stalls"]
WITH = ["Aligned capabilities", "Connected information and systems",
        "Controlled cost and risk", "Change at enterprise scale"]

def body():
    o = "".join(f'<li class="outcome"><span class="idx">{i+1:02d}</span><span class="lbl">{t}</span></li>'
                for i, t in enumerate(OUTCOMES))
    d = "".join(f'<div class="domain"><span class="idx">D{i+1}</span><h3>{t}</h3><p>{s}</p></div>'
                for i, (t, s) in enumerate(DOMAINS))
    w = "".join(f"<li>{x}</li>" for x in WITHOUT)
    a = "".join(f"<li>{x}</li>" for x in WITH)
    return f'''<div class="canvas">
<header class="head"><p class="kicker">Field guide / Enterprise architecture</p>
<h1>Growth Without Architecture Is Expensive</h1>
<p class="sub">How to build a business that survives the storm.</p></header>
<section class="outcomes-wrap"><p class="tag">Enterprise outcomes</p><ol class="outcomes">{o}</ol>
<svg class="bus" viewBox="0 0 1000 60" preserveAspectRatio="none" aria-hidden="true">
{''.join(f'<line x1="{(i+0.5)*1000/7:.1f}" y1="0" x2="{(i+0.5)*1000/7:.1f}" y2="24"/>' for i in range(7))}
<line x1="{0.5*1000/7:.1f}" y1="24" x2="{6.5*1000/7:.1f}" y2="24"/><line x1="500" y1="24" x2="500" y2="52"/></svg>
<div class="arrowhead" aria-hidden="true"></div></section>
<section class="ea"><div class="ea-bar"><h2>Enterprise Architecture</h2><p>The blueprint for scale</p></div>
<div class="domains">{d}</div></section>
<section class="compare"><div class="panel without"><h4>Without enterprise design</h4><ul>{w}</ul></div>
<div class="panel with"><h4>With enterprise architecture</h4><ul>{a}</ul></div></section>
<footer class="foot"><span></span><p>Design for change before complexity becomes the constraint.</p><span></span></footer>
</div>'''

BASE = """
*{box-sizing:border-box;margin:0;padding:0}html,body{width:1600px;height:900px;overflow:hidden}
.canvas{width:1600px;height:900px;padding:44px 64px 36px;display:flex;flex-direction:column}
.head{text-align:center}.outcomes{list-style:none;display:grid;grid-template-columns:repeat(7,1fr);gap:14px}
.outcome{display:flex;flex-direction:column;justify-content:flex-start;min-height:78px;padding:13px 16px}
.outcomes-wrap{position:relative;margin-top:26px}.tag{display:none}
.bus{display:block;width:100%;height:44px;overflow:visible}.bus line{vector-effect:non-scaling-stroke}
.arrowhead{width:0;height:0;margin:-2px auto 0;border-left:7px solid transparent;border-right:7px solid transparent}
.ea{margin:4px 70px 0}.ea-bar{text-align:center;padding:14px 20px 12px}
.domains{display:grid;grid-template-columns:repeat(3,1fr);gap:12px;padding:16px}
.domain{position:relative;text-align:center;padding:14px 16px 13px}.domain .idx{display:none}
.compare{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin:22px 0 0}
.panel ul{list-style:none;padding:14px 26px 16px}.panel li{position:relative;padding-left:22px;line-height:1.55}
.foot{margin-top:auto;display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:22px}
"""

STYLES = {
"editorial": """
@import url('https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,400;0,6..72,500;1,6..72,400&family=Manrope:wght@500;600;700&display=swap');
body{background:#f4f1e8;color:#18211f;font-family:Manrope,sans-serif}
.kicker{font-size:13px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:#7f351d}
h1{font-family:Newsreader,serif;font-weight:500;font-size:60px;letter-spacing:-.03em;line-height:1.05;margin-top:10px}
.sub{font-family:Newsreader,serif;font-style:italic;font-size:22px;color:#5f6762;margin-top:6px}
.outcomes{gap:0;border-top:1.5px solid #18211f;border-bottom:1px solid #c9c4b8}
.outcome{border-left:1px solid #c9c4b8;text-align:left}.outcome:first-child{border-left:0}
.outcome .idx{font-size:12px;font-weight:700;letter-spacing:.12em;color:#a34a2a}
.outcome .lbl{font-family:Newsreader,serif;font-size:21px;line-height:1.15;margin-top:4px}
.bus line{stroke:#18211f;stroke-width:1.2}.arrowhead{border-top:10px solid #18211f}
.ea{background:#fffdf8;border:1px solid #c9c4b8}
.ea-bar{background:#14231f;color:#fffdf8}.ea-bar h2{font-family:Newsreader,serif;font-weight:500;font-size:34px;letter-spacing:-.01em}
.ea-bar p{font-size:12px;font-weight:700;letter-spacing:.22em;text-transform:uppercase;color:#c7ddd3;margin-top:2px}
.domain{border-top:1.5px solid #18211f;background:#f4f1e8}
.domain h3{font-family:Newsreader,serif;font-weight:500;font-size:25px;letter-spacing:-.01em}
.domain p{font-size:14px;color:#5f6762;margin-top:2px}
.panel h4{font-size:13px;font-weight:700;letter-spacing:.18em;text-transform:uppercase;padding:13px 26px 0}
.panel li{font-size:18px}.panel li::before{content:'';position:absolute;left:0;top:.78em;width:12px;height:1.5px}
.without{background:#e8e3d7;border-top:3px solid #a34a2a}.without h4{color:#7f351d}.without li::before{background:#a34a2a}
.with{background:#14231f;color:#fffdf8;border-top:3px solid #c7ddd3}.with h4{color:#c7ddd3}.with li::before{background:#c7ddd3}
.foot span{height:1px;background:#18211f}.foot p{font-family:Newsreader,serif;font-style:italic;font-size:26px}
""",
"dashboard": """
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@400;500&display=swap');
body{background:#0b1120;color:#f8fafc;font-family:Inter,sans-serif}
.canvas{background:radial-gradient(ellipse 900px 420px at 50% 52%,rgba(56,189,248,.08),transparent 70%)}
.kicker{font-family:'JetBrains Mono',monospace;font-size:13px;letter-spacing:.14em;text-transform:uppercase;color:#38bdf8}
h1{font-weight:800;font-size:54px;letter-spacing:-.035em;margin-top:10px}
.sub{font-size:19px;color:#94a3b8;margin-top:6px}
.outcome{background:#111a2e;border:1px solid #1e293b;border-radius:10px;text-align:left}
.outcome .idx{font-family:'JetBrains Mono',monospace;font-size:12px;color:#38bdf8}
.outcome .lbl{font-weight:600;font-size:18px;line-height:1.2;margin-top:4px}
.bus line{stroke:#38bdf8;stroke-width:1.2;stroke-opacity:.7}.arrowhead{border-top:10px solid #38bdf8}
.ea{background:#0f172a;border:1px solid #38bdf8;border-radius:14px;box-shadow:0 0 0 4px rgba(56,189,248,.08)}
.ea-bar{border-bottom:1px solid #1e293b}.ea-bar h2{font-weight:800;font-size:30px;letter-spacing:.06em;text-transform:uppercase}
.ea-bar p{font-family:'JetBrains Mono',monospace;font-size:13px;letter-spacing:.2em;text-transform:uppercase;color:#38bdf8;margin-top:2px}
.domain{background:#111a2e;border:1px solid #1e293b;border-radius:10px}
.domain .idx{display:block;position:absolute;top:10px;left:12px;font-family:'JetBrains Mono',monospace;font-size:11px;color:#64748b}
.domain h3{font-weight:700;font-size:21px}.domain p{font-size:14px;color:#94a3b8;margin-top:3px}
.panel{background:#111a2e;border:1px solid #1e293b;border-radius:12px;overflow:hidden}
.panel h4{font-family:'JetBrains Mono',monospace;font-size:13px;font-weight:500;letter-spacing:.16em;text-transform:uppercase;padding:12px 26px;border-bottom:1px solid #1e293b}
.panel li{font-size:17px;color:#e2e8f0}.panel li::before{content:'';position:absolute;left:2px;top:.62em;width:8px;height:8px;border-radius:50%}
.without h4{color:#fb7185}.without li::before{background:#fb7185}.without{border-top:2px solid #fb7185}
.with h4{color:#34d399}.with li::before{background:#34d399}.with{border-top:2px solid #34d399}
.foot span{height:1px;background:#1e293b}.foot p{font-family:'JetBrains Mono',monospace;font-size:17px;color:#cbd5e1;letter-spacing:.02em}
""",
"schematic": """
@import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Mono:wght@400;500;600&display=swap');
body{background:#fbfbf8;color:#121417;font-family:'IBM Plex Sans',sans-serif}
.canvas{background-image:linear-gradient(#e9ebf2 1px,transparent 1px),linear-gradient(90deg,#e9ebf2 1px,transparent 1px);background-size:24px 24px;background-position:-1px -1px}
.kicker{font-family:'IBM Plex Mono',monospace;font-size:13px;font-weight:500;letter-spacing:.12em;text-transform:uppercase;color:#2747d6}
h1{font-weight:600;font-size:52px;letter-spacing:-.025em;margin-top:8px}
.sub{font-family:'IBM Plex Mono',monospace;font-size:16px;color:#4b5563;margin-top:8px}
.outcome{background:#fbfbf8;border:1.5px solid #121417;text-align:left}
.outcome .idx{font-family:'IBM Plex Mono',monospace;font-size:11px;font-weight:600;color:#2747d6}
.outcome .idx::before{content:'OUT-'}
.outcome .lbl{font-weight:600;font-size:18px;line-height:1.2;margin-top:4px}
.bus line{stroke:#2747d6;stroke-width:1.5}.arrowhead{border-top:11px solid #2747d6}
.ea{border:1.5px solid #121417;background:#fbfbf8;position:relative}
.ea::before,.ea::after{content:'';position:absolute;width:14px;height:14px;border:2px solid #2747d6}
.ea::before{top:-7px;left:-7px;border-right:0;border-bottom:0}.ea::after{bottom:-7px;right:-7px;border-left:0;border-top:0}
.ea-bar{background:#121417;color:#fbfbf8;display:flex;justify-content:space-between;align-items:baseline;text-align:left;padding:13px 22px}
.ea-bar h2{font-weight:600;font-size:28px;letter-spacing:.02em;text-transform:uppercase}
.ea-bar p{font-family:'IBM Plex Mono',monospace;font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:#9fb0ff}
.domain{border:1px solid #121417;text-align:left;padding:13px 18px 13px 56px}
.domain .idx{display:block;position:absolute;left:14px;top:14px;font-family:'IBM Plex Mono',monospace;font-size:13px;font-weight:600;color:#2747d6}
.domain h3{font-weight:600;font-size:20px}.domain p{font-family:'IBM Plex Mono',monospace;font-size:13px;color:#4b5563;margin-top:3px}
.panel{border:1.5px solid #121417;background:#fbfbf8}
.panel h4{font-family:'IBM Plex Mono',monospace;font-size:13px;font-weight:600;letter-spacing:.14em;text-transform:uppercase;padding:11px 26px;border-bottom:1.5px solid #121417}
.without h4{background:repeating-linear-gradient(135deg,#fbfbf8 0 6px,#eceef3 6px 12px);color:#121417}
.with h4{background:#2747d6;color:#fff}
.panel li{font-size:17px}.panel li::before{position:absolute;left:0;font-family:'IBM Plex Mono',monospace;font-weight:600}
.without li::before{content:'\\00d7';color:#121417}.with li::before{content:'\\2192';color:#2747d6}
.foot span{height:1.5px;background:#121417}.foot p{font-family:'IBM Plex Mono',monospace;font-size:17px;font-weight:500}
""",
}

out = pathlib.Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
for name, css in STYLES.items():
    (out / f"{name}.html").write_text(
        f'<!doctype html><html lang="en"><head><meta charset="utf-8"><title>EA blueprint / {name}</title>'
        f'<style>{BASE}{css}</style></head><body>{body()}</body></html>')
    print(out / f"{name}.html")
