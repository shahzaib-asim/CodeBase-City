export interface Tour { question: string; answer: string; stops: { path: string; note: string }[] }

interface Props { tour: Tour; step: number; onStep: (step: number) => void; onClose: () => void }

/** The comic caption. Step 0 is the answer, then one step per file. */
export default function TourCaption({ tour, step, onStep, onClose }: Props) {
  const stop = tour.stops[step - 1];
  return (
    <section className="tour" aria-label="Guided tour">
      <div aria-live="polite">
        <strong>{stop ? `Stop ${step} of ${tour.stops.length}: ${stop.path}` : tour.question}</strong>
        <p>{stop ? stop.note : tour.answer}</p>
      </div>
      <div className="controls">
        {step > 0 && <button onClick={() => onStep(step - 1)}>← Back</button>}
        {step < tour.stops.length && <button onClick={() => onStep(step + 1)}>{step ? 'Next →' : 'Start tour →'}</button>}
        <button className="link" onClick={onClose}>End</button>
      </div>
    </section>
  );
}
