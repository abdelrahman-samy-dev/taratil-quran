import { ErrorBoundary, LocationProvider, Route, Router, lazy } from 'preact-iso';
import { Shell } from './layout/Shell';
import { NotFound } from './layout/NotFound';

// Every screen is its own chunk; Home is small and loads with the shell.
import Home from './features/home/HomePage';
const Mushaf = lazy(() => import('./features/mushaf/MushafPage'));
const Listen = lazy(() => import('./features/listen/ListenPage'));
const ListenMine = lazy(() => import('./features/listen/MinePage'));
const Tafsir = lazy(() => import('./features/tafsir/TafsirPage'));
const Tasmee = lazy(() => import('./features/tasmee/TasmeePage'));
const Azkar = lazy(() => import('./features/azkar/AzkarPage'));
const Prayer = lazy(() => import('./features/prayer/PrayerPage'));
const Qibla = lazy(() => import('./features/prayer/QiblaPage'));
const Tasbeeh = lazy(() => import('./features/tasbeeh/TasbeehPage'));
const Asma = lazy(() => import('./features/asma/AsmaPage'));
const Radio = lazy(() => import('./features/radio/RadioPage'));
const Hadith = lazy(() => import('./features/hadith/HadithPage'));
const Werd = lazy(() => import('./features/werd/WerdPage'));
const Search = lazy(() => import('./features/search/SearchPage'));
const Settings = lazy(() => import('./features/settings/SettingsPage'));
const Library = lazy(() => import('./features/library/LibraryPage'));
const Learn = lazy(() => import('./features/learn/LearnPage'));
const Seerah = lazy(() => import('./features/seerah/SeerahPage'));
const SeerahTree = lazy(() => import('./features/seerah/tree/TreePage'));
const Sahaba = lazy(() => import('./features/sahaba/SahabaPage'));

export function App() {
  return (
    <LocationProvider>
      <ErrorBoundary>
        <Shell>
          <Router>
            <Route path="/" component={Home} />
            <Route path="/mushaf" component={Mushaf} />
            <Route path="/mushaf/:page" component={Mushaf} />
            <Route path="/listen" component={Listen} />
            <Route path="/listen/mine" component={ListenMine} />
            <Route path="/tafsir" component={Tafsir} />
            <Route path="/tafsir/tasmee" component={Tasmee} />
            <Route path="/tafsir/:surah" component={Tafsir} />
            <Route path="/azkar" component={Azkar} />
            <Route path="/azkar/:cat" component={Azkar} />
            <Route path="/azkar/:cat/:id" component={Azkar} />
            <Route path="/prayer" component={Prayer} />
            <Route path="/qibla" component={Qibla} />
            <Route path="/tasbeeh" component={Tasbeeh} />
            <Route path="/asma" component={Asma} />
            <Route path="/radio" component={Radio} />
            <Route path="/hadith" component={Hadith} />
            <Route path="/hadith/:book" component={Hadith} />
            <Route path="/werd" component={Werd} />
            <Route path="/search" component={Search} />
            <Route path="/library" component={Library} />
            <Route path="/learn" component={Learn} />
            <Route path="/learn/:course" component={Learn} />
            <Route path="/seerah/tree/:which?" component={SeerahTree} />
            <Route path="/seerah" component={Seerah} />
            <Route path="/seerah/:book" component={Seerah} />
            <Route path="/seerah/:book/:n" component={Seerah} />
            <Route path="/sahaba" component={Sahaba} />
            <Route path="/sahaba/:n" component={Sahaba} />
            <Route path="/settings" component={Settings} />
            <Route default component={NotFound} />
          </Router>
        </Shell>
      </ErrorBoundary>
    </LocationProvider>
  );
}
