'use client';

import type { Brief, Criterion } from '@car-hunt/shared';

function formatCriterion(label: string, unit: string, c: Criterion): { verb: string; value: string } {
  const verb = c.mode === 'max' ? 'Max' : c.mode === 'min' ? 'Min' : 'Cible';
  const value = `${c.value.toLocaleString('fr-FR')} ${unit}`.trim();
  return { verb, value };
}

export function BriefCard({ brief, currentRound, totalRounds }: { brief: Brief; currentRound: number; totalRounds: number }) {
  const price = formatCriterion('Prix', '€', brief.price);
  const mileage = formatCriterion('Km', 'km', brief.mileage);
  const year = formatCriterion('Année', '', brief.year);
  const power = formatCriterion('Puissance', 'ch', brief.power);

  return (
    <div className="panel p-6 space-y-4 bg-gradient-to-br from-panel to-panel2">
      <div className="flex justify-between items-center text-xs">
        <span className="tag">Manche {currentRound} / {totalRounds}</span>
        <span className="tag uppercase">{brief.category}</span>
      </div>
      <p className="text-xl leading-snug italic">&laquo; {brief.context} &raquo;</p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <Crit label="Prix" verb={price.verb} value={price.value} />
        <Crit label="Kilométrage" verb={mileage.verb} value={mileage.value} />
        <Crit label="Année" verb={year.verb} value={year.value} />
        <Crit label="Puissance" verb={power.verb} value={power.value} />
      </div>
    </div>
  );
}

function Crit({ label, verb, value }: { label: string; verb: string; value: string }) {
  return (
    <div className="bg-panel2 border border-border rounded-lg p-3">
      <div className="text-[10px] uppercase tracking-widest text-muted">{label}</div>
      <div className="text-xs text-muted">{verb}</div>
      <div className="text-lg font-bold tabular-nums">{value}</div>
    </div>
  );
}
