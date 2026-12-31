import { useEffect, useRef, useState, type CSSProperties } from 'react';

const SEEN = 'codebase-city:guide-seen';

// Short rows: a picture, a few bold words, one plain line.
const SECTIONS = [
  { title: 'Pick a project', color: '#ffd23f', rows: [
    ['🔗', 'GitHub link', 'Paste the address of a public project.'],
    ['📁', 'Your own folder', 'Open one from your PC. Nothing is sent unless you allow AI.'],
    ['🏙️', 'Sample city', 'Or just look around an example.'],
  ] },
  { title: 'Read the city', color: '#27d3e0', rows: [
    ['🏢', 'Building = file', 'The taller it is, the more lines it has.'],
    ['🗺️', 'District = folder', 'Files that live together stand together.'],
    ['🎨', 'Colour = type', 'The key in the corner names each colour.'],
    ['🌉', 'Arcs = imports', 'Point at a building. Yellow: what it uses. Pink: who uses it.'],
  ] },
  { title: 'Move around', color: '#ff3d81', rows: [
    ['✋', 'Drag', 'Slide across the city.'],
    ['🔍', 'Scroll or pinch', 'Zoom in and out.'],
    ['🔄', 'Right-drag or two fingers', 'Turn and tilt the view.'],
    ['👆', 'Click a building', 'See its details.'],
  ] },
  { title: 'Ask the AI', color: '#a64dff', rows: [
    ['💡', 'Explain a file', 'Click a building: get a summary, or go line by line.'],
    ['🗺️', 'Explain this project', 'In the Ask AI tab: what it is and how it works.'],
    ['🚁', 'Ask & tour', 'Teach it once, ask a question, and fly to the answer.'],
  ] },
  { title: 'Extras', color: '#2ee65c', rows: [
    ['⚙️', 'Settings', 'Calm or lively city, and city sounds.'],
    ['🧹', 'Hide clutter', 'Show only code and documents in the city.'],
    ['📤', 'Copy link', 'Share a GitHub city or a file.'],
    ['⎋', 'Esc key', 'Close file details or a tour.'],
  ] },
];

/** Quick start guide. Opens by itself on the first visit, and from the "How it works" button. */
export default function Guide() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [firstVisit] = useState(() => !localStorage.getItem(SEEN));
  const [step, setStep] = useState(0);
  const section = SECTIONS[step];
  const last = step === SECTIONS.length - 1;

  useEffect(() => {
    if (firstVisit && !dialog.current!.open) dialog.current!.showModal();
  }, [firstVisit]);

  return (
    <>
      <button className="help" onClick={() => { setStep(0); dialog.current!.showModal(); }} aria-label="How it works"><span className="long">How it works</span><span className="short" aria-hidden="true">?</span></button>
      <dialog ref={dialog} className="guide" aria-labelledby="guide-title" onClose={() => localStorage.setItem(SEEN, '1')}>
        <header>
          <h2 id="guide-title">How it works</h2>
          <p>Your code, turned into a city you can explore.</p>
        </header>
        <section aria-live="polite" style={{ '--tint': section.color } as CSSProperties}>
          <h3>{section.title} <small>{step + 1} of {SECTIONS.length}</small></h3>
          <ul>
            {section.rows.map(([icon, name, text]) => (
              <li key={name}>
                <span aria-hidden="true">{icon}</span>
                <b>{name}</b>
                <p>{text}</p>
              </li>
            ))}
          </ul>
        </section>
        <div className="dots">
          {SECTIONS.map((s, i) => (
            <button key={s.title} aria-label={`Step ${i + 1}: ${s.title}`} aria-current={i === step ? 'step' : undefined} style={{ '--tint': s.color } as CSSProperties} onClick={() => setStep(i)} />
          ))}
        </div>
        <form method="dialog">
          <div className="row">
            <button type="button" className="quiet" disabled={step === 0} onClick={() => setStep(step - 1)}>Back</button>
            <button type="button" autoFocus onClick={() => (last ? dialog.current!.close() : setStep(step + 1))}>{last ? 'Got it, show me' : 'Next'}</button>
          </div>
          {!last && <button className="link">Skip the guide</button>}
        </form>
      </dialog>
    </>
  );
}
