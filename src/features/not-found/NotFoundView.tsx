import { ArrowLeft, Compass, LayoutDashboard } from 'lucide-react';
import { MotionConfig, motion } from 'motion/react';

interface NotFoundViewProps {
  pathname: string;
  onGoHome: () => void;
  onGoBack?: () => void;
}

const EASE_OUT = [0.23, 1, 0.32, 1] as const;

export default function NotFoundView({
  pathname,
  onGoHome,
  onGoBack,
}: NotFoundViewProps) {
  return (
    <MotionConfig reducedMotion="user">
      <section
        aria-labelledby="not-found-heading"
        className="flex flex-1 items-center justify-center py-8 sm:py-14"
      >
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: EASE_OUT }}
          className="w-full max-w-md rounded-2xl border border-border-default bg-bg-secondary-surface p-6 sm:p-8 text-center shadow-sm"
        >
          <div className="mx-auto mb-5 flex size-12 items-center justify-center rounded-2xl border border-border-default bg-bg-secondary text-text-primary">
            <Compass className="size-6" aria-hidden="true" />
          </div>

          <span className="inline-block text-xs font-mono uppercase tracking-wider text-text-tertiary">
            Error 404
          </span>

          <h1
            id="not-found-heading"
            className="mt-1.5 font-page-title text-[2.5rem] sm:text-[3rem] leading-[1.05] tracking-tight text-text-primary"
          >
            Page Not Found
          </h1>

          <p className="mt-3 text-sm leading-relaxed text-text-secondary">
            There isn&apos;t a page at{' '}
            <code className="rounded-md border border-border-default bg-bg-secondary px-1.5 py-0.5 font-mono text-xs text-text-primary break-all">
              {pathname}
            </code>
            . It may have moved or the URL has a typo.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onGoHome}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-[#111315] px-5 py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 dark:bg-[#F3F4F6] dark:text-[#111315] cursor-pointer"
            >
              <LayoutDashboard className="size-4" aria-hidden="true" />
              Back to Dashboard
            </button>

            {onGoBack && (
              <button
                type="button"
                onClick={onGoBack}
                className="inline-flex items-center justify-center gap-2 rounded-full border border-border-default bg-bg-secondary px-5 py-2.5 text-sm font-medium text-text-primary transition-colors hover:border-border-heavy cursor-pointer"
              >
                <ArrowLeft className="size-4" aria-hidden="true" />
                Go Back
              </button>
            )}
          </div>
        </motion.div>
      </section>
    </MotionConfig>
  );
}
