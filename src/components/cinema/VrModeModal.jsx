import React from 'react';
import { Glasses, Smartphone, Loader2, X } from 'lucide-react';

export default function VrModeModal({ vrSupported, busy, notice, onChoose, onCancel }) {
  return <div className="absolute inset-0 z-30 grid place-items-center bg-black/85 p-5">
    <div className="w-full max-w-md rounded-2xl border border-white/10 bg-surface p-7 shadow-2xl">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow mb-2">VR MODE</p>
          <h2 className="text-xl font-semibold text-white">Choose your headset</h2>
        </div>
        <button type="button" className="round-button text-white" onClick={onCancel} aria-label="Leave VR mode"><X size={17} /></button>
      </div>
      <p className="mt-3 text-sm leading-relaxed text-zinc-400">The movie list and playback controls float on a panel inside the theatre. Pick the mode that matches your headset.</p>
      <div className="mt-5 space-y-3">
        <button
          type="button"
          onClick={() => onChoose('quest')}
          disabled={!vrSupported || busy}
          className="flex w-full items-center gap-4 rounded-xl border border-white/10 bg-white/5 p-4 text-left transition-colors hover:border-brand/60 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-brand/15 text-brand"><Glasses size={22} /></span>
          <span className="min-w-0">
            <span className="block font-semibold text-white">Meta Quest</span>
            <span className="block text-xs text-zinc-400">WebXR headset with controller laser pointers</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => onChoose('cardboard')}
          disabled={busy}
          className="flex w-full items-center gap-4 rounded-xl border border-white/10 bg-white/5 p-4 text-left transition-colors hover:border-brand/60 hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-brand/15 text-brand"><Smartphone size={22} /></span>
          <span className="min-w-0">
            <span className="block font-semibold text-white">Cardboard</span>
            <span className="block text-xs text-zinc-400">Split-screen stereo with gaze selection</span>
          </span>
        </button>
      </div>
      {!vrSupported && <p className="mt-4 text-xs text-amber-300/90">This browser does not report a WebXR headset, so Meta Quest mode is unavailable here.</p>}
      {notice && <p role="status" className="mt-3 text-sm text-amber-300">{notice}</p>}
      {busy && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-zinc-400"><Loader2 size={15} className="animate-spin" /> Starting the headset session…</p>}
      <button type="button" onClick={onCancel} className="mt-6 w-full rounded-lg border border-white/10 py-2.5 text-sm text-zinc-300 transition-colors hover:bg-white/5">Back</button>
    </div>
  </div>;
}
