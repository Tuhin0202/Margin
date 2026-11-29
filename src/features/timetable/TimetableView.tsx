import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Info,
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
import { getLocalDateInTimezone } from '../../domain/semester/lifecycle';
import {
  addRecurringSlot,
  reorderWeekdaySlots,
  safeDeleteRecurringSlot,
} from '../../data/local/repositories/timetableRepo';
import { addExtraOccurrenceToday } from '../../data/local/repositories/occurrenceRepo';
import { Modal } from '../../components/ui/Modal';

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
  const [selectedWeekday, setSelectedWeekday] = useState<IsoWeekday>(1);
  const [isAddSlotOpen, setIsAddSlotOpen] = useState(false);
  const [slotSubjectId, setSlotSubjectId] = useState<string>('');
  const [slotRoomOverride, setSlotRoomOverride] = useState('');
  const [slotTeacherOverride, setSlotTeacherOverride] = useState('');

  const [safeDeleteTarget, setSafeDeleteTarget] =
    useState<LocalRecurringSlot | null>(null);

  const [isExtraOpen, setIsExtraOpen] = useState(false);
  const [extraSubjectId, setExtraSubjectId] = useState('');
  const [extraStatus, setExtraStatus] = useState<AttendanceStatus>('Pending');

  const subjectMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s])),
    [subjects]
  );

  const weekdaySlots = useMemo(
    () =>
      slots
        .filter((s) => s.weekday === selectedWeekday)
        .sort((a, b) => a.orderIndex - b.orderIndex),
    [slots, selectedWeekday]
  );

  const todayLocal = getLocalDateInTimezone(semester.timezone);

  const handleOpenAddSlot = () => {
    setSlotSubjectId(subjects[0]?.id ?? '');
    setSlotRoomOverride('');
    setSlotTeacherOverride('');
    setIsAddSlotOpen(true);
  };

  const handleAddSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!slotSubjectId) return;
    const res = await addRecurringSlot({
      semesterId: semester.id,
      subjectId: slotSubjectId,
      weekday: selectedWeekday,
      roomOverride: slotRoomOverride || null,
      teacherOverride: slotTeacherOverride || null,
    });
    if (!res.ok) {
      onError(res.message);
      return;
    }
    const subName = subjectMap.get(slotSubjectId)?.name ?? 'Subject';
    setIsAddSlotOpen(false);
    onNotice(
      `Added "${subName}" to ${WEEKDAYS.find((w) => w.id === selectedWeekday)?.full}. Generated ${res.data.generatedCount} Pending occurrences across the full semester (tagged Added).`
    );
  };

  const handleMove = async (index: number, direction: -1 | 1) => {
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= weekdaySlots.length) return;
    const reordered = [...weekdaySlots];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(targetIdx, 0, moved);

    const res = await reorderWeekdaySlots(
      semester.id,
      selectedWeekday,
      reordered.map((s) => s.id)
    );
    if (!res.ok) {
      onError(res.message);
      return;
    }
    onNotice(
      `Updated order for today & future occurrences (${res.data.updatedOccurrences} updated). Historical dates kept their original order.`
    );
  };

  const handleConfirmSafeDelete = async () => {
    if (!safeDeleteTarget) return;
    const res = await safeDeleteRecurringSlot(safeDeleteTarget.id);
    if (!res.ok) {
      onError(res.message);
      return;
    }
    setSafeDeleteTarget(null);
    onNotice(
      `Safe Delete complete: ${res.data.removedFuture} future class(es) removed, ${res.data.retainedHistory} past/today class(es) preserved and tagged Deleted.`
    );
  };

  const handleAddExtra = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!extraSubjectId) return;
    const res = await addExtraOccurrenceToday({
      semesterId: semester.id,
      subjectId: extraSubjectId,
      classDate: todayLocal,
      initialStatus: extraStatus,
    });
    if (!res.ok) {
      onError(res.message);
      return;
    }
    setIsExtraOpen(false);
    onNotice(
      `Added one-time Extra class for today (${todayLocal}), tagged Extra.`
    );
  };

  return (
    <div className="flex flex-col gap-6 max-w-4xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-sans text-3xl md:text-5xl font-black tracking-tight text-white">
            Timetable
          </h1>
          <p className="text-sm text-zinc-400 font-sans mt-1">
            Ordered list of classes per weekday (no clock times or timeline layout).
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={() => {
              setExtraSubjectId(subjects[0]?.id ?? '');
              setExtraStatus('Pending');
              setIsExtraOpen(true);
            }}
            className="flex items-center gap-2 px-4 py-2.5 rounded-full bg-bg-secondary-surface border border-border-default hover:border-white text-xs font-mono text-white disabled:opacity-40 cursor-pointer"
          >
            <Sparkles size={14} />
            Add Extra Class (Today)
          </button>
          <button
            type="button"
            disabled={subjects.length === 0}
            onClick={handleOpenAddSlot}
            className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 disabled:opacity-40 cursor-pointer"
          >
            <Plus size={15} />
            Add Slot
          </button>
        </div>
      </div>

      {subjects.length === 0 && (
        <div className="bg-bg-secondary-surface border border-border-default rounded-2xl p-6 text-sm text-zinc-400">
          Add at least one subject in the <strong>Subjects</strong> tab before
          building your weekly timetable.
        </div>
      )}

      {/* Weekday Tabs */}
      <div
        className="flex gap-2 overflow-x-auto pb-1"
        role="tablist"
        aria-label="Weekdays"
      >
        {WEEKDAYS.map((day) => {
          const count = slots.filter((s) => s.weekday === day.id).length;
          const active = selectedWeekday === day.id;
          return (
            <button
              key={day.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSelectedWeekday(day.id)}
              className={`px-4 py-2.5 rounded-xl border text-xs font-mono transition-all shrink-0 cursor-pointer flex items-center gap-2 ${
                active
                  ? 'bg-white text-black border-white font-bold'
                  : 'bg-bg-secondary-surface text-zinc-400 border-border-default hover:text-white'
              }`}
            >
              <span>{day.short}</span>
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] ${
                  active ? 'bg-black/15 text-black' : 'bg-bg-primary text-zinc-500'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Info Banner */}
      <div className="bg-bg-secondary-surface border border-border-default rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-zinc-400">
        <Info size={15} className="shrink-0 mt-0.5 text-zinc-300" />
        <span>
          To change a slot&apos;s subject, use <strong>Safe Delete</strong> and add a
          new slot. Reordering updates today and future classes while preserving past
          order.
        </span>
      </div>

      {/* Ordered Slot List */}
      <div className="flex flex-col gap-3">
        {weekdaySlots.length === 0 ? (
          <div className="bg-bg-secondary-surface border border-border-default rounded-2xl p-8 text-center text-sm text-zinc-400">
            No recurring classes scheduled on{' '}
            {WEEKDAYS.find((w) => w.id === selectedWeekday)?.full}.
          </div>
        ) : (
          weekdaySlots.map((slot, index) => {
            const sub = subjectMap.get(slot.subjectId);
            const room = slot.roomOverride || sub?.room;
            const teacher = slot.teacherOverride || sub?.teacher;
            return (
              <div
                key={slot.id}
                className="bg-bg-secondary-surface border border-border-default rounded-2xl p-4 flex items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-8 h-8 rounded-lg bg-bg-primary border border-border-default flex items-center justify-center font-mono text-xs font-bold text-zinc-300 shrink-0">
                    #{index + 1}
                  </span>
                  <div className="min-w-0">
                    <div className="font-sans font-bold text-base text-white truncate">
                      {sub?.name ?? 'Unknown Subject'}
                    </div>
                    <div className="text-xs font-mono text-zinc-400 truncate mt-0.5">
                      {[sub?.code, room, teacher].filter(Boolean).join(' • ') ||
                        'Recurring slot'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => handleMove(index, -1)}
                    aria-label={`Move ${sub?.name ?? 'slot'} up`}
                    className="p-2 rounded-lg bg-bg-primary border border-border-default text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={index === weekdaySlots.length - 1}
                    onClick={() => handleMove(index, 1)}
                    aria-label={`Move ${sub?.name ?? 'slot'} down`}
                    className="p-2 rounded-lg bg-bg-primary border border-border-default text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSafeDeleteTarget(slot)}
                    aria-label={`Safe delete ${sub?.name ?? 'slot'}`}
                    className="px-3 py-2 rounded-lg bg-red-950/30 border border-red-500/30 hover:bg-red-950/50 text-red-300 text-xs font-mono flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 size={13} />
                    Safe Delete
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Recurring Slot Modal */}
      <Modal
        open={isAddSlotOpen}
        onClose={() => setIsAddSlotOpen(false)}
        title={`Add Recurring Slot (${WEEKDAYS.find((w) => w.id === selectedWeekday)?.full})`}
        subtitle="Creates Pending occurrences tagged Added for every matching date in this semester, including past dates."
      >
        <form onSubmit={handleAddSlot} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-mono uppercase text-zinc-400">
              Subject *
            </label>
            <select
              required
              value={slotSubjectId}
              onChange={(e) => setSlotSubjectId(e.target.value)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2.5 text-sm text-white"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name} {sub.code ? `(${sub.code})` : ''}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono uppercase text-zinc-400">
                Room Override
              </label>
              <input
                type="text"
                value={slotRoomOverride}
                onChange={(e) => setSlotRoomOverride(e.target.value)}
                placeholder="Optional"
                className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-[10px] font-mono uppercase text-zinc-400">
                Teacher Override
              </label>
              <input
                type="text"
                value={slotTeacherOverride}
                onChange={(e) => setSlotTeacherOverride(e.target.value)}
                placeholder="Optional"
                className="bg-bg-primary border border-border-default rounded-xl px-3 py-2 text-xs text-white"
              />
            </div>
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsAddSlotOpen(false)}
              className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
            >
              Add to Timetable
            </button>
          </div>
        </form>
      </Modal>

      {/* Safe Delete Confirmation Modal */}
      <Modal
        open={safeDeleteTarget !== null}
        onClose={() => setSafeDeleteTarget(null)}
        title="Safe Delete Recurring Slot"
        subtitle="Preserves attendance history and subject counts."
      >
        {safeDeleteTarget && (
          <div className="flex flex-col gap-4">
            <div className="bg-amber-950/30 border border-amber-500/30 rounded-xl p-3.5 flex items-start gap-2.5 text-xs text-amber-200 leading-relaxed">
              <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-400" />
              <div>
                <strong>Safe Delete</strong> removes{' '}
                <strong>
                  {subjectMap.get(safeDeleteTarget.subjectId)?.name ?? 'this slot'}
                </strong>{' '}
                from your active timetable and removes its future Calendar classes. Past
                occurrences remain preserved with the <code>Deleted</code> tag, and the
                subject stays in Subjects with all attendance counts intact.
              </div>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setSafeDeleteTarget(null)}
                className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-zinc-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmSafeDelete}
                className="flex-1 py-2.5 rounded-full bg-red-500 text-white font-bold text-xs uppercase tracking-wider hover:bg-red-600 cursor-pointer"
              >
                Confirm Safe Delete
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* Add Extra Class (Today Only) Modal */}
      <Modal
        open={isExtraOpen}
        onClose={() => setIsExtraOpen(false)}
        title="Add Extra Class (Today Only)"
        subtitle={`Creates a one-time occurrence for ${todayLocal} (${semester.timezone}) tagged Extra.`}
      >
        <form onSubmit={handleAddExtra} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-mono uppercase text-zinc-400">
              Subject *
            </label>
            <select
              required
              value={extraSubjectId}
              onChange={(e) => setExtraSubjectId(e.target.value)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2.5 text-sm text-white"
            >
              {subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <label className="text-[11px] font-mono uppercase text-zinc-400">
              Initial Status
            </label>
            <select
              value={extraStatus}
              onChange={(e) => setExtraStatus(e.target.value as AttendanceStatus)}
              className="bg-bg-primary border border-border-default rounded-xl px-3 py-2.5 text-sm font-mono text-white"
            >
              <option value="Pending">Pending</option>
              <option value="Attended">Attended</option>
              <option value="Missed">Missed</option>
              <option value="Off">Off</option>
            </select>
          </div>
          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => setIsExtraOpen(false)}
              className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-zinc-300 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="flex-1 py-2.5 rounded-full bg-white text-black font-bold text-xs uppercase tracking-wider hover:bg-zinc-200 cursor-pointer"
            >
              Add Extra Class
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
