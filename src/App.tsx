import { useEffect, useState, useRef, type CSSProperties } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Dock } from './components/Dock';
import { TopHeader, type SyncStatus } from './components/TopHeader';
import { Tabs } from './components/Tabs';
import { NotesGrid } from './components/NotesGrid';
import { AuthModal } from './components/AuthModal';
import { SplashScreen } from './components/SplashScreen';
import styles from './App.module.css';
import { useNotes } from './hooks/useNotes';
import { useToast } from './hooks/useToast';
import { ToastProvider } from './context/ToastProvider';
import { getMonthBounds, type MonthPosition } from './lib/NoteQueries';
import { checkSession, deleteAccount, loginWithGoogle, logout, type User } from './lib/auth';
import { NoteEditorModal } from './components/NoteEditorModal';
import { SettingsView } from './components/SettingsView';
import type { Note } from './types/note';
import type { View } from './types/view';
import { isOffline } from './lib/api';
import { onUpdateAvailable, reloadToUpdate } from './lib/appUpdate';

type AuthState = 'loading' | 'auth' | 'notes';

const USER_KEY = 'scribbly:user';
const GUEST_KEY = 'scribbly:guest';
const SPLASH_MIN_MS = 600;
const SPLASH_MAX_MS = 2000;

const FADE = {
  initial: { opacity: 0 },
  animate: { opacity: 1 },
  exit: { opacity: 0 },
  transition: { duration: 0.2 },
};

const SCREEN_STYLE: CSSProperties = { position: 'fixed', inset: 0, overflowY: 'auto' };

