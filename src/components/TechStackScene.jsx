import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import {
  BufferAttribute,
  BufferGeometry,
  CylinderGeometry,
  MathUtils,
  MeshStandardMaterial,
  Vector3,
} from 'three';

const layouts = {
  desktop: {
    cameraZ: 11,
    centerSize: 96,
    gap: 14,
    drift: 5,
    repel: 4,
    edge: 12,
    rings: {
      outer: { x: 0.4, y: 0.39, z: -0.65, phase: -0.5, size: 48 },
      middle: { x: 0.3, y: 0.3, z: 0, phase: 0.18, size: 52 },
      inner: { x: 0.2, y: 0.2, z: 0.65, phase: -0.24, size: 58 },
    },
  },
  tablet: {
    cameraZ: 11,
    centerSize: 84,
    gap: 12,
    drift: 3,
    repel: 3,
    edge: 10,
    rings: {
      outer: { x: 0.37, y: 0.39, z: -0.55, phase: -0.5, size: 42 },
      middle: { x: 0.3, y: 0.29, z: 0, phase: 0.18, size: 46 },
      inner: { x: 0.2, y: 0.2, z: 0.55, phase: -0.24, size: 50 },
    },
  },
  mobile: {
    cameraZ: 13,
    centerSize: 72,
    gap: 10,
    drift: 1.5,
    repel: 0,
    edge: 8,
    rings: {
      outer: { x: 0.35, y: 0.39, z: -0.4, phase: -0.52, size: 46 },
      middle: { x: 0.29, y: 0.3, z: 0, phase: 0.3, size: 46 },
      inner: { x: 0.22, y: 0.22, z: 0.4, phase: Math.PI / 2, size: 46 },
    },
  },
};

const ringOrder = ['outer', 'middle', 'inner'];
const cameraFov = 42;
const cameraHeight = (cameraZ, depth) =>
  2 * Math.tan((cameraFov * Math.PI) / 360) * (cameraZ - depth);
const worldPerPixel = (cameraZ, depth, canvasHeight) =>
  cameraHeight(cameraZ, depth) / canvasHeight;

function getMode(width) {
  if (width <= 520) return 'mobile';
  if (width <= 960) return 'tablet';
  return 'desktop';
}

// Viewport-relative density: narrow screens shrink badges, gaps, orbit
// spacing and the core mark so nothing overlaps or clips. Viewports at or
// above 700px keep the original desktop design untouched (density === 1).
function getDensity(width) {
  return Math.min(1, width / 700);
}

function getCandidateOffsets() {
  const offsets = [0];
  for (let step = 1; step <= 52; step += 1) {
    offsets.push(step * 0.06, -step * 0.06);
  }
  return offsets;
}

