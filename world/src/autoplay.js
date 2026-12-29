/*
 * Auto play for World mode: the vehicle tours the island by itself and opens what it stops at.
 *
 * On the ground it plans along the painted roads and steers with the same controls a visitor
 * has, so the physics stay real. It keeps to the road (it aims at a point further along the
 * road, not across the grass) and goes to the nearest board it has not shown yet. The plane flies over each area instead of stopping at every board.
 *
 * makeAutoplay(io) returns { on, start, stop, jump, step }. world.js calls step() every frame.
 */
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const hyp = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const ORDER = ['about', 'experience', 'education', 'projects', 'skills', 'certificates', 'contact'];
const ONCE = ['experience', 'education']; // every stop in these opens the same panel
const FROM_AIR = { projects: 'work', certificates: 'certifications' }; // the plane opens the whole list
const FLY_Y = 16;

/* Roads as a graph: a node every 2 m, joined along each road and wherever two roads meet */
function roadMap(lines) {
  const nodes = [];
  const link = (a, b) => {
    const d = hyp(nodes[a], nodes[b]);
    nodes[a].to.push([b, d]);
    nodes[b].to.push([a, d]);
  };
  lines.forEach((pts, road) => {
    let prev = -1;
    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1], b = pts[i], n = Math.max(1, Math.round(hyp(a, b) / 2));
      for (let j = i === 1 ? 0 : 1; j <= n; j++) {
        nodes.push({ x: a.x + ((b.x - a.x) * j) / n, z: a.z + ((b.z - a.z) * j) / n, road, to: [] });
        if (prev >= 0) link(prev, nodes.length - 1);
        prev = nodes.length - 1;
      }
    }
  });
  for (let a = 0; a < nodes.length; a++) for (let b = a + 1; b < nodes.length; b++) if (nodes[a].road !== nodes[b].road && hyp(nodes[a], nodes[b]) < 1.5) link(a, b);
  const near = (p) => {
    let best = 0;
    for (let i = 1; i < nodes.length; i++) if (hyp(nodes[i], p) < hyp(nodes[best], p)) best = i;
    return best;
  };
  // Shortest ways from one node to all others
  const ways = (from) => {
    const dist = nodes.map(() => Infinity), back = nodes.map(() => -1), open = new Set([from]);
    dist[from] = 0;
    while (open.size) {
      let a = -1;
      for (const i of open) if (a < 0 || dist[i] < dist[a]) a = i;
      open.delete(a);
      for (const [b, d] of nodes[a].to) if (dist[a] + d < dist[b]) { dist[b] = dist[a] + d; back[b] = a; open.add(b); }
    }
    return { dist, back };
  };
  return { nodes, near, ways };
}

