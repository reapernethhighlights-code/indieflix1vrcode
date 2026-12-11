import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { X, ArrowLeft } from 'lucide-react';
import { buildTheatre } from '@/lib/cinemaScene';
import { applyOrientation } from '@/lib/deviceOrientation';
import { createVrMenu, VR_MENU_PAGE_SIZE } from '@/lib/vrMenu';
import { createDwell } from '@/lib/vrDwell';
import VrModeModal from '@/components/cinema/VrModeModal';
import GazeReticle from '@/components/cinema/GazeReticle';


const EYE_SEPARATION = 0.033;
const MENU_IDLE_TIMEOUT = 5.0; // seconds before auto-hiding menu when idle


export default function CinemaTheatre({ url, name, episodes = [], index = 0, hasMore = false, advancing = false, onSelect, onNext, onPrevious, onExit, onClose }) {
  const mountRef = useRef(null);
  const videoRef = useRef(null);
  const rendererRef = useRef(null);
  const cameraRef = useRef(null);
  const menuRef = useRef(null);
  const reticleRef = useRef(null);
  const motionRef = useRef(false);
  const anglesRef = useRef(null);
  const yawRef = useRef(0);
  const pendingYawRef = useRef(false);
  const pageRef = useRef(0);
  const modeRef = useRef('');
  const liveRef = useRef({});
  const actionsRef = useRef({});
  const menuWakeRef = useRef(0);


  const [mode, setMode] = useState('');
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [vrSupported, setVrSupported] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');


  useEffect(() => {
    liveRef.current = { name, episodes, index, hasMore, advancing, playing, muted, time, duration };
    actionsRef.current = { onSelect, onNext, onPrevious, onExit, onClose };
  });
  useEffect(() => { modeRef.current = mode; }, [mode]);
  useEffect(() => { pageRef.current = Math.floor(index / VR_MENU_PAGE_SIZE); }, [index]);


  function wakeMenu() {
    menuWakeRef.current = performance.now();
  }


  function endSession() {
    const session = rendererRef.current?.xr?.getSession?.();
    if (session) session.end().catch(() => {});
  }


  function leaveFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }


  function exitTheatre() {
    endSession();
    leaveFullscreen();
    actionsRef.current.onExit?.();
  }


  function closeTheatre() {
    endSession();
    leaveFullscreen();
    actionsRef.current.onClose?.();
  }


  // three.js scene, theatre screen texture, the floating VR menu and the render loop
  useEffect(() => {
    const mount = mountRef.current;
    const video = videoRef.current;
    if (!mount || !video) return;


    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.35;
    renderer.xr.enabled = true;
    renderer.domElement.style.touchAction = 'none';
    renderer.domElement.style.cursor = 'grab';
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;


    const { scene } = buildTheatre(video);


    // Adjust screen mesh aspect ratio for portrait or non-16:9 videos if named/tagged in scene
    function syncScreenAspect() {
      if (!video.videoWidth || !video.videoHeight) return;
      const videoRatio = video.videoWidth / video.videoHeight;
      const screenObj =
        scene.getObjectByName('screen') ||
        scene.getObjectByName('cinemaScreen') ||
        scene.userData?.screen ||
        null;


      if (screenObj) {
        const baseHeight = screenObj.userData?.baseHeight || screenObj.scale.y || 1;
        const baseWidth = screenObj.userData?.baseWidth || screenObj.scale.x || 1;
        screenObj.userData.baseHeight = baseHeight;
        screenObj.userData.baseWidth = baseWidth;


        // Keep height steady and scale width proportionally so portrait videos stay narrow/tall
        if (videoRatio < 1) {
          screenObj.scale.x = baseHeight * videoRatio;
          screenObj.scale.y = baseHeight;
        } else {
          screenObj.scale.x = baseHeight * videoRatio;
          screenObj.scale.y = baseHeight;
        }
      }
    }


    video.addEventListener('loadedmetadata', syncScreenAspect);
    if (video.readyState >= 1) syncScreenAspect();


    // Place menu lower and slightly further back so it doesn't block the main screen
    const menu = createVrMenu();
    menu.mesh.position.set(0, 0.45, -2.75);
    menu.mesh.rotation.x = -0.18;
    menu.mesh.visible = false;
    scene.add(menu.mesh);
    menuRef.current = menu;
    menuWakeRef.current = performance.now();


    const camera = new THREE.PerspectiveCamera(62, mount.clientWidth / mount.clientHeight, 0.1, 220);
    camera.position.set(0, 2.4, 7);
    camera.rotation.order = 'YXZ';
    camera.lookAt(0, 6.6, -13.8);
    cameraRef.current = camera;


    const leftCam = camera.clone();
    const rightCam = camera.clone();
    const eyeOffset = new THREE.Vector3();


    const dwell = createDwell({ duration: 5 });
    const viewAngles = { alpha: 0, beta: 0, gamma: 0 };
    const raycaster = new THREE.Raycaster();
    const screenCenter = new THREE.Vector2(0, 0);
    const rayOrigin = new THREE.Vector3();
    const rayDir = new THREE.Vector3();


    function runAction(hit) {
      if (!hit) return;
      wakeMenu();
      const acts = actionsRef.current;
      const id = hit.id;
      if (id === 'playpause') {
        if (video.paused) video.play().catch(() => {}); else video.pause();
        return;
      }
      if (id === 'back10') { video.currentTime = Math.max(0, video.currentTime - 10); return; }
      if (id === 'fwd10') { video.currentTime = Math.min(video.duration || 0, video.currentTime + 10); return; }
      if (id === 'mute') { video.muted = !video.muted; setMuted(video.muted); return; }
      if (id === 'prev') { acts.onPrevious?.(); return; }
      if (id === 'next') { acts.onNext?.(); return; }
      if (id === 'exit') { exitTheatre(); return; }
      if (id === 'seek') {
        const fraction = Math.min(1, Math.max(0, (hit.hitX - hit.x) / hit.w));
        if (video.duration) video.currentTime = fraction * video.duration;
        return;
      }
      if (id === 'pagePrev') { pageRef.current = Math.max(0, pageRef.current - 1); return; }
      if (id === 'pageNext') {
        const pages = Math.max(1, Math.ceil((liveRef.current.episodes || []).length / VR_MENU_PAGE_SIZE));
        pageRef.current = Math.min(pages - 1, pageRef.current + 1);
        return;
      }
      if (id.startsWith('ep:')) { acts.onSelect?.(Number(id.slice(3))); }
    }


    // controller laser pointers for WebXR headsets
    const controllers = [0, 1].map(i => {
      const controller = renderer.xr.getController(i);
      const laser = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -1)]),
        new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })
      );
      laser.scale.z = 2.5;
      laser.visible = false;
      controller.add(laser);
      controller.userData.laser = laser;
      controller.userData.hover = null;
      controller.userData.connected = false;
      controller.addEventListener('connected', () => {
        controller.userData.connected = true;
        laser.visible = true;
        wakeMenu();
      });
      controller.addEventListener('disconnected', () => {
        controller.userData.connected = false;
        laser.visible = false;
        controller.userData.hover = null;
      });
      controller.addEventListener('selectstart', () => {
        wakeMenu();
        if (controller.userData.hover) runAction(controller.userData.hover);
      });
      scene.add(controller);
      return controller;
    });


    function updateControllers() {
      let hovered = null;
      controllers.forEach(controller => {
        if (!controller.userData.connected) return;
        controller.updateMatrixWorld();
        rayOrigin.setFromMatrixPosition(controller.matrixWorld);
        rayDir.set(0, 0, -1).transformDirection(controller.matrixWorld);
        raycaster.set(rayOrigin, rayDir);
        const hits = menu.mesh.visible ? raycaster.intersectObject(menu.mesh) : [];
        const hit = hits.length && hits[0].uv ? menu.hitTest(hits[0].uv.x, hits[0].uv.y) : null;
        controller.userData.hover = hit;
        controller.userData.laser.scale.z = hits.length ? Math.max(0.3, hits[0].distance) : 2.5;
        if (hit) {
          hovered = hit;
          wakeMenu();
        }
      });
      menu.setHover(hovered ? hovered.id : null);
    }


    function updateGaze(dt) {
      camera.updateMatrixWorld();
      raycaster.setFromCamera(screenCenter, camera);
      const hits = menu.mesh.visible ? raycaster.intersectObject(menu.mesh) : [];
      const hit = hits.length && hits[0].uv ? menu.hitTest(hits[0].uv.x, hits[0].uv.y) : null;


      // If looking near the lower menu area, wake it up so the user can interact
      if (!menu.mesh.visible && camera.rotation.x < -0.22) {
        wakeMenu();
      }


      const result = dwell.update(hit ? hit.id : null, dt);
      menu.setHover(hit ? hit.id : null);
      if (hit) wakeMenu();
      if (reticleRef.current) reticleRef.current.set(result.progress, result.visible);
      if (result.fire) runAction(hit);
    }


    // pointer look-around (used when there is no motion sensor)
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    const onDown = e => {
      wakeMenu();
      if (renderer.xr.isPresenting || motionRef.current) return;
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      renderer.domElement.style.cursor = 'grabbing';
    };
    const onMove = e => {
      if (!dragging || motionRef.current || renderer.xr.isPresenting) return;
      camera.rotation.y = Math.max(-1.2, Math.min(1.2, camera.rotation.y - (e.clientX - lastX) * 0.0032));
      camera.rotation.x = Math.max(-0.9, Math.min(0.9, camera.rotation.x - (e.clientY - lastY) * 0.0032));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
      renderer.domElement.style.cursor = 'grab';
    };
    const resize = () => {
      if (!mount.clientWidth || !mount.clientHeight) return;
      camera.aspect = mount.clientWidth / mount.clientHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };


    renderer.domElement.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('resize', resize);


    const clock = new THREE.Clock();
    let lastDraw = 0;


    function paintMenu() {
      const now = performance.now();
      if (now - lastDraw < 200) return;
      lastDraw = now;
      const live = liveRef.current;
      menu.draw({
        title: live.name,
        episodes: live.episodes || [],
        index: live.index || 0,
        page: pageRef.current,
        playing: live.playing,
        muted: live.muted,
        time: live.time || 0,
        duration: live.duration || 0,
        hasMore: live.hasMore,
        mode: modeRef.current
      });
    }


    renderer.setAnimationLoop(() => {
      const dt = Math.min(clock.getDelta(), 0.1);
      const current = modeRef.current;
      const idleSeconds = (performance.now() - menuWakeRef.current) / 1000;
      menu.mesh.visible = current !== '' && idleSeconds < MENU_IDLE_TIMEOUT;
      if (menu.mesh.visible) paintMenu();


      if (renderer.xr.isPresenting) {
        updateControllers();
        renderer.render(scene, camera);
        return;
      }


      if (current === 'cardboard') {
        if (anglesRef.current) {
          viewAngles.alpha = anglesRef.current.alpha - yawRef.current;
          viewAngles.beta = anglesRef.current.beta;
          viewAngles.gamma = anglesRef.current.gamma;
          applyOrientation(camera, viewAngles);
        }
        updateGaze(dt);
        const w = mount.clientWidth;
        const h = mount.clientHeight;
        eyeOffset.set(EYE_SEPARATION, 0, 0).applyQuaternion(camera.quaternion);
        leftCam.position.copy(camera.position).sub(eyeOffset);
        leftCam.quaternion.copy(camera.quaternion);
        rightCam.position.copy(camera.position).add(eyeOffset);
        rightCam.quaternion.copy(camera.quaternion);
        renderer.setScissorTest(true);
        [leftCam, rightCam].forEach((eye, i) => {
          eye.aspect = w / 2 / h;
          eye.updateProjectionMatrix();
          renderer.setViewport((i * w) / 2, 0, w / 2, h);
          renderer.setScissor((i * w) / 2, 0, w / 2, h);
          renderer.render(scene, eye);
        });
        renderer.setScissorTest(false);
        return;
      }


      if (motionRef.current && anglesRef.current) applyOrientation(camera, anglesRef.current);
      renderer.setViewport(0, 0, mount.clientWidth, mount.clientHeight);
      renderer.render(scene, camera);
    });


    return () => {
      const session = renderer.xr.getSession();
      if (session) session.end().catch(() => {});
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      video.removeEventListener('loadedmetadata', syncScreenAspect);
      renderer.setAnimationLoop(null);
      renderer.domElement.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('resize', resize);
      scene.traverse(obj => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach(m => {
            if (m.map) m.map.dispose();
            m.dispose();
          });
        }
      });
      renderer.dispose();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
      rendererRef.current = null;
      cameraRef.current = null;
      menuRef.current = null;
      dwell.reset();
    };
  }, []);


  // hand the video element its source; swapping episodes never rebuilds the scene
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !url) return;
    video.crossOrigin = 'anonymous';
    video.src = url;
    video.load();
    const attempt = video.play();
    if (attempt?.catch) attempt.catch(() => setPlaying(false));
  }, [url]);


  // playback wiring
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const sync = () => {
      setPlaying(!video.paused && !video.ended);
      setTime(video.currentTime || 0);
    };
    const syncDuration = () => setDuration(video.duration || 0);
    video.addEventListener('play', sync);
    video.addEventListener('pause', sync);
    video.addEventListener('timeupdate', sync);
    video.addEventListener('loadedmetadata', syncDuration);
    video.addEventListener('durationchange', syncDuration);
    video.addEventListener('ended', sync);
    return () => {
      video.removeEventListener('play', sync);
      video.removeEventListener('pause', sync);
      video.removeEventListener('timeupdate', sync);
      video.removeEventListener('loadedmetadata', syncDuration);
      video.removeEventListener('durationchange', syncDuration);
      video.removeEventListener('ended', sync);
      video.pause();
    };
  }, [url]);


  // phone motion, headset support, scroll lock, escape
  useEffect(() => {
    const onOrient = e => {
      if (e.alpha == null && e.beta == null && e.gamma == null) return;
      const alpha = THREE.MathUtils.degToRad(e.alpha || 0);
      if (pendingYawRef.current) {
        yawRef.current = alpha;
        pendingYawRef.current = false;
      }
      anglesRef.current = {
        alpha,
        beta: THREE.MathUtils.degToRad(e.beta || 0),
        gamma: THREE.MathUtils.degToRad(e.gamma || 0)
      };
    };
    window.addEventListener('deviceorientation', onOrient, true);


    let alive = true;
    if (navigator.xr?.isSessionSupported) {
      navigator.xr.isSessionSupported('immersive-vr').then(ok => { if (alive) setVrSupported(ok); }).catch(() => {});
    }
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = e => { if (e.key === 'Escape') exitTheatre(); };
    document.addEventListener('keydown', onKey);
    return () => {
      alive = false;
      window.removeEventListener('deviceorientation', onOrient, true);
      document.body.style.overflow = previous;
      document.removeEventListener('keydown', onKey);
    };
  }, []);


  // park the camera back in the seats whenever an immersive mode ends
  useEffect(() => {
    if (mode) return;
    const camera = cameraRef.current;
    if (!camera) return;
    camera.position.set(0, 2.4, 7);
    camera.rotation.set(0, 0, 0);
    camera.lookAt(0, 6.6, -13.8);
    anglesRef.current = null;
  }, [mode]);


  async function chooseMode(next) {
    if (busy) return;
    setNotice('');
    wakeMenu();


    if (next === 'cardboard') {
      let gyro = typeof window.DeviceOrientationEvent !== 'undefined';
      if (gyro && typeof window.DeviceOrientationEvent.requestPermission === 'function') {
        try {
          gyro = (await window.DeviceOrientationEvent.requestPermission()) === 'granted';
        } catch (e) {
          gyro = false;
        }
      }
      motionRef.current = gyro;
      pendingYawRef.current = true;
      const camera = cameraRef.current;
      if (camera) {
        camera.position.set(0, 1.6, 0);
        camera.rotation.set(0, 0, 0);
        camera.lookAt(0, 4, -13.8);
      }
      modeRef.current = 'cardboard';
      setMode('cardboard');
      if (!gyro) setNotice('Motion tracking is blocked, so drag on the screen to look around and aim at the menu.');
      return;
    }


    const renderer = rendererRef.current;
    if (!renderer || !navigator.xr) {
      setNotice('This browser has no WebXR support. Choose Cardboard instead.');
      return;
    }
    setBusy(true);
    try {
      const session = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] });
      renderer.xr.setReferenceSpaceType('local-floor');
      await renderer.xr.setSession(session);
      session.addEventListener('end', () => {
        modeRef.current = '';
        setMode('');
        setNotice('');
      });
      modeRef.current = 'quest';
      setMode('quest');
    } catch (e) {
      setNotice('Could not start a VR session on this headset. Try Cardboard mode.');
    } finally {
      setBusy(false);
    }
  }


  return <div className="fixed inset-0 z-[70] bg-black">
    <div ref={mountRef} className="absolute inset-0" />
    <video ref={videoRef} crossOrigin="anonymous" playsInline preload="auto" className="pointer-events-none absolute h-px w-px opacity-0" />


    {/* Rounded binocular lens framing in Cardboard split-screen mode */}
    {mode === 'cardboard' && (
      <div className="pointer-events-none absolute inset-0 grid grid-cols-2">
        {[0, 1].map((eyeIdx) => (
          <div key={eyeIdx} className="relative h-full w-full overflow-hidden">
            <div
              className="h-full w-full"
              style={{
                background:
                  'radial-gradient(circle at center, transparent 42%, rgba(0,0,0,0.72) 56%, rgba(0,0,0,0.98) 70%)'
              }}
            />
          </div>
        ))}
      </div>
    )}


    {mode === 'cardboard' && <GazeReticle ref={reticleRef} stereo />}


    {!mode && <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-4 bg-gradient-to-b from-black/80 to-transparent p-5">
      <div className="pointer-events-auto min-w-0">
        <p className="eyebrow mb-1">VR CINEMA</p>
        <h2 className="truncate text-lg font-semibold text-white">{name}</h2>
      </div>
      <div className="pointer-events-auto flex shrink-0 items-center gap-2">
        <button type="button" className="ghost-button" onClick={exitTheatre}><ArrowLeft size={16} /> <span className="hidden sm:inline">Exit</span></button>
        <button type="button" className="round-button text-white" onClick={closeTheatre} aria-label="Close player"><X size={18} /></button>
      </div>
    </div>}


    {!mode && <VrModeModal vrSupported={vrSupported} busy={busy} notice={notice} onChoose={chooseMode} onCancel={exitTheatre} />}


    {notice && mode && <p role="status" className="absolute inset-x-0 bottom-6 mx-auto max-w-md px-6 text-center text-sm text-amber-300">{notice}</p>}
  </div>;
}