function layoutSkills(skills, width, height, mode) {
  const scale = getDensity(width);
  const baseSettings = layouts[mode];
  const settings = {
    ...baseSettings,
    centerSize: baseSettings.centerSize * scale,
    gap: baseSettings.gap * scale,
    drift: baseSettings.drift * scale,
    repel: baseSettings.repel * scale,
    edge: baseSettings.edge * scale,
  };
  // Every technology is laid out on every screen size; mobile/tablet
  // flags never hide skills anymore.
  const visibleSkills = skills;
  const occupied = [];
  const placements = [];
  const offsets = getCandidateOffsets();

  for (const ringName of ringOrder) {
    const ring = settings.rings[ringName];
    const members = visibleSkills.filter((skill) => skill.orbit === ringName);
    const radiusX = width * ring.x;
    const radiusY = height * ring.y;

    members.forEach((skill, index) => {
      const idealAngle = ring.phase + (Math.PI * 2 * index) / members.length;
      const badgeSize = ring.size * scale;
      const badgeRadius = (badgeSize * 1.12) / 2;
      const edgeSpace = badgeRadius + settings.drift + settings.repel + settings.edge;
      let placement;

      for (const offset of offsets) {
        const angle = idealAngle + offset;
        const x = width / 2 + Math.cos(angle) * radiusX;
        const y = height / 2 + Math.sin(angle) * radiusY;

        if (
          x < edgeSpace ||
          x > width - edgeSpace ||
          y < edgeSpace ||
          y > height - edgeSpace
        ) {
          continue;
        }

        const centerClearance =
          settings.centerSize / 2 +
          badgeRadius +
          settings.gap +
          settings.drift +
          settings.repel;
        if (Math.hypot(x - width / 2, y - height / 2) < centerClearance) {
          continue;
        }

        const overlaps = occupied.some((other) => {
          const separation =
            badgeRadius +
            other.badgeRadius +
            settings.gap +
            2 * settings.drift +
            2 * settings.repel;
          return Math.hypot(x - other.x, y - other.y) < separation;
        });
        if (overlaps) continue;

        placement = { skill, ringName, ring, size: badgeSize, x, y, badgeRadius };
        break;
      }

      if (placement) {
        occupied.push(placement);
        placements.push(placement);
      } else {
        // Fall back to the ideal ring position so every technology
        // remains visible even on narrow viewports.
        const angle = idealAngle;
        const fallback = {
          skill,
          ringName,
          ring,
          size: badgeSize,
          x: width / 2 + Math.cos(angle) * radiusX,
          y: height / 2 + Math.sin(angle) * radiusY,
          badgeRadius,
        };
        occupied.push(fallback);
        placements.push(fallback);
      }
    });
  }

  return {
    placements: placements.map((item) => {
      const scale = worldPerPixel(settings.cameraZ, item.ring.z, height);
      return {
        ...item,
        position: [
          (item.x - width / 2) * scale,
          (height / 2 - item.y) * scale,
          item.ring.z,
        ],
        worldPerPixel: scale,
        screenPosition: [item.x, item.y],
      };
    }),
    rings: ringOrder.map((name) => {
      const ring = settings.rings[name];
      const scale = worldPerPixel(settings.cameraZ, ring.z, height);
      return {
        key: name,
        x: width * ring.x * scale,
        y: height * ring.y * scale,
        z: ring.z - 0.08,
      };
    }),
    settings,
  };
}