function readCachedUser(): User | null {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

function AppContent() {
  const [authState, setAuthState] = useState<AuthState>('loading');
  const [user, setUser] = useState<User | null>(null);
  const { hasUnsyncedNotes, setAuthContext } = useNotes();
  const { showToast, showActionToast } = useToast();

  useEffect(() => {
    if (!import.meta.env.PROD) return;
    return onUpdateAvailable(() =>
      showActionToast({
        key: 'app-update',
        message: 'New version available',
        actionLabel: 'Reload',
        onAction: reloadToUpdate,
      }),
    );
  }, [showActionToast]);

  useEffect(() => {
    if (!import.meta.env.PROD) return;

    const previousBuildId = localStorage.getItem('scribbly_build_id');
    if (previousBuildId && previousBuildId !== __BUILD_ID__) {
      showToast('Scribbly was updated');
    }
    localStorage.setItem('scribbly_build_id', __BUILD_ID__);
  }, [showToast]);

  useEffect(() => {
    if (authState === 'loading') return;

    if (user) {
      void setAuthContext(true, user.userId);
    } else {
      void setAuthContext(false, null);
    }
  }, [user, authState, setAuthContext]);

  useEffect(() => {
    const startedAt = Date.now();
    const cached = readCachedUser();
    const isGuest = localStorage.getItem(GUEST_KEY) === '1';
    const minimumTimers: ReturnType<typeof setTimeout>[] = [];

    const afterMinimum = (apply: () => void) => {
      const wait = Math.max(0, SPLASH_MIN_MS - (Date.now() - startedAt));
      if (wait === 0) {
        apply();
      } else {
        minimumTimers.push(setTimeout(apply, wait));
      }
    };

    const applyAuthFallback = () => {
      if (cached) {
        setUser(cached);
        setAuthState('notes');
      } else if (isGuest) {
        setAuthState('notes');
      } else {
        setAuthState('auth');
      }
    };

    const timer = setTimeout(applyAuthFallback, SPLASH_MAX_MS);
    checkSession()
      .then((result) => {
        clearTimeout(timer);
        afterMinimum(() => {
          if (result.ok) {
            localStorage.setItem(USER_KEY, JSON.stringify(result.data));
            localStorage.removeItem(GUEST_KEY);
            setUser(result.data);
            setAuthState('notes');
          } else if (result.status === 401) {
            localStorage.removeItem(USER_KEY);
            setAuthState(isGuest ? 'notes' : 'auth');
          } else {
            applyAuthFallback();
          }
        });
      })
      .catch(() => {
        clearTimeout(timer);
        afterMinimum(applyAuthFallback);
      });

    return () => {
      clearTimeout(timer);
      minimumTimers.forEach(clearTimeout);
    };
  }, []);

  const handleGoogle = async (code: string) => {
    try {
      const result = await loginWithGoogle(code);
      if (result.ok) {
        localStorage.setItem(USER_KEY, JSON.stringify(result.data));
        localStorage.removeItem(GUEST_KEY);
        setUser(result.data);
        setAuthState('notes');
        showToast('Signed in');
      } else {
        showToast(result.data.error);
      }
    } catch {
      setAuthState('auth');
      showToast('Google sign-in failed');
    }
  };

  const handleGuest = () => {
    localStorage.setItem(GUEST_KEY, '1');
    setUser(null);
    setAuthState('notes');
  };

  const handleLogout = async () => {
    if (isOffline()) {
      showToast('Go online to log out');
      return;
    }

    if (hasUnsyncedNotes() && !window.confirm("Some notes haven't synced and will be lost.")) {
      return;
    }

    const result = await logout();
    if (!result.ok) {
      console.error('Logout failed:', result.data.error);
      showToast('Failed to log out');
      return;
    }
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(GUEST_KEY);
    setUser(null);
    setAuthState('auth');
    showToast('Come back soon');
  };

  const handleDeleteAccount = async () => {
    if (isOffline()) {
      showToast('Go online to delete your account');
      return;
    }

    const result = await deleteAccount();
    if (!result.ok) {
      console.error('Account deletion failed:', result.data.error);
      showToast('Failed to delete account');
      return;
    }
    localStorage.removeItem(USER_KEY);
    localStorage.removeItem(GUEST_KEY);
    setUser(null);
    setAuthState('auth');
    showToast('Account deleted');
  };

  return (
    <AnimatePresence mode='wait'>
      {authState === 'loading' && (
        <motion.div key='splash' style={SCREEN_STYLE} {...FADE}>
          <SplashScreen />
        </motion.div>
      )}
      {authState === 'auth' && (
        <motion.div key='auth' style={SCREEN_STYLE} {...FADE}>
          <AuthModal onGoogle={handleGoogle} onGuest={handleGuest} />
        </motion.div>
      )}
      {authState === 'notes' && (
        <Dashboard
          key='dashboard'
          user={user}
          onLogout={handleLogout}
          onDeleteAccount={handleDeleteAccount}
          onLoginPrompt={() => setAuthState('auth')}
        />
      )}
    </AnimatePresence>
  );
}

function App() {
  return (
    <ToastProvider>
      <AppContent />
    </ToastProvider>
  );
}

function Dashboard({
  user,
  onLogout,
  onDeleteAccount,
  onLoginPrompt,
}: {
  user: User | null;
  onLogout: () => Promise<void>;
  onDeleteAccount: () => Promise<void>;
  onLoginPrompt: () => void;
}) {
  const { notes } = useNotes();
  const [view, setView] = useState<View>('notes');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTab, setSelectedTab] = useState('all');

  const [selectedMonth, setSelectedMonth] = useState<MonthPosition>({
    month: new Date().getMonth(),
    year: new Date().getFullYear(),
  });

  const monthBounds = getMonthBounds(notes) ?? {
    earliest: selectedMonth,
    latest: selectedMonth,
  };

  const notesCount = notes.filter((n) => !n.deleted).length;
  const trashCount = notes.filter((n) => n.deleted).length;
  const startOfToday = new Date().setHours(0, 0, 0, 0);
  const todayCount = notes.filter((n) => !n.deleted && n.timestamp >= startOfToday).length;

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<Note | null>(null);
  // the card whose note is open in the editor stays hidden while editing, and shows again as the editor starts closing
  const [hiddenId, setHiddenId] = useState<string | null>(null);
  // the next new note's id: the + button, the editor and the future card all share it for one continuous morph
  const [draftId, setDraftId] = useState(() => Date.now().toString());

  const unsyncedCount = notes.filter((n) => n.pendingSync || n.syncError).length;
  const failedCount = notes.filter((n) => n.syncError).length;

  const [isOnline, setIsOnline] = useState(() => navigator.onLine);
  const [slowSync, setSlowSync] = useState(false);

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  const hasPending = user !== null && unsyncedCount > 0;

  useEffect(() => {
    if (!hasPending) return;
    const timer = setTimeout(() => setSlowSync(true), 3000);
    return () => {
      clearTimeout(timer);
      setSlowSync(false);
    };
  }, [hasPending]);

  const showSyncBadge = user !== null && (failedCount > 0 || (unsyncedCount > 0 && (!isOnline || slowSync)));

  const [showSynced, setShowSynced] = useState(false);
  const badgeWasVisible = useRef(false);

  useEffect(() => {
    if (showSyncBadge) {
      badgeWasVisible.current = true;
      return;
    }
    if (!badgeWasVisible.current) return;
    badgeWasVisible.current = false;
    setShowSynced(true);
    const timer = setTimeout(() => setShowSynced(false), 5000);
    return () => clearTimeout(timer);
  }, [showSyncBadge]);

  const syncStatus: SyncStatus | null = showSyncBadge
    ? failedCount > 0
      ? 'failed'
      : !isOnline
        ? 'offline'
        : 'syncing'
    : showSynced
      ? 'synced'
      : null;

  const openNewNote = () => {
    setView('notes');
    setEditingNote(null);
    setEditorOpen(true);
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.key.toLowerCase() !== 'n') return;
      if (editorOpen) return;
      if ((event.target as HTMLElement).closest('input, textarea, [contenteditable="true"]')) return;
      event.preventDefault();
      openNewNote();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [editorOpen]);

  const openExistingNote = (note: Note) => {
    if (note.deleted) {
      return;
    }

    setEditingNote(note);
    setHiddenId(note.id);
    setEditorOpen(true);
  };

  return (
    <motion.div className={styles.page} {...FADE}>
      <div className={styles.shell}>
        <TopHeader
          view={view}
          userName={user?.firstName}
          userPicture={user?.picture}
          notesCount={notesCount}
          todayCount={todayCount}
          trashCount={trashCount}
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          unsyncedCount={unsyncedCount}
          syncStatus={syncStatus}
          onOpenSettings={() => setView('settings')}
        />

        {view === 'notes' && (
          <Tabs
            tab={selectedTab}
            onTabChange={setSelectedTab}
            month={selectedMonth}
            onMonthChange={setSelectedMonth}
            monthBounds={monthBounds}
          />
        )}

        {view === 'settings' ? (
          <motion.div key='settings' {...FADE}>
            <SettingsView
              isGuest={!user}
              userEmail={user?.email}
              onLogout={onLogout}
              onDeleteAccount={onDeleteAccount}
              onLoginPrompt={onLoginPrompt}
            />
          </motion.div>
        ) : (
          <NotesGrid
            view={view}
            search={searchQuery}
            tab={selectedTab}
            month={selectedMonth}
            hiddenId={hiddenId}
            onOpenNote={openExistingNote}
            onViewChange={setView}
          />
        )}
      </div>

      <Dock view={view} onViewChange={setView} onAddNote={openNewNote} draftId={draftId} trashCount={trashCount} />

      <NoteEditorModal
        open={editorOpen}
        note={editingNote}
        draftId={draftId}
        onCreated={() => setDraftId(Date.now().toString())}
        onClose={() => {
          setEditorOpen(false);
          setHiddenId(null);
        }}
      />
    </motion.div>
  );
}

export default App;
