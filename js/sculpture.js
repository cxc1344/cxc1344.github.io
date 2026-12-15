/**
 * Bix, an offline WebGL product viewer.
 * The same mesh drives assembly, disassembly, wire view and pointer rotation.
 */
(() => {
  'use strict';
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  const { sin, cos } = Math;

  async function decode(spec) {
    if (!spec || !window.DecompressionStream) return null;
    const data = Uint8Array.from(atob(spec.payload), (c) => c.charCodeAt(0));
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    let p = 0;
    const restore = (count, stride) => {
      const raw = new Uint8Array(count * stride);
      for (let i = 0; i < stride; i++) {
        for (let j = i; j < raw.length; j += stride) raw[j] = bytes[p++];
      }
      return raw;
    };
    const indexBuffer = (count) => {
      const idx = new Uint16Array(restore(count, 2).buffer);
      let n = 0;
      for (let i = 0; i < count; ++i) {
        const d = idx[i];
        n += (d >>> 1) ^ -(d & 1);
        idx[i] = n;
      }
      return idx;
    };
    const vertices = restore(spec.v, 14);
    const triangles = indexBuffer(spec.t),
      wires = indexBuffer(spec.l);
    if (p !== bytes.length) throw new Error('Bix mesh length mismatch');
    const head = new Float32Array(16);
    for (let i = 0; i < 16; ++i) head[(i % 4) * 4 + (i >> 2)] = spec.head[i];
    return { vertices, triangles, wires, head, groups: spec.groups, rest: spec.rest };
  }

  // Group information comes from the mesh itself. Each group has a contiguous
  // range of triangle and line indices in the exported file.
  function measure(mesh) {
    if (mesh.parts) return mesh.parts;
    const { vertices, triangles, wires, groups } = mesh;
    const xyz = new Int16Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 2);
    const count = vertices.length / 14;
    const parts = groups.map((name, id) => ({
      id,
      name,
      lo: [Infinity, Infinity, Infinity],
      hi: [-Infinity, -Infinity, -Infinity],
      vertices: 0,
      radius: 0,
      first: 0,
      length: 0,
      wireFirst: 0,
      wireLength: 0,
    }));
    for (let i = 0; i < count; i++) {
      const part = parts[vertices[14 * i + 11]];
      part.vertices++;
      for (let a = 0; a < 3; a++) {
        const v = xyz[7 * i + a] / 8190;
        part.lo[a] = Math.min(part.lo[a], v);
        part.hi[a] = Math.max(part.hi[a], v);
      }
    }
    for (const p of parts) p.center = p.lo.map((v, a) => (v + p.hi[a]) * 0.5);
    for (let i = 0; i < count; i++) {
      const part = parts[vertices[14 * i + 11]];
      const x = xyz[7 * i] / 8190 - part.center[0],
        y = xyz[7 * i + 1] / 8190 - part.center[1],
        z = xyz[7 * i + 2] / 8190 - part.center[2];
      part.radius = Math.max(part.radius, Math.sqrt(x * x + y * y + z * z));
    }
    for (let i = 0; i < triangles.length; i += 3) {
      const p = parts[vertices[triangles[i] * 14 + 11]];
      if (!p.length) p.first = i;
      p.length += 3;
    }
    for (let i = 0; i < wires.length; i += 2) {
      const p = parts[vertices[wires[i] * 14 + 11]];
      if (!p.wireLength) p.wireFirst = i;
      p.wireLength += 2;
    }
    mesh.parts = parts;
    return parts;
  }

  // Resolve a tap on the exploded model, including occlusion. Project once per
  // tap, in CSS pixels. This also works when WebGL / readPixels is unavailable.
  function pick(mesh, state, width, height, x, y) {
    const { basis: r, offsets: d, center: c } = pose(mesh, state);
    const { vertices, triangles } = mesh;
    const xyz = new Int16Array(vertices.buffer, vertices.byteOffset, vertices.byteLength / 2);
    const scale = Math.min(width, height * 1.28) / viewDistance(state);
    const count = vertices.length / 14;
    const p = new Float32Array(count * 3);
    for (let i = 0; i < count; ++i) {
      const g = vertices[i * 14 + 11] * 3,
        k = i * 7,
        j = i * 3;
      const u = xyz[k] / 8190 + d[g] - c[0],
        v = xyz[k + 1] / 8190 + d[g + 1] - c[1],
        w = xyz[k + 2] / 8190 + d[g + 2] - c[2];
      p[j] = (u * r[0] + v * r[3] + w * r[6]) * scale + width * 0.5;
      p[j + 1] = height * 0.5 - (u * r[1] + v * r[4] + w * r[7]) * scale;
      p[j + 2] = u * r[2] + v * r[5] + w * r[8];
    }
    let best = -Infinity,
      id = -1;
    for (let i = 0; i < triangles.length; i += 3) {
      const a = 3 * triangles[i],
        b = 3 * triangles[i + 1],
        k = 3 * triangles[i + 2];
      const ax = p[a],
        ay = p[a + 1],
        bx = p[b],
        by = p[b + 1],
        cx = p[k],
        cy = p[k + 1];
      if (
        x < Math.min(ax, bx, cx) ||
        x > Math.max(ax, bx, cx) ||
        y < Math.min(ay, by, cy) ||
        y > Math.max(ay, by, cy)
      )
        continue;
      const dx = bx - ax,
        dy = by - ay,
        h = cx - ax,
        v = cy - ay,
        det = dx * v - dy * h;
      if (det >= -1e-7) continue;
      const m = ((x - ax) * v - (y - ay) * h) / det,
        n = (dx * (y - ay) - dy * (x - ax)) / det;
      if (m < 0 || n < 0 || m + n > 1) continue;
      const depth = (1 - m - n) * p[a + 2] + m * p[b + 2] + n * p[k + 2];
      if (depth > best) {
        best = depth;
        id = vertices[triangles[i] * 14 + 11];
      }
    }
    return id;
  }

  // The camera is orthographic. The rig remains fixed while the material turns.
  function pose(mesh, state) {
    const [start, tilt, roll] = mesh.rest;
    const { turn, lift, open, flutter = 0 } = state;
    const a = start + turn,
      b = tilt + lift,
      c = roll + open * 0.052;
    const f = [sin(a) * cos(b), -cos(a) * cos(b), sin(b)];
    const r = [cos(a), sin(a), 0],
      u = [-sin(a) * sin(b), cos(a) * sin(b), cos(b)];
    const basis = new Float32Array(9);
    for (let j = 0; j < 3; ++j) {
      basis[3 * j] = cos(c) * r[j] + sin(c) * u[j];
      basis[3 * j + 1] = cos(c) * u[j] - sin(c) * r[j];
      basis[3 * j + 2] = f[j];
    }
    // Part offsets are relative to the uncut model. Each position also works in reverse.
    const path = [
      [-0.2, -0.9, -0.12],
      [-0.97, -2.19, -0.79],
      [-1.4, -1.28, 0.58],
      [-0.94, -0.82, 1.1],
      [1.18, -1.21, -0.8],
      [0.15, -0.64, 1.13],
      [0, 0, 0],
      [0, 0.14, 0],
      [0, 0.86, 0],
      [0, 1.5, 0],
      [0, 2.17, 0],
      [0, 2.77, 0],
      [-0.53, -0.95, -0.73],
      [-0.44, 0.11, -1.13],
      [-0.28, 1.28, -0.97],
      [-1.12, 0.33, 1.34],
      [0.56, -0.86, -0.88],
      [0.59, 0.23, -1.25],
      [0.34, 1.43, -0.97],
      [1.04, 0.71, 1.14],
    ];
    const offsets = new Float32Array(path.length * 3);
    for (let i = 0; i < path.length; ++i) {
      for (let j = 0; j < 3; ++j) offsets[i * 3 + j] = path[i][j] * open;
    }
    const center = [0.22 - 0.14 * open, 0.47 + 0.09 * open, 0.47 - 0.07 * open];
    if (state.component && state.magnify > 0) {
      const { component: p, magnify: k } = state;
      for (let j = 0; j < 3; j++) center[j] += (p.center[j] + offsets[3 * p.id + j] - center[j]) * k;
    }
    return { basis, offsets, flutter, center };
  }

  // A little extra headroom for steep angles and moving wings.
  function viewDistance({ open, turn, lift, flutter = 0, component, magnify = 0 }) {
    const whole =
      (7.5 + 5.12 * open) *
      (1 +
        0.168 * Math.abs(sin(turn * 0.5)) +
        0.412 * Math.max(0, lift) +
        0.086 * Math.max(0, -lift) +
        0.31 * Math.abs(flutter));
    return component ? whole + (component.radius * 3.08 - whole) * magnify : whole;
  }
  const vert = `#version 300 es
    precision highp float;
    layout(location=0) in vec3 xyz;
    layout(location=1) in vec3 normal;
    layout(location=2) in vec2 occlusion;
    layout(location=3) in vec2 id;
    uniform mat3 camera;
    uniform int selected;
    uniform mat4 faceFrame;
    uniform vec3 displacement[20];
    uniform vec3 center;
    uniform float exploded;
    uniform float flap;
    uniform vec2 zoom;
    out vec3 n;
    out vec3 world;
    out vec3 viewPos;
    out vec2 uv;
    out float ao;
    flat out int mat, part;
    void main() {
      mat = int(id.y);
      part = int(id.x);
      vec3 pos = xyz / 8190.;
      world = pos;
      uv = (faceFrame * vec4(pos,1.)).xz;
      if(mat==3 && (mat3(faceFrame)*normal).y > -.05) mat=1;
      vec3 normal0 = normal;
      if (part == 15 || part == 19) {
        float side = part == 15 ? -1. : 1.;
        float k = side * flap * (1. - exploded);
        mat2 wing = mat2(cos(k),sin(k),-sin(k),cos(k));
        vec2 hinge = vec2(side*.70,1.01);
        pos.xz = wing * (pos.xz - hinge) + hinge;
        normal0.xz = wing * normal0.xz;
      }
      n = camera * normalize(normal0);
      ao = mix(occlusion.x,occlusion.y,smoothstep(0.,.46,exploded));
      viewPos = camera * (pos + displacement[part] - center);
      float z = -viewPos.z*.095;
      if (selected>=0) z = z*.44+(part==selected ? -.48 : .48);
      gl_Position = vec4(viewPos.xy * zoom, z, 1.);
    }`;

  const frag = `#version 300 es
    precision highp float;
    precision highp int;
    in vec3 n;
    in vec3 world;
    in vec3 viewPos;
    in vec2 uv;
    in float ao;
    flat in int mat, part;
    uniform vec3 finish;
    uniform float metal;
    uniform float blink;
    uniform vec2 gaze;
    uniform int wire;
    uniform bool dark;
    uniform int selected;
    uniform float dim;
    out vec4 color;

    float edge(float pos, float a, float width) {
      return smoothstep(a-width, a+width, pos);
    }
    float panel(vec2 r, vec2 wh, float softness) {
      vec2 d = abs(r)-wh;
      return 1.-smoothstep(-softness, softness, max(d.x,d.y));
    }
    float grain(vec2 x) {
      return fract(52.982 * fract(dot(x,vec2(.06711056, .00583715))))-.5;
    }
    // A bright ceiling, a pair of elongated strips and a neutral bounce card.
    vec3 room(vec3 r, float blur) {
      float t = r.y+.12*r.x;
      float roof = edge(t,.44,.36) * .32 + .105;
      float floorBounce = 1.-edge(t,-.58,.18);
      vec3 L = vec3(.89,.93,1.)*roof + vec3(1.,.95,.91)*floorBounce*.188;
      float clip = 1.-edge(r.z,.53,blur);
      float left = panel(vec2(r.x+.53,t-.644),vec2(.345,.197),blur*.72) * clip;
      float side = panel(vec2(r.z-.06,r.y-.37),vec2(.24,.57),blur) * edge(r.x,.13,.22);
      float strip = panel(vec2(r.z-.22,r.y-.08),vec2(.076,.69),blur*.45) * (1.-edge(r.x,-.05,.22));
      float top = panel(vec2(r.z-.077,r.x-.44),vec2(.102,.455),blur*.5) * edge(r.y,.25,.18);
      float rim = panel(vec2(r.y-.02,r.x-.33),vec2(.646,.57),blur*.54) * (1.-edge(r.z,-.682,blur*.36));
      L += vec3(1.,.972,.952)*(left*.682+top*.424);
      L += vec3(.9,.94,1.)*(side*.781+strip*.635+rim*.62);
      return L;
    }
    float roundedBox(vec2 p, vec2 b, float radius) {
      vec2 d=abs(p)-b+radius;
      return min(max(d.x,d.y),0.)+length(max(d,0.))-radius;
    }
    vec3 display(vec3 base, vec3 normal, vec3 r, float fr) {
      vec2 p = uv;
      float pixel = max(.0025, fwidth(uv.x)*.49);
      vec2 eyePos = vec2(abs(p.x - gaze.x)-.457,p.y-.114-gaze.y);
      float h = mix(.208,.032,blink);
      float eye = roundedBox(eyePos,vec2(.104,h),min(h,.089));
      vec2 cheeks = vec2(abs(p.x)-.694,p.y+.134);
      float blush = roundedBox(cheeks,vec2(.103,.04),.024);
      vec2 mouthP = vec2(abs(p.x),p.y+.136);
      float mouth = max(abs(length(mouthP)-.125)-.029, mouthP.y+.042);
      mouth=min(mouth,length(mouthP-vec2(.117,-.046))-.029);
      float shape = min(eye,mouth);
      float lit = 1.-smoothstep(-pixel,pixel,shape);
      float pink = 1.-smoothstep(-pixel,pixel,blush);
      float hot = exp(-max(0.,shape)*21.);
      vec2 cell = fract((p+.003)*vec2(23.,23.))-.5;
      float dots = 1.-smoothstep(.329,.53,max(abs(cell.x),abs(cell.y)));
      float reflection = panel(vec2(normal.x+.75,normal.y-.307)+vec2(.25*normal.y,.09*normal.x),vec2(.35,.151),.09);
      vec3 screen = vec3(.019,.024,.034)+room(r,.08)*(.069+.43*fr);
      screen+=vec3(.17,.18,.21)*reflection*smoothstep(-.35,.93,p.y);
      screen+=vec3(.098,.105,.127)*smoothstep(.14,.22,p.y-.31*p.x)*smoothstep(.04,.962,p.y);
      screen+=.011*dots + vec3(.011,.018,.024)*smoothstep(.33,1.,-p.y);
      screen += hot * vec3(.158,.075,.027);
      screen = mix(screen, vec3(1.08,1.012,.885),lit*(.858+.142*dots));
      screen += vec3(1.,.33,.095)*pink*(.69+.31*dots);
      screen += vec3(.25,.054,.015)*exp(-max(0.,blush)*17.);
      return screen;
    }
    void main() {
      float visibility=(selected<0 || part==selected) ? 1. : 1.-dim;
      vec3 N=normalize(n);
      vec3 V=normalize(vec3(-viewPos.xy*.031,1.));
      vec3 R=reflect(-V,N);
      float facing=clamp(dot(N,V),0.,1.);
      float f=pow(1.-facing,3.5);
      float light=dot(N,normalize(vec3(-.42,.805,.46)));
      float oc=clamp(ao,0.,1.);
      float grain0=grain(gl_FragCoord.xy);
      bool coat = mat == 0 || mat == 7;
      if(wire>0){
        vec3 tint=coat ? (dark? vec3(1.,.61,.214):vec3(.935,.334,.082)) :
          (dark?vec3(.71,.80,.92):vec3(.114,.155,.207));
        vec3 paper=dark?vec3(.089,.1,.133):vec3(.97,.98,.99);
        float m=wire==2 ? .76 : .035 + .18*(1.-light)*.5+.19*(1.-ao)+f*.36;
        color=vec4(mix(paper,tint,m),1.)*visibility;
        return;
      }
      vec3 C;
      if(mat>=10) {
        float s=part==15?-1.:1.;
        vec3 wing=world-vec3(s*.703,1.436,1.014);
        vec3 axis=part==15?vec3(-.391,1.699,1.284):vec3(1.535,1.604,.810);
        float along=dot(wing,axis)/dot(axis,axis);
        float side=dot(wing,normalize(cross(axis,vec3(-.69,.758,-.098))));
        float ray=along+side*.262+.063*R.x;
        float shine=panel(vec2(ray-.64,0.),vec2(.107,1.),.129);
        float etch=exp(-abs(ray-.53)*156.) + exp(-abs(ray-.499)*184.);
        vec3 ice=mix(vec3(.681,.801,.875),vec3(.921,.960,.978),smoothstep(.01,.97,along));
        ice+=vec3(.026,.018,.018)*sin(vec3(2.,4.,7.)+ray*8.);
        float fine = (1.-smoothstep(.0,.031,abs(side))) * (1.-smoothstep(.26,.76,along));
        C=ice+etch*.071+shine*.168+fine*.09;
        float fillet = smoothstep(.045,.172,abs(side))*(1.-smoothstep(.47,.66,along));
        C-=fillet*vec3(.078,.048,.01);
        C=mix(C,clamp(room(R,.102)*.764+vec3(.11,.16,.21),0.,1.),.098+f*.801);
        C+=vec3(.046,.027,.021)*max(0.,sin(ray*18.));
        C+=.127*(1.-smoothstep(.035,.059,abs(facing-.632)));
        if(mat!=10) C=mix(C,vec3(.95,1.,1.),.54);
        if(dark) C*=vec3(.73,.8,.88);
      } else if(mat==3) {
        C=display(vec3(0.),N,R,f);
      } else if(coat) {
        vec3 base=mat==0 ? finish : vec3(1.,.717,.198);
        float lambert=.612+.372*(light*.5+.5)+.156*max(0.,light);
        vec3 env=room(R,.159);
        C=base*lambert + .057*env;
        C+=vec3(.085,.097,.09)*edge(N.y,.59,.47);
        C*=mix(vec3(1.08,.72,.525),vec3(1.),edge(light,.025,.469));
        C+=.13*vec3(1.,.7,.35)*max(0.,-N.y);
        vec3 metallic=base*(.236+.67*env)+env*.09;
        C=mix(C,metallic,metal);
        float highlight = length(vec2((N.y-.644)*2.3, N.x+.373));
        C+=max(vec3(0.),room(R,.13)-.43)*.432+f*room(R,.112)*.38;
        C+=vec3(.32,.29,.29)*pow(max(0.,1.-highlight),2.);
        C+=vec3(.13,.086,.019)*max(-N.y,0.)*smoothstep(.4,.91,dot(V,N));
        
        C+=vec3(1.,.939,.825)*.160*pow(max(0.,dot(R,normalize(vec3(-.49,.889,.316)))),66.);
        C*=.165+.835*pow(oc,.94);
        C+=grain0*.036;
      } else {
        bool rim = mat==2 || mat==4 || mat==9;
        bool rubber=mat==1 || mat==8;
        vec3 env=room(R,rubber?.35:rim?.105:.175);
        float reflectivity=mat==4?.77:mat==9?.635:mat==2?.34:mat==5?.168:rubber?.054:.212;
        C=vec3(.066,.074,.087)*(.37+.62*max(0.,light));
        C+=env*reflectivity;
        C+=vec3(.416,.456,.495)*f*(.61+.412*env);
        C+=max(vec3(0.),room(R,.077)-.528)*(rubber?.08:mat==6?.388:.271);
        C+=vec3(.158,.126,.05)*pow(max(-N.y,0.),9.)*max(N.x,0.);
        C*=.22+.78*oc;
        C+=grain0*(rubber?.03:.019);
      }
      color=vec4(C,1.)*visibility;
    }`;

  function renderer(canvas, mesh) {
    const gl = canvas.getContext('webgl2', {
      alpha: true,
      antialias: true,
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
    });
    if (!gl) return null;
    const program = gl.createProgram();
    function attach(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader));
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER, vert);
    attach(gl.FRAGMENT_SHADER, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const uniforms = Object.fromEntries(
      [
        'camera',
        'faceFrame',
        'displacement',
        'center',
        'exploded',
        'flap',
        'zoom',
        'finish',
        'metal',
        'blink',
        'gaze',
        'wire',
        'dark',
        'selected',
        'dim',
      ].map((n) => [n, gl.getUniformLocation(program, n)])
    );
    const buffer = (kind, data) => {
      const b = gl.createBuffer();
      gl.bindBuffer(kind, b);
      gl.bufferData(kind, data, gl.STATIC_DRAW);
      return b;
    };
    buffer(gl.ARRAY_BUFFER, mesh.vertices);
    const attribute = (i, n, type, normalized, offset) => {
      gl.vertexAttribPointer(i, n, type, normalized, 14, offset);
      gl.enableVertexAttribArray(i);
    };
    attribute(0, 3, gl.SHORT, false, 0);
    attribute(1, 3, gl.BYTE, true, 6);
    attribute(2, 2, gl.UNSIGNED_BYTE, true, 9);
    attribute(3, 2, gl.UNSIGNED_BYTE, false, 11);
    const triangles = buffer(gl.ELEMENT_ARRAY_BUFFER, mesh.triangles);
    const wires = buffer(gl.ELEMENT_ARRAY_BUFFER, mesh.wires);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.depthFunc(gl.LEQUAL);
    gl.uniformMatrix4fv(uniforms.faceFrame, false, mesh.head);
    gl.clearColor(0, 0, 0, 0);
    const max = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE);
    return (state, width, height, dpr = 1) => {
      if (gl.isContextLost() || !width || !height) return;
      const dx = clamp(Math.round(width * dpr), 1, max),
        dy = clamp(Math.round(height * dpr), 1, max);
      if (canvas.width !== dx || canvas.height !== dy) {
        canvas.width = dx;
        canvas.height = dy;
      }
      gl.viewport(0, 0, dx, dy);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      const { basis, offsets, center, flutter } = pose(mesh, state);
      gl.uniformMatrix3fv(uniforms.camera, false, basis);
      gl.uniform3fv(uniforms.displacement, offsets);
      gl.uniform3fv(uniforms.center, center);
      const dist = viewDistance(state);
      const scale = (2 * Math.min(width, height * 1.28)) / dist;
      gl.uniform2f(uniforms.zoom, scale / width, scale / height);
      gl.uniform1f(uniforms.exploded, state.open);
      gl.uniform1f(uniforms.flap, flutter);
      gl.uniform1f(uniforms.blink, state.blink || 0);
      gl.uniform2fv(uniforms.gaze, state.gaze || [0, 0]);
      gl.uniform3fv(uniforms.finish, state.finish || [1, 0.405, 0.009]);
      gl.uniform1f(uniforms.metal, state.metal || 0);
      const dim = Math.min(1, (state.magnify || 0) * 2.8);
      const solo = dim === 1 && state.component;
      gl.uniform1i(uniforms.selected, dim > 0 ? state.component.id : -1);
      gl.uniform1f(uniforms.dim, dim);
      gl.uniform1i(uniforms.dark, state.dark ? 1 : 0);
      gl.uniform1i(uniforms.wire, state.wire ? 1 : 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
      if (state.wire) {
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.7, 1.7);
      }
      gl.drawElements(
        gl.TRIANGLES,
        solo ? solo.length : mesh.triangles.length,
        gl.UNSIGNED_SHORT,
        solo ? solo.first * 2 : 0
      );
      if (state.wire) {
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.uniform1i(uniforms.wire, 2);
        gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, wires);
        gl.drawElements(
          gl.LINES,
          solo ? solo.wireLength : mesh.wires.length,
          gl.UNSIGNED_SHORT,
          solo ? solo.wireFirst * 2 : 0
        );
      }
    };
  }
  window.BixStudio = { decode, renderer, pose, viewDistance, measure, pick };
})();