function StarField({ width, height, cameraZ, reduceMotion }) {
  const pointsRef = useRef();
  const geometry = useMemo(() => {
    const count = 88;
    const depth = -2.2;
    const scale = worldPerPixel(cameraZ, depth, height);
    const values = new Float32Array(count * 3);

    for (let index = 0; index < count; index += 1) {
      values[index * 3] = (Math.random() * width - width / 2) * scale;
      values[index * 3 + 1] = (height / 2 - Math.random() * height) * scale;
      values[index * 3 + 2] = depth;
    }

    const geom = new BufferGeometry();
    geom.setAttribute('position', new BufferAttribute(values, 3));
    return geom;
  }, [cameraZ, height, width]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame(({ clock }) => {
    if (pointsRef.current && !reduceMotion) {
      pointsRef.current.rotation.z = Math.sin(clock.elapsedTime * 0.08) * 0.008;
    }
  });

  return (
    <points ref={pointsRef} geometry={geometry} frustumCulled={false}>
      <pointsMaterial
        color="#A1A1AA"
        size={1.15}
        sizeAttenuation={false}
        transparent
        opacity={0.42}
        depthWrite={false}
      />
    </points>
  );
}

function OrbitRing({ x, y, z }) {
  const lineRef = useRef();
  const geometry = useMemo(() => {
    const segments = 96;
    const values = new Float32Array(segments * 3);
    for (let index = 0; index < segments; index += 1) {
      const angle = (index / segments) * Math.PI * 2;
      values[index * 3] = Math.cos(angle) * x;
      values[index * 3 + 1] = Math.sin(angle) * y;
      values[index * 3 + 2] = z;
    }
    const geom = new BufferGeometry();
    geom.setAttribute('position', new BufferAttribute(values, 3));
    return geom;
  }, [x, y, z]);

  useEffect(() => {
    lineRef.current?.computeLineDistances();
    return () => geometry.dispose();
  }, [geometry]);

  return (
    <lineLoop ref={lineRef} geometry={geometry}>
      <lineDashedMaterial
        color="#71717A"
        dashSize={0.07}
        gapSize={0.055}
        transparent
        opacity={0.22}
      />
    </lineLoop>
  );
}

function CentralMark({ size, cameraZ, canvasHeight, centralGroupRef }) {
  const depth = 0.72;
  const scale = worldPerPixel(cameraZ, depth, canvasHeight);
  const diameter = size * scale;

  return (
    <group ref={centralGroupRef} position={[0, 0, depth]}>
      <mesh>
        <sphereGeometry args={[diameter / 2, 24, 24]} />
        <meshStandardMaterial
          color="#1B1B1B"
          metalness={0.74}
          roughness={0.3}
          emissive="#0D2B66"
          emissiveIntensity={0.28}
        />
      </mesh>
    </group>
  );
}

function TechBadge({
  skill,
  position,
  screenPosition,
  size,
  worldPerPixel: pixelScale,
  pointer,
  canvasSize,
  settings,
  reduceMotion,
  groupRefs,
  hoverMapRef,
  sharedGeometry,
  bodyMaterial,
  rimMaterial,
}) {
  const groupRef = useRef();
  const depthRef = useRef(position[2]);
  const radius = (size * pixelScale) / 2;
  const thickness = Math.max(pixelScale * 5, 0.025);

  useEffect(() => {
    groupRefs.current[skill.name] = groupRef.current;
    return () => { delete groupRefs.current[skill.name]; };
  }, [groupRefs, skill.name]);

  useFrame(({ clock }, delta) => {
    if (!groupRef.current) return;

    const time = clock.elapsedTime;
    const motion = reduceMotion ? 0 : 1;
    const drift = settings.drift * motion;
    const floatX = Math.sin(time * 0.7 + skill.name.length) * drift * 0.45;
    const floatY = Math.cos(time * 0.55 + skill.name.length * 0.8) * drift;
    let repelX = 0;
    let repelY = 0;

    if (settings.repel && pointer.current.active && !reduceMotion) {
      const pointerX = ((pointer.current.x + 1) / 2) * canvasSize.width;
      const pointerY = ((1 - pointer.current.y) / 2) * canvasSize.height;
      const dx = screenPosition[0] - pointerX;
      const dy = screenPosition[1] - pointerY;
      const distance = Math.hypot(dx, dy);
      const influence = Math.max(0, 1 - distance / 105);
      const push = influence * settings.repel;
      if (distance > 0) {
        repelX = (dx / distance) * push;
        repelY = (dy / distance) * push;
      }
    }

    const hovered = Boolean(hoverMapRef.current[skill.name]);
    const targetDepth = position[2] + (!reduceMotion && hovered ? 0.035 : 0);
    depthRef.current = MathUtils.damp(depthRef.current, targetDepth, 8, delta);
    groupRef.current.position.set(
      position[0] + (floatX + repelX) * pixelScale,
      position[1] + (floatY + repelY) * pixelScale,
      depthRef.current + Math.sin(time * 0.42 + skill.name.length) * 0.018 * motion,
    );

    const tilt = reduceMotion ? 0 : 0.025;
    groupRef.current.rotation.y = Math.sin(time * 0.35 + skill.name.length) * tilt;
    groupRef.current.rotation.x = Math.cos(time * 0.31 + skill.name.length) * tilt;
  });

  return (
    <group ref={groupRef} position={position}>
      <mesh
        geometry={sharedGeometry}
        material={bodyMaterial}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[radius, thickness, radius]}
      />
      <mesh
        geometry={sharedGeometry}
        material={rimMaterial}
        position={[0, 0, thickness * 0.45]}
        rotation={[Math.PI / 2, 0, 0]}
        scale={[radius * 0.9, thickness * 0.18, radius * 0.9]}
      />
    </group>
  );
}

