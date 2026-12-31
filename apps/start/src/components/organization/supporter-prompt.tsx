import {
  AwardIcon,
  HeartIcon,
  type LucideIcon,
  MessageCircleIcon,
  RocketIcon,
  SparklesIcon,
  ZapIcon,
} from 'lucide-react';
import { PromptCard } from '@/components/organization/prompt-card';
import { LinkButton } from '@/components/ui/button';
import { useAppContext } from '@/hooks/use-app-context';
import { useCookieStore } from '@/hooks/use-cookie-store';
import { useTranslation } from '@/i18n';

const PERKS_EN = [
  {
    icon: RocketIcon,
    text: 'Latest Docker Images',
    description: 'Bleeding-edge builds on every commit',
  },
  {
    icon: MessageCircleIcon,
    text: 'Prioritized Support',
    description: 'Get help faster with priority Discord support',
  },
  {
    icon: SparklesIcon,
    text: 'Feature Requests',
    description: 'Your ideas get prioritized in our roadmap',
  },
  {
    icon: AwardIcon,
    text: 'Exclusive Discord Role',
    description: 'Special badge and recognition in our community',
  },
  {
    icon: ZapIcon,
    text: 'Early Access',
    description: 'Try new features before public release',
  },
  {
    icon: HeartIcon,
    text: 'Direct Impact',
    description: 'Your support directly funds development',
  },
] as const;

const PERKS_ZH = [
  {
    icon: RocketIcon,
    text: '最新 Docker 镜像',
    description: '每次提交均可获取最新构建镜像',
  },
  {
    icon: MessageCircleIcon,
    text: '优先支持',
    description: '在 Discord 获得更快的优先技术支持',
  },
  {
    icon: SparklesIcon,
    text: '功能需求优先',
    description: '你的建议将在产品路线图中优先排期',
  },
  {
    icon: AwardIcon,
    text: '专属 Discord 身份',
    description: '在社区中获得专属徽章与致谢',
  },
  {
    icon: ZapIcon,
    text: '抢先体验',
    description: '在公开发布前试用新功能',
  },
  {
    icon: HeartIcon,
    text: '直接助力开发',
    description: '你的支持将直接用于项目持续迭代',
  },
] as const;

function PerkPoint({
  icon: Icon,
  text,
  description,
}: {
  icon: LucideIcon;
  text: string;
  description: string;
}) {
  return (
    <div className="row items-center gap-4">
      <Icon className="size-4" />
      <div className="col min-w-0 flex-1 gap-1.5">
        <h3 className="font-medium text-sm">{text}</h3>
        <p className="text-muted-foreground text-xs">{description}</p>
      </div>
    </div>
  );
}

export default function SupporterPrompt() {
  const { isSelfHosted, isDemo } = useAppContext();
  const { locale } = useTranslation();
  const isZh = locale === 'zh-CN';
  const [supporterPromptClosed, setSupporterPromptClosed] = useCookieStore(
    'supporter-prompt-closed',
    false
  );

  if (!isSelfHosted || isDemo) {
    return null;
  }

  const perks = isZh ? PERKS_ZH : PERKS_EN;

  return (
    <PromptCard
      gradientColor="rgb(16 185 129)"
      onClose={() => setSupporterPromptClosed(true)}
      show={!supporterPromptClosed}
      subtitle={
        isZh
          ? '与我们一起共建开源分析工具的未来'
          : 'Help us build the future of open analytics'
      }
      title={isZh ? '支持 OpenPanel' : 'Support OpenPanel'}
    >
      <div className="col gap-3 px-6">
        {perks.map((perk) => (
          <PerkPoint
            description={perk.description}
            icon={perk.icon}
            key={perk.text}
            text={perk.text}
          />
        ))}
      </div>

      <div className="px-6">
        <LinkButton
          className="w-full"
          href="https://buy.polar.sh/polar_cl_Az1CruNFzQB2bYdMOZmGHqTevW317knWqV44W1FqZmV"
        >
          {isZh ? '成为支持者' : 'Become a Supporter'}
        </LinkButton>
        <p className="mt-4 text-center text-muted-foreground text-xs">
          {isZh
            ? '$20/月起 • 随时取消 • '
            : 'Starting at $20/month • Cancel anytime • '}
          <a
            className="text-primary underline-offset-4 hover:underline"
            href="https://openpanel.dev/supporter"
            rel="noreferrer"
            target="_blank"
          >
            {isZh ? '了解更多' : 'Learn more'}
          </a>
        </p>
      </div>
    </PromptCard>
  );
}
