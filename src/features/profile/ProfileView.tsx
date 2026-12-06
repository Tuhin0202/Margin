import React, { useEffect, useState } from 'react';
import { Check, User } from 'lucide-react';
import { setStudentName } from '../../data/local/repositories/settingsRepo';
import ParticleButton, {
  useParticleAction,
} from '../../components/ui/ParticleButton';

interface ProfileViewProps {
  studentName: string;
  onError: (msg: string) => void;
  onNotice: (msg: string) => void;
}

export default function ProfileView({
  studentName,
  onError,
  onNotice,
}: ProfileViewProps) {
  const [name, setName] = useState(studentName);
  const saveAction = useParticleAction();

  useEffect(() => {
    setName(studentName);
  }, [studentName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await saveAction.run(async () => {
      const res = await setStudentName(name);
      if (!res.ok) {
        onError(res.message);
        return false;
      }
      onNotice('Profile name updated.');
      return true;
    });
  };

  const initial = (name.trim() || 'S').charAt(0).toUpperCase();

  return (
    <div className="flex flex-col gap-2">
      <div className="px-1 pb-1">
        <span className="text-xs font-mono uppercase tracking-wider text-text-secondary">
          Student Profile
        </span>
        <h1 className="font-page-title text-[1.875rem] sm:text-[2.5rem] md:text-[3.75rem] leading-[1.05] tracking-tight text-text-primary mt-1">
          Profile
        </h1>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-2">
        <section className="md:col-span-7 bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col gap-5">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-lg bg-[#86EFAC]/50 border border-border-default flex items-center justify-center font-sans text-xl font-bold text-text-primary shrink-0">
              {initial}
            </div>
            <div>
              <h2 className="font-sans text-lg font-bold text-text-primary">
                {studentName}
              </h2>
              <p className="text-xs text-text-secondary">
                Student Workspace • Local v1
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label
                htmlFor="profile-student-name"
                className="text-[11px] font-mono uppercase tracking-wider text-text-secondary"
              >
                Display Name
              </label>
              <input
                id="profile-student-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Enter your name"
                className="bg-bg-secondary border border-border-default rounded-lg px-4 py-3 text-sm text-text-primary focus:outline-none focus:border-text-primary"
              />
            </div>

            <div>
              <ParticleButton
                type="submit"
                status={saveAction.status}
                pendingLabel="Saving"
                successLabel="Saved"
                errorLabel="Try again"
                icon={<Check size={14} />}
                className="font-sans tracking-wide"
              >
                Save Name
              </ParticleButton>
            </div>
          </form>
        </section>

        <section className="md:col-span-5 bg-bg-secondary-surface border border-border-default rounded-xl p-4 md:p-5 flex flex-col justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-bg-secondary border border-border-default flex items-center justify-center text-text-primary">
              <User size={16} />
            </div>
            <h2 className="font-sans text-base font-bold text-text-primary">
              Accounts (Coming in v2)
            </h2>
          </div>
          <p className="text-xs text-text-secondary leading-relaxed">
            In v1, Margin works purely locally with your display name. Account
            registration, sign-in, and multi-device sync will live here in v2.
          </p>
          <div className="text-[11px] font-mono text-text-tertiary pt-3 border-t border-border-default">
            Status: Local Profile Only
          </div>
        </section>
      </div>
    </div>
  );
}
