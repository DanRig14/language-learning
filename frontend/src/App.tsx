import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { PublicOnlyRoute } from "./components/PublicOnlyRoute";
import { ErrorBoundary } from "./components/ui/ErrorBoundary";
import { ToastProvider } from "./components/ui/Toast";
import { AuthProvider } from "./context/AuthContext";
import { ThemeProvider } from "./context/ThemeContext";
import { TypographyProvider } from "./context/TypographyContext";
import { PwaProvider } from "./hooks/usePwa";
import { AchievementsPage } from "./pages/AchievementsPage";
import { BookReaderPage } from "./pages/BookReaderPage";
import { DictionaryPage } from "./pages/DictionaryPage";
import { GrammarPage } from "./pages/GrammarPage";
import { ImmersionScenarioPage } from "./pages/ImmersionScenarioPage";
import { ImmersionWorldPage } from "./pages/ImmersionWorldPage";
import { IslandAssessmentPage } from "./pages/IslandAssessmentPage";
import { JlptCenterPage } from "./pages/JlptCenterPage";
import { JlptExamSimulatorPage } from "./pages/JlptExamSimulatorPage";
import { KanaCourseLessonPage } from "./pages/KanaCourseLessonPage";
import { KnowledgeOverviewPage } from "./pages/KnowledgeOverviewPage";
import { KanaDeckPage } from "./pages/KanaDeckPage";
import { KanaQuizPage } from "./pages/KanaQuizPage";
import { KanjiDeckPage } from "./pages/KanjiDeckPage";
import { KanjiHomePage } from "./pages/KanjiHomePage";
import { KanjiQuizPage } from "./pages/KanjiQuizPage";
import { LearningPathPage } from "./pages/LearningPathPage";
import { ListeningLessonPage } from "./pages/ListeningLessonPage";
import { ListeningPage } from "./pages/ListeningPage";
import { LoginPage } from "./pages/LoginPage";
import { MainPage } from "./pages/MainPage";
import { PathLessonPage } from "./pages/PathLessonPage";
import { PhraseDetailPage } from "./pages/PhraseDetailPage";
import { PracticeArcadePage } from "./pages/PracticeArcadePage";
import { ReadingLibraryPage } from "./pages/ReadingLibraryPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ResourcesPage } from "./pages/ResourcesPage";
import { ReviewStudioPage } from "./pages/ReviewStudioPage";
import { SentencesPage } from "./pages/SentencesPage";
import { SpeakingStudioPage } from "./pages/SpeakingStudioPage";
import { VocabDeckPage } from "./pages/VocabDeckPage";
import { VocabHomePage } from "./pages/VocabHomePage";
import { VocabQuizPage } from "./pages/VocabQuizPage";
import { WritingStudioPage } from "./pages/WritingStudioPage";

export function App() {
  return (
    <ThemeProvider>
      <PwaProvider>
      <ToastProvider>
      <AuthProvider>
        <TypographyProvider>
        <BrowserRouter>
        <ErrorBoundary>
          <Routes>
          <Route
            path="/"
            element={
              <ProtectedRoute>
                <MainPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/kana/:script"
            element={
              <ProtectedRoute>
                <KanaDeckPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/kana/:script/lesson/:slug"
            element={
              <ProtectedRoute>
                <KanaCourseLessonPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/kana/:script/learn"
            element={
              <ProtectedRoute>
                <KanaQuizPage mode="learn" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/kana/:script/test"
            element={
              <ProtectedRoute>
                <KanaQuizPage mode="test" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vocab"
            element={
              <ProtectedRoute>
                <VocabHomePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vocab/learn"
            element={
              <ProtectedRoute>
                <VocabQuizPage mode="learn" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vocab/test"
            element={
              <ProtectedRoute>
                <VocabQuizPage mode="test" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/vocab/:category"
            element={
              <ProtectedRoute>
                <VocabDeckPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/kanji"
            element={
              <ProtectedRoute>
                <KanjiHomePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/kanji/learn"
            element={
              <ProtectedRoute>
                <KanjiQuizPage mode="learn" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/kanji/test"
            element={
              <ProtectedRoute>
                <KanjiQuizPage mode="test" />
              </ProtectedRoute>
            }
          />
          <Route
            path="/kanji/:category"
            element={
              <ProtectedRoute>
                <KanjiDeckPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sentences"
            element={
              <ProtectedRoute>
                <SentencesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/path"
            element={
              <ProtectedRoute>
                <LearningPathPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/path/lesson/:slug"
            element={
              <ProtectedRoute>
                <PathLessonPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/path/island/:chapterNumber/assessment"
            element={
              <ProtectedRoute>
                <IslandAssessmentPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/grammar"
            element={
              <ProtectedRoute>
                <GrammarPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/dictionary"
            element={
              <ProtectedRoute>
                <DictionaryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reading"
            element={
              <ProtectedRoute>
                <ReadingLibraryPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reading/:slug"
            element={
              <ProtectedRoute>
                <BookReaderPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/listening"
            element={
              <ProtectedRoute>
                <ListeningPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/listening/lesson/:slug"
            element={
              <ProtectedRoute>
                <ListeningLessonPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/speaking"
            element={
              <ProtectedRoute>
                <SpeakingStudioPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/writing"
            element={
              <ProtectedRoute>
                <WritingStudioPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/jlpt"
            element={
              <ProtectedRoute>
                <JlptCenterPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/jlpt/exam/:attemptId"
            element={
              <ProtectedRoute>
                <JlptExamSimulatorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/immersion"
            element={
              <ProtectedRoute>
                <ImmersionWorldPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/immersion/attempt/:attemptId"
            element={
              <ProtectedRoute>
                <ImmersionScenarioPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/review"
            element={
              <ProtectedRoute>
                <ReviewStudioPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/knowledge"
            element={
              <ProtectedRoute>
                <KnowledgeOverviewPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/arcade"
            element={
              <ProtectedRoute>
                <PracticeArcadePage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/resources"
            element={
              <ProtectedRoute>
                <ResourcesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/achievements"
            element={
              <ProtectedRoute>
                <AchievementsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/phrases/:phraseId"
            element={
              <ProtectedRoute>
                <PhraseDetailPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/login"
            element={
              <PublicOnlyRoute>
                <LoginPage />
              </PublicOnlyRoute>
            }
          />
          <Route
            path="/register"
            element={
              <PublicOnlyRoute>
                <RegisterPage />
              </PublicOnlyRoute>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </ErrorBoundary>
      </BrowserRouter>
        </TypographyProvider>
      </AuthProvider>
      </ToastProvider>
      </PwaProvider>
    </ThemeProvider>
  );
}

export default App;
