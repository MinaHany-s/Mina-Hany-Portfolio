import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useLoader, useThree } from '@react-three/fiber';
import {
  BufferGeometry,
  BufferAttribute,
  ExtrudeGeometry,
  MathUtils,
  SRGBColorSpace,
  Shape,
  TextureLoader,
  Vector3,
} from 'three';

const cardRadius = 0.22;
const cameraFov = 35;
const desktopLayout = {
  cardWidth: 5.8,
  cardHeight: 2.8,
  previewWidth: 4.6,
  previewHeight: 2.58,
  previewGap: 0.14,
  cameraZ: 11,
  targetY: 0.1,
  sideSpacing: 5,
  activeScale: 1,
  sideScale: 0.78,
};
const mobileLayout = {
  cardWidth: 5.8,
  cardHeight: 3.1,
  previewWidth: 5.35,
  previewHeight: 3,
  previewGap: 0.1,
  targetY: 0.95,
  sideSpacing: 5.1,
  activeScale: 1.1,
  sideScale: 0.63,
};

function roundedPanel(width, height, depth, radius) {
  const shape = new Shape();
  const left = -width / 2;
  const right = width / 2;
  const bottom = -height / 2;
  const top = height / 2;

  shape.moveTo(left + radius, bottom);
  shape.lineTo(right - radius, bottom);
  shape.quadraticCurveTo(right, bottom, right, bottom + radius);
  shape.lineTo(right, top - radius);
  shape.quadraticCurveTo(right, top, right - radius, top);
  shape.lineTo(left + radius, top);
  shape.quadraticCurveTo(left, top, left, top - radius);
  shape.lineTo(left, bottom + radius);
  shape.quadraticCurveTo(left, bottom, left + radius, bottom);

  const geometry = new ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSegments: 2,
    bevelSize: 0.025,
    bevelThickness: 0.018,
    curveSegments: 6,
    steps: 1,
  });
  geometry.center();
  return geometry;
}

function CameraRig({ reduceMotion, cameraZ, targetY }) {
  const { camera } = useThree();

  useFrame(({ pointer }, delta) => {
    const pointerX = reduceMotion ? 0 : pointer.x * 0.22;
    const pointerY = reduceMotion ? 0 : pointer.y * 0.1;
    camera.position.x = MathUtils.damp(camera.position.x, pointerX, 2.4, delta);
    camera.position.y = MathUtils.damp(camera.position.y, targetY + pointerY, 2.4, delta);
    camera.position.z = MathUtils.damp(camera.position.z, cameraZ, 2.4, delta);
    camera.lookAt(0, targetY, 0);
  });

  return null;
}

function StarField() {
  const geometry = useMemo(() => {
    const points = new Float32Array(96 * 3);
    for (let index = 0; index < 96; index += 1) {
      const seed = index + 1;
      const randomX = ((Math.sin(seed * 127.1) * 43758.5453) % 1 + 1) % 1;
      const randomY = ((Math.sin(seed * 311.7) * 24634.6345) % 1 + 1) % 1;
      const randomZ = (Math.sin(seed * 74.7) * 12414.873) % 1;
      points[index * 3] = (randomX - 0.5) * 16;
      points[index * 3 + 1] = (randomY - 0.5) * 8.5;
      points[index * 3 + 2] = -2.5 - Math.abs(randomZ) * 5;
    }
    const result = new BufferGeometry();
    result.setAttribute('position', new BufferAttribute(points, 3));
    return result;
  }, []);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return <points geometry={geometry} frustumCulled={false}>
    <pointsMaterial color="#71717A" size={0.025} sizeAttenuation transparent opacity={0.45} depthWrite={false} />
  </points>;
}

