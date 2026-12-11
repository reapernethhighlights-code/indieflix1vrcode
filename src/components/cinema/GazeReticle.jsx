import React, { forwardRef, useImperativeHandle, useRef } from 'react';

const SIZE = 46;
const RADIUS = 17;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// Centre dot with the dwell progress ring. Driven imperatively from the render
// loop so the ring can fill smoothly without re-rendering React every frame.
const GazeReticle = forwardRef(function GazeReticle({ stereo = false }, ref) {
  const rings = useRef([]);
  const circles = useRef([]);
  const last = useRef({ p: -1, visible: null });

  useImperativeHandle(ref, () => ({
    set(progress, visible) {
      const p = Math.min(1, Math.max(0, progress || 0));
      if (last.current.p === p && last.current.visible === visible) return;
      last.current = { p, visible };
      rings.current.forEach(node => {
        if (node) node.style.opacity = visible ? '1' : '0';
      });
      circles.current.forEach(node => {
        if (node) node.style.strokeDashoffset = String(CIRCUMFERENCE * (1 - p));
      });
    }
  }), []);

  const centers = stereo ? ['25%', '75%'] : ['50%'];

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      {centers.map((left, i) => (
        <div key={left} className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2" style={{ left }}>
          <div className="relative h-2.5 w-2.5">
            <span className="absolute inset-0 rounded-full bg-white shadow-[0_0_10px_rgba(0,0,0,0.9)]" />
            <svg
              ref={el => { rings.current[i] = el; }}
              width={SIZE}
              height={SIZE}
              viewBox={`0 0 ${SIZE} ${SIZE}`}
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{ opacity: 0, transition: 'opacity .15s linear' }}
              aria-hidden="true"
            >
              <circle cx={SIZE / 2} cy={SIZE / 2} r={RADIUS} fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="4" />
              <circle
                ref={el => { circles.current[i] = el; }}
                cx={SIZE / 2}
                cy={SIZE / 2}
                r={RADIUS}
                fill="none"
                stroke="#ffffff"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray={CIRCUMFERENCE}
                strokeDashoffset={CIRCUMFERENCE}
                transform={`rotate(-90 ${SIZE / 2} ${SIZE / 2})`}
              />
            </svg>
          </div>
        </div>
      ))}
    </div>
  );
});

export default GazeReticle;
