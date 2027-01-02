.dash-card>span{font-size:25px;color:#c5adff}
.dash-card b{font-size:16px}
.dash-card small{color:#aab2ce;line-height:1.5}
.dash-card strong{font-size:22px;color:#f5d36a}
.dash-card:not(.static):hover{border-color:#9877ff;background:#201b43}
.panel{margin-bottom:18px}
.panel h2{margin:0 0 16px;font-size:20px}
.welcome-panel{border-color:#078d63;background:linear-gradient(110deg,#073b32,#11263a)}
.welcome-panel p{color:#d3eee6;line-height:1.7}
.section-head{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
.section-head h2,.section-head h3{margin:0}
.balance-strip{display:flex;justify-content:space-between;align-items:center;gap:15px;margin:18px 0;padding:17px;border:1px solid #514477;border-radius:11px;background:#201b43}
.balance-strip span{color:#c1c7dd}
.balance-strip b,.big-balance{font-size:25px;color:#f5d36a;font-weight:800}
.big-balance{padding:25px 0;font-size:38px}
.empty{padding:20px;border:1px dashed #55517c;border-radius:12px;color:#b9bfd8;line-height:1.7}
.video-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px;margin-top:18px}
.video-card{overflow:hidden;border:1px solid #45406e;border-radius:13px;background:#10152b}
.video-thumb{aspect-ratio:16/9;background:#080b17}
.video-thumb iframe{width:100%;height:100%;border:0}
.play-cover{width:100%;height:100%;min-height:130px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:9px;border:0;background:radial-gradient(circle,#39246e,#090d1d);color:#fff}
.play-cover span{display:grid;place-items:center;width:54px;height:54px;border-radius:50%;background:#7425e9;font-size:22px}
.play-cover small{color:#d5c9ff}
.video-body{padding:15px}
.video-title-row{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}
.video-title-row h3{margin:0;font-size:16px;line-height:1.4}
.video-body p{min-height:38px;color:#aeb6d1;font-size:12px;line-height:1.5}
.video-foot{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.video-foot b{font-size:12px;color:#f5d36a}
.pill{padding:5px 8px;border-radius:20px;font-size:10px;white-space:nowrap}
.done{background:#123e32;color:#73e8b4}
.watch-status{display:flex;align-items:center;gap:15px;flex-wrap:wrap;margin:14px 0;padding:14px;border:1px solid #078d63;border-radius:10px;background:#073b32}
.watch-status span{flex:1;color:#d3eee6;font-size:13px}
.list-card{display:flex;justify-content:space-between;align-items:center;gap:15px;margin-top:12px;padding:15px;border:1px solid #514477;border-radius:11px;background:#171b35}
.list-card p{margin:6px 0;color:#aeb6d1;font-size:12px;overflow-wrap:anywhere}
.list-card small{color:#c7b6ff;font-size:11px}
.actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.search-row{display:flex;gap:10px;margin:18px 0}
.search-row input{flex:1;min-width:0}
.edit-box,.video-form{margin-top:20px;padding:18px;border:1px solid #514477;border-radius:12px;background:#10152b}
.video-form{margin-top:15px}
.list-heading{margin-top:25px}
.info-row{display:flex;justify-content:space-between;gap:15px;padding:13px 0;border-bottom:1px solid #34315f}
.info-row span{color:#aeb6d1}
.info-row b{text-align:right;overflow-wrap:anywhere}
.simple-list>div{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid #34315f;font-size:13px}
.simple-list b{color:#73e8b4}
@media(max-width:900px){.sidebar{width:215px}.dashboard-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media(max-width:650px){.layout{display:block}.sidebar{width:100%;padding:12px;display:flex;gap:7px;flex-wrap:wrap;align-items:center}.side-logo{width:100%;padding:6px 0;font-size:21px}.user-mini{width:100%;margin:0 0 7px}.nav{width:auto;flex:1 1 42%;font-size:12px;margin:2px 0;padding:10px}.admin-nav{display:contents}.nav-caption{width:100%}.logout{width:auto;margin:0 0 0 auto}.main{padding:14px}.hero{padding:20px}.hero-icon{font-size:42px;padding:0}.dashboard-grid,.video-grid{grid-template-columns:1fr}.list-card{align-items:flex-start;flex-direction:column}.search-row{flex-direction:column}.topbar{align-items:flex-start}.balance-strip{align-items:flex-start;flex-direction:column}}
`;

createRoot(document.getElementById("root")).render(<App />);
