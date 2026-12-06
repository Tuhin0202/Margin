import React from 'react';
import { AttendanceStatus, LocalSubject } from '../../domain/types';
import ParticleButton, {
  type ParticleButtonStatus,
} from '../ui/ParticleButton';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '../ui/select';
import { SmoothDrawer } from '../ui/SmoothDrawer';

export interface AddExtraClassDrawerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  expanded: boolean;
  onExpandedChange: (expanded: boolean) => void;
  todayLocal: string;
  timezone: string;
  subjects: readonly LocalSubject[];
  subjectId: string;
  onSubjectIdChange: (subjectId: string) => void;
  status: AttendanceStatus;
  onStatusChange: (status: AttendanceStatus) => void;
  actionStatus: ParticleButtonStatus;
  onSubmit: (e: React.FormEvent) => void;
  idPrefix: string;
}

/**
 * Shared responsive SmoothDrawer (mobile bottom sheet / desktop modal)
 * for adding a one-time Extra class occurrence for today.
 */
export function AddExtraClassDrawer({
  open,
  onOpenChange,
  expanded,
  onExpandedChange,
  todayLocal,
  timezone,
  subjects,
  subjectId,
  onSubjectIdChange,
  status,
  onStatusChange,
  actionStatus,
  onSubmit,
  idPrefix,
}: AddExtraClassDrawerProps) {
  const subjectSelectId = `${idPrefix}-extra-subject`;
  const statusSelectId = `${idPrefix}-extra-status`;

  return (
    <SmoothDrawer
      open={open}
      onOpenChange={onOpenChange}
      expanded={expanded}
      onExpandedChange={onExpandedChange}
      title="Add Extra Class (Today Only)"
      description={`Creates a one-time occurrence for ${todayLocal} (${timezone}) tagged Extra.`}
      detailsLabel="Initial Status"
      hideDetailsLabel="Hide status"
      wrapInForm
      onSubmit={onSubmit}
      rightSummary={
        <div className="text-right">
          <p className="text-[11px] font-mono uppercase tracking-wider text-text-tertiary">
            Status
          </p>
          <p className="mt-0.5 font-mono text-xs font-bold text-text-primary">
            {status}
          </p>
        </div>
      }
      headerFooter={
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={subjectSelectId}
            className="text-[11px] font-mono uppercase text-text-secondary"
          >
            Subject *
          </label>
          <Select
            required
            value={subjectId}
            onValueChange={onSubjectIdChange}
            items={subjects.map((sub) => ({ label: sub.name, value: sub.id }))}
          >
            <SelectTrigger id={subjectSelectId}>
              <SelectValue placeholder="Select a subject" />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Subjects</SelectLabel>
                {subjects.map((sub) => (
                  <SelectItem key={sub.id} value={sub.id}>
                    {sub.name}
                  </SelectItem>
                ))}
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      }
      actions={
        <div className="flex gap-1.5">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="flex-1 py-2.5 rounded-full border border-border-default text-xs font-mono text-text-secondary cursor-pointer"
          >
            Cancel
          </button>
          <ParticleButton
            type="submit"
            status={actionStatus}
            pendingLabel="Adding"
            successLabel="Added"
            errorLabel="Try again"
            className="flex-[1.6] py-2.5 uppercase tracking-wider"
          >
            Add Extra Class
          </ParticleButton>
        </div>
      }
      detailsContent={
        <div className="flex flex-col gap-1.5 p-3.5 rounded-xl bg-bg-secondary border border-border-default">
          <label
            htmlFor={statusSelectId}
            className="text-[11px] font-mono uppercase text-text-secondary"
          >
            Initial Status
          </label>
          <Select
            value={status}
            onValueChange={(val) => onStatusChange(val as AttendanceStatus)}
            items={[
              { label: 'Pending', value: 'Pending' },
              { label: 'Attended', value: 'Attended' },
              { label: 'Missed', value: 'Missed' },
              { label: 'Off', value: 'Off' },
            ]}
          >
            <SelectTrigger
              id={statusSelectId}
              className="font-mono bg-bg-secondary-surface"
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectGroup>
                <SelectLabel>Status</SelectLabel>
                <SelectItem value="Pending">Pending</SelectItem>
                <SelectItem value="Attended">Attended</SelectItem>
                <SelectItem value="Missed">Missed</SelectItem>
                <SelectItem value="Off">Off</SelectItem>
              </SelectGroup>
            </SelectContent>
          </Select>
        </div>
      }
    />
  );
}
