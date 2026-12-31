import { useRouteContext } from '@tanstack/react-router';
import { useTranslation } from '@/i18n';
import { op } from '@/utils/op';

const PUBLIC_FEEDBACK_URL = 'https://feedback.openpanel.dev';

export function FeedbackButton({
  className,
  children,
}: {
  className?: string;
  children?: React.ReactNode;
}) {
  const context = useRouteContext({ strict: false });
  const { t } = useTranslation();
  const content = children ?? t('common.giveFeedback');

  // The widget is not loaded on a self-hosted install.
  if (context.isSelfHosted !== false) {
    return (
      <a
        className={className}
        href={PUBLIC_FEEDBACK_URL}
        rel="noopener noreferrer"
        target="_blank"
      >
        {content}
      </a>
    );
  }

  return (
    <button
      className={className}
      onClick={() => {
        op.track('feedback_button_clicked');
        if ('uj' in window && window.uj !== undefined) {
          (window as any).uj.identify({
            id: context.session?.userId,
            firstName: context.session?.user?.firstName,
            email: context.session?.user?.email,
          });
          setTimeout(() => {
            (window as any).uj.showWidget();
          }, 10);
        }
      }}
      type="button"
    >
      {content}
    </button>
  );
}
