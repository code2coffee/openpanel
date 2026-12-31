import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { TrashIcon } from 'lucide-react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Widget, WidgetBody, WidgetHead } from '@/components/widget';
import { useTranslation } from '@/i18n';
import { useTRPC } from '@/integrations/trpc/react';
import { pushModal } from '@/modals';

export default function DeleteAccount() {
  const trpc = useTRPC();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  const { data: blockers = [] } = useQuery(
    trpc.user.deletionBlockers.queryOptions()
  );

  const blocked = blockers.length > 0;

  return (
    <Widget className="w-full max-w-screen-md">
      <WidgetHead>
        <span className="title">{t('account.deleteAccount')}</span>
      </WidgetHead>
      <WidgetBody className="space-y-4">
        <p>
          {isZh
            ? '删除账号将永久移除你的个人数据。你创建且没有其他管理员的工作区及其下所有项目与事件也将一并删除。'
            : 'Deleting your account will permanently remove your personal data. Organizations you created that have no other admin will also be deleted, along with their projects and events.'}
        </p>
        {blocked && (
          <Alert variant="destructive">
            <AlertTitle>
              {isZh ? '请先取消有效订阅' : 'Cancel your subscriptions first'}
            </AlertTitle>
            <AlertDescription>
              {isZh
                ? '你创建的以下工作区仍有有效订阅，请先取消后再删除账号：'
                : 'These organizations you created have an active subscription. Cancel each one before deleting your account:'}
              <ul className="mt-2 list-disc pl-5">
                {blockers.map((organization) => (
                  <li key={organization.id}>
                    <Link
                      className="underline"
                      params={{ organizationId: organization.id }}
                      to="/$organizationId/billing"
                    >
                      {organization.name}
                    </Link>
                  </li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}
        <div className="flex justify-start gap-4">
          <Button
            disabled={blocked}
            icon={TrashIcon}
            onClick={() => {
              pushModal('ConfirmDeleteAccount');
            }}
            variant="destructive"
          >
            {t('account.deleteAccount')}
          </Button>
        </div>
      </WidgetBody>
    </Widget>
  );
}
