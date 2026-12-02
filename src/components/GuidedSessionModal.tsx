import React, { useState, useEffect, useRef } from 'react';
import { 
  X, 
  ChevronRight, 
  ChevronLeft, 
  CheckCircle2, 
  ShieldAlert, 
  Smile, 
  HandHeart, 
  Flame,
  ArrowUp,
  ArrowDown,
  Plus,
  Archive,
  MoreHorizontal,
  RotateCcw,
  Loader2,
  Check,
  AlertCircle
} from 'lucide-react';
import { ACTSStage, ACTS_STAGES, PrayerCard } from '../types/prayer';
import { ActiveSessionItem, getSubjectPrayerUnits } from '../services/scheduler';
import { MarkdownRenderer } from './MarkdownRenderer';
import { TimerBar, TimerBarHandle } from './TimerBar';
import { InlineEditableText } from './InlineEditableText';
import { handleWindowDrag, handleWindowDoubleClick } from '../utils/windowDrag';
import { isTauriEnvironment } from '../services/storage';

interface GuidedSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  sessionPlan: Record<ACTSStage, ActiveSessionItem[]>;
  initialMinutes: number;
  autoStartTimer: boolean;
  soundEnabled: boolean;
  onTopicPrayed: (categoryName: string, subjectName: string, cards: PrayerCard[]) => void;
  onEditCardText?: (categoryName: string, subjectName: string, card: PrayerCard, newText: string) => void;
  onAddCardUpdate?: (subjectName: string, parentCard: PrayerCard, newText: string) => PrayerCard | null;
  onArchiveCard?: (subjectName: string, card: PrayerCard, isEntireThread?: boolean) => void;
  onArchiveTopic?: (categoryName: string, subjectName: string) => PrayerCard[];
  onUndoArchive?: (subjectName: string, cardsToRestore: PrayerCard[], categoryName?: string) => void;
  onAddNewCard?: (subjectName: string, text: string) => PrayerCard | null;
  saveStatus?: 'synced' | 'saving' | 'error';
  currentFilePath?: string;
}

const STAGE_THEMES: Record<ACTSStage, {
  color: string;
  badgeBg: string;
  badgeBorder: string;
  accent: string;
  icon: React.ReactNode;
  prompt: string;
  subLabel: string;
}> = {
  Adoration: {
    color: 'text-amber-400',
    badgeBg: 'bg-amber-950/40',
    badgeBorder: 'border-amber-600/30',
    accent: 'bg-amber-500',
    icon: <Flame className="w-4 h-4 text-amber-400" />,
    prompt: 'Praising God for this attribute. All scripture verses for this attribute are shown below.',
    subLabel: 'Attribute'
  },
  Confession: {
    color: 'text-rose-400',
    badgeBg: 'bg-rose-950/40',
    badgeBorder: 'border-rose-600/30',
    accent: 'bg-rose-500',
    icon: <ShieldAlert className="w-4 h-4 text-rose-400" />,
    prompt: 'Humbly confessing and receiving forgiveness on this focus area.',
    subLabel: 'Focus'
  },
  Thanksgiving: {
    color: 'text-emerald-400',
    badgeBg: 'bg-emerald-950/40',
    badgeBorder: 'border-emerald-600/30',
    accent: 'bg-emerald-500',
    icon: <Smile className="w-4 h-4 text-emerald-400" />,
    prompt: 'Expressing gratitude for this thanksgiving topic today.',
    subLabel: 'Praise'
  },
  Supplication: {
    color: 'text-sky-400',
    badgeBg: 'bg-sky-950/40',
    badgeBorder: 'border-sky-600/30',
    accent: 'bg-sky-500',
    icon: <HandHeart className="w-4 h-4 text-sky-400" />,
    prompt: 'Interceding through your designated rotation of topics for today.',
    subLabel: 'Topic'
  }
};

// Helper to identify Scripture verse cards vs attribute descriptions in Adoration
const isScriptureCard = (card: PrayerCard): boolean => {
  const firstLine = card.text.trim().split('\n')[0].trim();
  // Bible reference format: optional number prefix (1-3), book name, chapter:verse
  // Examples: "Colossians 1:16", "Genesis 1:1", "1 Timothy 1:16", "Psalm 139:1-4", "Pslam 86:15"
  return /^[1-3]?\s*[A-Za-z]+(\s+[A-Za-z]+)*\s+\d+:\d+/.test(firstLine);
};

