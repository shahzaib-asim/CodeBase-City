import { useEffect, useState } from 'react';
import { reducedMotion } from './anim.ts';
import { startCitySounds } from './sound.ts';

const CHOICES = [
  { lively: false, name: 'Calm', text: 'A still city. Easiest on your battery.' },
  { lively: true, name: 'Lively', text: 'Lights along the selected file’s roads, twinkling windows, boats, a blimp, clouds, shooting stars and a spotlight drone.' },
];

export default function Settings({ lively, onChange }: { lively: boolean; onChange: (lively: boolean) => void }) {
  const [open, setOpen] = useState(false);
  // Always off on arrival: sound only starts when you ask for it.
  const [sound, setSound] = useState(false);
  useEffect(() => (sound ? startCitySounds() : undefined), [sound]);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    return () => window.removeEventListener('keydown', close);
  }, [open]);
  return (
    <div className="settings">
      <button aria-expanded={open} aria-label="Settings" onClick={() => setOpen(!open)}>⚙<span className="long"> Settings</span></button>
      {open && (
        <div className="panel choices" role="group" aria-label="City style">
          <b>City style</b>
          {CHOICES.map((c) => (
            <button key={c.name} className="quiet" aria-pressed={lively === c.lively} onClick={() => onChange(c.lively)}>
              {c.name}
              <small>{c.text}</small>
            </button>
          ))}
          <b>Sound</b>
          <button className="quiet" aria-pressed={sound} onClick={() => setSound(!sound)}>
            {sound ? 'City sounds: on' : 'City sounds: off'}
          </button>
          {lively && reducedMotion() && <p className="muted">Your device asks for less motion, so the city stays still.</p>}
        </div>
      )}
    </div>
  );
}
