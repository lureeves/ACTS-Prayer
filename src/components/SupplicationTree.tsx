import React, { useState } from 'react';
import { 
  ChevronRight, 
  ChevronDown, 
  Layers, 
  Archive, 
  Plus, 
  Calendar, 
  Settings2, 
  RotateCcw, 
  ArrowUp, 
  ArrowDown, 
  Sparkles,
  Check,
  X
} from 'lucide-react';
import { PrayerSubject, PrayerCard, ScheduleCadenceType, EveryNWeeksSchedule, TopicPriority } from '../types/prayer';
import { InlineEditableText } from './InlineEditableText';
import { TopicScheduleModal } from './TopicScheduleModal';
import { formatSubjectSchedule, getSubjectPriority } from '../services/scheduler';

interface SupplicationTreeProps {
  subjects: PrayerSubject[];
  onArchiveCard: (subjectName: string, card: PrayerCard, isEntireThread?: boolean) => void;
  onArchiveTopic?: (subjectName: string) => void;
  onUnarchiveCard?: (subjectName: string, card: PrayerCard) => void;
  onAddCardUpdate: (subjectName: string, parentCard: PrayerCard, newText: string) => void;
  onEditCardText?: (subjectName: string, card: PrayerCard, newText: string) => void;
  onRenameTopic?: (oldName: string, newName: string) => void;
  onAddNewCard: (subjectName: string, text: string) => void;
  onAddNewTopic?: (topicName: string) => void;
  onUpdateSchedule?: (
    subjectName: string,
    schedule: {
      schedulingMode: number;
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
  ) => void;
}

export const SupplicationTree: React.FC<SupplicationTreeProps> = ({
  subjects,
  onArchiveCard,
  onArchiveTopic,
  onUnarchiveCard,
  onAddCardUpdate,
  onEditCardText,
  onRenameTopic,
  onAddNewCard,
  onAddNewTopic,
  onUpdateSchedule
}) => {
  const [expandedSubjects, setExpandedSubjects] = useState<Record<string, boolean>>({});
  const [expandedThreads, setExpandedThreads] = useState<Record<string, boolean>>({});
  const [newCardInput, setNewCardInput] = useState<Record<string, string>>({});
  const [updateInput, setUpdateInput] = useState<{ [key: string]: string }>({});
  const [addingSubPrayerId, setAddingSubPrayerId] = useState<string | null>(null);
  const [schedulingSubject, setSchedulingSubject] = useState<PrayerSubject | null>(null);
  const [newTopicName, setNewTopicName] = useState<string>('');

  const toggleSubject = (name: string) => {
    setExpandedSubjects(prev => ({
      ...prev,
      [name]: !prev[name]
    }));
  };

  const toggleThread = (groupId: string) => {
    setExpandedThreads(prev => ({
      ...prev,
      [groupId]: !prev[groupId]
    }));
  };

  const handleStartAddSubPrayer = (groupId: string) => {
    setExpandedThreads(prev => ({ ...prev, [groupId]: true }));
    setAddingSubPrayerId(prev => (prev === groupId ? null : groupId));
  };

  const handleConfirmAddSubPrayer = (subjectName: string, parentCard: PrayerCard, groupId: string) => {
    const text = (updateInput[groupId] || '').trim();
    if (!text) return;
    onAddCardUpdate(subjectName, parentCard, text);
    setUpdateInput(prev => ({ ...prev, [groupId]: '' }));
    setAddingSubPrayerId(null);
    setExpandedThreads(prev => ({ ...prev, [groupId]: true }));
  };

  const handleCancelAddSubPrayer = (groupId: string) => {
    setAddingSubPrayerId(null);
    setUpdateInput(prev => ({ ...prev, [groupId]: '' }));
  };

  // Group cards within a subject by stackGroup or threadId, or treat standalone cards as individual stacks
  const groupCards = (cards: PrayerCard[]) => {
    const groups: { [key: string]: PrayerCard[] } = {};

    cards.forEach((card, idx) => {
      const key = card.stackGroup || card.threadId || `card-${card.createdDate}-${idx}`;
      if (!groups[key]) groups[key] = [];
      groups[key].push(card);
    });

    // Sort cards inside groups: parent container (archived: true) first, then chronologically by createdDate
    Object.keys(groups).forEach(key => {
      groups[key].sort((a, b) => {
        if (a.archived && !b.archived) return -1;
        if (!a.archived && b.archived) return 1;
        return new Date(a.createdDate).getTime() - new Date(b.createdDate).getTime();
      });
    });

    return groups;
  };

  return (
    <div className="space-y-4">
      {subjects.map(subject => {
        const isExpanded = !!expandedSubjects[subject.name];
        const groups = groupCards(subject.cards);
        const activeCardsCount = subject.cards.filter(c => !c.archived).length;

        return (
          <div
            key={subject.name}
            className="border border-neutral-800 bg-neutral-900/60 rounded-2xl overflow-hidden transition-all duration-200 hover:border-neutral-700/80"
          >
            {/* Subject Header */}
            <div
              onClick={() => toggleSubject(subject.name)}
              className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 p-3.5 sm:p-4 cursor-pointer hover:bg-neutral-800/40 select-none transition-colors"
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

                    {(() => {
                      const priority = getSubjectPriority(subject);
                      if (priority === 'high') {
                        return (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/30 flex items-center gap-1 font-semibold whitespace-nowrap">
                            <ArrowUp className="w-2.5 h-2.5" /> High
                          </span>
                        );
                      }
                      if (priority === 'low') {
                        return (
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-500/20 text-slate-300 border border-slate-500/30 flex items-center gap-1 whitespace-nowrap">
                            <ArrowDown className="w-2.5 h-2.5" /> Low
                          </span>
                        );
                      }
                      return null;
                    })()}
                  </div>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    {activeCardsCount} {activeCardsCount === 1 ? 'active request' : 'active requests'}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap pl-10 sm:pl-0">
                {/* Schedule Cadence Badge & Configuration Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSchedulingSubject(subject);
                  }}
                  className={`text-[10px] font-mono px-2.5 py-1 rounded-full border transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    subject.schedulingMode === 1
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30 hover:bg-amber-500/25 shadow-sm'
                      : 'bg-neutral-800 text-neutral-400 border-neutral-700/60 hover:text-neutral-200 hover:border-neutral-600'
                  }`}
                  title="Configure topic frequency & schedule"
                >
                  <Calendar className="w-3 h-3 shrink-0" />
                  <span>{formatSubjectSchedule(subject)}</span>
                  <Settings2 className="w-2.5 h-2.5 opacity-60 shrink-0" />
                </button>

                {onArchiveTopic && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onArchiveTopic(subject.name);
                    }}
                    className="text-[10px] font-mono px-2 py-1 rounded-full border border-neutral-700/60 bg-neutral-800 hover:bg-neutral-700 hover:text-amber-300 text-neutral-400 transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap"
                    title={`Archive topic "${subject.name}" and all its requests`}
                  >
                    <Archive className="w-3 h-3 shrink-0" />
                    <span className="hidden sm:inline">Archive Topic</span>
                  </button>
                )}

                <span className="text-xs px-2.5 py-1 rounded-full bg-neutral-800 text-neutral-300 font-mono whitespace-nowrap">
                  {subject.cards.length} {subject.cards.length === 1 ? 'card' : 'cards'}
                </span>
              </div>
            </div>

            {/* Subject Content */}
            {isExpanded && (
              <div className="p-4 pt-1 border-t border-neutral-800/80 bg-neutral-950/40 space-y-3">
                {Object.keys(groups).length === 0 ? (
                  <p className="text-xs text-neutral-500 italic py-2">No active requests in this topic.</p>
                ) : (
                  Object.entries(groups).map(([groupId, cardStack]) => {
                    const rootCard = cardStack[0];
                    const updates = cardStack.length > 1 ? cardStack.slice(1).filter(c => !c.archived) : [];
                    const isThreadExpanded = !!expandedThreads[groupId];
                    const hasUpdates = updates.length > 0;
                    const latestActiveUpdate = hasUpdates ? updates[updates.length - 1] : null;
                    const isAddingSubPrayer = addingSubPrayerId === groupId;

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
                            hasUpdates
                              ? 'cursor-pointer hover:bg-neutral-800/40' 
                              : 'cursor-default'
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
                            {/* Add Sub-prayer Button */}
                            <button
                              type="button"
                              onClick={() => handleStartAddSubPrayer(groupId)}
                              title="Add sub-prayer to this card"
                              className={`px-2.5 py-1 text-xs rounded-lg border transition-all flex items-center gap-1 cursor-pointer ${
                                isAddingSubPrayer
                                  ? 'bg-amber-950/60 text-amber-300 border-amber-600/50 shadow-sm'
                                  : 'bg-neutral-800 hover:bg-neutral-700 text-neutral-300 hover:text-amber-300 border-neutral-700/60'
                              }`}
                            >
                              <Plus className="w-3.5 h-3.5 text-amber-400" />
                              <span>Sub-prayer</span>
                            </button>

                            {/* Archive Button */}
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
                        {isAddingSubPrayer && (
                          <div className="p-3.5 sm:p-4 pt-0 border-t border-neutral-800/80 bg-neutral-950/60 animate-fadeIn" onClick={e => e.stopPropagation()}>
                            <div className="space-y-2.5 pt-2">
                              <input
                                type="text"
                                placeholder={`Add sub-prayer for "${rootCard.text}"...`}
                                value={updateInput[groupId] || ''}
                                onChange={e => setUpdateInput({ ...updateInput, [groupId]: e.target.value })}
                                onKeyDown={e => {
                                  if (e.key === 'Enter' && updateInput[groupId]?.trim()) {
                                    handleConfirmAddSubPrayer(subject.name, rootCard, groupId);
                                  } else if (e.key === 'Escape') {
                                    handleCancelAddSubPrayer(groupId);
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
                                    onClick={() => handleCancelAddSubPrayer(groupId)}
                                    className="px-2.5 py-1 text-xs rounded-lg text-neutral-400 hover:text-white hover:bg-neutral-800 transition-colors cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleConfirmAddSubPrayer(subject.name, rootCard, groupId)}
                                    disabled={!updateInput[groupId]?.trim()}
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
                                        <span className={`text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-md ${
                                          isArchived
                                            ? 'bg-neutral-800 text-neutral-400'
                                            : 'bg-neutral-800 text-neutral-300'
                                        }`}>
                                          Sub-prayer #{uIdx + 1}
                                        </span>
                                        <span>{new Date(updateCard.createdDate).toLocaleDateString()}</span>
                                        {isArchived && (
                                          <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-neutral-800 text-neutral-400 border border-neutral-700/50">
                                            Archived
                                          </span>
                                        )}
                                      </div>

                                      <div className="flex items-center gap-2">
                                        {/* Dedicated Archive Button for each sub-prayer */}
                                        {!isArchived ? (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onArchiveCard(subject.name, updateCard, false);
                                            }}
                                            title="Archive this sub-prayer (record in Thanksgiving)"
                                            className="px-2.5 py-1 text-xs rounded-lg bg-neutral-800 hover:bg-neutral-700 hover:text-neutral-200 border border-neutral-700/60 text-neutral-400 flex items-center gap-1 transition-all cursor-pointer"
                                          >
                                            <Archive className="w-3.5 h-3.5" />
                                            <span>Archive</span>
                                          </button>
                                        ) : onUnarchiveCard ? (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              onUnarchiveCard(subject.name, updateCard);
                                            }}
                                            title="Restore / Unarchive this sub-prayer"
                                            className="px-2.5 py-1 text-xs rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-300 border border-neutral-700/60 flex items-center gap-1 transition-all cursor-pointer"
                                          >
                                            <RotateCcw className="w-3.5 h-3.5 text-neutral-400" />
                                            <span>Unarchive</span>
                                          </button>
                                        ) : null}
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
                            <div className="pt-2 border-t border-neutral-800/80 flex gap-2" onClick={e => e.stopPropagation()}>
                              <input
                                type="text"
                                placeholder={`Add next sub-prayer for ${rootCard.text}...`}
                                value={updateInput[groupId] || ''}
                                onChange={e => setUpdateInput({ ...updateInput, [groupId]: e.target.value })}
                                onKeyDown={e => {
                                  if (e.key === 'Enter' && updateInput[groupId]?.trim()) {
                                    handleConfirmAddSubPrayer(subject.name, rootCard, groupId);
                                  }
                                }}
                                className="flex-1 px-3 py-1.5 bg-neutral-900 border border-neutral-700 rounded-xl text-xs text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500 font-serif leading-relaxed shadow-inner"
                              />
                              <button
                                type="button"
                                onClick={() => handleConfirmAddSubPrayer(subject.name, rootCard, groupId)}
                                disabled={!updateInput[groupId]?.trim()}
                                className="px-3.5 py-1.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-neutral-950 rounded-xl text-xs font-semibold shadow-sm transition-all flex items-center gap-1 cursor-pointer"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                <span>Add Sub-prayer</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {/* Add New Request to Topic */}
                <div className="pt-2">
                  <div className="flex gap-2">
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
                      className="flex-1 px-3.5 py-2 text-xs font-serif bg-neutral-900 border border-neutral-800 rounded-xl text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition-colors shadow-inner"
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
                </div>
              </div>
            )}
          </div>
        );
      })}

      {/* Add New Topic to Supplication */}
      {onAddNewTopic && (
        <div className="border border-neutral-800/80 bg-neutral-900/40 rounded-2xl p-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <input
              type="text"
              placeholder="Topic name (e.g. Extended Family, Workplace, Neighbors)..."
              value={newTopicName}
              onChange={e => setNewTopicName(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && newTopicName.trim()) {
                  onAddNewTopic(newTopicName.trim());
                  setNewTopicName('');
                }
              }}
              className="flex-1 px-3.5 py-2 text-xs font-sans bg-neutral-900 border border-neutral-800 rounded-xl text-neutral-100 placeholder-neutral-500 focus:outline-none focus:border-amber-500 transition-colors shadow-inner"
            />
            <button
              type="button"
              onClick={() => {
                if (newTopicName.trim()) {
                  onAddNewTopic(newTopicName.trim());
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

      {/* Topic Scheduling & Frequency Modal */}
      {schedulingSubject && onUpdateSchedule && (
        <TopicScheduleModal
          isOpen={!!schedulingSubject}
          subject={schedulingSubject}
          onClose={() => setSchedulingSubject(null)}
          onSaveSchedule={(subjName, sched) => {
            onUpdateSchedule(subjName, sched);
            setSchedulingSubject(null);
          }}
        />
      )}
    </div>
  );
};