export const GuidedSessionModal: React.FC<GuidedSessionModalProps> = ({
  isOpen,
  onClose,
  sessionPlan,
  initialMinutes,
  autoStartTimer,
  soundEnabled,
  onTopicPrayed,
  onEditCardText,
  onAddCardUpdate,
  onArchiveCard,
  onArchiveTopic,
  onUndoArchive,
  onAddNewCard,
  saveStatus = 'synced',
  currentFilePath = ''
}) => {
  const [currentStageIndex, setCurrentStageIndex] = useState<number>(0);
  const [currentTopicIndex, setCurrentTopicIndex] = useState<number>(0);
  const [activePlan, setActivePlan] = useState<Record<ACTSStage, ActiveSessionItem[]>>(sessionPlan);
  const [addingSubPrayerId, setAddingSubPrayerId] = useState<string | null>(null);
  const [newSubPrayerText, setNewSubPrayerText] = useState<string>('');
  const [isAddingNewPrayer, setIsAddingNewPrayer] = useState<boolean>(false);
  const [newPrayerText, setNewPrayerText] = useState<string>('');
  const prevIsOpenRef = useRef<boolean>(false);
  const timerRef = useRef<TimerBarHandle>(null);

  interface UndoToastState {
    card: PrayerCard;
    subjectName: string;
    categoryName: ACTSStage;
    removedCards: PrayerCard[];
    previousActiveCards: PrayerCard[];
    previousSubjectCards: PrayerCard[];
    text: string;
    isPerson: boolean;
    isEntireTopic?: boolean;
    topicItem?: ActiveSessionItem;
    topicIndex?: number;
  }
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const undoStartTimeRef = useRef<number>(0);
  const undoRemainingTimeRef = useRef<number>(5000);
  const [undoAnimationKey, setUndoAnimationKey] = useState<number>(0);

  const showUndoToast = (toastData: UndoToastState) => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    setUndoToast(toastData);
    setUndoAnimationKey(prev => prev + 1);
    undoRemainingTimeRef.current = 5000;
    undoStartTimeRef.current = Date.now();

    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, 5000);
  };

  const handleUndoMouseEnter = () => {
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    const elapsed = Date.now() - undoStartTimeRef.current;
    undoRemainingTimeRef.current = Math.max(1500, undoRemainingTimeRef.current - elapsed);
  };

  const handleUndoMouseLeave = () => {
    undoStartTimeRef.current = Date.now();
    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
    }
    undoTimerRef.current = window.setTimeout(() => {
      setUndoToast(null);
      undoTimerRef.current = null;
    }, undoRemainingTimeRef.current);
  };

  const handleUndo = () => {
    if (!undoToast) return;

    if (undoTimerRef.current) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }

    // 1. Restore local activePlan in GuidedSessionModal immediately
    if (undoToast.isEntireTopic && undoToast.topicItem) {
      const restoredTopics = [...stageTopics];
      restoredTopics.splice(undoToast.topicIndex ?? 0, 0, undoToast.topicItem);
      setActivePlan({
        ...activePlan,
        [currentStage]: restoredTopics
      });
      setCurrentTopicIndex(undoToast.topicIndex ?? 0);
    } else if (activeItem) {
      const updatedStageTopics = [...stageTopics];
      const restoredItem: ActiveSessionItem = {
        ...activeItem,
        cards: undoToast.previousActiveCards,
        subject: {
          ...activeItem.subject,
          cards: undoToast.previousSubjectCards
        }
      };
      updatedStageTopics[currentTopicIndex] = restoredItem;

      setActivePlan({
        ...activePlan,
        [currentStage]: updatedStageTopics
      });
    }

    // 2. Call parent callback onUndoArchive to restore cards in App.tsx / prayerData
    if (onUndoArchive) {
      onUndoArchive(undoToast.subjectName, undoToast.removedCards, undoToast.categoryName);
    }

    // 3. Clear toast
    setUndoToast(null);
  };

  useEffect(() => {
    return () => {
      if (undoTimerRef.current) {
        window.clearTimeout(undoTimerRef.current);
      }
    };
  }, []);

  interface ActionMenuState {
    x: number;
    y: number;
    card: PrayerCard;
    isRootCard: boolean;
    groupIdentifier?: string;
  }
  const [actionMenu, setActionMenu] = useState<ActionMenuState | null>(null);
  const actionMenuRef = useRef<HTMLDivElement>(null);

  // Close action menu on global click, context menu outside, or scroll
  useEffect(() => {
    if (!actionMenu) return;

    const handleGlobalClick = (e: MouseEvent) => {
      if (actionMenuRef.current && actionMenuRef.current.contains(e.target as Node)) {
        return;
      }
      setActionMenu(null);
    };

    const handleGlobalContextMenu = (e: MouseEvent) => {
      if (actionMenuRef.current && actionMenuRef.current.contains(e.target as Node)) {
        return;
      }
      setActionMenu(null);
    };

    const handleScroll = () => {
      setActionMenu(null);
    };

    window.addEventListener('click', handleGlobalClick);
    window.addEventListener('contextmenu', handleGlobalContextMenu);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      window.removeEventListener('click', handleGlobalClick);
      window.removeEventListener('contextmenu', handleGlobalContextMenu);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [actionMenu]);

  const openContextMenu = (e: React.MouseEvent, card: PrayerCard, isRootCard: boolean, groupIdentifier?: string) => {
    // If clicking inside an input or textarea, let default browser context menu work for text editing
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();

    const menuWidth = 195;
    const menuHeight = currentStage === 'Supplication' ? 140 : 60;
    let x = e.clientX;
    let y = e.clientY;

    if (x + menuWidth > window.innerWidth - 10) {
      x = window.innerWidth - menuWidth - 10;
    }
    if (x < 10) x = 10;

    if (y + menuHeight > window.innerHeight - 10) {
      y = Math.max(10, e.clientY - menuHeight);
    }
    if (y < 10) y = 10;

    setActionMenu({
      x,
      y,
      card,
      isRootCard,
      groupIdentifier
    });
  };

  const openActionMenu = (e: React.MouseEvent, card: PrayerCard, isRootCard: boolean, groupIdentifier?: string) => {
    e.preventDefault();
    e.stopPropagation();

    // Toggle close if clicking the same trigger again
    if (actionMenu && actionMenu.card.createdDate === card.createdDate && actionMenu.isRootCard === isRootCard) {
      setActionMenu(null);
      return;
    }

    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const menuWidth = 195;
    const menuHeight = currentStage === 'Supplication' ? 140 : 60;

    let x = rect.right - menuWidth;
    if (x < 10) x = rect.left;
    if (x + menuWidth > window.innerWidth - 10) {
      x = window.innerWidth - menuWidth - 10;
    }
    if (x < 10) x = 10;

    let y = rect.bottom + 6;
    if (y + menuHeight > window.innerHeight - 10) {
      y = Math.max(10, rect.top - menuHeight - 6);
    }

    setActionMenu({
      x,
      y,
      card,
      isRootCard,
      groupIdentifier
    });
  };

  // Lock background body scroll to eliminate outer page scrollbars
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  // Only initialize on initial modal open transition. Adding/editing/archiving will NOT reset stage/topic!
  useEffect(() => {
    if (isOpen && !prevIsOpenRef.current) {
      setActivePlan(sessionPlan);
      setCurrentStageIndex(0);
      setCurrentTopicIndex(0);
      setAddingSubPrayerId(null);
      setNewSubPrayerText('');
      setIsAddingNewPrayer(false);
      setNewPrayerText('');
    }
    prevIsOpenRef.current = isOpen;
  }, [isOpen]);

  const currentStage: ACTSStage = ACTS_STAGES[currentStageIndex];
  const stageTopics = activePlan[currentStage] || [];
  const activeItem = stageTopics[currentTopicIndex];
  const theme = STAGE_THEMES[currentStage];

  // Adoration category: separate the attribute theological description from scripture verses
  const adorationDescriptionCard =
    activeItem && currentStage === 'Adoration'
      ? activeItem.cards.find(c => !isScriptureCard(c))
      : undefined;

  const displayCards =
    activeItem && currentStage === 'Adoration' && adorationDescriptionCard
      ? activeItem.cards.filter(c => c.createdDate !== adorationDescriptionCard.createdDate)
      : activeItem?.cards || [];

  // Determine if this is the final prayer screen of the entire prayer session
  const isLastPrayer = Boolean(activeItem) && (() => {
    if (currentTopicIndex < stageTopics.length - 1) return false;
    for (let sIdx = currentStageIndex + 1; sIdx < ACTS_STAGES.length; sIdx++) {
      const nextTopics = activePlan[ACTS_STAGES[sIdx]] || [];
      if (nextTopics.length > 0) return false;
    }
    return true;
  })();

  const handleNext = () => {
    setUndoToast(null);
    if (activeItem) {
      onTopicPrayed(activeItem.categoryName, activeItem.subject.name, activeItem.cards);
    }

    if (isLastPrayer) {
      onClose();
      return;
    }

    if (currentTopicIndex + 1 < stageTopics.length) {
      setCurrentTopicIndex(currentTopicIndex + 1);
      setIsAddingNewPrayer(false);
      setNewPrayerText('');
      setAddingSubPrayerId(null);
    } else {
      // Advance to next ACTS stage with topics
      let nextStageIdx = currentStageIndex + 1;
      while (nextStageIdx < ACTS_STAGES.length && (activePlan[ACTS_STAGES[nextStageIdx]] || []).length === 0) {
        nextStageIdx++;
      }

      if (nextStageIdx < ACTS_STAGES.length) {
        setCurrentStageIndex(nextStageIdx);
        setCurrentTopicIndex(0);
        setIsAddingNewPrayer(false);
        setNewPrayerText('');
        setAddingSubPrayerId(null);
      } else {
        onClose();
      }
    }
  };

  const handlePrevious = () => {
    setUndoToast(null);
    setIsAddingNewPrayer(false);
    setNewPrayerText('');
    setAddingSubPrayerId(null);

    if (currentTopicIndex > 0) {
      setCurrentTopicIndex(currentTopicIndex - 1);
    } else if (currentStageIndex > 0) {
      const prevStage = ACTS_STAGES[currentStageIndex - 1];
      const prevTopics = activePlan[prevStage] || [];
      setCurrentStageIndex(currentStageIndex - 1);
      setCurrentTopicIndex(Math.max(0, prevTopics.length - 1));
    }
  };

  // Always maintain fresh references for global keyboard & gesture listeners
  const handleNextRef = useRef(handleNext);
  handleNextRef.current = handleNext;

  const handlePreviousRef = useRef(handlePrevious);
  handlePreviousRef.current = handlePrevious;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  // 1. Keyboard Navigation:
  // - Esc -> Exit session (or cancel open menus / active inputs)
  // - Space -> Pause / Play timer
  // - Right arrow -> Next page, Left arrow -> Previous page
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInputFocused = Boolean(
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          target.closest('.group-editable'))
      );

      // Escape key: dismiss action menu, active inputs, or exit session
      if (e.key === 'Escape') {
        e.preventDefault();
        if (actionMenu) {
          setActionMenu(null);
          return;
        }
        if (isAddingNewPrayer) {
          setIsAddingNewPrayer(false);
          setNewPrayerText('');
          return;
        }
        if (addingSubPrayerId) {
          setAddingSubPrayerId(null);
          setNewSubPrayerText('');
          return;
        }
        if (isInputFocused) {
          target?.blur();
          return;
        }
        onClose();
        return;
      }

      // Space bar: pause or play the timer (unless user is typing in a text field)
      if (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
        if (isInputFocused) {
          return; // Allow normal typing of spaces in inputs / textareas
        }
        e.preventDefault();
        if (target && target.tagName === 'BUTTON') {
          target.blur();
        }
        timerRef.current?.toggleRunning();
        return;
      }

      if (isInputFocused) {
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handleNextRef.current();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handlePreviousRef.current();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, actionMenu, isAddingNewPrayer, addingSubPrayerId]);

  // 2. Trackpad Two-Finger Swipe (wheel with deltaX):
  // 2 fingers swipe left (deltaX > 0) -> Advance to next page
  // 2 fingers swipe right (deltaX < 0) -> Go to previous page
  const lastWheelTriggerRef = useRef<number>(0);
  const wheelAccumulatorRef = useRef<number>(0);
  const wheelResetTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleWheel = (e: WheelEvent) => {
      const now = Date.now();
      // Lock for 850ms after a successful page turn to fully drain trackpad momentum
      if (now - lastWheelTriggerRef.current < 850) {
        wheelAccumulatorRef.current = 0;
        return;
      }

      // If vertical scroll is significant or dominant, let user scroll the cards list smoothly
      if (Math.abs(e.deltaY) * 1.5 > Math.abs(e.deltaX)) {
        return;
      }

      // Filter out micro-movements
      if (Math.abs(e.deltaX) < 10) return;

      wheelAccumulatorRef.current += e.deltaX;

      if (wheelResetTimeoutRef.current) {
        window.clearTimeout(wheelResetTimeoutRef.current);
      }
      wheelResetTimeoutRef.current = window.setTimeout(() => {
        wheelAccumulatorRef.current = 0;
      }, 150);

      const SWIPE_THRESHOLD = 95;

      if (wheelAccumulatorRef.current > SWIPE_THRESHOLD) {
        // Swiped left with 2 fingers -> Advance to next page
        lastWheelTriggerRef.current = now;
        wheelAccumulatorRef.current = 0;
        handleNextRef.current();
      } else if (wheelAccumulatorRef.current < -SWIPE_THRESHOLD) {
        // Swiped right with 2 fingers -> Go to previous page
        lastWheelTriggerRef.current = now;
        wheelAccumulatorRef.current = 0;
        handlePreviousRef.current();
      }
    };

    window.addEventListener('wheel', handleWheel, { passive: true });
    return () => {
      window.removeEventListener('wheel', handleWheel);
      if (wheelResetTimeoutRef.current) {
        window.clearTimeout(wheelResetTimeoutRef.current);
      }
    };
  }, [isOpen]);

  // 3. Touchscreen Swipe (Touchstart / Touchend on Mobile / iOS / iPad)
  const touchStartRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const lastTouchTriggerRef = useRef<number>(0);

  useEffect(() => {
    if (!isOpen) return;

    const handleTouchStart = (e: TouchEvent) => {
      if (e.touches.length > 0) {
        touchStartRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          time: Date.now()
        };
      }
    };

    const handleTouchEnd = (e: TouchEvent) => {
      if (!touchStartRef.current) return;
      const changedTouch = e.changedTouches[0];
      if (!changedTouch) return;

      const diffX = changedTouch.clientX - touchStartRef.current.x;
      const diffY = changedTouch.clientY - touchStartRef.current.y;
      const now = Date.now();
      const elapsed = now - touchStartRef.current.time;

      touchStartRef.current = null;

      if (now - lastTouchTriggerRef.current < 600) {
        return;
      }

      // Swipe gesture: within 500ms, strictly horizontal, distance greater than 75px
      if (elapsed < 500 && Math.abs(diffX) > 75 && Math.abs(diffX) > Math.abs(diffY) * 1.6) {
        lastTouchTriggerRef.current = now;
        if (diffX < 0) {
          // Swiped left -> Advance to next page
          handleNextRef.current();
        } else {
          // Swiped right -> Go to previous page
          handlePreviousRef.current();
        }
      }
    };

    window.addEventListener('touchstart', handleTouchStart, { passive: true });
    window.addEventListener('touchend', handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener('touchstart', handleTouchStart);
      window.removeEventListener('touchend', handleTouchEnd);
    };
  }, [isOpen]);

  const groupSessionCards = (cards: PrayerCard[], allSubjectCards: PrayerCard[]) => {
    const groups: Record<string, { rootTitle?: string; rootCard?: PrayerCard; cards: PrayerCard[] }> = {};
    const groupOrder: string[] = [];

    cards.forEach((card, idx) => {
      const key = card.stackGroup || card.threadId || `card-${card.createdDate}-${idx}`;
      if (!groups[key]) {
        groups[key] = { cards: [] };
        groupOrder.push(key);

        const threadAll = (allSubjectCards || []).filter(c => (c.stackGroup || c.threadId) === key);
        if (threadAll.length > 1) {
          const sorted = [...threadAll].sort((a, b) => new Date(a.createdDate).getTime() - new Date(b.createdDate).getTime());
          const rootCard = sorted[0];
          groups[key].rootTitle = rootCard.text;
          groups[key].rootCard = rootCard;

          // Distinct active sub-prayers: all active cards in this thread EXCLUDING the root container card
          const activeSubPrayers = threadAll.filter(c => c.createdDate !== rootCard.createdDate && !c.archived);
          if (activeSubPrayers.length > 0) {
            groups[key].cards = activeSubPrayers;
          } else {
            // If all sub-prayers were archived, treat rootCard as a standalone prayer
            groups[key].rootTitle = undefined;
            groups[key].rootCard = rootCard;
            groups[key].cards = [rootCard];
          }
        } else {
          groups[key].rootCard = card;
          groups[key].cards = [card];
        }
      }
    });

    return groupOrder.map(key => ({
      groupId: key,
      rootTitle: groups[key].rootTitle,
      rootCard: groups[key].rootCard,
      cards: groups[key].cards
    }));
  };

  // Handle inline text editing for any card or root title
  const handleCardTextEdited = (card: PrayerCard, newText: string) => {
    if (!activeItem || !onEditCardText) return;
    onEditCardText(activeItem.categoryName, activeItem.subject.name, card, newText);

    // Update in local activePlan immediately
    const updatedCards = activeItem.cards.map(c => {
      if (c.createdDate === card.createdDate) {
        return { ...c, text: newText };
      }
      return c;
    });

    const updatedSubjectCards = activeItem.subject.cards.map(c => {
      if (c.createdDate === card.createdDate) {
        return { ...c, text: newText };
      }
      return c;
    });

    const updatedItem: ActiveSessionItem = {
      ...activeItem,
      cards: updatedCards,
      subject: {
        ...activeItem.subject,
        cards: updatedSubjectCards
      }
    };

    const updatedStageTopics = [...stageTopics];
    updatedStageTopics[currentTopicIndex] = updatedItem;

    setActivePlan({
      ...activePlan,
      [currentStage]: updatedStageTopics
    });
  };

  // Handle adding a sub-prayer for a person / card
  const handleConfirmAddSubPrayer = (parentCard: PrayerCard) => {
    if (currentStage !== 'Supplication') return;
    if (!newSubPrayerText.trim() || !activeItem || !onAddCardUpdate) return;
    const addedCard = onAddCardUpdate(activeItem.subject.name, parentCard, newSubPrayerText.trim());
    if (!addedCard) return;

    // Check if the thread already has multiple cards in subject
    const threadCards = activeItem.subject.cards.filter(c => 
      (parentCard.stackGroup && c.stackGroup === parentCard.stackGroup) || 
      (parentCard.threadId && c.threadId === parentCard.threadId)
    );
    const isAlreadyMultiCardThread = threadCards.length > 1;
    let updatedActiveCards: PrayerCard[];

    if (!isAlreadyMultiCardThread) {
      // Parent was standalone, now it becomes root container and addedCard is the first active sub-prayer
      updatedActiveCards = activeItem.cards.map(c => {
        if (c.createdDate === parentCard.createdDate) {
          return addedCard;
        }
        return c;
      });
    } else {
      updatedActiveCards = [...activeItem.cards, addedCard];
    }

    const updatedSubjectCards = [
      ...activeItem.subject.cards.map(c => {
        if (c.createdDate === parentCard.createdDate && !isAlreadyMultiCardThread) {
          return {
            ...c,
            stackGroup: addedCard.stackGroup,
            threadId: addedCard.threadId,
            archived: true
          };
        }
        return c;
      }),
      addedCard
    ];

    const updatedItem: ActiveSessionItem = {
      ...activeItem,
      cards: updatedActiveCards,
      subject: {
        ...activeItem.subject,
        cards: updatedSubjectCards
      }
    };

    const updatedStageTopics = [...stageTopics];
    updatedStageTopics[currentTopicIndex] = updatedItem;

    setActivePlan({
      ...activePlan,
      [currentStage]: updatedStageTopics
    });

    setAddingSubPrayerId(null);
    setNewSubPrayerText('');
  };

  // Handle adding a brand new prayer card under the last one in this topic's list
  const handleConfirmAddNewPrayer = () => {
    if (currentStage !== 'Supplication') return;
    if (!newPrayerText.trim() || !activeItem || !onAddNewCard) return;
    const addedCard = onAddNewCard(activeItem.subject.name, newPrayerText.trim());
    if (!addedCard) return;

    const updatedActiveCards = [...activeItem.cards, addedCard];
    const updatedSubjectCards = [...activeItem.subject.cards, addedCard];

    const updatedItem: ActiveSessionItem = {
      ...activeItem,
      cards: updatedActiveCards,
      subject: {
        ...activeItem.subject,
        cards: updatedSubjectCards
      }
    };

    const updatedStageTopics = [...stageTopics];
    updatedStageTopics[currentTopicIndex] = updatedItem;

    setActivePlan({
      ...activePlan,
      [currentStage]: updatedStageTopics
    });

    setIsAddingNewPrayer(false);
    setNewPrayerText('');
  };

  // Handle archiving prayer card or sub-prayer
  const handleArchive = (card: PrayerCard, isRootCard: boolean = false) => {
    if (!activeItem || !onArchiveCard) return;

    const key = card.stackGroup || card.threadId;

    let updatedActiveCards: PrayerCard[];
    let updatedSubjectCards: PrayerCard[];
    let removedCards: PrayerCard[];

    if (isRootCard && key) {
      // Root card / person name archived -> remove all cards in this thread from the active session
      removedCards = activeItem.cards.filter(c => (c.stackGroup || c.threadId) === key || c.createdDate === card.createdDate);
      updatedActiveCards = activeItem.cards.filter(c => (c.stackGroup || c.threadId) !== key && c.createdDate !== card.createdDate);
      updatedSubjectCards = activeItem.subject.cards.filter(c => (c.stackGroup || c.threadId) !== key && c.createdDate !== card.createdDate);
    } else {
      // Single sub-prayer or standalone card archived -> ONLY remove this specific card!
      removedCards = activeItem.cards.filter(c => c.createdDate === card.createdDate);
      updatedActiveCards = activeItem.cards.filter(c => c.createdDate !== card.createdDate);
      updatedSubjectCards = activeItem.subject.cards.filter(c => c.createdDate !== card.createdDate);
    }

    const previousActiveCards = activeItem.cards;
    const previousSubjectCards = activeItem.subject.cards;

    const updatedItem: ActiveSessionItem = {
      ...activeItem,
      cards: updatedActiveCards,
      subject: {
        ...activeItem.subject,
        cards: updatedSubjectCards
      }
    };

    const updatedStageTopics = [...stageTopics];
    updatedStageTopics[currentTopicIndex] = updatedItem;

    setActivePlan({
      ...activePlan,
      [currentStage]: updatedStageTopics
    });

    onArchiveCard(activeItem.subject.name, card, isRootCard);

    // Show discrete undo button for 5 seconds
    const labelText = isRootCard
      ? (groupSessionCards(activeItem.cards, activeItem.subject?.cards || []).find(g => g.rootCard?.createdDate === card.createdDate)?.rootTitle || card.text)
      : card.text;

    showUndoToast({
      card,
      subjectName: activeItem.subject.name,
      categoryName: currentStage,
      removedCards: removedCards.length > 0 ? removedCards : [card],
      previousActiveCards,
      previousSubjectCards,
      text: labelText,
      isPerson: isRootCard
    });
  };

  // Handle archiving an entire topic while praying
  const handleArchiveEntireTopic = () => {
    if (!activeItem) return;
    const topicToArchive = activeItem;
    const subjectName = topicToArchive.subject.name;
    const categoryName = topicToArchive.categoryName;
    const allTopicCards = topicToArchive.subject.cards;

    let archivedList: PrayerCard[] = [];
    if (onArchiveTopic) {
      archivedList = onArchiveTopic(categoryName, subjectName);
    } else if (onArchiveCard) {
      allTopicCards.forEach(c => onArchiveCard(subjectName, c, true));
      archivedList = allTopicCards;
    }

    const updatedStageTopics = stageTopics.filter((_, idx) => idx !== currentTopicIndex);
    const hasMoreInStage = updatedStageTopics.length > 0;

    setActivePlan({
      ...activePlan,
      [currentStage]: updatedStageTopics
    });

    showUndoToast({
      card: allTopicCards[0] || { text: subjectName, createdDate: new Date().toISOString(), ordering: 0, archived: false, seenCount: 0, isMarkdown: false },
      subjectName,
      categoryName: currentStage,
      removedCards: archivedList.length > 0 ? archivedList : allTopicCards,
      previousActiveCards: topicToArchive.cards,
      previousSubjectCards: topicToArchive.subject.cards,
      text: `Topic "${subjectName}"`,
      isPerson: false,
      isEntireTopic: true,
      topicItem: topicToArchive,
      topicIndex: currentTopicIndex
    });

    if (hasMoreInStage) {
      setCurrentTopicIndex(Math.min(currentTopicIndex, updatedStageTopics.length - 1));
    } else {
      let nextStageIdx = currentStageIndex + 1;
      while (nextStageIdx < ACTS_STAGES.length && (activePlan[ACTS_STAGES[nextStageIdx]] || []).length === 0) {
        nextStageIdx++;
      }
      if (nextStageIdx < ACTS_STAGES.length) {
        setCurrentStageIndex(nextStageIdx);
        setCurrentTopicIndex(0);
      } else {
        onClose();
      }
    }
  };

  if (!isOpen) return null;

  const isTauri = isTauriEnvironment();

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-neutral-950 text-neutral-100 select-none overflow-hidden h-dvh-screen w-screen animate-fadeIn">
      {/* Top Bar - Centered Clock Over Top & Stage Pills (Never Cut Off in Half Screen or Behind Dynamic Island) */}
      <div
        data-tauri-drag-region
        onMouseDown={handleWindowDrag}
        onDoubleClick={handleWindowDoubleClick}
        className="titlebar-drag-region safe-top-header shrink-0 border-b border-neutral-900 bg-neutral-950/90 backdrop-blur-md pb-2 select-none"
      >
        <div data-tauri-drag-region className="ios-standalone-spacer" aria-hidden="true" />
        {/* Row 1: The Centered Clock Over Top */}
        <div data-tauri-drag-region className="relative flex items-center justify-center w-full min-h-[34px]">
          {/* Left: Subtle Auto-save Status Indicator */}
          <div data-tauri-drag-region className={`absolute ${isTauri ? 'left-[70px]' : 'left-0'} top-1/2 -translate-y-1/2 flex items-center`}>
            <div
              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium transition-all duration-200 border cursor-default select-none ${
                saveStatus === 'saving'
                  ? 'bg-amber-950/40 border-amber-500/40 text-amber-300 shadow-sm shadow-amber-500/10'
                  : saveStatus === 'error'
                  ? 'bg-rose-950/40 border-rose-500/40 text-rose-300'
                  : 'bg-neutral-900/80 border-neutral-800 text-neutral-400 hover:text-neutral-200'
              }`}
              title={
                saveStatus === 'saving'
                  ? `Saving changes to ${currentFilePath?.split('/').pop() || 'file'}...`
                  : saveStatus === 'error'
                  ? 'Error saving changes'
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

          {/* Centered Hoverable Clock */}
          <div className="no-drag" onClick={e => e.stopPropagation()}>
            <TimerBar
              ref={timerRef}
              initialMinutes={initialMinutes}
              autoStart={autoStartTimer}
              soundEnabled={soundEnabled}
            />
          </div>

          {/* Close / Exit Button pinned to right with hover Esc badge */}
          <div className="no-drag absolute right-0 top-1/2 -translate-y-1/2 flex items-center" onClick={e => e.stopPropagation()}>
            <button
              type="button"
              onClick={onClose}
              className="group relative flex items-center justify-center p-2 rounded-xl hover:bg-neutral-800 text-neutral-400 hover:text-white transition-all active:scale-95"
              title="Exit Session (Esc)"
              aria-label="Exit Session (Esc)"
            >
              {/* Floating Esc keycap badge that smoothly reveals near the X on hover */}
              <span className="pointer-events-none absolute right-full top-1/2 -translate-y-1/2 mr-1.5 inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono font-medium rounded bg-neutral-800 border border-neutral-700/80 text-neutral-300 shadow-md opacity-0 translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 ease-out whitespace-nowrap select-none">
                Esc
              </span>
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Row 2: Stage Pills Centered Below */}
        <div data-tauri-drag-region className="flex items-center justify-center gap-1.5 sm:gap-2 mt-2 overflow-x-auto no-scrollbar py-0.5">
          {ACTS_STAGES.map((stg, idx) => {
            const isCurrent = idx === currentStageIndex;
            const isPast = idx < currentStageIndex;
            const stgTheme = STAGE_THEMES[stg];
            const topicCount = (activePlan[stg] || []).length;

            return (
              <button
                key={stg}
                type="button"
                onClick={() => {
                  setCurrentStageIndex(idx);
                  setCurrentTopicIndex(0);
                  setIsAddingNewPrayer(false);
                  setNewPrayerText('');
                  setAddingSubPrayerId(null);
                }}
                className={`no-drag flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium transition-all shrink-0 ${
                  isCurrent
                    ? `${stgTheme.badgeBg} ${stgTheme.color} border ${stgTheme.badgeBorder} ring-1 ring-white/10 font-semibold`
                    : isPast
                    ? 'text-neutral-400 hover:text-neutral-200'
                    : 'text-neutral-600 hover:text-neutral-400'
                }`}
              >
                {isPast ? <CheckCircle2 className="w-3 h-3 text-emerald-400" /> : null}
                <span>{stg}</span>
                {stg === 'Supplication' && (
                  <span className="font-mono text-[10px] opacity-75">
                    ({topicCount})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Content Area - Anchored flex-1 with NO outer scrollbar */}
      <div className="flex-1 min-h-0 flex flex-col items-center justify-between px-4 sm:px-6 py-2.5 max-w-3xl mx-auto w-full overflow-hidden">
        {stageTopics.length === 0 || !activeItem ? (
          <div className="text-center space-y-3 my-auto">
            <div className="p-3 bg-neutral-900 rounded-full w-12 h-12 flex items-center justify-center mx-auto text-neutral-500">
              {theme.icon}
            </div>
            <h3 className="text-lg font-semibold text-neutral-300">No topics scheduled for {currentStage}</h3>
            <p className="text-neutral-500 text-xs max-w-sm mx-auto">
              You can advance to the next step or add cards from the main dashboard.
            </p>
            <button
              onClick={handleNext}
              className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-xs font-medium inline-flex items-center gap-1.5"
            >
              Next Stage <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <div className="w-full flex-1 min-h-0 flex flex-col justify-between overflow-hidden">
            {/* Stage Guidance Header - Always Anchored & Fully Visible at the Top */}
            <div className="shrink-0 text-center space-y-1 mb-2 pt-1">
              <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold uppercase tracking-wider bg-neutral-900 border border-neutral-800">
                {theme.icon}
                <span className={theme.color}>{currentStage}</span>
                {currentStage === 'Supplication' && (
                  <span className="text-neutral-500 font-mono">
                    {currentTopicIndex + 1} of {stageTopics.length}
                  </span>
                )}
              </div>
              <p className="text-[11px] sm:text-xs text-neutral-400 max-w-lg mx-auto italic truncate">
                {theme.prompt}
              </p>
            </div>

            {/* Prayer Topic Container */}
            <div className="flex-1 min-h-0 w-full flex flex-col bg-neutral-900/90 border border-neutral-800 rounded-2xl shadow-xl overflow-hidden relative backdrop-blur-sm p-4 sm:p-5">
              <div className={`absolute top-0 left-0 right-0 h-1 ${theme.accent}`} />

              {/* Subject & Sub-Label Header - Compact Header Bar */}
              <div className="shrink-0 pb-2 mb-2 border-b border-neutral-800/80">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                      {theme.subLabel}:
                    </span>
                    <h3 className="text-sm sm:text-base font-bold text-neutral-100">
                      {activeItem.subject.name}
                    </h3>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {/* Verse / request count badge: removed for Adoration and Confession */}
                    {currentStage !== 'Confession' && currentStage !== 'Adoration' && (() => {
                      const topicRequestsCount = getSubjectPrayerUnits(activeItem.subject?.cards || activeItem.cards || []).length;
                      return topicRequestsCount > 0 ? (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-300 border border-neutral-700/60">
                          {topicRequestsCount} {topicRequestsCount === 1 ? 'request' : 'requests'}
                        </span>
                      ) : (
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-400 border border-neutral-700/60">
                          Focus Topic
                        </span>
                      );
                    })()}
                    {activeItem.priority === 'high' && (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1 font-semibold">
                        <ArrowUp className="w-2.5 h-2.5" /> High
                      </span>
                    )}
                    {activeItem.priority === 'low' && (
                      <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-slate-500/20 text-slate-300 border border-slate-500/30 flex items-center gap-1">
                        <ArrowDown className="w-2.5 h-2.5" /> Low
                      </span>
                    )}
                  </div>
                </div>

                {/* For Adoration: Description displayed in the top section below Creator / attribute name */}
                {currentStage === 'Adoration' && adorationDescriptionCard && (
                  <div 
                    onContextMenu={(e) => openContextMenu(e, adorationDescriptionCard, true)}
                    className="group/desc relative mt-2 pt-2 border-t border-neutral-800/60 text-xs sm:text-sm font-serif text-neutral-300 leading-relaxed italic"
                  >
                    <InlineEditableText
                      value={adorationDescriptionCard.text}
                      onSave={(newVal) => handleCardTextEdited(adorationDescriptionCard, newVal)}
                      isMarkdown={adorationDescriptionCard.isMarkdown}
                      showPencil={false}
                    />
                  </div>
                )}
              </div>

              {/* The Single Scrollbar for Verses / Cards */}
              <div className="flex-1 min-h-0 overflow-y-auto pr-1.5 space-y-2.5">
                {displayCards.length === 0 ? (
                  <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center p-6 space-y-3.5 my-auto">
                    <div className="p-3.5 bg-neutral-950/80 border border-neutral-800 rounded-2xl text-neutral-400 shadow-sm">
                      {theme.icon}
                    </div>
                    <div className="space-y-1.5 max-w-md">
                      <h4 className="text-base sm:text-lg font-semibold text-neutral-100 font-serif">
                        {currentStage === 'Adoration'
                          ? `Scripture Verses for ${activeItem.subject.name}`
                          : currentStage === 'Thanksgiving'
                          ? `Give thanks for ${activeItem.subject.name}`
                          : `Pray for ${activeItem.subject.name}`}
                      </h4>
                      <p className="text-xs text-neutral-400 leading-relaxed">
                        {currentStage === 'Adoration'
                          ? `No scripture verses found for ${activeItem.subject.name}.`
                          : currentStage === 'Thanksgiving'
                          ? `Take a dedicated moment to express gratitude and praise God for ${activeItem.subject.name}.`
                          : `Spend time bringing your personal requests and prayers for ${activeItem.subject.name} before the Lord.`}
                      </p>
                    </div>
                  </div>
                ) : (
                  groupSessionCards(displayCards, activeItem.subject?.cards || []).map((group) => {
                    const groupIdentifier = group.groupId;
                    const isAddingSubHere = addingSubPrayerId === groupIdentifier;

                    // Cards with sub-information / updates (e.g. Person with multiple requests in a horizontal tree chart)
                    if (group.rootTitle && group.cards.length > 0) {
                      const allSubCards = group.cards;
                      const totalRows = isAddingSubHere ? allSubCards.length + 1 : allSubCards.length;

                      return (
                        <div
                          key={group.groupId}
                          onContextMenu={(e) => openContextMenu(e, group.rootCard || group.cards[0], true, groupIdentifier)}
                          className="group relative p-3 sm:p-4 rounded-xl bg-neutral-950/70 border border-neutral-800/80 shadow-sm transition-all hover:border-neutral-700/80"
                        >
                          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 sm:gap-0">
                            {/* LEFT NODE: Person Name & Subtle Options */}
                            <div 
                              className="shrink-0 relative flex items-center py-1 w-fit max-w-[260px] sm:max-w-[340px] md:max-w-[380px] group/name"
                            >
                              <div className="relative shrink-0 max-w-full flex items-center gap-1">
                                <InlineEditableText
                                  value={group.rootTitle}
                                  onSave={(newVal) => {
                                    if (group.rootCard) {
                                      handleCardTextEdited(group.rootCard, newVal);
                                    }
                                  }}
                                  className="text-sm sm:text-base font-serif text-neutral-100 font-semibold leading-snug tracking-tight"
                                  showPencil={false}
                                />

                                {/* Subtle 3-dot trigger (Option C) */}
                                <button
                                  type="button"
                                  onClick={(e) => openActionMenu(e, group.rootCard || group.cards[0], true, groupIdentifier)}
                                  title="Options"
                                  aria-label="Options"
                                  className="text-neutral-500 hover:text-neutral-200 opacity-40 group-hover:opacity-80 hover:!opacity-100 p-1 rounded-md hover:bg-neutral-800/80 transition-all shrink-0 cursor-pointer"
                                >
                                  <MoreHorizontal className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            {/* Horizontal connector line: uniform small gap (w-4 = 16px if multi-row, w-8 = 32px if single-row) */}
                            <div className={`hidden sm:block ${totalRows > 1 ? 'w-4' : 'w-8'} shrink-0 h-[1.5px] bg-neutral-700/80`} />

                            {/* RIGHT SIDE: Horizontal tree chart branching to each prayer request */}
                            <div className={`relative flex-1 min-w-0 ${totalRows > 1 ? 'sm:pl-4' : ''} space-y-2 py-0.5`}>
                              {allSubCards.map((card, cIdx) => {
                                const isTop = cIdx === 0;
                                const isBottom = cIdx === totalRows - 1;

                                return (
                                  <div
                                    key={card.createdDate + cIdx}
                                    className="group/sub relative flex items-center"
                                  >
                                    {/* Horizontal branch line directly into this request card (only if multi-row tree) */}
                                    {totalRows > 1 && (
                                      <div className="hidden sm:block absolute -left-4 top-1/2 -translate-y-1/2 w-4 h-[1.5px] bg-neutral-700/80" />
                                    )}

                                    {/* Vertical rail connecting branches (only if > 1 card/row). NEVER extends above top card or below bottom card! */}
                                    {totalRows > 1 && (
                                      <>
                                        {isTop && (
                                          <div className="hidden sm:block absolute -left-4 top-1/2 -bottom-2 w-[1.5px] bg-neutral-700/80" />
                                        )}
                                        {isBottom && (
                                          <div className="hidden sm:block absolute -left-4 -top-2 bottom-1/2 w-[1.5px] bg-neutral-700/80" />
                                        )}
                                        {!isTop && !isBottom && (
                                          <div className="hidden sm:block absolute -left-4 -top-2 -bottom-2 w-[1.5px] bg-neutral-700/80" />
                                        )}
                                      </>
                                    )}

                                    {/* The Prayer Request Card */}
                                    <div 
                                      onContextMenu={(e) => openContextMenu(e, card, false, groupIdentifier)}
                                      className="w-full px-3 py-2 sm:py-2.5 rounded-lg bg-neutral-900/60 border border-neutral-800/70 flex items-start justify-between gap-3 transition-colors hover:border-neutral-700/80"
                                    >
                                      <div className="flex-1 min-w-0">
                                        <InlineEditableText
                                          value={card.text}
                                          onSave={(newVal) => handleCardTextEdited(card, newVal)}
                                          isMarkdown={card.isMarkdown}
                                          className="text-sm sm:text-base font-serif text-neutral-200 leading-relaxed font-normal"
                                          showPencil={false}
                                        />
                                      </div>

                                      <div className="shrink-0 flex items-center gap-0.5">
                                        {currentStage === 'Supplication' && (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              setAddingSubPrayerId(isAddingSubHere ? null : groupIdentifier);
                                              setNewSubPrayerText('');
                                            }}
                                            title="Add sub-prayer"
                                            aria-label="Add sub-prayer"
                                            className="p-1 rounded-md text-amber-400 hover:text-amber-300 hover:bg-neutral-800/80 opacity-0 group-hover/sub:opacity-100 transition-all shrink-0 cursor-pointer"
                                          >
                                            <Plus className="w-3.5 h-3.5" />
                                          </button>
                                        )}

                                        {/* Subtle 3-dot trigger (Option C) */}
                                        <button
                                          type="button"
                                          onClick={(e) => openActionMenu(e, card, false, groupIdentifier)}
                                          title="Options"
                                          aria-label="Options"
                                          className="text-neutral-500 hover:text-neutral-200 opacity-40 group-hover/sub:opacity-80 hover:!opacity-100 p-1 rounded-md hover:bg-neutral-800/80 transition-all shrink-0 cursor-pointer"
                                        >
                                          <MoreHorizontal className="w-3.5 h-3.5" />
                                        </button>
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}

                              {/* Inline Sub-Prayer Input Box (when triggered) */}
                              {isAddingSubHere && (
                                <div className="relative flex items-center animate-fadeIn pt-1">
                                  {/* Horizontal branch line connecting new input to tree */}
                                  <div className="hidden sm:block absolute -left-4 top-1/2 -translate-y-1/2 w-4 h-[1.5px] bg-amber-500/60" />

                                  {/* Vertical line connecting from previous card to input center */}
                                  {totalRows > 1 && (
                                    <div className="hidden sm:block absolute -left-4 -top-2 bottom-1/2 w-[1.5px] bg-neutral-700/80" />
                                  )}

                                  <div className="w-full p-2.5 rounded-lg bg-neutral-900/95 border border-amber-500/40 space-y-2 shadow-lg">
                                    <input
                                      type="text"
                                      value={newSubPrayerText}
                                      onChange={(e) => setNewSubPrayerText(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                          if (group.rootCard) handleConfirmAddSubPrayer(group.rootCard);
                                        } else if (e.key === 'Escape') {
                                          setAddingSubPrayerId(null);
                                          setNewSubPrayerText('');
                                        }
                                      }}
                                      placeholder={`Add sub-prayer for ${group.rootTitle}...`}
                                      autoFocus
                                      className="w-full px-3 py-2 bg-neutral-950 border border-neutral-700 rounded-lg text-sm sm:text-base font-serif text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500 leading-relaxed font-normal"
                                    />
                                    <div className="flex items-center justify-end gap-2">
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setAddingSubPrayerId(null);
                                          setNewSubPrayerText('');
                                        }}
                                        className="px-2.5 py-1 text-neutral-400 hover:text-white text-xs transition-colors"
                                      >
                                        Cancel
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (group.rootCard) handleConfirmAddSubPrayer(group.rootCard);
                                        }}
                                        disabled={!newSubPrayerText.trim()}
                                        className="px-3 py-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-neutral-950 text-xs font-semibold rounded-lg transition-colors"
                                      >
                                        Add
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    }

                    // Standalone card(s)
                    return group.cards.map((card, cIdx) => {
                      const standaloneId = card.createdDate + cIdx;
                      const isAddingStandaloneSub = addingSubPrayerId === standaloneId;

                      return (
                        <div
                          key={standaloneId}
                          onContextMenu={(e) => openContextMenu(e, card, true, standaloneId)}
                          className="group relative p-3 sm:p-3.5 rounded-xl bg-neutral-950/70 border border-neutral-800/80 shadow-sm space-y-1.5 transition-all hover:border-neutral-700/80"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 min-w-0">
                              <InlineEditableText
                                value={card.text}
                                onSave={(newVal) => handleCardTextEdited(card, newVal)}
                                isMarkdown={card.isMarkdown}
                                className="text-sm sm:text-base font-serif text-neutral-200 leading-relaxed font-normal"
                                showPencil={false}
                              />
                            </div>

                            <div className="shrink-0 flex items-center gap-0.5">
                              {currentStage === 'Supplication' && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setAddingSubPrayerId(isAddingStandaloneSub ? null : standaloneId);
                                    setNewSubPrayerText('');
                                  }}
                                  title="Add sub-prayer"
                                  aria-label="Add sub-prayer"
                                  className="p-1 rounded-md text-amber-400 hover:text-amber-300 hover:bg-neutral-800/80 opacity-0 group-hover:opacity-100 transition-all shrink-0 cursor-pointer"
                                >
                                  <Plus className="w-3.5 h-3.5" />
                                </button>
                              )}

                              {/* Subtle 3-dot trigger (Option C) */}
                              <button
                                type="button"
                                onClick={(e) => openActionMenu(e, card, true, standaloneId)}
                                title="Options"
                                aria-label="Options"
                                className="text-neutral-500 hover:text-neutral-200 opacity-40 group-hover:opacity-80 hover:!opacity-100 p-1 rounded-md hover:bg-neutral-800/80 transition-all shrink-0 cursor-pointer"
                              >
                                <MoreHorizontal className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>

                          {/* Inline Sub-Prayer Input Box for standalone card */}
                          {isAddingStandaloneSub && (
                            <div className="p-2.5 rounded-lg bg-neutral-900/90 border border-neutral-700/80 space-y-2 animate-fadeIn my-1">
                              <input
                                type="text"
                                value={newSubPrayerText}
                                onChange={(e) => setNewSubPrayerText(e.target.value)}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    handleConfirmAddSubPrayer(card);
                                  } else if (e.key === 'Escape') {
                                    setAddingSubPrayerId(null);
                                    setNewSubPrayerText('');
                                  }
                                }}
                                placeholder="Add first sub-prayer update..."
                                autoFocus
                                className="w-full px-3 py-2 bg-neutral-950 border border-neutral-700 rounded-lg text-sm sm:text-base font-serif text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500 leading-relaxed font-normal"
                              />
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setAddingSubPrayerId(null);
                                    setNewSubPrayerText('');
                                  }}
                                  className="px-2.5 py-1 text-neutral-400 hover:text-white text-xs transition-colors"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleConfirmAddSubPrayer(card)}
                                  disabled={!newSubPrayerText.trim()}
                                  className="px-3 py-1 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-neutral-950 text-xs font-semibold rounded-lg transition-colors"
                                >
                                  Add
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    });
                  })
                )}

                {/* Option for new prayer under the last one in the list (Supplication only) */}
                {currentStage === 'Supplication' && activeItem.cards.length > 0 && (
                  <div className="pt-2">
                    {isAddingNewPrayer ? (
                      <div className="p-3 sm:p-4 rounded-xl bg-neutral-950/80 border border-neutral-700/80 space-y-2.5 animate-fadeIn">
                        <div className="text-xs font-medium text-neutral-300">
                          Add prayer to <span className="text-amber-400 font-semibold">{activeItem.subject.name}</span>:
                        </div>
                        <input
                          type="text"
                          value={newPrayerText}
                          onChange={(e) => setNewPrayerText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleConfirmAddNewPrayer();
                            if (e.key === 'Escape') {
                              setIsAddingNewPrayer(false);
                              setNewPrayerText('');
                            }
                          }}
                          placeholder={`Type prayer or person's name for ${activeItem.subject.name}...`}
                          autoFocus
                          className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-lg text-sm sm:text-base font-serif text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500 leading-relaxed font-normal"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setIsAddingNewPrayer(false);
                              setNewPrayerText('');
                            }}
                            className="px-3 py-1.5 text-neutral-400 hover:text-white text-xs transition-colors"
                          >
                            Cancel
                          </button>
                          <button
                            type="button"
                            onClick={handleConfirmAddNewPrayer}
                            disabled={!newPrayerText.trim()}
                            className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-neutral-950 text-xs font-semibold rounded-lg transition-colors"
                          >
                            Add Prayer
                          </button>
                        </div>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setIsAddingNewPrayer(true);
                          setNewPrayerText('');
                        }}
                        className="w-full py-2.5 px-3 rounded-xl border border-dashed border-neutral-800 hover:border-neutral-700 bg-neutral-950/40 hover:bg-neutral-900/60 text-xs text-neutral-400 hover:text-neutral-200 flex items-center justify-center gap-1.5 transition-all group active:scale-98"
                      >
                        <Plus className="w-3.5 h-3.5 text-neutral-500 group-hover:text-amber-400 transition-colors" />
                        <span>Add prayer to {activeItem.subject.name}</span>
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Controls - Cleanly Anchored at Bottom, Never Pushed Off Screen */}
            <div className="shrink-0 flex items-center justify-between w-full pt-3 safe-bottom-bar">
              <button
                type="button"
                onClick={handlePrevious}
                disabled={currentStageIndex === 0 && currentTopicIndex === 0}
                className="px-3.5 py-2 rounded-xl border border-neutral-800 hover:bg-neutral-900 text-neutral-400 hover:text-white disabled:opacity-30 disabled:pointer-events-none flex items-center justify-center transition-all active:scale-95"
                title="Previous topic (or swipe right / Left Arrow ←)"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={handleNext}
                className={`flex items-center justify-center transition-all active:scale-95 ${
                  isLastPrayer
                    ? 'px-5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs sm:text-sm gap-1.5 shadow-md'
                    : 'px-3.5 py-2 rounded-xl bg-neutral-800 hover:bg-neutral-700 text-neutral-100 hover:text-white border border-neutral-700/80 hover:border-neutral-600 shadow-sm'
                }`}
                title={isLastPrayer ? "Finish Praying (or swipe left / Right Arrow →)" : "Continue (or swipe left / Right Arrow →)"}
              >
                {isLastPrayer ? (
                  <>
                    <span>Finish Praying</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-200" />
                  </>
                ) : (
                  <ChevronRight className="w-5 h-5" />
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Action / Context Menu (Option C: Right-Click + Subtle 3-Dot) */}
      {actionMenu && (() => {
        const key = actionMenu.card.stackGroup || actionMenu.card.threadId;
        const threadCards = key 
          ? (activeItem?.subject?.cards || []).filter(c => (c.stackGroup || c.threadId) === key)
          : [];
        const isMultiCardThread = threadCards.length > 1;

        return (
          <div
            ref={actionMenuRef}
            style={{
              top: `${actionMenu.y}px`,
              left: `${actionMenu.x}px`
            }}
            className="fixed z-[100] min-w-[200px] bg-neutral-900/95 backdrop-blur-md border border-neutral-700/80 rounded-xl shadow-2xl p-1.5 text-xs animate-fadeIn space-y-1 select-none"
            onClick={(e) => e.stopPropagation()}
            onContextMenu={(e) => {
              e.preventDefault();
              e.stopPropagation();
            }}
          >
            {currentStage === 'Supplication' && (
              <button
                type="button"
                onClick={() => {
                  const targetId = actionMenu.groupIdentifier || actionMenu.card.stackGroup || actionMenu.card.threadId || actionMenu.card.createdDate;
                  setAddingSubPrayerId(targetId);
                  setNewSubPrayerText('');
                  setActionMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-neutral-200 hover:text-white hover:bg-neutral-800/90 rounded-lg text-left transition-colors font-medium group/item cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5 text-amber-400 group-hover/item:scale-110 transition-transform shrink-0" />
                <span>Add Sub-prayer</span>
              </button>
            )}

            {/* In a multi-card thread, if clicking a sub-prayer, allow archiving just this sub-prayer */}
            {isMultiCardThread && !actionMenu.isRootCard && (
              <button
                type="button"
                onClick={() => {
                  handleArchive(actionMenu.card, false);
                  setActionMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-neutral-300 hover:text-amber-400 hover:bg-neutral-800/90 rounded-lg text-left transition-colors group/item cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 text-neutral-400 group-hover/item:text-amber-400 group-hover/item:scale-110 transition-transform shrink-0" />
                <span>Archive Sub-Request</span>
              </button>
            )}

            {/* In a multi-card thread, allow archiving the entire card and all its requests */}
            {isMultiCardThread && (
              <button
                type="button"
                onClick={() => {
                  handleArchive(actionMenu.card, true);
                  setActionMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-neutral-300 hover:text-amber-400 hover:bg-neutral-800/90 rounded-lg text-left transition-colors group/item cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 text-neutral-400 group-hover/item:text-amber-400 group-hover/item:scale-110 transition-transform shrink-0" />
                <span>Archive Request</span>
              </button>
            )}

            {/* On a standalone card */}
            {!isMultiCardThread && (
              <button
                type="button"
                onClick={() => {
                  handleArchive(actionMenu.card, false);
                  setActionMenu(null);
                }}
                className="w-full flex items-center gap-2 px-2.5 py-1.5 text-neutral-300 hover:text-amber-400 hover:bg-neutral-800/90 rounded-lg text-left transition-colors group/item cursor-pointer"
              >
                <Archive className="w-3.5 h-3.5 text-neutral-400 group-hover/item:text-amber-400 group-hover/item:scale-110 transition-transform shrink-0" />
                <span>
                  {currentStage === 'Adoration'
                    ? 'Archive Verse'
                    : 'Archive Request'}
                </span>
              </button>
            )}
          </div>
        );
      })()}

      {/* Discrete Undo Floating Button (Option C: 5s Slow Fade, Fully Visible on Hover) */}
      {undoToast && (
        <div
          key={undoAnimationKey}
          className="fixed safe-bottom-toast left-1/2 -translate-x-1/2 z-[110] flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-neutral-900/95 border border-neutral-700/90 shadow-2xl backdrop-blur-md text-xs animate-undo-fade select-none group/undo"
          onMouseEnter={handleUndoMouseEnter}
          onMouseLeave={handleUndoMouseLeave}
        >
          <div className="flex items-center gap-1.5 text-neutral-400 truncate max-w-[200px] sm:max-w-[280px]">
            <Archive className="w-3.5 h-3.5 text-neutral-500 shrink-0" />
            <span className="truncate">
              Archived <span className="text-neutral-200 font-medium font-serif">"{undoToast.text}"</span>
            </span>
          </div>

          <div className="h-3 w-[1px] bg-neutral-700/80 shrink-0" />

          <button
            type="button"
            onClick={handleUndo}
            title="Undo archive (restore prayer card)"
            className="flex items-center gap-1 text-amber-400 hover:text-amber-300 font-semibold transition-colors shrink-0 cursor-pointer active:scale-95"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Undo</span>
          </button>
        </div>
      )}
    </div>
  );
};
