import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Plus,
} from 'lucide-react';
import {
  LocalAttendanceHistory,
  LocalOccurrence,
  LocalSemester,
  LocalSubject,
  SubjectLectureType,
} from '../../domain/types';
import { LectureTypeSelector } from '../../components/ui/Badge';
import { createSubject } from '../../data/local/repositories/subjectRepo';
import { RollingValue, SmoothDrawer } from '../../components/ui/SmoothDrawer';
import { EmptyState } from '../../components/ui/EmptyState';
import ParticleButton, {
  useParticleAction,
} from '../../components/ui/ParticleButton';
import { SubjectTile } from './SubjectTile';

interface SubjectsViewProps {
  semester: LocalSemester;
  subjects: LocalSubject[];
  occurrences: LocalOccurrence[];
  attendanceHistory: LocalAttendanceHistory[];
  requestedSubjectId?: string | null;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

export default function SubjectsView({
  semester,
  subjects,
  occurrences,
  attendanceHistory,
  requestedSubjectId,
  onError,
  onNotice,
}: SubjectsViewProps) {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [teacher, setTeacher] = useState('');
  const [room, setRoom] = useState('');
  const [notes, setNotes] = useState('');
  const [customTarget, setCustomTarget] = useState('');
  const [lectureType, setLectureType] = useState<SubjectLectureType>('lec');
  const [confirmDuplicate, setConfirmDuplicate] = useState(false);
  const [autoOpenId, setAutoOpenId] = useState<string | null>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const [openPanelInfo, setOpenPanelInfo] = useState<{
    subjectId: string;
    panelHeight: number;
    tileEl: HTMLDivElement;
  } | null>(null);
  const [extraBottomPx, setExtraBottomPx] = useState(0);
  const addSubjectAction = useParticleAction();

  const handlePanelHeightChange = useCallback(
    (
      subjectId: string,
      panelHeight: number | null,
      tileEl: HTMLDivElement | null
    ) => {
      if (panelHeight === null || !tileEl) {
        setOpenPanelInfo((prev) => (prev?.subjectId === subjectId ? null : prev));
        return;
      }
      setOpenPanelInfo({ subjectId, panelHeight, tileEl });
    },
    []
  );

  useLayoutEffect(() => {
    const syncBottomClearance = () => {
      if (!openPanelInfo || !gridRef.current) {
        setExtraBottomPx(0);
        return;
      }
      const gridBottom = gridRef.current.getBoundingClientRect().bottom;
      const tileTop = openPanelInfo.tileEl.getBoundingClientRect().top;
      const panelBottom = tileTop + openPanelInfo.panelHeight;
      setExtraBottomPx(Math.max(0, Math.ceil(panelBottom - gridBottom)));
    };
    syncBottomClearance();
    window.addEventListener('resize', syncBottomClearance);
    return () => window.removeEventListener('resize', syncBottomClearance);
  }, [openPanelInfo, subjects.length]);

  useEffect(() => {
    if (requestedSubjectId) {
      setAutoOpenId(requestedSubjectId);
    }
  }, [requestedSubjectId]);

  const resetAddForm = () => {
    setName('');
    setCode('');
    setTeacher('');
    setRoom('');
    setNotes('');
    setCustomTarget('');
    setLectureType('lec');
    setShowAdvanced(false);
    setConfirmDuplicate(false);
    addSubjectAction.reset();
  };

  const normalizedInput = name.trim().toLowerCase();
  const duplicateExists =
    normalizedInput.length > 0 &&
    subjects.some((s) => s.name.trim().toLowerCase() === normalizedInput);

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (duplicateExists && !confirmDuplicate) {
      setConfirmDuplicate(true);
      return;
    }

    await addSubjectAction.run(async () => {
      const parsedTarget =
        customTarget.trim() === '' ? null : Number(customTarget.trim());

      const res = await createSubject({
        semesterId: semester.id,
        name,
        code: code || null,
        teacher: teacher || null,
        room: room || null,
        notes: notes || null,
        targetPct: parsedTarget,
        lectureType,
      });

      if (!res.ok) {
        onError(res.message);
        return false;
      }

      onNotice(`Added "${res.data.name}"`);
      setTimeout(() => {
        resetAddForm();
        setIsAddOpen(false);
      }, 360);
      return true;
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 px-1 pb-1">
        <div>
          <span className="text-xs font-mono text-text-secondary">
            {semester.name} • {subjects.length} active subject
            {subjects.length === 1 ? '' : 's'}
          </span>
          <h1 className="font-page-title text-[3rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary mt-1">
            Subjects
          </h1>
        </div>

        <button
          type="button"
          onClick={() => {
            resetAddForm();
            setIsAddOpen(true);
          }}
          className="flex items-center justify-center gap-2 px-5 py-2.5 bg-[#111315] text-white dark:bg-[#F3F4F6] dark:text-[#111315] rounded-full font-semibold text-xs uppercase tracking-wider hover:opacity-90 transition-opacity cursor-pointer"
        >
          <Plus size={15} />
          Add Subject
        </button>
      </div>

      {subjects.length === 0 ? (
        <EmptyState
          surface="card"
          icon={<BookOpen size={16} />}
          title={`No subjects in ${semester.name} yet`}
          description="Create your courses manually, then assign weekly recurring slots in Timetable."
          primaryAction={{
            label: 'New subject',
            icon: <Plus size={14} />,
            onClick: () => {
              resetAddForm();
              setIsAddOpen(true);
            },
          }}
        />
      ) : (
        <>
          <div
            ref={gridRef}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2"
          >
            {subjects.map((sub) => (
              <SubjectTile
                key={sub.id}
                subject={sub}
                semester={semester}
                occurrences={occurrences}
                attendanceHistory={attendanceHistory}
                autoOpen={autoOpenId === sub.id}
                onAutoOpenHandled={() => setAutoOpenId(null)}
                onPanelHeightChange={handlePanelHeightChange}
                onError={onError}
                onNotice={onNotice}
              />
            ))}
          </div>
          {extraBottomPx > 0 && (
            <div
              aria-hidden="true"
              data-subjects-bottom-spacer="true"
              style={{ height: extraBottomPx }}
            />
          )}
        </>
      )}

      {/* Add Subject Smooth Drawer */}
      <SmoothDrawer
        open={isAddOpen}
        onOpenChange={setIsAddOpen}
        expanded={showAdvanced}
        onExpandedChange={setShowAdvanced}
        title="Add Subject"
        description={`Manual subject for ${semester.name}`}
        detailsLabel="Optional details (Target, Code, Teacher, Room, Notes)"
        hideDetailsLabel="Hide details"
        wrapInForm
        onSubmit={handleAddSubject}
        rightSummary={(() => {
          const parsed =
            customTarget.trim() !== '' && !Number.isNaN(Number(customTarget))
              ? Math.min(100, Math.max(0, Number(customTarget)))
              : semester.defaultTargetPct;
          return (
            <div>
              <p className="text-[11px] font-mono uppercase tracking-wider text-text-tertiary">
                Target
              </p>
              <p className="mt-0.5 font-display text-lg leading-6 tracking-tight text-text-primary">
                <RollingValue value={parsed} format={`${parsed.toFixed(0)}%`} />
              </p>
            </div>
          );
        })()}
        headerFooter={
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="add-sub-name"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Subject Name *
              </label>
              <input
                id="add-sub-name"
                type="text"
                required
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setConfirmDuplicate(false);
                }}
                placeholder="e.g. Database Systems"
                className="bg-bg-secondary border border-border-default rounded-lg px-3.5 py-2.5 text-sm text-text-primary focus:outline-none focus:border-text-primary"
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <span
                id="add-sub-type-label"
                className="text-[11px] font-mono uppercase text-text-secondary"
              >
                Lecture Type
              </span>
              <LectureTypeSelector
                labelId="add-sub-type-label"
                value={lectureType}
                onChange={setLectureType}
              />
            </div>

            {duplicateExists && (
              <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 flex items-start gap-2 text-xs text-amber-800 dark:bg-amber-950/50 dark:border-amber-500/35 dark:text-amber-200">
                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                <span>
                  An active subject named &ldquo;{name.trim()}&rdquo; already exists in
                  this semester. Submitting again will create a separate subject rather
                  than merging or resetting history.
                </span>
              </div>
            )}
          </div>
        }
        actions={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setIsAddOpen(false)}
              className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-text-secondary hover:border-border-heavy cursor-pointer"
            >
              Cancel
            </button>
            <ParticleButton
              type="submit"
              status={addSubjectAction.status}
              pendingLabel="Saving"
              successLabel="Saved"
              errorLabel="Try again"
              className="flex-[1.6] py-2.5 uppercase tracking-wider"
            >
              {duplicateExists ? 'Create Separate Subject' : 'Save Subject'}
            </ParticleButton>
          </div>
        }
        detailsContent={
          <div className="flex flex-col gap-2.5 p-3.5 rounded-xl bg-bg-secondary border border-border-default">
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="add-sub-code"
                  className="text-[10px] font-mono uppercase text-text-secondary"
                >
                  Subject Code
                </label>
                <input
                  id="add-sub-code"
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="Optional"
                  className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-text-primary"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="add-sub-target"
                  className="text-[10px] font-mono uppercase text-text-secondary"
                >
                  Target Override (%)
                </label>
                <input
                  id="add-sub-target"
                  type="number"
                  min={0}
                  max={100}
                  step="0.01"
                  value={customTarget}
                  onChange={(e) => setCustomTarget(e.target.value)}
                  placeholder={`Default (${semester.defaultTargetPct}%)`}
                  className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs font-mono text-text-primary"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="add-sub-teacher"
                  className="text-[10px] font-mono uppercase text-text-secondary"
                >
                  Teacher
                </label>
                <input
                  id="add-sub-teacher"
                  type="text"
                  value={teacher}
                  onChange={(e) => setTeacher(e.target.value)}
                  placeholder="Optional"
                  className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-text-primary"
                />
              </div>
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="add-sub-room"
                  className="text-[10px] font-mono uppercase text-text-secondary"
                >
                  Room
                </label>
                <input
                  id="add-sub-room"
                  type="text"
                  value={room}
                  onChange={(e) => setRoom(e.target.value)}
                  placeholder="Optional"
                  className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-text-primary"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <label
                htmlFor="add-sub-notes"
                className="text-[10px] font-mono uppercase text-text-secondary"
              >
                Notes
              </label>
              <textarea
                id="add-sub-notes"
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional course notes"
                className="bg-bg-secondary-surface border border-border-default rounded-lg px-2.5 py-1.5 text-xs text-text-primary resize-none"
              />
            </div>
          </div>
        }
      />
    </div>
  );
}
