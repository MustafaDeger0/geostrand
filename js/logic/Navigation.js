/**
 * Grid paths use the same inflated physics obstacles as clue reachability.
 * Four-way movement cannot cut diagonal corners. No Phaser dependency.
 */
(function (root) {
  'use strict';
  function findPath(map, start, goal, maxGoalDistance = 48) {
    if (!map || !Number.isFinite(goal.x) || !Number.isFinite(goal.y)) return [];
    const { C, cols, rows, blocked } = map;
    const size = cols * rows;
    const center = (i) => ({ x: (i % cols + 0.5) * C, y: (Math.floor(i / cols) + 0.5) * C });
    let first = -1, startDistance = Infinity;
    // A player may stand on a cell boundary or close to an obstacle.
    for (let y = Math.max(0, Math.floor(start.y / C) - 3); y <= Math.min(rows - 1, Math.floor(start.y / C) + 3); y++) {
      for (let x = Math.max(0, Math.floor(start.x / C) - 3); x <= Math.min(cols - 1, Math.floor(start.x / C) + 3); x++) {
        const i = y * cols + x, p = center(i);
        const d = Math.hypot(p.x - start.x, p.y - start.y);
        if (!blocked[i] && d < startDistance) { first = i; startDistance = d; }
      }
    }
    if (first < 0) return [];
    const parent = new Int32Array(size).fill(-1), queue = new Int32Array(size);
    let head = 0, tail = 1, best = first, bestDistance = Infinity;
    queue[0] = first; parent[first] = first;
    while (head < tail) {
      const i = queue[head++], p = center(i), d = Math.hypot(p.x - goal.x, p.y - goal.y);
      if (d < bestDistance) { best = i; bestDistance = d; }
      if (d <= C * 0.5) break;
      const x = i % cols, y = Math.floor(i / cols);
      if (x > 0) visit(i - 1, i);
      if (x < cols - 1) visit(i + 1, i);
      if (y > 0) visit(i - cols, i);
      if (y < rows - 1) visit(i + cols, i);
    }
    if (bestDistance > maxGoalDistance) return [];
    const indices = [best];
    while (indices[indices.length - 1] !== first) indices.push(parent[indices[indices.length - 1]]);
    indices.reverse();
    // Retain every turn, removing only exactly collinear grid cells.
    const path = [];
    for (let k = 0; k < indices.length; k++) {
      if (k > 0 && k < indices.length - 1 &&
        indices[k] - indices[k - 1] === indices[k + 1] - indices[k]) continue;
      path.push(center(indices[k]));
    }
    return path;
    function visit(n, from) {
      if (!blocked[n] && parent[n] < 0) { parent[n] = from; queue[tail++] = n; }
    }
  }

  function pathLength(path, start) {
    let length = 0;
    let previous = start;
    for (const point of path) {
      length += Math.hypot(point.x - previous.x, point.y - previous.y);
      previous = point;
    }
    return length;
  }

  function weatherRoutes(map, start, goal, goalRange = 48) {
    const exposed = findPath(map, start, goal, goalRange);
    if (!exposed.length) return null;
    const length = pathLength(exposed, start);
    const dx = goal.x - start.x, dy = goal.y - start.y;
    const distance = Math.hypot(dx, dy);
    if (distance < 160) return null;
    let sheltered = null;
    for (const side of [-1, 1]) for (const detour of [140, 220, 300]) {
      const bend = { x: start.x + dx * 0.55 - side * dy / distance * detour,
        y: start.y + dy * 0.55 + side * dx / distance * detour };
      const approach = findPath(map, start, bend, 30);
      if (!approach.length) continue;
      const exit = findPath(map, approach.at(-1), goal, goalRange);
      if (!exit.length) continue;
      const path = approach.concat(exit.slice(1));
      const metres = pathLength(path, start);
      if (metres < length + 90 || metres > length * 1.75 || metres > length + 460 || (sheltered && metres >= sheltered.length)) continue;
      sheltered = { path, length: metres };
    }
    return sheltered ? { exposed: { path: exposed, length }, sheltered } : null;
  }

  function landingSite(map, start, obstacles = []) {
    if (!map) return null;
    const { C, rows, cols, blocked, seen } = map;
    let best = null, nearest = Infinity;
    // Inspect only nearby grid cells. A clear 3 by 3 square leaves space for the aircraft.
    const cx = Math.floor(start.x / C), cy = Math.floor(start.y / C);
    const radius = Math.ceil(250 / C);
    for (let row = Math.max(1, cy - radius); row < Math.min(rows - 1, cy + radius + 1); row++) {
      for (let col = Math.max(1, cx - radius); col < Math.min(cols - 1, cx + radius + 1); col++) {
        const pos = { x: (col + 0.5) * C, y: (row + 0.5) * C };
        const distance = Math.hypot(pos.x - start.x, pos.y - start.y);
        if (distance < 80 || distance > 250 || distance >= nearest) continue;
        const i = row * cols + col;
        if ((seen && !seen[i]) || [-cols, 0, cols].some((dy) =>
          [-1, 0, 1].some((dx) => blocked[i + dy + dx]))) continue;
        if (obstacles.some(({ x, y }) => Math.hypot(pos.x - x, pos.y - y) < 72)) continue;
        best = pos;
        nearest = distance;
      }
    }
    return best;
  }

  root.Navigation = { findPath, weatherRoutes, landingSite };
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.GS = window.GS || {}));
