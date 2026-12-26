import React from 'react';
import WhatsAppIcon from './WhatsAppIcon.jsx';
import { buildWhatsAppUrl } from '../../utils/whatsapp';

export default function WhatsAppButton({
  href,
  onClick,
  children,
  text = "Book Now",
  size = "md",
  fullWidth = false,
  className = "",
  variant = "tonal",
  ariaLabel,
  id,
  type = "button"
}) {
  const sizeClasses = {
    sm: "py-2 px-3.5 text-xs gap-2 min-h-[36px]",
    md: "py-2.5 px-5 text-xs sm:text-sm gap-2.5 min-h-[42px]",
    lg: "py-3 px-6 text-sm sm:text-base gap-2.5 min-h-[48px]",
    icon: "p-2.5 min-h-[40px] min-w-[40px] justify-center"
  }[size] || "py-2.5 px-5 text-xs sm:text-sm gap-2.5 min-h-[42px]";

  const iconSize = {
    sm: "w-4 h-4",
    md: "w-4 h-4 sm:w-5 sm:h-5",
    lg: "w-5 h-5",
    icon: "w-5 h-5"
  }[size] || "w-4 h-4 sm:w-5 sm:h-5";

  const variantClasses = {
    filled: "bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1da851] text-white font-bold border border-[#20bd5a]/30 shadow-m3-1 hover:shadow-m3-2 hover:-translate-y-0.5",
    elevated: "bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1da851] text-white font-bold border border-[#20bd5a]/30 shadow-m3-2 hover:shadow-m3-3 hover:-translate-y-0.5",
    tonal: "bg-m3-primary-container hover:bg-m3-primary-container/80 active:bg-m3-primary-container/90 text-m3-on-primary-container font-bold border border-m3-primary/20 shadow-xs",
    outlined: "bg-transparent hover:bg-m3-primary/10 active:bg-m3-primary/20 text-m3-primary border border-m3-outline shadow-xs"
  }[variant] || "bg-[#25D366] hover:bg-[#20bd5a] active:bg-[#1da851] text-white font-bold border border-[#20bd5a]/30 shadow-m3-1";

  const iconVariant = (variant === 'filled' || variant === 'elevated') ? 'white' : (variant === 'tonal' || variant === 'outlined' ? 'monochrome' : 'brand');
  const label = children || text;
  const computedAria = ariaLabel || (typeof label === 'string' ? label : "Chat on WhatsApp");

  const commonClass = `inline-flex items-center justify-center font-bold font-sans rounded-m3-full transition-all duration-200 cursor-pointer select-none active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#25D366] ${fullWidth ? 'w-full' : ''} ${sizeClasses} ${variantClasses} ${className}`;

  const targetHref = href || (!onClick ? buildWhatsAppUrl(typeof label === 'string' ? label : undefined) : undefined);

  if (targetHref) {
    return (
      <a
        href={targetHref}
        id={id}
        target="_blank"
        rel="noopener noreferrer nofollow"
        aria-label={computedAria}
        className={commonClass}
        onClick={onClick}
        data-direct-whatsapp="true"
        data-inline-whatsapp-cta="true"
      >
        <WhatsAppIcon variant={iconVariant} className={iconSize} />
        {size !== 'icon' && <span className="tracking-wide leading-none whitespace-nowrap">{label}</span>}
      </a>
    );
  }

  return (
    <button
      type={type}
      id={id}
      onClick={onClick}
      aria-label={computedAria}
      className={commonClass}
      data-direct-whatsapp="true"
      data-inline-whatsapp-cta="true"
    >
      <WhatsAppIcon variant={iconVariant} className={iconSize} />
      {size !== 'icon' && <span className="tracking-wide leading-none whitespace-nowrap">{label}</span>}
    </button>
  );
}
