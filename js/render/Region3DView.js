/* Opt-in 3D rendering. Phaser owns movement, collisions and game state. */
(function (GS) {
  'use strict';

  const geometry = GS.Region3DGeometry;
  const ICONS = { tree: '🌳', soil: '🟫', sunstick: '📏', npc: '…' };
  const MARK_HEIGHT = { tree: 82, soil: 10, sunstick: geometry.STICK_HEIGHT + 6, npc: 49 };
  const HEADINGS = { down: [1, 0], left: [0, 1], up: [-1, 0], right: [0, -1] };

  const VERTEX = `
    attribute vec3 a_position;
    attribute vec3 a_color;
    uniform vec2 u_center;
    uniform vec2 u_zoom;
    uniform vec3 u_origin;
    uniform vec2 u_heading;
    uniform vec2 u_tilt;
    uniform vec2 u_yaw;
    varying vec3 v_color;
    void main() {
      float x = a_position.x * u_heading.x - a_position.z * u_heading.y + u_origin.x - u_center.x;
      float y = a_position.y + u_origin.y;
      float z = a_position.x * u_heading.y + a_position.z * u_heading.x + u_origin.z - u_center.y;
      float right = x * u_yaw.x + z * u_yaw.y;
      float depth = z * u_yaw.x - x * u_yaw.y;
      gl_Position = vec4(right * u_zoom.x, (y * u_tilt.y - depth * u_tilt.x) * u_zoom.y,
        -(depth * u_tilt.y + y * u_tilt.x) / 3000.0, 1.0);
      v_color = a_color;
    }
  `;
  const FRAGMENT = `
    precision mediump float;
    uniform float u_day;
    varying vec3 v_color;
    void main() {
      vec3 night = v_color * vec3(0.48, 0.56, 0.69) + vec3(0.012, 0.025, 0.04);
      gl_FragColor = vec4(mix(night, v_color, u_day), 1.0);
    }
  `;

  function makeProgram(gl) {
    const compile = (type, source) => {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        const log = gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw new Error(log);
      }
      return shader;
    };
    const program = gl.createProgram();
    const shaders = [];
    try {
      shaders.push(compile(gl.VERTEX_SHADER, VERTEX));
      shaders.push(compile(gl.FRAGMENT_SHADER, FRAGMENT));
      shaders.forEach((shader) => gl.attachShader(program, shader));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
      return program;
    } catch (err) {
      gl.deleteProgram(program);
      throw err;
    } finally {
      shaders.forEach((shader) => gl.deleteShader(shader));
    }
  }

  class Region3DView {
    constructor(scene, onLost) {
      this.scene = scene;
      this.canvas = document.createElement('canvas');
      this.canvas.className = 'region3d-canvas';
      this.canvas.setAttribute('aria-hidden', 'true');
      this.gl = this.canvas.getContext('webgl', { alpha: false, antialias: true, depth: true });
      if (!this.gl) throw new Error('WebGL unavailable');
      this.program = makeProgram(this.gl);
      this.onLost = onLost;
      this.camera = {};
      this.markers = [];
      this.buffers = [];
      this.canvas.addEventListener('webglcontextlost', this.onLost);
    }

    mount(world) {
      const { gl, program, scene } = this;
      this.position = gl.getAttribLocation(program, 'a_position');
      this.color = gl.getAttribLocation(program, 'a_color');
      this.uniform = Object.fromEntries(['center', 'zoom', 'origin', 'heading', 'tilt', 'yaw', 'day']
        .map((name) => [name, gl.getUniformLocation(program, 'u_' + name)]));
      this.terrain = this._upload(geometry.landscape(world, scene.cfg.WORLD, GS.CLIMATES[world.location.climate]));
      this.setAppearance(scene.hero);
      this.residents = world.residents.map((npc) => ({ npc, mesh: this._upload(geometry.explorer(npc.appearance)) }));
      const hud = document.getElementById('indicators');
      for (const target of [...world.interactables, ...world.residents]) {
        const mark = document.createElement('span');
        mark.className = 'region3d-mark';
        mark.setAttribute('aria-hidden', 'true');
        mark.textContent = ICONS[target.type];
        hud.appendChild(mark);
        this.markers.push({ target, mark });
      }
      this.destination = document.createElement('span');
      this.destination.className = 'region3d-destination';
      this.destination.setAttribute('aria-hidden', 'true');
      this.destination.hidden = true;
      hud.appendChild(this.destination);
      this.compass = document.querySelector('#hud .compass');
      this.compassLabel = this.compass.getAttribute('aria-label');
      this.compass.setAttribute('aria-label', 'Pusula: sol üst kuzey');
      this.compass.style.transform = 'rotate(' + geometry.NORTH_ANGLE + 'rad)';
      gl.enable(gl.DEPTH_TEST);
      document.getElementById('game-container').appendChild(this.canvas);
      this.render(0, true);
    }

    _upload(vertices) {
      const gl = this.gl;
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
      const mesh = { buffer, count: vertices.length / 6 };
      this.buffers.push(mesh);
      return mesh;
    }

    setAppearance(appearance) {
      if (this.hero) {
        this.gl.deleteBuffer(this.hero.buffer);
        this.buffers.splice(this.buffers.indexOf(this.hero), 1);
      }
      this.hero = this._upload(geometry.explorer(appearance));
    }

    _draw(mesh, x, y, h = 0, heading = HEADINGS.down) {
      const { gl, uniform } = this;
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
      gl.vertexAttribPointer(this.position, 3, gl.FLOAT, false, 24, 0);
      gl.vertexAttribPointer(this.color, 3, gl.FLOAT, false, 24, 12);
      gl.uniform3f(uniform.origin, x, h, y);
      gl.uniform2f(uniform.heading, ...heading);
      gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
    }

    render(time, showMarkers) {
      const { scene, canvas, gl, camera, uniform } = this;
      const { width, height } = scene.scale;
      if (width < 1 || height < 1) return;
      const zoom = scene.cameras.main.zoom;
      camera.width = width;
      camera.height = height;
      camera.zoom = zoom;
      camera.x = scene.player.x + 30 * geometry.SIN_YAW;
      camera.y = scene.player.y - 30 * geometry.COS_YAW;
      // Limit the backing buffer on high-DPI tablets and phones.
      const density = Math.min(window.devicePixelRatio || 1, 1.5, Math.sqrt(1850000 / (width * height)));
      const pixelWidth = Math.max(1, Math.round(width * density));
      const pixelHeight = Math.max(1, Math.round(height * density));
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
        canvas.width = pixelWidth;
        canvas.height = pixelHeight;
      }
      gl.viewport(0, 0, pixelWidth, pixelHeight);
      gl.clearColor(0.17, 0.22, 0.14, 1);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.useProgram(this.program);
      gl.enableVertexAttribArray(this.position);
      gl.enableVertexAttribArray(this.color);
      gl.uniform2f(uniform.center, camera.x, camera.y);
      gl.uniform2f(uniform.zoom, 2 * zoom / width, 2 * zoom / height);
      gl.uniform2f(uniform.tilt, geometry.GROUND_SCALE, geometry.HEIGHT_SCALE);
      gl.uniform2f(uniform.yaw, geometry.COS_YAW, geometry.SIN_YAW);
      gl.uniform1f(uniform.day, scene.dayNight.lightLevel);
      this._draw(this.terrain, 0, 0);
      for (const { npc, mesh } of this.residents) this._draw(mesh, npc.x, npc.y);
      const moving = scene.player.body.speed > 5;
      const bob = moving ? 1.5 * (1 + Math.sin(time / 68)) : 0;
      this._draw(this.hero, scene.player.x, scene.player.y, bob, HEADINGS[scene.player.facing]);

      for (const { target, mark } of this.markers) {
        const point = this.projectTarget(target);
        mark.hidden = !showMarkers || point.x < 18 || point.x > width - 18 || point.y < 18 || point.y > height - 18;
        if (mark.hidden) continue;
        mark.style.left = point.x + 'px';
        mark.style.top = point.y + 'px';
        const inspected = target.inspected;
        mark.classList.toggle('inspected', inspected);
        mark.textContent = inspected ? '✓' : ICONS[target.type];
      }
      const dest = scene.touch.moveTo;
      this.destination.hidden = !showMarkers || !dest || !!dest.target;
      if (!this.destination.hidden) {
        const point = geometry.project(dest.x, dest.y, 0, camera);
        this.destination.style.left = point.x + 'px';
        this.destination.style.top = point.y + 'px';
      }
    }

    projectTarget(target) {
      return geometry.project(target.x, target.y, MARK_HEIGHT[target.type] || 0, this.camera);
    }

    groundPoint(x, y) {
      return geometry.groundPoint(x, y, this.camera);
    }

    screenVector(x, y) {
      return geometry.screenVector(x, y);
    }

    pickTarget(x, y) {
      let best = null, distance = 30;
      for (const { target } of this.markers) {
        const top = this.projectTarget(target);
        const base = geometry.project(target.x, target.y, 0, this.camera);
        const d = Math.hypot(x - top.x, y - Math.max(top.y, Math.min(y, base.y)));
        if (d < distance) {
          best = target;
          distance = d;
        }
      }
      return best;
    }

    destroy() {
      this.canvas.removeEventListener('webglcontextlost', this.onLost);
      this.markers.forEach(({ mark }) => mark.remove());
      this.destination?.remove();
      if (this.compass) {
        this.compass.style.removeProperty('transform');
        this.compass.setAttribute('aria-label', this.compassLabel);
      }
      this.buffers.forEach(({ buffer }) => this.gl.deleteBuffer(buffer));
      this.gl.deleteProgram(this.program);
      this.canvas.remove();
    }
  }

  GS.Region3DView = Region3DView;
})(window.GS = window.GS || {});
