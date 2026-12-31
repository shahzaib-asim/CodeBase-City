import { useState } from 'react';

/** Nothing from a folder on your PC is sent until this button is pressed. */
export default function AllowAi({ held, onAllow }: { held: number; onAllow: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="allow">
      <p><b>AI is off for this folder.</b> Nothing has been sent.</p>
      <p>If you allow it, this folder’s code goes to this app’s server and to Google’s Gemini, and some is saved in the app’s database.</p>
      <p>On Gemini’s free tier, Google can use it to improve its products and people may review it. Don’t allow it for private or client work.</p>
      <p className="muted">
        .env and key files are always left out.
        {held > 0 && ` ${held} more ${held === 1 ? 'file looks' : 'files look'} like they contain a password or key and will not be sent.`}
        {' '}This check can miss things.
      </p>
      <button
        disabled={busy}
        onClick={() => { setBusy(true); setError(''); onAllow().catch((e) => { setError(e.message); setBusy(false); }); }}
      >
        {busy ? 'Sending…' : 'Allow AI for this folder'}
      </button>
      <p role="alert" className="error">{error}</p>
    </div>
  );
}
