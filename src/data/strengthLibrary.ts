// Biblioteka ćwiczeń siłowych pod kolarstwo (gumy Trex + masa ciała).
// Animacje: ExerciseGymGifsDB (github.com/JahelCuadrado/ExerciseGymGifsDB) z CDN jsDelivr,
// przypięte do commita. Pliki nie są kopiowane do repozytorium – prawa należą do autorów GIF-ów.

import type { TrexBandColor } from '../types/training';

export const GIF_DB_BASE =
  'https://cdn.jsdelivr.net/gh/JahelCuadrado/ExerciseGymGifsDB@f6d16e977fbee3c04295311c44cb8374ca8ff182/';

export type MuscleGroup =
  | 'nogi'
  | 'tyl'
  | 'biodra'
  | 'core'
  | 'plecy'
  | 'push'
  | 'lydki'
  | 'moc'
  | 'mobilnosc'
  | 'ramiona';

export type ExerciseMode = 'strength' | 'power' | 'stability' | 'mobility';

export interface LibraryExercise {
  id: string;
  name: string;
  group: MuscleGroup;
  mode: ExerciseMode;
  equipment: 'guma' | 'masa ciała';
  level: 1 | 2 | 3;
  unit: 'reps' | 'time';
  perSide?: boolean;
  /** Taśmy z zestawu: [na start, progresja]. Tylko dla ćwiczeń z gumą. */
  bands?: [TrexBandColor, TrexBandColor];
  gif: string; // ścieżka w ExerciseGymGifsDB bez rozszerzenia
  cue: string; // najważniejsza wskazówka techniczna
  why: string; // co daje na rowerze
}

export const MUSCLE_GROUP_LABELS: Record<MuscleGroup, string> = {
  nogi: 'Nogi – siła jednonóż',
  tyl: 'Tylna taśma (pośladki, dwugłowe)',
  biodra: 'Stabilizacja bioder',
  core: 'Core i antyrotacja',
  plecy: 'Plecy i postawa',
  push: 'Obręcz barkowa i ramiona',
  lydki: 'Łydki i ścięgno Achillesa',
  moc: 'Moc i dynamika',
  mobilnosc: 'Mobilność',
  ramiona: 'Ramiona i chwyt',
};

