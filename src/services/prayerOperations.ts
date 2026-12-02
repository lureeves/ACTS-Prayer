import type { PrayerCategory, PrayerCard } from '../types/prayer';

/**
 * Normalizes subject or category names for case/whitespace/quote-insensitive comparison.
 */
export function normalizeName(str?: string): string {
  return (str || '').trim().toLowerCase().replace(/[\u2018\u2019']/g, "'");
}

/**
 * Ensures thread root containers are marked archived: true, thread updates are marked archived: false,
 * and any cards marked with userArchived: true are properly moved to the Archive category.
 */
export function sanitizeThreadUpdates(categories: PrayerCategory[]): PrayerCategory[] {
  const cardsToMoveToArchive: { subjectName: string; originalCategory: string; card: PrayerCard }[] = [];

  const cleanedCategories = categories.map(cat => {
    if (cat.name.toLowerCase() === 'archive') return cat;

    return {
      ...cat,
      subjects: cat.subjects.map(sub => {
        const remainingCards: PrayerCard[] = [];
        const groups: Record<string, PrayerCard[]> = {};

        sub.cards.forEach(card => {
          if (card.userArchived) {
            let rootTitle: string | undefined = undefined;
            const key = card.stackGroup || card.threadId;
            if (key) {
              const root = sub.cards.find(c => (c.stackGroup === key || c.threadId === key) && c !== card);
              if (root) rootTitle = root.text;
            }

            cardsToMoveToArchive.push({
              subjectName: sub.name,
              originalCategory: cat.name,
              card: {
                ...card,
                archived: true,
                originalCategory: cat.name,
                originalSubject: sub.name,
                originalTopic: rootTitle || card.originalTopic
              }
            });
          } else {
            remainingCards.push(card);
            const key = card.stackGroup || card.threadId;
            if (key) {
              if (!groups[key]) groups[key] = [];
              groups[key].push(card);
            }
          }
        });

        const rootCards = new Set<string>();
        const unarchiveCards = new Set<string>();

        Object.values(groups).forEach(g => {
          if (g.length > 1) {
            g.sort((a, b) => {
              if (a.archived && !b.archived) return -1;
              if (!a.archived && b.archived) return 1;
              const timeDiff = new Date(a.createdDate).getTime() - new Date(b.createdDate).getTime();
              if (timeDiff !== 0) return timeDiff;
              return (a.ordering || 0) - (b.ordering || 0);
            });
            // Root topic container: kept archived so the bare name isn't an active prayer card
            rootCards.add(g[0].createdDate + g[0].text);
            // All updates: keep active unless the user explicitly archived them!
            for (let i = 1; i < g.length; i++) {
              if (!g[i].userArchived) {
                unarchiveCards.add(g[i].createdDate + g[i].text);
              }
            }
          }
        });

        const updatedCards = remainingCards.map(c => {
          const id = c.createdDate + c.text;
          if (rootCards.has(id)) {
            return { ...c, archived: true };
          }
          if (unarchiveCards.has(id)) {
            return { ...c, archived: false, archivedDate: undefined };
          }
          return c;
        });

        return { ...sub, cards: updatedCards };
      })
    };
  });

  // Automatically move any previously user-archived cards to Archive category
  if (cardsToMoveToArchive.length > 0) {
    let archiveCat = cleanedCategories.find(c => c.name.toLowerCase() === 'archive');
    if (!archiveCat) {
      archiveCat = {
        name: 'Archive',
        ordering: 999,
        createdDate: new Date().toISOString(),
        subjects: []
      };
      cleanedCategories.push(archiveCat);
    }

    cardsToMoveToArchive.forEach(({ subjectName, card }) => {
      let archiveSub = archiveCat!.subjects.find(s => normalizeName(s.name) === normalizeName(subjectName));
      if (!archiveSub) {
        archiveSub = {
          name: subjectName,
          ordering: archiveCat!.subjects.length,
          createdDate: new Date().toISOString(),
          cards: []
        };
        archiveCat!.subjects.push(archiveSub);
      }
      if (!archiveSub.cards.some(c => c.createdDate === card.createdDate && c.text === card.text)) {
        archiveSub.cards.unshift(card);
      }
    });
  }

  return cleanedCategories;
}

/**
 * Moves a card (or an entire thread if isEntireThread is true) to the Archive category.
 */
export function moveCardsToArchive(
  categories: PrayerCategory[],
  subjectName: string,
  card: PrayerCard,
  isEntireThread?: boolean
): { updatedCategories: PrayerCategory[]; archivedCards: PrayerCard[] } {
  const nowIso = new Date().toISOString();
  const key = card.stackGroup || card.threadId;
  const normTargetSubject = normalizeName(subjectName);

  // Find if this card belongs to a multi-card thread
  let rootCardTitle: string | undefined = undefined;
  let threadCardsList: PrayerCard[] = [];

  for (const cat of categories) {
    if (cat.name.toLowerCase() === 'archive') continue;
    const sub = cat.subjects.find(s => normalizeName(s.name) === normTargetSubject);
    if (sub && key) {
      const threadCards = sub.cards.filter(c => (c.stackGroup === key || c.threadId === key));
      if (threadCards.length > 1) {
        threadCards.sort((a, b) => {
          if (a.archived && !b.archived) return -1;
          if (!a.archived && b.archived) return 1;
          const timeDiff = new Date(a.createdDate).getTime() - new Date(b.createdDate).getTime();
          if (timeDiff !== 0) return timeDiff;
          return (a.ordering || 0) - (b.ordering || 0);
        });
        threadCardsList = threadCards;
        rootCardTitle = threadCards[0].text;
      }
      break;
    }
  }

  // If isEntireThread is explicitly provided, respect it.
  // Otherwise, default to true only if the card is explicitly a parent container card (archived: true).
  const shouldArchiveEntireThread = isEntireThread !== undefined
    ? isEntireThread
    : Boolean(card.archived);

  const cardsToArchive: PrayerCard[] = [];

  const updatedCategories = categories.map(cat => {
    // Never extract cards from Archive category
    if (cat.name.toLowerCase() === 'archive') return cat;

    const updatedSubjects = cat.subjects.map(sub => {
      if (normalizeName(sub.name) === normTargetSubject) {
        const remainingCards: PrayerCard[] = [];

        sub.cards.forEach(c => {
          const isTargetCard = c.createdDate === card.createdDate && c.text.trim() === card.text.trim();
          const isThreadCard = shouldArchiveEntireThread && Boolean(key) && (c.stackGroup === key || c.threadId === key);

          if (isTargetCard || isThreadCard) {
            const isRootCardItself = threadCardsList.length > 0 && 
              c.createdDate === threadCardsList[0].createdDate && 
              c.text.trim() === threadCardsList[0].text.trim();
            const originalTopic = (!isRootCardItself && rootCardTitle) 
              ? rootCardTitle 
              : (c.originalTopic || undefined);

            cardsToArchive.push({
              ...c,
              archived: true,
              userArchived: true,
              archivedDate: nowIso,
              originalCategory: cat.name,
              originalSubject: sub.name,
              originalTopic
            });

            // If this single card was acting as the root title of a thread, but the user is NOT archiving the entire thread,
            // keep an archived root container card so remaining sub-prayers in the thread retain their parent person's name!
            if (!shouldArchiveEntireThread && isRootCardItself && threadCardsList.length > 1) {
              const otherCardsInThread = threadCardsList.filter(tc => tc.createdDate !== c.createdDate);
              if (otherCardsInThread.length > 0) {
                remainingCards.push({
                  ...c,
                  archived: true
                });
              }
            }
          } else {
            remainingCards.push(c);
          }
        });
        return { ...sub, cards: remainingCards };
      }
      return sub;
    });
    return { ...cat, subjects: updatedSubjects };
  });

  // Target Archive Category
  let archiveCat = updatedCategories.find(c => c.name.toLowerCase() === 'archive');
  if (!archiveCat) {
    archiveCat = {
      name: 'Archive',
      ordering: 999,
      createdDate: nowIso,
      visible: true,
      subjects: []
    };
    updatedCategories.push(archiveCat);
  }
  archiveCat.visible = true;

  let archiveSub = archiveCat.subjects.find(s => normalizeName(s.name) === normTargetSubject);
  if (!archiveSub) {
    archiveSub = {
      name: subjectName,
      ordering: archiveCat.subjects.length,
      createdDate: nowIso,
      cards: []
    };
    archiveCat.subjects.push(archiveSub);
  }

  // Prepend newly archived cards into the Archive subject
  cardsToArchive.forEach(c => {
    if (!archiveSub!.cards.some(existing => existing.createdDate === c.createdDate && existing.text.trim() === c.text.trim())) {
      archiveSub!.cards.unshift(c);
    }
  });

  return { updatedCategories, archivedCards: cardsToArchive };
}

/**
 * Moves an entire subject / topic and all its cards to the Archive category.
 */
export function archiveEntireTopic(
  categories: PrayerCategory[],
  categoryName: string,
  subjectName: string
): { updatedCategories: PrayerCategory[]; archivedCards: PrayerCard[] } {
  const nowIso = new Date().toISOString();
  const normCat = normalizeName(categoryName);
  const normSub = normalizeName(subjectName);
  const cardsToArchive: PrayerCard[] = [];

  const updatedCategories = categories.map(cat => {
    if (normalizeName(cat.name) === normCat) {
      const targetSub = cat.subjects.find(s => normalizeName(s.name) === normSub);
      if (targetSub) {
        targetSub.cards.forEach(c => {
          cardsToArchive.push({
            ...c,
            archived: true,
            userArchived: true,
            archivedDate: nowIso,
            originalCategory: cat.name,
            originalSubject: targetSub.name,
            originalTopic: c.originalTopic || targetSub.name
          });
        });
      }

      // Remove the subject from the active category
      return {
        ...cat,
        subjects: cat.subjects.filter(s => normalizeName(s.name) !== normSub)
      };
    }
    return cat;
  });

  // Prepend to Archive category
  let archiveCat = updatedCategories.find(c => c.name.toLowerCase() === 'archive');
  if (!archiveCat) {
    archiveCat = {
      name: 'Archive',
      ordering: 999,
      createdDate: nowIso,
      visible: true,
      subjects: []
    };
    updatedCategories.push(archiveCat);
  }
  archiveCat.visible = true;

  let archiveSub = archiveCat.subjects.find(s => normalizeName(s.name) === normSub);
  if (!archiveSub) {
    archiveSub = {
      name: subjectName,
      ordering: archiveCat.subjects.length,
      createdDate: nowIso,
      cards: []
    };
    archiveCat.subjects.push(archiveSub);
  }

  // Prepend newly archived cards into the Archive subject
  cardsToArchive.forEach(c => {
    if (!archiveSub!.cards.some(existing => existing.createdDate === c.createdDate && existing.text.trim() === c.text.trim())) {
      archiveSub!.cards.unshift(c);
    }
  });

  return { updatedCategories, archivedCards: cardsToArchive };
}

/**
 * Adds a new card to a subject.
 */
export function addNewCard(
  categories: PrayerCategory[],
  subjectName: string,
  text: string
): { updatedCategories: PrayerCategory[]; newCard: PrayerCard | null } {
  if (!text.trim()) return { updatedCategories: categories, newCard: null };
  const nowIso = new Date().toISOString();
  const newCard: PrayerCard = {
    text: text.trim(),
    ordering: 0,
    createdDate: nowIso,
    archived: false,
    seenCount: 0,
    isMarkdown: false
  };

  const normTargetSubject = normalizeName(subjectName);

  const updatedCategories = categories.map(cat => {
    const updatedSubjects = cat.subjects.map(sub => {
      if (normalizeName(sub.name) === normTargetSubject) {
        return {
          ...sub,
          cards: [...sub.cards, newCard]
        };
      }
      return sub;
    });
    return { ...cat, subjects: updatedSubjects };
  });

  return { updatedCategories, newCard };
}

/**
 * Adds a thread update card (sub-prayer) to a parent card. If the parent was standalone,
 * groups both cards with shared stackGroup & threadId, and sets parent card archived: true.
 */
export function addCardUpdate(
  categories: PrayerCategory[],
  subjectName: string,
  parentCard: PrayerCard,
  newText: string
): { updatedCategories: PrayerCategory[]; newCard: PrayerCard | null } {
  if (!newText.trim()) return { updatedCategories: categories, newCard: null };
  const nowIso = new Date().toISOString();
  const stackGroupId = parentCard.stackGroup || crypto.randomUUID();
  const threadId = parentCard.threadId || crypto.randomUUID();

  const newCard: PrayerCard = {
    text: newText.trim(),
    ordering: (parentCard.ordering || 0) + 1,
    createdDate: nowIso,
    stackGroup: stackGroupId,
    threadId,
    archived: false,
    seenCount: 0,
    isMarkdown: false
  };

  const normTargetSubject = normalizeName(subjectName);

  const updatedCategories = categories.map(cat => {
    const updatedSubjects = cat.subjects.map(sub => {
      if (normalizeName(sub.name) === normTargetSubject) {
        // Check if parent card is currently standalone (thread has at most 1 card)
        const threadCards = sub.cards.filter(c => 
          (parentCard.stackGroup && c.stackGroup === parentCard.stackGroup) ||
          (parentCard.threadId && c.threadId === parentCard.threadId)
        );
        const isStandalone = threadCards.length <= 1;

        const updatedCards = sub.cards.map(c => {
          if (c.createdDate === parentCard.createdDate) {
            return {
              ...c,
              stackGroup: stackGroupId,
              threadId,
              archived: isStandalone ? true : c.archived
            };
          }
          return c;
        });
        return {
          ...sub,
          cards: [...updatedCards, newCard]
        };
      }
      return sub;
    });
    return { ...cat, subjects: updatedSubjects };
  });

  return { updatedCategories, newCard };
}

/**
 * Edits the text of an existing prayer card or sub-prayer.
 */
export function editCardText(
  categories: PrayerCategory[],
  categoryName: string,
  subjectName: string,
  card: PrayerCard,
  newText: string
): { updatedCategories: PrayerCategory[]; updatedCard: PrayerCard | null } {
  if (!newText.trim()) return { updatedCategories: categories, updatedCard: null };
  const normCat = normalizeName(categoryName);
  const normSub = normalizeName(subjectName);
  let updatedCard: PrayerCard | null = null;

  const updatedCategories = categories.map(cat => {
    if (normalizeName(cat.name) === normCat) {
      const updatedSubjects = cat.subjects.map(sub => {
        if (normalizeName(sub.name) === normSub) {
          const updatedCards = sub.cards.map(c => {
            const isMatch = c.createdDate === card.createdDate && (
              c.text.trim() === card.text.trim() ||
              (c.ordering === card.ordering && c.stackGroup === card.stackGroup)
            );
            if (isMatch) {
              updatedCard = { ...c, text: newText.trim() };
              return updatedCard;
            }
            return c;
          });
          return { ...sub, cards: updatedCards };
        }
        return sub;
      });
      return { ...cat, subjects: updatedSubjects };
    }
    return cat;
  });

  return { updatedCategories, updatedCard };
}

/**
 * Restores / Unarchives a card from Archive category back to its original category & subject.
 */
export function unarchiveCard(
  categories: PrayerCategory[],
  subjectName: string,
  card: PrayerCard
): { updatedCategories: PrayerCategory[]; restoredCard: PrayerCard } {
  const nowIso = new Date().toISOString();
  const targetCategoryName = card.originalCategory || 'Supplication';
  const targetSubjectName = card.originalSubject || subjectName;
  const normArchiveSubject = normalizeName(subjectName);
  const normTargetCategory = normalizeName(targetCategoryName);
  const normTargetSubject = normalizeName(targetSubjectName);

  // 1. Remove card from Archive category
  const updatedCategories = categories.map(cat => {
    if (cat.name.toLowerCase() === 'archive') {
      return {
        ...cat,
        subjects: cat.subjects.map(sub => {
          if (normalizeName(sub.name) === normArchiveSubject) {
            return {
              ...sub,
              cards: sub.cards.filter(c => !(c.createdDate === card.createdDate && c.text.trim() === card.text.trim()))
            };
          }
          return sub;
        })
      };
    }
    return cat;
  });

  // 2. Restore card to target category and subject
  const restoredCard: PrayerCard = {
    ...card,
    archived: false,
    userArchived: false,
    archivedDate: undefined
  };

  let targetCat = updatedCategories.find(c => normalizeName(c.name) === normTargetCategory);
  if (!targetCat) {
    targetCat = {
      name: targetCategoryName,
      ordering: updatedCategories.length,
      createdDate: nowIso,
      visible: true,
      subjects: []
    };
    updatedCategories.push(targetCat);
  }

  let targetSub = targetCat.subjects.find(s => normalizeName(s.name) === normTargetSubject);
  if (!targetSub) {
    targetSub = {
      name: targetSubjectName,
      ordering: targetCat.subjects.length,
      createdDate: nowIso,
      cards: []
    };
    targetCat.subjects.push(targetSub);
  }

  // Add back into subject
  targetSub.cards.unshift(restoredCard);

  return { updatedCategories, restoredCard };
}

/**
 * Undoes an archive operation by removing the archived cards from the Archive category
 * and restoring them back into their original category and subject.
 */
export function undoArchiveCards(
  categories: PrayerCategory[],
  subjectName: string,
  archivedCards: PrayerCard[]
): { updatedCategories: PrayerCategory[] } {
  if (!archivedCards || archivedCards.length === 0) {
    return { updatedCategories: categories };
  }

  const normArchiveSubject = normalizeName(subjectName);
  const archivedDatesAndTexts = new Set(
    archivedCards.map(c => `${c.createdDate}::${c.text.trim()}`)
  );

  // 1. Remove these cards from the Archive category
  let updatedCategories = categories.map(cat => {
    if (cat.name.toLowerCase() === 'archive') {
      return {
        ...cat,
        subjects: cat.subjects
          .map(sub => {
            if (normalizeName(sub.name) === normArchiveSubject) {
              return {
                ...sub,
                cards: sub.cards.filter(
                  c => !archivedDatesAndTexts.has(`${c.createdDate}::${c.text.trim()}`)
                )
              };
            }
            return sub;
          })
          .filter(sub => sub.cards.length > 0) // Clean up empty archive subjects
      };
    }
    return cat;
  });

  // Check if thread had multiple cards
  const isMultiCardThread = archivedCards.length > 1;

  // 2. Restore cards into their target category and subject
  archivedCards.forEach(card => {
    const targetCategoryName = card.originalCategory || 'Supplication';
    const targetSubjectName = card.originalSubject || subjectName;
    const normTargetCategory = normalizeName(targetCategoryName);
    const normTargetSubject = normalizeName(targetSubjectName);

    // In a multi-card thread, the root container (where originalTopic is undefined) should stay archived: true
    const isRootContainer = isMultiCardThread && !card.originalTopic;

    const restoredCard: PrayerCard = {
      ...card,
      archived: isRootContainer ? true : false,
      userArchived: false,
      archivedDate: undefined,
      originalCategory: undefined,
      originalSubject: undefined,
      originalTopic: undefined
    };

    let targetCat = updatedCategories.find(c => normalizeName(c.name) === normTargetCategory);
    if (!targetCat) {
      targetCat = {
        name: targetCategoryName,
        ordering: updatedCategories.length,
        createdDate: new Date().toISOString(),
        visible: true,
        subjects: []
      };
      updatedCategories.push(targetCat);
    }

    let targetSub = targetCat.subjects.find(s => normalizeName(s.name) === normTargetSubject);
    if (!targetSub) {
      targetSub = {
        name: targetSubjectName,
        ordering: targetCat.subjects.length,
        createdDate: new Date().toISOString(),
        cards: []
      };
      targetCat.subjects.push(targetSub);
    }

    // Add back into subject if not already present
    if (!targetSub.cards.some(c => c.createdDate === card.createdDate && c.text.trim() === card.text.trim())) {
      targetSub.cards.push(restoredCard);
      targetSub.cards.sort((a, b) => (a.ordering || 0) - (b.ordering || 0) || new Date(a.createdDate).getTime() - new Date(b.createdDate).getTime());
    }
  });

  return { updatedCategories };
}

/**
 * Undoes an archive of an entire topic, restoring it back to its original category.
 */
export function undoArchiveTopic(
  categories: PrayerCategory[],
  categoryName: string,
  subjectName: string,
  archivedCards: PrayerCard[]
): { updatedCategories: PrayerCategory[] } {
  // First restore all cards via undoArchiveCards
  let { updatedCategories } = undoArchiveCards(categories, subjectName, archivedCards);

  // If the topic had no cards, make sure the subject exists in the target category
  const normCat = normalizeName(categoryName);
  const normSub = normalizeName(subjectName);
  let targetCat = updatedCategories.find(c => normalizeName(c.name) === normCat);
  if (targetCat) {
    let targetSub = targetCat.subjects.find(s => normalizeName(s.name) === normSub);
    if (!targetSub) {
      targetCat.subjects.push({
        name: subjectName,
        ordering: targetCat.subjects.length,
        createdDate: new Date().toISOString(),
        cards: []
      });
    }
  }

  // Clean up empty archive subject if left behind
  let archiveCat = updatedCategories.find(c => c.name.toLowerCase() === 'archive');
  if (archiveCat) {
    archiveCat.subjects = archiveCat.subjects.filter(s => normalizeName(s.name) !== normSub || s.cards.length > 0);
  }

  return { updatedCategories };
}

/**
 * Permanently deletes a single card from the Archive category altogether.
 */
export function deleteArchivedCard(
  categories: PrayerCategory[],
  subjectName: string,
  card: PrayerCard
): { updatedCategories: PrayerCategory[] } {
  const normArchiveSubject = normalizeName(subjectName);
  const updatedCategories = categories.map(cat => {
    if (cat.name.toLowerCase() === 'archive') {
      const updatedSubjects = cat.subjects.map(sub => {
        if (normalizeName(sub.name) === normArchiveSubject) {
          return {
            ...sub,
            cards: sub.cards.filter(c => !(c.createdDate === card.createdDate && c.text.trim() === card.text.trim()))
          };
        }
        return sub;
      });
      return { ...cat, subjects: updatedSubjects };
    }
    return cat;
  });

  return { updatedCategories };
}

/**
 * Permanently deletes an entire subject / topic from the Archive category altogether.
 */
export function deleteArchivedSubject(
  categories: PrayerCategory[],
  subjectName: string
): { updatedCategories: PrayerCategory[] } {
  const normArchiveSubject = normalizeName(subjectName);
  const updatedCategories = categories.map(cat => {
    if (cat.name.toLowerCase() === 'archive') {
      return {
        ...cat,
        subjects: cat.subjects.filter(sub => normalizeName(sub.name) !== normArchiveSubject)
      };
    }
    return cat;
  });

  return { updatedCategories };
}

/**
 * Renames an existing topic / subject across a category.
 */
export function renameTopic(
  categories: PrayerCategory[],
  oldName: string,
  newName: string,
  categoryName?: string
): { updatedCategories: PrayerCategory[]; success: boolean } {
  const trimmed = newName.trim();
  if (!trimmed || trimmed === oldName) {
    return { updatedCategories: categories, success: false };
  }

  const normCat = categoryName ? normalizeName(categoryName) : null;
  const normOld = normalizeName(oldName);
  let changed = false;

  const updatedCategories = categories.map(cat => {
    if (normCat && normalizeName(cat.name) !== normCat) {
      return cat;
    }

    const updatedSubjects = cat.subjects.map(sub => {
      if (normalizeName(sub.name) === normOld) {
        changed = true;
        const updatedCards = sub.cards.map(c => {
          if (c.originalTopic && normalizeName(c.originalTopic) === normOld) {
            return { ...c, originalTopic: trimmed };
          }
          return c;
        });
        return {
          ...sub,
          name: trimmed,
          cards: updatedCards
        };
      }
      return sub;
    });

    return { ...cat, subjects: updatedSubjects };
  });

  return { updatedCategories, success: changed };
}

