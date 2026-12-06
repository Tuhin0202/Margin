import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CalendarDays,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AttendanceStatus,
  IsoWeekday,
  LocalRecurringSlot,
  LocalSemester,
  LocalSubject,
} from '../../domain/types';
import {
  getIsoWeekday,
  getLocalDateInTimezone,
} from '../../domain/semester/lifecycle';
import {
  addRecurringSlot,
  reorderWeekdaySlots,
  safeDeleteRecurringSlot,
  type SlotStartFrom,
} from '../../data/local/repositories/timetableRepo';
import { addExtraOccurrenceToday } from '../../data/local/repositories/occurrenceRepo';
import { AddExtraClassDrawer } from '../../components/attendance/AddExtraClassDrawer';
import { Modal } from '../../components/ui/Modal';
import SmoothTab, { SwipeTabItem } from '../../components/ui/SmoothTab';
import { SmoothDrawer } from '../../components/ui/SmoothDrawer';
import { EmptyState } from '../../components/ui/EmptyState';
import ParticleButton, {
  useParticleAction,
} from '../../components/ui/ParticleButton';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../../components/ui/select';

interface TimetableViewProps {
  semester: LocalSemester;
  subjects: LocalSubject[];
  slots: LocalRecurringSlot[];
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

const WEEKDAYS: { id: IsoWeekday; short: string; full: string }[] = [
  { id: 1, short: 'Mon', full: 'Monday' },
  { id: 2, short: 'Tue', full: 'Tuesday' },
  { id: 3, short: 'Wed', full: 'Wednesday' },
  { id: 4, short: 'Thu', full: 'Thursday' },
  { id: 5, short: 'Fri', full: 'Friday' },
  { id: 6, short: 'Sat', full: 'Saturday' },
  { id: 7, short: 'Sun', full: 'Sunday' },
];

export default function TimetableView({
  semester,
  subjects,
  slots,
  onError,
  onNotice,
}: TimetableViewProps) {
  const todayLocal = getLocalDateInTimezone(semester.timezone);
  const todayWeekday = getIsoWeekday(todayLocal);
  const [selectedWeekday, setSelectedWeekday] = useState<IsoWeekday>(todayWeekday);
  const [slotWeekday, setSlotWeekday] = useState<IsoWeekday>(todayWeekday);
  const [isAddSlotOpen, setIsAddSlotOpen] = useState(false);
  const [slotSubjectId, setSlotSubjectId] = useState<string>('');
  const [slotStartFrom, setSlotStartFrom] = useState<SlotStartFrom>('today');
  const [slotRoomOverride, setSlotRoomOverride] = useState('');
  const [slotTeacherOverride, setSlotTeacherOverride] = useState('');
  const [showSlotDetails, setShowSlotDetails] = useState(false);

  const [safeDeleteTarget, setSafeDeleteTarget] =
    useState<LocalRecurringSlot | null>(null);

  const [isExtraOpen, setIsExtraOpen] = useState(false);
  const [extraSubjectId, setExtraSubjectId] = useState('');
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>('Pending');
  const [showExtraDetails, setShowExtraDetails] = useState(false);
  const addSlotAction = useParticleAction();
  const extraAction = useParticleAction();

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const slotsByWeekday = useMemo(() => {
    const grouped = new Map<IsoWeekday, LocalRecurringSlot[]>();
    for (const day of WEEKDAYS) {
      grouped.set(day.id, []);
    }
    for (const slot of slots) {
      grouped.get(slot.weekday)?.push(slot);
    }
    for (const daySlots of grouped.values()) {
      daySlots.sort((a, b) => a.orderIndex - b.orderIndex);
    }
    return grouped;
  }, [slots]);

  const handleOpenAddSlot = () => {
    addSlotAction.reset();
    setSlotWeekday(selectedWeekday);
    setSlotSubjectId(subjects[0]?.id ?? '');
    setSlotStartFrom('today');
    setSlotRoomOverride('');
    setSlotTeacherOverride('');
    setShowSlotDetails(false);
    setIsAddSlotOpen(true);
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedSubjectId = slotSubjectId || subjects[0]?.id || '';
    if (!resolvedSubjectId) return;
    await addSlotAction.run(async () => {
      const res = await addRecurringSlot({
        semesterId: semester.id,
        subjectId: resolvedSubjectId,
        weekday: slotWeekday,
        startFrom: slotStartFrom,
        roomOverride: slotRoomOverride || null,
        teacherOverride: slotTeacherOverride || null,
      });
      if (!res.ok) {
        onError(res.message);
        return false;
      }
      setSelectedWeekday(slotWeekday);
      const subName = subjectMap.get(resolvedSubjectId)?.name ?? 'Subject';
      const dayName = WEEKDAYS.find((w) => w.id === slotWeekday)?.full ?? '';
      if (res.data.generatedCount === 0) {
        onNotice(`Added "${subName}" to ${dayName} (no dates in semester range)`);
      } else {
        onNotice(`Added "${subName}" to ${dayName}`);
      }
      setTimeout(() => setIsAddSlotOpen(false), 360);
      return true;
    });
  };

  const handleMove = async (
    weekday: IsoWeekday,
    daySlots: LocalRecurringSlot[],
    index: number,
    direction: -1 | 1
  ) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= daySlots.length) return;
    const reordered = [...daySlots];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    const res = await reorderWeekdaySlots(
      semester.id,
      weekday,
      reordered.map((s) => s.id)
    );
    if (!res.ok) {
      onError(res.message);
      return;
    }
    onNotice('Timetable order updated');
  };

  const handleConfirmSafeDelete = async () => {
    if (!safeDeleteTarget) return;
    const res = await safeDeleteRecurringSlot(safeDeleteTarget.id);
    if (!res.ok) {
      onError(res.message);
      throw new Error(res.message);
    }
    onNotice('Timetable slot deleted');
    setTimeout(() => setSafeDeleteTarget(null), 360);
  };

  const handleAddExtra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraSubjectId) return;
    await extraAction.run(async () => {
      const res = await addExtraOccurrenceToday({
        semesterId: semester.id,
        subjectId: extraSubjectId,
        classDate: todayLocal,
        initialStatus: extraStatus,
      });
      if (!res.ok) {
        onError(res.message);
        return false;
      }
      onNotice(`Added extra class (${todayLocal})`);
      setTimeout(() => setIsExtraOpen(false), 360);
      return true;
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1 pb-1">
        <div>
          <span className="text-xs font-mono text-text-secondary">
            Ordered weekly list (no clock times or timeline)
          </span>
          <h1 className="font-page-title text-[3rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary mt-1">
            Timetable
          </h1>
        </div>

        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={() => {
              extraAction.reset();
              setExtraSubjectId(subjects[0]?.id ?? '');
              setExtraStatus('Pending');
              setShowExtraDetails(false);
              setIsExtraOpen(true);
            }}
            className="flex items-center gap-1 px-4 py-2.5 rounded-full bg-bg-secondary-surface border border-border-default hover:border-border-heavy text-xs font-semibold text-text-primary disabled:opacity-40 cursor-pointer"
          >
            <Sparkles size={14} />
            Add Extra Class (Today)
          </button>
          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={handleOpenAddSlot}
            className="flex items-center gap-1 px-5 py-2.5 rounded-full bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] font-semibold text-xs uppercase tracking-wider hover:opacity-90 disabled:opacity-40 cursor-pointer"
          >
            <Plus size={15} />
            Add Slot
          </button>
        </div>
      </div>

      {/* Unboxed Timetable Content directly on canvas */}
      <div className="flex flex-col gap-3">
        {subjects.length === 0 && (
          <p className="text-xs text-text-secondary px-1">
            Add at least one subject in <strong>Subjects</strong> before building
            your weekly timetable.
          </p>
        )}

        {/* Weekday Swipe Tabs & Ordered Slot Panels (no outer card wrapper) */}
        <SmoothTab
          items={WEEKDAYS.map((day): SwipeTabItem => {
            const daySlots = slotsByWeekday.get(day.id) ?? [];
            return {
              id: String(day.id),
              title: `${day.short} ${daySlots.length}`,
              content: (
                <div className="flex flex-col gap-2">
                  {daySlots.length === 0 ? (
                    <EmptyState
                      surface="card"
                      compact
                      icon={<CalendarDays size={15} />}
                      title={`No recurring classes scheduled on ${day.full}.`}
                      description={
                        subjects.length === 0
                          ? 'Add at least one subject in Subjects first.'
                          : `Add a weekly slot for ${day.full} to generate recurring classes.`
                      }
                      primaryAction={
                        subjects.length > 0
                          ? {
                            label: `Schedule ${day.full}`,
                            icon: <Plus size={14} />,
                            onClick: handleOpenAddSlot,
                          }
                          : undefined
                      }
                    />
                  ) : (
                    daySlots.map((slot, index) => {
                      const sub = subjectMap.get(slot.subjectId);
                      const room = slot.roomOverride || sub?.room;
                      const teacher = slot.teacherOverride || sub?.teacher;
                      return (
                        <div
                          key={slot.id}
                          className="bg-bg-secondary-surface border border-border-default rounded-xl p-3.5 md:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-8 h-8 rounded-lg bg-bg-secondary border border-border-default flex items-center justify-center font-mono text-xs font-bold text-text-primary shrink-0">
                              #{index + 1}
                            </span>
                            <div className="min-w-0">
                              <div className="font-sans font-bold text-base text-text-primary truncate">
                                {sub?.name ?? 'Unknown Subject'}
                              </div>
                              <div className="text-xs font-mono text-text-secondary truncate mt-0.5">
                                {[sub?.code, room, teacher].filter(Boolean).join(' • ') ||
                                  'Recurring slot'}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              disabled={index === 0}
                              onClick={() => handleMove(day.id, daySlots, index, -1)}
                              aria-label={`Move ${sub?.name ?? 'slot'} up`}
                              title="Move up"
                              className="p-2 rounded-full text-text-primary hover:bg-bg-secondary disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                            >
                              <ArrowUp size={15} />
                            </button>
                            <button
                              type="button"
                              disabled={index === daySlots.length - 1}
                              onClick={() => handleMove(day.id, daySlots, index, 1)}
                              aria-label={`Move ${sub?.name ?? 'slot'} down`}
                              title="Move down"
                              className="p-2 rounded-full text-text-primary hover:bg-bg-secondary disabled:opacity-25 disabled:pointer-events-none transition-colors cursor-pointer"
                            >
                              <ArrowDown size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => setSafeDeleteTarget(slot)}
                              aria-label={`Safe delete ${sub?.name ?? 'slot'}`}
                              title="Safe Delete"
                              className="p-2 rounded-full text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-400 dark:hover:bg-red-950/50 dark:hover:text-red-300 transition-colors cursor-pointer"
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </div>
                      );
                    })
                  )}
                </div>
              ),
            };
          })}
          value={String(selectedWeekday)}
          onChange={(id) => setSelectedWeekday(Number(id) as IsoWeekday)}
          label="Weekdays"
          panelClassName="border-0 bg-transparent rounded-none"
          panelItemClassName="min-h-[180px] p-0"
          activeColor="bg-[#111315] dark:bg-[#F3F4F6]"
          activeTextColor="text-white dark:text-[#111315]"
        />
      </div>

      {/* Add Recurring Slot (Smooth Drawer on mobile, Modal on desktop) */}
      <SmoothDrawer
        open={isAddSlotOpen}
        onOpenChange={setIsAddSlotOpen}
        expanded={showSlotDetails}
        onExpandedChange={setShowSlotDetails}
        title={`Add Recurring Slot (${WEEKDAYS.find((w) => w.id === slotWeekday)?.full})`}
        description="Choose day, subject, and start date for recurring classes."
        detailsLabel="Optional details (Room & Teacher Override)"
        hideDetailsLabel="Hide details"
        wrapInForm
        onSubmit={handleAddSlot}
        rightSummary={
          <div className="text-right">
            <p className="text-[11px] font-mono uppercase tracking-wider text-text-tertiary">
              Day
            </p>
            <p className="mt-0.5 font-display text-base leading-6 text-text-primary">
              {WEEKDAYS.find((w) => w.id === slotWeekday)?.short}
            </p>
          </div>
        }
        headerFooter={
          <div className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-mono uppercase text-text-secondary">
                Day of Week
              </span>
              <div className="grid grid-cols-7 gap-1">
                {WEEKDAYS.map((day) => {
                  const isActiveDay = slotWeekday === day.id;
                  return (
                    <button
                      key={day.id}
                      type="button"
                      onClick={() => setSlotWeekday(day.id)}
                      aria-pressed={isActiveDay}
                      className={`py-1.5 rounded-lg border text-[11px] font-mono font-semibold transition-colors cursor-pointer ${isActiveDay
                        ? 'bg-[#111315] text-white border-[#111315] dark:bg-[#F3F4F6] dark:text-[#111315] dark:border-[#F3F4F6]'
                        : 'bg-bg-secondary text-text-secondary border-border-default hover:text-text-primary'
                        }`}
                    >
                      {day.short}
                    </button>
                  );
                })}
              </div>
            </div>
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="tt-slot-subject"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Subject *
              </label>
              <Select
                required
                value={slotSubjectId}
                onValueChange={setSlotSubjectId}
                items={subjects.map((sub) => ({
                  label: sub.code ? `${sub.name} (${sub.code})` : sub.name,
                  value: sub.id,
                }))}
              >
                <SelectTrigger id="tt-slot-subject">
                  <SelectValue placeholder="Select a subject" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectLabel>Subjects</SelectLabel>
                    {subjects.map((sub) => (
                      <SelectItem key={sub.id} value={sub.id}>
                        {sub.name} {sub.code ? `(${sub.code})` : ''}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-[11px] font-mono uppercase text-text-secondary">
                Start Schedule From
              </span>
              <div
                role="radiogroup"
                aria-label="Start Schedule From"
                className="grid grid-cols-1 sm:grid-cols-2 gap-2"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={slotStartFrom === 'today'}
                  onClick={() => setSlotStartFrom('today')}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${slotStartFrom === 'today'
                    ? 'bg-[#111315] text-white border-[#111315] dark:bg-[#F3F4F6] dark:text-[#111315] dark:border-[#F3F4F6]'
                    : 'bg-bg-secondary text-text-primary border-border-default hover:border-border-heavy'
                    }`}
                >
                  <div className="font-sans font-semibold text-xs">
                    Start Today ({todayLocal})
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${slotStartFrom === 'today' ? 'text-zinc-300 dark:text-zinc-600' : 'text-text-secondary'
                      }`}
                  >
                    Today through semester end
                  </div>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={slotStartFrom === 'semester_start'}
                  onClick={() => setSlotStartFrom('semester_start')}
                  className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${slotStartFrom === 'semester_start'
                    ? 'bg-[#111315] text-white border-[#111315] dark:bg-[#F3F4F6] dark:text-[#111315] dark:border-[#F3F4F6]'
                    : 'bg-bg-secondary text-text-primary border-border-default hover:border-border-heavy'
                    }`}
                >
                  <div className="font-sans font-semibold text-xs">
                    From Semester Start ({semester.startDate})
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 ${slotStartFrom === 'semester_start'
                      ? 'text-zinc-300 dark:text-zinc-600'
                      : 'text-text-secondary'
                      }`}
                  >
                    Includes earlier dates as Pending
                  </div>
                </button>
              </div>
            </div>
          </div>
        }
        actions={
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setIsAddSlotOpen(false)}
              className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-text-secondary cursor-pointer"
            >
              Cancel
            </button>
            <ParticleButton
              type="submit"
              status={addSlotAction.status}
              pendingLabel="Adding"
              successLabel="Added"
              errorLabel="Try again"
              className="flex-1 py-2.5 uppercase tracking-wider"
            >
              Add to Timetable
            </ParticleButton>
          </div>
        }
        detailsContent={
          <div className="grid grid-cols-2 gap-2 p-3.5 rounded-xl bg-bg-secondary border border-border-default">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="tt-room-override"
                className="text-[10px] font-mono uppercase text-text-secondary"
              >
                Room Override
              </label>
              <input
                id="tt-room-override"
                type="text"
                value={slotRoomOverride}
                onChange={(e) => setSlotRoomOverride(e.target.value)}
                placeholder="Optional"
                className="bg-bg-secondary-surface border border-border-default rounded-lg px-3 py-2 text-xs text-text-primary"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="tt-teacher-override"
                className="text-[10px] font-mono uppercase text-text-secondary"
              >
                Teacher Override
              </label>
              <input
                id="tt-teacher-override"
                type="text"
                value={slotTeacherOverride}
                onChange={(e) => setSlotTeacherOverride(e.target.value)}
                placeholder="Optional"
                className="bg-bg-secondary-surface border border-border-default rounded-lg px-3 py-2 text-xs text-text-primary"
              />
            </div>
          </div>
        }
      />

      {/* Safe Delete Confirmation Modal */}
      < Modal
        open={safeDeleteTarget !== null
        }
        onClose={() => setSafeDeleteTarget(null)}
        title="Safe Delete Recurring Slot"
        subtitle="Preserves attendance history and subject counts."
      >
        {safeDeleteTarget && (
          <div className="flex flex-col gap-4">
            <div className="bg-amber-50 border border-amber-200 rounded p-3.5 flex items-start gap-2.5 text-xs text-amber-900 dark:bg-amber-950/50 dark:border-amber-500/35 dark:text-amber-200 leading-relaxed">
              <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
              <div>
                <strong>Safe Delete</strong> removes{' '}
                <strong>
                  {subjectMap.get(safeDeleteTarget.subjectId)?.name ?? 'this slot'}
                </strong>{' '}
                from your active timetable and hides all unmarked and future classes
                from Dashboard and Calendar. Dates up to today with recorded
                attendance stay preserved with the <code>Deleted</code> tag, keeping
                your counts intact.
              </div>
            </div>
            <div className="flex gap-1">
              <button
                type="button"
                onClick={() => setSafeDeleteTarget(null)}
                className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-text-secondary cursor-pointer"
              >
                Cancel
              </button>
              <ParticleButton
                variant="danger"
                onClick={handleConfirmSafeDelete}
                pendingLabel="Deleting"
                successLabel="Deleted"
                errorLabel="Try again"
                className="flex-1 py-2.5 uppercase tracking-wider"
              >
                Confirm Safe Delete
              </ParticleButton>
            </div>
          </div>
        )}
      </Modal >

      {/* Add Extra Class (Smooth Drawer on mobile, Modal on desktop) */}
      <AddExtraClassDrawer
        open={isExtraOpen}
        onOpenChange={setIsExtraOpen}
        expanded={showExtraDetails}
        onExpandedChange={setShowExtraDetails}
        todayLocal={todayLocal}
        timezone={semester.timezone}
        subjects={subjects}
        subjectId={extraSubjectId}
        onSubjectIdChange={setExtraSubjectId}
        status={extraStatus}
        onStatusChange={setExtraStatus}
        actionStatus={extraAction.status}
        onSubmit={handleAddExtra}
        idPrefix="tt"
      />
    </div >
  );
}
