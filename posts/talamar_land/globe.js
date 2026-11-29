// Talamar layered globe. Needs d3 v7, window.TALAMAR_DATA and window.TALAMAR_WORLD.
(function () {
  const D = window.TALAMAR_DATA, WORLD = window.TALAMAR_WORLD;
  const host = document.getElementById("talamar-globe");
  if (!host || !D || !WORLD) return;

  const W = 640, H = 560, R0 = H / 2 - 18;
  const CENTRE = [-142.0, 35.0];
  const HAWAII = [-155.5, 19.6], SANFRAN = [-122.42, 37.77];
  const DEG = 180 / Math.PI;

  // d3 wants clockwise exterior rings; GeoJSON files often wind the other way.
  function rewind(f) {
    if (!f.geometry || !/Polygon/.test(f.geometry.type)) return f;
    if (d3.geoArea(f) > 2 * Math.PI) {
      const g = f.geometry;
      g.coordinates = g.type === "Polygon"
        ? g.coordinates.map(r => r.slice().reverse())
        : g.coordinates.map(p => p.map(r => r.slice().reverse()));
    }
    return f;
  }
  [D.coast].concat(D.states.features, D.districts.features, D.terrain.features, D.landcover.features,
    D.water.features.filter(f => f.properties.kind === "lake")).forEach(rewind);

  const steps = [
    { label: "Where is it?", text: "Drag to spin the globe. Talamar is the yellow dot, alone in the North Pacific." },
    { label: "Coastline", text: "The coastline. No land border anywhere: everyone arrives by sea or air." },
    { label: "Mountains and water", text: "One range in the north-west, up to 2,776 m, with snow on the highest ground in winter. The River Idrel runs from it to Lake Mirel." },
    { label: "Rain and green", text: "Rain arrives mostly from the south and south-west. The mountains catch it; north-east of them lies the dry country. Most of the rest is woodland and forest." },
    { label: "Six states", text: "Kethra, Ishvar, Orrath, Marrith, Lowen and Tessar, with the capital, Port Lowen." },
    { label: "23 districts", text: "Each state is cut into districts, 23 in all. And each district into sectors, blocks and plots: more on those below." }
  ];

  // ---------- DOM ----------
  const wrap = d3.select(host).classed("tg", true);
  const nav = wrap.append("div").attr("class", "tg-steps").attr("role", "tablist");
  const svg = wrap.append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img")
    .attr("aria-label", "An interactive globe. Talamar is an invented island in the open North Pacific, about 2,150 km from the island of Hawaii. Layers show its coastline, mountains and water, where the rain falls and what grows there, its six states and its 23 districts.");
  const note = wrap.append("p").attr("class", "tg-note").attr("aria-live", "polite");

  const defs = svg.append("defs");
  defs.append("marker").attr("id", "tg-arrow").attr("viewBox", "0 0 10 10").attr("refX", 8).attr("refY", 5)
    .attr("markerWidth", 6).attr("markerHeight", 6).attr("orient", "auto-start-reverse")
    .append("path").attr("d", "M0,0 L10,5 L0,10 z").attr("class", "tg-arrowhead");

  const proj = d3.geoOrthographic().translate([W / 2, H / 2]).scale(R0).clipAngle(90).precision(0.3)
    .rotate([60, -22]);
  const path = d3.geoPath(proj);

  // zoomed-in scale: island fills the frame
  const fitScale = (() => {
    const p = d3.geoOrthographic().rotate([-CENTRE[0], -CENTRE[1]]).clipAngle(90);
    p.fitExtent([[0, 58], [W, H - 58]], D.coast);
    return p.scale();
  })();

  const gSphere = svg.append("path").datum({ type: "Sphere" }).attr("class", "tg-ocean");
  const gGrat = svg.append("path").datum(d3.geoGraticule10()).attr("class", "tg-grat");
  const gGratFine = svg.append("path").datum(d3.geoGraticule().step([0.5, 0.5])()).attr("class", "tg-grat tg-fine");
  const gLand = svg.append("path").datum(WORLD).attr("class", "tg-land");
  const gRim = svg.append("path").datum({ type: "Sphere" }).attr("class", "tg-rim");

  // step 0: distances
  const g0 = svg.append("g").attr("class", "tg-l0");
  const dLines = [
    { to: HAWAII, name: "Hawaii", anchor: "end" },
    { to: SANFRAN, name: "San Francisco", anchor: "start" }
  ].map(d => {
    d.km = Math.round(d3.geoDistance(CENTRE, d.to) * 6371 / 50) * 50;
    d.line = { type: "LineString", coordinates: [CENTRE, d.to] };
    d.path = g0.append("path").attr("class", "tg-dist");
    d.dot = g0.append("circle").attr("r", 3).attr("class", "tg-realdot");
    d.lab = g0.append("text").attr("class", "tg-lab tg-small").attr("text-anchor", d.anchor);
    d.lab.append("tspan").attr("class", "tg-strong").text(d.name);
    d.lab.append("tspan").attr("x", 0).attr("dy", "1.2em").text(`${d.km.toLocaleString("en-GB")} km`);
    return d;
  });

  // island layers
  const gIsland = svg.append("g");
  const coast = gIsland.append("path").datum(D.coast).attr("class", "tg-coast");
  const L = {};
  L.terrain = gIsland.append("g");
  // the range as drawn, then the land cover that follows the modelled rain (build_landcover.py)
  const terr = L.terrain.selectAll("path").data(D.terrain.features.filter(f => f.properties.t === "snow_mountains"))
    .join("path").attr("class", "tg-range");
  L.cover = gIsland.append("g");
  const cover = L.cover.selectAll("path").data(D.landcover.features.filter(f => f.properties.c !== 6))
    .join("path").attr("class", d => `tg-lc tg-lc${d.properties.c}`);
  L.alpine = gIsland.append("g");
  const alpine = L.alpine.selectAll("path").data(D.landcover.features.filter(f => f.properties.c === 6))
    .join("path").attr("class", "tg-lc tg-lc6");
  L.water = gIsland.append("g");
  const water = L.water.selectAll("path").data(D.water.features).join("path")
    .attr("class", d => d.properties.kind === "lake" ? "tg-lake" : "tg-river");
  L.districts = gIsland.append("g");
  const dist = L.districts.selectAll("path").data(D.districts.features).join("path").attr("class", "tg-district");
  L.states = gIsland.append("g");
  const states = L.states.selectAll("path").data(D.states.features).join("path").attr("class", "tg-state");
  const coastLine = gIsland.append("path").datum(D.coast).attr("class", "tg-coastline");

  // wind
  L.wind = svg.append("g");
  // rain-bearing wind: from about 215 degrees (ERA5 rainy days at 35N 142W), so it blows towards the north-east
  const toward = 35 * Math.PI / 180, len = 0.5;
  const winds = [[-143.95, 34.05], [-143.8, 34.45], [-143.65, 34.85], [-143.5, 35.25]].map(([lon, lat]) => ({
    type: "LineString", coordinates: [[lon, lat],
      [lon + len * Math.sin(toward) / Math.cos(lat * Math.PI / 180), lat + len * Math.cos(toward)]]
  }));
  const windPaths = L.wind.selectAll("path").data(winds).join("path").attr("class", "tg-wind")
    .attr("marker-end", "url(#tg-arrow)");
  const windLabels = [
    { at: [-143.55, 33.86], text: "rain arrives from the south-west", cls: "tg-accent" },
    { at: [-142.3, 35.62], text: "rain shadow: the dry country", cls: "" },
    { at: [-142.9, 35.1], text: "wettest slopes", cls: "" }
  ];
  const windText = L.wind.selectAll("text").data(windLabels).join("text")
    .attr("class", d => `tg-lab tg-small tg-italic ${d.cls}`).attr("text-anchor", "middle").text(d => d.text);

  // key to the land cover (fixed in the corner, shown from step 3)
  L.legend = svg.append("g").attr("transform", "translate(14,14)");
  [["forest", 5], ["open woodland", 4], ["dry scrub and grass", 3], ["steppe", 2], ["above the treeline", 6], ["towns and planned land", 0]].forEach(([t, c], i) => {
    const g = L.legend.append("g").attr("transform", `translate(0,${i * 20})`);
    g.append("rect").attr("width", 14).attr("height", 12).attr("rx", 2)
      .attr("class", c ? `tg-lc tg-lc${c}` : "tg-coast tg-key-edge");
    g.append("text").attr("x", 20).attr("y", 10).attr("class", "tg-lab tg-small").text(t);
  });

  // layer 2 labels
  L.natLabels = svg.append("g");
  const natText = L.natLabels.selectAll("text").data([
    { at: [-142.86, 35.42], text: "Kethra range" },
    { at: [-142.18, 35.2], text: "River Idrel" },
    { at: [-141.99, 34.66], text: "Lake Mirel" }
  ]).join("text").attr("class", "tg-lab tg-small tg-italic").attr("text-anchor", "middle").text(d => d.text);

  // labels
  L.stateLabels = svg.append("g");
  const nudge = { Kethra: [0, 4], Ishvar: [10, -16], Lowen: [-24, -30], Tessar: [0, 0], Orrath: [0, 0], Marrith: [-16, 6] };
  const sLab = L.stateLabels.selectAll("text").data(D.statelabels).join("text")
    .attr("class", "tg-lab tg-state-lab").attr("text-anchor", "middle").text(d => d.name.toUpperCase());
  L.places = svg.append("g");
  const pl = L.places.selectAll("g").data(D.places).join("g");
  pl.append("rect").attr("class", "tg-capital").attr("x", -5).attr("y", -5).attr("width", 10).attr("height", 10)
    .attr("display", d => d.kind === "capital" ? null : "none");
  pl.append("circle").attr("class", "tg-city").attr("r", 4).attr("display", d => d.kind === "capital" ? "none" : null);
  pl.append("text").attr("class", "tg-lab tg-small tg-strong").attr("x", 8).attr("y", 4).text(d => d.name);

  // the marker for the whole-globe view
  const gMark = svg.append("g").attr("class", "tg-marker");
  gMark.append("circle").attr("class", "tg-pulse").attr("r", 7);
  gMark.append("circle").attr("class", "tg-dot").attr("r", 6);
  gMark.append("text").attr("class", "tg-lab tg-strong").attr("x", 11).attr("y", -9).text("Talamar");

  // ---------- render ----------
  let step = 0;
  function visible(lonlat) {
    const r = proj.rotate();
    return d3.geoDistance(lonlat, [-r[0], -r[1]]) < Math.PI / 2 - 0.02;
  }
  function placeText(sel, lonlatFn, dxdy) {
    sel.attr("transform", d => {
      const ll = lonlatFn(d), p = proj(ll), o = dxdy ? dxdy(d) : [0, 0];
      return `translate(${p[0] + o[0]},${p[1] + o[1]})`;
    }).attr("visibility", d => visible(lonlatFn(d)) ? null : "hidden");
  }
  function render() {
    const k = proj.scale();
    gSphere.attr("d", path); gRim.attr("d", path); gLand.attr("d", path);
    gGrat.attr("d", path).attr("opacity", k > 3 * R0 ? 0 : 1);
    gGratFine.attr("d", path).attr("opacity", k > 8 * R0 ? 1 : 0);
    coast.attr("d", path); coastLine.attr("d", path);
    terr.attr("d", path); cover.attr("d", path); alpine.attr("d", path); water.attr("d", path); dist.attr("d", path); states.attr("d", path);
    windPaths.attr("d", path);
    placeText(windText, d => d.at); placeText(natText, d => d.at);
    placeText(sLab, d => d.lonlat, d => nudge[d.name] || [0, 0]);
    placeText(pl, d => d.lonlat);
    dLines.forEach(d => {
      d.path.attr("d", path(d.line));
      const p = proj(d.to), v = visible(d.to);
      d.dot.attr("cx", p[0]).attr("cy", p[1]).attr("visibility", v ? null : "hidden");
      const off = d.anchor === "end" ? -8 : 8;
      d.lab.attr("transform", `translate(${p[0] + off},${p[1] + 14})`).attr("visibility", v ? null : "hidden");
      d.lab.selectAll("tspan").attr("x", 0);
    });
    const m = proj(CENTRE);
    gMark.attr("transform", `translate(${m[0]},${m[1]})`)
      .attr("visibility", visible(CENTRE) && k < 6 * R0 ? null : "hidden");
  }

  function show(sel, on) { sel.transition().duration(500).attr("opacity", on ? 1 : 0).attr("pointer-events", "none"); }
  function applyLayers() {
    show(g0, step === 0);
    show(coast, step >= 1); show(coastLine, step >= 1);
    show(L.terrain, step === 2); show(L.alpine, step >= 2); show(L.water, step >= 2);
    show(L.cover, step >= 3); show(L.legend, step >= 3);
    show(L.wind, step === 3); show(L.natLabels, step === 2);
    show(L.states, step >= 4); show(L.stateLabels, step >= 4); show(L.places, step >= 4);
    show(L.districts, step >= 5);
    nav.selectAll("button").classed("on", (d, i) => i === step).attr("aria-selected", (d, i) => i === step);
    note.text(steps[step].text);
  }

  // camera moves
  let spin = null;
  function stopSpin() { if (spin) { spin.stop(); spin = null; } }
  function flyTo(rot, scale, ms) {
    stopSpin();
    const r0 = proj.rotate(), s0 = proj.scale();
    const ri = d3.interpolate(r0, rot), si = t => Math.exp(Math.log(s0) + (Math.log(scale) - Math.log(s0)) * t);
    d3.select(svg.node()).transition("cam").duration(ms).ease(d3.easeCubicInOut)
      .tween("cam", () => t => { proj.rotate(ri(t)).scale(si(t)); render(); });
  }
  const home = [-CENTRE[0], -CENTRE[1] + 8];
  const ZOOM = [142.38, -35.0];   // island sits right of centre, leaving room for the wind
  function goStep(i) {
    const was = step; step = i; applyLayers();
    if (i === 0) flyTo(home, R0, was === 0 ? 1200 : 1600);
    else if (was === 0 || Math.abs(proj.scale() - fitScale) > 1) flyTo(ZOOM, fitScale, was === 0 ? 2000 : 700);
  }

  nav.selectAll("button").data(steps).join("button").attr("type", "button").attr("role", "tab")
    .html((d, i) => `<span>${i === 0 ? "" : i + " "}</span>${d.label}`)
    .on("click", (e, d) => goStep(steps.indexOf(d)));

  // drag to spin (and to pan when zoomed in)
  svg.call(d3.drag().on("start", stopSpin).on("drag", e => {
    const r = proj.rotate(), k = proj.scale() / R0;
    const f = DEG / proj.scale();
    proj.rotate([r[0] + e.dx * f * (k > 2 ? 1 : 1.6), Math.max(-80, Math.min(80, r[1] - e.dy * f * (k > 2 ? 1 : 1.6)))]);
    render();
  }));

  // opening: a slow spin that comes to rest over Talamar, unless the reader grabs it first
  function startSpin() {
    const start = proj.rotate(), target = home, dur = 9000;
    spin = d3.timer(el => {
      const t = Math.min(1, el / dur), e = d3.easeCubicOut(t);
      proj.rotate([start[0] + (target[0] - start[0]) * e, start[1] + (target[1] - start[1]) * e]);
      render();
      if (t >= 1) stopSpin();
    });
  }

  render(); applyLayers();
  // start spinning when the figure scrolls into view
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(es => {
      if (es.some(e => e.isIntersecting)) { io.disconnect(); if (step === 0) startSpin(); }
    }, { threshold: 0.4 });
    io.observe(host);
  } else startSpin();
})();