export const STRENGTH_LIBRARY: LibraryExercise[] = [
  // --- Nogi
  { id: 'split-squat-band', name: 'Przysiad bułgarski z gumą', group: 'nogi', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'quads/band-single-leg-split-squat', cue: 'Kolano przedniej nogi nad drugim palcem stopy, schodź 3 s w dół.', why: 'Siła jednej nogi w fazie nacisku na pedał (godz. 12–5).' },
  { id: 'split-squat-bw', name: 'Przysiad bułgarski (tylna noga na krześle)', group: 'nogi', mode: 'strength', equipment: 'masa ciała', level: 1, unit: 'reps', perSide: true, gif: 'glutes/one-leg-squat', cue: 'Tułów lekko pochylony, ciężar na pięcie przedniej nogi.', why: 'Wyrównuje siłę lewej i prawej nogi.' },
  { id: 'band-squat', name: 'Przysiad z gumą pod stopami', group: 'nogi', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'glutes/band-squat', cue: 'Rączki przy barkach, kolana na zewnątrz, plecy proste.', why: 'Ogólna siła czworogłowych i pośladków.' },
  { id: 'band-step-up', name: 'Wejście na podwyższenie z gumą', group: 'nogi', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'glutes/band-step-up', cue: 'Wypychaj się nogą na podwyższeniu, nie odbijaj się dolną.', why: 'Przenosi się wprost na podjazdy na stojąco.' },
  { id: 'forward-lunge', name: 'Wykrok w przód', group: 'nogi', mode: 'strength', equipment: 'masa ciała', level: 1, unit: 'reps', perSide: true, gif: 'glutes/forward-lunge-male', cue: 'Krok na tyle długi, by oba kolana tworzyły kąt ~90°.', why: 'Siła i równowaga każdej nogi osobno.' },
  { id: 'curtsey-squat', name: 'Przysiad krzyżowy (curtsey)', group: 'nogi', mode: 'strength', equipment: 'masa ciała', level: 2, unit: 'reps', perSide: true, gif: 'glutes/curtsey-squat', cue: 'Noga zakroczna przechodzi skosem za przednią, biodra przodem.', why: 'Pośladek średni – kolano nie ucieka do ramy.' },

  // --- Tylna taśma
  { id: 'band-sldl', name: 'Martwy ciąg na prostych nogach z gumą', group: 'tyl', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'glutes/band-stiff-leg-deadlift', cue: 'Biodra w tył, plecy neutralne, kolana lekko ugięte.', why: 'Dwugłowe i pośladki – mocniejsze ciągnięcie przez dolny martwy punkt.' },
  { id: 'band-pull-through', name: 'Przeciąganie gumy między nogami (pull-through)', group: 'tyl', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'glutes/band-pull-through', cue: 'Ruch z bioder, na górze mocne spięcie pośladków.', why: 'Uczy wyprostu biodra – główne źródło mocy na pedale.' },
  { id: 'glute-bridge-march', name: 'Mostek biodrowy z marszem', group: 'tyl', mode: 'stability', equipment: 'masa ciała', level: 1, unit: 'reps', perSide: true, gif: 'glutes/glute-bridge-march', cue: 'Miednica nie opada przy unoszeniu kolana.', why: 'Pośladki i stabilna miednica na siodełku.' },
  { id: 'single-leg-bridge', name: 'Mostek jednonóż', group: 'tyl', mode: 'strength', equipment: 'masa ciała', level: 2, unit: 'reps', perSide: true, gif: 'glutes/single-leg-bridge-with-outstretched-leg', cue: 'Pchaj piętą, biodra na jednej wysokości.', why: 'Siła pośladka jednej nogi.' },
  { id: 'band-hip-extension', name: 'Wyprost biodra w opadzie z gumą', group: 'tyl', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'glutes/band-bent-over-hip-extension', cue: 'Brzuch napięty, bez wyginania lędźwi.', why: 'Pośladek wielki w pozycji podobnej do kolarskiej.' },
  { id: 'standing-leg-curl', name: 'Uginanie nogi stojąc z opaską', group: 'tyl', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'hamstrings/standing-single-leg-curl', cue: 'Udo nieruchome, pięta do pośladka, powrót 3 s.', why: 'Dwugłowe uda – faza ciągnięcia pedału.' },

  // --- Biodra
  { id: 'band-abduction', name: 'Odwodzenie bioder siedząc z gumą', group: 'biodra', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'abductors/resistance-band-seated-hip-abduction', cue: 'Guma nad kolanami, kolana na zewnątrz i pauza 1 s.', why: 'Kolano prowadzone prosto nad pedałem.' },
  { id: 'monster-walk', name: 'Monster walk z gumą przy kostkach', group: 'biodra', mode: 'stability', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'glutes/monster-walk', cue: 'Półprzysiad, małe kroki w bok, guma cały czas napięta.', why: 'Pośladek średni – mniej bólu kolan na długich jazdach.' },
  { id: 'side-plank-abduction', name: 'Deska bokiem z unoszeniem nogi', group: 'biodra', mode: 'stability', equipment: 'masa ciała', level: 2, unit: 'reps', perSide: true, gif: 'abductors/side-bridge-hip-abduction', cue: 'Biodra wysoko, noga w linii tułowia.', why: 'Boczna stabilizacja tułowia i bioder.' },
  { id: 'copenhagen', name: 'Deska Kopenhaska (stopa na kanapie)', group: 'biodra', mode: 'stability', equipment: 'masa ciała', level: 3, unit: 'time', perSide: true, gif: 'adductors/side-plank-hip-adduction', cue: 'Zacznij od podparcia kolana, potem przejdź na stopę.', why: 'Przywodziciele – stabilne kolano i mniej urazów pachwiny.' },

  // --- Core
  { id: 'pallof', name: 'Wyciskanie Pallofa z gumą', group: 'core', mode: 'stability', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'abs/band-horizontal-pallof-press', cue: 'Nie pozwól gumie obrócić tułowia, wydech przy wypchnięciu.', why: 'Stabilny tułów przy mocnym pedałowaniu na stojąco.' },
  { id: 'dead-bug', name: 'Dead bug', group: 'core', mode: 'stability', equipment: 'masa ciała', level: 1, unit: 'reps', perSide: true, gif: 'abs/dead-bug', cue: 'Lędźwie przyklejone do podłogi, ruch powolny.', why: 'Core pracuje, gdy kończyny się ruszają – jak na rowerze.' },
  { id: 'side-plank', name: 'Deska bokiem', group: 'core', mode: 'stability', equipment: 'masa ciała', level: 1, unit: 'time', perSide: true, gif: 'abs/side-bridge-v-2', cue: 'Prosta linia od głowy do stóp, biodra nie opadają.', why: 'Mięśnie skośne – mniej kołysania na siodełku.' },
  { id: 'plank-leg-lift', name: 'Deska z unoszeniem nogi', group: 'core', mode: 'stability', equipment: 'masa ciała', level: 2, unit: 'time', gif: 'abs/power-point-plank', cue: 'Miednica równo, noga unoszona bez skrętu bioder.', why: 'Wytrzymałość tułowia w pozycji aero.' },
  { id: 'reverse-plank', name: 'Deska tyłem z unoszeniem nogi', group: 'core', mode: 'stability', equipment: 'masa ciała', level: 2, unit: 'reps', perSide: true, gif: 'abs/reverse-plank-with-leg-lift', cue: 'Biodra wysoko, pośladki napięte przez cały czas.', why: 'Tylna taśma i prostowniki grzbietu.' },
  { id: 'band-leg-raise', name: 'Unoszenie prostych nóg leżąc z gumą', group: 'core', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', gif: 'abs/band-lying-straight-leg-raise', cue: 'Lędźwie przy podłodze, opuszczaj powoli.', why: 'Zginacze bioder i dolny brzuch – szybszy powrót pedału.' },

  // --- Plecy
  { id: 'band-row', name: 'Wiosłowanie z gumą', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'upper-back/resistance-band-seated-straight-back-row', cue: 'Zacznij ściągnięciem łopatek, łokcie blisko tułowia.', why: 'Postawa na rowerze, mniej garbienia.' },
  { id: 'face-pull', name: 'Przyciąganie gumy do twarzy (face pull)', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'delts/band-standing-rear-delt-row', cue: 'Łokcie wysoko, kciuki na zewnątrz na końcu ruchu.', why: 'Tylne aktony barków – mniej bólu karku.' },
  { id: 'reverse-fly', name: 'Rozpiętki odwrotne z gumą', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'delts/band-reverse-fly', cue: 'Ramiona prawie proste, ściągaj łopatki.', why: 'Otwiera klatkę po godzinach w pozycji pochylonej.' },
  { id: 'y-raise', name: 'Unoszenie ramion w Y z gumą', group: 'plecy', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', gif: 'delts/band-y-raise', cue: 'Barki z dala od uszu, ruch kontrolowany.', why: 'Dolna część czworobocznego – zdrowe barki.' },
  { id: 'skier', name: 'Narciarz – ściąganie gumy prostymi ramionami', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'lats/cable-pushdown-straight-arm-v-2', cue: 'Łokcie lekko ugięte i zablokowane, ruch półkolem do ud.', why: 'Najszersze grzbietu – stabilizacja przy szarpaniu kierownicą.' },
  { id: 'swimmer', name: 'Pływak – wyprost grzbietu leżąc', group: 'plecy', mode: 'stability', equipment: 'masa ciała', level: 1, unit: 'time', gif: 'glutes/swimmer-kicks-v-2-male', cue: 'Głowa w przedłużeniu kręgosłupa, małe ruchy kończyn.', why: 'Prostowniki grzbietu – mniej bólu lędźwi na długich trasach.' },

  // --- Push
  { id: 'push-up', name: 'Pompki', group: 'push', mode: 'strength', equipment: 'masa ciała', level: 2, unit: 'reps', gif: 'pectorals/push-up', cue: 'Ciało w jednej linii, łokcie ~45° od tułowia.', why: 'Mocne podparcie na kierownicy, zwłaszcza na stojąco.' },
  { id: 'incline-push-up', name: 'Pompki na podwyższeniu', group: 'push', mode: 'strength', equipment: 'masa ciała', level: 1, unit: 'reps', gif: 'pectorals/incline-push-up', cue: 'Dłonie na krześle lub kanapie, tułów sztywny.', why: 'Łatwiejsza wersja pompek na start.' },
  { id: 'scapula-push-up', name: 'Pompki łopatkowe', group: 'push', mode: 'stability', equipment: 'masa ciała', level: 1, unit: 'reps', gif: 'serratus-anterior/scapula-push-up', cue: 'Ręce proste, ruch tylko łopatkami.', why: 'Mięsień zębaty – stabilne barki przy długiej jeździe.' },
  { id: 'band-press', name: 'Wyciskanie gumy nad głowę', group: 'push', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'delts/band-shoulder-press', cue: 'Żebra w dół, nie wyginaj lędźwi.', why: 'Równowaga barków po pracy pleców.' },

  // --- Łydki
  { id: 'band-calf-raise', name: 'Wspięcia na palce jednonóż z gumą', group: 'lydki', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'calves/band-single-leg-calf-raise', cue: 'Pełny zakres, 2 s pauzy na górze, 3 s w dół.', why: 'Łydka przenosi moc przez stopę na pedał.' },
  { id: 'calf-raise', name: 'Wspięcia na palce', group: 'lydki', mode: 'strength', equipment: 'masa ciała', level: 1, unit: 'reps', gif: 'calves/bodyweight-standing-calf-raise', cue: 'Powoli w dół, możesz stanąć na stopniu.', why: 'Zdrowe ścięgno Achillesa.' },

  // --- Moc
  { id: 'jump-squat', name: 'Przysiad z wyskokiem', group: 'moc', mode: 'power', equipment: 'masa ciała', level: 2, unit: 'reps', gif: 'glutes/jump-squat', cue: 'Maksymalnie dynamicznie w górę, miękkie lądowanie.', why: 'Szybkość rekrutacji włókien – sprinty i ataki.' },
  { id: 'split-jump', name: 'Wykroki z przeskokiem', group: 'moc', mode: 'power', equipment: 'masa ciała', level: 3, unit: 'reps', gif: 'glutes/lunge-with-jump', cue: 'Ląduj cicho, kolano nad stopą.', why: 'Moc jednej nogi – dynamiczne zrywy.' },

  // --- Mobilność
  { id: 'worlds-greatest', name: 'Wykrok z rotacją (world’s greatest stretch)', group: 'mobilnosc', mode: 'mobility', equipment: 'masa ciała', level: 1, unit: 'time', perSide: true, gif: 'hamstrings/world-greatest-stretch', cue: 'Biodro w dół, rotuj klatkę w stronę przedniej nogi.', why: 'Otwiera zginacze bioder skrócone przez siedzenie na rowerze.' },
  { id: 'hamstring-stretch', name: 'Rozciąganie dwugłowych leżąc', group: 'mobilnosc', mode: 'mobility', equipment: 'masa ciała', level: 1, unit: 'time', perSide: true, gif: 'hamstrings/hamstring-stretch', cue: 'Druga noga płasko na podłodze, bez szarpania.', why: 'Swobodniejsza pozycja w dolnym chwycie.' },
  { id: 'piriformis-stretch', name: 'Rozciąganie mięśnia gruszkowatego siedząc', group: 'mobilnosc', mode: 'mobility', equipment: 'masa ciała', level: 1, unit: 'time', perSide: true, gif: 'glutes/seated-piriformis-stretch', cue: 'Kostka na kolanie, pochyl się z prostymi plecami.', why: 'Mniej napięcia w pośladku i lędźwiach.' },
  { id: 'calf-stretch', name: 'Rozciąganie łydek przy ścianie', group: 'mobilnosc', mode: 'mobility', equipment: 'masa ciała', level: 1, unit: 'time', perSide: true, gif: 'calves/calf-stretch-with-hands-against-wall', cue: 'Pięta tylnej nogi na podłodze.', why: 'Elastyczne łydki i Achilles.' },
  { id: 'lat-stretch', name: 'Rozciąganie najszerszego grzbietu przy krześle', group: 'mobilnosc', mode: 'mobility', equipment: 'masa ciała', level: 1, unit: 'time', gif: 'lats/back-pec-stretch', cue: 'Dłonie na oparciu, biodra w tył, klatka w dół.', why: 'Otwiera barki i odcinek piersiowy.' },

  // ===== Rozszerzenie: wszystkie ćwiczenia z taśmą dostępne w bazie animacji =====
  // --- Nogi
  { id: 'split-squat-band-one-arm', name: 'Przysiad bułgarski z gumą w jednej ręce', group: 'nogi', mode: 'stability', equipment: 'guma', level: 3, unit: 'reps', perSide: true, gif: 'quads/band-one-arm-single-leg-split-squat', cue: 'Guma po stronie nogi zakrocznej, tułów nie przechyla się w bok.', why: 'Siła jednej nogi i antyrotacja tułowia naraz – jak przy mocnym podjeździe na stojąco.' },
  { id: 'band-leg-extension', name: 'Prostowanie nogi siedząc z gumą', group: 'nogi', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'quads/resistance-band-leg-extension', cue: 'Pełny wyprost kolana z pauzą 1 s, powrót 3 s.', why: 'Mięsień obszerny przyśrodkowy – stabilne kolano w dolnej fazie obrotu korby.' },
  { id: 'band-squat-row', name: 'Przysiad z wiosłowaniem z gumą', group: 'nogi', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', gif: 'glutes/band-squat-row', cue: 'Z przysiadu wstań i od razu przyciągnij rączki do żeber.', why: 'Łączy pracę nóg i pleców – jak przy sprincie z siodełka.' },

  // --- Tylna taśma
  { id: 'band-sldl-straight-back', name: 'Martwy ciąg z gumą, plecy wyprostowane', group: 'tyl', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', gif: 'glutes/band-straight-back-stiff-leg-deadlift', cue: 'Kręgosłup sztywny jak deska, ruch tylko w biodrach.', why: 'Dwugłowe i prostowniki – mocne plecy w długiej pozycji aero.' },
  { id: 'band-straight-leg-deadlift', name: 'Martwy ciąg na prostych nogach (guma pod stopami)', group: 'tyl', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'spine/band-straight-leg-deadlift', cue: 'Rączki blisko nóg, biodra w tył, wstając zepnij pośladki.', why: 'Prostowniki grzbietu i dwugłowe – mniej bólu lędźwi po długiej jeździe.' },
  { id: 'band-hip-lift', name: 'Mostek biodrowy z gumą na biodrach', group: 'tyl', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'glutes/band-hip-lift', cue: 'Guma dociśnięta dłońmi do podłogi, na górze pauza 2 s.', why: 'Pośladek wielki – najsilniejszy prostownik biodra przy pedałowaniu.' },
  { id: 'band-hip-thrust-kneeling', name: 'Wypychanie bioder w klęku z gumą', group: 'tyl', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', gif: 'glutes/resistance-band-hip-thrusts-on-knees-female', cue: 'Guma zaczepiona nisko za Tobą, biodra w przód do pełnego wyprostu.', why: 'Wyprost biodra pod obciążeniem bez obciążania kolan.' },

  // --- Biodra
  { id: 'band-hip-internal-rotation-lying', name: 'Rotacja wewnętrzna biodra leżąc z gumą', group: 'biodra', mode: 'stability', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'glutes/band-lying-hip-internal-rotation', cue: 'Kolano zgięte 90°, stopa odchodzi na zewnątrz, kolano zostaje w miejscu.', why: 'Ruchomość i kontrola biodra – kolano nie „pływa” nad pedałem.' },
  { id: 'band-hip-internal-rotation-seated', name: 'Rotacja wewnętrzna biodra siedząc z gumą', group: 'biodra', mode: 'stability', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'glutes/band-seated-hip-internal-rotation', cue: 'Siedź prosto, udo nieruchome, ruch tylko podudzia.', why: 'Zdrowe biodro przy wielu godzinach w siodle.' },

  // --- Core
  { id: 'pallof-vertical', name: 'Pionowe wyciskanie Pallofa z gumą', group: 'core', mode: 'stability', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'abs/band-vertical-pallof-press', cue: 'Wypchnij gumę nad głowę, nie pozwól tułowiowi się obrócić.', why: 'Antyrotacja z ramionami nad głową – stabilny tułów przy szarpaniu kierownicą.' },
  { id: 'band-seated-twist', name: 'Skręty tułowia siedząc z gumą', group: 'core', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'abs/band-seated-twist', cue: 'Obrót z klatki, biodra nieruchome, powrót powoli.', why: 'Mięśnie skośne – kontrola tułowia na zakrętach i w sprincie.' },
  { id: 'band-standing-twisting-crunch', name: 'Spięcie skośne stojąc z gumą', group: 'core', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'abs/band-standing-twisting-crunch', cue: 'Guma zaczepiona wysoko, ściągaj łokieć do przeciwnego kolana.', why: 'Skośne brzucha – mocny gorset przy jeździe na stojąco.' },
  { id: 'band-standing-crunch', name: 'Spięcie brzucha stojąc z gumą', group: 'core', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'abs/band-standing-crunch', cue: 'Ruch z brzucha, nie z bioder – żebra do miednicy.', why: 'Prosty brzucha – stabilna miednica przy wysokiej kadencji.' },
  { id: 'band-kneeling-twisting-crunch', name: 'Spięcie skośne w klęku z gumą', group: 'core', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'abs/band-kneeling-twisting-crunch', cue: 'Biodra nieruchome, zwijaj tułów skosem w dół.', why: 'Skośne brzucha pod obciążeniem.' },
  { id: 'band-bicycle-crunch', name: 'Rowerek z gumą na stopach', group: 'core', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'abs/band-bicycle-crunch', cue: 'Lędźwie przy podłodze, prostuj nogę powoli przeciw gumie.', why: 'Zginacze bioder i brzuch – płynny powrót pedału do góry.' },
  { id: 'band-v-up', name: 'Scyzoryk (V-up) z gumą', group: 'core', mode: 'strength', equipment: 'guma', level: 3, unit: 'reps', gif: 'abs/band-v-up', cue: 'Ręce i nogi spotykają się nad biodrami, opuszczaj 3 s.', why: 'Silny brzuch – mniej kołysania tułowiem przy dużej mocy.' },
  { id: 'band-alternating-v-up', name: 'Naprzemienny scyzoryk z gumą', group: 'core', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'abs/band-alternating-v-up', cue: 'Jedna noga i przeciwna ręka naraz, lędźwie pod kontrolą.', why: 'Koordynacja krzyżowa brzucha – jak praca nóg i tułowia na rowerze.' },
  { id: 'band-jack-knife', name: 'Brzuszki „scyzoryk” z gumą', group: 'core', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', gif: 'abs/band-jack-knife-sit-up', cue: 'Kolana do klatki, tułów w górę jednocześnie, bez szarpania.', why: 'Brzuch i zginacze bioder razem.' },
  { id: 'band-push-sit-up', name: 'Brzuszki z wypchnięciem gumy', group: 'core', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', gif: 'abs/band-push-sit-up', cue: 'Siadając wypchnij rączki przed siebie, opuszczaj 3 s.', why: 'Prosty brzucha – mocny tułów przy pozycji w dolnym chwycie.' },
  { id: 'band-rollout', name: 'Wyjazd kółkiem z asystą gumy', group: 'core', mode: 'stability', equipment: 'guma', level: 3, unit: 'reps', gif: 'abs/band-assisted-wheel-rollerout', cue: 'Biodra w linii z tułowiem, wracaj brzuchem, nie biodrami.', why: 'Antywyprost – chroni lędźwie przy długim pochyleniu.' },

  // --- Plecy
  { id: 'band-one-arm-low-row', name: 'Wiosłowanie jednorącz stojąc z gumą', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'upper-back/band-one-arm-standing-low-row', cue: 'Łokieć blisko tułowia, tułów nie obraca się za ręką.', why: 'Plecy i antyrotacja – jak przy ciągnięciu kierownicy w sprincie.' },
  { id: 'band-one-arm-twisting-row', name: 'Wiosłowanie jednorącz z rotacją siedząc', group: 'plecy', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'upper-back/band-one-arm-twisting-seated-row', cue: 'Przyciągnij i obróć klatkę za ręką, plecy proste.', why: 'Mięśnie grzbietu i skośne – ruchomy piersiowy odcinek kręgosłupa.' },
  { id: 'band-close-grip-pulldown', name: 'Ściąganie gumy wąskim chwytem', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'lats/band-close-grip-pulldown', cue: 'Guma nad drzwiami, łokcie do bioder, łopatki w dół.', why: 'Najszersze grzbietu – stabilne barki przy jeździe w dolnym chwycie.' },
  { id: 'band-underhand-pulldown', name: 'Ściąganie gumy podchwytem', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'lats/band-underhand-pulldown', cue: 'Dłonie podchwytem, ściągaj do klatki bez odchylania tułowia.', why: 'Najszersze i bicepsy – mocne ciągnięcie kierownicy na podjeździe.' },
  { id: 'band-fixed-back-pulldown', name: 'Ściąganie gumy w klęku, plecy oparte', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'lats/band-fixed-back-close-grip-pulldown', cue: 'Tułów nieruchomy, pracują tylko ramiona i łopatki.', why: 'Izolacja najszerszych grzbietu bez kompensacji lędźwiami.' },
  { id: 'band-fixed-back-underhand-pulldown', name: 'Ściąganie gumy podchwytem, plecy oparte', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'lats/band-fixed-back-underhand-pulldown', cue: 'Łokcie prowadź blisko ciała, pauza 1 s na dole.', why: 'Najszersze grzbietu i postawa.' },
  { id: 'band-kneeling-one-arm-pulldown', name: 'Ściąganie gumy jednorącz w klęku', group: 'plecy', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'lats/band-kneeling-one-arm-pulldown', cue: 'Ściągaj łokieć do biodra, tułów stabilny.', why: 'Wyrównuje siłę lewej i prawej strony pleców.' },
  { id: 'band-assisted-pull-up', name: 'Podciąganie z asystą gumy', group: 'plecy', mode: 'strength', equipment: 'guma', level: 3, unit: 'reps', gif: 'lats/band-assisted-pull-up', cue: 'Guma pod kolanem lub stopą, broda nad drążek, powrót 3 s.', why: 'Mocne plecy i chwyt – wymaga drążka.' },
  { id: 'band-shrug', name: 'Wzruszanie ramion z gumą', group: 'plecy', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'traps/band-shrug', cue: 'Barki w górę i lekko w tył, pauza 1 s, bez krążenia.', why: 'Mięśnie czworoboczne – mniej zmęczenia karku na długich jazdach.' },

  // --- Obręcz barkowa (push)
  { id: 'band-seated-shoulder-press', name: 'Wyciskanie gumy nad głowę siedząc', group: 'push', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'delts/resistance-band-seated-shoulder-press', cue: 'Plecy oparte, żebra w dół, wyprost nad głowę bez wyginania lędźwi.', why: 'Barki i triceps – stabilne podparcie na kierownicy.' },
  { id: 'band-twisting-overhead-press', name: 'Wyciskanie gumy nad głowę z rotacją', group: 'push', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'delts/band-twisting-overhead-press', cue: 'Obrót z bioder i klatki, ręka idzie w górę skosem.', why: 'Barki i tułów pracują razem – ogólna sprawność poza rowerem.' },
  { id: 'band-front-raise', name: 'Unoszenie gumy w przód', group: 'push', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'delts/band-front-raise', cue: 'Ręce prawie proste do wysokości barków, bez bujania.', why: 'Przednie aktony barków – kontrola kierownicy.' },
  { id: 'band-front-lateral-raise', name: 'Unoszenie gumy w przód i w bok', group: 'push', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'delts/band-front-lateral-raise', cue: 'Na zmianę w przód i w bok, barki z dala od uszu.', why: 'Wszechstronnie wzmocnione barki – mniej przeciążeń na wybojach.' },
  { id: 'band-chest-press-seated', name: 'Wyciskanie gumy sprzed klatki siedząc', group: 'push', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'pectorals/resistance-band-seated-chest-press', cue: 'Guma za plecami, wypychaj przed mostek, łokcie ~45°.', why: 'Klatka i triceps – mocne podparcie na kierownicy.' },
  { id: 'band-bench-press', name: 'Wyciskanie gumy leżąc', group: 'push', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'pectorals/band-bench-press', cue: 'Guma pod plecami, łopatki ściągnięte, powrót 3 s.', why: 'Klatka i triceps bez ławki i sztangi.' },
  { id: 'band-one-arm-twisting-chest-press', name: 'Wyciskanie gumy jednorącz z rotacją', group: 'push', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'pectorals/band-one-arm-twisting-chest-press', cue: 'Wypchnięcie z obrotem bioder, stopy wbite w podłogę.', why: 'Klatka i tułów razem – siła przenoszona przez cały korpus.' },
  { id: 'band-close-grip-push-up', name: 'Pompki wąskie z gumą na plecach', group: 'push', mode: 'strength', equipment: 'guma', level: 3, unit: 'reps', gif: 'triceps/band-close-grip-push-up', cue: 'Guma przełożona przez plecy, łokcie blisko tułowia.', why: 'Triceps i klatka – mocne ramiona w pozycji aero.' },

  // --- Ramiona i chwyt
  { id: 'band-side-triceps-extension', name: 'Prostowanie ramienia z gumą bokiem', group: 'ramiona', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'triceps/band-side-triceps-extension', cue: 'Łokieć nieruchomy, pełny wyprost z pauzą.', why: 'Triceps – podparcie ciała na kierownicy przez wiele godzin.' },
  { id: 'band-biceps-curl', name: 'Uginanie ramion z gumą naprzemiennie', group: 'ramiona', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'biceps/band-alternating-biceps-curl', cue: 'Łokcie przy tułowiu, opuszczaj 3 s.', why: 'Bicepsy – ciągnięcie kierownicy przy podjeździe na stojąco.' },
  { id: 'band-seated-biceps-curl', name: 'Uginanie ramion z gumą siedząc', group: 'ramiona', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'biceps/resistance-band-seated-biceps-curl', cue: 'Guma pod stopami, plecy proste, bez bujania.', why: 'Bicepsy bez kompensacji tułowiem.' },
  { id: 'band-concentration-curl', name: 'Uginanie ramienia w podporze o udo', group: 'ramiona', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'biceps/band-concentration-curl', cue: 'Łokieć oparty o udo, pełny zakres ruchu.', why: 'Izolacja bicepsa, wyrównanie stron.' },
  { id: 'band-overhead-biceps-curl', name: 'Uginanie ramienia z gumą nad głową', group: 'ramiona', mode: 'strength', equipment: 'guma', level: 2, unit: 'reps', perSide: true, gif: 'biceps/band-one-arm-overhead-biceps-curl', cue: 'Guma zaczepiona wysoko, łokieć na wysokości barku.', why: 'Biceps w innym ustawieniu barku – zdrowe stawy.' },
  { id: 'band-wrist-curl', name: 'Uginanie nadgarstków z gumą', group: 'ramiona', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'forearms/band-wrist-curl', cue: 'Przedramiona na udach, ruch tylko w nadgarstku.', why: 'Mocny chwyt – mniej drętwienia dłoni na kierownicy.' },
  { id: 'band-reverse-wrist-curl', name: 'Prostowanie nadgarstków z gumą', group: 'ramiona', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'forearms/band-reverse-wrist-curl', cue: 'Nachwyt, powoli w górę i 3 s w dół.', why: 'Prostowniki przedramienia – profilaktyka „łokcia tenisisty” od hamowania.' },

  // --- Łydki
  { id: 'band-calf-raise-both', name: 'Wspięcia na palce obunóż z gumą', group: 'lydki', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', gif: 'calves/band-two-legs-calf-raise-band-under-both-legs-v-2', cue: 'Guma pod przodostopiem, na górze pauza 1 s.', why: 'Łydki – sztywna kostka przenosi moc na pedał.' },
  { id: 'band-reverse-calf-raise', name: 'Unoszenie stopy (piszczel) z gumą', group: 'lydki', mode: 'strength', equipment: 'guma', level: 1, unit: 'reps', perSide: true, gif: 'calves/band-single-leg-reverse-calf-raise', cue: 'Guma na grzbiecie stopy, przyciągaj palce do siebie.', why: 'Mięsień piszczelowy – profilaktyka bólu przedniej części goleni.' },
];

/** Domyślne taśmy z zestawu dla ćwiczeń z gumą: [na start, progresja]. */
const GROUP_BANDS: Record<MuscleGroup, [TrexBandColor, TrexBandColor]> = {
  nogi: ['yellow', 'red'],
  tyl: ['red', 'orange'],
  biodra: ['green', 'yellow'],
  core: ['yellow', 'red'],
  plecy: ['yellow', 'red'],
  push: ['green', 'yellow'],
  lydki: ['red', 'orange'],
  moc: ['green', 'yellow'],
  mobilnosc: ['green', 'green'],
  ramiona: ['green', 'yellow'],
};
const BAND_OVERRIDES: Record<string, [TrexBandColor, TrexBandColor]> = {
  'band-squat': ['red', 'orange'],
  'band-squat-row': ['yellow', 'red'],
  'band-sldl': ['red', 'black'],
  'band-straight-leg-deadlift': ['red', 'black'],
  'band-pull-through': ['yellow', 'red'],
  'band-hip-lift': ['orange', 'black'],
  'band-hip-thrust-kneeling': ['red', 'orange'],
  'standing-leg-curl': ['green', 'yellow'],
  'band-hip-extension': ['yellow', 'red'],
  'band-leg-extension': ['green', 'yellow'],
  'monster-walk': ['green', 'yellow'],
  'band-hip-internal-rotation-lying': ['green', 'green'],
  'band-hip-internal-rotation-seated': ['green', 'green'],
  'band-leg-raise': ['green', 'yellow'],
  'band-bicycle-crunch': ['green', 'yellow'],
  'band-v-up': ['green', 'yellow'],
  'band-alternating-v-up': ['green', 'yellow'],
  'band-jack-knife': ['green', 'yellow'],
  'band-rollout': ['red', 'yellow'],
  'band-assisted-pull-up': ['black', 'red'],
  'face-pull': ['green', 'yellow'],
  'reverse-fly': ['green', 'yellow'],
  'y-raise': ['green', 'green'],
  'band-shrug': ['red', 'orange'],
  'band-bench-press': ['yellow', 'red'],
  'band-close-grip-push-up': ['green', 'yellow'],
  'band-wrist-curl': ['green', 'green'],
  'band-reverse-wrist-curl': ['green', 'green'],
  'band-reverse-calf-raise': ['green', 'yellow'],
  'band-calf-raise': ['yellow', 'red'],
};
for (const ex of STRENGTH_LIBRARY) {
  if (ex.equipment === 'guma' && !ex.bands) ex.bands = BAND_OVERRIDES[ex.id] ?? GROUP_BANDS[ex.group];
}

export function getLibraryExercise(id: string): LibraryExercise | undefined {
  return STRENGTH_LIBRARY.find((e) => e.id === id);
}

export function libraryGifUrls(ex: LibraryExercise): { gifUrl: string; thumbUrl: string } {
  return { gifUrl: `${GIF_DB_BASE}${ex.gif}.gif`, thumbUrl: `${GIF_DB_BASE}${ex.gif}.thumb.webp` };
}
