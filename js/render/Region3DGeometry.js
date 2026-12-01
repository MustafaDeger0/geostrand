/* Meshes for the single-region 3D preview. World X/Y become scene X/Z. */
(function (GS) {
  'use strict';

  const STICK_HEIGHT = 54; // 1 m in the Pad
  const TILT = Math.PI * 0.28;
  const GROUND_SCALE = Math.sin(TILT);
  const HEIGHT_SCALE = Math.cos(TILT);
  const YAW = Math.PI * 0.15;
  const COS_YAW = Math.cos(YAW);
  const SIN_YAW = Math.sin(YAW);
  const NORTH_ANGLE = Math.atan2(-SIN_YAW, COS_YAW * GROUND_SCALE);

  function project(x, y, height, camera) {
    const dx = x - camera.x, dy = y - camera.y;
    return {
      x: camera.width / 2 + (dx * COS_YAW + dy * SIN_YAW) * camera.zoom,
      y: camera.height / 2 + ((dy * COS_YAW - dx * SIN_YAW) * GROUND_SCALE - height * HEIGHT_SCALE) * camera.zoom,
    };
  }

  function groundPoint(x, y, camera) {
    const r = (x - camera.width / 2) / camera.zoom;
    const s = (y - camera.height / 2) / (camera.zoom * GROUND_SCALE);
    return { x: camera.x + r * COS_YAW - s * SIN_YAW, y: camera.y + r * SIN_YAW + s * COS_YAW };
  }

  function screenVector(x, y) {
    const depth = y / GROUND_SCALE;
    const scale = Math.hypot(x, y) / (Math.hypot(x, depth) || 1);
    return { x: (x * COS_YAW - depth * SIN_YAW) * scale, y: (x * SIN_YAW + depth * COS_YAW) * scale };
  }

  function shadowEnd(x, y, shadow) {
    return { x, y: y + (shadow.direction === 'N' ? -1 : 1) * shadow.length * STICK_HEIGHT };
  }

  // Independent triangles share a single GPU buffer. Flat face colors give the
  // shapes depth without real-time lights or a shadow map.
  class Mesh {
    constructor() {
      this.vertices = [];
    }

    triangle(a, b, c, color, light = 1) {
      const rgb = [color >> 16 & 255, color >> 8 & 255, color & 255].map((v) => v * light / 255);
      for (const p of [a, b, c]) this.vertices.push(...p, ...rgb);
    }

    quad(a, b, c, d, color, light = 1) {
      this.triangle(a, b, c, color, light);
      this.triangle(a, c, d, color, light);
    }

    box(x, y, h, w, d, height, color, angle = 0) {
      const c = Math.cos(angle), s = Math.sin(angle);
      const base = [[-w/2, -d/2], [w/2, -d/2], [w/2, d/2], [-w/2, d/2]]
        .map(([px, py]) => [x + px * c - py * s, h, y + px * s + py * c]);
      const top = base.map(([px, ph, py]) => [px, ph + height, py]);
      this.quad(...top, color, 1.08);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        this.quad(base[i], base[j], top[j], top[i], color, [0.7, 0.8, 0.92, 1][i]);
      }
    }

    taper(x, y, h, radius, topRadius, height, color, sides = 8, squash = 1) {
      const ring = (r, level) => Array.from({length: sides}, (_, i) => {
        const a = i * Math.PI * 2 / sides;
        return [x + Math.cos(a) * r, level, y + Math.sin(a) * r * squash];
      });
      const base = ring(radius, h);
      const top = ring(topRadius, h + height);
      for (let i = 0; i < sides; i++) {
        const j = (i + 1) % sides;
        this.quad(base[i], base[j], top[j], top[i], color, 0.86 + 0.14 * Math.sin(i * Math.PI * 2 / sides));
        if (topRadius) this.triangle(top[i], top[j], [x, h + height, y], color, 1.04);
      }
    }

    ribbon(points, from, to, h, color) {
      let edge;
      points.forEach((p, i) => {
        const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)];
        const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        const nx = -(b.y - a.y) / length, ny = (b.x - a.x) / length;
        const next = [from, to].map((d) => [p.x + nx * d, h, p.y + ny * d]);
        if (edge) this.quad(edge[0], edge[1], next[1], next[0], color, 0.98 + 0.04 * Math.sin(i * 0.29));
        edge = next;
      });
    }
  }

  function tree(mesh, x, y, scale = 1) {
    mesh.taper(x, y + 9, 0.4, 28 * scale, 28 * scale, 0, 0x677444, 10, 0.58);
    mesh.taper(x, y, 0, 7 * scale, 4 * scale, 37 * scale, 0x7b5736, 6);
    mesh.taper(x, y, 26 * scale, 14 * scale, 29 * scale, 19 * scale, 0x547644, 7);
    mesh.taper(x, y, 45 * scale, 29 * scale, 13 * scale, 19 * scale, 0x738d51, 7);
    mesh.taper(x - 12 * scale, y + 8 * scale, 33 * scale, 10 * scale, 16 * scale, 12 * scale, 0x5a8249, 6);
    mesh.taper(x - 12 * scale, y + 8 * scale, 45 * scale, 16 * scale, 5 * scale, 13 * scale, 0x8a9b59, 6);
  }

  function house(mesh, {x, y, wall, roof}) {
    mesh.box(x, y, 0, 84, 66, 48, wall);
    const back = y - 39, front = y + 39, left = x - 49, right = x + 49;
    const ridgeBack = [x, 74, back], ridgeFront = [x, 74, front];
    mesh.quad([left, 46, back], ridgeBack, ridgeFront, [left, 46, front], roof, 1.04);
    mesh.quad([right, 46, back], ridgeBack, ridgeFront, [right, 46, front], roof, 0.82);
    mesh.triangle([left, 46, front], [right, 46, front], ridgeFront, 0xc47c5c);
    mesh.triangle([left, 46, back], [right, 46, back], ridgeBack, 0xaf694a);
    mesh.box(x, y + 34, 0.3, 17, 3, 31, 0x755238);
    for (const offset of [-25, 25]) {
      mesh.box(x + offset, y + 34, 20, 14, 3, 13, 0x495f57);
      mesh.box(x + offset, y + 36, 22, 10, 2, 9, 0x92d1d5);
    }
  }

  function bridge(mesh, {x, y, angle}, width) {
    const length = width + 54, c = Math.cos(angle), s = Math.sin(angle);
    const plank = (px, py, h, w, d, height, color) =>
      mesh.box(x + px * c - py * s, y + px * s + py * c, h, w, d, height, color, angle);
    for (let px = -length/2 + 4; px < length/2; px += 8) {
      plank(px, 0, 0.8, 7.8, 46, 3.5, Math.round((px + length / 2) / 8) % 2 ? 0xaa7a4e : 0xbc8a5a);
    }
    for (const side of [-21, 21]) {
      plank(0, side, 15, length, 4, 3, 0x775436);
      for (const px of [-length/2 + 7, 0, length/2 - 7]) {
        plank(px, side, 0.8, 4, 4, 18, 0x6e4a31);
      }
    }
  }

  function explorer(appearance) {
    const mesh = new Mesh();
    const tone = (s, fallback) => /^#[0-9a-f]{6}$/i.test(s || '') ? parseInt(s.slice(1), 16) : fallback;
    const jacket = tone(appearance.jacket, 0xd17a40), skin = tone(appearance.skin, 0xc98d5f);
    const hat = tone(appearance.hatColor, 0xc9a35a);
    mesh.taper(0, 1, 0.3, 14, 14, 0, 0x566134, 8, 0.63);
    for (const x of [-4.5, 4.5]) mesh.box(x, 1, 0.5, 7, 10, 11, 0x484339);
    mesh.box(0, 0, 11, 19, 13, 17, jacket);
    mesh.box(0, -8, 13, 14, 5, 13, 0x825c41);
    for (const x of [-11, 11]) mesh.box(x, 0, 12, 4, 5, 13, jacket);
    mesh.taper(0, 0, 27, 7, 8, 10, skin, 8);
    mesh.box(-2.7, 7.9, 32, 1.8, 1, 1.8, 0x382c25);
    mesh.box(2.7, 7.9, 32, 1.8, 1, 1.8, 0x382c25);
    if (appearance.hat !== 'none') {
      mesh.taper(0, 0, 36, 13, 13, 2, hat, 10);
      mesh.taper(0, 0, 38, 8, 7, 5, hat, 10);
    } else {
      mesh.taper(0, 0, 36, 8, 7, 3, tone(appearance.hair, 0x473527), 8);
    }
    return mesh.vertices;
  }

  function landscape(world, config, climate) {
    const mesh = new Mesh();
    const {width, height, outerMargin} = config;
    mesh.box(width/2, height/2, -3, width + 2*outerMargin, height + 2*outerMargin, 1, 0x505d38);
    const tile = 100;
    for (let y = 0; y < height; y += tile) {
      for (let x = 0; x < width; x += tile) {
        const a = [x, 0, y], b = [Math.min(width, x + tile), 0, y];
        const c = [b[0], 0, Math.min(height, y + tile)], d = [x, 0, c[2]];
        const shade = Math.sin((x + y * 1.3) * 0.027) * 0.04;
        mesh.triangle(a, b, c, climate.groundColor2, 0.96 + shade);
        mesh.triangle(a, c, d, climate.groundColor2, 0.93 - shade);
      }
    }
    const {channel, lakes, fields, houses, props} = world.previewGeometry;
    if (channel) {
      const r = channel.width / 2;
      mesh.ribbon(channel.points, -r-10, r+10, 0.15, 0xc7ad71);
      mesh.ribbon(channel.points, -r, r, 0.3, 0x408eaa);
      mesh.ribbon(channel.points, -r+8, r-10, 0.4, 0x367e9a);
      mesh.ribbon(channel.points, -r+3, -r+5, 0.5, 0x8ec4c1);
      mesh.ribbon(channel.points, r-7, r-5, 0.5, 0x71b5b7);
      bridge(mesh, channel.crossing, channel.width);
    }
    for (const lake of lakes) {
      for (const {x, y, r} of lake) mesh.taper(x, y, 0.12, r+6, r+6, 0, 0xc7ad71, 18);
      for (const {x, y, r} of lake) mesh.taper(x, y, 0.4, r, r, 0, 0x3b8da4, 18);
    }
    for (const {x, y, w, h} of fields) {
      mesh.box(x+w/2, y+h/2, 0.1, w, h, 0.4, 0xa28a56);
      for (let dx = 9; dx < w-5; dx += 13) {
        mesh.box(x+dx, y+h/2, 0.5, 5, h-9, 1.6, 0x7a7847);
        for (let dy = 8; dy < h-5; dy += 14) mesh.taper(x+dx, y+dy, 1, 3, 1, 7, 0x607c43, 4);
      }
    }
    for (const p of houses) house(mesh, p);
    for (const p of props) {
      if (p.kind.startsWith('tree_')) tree(mesh, p.x, p.y, p.scale);
      else if (p.kind === 'boulder') mesh.taper(p.x, p.y, 0, 19 * p.scale, 10 * p.scale, 16 * p.scale, 0x8a8572, 6);
      else if (p.kind === 'decor_rock') mesh.taper(p.x, p.y, 0, 5, 3, 4, 0x9f9676, 5);
      else if (p.kind === 'decor_flower') mesh.taper(p.x, p.y, 0, 3, 2, 6, 0xc4aa63, 4);
      else mesh.taper(p.x, p.y, 0, 6, 1, 7, 0x788b4f, 4);
    }
    for (const clue of world.interactables) {
      const {x, y, type} = clue;
      if (type === 'tree') tree(mesh, x, y, 1.2);
      if (type === 'soil') {
        mesh.taper(x, y, 0.4, 23, 19, 4, world.location.soilColor, 9, 0.77);
        mesh.taper(x+4, y-3, 4.5, 13, 12, 0.4, 0xbf6946, 6, 0.72);
      }
      if (type === 'sunstick') {
        const end = shadowEnd(x, y, clue.clue.shadow);
        const length = end.y - y;
        mesh.box(x, (y + end.y)/2, 0.04, 24, Math.abs(length) + 25, 0.08, 0xc4b78b);
        mesh.box(x, y + length/2, 0.23, 6, Math.abs(length), 0.14, 0x38462f);
        mesh.box(x, end.y, 0.26, 13, 1.3, 0.14, 0x38462f);
        mesh.taper(x, y, 0, 3, 2, STICK_HEIGHT, 0xe9dfc1, 7);
        mesh.taper(x, y, STICK_HEIGHT-8, 2.3, 2, 6, 0xc05d43, 7);
      }
    }
    return mesh.vertices;
  }

  GS.Region3DGeometry = {
    project, groundPoint, screenVector, shadowEnd, landscape, explorer,
    STICK_HEIGHT, GROUND_SCALE, HEIGHT_SCALE, COS_YAW, SIN_YAW, NORTH_ANGLE,
  };
})(typeof module !== 'undefined' && module.exports ? module.exports : (window.GS = window.GS || {}));
