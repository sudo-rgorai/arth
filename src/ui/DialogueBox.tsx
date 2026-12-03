import type { VillagerDef } from '../world/layout';

const AVATAR: Record<VillagerDef['look'], string> = {
  farmer: '#C9A85C',
  miner: '#6B6259',
  ranger: '#4B6B3A',
  guide: '#5B7FA3',
  keeper: '#3F93B0',
  fisher: '#5B6B78',
  foreman: '#A8814E',
};

/** A villager's speech: one line at a time; E or Next to continue. */
export function DialogueBox({
  villager,
  lines,
  index,
  onNext,
  onClose,
}: {
  villager: VillagerDef;
  lines: string[];
  index: number;
  onNext: () => void;
  onClose: () => void;
}) {
  const last = index >= lines.length - 1;
  return (
    <section className="panel dialogue" role="dialog" aria-label={`${villager.name}, ${villager.role}`} aria-live="polite">
      <div className="avatar" style={{ background: AVATAR[villager.look] }} aria-hidden>
        {villager.name[0]}
      </div>
      <div className="dialogue-body">
        <header>
          <strong>{villager.name}</strong>
          <span className="muted"> · {villager.role}</span>
          <button className="icon" onClick={onClose} aria-label="End conversation">×</button>
        </header>
        <p>{lines[index]}</p>
        <footer>
          <span className="dots" aria-hidden>
            {lines.map((_, i) => (
              <i key={i} className={i === index ? 'on' : ''} />
            ))}
          </span>
          <button className="next" onClick={onNext}>
            <kbd>E</kbd> {last ? 'Goodbye' : 'Next'}
          </button>
        </footer>
      </div>
    </section>
  );
}
