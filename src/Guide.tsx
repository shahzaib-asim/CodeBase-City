import { useEffect, useRef, useState } from 'react';

const SEEN = 'codebase-city:guide-seen';

/** Quick start guide. Opens by itself on the first visit, and from the "How it works" button. */
export default function Guide() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [firstVisit] = useState(() => !localStorage.getItem(SEEN));

  useEffect(() => {
    if (firstVisit && !dialog.current!.open) dialog.current!.showModal();
  }, [firstVisit]);

  return (
    <>
      <button className="help" onClick={() => dialog.current!.showModal()}>How it works</button>
      <dialog ref={dialog} className="guide" aria-labelledby="guide-title" onClose={() => localStorage.setItem(SEEN, '1')}>
        <h2 id="guide-title">Quick start</h2>
        <p>Codebase City turns a code project into a city you can explore.</p>
        <h3>1. Pick a project</h3>
        <p>Paste the link of a public GitHub repository, or try the sample city.</p>
        <h3>2. Read the city</h3>
        <ul>
          <li>Each building is a file. Taller means more lines.</li>
          <li>Each district is a folder.</li>
          <li>Colour shows the type of file (see the key).</li>
          <li>Arcs show imports: yellow for what a file uses, pink for what uses it (JavaScript and TypeScript).</li>
        </ul>
        <h3>3. Explore</h3>
        <ul>
          <li>Drag to move across the city, scroll or pinch to zoom, right-drag or two fingers to turn.</li>
          <li>Point at a building to see its name.</li>
          <li>Click a building, or search for a file, to see its details and open it on GitHub.</li>
          <li>You can also open a folder from your PC. It stays in your browser unless you allow AI for it.</li>
          <li>Click a building and press “Explain this file” for a plain-English walk through its code.</li>
          <li>Use “Copy link” to share a city or a file.</li>
          <li>Open the “Ask AI” tab, teach the AI the project once, then ask something like “where does login happen?”. “Ask &amp; tour” answers and shows you around; “Find files” lists matching files.</li>
        </ul>
        <form method="dialog">
          <button>Got it</button>
        </form>
      </dialog>
    </>
  );
}