export function makeAutoplay(io) {
  // io: { roads, pads, input, state(), place(x, z, a), open(pad), openSection(id), close(), isOpen(), text(), bar(text), toast(text), runway(), lap }
  const { pads, input } = io;
  const map = roadMap(io.roads);
  const seen = new Set();
  let on = false, first = 0; // where in ORDER the tour carries on from
  let stop = null, path = [], at = 0;
  let wait = 0, still = 0, back = 0, backTurn = 0, forward = 0, tries = 0, leaving = false;
  let reading = 0, held = false, opened = false;
  let prefer = null, last = null; // the part picked in Places comes first; the board just shown is not shown again straight away

  const clear = () => { for (const k of Object.keys(input)) input[k] = 0; };
  const done = (kind) => pads.every((p) => p.kind !== kind || seen.has(p));

  function nextKind() {
    for (let i = 0; i < ORDER.length; i++) {
      const kind = ORDER[(first + i) % ORDER.length];
      if (pads.some((p) => p.kind === kind) && !done(kind)) return kind;
    }
    seen.clear();
    first = 0;
    io.toast(io.lap || 'That was the whole island. Going round again.');
    return ORDER[0];
  }
  function mark(p) {
    for (const q of pads) if (q === p || (q.kind === p.kind && (p.air || ONCE.includes(p.kind)))) seen.add(q);
  }

  /* The next board: the nearest one not shown yet, by road, so it never drives past one it still has to show */
  function nextStop(dist) {
    const score = (p) => { const n = map.near(p); return dist[n] + hyp(map.nodes[n], p); };
    let left = pads.filter((p) => p.kind && !seen.has(p));
    if (!left.length) {
      seen.clear();
      first = 0;
      prefer = null;
      io.toast(io.lap || 'That was the whole island. Going round again.');
      left = pads.filter((p) => p.kind && p !== last && !(last && ONCE.includes(last.kind) && p.kind === last.kind));
    }
    if (prefer) {
      const mine = left.filter((p) => p.kind === prefer);
      if (mine.length) left = mine; else prefer = null;
    }
    return left.sort((a, b) => score(a) - score(b))[0];
  }

  function plan(s, keep) {
    const from = map.near(s), { dist, back: prev } = map.ways(from);
    if (!keep || !stop || stop.air) stop = nextStop(dist);
    path = [];
    for (let n = map.near(stop); n >= 0; n = prev[n]) path.unshift(map.nodes[n]);
    path.push(stop);
    at = 0;
    wait = still = back = forward = 0;
    leaving = true;
  }

  function visit() {
    const p = stop;
    mark(p);
    if (!p.air) last = p;
    stop = null;
    held = false;
    opened = true;
    if (p.air) io.openSection(FROM_AIR[p.kind] || p.kind); else io.open(p);
    // Long enough to read it, within reason
    reading = clamp(3 + io.text().split(/\s+/).length * 0.22, 6, 14);
  }

  function readingStep(dt) {
    if (!opened) return; // the visitor opened this one: leave it alone
    if (!held && (reading -= dt) <= 0) { io.close(); return; }
    io.bar(held ? 'Auto play carries on when you close this.' : `Next stop in ${Math.ceil(reading)} s`, held);
  }

  function driveTo(dt, s) {
    if (!stop || stop.air) plan(s);
    const v = s.speed;
    // Where we are on the path. Anything that moved the vehicle (Places, a splash) means a new plan.
    let best = at;
    for (let i = at; i < Math.min(path.length, at + 9); i++) if (hyp(path[i], s) <= hyp(path[best], s)) best = i;
    at = best;
    if (hyp(path[at], s) > 13) { plan(s, true); if (hyp(path[0], s) > 13) { const n = path[0]; io.place(n.x, n.z, s.a); return; } }
    let left = hyp(path[at], s);
    for (let i = at + 1; i < path.length; i++) left += hyp(path[i], path[i - 1]);
    // The point d metres further along the road. Measured along the road, not in a straight line
    // from the vehicle, which on a bend would be across the grass.
    const ahead = (d) => {
      for (let i = at; i < path.length - 1; i++) {
        const seg = hyp(path[i], path[i + 1]);
        if (seg >= d) { const t = d / seg; return { x: path[i].x + (path[i + 1].x - path[i].x) * t, z: path[i].z + (path[i + 1].z - path[i].z) * t }; }
        d -= seg;
      }
      return path[path.length - 1];
    };
    const off = hyp(path[at], s); // how far off the road it is
    const angleTo = (p) => wrap(Math.atan2(-(p.x - s.x), -(p.z - s.z)) - s.a);

    if (hyp(stop, s) < 1.4 || (at >= path.length - 1 && hyp(stop, s) < stop.r - 0.7)) {
      input.brake = 1;
      wait = Math.abs(v) < 0.5 ? wait + dt : 0;
      if (wait > 0.35) visit();
      return;
    }

    // Off the road: aim at a nearer point so it comes straight back onto it
    const look = clamp(3 + s.base * 0.4 + Math.abs(v) * 0.3, 3.5, 7) * (off > 2.5 ? 0.6 : 1), aim = ahead(look), ang = angleTo(aim);
    // Facing the wrong way, or up against something: back up and turn, like anyone would
    if (back > 0) {
      still = 0;
      back -= dt;
      input.down = 0.8;
      if (backTurn > 0) input.left = 1; else if (backTurn < 0) input.right = 1;
      if (back <= 0 || (backTurn && Math.abs(ang) < 0.5)) { back = 0; forward = 1.6; }
      return;
    }
    forward -= dt;
    if (Math.abs(ang) > (leaving ? 1.1 : 1.75) && forward <= 0) {
      if (v > 2) { input.brake = 0.6; return; }
      back = 1.6 + s.base * 0.5; backTurn = -Math.sign(ang);
      return;
    }
    if (v > 3) leaving = false;
    const lock = 0.6 - 0.4 * clamp(Math.abs(v) / 20, 0, 1); // the same steering limit driveStep uses
    const turn = clamp(Math.atan2(2 * s.base * Math.sin(ang), look) / lock, -1, 1);
    if (turn > 0) input.left = turn; else input.right = -turn;

    const bend = Math.max(Math.abs(ang), Math.abs(angleTo(ahead(look + 5))));
    let want = Math.min(10.5 * (1 - 0.7 * clamp(bend / 0.8, 0, 1)), Math.sqrt(2 * 4 * Math.max(0, left - 0.8)) + 0.8);
    if (off > 2.5) want = Math.min(want, 5); // slow until it is back on the road
    if (v < want) input.up = clamp((want - v) / 2, 0.15, 1);
    else if (v > want + 0.7) input.brake = clamp((v - want) / 8, 0.08, 0.6);

    still = Math.abs(v) < 0.5 ? still + dt : 0;
    if (Math.abs(v) > 3) tries = 0;
    if (still > 1.5) {
      still = 0;
      if (++tries > 3) { tries = 0; const n = path[Math.min(at + 1, path.length - 1)], m = path[Math.min(at + 2, path.length - 1)]; io.place(n.x, n.z, m === n ? s.a : Math.atan2(-(m.x - n.x), -(m.z - n.z))); return; }
      back = 2.2; backTurn = tries === 1 ? 0 : turn > 0 ? -1 : 1; // straight back first: turning can wedge it
    }
  }

  function flyTo(dt, s) {
    if (!s.flying && s.y < 2) {
      if (still === 0) { if (!s.hovers) io.runway(); still = 0.001; } // take off up the main road
      input.up = input.boost = 1;
      still += dt;
      if (still > 6) still = 0;
      return;
    }
    still = 0;
    if (!stop || !stop.air) {
      const kind = nextKind(), of = pads.filter((p) => p.kind === kind);
      stop = { air: true, kind, x: of.reduce((t, p) => t + p.x, 0) / of.length, z: of.reduce((t, p) => t + p.z, 0) / of.length };
    }
    const ang = wrap(Math.atan2(-(stop.x - s.x), -(stop.z - s.z)) - s.a), d = hyp(stop, s);
    if (d < 8 && s.y > FLY_Y - 5) { visit(); return; }
    const turn = clamp(ang * 1.6, -1, 1);
    if (turn > 0) input.left = turn; else input.right = -turn;
    if (s.hovers) input.up = Math.abs(ang) < 0.6 ? 1 : 0;
    else if (Math.abs(ang) > 0.8) input.down = 1; else if (d > 26) input.up = 1; // slow for a tight turn
    if (s.y < FLY_Y - 1) input.boost = 1; else if (s.y > FLY_Y + 1.5) input.brake = 1;
  }

  const api = {
    get on() { return on; },
    start() { on = true; stop = null; still = 0; },
    stop() { on = false; stop = null; clear(); io.bar(''); },
    // The visitor picked a place: carry on from there
    jump(kind) {
      stop = null;
      const i = ORDER.indexOf(kind);
      if (i < 0) return;
      first = i;
      prefer = kind;
      for (const p of pads) if (p.kind === kind) seen.delete(p);
    },
    hold() { held = true; },
    nearRoad: (p) => map.nodes[map.near(p)],
    step(dt) {
      if (!on) return;
      clear();
      if (io.isOpen()) { readingStep(dt); return; }
      if (opened) { opened = false; io.bar(''); }
      const s = io.state();
      if (s.flies) flyTo(dt, s); else driveTo(dt, s);
    },
    where: () => ({ on, stop: stop && (stop.label || stop.kind), left: path.length - at, seen: seen.size, reading }),
  };
  return api;
}