function SceneContents({
  skills,
  pointerRef,
  reduceMotion,
  onLayoutChange,
  centralOverlayRef,
  badgeOverlayRefs,
  hoverMapRef,
}) {
  const rootRef = useRef();
  const centralGroupRef = useRef();
  const badgeGroupRefs = useRef({});
  const posCacheRef = useRef({});
  const projVec = useMemo(() => new Vector3(), []);
  const { camera, size, invalidate } = useThree();
  const mode = getMode(size.width);
  const scale = getDensity(size.width);
  const baseSettings = layouts[mode];
  const settings = {
    ...baseSettings,
    centerSize: baseSettings.centerSize * scale,
    gap: baseSettings.gap * scale,
    drift: baseSettings.drift * scale,
    repel: baseSettings.repel * scale,
    edge: baseSettings.edge * scale,
  };

  const layout = useMemo(
    () => layoutSkills(skills, size.width, size.height, mode),
    [mode, size.height, size.width, skills],
  );

  // Share 1 geometry + 2 materials across all 25 badges
  const sharedGeometry = useMemo(() => new CylinderGeometry(1, 1, 1, 28), []);
  const bodyMaterial = useMemo(() => new MeshStandardMaterial({
    color: '#1B1B1B',
    metalness: 0.68,
    roughness: 0.32,
    emissive: '#0D2B66',
    emissiveIntensity: 0.2,
  }), []);
  const rimMaterial = useMemo(() => new MeshStandardMaterial({
    color: '#2A2A2A',
    metalness: 0.55,
    roughness: 0.42,
    transparent: true,
    opacity: 0.5,
  }), []);

  useEffect(() => () => {
    sharedGeometry.dispose();
    bodyMaterial.dispose();
    rimMaterial.dispose();
  }, [sharedGeometry, bodyMaterial, rimMaterial]);

  useEffect(() => {
    onLayoutChange({
      centerSize: settings.centerSize,
      placements: layout.placements.map((item) => ({
        skill: item.skill,
        size: item.size,
      })),
    });
    invalidate();
  }, [layout.placements, onLayoutChange, settings.centerSize, invalidate]);

  useFrame((_, delta) => {
    const motion = reduceMotion || !pointerRef.current.active ? 0 : 1;
    const scale = worldPerPixel(settings.cameraZ, 0, size.height);
    const targetX = pointerRef.current.x * scale * 3 * motion;
    const targetY = pointerRef.current.y * scale * 3 * motion;

    camera.position.x = MathUtils.damp(camera.position.x, targetX, 2.4, delta);
    camera.position.y = MathUtils.damp(camera.position.y, targetY, 2.4, delta);
    camera.position.z = settings.cameraZ;
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    if (rootRef.current) {
      rootRef.current.rotation.y = MathUtils.damp(
        rootRef.current.rotation.y,
        pointerRef.current.x * 0.01 * motion,
        2.2,
        delta,
      );
      rootRef.current.rotation.x = MathUtils.damp(
        rootRef.current.rotation.x,
        -pointerRef.current.y * 0.008 * motion,
        2.2,
        delta,
      );
      rootRef.current.updateMatrixWorld(true);
    }

    const projectNode = (key, group, el) => {
      if (!group || !el) return;
      projVec.setFromMatrixPosition(group.matrixWorld).project(camera);
      const x = (projVec.x * 0.5 + 0.5) * size.width;
      const y = (-projVec.y * 0.5 + 0.5) * size.height;
      const prev = posCacheRef.current[key];
      if (!prev || Math.abs(prev.x - x) > 0.25 || Math.abs(prev.y - y) > 0.25) {
        el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%)`;
        posCacheRef.current[key] = { x, y };
      }
    };

    projectNode('__center__', centralGroupRef.current, centralOverlayRef.current);
    for (let i = 0; i < layout.placements.length; i += 1) {
      const name = layout.placements[i].skill.name;
      projectNode(name, badgeGroupRefs.current[name], badgeOverlayRefs.current[name]);
    }
  });

  const centerScale = worldPerPixel(settings.cameraZ, 0.72, size.height);
  const centerDepth = 0.72;
  const centerSize = settings.centerSize;

  return (
    <>
      <ambientLight intensity={0.78} />
      <pointLight position={[-5, 5, 7]} intensity={16} color="#F5F5F5" distance={18} />
      <pointLight position={[5, -4, 4]} intensity={5} color="#A1A1AA" distance={15} />
      <StarField
        width={size.width}
        height={size.height}
        cameraZ={settings.cameraZ}
        reduceMotion={reduceMotion}
      />
      <group ref={rootRef}>
        {layout.rings.map((ring) => (
          <OrbitRing key={ring.key} {...ring} />
        ))}
        <CentralMark
          size={centerSize}
          cameraZ={settings.cameraZ}
          canvasHeight={size.height}
          centralGroupRef={centralGroupRef}
        />
        {layout.placements.map((item) => (
          <TechBadge
            key={item.skill.name}
            skill={item.skill}
            position={item.position}
            screenPosition={item.screenPosition}
            size={item.size}
            worldPerPixel={item.worldPerPixel}
            pointer={pointerRef}
            canvasSize={size}
            settings={settings}
            reduceMotion={reduceMotion}
            groupRefs={badgeGroupRefs}
            hoverMapRef={hoverMapRef}
            sharedGeometry={sharedGeometry}
            bodyMaterial={bodyMaterial}
            rimMaterial={rimMaterial}
          />
        ))}
      </group>
      <mesh position={[0, 0, centerDepth - 0.12]}>
        <sphereGeometry args={[centerSize * centerScale * 0.62, 20, 20]} />
        <meshBasicMaterial color="#F5F5F5" transparent opacity={0.018} />
      </mesh>
    </>
  );
}

function SceneReady({ onReady }) {
  const hasReportedReady = useRef(false);

  useFrame(() => {
    if (hasReportedReady.current) return;
    hasReportedReady.current = true;
    onReady();
  }, -1);

  return null;
}

function SceneUnavailable({ onFailure }) {
  const fallbackRef = useRef(null);

  useEffect(() => {
    const canvas = fallbackRef.current?.parentElement;
    if (!(canvas instanceof HTMLCanvasElement)) {
      onFailure();
      return;
    }

    let context;
    try {
      context = canvas.getContext('webgl2');
    } catch (error) {
      console.error('Unable to verify WebGL2 support for the Tech Stack scene.', error);
      onFailure();
      return;
    }

    if (!context || context.isContextLost()) onFailure();
  }, [onFailure]);

  return <span ref={fallbackRef} aria-hidden="true" />;
}

export default function TechStackScene({ skills, pointerRef, reduceMotion, inView, onReady, onFailure }) {
  const width = typeof window === 'undefined' ? 1000 : window.innerWidth;
  const mode = getMode(width);
  const centerSize = layouts[mode].centerSize * getDensity(width);
  const [overlayData, setOverlayData] = useState({ centerSize, placements: [] });
  const centralOverlayRef = useRef(null);
  const badgeOverlayRefs = useRef({});
  const hoverMapRef = useRef({});

  return (
    <div className="tech-scene">
      <Canvas
        className="tech-orbit-canvas"
        camera={{ position: [0, 0, layouts[mode].cameraZ], fov: cameraFov, near: 0.1, far: 60 }}
        frameloop={!inView ? 'never' : reduceMotion ? 'demand' : 'always'}
        dpr={[1, 1.4]}
        gl={{ alpha: true, antialias: true, powerPreference: 'low-power' }}
        fallback={<SceneUnavailable onFailure={onFailure} />}
        onCreated={({ gl }) => {
          gl.setClearColor('#000000', 0);
        }}
      >
        <SceneReady onReady={onReady} />
        <SceneContents
          skills={skills}
          pointerRef={pointerRef}
          reduceMotion={reduceMotion}
          onLayoutChange={setOverlayData}
          centralOverlayRef={centralOverlayRef}
          badgeOverlayRefs={badgeOverlayRefs}
          hoverMapRef={hoverMapRef}
        />
      </Canvas>
      <div className="tech-orbit-overlays">
        <div
          ref={centralOverlayRef}
          className="tech-orbit-core tech-orbit-overlay-item"
          style={{ '--core-size': `${overlayData.centerSize}px` }}
        >
          <span className="tech-orbit-core-mark" aria-hidden="true">M</span>
          <span className="tech-orbit-core-label">STACK</span>
        </div>
        {overlayData.placements.map(({ skill, size }) => {
          const iconColor = skill.icon?.hex ? `#${skill.icon.hex}` : '#A1A1AA';
          return (
            <div
              key={skill.name}
              ref={(el) => { badgeOverlayRefs.current[skill.name] = el; }}
              className="tech-orbit-overlay-item"
            >
              <button
                className="tech-orb-button"
                type="button"
                aria-label={skill.name}
                title={skill.name}
                style={{
                  '--orb-size': `${size}px`,
                  '--brand-color': iconColor,
                  '--orb-index': skill.name.length,
                }}
                onPointerEnter={() => { hoverMapRef.current[skill.name] = true; }}
                onPointerLeave={() => { hoverMapRef.current[skill.name] = false; }}
                onFocus={() => { hoverMapRef.current[skill.name] = true; }}
                onBlur={() => { hoverMapRef.current[skill.name] = false; }}
              >
                <span className="tech-orb-icon" aria-hidden="true">
                  {skill.icon ? (
                    <svg viewBox="0 0 24 24" role="presentation">
                      <path d={skill.icon.path} />
                    </svg>
                  ) : (
                    <span className="tech-orb-text-icon">{skill.textIcon}</span>
                  )}
                </span>
                <span className="tech-orb-name">{skill.name}</span>
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
