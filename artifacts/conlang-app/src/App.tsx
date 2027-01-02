import { Switch, Route, Router as WouterRouter, useSearch } from "wouter";
import { ThemeProvider } from "next-themes";
import { Tour } from "@/components/tour";
import { useAuth } from "@workspace/auth-web";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard";
import LandingPage from "@/pages/landing";
import { Skeleton } from "@/components/ui/skeleton";
import Practice from "@/pages/practice";
import PracticeHub from "@/pages/practice-hub";
import QuestionsList from "@/pages/questions";
import QuestionForm from "@/pages/question-form";
import LanguagesPage from "@/pages/languages";
import LanguageDetailPage from "@/pages/language-detail";
import VocabularyPage from "@/pages/vocabulary";
import WordsPage from "@/pages/words";
import DictionaryPage from "@/pages/dictionary";
import DiscoverPage from "@/pages/discover";
import SearchPage from "@/pages/search";
import AccountPage from "@/pages/account";
import ProfilePage from "@/pages/profile";
import LoginPage from "@/pages/login";
import BadgesPage from "@/pages/badges";
import LibraryPage from "@/pages/library";
import SettingsPage from "@/pages/settings";
import FriendsPage from "@/pages/friends";
import ScriptPage from "@/pages/script";
import PhonologyPage from "@/pages/phonology";
import { PrivacyPage, TermsPage } from "@/pages/legal";

// Fail fast enough that an error message appears within a few seconds, with one automatic retry.
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, retryDelay: 1000 } } });

// Remount Practice whenever the search string changes (e.g. ?all=true, ?starred=true, ?tag=nouns)
function PracticeRoute() {
  const search = useSearch();
  // Without options, /practice is the menu; with options it is a session.
  if (!search) return <PracticeHub />;
  return <Practice key={search} />;
}

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/languages" component={LanguagesPage} />
      <Route path="/languages/:id/vocabulary" component={VocabularyPage} />
      <Route path="/languages/:id/words" component={WordsPage} />
      <Route path="/languages/:id/dictionary" component={DictionaryPage} />
      <Route path="/discover" component={DiscoverPage} />
      <Route path="/languages/:id/script" component={ScriptPage} />
      <Route path="/languages/:id/sounds" component={PhonologyPage} />
      <Route path="/languages/:id" component={LanguageDetailPage} />
      <Route path="/practice" component={PracticeRoute} />
      <Route path="/questions" component={QuestionsList} />
      <Route path="/search" component={SearchPage} />
      <Route path="/questions/new" component={QuestionForm} />
      <Route path="/questions/:id/edit" component={QuestionForm} />
      <Route path="/library" component={LibraryPage} />
      <Route path="/settings" component={SettingsPage} />
      <Route path="/badges" component={BadgesPage} />
      <Route path="/friends" component={FriendsPage} />
      <Route path="/account" component={AccountPage} />
      <Route path="/u/:id" component={ProfilePage} />
      <Route path="/login" component={LoginPage} />
      <Route path="/privacy" component={PrivacyPage} />
      <Route path="/terms" component={TermsPage} />
      <Route component={NotFound} />
    </Switch>
  );
}

function Home() {
  const { isAuthenticated, isLoading } = useAuth();
  if (isLoading) return <div className="p-6"><Skeleton className="h-40 w-full max-w-3xl rounded-2xl" /></div>;
  return isAuthenticated ? <Dashboard /> : <LandingPage />;
}

function AppTour() {
  const { isAuthenticated } = useAuth();
  return <Tour enabled={isAuthenticated} />;
}

function App() {
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem storageKey="fiolingo.theme" disableTransitionOnChange>
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <Router />
          <AppTour />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
    </ThemeProvider>
  );
}

export default App;
