import { CloudLightning, Flame, HeartPulse, Waves, type LucideProps } from 'lucide-react';
import type { Hazard } from '../lib/api';

const ICONS = { bushfire: Flame, flood: Waves, storm: CloudLightning, health: HeartPulse };

export function HazardIcon({ hazard, ...props }: LucideProps & { hazard: Hazard }) {
  const Icon = ICONS[hazard];
  return <Icon aria-hidden="true" {...props} />;
}
