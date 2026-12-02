import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { 
  Play, 
  Settings as SettingsIcon, 
  Plus, 
  Sparkles, 
  Flame,
  Laptop,
  Globe,
  FileCheck,
  Archive,
  HeartHandshake,
  X,
  Cloud,
  RotateCcw,
  Loader2,
  Check,
  AlertCircle
} from 'lucide-react';
import { PrayerData, AppSettings, PrayerCard, PrayerSubject, PrayerCategory, ScheduleCadenceType, EveryNWeeksSchedule, TopicPriority } from './types/prayer';
import { loadPrayerData, savePrayerData, loadSettings, saveSettings, isTauriEnvironment } from './services/storage';
import { applyTheme, setupSystemThemeListener } from './services/theme';
import { 
  generateSessionPlan, 
  syncDailyRotation, 
  getLocalDateString, 
  getSubjectPrayerUnits,
  advanceBatchRotationOffsets,
  getDaysDifference
} from './services/scheduler';
import { 
  sanitizeThreadUpdates, 
  moveCardsToArchive, 
  archiveEntireTopic,
  undoArchiveCards,
  undoArchiveTopic,
  addNewCard, 
  addCardUpdate, 
  editCardText,
  renameTopic,
  unarchiveCard,
  deleteArchivedCard,
  deleteArchivedSubject
} from './services/prayerOperations';
import { GuidedSessionModal } from './components/GuidedSessionModal';
import { SettingsModal } from './components/SettingsModal';
import { QuickCaptureModal } from './components/QuickCaptureModal';
import { SupplicationTree } from './components/SupplicationTree';
import { CategoryCardsView } from './components/CategoryCardsView';
import { ArchiveToThanksgivingModal } from './components/ArchiveToThanksgivingModal';
import { DEFAULT_PRAYER_DATA } from './data/defaultData';
import { handleWindowDrag, handleWindowDoubleClick } from './utils/windowDrag';