function OverlayProjection({ projects, activeIndex, groupRefs, overlayRefs, layout, mobile }) {
  const { camera, size, invalidate } = useThree();
  const points = useMemo(() => Array.from({ length: 4 }, () => new Vector3()), []);
  const cacheRef = useRef({});

  useEffect(() => {
    invalidate();
  }, [activeIndex, size.width, size.height, invalidate]);

  useFrame(() => {
    camera.updateMatrixWorld();
    const halfW = layout.cardWidth / 2;
    const halfH = layout.cardHeight / 2;

    for (let index = 0; index < projects.length; index += 1) {
      const project = projects[index];
      const group = groupRefs.current[project.id];
      const element = overlayRefs.current[project.id];
      if (!group || !element) continue;

      group.updateWorldMatrix(true, false);
      points[0].set(-halfW, halfH, 0.08);
      points[1].set(halfW, halfH, 0.08);
      points[2].set(halfW, -halfH, 0.08);
      points[3].set(-halfW, -halfH, 0.08);

      let left = size.width;
      let right = 0;
      let top = size.height;
      let bottom = 0;
      for (let i = 0; i < 4; i += 1) {
        const point = points[i];
        group.localToWorld(point).project(camera);
        const x = (point.x * 0.5 + 0.5) * size.width;
        const y = (-point.y * 0.5 + 0.5) * size.height;
        if (x < left) left = x;
        if (x > right) right = x;
        if (y < top) top = y;
        if (y > bottom) bottom = y;
      }

      const w = Math.max(0, right - left);
      const h = Math.max(0, bottom - top);
      const active = index === activeIndex;
      const prev = cacheRef.current[project.id];

      if (!prev) {
        element.style.visibility = 'visible';
      }
      if (!prev || Math.abs(prev.w - w) > 0.3 || Math.abs(prev.h - h) > 0.3) {
        element.style.width = `${w.toFixed(1)}px`;
        element.style.height = `${h.toFixed(1)}px`;
      }
      if (!prev || Math.abs(prev.left - left) > 0.25 || Math.abs(prev.top - top) > 0.25) {
        element.style.transform = `translate3d(${left.toFixed(1)}px, ${top.toFixed(1)}px, 0)`;
      }
      if (!prev || prev.active !== active || prev.mobile !== mobile) {
        element.style.opacity = active ? '1' : mobile ? '0.12' : '0.58';
        element.style.zIndex = active ? '4' : '2';
      }
      cacheRef.current[project.id] = { left, top, w, h, active, mobile };
    }
  });

  return null;
}

function ProjectCarouselCard({
  project,
  index,
  activeIndex,
  projectCount,
  groupRefs,
  hoveredId,
  setHoveredId,
  onOpen,
  reduceMotion,
  layout,
  cardGeometry,
  previewGeometry,
}) {
  const groupRef = useRef(null);
  const previewRef = useRef(null);
  const tilt = useRef({ x: 0, y: 0 });
  const texture = useLoader(TextureLoader, project.desktopImage);
  const previewOffset = layout.cardHeight / 2 + layout.previewGap + layout.previewHeight / 2;
  const initialScale = activeIndex === index ? layout.activeScale : layout.sideScale;

  useEffect(() => {
    texture.colorSpace = SRGBColorSpace;
  }, [texture]);

  useEffect(() => {
    groupRefs.current[project.id] = groupRef.current;
    return () => { delete groupRefs.current[project.id]; };
  }, [groupRefs, project.id]);

  const relativeIndex = ((index - activeIndex + projectCount) % projectCount);
  const offset = relativeIndex > Math.floor(projectCount / 2) ? relativeIndex - projectCount : relativeIndex;
  const active = offset === 0;
  const hovered = hoveredId === project.id;
  const baseX = offset * layout.sideSpacing;
  const baseZ = active ? 0 : -1.9;
  const targetScale = (active ? layout.activeScale : layout.sideScale) * (hovered && active ? 1.025 : 1);
  const baseRotationY = offset < 0 ? 0.16 : offset > 0 ? -0.16 : 0;

  useFrame(({ clock }, delta) => {
    const group = groupRef.current;
    const preview = previewRef.current;
    if (!group || !preview) return;

    if (reduceMotion) {
      group.position.set(baseX, -0.61, baseZ);
      group.scale.setScalar(targetScale);
      group.rotation.set(0, baseRotationY, 0);
      preview.position.y = previewOffset;
      preview.rotation.set(0, 0, 0);
      return;
    }

    group.position.x = MathUtils.damp(group.position.x, baseX, 3.6, delta);
    group.position.y = MathUtils.damp(group.position.y, -0.61, 3.6, delta);
    group.position.z = MathUtils.damp(group.position.z, baseZ, 3.6, delta);
    group.scale.setScalar(MathUtils.damp(group.scale.x, targetScale, 4.2, delta));
    group.rotation.x = MathUtils.damp(group.rotation.x, tilt.current.x, 4, delta);
    group.rotation.y = MathUtils.damp(group.rotation.y, baseRotationY + tilt.current.y, 4, delta);

    preview.position.y = previewOffset + Math.sin(clock.elapsedTime * 0.72 + index * 1.8) * 0.045;
    preview.rotation.x = Math.sin(clock.elapsedTime * 0.5 + index) * 0.012;
    preview.rotation.y = Math.cos(clock.elapsedTime * 0.48 + index) * 0.018;
  });

  const handlePointerMove = (event) => {
    event.stopPropagation();
    if (!active || reduceMotion || !event.uv) return;
    tilt.current.x = (0.5 - event.uv.y) * 0.045;
    tilt.current.y = (event.uv.x - 0.5) * 0.06;
  };
  const handlePointerOver = (event) => {
    event.stopPropagation();
    if (event.nativeEvent?.target?.style) event.nativeEvent.target.style.cursor = 'pointer';
    setHoveredId(project.id);
  };
  const handlePointerOut = (event) => {
    event.stopPropagation();
    tilt.current.x = 0;
    tilt.current.y = 0;
    if (event.nativeEvent?.target?.style) event.nativeEvent.target.style.cursor = 'default';
    setHoveredId(null);
  };
  const handleOpen = (event) => {
    event.stopPropagation();
    onOpen(project, null, false);
  };

  return <group
    ref={groupRef}
    position={[baseX, -0.61, baseZ]}
    scale={initialScale}
    onPointerMove={handlePointerMove}
    onPointerOver={handlePointerOver}
    onPointerOut={handlePointerOut}
    onClick={handleOpen}
  >
    <mesh geometry={cardGeometry}>
      <meshStandardMaterial
        color={active ? '#1B1B1B' : '#141414'}
        metalness={0.22}
        roughness={0.65}
      />
    </mesh>
    <group ref={previewRef} position={[0, previewOffset, 0]}>
      <mesh geometry={previewGeometry}>
        <meshStandardMaterial color="#2A2A2A" metalness={0.38} roughness={0.45} />
      </mesh>
      <mesh position={[0, 0, 0.09]}>
        <planeGeometry args={[layout.previewWidth - 0.17, layout.previewHeight - 0.17]} />
        <meshBasicMaterial map={texture} toneMapped={false} />
      </mesh>
    </group>
    {(active || hovered) && (
      <pointLight position={[0, 0.1, 0.8]} color="#176BFF" intensity={active ? 0.9 : 0.2} distance={4.2} />
    )}
  </group>;
}

