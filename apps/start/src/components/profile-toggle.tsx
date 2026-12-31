import { useParams, useRouter } from '@tanstack/react-router';
import { CheckIcon, ChevronDownIcon, UserIcon } from 'lucide-react';
import { useState } from 'react';
import { themeConfig } from './theme-provider';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useBreakpoint } from '@/hooks/use-breakpoint';
import { useLogout } from '@/hooks/use-logout';
import { useTheme } from '@/hooks/use-theme';
import { LOCALE_CONFIG, useI18n } from '@/i18n';
import { cn } from '@/lib/utils';

interface Props {
  className?: string;
}

export function ProfileToggle({ className }: Props) {
  const router = useRouter();
  const { organizationId } = useParams({ strict: false });
  const { setTheme, userTheme, themes } = useTheme();
  const {
    locale,
    locales,
    preference,
    inheritedLocale,
    inheritedSource,
    setPreference,
    t,
  } = useI18n();
  const { isBelowSm } = useBreakpoint('sm');
  const [mobileLanguageOpen, setMobileLanguageOpen] = useState(false);
  const logout = useLogout();

  const goToAccount = () => {
    if (organizationId) {
      router.navigate({
        to: '/$organizationId/account',
        params: { organizationId },
      });
      return;
    }
    router.navigate({ to: '/account' });
  };

  const sourceLabel =
    inheritedSource === 'project'
      ? t('language.sourceProject')
      : inheritedSource === 'workspace'
        ? t('language.sourceWorkspace')
        : t('language.sourceSystem');

  const languageShortcutLabel =
    preference === 'default'
      ? `${LOCALE_CONFIG[locale].label} (${t('language.followDefaultShort')})`
      : LOCALE_CONFIG[locale].label;

  const languageOptions = (
    <>
      <DropdownMenuItem
        aria-checked={preference === 'default'}
        data-locale-preference="default"
        onSelect={() => setPreference('default')}
        role="menuitemradio"
      >
        <span className="mr-2 inline-flex w-5 justify-center font-medium text-2xs text-muted-foreground">
          {LOCALE_CONFIG[inheritedLocale].shortLabel}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate">{t('language.followDefault')}</span>
          <span className="text-2xs text-muted-foreground">
            {`${LOCALE_CONFIG[inheritedLocale].label} · ${sourceLabel}`}
          </span>
        </span>
        {preference === 'default' && (
          <CheckIcon className="ml-2 h-4 w-4 shrink-0" />
        )}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      {locales.map((localeOption) => {
        const isSelected = preference === localeOption;
        return (
          <DropdownMenuItem
            aria-checked={isSelected}
            data-locale-preference={localeOption}
            key={localeOption}
            onSelect={() => setPreference(localeOption)}
            role="menuitemradio"
          >
            <span className="mr-2 inline-flex w-5 justify-center font-medium text-2xs text-muted-foreground">
              {LOCALE_CONFIG[localeOption].shortLabel}
            </span>
            {LOCALE_CONFIG[localeOption].label}
            {isSelected && <CheckIcon className="ml-auto h-4 w-4 shrink-0" />}
          </DropdownMenuItem>
        );
      })}
    </>
  );

  return (
    <DropdownMenu
      onOpenChange={(open) => {
        if (!open) {
          setMobileLanguageOpen(false);
        }
      }}
    >
      <DropdownMenuTrigger asChild>
        <button
          aria-label={t('profile.triggerLabel')}
          className={cn('outline-0', className)}
          type="button"
        >
          <UserIcon className="size-4" />
          <span className="sr-only">{t('profile.triggerLabel')}</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        className="w-60"
        collisionPadding={12}
        side="top"
      >
        <DropdownMenuItem onClick={goToAccount}>
          {t('profile.account')}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuSub>
          <DropdownMenuSubTrigger className="flex w-full items-center justify-between">
            {t('profile.theme')}
            <DropdownMenuShortcut>
              <span className="mr-2">{themeConfig[userTheme].icon}</span>
              {t(`theme.${userTheme}`)}
            </DropdownMenuShortcut>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent className="p-0" collisionPadding={12}>
            {themes.map((themeOption) => (
              <DropdownMenuItem
                className="capitalize"
                key={themeOption.key}
                onClick={() => setTheme(themeOption.key)}
              >
                <span className="mr-2">{themeOption.icon}</span>
                {t(`theme.${themeOption.key}`)}
                {userTheme === themeOption.key && (
                  <CheckIcon className="ml-auto h-4 w-4" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuSubContent>
        </DropdownMenuSub>
        {isBelowSm ? (
          <>
            <DropdownMenuItem
              aria-expanded={mobileLanguageOpen}
              className="flex min-h-8 w-full items-center justify-between"
              data-testid="mobile-language-trigger"
              onSelect={(event) => {
                event.preventDefault();
                setMobileLanguageOpen((prev) => !prev);
              }}
            >
              {t('profile.language')}
              <span className="ml-auto flex items-center gap-1.5 text-xs opacity-60">
                <span className="max-w-[115px] truncate">
                  {languageShortcutLabel}
                </span>
                <ChevronDownIcon
                  className={cn(
                    'h-4 w-4 transition-transform',
                    mobileLanguageOpen && 'rotate-180'
                  )}
                />
              </span>
            </DropdownMenuItem>
            {mobileLanguageOpen && (
              <div className="my-1 rounded-sm bg-muted/50 py-1 pl-2">
                {languageOptions}
              </div>
            )}
          </>
        ) : (
          <DropdownMenuSub>
            <DropdownMenuSubTrigger className="flex w-full items-center justify-between">
              {t('profile.language')}
              <DropdownMenuShortcut className="max-w-[130px] truncate">
                {languageShortcutLabel}
              </DropdownMenuShortcut>
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent
              className="min-w-52 p-0"
              collisionPadding={12}
            >
              {languageOptions}
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          className="text-red-600"
          onClick={() => logout.mutate()}
        >
          {t('profile.logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