export function App() {
  const [prayerData, setPrayerData] = useState<PrayerData | null>(null);
  const [settings, setSettings] = useState<AppSettings>(loadSettings());
  const [activeTab, setActiveTab] = useState<string>('Supplication');
  const [isSessionActive, setIsSessionActive] = useState<boolean>(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState<boolean>(false);
  const [isQuickCaptureOpen, setIsQuickCaptureOpen] = useState<boolean>(false);
  const [pendingArchiveCard, setPendingArchiveCard] = useState<{ subjectName: string; card: PrayerCard } | null>(null);
  const [archiveToast, setArchiveToast] = useState<{ subjectName: string; card: PrayerCard; archivedCards: PrayerCard[]; text: string } | null>(null);
  const [currentFilePath, setCurrentFilePath] = useState<string>('');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [saveStatus, setSaveStatus] = useState<'synced' | 'saving' | 'error'>('synced');
  const [lastSaveError, setLastSaveError] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const toastStartTimeRef = useRef<number>(0);
  const toastRemainingTimeRef = useRef<number>(5000);
  const [archiveToastKey, setArchiveToastKey] = useState<number>(0);

  const showDashboardUndoToast = (toastData: { subjectName: string; card: PrayerCard; archivedCards: PrayerCard[]; text: string }) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setArchiveToast(toastData);
    setArchiveToastKey(prev => prev + 1);
    toastRemainingTimeRef.current = 5000;
    toastStartTimeRef.current = Date.now();

    toastTimerRef.current = window.setTimeout(() => {
      setArchiveToast(null);
      toastTimerRef.current = null;
    }, 5000);
  };

  const handleToastMouseEnter = () => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    const elapsed = Date.now() - toastStartTimeRef.current;
    toastRemainingTimeRef.current = Math.max(1500, toastRemainingTimeRef.current - elapsed);
  };

  const handleToastMouseLeave = () => {
    toastStartTimeRef.current = Date.now();
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setArchiveToast(null);
      toastTimerRef.current = null;
    }, toastRemainingTimeRef.current);
  };

  // Synchronize theme on launch and when settings.theme changes
  useEffect(() => {
    applyTheme(settings.theme || 'dark');

    if ((settings.theme || 'dark') === 'system') {
      const cleanup = setupSystemThemeListener(() => {
        applyTheme('system');
      });
      return cleanup;
    }
  }, [settings.theme]);

  // Load state on launch and automatically sync daily rotation
  useEffect(() => {
    async function init() {
      const { data, filePath } = await loadPrayerData(settings.filePath);
      data.Categories = sanitizeThreadUpdates(data.Categories);

      // Ensure Archive category is visible and remove legacy overrides
      data.Categories.forEach(cat => {
        if (cat.name.toLowerCase() === 'archive') {
          cat.visible = true;
        }
        cat.subjects.forEach(sub => {
          if (sub.name.trim().toLowerCase() === 'day' && sub.priorityLevel) {
            delete sub.priorityLevel;
            sub.priority = 'medium';
          } else if (sub.priorityLevel === 10000) {
            delete sub.priorityLevel;
            sub.priority = 'medium';
          }
        });
      });


      const previousRotationDate = data.Metadata.dailyRotation?.lastRotationDate || getLocalDateString();
      const daysPassed = getDaysDifference(previousRotationDate, getLocalDateString());

      const { rotation: updatedRotation, changed } = syncDailyRotation(
        data.Metadata.dailyRotation,
        new Date(),
        settings.supplicationTopicsLimit || 3
      );
      if (changed) {
        if (daysPassed > 0) {
          data.Categories = advanceBatchRotationOffsets(data.Categories, daysPassed);
        }
        data.Metadata.dailyRotation = updatedRotation;
        await savePrayerData(data, settings.filePath);
      }
      setPrayerData(data);
      setCurrentFilePath(filePath);
    }
    init();
  }, [settings.filePath, settings.supplicationTopicsLimit]);

  // Synchronize state changes to local JSON file
  const persistState = useCallback(async (updatedData: PrayerData, customPath?: string) => {
    setPrayerData(updatedData);
    setSaveStatus('saving');
    setLastSaveError(null);
    const startTime = Date.now();
    try {
      const target = customPath || currentFilePath || settings.filePath;
      const result = await savePrayerData(updatedData, target);
      const elapsed = Date.now() - startTime;
      const remainingDelay = Math.max(0, 450 - elapsed);

      setTimeout(() => {
        if (result.success) {
          setSaveStatus('synced');
          if (result.filePath && result.filePath !== currentFilePath) {
            setCurrentFilePath(result.filePath);
          }
        } else {
          console.error('[App] Save error:', result.error);
          setSaveStatus('error');
          setLastSaveError(result.error || 'Failed to write file');
        }
      }, remainingDelay);
    } catch (err: any) {
      console.error('[App] Save failed:', err);
      setTimeout(() => {
        setSaveStatus('error');
        setLastSaveError(err?.message || 'Failed to save');
      }, 300);
    }
  }, [currentFilePath, settings.filePath]);

  // Automatic daily rotation check (advances at midnight or when awakening after a new day)
  useEffect(() => {
    if (!prayerData) return;

    const checkDayTransition = () => {
      const previousDate = prayerData.Metadata.dailyRotation?.lastRotationDate || getLocalDateString();
      const daysPassed = getDaysDifference(previousDate, getLocalDateString());

      const { rotation: updatedRotation, changed } = syncDailyRotation(
        prayerData.Metadata.dailyRotation,
        new Date(),
        settings.supplicationTopicsLimit || 3
      );
      if (changed) {
        const updatedCategories = daysPassed > 0
          ? advanceBatchRotationOffsets(prayerData.Categories, daysPassed)
          : prayerData.Categories;

        const updatedData = {
          ...prayerData,
          Categories: updatedCategories,
          Metadata: {
            ...prayerData.Metadata,
            dailyRotation: updatedRotation
          }
        };
        persistState(updatedData);
      }
    };

    // Check every 20 seconds to smoothly catch midnight transitions or laptop wake
    const intervalId = window.setInterval(checkDayTransition, 20000);
    return () => clearInterval(intervalId);
  }, [prayerData, settings.supplicationTopicsLimit, persistState]);

  // Register Global Hotkey (Cmd + Shift + P)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.shiftKey && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        setIsQuickCaptureOpen(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    // Tauri native global shortcut
    if (isTauriEnvironment()) {
      import('@tauri-apps/plugin-global-shortcut').then(({ register }) => {
        register('CommandOrControl+Shift+P', (event) => {
          if (event.state === 'Pressed') {
            setIsQuickCaptureOpen(true);
          }
        }).catch(err => console.warn('Could not register native shortcut:', err));
      }).catch(err => console.warn('Global shortcut plugin error:', err));
    }

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Pre-generate today's session plan based on scheduling engine & daily rotation offsets
  const sessionPlan = useMemo(() => {
    if (!prayerData) return { Adoration: [], Confession: [], Thanksgiving: [], Supplication: [] };
    return generateSessionPlan(
      prayerData.Categories,
      new Date(),
      settings.supplicationTopicsLimit || 3,
      prayerData.Metadata.dailyRotation?.offsets,
      prayerData.Metadata.dailyRotation?.freshSetCount
    );
  }, [prayerData, settings.supplicationTopicsLimit]);

  const totalSessionCards = useMemo(() => {
    return Object.values(sessionPlan).reduce(
      (acc, topics) => acc + topics.reduce((sum, t) => sum + t.cards.length, 0),
      0
    );
  }, [sessionPlan]);

  if (!prayerData) {
    return (
      <div className="h-screen w-screen flex flex-col items-center justify-center bg-neutral-950 text-neutral-400">
        <Sparkles className="w-8 h-8 animate-spin text-amber-500 mb-3" />
        <p className="text-sm">Loading prayer journal...</p>
      </div>
    );
  }

  // Mark topic and its cards as prayed in session (records prayer history without advancing daily queue)
  const handleTopicPrayed = (categoryName: string, subjectName: string, cards: PrayerCard[]) => {
    const nowIso = new Date().toISOString();
    const cardKeys = new Set(cards.map(c => c.createdDate + c.text));

    const updatedCategories = prayerData.Categories.map(cat => {
      if (cat.name.trim().toLowerCase() === categoryName.trim().toLowerCase()) {
        const updatedSubjects = cat.subjects.map(sub => {
          if (sub.name === subjectName) {
            const updatedCards = sub.cards.map(c => {
              if (cardKeys.has(c.createdDate + c.text)) {
                return {
                  ...c,
                  lastPrayed: nowIso,
                  seenCount: (c.seenCount || 0) + 1
                };
              }
              return c;
            });

            return {
              ...sub,
              lastPrayed: nowIso,
              schedulingTimestamp: nowIso,
              seenCount: (sub.seenCount || 0) + 1,
              cards: updatedCards
            };
          }
          return sub;
        });
        return { ...cat, subjects: updatedSubjects };
      }
      return cat;
    });

    persistState({ ...prayerData, Categories: updatedCategories });
  };

  // Start a prayer session with a freshly issued set of prayer requests on demand
  const handleStartFreshSession = () => {
    if (!prayerData) return;

    const suppLimit = settings.supplicationTopicsLimit || 3;
    const currentOffsets = prayerData.Metadata.dailyRotation?.offsets || {
      Adoration: 0,
      Confession: 0,
      Thanksgiving: 0,
      Supplication: 0
    };

    const newOffsets = {
      Adoration: (currentOffsets.Adoration || 0) + 1,
      Confession: (currentOffsets.Confession || 0) + 1,
      Thanksgiving: (currentOffsets.Thanksgiving || 0) + 1,
      Supplication: (currentOffsets.Supplication || 0) + suppLimit
    };

    const updatedCategories = advanceBatchRotationOffsets(prayerData.Categories, 1);
    const newFreshCount = (prayerData.Metadata.dailyRotation?.freshSetCount || 0) + 1;

    const updatedMetadata = {
      ...prayerData.Metadata,
      dailyRotation: {
        lastRotationDate: prayerData.Metadata.dailyRotation?.lastRotationDate || getLocalDateString(),
        offsets: newOffsets,
        freshSetCount: newFreshCount
      }
    };

    persistState({ ...prayerData, Categories: updatedCategories, Metadata: updatedMetadata });
    setIsSessionActive(true);
  };

  // Directly archive card to Archive tab immediately upon clicking Archive
  const handleArchiveRequest = (subjectName: string, card: PrayerCard, isEntireThread: boolean = false) => {
    if (!prayerData) return;
    const { updatedCategories, archivedCards } = moveCardsToArchive(prayerData.Categories, subjectName, card, isEntireThread);
    persistState({ ...prayerData, Categories: updatedCategories });

    // Show discrete undo toast on dashboard if session modal is not currently active
    if (!isSessionActive) {
      const archivedItem = archivedCards[0] || card;
      showDashboardUndoToast({
        subjectName,
        card: archivedItem,
        archivedCards,
        text: card.text
      });
    }
  };

  // Archive an entire topic / subject to Archive tab
  const handleArchiveTopic = (categoryName: string, subjectName: string): PrayerCard[] => {
    if (!prayerData) return [];
    const { updatedCategories, archivedCards } = archiveEntireTopic(prayerData.Categories, categoryName, subjectName);
    persistState({ ...prayerData, Categories: updatedCategories });

    if (!isSessionActive) {
      showDashboardUndoToast({
        subjectName,
        card: archivedCards[0] || { text: subjectName, createdDate: new Date().toISOString(), ordering: 0, archived: true, seenCount: 0, isMarkdown: false },
        archivedCards,
        text: `Topic "${subjectName}"`
      });
    }

    return archivedCards;
  };

  // Undo archive: remove cards from Archive category and restore to active category & subject
  const handleUndoArchive = (subjectName: string, cardsToRestore: PrayerCard[], categoryName?: string) => {
    if (!prayerData) return;
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    const catName = categoryName || cardsToRestore[0]?.originalCategory;
    const { updatedCategories } = catName
      ? undoArchiveTopic(prayerData.Categories, catName, subjectName, cardsToRestore)
      : undoArchiveCards(prayerData.Categories, subjectName, cardsToRestore);
    persistState({ ...prayerData, Categories: updatedCategories });
    setArchiveToast(null);
  };

  // Perform Archive Only (if initiated from modal)
  const handleConfirmArchiveOnly = () => {
    setPendingArchiveCard(null);
  };

  // Add Thanksgiving card for an already-archived card
  const handleConfirmWithThanksgiving = (thanksgivingNote: string) => {
    if (!pendingArchiveCard || !prayerData) return;
    const { subjectName } = pendingArchiveCard;
    const nowIso = new Date().toISOString();

    const norm = (s: string) => s.trim().toLowerCase().replace(/[\u2018\u2019']/g, "'");
    const thanksgivingCat = prayerData.Categories.find(c => c.name.toLowerCase() === 'thanksgiving');
    if (thanksgivingCat) {
      let targetSubject = thanksgivingCat.subjects.find(s => norm(s.name) === 'answered prayers' || norm(s.name) === norm(subjectName));
      if (!targetSubject && thanksgivingCat.subjects.length > 0) {
        targetSubject = thanksgivingCat.subjects[0];
      }

      const newThanksCard: PrayerCard = {
        text: thanksgivingNote,
        ordering: 0,
        createdDate: nowIso,
        archived: false,
        seenCount: 0,
        isMarkdown: false
      };

      if (targetSubject) {
        targetSubject.cards.unshift(newThanksCard);
        persistState({ ...prayerData });
      }
    }

    setPendingArchiveCard(null);
  };

  // Add new card to a subject
  const handleAddNewCard = (subjectName: string, text: string): PrayerCard | null => {
    if (!prayerData) return null;
    const { updatedCategories, newCard } = addNewCard(prayerData.Categories, subjectName, text);
    if (newCard) {
      persistState({ ...prayerData, Categories: updatedCategories });
    }
    return newCard;
  };

  // Add thread update card to a stack
  const handleAddCardUpdate = (subjectName: string, parentCard: PrayerCard, newText: string): PrayerCard | null => {
    if (!prayerData) return null;
    const { updatedCategories, newCard } = addCardUpdate(prayerData.Categories, subjectName, parentCard, newText);
    if (newCard) {
      persistState({ ...prayerData, Categories: updatedCategories });
    }
    return newCard;
  };

  // Edit prayer card or sub-prayer text inline
  const handleEditCardText = (categoryName: string, subjectName: string, card: PrayerCard, newText: string) => {
    if (!prayerData || !newText.trim()) return;
    const { updatedCategories, updatedCard } = editCardText(
      prayerData.Categories,
      categoryName,
      subjectName,
      card,
      newText
    );
    if (updatedCard) {
      persistState({ ...prayerData, Categories: updatedCategories });
    }
  };

  // Rename topic / subject inline
  const handleRenameTopic = (categoryName: string, oldName: string, newName: string) => {
    if (!prayerData || !newName.trim() || oldName === newName.trim()) return;
    const { updatedCategories, success } = renameTopic(prayerData.Categories, oldName, newName, categoryName);
    if (success) {
      persistState({ ...prayerData, Categories: updatedCategories });
    }
  };

  // Restore / Unarchive Card from Archive category back to active category & subject
  const handleUnarchiveCard = (subjectName: string, card: PrayerCard) => {
    if (!prayerData) return;
    const { updatedCategories } = unarchiveCard(prayerData.Categories, subjectName, card);
    persistState({ ...prayerData, Categories: updatedCategories });
  };

  // Permanently delete a card from Archive category altogether
  const handleDeleteArchivedCard = (subjectName: string, card: PrayerCard) => {
    if (!prayerData) return;
    const { updatedCategories } = deleteArchivedCard(prayerData.Categories, subjectName, card);
    persistState({ ...prayerData, Categories: updatedCategories });
  };

  // Permanently delete an entire subject from Archive category altogether
  const handleDeleteArchivedSubject = (subjectName: string) => {
    if (!prayerData) return;
    const { updatedCategories } = deleteArchivedSubject(prayerData.Categories, subjectName);
    persistState({ ...prayerData, Categories: updatedCategories });
  };

  // Add new topic / subject to a category
  const handleAddNewTopic = (categoryName: string, topicName: string) => {
    if (!topicName.trim() || !prayerData) return;
    const nowIso = new Date().toISOString();

    const updatedCategories = prayerData.Categories.map(cat => {
      if (cat.name.trim().toLowerCase() === categoryName.trim().toLowerCase()) {
        const maxOrdering = cat.subjects.reduce((max, s) => Math.max(max, s.ordering || 0), 0);
        const newSubject: PrayerSubject = {
          name: topicName.trim(),
          ordering: maxOrdering + 1,
          createdDate: nowIso,
          priorityLevel: 0,
          schedulingMode: 0,
          seenCount: 0,
          cards: []
        };
        return {
          ...cat,
          subjects: [...cat.subjects, newSubject]
        };
      }
      return cat;
    });

    persistState({ ...prayerData, Categories: updatedCategories });
  };

  // Update scheduling configuration for a topic / subject
  const handleUpdateTopicSchedule = (
    categoryName: string,
    subjectName: string,
    schedule: {
      schedulingMode?: number;
      scheduleType?: ScheduleCadenceType;
      dayOfTheWeekMask?: number;
      everyNWeeks?: EveryNWeeksSchedule;
      daysOfMonth?: number[];
      priority?: TopicPriority;
      priorityLevel?: number;
      sessionCardLimit?: number;
      cardSelectionMode?: 'sequential' | 'random';
      cardRotationOffset?: number;
    }
  ) => {
    if (!prayerData) return;
    const normalize = (s: string) => s.trim().toLowerCase().replace(/[\u2018\u2019']/g, '');
    const targetNormalized = normalize(subjectName);
    const updatedCategories = prayerData.Categories.map(cat => {
      if (cat.name.trim().toLowerCase() === categoryName.trim().toLowerCase()) {
        const updatedSubjects = cat.subjects.map(sub => {
          if (normalize(sub.name) === targetNormalized) {
            const updatedSub: PrayerSubject = {
              ...sub,
              ...schedule,
              schedulingMode: schedule.schedulingMode !== undefined ? schedule.schedulingMode : (sub.schedulingMode ?? 0)
            };
            if (!schedule.sessionCardLimit) {
              delete updatedSub.sessionCardLimit;
              delete updatedSub.cardSelectionMode;
            }
            return updatedSub;
          }
          return sub;
        });
        return { ...cat, subjects: updatedSubjects };
      }
      return cat;
    });

    persistState({ ...prayerData, Categories: updatedCategories });
  };
  const handleQuickCapture = (categoryName: string, subjectName: string, text: string, isMarkdown: boolean) => {
    const nowIso = new Date().toISOString();
    const newCard: PrayerCard = {
      text,
      ordering: 0,
      createdDate: nowIso,
      archived: false,
      seenCount: 0,
      isMarkdown
    };

    let updatedCategories = [...prayerData.Categories];
    let cat = updatedCategories.find(c => c.name.toLowerCase() === categoryName.toLowerCase());

    if (!cat) {
      cat = {
        name: categoryName,
        ordering: updatedCategories.length + 1,
        createdDate: nowIso,
        visible: true,
        subjects: []
      };
      updatedCategories.push(cat);
    }

    let sub = cat.subjects.find(s => s.name.toLowerCase() === subjectName.toLowerCase());
    if (!sub) {
      sub = {
        name: subjectName,
        ordering: cat.subjects.length + 1,
        createdDate: nowIso,
        cards: []
      };
      cat.subjects.unshift(sub);
    }

    sub.cards.unshift(newCard);
    persistState({ ...prayerData, Categories: updatedCategories });
  };

  const activeCategory = prayerData.Categories.find(c => c.name.toLowerCase() === activeTab.toLowerCase());
  const isTauri = isTauriEnvironment();

  return (
    <div className="min-h-screen bg-neutral-950 text-neutral-100 flex flex-col font-sans selection:bg-amber-500 selection:text-black">
      {/* Top Navbar - Reformatted for half-screen, split-view macOS windows, and iPhone Dynamic Island */}
      <header
        data-tauri-drag-region
        onMouseDown={handleWindowDrag}
        onDoubleClick={handleWindowDoubleClick}
        className="titlebar-drag-region safe-top-header sticky top-0 z-40 bg-neutral-950/90 backdrop-blur-md border-b border-neutral-800/80 pb-2.5 space-y-2 select-none"
      >
        <div data-tauri-drag-region className="ios-standalone-spacer" aria-hidden="true" />
        {/* Top Row: App Branding + Action Buttons */}
        <div data-tauri-drag-region className={`flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between ${isTauri ? 'pl-[70px]' : ''}`}>
          {/* Left: App Title & Status */}
          <div data-tauri-drag-region className="flex items-center justify-between sm:justify-start gap-2 min-w-0 shrink">
            <div data-tauri-drag-region className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-amber-600 to-amber-400 flex items-center justify-center text-neutral-950 font-bold shadow-sm shadow-amber-500/20 shrink-0">
                <Flame className="w-4 h-4 fill-current" />
              </div>
              <div data-tauri-drag-region className="min-w-0">
                <div data-tauri-drag-region className="flex items-center gap-1.5 flex-wrap">
                  <h1 className="text-xs sm:text-sm font-semibold tracking-tight text-neutral-100 whitespace-nowrap">ACTS Prayer</h1>
                  <span className="hidden sm:inline-flex text-[9px] px-1.5 py-0.2 rounded-full font-mono bg-neutral-800 text-neutral-400 items-center gap-1">
                    {isTauri ? <Laptop className="w-2.5 h-2.5 text-emerald-400" /> : <Globe className="w-2.5 h-2.5 text-sky-400" />}
                    {isTauri ? 'Native' : 'Web'}
                  </span>
                </div>
              </div>
            </div>
            <div
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all duration-200 border cursor-default select-none shrink-0 ${
                saveStatus === 'saving'
                  ? 'bg-amber-950/40 border-amber-500/40 text-amber-300 shadow-sm shadow-amber-500/10'
                  : saveStatus === 'error'
                  ? 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                  : 'bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-neutral-200 hover:border-neutral-700'
              }`}
              title={
                saveStatus === 'saving'
                  ? `Saving changes to ${currentFilePath.split('/').pop() || 'file'}...`
                  : saveStatus === 'error'
                  ? `Save error: ${lastSaveError || 'Could not write to file'}`
                  : `Auto-saved to: ${currentFilePath || 'local file'}`
              }
            >
              {saveStatus === 'saving' ? (
                <>
                  <Loader2 className="w-3 h-3 text-amber-400 animate-spin shrink-0" />
                  <span className="font-sans">Saving...</span>
                </>
              ) : saveStatus === 'error' ? (
                <>
                  <AlertCircle className="w-3 h-3 text-rose-400 shrink-0" />
                  <span className="font-sans">Save Error</span>
                </>
              ) : (
                <>
                  <Check className="w-3 h-3 text-emerald-400 shrink-0" />
                  <span className="font-sans">Saved</span>
                </>
              )}
            </div>
          </div>

          {/* Right: Primary Actions (Always visible & tappable on mobile and half-screen) */}
          <div className="no-drag flex items-center justify-between sm:justify-end gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
            {/* Quick Capture (Cmd+Shift+P) */}
            <button
              onClick={() => setIsQuickCaptureOpen(true)}
              title="Quick Capture (Cmd+Shift+P)"
              className="px-2.5 py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-800 text-neutral-200 rounded-xl text-xs font-medium flex items-center gap-1 transition-all active:scale-95"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">New Request</span>
              <span className="md:hidden">New</span>
            </button>

            {/* Start ACTS Guided Session */}
            <button
              onClick={() => setIsSessionActive(true)}
              title="Start praying today's prayer requests"
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-neutral-950 font-semibold rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-md shadow-amber-500/20 active:scale-95 whitespace-nowrap"
            >
              <Play className="w-3 h-3 fill-current" />
              <span className="hidden sm:inline">Start Session</span>
              <span className="sm:hidden">Start</span>
              <span className="font-mono text-[10px] px-1.5 py-0.2 bg-neutral-950/20 rounded-full">
                {totalSessionCards}
              </span>
            </button>

            {/* Start Fresh Session (New Set for Today) */}
            <button
              onClick={handleStartFreshSession}
              title="Issue a fresh set of prayer requests for today and start praying"
              className="px-2.5 sm:px-3 py-1.5 bg-neutral-900 hover:bg-neutral-800 border border-neutral-700/80 hover:border-amber-500/50 text-neutral-200 hover:text-amber-400 font-medium rounded-xl text-xs flex items-center gap-1.5 transition-all shadow-sm active:scale-95 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden md:inline">Fresh Session</span>
              <span className="md:hidden">Fresh</span>
            </button>

            {/* iCloud Sync & Storage */}
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-1.5 rounded-xl text-neutral-400 hover:text-sky-400 hover:bg-neutral-900 border border-neutral-800 transition-colors shrink-0"
              title="iCloud Drive Sync & Backups"
            >
              <Cloud className="w-4 h-4 text-sky-400" />
            </button>

            {/* Preferences */}
            <button
              onClick={() => setIsSettingsOpen(true)}
              className="p-1.5 rounded-xl text-neutral-400 hover:text-neutral-100 hover:bg-neutral-900 border border-neutral-800 transition-colors shrink-0"
              title="Settings"
            >
              <SettingsIcon className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Bottom Row: Category Navigation Tabs (Comfortably spans across half screen) */}
        <div data-tauri-drag-region className="flex items-center justify-center">
          <nav className="no-drag flex items-center gap-0.5 bg-neutral-900/90 border border-neutral-800 p-1 rounded-xl shadow-inner w-full max-w-xl justify-between overflow-x-auto no-scrollbar" onClick={e => e.stopPropagation()}>
            {['Adoration', 'Confession', 'Thanksgiving', 'Supplication', 'Archive'].map(tab => {
              const isActive = activeTab.toLowerCase() === tab.toLowerCase();
              return (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`shrink-0 sm:flex-1 text-center py-1 px-1.5 sm:px-2 rounded-lg text-[11px] sm:text-xs font-medium transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-neutral-800 text-neutral-100 shadow-sm font-semibold'
                      : 'text-neutral-400 hover:text-neutral-200 hover:bg-neutral-800/40'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      {/* Main Container */}
      <main className="flex-1 max-w-5xl w-full mx-auto p-4 sm:p-6 md:p-8 space-y-6 safe-bottom-main">
        {/* Category Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-neutral-800">
          <div>
            <div className="flex items-center gap-2.5 flex-wrap">
              <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-neutral-100">{activeTab}</h2>
              {activeTab === 'Supplication' && (
                <div
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-neutral-900 border border-neutral-700/80 text-xs font-mono text-neutral-300 shadow-sm"
                  title="Number of topics prompted per session (including assigned ones)"
                >
                  <span className="text-[11px] text-neutral-400 font-sans">Session Topics:</span>
                  <button
                    type="button"
                    onClick={() => {
                      const newLimit = Math.max(1, (settings.supplicationTopicsLimit || 3) - 1);
                      const newSettings = { ...settings, supplicationTopicsLimit: newLimit };
                      setSettings(newSettings);
                      saveSettings(newSettings);
                    }}
                    className="w-4 h-4 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center font-bold transition-colors"
                  >
                    -
                  </button>
                  <span className="font-bold text-amber-400 px-0.5">{settings.supplicationTopicsLimit || 3}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const newLimit = Math.min(20, (settings.supplicationTopicsLimit || 3) + 1);
                      const newSettings = { ...settings, supplicationTopicsLimit: newLimit };
                      setSettings(newSettings);
                      saveSettings(newSettings);
                    }}
                    className="w-4 h-4 rounded hover:bg-neutral-800 text-neutral-400 hover:text-white flex items-center justify-center font-bold transition-colors"
                  >
                    +
                  </button>
                </div>
              )}
              {activeTab !== 'Supplication' && activeCategory?.manualSessionLimit && (
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/20 font-mono">
                  Session Limit: {activeCategory.manualSessionLimit}
                </span>
              )}
            </div>
            <p className="text-xs text-neutral-400 mt-1 line-clamp-2">
              {activeTab === 'Adoration' && 'Praising God for His glorious nature, power, and sovereign majesty.'}
              {activeTab === 'Confession' && 'Repentance and confession of sin, resting in Christ’s complete redemption.'}
              {activeTab === 'Thanksgiving' && 'Giving thanks for specific answered prayers, provisions, and relationships.'}
              {activeTab === 'Supplication' && 'Interceding for family, friends, ministries, country, and personal walk.'}
              {activeTab === 'Archive' && 'Past prayer requests and historical logs.'}
            </p>
          </div>

          <div className="text-xs text-neutral-400 font-mono whitespace-nowrap self-start sm:self-auto">
            {activeCategory?.subjects.length || 0} topics • {
              activeCategory?.subjects.reduce((sum, s) => sum + s.cards.length, 0) || 0
            } total cards
          </div>
        </div>

        {/* Content View */}
        {activeCategory ? (
          activeTab === 'Supplication' ? (
            <SupplicationTree
              key={activeCategory.name}
              subjects={activeCategory.subjects}
              onArchiveCard={handleArchiveRequest}
              onArchiveTopic={(subName) => handleArchiveTopic('Supplication', subName)}
              onUnarchiveCard={handleUnarchiveCard}
              onAddCardUpdate={handleAddCardUpdate}
              onEditCardText={(sub, card, txt) => handleEditCardText('Supplication', sub, card, txt)}
              onRenameTopic={(oldName, newName) => handleRenameTopic('Supplication', oldName, newName)}
              onAddNewCard={(sub, txt) => handleAddNewCard(sub, txt)}
              onAddNewTopic={(topicName) => handleAddNewTopic('Supplication', topicName)}
              onUpdateSchedule={(subName, sched) => handleUpdateTopicSchedule('Supplication', subName, sched)}
            />
          ) : (
            <CategoryCardsView
              key={activeCategory.name}
              category={activeCategory}
              onArchiveCard={handleArchiveRequest}
              onUnarchiveCard={handleUnarchiveCard}
              onDeleteCard={handleDeleteArchivedCard}
              onDeleteSubject={handleDeleteArchivedSubject}
              onAddNewCard={(sub, txt) => handleAddNewCard(sub, txt)}
              onAddNewTopic={(topicName) => handleAddNewTopic(activeCategory.name, topicName)}
              onRenameTopic={(oldName, newName) => handleRenameTopic(activeCategory.name, oldName, newName)}
              onEditCardText={(sub, card, txt) => handleEditCardText(activeCategory.name, sub, card, txt)}
              onAddCardUpdate={handleAddCardUpdate}
            />
          )
        ) : (
          <div className="text-center py-16 text-neutral-500 text-sm">
            Category not found.
          </div>
        )}
      </main>

      {/* Discrete Undo Toast on Dashboard */}
      {archiveToast && !isSessionActive && (
        <div
          key={archiveToastKey}
          className="fixed safe-bottom-toast left-1/2 -translate-x-1/2 z-50 flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-neutral-900/95 border border-neutral-700/80 shadow-2xl backdrop-blur-md text-xs animate-undo-fade select-none group/undo"
          onMouseEnter={handleToastMouseEnter}
          onMouseLeave={handleToastMouseLeave}
        >
          <div className="flex items-center gap-1.5 text-neutral-400 truncate max-w-[200px] sm:max-w-[280px]">
            <Archive className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
            <span className="truncate">
              Archived <span className="text-neutral-200 font-medium font-serif">"{archiveToast.text}"</span>
            </span>
          </div>

          <div className="h-3 w-[1px] bg-neutral-700/80 shrink-0" />

          <button
            type="button"
            onClick={() => handleUndoArchive(archiveToast.subjectName, archiveToast.archivedCards || [archiveToast.card])}
            title="Undo archive (restore prayer card)"
            className="flex items-center gap-1 text-amber-400 hover:text-amber-300 font-semibold transition-colors shrink-0 cursor-pointer active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Guided ACTS Prayer Session Modal */}
      <GuidedSessionModal
        isOpen={isSessionActive}
        onClose={() => setIsSessionActive(false)}
        sessionPlan={sessionPlan}
        initialMinutes={settings.sessionDurationMinutes}
        autoStartTimer={settings.autoStartTimer}
        soundEnabled={settings.soundEnabled}
        onTopicPrayed={handleTopicPrayed}
        onEditCardText={handleEditCardText}
        onAddCardUpdate={handleAddCardUpdate}
        onArchiveCard={handleArchiveRequest}
        onArchiveTopic={handleArchiveTopic}
        onUndoArchive={handleUndoArchive}
        onAddNewCard={handleAddNewCard}
        saveStatus={saveStatus}
        currentFilePath={currentFilePath}
      />

      {/* Preferences & Storage Modal */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        settings={settings}
        onSaveSettings={async (newSettings) => {
          setSettings(newSettings);
          saveSettings(newSettings);
          applyTheme(newSettings.theme || 'dark');
          if (newSettings.filePath && prayerData) {
            setCurrentFilePath(newSettings.filePath);
            await savePrayerData(prayerData, newSettings.filePath);
          }
        }}
        prayerData={prayerData}
        onImportData={(newData: PrayerData, newPath?: string) => {
          if (newPath) setCurrentFilePath(newPath);
          persistState(newData, newPath);
        }}
        currentFilePath={currentFilePath}
        onSaveNow={async () => {
          if (prayerData) {
            return await savePrayerData(prayerData, currentFilePath || settings.filePath);
          }
          return { success: false, filePath: '', error: 'No prayer data loaded' };
        }}
      />

      {/* Quick Capture Floating Modal (Cmd+Shift+P) */}
      <QuickCaptureModal
        isOpen={isQuickCaptureOpen}
        onClose={() => setIsQuickCaptureOpen(false)}
        categories={prayerData.Categories}
        onAddCard={handleQuickCapture}
      />

      {/* Archive to Thanksgiving Answered Prayer Modal */}
      <ArchiveToThanksgivingModal
        isOpen={!!pendingArchiveCard}
        onClose={() => setPendingArchiveCard(null)}
        card={pendingArchiveCard?.card || null}
        onConfirmArchiveOnly={handleConfirmArchiveOnly}
        onConfirmWithThanksgiving={handleConfirmWithThanksgiving}
      />
    </div>
  );
}

export default App;
