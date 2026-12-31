import { Spinner } from '@/components/ui/spinner';
import { useTranslation } from '@/i18n';

const FullPageLoadingState = ({ title }: { title?: string }) => {
  const { t } = useTranslation();
  return (
    <div
      aria-busy
      className="flex min-h-[calc(100dvh-4rem)] flex-col items-center justify-center gap-3 p-8 text-center lg:min-h-dvh"
    >
      <Spinner aria-hidden size="md" />
      <p className="text-muted-foreground text-sm" role="status">
        {title ?? t('common.loading')}
      </p>
    </div>
  );
};

export default FullPageLoadingState;
