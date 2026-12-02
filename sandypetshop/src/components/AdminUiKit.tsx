import React from 'react';
import { ChevronLeftIcon } from '@heroicons/react/24/outline';

export interface AdminBackButtonProps {
  onClick?: () => void;
  label?: string;
  compact?: boolean;
  className?: string;
  ariaLabel?: string;
}

/**
 * Botão padrão único de retorno em todas as telas administrativas (exceto área financeira).
 * Alvo mínimo de toque de 44×44px no mobile para navegação confortável com o polegar.
 */
export const AdminBackButton: React.FC<AdminBackButtonProps> = ({
  onClick,
  label = 'Voltar',
  compact = false,
  className = '',
  ariaLabel,
}) => {
  if (!onClick) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel || label}
      title={label}
      className={`inline-flex items-center justify-center gap-1.5 min-h-[44px] h-11 ${
        compact ? 'min-w-[44px] px-2.5 sm:px-3.5' : 'px-3.5'
      } rounded-2xl bg-white border border-pink-100 text-slate-700 hover:text-pink-600 hover:border-pink-200 hover:bg-pink-50/50 shadow-sm active:scale-[0.97] transition-all font-semibold text-xs sm:text-sm shrink-0 select-none admin-bg-card-override admin-border-override admin-text-primary-override ${className}`}
    >
      <ChevronLeftIcon className="w-5 h-5 stroke-[2.25]" />
      <span className={compact ? 'hidden sm:inline' : 'inline'}>{label}</span>
    </button>
  );
};

export interface AdminActionButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'emerald' | 'ghost';
  icon?: React.ReactNode;
  iconOnlyOnMobile?: boolean;
}

/**
 * Botão de ação padronizado do painel administrativo.
 * Garante altura uniforme (44px), feedback tátil consistente e contraste adequado.
 */
export const AdminActionButton: React.FC<AdminActionButtonProps> = ({
  variant = 'primary',
  icon,
  iconOnlyOnMobile = false,
  children,
  className = '',
  type = 'button',
  ...props
}) => {
  const variantClasses: Record<NonNullable<AdminActionButtonProps['variant']>, string> = {
    primary:
      'bg-gradient-to-r from-pink-600 to-rose-600 text-white hover:from-pink-700 hover:to-rose-700 shadow-md shadow-pink-500/20 focus-visible:ring-pink-500 border border-transparent',
    secondary:
      'bg-white text-slate-700 border border-slate-200 hover:border-pink-200 hover:bg-pink-50/60 hover:text-pink-700 shadow-sm focus-visible:ring-pink-400 admin-bg-card-override admin-border-override admin-text-primary-override',
    emerald:
      'bg-white text-emerald-700 border border-emerald-200 hover:bg-emerald-50 hover:border-emerald-300 shadow-sm focus-visible:ring-emerald-400 admin-bg-card-override admin-border-override',
    ghost:
      'bg-pink-50/70 text-pink-700 border border-pink-100 hover:bg-pink-100/70 focus-visible:ring-pink-400 admin-bg-secondary-override admin-border-override',
  };

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-2 min-h-[44px] h-11 px-3.5 sm:px-4 rounded-2xl text-xs sm:text-sm font-bold transition-all active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 select-none ${variantClasses[variant]} ${className}`}
      {...props}
    >
      {icon && <span className="shrink-0 inline-flex items-center justify-center">{icon}</span>}
      {children && (
        <span className={iconOnlyOnMobile ? 'hidden sm:inline truncate' : 'truncate'}>
          {children}
        </span>
      )}
    </button>
  );
};

export interface AdminPageHeaderProps {
  title: React.ReactNode;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  actions?: React.ReactNode;
  search?: React.ReactNode;
  bottomSlot?: React.ReactNode;
  className?: string;
}

/**
 * Cabeçalho padrão mobile-first das telas do administrador.
 * Unifica botão voltar, título, subtítulo legível sem cortes, ações e barra de busca.
 */
export const AdminPageHeader: React.FC<AdminPageHeaderProps> = ({
  title,
  subtitle,
  onBack,
  rightSlot,
  actions,
  search,
  bottomSlot,
  className = '',
}) => {
  return (
    <section
      className={`bg-white rounded-3xl shadow-sm border border-pink-100/80 p-4 sm:p-6 mb-5 relative overflow-hidden admin-bg-card-override admin-border-override ${className}`}
    >
      <div className="flex items-center justify-between gap-2.5">
        <div className="shrink-0 min-w-[44px] flex items-center justify-start">
          {onBack ? <AdminBackButton onClick={onBack} compact /> : null}
        </div>

        <div className="flex-1 min-w-0 text-center">
          <h2
            className="text-2xl sm:text-3xl font-bold text-pink-600 leading-tight truncate"
            style={{ fontFamily: '"Lobster Two", cursive' }}
          >
            {title}
          </h2>
          {subtitle && (
            <p className="text-[11px] sm:text-sm text-slate-500 font-medium leading-snug line-clamp-2 mt-0.5 admin-text-secondary-override">
              {subtitle}
            </p>
          )}
        </div>

        <div className="shrink-0 min-w-[44px] flex items-center justify-end">
          {rightSlot ?? null}
        </div>
      </div>

      {actions && <div className="mt-4">{actions}</div>}
      {search && <div className="mt-3.5">{search}</div>}
      {bottomSlot && <div className="mt-4">{bottomSlot}</div>}
    </section>
  );
};
