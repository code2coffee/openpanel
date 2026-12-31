import { createFileRoute } from '@tanstack/react-router';
import { PageContainer } from '@/components/page-container';
import { PageHeader } from '@/components/page-header';
import { PagesTable } from '@/components/pages/table';
import { useRangePageContext } from '@/hooks/use-page-context-helpers';
import { useTranslation } from '@/i18n';
import { createProjectTitle, PAGE_TITLES } from '@/utils/title';

export const Route = createFileRoute('/_app/$organizationId/$projectId/pages')({
  component: Component,
  head: () => ({
    meta: [{ title: createProjectTitle(PAGE_TITLES.PAGES) }],
  }),
});

function Component() {
  const { projectId } = Route.useParams();
  const { locale, t } = useTranslation();
  const isZh = locale === 'zh-CN';
  useRangePageContext('pages');
  return (
    <PageContainer>
      <PageHeader
        className="mb-8"
        description={
          isZh ? '查看所有页面的浏览与访客统计' : 'Access all your pages here'
        }
        title={t('pages.title')}
      />
      <PagesTable projectId={projectId} />
    </PageContainer>
  );
}
