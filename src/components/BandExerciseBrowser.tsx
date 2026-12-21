import React, { useMemo, useState } from 'react';
import { Library } from 'lucide-react';
import { MUSCLE_GROUP_LABELS, MuscleGroup, STRENGTH_LIBRARY } from '../data/strengthLibrary';
import { TREX_BANDS } from '../data/trexExercises';
import { LibraryExerciseList } from './LibraryExerciseList';

type Filter = MuscleGroup | 'all';

/** Cała baza ćwiczeń z taśmami, z podziałem na grupy mięśni i zaleceniem taśmy z zestawu. */
export const BandExerciseBrowser: React.FC = () => {
  const bandExercises = useMemo(() => STRENGTH_LIBRARY.filter((e) => e.equipment === 'guma'), []);
  const groups = useMemo(
    () => (Object.keys(MUSCLE_GROUP_LABELS) as MuscleGroup[]).filter((g) => bandExercises.some((e) => e.group === g)),
    [bandExercises]
  );
  const [filter, setFilter] = useState<Filter>('all');
  const [open, setOpen] = useState(false);
  const list = bandExercises.filter((e) => filter === 'all' || e.group === filter);

  return (
    <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold text-slate-900 flex items-center gap-2">
            <Library className="w-5 h-5 text-orange-600" />
            Baza ćwiczeń z taśmami
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            {bandExercises.length} ćwiczeń z animacją, techniką i zaleceniem taśmy z Twojego zestawu.
          </p>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
            {TREX_BANDS.map((b) => (
              <span key={b.id} className="inline-flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-full border border-black/15" style={{ backgroundColor: b.hex }} aria-hidden="true" />
                {b.namePl.split(' ')[0]} {String(b.resistanceKg).replace('.', ',')} kg
              </span>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="px-4 py-2 text-sm font-medium border border-slate-200 rounded-lg hover:bg-slate-50"
          aria-expanded={open}
        >
          {open ? 'Zwiń' : 'Pokaż ćwiczenia'}
        </button>
      </div>
      {open && (
        <>
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Grupa mięśni">
            {(['all', ...groups] as Filter[]).map((g) => {
              const count = g === 'all' ? bandExercises.length : bandExercises.filter((e) => e.group === g).length;
              return (
                <button
                  key={g}
                  type="button"
                  onClick={() => setFilter(g)}
                  aria-pressed={filter === g}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-full border ${
                    filter === g ? 'bg-orange-600 border-orange-600 text-white' : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {g === 'all' ? 'Wszystkie' : MUSCLE_GROUP_LABELS[g]} · {count}
                </button>
              );
            })}
          </div>
          <LibraryExerciseList
            key={filter}
            exercises={list.map((e) => ({
              exerciseId: e.id,
              prescription: e.unit === 'time' ? `30–40 s${e.perSide ? ' / stronę' : ''}` : `3 × 10–12${e.perSide ? ' / stronę' : ''}`,
            }))}
          />
        </>
      )}
    </section>
  );
};
