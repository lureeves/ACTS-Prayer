import React, { useState } from 'react';
import { 
  Calendar, 
  Archive, 
  Plus, 
  Layers, 
  ChevronRight, 
  ChevronDown,
  RotateCcw,
  Trash2
} from 'lucide-react';
import { PrayerCategory, PrayerSubject, PrayerCard } from '../types/prayer';
import { InlineEditableText } from './InlineEditableText';

interface CategoryCardsViewProps {
  category: PrayerCategory;
  onArchiveCard: (subjectName: string, card: PrayerCard, isEntireThread?: boolean) => void;
  onUnarchiveCard?: (subjectName: string, card: PrayerCard) => void;
  onDeleteCard?: (subjectName: string, card: PrayerCard) => void;
  onDeleteSubject?: (subjectName: string) => void;
  onAddNewCard: (subjectName: string, text: string) => void;
  onAddNewTopic?: (topicName: string) => void;
  onEditCardText?: (subjectName: string, card: PrayerCard, newText: string) => void;
  onRenameTopic?: (oldName: string, newName: string) => void;
  onAddCardUpdate?: (subjectName: string, parentCard: PrayerCard, newText: string) => void;
}

export const CategoryCardsView: React.FC<CategoryCardsViewProps> = ({
  category,
  onArchiveCard,
  onUnarchiveCard,
  onDeleteCard,
  onDeleteSubject,
  onAddNewCard,
  onAddNewTopic,
  onEditCardText,
  onRenameTopic,
  onAddCardUpdate
}) => {
  const isArchiveCategory = category.name.toLowerCase() === 'archive';
  const [confirmDeleteCardId, setConfirmDeleteCardId] = useState<string | null>(null);
  const [confirmDeleteSubjectName, setConfirmDeleteSubjectName] = useState<string | null>(null);

  // All topics start collapsed by default
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [newCardInput, setNewCardInput] = useState<Record<string, string>>({});
  const [newTopicName, setNewTopicName] = useState<string>('');
  const [addingSubCardId, setAddingSubCardId] = useState<string | null>(null);
  const [subCardInput, setSubCardInput] = useState<Record<string, string>>({});

  const toggleSubject = (name: string) => {
    setExpandedSubjects(prev => ({ ...prev, [name]: !prev[name] }));
  };

  const toggleThread = (groupId: string) => {
    setExpandedThreads(prev => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  const handleStartAddSubCard = (groupId: string) => {
    setExpandedThreads(prev => ({ ...prev, [groupId]: true }));
    setAddingSubCardId(prev => (prev === groupId ? null : groupId));
  };

  const handleConfirmAddSubCard = (subjectName: string, parentCard: PrayerCard, groupId: string) => {
    const text = (subCardInput[groupId] || '').trim();
    if (!text || !onAddCardUpdate) return;
    onAddCardUpdate(subjectName, parentCard, text);
    setSubCardInput(prev => ({ ...prev, [groupId]: '' }));
    setAddingSubCardId(null);
    setExpandedThreads(prev => ({ ...prev, [groupId]: true }));
  };

  const handleCancelAddSubCard = (groupId: string) => {
    setAddingSubCardId(null);
    setSubCardInput(prev => ({ ...prev, [groupId]: '' }));
  };

  // Group cards within a subject by stackGroup or threadId, or treat standalone cards as individual stacks
  const groupCards = (cards: PrayerCard[]) => {
    const groups: { [key: string]: PrayerCard[] } = {};

    cards.forEach((card, idx) => {
      const key = card.stackGroup || card.threadId || `card-${card.createdDate}-${idx}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(card);
    });

    Object.keys(groups).forEach(key => {
      groups[key].sort((a, b) => {
        if (a.archived && !b.archived) return -1;
        if (!a.archived && b.archived) return 1;
        return new Date(a.createdDate).getTime() - new Date(b.createdDate).getTime();
      });
    });

    return groups;
  };

  const visibleSubjects = isArchiveCategory
    ? category.subjects.filter(s => s.cards.length > 0)
    : category.subjects.filter(s => !(s.isInbox && s.cards.length === 0));

  const totalCardsInArchive = isArchiveCategory
    ? category.subjects.reduce((sum, s) => sum + s.cards.length, 0)
    : 0;

  if (isArchiveCategory && totalCardsInArchive === 0) {
    return (
      <div className="text-center py-16 px-4">
        <div className="w-12 h-12 rounded-2xl bg-neutral-800/60 border border-neutral-700/50 flex items-center justify-center mx-auto mb-3 text-neutral-400">
          <Archive className="w-6 h-6" />
        </div>
        <h3 className="text-sm font-semibold text-neutral-200">No archived prayer cards</h3>
        <p className="text-xs text-neutral-400 mt-1 max-w-sm mx-auto">
          Archived requests and updates will appear here. You can restore them back to your active list at any time.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {visibleSubjects.map(subject => {
        const isExpanded = !!expandedSubjects[subject.name];
        const displayCards = isArchiveCategory ? subject.cards : subject.cards.filter(c => !c.archived);

        return (
          <div
            key={subject.name + subject.ordering}
            className="border border-neutral-800 bg-neutral-900/60 rounded-2xl overflow-hidden hover:border-neutral-700/80 transition-all"
          >
            {/* Subject Header */}
            <div
              onClick={() => toggleSubject(subject.name)}
              className="flex items-center justify-between p-4 cursor-pointer hover:bg-neutral-800/40 select-none transition-colors"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="p-1.5 rounded-lg bg-neutral-800 text-neutral-400 shrink-0">
                  {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    {/* Click-to-edit topic name */}
                    <InlineEditableText
                      value={subject.name}
                      singleLine={true}
                      onSave={(newName) => onRenameTopic?.(subject.name, newName)}
                      className="font-semibold text-neutral-200 text-base"
                      placeholder="Topic name..."
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {isArchiveCategory && onDeleteSubject && (
                  confirmDeleteSubjectName === subject.name ? (
                    <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteSubject(subject.name);
                          setConfirmDeleteSubjectName(null);
                        }}
                        className="px-2 py-0.5 text-[11px] rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                        title="Confirm permanently deleting this entire topic from archive"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Delete Topic</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteSubjectName(null)}
                        className="px-1.5 py-0.5 text-[11px] rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-neutral-200 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmDeleteSubjectName(subject.name);
                      }}
                      title="Permanently delete this topic and all its cards from archive"
                      className="p-1.5 rounded-lg hover:bg-rose-950/40 text-neutral-500 hover:text-rose-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )
                )}

                <span className="text-xs font-mono px-2.5 py-1 rounded-full bg-neutral-800 text-neutral-300 whitespace-nowrap">
                  {displayCards.length} {isArchiveCategory ? 'archived' : 'active'}
                </span>
              </div>
            </div>

            {/* Subject Cards Body */}
            {isExpanded && (
              <div className="p-4 pt-1 border-t border-neutral-800/80 bg-neutral-950/40 space-y-3">
                {isArchiveCategory ? (
                  // Archive category: flat list with restore & delete
                  displayCards.length === 0 ? (
                    <p className="text-xs text-neutral-500 italic py-2">No archived cards in this topic.</p>
                  ) : (
                    displayCards.map((card, idx) => {
                      const cardKey = card.createdDate + idx;

                      return (
                        <div
                          key={cardKey}
                          className="border border-neutral-800 bg-neutral-900/80 rounded-xl p-4 space-y-3 transition-colors hover:border-neutral-700/80"
                        >
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1 min-w-0 space-y-1.5">
                              <div className="flex items-center gap-3 text-xs text-neutral-400 flex-wrap">
                                <span className="flex items-center gap-1">
                                  <Calendar className="w-3 h-3" />
                                  {new Date(card.archivedDate || card.createdDate).toLocaleDateString()}
                                </span>
                                {card.originalTopic && (
                                  <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-400 border border-neutral-700/50">
                                    Topic: {card.originalTopic}
                                  </span>
                                )}
                              </div>

                              {/* Click-to-edit Card Text */}
                              <div className="text-sm text-neutral-200 leading-relaxed font-serif">
                                <InlineEditableText
                                  value={card.text}
                                  singleLine={false}
                                  onSave={(newVal) => onEditCardText?.(subject.name, card, newVal)}
                                  isMarkdown={card.isMarkdown}
                                  className="text-sm text-neutral-200 leading-relaxed font-serif font-normal"
                                  placeholder="Prayer text..."
                                />
                              </div>
                            </div>

                            {/* Action Buttons for Archive */}
                            <div className="flex items-center gap-2 self-start shrink-0">
                              {onUnarchiveCard && (
                                <button
                                  type="button"
                                  onClick={() => onUnarchiveCard(subject.name, card)}
                                  title="Restore card back to active requests"
                                  className="px-2.5 py-1 text-xs rounded-lg bg-neutral-800 hover:bg-neutral-700 hover:text-amber-300 text-neutral-200 flex items-center gap-1.5 transition-all border border-neutral-700/60 cursor-pointer"
                                >
                                  <RotateCcw className="w-3.5 h-3.5 text-neutral-400 group-hover:text-amber-300" />
                                  <span>Restore</span>
                                </button>
                              )}

                              {onDeleteCard && (
                                confirmDeleteCardId === cardKey ? (
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onDeleteCard(subject.name, card);
                                        setConfirmDeleteCardId(null);
                                      }}
                                      title="Confirm permanently deleting this card"
                                      className="px-2.5 py-1 text-xs rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-medium flex items-center gap-1 shadow-sm transition-all cursor-pointer"
                                    >
                                      <Trash2 className="w-3 h-3" />
                                      <span>Confirm Delete</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setConfirmDeleteCardId(null)}
                                      className="px-2 py-1 text-xs rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-400 hover:text-neutral-200 transition-colors cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteCardId(cardKey)}
                                    title="Permanently delete this card altogether"
                                    className="px-2.5 py-1 text-xs rounded-lg bg-neutral-800 hover:bg-rose-950/40 hover:text-rose-400 hover:border-rose-800/60 text-neutral-400 flex items-center gap-1.5 transition-all border border-neutral-700/60 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5 text-neutral-400 hover:text-rose-400" />
                                    <span>Delete</span>
                                  </button>
                                )
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })
                  )
                ) : (
                  // Active category: grouped by card stacks / threads
                  (() => {
                    const groups = groupCards(subject.cards);
                    const groupEntries = Object.entries(groups).filter(([_, stack]) => stack.some(c => !c.archived));

                    if (groupEntries.length === 0) {
                      return <p className="text-xs text-neutral-500 italic py-2">No active cards in this subject.</p>;
                    }

                    return groupEntries.map(([groupId, cardStack]) => {
                      const rootCard = cardStack[0];
                      const updates = cardStack.length > 1 ? cardStack.slice(1).filter(c => !c.archived) : [];
                      const hasUpdates = updates.length > 0;
                      const isThreadExpanded = !!expandedThreads[groupId];
                      const isAddingSub = addingSubCardId === groupId;
                      const latestActiveUpdate = hasUpdates ? updates[updates.length - 1] : null;

                      return (
                        <div
                          key={groupId}
                          className={`border rounded-xl overflow-hidden transition-all duration-200 ${
                            isThreadExpanded 
                              ? 'border-neutral-700 bg-neutral-900 shadow-md' 
                              : 'border-neutral-800 bg-neutral-900/60 hover:border-neutral-700/80 hover:bg-neutral-900/90'
                          }`}
                        >
                          {/* Card Header on Top */}
                          <div
                            onClick={hasUpdates ? () => toggleThread(groupId) : undefined}
                            className={`p-3.5 sm:p-4 select-none flex items-start justify-between gap-3 transition-colors ${
                              hasUpdates ? 'cursor-pointer hover:bg-neutral-800/40' : 'cursor-default'
                            }`}
                          >
                            <div className="flex items-start gap-2.5 flex-1 min-w-0">
                              {/* Chevron only shown if this topic has updates */}
                              {hasUpdates && (
                                <div className="p-1 rounded-lg bg-neutral-800 text-neutral-400 mt-0.5 shrink-0">
                                  {isThreadExpanded ? (
                                    <ChevronDown className="w-3.5 h-3.5 text-neutral-200" />
                                  ) : (
                                    <ChevronRight className="w-3.5 h-3.5 text-neutral-400" />
                                  )}
                                </div>
                              )}

                              {/* Root Card Content with Click-to-Edit */}
                              <div className="space-y-1 flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <InlineEditableText
                                    value={rootCard.text}
                                    singleLine={false}
                                    onSave={(newVal) => onEditCardText?.(subject.name, rootCard, newVal)}
                                    isMarkdown={rootCard.isMarkdown}
                                    className="text-sm font-bold text-neutral-100 tracking-tight"
                                    placeholder="Prayer request name..."
                                  />

                                  {hasUpdates && (
                                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-400 border border-neutral-700/50 flex items-center gap-1">
                                      <Layers className="w-3 h-3 text-neutral-500" />
                                      {updates.length} {updates.length === 1 ? 'sub-prayer' : 'sub-prayers'}
                                    </span>
                                  )}

                                  {!hasUpdates && rootCard.archived && (
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-400">
                                      Archived
                                    </span>
                                  )}
                                </div>

                                {/* When collapsed and updates exist, show preview of latest update */}
                                {!isThreadExpanded && latestActiveUpdate && (
                                  <p className="text-xs text-neutral-400 truncate flex items-center gap-1.5 pt-0.5">
                                    <span className="text-[10px] font-semibold text-amber-400/90 uppercase tracking-wider shrink-0">
                                      Latest:
                                    </span>
                                    <span className="text-neutral-300 truncate">{latestActiveUpdate.text}</span>
                                  </p>
                                )}
                              </div>
                            </div>

                            {/* Action Buttons: Add Sub-prayer & Archive */}
                            <div className="flex items-center gap-1.5 shrink-0" onClick={e => e.stopPropagation()}>
                              {onAddCardUpdate && (
                                <button
                                  type="button"
                                  onClick={() => handleStartAddSubCard(groupId)}
                                  title="Add sub-prayer to this card"
                                  className={`px-2.5 py-1 text-xs rounded-lg border transition-all flex items-center gap-1 cursor-pointer ${
                                    isAddingSub
                                      ? 'bg-amber-950/60 text-amber-300 border-amber-600/50 shadow-sm'
                                      : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-amber-300 border-neutral-700/60'
                                  }`}
                                >
                                  <Plus className="w-3.5 h-3.5 text-amber-400" />
                                  <span>Sub-prayer</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => onArchiveCard(subject.name, rootCard, hasUpdates)}
                                title={hasUpdates ? "Archive entire card and all sub-prayers" : "Archive prayer request"}
                                className="px-2.5 py-1 text-xs rounded-lg bg-neutral-800 hover:bg-neutral-700 hover:text-neutral-200 border border-neutral-700/60 text-neutral-400 flex items-center gap-1 transition-all cursor-pointer"
                              >
                                <Archive className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">Archive</span>
                              </button>
                            </div>
                          </div>

                          {/* Inline Sub-Prayer Input Form (shown when adding sub-prayer) */}
                          {isAddingSub && onAddCardUpdate && (
                            <div className="p-3.5 sm:p-4 pt-0 border-t border-neutral-800/80 bg-neutral-950/60 animate-fadeIn" onClick={e => e.stopPropagation()}>
                              <div className="space-y-2.5 pt-2">
                                <input
                                  type="text"
                                  placeholder={`Add sub-prayer for "${rootCard.text}"...`}
                                  value={subCardInput[groupId] || ''}
                                  onChange={e => setSubCardInput({ ...subCardInput, [groupId]: e.target.value })}
                                  onKeyDown={e => {
                                    if (e.key === 'Enter' && subCardInput[groupId]?.trim()) {
                                      handleConfirmAddSubCard(subject.name, rootCard, groupId);
                                    } else if (e.key === 'Escape') {
                                      handleCancelAddSubCard(groupId);
                                    }
                                  }}
                                  autoFocus
                                  className="w-full px-3 py-2 bg-neutral-900 border border-neutral-700 rounded-xl text-xs sm:text-sm text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500 font-serif leading-relaxed shadow-inner"
                                />
                                <div className="flex items-center justify-between">
                                  <span className="text-[10px] text-neutral-500 font-mono">
                                    Enter to add • Esc to cancel
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => handleCancelAddSubCard(groupId)}
                                      className="px-2.5 py-1 text-xs rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
                                    >
                                      Cancel
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleConfirmAddSubCard(subject.name, rootCard, groupId)}
                                      disabled={!subCardInput[groupId]?.trim()}
                                      className="px-3 py-1 text-xs rounded-lg bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-neutral-950 font-semibold shadow-sm transition-colors flex items-center gap-1 cursor-pointer"
                                    >
                                      <Plus className="w-3.5 h-3.5" />
                                      <span>Add Sub-prayer</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            </div>
                          )}

                          {/* Thread Sub-Prayers Details (expanded view) */}
                          {isThreadExpanded && hasUpdates && (
                            <div className="p-4 pt-2 border-t border-neutral-800/80 bg-neutral-950/70 space-y-3 animate-fadeIn">
                              <div className="space-y-2.5">
                                {updates.map((updateCard, uIdx) => {
                                  const isArchived = !!updateCard.archived;

                                  return (
                                    <div
                                      key={updateCard.createdDate + uIdx}
                                      className={`p-3.5 rounded-xl border transition-all ${
                                        isArchived
                                          ? 'bg-neutral-950/40 border-neutral-800/60 opacity-60'
                                          : 'bg-neutral-900/60 border-neutral-800 hover:border-neutral-700/80'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between text-[11px] text-neutral-400 mb-2 gap-2 flex-wrap">
                                        <div className="flex items-center gap-2">
                                          <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md bg-neutral-800 text-neutral-300">
                                            Sub-prayer #{uIdx + 1}
                                          </span>
                                          <span>{new Date(updateCard.createdDate).toLocaleDateString()}</span>
                                        </div>

                                        <div className="flex items-center gap-2">
                                          {!isArchived && (
                                            <button
                                              type="button"
                                              onClick={(e) => {
                                                e.stopPropagation();
                                                onArchiveCard(subject.name, updateCard, false);
                                              }}
                                              title="Archive this sub-prayer"
                                              className="px-2.5 py-1 text-xs rounded-lg bg-neutral-800 hover:bg-neutral-700 hover:text-neutral-200 border border-neutral-700/60 text-neutral-400 flex items-center gap-1 transition-all cursor-pointer"
                                            >
                                              <Archive className="w-3.5 h-3.5" />
                                              <span>Archive</span>
                                            </button>
                                          )}
                                        </div>
                                      </div>

                                      {/* Sub-Prayer Text with Click-to-Edit */}
                                      <InlineEditableText
                                        value={updateCard.text}
                                        singleLine={false}
                                        onSave={(newVal) => onEditCardText?.(subject.name, updateCard, newVal)}
                                        isMarkdown={updateCard.isMarkdown}
                                        className={`text-xs sm:text-sm leading-relaxed ${isArchived ? 'text-neutral-400' : 'text-neutral-100 font-medium'}`}
                                        placeholder="Sub-prayer text..."
                                      />
                                    </div>
                                  );
                                })}
                              </div>

                              {/* Add Next Sub-prayer Inline Form */}
                              {onAddCardUpdate && (
                                <div className="pt-2 border-t border-neutral-800/80 flex gap-2" onClick={e => e.stopPropagation()}>
                                  <input
                                    type="text"
                                    placeholder={`Add next sub-prayer for ${rootCard.text}...`}
                                    value={subCardInput[groupId] || ''}
                                    onChange={e => setSubCardInput({ ...subCardInput, [groupId]: e.target.value })}
                                    onKeyDown={e => {
                                      if (e.key === 'Enter' && subCardInput[groupId]?.trim()) {
                                        handleConfirmAddSubCard(subject.name, rootCard, groupId);
                                      }
                                    }}
                                    className="flex-1 px-3 py-1.5 bg-neutral-900 border border-neutral-700 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500 font-serif leading-relaxed shadow-inner"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmAddSubCard(subject.name, rootCard, groupId)}
                                    disabled={!subCardInput[groupId]?.trim()}
                                    className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-neutral-950 rounded-xl text-xs font-semibold shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    <span>Add Sub-prayer</span>
                                  </button>
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    });
                  })()
                )}

                {/* Add new card to subject (hidden in Archive) */}
                {!isArchiveCategory && (
                  <div className="pt-2 flex gap-2">
                    <input
                      type="text"
                      placeholder={`Add prayer request to ${subject.name}...`}
                      value={newCardInput[subject.name] || ''}
                      onChange={e => setNewCardInput({ ...newCardInput, [subject.name]: e.target.value })}
                      onKeyDown={e => {
                        if (e.key === 'Enter' && newCardInput[subject.name]?.trim()) {
                          onAddNewCard(subject.name, newCardInput[subject.name].trim());
                          setNewCardInput({ ...newCardInput, [subject.name]: '' });
                        }
                      }}
                      className="flex-1 px-3.5 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition-colors shadow-inner"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (newCardInput[subject.name]?.trim()) {
                          onAddNewCard(subject.name, newCardInput[subject.name].trim());
                          setNewCardInput({ ...newCardInput, [subject.name]: '' });
                        }
                      }}
                      disabled={!newCardInput[subject.name]?.trim()}
                      className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-200 rounded-xl text-xs font-medium flex items-center gap-1.5 transition-all shadow-sm active:scale-95 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add</span>
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })}

      {/* Add New Topic to Category (hidden in Archive) */}
      {!isArchiveCategory && onAddNewTopic && (
        <div className="p-4 rounded-2xl border border-dashed border-neutral-800 bg-neutral-900/40 hover:border-neutral-700 transition-all">
          <h4 className="text-xs font-semibold text-neutral-300 mb-2 flex items-center gap-1.5">
            <Plus className="w-4 h-4 text-amber-400" />
            Add New Topic to {category.name}
          </h4>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              placeholder={`Topic name for ${category.name} (e.g. "Work", "Community", "Faithfulness")...`}
              value={newTopicName}
              onChange={e => setNewTopicName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && newTopicName.trim()) {
                  onAddNewTopic(newTopicName.trim());
                  setExpandedSubjects(prev => ({ ...prev, [newTopicName.trim()]: true }));
                  setNewTopicName('');
                }
              }}
              className="flex-1 px-3.5 py-2 bg-neutral-900 border border-neutral-800 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition-colors shadow-inner"
            />
            <button
              type="button"
              onClick={() => {
                if (newTopicName.trim()) {
                  onAddNewTopic(newTopicName.trim());
                  setExpandedSubjects(prev => ({ ...prev, [newTopicName.trim()]: true }));
                  setNewTopicName('');
                }
              }}
              disabled={!newTopicName.trim()}
              className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 disabled:opacity-40 text-neutral-200 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 transition-all shadow-sm active:scale-95 shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-amber-400" />
              <span>Add Topic</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