function Gallery({ projects, activeIndex, groupRefs, overlayRefs, onOpen, onReady, reduceMotion }) {
  const [hoveredId, setHoveredId] = useState(null);
  const { size } = useThree();
  const mobile = size.width <= 760;
  const layout = mobile ? mobileLayout : desktopLayout;
  const cameraZ = mobile && size.width > 0 && size.height > 0
    ? Math.max(
      12,
      (layout.cardWidth * layout.activeScale * size.height) /
        (2 * Math.tan((cameraFov * Math.PI) / 360) * size.width * 0.9),
    )
    : layout.cameraZ;

  // Share card & preview geometries across all cards instead of creating duplicates
  const cardGeometry = useMemo(
    () => roundedPanel(layout.cardWidth, layout.cardHeight, 0.13, cardRadius),
    [layout.cardHeight, layout.cardWidth],
  );
  const previewGeometry = useMemo(
    () => roundedPanel(layout.previewWidth, layout.previewHeight, 0.09, 0.11),
    [layout.previewHeight, layout.previewWidth],
  );

  useEffect(() => () => {
    cardGeometry.dispose();
    previewGeometry.dispose();
  }, [cardGeometry, previewGeometry]);

  useEffect(() => {
    onReady();
  }, [onReady]);

  return <>
    <CameraRig reduceMotion={reduceMotion} cameraZ={cameraZ} targetY={layout.targetY} />
    <OverlayProjection
      projects={projects}
      activeIndex={activeIndex}
      groupRefs={groupRefs}
      overlayRefs={overlayRefs}
      layout={layout}
      mobile={mobile}
    />
    <StarField />
    <ambientLight intensity={0.85} />
    <hemisphereLight args={['#F5F5F5', '#0B0B0B', 0.8]} />
    <directionalLight position={[-3, 5, 6]} intensity={1.7} />
    <pointLight position={[-5, 1.2, 1]} color="#A1A1AA" intensity={3.2} distance={13} />
    <pointLight position={[5, 1.5, 0]} color="#71717A" intensity={2.4} distance={12} />
    {projects.map((project, index) => (
      <ProjectCarouselCard
        key={project.id}
        project={project}
        index={index}
        activeIndex={activeIndex}
        projectCount={projects.length}
        groupRefs={groupRefs}
        hoveredId={hoveredId}
        setHoveredId={setHoveredId}
        onOpen={onOpen}
        reduceMotion={reduceMotion}
        layout={layout}
        cardGeometry={cardGeometry}
        previewGeometry={previewGeometry}
      />
    ))}
  </>;
}

export default function ProjectsScene({
  projects,
  activeIndex,
  groupRefs,
  overlayRefs,
  isVisible,
  reduceMotion,
  onOpen,
  onReady,
}) {
  return <Canvas
    className="project-gallery-canvas"
    dpr={[1, 1.5]}
    frameloop={!isVisible ? 'never' : reduceMotion ? 'demand' : 'always'}
    camera={{ position: [0, 0.1, 11], fov: cameraFov }}
    gl={{ antialias: true, alpha: false, powerPreference: 'low-power' }}
  >
    <color attach="background" args={['#0B0B0B']} />
    <React.Suspense fallback={null}>
      <Gallery
        projects={projects}
        activeIndex={activeIndex}
        groupRefs={groupRefs}
        overlayRefs={overlayRefs}
        onOpen={onOpen}
        onReady={onReady}
        reduceMotion={reduceMotion}
      />
    </React.Suspense>
  </Canvas>;
}
