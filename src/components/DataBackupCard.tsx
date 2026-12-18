import React, { useRef, useState } from 'react';
import { Download, Upload } from 'lucide-react';
import { ConfirmationModal } from './ConfirmationModal';
import {
  BackupFile,
  countLocalEntries,
  downloadBackup,
  parseBackup,
  restoreBackup,
  summarizeBackup,
} from '../services/backup';

const fmtDateTime = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('pl-PL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/** Eksport i import wszystkich danych aplikacji z tej przeglądarki (przenosiny na inny adres lub urządzenie). */
export const DataBackupCard: React.FC = () => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [includeSecrets, setIncludeSecrets] = useState(true);
  const [message, setMessage] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);
  const [pending, setPending] = useState<BackupFile | null>(null);
  const [busy, setBusy] = useState(false);

  const handleExport = () => {
    try {
      const n = downloadBackup(includeSecrets);
      setMessage({ tone: 'ok', text: `Pobrano plik kopii (${n} wpisów).` });
    } catch {
      setMessage({ tone: 'error', text: 'Nie udało się przygotować pliku kopii.' });
    }
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const backup = parseBackup(await file.text());
      setMessage(null);
      setPending(backup);
    } catch (err) {
      setMessage({ tone: 'error', text: err instanceof Error ? err.message : 'Nie udało się odczytać pliku.' });
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const summary = pending ? summarizeBackup(pending) : null;
  const localEntries = pending ? countLocalEntries() : 0;

  const confirmImport = () => {
    if (!pending) return;
    setBusy(true);
    try {
      restoreBackup(pending);
      window.location.reload();
    } catch {
      setBusy(false);
      setPending(null);
      setMessage({ tone: 'error', text: 'Nie udało się zapisać danych w przeglądarce (brak miejsca?).' });
    }
  };

  return (
    <section aria-labelledby="backup-title" className="card-vl p-5 sm:p-6 space-y-4">
      <div>
        <h2 id="backup-title" className="font-display text-base font-bold text-ink">
          Kopia danych
        </h2>
        <p className="mt-1 text-sm text-ink-secondary">
          Dane aplikacji są zapisane tylko w tej przeglądarce, osobno dla każdego adresu strony. Żeby przenieść
          zawodników, plany, kalendarz i dziennik na nowy adres lub inne urządzenie, pobierz plik tutaj i wczytaj
          go tam.
        </p>
      </div>

      <label className="flex items-start gap-2.5 text-sm text-ink cursor-pointer">
        <input
          type="checkbox"
          checked={includeSecrets}
          onChange={(e) => setIncludeSecrets(e.target.checked)}
          className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]"
        />
        <span>
          Dołącz połączenia z Intervals.icu i Stravą (klucz API, dane aplikacji i tokeny)
          <span className="block text-xs text-ink-muted">
            Plik będzie wtedy zawierał Twoje klucze — nie wysyłaj go nikomu.
          </span>
        </span>
      </label>

      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={handleExport} className="btn-vl-primary">
          <Download className="w-4 h-4" aria-hidden="true" />
          Pobierz kopię
        </button>
        <button type="button" onClick={() => fileRef.current?.click()} className="btn-vl">
          <Upload className="w-4 h-4" aria-hidden="true" />
          Wczytaj kopię…
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="sr-only"
          aria-label="Plik kopii danych"
          onChange={(e) => handleFile(e.target.files?.[0])}
        />
      </div>

      {message && (
        <p
          role={message.tone === 'error' ? 'alert' : 'status'}
          className={`text-sm ${message.tone === 'error' ? 'text-red-600' : 'text-ink-secondary'}`}
        >
          {message.text}
        </p>
      )}

      <ConfirmationModal
        open={Boolean(pending)}
        title="Wczytać kopię danych?"
        description="Dane z pliku zastąpią w tej przeglądarce dane o tych samych nazwach (np. kalendarz i profil). Wpisy, których nie ma w pliku, zostaną bez zmian. Po wczytaniu strona się odświeży."
        details={
          summary
            ? [
                `Kopia z ${fmtDateTime(summary.exportedAt)}${summary.source ? ` (${summary.source})` : ''}`,
                `Zawodnicy: ${summary.athletes} · treningi w kalendarzu: ${summary.calendarEvents} · wpisy: ${summary.entries}`,
                summary.includesSecrets
                  ? 'Zawiera połączenia z Intervals.icu i Stravą.'
                  : 'Bez połączeń z Intervals.icu i Stravą — połączysz je ponownie w Integracjach.',
                localEntries > 0
                  ? `W tej przeglądarce są już dane (${localEntries} wpisów). Jeśli chcesz je zachować, anuluj i najpierw pobierz ich kopię.`
                  : 'Ta przeglądarka nie ma jeszcze danych aplikacji.',
              ]
            : undefined
        }
        confirmLabel="Wczytaj kopię"
        busy={busy}
        onConfirm={confirmImport}
        onCancel={() => setPending(null)}
      />
    </section>
  );
};
